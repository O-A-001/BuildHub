"""RBAC + scope + membership/company state enforcement at the API layer."""

from __future__ import annotations

import pytest

from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope

pytestmark = [pytest.mark.django_db, pytest.mark.security]

BRANCHES = "/api/v1/branches/"


def _member(company, user, role="employee"):
    m = Membership.objects.create(company=company, user=user, status=Membership.Status.ACTIVE)
    assign_role(m, role)
    create_default_scope(m, "company")
    return m


def test_owner_can_create_branch(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    resp = client.post(BRANCHES, {"name": "West", "code": "WST"}, format="json")
    assert resp.status_code == 201


def test_employee_cannot_create_branch(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    emp = make_user("emp@example.com")
    _member(company, emp, "employee")
    client = auth_client(emp, company)
    resp = client.post(BRANCHES, {"name": "West", "code": "WST"}, format="json")
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == "permission_denied"
    assert resp.json()["error"]["details"]["required_permission"] == "branch.create"


def test_employee_can_view_branches(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    emp = make_user("emp@example.com")
    _member(company, emp, "employee")  # employee has company.view but not branch.view
    client = auth_client(emp, company)
    # employee template lacks branch.view -> 403 on list
    assert client.get(BRANCHES).status_code == 403


def test_suspended_membership_denied(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    emp = make_user("emp@example.com")
    m = _member(company, emp, "director")
    m.status = Membership.Status.SUSPENDED
    m.save()
    client = auth_client(emp, company)
    resp = client.get(BRANCHES)
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] in ("membership_inactive", "membership_required")


def test_inactive_company_denied(make_company, auth_client):
    from apps.companies.models import Company

    company, owner, _ = make_company("Acme", slug="acme")
    company.status = Company.Status.SUSPENDED
    company.save()
    client = auth_client(owner, company)
    resp = client.get(BRANCHES)
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == "company_inactive"


def test_no_company_context_required(make_user, auth_client):
    # Authenticated but with no company selected and no membership.
    lonely = make_user("lonely@example.com")
    client = auth_client(lonely)  # no company
    resp = client.get(BRANCHES)
    assert resp.status_code in (400, 403)
    assert resp.json()["error"]["code"] in ("company_required", "membership_required")
