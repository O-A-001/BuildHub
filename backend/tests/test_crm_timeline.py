"""Phase 3 — timeline-и ягонаи CRM: ҷамъоварӣ, тартиб, филтр ва махфият.

Ҳар тест ЯК кафолати мушаххасро мустаҳкам мекунад:

* лента аз ҲАМАИ сарчашмаҳо ҷамъ мешавад (контакт, lead, deal, таваҷҷуҳ,
  фаъолият, ёддошт, намоиш, банд);
* тартиб ДЕТЕРМИНИСТӢ аст — ду даъвати якхела АЙНАН як тартиб медиҳанд, ҳатто
  агар ``occurred_at``-и сатрҳо баробар бошад;
* саҳифабандӣ сатрро на такрор мекунад ва на гум — маҳз ҳамин оқибати амалии
  тартиби ноустувор мебуд;
* сатри ХУСУСӢ барои бегона УМУМАН вуҷуд надорад ва ``count``-ро зиёд намекунад;
* шумораи query аз шумораи рӯйдодҳо вобаста НЕСТ.

URL тавассути URLconf-и ВОҚЕИИ лоиҳа меравад (``pytest.mark.urls`` қасдан
истифода намешавад), бинобар ин ҳамин тестҳо васл шудани
``apps/crm/urls_timeline.py`` -ро низ месанҷанд, на танҳо мантиқи дохилиро.
"""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

import pytest
from django.conf import settings as dj_settings
from django.core.cache import cache
from django.db import connection
from django.test import override_settings
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.crm import services_interests as interests
from apps.crm.models import (
    ActivityType,
    CRMActivity,
    CRMContact,
    CRMHistorySource,
    CRMNote,
    DealStage,
    Lead,
    LeadStatusHistory,
    Opportunity,
    OpportunityStageHistory,
    PropertyShowing,
    ShowingStatusHistory,
)
from apps.crm.services_opportunities import ensure_system_deal_stages
from apps.memberships.models import Membership
from apps.permissions.models import Permission, Role, RolePermission
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.properties.models import Building, Unit
from apps.reservations.models import Reservation, ReservationStatusHistory

pytestmark = pytest.mark.django_db

URL = "/api/v1/crm/timeline/"

#: Ҳисобкунакҳо: constraint-ҳои ягонагӣ (телефони контакт, рақами объект,
#: рақами банд) такрорро манъ мекунанд, бинобар ин ҳар объект рақами худро мегирад.
_SEQ = {"phone": 0, "unit": 0, "reservation": 0}


def _allow_all(_code: str) -> bool:
    """Иҷозати «ҳама чиз мумкин» барои даъвати мустақими service дар тестҳо."""
    return True


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role, *, status=Membership.Status.ACTIVE):
    membership = Membership.objects.create(company=company, user=user, status=status)
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _custom_role(company, code, permission_codes):
    """Нақши фармоишии ширкат бо маҷмӯи ДАҚИҚи иҷозатҳо.

    Барои гейти «яке аз ду иҷозат кофист» лозим аст: ҳеҷ нақши системавӣ
    ``crm_lead.view``-ро БЕ ``crm_contact.view`` надорад, бинобар ин бе нақши
    махсус шарти воқеӣ санҷида намешуд.
    """
    role = Role.objects.create(
        company=company, code=code, name=code, is_system=False, is_custom=True
    )
    for permission_code in permission_codes:
        RolePermission.objects.create(
            role=role, permission=Permission.objects.get(code=permission_code)
        )
    return role


def _contact(company, **extra):
    _SEQ["phone"] += 1
    return CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Тест",
        last_name="Муштарӣ",
        display_name=extra.pop("display_name", "Тест Муштарӣ"),
        primary_phone=extra.pop("primary_phone", f"99294000{_SEQ['phone']:04d}"),
        **extra,
    )


def _unit(company, *, status=Unit.Status.AVAILABLE, **extra):
    _SEQ["unit"] += 1
    tag = f"T{_SEQ['unit']}"
    project = Project.objects.create(company=company, name=tag, code=tag)
    building = Building.objects.create(company=company, project=project, name=tag, code=tag)
    defaults = {
        "number": tag,
        "floor_number": 3,
        "rooms": 2,
        "bedrooms": 1,
        "total_area": Decimal("64.50"),
        "currency": "TJS",
        "base_price": Decimal("120000.00"),
        "final_price": Decimal("100000.00"),
        "current_price": Decimal("100000.00"),
    }
    defaults.update(extra)
    return Unit.objects.create(
        company=company, project=project, building=building, status=status, **defaults
    )


def _lead(company, *, contact=None, actor=None, **extra):
    """Lead + сатри ибтидоии таърих (ҳамон коре, ки ``perform_create`` мекунад)."""
    lead = Lead.objects.create(
        company=company,
        contact=contact or _contact(company),
        status=Lead.Status.NEW,
        title=extra.pop("title", "Lead-и тестӣ"),
        currency="TJS",
        **extra,
    )
    LeadStatusHistory.objects.create(
        company=company,
        lead=lead,
        from_status="",
        to_status=lead.status,
        source=CRMHistorySource.API,
        changed_by=actor,
    )
    return lead


def _lead_transition(lead, *, to_status, actor=None):
    return LeadStatusHistory.objects.create(
        company=lead.company,
        lead=lead,
        from_status=lead.status,
        to_status=to_status,
        source=CRMHistorySource.API,
        changed_by=actor,
    )


def _opportunity(company, *, contact=None, lead=None, actor=None):
    ensure_system_deal_stages(company)
    stage = DealStage.objects.get(company=company, code=DealStage.Code.NEW)
    opportunity = Opportunity.objects.create(
        company=company,
        lead=lead,
        contact=contact or (lead.contact if lead is not None else _contact(company)),
        stage=stage,
        status=Opportunity.Status.OPEN,
        title="Deal-и тестӣ",
        currency="TJS",
        stage_entered_at=timezone.now(),
    )
    OpportunityStageHistory.objects.create(
        company=company,
        opportunity=opportunity,
        from_stage=None,
        to_stage=stage,
        from_status="",
        to_status=opportunity.status,
        source=CRMHistorySource.API,
        changed_by=actor,
    )
    return opportunity


def _stage_move(opportunity, *, code, actor=None):
    to_stage = DealStage.objects.get(company=opportunity.company, code=code)
    return OpportunityStageHistory.objects.create(
        company=opportunity.company,
        opportunity=opportunity,
        from_stage=opportunity.stage,
        to_stage=to_stage,
        from_status=opportunity.status,
        to_status=opportunity.status,
        source=CRMHistorySource.API,
        changed_by=actor,
    )


def _interest(company, *, contact, unit=None, opportunity=None, actor=None):
    """Таваҷҷуҳ тавассути ҳамон қабати service (сатри таърих ҳам сохта мешавад)."""
    interest, _warnings = interests.create_interest(
        company=company,
        contact=contact,
        unit=unit or _unit(company),
        opportunity=opportunity,
        actor=actor,
        has_permission=_allow_all,
    )
    return interest


def _activity_type(company, code=ActivityType.Code.CALL):
    obj, _created = ActivityType.objects.get_or_create(
        company=company, code=code, defaults={"name": "Занг"}
    )
    return obj


def _activity(company, *, contact=None, actor=None, **extra):
    return CRMActivity.objects.create(
        company=company,
        contact=contact or _contact(company),
        activity_type=_activity_type(company),
        subject=extra.pop("subject", "Занг ба муштарӣ"),
        created_by=actor,
        **extra,
    )


def _note(company, *, contact=None, actor=None, **extra):
    return CRMNote.objects.create(
        company=company,
        contact=contact or _contact(company),
        body=extra.pop("body", "Муштарӣ занг зад."),
        created_by=actor,
        **extra,
    )


def _showing(company, *, contact=None, unit=None, actor=None, **extra):
    """Намоиш + (ҳангоми ҳолати ғайри-``scheduled``) сатри гузариши таърих.

    Ҳамон қоидаи ``_reservation``: пас аз пайдо шудани ``ShowingStatusHistory``
    гузаришҳо МАҲЗ аз ҷадвали таърих ба timeline меоянд ва ``collect_showings``
    ҳолати ҷориро дигар такрор намекунад (ниг. docstring-и он). Бинобар ин сатри
    бе таърих гузошташуда воқеан ҳам набояд гузариш эълон кунад.
    """
    start = extra.pop("scheduled_start", timezone.now() + timedelta(days=1))
    status = extra.pop("status", PropertyShowing.Status.SCHEDULED)
    showing = PropertyShowing.objects.create(
        company=company,
        contact=contact or _contact(company),
        unit=unit or _unit(company),
        scheduled_start=start,
        scheduled_end=start + timedelta(hours=1),
        status=status,
        created_by=actor,
        **extra,
    )
    if status != PropertyShowing.Status.SCHEDULED:
        ShowingStatusHistory.objects.create(
            company=company,
            showing=showing,
            from_status=PropertyShowing.Status.SCHEDULED,
            to_status=status,
            source=CRMHistorySource.API,
            changed_by=actor,
        )
    return showing


def _reservation(company, *, contact=None, unit=None, actor=None, to_status=None):
    """Банд + сатри ибтидоии таърих (ва ихтиёран як гузариш)."""
    _SEQ["reservation"] += 1
    reservation = Reservation.objects.create(
        company=company,
        reservation_number=f"RES-TEST-{_SEQ['reservation']:05d}",
        contact=contact or _contact(company),
        unit=unit or _unit(company),
        status=Reservation.Status.ACTIVE,
        currency="TJS",
    )
    ReservationStatusHistory.objects.create(
        company=company,
        reservation=reservation,
        from_status="",
        to_status=Reservation.Status.ACTIVE,
        source=CRMHistorySource.API,
        changed_by=actor,
    )
    if to_status is not None:
        ReservationStatusHistory.objects.create(
            company=company,
            reservation=reservation,
            from_status=Reservation.Status.ACTIVE,
            to_status=to_status,
            source=CRMHistorySource.API,
            changed_by=actor,
        )
    return reservation


def _at(model, pk, moment):
    """``created_at``-и сатрро ба лаҳзаи дақиқ мегузорад.

    ``auto_now_add`` дар ``create()`` нодида гирифта намешавад, бинобар ин
    вақти дақиқ танҳо бо ``UPDATE``-и мустақим гузошта мешавад (он ҳимояи
    append-only-и сатҳи Python-ро низ убур мекунад — ин маҳз коре аст, ки барои
    сохтани баробарии вақт лозим аст).
    """
    model.objects.filter(pk=pk).update(created_at=moment)


def _get(client, **params):
    return client.get(URL, params or None)


def _body(client, **params):
    resp = _get(client, **params)
    assert resp.status_code == 200, resp.json()
    return resp.json()


def _types(body):
    return [row["event_type"] for row in body["results"]]


def _keys(body):
    """Калиди ягонаи сатр — маҳз ҳамин барои санҷиши саҳифабандӣ лозим аст."""
    return [(row["event_type"], row["subject"]["id"]) for row in body["results"]]


def _error(response):
    return response.json()["error"]


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    """Сатилҳои throttle байни тестҳо тақсим нашаванд (LocMemCache муштарак аст)."""
    cache.clear()
    yield
    cache.clear()


# =============================================================================
# A) Ҷамъоварӣ аз ҳар сарчашма
# =============================================================================
def test_contact_creation_appears(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company, display_name="Ҷамшед Раҳимов")
    body = _body(auth_client(owner, company), contact=str(contact.id))
    assert _types(body) == ["contact.created"]
    row = body["results"][0]
    assert row["subject"] == {"type": "contact", "id": str(contact.id)}
    assert "Ҷамшед Раҳимов" in row["summary"]


def test_contact_update_appears_only_after_a_real_edit(make_company, auth_client):
    """``updated_at``-и танҳо кофӣ нест — сигнали таҳрир ``row_version`` аст.

    ``auto_now`` ҳамеша чанд микросония аз ``auto_now_add`` дертар аст, бинобар
    ин бе ин шарт ҲАР контакт рӯйдоди дурӯғи «навсозӣ» мегирифт.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    client = auth_client(owner, company)
    assert _types(_body(client, contact=str(contact.id))) == ["contact.created"]

    CRMContact.objects.filter(pk=contact.pk).update(
        row_version=2, updated_by=owner, updated_at=timezone.now() + timedelta(minutes=5)
    )
    assert _types(_body(client, contact=str(contact.id))) == [
        "contact.updated",
        "contact.created",
    ]


def test_lead_history_is_collected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company, actor=owner)
    created_row = LeadStatusHistory.objects.get(lead=lead)
    moved_row = _lead_transition(lead, to_status=Lead.Status.QUALIFIED, actor=owner)
    # Вақт ошкоро гузошта мешавад: соати система (махсусан дар Windows)
    # ҳалнокии ~15 мс дорад ва ду сатри пайдарпай метавонанд ``created_at``-и
    # АЙНАН якхела гиранд — он гоҳ тартиб бо шикастани баробарӣ муайян мешуд ва
    # ин тест на пайдарпайии вақт, балки алифборо месанҷид.
    _at(LeadStatusHistory, created_row.pk, timezone.now() - timedelta(hours=2))
    _at(LeadStatusHistory, moved_row.pk, timezone.now() - timedelta(hours=1))

    body = _body(auth_client(owner, company), lead=str(lead.id))
    assert _types(body) == ["lead.qualified", "lead.created"]
    assert body["results"][0]["subject"] == {"type": "lead", "id": str(lead.id)}


def test_opportunity_history_is_collected(make_company, auth_client):
    """Коди марҳила ба ``event_type`` НАМЕБАРОЯД — он луғати аз они ширкат аст."""
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company, actor=owner)
    created_row = OpportunityStageHistory.objects.get(opportunity=opportunity)
    moved_row = _stage_move(opportunity, code=DealStage.Code.NEGOTIATION, actor=owner)
    _at(OpportunityStageHistory, created_row.pk, timezone.now() - timedelta(hours=2))
    _at(OpportunityStageHistory, moved_row.pk, timezone.now() - timedelta(hours=1))

    body = _body(auth_client(owner, company), opportunity=str(opportunity.id))
    assert _types(body) == ["opportunity.stage_changed", "opportunity.created"]
    assert body["results"][0]["metadata"]["to_stage_id"]


def test_unit_interest_history_is_collected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    opportunity = _opportunity(company, contact=contact, actor=owner)
    interest = _interest(company, contact=contact, opportunity=opportunity, actor=owner)
    interests.make_primary(interest=interest, expected_version=interest.row_version, actor=owner)

    body = _body(auth_client(owner, company), event_type="unit_interest.made_primary")
    assert body["count"] == 1
    assert body["results"][0]["subject"] == {"type": "unit_interest", "id": str(interest.id)}


def test_activity_creation_is_collected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    activity = _activity(company, contact=contact, actor=owner, subject="Занги аввал")
    body = _body(auth_client(owner, company), contact=str(contact.id))
    row = next(item for item in body["results"] if item["event_type"] == "activity.created")
    assert row["subject"] == {"type": "activity", "id": str(activity.id)}
    assert "Занги аввал" in row["summary"]


def test_note_creation_is_collected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    note = _note(company, contact=contact, actor=owner, body="Ваъдаи тахфиф додем.")
    body = _body(auth_client(owner, company), contact=str(contact.id))
    row = next(item for item in body["results"] if item["event_type"] == "note.created")
    assert row["subject"] == {"type": "note", "id": str(note.id)}
    assert "Ваъдаи тахфиф" in row["summary"]


def test_showing_creation_and_transition_are_collected(make_company, auth_client):
    """Намоиш ҳам «таъин шуд» ва ҳам ҳолати ҷории худро медиҳад."""
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    showing = _showing(
        company, contact=contact, actor=owner, status=PropertyShowing.Status.COMPLETED
    )
    body = _body(auth_client(owner, company), contact=str(contact.id))
    types = _types(body)
    assert "showing.created" in types
    assert "showing.completed" in types
    row = next(item for item in body["results"] if item["event_type"] == "showing.completed")
    assert row["subject"] == {"type": "showing", "id": str(showing.id)}


def test_reservation_history_is_collected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    reservation = _reservation(
        company, contact=contact, actor=owner, to_status=Reservation.Status.CONFIRMED
    )
    rows = ReservationStatusHistory.objects.filter(reservation=reservation)
    _at(
        ReservationStatusHistory,
        rows.get(from_status="").pk,
        timezone.now() - timedelta(hours=2),
    )
    _at(
        ReservationStatusHistory,
        rows.get(to_status=Reservation.Status.CONFIRMED).pk,
        timezone.now() - timedelta(hours=1),
    )

    body = _body(auth_client(owner, company), reservation=str(reservation.id))
    assert _types(body) == ["reservation.confirmed", "reservation.created"]
    assert body["results"][0]["subject"] == {"type": "reservation", "id": str(reservation.id)}


def test_all_sources_land_in_one_feed(make_company, auth_client):
    """Лентаи ягона — ҳамаи сарчашмаҳо дар ЯК ҷавоб."""
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    lead = _lead(company, contact=contact, actor=owner)
    opportunity = _opportunity(company, contact=contact, lead=lead, actor=owner)
    _interest(company, contact=contact, opportunity=opportunity, actor=owner)
    _activity(company, contact=contact, actor=owner)
    _note(company, contact=contact, actor=owner)
    _showing(company, contact=contact, actor=owner)
    _reservation(company, contact=contact, actor=owner)

    body = _body(auth_client(owner, company))
    assert set(_types(body)) >= {
        "contact.created",
        "lead.created",
        "opportunity.created",
        "unit_interest.created",
        "activity.created",
        "note.created",
        "showing.created",
        "reservation.created",
    }


# =============================================================================
# B) Тартиби детерминистӣ
# =============================================================================
def test_feed_is_sorted_by_time_descending(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    base = timezone.now() - timedelta(days=3)
    first = _note(company, contact=contact, actor=owner, body="як")
    second = _note(company, contact=contact, actor=owner, body="ду")
    third = _note(company, contact=contact, actor=owner, body="се")
    _at(CRMNote, first.pk, base)
    _at(CRMNote, second.pk, base + timedelta(hours=1))
    _at(CRMNote, third.pk, base + timedelta(hours=2))

    body = _body(auth_client(owner, company), event_type="note.created")
    assert [row["subject"]["id"] for row in body["results"]] == [
        str(third.id),
        str(second.id),
        str(first.id),
    ]


def test_two_identical_requests_give_the_identical_order(make_company, auth_client):
    """*** Ду даъват — АЙНАН як тартиб, ҳатто ҳангоми баробарии вақт. ***"""
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    moment = timezone.now() - timedelta(days=1)
    for index in range(6):
        note = _note(company, contact=contact, actor=owner, body=f"ёддошти {index}")
        _at(CRMNote, note.pk, moment)
    lead = _lead(company, contact=contact, actor=owner)
    _at(LeadStatusHistory, LeadStatusHistory.objects.get(lead=lead).pk, moment)
    _at(CRMContact, contact.pk, moment)

    client = auth_client(owner, company)
    assert _keys(_body(client)) == _keys(_body(client))


def test_ties_are_broken_by_event_type_then_subject_id(make_company, auth_client):
    """Ҳангоми баробарии ``occurred_at`` тартиб маҳз ``(event_type, subject.id)`` аст."""
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    moment = timezone.now() - timedelta(days=1)
    for index in range(5):
        note = _note(company, contact=contact, actor=owner, body=f"ёддошти {index}")
        _at(CRMNote, note.pk, moment)
    lead = _lead(company, contact=contact, actor=owner)
    _at(LeadStatusHistory, LeadStatusHistory.objects.get(lead=lead).pk, moment)
    _at(CRMContact, contact.pk, moment)

    keys = _keys(_body(auth_client(owner, company)))
    assert keys == sorted(keys)
    # Ҳамаи се навъ воқеан дар лента ҳастанд — вагарна тест чизе намесанҷид.
    assert {key[0] for key in keys} == {"contact.created", "lead.created", "note.created"}


def test_order_is_stable_across_pages(make_company, auth_client):
    """Тартиби пурра = пайвасти саҳифаҳо; ин шарти саҳифабандии дуруст аст."""
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    moment = timezone.now() - timedelta(days=1)
    for index in range(9):
        note = _note(company, contact=contact, actor=owner, body=f"ёддошти {index}")
        _at(CRMNote, note.pk, moment)

    client = auth_client(owner, company)
    full = _keys(_body(client, page_size=100))
    paged = _keys(_body(client, page_size=4)) + _keys(_body(client, page_size=4, page=2))
    assert paged == full[: len(paged)]


# =============================================================================
# C) Саҳифабандӣ ва count
# =============================================================================
def test_pagination_neither_duplicates_nor_drops_rows(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    moment = timezone.now() - timedelta(days=1)
    for index in range(12):
        note = _note(company, contact=contact, actor=owner, body=f"ёддошти {index}")
        _at(CRMNote, note.pk, moment)

    client = auth_client(owner, company)
    first = _body(client, page_size=5)
    expected = first["count"]
    assert expected == 13  # 12 ёддошт + сохта шудани контакт

    collected = []
    page = 1
    while True:
        body = _body(client, page_size=5, page=page)
        collected.extend(_keys(body))
        if not body["next"]:
            break
        page += 1

    assert len(collected) == expected
    assert len(set(collected)) == expected
    assert set(collected) == set(_keys(_body(client, page_size=100)))


def test_count_matches_the_number_of_visible_rows(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    _note(company, contact=contact, actor=owner)
    _note(company, contact=contact, actor=owner)
    body = _body(auth_client(owner, company), contact=str(contact.id))
    assert body["count"] == 3
    assert len(body["results"]) == 3
    assert body["next"] is None


# =============================================================================
# D) Филтрҳо — ҳар кадом алоҳида
# =============================================================================
def test_filter_by_contact(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    wanted = _contact(company)
    other = _contact(company)
    _note(company, contact=wanted, actor=owner)
    _note(company, contact=other, actor=owner)

    body = _body(auth_client(owner, company), contact=str(wanted.id))
    assert body["count"] == 2  # contact.created + note.created
    assert {row["subject"]["type"] for row in body["results"]} == {"contact", "note"}


def test_filter_by_lead(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    lead = _lead(company, contact=contact, actor=owner)
    _lead(company, contact=_contact(company), actor=owner)
    _note(company, contact=contact, lead=lead, actor=owner)

    body = _body(auth_client(owner, company), lead=str(lead.id))
    assert set(_types(body)) == {"lead.created", "note.created"}
    assert body["count"] == 2


def test_filter_by_opportunity(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    opportunity = _opportunity(company, contact=contact, actor=owner)
    _opportunity(company, actor=owner)
    _interest(company, contact=contact, opportunity=opportunity, actor=owner)

    body = _body(auth_client(owner, company), opportunity=str(opportunity.id))
    assert set(_types(body)) == {"opportunity.created", "unit_interest.created"}
    assert body["count"] == 2


def test_filter_by_reservation(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    reservation = _reservation(company, actor=owner)
    _reservation(company, actor=owner)

    body = _body(auth_client(owner, company), reservation=str(reservation.id))
    assert _types(body) == ["reservation.created"]
    assert body["results"][0]["subject"]["id"] == str(reservation.id)


def test_filter_by_unit(make_company, auth_client):
    """Филтри объект танҳо сарчашмаҳои ба объект пайвастро мегузаронад."""
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    unit = _unit(company)
    _interest(company, contact=contact, unit=unit, actor=owner)
    _showing(company, contact=contact, unit=unit, actor=owner)
    _reservation(company, contact=contact, unit=_unit(company), actor=owner)
    _note(company, contact=contact, actor=owner)

    body = _body(auth_client(owner, company), unit=str(unit.id))
    assert set(_types(body)) == {"unit_interest.created", "showing.created"}
    assert body["count"] == 2


def test_filter_by_event_type(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    _note(company, contact=contact, actor=owner)
    _activity(company, contact=contact, actor=owner)

    body = _body(auth_client(owner, company), event_type="note.created")
    assert _types(body) == ["note.created"]
    assert body["count"] == 1


def test_filter_by_actor(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    contact = _contact(company)
    _note(company, contact=contact, actor=agent, body="аз агент")
    _note(company, contact=contact, actor=owner, body="аз соҳиб")

    body = _body(auth_client(owner, company), actor=str(agent.id))
    assert _types(body) == ["note.created"]
    assert body["results"][0]["actor"]["id"] == str(agent.id)


def test_filter_by_date_from(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    old = _note(company, contact=contact, actor=owner, body="кӯҳна")
    fresh = _note(company, contact=contact, actor=owner, body="нав")
    _at(CRMNote, old.pk, timezone.now() - timedelta(days=10))
    _at(CRMNote, fresh.pk, timezone.now() - timedelta(days=1))

    border = (timezone.now() - timedelta(days=5)).isoformat()
    body = _body(auth_client(owner, company), event_type="note.created", date_from=border)
    assert [row["subject"]["id"] for row in body["results"]] == [str(fresh.id)]


def test_filter_by_date_to(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    old = _note(company, contact=contact, actor=owner, body="кӯҳна")
    fresh = _note(company, contact=contact, actor=owner, body="нав")
    _at(CRMNote, old.pk, timezone.now() - timedelta(days=10))
    _at(CRMNote, fresh.pk, timezone.now() - timedelta(days=1))

    border = (timezone.now() - timedelta(days=5)).isoformat()
    body = _body(auth_client(owner, company), event_type="note.created", date_to=border)
    assert [row["subject"]["id"] for row in body["results"]] == [str(old.id)]


def test_reversed_date_range_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    resp = _get(
        auth_client(owner, company),
        date_from=timezone.now().isoformat(),
        date_to=(timezone.now() - timedelta(days=1)).isoformat(),
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["code"] == "validation_error"


def test_unknown_event_type_returns_an_empty_feed(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    _note(company, contact=_contact(company), actor=owner)
    body = _body(auth_client(owner, company), event_type="note.exploded")
    assert body["count"] == 0
    assert body["results"] == []


# =============================================================================
# E) Изолятсияи tenant
# =============================================================================
def test_feed_is_tenant_scoped(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    _note(company_a, contact=_contact(company_a), actor=owner_a)
    _note(company_b, contact=_contact(company_b), actor=None)
    _reservation(company_b, actor=None)

    body = _body(auth_client(owner_a, company_a))
    assert body["count"] == 2  # танҳо контакт ва ёддошти ширкати A
    assert set(_types(body)) == {"contact.created", "note.created"}


def test_foreign_contact_filter_returns_nothing(make_company, auth_client):
    """ID-и ширкати дигар лентаро холӣ мемонад, на маълумоти бегона."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    foreign = _contact(company_b)
    _note(company_b, contact=foreign, actor=None)

    body = _body(auth_client(owner_a, company_a), contact=str(foreign.id))
    assert body["count"] == 0


# =============================================================================
# F) Рӯйдоди ХУСУСӢ
# =============================================================================
def _private_env(make_company, make_user):
    """Ширкат бо як фаъолият ва як ёддошти ХУСУСӢ-и агенти якум."""
    company, owner, _ = make_company("Acme", slug="acme")
    author = make_user("author@example.com")
    assignee = make_user("assignee@example.com")
    stranger = make_user("stranger@example.com")
    for user in (author, assignee, stranger):
        _member(company, user, "sales_agent")
    contact = _contact(company)
    activity = _activity(
        company,
        contact=contact,
        actor=author,
        assigned_to=assignee,
        is_private=True,
        subject="Гуфтугӯи махфӣ",
    )
    note = _note(
        company, contact=contact, actor=author, is_private=True, body="Шарти махфии тахфиф."
    )
    return company, owner, author, assignee, stranger, contact, activity, note


def test_private_rows_are_absent_for_a_stranger(make_company, make_user, auth_client):
    """*** Барои бегона сатри хусусӣ «пинҳон» нест — он УМУМАН нест. ***"""
    company, _owner, _author, _assignee, stranger, contact, _a, _n = _private_env(
        make_company, make_user
    )
    body = _body(auth_client(stranger, company), contact=str(contact.id))
    assert _types(body) == ["contact.created"]


def test_private_rows_do_not_inflate_count(make_company, make_user, auth_client):
    """``count``-и «зиёдтар аз натиҷа» худ канали ихроҷи маълумот аст."""
    company, _owner, author, _assignee, stranger, contact, _a, _n = _private_env(
        make_company, make_user
    )
    stranger_body = _body(auth_client(stranger, company), contact=str(contact.id))
    author_body = _body(auth_client(author, company), contact=str(contact.id))
    assert stranger_body["count"] == 1
    assert author_body["count"] == 3
    assert len(stranger_body["results"]) == stranger_body["count"]


def test_author_sees_own_private_rows(make_company, make_user, auth_client):
    company, _owner, author, _assignee, _stranger, contact, activity, note = _private_env(
        make_company, make_user
    )
    body = _body(auth_client(author, company), contact=str(contact.id))
    subjects = {row["subject"]["id"] for row in body["results"]}
    assert str(activity.id) in subjects
    assert str(note.id) in subjects


def test_assignee_sees_the_private_activity(make_company, make_user, auth_client):
    """Иҷрокунандаи фаъолият онро мебинад — вале ёддошти бегонаро НЕ."""
    company, _owner, _author, assignee, _stranger, contact, activity, note = _private_env(
        make_company, make_user
    )
    body = _body(auth_client(assignee, company), contact=str(contact.id))
    subjects = {row["subject"]["id"] for row in body["results"]}
    assert str(activity.id) in subjects
    assert str(note.id) not in subjects


def test_activity_view_private_permission_reveals_the_row(make_company, make_user, auth_client):
    company, _owner, _author, _assignee, _stranger, contact, activity, note = _private_env(
        make_company, make_user
    )
    watcher = make_user("watcher@example.com")
    _custom_role(company, "activity-watch", ["crm_contact.view", "crm_activity.view_private"])
    _member(company, watcher, "activity-watch")

    body = _body(auth_client(watcher, company), contact=str(contact.id))
    subjects = {row["subject"]["id"] for row in body["results"]}
    assert str(activity.id) in subjects
    assert str(note.id) not in subjects


def test_note_view_private_permission_reveals_the_row(make_company, make_user, auth_client):
    company, _owner, _author, _assignee, _stranger, contact, activity, note = _private_env(
        make_company, make_user
    )
    watcher = make_user("notewatch@example.com")
    _custom_role(company, "note-watch", ["crm_contact.view", "crm_note.view_private"])
    _member(company, watcher, "note-watch")

    body = _body(auth_client(watcher, company), contact=str(contact.id))
    subjects = {row["subject"]["id"] for row in body["results"]}
    assert str(note.id) in subjects
    assert str(activity.id) not in subjects


def test_public_rows_stay_visible_to_everyone(make_company, make_user, auth_client):
    """Қоидаи махфият танҳо ба ``is_private=True`` дахл дорад."""
    company, _owner, _author, _assignee, stranger, contact, _a, _n = _private_env(
        make_company, make_user
    )
    _note(company, contact=contact, actor=None, body="ёддошти оддӣ")
    body = _body(auth_client(stranger, company), contact=str(contact.id))
    assert set(_types(body)) == {"contact.created", "note.created"}
    assert body["count"] == 2


# =============================================================================
# G) Гейти иҷозат
# =============================================================================
def test_timeline_requires_one_of_the_view_permissions(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    employee = make_user("employee@example.com")
    _member(company, employee, "employee")  # иҷозатҳои CRM надорад
    resp = _get(auth_client(employee, company))
    assert resp.status_code == 403, resp.json()
    details = _error(resp)["details"]
    assert details["required_permission"] == "crm_contact.view"
    assert details["required_any_of"] == ["crm_contact.view", "crm_lead.view"]


def test_contact_view_permission_alone_is_enough(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    _note(company, contact=_contact(company), actor=None)
    user = make_user("contactonly@example.com")
    _custom_role(company, "contact-only", ["crm_contact.view"])
    _member(company, user, "contact-only")
    assert _body(auth_client(user, company))["count"] == 2


def test_lead_view_permission_alone_is_enough(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    _note(company, contact=_contact(company), actor=None)
    user = make_user("leadonly@example.com")
    _custom_role(company, "lead-only", ["crm_lead.view"])
    _member(company, user, "lead-only")
    assert _body(auth_client(user, company))["count"] == 2


def test_anonymous_request_is_rejected(make_company, api):
    make_company("Acme", slug="acme")
    assert api.get(URL).status_code == 401


# =============================================================================
# H) Шакли ҷавоб ва throttle
# =============================================================================
def test_row_shape_is_the_single_contract(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    _note(company, contact=contact, actor=owner)
    row = _body(auth_client(owner, company), event_type="note.created")["results"][0]
    assert set(row) == {"event_type", "occurred_at", "actor", "subject", "summary", "metadata"}
    assert set(row["actor"]) == {"id", "display_name"}
    assert set(row["subject"]) == {"type", "id"}
    assert row["actor"]["display_name"] == owner.email  # ном холӣ -> email
    assert isinstance(row["metadata"], dict)
    assert row["summary"]


def test_actor_is_null_for_a_system_row(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    _note(company, contact=contact, actor=None)
    row = _body(auth_client(owner, company), event_type="note.created")["results"][0]
    assert row["actor"] is None


def test_timeline_is_rate_limited_by_crm_read(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    config = dict(dj_settings.REST_FRAMEWORK)
    config["DEFAULT_THROTTLE_RATES"] = {**config["DEFAULT_THROTTLE_RATES"], "crm_read": "1/min"}
    with override_settings(REST_FRAMEWORK=config):
        assert _get(client).status_code == 200
        resp = _get(client)
        assert resp.status_code == 429, resp.json()
        assert _error(resp)["code"] == "rate_limited"


# =============================================================================
# I) Шумораи query — ҳимояи N+1
# =============================================================================
def _query_count(client) -> int:
    with CaptureQueriesContext(connection) as captured:
        response = client.get(URL)
    assert response.status_code == 200, response.json()
    return len(captured)


def test_query_count_does_not_grow_with_the_number_of_events(make_company, auth_client):
    """*** Шумораи query аз шумораи РӮЙДОДҲО вобаста НЕСТ. ***

    Ҳадди боло кофӣ нест: сарчашмаи бе ``select_related`` метавонад зери ҳад
    монад ва ҳамоно N+1 дошта бошад. Барои ҳамин ду ҳолати ГУНОГУН чен шуда,
    бо ҳам МУҚОИСА мешаванд.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    lead = _lead(company, contact=contact, actor=owner)
    opportunity = _opportunity(company, contact=contact, lead=lead, actor=owner)
    _interest(company, contact=contact, opportunity=opportunity, actor=owner)
    _showing(company, contact=contact, actor=owner)
    _reservation(company, contact=contact, actor=owner)

    client = auth_client(owner, company)
    counts: dict[int, int] = {}
    for size in (10, 50):
        while CRMNote.objects.filter(company=company).count() < size:
            _note(company, contact=contact, actor=owner)
        _query_count(client)  # гармкунӣ — кэши import/схема ба ченак наафтад
        counts[size] = _query_count(client)

    assert counts[10] == counts[50], counts


def test_query_count_stays_flat_for_a_filtered_feed(make_company, auth_client):
    """Ҳамон кафолат барои лентаи филтршуда — филтр N+1-и навро намеорад."""
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    client = auth_client(owner, company)

    def measure() -> int:
        with CaptureQueriesContext(connection) as captured:
            response = client.get(URL, {"contact": str(contact.id)})
        assert response.status_code == 200, response.json()
        return len(captured)

    for _ in range(10):
        _note(company, contact=contact, actor=owner)
    measure()
    small = measure()
    for _ in range(40):
        _note(company, contact=contact, actor=owner)
    assert measure() == small
