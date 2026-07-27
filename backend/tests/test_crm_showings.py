"""Phase 3 — PropertyShowing: матритса, ҷадвал, объект ва талаботи марҳилаи deal.

Ҳар тест ЯК кафолати мушаххасро мустаҳкам мекунад, то он бе огоҳӣ гум нашавад:
кадом гузариш иҷозат дорад ва кадом не, чаро ``outcome`` барои хотима ва
``reason`` барои бекоркунӣ/``no_show`` ҳатмист, чаро ``status`` дар ``PATCH``
тағйир намеёбад, чаро бархӯрди ҷадвал ОГОҲӢ аст (на манъ) ва чаро марҳилаи
``negotiation``-и deal маҳз намоиши АНҶОМЁФТА мехоҳад.

**Дар бораи URL.** Тестҳо URLconf-и ВОҚЕИИ лоиҳаро (``config.urls``) истифода
мебаранд — ҳамон ҷое ки ``apps/crm/urls.py`` васл мешавад. Router-и намоиш
(``apps/crm/urls_showings.py``) ба он ҳамроҳ карда мешавад, зеро васлкунии он
дар ``apps/crm/urls.py`` кори соҳиби он файл аст ва ин ҷо ба он даст расонида
намешавад. Ҳамин тарҳ ҳам ПЕШ аз васлкунӣ ва ҳам БАЪД аз он кор мекунад:
``urlpatterns``-и дукарата бехатар аст (аввалин мувофиқат ғолиб мешавад).
"""

from __future__ import annotations

from datetime import datetime, timedelta
from decimal import Decimal
from urllib.parse import quote

import pytest
from django.urls import include, path
from django.utils import timezone

from apps.common import exceptions as err
from apps.crm import services_showings as services
from apps.crm.models import (
    CRMContact,
    CRMHistorySource,
    DealStage,
    Lead,
    Opportunity,
    PropertyShowing,
    ShowingStatusHistory,
    UnitInterest,
)
from apps.crm.services_opportunities import (
    OVERRIDE_STAGE_REQUIREMENTS_PERMISSION,
    compute_weighted_value,
    ensure_system_deal_stages,
)
from apps.memberships.models import Membership
from apps.permissions.models import Permission, Role, RolePermission
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.properties.models import Building, Unit
from apps.reservations.models import Reservation
from config.urls import urlpatterns as _project_urlpatterns

urlpatterns = [*_project_urlpatterns, path("api/v1/", include("apps.crm.urls_showings"))]

pytestmark = [pytest.mark.django_db, pytest.mark.urls("tests.test_crm_showings")]

URL = "/api/v1/crm/showings/"
DEAL_URL = "/api/v1/crm/opportunities/"

#: ``uq_crm_contact_company_phone`` ва ``uq_unit_building_number`` такрорро манъ
#: мекунанд — ҳар объекти тест рақами худро мегирад.
_SEQ = {"phone": 0, "unit": 0}

S = PropertyShowing.Status

#: Ҳамаи ҷуфтҳои ИҶОЗАТДОДАШУДАи матритса — рӯйхат дастӣ навишта шудааст, то
#: тағйири тасодуфии ``showing_transitions()`` фавран дида шавад.
ALLOWED_PAIRS = [
    (S.SCHEDULED, S.CONFIRMED),
    (S.SCHEDULED, S.RESCHEDULED),
    (S.SCHEDULED, S.CANCELLED),
    (S.SCHEDULED, S.NO_SHOW),
    (S.SCHEDULED, S.COMPLETED),
    (S.CONFIRMED, S.COMPLETED),
    (S.CONFIRMED, S.RESCHEDULED),
    (S.CONFIRMED, S.CANCELLED),
    (S.CONFIRMED, S.NO_SHOW),
    (S.RESCHEDULED, S.SCHEDULED),
    (S.RESCHEDULED, S.CONFIRMED),
    (S.RESCHEDULED, S.CANCELLED),
    (S.NO_SHOW, S.RESCHEDULED),
]

#: Ҷуфтҳои МАНЪШУДА — ҳамаи боқимондаи матритса (6x6 = 36; 13 иҷозат, 23 манъ).
BLOCKED_PAIRS = [
    (S.SCHEDULED, S.SCHEDULED),
    (S.CONFIRMED, S.SCHEDULED),
    (S.CONFIRMED, S.CONFIRMED),
    (S.RESCHEDULED, S.RESCHEDULED),
    (S.RESCHEDULED, S.COMPLETED),
    (S.RESCHEDULED, S.NO_SHOW),
    (S.COMPLETED, S.SCHEDULED),
    (S.COMPLETED, S.CONFIRMED),
    (S.COMPLETED, S.RESCHEDULED),
    (S.COMPLETED, S.COMPLETED),
    (S.COMPLETED, S.CANCELLED),
    (S.COMPLETED, S.NO_SHOW),
    (S.CANCELLED, S.SCHEDULED),
    (S.CANCELLED, S.CONFIRMED),
    (S.CANCELLED, S.RESCHEDULED),
    (S.CANCELLED, S.COMPLETED),
    (S.CANCELLED, S.CANCELLED),
    (S.CANCELLED, S.NO_SHOW),
    (S.NO_SHOW, S.SCHEDULED),
    (S.NO_SHOW, S.CONFIRMED),
    (S.NO_SHOW, S.COMPLETED),
    (S.NO_SHOW, S.CANCELLED),
    (S.NO_SHOW, S.NO_SHOW),
]


def _allow_all(_code: str) -> bool:
    """Иҷозати «ҳама чиз мумкин» барои даъвати мустақими service дар тестҳо."""
    return True


def _deny_all(_code: str) -> bool:
    """Корбари бе ягон иҷозат."""
    return False


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role, *, status=Membership.Status.ACTIVE):
    membership = Membership.objects.create(company=company, user=user, status=status)
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _member_with_permissions(company, user, codes, *, role_code="custom"):
    """Узви дорои маҷмӯи ДАҚИҚи иҷозатҳо (нақши фармоишӣ)."""
    role = Role.objects.create(
        company=company, code=role_code, name=role_code, is_system=False, is_custom=True
    )
    for code in codes:
        RolePermission.objects.create(role=role, permission=Permission.objects.get(code=code))
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role_code)
    create_default_scope(membership, "company")
    return membership


def _contact(company, **extra):
    _SEQ["phone"] += 1
    return CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Тест",
        last_name="Муштарӣ",
        display_name=extra.pop("display_name", "Тест Муштарӣ"),
        primary_phone=extra.pop("primary_phone", f"99295000{_SEQ['phone']:04d}"),
        **extra,
    )


def _unit(company, *, status=Unit.Status.AVAILABLE):
    _SEQ["unit"] += 1
    tag = f"U{_SEQ['unit']}"
    project = Project.objects.create(company=company, name=tag, code=tag)
    building = Building.objects.create(company=company, project=project, name=tag, code=tag)
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        number=tag,
        status=status,
        base_price=Decimal("100000.00"),
        final_price=Decimal("100000.00"),
        current_price=Decimal("100000.00"),
    )


def _slot(offset_hours: int = 1, *, length_hours: int = 1):
    start = timezone.now() + timedelta(hours=offset_hours)
    return start, start + timedelta(hours=length_hours)


def _showing(company, *, actor=None, contact=None, unit=None, **extra):
    """Намоишро тавассути ҳамон қабати service месозад (на bypass-и ORM)."""
    start, end = _slot(extra.pop("offset_hours", 1))
    showing, _warnings = services.create_showing(
        company=company,
        contact=contact if contact is not None else _contact(company),
        unit=unit if unit is not None else _unit(company),
        scheduled_start=extra.pop("scheduled_start", start),
        scheduled_end=extra.pop("scheduled_end", end),
        actor=actor,
        **extra,
    )
    return showing


def _to_status(showing, to_status, **extra):
    """Намоишро ба ҳолати лозима мебарад (барои омодасозии тест)."""
    start, end = _slot(30)
    showing, _history, _warnings = services.change_showing_status(
        showing=showing,
        to_status=to_status,
        expected_version=extra.pop("expected_version", showing.row_version),
        reason=extra.pop("reason", "сабаби тестӣ"),
        outcome=extra.pop("outcome", "натиҷаи тестӣ"),
        scheduled_start=extra.pop("scheduled_start", start),
        scheduled_end=extra.pop("scheduled_end", end),
        **extra,
    )
    return showing


def _stage(company, code):
    ensure_system_deal_stages(company)
    return DealStage.objects.get(company=company, code=code)


def _opportunity(company, *, contact=None, stage_code=DealStage.Code.NEW):
    stage = _stage(company, stage_code)
    return Opportunity.objects.create(
        company=company,
        contact=contact or _contact(company),
        stage=stage,
        status=Opportunity.Status.OPEN,
        stage_entered_at=timezone.now(),
        title="Deal-и тестӣ",
        estimated_value=Decimal("100000.00"),
        probability_percent=35,
        weighted_value=compute_weighted_value(Decimal("100000.00"), 35),
        currency="TJS",
    )


def _post(client, showing, action, body):
    return client.post(f"{URL}{showing.id}/{action}/", body, format="json")


def _move(client, opportunity, code, **extra):
    stage = _stage(opportunity.company, code)
    body = {"to_stage": str(stage.id), "expected_version": opportunity.row_version}
    body.update(extra)
    return client.post(f"{DEAL_URL}{opportunity.id}/change-stage/", body, format="json")


def _error(response):
    return response.json()["error"]


def _missing(response):
    return {item["requirement"] for item in _error(response)["details"]["missing"]}


# --- A) матритсаи гузариш (функсияи тоза) ------------------------------------
@pytest.mark.parametrize(("from_status", "to_status"), ALLOWED_PAIRS)
def test_matrix_allows_documented_transitions(from_status, to_status):
    """Ҳар гузариши ҲУҶҶАТНОКШУДА дар матритса ҳаст."""
    assert to_status in services.allowed_showing_targets(from_status)


@pytest.mark.parametrize(("from_status", "to_status"), BLOCKED_PAIRS)
def test_matrix_blocks_undocumented_transitions(from_status, to_status):
    """Ҳар гузариши ҒАЙРИҲУҶҶАТӢ дар матритса НЕСТ."""
    assert to_status not in services.allowed_showing_targets(from_status)


def test_terminal_statuses_have_no_outgoing_transitions():
    """``completed``/``cancelled`` терминалӣанд — ``reopen`` умуман вуҷуд надорад."""
    for status in services.TERMINAL_STATUSES:
        assert services.allowed_showing_targets(status) == set()


def test_transition_requirements_are_declared():
    """``cancel``/``no_show`` сабаб, ``complete`` натиҷа талаб мекунад."""
    assert services.showing_transition_requires_reason(S.CANCELLED) is True
    assert services.showing_transition_requires_reason(S.NO_SHOW) is True
    assert services.showing_transition_requires_reason(S.COMPLETED) is False
    assert services.showing_transition_requires_outcome(S.COMPLETED) is True
    assert services.showing_transition_requires_outcome(S.CANCELLED) is False
    assert services.showing_transition_requires_schedule(S.RESCHEDULED) is True
    assert services.showing_transition_requires_schedule(S.SCHEDULED) is True
    assert services.showing_transition_requires_schedule(S.CONFIRMED) is False


def test_reschedule_target_flips_between_rescheduled_and_scheduled():
    """Аз ҳолати зинда -> ``rescheduled``; аз ``rescheduled`` -> ``scheduled``."""
    assert services.reschedule_target(S.SCHEDULED) == S.RESCHEDULED
    assert services.reschedule_target(S.CONFIRMED) == S.RESCHEDULED
    assert services.reschedule_target(S.NO_SHOW) == S.RESCHEDULED
    assert services.reschedule_target(S.RESCHEDULED) == S.SCHEDULED


# --- B) сохтан ---------------------------------------------------------------
def test_create_starts_as_scheduled_and_writes_history(make_company, auth_client):
    """Намоиш ҳамеша аз ``scheduled`` сар мешавад ва сатри аввали таърих дорад."""
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    unit = _unit(company)
    start, end = _slot()
    resp = auth_client(owner, company).post(
        URL,
        {
            "contact": str(contact.id),
            "unit": str(unit.id),
            "scheduled_start": start.isoformat(),
            "scheduled_end": end.isoformat(),
            "meeting_location": "Даромадгоҳи 2",
        },
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    body = resp.json()
    assert body["status"] == S.SCHEDULED
    assert body["row_version"] == 1
    assert body["warnings"] == []
    rows = ShowingStatusHistory.objects.filter(showing_id=body["id"])
    assert rows.count() == 1
    assert rows.first().from_status == ""
    assert rows.first().to_status == S.SCHEDULED
    assert rows.first().version_after == 1


def test_create_rejects_end_before_start(make_company, auth_client):
    """``scheduled_end < scheduled_start`` — хатои ВОЗЕҲ, на 500-и constraint."""
    company, owner, _ = make_company("Acme", slug="acme")
    start, _end = _slot()
    resp = auth_client(owner, company).post(
        URL,
        {
            "contact": str(_contact(company).id),
            "unit": str(_unit(company).id),
            "scheduled_start": start.isoformat(),
            "scheduled_end": (start - timedelta(minutes=30)).isoformat(),
        },
        format="json",
    )
    assert resp.status_code == 400, resp.json()
    payload = _error(resp)
    assert payload["code"] == "validation_error"
    assert payload["details"]["reason"] == "end_before_start"
    assert payload["details"]["field"] == "scheduled_end"
    assert PropertyShowing.objects.count() == 0


def test_create_rejects_cross_tenant_contact(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    start, end = _slot()
    resp = auth_client(owner_a, company_a).post(
        URL,
        {
            "contact": str(_contact(company_b).id),
            "unit": str(_unit(company_a).id),
            "scheduled_start": start.isoformat(),
            "scheduled_end": end.isoformat(),
        },
        format="json",
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["code"] == "cross_tenant_reference"
    assert PropertyShowing.objects.count() == 0


def test_create_rejects_agent_from_other_company(make_company, make_user, auth_client):
    """``assigned_agent`` бояд узви ФАЪОЛИ ҳамон ширкат бошад."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    outsider = make_user("outsider@example.com")
    _member(company_b, outsider, "sales_agent")
    start, end = _slot()
    resp = auth_client(owner_a, company_a).post(
        URL,
        {
            "contact": str(_contact(company_a).id),
            "unit": str(_unit(company_a).id),
            "assigned_agent": str(outsider.id),
            "scheduled_start": start.isoformat(),
            "scheduled_end": end.isoformat(),
        },
        format="json",
    )
    assert resp.status_code == 400, resp.json()
    payload = _error(resp)
    assert payload["code"] == "cross_tenant_reference"
    assert payload["details"]["field"] == "assigned_agent"
    assert PropertyShowing.objects.count() == 0


def test_create_rejects_inactive_member_as_agent(make_company, make_user):
    """Узви боздошташуда агенти намоиш шуда наметавонад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    suspended = make_user("suspended@example.com")
    _member(company, suspended, "sales_agent", status=Membership.Status.SUSPENDED)
    with pytest.raises(err.CrossTenantReference):
        _showing(company, assigned_agent=suspended)


def test_create_ignores_status_and_outcome_in_payload(make_company, auth_client):
    """``status``/``outcome`` дар serializer-и навишт нестанд."""
    company, owner, _ = make_company("Acme", slug="acme")
    start, end = _slot()
    resp = auth_client(owner, company).post(
        URL,
        {
            "contact": str(_contact(company).id),
            "unit": str(_unit(company).id),
            "scheduled_start": start.isoformat(),
            "scheduled_end": end.isoformat(),
            "status": S.COMPLETED,
            "outcome": "худам навиштам",
        },
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    assert resp.json()["status"] == S.SCHEDULED
    assert resp.json()["outcome"] == ""


def test_create_rejects_contact_that_does_not_match_the_deal(make_company, auth_client):
    """Як намоиш ду занҷири фурӯшро ба ҳам намечаспонад."""
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    start, end = _slot()
    resp = auth_client(owner, company).post(
        URL,
        {
            "contact": str(_contact(company).id),  # контакти БЕГОНА
            "unit": str(_unit(company).id),
            "opportunity": str(opportunity.id),
            "scheduled_start": start.isoformat(),
            "scheduled_end": end.isoformat(),
        },
        format="json",
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["details"]["reason"] == "opportunity_contact_mismatch"


# --- C) сатри худкори UnitInterest -------------------------------------------
def test_create_auto_creates_unit_interest_for_the_deal(make_company, auth_client):
    """*** Намоиш сатри ``UnitInterest``-и «viewed» месозад. ***"""
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    unit = _unit(company)
    start, end = _slot()
    resp = auth_client(owner, company).post(
        URL,
        {
            "contact": str(opportunity.contact_id),
            "unit": str(unit.id),
            "opportunity": str(opportunity.id),
            "scheduled_start": start.isoformat(),
            "scheduled_end": end.isoformat(),
        },
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    interests = UnitInterest.objects.filter(opportunity=opportunity, unit=unit)
    assert interests.count() == 1
    interest = interests.first()
    assert interest.interest_level == UnitInterest.InterestLevel.VIEWED
    assert interest.source == CRMHistorySource.SHOWING
    assert interest.is_active is True


def test_second_showing_does_not_duplicate_the_unit_interest(make_company):
    """Намоиши такрорӣ рӯйхати интихоби мизоҷро дубора намекунад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    unit = _unit(company)
    _showing(company, contact=opportunity.contact, unit=unit, opportunity=opportunity)
    _showing(
        company,
        contact=opportunity.contact,
        unit=unit,
        opportunity=opportunity,
        offset_hours=48,
    )
    assert UnitInterest.objects.filter(opportunity=opportunity, unit=unit).count() == 1


def test_existing_interest_level_is_not_downgraded_by_a_showing(make_company):
    """Дараҷаи аллакай баланд ба ``viewed`` паст зада намешавад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    unit = _unit(company)
    existing = UnitInterest.objects.create(
        company=company,
        opportunity=opportunity,
        contact=opportunity.contact,
        unit=unit,
        interest_level=UnitInterest.InterestLevel.PREFERRED,
        is_active=True,
    )
    _showing(company, contact=opportunity.contact, unit=unit, opportunity=opportunity)
    existing.refresh_from_db()
    assert existing.interest_level == UnitInterest.InterestLevel.PREFERRED
    assert UnitInterest.objects.filter(opportunity=opportunity, unit=unit).count() == 1


def test_showing_without_opportunity_creates_no_interest(make_company):
    """Бе deal таваҷҷуҳ маъно надорад — сатри «бесоҳиб» сохта намешавад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    _showing(company)
    assert UnitInterest.objects.count() == 0


# --- D) бархӯрди ҷадвал ------------------------------------------------------
def test_overlapping_showing_returns_a_warning_not_an_error(make_company, auth_client):
    """*** Бархӯрд ОГОҲӢ аст: агентҳо вохӯриҳои паиҳам доранд. ***"""
    company, owner, _ = make_company("Acme", slug="acme")
    start, end = _slot()
    first = _showing(company, assigned_agent=owner, scheduled_start=start, scheduled_end=end)
    resp = auth_client(owner, company).post(
        URL,
        {
            "contact": str(_contact(company).id),
            "unit": str(_unit(company).id),
            "assigned_agent": str(owner.id),
            "scheduled_start": (start + timedelta(minutes=30)).isoformat(),
            "scheduled_end": (end + timedelta(minutes=30)).isoformat(),
        },
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    warnings = resp.json()["warnings"]
    assert [item["code"] for item in warnings] == ["agent_schedule_overlap"]
    assert warnings[0]["showing_id"] == str(first.id)
    assert PropertyShowing.objects.count() == 2


def test_strict_turns_the_overlap_into_a_conflict(make_company, auth_client):
    """``strict=true`` -> ``activity_schedule_conflict`` (409)."""
    company, owner, _ = make_company("Acme", slug="acme")
    start, end = _slot()
    _showing(company, assigned_agent=owner, scheduled_start=start, scheduled_end=end)
    resp = auth_client(owner, company).post(
        URL,
        {
            "contact": str(_contact(company).id),
            "unit": str(_unit(company).id),
            "assigned_agent": str(owner.id),
            "scheduled_start": start.isoformat(),
            "scheduled_end": end.isoformat(),
            "strict": True,
        },
        format="json",
    )
    assert resp.status_code == 409, resp.json()
    payload = _error(resp)
    assert payload["code"] == "activity_schedule_conflict"
    assert payload["details"]["reason"] == "agent_busy"
    assert PropertyShowing.objects.count() == 1


def test_touching_slots_are_not_a_conflict(make_company):
    """10:00–11:00 ва 11:00–12:00 бархӯрд НЕСТАНД — ҷадвали пайдарпай мумкин."""
    company, owner, _ = make_company("Acme", slug="acme")
    start, end = _slot()
    _showing(company, assigned_agent=owner, scheduled_start=start, scheduled_end=end)
    second, warnings = services.create_showing(
        company=company,
        contact=_contact(company),
        unit=_unit(company),
        assigned_agent=owner,
        scheduled_start=end,
        scheduled_end=end + timedelta(hours=1),
        strict=True,
    )
    assert warnings == []
    assert second.status == S.SCHEDULED
    assert PropertyShowing.objects.count() == 2


def test_cancelled_showing_does_not_block_the_slot(make_company):
    """Намоиши бекоршуда ҷои вақтро банд намекунад."""
    company, owner, _ = make_company("Acme", slug="acme")
    start, end = _slot()
    first = _showing(company, assigned_agent=owner, scheduled_start=start, scheduled_end=end)
    services.cancel_showing(
        showing=first, expected_version=first.row_version, reason="муштарӣ гуфт"
    )
    _second, warnings = services.create_showing(
        company=company,
        contact=_contact(company),
        unit=_unit(company),
        assigned_agent=owner,
        scheduled_start=start,
        scheduled_end=end,
        strict=True,
    )
    assert warnings == []


def test_overlap_of_a_different_agent_is_ignored(make_company, make_user):
    """Ҷадвал ба АГЕНТ тааллуқ дорад, на ба ширкат."""
    company, owner, _ = make_company("Acme", slug="acme")
    other = make_user("other-agent@example.com")
    _member(company, other, "sales_agent")
    start, end = _slot()
    _showing(company, assigned_agent=owner, scheduled_start=start, scheduled_end=end)
    _second, warnings = services.create_showing(
        company=company,
        contact=_contact(company),
        unit=_unit(company),
        assigned_agent=other,
        scheduled_start=start,
        scheduled_end=end,
        strict=True,
    )
    assert warnings == []


# --- E) сиёсати ҳолати объект ------------------------------------------------
def test_archived_unit_is_rejected_even_with_force(make_company, auth_client):
    """``archived`` -> ҳамеша рад; ``force`` кӯмак намекунад."""
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=Unit.Status.ARCHIVED)
    start, end = _slot()
    client = auth_client(owner, company)
    body = {
        "contact": str(_contact(company).id),
        "unit": str(unit.id),
        "scheduled_start": start.isoformat(),
        "scheduled_end": end.isoformat(),
    }
    resp = client.post(URL, body, format="json")
    assert resp.status_code == 409, resp.json()
    payload = _error(resp)
    assert payload["code"] == "unit_not_available"
    assert payload["details"]["reason"] == "unit_archived"
    assert payload["details"]["forceable"] is False

    forced = client.post(URL, {**body, "force": True}, format="json")
    assert forced.status_code == 409, forced.json()
    assert _error(forced)["details"]["reason"] == "unit_archived"
    assert PropertyShowing.objects.count() == 0


@pytest.mark.parametrize("status", [Unit.Status.SOLD, Unit.Status.CANCELLED])
def test_closed_unit_needs_force(make_company, auth_client, status):
    """``sold``/``cancelled`` бе ``force`` рад мешаванд."""
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=status)
    start, end = _slot()
    resp = auth_client(owner, company).post(
        URL,
        {
            "contact": str(_contact(company).id),
            "unit": str(unit.id),
            "scheduled_start": start.isoformat(),
            "scheduled_end": end.isoformat(),
        },
        format="json",
    )
    assert resp.status_code == 409, resp.json()
    payload = _error(resp)
    assert payload["code"] == "unit_not_available"
    assert payload["details"]["reason"] == "unit_closed"
    assert payload["details"]["forceable"] is True
    assert PropertyShowing.objects.count() == 0


@pytest.mark.parametrize("status", [Unit.Status.SOLD, Unit.Status.CANCELLED])
def test_closed_unit_with_force_is_allowed_with_a_warning(make_company, auth_client, status):
    """Бо ``force`` иҷозат — вале огоҳии ошкоро дар ҷавоб."""
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=status)
    start, end = _slot()
    resp = auth_client(owner, company).post(
        URL,
        {
            "contact": str(_contact(company).id),
            "unit": str(unit.id),
            "scheduled_start": start.isoformat(),
            "scheduled_end": end.isoformat(),
            "force": True,
        },
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    assert [item["code"] for item in resp.json()["warnings"]] == ["unit_closed"]
    assert PropertyShowing.objects.count() == 1


@pytest.mark.parametrize(
    "status", [Unit.Status.RESERVED, Unit.Status.BOOKED, Unit.Status.BLOCKED, Unit.Status.DRAFT]
)
def test_busy_unit_is_shown_without_a_warning(make_company, status):
    """Намоиш ваъдаи фурӯш нест — объекти банд бемалол нишон дода мешавад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    showing = _showing(company, unit=_unit(company, status=status))
    assert showing.status == S.SCHEDULED


# --- F) тасдиқ ---------------------------------------------------------------
def test_confirm_moves_scheduled_to_confirmed(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _showing(company)
    resp = _post(
        auth_client(owner, company),
        showing,
        "confirm",
        {"expected_version": showing.row_version},
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == S.CONFIRMED
    row = ShowingStatusHistory.objects.filter(showing=showing, to_status=S.CONFIRMED).first()
    assert row.from_status == S.SCHEDULED
    assert row.source == CRMHistorySource.API


def test_confirm_of_completed_showing_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _to_status(_showing(company), S.COMPLETED)
    resp = _post(
        auth_client(owner, company),
        showing,
        "confirm",
        {"expected_version": showing.row_version},
    )
    assert resp.status_code == 409, resp.json()
    payload = _error(resp)
    assert payload["code"] == "invalid_activity_transition"
    assert payload["details"]["reason"] == "terminal_status"


# --- G) хотима ---------------------------------------------------------------
def test_complete_requires_outcome(make_company, auth_client):
    """*** Бе ``outcome`` хотима вуҷуд надорад. ***"""
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _showing(company)
    resp = _post(
        auth_client(owner, company),
        showing,
        "complete",
        {"outcome": "   ", "expected_version": showing.row_version},
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["code"] == "validation_error"
    showing.refresh_from_db()
    assert showing.status == S.SCHEDULED


def test_service_complete_requires_outcome(make_company):
    """Ҳамон талабот дар қабати service — job/import низ аз он намегузарад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    showing = _showing(company)
    with pytest.raises(err.ValidationError) as excinfo:
        services.complete_showing(showing=showing, expected_version=showing.row_version, outcome="")
    assert excinfo.value.details["field"] == "outcome"


def test_complete_records_outcome_and_history(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _showing(company)
    resp = _post(
        auth_client(owner, company),
        showing,
        "complete",
        {
            "outcome": "ба муштарӣ маъқул шуд",
            "next_step": "пешниҳоди нарх",
            "expected_version": showing.row_version,
        },
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["status"] == S.COMPLETED
    assert body["outcome"] == "ба муштарӣ маъқул шуд"
    assert body["next_step"] == "пешниҳоди нарх"
    row = ShowingStatusHistory.objects.filter(showing=showing, to_status=S.COMPLETED).first()
    assert row.from_status == S.SCHEDULED
    assert row.metadata["action"] == "complete"


def test_complete_from_confirmed_is_allowed(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _to_status(_showing(company), S.CONFIRMED)
    resp = _post(
        auth_client(owner, company),
        showing,
        "complete",
        {"outcome": "нишон додем", "expected_version": showing.row_version},
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == S.COMPLETED


def test_complete_twice_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _to_status(_showing(company), S.COMPLETED)
    resp = _post(
        auth_client(owner, company),
        showing,
        "complete",
        {"outcome": "бори дуюм", "expected_version": showing.row_version},
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["details"]["reason"] == "terminal_status"


def test_complete_from_rescheduled_is_blocked(make_company, auth_client):
    """``rescheduled`` ҳолати «вақт кӯчид» аст — аз он хотима намебарояд."""
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _to_status(_showing(company), S.RESCHEDULED)
    resp = _post(
        auth_client(owner, company),
        showing,
        "complete",
        {"outcome": "х", "expected_version": showing.row_version},
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["details"]["allowed"] == sorted(
        services.allowed_showing_targets(S.RESCHEDULED)
    )


# --- H) бекоркунӣ ------------------------------------------------------------
def test_cancel_requires_reason(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _showing(company)
    resp = _post(
        auth_client(owner, company),
        showing,
        "cancel",
        {"reason": "   ", "expected_version": showing.row_version},
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["code"] == "validation_error"
    showing.refresh_from_db()
    assert showing.status == S.SCHEDULED


def test_cancel_records_reason(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _showing(company)
    resp = _post(
        auth_client(owner, company),
        showing,
        "cancel",
        {"reason": "муштарӣ даст кашид", "expected_version": showing.row_version},
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == S.CANCELLED
    row = ShowingStatusHistory.objects.filter(showing=showing, to_status=S.CANCELLED).first()
    assert row.reason == "муштарӣ даст кашид"


def test_cancel_of_cancelled_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _to_status(_showing(company), S.CANCELLED)
    resp = _post(
        auth_client(owner, company),
        showing,
        "cancel",
        {"reason": "боз як бор", "expected_version": showing.row_version},
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "invalid_activity_transition"


# --- I) мизоҷ наомад ---------------------------------------------------------
def test_mark_no_show_requires_reason(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _showing(company)
    resp = _post(
        auth_client(owner, company),
        showing,
        "mark-no-show",
        {"reason": "  ", "expected_version": showing.row_version},
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["code"] == "validation_error"
    showing.refresh_from_db()
    assert showing.status == S.SCHEDULED


def test_mark_no_show_records_reason(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _showing(company)
    resp = _post(
        auth_client(owner, company),
        showing,
        "mark-no-show",
        {"reason": "мизоҷ ҷавоб надод", "expected_version": showing.row_version},
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == S.NO_SHOW
    row = ShowingStatusHistory.objects.filter(showing=showing, to_status=S.NO_SHOW).first()
    assert row.reason == "мизоҷ ҷавоб надод"


def test_mark_no_show_of_rescheduled_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _to_status(_showing(company), S.RESCHEDULED)
    resp = _post(
        auth_client(owner, company),
        showing,
        "mark-no-show",
        {"reason": "наомад", "expected_version": showing.row_version},
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "invalid_activity_transition"


# --- J) азнавтаъинкунии вақт -------------------------------------------------
def test_reschedule_moves_scheduled_to_rescheduled_with_new_time(make_company, auth_client):
    """*** Азнавтаъинкунӣ вақти навро мегузорад ва ``rescheduled`` мемонад. ***"""
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _showing(company)
    new_start, new_end = _slot(72)
    resp = _post(
        auth_client(owner, company),
        showing,
        "reschedule",
        {
            "scheduled_start": new_start.isoformat(),
            "scheduled_end": new_end.isoformat(),
            "reason": "муштарӣ хоҳиш кард",
            "expected_version": showing.row_version,
        },
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == S.RESCHEDULED
    showing.refresh_from_db()
    assert showing.scheduled_start == new_start
    row = ShowingStatusHistory.objects.filter(showing=showing, to_status=S.RESCHEDULED).first()
    assert row.reason == "муштарӣ хоҳиш кард"
    assert row.metadata["action"] == "reschedule"
    # Муқоиса бо ЛАҲЗА, на бо сатр: DRF вақтро дар минтақаи вақти лоиҳа
    # (``TIME_ZONE``) render мекунад, бинобар ин offset-и матн фарқ карда
    # метавонад, ҳол он ки худи лаҳза ҳамон аст.
    assert datetime.fromisoformat(row.metadata["scheduled_start"]) == new_start


def test_second_reschedule_returns_the_showing_to_scheduled(make_company, auth_client):
    """``rescheduled -> scheduled (бо вақти нав)`` — гузариши матритса."""
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _to_status(_showing(company), S.RESCHEDULED)
    new_start, new_end = _slot(96)
    resp = _post(
        auth_client(owner, company),
        showing,
        "reschedule",
        {
            "scheduled_start": new_start.isoformat(),
            "scheduled_end": new_end.isoformat(),
            "expected_version": showing.row_version,
        },
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == S.SCHEDULED


def test_reschedule_revives_a_no_show(make_company, auth_client):
    """``no_show -> rescheduled`` — мизоҷи наомада ба вақти дигар мекӯчад."""
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _to_status(_showing(company), S.NO_SHOW)
    new_start, new_end = _slot(120)
    resp = _post(
        auth_client(owner, company),
        showing,
        "reschedule",
        {
            "scheduled_start": new_start.isoformat(),
            "scheduled_end": new_end.isoformat(),
            "expected_version": showing.row_version,
        },
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == S.RESCHEDULED


def test_reschedule_rejects_end_before_start(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _showing(company)
    start, _end = _slot(50)
    resp = _post(
        auth_client(owner, company),
        showing,
        "reschedule",
        {
            "scheduled_start": start.isoformat(),
            "scheduled_end": (start - timedelta(hours=1)).isoformat(),
            "expected_version": showing.row_version,
        },
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["details"]["reason"] == "end_before_start"


def test_reschedule_of_completed_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _to_status(_showing(company), S.COMPLETED)
    start, end = _slot(50)
    resp = _post(
        auth_client(owner, company),
        showing,
        "reschedule",
        {
            "scheduled_start": start.isoformat(),
            "scheduled_end": end.isoformat(),
            "expected_version": showing.row_version,
        },
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["details"]["reason"] == "terminal_status"


def test_reschedule_overlap_is_a_warning_and_strict_makes_it_a_conflict(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    busy_start, busy_end = _slot(10)
    _showing(company, assigned_agent=owner, scheduled_start=busy_start, scheduled_end=busy_end)
    showing = _showing(company, assigned_agent=owner, offset_hours=100)
    client = auth_client(owner, company)

    resp = _post(
        client,
        showing,
        "reschedule",
        {
            "scheduled_start": busy_start.isoformat(),
            "scheduled_end": busy_end.isoformat(),
            "expected_version": showing.row_version,
        },
    )
    assert resp.status_code == 200, resp.json()
    assert [item["code"] for item in resp.json()["warnings"]] == ["agent_schedule_overlap"]

    showing.refresh_from_db()
    strict = _post(
        client,
        showing,
        "reschedule",
        {
            "scheduled_start": busy_start.isoformat(),
            "scheduled_end": busy_end.isoformat(),
            "strict": True,
            "expected_version": showing.row_version,
        },
    )
    assert strict.status_code == 409, strict.json()
    assert _error(strict)["code"] == "activity_schedule_conflict"


# --- K) optimistic locking ---------------------------------------------------
@pytest.mark.parametrize("action", ["confirm", "complete", "cancel", "reschedule", "mark-no-show"])
def test_stale_expected_version_conflicts(make_company, auth_client, action):
    """Ҳар action-и mutation version-и кӯҳнаро рад мекунад."""
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _showing(company)
    start, end = _slot(60)
    resp = _post(
        auth_client(owner, company),
        showing,
        action,
        {
            "reason": "сабаб",
            "outcome": "натиҷа",
            "scheduled_start": start.isoformat(),
            "scheduled_end": end.isoformat(),
            "expected_version": 99,
        },
    )
    assert resp.status_code == 409, resp.json()
    payload = _error(resp)
    assert payload["code"] == "stale_version"
    assert payload["details"]["current_version"] == showing.row_version


@pytest.mark.parametrize("action", ["confirm", "complete", "cancel", "reschedule", "mark-no-show"])
def test_expected_version_is_required(make_company, auth_client, action):
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _showing(company)
    start, end = _slot(60)
    resp = _post(
        auth_client(owner, company),
        showing,
        action,
        {
            "reason": "сабаб",
            "outcome": "натиҷа",
            "scheduled_start": start.isoformat(),
            "scheduled_end": end.isoformat(),
        },
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["code"] in {"expected_version_required", "validation_error"}


def test_patch_with_stale_version_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _showing(company)
    resp = auth_client(owner, company).patch(
        f"{URL}{showing.id}/",
        {"meeting_location": "нав", "expected_version": 99},
        format="json",
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "stale_version"


# --- L) навсозии оддӣ --------------------------------------------------------
def test_patch_does_not_change_status(make_company, auth_client):
    """*** ``PATCH`` ҳеҷ гоҳ ҳолатро тағйир намедиҳад. ***"""
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _showing(company)
    resp = auth_client(owner, company).patch(
        f"{URL}{showing.id}/",
        {
            "status": S.COMPLETED,
            "outcome": "ҳакер",
            "meeting_location": "ҷои нав",
            "expected_version": showing.row_version,
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    showing.refresh_from_db()
    assert showing.status == S.SCHEDULED
    assert showing.outcome == ""
    assert showing.meeting_location == "ҷои нав"


def test_service_update_rejects_fields_outside_whitelist(make_company):
    """Рӯйхати САФЕД: майдони берун аз он ба хатои ошкоро меафтад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    showing = _showing(company)
    with pytest.raises(err.ValidationError) as excinfo:
        services.update_showing(
            showing=showing, expected_version=showing.row_version, status=S.COMPLETED
        )
    assert excinfo.value.details["fields"] == ["status"]
    assert "meeting_location" in excinfo.value.details["allowed"]


def test_patch_rejects_end_before_start(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _showing(company)
    resp = auth_client(owner, company).patch(
        f"{URL}{showing.id}/",
        {
            "scheduled_end": (showing.scheduled_start - timedelta(hours=2)).isoformat(),
            "expected_version": showing.row_version,
        },
        format="json",
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["details"]["reason"] == "end_before_start"


def test_patch_of_completed_showing_is_rejected(make_company, auth_client):
    """Намоиши хотимаёфта далели таърих аст — таҳрир намешавад."""
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _to_status(_showing(company), S.COMPLETED)
    resp = auth_client(owner, company).patch(
        f"{URL}{showing.id}/",
        {"meeting_location": "дигар", "expected_version": showing.row_version},
        format="json",
    )
    assert resp.status_code == 409, resp.json()
    payload = _error(resp)
    assert payload["code"] == "invalid_activity_transition"
    assert payload["details"]["reason"] == "terminal_status"


def test_patch_rejects_agent_from_other_company(make_company, make_user, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    outsider = make_user("outsider@example.com")
    _member(company_b, outsider, "sales_agent")
    showing = _showing(company_a)
    resp = auth_client(owner_a, company_a).patch(
        f"{URL}{showing.id}/",
        {"assigned_agent": str(outsider.id), "expected_version": showing.row_version},
        format="json",
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["details"]["field"] == "assigned_agent"


# --- M) транспорт, иҷозат ва изолятсия ---------------------------------------
def test_delete_is_not_allowed(make_company, auth_client):
    """``DELETE`` вуҷуд надорад — танҳо ``cancel``."""
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _showing(company)
    resp = auth_client(owner, company).delete(f"{URL}{showing.id}/")
    assert resp.status_code == 405
    assert PropertyShowing.objects.filter(pk=showing.pk).exists()


def test_put_is_not_allowed(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _showing(company)
    resp = auth_client(owner, company).put(
        f"{URL}{showing.id}/", {"meeting_location": "х", "expected_version": 1}, format="json"
    )
    assert resp.status_code == 405


def test_list_is_tenant_scoped(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    _showing(company_a)
    _showing(company_b)
    assert auth_client(owner_a, company_a).get(URL).json()["count"] == 1


def test_cross_tenant_showing_is_not_found(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    foreign = _showing(company_b)
    client = auth_client(owner_a, company_a)
    assert client.get(f"{URL}{foreign.id}/").status_code == 404
    assert client.get(f"{URL}{foreign.id}/history/").status_code == 404
    assert client.get(f"{URL}{foreign.id}/allowed-actions/").status_code == 404
    resp = _post(client, foreign, "cancel", {"reason": "х", "expected_version": 1})
    assert resp.status_code == 404


def test_view_permission_cannot_create(make_company, make_user, auth_client):
    """``crm_showing.view`` барои сохтан кофӣ нест."""
    company, _owner, _ = make_company("Acme", slug="acme")
    viewer = make_user("viewer@example.com")
    _member(company, viewer, "accountant")
    start, end = _slot()
    resp = auth_client(viewer, company).post(
        URL,
        {
            "contact": str(_contact(company).id),
            "unit": str(_unit(company).id),
            "scheduled_start": start.isoformat(),
            "scheduled_end": end.isoformat(),
        },
        format="json",
    )
    assert resp.status_code == 403, resp.json()
    assert _error(resp)["details"]["required_permission"] == "crm_showing.create"


def test_cancel_needs_the_cancel_permission(make_company, make_user, auth_client):
    """Гейти иҷозат: ``crm_showing.update`` барои бекоркунӣ кофӣ нест."""
    company, _owner, _ = make_company("Acme", slug="acme")
    limited = make_user("limited@example.com")
    _member_with_permissions(
        company,
        limited,
        ["crm_showing.view", "crm_showing.update"],
        role_code="showing_editor",
    )
    showing = _showing(company)
    resp = _post(
        auth_client(limited, company),
        showing,
        "cancel",
        {"reason": "х", "expected_version": showing.row_version},
    )
    assert resp.status_code == 403, resp.json()
    assert _error(resp)["details"]["required_permission"] == "crm_showing.cancel"


def test_sales_agent_can_create_and_complete(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    client = auth_client(agent, company)
    start, end = _slot()
    created = client.post(
        URL,
        {
            "contact": str(_contact(company).id),
            "unit": str(_unit(company).id),
            "scheduled_start": start.isoformat(),
            "scheduled_end": end.isoformat(),
        },
        format="json",
    )
    assert created.status_code == 201, created.json()
    resp = client.post(
        f"{URL}{created.json()['id']}/complete/",
        {"outcome": "нишон додем", "expected_version": created.json()["row_version"]},
        format="json",
    )
    assert resp.status_code == 200, resp.json()


# --- N) allowed-actions ва таърих --------------------------------------------
def test_allowed_actions_for_scheduled_showing(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _showing(company)
    body = auth_client(owner, company).get(f"{URL}{showing.id}/allowed-actions/").json()
    assert set(body["actions"]) == {
        "view",
        "update",
        "confirm",
        "complete",
        "cancel",
        "reschedule",
        "mark_no_show",
    }
    requires = {item["action"]: item["requires_reason"] for item in body["allowed_actions"]}
    assert requires["cancel"] is True
    assert requires["mark_no_show"] is True
    assert requires["confirm"] is False
    assert body["row_version"] == showing.row_version
    targets = {item["to_status"] for item in body["allowed_status_transitions"]}
    assert targets == {S.CONFIRMED, S.RESCHEDULED, S.CANCELLED, S.NO_SHOW, S.COMPLETED}


def test_allowed_actions_for_completed_showing(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _to_status(_showing(company), S.COMPLETED)
    body = auth_client(owner, company).get(f"{URL}{showing.id}/allowed-actions/").json()
    assert body["actions"] == ["view"]
    assert body["allowed_status_transitions"] == []


def test_allowed_actions_hide_cancel_without_permission(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    limited = make_user("limited@example.com")
    _member_with_permissions(company, limited, ["crm_showing.view"], role_code="showing_viewer")
    showing = _showing(company)
    body = auth_client(limited, company).get(f"{URL}{showing.id}/allowed-actions/").json()
    assert body["actions"] == ["view"]
    assert body["allowed_status_transitions"] == []


def test_history_endpoint_returns_full_trail(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    showing = _showing(company)
    client = auth_client(owner, company)
    _post(client, showing, "confirm", {"expected_version": showing.row_version})
    showing.refresh_from_db()
    _post(
        client,
        showing,
        "complete",
        {"outcome": "нишон додем", "expected_version": showing.row_version},
    )
    rows = client.get(f"{URL}{showing.id}/history/").json()["results"]
    assert len(rows) == 3
    assert {row["to_status"] for row in rows} == {S.SCHEDULED, S.CONFIRMED, S.COMPLETED}
    completed = next(row for row in rows if row["to_status"] == S.COMPLETED)
    assert completed["from_status"] == S.CONFIRMED
    assert completed["version_before"] == 2
    assert completed["version_after"] == 3


def test_history_rows_are_append_only(make_company):
    """Сатри таърих таҳрир намешавад — ҳимоя дар сатҳи модел."""
    from django.core.exceptions import ValidationError as DjangoValidationError

    company, _owner, _ = make_company("Acme", slug="acme")
    showing = _showing(company)
    row = ShowingStatusHistory.objects.filter(showing=showing).first()
    row.reason = "тағйири ғайриқонунӣ"
    with pytest.raises(DjangoValidationError):
        row.save(update_fields=["reason"])


# --- O) филтрҳо ва ҳудуди дархост --------------------------------------------
def test_filter_by_status_agent_unit_and_deal(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    opportunity = _opportunity(company)
    unit = _unit(company)
    first = _showing(company, assigned_agent=agent, unit=unit)
    _showing(company, contact=opportunity.contact, opportunity=opportunity, offset_hours=200)
    services.cancel_showing(showing=first, expected_version=first.row_version, reason="бекор")

    client = auth_client(owner, company)
    assert client.get(f"{URL}?status={S.CANCELLED}").json()["count"] == 1
    assert client.get(f"{URL}?assigned_agent={agent.id}").json()["count"] == 1
    assert client.get(f"{URL}?unit={unit.id}").json()["count"] == 1
    assert client.get(f"{URL}?opportunity={opportunity.id}").json()["count"] == 1
    assert client.get(f"{URL}?project={unit.project_id}").json()["count"] == 1


def test_filter_by_lead_and_contact(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    lead = Lead.objects.create(
        company=company, contact=contact, status=Lead.Status.NEW, currency="TJS"
    )
    _showing(company, contact=contact, lead=lead)
    _showing(company, offset_hours=300)
    client = auth_client(owner, company)
    assert client.get(f"{URL}?lead={lead.id}").json()["count"] == 1
    assert client.get(f"{URL}?contact={contact.id}").json()["count"] == 1


def test_upcoming_filter_matches_the_computed_rule(make_company, auth_client):
    """Филтри SQL ва маънои домен бояд ҲАМОН натиҷаро диҳанд."""
    company, owner, _ = make_company("Acme", slug="acme")
    past_start, past_end = _slot(-5)
    _showing(company, scheduled_start=past_start, scheduled_end=past_end)
    future = _showing(company, offset_hours=5)
    cancelled = _showing(company, offset_hours=8)
    services.cancel_showing(
        showing=cancelled, expected_version=cancelled.row_version, reason="бекор"
    )

    client = auth_client(owner, company)
    body = client.get(f"{URL}?upcoming=true").json()
    assert body["count"] == 1
    assert body["results"][0]["id"] == str(future.id)
    assert client.get(f"{URL}?upcoming=false").json()["count"] == 2


def test_scheduled_range_filter(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    _showing(company, offset_hours=2)
    _showing(company, offset_hours=72)
    # ``+00:00``-и isoformat дар query string ба фосила табдил меёбад — quote лозим.
    boundary = quote((timezone.now() + timedelta(hours=24)).isoformat())

    client = auth_client(owner, company)
    assert client.get(f"{URL}?scheduled_before={boundary}").json()["count"] == 1
    assert client.get(f"{URL}?scheduled_after={boundary}").json()["count"] == 1


def test_list_query_count_is_bounded(make_company, auth_client, django_assert_max_num_queries):
    """``select_related`` N+1-ро мебандад — саҳифа шумораи собит дархост дорад."""
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    unit = _unit(company)
    for index in range(6):
        _showing(company, contact=contact, unit=unit, offset_hours=10 + index * 3)
    client = auth_client(owner, company)
    with django_assert_max_num_queries(12):
        resp = client.get(URL)
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["count"] == 6
    # Майдонҳои алоқаманд воқеан render мешаванд — вагарна тест N+1-ро намесанҷид.
    assert body["results"][0]["unit_number"]
    assert body["results"][0]["contact_name"]


# --- P) талаботи марҳилаи deal -----------------------------------------------
def test_stage_showing_without_any_showing_is_rejected(make_company, auth_client):
    """*** Марҳилаи ``showing`` бе намоиш -> 422 бо рӯйхати намерасидаҳо. ***"""
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    resp = _move(auth_client(owner, company), opportunity, DealStage.Code.SHOWING)
    assert resp.status_code == 422, resp.json()
    assert _error(resp)["code"] == "missing_stage_requirements"
    assert _missing(resp) == {"showing"}


def test_stage_showing_passes_with_a_scheduled_showing(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    _showing(company, contact=opportunity.contact, opportunity=opportunity)
    opportunity.refresh_from_db()
    resp = _move(auth_client(owner, company), opportunity, DealStage.Code.SHOWING)
    assert resp.status_code == 200, resp.json()
    assert DealStage.objects.get(pk=resp.json()["stage"]).code == DealStage.Code.SHOWING


def test_stage_showing_passes_with_a_confirmed_showing(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    showing = _showing(company, contact=opportunity.contact, opportunity=opportunity)
    _to_status(showing, S.CONFIRMED)
    opportunity.refresh_from_db()
    resp = _move(auth_client(owner, company), opportunity, DealStage.Code.SHOWING)
    assert resp.status_code == 200, resp.json()


@pytest.mark.parametrize("status", [S.CANCELLED, S.NO_SHOW, S.RESCHEDULED])
def test_dead_showing_does_not_satisfy_the_showing_stage(make_company, auth_client, status):
    """Намоиши бекоршуда/нашуда/кӯчонидашуда пешравии deal-ро исбот намекунад."""
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    showing = _showing(company, contact=opportunity.contact, opportunity=opportunity)
    _to_status(showing, status)
    opportunity.refresh_from_db()
    resp = _move(auth_client(owner, company), opportunity, DealStage.Code.SHOWING)
    assert resp.status_code == 422, resp.json()
    assert _missing(resp) == {"showing"}


def test_stage_negotiation_without_a_completed_showing_is_rejected(make_company, auth_client):
    """*** ``negotiation`` маҳз намоиши АНҶОМЁФТА мехоҳад. ***"""
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    _showing(company, contact=opportunity.contact, opportunity=opportunity)
    opportunity.refresh_from_db()
    resp = _move(auth_client(owner, company), opportunity, DealStage.Code.NEGOTIATION)
    assert resp.status_code == 422, resp.json()
    assert _missing(resp) == {"completed_showing"}
    entry = _error(resp)["details"]["missing"][0]
    assert entry["overridable"] is True
    assert entry["override_permission"] == OVERRIDE_STAGE_REQUIREMENTS_PERMISSION


def test_stage_negotiation_passes_with_a_completed_showing(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    showing = _showing(company, contact=opportunity.contact, opportunity=opportunity)
    _to_status(showing, S.COMPLETED)
    opportunity.refresh_from_db()
    resp = _move(auth_client(owner, company), opportunity, DealStage.Code.NEGOTIATION)
    assert resp.status_code == 200, resp.json()
    assert DealStage.objects.get(pk=resp.json()["stage"]).code == DealStage.Code.NEGOTIATION


def test_negotiation_override_needs_permission_and_reason(make_company, make_user, auth_client):
    """*** Убур ДУ шарт дорад: иҷозат ВА сабаб. ***"""
    company, _owner, _ = make_company("Acme", slug="acme")
    director = make_user("director@example.com")
    _member(company, director, "director")
    opportunity = _opportunity(company)
    client = auth_client(director, company)

    without_reason = _move(client, opportunity, DealStage.Code.NEGOTIATION)
    assert without_reason.status_code == 422, without_reason.json()
    assert _missing(without_reason) == {"completed_showing"}
    assert _error(without_reason)["details"]["missing"][0]["reason_missing"] is True

    opportunity.refresh_from_db()
    with_reason = _move(
        client,
        opportunity,
        DealStage.Code.NEGOTIATION,
        reason="мизоҷ объектро дар рӯзи кушод дид",
    )
    assert with_reason.status_code == 200, with_reason.json()
    opportunity.refresh_from_db()
    assert opportunity.stage.code == DealStage.Code.NEGOTIATION


def test_negotiation_override_is_recorded_in_history(make_company, make_user, auth_client):
    """Сабаби убур дар сатри таърихи deal мемонад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    director = make_user("director@example.com")
    _member(company, director, "director")
    opportunity = _opportunity(company)
    client = auth_client(director, company)
    _move(client, opportunity, DealStage.Code.NEGOTIATION, reason="истиснои бошуурона")
    rows = client.get(f"{DEAL_URL}{opportunity.id}/history/").json()["results"]
    assert rows[0]["reason"] == "истиснои бошуурона"


def test_sales_manager_cannot_override_stage_requirements(make_company, make_user, auth_client):
    """``sales_manager`` марҳиларо мекӯчонад, вале талаботро убур карда наметавонад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    manager = make_user("manager@example.com")
    _member(company, manager, "sales_manager")
    opportunity = _opportunity(company)
    resp = _move(
        auth_client(manager, company),
        opportunity,
        DealStage.Code.NEGOTIATION,
        reason="ман мехоҳам",
    )
    assert resp.status_code == 422, resp.json()
    assert _missing(resp) == {"completed_showing"}
    opportunity.refresh_from_db()
    assert opportunity.stage.code == DealStage.Code.NEW


def test_override_permission_is_granted_to_director_and_owner_only():
    """Реестри иҷозат: ``director``/``owner`` ҳа, ``sales_manager``/агент не."""
    from apps.permissions.constants import ALL_CODES, ROLE_TEMPLATES

    assert OVERRIDE_STAGE_REQUIREMENTS_PERMISSION in ALL_CODES
    assert ROLE_TEMPLATES["owner"][1] == "*"
    assert OVERRIDE_STAGE_REQUIREMENTS_PERMISSION in ROLE_TEMPLATES["director"][1]
    assert OVERRIDE_STAGE_REQUIREMENTS_PERMISSION not in ROLE_TEMPLATES["sales_manager"][1]
    assert OVERRIDE_STAGE_REQUIREMENTS_PERMISSION not in ROLE_TEMPLATES["sales_agent"][1]


def test_service_override_requires_both_permission_and_reason(make_company):
    """Ҳамон қоида дар қабати service — бе view низ кор мекунад."""
    from apps.crm.services_opportunities import missing_stage_requirements

    company, _owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    stage = _stage(company, DealStage.Code.NEGOTIATION)

    assert missing_stage_requirements(opportunity, stage, has_permission=_deny_all)
    assert missing_stage_requirements(
        opportunity, stage, has_permission=_allow_all, override_reason="  "
    )
    assert (
        missing_stage_requirements(
            opportunity, stage, has_permission=_allow_all, override_reason="сабаб"
        )
        == []
    )


def test_ready_for_contract_still_requires_a_confirmed_reservation(make_company, auth_client):
    """*** Талаботи кӯҳна нашикастааст: банди ТАСДИҚШУДА ҳамоно ҳатмист. ***"""
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    unit = _unit(company)
    showing = _showing(company, contact=opportunity.contact, unit=unit, opportunity=opportunity)
    _to_status(showing, S.COMPLETED)
    opportunity.refresh_from_db()
    client = auth_client(owner, company)

    resp = _move(client, opportunity, DealStage.Code.READY_FOR_CONTRACT)
    assert resp.status_code == 422, resp.json()
    assert "confirmed_reservation" in _missing(resp)

    now = timezone.now()
    Reservation.objects.create(
        company=company,
        reservation_number="RES-SHOW-1",
        contact=opportunity.contact,
        opportunity=opportunity,
        unit=unit,
        status=Reservation.Status.CONFIRMED,
        reservation_type=Reservation.ReservationType.CONFIRMED_RESERVATION,
        hold_started_at=now,
        hold_expires_at=now + timedelta(days=3),
        confirmed_at=now,
        final_price_snapshot=Decimal("100000.00"),
    )
    opportunity.refresh_from_db()
    assert _move(client, opportunity, DealStage.Code.READY_FOR_CONTRACT).status_code == 200


def test_allowed_actions_of_a_deal_reports_the_negotiation_override(make_company, auth_client):
    """UI пеш аз пахши тугма мебинад, ки роҳи дуюм (убур) ҳаст."""
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    body = auth_client(owner, company).get(f"{DEAL_URL}{opportunity.id}/allowed-actions/").json()
    stages = {item["code"]: item for item in body["allowed_stages"]}
    assert stages[DealStage.Code.NEGOTIATION]["available"] is False
    assert stages[DealStage.Code.NEGOTIATION]["requirements"] == ["completed_showing"]
    entry = stages[DealStage.Code.NEGOTIATION]["missing"][0]
    assert entry["overridable"] is True
    assert entry["override_requires_reason"] is True
