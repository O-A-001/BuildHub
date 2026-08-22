"""§3 ва §4 — optimistic locking-и ҳатмӣ ва бекор кардани фурӯш.

Ҳар тест як кафолати мушаххасро мустаҳкам мекунад, то он бе огоҳӣ гум нашавад.
"""

from __future__ import annotations

from decimal import Decimal

import pytest

from apps.common import exceptions as err
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.properties import services
from apps.properties.models import Building, Unit, UnitStatusHistory

pytestmark = [pytest.mark.django_db]

URL = "/api/v1/units/"


def _member(company, user, role):
    m = Membership.objects.create(company=company, user=user, status=Membership.Status.ACTIVE)
    assign_role(m, role)
    create_default_scope(m, "company")
    return m


def _assign_to_project(company, user, project, role="engineer"):
    """Таъиноти лоиҳа — БЕ он корбари лоиҳавӣ ҳеҷ воҳидро НАМЕБИНАД.

    ``UnitViewSet`` ``ProjectScopedViewSetMixin`` дорад. Нақши ``employee``
    ҚАСДАН ``project.view_all`` намегирад (``accept_invitation`` онро ба ҲАР
    узвият медиҳад), бинобар ин доираи ӯ ``()`` аст ва ``allowed-actions/``
    **404** медиҳад — на ҷадвали амалҳо. Ин тест матритсаи ИҶОЗАТ-ро
    месанҷад, на доираро. Ҳамон ёридиҳанда, ки дар
    ``tests/test_finance_invoice.py`` барои 152 тест истифода мешавад.
    """
    from apps.construction.models import ConstructionRoleAssignment

    return ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=user, role=role
    )


def _unit(company, status=Unit.Status.AVAILABLE, **extra):
    project = Project.objects.create(company=company, name="P", code="P1")
    building = Building.objects.create(company=company, project=project, name="B", code="B1")
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        number="1",
        status=status,
        base_price=Decimal("100000.00"),
        current_price=Decimal("100000.00"),
        final_price=Decimal("100000.00"),
        **extra,
    )


# --- §3.1 expected_version ҳатмист -------------------------------------------
@pytest.mark.parametrize(
    "path,body",
    [
        ("change-status/", {"to_status": "reserved"}),
        ("change-price/", {"base_price": "5.00"}),
        ("archive/", {}),
        ("restore/", {}),
    ],
)
def test_expected_version_is_required(make_company, auth_client, path, body):
    """Набудани expected_version -> 400 expected_version_required."""
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    client = auth_client(owner, company)
    resp = client.post(f"{URL}{unit.id}/{path}", body, format="json")
    assert resp.status_code == 400, resp.json()
    assert resp.json()["error"]["code"] in {
        "expected_version_required",
        "validation_error",
    }


def test_update_requires_expected_version(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    client = auth_client(owner, company)
    resp = client.patch(f"{URL}{unit.id}/", {"label": "X"}, format="json")
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "expected_version_required"


def test_invalid_expected_version_is_rejected(make_company, auth_client):
    """Қимати ғайри-integer дигар хомӯшона нодида гирифта намешавад."""
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    client = auth_client(owner, company)
    resp = client.patch(
        f"{URL}{unit.id}/", {"label": "X", "expected_version": "abc"}, format="json"
    )
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "invalid_expected_version"


# --- §3.1 stale -> 409 stale_version -----------------------------------------
@pytest.mark.parametrize(
    "path,body",
    [
        ("change-status/", {"to_status": "reserved", "expected_version": 99}),
        ("change-price/", {"base_price": "5.00", "expected_version": 99}),
        ("archive/", {"expected_version": 99}),
    ],
)
def test_stale_version_conflicts(make_company, auth_client, path, body):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    client = auth_client(owner, company)
    resp = client.post(f"{URL}{unit.id}/{path}", body, format="json")
    assert resp.status_code == 409, resp.json()
    payload = resp.json()["error"]
    assert payload["code"] == "stale_version"
    assert payload["details"]["expected_version"] == 99
    assert payload["details"]["current_version"] == unit.row_version


def test_stale_update_changes_nothing(make_company, auth_client):
    """Дархости кӯҳна ҳеҷ майдонеро тағйир дода наметавонад."""
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, label="original")
    client = auth_client(owner, company)
    resp = client.patch(
        f"{URL}{unit.id}/", {"label": "hacked", "expected_version": 99}, format="json"
    )
    assert resp.status_code == 409
    unit.refresh_from_db()
    assert unit.label == "original"
    assert unit.row_version == 1


def test_version_increments_exactly_once(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    client = auth_client(owner, company)
    before = unit.row_version
    resp = client.patch(
        f"{URL}{unit.id}/", {"label": "new", "expected_version": before}, format="json"
    )
    assert resp.status_code == 200
    unit.refresh_from_db()
    assert unit.row_version == before + 1


def test_double_archive_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    client = auth_client(owner, company)
    first = client.post(
        f"{URL}{unit.id}/archive/", {"expected_version": unit.row_version}, format="json"
    )
    assert first.status_code == 200
    unit.refresh_from_db()
    second = client.post(
        f"{URL}{unit.id}/archive/", {"expected_version": unit.row_version}, format="json"
    )
    assert second.status_code == 409
    assert second.json()["error"]["details"]["reason"] == "already_archived"


def test_restore_of_non_archived_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    client = auth_client(owner, company)
    resp = client.post(
        f"{URL}{unit.id}/restore/", {"expected_version": unit.row_version}, format="json"
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["details"]["reason"] == "not_archived"


# --- §4 матритсаи ҳолатҳо -----------------------------------------------------
def test_sold_cannot_go_available_via_change_status(make_company, auth_client):
    """Гузариши мустақими sold -> available манъ аст."""
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=Unit.Status.SOLD)
    client = auth_client(owner, company)
    resp = client.post(
        f"{URL}{unit.id}/change-status/",
        {"to_status": "available", "expected_version": unit.row_version, "reason": "x"},
        format="json",
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "invalid_status_transition"
    assert resp.json()["error"]["details"]["allowed"] == []


def test_cancelled_is_terminal(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=Unit.Status.CANCELLED)
    client = auth_client(owner, company)
    resp = client.post(
        f"{URL}{unit.id}/change-status/",
        {"to_status": "available", "expected_version": unit.row_version},
        format="json",
    )
    assert resp.status_code == 409


def test_reason_is_required_for_blocking(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    client = auth_client(owner, company)
    resp = client.post(
        f"{URL}{unit.id}/change-status/",
        {"to_status": "blocked", "expected_version": unit.row_version},
        format="json",
    )
    assert resp.status_code == 400
    assert resp.json()["error"]["details"]["field"] == "reason"

    ok = client.post(
        f"{URL}{unit.id}/change-status/",
        {"to_status": "blocked", "expected_version": unit.row_version, "reason": "таъмир"},
        format="json",
    )
    assert ok.status_code == 200, ok.json()


def test_unbooking_requires_reverse_sale_permission(make_company, make_user, auth_client):
    """booked -> available иҷозати иловагӣ мехоҳад."""
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=Unit.Status.BOOKED)
    sales = make_user("sales@example.com")
    _member(company, sales, "sales_manager")  # change_status дорад, reverse_sale не
    client = auth_client(sales, company)
    resp = client.post(
        f"{URL}{unit.id}/change-status/",
        {"to_status": "available", "expected_version": unit.row_version, "reason": "бекор"},
        format="json",
    )
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "unit.reverse_sale"


# --- §4.2 reverse sale --------------------------------------------------------
def test_reverse_sale_happy_path(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=Unit.Status.SOLD)
    client = auth_client(owner, company)
    resp = client.post(
        f"{URL}{unit.id}/reverse-sale/",
        {
            "reason": "шартнома бекор шуд",
            "contract_id": "C-100",
            "approved_by": "director",
            "expected_version": unit.row_version,
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == "available"
    history = UnitStatusHistory.objects.filter(unit=unit).order_by("-created_at").first()
    assert history.source == "reverse_sale"
    assert history.metadata["contract_id"] == "C-100"
    assert history.version_before == 1 and history.version_after == 2


def test_reverse_sale_requires_reason(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=Unit.Status.SOLD)
    client = auth_client(owner, company)
    resp = client.post(
        f"{URL}{unit.id}/reverse-sale/",
        {"expected_version": unit.row_version},
        format="json",
    )
    assert resp.status_code == 400


def test_reverse_sale_requires_permission(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=Unit.Status.SOLD)
    sales = make_user("s@example.com")
    _member(company, sales, "sales_manager")
    client = auth_client(sales, company)
    resp = client.post(
        f"{URL}{unit.id}/reverse-sale/",
        {"reason": "x", "expected_version": unit.row_version},
        format="json",
    )
    assert resp.status_code == 403


def test_reverse_sale_only_from_sold(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=Unit.Status.AVAILABLE)
    client = auth_client(owner, company)
    resp = client.post(
        f"{URL}{unit.id}/reverse-sale/",
        {"reason": "x", "expected_version": unit.row_version},
        format="json",
    )
    assert resp.status_code == 409


# --- §9 allowed actions -------------------------------------------------------
def test_allowed_actions_reflect_status_and_permissions(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=Unit.Status.AVAILABLE)
    client = auth_client(owner, company)
    body = client.get(f"{URL}{unit.id}/allowed-actions/").json()
    targets = {t["to_status"] for t in body["allowed_status_transitions"]}
    assert targets == {"reserved", "booked", "blocked", "not_for_sale", "cancelled"}
    assert "change_price" in body["actions"]
    assert body["row_version"] == unit.row_version
    # blocked сабаб мехоҳад — ин дар payload инъикос мешавад
    blocked = next(t for t in body["allowed_status_transitions"] if t["to_status"] == "blocked")
    assert blocked["requires_reason"] is True


def test_allowed_actions_for_sold_unit(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=Unit.Status.SOLD)
    client = auth_client(owner, company)
    body = client.get(f"{URL}{unit.id}/allowed-actions/").json()
    assert body["allowed_status_transitions"] == []
    assert "reverse_sale" in body["actions"]


def test_allowed_actions_hides_actions_without_permission(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    viewer = make_user("v@example.com")
    _member(company, viewer, "employee")  # танҳо дидан
    _assign_to_project(company, viewer, unit.project)
    client = auth_client(viewer, company)
    body = client.get(f"{URL}{unit.id}/allowed-actions/").json()
    assert body["actions"] == ["view"]
    assert body["allowed_status_transitions"] == []


def test_price_lock_blocks_price_change(make_company, auth_client):
    """price_locked_until нархро қулф мекунад ва дар allowed-actions инъикос меёбад."""
    from django.utils import timezone

    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, price_locked_until=timezone.now() + timezone.timedelta(days=7))
    client = auth_client(owner, company)
    body = client.get(f"{URL}{unit.id}/allowed-actions/").json()
    assert body["price_locked"] is True
    assert "change_price" not in body["actions"]

    resp = client.post(
        f"{URL}{unit.id}/change-price/",
        {"base_price": "1.00", "expected_version": unit.row_version},
        format="json",
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["details"]["rule"] == "unit.price_locked"


# --- тахфифи собит ------------------------------------------------------------
def test_fixed_discount_computes_final_price(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    client = auth_client(owner, company)
    resp = client.post(
        f"{URL}{unit.id}/change-price/",
        {
            "base_price": "200000.00",
            "discount_type": "fixed",
            "discount_value": "15000.00",
            "expected_version": unit.row_version,
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    unit.refresh_from_db()
    assert unit.discount_amount == Decimal("15000.00")
    assert unit.final_price == Decimal("185000.00")
    assert unit.current_price == unit.final_price


def test_percent_discount_still_works(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    client = auth_client(owner, company)
    resp = client.post(
        f"{URL}{unit.id}/change-price/",
        {
            "base_price": "200000.00",
            "discount_type": "percent",
            "discount_value": "25.00",
            "expected_version": unit.row_version,
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    unit.refresh_from_db()
    assert unit.final_price == Decimal("150000.00")


def test_service_rejects_stale_version_directly(make_company):
    """Санҷиши бевоситаи service: version-и кӯҳна -> StaleVersion."""
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    with pytest.raises(err.StaleVersion):
        services.change_unit_status(
            unit, to_status="reserved", expected_version=unit.row_version + 5, actor=owner
        )
