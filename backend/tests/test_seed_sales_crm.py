"""Phase 3 — фармони ``seed_sales_crm``: детерминизм, идемпотентӣ ва тозакунӣ.

Ҳар тест ЯК кафолати мушаххасро мустаҳкам мекунад, то он бе огоҳӣ гум нашавад:
иҷрои такрорӣ дубликат намесозад ва ҳатто ``updated_at``-ро намеҷунбонад;
сатри ДАСТИИ корбар на ҳангоми сид ва на ҳангоми ``--reset-demo`` ламс
намешавад; инварианти «як объект — як банди фаъол» вайрон намешавад; ҳеҷ
email берун аз домени ``@example.test`` ва ҳеҷ телефон берун аз диапазони demo
пайдо намешавад.

``--reset-demo`` сатрҳоро ҶИСМОНӢ нест мекунад, бинобар ин он дар муҳити
пешфарзи тест (``DEBUG=False``, ``ALLOW_DEMO_RESET=False``) ҲАТМАН бо
``CommandError`` рад мешавад — тестҳое, ки тозакуниро месанҷанд, иҷозатро
ОШКОРО мекушоянд.
"""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError
from django.utils import timezone

from apps.crm.management.commands import seed_sales_crm as seed
from apps.crm.models import (
    ActivityType,
    CRMActivity,
    CRMContact,
    CRMNote,
    DealStage,
    Lead,
    LeadSource,
    LostReason,
    Opportunity,
    PropertyShowing,
    SalesTeam,
    UnitInterest,
)
from apps.properties.models import Unit
from apps.reservations.models import Reservation

pytestmark = pytest.mark.django_db

DEMO_SLUG = "demo"
OTHER_SLUG = "demo-two"


# --- ёридиҳандаҳо ------------------------------------------------------------
def _seed(slug: str = DEMO_SLUG) -> None:
    call_command("seed_sales_crm", "--demo", "--company-slug", slug)


def _reset(slug: str = DEMO_SLUG) -> None:
    call_command("seed_sales_crm", "--reset-demo", "--company-slug", slug)


def _demo_contacts(company):
    return CRMContact.objects.for_company(company).filter(
        document_reference__startswith=f"{seed.DEMO_PREFIX}DOC-"
    )


def _demo_leads(company):
    return Lead.objects.for_company(company).filter(
        campaign_reference__startswith=f"{seed.DEMO_PREFIX}LEAD-"
    )


def _demo_opportunities(company):
    return Opportunity.objects.for_company(company).filter(
        external_reference__startswith=f"{seed.DEMO_PREFIX}DEAL-"
    )


def _demo_reservations(company):
    return Reservation.objects.for_company(company).filter(
        reservation_number__startswith=seed.DEMO_RESERVATION_PREFIX
    )


def _demo_showings(company):
    return PropertyShowing.objects.for_company(company).filter(
        agent_comment__startswith=f"{seed.DEMO_PREFIX}SHOWING-"
    )


def _demo_interests(company):
    return UnitInterest.objects.for_company(company).filter(
        note__startswith=f"{seed.DEMO_PREFIX}INTEREST-"
    )


def _demo_activities(company):
    return CRMActivity.objects.for_company(company).filter(
        external_reference__startswith=f"{seed.DEMO_PREFIX}ACT-"
    )


def _demo_notes(company):
    return CRMNote.objects.for_company(company).filter(body__startswith=f"{seed.DEMO_PREFIX}NOTE-")


def _manual_contact(company, *, phone="992440001111", email="real.client@example.com"):
    """Контакти ДАСТИИ корбар — бе ягон маркери demo."""
    return CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Воқеӣ",
        last_name="Муштарӣ",
        display_name="Муштарӣ Воқеӣ",
        primary_phone=phone,
        email=email,
        document_reference="паспорт ****4321",
    )


@pytest.fixture
def demo_company(make_company):
    """Ширкати demo бо инвентари Phase 2 ва маълумоти CRM-и сидшуда."""
    company, owner, _membership = make_company("Demo Construction", slug=DEMO_SLUG)
    _seed()
    return company, owner


@pytest.fixture
def allow_reset(settings):
    """Иҷозати ошкорои ``--reset-demo`` барои тестҳои тозакунӣ."""
    settings.ALLOW_DEMO_RESET = True
    return settings


# --- A) ҳаҷм ва сохтори маълумот ---------------------------------------------
def test_seed_creates_the_full_dictionary_set(demo_company):
    """10 манбаъ, 8 сабаб, 9 навъи фаъолият, 12 марҳилаи системавӣ, 3 даста."""
    company, _owner = demo_company
    assert LeadSource.objects.filter(company=company).count() == 10
    assert LostReason.objects.filter(company=company).count() == 8
    assert ActivityType.objects.filter(company=company).count() == 9
    assert DealStage.objects.filter(company=company).count() == len(DealStage.SYSTEM_CODES) == 12
    assert SalesTeam.objects.for_company(company).count() == 3


def test_seed_creates_the_declared_volumes(demo_company):
    """Ҳаҷмҳои эълоншуда: 50/60/35/80/50/20/25/15."""
    company, _owner = demo_company
    assert _demo_contacts(company).count() == seed.CONTACT_COUNT == 50
    assert _demo_leads(company).count() == seed.LEAD_COUNT == 60
    assert _demo_opportunities(company).count() == seed.OPPORTUNITY_COUNT == 35
    assert _demo_interests(company).count() == seed.INTEREST_COUNT == 80
    assert _demo_activities(company).count() == seed.ACTIVITY_COUNT == 50
    assert _demo_notes(company).count() == seed.NOTE_COUNT == 20
    assert _demo_showings(company).count() == seed.SHOWING_COUNT == 25
    assert _demo_reservations(company).count() == seed.RESERVATION_COUNT == 15


def test_sales_teams_have_the_declared_names(demo_company):
    """Се дастаи фурӯш маҳз бо номҳои эълоншуда."""
    company, _owner = demo_company
    names = set(SalesTeam.objects.for_company(company).values_list("name", flat=True))
    assert names == {"Фурӯши Душанбе", "Фурӯши Хуҷанд", "Фурӯши онлайн"}


def test_every_deal_stage_is_represented_by_an_opportunity(demo_company):
    """ҲАР 12 марҳилаи системавӣ ҳадди ақал як deal дорад — қубур холӣ намемонад."""
    company, _owner = demo_company
    used = set(_demo_opportunities(company).values_list("stage__code", flat=True))
    assert used == set(DealStage.SYSTEM_CODES)


def test_reservation_statuses_cover_the_declared_mix(demo_company):
    """3 фаъол, 3 тасдиқшуда, 2 мӯҳлатгузашта ва ≥2 бекоршуда/озодшуда."""
    company, _owner = demo_company
    counts: dict[str, int] = {}
    for status in _demo_reservations(company).values_list("status", flat=True):
        counts[status] = counts.get(status, 0) + 1
    assert counts.get(Reservation.Status.ACTIVE) == 3
    assert counts.get(Reservation.Status.CONFIRMED) == 3
    assert counts.get(Reservation.Status.EXPIRED) == 2
    released = counts.get(Reservation.Status.CANCELLED, 0) + counts.get(
        Reservation.Status.RELEASED, 0
    )
    assert released >= 2


def test_showing_statuses_cover_the_required_set(demo_company):
    """``scheduled``/``confirmed``/``completed``/``no_show`` ҳатман ҳастанд."""
    company, _owner = demo_company
    statuses = set(_demo_showings(company).values_list("status", flat=True))
    required = {
        PropertyShowing.Status.SCHEDULED,
        PropertyShowing.Status.CONFIRMED,
        PropertyShowing.Status.COMPLETED,
        PropertyShowing.Status.NO_SHOW,
    }
    assert required <= statuses


def test_hot_leads_are_present(demo_company):
    """5 lead-и «гарм» — dashboard-и афзалиятҳо холӣ намемонад."""
    company, _owner = demo_company
    hot = _demo_leads(company).filter(temperature=Lead.Temperature.HOT)
    assert hot.count() == 5


def test_lead_without_assignee_is_present(demo_company):
    """Ҳадди ақал як lead-и тақсимнашуда — навбати «бе масъул» санҷидашаванда аст."""
    company, _owner = demo_company
    assert _demo_leads(company).filter(assigned_to__isnull=True).exists()


def test_overdue_activities_are_present(demo_company):
    """5 фаъолияти нақшавии вақташон ГУЗАШТА."""
    company, _owner = demo_company
    overdue = _demo_activities(company).filter(
        status=CRMActivity.Status.PLANNED, scheduled_end__lt=timezone.now()
    )
    assert overdue.count() == 5


def test_stale_opportunity_is_present(demo_company):
    """Deal-и кӯҳна (>90 рӯз дар як марҳила) барои dashboard-и «диққат лозим»."""
    company, _owner = demo_company
    threshold = timezone.now() - timedelta(days=90)
    assert _demo_opportunities(company).filter(stage_entered_at__lt=threshold).exists()


def test_vip_and_blacklisted_contacts_are_present(demo_company):
    """Ҳам контакти VIP, ҳам контакти сиёҳ дар demo ҳаст."""
    company, _owner = demo_company
    assert _demo_contacts(company).filter(is_vip=True).exists()
    blacklisted = _demo_contacts(company).filter(is_blacklisted=True)
    assert blacklisted.exists()
    assert all(row.blacklist_reason for row in blacklisted)


def test_private_note_and_private_activity_are_present(demo_company):
    """Қайди хусусӣ ва фаъолияти хусусӣ — иҷозати ``view_private`` санҷидашаванда."""
    company, _owner = demo_company
    assert _demo_notes(company).filter(is_private=True).count() == 4
    assert _demo_activities(company).filter(is_private=True).exists()


# --- B) пайвандҳо ва занҷири пурра -------------------------------------------
def test_every_lead_points_to_a_demo_contact(demo_company):
    """``lead.contact`` ҳамеша ба контакти МАРКЕРДОРи ҳамон ширкат ишора мекунад."""
    company, _owner = demo_company
    contact_ids = set(_demo_contacts(company).values_list("id", flat=True))
    for lead in _demo_leads(company):
        assert lead.contact_id in contact_ids
        assert lead.company_id == company.id


def test_opportunity_matches_its_lead_and_contact(demo_company):
    """``opportunity.lead`` ва ``opportunity.contact`` бо ҳам мувофиқанд."""
    company, _owner = demo_company
    for opportunity in _demo_opportunities(company).select_related("lead"):
        assert opportunity.lead is not None
        assert opportunity.contact_id == opportunity.lead.contact_id


def test_unit_interest_links_opportunity_contact_and_unit(demo_company):
    """Таваҷҷуҳ ҳамеша объект дорад ва контакташ бо deal мувофиқ аст."""
    company, _owner = demo_company
    unit_ids = set(Unit.objects.for_company(company).values_list("id", flat=True))
    for interest in _demo_interests(company).select_related("opportunity"):
        assert interest.unit_id in unit_ids
        if interest.opportunity is not None:
            assert interest.contact_id == interest.opportunity.contact_id


def test_showing_links_unit_and_chain(demo_company):
    """Намоиш объекти ҳамон ширкат ва контакти deal-и худро мегирад."""
    company, _owner = demo_company
    unit_ids = set(Unit.objects.for_company(company).values_list("id", flat=True))
    for showing in _demo_showings(company).select_related("opportunity"):
        assert showing.unit_id in unit_ids
        assert showing.opportunity is not None
        assert showing.contact_id == showing.opportunity.contact_id


def test_reservation_links_unit_lead_and_opportunity(demo_company):
    """Банд ба объект, lead ва deal-и ҲАМОН занҷир пайваст аст."""
    company, _owner = demo_company
    unit_ids = set(Unit.objects.for_company(company).values_list("id", flat=True))
    for reservation in _demo_reservations(company).select_related("opportunity"):
        assert reservation.unit_id in unit_ids
        assert reservation.opportunity is not None
        assert reservation.opportunity.lead_id == reservation.lead_id
        assert reservation.contact_id == reservation.opportunity.contact_id


def test_at_least_ten_complete_workflows_exist(demo_company):
    """Занҷири ПУРРА: контакт -> lead (qualified) -> deal -> таваҷҷуҳ -> намоиш -> банд."""
    company, _owner = demo_company
    complete = 0
    for reservation in _demo_reservations(company).select_related("opportunity", "lead"):
        opportunity, lead = reservation.opportunity, reservation.lead
        if opportunity is None or lead is None:
            continue
        if lead.status not in (Lead.Status.QUALIFIED, Lead.Status.CONVERTED):
            continue
        has_interest = (
            UnitInterest.objects.for_company(company)
            .filter(opportunity=opportunity, unit_id=reservation.unit_id)
            .exists()
        )
        has_showing = (
            PropertyShowing.objects.for_company(company)
            .filter(opportunity=opportunity, unit_id=reservation.unit_id)
            .exists()
        )
        if has_interest and has_showing:
            complete += 1
    assert complete >= 10


def test_activities_and_notes_always_have_a_link(demo_company):
    """``ck_crm_activity_has_link`` / ``ck_crm_note_has_link`` дар маълумот низ."""
    company, _owner = demo_company
    for activity in _demo_activities(company):
        assert any(
            (
                activity.contact_id,
                activity.lead_id,
                activity.opportunity_id,
                activity.reservation_id,
            )
        )
    for note in _demo_notes(company):
        assert any((note.contact_id, note.lead_id, note.opportunity_id, note.reservation_id))


# --- C) инварианти банди фаъол ва инвентар -----------------------------------
def test_active_reservations_never_share_a_unit(demo_company):
    """*** Як объект — як банди фаъол. *** Ҳар банди зинда объекти ҷудогона дорад."""
    company, _owner = demo_company
    active = list(_demo_reservations(company).filter(status__in=Reservation.ACTIVE_STATUSES))
    unit_ids = [row.unit_id for row in active]
    assert len(unit_ids) >= 6
    assert len(unit_ids) == len(set(unit_ids))


def test_active_reservation_units_are_never_closed(demo_company):
    """Объекти банди фаъол ҲЕҶ ГОҲ ``sold``/``cancelled``/``archived`` намешавад."""
    company, _owner = demo_company
    closed = {Unit.Status.SOLD, Unit.Status.CANCELLED, Unit.Status.ARCHIVED}
    for reservation in _demo_reservations(company).filter(status__in=Reservation.ACTIVE_STATUSES):
        unit = Unit.objects.for_company(company).get(pk=reservation.unit_id)
        assert unit.status not in closed
        assert unit.status in (Unit.Status.RESERVED, Unit.Status.BOOKED)


def test_seed_bootstraps_inventory_when_it_is_missing(make_company):
    """Агар инвентар набошад, ``seed_property_inventory --demo`` даъват мешавад."""
    company, _owner, _ = make_company("Demo Construction", slug=DEMO_SLUG)
    assert not Unit.objects.for_company(company).exists()
    _seed()
    assert Unit.objects.for_company(company).exists()


def test_seed_does_not_create_units_of_its_own(demo_company):
    """Сиди CRM ҳеҷ объекти НАВ намесозад — танҳо аз инвентари мавҷуда мегирад."""
    company, _owner = demo_company
    before = Unit.objects.for_company(company).count()
    _seed()
    assert Unit.objects.for_company(company).count() == before


def test_reservation_snapshot_comes_from_the_real_unit(demo_company):
    """Snapshot-и банд аз ``Unit``-и ВОҚЕӢ гирифта мешавад ва ``Decimal`` аст."""
    company, _owner = demo_company
    for reservation in _demo_reservations(company).select_related("unit"):
        unit = reservation.unit
        assert isinstance(reservation.final_price_snapshot, Decimal)
        assert reservation.final_price_snapshot == (
            unit.final_price if unit.final_price is not None else unit.current_price
        )
        assert reservation.currency == unit.currency
        assert reservation.price_snapshot["base_price"] == str(Decimal(unit.base_price))
        assert reservation.price_snapshot["currency"] == unit.currency


def test_unit_interest_snapshots_are_filled(demo_company):
    """``price_snapshot``/``unit_snapshot`` пур ва пул дар шакли сатри ``Decimal``."""
    company, _owner = demo_company
    for interest in _demo_interests(company).select_related("unit"):
        assert interest.price_snapshot
        assert interest.unit_snapshot
        assert interest.unit_snapshot["number"] == interest.unit.number
        assert isinstance(interest.quoted_price, Decimal)
        assert Decimal(interest.price_snapshot["final_price"]) == interest.quoted_price


def test_money_fields_are_decimal(demo_company):
    """Пул ҳамеша ``Decimal`` аст — ҳеҷ ҷо ``float`` пайдо намешавад."""
    company, _owner = demo_company
    lead = _demo_leads(company).first()
    opportunity = _demo_opportunities(company).first()
    assert isinstance(lead.estimated_budget_min, Decimal)
    assert lead.estimated_budget_min <= lead.estimated_budget_max
    assert isinstance(opportunity.estimated_value, Decimal)
    assert isinstance(opportunity.weighted_value, Decimal)


# --- D) вақт ва мантиқи сана -------------------------------------------------
def test_showing_times_are_ordered(demo_company):
    """``scheduled_end >= scheduled_start`` барои ҳар намоиш."""
    company, _owner = demo_company
    for showing in _demo_showings(company):
        assert showing.scheduled_end >= showing.scheduled_start


def test_activity_times_are_ordered(demo_company):
    """``scheduled_end >= scheduled_start`` барои ҳар фаъолият."""
    company, _owner = demo_company
    for activity in _demo_activities(company):
        assert activity.scheduled_end >= activity.scheduled_start


def test_reservation_hold_window_moves_forward(demo_company):
    """``hold_expires_at > hold_started_at`` — мӯҳлат ҳеҷ гоҳ ба қафо намеравад."""
    company, _owner = demo_company
    for reservation in _demo_reservations(company):
        if reservation.hold_started_at and reservation.hold_expires_at:
            assert reservation.hold_expires_at > reservation.hold_started_at


def test_expired_reservations_are_in_the_past(demo_company):
    """Банди ``expired`` мӯҳлаташ воқеан гузаштааст — dashboard дурӯғ намегӯяд."""
    company, _owner = demo_company
    now = timezone.now()
    expired = _demo_reservations(company).filter(status=Reservation.Status.EXPIRED)
    assert expired.exists()
    for reservation in expired:
        assert reservation.hold_expires_at < now


def test_future_showings_are_really_in_the_future(demo_company):
    """Намоиши ``scheduled``/``confirmed`` дар оянда аст."""
    company, _owner = demo_company
    now = timezone.now()
    future = _demo_showings(company).filter(
        status__in=(PropertyShowing.Status.SCHEDULED, PropertyShowing.Status.CONFIRMED)
    )
    assert future.exists()
    for showing in future:
        assert showing.scheduled_start > now


# --- E) махфият --------------------------------------------------------------
def test_no_email_outside_the_test_domain(demo_company):
    """Ҳеҷ email-и demo берун аз ``@example.test`` — почта ба берун намеравад."""
    company, _owner = demo_company
    emails = list(_demo_contacts(company).values_list("email", flat=True))
    assert len(emails) == seed.CONTACT_COUNT
    assert all(email.endswith(f"@{seed.DEMO_EMAIL_DOMAIN}") for email in emails)


def test_no_phone_outside_the_demo_range(demo_company):
    """Ҳеҷ телефони demo берун аз диапазони ``+99290000xxxx``."""
    company, _owner = demo_company
    phones = list(_demo_contacts(company).values_list("primary_phone", flat=True))
    assert len(phones) == seed.CONTACT_COUNT
    assert all(phone.startswith(seed.DEMO_PHONE_PREFIX) for phone in phones)
    assert len(set(phones)) == len(phones)


def test_document_reference_is_only_a_masked_marker(demo_company):
    """``document_reference`` танҳо ``DEMO-DOC-xxx`` — ҳеҷ рақами ба ҳақиқат монанд."""
    company, _owner = demo_company
    for reference in _demo_contacts(company).values_list("document_reference", flat=True):
        assert reference.startswith(f"{seed.DEMO_PREFIX}DOC-")
        assert len(reference) == len(f"{seed.DEMO_PREFIX}DOC-000")


# --- F) идемпотентӣ ----------------------------------------------------------
def test_second_run_creates_no_duplicates(demo_company):
    """Иҷрои ДУЮМ шумораи ҳеҷ як ҷадвалро тағйир намедиҳад."""
    company, _owner = demo_company
    before = {
        "contacts": _demo_contacts(company).count(),
        "leads": _demo_leads(company).count(),
        "opportunities": _demo_opportunities(company).count(),
        "interests": _demo_interests(company).count(),
        "activities": _demo_activities(company).count(),
        "notes": _demo_notes(company).count(),
        "showings": _demo_showings(company).count(),
        "reservations": _demo_reservations(company).count(),
        "sources": LeadSource.objects.filter(company=company).count(),
        "reasons": LostReason.objects.filter(company=company).count(),
        "types": ActivityType.objects.filter(company=company).count(),
        "stages": DealStage.objects.filter(company=company).count(),
        "teams": SalesTeam.objects.for_company(company).count(),
    }
    _seed()
    after = {
        "contacts": _demo_contacts(company).count(),
        "leads": _demo_leads(company).count(),
        "opportunities": _demo_opportunities(company).count(),
        "interests": _demo_interests(company).count(),
        "activities": _demo_activities(company).count(),
        "notes": _demo_notes(company).count(),
        "showings": _demo_showings(company).count(),
        "reservations": _demo_reservations(company).count(),
        "sources": LeadSource.objects.filter(company=company).count(),
        "reasons": LostReason.objects.filter(company=company).count(),
        "types": ActivityType.objects.filter(company=company).count(),
        "stages": DealStage.objects.filter(company=company).count(),
        "teams": SalesTeam.objects.for_company(company).count(),
    }
    assert after == before


def test_second_run_keeps_the_same_primary_keys(demo_company):
    """Иҷрои дуюм сатрҳоро аз нав НАМЕСОЗАД — ҳамон ID-ҳо мемонанд."""
    company, _owner = demo_company
    before = sorted(str(pk) for pk in _demo_leads(company).values_list("id", flat=True))
    reservations_before = sorted(
        str(pk) for pk in _demo_reservations(company).values_list("id", flat=True)
    )
    _seed()
    assert sorted(str(pk) for pk in _demo_leads(company).values_list("id", flat=True)) == before
    assert (
        sorted(str(pk) for pk in _demo_reservations(company).values_list("id", flat=True))
        == reservations_before
    )


def test_second_run_keeps_the_same_business_identifiers(demo_company):
    """Шиносаҳои устувор (``DEMO-LEAD-001`` …) баъди иҷрои такрорӣ ҳамон мемонанд."""
    company, _owner = demo_company
    before = sorted(_demo_leads(company).values_list("campaign_reference", flat=True))
    numbers_before = sorted(
        _demo_reservations(company).values_list("reservation_number", flat=True)
    )
    _seed()
    assert sorted(_demo_leads(company).values_list("campaign_reference", flat=True)) == before
    assert (
        sorted(_demo_reservations(company).values_list("reservation_number", flat=True))
        == numbers_before
    )
    assert numbers_before[0] == f"{seed.DEMO_RESERVATION_PREFIX}001"


def test_second_run_does_not_reset_state(demo_company):
    """Иҷрои дуюм ҳолат ва ``row_version``-ро БЕҲУДА намеҷунбонад."""
    company, _owner = demo_company
    before = sorted(
        _demo_reservations(company).values_list("reservation_number", "status", "row_version")
    )
    leads_before = sorted(_demo_leads(company).values_list("campaign_reference", "status"))
    _seed()
    after = sorted(
        _demo_reservations(company).values_list("reservation_number", "status", "row_version")
    )
    assert after == before
    assert sorted(_demo_leads(company).values_list("campaign_reference", "status")) == leads_before


def test_second_run_does_not_touch_updated_at(demo_company):
    """Иҷрои дуюм дар як рӯз ягон ``UPDATE`` намедиҳад — ``updated_at`` ҳамон аст."""
    company, _owner = demo_company
    before = sorted(_demo_contacts(company).values_list("document_reference", "updated_at"))
    _seed()
    assert sorted(_demo_contacts(company).values_list("document_reference", "updated_at")) == before


def test_second_run_keeps_frozen_snapshots(demo_company):
    """Snapshot-и нарх «мунҷамид» аст — иҷрои такрорӣ онро аз нав наменависад."""
    company, _owner = demo_company
    before = {
        row.reservation_number: row.price_snapshot["captured_at"]
        for row in _demo_reservations(company)
    }
    _seed()
    after = {
        row.reservation_number: row.price_snapshot["captured_at"]
        for row in _demo_reservations(company)
    }
    assert after == before


def test_manual_rows_survive_a_reseed(make_company):
    """Сатри ДАСТИИ корбар баъди иҷрои такрорӣ бетағйир мемонад."""
    company, _owner, _ = make_company("Demo Construction", slug=DEMO_SLUG)
    manual = _manual_contact(company)
    manual_source = LeadSource.objects.create(company=company, code="website", name="Сайти ман")
    _seed()
    _seed()
    manual.refresh_from_db()
    manual_source.refresh_from_db()
    assert manual.display_name == "Муштарӣ Воқеӣ"
    assert manual.document_reference == "паспорт ****4321"
    assert manual_source.name == "Сайти ман"
    assert CRMContact.objects.for_company(company).filter(pk=manual.pk).exists()


def test_manual_activity_type_is_reused_untouched(make_company):
    """``ActivityType``-и дастӣ бо ҳамон код ламс намешавад ва такрор намегардад."""
    company, _owner, _ = make_company("Demo Construction", slug=DEMO_SLUG)
    manual = ActivityType.objects.create(
        company=company, code=ActivityType.Code.CALL, name="Занги ман", description="дастӣ"
    )
    _seed()
    manual.refresh_from_db()
    assert manual.name == "Занги ман"
    assert manual.description == "дастӣ"
    assert ActivityType.objects.filter(company=company, code=ActivityType.Code.CALL).count() == 1
    assert ActivityType.objects.filter(company=company).count() == 9


# --- G) ҷудокунии tenant -----------------------------------------------------
def test_seed_is_scoped_to_one_tenant(make_company):
    """Сиди як ширкат ба ширкати дигар ягон сатр намегузорад."""
    company_a, _owner_a, _ = make_company("Demo Construction", slug=DEMO_SLUG)
    company_b, _owner_b, _ = make_company("Other Construction", slug=OTHER_SLUG)
    _seed(DEMO_SLUG)
    assert _demo_contacts(company_a).count() == seed.CONTACT_COUNT
    assert _demo_contacts(company_b).count() == 0
    assert _demo_reservations(company_b).count() == 0
    assert not Unit.objects.for_company(company_b).exists()


def test_every_created_row_belongs_to_the_seeded_company(demo_company):
    """Ҳеҷ сатри сидшуда ба ширкати дигар тааллуқ надорад."""
    company, _owner = demo_company
    assert Lead.objects.exclude(company=company).count() == 0
    assert Opportunity.objects.exclude(company=company).count() == 0
    assert Reservation.objects.exclude(company=company).count() == 0


def test_two_tenants_get_identical_business_identifiers(make_company):
    """Детерминизм: ду иҷрои ТОЗА ҳамон шиносаҳоро медиҳанд."""
    company_a, _owner_a, _ = make_company("Demo Construction", slug=DEMO_SLUG)
    company_b, _owner_b, _ = make_company("Other Construction", slug=OTHER_SLUG)
    _seed(DEMO_SLUG)
    _seed(OTHER_SLUG)
    for queryset, field in (
        (_demo_leads, "campaign_reference"),
        (_demo_opportunities, "external_reference"),
        (_demo_contacts, "document_reference"),
        (_demo_reservations, "reservation_number"),
    ):
        left = sorted(queryset(company_a).values_list(field, flat=True))
        right = sorted(queryset(company_b).values_list(field, flat=True))
        assert left == right


def test_two_tenants_get_identical_content(make_company):
    """Детерминизм: на танҳо шиносаҳо, балки худи маълумот низ якхела аст."""
    company_a, _owner_a, _ = make_company("Demo Construction", slug=DEMO_SLUG)
    company_b, _owner_b, _ = make_company("Other Construction", slug=OTHER_SLUG)
    _seed(DEMO_SLUG)
    _seed(OTHER_SLUG)
    fields = ("campaign_reference", "status", "temperature", "score", "estimated_budget_min")
    left = sorted(_demo_leads(company_a).values_list(*fields))
    right = sorted(_demo_leads(company_b).values_list(*fields))
    assert left == right


# --- H) --reset-demo ---------------------------------------------------------
def test_reset_without_permission_raises_command_error(demo_company):
    """Бе ``DEBUG`` ва бе ``ALLOW_DEMO_RESET`` тозакунӣ ТАМОМАН манъ аст."""
    _company, _owner = demo_company
    with pytest.raises(CommandError):
        _reset()
    assert _demo_contacts(_company).count() == seed.CONTACT_COUNT


def test_reset_is_allowed_when_debug_is_on(demo_company, settings):
    """``DEBUG=True`` дарвозаи дуюми иҷозат аст."""
    company, _owner = demo_company
    settings.DEBUG = True
    _reset()
    assert _demo_contacts(company).count() == 0


def test_reset_is_allowed_with_explicit_flag(demo_company, allow_reset):
    """``ALLOW_DEMO_RESET=true`` иҷозати ОШКОРО медиҳад."""
    company, _owner = demo_company
    _reset()
    assert _demo_contacts(company).count() == 0


def test_reset_removes_every_demo_marked_row(demo_company, allow_reset):
    """Тозакунӣ ҳамаи сатрҳои маркердорро мебарад."""
    company, _owner = demo_company
    _reset()
    assert _demo_contacts(company).count() == 0
    assert _demo_leads(company).count() == 0
    assert _demo_opportunities(company).count() == 0
    assert _demo_interests(company).count() == 0
    assert _demo_activities(company).count() == 0
    assert _demo_notes(company).count() == 0
    assert _demo_showings(company).count() == 0
    assert _demo_reservations(company).count() == 0
    assert LeadSource.objects.filter(company=company).count() == 0
    assert LostReason.objects.filter(company=company).count() == 0
    assert SalesTeam.objects.for_company(company).count() == 0


def test_reset_keeps_manual_rows(make_company, allow_reset):
    """*** Тозакунӣ сатри ДАСТИИ корбарро ҳеҷ гоҳ ламс намекунад. ***"""
    company, _owner, _ = make_company("Demo Construction", slug=DEMO_SLUG)
    manual_contact = _manual_contact(company)
    manual_source = LeadSource.objects.create(company=company, code="website", name="Сайти ман")
    manual_reason = LostReason.objects.create(company=company, code="own", name="Сабаби ман")
    manual_lead = Lead.objects.create(
        company=company, contact=manual_contact, title="Дархости воқеӣ"
    )
    _seed()
    _reset()
    assert CRMContact.objects.for_company(company).filter(pk=manual_contact.pk).exists()
    assert Lead.objects.for_company(company).filter(pk=manual_lead.pk).exists()
    assert LeadSource.objects.filter(pk=manual_source.pk).exists()
    assert LostReason.objects.filter(pk=manual_reason.pk).exists()


def test_reset_keeps_system_deal_stages(demo_company, allow_reset):
    """Марҳилаҳои системавӣ конфигуратсияи ВОҚЕИИ ширкатанд — тозакунӣ онҳоро намебарад."""
    company, _owner = demo_company
    _reset()
    assert DealStage.objects.filter(company=company, is_system=True).count() == 12


def test_reset_returns_units_to_available(demo_company, allow_reset):
    """Объектҳои бо банди demo машғулшуда ба ``available`` бармегарданд."""
    company, _owner = demo_company
    held = [row.unit_id for row in _demo_reservations(company)]
    assert (
        Unit.objects.for_company(company).filter(pk__in=held, status=Unit.Status.RESERVED).exists()
    )
    _reset()
    statuses = set(
        Unit.objects.for_company(company).filter(pk__in=held).values_list("status", flat=True)
    )
    assert statuses == {Unit.Status.AVAILABLE}


def test_reset_keeps_the_property_inventory(demo_company, allow_reset):
    """Тозакунии CRM инвентари Phase 2-ро нест намекунад."""
    company, _owner = demo_company
    before = Unit.objects.for_company(company).count()
    _reset()
    assert Unit.objects.for_company(company).count() == before


def test_reset_then_seed_restores_the_same_identifiers(demo_company, allow_reset):
    """Тозакунӣ + сиди нав ҲАМОН шиносаҳоро бармегардонад (детерминизми пурра)."""
    company, _owner = demo_company
    before = sorted(_demo_reservations(company).values_list("reservation_number", flat=True))
    _reset()
    _seed()
    assert (
        sorted(_demo_reservations(company).values_list("reservation_number", flat=True)) == before
    )
    assert _demo_contacts(company).count() == seed.CONTACT_COUNT


def test_reset_and_seed_in_one_call(demo_company, allow_reset):
    """``--demo --reset-demo`` дар як даъват тоза мекунад ва аз нав месозад."""
    company, _owner = demo_company
    call_command("seed_sales_crm", "--demo", "--reset-demo", "--company-slug", DEMO_SLUG)
    assert _demo_contacts(company).count() == seed.CONTACT_COUNT
    assert _demo_reservations(company).count() == seed.RESERVATION_COUNT


# --- I) рафтори худи фармон --------------------------------------------------
def test_command_without_flags_does_nothing(make_company):
    """Бе ``--demo`` ва бе ``--reset-demo`` фармон ҳеҷ чиз намесозад."""
    company, _owner, _ = make_company("Demo Construction", slug=DEMO_SLUG)
    call_command("seed_sales_crm", "--company-slug", DEMO_SLUG)
    assert _demo_contacts(company).count() == 0


def test_missing_company_is_graceful():
    """Ширкати нобуда — паём, на trace: сид дар pipeline-и CI намеафтад."""
    call_command("seed_sales_crm", "--demo", "--company-slug", "nope")
    assert CRMContact.objects.count() == 0


def test_reset_guard_runs_before_company_lookup():
    """Дарвозаи иҷозат ПЕШ аз ҷустуҷӯи ширкат кор мекунад."""
    with pytest.raises(CommandError):
        call_command("seed_sales_crm", "--reset-demo", "--company-slug", "nope")


def test_assert_reset_allowed_is_a_pure_gate(settings):
    """``assert_reset_allowed`` ҳарду дарвозаро мешиносад."""
    settings.DEBUG = False
    settings.ALLOW_DEMO_RESET = False
    with pytest.raises(CommandError):
        seed.assert_reset_allowed()
    settings.ALLOW_DEMO_RESET = True
    seed.assert_reset_allowed()
    settings.ALLOW_DEMO_RESET = False
    settings.DEBUG = True
    seed.assert_reset_allowed()
