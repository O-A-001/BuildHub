"""Tenant isolation — the most critical control. Company A must never reach
Company B's data. Knowing a UUID must not bypass this (returns 404, not 403)."""

from __future__ import annotations

import pytest

from apps.companies.models import Branch

pytestmark = [pytest.mark.django_db, pytest.mark.isolation]

BRANCHES = "/api/v1/branches/"


def _branch(company, code="B1"):
    return Branch.objects.create(company=company, name=f"Branch {code}", code=code)


def test_list_only_returns_own_company_branches(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta")
    _branch(company_a, "A1")
    _branch(company_b, "B1")

    client = auth_client(owner_a, company_a)
    resp = client.get(BRANCHES)
    assert resp.status_code == 200
    codes = {b["code"] for b in resp.json()["results"]}
    # HEAD branch is auto-created during provisioning + our A1.
    assert "A1" in codes
    assert "B1" not in codes


def test_cannot_retrieve_other_company_branch_by_uuid(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta")
    b_branch = _branch(company_b, "B1")

    client = auth_client(owner_a, company_a)
    resp = client.get(f"{BRANCHES}{b_branch.id}/")
    assert resp.status_code == 404
    assert resp.json()["error"]["code"] == "not_found"


def test_cannot_update_other_company_branch(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta")
    b_branch = _branch(company_b, "B1")

    client = auth_client(owner_a, company_a)
    resp = client.patch(f"{BRANCHES}{b_branch.id}/", {"name": "Hacked"}, format="json")
    assert resp.status_code == 404
    b_branch.refresh_from_db()
    assert b_branch.name != "Hacked"


def test_cannot_delete_other_company_branch(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta")
    b_branch = _branch(company_b, "B1")

    client = auth_client(owner_a, company_a)
    resp = client.delete(f"{BRANCHES}{b_branch.id}/")
    assert resp.status_code == 404
    b_branch.refresh_from_db()
    assert not b_branch.is_deleted


def test_manager_for_company_scopes(make_company):
    company_a, _, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta")
    _branch(company_a, "A1")
    _branch(company_b, "B1")
    assert Branch.objects.for_company(company_a).filter(code="B1").count() == 0
    assert Branch.objects.for_company(company_a).filter(code="A1").count() == 1
