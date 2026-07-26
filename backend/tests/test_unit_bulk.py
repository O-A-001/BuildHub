"""Phase 2E — Bulk unit create/update: preview/commit, limits, permissions."""

from __future__ import annotations

from decimal import Decimal

import pytest
from django.test import override_settings

from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.properties.models import Building, Unit

pytestmark = [pytest.mark.django_db]

CREATE_URL = "/api/v1/units/bulk-create/"
UPDATE_URL = "/api/v1/units/bulk-update/"


def _member(company, user, role):
    m = Membership.objects.create(company=company, user=user, status=Membership.Status.ACTIVE)
    assign_role(m, role)
    create_default_scope(m, "company")
    return m


def _building(company):
    project = Project.objects.create(company=company, name="P", code="P1")
    return Building.objects.create(company=company, project=project, name="B", code="B1")


def _items(*numbers):
    return [{"number": str(n), "total_area": "50.00", "base_price": "100000.00"} for n in numbers]


def test_bulk_create_preview_does_not_persist(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    resp = client.post(
        CREATE_URL,
        {"mode": "preview", "building": str(building.id), "items": _items(1, 2, 3)},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["valid"] is True
    assert resp.json()["created_count"] == 0
    assert Unit.objects.filter(building=building).count() == 0


def test_bulk_create_commit_persists(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    resp = client.post(
        CREATE_URL,
        {"mode": "commit", "building": str(building.id), "items": _items(1, 2, 3)},
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    assert resp.json()["created_count"] == 3
    assert Unit.objects.filter(building=building).count() == 3


def test_bulk_create_in_batch_duplicate_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    resp = client.post(
        CREATE_URL,
        {"mode": "commit", "building": str(building.id), "items": _items(1, 1)},
        format="json",
    )
    assert resp.status_code == 422, resp.json()
    assert resp.json()["valid"] is False
    assert Unit.objects.filter(building=building).count() == 0  # all-or-nothing


def test_bulk_create_existing_number_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    Unit.objects.create(company=company, project=building.project, building=building, number="1")
    client = auth_client(owner, company)
    resp = client.post(
        CREATE_URL,
        {"mode": "commit", "building": str(building.id), "items": _items(1, 2)},
        format="json",
    )
    assert resp.status_code == 422
    assert resp.json()["items"][0]["valid"] is False


@override_settings(INVENTORY_BULK_LIMIT=2)
def test_bulk_create_limit_exceeded(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    resp = client.post(
        CREATE_URL,
        {"mode": "preview", "building": str(building.id), "items": _items(1, 2, 3)},
        format="json",
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "bulk_limit_exceeded"


def test_bulk_create_requires_permission(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    emp = make_user("emp@example.com")
    _member(company, emp, "employee")  # no unit.bulk_create
    client = auth_client(emp, company)
    resp = client.post(
        CREATE_URL,
        {"mode": "commit", "building": str(building.id), "items": _items(1)},
        format="json",
    )
    assert resp.status_code == 403


def test_bulk_update_structural_field(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    for n in ("1", "2"):
        Unit.objects.create(
            company=company,
            project=building.project,
            building=building,
            number=n,
            is_active=True,
        )
    client = auth_client(owner, company)
    resp = client.post(
        UPDATE_URL,
        {
            "mode": "commit",
            "filters": {"building": str(building.id)},
            "changes": {"is_active": False},
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["updated"] == 2
    assert Unit.objects.filter(building=building, is_active=False).count() == 2


def test_bulk_update_status_requires_change_status_permission(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    Unit.objects.create(
        company=company,
        project=building.project,
        building=building,
        number="1",
        status=Unit.Status.AVAILABLE,
    )
    acc = make_user("acc@example.com")
    _member(company, acc, "accountant")  # has bulk_update + change_price, NOT change_status
    client = auth_client(acc, company)
    resp = client.post(
        UPDATE_URL,
        {
            "mode": "commit",
            "filters": {"building": str(building.id)},
            "changes": {"status": "reserved"},
        },
        format="json",
    )
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "unit.change_status"


def test_bulk_update_invalid_transition_blocks_commit(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    Unit.objects.create(
        company=company,
        project=building.project,
        building=building,
        number="1",
        status=Unit.Status.DRAFT,
    )
    client = auth_client(owner, company)
    resp = client.post(
        UPDATE_URL,
        {
            "mode": "commit",
            "filters": {"building": str(building.id)},
            "changes": {"status": "sold"},  # draft -> sold invalid
        },
        format="json",
    )
    assert resp.status_code == 422
    assert resp.json()["valid"] is False
    assert resp.json()["errors"][0]["error"] == "invalid_status_transition"


def test_bulk_update_price_recomputes(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    unit = Unit.objects.create(
        company=company,
        project=building.project,
        building=building,
        number="1",
        status=Unit.Status.AVAILABLE,
        base_price=Decimal("100000.00"),
        current_price=Decimal("100000.00"),
    )
    client = auth_client(owner, company)
    resp = client.post(
        UPDATE_URL,
        {
            "mode": "commit",
            "unit_ids": [str(unit.id)],
            "changes": {"base_price": "200000.00", "discount_percent": "50.00"},
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    unit.refresh_from_db()
    assert unit.current_price == Decimal("100000.00")  # 200000 * 50%
    assert unit.price_history.count() == 1


# --- audit hardening: input validation before DB work -----------------------
def test_bulk_update_rejects_garbage_price(make_company, auth_client):
    """Non-numeric money must be a 400, not a 500 from Decimal() at commit."""
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    Unit.objects.create(company=company, project=building.project, building=building, number="1")
    client = auth_client(owner, company)
    resp = client.post(
        UPDATE_URL,
        {
            "mode": "commit",
            "filters": {"building": str(building.id)},
            "changes": {"base_price": "abc"},
        },
        format="json",
    )
    assert resp.status_code == 400
    assert resp.json()["error"]["details"]["field"] == "base_price"


def test_bulk_update_rejects_negative_price_in_preview(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    Unit.objects.create(company=company, project=building.project, building=building, number="1")
    client = auth_client(owner, company)
    resp = client.post(
        UPDATE_URL,
        {
            "mode": "preview",
            "filters": {"building": str(building.id)},
            "changes": {"base_price": "-1.00"},
        },
        format="json",
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "invalid_price"


def test_bulk_update_ignores_other_tenants_unit_ids(make_company, auth_client):
    """unit_ids are scoped by for_company: a foreign id must match nothing."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    b_building = _building(company_b)
    b_unit = Unit.objects.create(
        company=company_b, project=b_building.project, building=b_building, number="9"
    )
    client_a = auth_client(owner_a, company_a)
    resp = client_a.post(
        UPDATE_URL,
        {"mode": "commit", "unit_ids": [str(b_unit.id)], "changes": {"is_active": False}},
        format="json",
    )
    assert resp.status_code == 200
    assert resp.json()["matched"] == 0
    b_unit.refresh_from_db()
    assert b_unit.is_active is True  # untouched
