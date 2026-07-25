"""Phase 2A — Building hierarchy: creation, hierarchy validation, isolation."""

from __future__ import annotations

import pytest

from apps.projects.models import Project
from apps.properties.models import Block, Building, Entrance, UnitType

pytestmark = [pytest.mark.django_db]

B_URL = "/api/v1/buildings/"
BLK_URL = "/api/v1/blocks/"
ENT_URL = "/api/v1/entrances/"
FLR_URL = "/api/v1/floors/"
UT_URL = "/api/v1/unit-types/"


def _project(company, code="P1"):
    return Project.objects.create(company=company, name="Proj", code=code)


def test_create_building_under_project(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    client = auth_client(owner, company)
    resp = client.post(
        B_URL, {"project": str(project.id), "name": "Bldg A", "code": "A"}, format="json"
    )
    assert resp.status_code == 201, resp.json()
    assert client.get(f"{B_URL}?project={project.id}").json()["count"] == 1


def test_building_rejects_cross_tenant_project(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta")
    b_project = _project(company_b, code="BP")
    client_a = auth_client(owner_a, company_a)
    resp = client_a.post(
        B_URL, {"project": str(b_project.id), "name": "X", "code": "X"}, format="json"
    )
    # tenant-scoped FK field: another tenant's id is not a valid choice
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "validation_error"


def test_entrance_block_must_match_building(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    b1 = Building.objects.create(company=company, project=project, name="B1", code="B1")
    b2 = Building.objects.create(company=company, project=project, name="B2", code="B2")
    block_b2 = Block.objects.create(company=company, building=b2, name="Blk", code="BK")
    client = auth_client(owner, company)
    resp = client.post(
        ENT_URL, {"building": str(b1.id), "block": str(block_b2.id), "code": "E1"}, format="json"
    )
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "hierarchy_mismatch"


def test_floor_number_unique_per_entrance(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    building = Building.objects.create(company=company, project=project, name="B", code="B")
    entrance = Entrance.objects.create(company=company, building=building, code="E1")
    client = auth_client(owner, company)
    body = {"building": str(building.id), "entrance": str(entrance.id), "number": 5}
    assert client.post(FLR_URL, body, format="json").status_code == 201
    dup = client.post(FLR_URL, body, format="json")
    assert dup.status_code == 409
    assert dup.json()["error"]["code"] == "conflict"
    assert dup.json()["error"]["details"]["reason"] == "duplicate"


def test_building_tenant_isolation(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta")
    p_b = _project(company_b, code="PB")
    b_b = Building.objects.create(company=company_b, project=p_b, name="B", code="B")
    client_a = auth_client(owner_a, company_a)
    assert client_a.get(f"{B_URL}{b_b.id}/").status_code == 404
    assert client_a.get(B_URL).json()["count"] == 0


def test_unit_type_global_and_company(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    UnitType.objects.create(company=None, code="apartment", name="Apartment")  # global
    client = auth_client(owner, company)
    created = client.post(
        UT_URL, {"code": "office", "name": "Office", "category": "commercial"}, format="json"
    )
    assert created.status_code == 201
    codes = {t["code"] for t in client.get(UT_URL).json()["results"]}
    assert {"apartment", "office"} <= codes  # sees global + own
