"""Phase 2D — Chessboard grid and aggregate inventory stats."""

from __future__ import annotations

from decimal import Decimal

import pytest

from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.properties.models import Building, Unit

pytestmark = [pytest.mark.django_db]

STATS_URL = "/api/v1/inventory/stats/"


def _member(company, user, role):
    m = Membership.objects.create(company=company, user=user, status=Membership.Status.ACTIVE)
    assign_role(m, role)
    create_default_scope(m, "company")
    return m


def _scenario(company):
    project = Project.objects.create(company=company, name="P", code="P1")
    building = Building.objects.create(company=company, project=project, name="B", code="B1")

    def mk(number, status, floor, pos, area, price):
        return Unit.objects.create(
            company=company,
            project=project,
            building=building,
            number=number,
            status=status,
            floor_number=floor,
            position=pos,
            total_area=Decimal(area),
            base_price=Decimal(price),
            current_price=Decimal(price),
            price_per_m2=Decimal("2000.00"),
        )

    mk("50", Unit.Status.AVAILABLE, 5, 1, "50.00", "100000.00")
    mk("51", Unit.Status.RESERVED, 5, 2, "60.00", "120000.00")
    mk("30", Unit.Status.SOLD, 3, 1, "45.00", "90000.00")
    mk("00", Unit.Status.ARCHIVED, 1, 1, "10.00", "10000.00")  # excluded
    return project, building


def test_chessboard_groups_by_floor(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    _project, building = _scenario(company)
    client = auth_client(owner, company)
    resp = client.get(f"/api/v1/buildings/{building.id}/chessboard/")
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    # Archived unit excluded; 3 remain across 2 floors, top floor first.
    assert body["unit_count"] == 3
    assert [row["floor_number"] for row in body["floors"]] == [5, 3]
    assert len(body["floors"][0]["units"]) == 2
    assert body["status_counts"] == {"available": 1, "reserved": 1, "sold": 1}


def test_inventory_stats_aggregates(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    _scenario(company)
    client = auth_client(owner, company)
    resp = client.get(STATS_URL)
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["unit_count"] == 3  # archived excluded
    assert body["by_status"] == {"available": 1, "reserved": 1, "sold": 1}
    assert Decimal(body["value"]["total"]) == Decimal("310000.00")
    assert Decimal(body["value"]["available"]) == Decimal("100000.00")
    assert Decimal(body["value"]["sold"]) == Decimal("90000.00")
    assert Decimal(body["area"]["total"]) == Decimal("155.00")
    assert body["available_count"] == 1
    assert body["reserved_count"] == 1
    assert body["sold_count"] == 1
    assert Decimal(body["avg_price_per_m2"]) == Decimal("2000.00")
    assert Decimal(body["sell_through_rate"]) == Decimal("33.33")


def test_inventory_stats_scoped_by_building(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    _project, building = _scenario(company)
    # A second building with one available unit.
    p2 = Project.objects.create(company=company, name="P2", code="P2")
    b2 = Building.objects.create(company=company, project=p2, name="B2", code="B2")
    Unit.objects.create(
        company=company,
        project=p2,
        building=b2,
        number="1",
        status=Unit.Status.AVAILABLE,
        current_price=Decimal("5.00"),
    )
    client = auth_client(owner, company)
    resp = client.get(f"{STATS_URL}?building={building.id}")
    assert resp.status_code == 200
    assert resp.json()["unit_count"] == 3  # only first building


def test_inventory_stats_requires_permission(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    _scenario(company)
    user = make_user("contractor@example.com")
    _member(company, user, "contractor")  # has unit.view, not inventory_stats.view
    client = auth_client(user, company)
    assert client.get(STATS_URL).status_code == 403


def test_inventory_stats_tenant_isolation(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta")
    _scenario(company_b)  # units belong to B only
    client_a = auth_client(owner_a, company_a)
    resp = client_a.get(STATS_URL)
    assert resp.status_code == 200
    assert resp.json()["unit_count"] == 0
