"""Phase 2B — Unit inventory: CRUD, isolation, hierarchy, price/status guards."""

from __future__ import annotations

from decimal import Decimal

import pytest

from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.properties.models import Building, Unit

pytestmark = [pytest.mark.django_db]

URL = "/api/v1/units/"


def _member(company, user, role="employee"):
    m = Membership.objects.create(company=company, user=user, status=Membership.Status.ACTIVE)
    assign_role(m, role)
    create_default_scope(m, "company")
    return m


def _project(company, code="P1"):
    return Project.objects.create(company=company, name="Proj", code=code)


def _building(company, project=None, code="B1"):
    project = project or _project(company)
    return Building.objects.create(company=company, project=project, name="Bldg", code=code)


def _create(client, building, number="12", **extra):
    body = {
        "project": str(building.project_id),
        "building": str(building.id),
        "number": number,
        "total_area": "60.00",
        "base_price": "300000.00",
        "currency": "TJS",
        **extra,
    }
    return client.post(URL, body, format="json")


def test_owner_creates_unit_and_current_price_computed(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    resp = _create(client, building, discount_percent="10.00")
    assert resp.status_code == 201, resp.json()
    body = resp.json()
    assert body["status"] == "draft"
    # 300000 * (100 - 10) / 100 = 270000
    assert Decimal(body["current_price"]) == Decimal("270000.00")
    assert client.get(f"{URL}?building={building.id}").json()["count"] == 1


def test_unit_number_unique_per_building(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    assert _create(client, building, number="7").status_code == 201
    dup = _create(client, building, number="7")
    assert dup.status_code == 409
    assert dup.json()["error"]["code"] == "duplicate_unit"
    assert dup.json()["error"]["details"]["reason"] == "duplicate"


def test_unit_rejects_cross_tenant_building(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta")
    b_building = _building(company_b, code="BB")
    client_a = auth_client(owner_a, company_a)
    resp = client_a.post(
        URL,
        {
            "project": str(b_building.project_id),
            "building": str(b_building.id),
            "number": "1",
        },
        format="json",
    )
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "validation_error"


def test_unit_building_must_belong_to_project(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    p1 = _project(company, code="P1")
    p2 = _project(company, code="P2")
    building = Building.objects.create(company=company, project=p2, name="B", code="B")
    client = auth_client(owner, company)
    resp = client.post(
        URL,
        {"project": str(p1.id), "building": str(building.id), "number": "1"},
        format="json",
    )
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "hierarchy_mismatch"


def test_employee_cannot_create_unit(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    emp = make_user("emp@example.com")
    _member(company, emp, "employee")  # unit.view, not unit.create
    client = auth_client(emp, company)
    assert client.get(URL).status_code == 200
    assert _create(client, building).status_code == 403


def test_update_cannot_change_price_or_status(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    uid = _create(client, building, base_price="300000.00").json()["id"]
    # Attempt to change price + status through the ordinary update endpoint.
    resp = client.patch(
        f"{URL}{uid}/",
        {"label": "Corner", "base_price": "1.00", "status": "sold", "expected_version": 1},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["label"] == "Corner"  # editable field applied
    assert Decimal(body["base_price"]) == Decimal("300000.00")  # price frozen
    assert body["status"] == "draft"  # status frozen


def test_unit_tenant_isolation(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta")
    b_building = _building(company_b, code="BB")
    b_unit = Unit.objects.create(
        company=company_b, project=b_building.project, building=b_building, number="9"
    )
    client_a = auth_client(owner_a, company_a)
    assert client_a.get(f"{URL}{b_unit.id}/").status_code == 404
    assert client_a.get(URL).json()["count"] == 0


def test_unit_archive_and_restore(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    uid = _create(client, building).json()["id"]
    archived = client.post(f"{URL}{uid}/archive/", {"expected_version": 1}, format="json")
    assert archived.status_code == 200, archived.json()
    assert uid not in {u["id"] for u in client.get(URL).json()["results"]}
    assert uid in {u["id"] for u in client.get(f"{URL}?include_archived=true").json()["results"]}
    restored = client.post(f"{URL}{uid}/restore/", {"expected_version": 2}, format="json")
    assert restored.status_code == 200, restored.json()
    assert uid in {u["id"] for u in client.get(URL).json()["results"]}


def test_unit_optimistic_locking(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    uid = _create(client, building).json()["id"]
    stale = client.patch(f"{URL}{uid}/", {"label": "X", "expected_version": 99}, format="json")
    assert stale.status_code == 409
    assert stale.json()["error"]["code"] == "stale_version"
    ok = client.patch(f"{URL}{uid}/", {"label": "Y", "expected_version": 1}, format="json")
    assert ok.status_code == 200
    assert client.get(f"{URL}{uid}/").json()["row_version"] == 2


# --- audit hardening: price bounds on the ordinary create path --------------
def test_create_rejects_negative_price(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    resp = _create(client, building, number="90", base_price="-1.00")
    assert resp.status_code == 400
    assert "base_price" in str(resp.json()["error"]["details"])


def test_create_rejects_out_of_range_discount(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    resp = _create(client, building, number="91", discount_percent="150.00")
    assert resp.status_code == 400


def test_create_with_zero_base_price_sets_current_price(make_company, auth_client):
    """base_price=0 is a real price: current_price must be 0.00, not null."""
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    resp = _create(client, building, number="92", base_price="0.00")
    assert resp.status_code == 201, resp.json()
    assert Decimal(resp.json()["current_price"]) == Decimal("0.00")
