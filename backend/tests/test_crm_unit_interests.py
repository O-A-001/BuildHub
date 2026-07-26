"""Phase 3 — UnitInterest: snapshot-ҳо, дубликат, объекти асосӣ ва рад/барқарор.

Ҳар тест ЯК кафолати мушаххасро мустаҳкам мекунад, то он бе огоҳӣ гум нашавад:
кадом ҳолати объект сабтро иҷозат медиҳад, чаро snapshot ҳеҷ гоҳ аз нав навишта
намешавад, чаро дар як deal танҳо як объекти асосӣ мемонад ва чаро ``DELETE``
умуман вуҷуд надорад.

URL-ҳо тавассути ``pytest.mark.urls`` васл мешаванд: router дар
``apps/crm/urls_interests.py`` зиндагӣ мекунад ва ба URLconf-и умумӣ аз ҷониби
модули васлкунӣ ҳамроҳ мешавад — тестҳо набояд ба тартиби он васл вобаста бошанд.
"""

from __future__ import annotations

from decimal import Decimal

import pytest
from django.urls import include, path
from django.utils import timezone

from apps.common import exceptions as err
from apps.crm import services_interests as services
from apps.crm.models import (
    CRMContact,
    CRMHistorySource,
    DealStage,
    Lead,
    Opportunity,
    UnitInterest,
    UnitInterestHistory,
)
from apps.crm.services_opportunities import ensure_system_deal_stages
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.properties.models import Building, Unit

urlpatterns = [path("api/v1/", include("apps.crm.urls_interests"))]

pytestmark = [pytest.mark.django_db, pytest.mark.urls("tests.test_crm_unit_interests")]

URL = "/api/v1/crm/unit-interests/"

#: Ҳисобкунакҳо: ``uq_crm_contact_company_phone`` ва ``uq_unit_building_number``
#: такрорро манъ мекунанд, бинобар ин ҳар объекти тест рақами худро мегирад.
_SEQ = {"phone": 0, "unit": 0}

#: Иҷозати «ҳама чиз мумкин» барои даъвати мустақими service дар тестҳо.
ALLOW_ALL = None


def _allow_all(_code: str) -> bool:
    return True


def _deny_all(_code: str) -> bool:
    return False


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role, *, status=Membership.Status.ACTIVE):
    membership = Membership.objects.create(company=company, user=user, status=status)
    assign_role(membership, role)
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
        primary_phone=extra.pop("primary_phone", f"99293000{_SEQ['phone']:04d}"),
        **extra,
    )


def _unit(company, *, status=Unit.Status.AVAILABLE, project=None, **extra):
    _SEQ["unit"] += 1
    tag = f"U{_SEQ['unit']}"
    project = project or Project.objects.create(company=company, name=tag, code=tag)
    building = Building.objects.create(company=company, project=project, name=tag, code=tag)
    defaults = {
        "number": tag,
        "internal_code": f"INT-{tag}",
        "floor_number": 3,
        "rooms": 2,
        "bedrooms": 1,
        "total_area": Decimal("64.50"),
        "finishing_type": "",
        "view_type": "",
        "currency": "TJS",
        "base_price": Decimal("120000.00"),
        "discount_amount": Decimal("20000.00"),
        "final_price": Decimal("100000.00"),
        "current_price": Decimal("100000.00"),
        "price_per_m2": Decimal("1550.39"),
    }
    defaults.update(extra)
    return Unit.objects.create(
        company=company, project=project, building=building, status=status, **defaults
    )


def _lead(company, *, contact=None):
    return Lead.objects.create(
        company=company,
        contact=contact or _contact(company),
        status=Lead.Status.QUALIFIED,
        title="Lead-и тестӣ",
        currency="TJS",
    )


def _opportunity(company, *, contact=None, lead=None):
    ensure_system_deal_stages(company)
    stage = DealStage.objects.get(company=company, code=DealStage.Code.NEW)
    return Opportunity.objects.create(
        company=company,
        lead=lead,
        contact=contact or (lead.contact if lead is not None else _contact(company)),
        stage=stage,
        status=Opportunity.Status.OPEN,
        title="Deal-и тестӣ",
        currency="TJS",
        stage_entered_at=timezone.now(),
    )


def _interest(company, *, opportunity=None, unit=None, contact=None, actor=None, **extra):
    """Таваҷҷуҳро тавассути ҳамон қабати service месозад (на bypass-и ORM)."""
    contact = contact or (opportunity.contact if opportunity is not None else _contact(company))
    interest, _warnings = services.create_interest(
        company=company,
        contact=contact,
        unit=unit or _unit(company),
        opportunity=opportunity,
        actor=actor,
        has_permission=_allow_all,
        **extra,
    )
    return interest


def _post(client, interest, action, body):
    return client.post(f"{URL}{interest.id}/{action}/", body, format="json")


def _error(response):
    return response.json()["error"]


# --- A) сохтан ва snapshot-ҳо ------------------------------------------------
def test_create_captures_price_snapshot(make_company, auth_client):
    """Нархи лаҳзаи пешниҳод «мунҷамид» мешавад — ҳамаи қиматҳо САТРИ Decimal."""
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    contact = _contact(company)
    client = auth_client(owner, company)
    resp = client.post(URL, {"contact": str(contact.id), "unit": str(unit.id)}, format="json")
    assert resp.status_code == 201, resp.json()
    snapshot = resp.json()["price_snapshot"]
    assert snapshot["currency"] == "TJS"
    assert snapshot["base_price"] == "120000.00"
    assert snapshot["discount_amount"] == "20000.00"
    assert snapshot["final_price"] == "100000.00"
    assert snapshot["price_per_m2"] == "1550.39"
    assert snapshot["pricing_area_type"] == "total"
    assert snapshot["captured_at"]
    # Пул ҳеҷ гоҳ float намешавад — ҳама сатр аст.
    for key in ("base_price", "discount_value", "discount_amount", "final_price", "price_per_m2"):
        assert isinstance(snapshot[key], str)


def test_create_captures_unit_snapshot(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    contact = _contact(company)
    client = auth_client(owner, company)
    resp = client.post(URL, {"contact": str(contact.id), "unit": str(unit.id)}, format="json")
    assert resp.status_code == 201, resp.json()
    snapshot = resp.json()["unit_snapshot"]
    assert snapshot["number"] == unit.number
    assert snapshot["internal_code"] == unit.internal_code
    assert snapshot["project_id"] == str(unit.project_id)
    assert snapshot["building_id"] == str(unit.building_id)
    assert snapshot["floor_number"] == 3
    assert snapshot["rooms"] == 2
    assert snapshot["bedrooms"] == 1
    assert snapshot["total_area"] == "64.50"
    assert snapshot["status"] == Unit.Status.AVAILABLE
    assert snapshot["captured_at"]


def test_create_takes_quoted_price_from_unit(make_company, auth_client):
    """Пешниҳоди бе нарх маъно надорад — нархи ҷории объект гирифта мешавад."""
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    contact = _contact(company)
    resp = auth_client(owner, company).post(
        URL, {"contact": str(contact.id), "unit": str(unit.id)}, format="json"
    )
    assert resp.status_code == 201, resp.json()
    assert Decimal(resp.json()["quoted_price"]) == Decimal("100000.00")
    assert resp.json()["quoted_currency"] == "TJS"


def test_create_keeps_explicit_quoted_price(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    contact = _contact(company)
    resp = auth_client(owner, company).post(
        URL,
        {"contact": str(contact.id), "unit": str(unit.id), "quoted_price": "95000.00"},
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    assert Decimal(resp.json()["quoted_price"]) == Decimal("95000.00")


def test_create_falls_back_to_current_price(make_company):
    """Агар ``final_price`` набошад, ``current_price`` гирифта мешавад."""
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, final_price=None, current_price=Decimal("77000.00"))
    interest = _interest(company, unit=unit)
    assert interest.quoted_price == Decimal("77000.00")
    assert interest.price_snapshot["final_price"] == "77000.00"


def test_create_writes_initial_history_row(make_company, auth_client):
    """Сатри аввали таърих ҳатмист — вагарна ҷадвал аз миёна сар мешавад."""
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    contact = _contact(company)
    resp = auth_client(owner, company).post(
        URL, {"contact": str(contact.id), "unit": str(unit.id)}, format="json"
    )
    assert resp.status_code == 201, resp.json()
    rows = UnitInterestHistory.objects.filter(unit_interest_id=resp.json()["id"])
    assert rows.count() == 1
    row = rows.first()
    assert row.from_level == ""
    assert row.to_level == UnitInterest.InterestLevel.INTERESTED
    assert row.from_is_primary is None
    assert row.to_is_primary is False
    assert row.version_before is None
    assert row.version_after == 1


def test_snapshot_survives_later_unit_price_change(make_company, auth_client):
    """*** Snapshot ТАҒЙИРНОПАЗИР аст — ҳатто баъди азнавбаҳодиҳии объект. ***"""
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    interest = _interest(company, unit=unit)
    client = auth_client(owner, company)

    # Объект баъдтар қиммат мешавад — он чи ба муштарӣ гуфта шуд, бояд намонад.
    Unit.objects.filter(pk=unit.pk).update(
        base_price=Decimal("300000.00"),
        final_price=Decimal("280000.00"),
        current_price=Decimal("280000.00"),
    )
    resp = client.patch(
        f"{URL}{interest.id}/",
        {"note": "нархро аз нав гуфтем", "expected_version": interest.row_version},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["price_snapshot"]["final_price"] == "100000.00"
    assert resp.json()["price_snapshot"]["base_price"] == "120000.00"
    interest.refresh_from_db()
    assert interest.price_snapshot["final_price"] == "100000.00"


def test_snapshot_fields_are_read_only(make_company, auth_client):
    """Snapshot-ро аз API навиштан мумкин нест — майдонҳо read-only ҳастанд."""
    company, owner, _ = make_company("Acme", slug="acme")
    interest = _interest(company)
    resp = auth_client(owner, company).patch(
        f"{URL}{interest.id}/",
        {
            "price_snapshot": {"final_price": "1.00"},
            "unit_snapshot": {"number": "ҳакер"},
            "expected_version": interest.row_version,
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    interest.refresh_from_db()
    assert interest.price_snapshot["final_price"] == "100000.00"
    assert interest.unit_snapshot["number"] != "ҳакер"


# --- B) дубликат -------------------------------------------------------------
def test_service_rejects_active_duplicate(make_company):
    company, _owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    unit = _unit(company)
    _interest(company, opportunity=opportunity, unit=unit)
    with pytest.raises(err.DuplicateUnitInterest) as excinfo:
        _interest(company, opportunity=opportunity, unit=unit)
    assert excinfo.value.http_status == 409
    assert excinfo.value.details["reason"] == "active_interest_exists"


def test_api_rejects_active_duplicate(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    unit = _unit(company)
    existing = _interest(company, opportunity=opportunity, unit=unit)
    resp = auth_client(owner, company).post(
        URL,
        {
            "contact": str(opportunity.contact_id),
            "unit": str(unit.id),
            "opportunity": str(opportunity.id),
        },
        format="json",
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "duplicate_unit_interest"
    assert _error(resp)["details"]["unit_interest_id"] == str(existing.id)
    assert UnitInterest.objects.filter(opportunity=opportunity, unit=unit).count() == 1


def test_duplicate_is_allowed_after_reject(make_company):
    """Constraint танҳо сатрҳои ФАЪОЛРО мебандад — баъди рад сабти нав мумкин аст."""
    company, _owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    unit = _unit(company)
    first = _interest(company, opportunity=opportunity, unit=unit)
    services.reject_interest(
        interest=first, expected_version=first.row_version, reason="муштарӣ рад кард"
    )
    second = _interest(company, opportunity=opportunity, unit=unit)
    assert second.pk != first.pk
    assert (
        UnitInterest.objects.filter(opportunity=opportunity, unit=unit, is_active=True).count() == 1
    )


def test_duplicate_without_opportunity_is_allowed(make_company):
    """Constraint танҳо доираи deal-ро мебандад — бе deal маҳдудият нест."""
    company, _owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    unit = _unit(company)
    _interest(company, contact=contact, unit=unit)
    second = _interest(company, contact=contact, unit=unit)
    assert second.opportunity_id is None


# --- C) сиёсати ҳолати объект ------------------------------------------------
def test_archived_unit_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=Unit.Status.ARCHIVED)
    contact = _contact(company)
    resp = auth_client(owner, company).post(
        URL, {"contact": str(contact.id), "unit": str(unit.id), "force": True}, format="json"
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "unit_not_available"
    assert _error(resp)["details"]["forceable"] is False
    assert UnitInterest.objects.count() == 0


@pytest.mark.parametrize("status", [Unit.Status.SOLD, Unit.Status.CANCELLED])
def test_closed_unit_without_force_is_rejected(make_company, auth_client, status):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=status)
    contact = _contact(company)
    resp = auth_client(owner, company).post(
        URL, {"contact": str(contact.id), "unit": str(unit.id)}, format="json"
    )
    assert resp.status_code == 409, resp.json()
    payload = _error(resp)
    assert payload["code"] == "unit_not_available"
    assert payload["details"]["forceable"] is True
    assert payload["details"]["force_permission"] == "crm_unit_interest.manage"
    assert UnitInterest.objects.count() == 0


@pytest.mark.parametrize("status", [Unit.Status.SOLD, Unit.Status.CANCELLED])
def test_closed_unit_with_force_creates_with_warning(make_company, auth_client, status):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=status)
    contact = _contact(company)
    resp = auth_client(owner, company).post(
        URL, {"contact": str(contact.id), "unit": str(unit.id), "force": True}, format="json"
    )
    assert resp.status_code == 201, resp.json()
    warnings = resp.json()["warnings"]
    assert [item["code"] for item in warnings] == ["unit_closed"]
    assert warnings[0]["status"] == status
    assert UnitInterest.objects.count() == 1


def test_force_requires_manage_permission(make_company):
    """``force`` бе иҷозати ``crm_unit_interest.manage`` кор намекунад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=Unit.Status.SOLD)
    contact = _contact(company)
    with pytest.raises(err.PermissionDenied) as excinfo:
        services.create_interest(
            company=company,
            contact=contact,
            unit=unit,
            force=True,
            has_permission=_deny_all,
        )
    assert excinfo.value.details["required_permission"] == "crm_unit_interest.manage"
    assert UnitInterest.objects.count() == 0


@pytest.mark.parametrize("status", [Unit.Status.RESERVED, Unit.Status.BOOKED, Unit.Status.BLOCKED])
def test_busy_unit_creates_with_warning(make_company, auth_client, status):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=status)
    contact = _contact(company)
    resp = auth_client(owner, company).post(
        URL, {"contact": str(contact.id), "unit": str(unit.id)}, format="json"
    )
    assert resp.status_code == 201, resp.json()
    assert [item["code"] for item in resp.json()["warnings"]] == ["unit_busy"]


@pytest.mark.parametrize(
    "status", [Unit.Status.AVAILABLE, Unit.Status.DRAFT, Unit.Status.NOT_FOR_SALE]
)
def test_open_unit_has_no_warnings(make_company, auth_client, status):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=status)
    contact = _contact(company)
    resp = auth_client(owner, company).post(
        URL, {"contact": str(contact.id), "unit": str(unit.id)}, format="json"
    )
    assert resp.status_code == 201, resp.json()
    assert resp.json()["warnings"] == []


# --- D) навсозӣ --------------------------------------------------------------
def test_update_changes_level_and_writes_history(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    interest = _interest(company)
    resp = auth_client(owner, company).patch(
        f"{URL}{interest.id}/",
        {
            "interest_level": UnitInterest.InterestLevel.SHORTLISTED,
            "expected_version": interest.row_version,
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["interest_level"] == UnitInterest.InterestLevel.SHORTLISTED
    assert resp.json()["row_version"] == 2
    rows = UnitInterestHistory.objects.filter(unit_interest=interest, to_level="shortlisted")
    assert rows.count() == 1
    assert rows.first().from_level == UnitInterest.InterestLevel.INTERESTED
    assert rows.first().source == CRMHistorySource.API


def test_update_note_only_writes_no_history(make_company, auth_client):
    """Ҳар таҳрири ёддошт набояд ҷадвали гузаришҳоро пур кунад."""
    company, owner, _ = make_company("Acme", slug="acme")
    interest = _interest(company)
    before = UnitInterestHistory.objects.filter(unit_interest=interest).count()
    resp = auth_client(owner, company).patch(
        f"{URL}{interest.id}/",
        {"note": "занг задем", "expected_version": interest.row_version},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["note"] == "занг задем"
    assert UnitInterestHistory.objects.filter(unit_interest=interest).count() == before


def test_update_cannot_touch_primary_active_or_links(make_company, auth_client):
    """``is_primary``/``is_active``/FK-ҳо дар serializer-и навишт УМУМАН нестанд."""
    company, owner, _ = make_company("Acme", slug="acme")
    other_contact = _contact(company)
    other_unit = _unit(company)
    interest = _interest(company)
    resp = auth_client(owner, company).patch(
        f"{URL}{interest.id}/",
        {
            "is_primary": True,
            "is_active": False,
            "contact": str(other_contact.id),
            "unit": str(other_unit.id),
            "note": "танҳо ин мегузарад",
            "expected_version": interest.row_version,
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    interest.refresh_from_db()
    assert interest.is_primary is False
    assert interest.is_active is True
    assert interest.contact_id != other_contact.id
    assert interest.unit_id != other_unit.id
    assert interest.note == "танҳо ин мегузарад"


def test_service_update_rejects_unknown_fields(make_company):
    """Рӯйхати САФЕД: майдони берун аз он ба хатои ошкоро меафтад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    interest = _interest(company)
    with pytest.raises(err.ValidationError) as excinfo:
        services.update_interest(
            interest=interest, expected_version=interest.row_version, is_primary=True
        )
    assert excinfo.value.details["fields"] == ["is_primary"]
    assert "interest_level" in excinfo.value.details["allowed"]


def test_update_of_rejected_interest_is_forbidden(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    interest = _interest(company)
    interest, _h = services.reject_interest(
        interest=interest, expected_version=interest.row_version, reason="рад"
    )
    resp = auth_client(owner, company).patch(
        f"{URL}{interest.id}/",
        {"interest_level": "preferred", "expected_version": interest.row_version},
        format="json",
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["details"]["remedy"] == "restore"


# --- E) объекти асосӣ --------------------------------------------------------
def test_make_primary_unsets_previous(make_company, auth_client):
    """*** Дар як deal танҳо ЯК объекти асосӣ мемонад. ***"""
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    first = _interest(company, opportunity=opportunity)
    second = _interest(company, opportunity=opportunity)
    client = auth_client(owner, company)

    assert (
        _post(client, first, "make-primary", {"expected_version": first.row_version}).status_code
        == 200
    )
    first.refresh_from_db()
    resp = _post(client, second, "make-primary", {"expected_version": second.row_version})
    assert resp.status_code == 200, resp.json()

    first.refresh_from_db()
    second.refresh_from_db()
    assert first.is_primary is False
    assert second.is_primary is True
    assert UnitInterest.objects.filter(opportunity=opportunity, is_primary=True).count() == 1


def test_make_primary_writes_history_for_both_rows(make_company):
    company, _owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    first = _interest(company, opportunity=opportunity)
    second = _interest(company, opportunity=opportunity)
    services.make_primary(interest=first, expected_version=first.row_version)
    first.refresh_from_db()
    services.make_primary(interest=second, expected_version=second.row_version)

    assert UnitInterestHistory.objects.filter(
        unit_interest=first, from_is_primary=True, to_is_primary=False
    ).exists()
    assert UnitInterestHistory.objects.filter(
        unit_interest=second, from_is_primary=False, to_is_primary=True
    ).exists()


def test_make_primary_is_idempotent(make_company, auth_client):
    """Такрори дархост набояд ``stale_version``-и сохта диҳад."""
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    interest = _interest(company, opportunity=opportunity)
    client = auth_client(owner, company)
    first = _post(client, interest, "make-primary", {"expected_version": interest.row_version})
    assert first.status_code == 200, first.json()
    version = first.json()["row_version"]
    second = _post(client, interest, "make-primary", {"expected_version": version})
    assert second.status_code == 200, second.json()
    assert second.json()["row_version"] == version
    assert UnitInterest.objects.filter(opportunity=opportunity, is_primary=True).count() == 1


def test_make_primary_requires_opportunity(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    interest = _interest(company)
    resp = _post(
        auth_client(owner, company),
        interest,
        "make-primary",
        {"expected_version": interest.row_version},
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["details"]["reason"] == "opportunity_required"


def test_make_primary_requires_active_interest(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    interest = _interest(company, opportunity=opportunity)
    interest, _h = services.reject_interest(
        interest=interest, expected_version=interest.row_version, reason="рад"
    )
    resp = _post(
        auth_client(owner, company),
        interest,
        "make-primary",
        {"expected_version": interest.row_version},
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["details"]["reason"] == "interest_inactive"


# --- F) рад кардан -----------------------------------------------------------
def test_reject_requires_reason(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    interest = _interest(company)
    resp = _post(
        auth_client(owner, company),
        interest,
        "reject",
        {"reason": "   ", "expected_version": interest.row_version},
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["code"] == "validation_error"
    interest.refresh_from_db()
    assert interest.is_active is True


def test_reject_deactivates_and_records(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    interest = _interest(company)
    resp = _post(
        auth_client(owner, company),
        interest,
        "reject",
        {"reason": "хеле қиммат", "expected_version": interest.row_version},
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["interest_level"] == UnitInterest.InterestLevel.REJECTED
    assert body["is_active"] is False
    assert body["rejection_reason"] == "хеле қиммат"
    assert body["rejected_at"] is not None
    row = UnitInterestHistory.objects.filter(unit_interest=interest, to_level="rejected").first()
    assert row is not None
    assert row.reason == "хеле қиммат"


def test_reject_clears_primary_flag(make_company, auth_client):
    """Deal набояд объекти асосии «мурда» дошта бошад."""
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    interest = _interest(company, opportunity=opportunity)
    interest, _h = services.make_primary(interest=interest, expected_version=interest.row_version)
    assert interest.is_primary is True
    resp = _post(
        auth_client(owner, company),
        interest,
        "reject",
        {"reason": "муштарӣ даст кашид", "expected_version": interest.row_version},
    )
    assert resp.status_code == 200, resp.json()
    interest.refresh_from_db()
    assert interest.is_primary is False
    assert interest.is_active is False


def test_reject_twice_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    interest = _interest(company)
    interest, _h = services.reject_interest(
        interest=interest, expected_version=interest.row_version, reason="бори якум"
    )
    resp = _post(
        auth_client(owner, company),
        interest,
        "reject",
        {"reason": "бори дуюм", "expected_version": interest.row_version},
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["details"]["reason"] == "interest_inactive"


# --- G) барқарорсозӣ ---------------------------------------------------------
def test_restore_reactivates_interest(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    interest = _interest(company)
    interest, _h = services.reject_interest(
        interest=interest, expected_version=interest.row_version, reason="рад"
    )
    resp = _post(
        auth_client(owner, company),
        interest,
        "restore",
        {"reason": "муштарӣ баргашт", "expected_version": interest.row_version},
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["is_active"] is True
    assert body["interest_level"] == UnitInterest.InterestLevel.INTERESTED
    assert body["rejected_at"] is None
    assert body["rejection_reason"] == ""


def test_restore_does_not_bring_primary_back(make_company):
    """``is_primary`` танҳо бо амали ошкорои ``make-primary`` бармегардад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    interest = _interest(company, opportunity=opportunity)
    interest, _h = services.make_primary(interest=interest, expected_version=interest.row_version)
    interest, _h = services.reject_interest(
        interest=interest, expected_version=interest.row_version, reason="рад"
    )
    interest, _h = services.restore_interest(
        interest=interest, expected_version=interest.row_version
    )
    assert interest.is_active is True
    assert interest.is_primary is False


def test_restore_conflicts_with_active_duplicate(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    unit = _unit(company)
    first = _interest(company, opportunity=opportunity, unit=unit)
    first, _h = services.reject_interest(
        interest=first, expected_version=first.row_version, reason="рад"
    )
    _interest(company, opportunity=opportunity, unit=unit)  # ҷои холиро гирифт
    resp = _post(
        auth_client(owner, company),
        first,
        "restore",
        {"expected_version": first.row_version},
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "duplicate_unit_interest"
    first.refresh_from_db()
    assert first.is_active is False


def test_restore_of_active_interest_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    interest = _interest(company)
    resp = _post(
        auth_client(owner, company),
        interest,
        "restore",
        {"expected_version": interest.row_version},
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["details"]["reason"] == "already_active"


# --- H) optimistic locking ---------------------------------------------------
@pytest.mark.parametrize("action", ["make-primary", "reject", "restore"])
def test_stale_expected_version_conflicts(make_company, auth_client, action):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    interest = _interest(company, opportunity=opportunity)
    resp = _post(
        auth_client(owner, company),
        interest,
        action,
        {"reason": "сабаб", "expected_version": 99},
    )
    assert resp.status_code == 409, resp.json()
    payload = _error(resp)
    assert payload["code"] == "stale_version"
    assert payload["details"]["current_version"] == interest.row_version


def test_patch_with_stale_version_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    interest = _interest(company)
    resp = auth_client(owner, company).patch(
        f"{URL}{interest.id}/", {"note": "нав", "expected_version": 99}, format="json"
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "stale_version"


@pytest.mark.parametrize("action", ["make-primary", "reject", "restore"])
def test_expected_version_is_required(make_company, auth_client, action):
    company, owner, _ = make_company("Acme", slug="acme")
    interest = _interest(company)
    resp = _post(auth_client(owner, company), interest, action, {"reason": "сабаб"})
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["code"] in {"expected_version_required", "validation_error"}


# --- I) tenant ва пайвандҳо --------------------------------------------------
def test_cross_tenant_contact_is_rejected(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    foreign_contact = _contact(company_b)
    unit = _unit(company_a)
    resp = auth_client(owner_a, company_a).post(
        URL, {"contact": str(foreign_contact.id), "unit": str(unit.id)}, format="json"
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["code"] == "cross_tenant_reference"
    assert UnitInterest.objects.count() == 0


def test_cross_tenant_unit_is_rejected(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    contact = _contact(company_a)
    foreign_unit = _unit(company_b)
    resp = auth_client(owner_a, company_a).post(
        URL, {"contact": str(contact.id), "unit": str(foreign_unit.id)}, format="json"
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["code"] == "cross_tenant_reference"


def test_opportunity_must_belong_to_lead(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company)
    other_lead = _lead(company)
    opportunity = _opportunity(company, lead=other_lead)
    unit = _unit(company)
    resp = auth_client(owner, company).post(
        URL,
        {
            "contact": str(opportunity.contact_id),
            "unit": str(unit.id),
            "lead": str(lead.id),
            "opportunity": str(opportunity.id),
        },
        format="json",
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["details"]["reason"] == "opportunity_lead_mismatch"


def test_contact_must_match_opportunity(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    other_contact = _contact(company)
    unit = _unit(company)
    resp = auth_client(owner, company).post(
        URL,
        {
            "contact": str(other_contact.id),
            "unit": str(unit.id),
            "opportunity": str(opportunity.id),
        },
        format="json",
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["details"]["reason"] == "opportunity_contact_mismatch"


def test_cross_tenant_interest_is_not_found(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    foreign = _interest(company_b)
    client = auth_client(owner_a, company_a)
    assert client.get(f"{URL}{foreign.id}/").status_code == 404
    assert client.get(f"{URL}{foreign.id}/history/").status_code == 404
    assert client.get(f"{URL}{foreign.id}/allowed-actions/").status_code == 404
    resp = _post(client, foreign, "reject", {"reason": "х", "expected_version": 1})
    assert resp.status_code == 404


def test_list_is_tenant_scoped(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    _interest(company_a)
    _interest(company_b)
    body = auth_client(owner_a, company_a).get(URL).json()
    assert body["count"] == 1


# --- J) иҷозатҳо -------------------------------------------------------------
def test_view_permission_cannot_create(make_company, make_user, auth_client):
    """``crm_unit_interest.view`` барои сохтан кофӣ нест."""
    company, _owner, _ = make_company("Acme", slug="acme")
    viewer = make_user("viewer@example.com")
    _member(company, viewer, "accountant")  # танҳо ҳуқуқи дидан
    contact = _contact(company)
    unit = _unit(company)
    resp = auth_client(viewer, company).post(
        URL, {"contact": str(contact.id), "unit": str(unit.id)}, format="json"
    )
    assert resp.status_code == 403, resp.json()
    assert _error(resp)["details"]["required_permission"] == "crm_unit_interest.manage"


def test_view_permission_can_list(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    _interest(company)
    viewer = make_user("viewer@example.com")
    _member(company, viewer, "accountant")
    resp = auth_client(viewer, company).get(URL)
    assert resp.status_code == 200, resp.json()
    assert resp.json()["count"] == 1


@pytest.mark.parametrize("action", ["make-primary", "reject", "restore"])
def test_mutations_require_manage_permission(make_company, make_user, auth_client, action):
    company, _owner, _ = make_company("Acme", slug="acme")
    interest = _interest(company)
    viewer = make_user("viewer@example.com")
    _member(company, viewer, "accountant")
    resp = _post(
        auth_client(viewer, company),
        interest,
        action,
        {"reason": "сабаб", "expected_version": interest.row_version},
    )
    assert resp.status_code == 403, resp.json()
    assert _error(resp)["details"]["required_permission"] == "crm_unit_interest.manage"


def test_sales_agent_can_manage_interests(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    contact = _contact(company)
    unit = _unit(company)
    resp = auth_client(agent, company).post(
        URL, {"contact": str(contact.id), "unit": str(unit.id)}, format="json"
    )
    assert resp.status_code == 201, resp.json()


# --- K) allowed-actions ва таърих --------------------------------------------
def test_allowed_actions_for_active_interest(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    interest = _interest(company, opportunity=opportunity)
    body = auth_client(owner, company).get(f"{URL}{interest.id}/allowed-actions/").json()
    assert set(body["actions"]) == {"view", "update", "make_primary", "reject"}
    requires = {item["action"]: item["requires_reason"] for item in body["allowed_actions"]}
    assert requires["reject"] is True
    assert requires["update"] is False
    assert body["row_version"] == interest.row_version
    assert body["is_active"] is True


def test_allowed_actions_for_rejected_interest(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    interest = _interest(company)
    interest, _h = services.reject_interest(
        interest=interest, expected_version=interest.row_version, reason="рад"
    )
    body = auth_client(owner, company).get(f"{URL}{interest.id}/allowed-actions/").json()
    assert set(body["actions"]) == {"view", "restore"}


def test_allowed_actions_hides_manage_without_permission(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    interest = _interest(company)
    viewer = make_user("viewer@example.com")
    _member(company, viewer, "accountant")
    body = auth_client(viewer, company).get(f"{URL}{interest.id}/allowed-actions/").json()
    assert body["actions"] == ["view"]


def test_history_endpoint_returns_full_trail(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    interest = _interest(company)
    client = auth_client(owner, company)
    client.patch(
        f"{URL}{interest.id}/",
        {"interest_level": "preferred", "expected_version": interest.row_version},
        format="json",
    )
    interest.refresh_from_db()
    _post(
        client,
        interest,
        "reject",
        {"reason": "буҷа намерасад", "expected_version": interest.row_version},
    )
    rows = client.get(f"{URL}{interest.id}/history/").json()["results"]
    assert len(rows) == 3
    levels = {row["to_level"] for row in rows}
    assert levels == {"interested", "preferred", "rejected"}
    rejected = next(row for row in rows if row["to_level"] == "rejected")
    assert rejected["reason"] == "буҷа намерасад"
    assert rejected["version_before"] == 2
    assert rejected["version_after"] == 3


def test_history_rows_are_append_only(make_company):
    """Сатри таърих баъди сабт тағйир дода намешавад."""
    from django.core.exceptions import ValidationError as DjangoValidationError

    company, _owner, _ = make_company("Acme", slug="acme")
    interest = _interest(company)
    row = UnitInterestHistory.objects.filter(unit_interest=interest).first()
    row.reason = "тағйири ғайриқонунӣ"
    with pytest.raises(DjangoValidationError):
        row.save()


# --- L) транспорт, филтр ва ҳудуди дархост -----------------------------------
def test_delete_is_not_allowed(make_company, auth_client):
    """``DELETE`` вуҷуд надорад — танҳо ``reject`` (soft)."""
    company, owner, _ = make_company("Acme", slug="acme")
    interest = _interest(company)
    resp = auth_client(owner, company).delete(f"{URL}{interest.id}/")
    assert resp.status_code == 405
    assert UnitInterest.objects.filter(pk=interest.pk).exists()


def test_put_is_not_allowed(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    interest = _interest(company)
    resp = auth_client(owner, company).put(
        f"{URL}{interest.id}/", {"note": "х", "expected_version": 1}, format="json"
    )
    assert resp.status_code == 405


def test_filter_by_project_level_and_flags(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    unit_a = _unit(company)
    unit_b = _unit(company)
    first = _interest(company, opportunity=opportunity, unit=unit_a)
    _interest(
        company,
        opportunity=opportunity,
        unit=unit_b,
        interest_level=UnitInterest.InterestLevel.VIEWED,
    )
    services.make_primary(interest=first, expected_version=first.row_version)

    client = auth_client(owner, company)
    assert client.get(f"{URL}?project={unit_a.project_id}").json()["count"] == 1
    assert client.get(f"{URL}?interest_level=viewed").json()["count"] == 1
    assert client.get(f"{URL}?is_primary=true").json()["count"] == 1
    assert client.get(f"{URL}?is_active=true").json()["count"] == 2
    assert client.get(f"{URL}?opportunity={opportunity.id}").json()["count"] == 2
    assert client.get(f"{URL}?unit={unit_b.id}").json()["count"] == 1


def test_ordering_by_interest_level(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    _interest(company, interest_level=UnitInterest.InterestLevel.VIEWED)
    _interest(company, interest_level=UnitInterest.InterestLevel.PREFERRED)
    body = auth_client(owner, company).get(f"{URL}?ordering=interest_level").json()
    assert [row["interest_level"] for row in body["results"]] == ["preferred", "viewed"]


def test_list_query_count_is_bounded(make_company, auth_client, django_assert_max_num_queries):
    """``select_related`` N+1-ро мебандад — саҳифа ҳамеша шумораи собит дархост дорад."""
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    for _ in range(6):
        _interest(company, opportunity=opportunity)
    client = auth_client(owner, company)
    with django_assert_max_num_queries(12):
        resp = client.get(URL)
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["count"] == 6
    # Майдонҳои алоқаманд воқеан render мешаванд — вагарна тест N+1-ро намесанҷид.
    assert body["results"][0]["unit_number"]
    assert body["results"][0]["contact_name"]
    assert body["results"][0]["project"]
