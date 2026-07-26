"""Audit test-gap closure: chessboard access, floor uniqueness, restore, N+1."""

from __future__ import annotations

from decimal import Decimal

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.properties.models import Building, Entrance, Floor, Unit

pytestmark = [pytest.mark.django_db]


def _member(company, user, role):
    m = Membership.objects.create(company=company, user=user, status=Membership.Status.ACTIVE)
    assign_role(m, role)
    create_default_scope(m, "company")
    return m


def _building(company, code="B1"):
    project = Project.objects.create(company=company, name="P", code=f"P{code}")
    return Building.objects.create(company=company, project=project, name="B", code=code)


# --- chessboard access ------------------------------------------------------
def test_chessboard_is_tenant_isolated(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    b_building = _building(company_b)
    client_a = auth_client(owner_a, company_a)
    assert client_a.get(f"/api/v1/buildings/{b_building.id}/chessboard/").status_code == 404


def test_chessboard_requires_unit_view(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    bare = make_user("bare@example.com")
    membership = Membership.objects.create(
        company=company, user=bare, status=Membership.Status.ACTIVE
    )
    create_default_scope(membership, "company")  # no roles -> no permissions
    client = auth_client(bare, company)
    assert client.get(f"/api/v1/buildings/{building.id}/chessboard/").status_code == 403


# --- floor uniqueness with NULL entrance ------------------------------------
def test_floor_number_unique_without_entrance(make_company, auth_client):
    """The null-entrance case is service-enforced only (no DB constraint covers
    it), so it must be pinned by a test."""
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    body = {"building": str(building.id), "number": 3}  # entrance omitted -> NULL
    assert client.post("/api/v1/floors/", body, format="json").status_code == 201
    dup = client.post("/api/v1/floors/", body, format="json")
    assert dup.status_code == 409
    assert dup.json()["error"]["details"]["reason"] == "duplicate"


def test_floor_same_number_allowed_in_different_entrances(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    e1 = Entrance.objects.create(company=company, building=building, code="E1")
    e2 = Entrance.objects.create(company=company, building=building, code="E2")
    client = auth_client(owner, company)
    for entrance in (e1, e2):
        resp = client.post(
            "/api/v1/floors/",
            {"building": str(building.id), "entrance": str(entrance.id), "number": 4},
            format="json",
        )
        assert resp.status_code == 201, resp.json()
    assert Floor.objects.for_company(company).filter(number=4).count() == 2


# --- unit restore -----------------------------------------------------------
def test_unit_restore_returns_to_previous_status(make_company, auth_client):
    """Restore ҳолати ПЕШИНАро бармегардонад (на ҳамеша draft).

    Ҳолати пеш аз бойгонӣ дар таърих нигоҳ дошта мешавад; агар он барои
    барқарорсозӣ мувофиқ набошад, ба draft бармегардад.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    unit = Unit.objects.create(
        company=company,
        project=building.project,
        building=building,
        number="1",
        status=Unit.Status.AVAILABLE,
    )
    client = auth_client(owner, company)
    archived = client.post(
        f"/api/v1/units/{unit.id}/archive/",
        {"expected_version": unit.row_version},
        format="json",
    )
    assert archived.status_code == 200, archived.json()
    unit.refresh_from_db()
    assert unit.status == Unit.Status.ARCHIVED and unit.archived_at is not None

    resp = client.post(
        f"/api/v1/units/{unit.id}/restore/",
        {"expected_version": unit.row_version},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    unit.refresh_from_db()
    # Пеш аз бойгонӣ available буд — ҳамон бармегардад.
    assert unit.status == Unit.Status.AVAILABLE
    assert unit.archived_at is None
    assert unit.is_active is True


# --- query bounds (N+1 guard) ----------------------------------------------
def test_chessboard_query_count_is_bounded(make_company, auth_client):
    """Chessboard over many units must not scale queries with unit count."""
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    Unit.objects.bulk_create(
        [
            Unit(
                company=company,
                project=building.project,
                building=building,
                number=str(i),
                floor_number=(i // 10) + 1,
                position=i % 10,
                status=Unit.Status.AVAILABLE,
                base_price=Decimal("100.00"),
                current_price=Decimal("100.00"),
            )
            for i in range(120)
        ]
    )
    client = auth_client(owner, company)
    with CaptureQueriesContext(connection) as ctx:
        resp = client.get(f"/api/v1/buildings/{building.id}/chessboard/")
    assert resp.status_code == 200
    assert resp.json()["unit_count"] == 120
    # Auth/tenant/permission lookups + the building + ONE units query. A per-unit
    # query would push this into the hundreds.
    assert len(ctx.captured_queries) < 25, f"possible N+1: {len(ctx.captured_queries)} queries"


def test_inventory_stats_query_count_is_bounded(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    Unit.objects.bulk_create(
        [
            Unit(
                company=company,
                project=building.project,
                building=building,
                number=str(i),
                status=Unit.Status.AVAILABLE,
                total_area=Decimal("50.00"),
                current_price=Decimal("100.00"),
            )
            for i in range(120)
        ]
    )
    client = auth_client(owner, company)
    with CaptureQueriesContext(connection) as ctx:
        resp = client.get(f"/api/v1/inventory/stats/?building={building.id}")
    assert resp.status_code == 200
    assert resp.json()["unit_count"] == 120
    assert len(ctx.captured_queries) < 25, f"possible N+1: {len(ctx.captured_queries)} queries"
