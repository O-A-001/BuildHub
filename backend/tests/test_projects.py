"""Phase 2A — Project API: CRUD, tenant isolation, permissions, archive, locking."""

from __future__ import annotations

import pytest

from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project

pytestmark = [pytest.mark.django_db]

URL = "/api/v1/projects/"


def _member(company, user, role="employee"):
    m = Membership.objects.create(company=company, user=user, status=Membership.Status.ACTIVE)
    assign_role(m, role)
    create_default_scope(m, "company")
    return m


def _create(client, code="PRJ1", name="Almos Residence"):
    return client.post(
        URL,
        {
            "name": name,
            "code": code,
            "project_type": "residential",
            "city": "Dushanbe",
            "currency": "TJS",
        },
        format="json",
    )


def test_owner_creates_and_lists_project(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    resp = _create(client)
    assert resp.status_code == 201, resp.json()
    listed = client.get(URL)
    assert listed.status_code == 200
    codes = {p["code"] for p in listed.json()["results"]}
    assert "PRJ1" in codes


def test_project_code_unique_per_company(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    assert _create(client, code="DUP").status_code == 201
    resp = _create(client, code="DUP", name="Other")
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "validation_error"


def test_cross_tenant_project_isolation(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, owner_b, _ = make_company("Beta", slug="beta")
    b_proj = Project.objects.create(company=company_b, name="B", code="B1")
    client_a = auth_client(owner_a, company_a)
    assert client_a.get(f"{URL}{b_proj.id}/").status_code == 404
    assert b_proj.code not in {p["code"] for p in client_a.get(URL).json()["results"]}


def test_employee_cannot_create_project(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    emp = make_user("emp@example.com")
    _member(company, emp, "employee")  # has project.view, not project.create
    client = auth_client(emp, company)
    assert client.get(URL).status_code == 200
    assert _create(client).status_code == 403


def test_archive_and_restore(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    pid = _create(client).json()["id"]
    assert (
        client.post(f"{URL}{pid}/archive/", {"expected_version": 1}, format="json").status_code
        == 200
    )
    # excluded from default list, included with ?include_archived=true
    assert pid not in {p["id"] for p in client.get(URL).json()["results"]}
    assert pid in {p["id"] for p in client.get(f"{URL}?include_archived=true").json()["results"]}
    assert (
        client.post(f"{URL}{pid}/restore/", {"expected_version": 2}, format="json").status_code
        == 200
    )
    assert pid in {p["id"] for p in client.get(URL).json()["results"]}


def test_optimistic_locking_on_update(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    pid = _create(client).json()["id"]
    stale = client.patch(f"{URL}{pid}/", {"name": "X", "expected_version": 99}, format="json")
    assert stale.status_code == 409
    assert stale.json()["error"]["code"] == "stale_version"
    ok = client.patch(f"{URL}{pid}/", {"name": "Renamed", "expected_version": 1}, format="json")
    assert ok.status_code == 200
    assert client.get(f"{URL}{pid}/").json()["row_version"] == 2
