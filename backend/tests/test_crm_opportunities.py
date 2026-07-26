"""Phase 3 — Opportunity: марҳилаҳо, талаботи онҳо ва хотимаи deal.

Диққати асосӣ ба ТАЛАБОТИ марҳила аст. «Ба марҳилаи ``reservation`` гузар» бе
банди воқеии объект deal-и дурӯғ месозад ва тамоми ҳисоботи қубурро вайрон
мекунад, бинобар ин ҳар талабот тести ҷудогонаи худро дорад: аввал бе шарт
(``422 missing_stage_requirements`` бо рӯйхати дақиқ), баъд бо шарт (``200``).
"""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

import pytest
from django.urls import include, path
from django.utils import timezone

from apps.crm.models import (
    CRMContact,
    DealStage,
    Lead,
    LostReason,
    Opportunity,
    PropertyShowing,
    UnitInterest,
)
from apps.crm.services_opportunities import compute_weighted_value, ensure_system_deal_stages
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.properties.models import Building, Unit
from apps.reservations.models import Reservation

urlpatterns = [path("api/v1/", include("apps.crm.urls_leads"))]

pytestmark = [pytest.mark.django_db, pytest.mark.urls("tests.test_crm_opportunities")]

URL = "/api/v1/crm/opportunities/"

_PHONE_SEQ = {"n": 0}


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role, *, status=Membership.Status.ACTIVE):
    membership = Membership.objects.create(company=company, user=user, status=status)
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _contact(company, *, reachable=True, **extra):
    _PHONE_SEQ["n"] += 1
    phone = f"99291000{_PHONE_SEQ['n']:04d}" if reachable else ""
    return CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Тест",
        last_name="Муштарӣ",
        display_name=extra.pop("display_name", "Тест Муштарӣ"),
        primary_phone=phone,
        **extra,
    )


def _unit(company, *, number="1"):
    project = Project.objects.create(company=company, name=f"P{number}", code=f"P{number}")
    building = Building.objects.create(
        company=company, project=project, name=f"B{number}", code=f"B{number}"
    )
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        number=number,
        status=Unit.Status.AVAILABLE,
        base_price=Decimal("100000.00"),
        final_price=Decimal("100000.00"),
        current_price=Decimal("100000.00"),
    )


def _stage(company, code):
    ensure_system_deal_stages(company)
    return DealStage.objects.get(company=company, code=code)


def _opportunity(company, *, contact=None, stage_code=DealStage.Code.NEW, **extra):
    stage = _stage(company, stage_code)
    defaults = {
        "title": "Deal-и тестӣ",
        "estimated_value": Decimal("100000.00"),
        "probability_percent": 35,
        "currency": "TJS",
    }
    defaults.update(extra)
    defaults.setdefault(
        "weighted_value",
        compute_weighted_value(defaults["estimated_value"], defaults["probability_percent"]),
    )
    return Opportunity.objects.create(
        company=company,
        contact=contact or _contact(company),
        stage=stage,
        status=Opportunity.Status.OPEN,
        stage_entered_at=timezone.now(),
        **defaults,
    )


def _reservation(company, opportunity, unit, *, number, status):
    now = timezone.now()
    return Reservation.objects.create(
        company=company,
        reservation_number=number,
        contact=opportunity.contact,
        opportunity=opportunity,
        unit=unit,
        status=status,
        reservation_type=Reservation.ReservationType.CONFIRMED_RESERVATION,
        hold_started_at=now,
        hold_expires_at=now + timedelta(days=3),
    )


def _post(client, opportunity, action, body):
    return client.post(f"{URL}{opportunity.id}/{action}/", body, format="json")


def _move(client, opportunity, code, *, version=None):
    stage = _stage(opportunity.company, code)
    return _post(
        client,
        opportunity,
        "change-stage",
        {
            "to_stage": str(stage.id),
            "expected_version": opportunity.row_version if version is None else version,
        },
    )


def _error(response):
    return response.json()["error"]


def _missing(response):
    return {item["requirement"] for item in _error(response)["details"]["missing"]}


# --- сохтан ва ҳисоби арзиш --------------------------------------------------
def test_create_sets_initial_stage_and_weighted_value(make_company, auth_client):
    """Марҳилаи ибтидоӣ аз луғати ширкат меояд, на аз клиент."""
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    client = auth_client(owner, company)
    resp = client.post(
        URL,
        {
            "contact": str(contact.id),
            "title": "Deal-и нав",
            "estimated_value": "200000.00",
            "probability_percent": 25,
            # Кӯшиши гузоштани ҳолат/марҳила — бояд нодида гирифта шавад.
            "status": Opportunity.Status.WON,
        },
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    body = resp.json()
    assert body["status"] == Opportunity.Status.OPEN
    assert Decimal(body["weighted_value"]) == Decimal("50000.00")
    assert DealStage.objects.get(pk=body["stage"]).code == DealStage.Code.NEW
    assert body["stage_entered_at"] is not None


def test_weighted_value_is_recomputed_on_update(make_company, auth_client):
    """Таҳрири оддӣ низ арзиши вазншударо нав мекунад."""
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    client = auth_client(owner, company)
    resp = client.patch(
        f"{URL}{opportunity.id}/",
        {
            "estimated_value": "80000.00",
            "probability_percent": 50,
            "expected_version": opportunity.row_version,
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert Decimal(resp.json()["weighted_value"]) == Decimal("40000.00")


@pytest.mark.parametrize(
    "value,probability,expected",
    [
        ("100000.00", 35, "35000.00"),
        ("99999.99", 33, "33000.00"),
        ("0.00", 100, "0.00"),
        ("150000.00", 0, "0.00"),
    ],
)
def test_weighted_value_uses_decimal_rounding(
    make_company, auth_client, value, probability, expected
):
    """Пул ҳамеша Decimal аст — ҷамъи қубур набояд хатои дуӣ ҷамъ кунад."""
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    client = auth_client(owner, company)
    resp = client.post(
        URL,
        {
            "contact": str(contact.id),
            "estimated_value": value,
            "probability_percent": probability,
        },
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    assert Decimal(resp.json()["weighted_value"]) == Decimal(expected)


def test_patch_cannot_change_stage_or_status(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    won_stage = _stage(company, DealStage.Code.WON)
    client = auth_client(owner, company)
    resp = client.patch(
        f"{URL}{opportunity.id}/",
        {
            "stage": str(won_stage.id),
            "status": Opportunity.Status.WON,
            "title": "Ном иваз шуд",
            "expected_version": opportunity.row_version,
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    opportunity.refresh_from_db()
    assert opportunity.status == Opportunity.Status.OPEN
    assert opportunity.stage.code == DealStage.Code.NEW
    assert opportunity.title == "Ном иваз шуд"


# --- optimistic locking ------------------------------------------------------
def test_change_stage_requires_expected_version(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    stage = _stage(company, DealStage.Code.CONTACTED)
    client = auth_client(owner, company)
    resp = _post(client, opportunity, "change-stage", {"to_stage": str(stage.id)})
    assert resp.status_code == 400
    assert _error(resp)["code"] in {"expected_version_required", "validation_error"}


def test_change_stage_stale_version_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    client = auth_client(owner, company)
    resp = _move(client, opportunity, DealStage.Code.CONTACTED, version=99)
    assert resp.status_code == 409
    assert _error(resp)["code"] == "stale_version"
    opportunity.refresh_from_db()
    assert opportunity.stage.code == DealStage.Code.NEW


# --- гузаришҳои манъшуда -----------------------------------------------------
def test_change_stage_to_same_stage_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    client = auth_client(owner, company)
    resp = _move(client, opportunity, DealStage.Code.NEW)
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "invalid_deal_stage_transition"
    assert _error(resp)["details"]["reason"] == "same_stage"


@pytest.mark.parametrize(
    "code,required_action",
    [
        (DealStage.Code.WON, "mark_won"),
        (DealStage.Code.LOST, "mark_lost"),
        (DealStage.Code.CANCELLED, "mark_lost"),
    ],
)
def test_closing_stage_needs_dedicated_action(make_company, auth_client, code, required_action):
    """Бастани deal ҳаракати оддии марҳила НЕСТ — амали алоҳида лозим аст."""
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    client = auth_client(owner, company)
    resp = _move(client, opportunity, code)
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "invalid_deal_stage_transition"
    assert _error(resp)["details"]["required_action"] == required_action
    opportunity.refresh_from_db()
    assert opportunity.status == Opportunity.Status.OPEN


def test_closed_opportunity_does_not_move(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    client = auth_client(owner, company)
    won = _post(
        client,
        opportunity,
        "mark-won",
        {
            "reason": "шартнома имзо шуд",
            "external_reference": "1C-2026-001",
            "expected_version": opportunity.row_version,
        },
    )
    assert won.status_code == 200, won.json()
    opportunity.refresh_from_db()
    resp = _move(client, opportunity, DealStage.Code.CONTACTED)
    assert resp.status_code == 409
    assert _error(resp)["details"]["reason"] == "opportunity_closed"


def test_inactive_stage_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    stage = _stage(company, DealStage.Code.CONTACTED)
    stage.is_active = False
    stage.save(update_fields=["is_active", "updated_at"])
    client = auth_client(owner, company)
    resp = _post(
        client,
        opportunity,
        "change-stage",
        {"to_stage": str(stage.id), "expected_version": opportunity.row_version},
    )
    assert resp.status_code == 409
    assert _error(resp)["details"]["reason"] == "stage_inactive"


def test_cross_tenant_stage_is_rejected(make_company, auth_client):
    """Марҳилаи ширкати дигар ҳатто ҳамчун ID қабул намешавад."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    opportunity = _opportunity(company_a)
    foreign_stage = _stage(company_b, DealStage.Code.CONTACTED)
    client = auth_client(owner_a, company_a)
    resp = _post(
        client,
        opportunity,
        "change-stage",
        {"to_stage": str(foreign_stage.id), "expected_version": opportunity.row_version},
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["code"] == "validation_error"


# --- талаботи марҳилаҳо ------------------------------------------------------
def test_qualified_requires_reachable_contact(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company, contact=_contact(company, reachable=False))
    client = auth_client(owner, company)
    resp = _move(client, opportunity, DealStage.Code.QUALIFIED)
    assert resp.status_code == 422, resp.json()
    assert _error(resp)["code"] == "missing_stage_requirements"
    assert _missing(resp) == {"contact"}


def test_qualified_passes_with_phone(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    client = auth_client(owner, company)
    resp = _move(client, opportunity, DealStage.Code.QUALIFIED)
    assert resp.status_code == 200, resp.json()
    assert DealStage.objects.get(pk=resp.json()["stage"]).code == DealStage.Code.QUALIFIED


def test_unit_selection_requires_active_unit_interest(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    client = auth_client(owner, company)
    resp = _move(client, opportunity, DealStage.Code.UNIT_SELECTION)
    assert resp.status_code == 422
    assert _missing(resp) == {"unit_interest"}

    UnitInterest.objects.create(
        company=company,
        opportunity=opportunity,
        contact=opportunity.contact,
        unit=_unit(company),
        is_active=True,
    )
    opportunity.refresh_from_db()
    assert _move(client, opportunity, DealStage.Code.UNIT_SELECTION).status_code == 200


def test_inactive_unit_interest_does_not_satisfy_stage(make_company, auth_client):
    """Таваҷҷуҳи радшуда интихоби объект нест."""
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    UnitInterest.objects.create(
        company=company,
        opportunity=opportunity,
        contact=opportunity.contact,
        unit=_unit(company),
        is_active=False,
        interest_level=UnitInterest.InterestLevel.REJECTED,
    )
    client = auth_client(owner, company)
    resp = _move(client, opportunity, DealStage.Code.UNIT_SELECTION)
    assert resp.status_code == 422
    assert _missing(resp) == {"unit_interest"}


def test_showing_requires_scheduled_or_completed_showing(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    unit = _unit(company)
    client = auth_client(owner, company)
    now = timezone.now()

    cancelled = PropertyShowing.objects.create(
        company=company,
        contact=opportunity.contact,
        opportunity=opportunity,
        unit=unit,
        scheduled_start=now,
        scheduled_end=now + timedelta(hours=1),
        status=PropertyShowing.Status.CANCELLED,
    )
    resp = _move(client, opportunity, DealStage.Code.SHOWING)
    assert resp.status_code == 422, resp.json()
    assert _missing(resp) == {"showing"}

    cancelled.status = PropertyShowing.Status.SCHEDULED
    cancelled.save(update_fields=["status", "updated_at"])
    opportunity.refresh_from_db()
    assert _move(client, opportunity, DealStage.Code.SHOWING).status_code == 200


def test_reservation_stage_requires_active_reservation(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    unit = _unit(company)
    client = auth_client(owner, company)

    resp = _move(client, opportunity, DealStage.Code.RESERVATION)
    assert resp.status_code == 422
    assert _missing(resp) == {"reservation"}

    _reservation(company, opportunity, unit, number="RES-1", status=Reservation.Status.ACTIVE)
    opportunity.refresh_from_db()
    assert _move(client, opportunity, DealStage.Code.RESERVATION).status_code == 200


def test_cancelled_reservation_does_not_satisfy_stage(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    unit = _unit(company)
    _reservation(company, opportunity, unit, number="RES-C", status=Reservation.Status.CANCELLED)
    client = auth_client(owner, company)
    resp = _move(client, opportunity, DealStage.Code.RESERVATION)
    assert resp.status_code == 422
    assert _missing(resp) == {"reservation"}


def test_ready_for_contract_needs_confirmed_reservation(make_company, auth_client):
    """Банди ФАЪОЛ кофӣ нест — маҳз ТАСДИҚШУДА лозим аст."""
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    unit = _unit(company)
    _reservation(company, opportunity, unit, number="RES-A", status=Reservation.Status.ACTIVE)
    client = auth_client(owner, company)
    resp = _move(client, opportunity, DealStage.Code.READY_FOR_CONTRACT)
    assert resp.status_code == 422, resp.json()
    assert "confirmed_reservation" in _missing(resp)


def test_ready_for_contract_needs_price_snapshot(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    unit = _unit(company)
    _reservation(company, opportunity, unit, number="RES-P", status=Reservation.Status.CONFIRMED)
    client = auth_client(owner, company)
    resp = _move(client, opportunity, DealStage.Code.READY_FOR_CONTRACT)
    assert resp.status_code == 422
    assert _missing(resp) == {"price_snapshot"}


def test_ready_for_contract_needs_customer_details(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company, reachable=False, display_name="")
    opportunity = _opportunity(company, contact=contact)
    unit = _unit(company)
    reservation = _reservation(
        company, opportunity, unit, number="RES-D", status=Reservation.Status.CONFIRMED
    )
    reservation.final_price_snapshot = Decimal("100000.00")
    reservation.confirmed_at = timezone.now()
    reservation.save(update_fields=["final_price_snapshot", "confirmed_at", "updated_at"])
    contact.first_name = ""
    contact.last_name = ""
    contact.save(update_fields=["first_name", "last_name", "updated_at"])

    client = auth_client(owner, company)
    resp = _move(client, opportunity, DealStage.Code.READY_FOR_CONTRACT)
    assert resp.status_code == 422, resp.json()
    assert _missing(resp) == {"customer_name", "customer_phone"}


def test_ready_for_contract_passes_when_everything_is_in_place(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    unit = _unit(company)
    reservation = _reservation(
        company, opportunity, unit, number="RES-OK", status=Reservation.Status.CONFIRMED
    )
    reservation.confirmed_at = timezone.now()
    reservation.final_price_snapshot = Decimal("100000.00")
    reservation.price_snapshot = {"base": "100000.00", "final": "100000.00"}
    reservation.save(
        update_fields=["confirmed_at", "final_price_snapshot", "price_snapshot", "updated_at"]
    )
    client = auth_client(owner, company)
    resp = _move(client, opportunity, DealStage.Code.READY_FOR_CONTRACT)
    assert resp.status_code == 200, resp.json()
    assert DealStage.objects.get(pk=resp.json()["stage"]).code == DealStage.Code.READY_FOR_CONTRACT


# --- таърих ва row_version ---------------------------------------------------
def test_change_stage_records_history_and_bumps_version(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    client = auth_client(owner, company)
    resp = _post(
        client,
        opportunity,
        "change-stage",
        {
            "to_stage": str(_stage(company, DealStage.Code.CONTACTED).id),
            "reason": "занги аввал",
            "expected_version": opportunity.row_version,
        },
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["row_version"] == opportunity.row_version + 1

    rows = client.get(f"{URL}{opportunity.id}/history/").json()["results"]
    assert rows[0]["reason"] == "занги аввал"
    assert rows[0]["version_before"] == opportunity.row_version
    assert rows[0]["version_after"] == opportunity.row_version + 1
    assert DealStage.objects.get(pk=rows[0]["to_stage"]).code == DealStage.Code.CONTACTED


# --- иҷозатҳо ----------------------------------------------------------------
def test_change_stage_requires_permission(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")  # crm_opportunity.change_stage надорад
    client = auth_client(agent, company)
    resp = _move(client, opportunity, DealStage.Code.CONTACTED)
    assert resp.status_code == 403
    assert _error(resp)["details"]["required_permission"] == "crm_opportunity.change_stage"


def test_mark_won_requires_permission(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    client = auth_client(agent, company)
    resp = _post(
        client,
        opportunity,
        "mark-won",
        {"reason": "х", "external_reference": "y", "expected_version": opportunity.row_version},
    )
    assert resp.status_code == 403


# --- mark-won ----------------------------------------------------------------
def test_mark_won_requires_external_reference(make_company, auth_client):
    """Дар Phase 3 шартнома нест — истиноди берунӣ ягона исботи бурд аст."""
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    client = auth_client(owner, company)
    resp = _post(
        client,
        opportunity,
        "mark-won",
        {"reason": "мизоҷ пардохт кард", "expected_version": opportunity.row_version},
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["code"] == "validation_error"
    opportunity.refresh_from_db()
    assert opportunity.status == Opportunity.Status.OPEN


def test_mark_won_requires_reason(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    client = auth_client(owner, company)
    resp = _post(
        client,
        opportunity,
        "mark-won",
        {"external_reference": "1C-77", "expected_version": opportunity.row_version},
    )
    assert resp.status_code == 400
    opportunity.refresh_from_db()
    assert opportunity.status == Opportunity.Status.OPEN


def test_mark_won_closes_deal_and_records_reference(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    client = auth_client(owner, company)
    resp = _post(
        client,
        opportunity,
        "mark-won",
        {
            "reason": "шартномаи коғазӣ №77",
            "external_reference": "1C-2026-000077",
            "expected_version": opportunity.row_version,
        },
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["status"] == Opportunity.Status.WON
    assert body["external_reference"] == "1C-2026-000077"
    assert body["won_at"] is not None
    assert DealStage.objects.get(pk=body["stage"]).code == DealStage.Code.WON

    rows = client.get(f"{URL}{opportunity.id}/history/").json()["results"]
    assert rows[0]["to_status"] == Opportunity.Status.WON
    assert rows[0]["metadata"]["external_reference"] == "1C-2026-000077"


def test_mark_won_twice_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    client = auth_client(owner, company)
    payload = {
        "reason": "бурд",
        "external_reference": "1C-1",
        "expected_version": opportunity.row_version,
    }
    assert _post(client, opportunity, "mark-won", payload).status_code == 200
    opportunity.refresh_from_db()
    payload["expected_version"] = opportunity.row_version
    resp = _post(client, opportunity, "mark-won", payload)
    assert resp.status_code == 409
    assert _error(resp)["code"] == "invalid_deal_stage_transition"


# --- mark-lost ---------------------------------------------------------------
def test_mark_lost_requires_lost_reason(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    client = auth_client(owner, company)
    resp = _post(
        client,
        opportunity,
        "mark-lost",
        {"reason": "мизоҷ рафт", "expected_version": opportunity.row_version},
    )
    assert resp.status_code == 400, resp.json()
    opportunity.refresh_from_db()
    assert opportunity.status == Opportunity.Status.OPEN


def test_mark_lost_requires_reason(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    reason = LostReason.objects.create(company=company, code="price", name="Нарх")
    client = auth_client(owner, company)
    resp = _post(
        client,
        opportunity,
        "mark-lost",
        {
            "reason": "",
            "lost_reason": str(reason.id),
            "expected_version": opportunity.row_version,
        },
    )
    assert resp.status_code == 400
    opportunity.refresh_from_db()
    assert opportunity.status == Opportunity.Status.OPEN


def test_mark_lost_closes_deal(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    reason = LostReason.objects.create(company=company, code="price", name="Нарх")
    client = auth_client(owner, company)
    resp = _post(
        client,
        opportunity,
        "mark-lost",
        {
            "reason": "нарх барои мизоҷ баланд буд",
            "lost_reason": str(reason.id),
            "expected_version": opportunity.row_version,
        },
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["status"] == Opportunity.Status.LOST
    assert body["lost_reason"] == str(reason.id)
    assert DealStage.objects.get(pk=body["stage"]).code == DealStage.Code.LOST


def test_mark_lost_rejects_cross_tenant_reason(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    opportunity = _opportunity(company_a)
    foreign_reason = LostReason.objects.create(company=company_b, code="price", name="Нарх")
    client = auth_client(owner_a, company_a)
    resp = _post(
        client,
        opportunity,
        "mark-lost",
        {
            "reason": "сабаб",
            "lost_reason": str(foreign_reason.id),
            "expected_version": opportunity.row_version,
        },
    )
    assert resp.status_code == 400, resp.json()
    opportunity.refresh_from_db()
    assert opportunity.status == Opportunity.Status.OPEN


# --- таъин -------------------------------------------------------------------
def test_assign_opportunity_sets_assignee(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    client = auth_client(owner, company)
    resp = _post(
        client,
        opportunity,
        "assign",
        {"assigned_to": str(agent.id), "expected_version": opportunity.row_version},
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["assigned_to"] == str(agent.id)


def test_assign_opportunity_cross_tenant_is_rejected(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    _company_b, owner_b, _ = make_company("Beta", slug="beta")
    opportunity = _opportunity(company_a)
    client = auth_client(owner_a, company_a)
    resp = _post(
        client,
        opportunity,
        "assign",
        {"assigned_to": str(owner_b.id), "expected_version": opportunity.row_version},
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["code"] == "cross_tenant_reference"


# --- allowed-actions ---------------------------------------------------------
def test_allowed_actions_reports_missing_requirements(make_company, auth_client):
    """UI бояд пеш аз пахши тугма бидонад, ки чӣ намерасад."""
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    client = auth_client(owner, company)
    body = client.get(f"{URL}{opportunity.id}/allowed-actions/").json()
    stages = {item["code"]: item for item in body["allowed_stages"]}

    assert DealStage.Code.WON not in stages  # марҳилаи хотимавӣ ин ҷо нест
    assert stages[DealStage.Code.QUALIFIED]["available"] is True
    assert stages[DealStage.Code.RESERVATION]["available"] is False
    assert stages[DealStage.Code.RESERVATION]["missing"][0]["requirement"] == "reservation"
    assert {"view", "update", "mark_won", "mark_lost"} <= set(body["actions"])
    assert Decimal(body["weighted_value"]) == Decimal("35000.00")


def test_allowed_actions_hides_mutations_for_closed_deal(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    client = auth_client(owner, company)
    _post(
        client,
        opportunity,
        "mark-won",
        {
            "reason": "бурд",
            "external_reference": "1C-9",
            "expected_version": opportunity.row_version,
        },
    )
    body = client.get(f"{URL}{opportunity.id}/allowed-actions/").json()
    assert body["actions"] == ["view"]
    assert body["allowed_stages"] == []


# --- изолятсияи tenant ва филтрҳо --------------------------------------------
def test_cross_tenant_opportunity_is_not_found(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    foreign = _opportunity(company_b)
    client = auth_client(owner_a, company_a)
    assert client.get(f"{URL}{foreign.id}/").status_code == 404
    assert client.get(f"{URL}{foreign.id}/history/").status_code == 404
    assert client.get(f"{URL}{foreign.id}/allowed-actions/").status_code == 404


def test_filter_by_stage_and_value_range(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    _opportunity(company, estimated_value=Decimal("50000.00"))
    _opportunity(company, stage_code=DealStage.Code.CONTACTED, estimated_value=Decimal("500000.00"))
    client = auth_client(owner, company)
    contacted = _stage(company, DealStage.Code.CONTACTED)
    assert client.get(f"{URL}?stage={contacted.id}").json()["count"] == 1
    assert client.get(f"{URL}?value_min=100000").json()["count"] == 1
    assert client.get(f"{URL}?value_max=100000").json()["count"] == 1


def test_filter_stale_deals(make_company, auth_client):
    """Deal-и дар як марҳила хобида бояд ҷудо шавад."""
    company, owner, _ = make_company("Acme", slug="acme")
    fresh = _opportunity(company)
    stale = _opportunity(company)
    stale.stage_entered_at = timezone.now() - timedelta(days=30)
    stale.save(update_fields=["stage_entered_at", "updated_at"])
    client = auth_client(owner, company)

    body = client.get(f"{URL}?stale=true").json()
    assert body["count"] == 1
    assert body["results"][0]["id"] == str(stale.id)
    assert client.get(f"{URL}?stale=true&stale_days=60").json()["count"] == 0
    fresh_body = client.get(f"{URL}?stale=false").json()
    assert fresh_body["count"] == 1
    assert fresh_body["results"][0]["id"] == str(fresh.id)


def test_lead_link_is_immutable_after_creation(make_company, auth_client):
    """``uq_opportunity_lead`` як deal ба як lead медиҳад — пайванд қулф аст."""
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    lead = Lead.objects.create(company=company, contact=contact, title="L", status=Lead.Status.NEW)
    other_lead = Lead.objects.create(
        company=company, contact=contact, title="L2", status=Lead.Status.NEW
    )
    opportunity = _opportunity(company, contact=contact, lead=lead)
    client = auth_client(owner, company)
    resp = client.patch(
        f"{URL}{opportunity.id}/",
        {"lead": str(other_lead.id), "expected_version": opportunity.row_version},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    opportunity.refresh_from_db()
    assert opportunity.lead_id == lead.id
