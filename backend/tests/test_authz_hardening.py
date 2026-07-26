"""Audit fixes — owner-code escalation, reserved role codes, HEAD permission."""

from __future__ import annotations

import pytest

from apps.memberships.models import Membership
from apps.permissions.models import MembershipRole, Role, RolePermission
from apps.permissions.services import assign_role, authz, create_default_scope

pytestmark = [pytest.mark.django_db]


def _member(company, user, role="employee"):
    m = Membership.objects.create(company=company, user=user, status=Membership.Status.ACTIVE)
    assign_role(m, role)
    create_default_scope(m, "company")
    return m


def test_custom_role_named_owner_grants_nothing_extra(make_company, make_user):
    """A company-created role with code 'owner' must NOT trip the owner
    short-circuit — only the SYSTEM owner template does."""
    company, _owner, _ = make_company("Acme", slug="acme")
    user = make_user("attacker@example.com")
    membership = _member(company, user, "employee")
    fake_owner = Role.objects.create(
        company=company, code="owner", name="Fake", is_system=False, is_custom=True, is_active=True
    )
    MembershipRole.objects.create(membership=membership, role=fake_owner)

    assert authz.is_owner(membership) is False
    assert authz.has_permission(membership, "company.manage") is False
    assert "company.manage" not in authz.permission_codes(membership)
    # Only permissions explicitly attached to the fake role would count.
    assert RolePermission.objects.filter(role=fake_owner).count() == 0


def test_fake_owner_does_not_satisfy_last_owner_protection(make_company, make_user):
    company, real_owner, owner_membership = make_company("Acme", slug="acme")
    user = make_user("second@example.com")
    membership = _member(company, user, "employee")
    fake_owner = Role.objects.create(
        company=company, code="owner", name="Fake", is_system=False, is_custom=True, is_active=True
    )
    MembershipRole.objects.create(membership=membership, role=fake_owner)
    # The fake owner must not count toward the active-owner total.
    assert authz.active_owner_count(company) == 1


def test_role_create_rejects_reserved_system_codes(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    resp = client.post(
        "/api/v1/roles/",
        {"code": "owner", "name": "Sneaky", "permissions": []},
        format="json",
    )
    assert resp.status_code == 400
    assert resp.json()["error"]["details"]["reason"] == "reserved_system_code"
    # Ordinary custom codes still work.
    ok = client.post(
        "/api/v1/roles/", {"code": "site-inspector", "name": "Inspector"}, format="json"
    )
    assert ok.status_code == 201


def test_head_requires_get_permission(make_company, make_user, auth_client):
    """HEAD on method-keyed APIViews must enforce the GET permission."""
    company, owner, _ = make_company("Acme", slug="acme")
    contractor = make_user("c@example.com")
    _member(company, contractor, "contractor")  # no notification.view? has notification.view
    client = auth_client(owner, company)
    # Owner: allowed.
    assert client.head("/api/v1/companies/current/").status_code == 200
    # A user with NO permissions at all: build a member with an empty custom role.
    outsider = make_user("bare@example.com")
    m = Membership.objects.create(company=company, user=outsider, status=Membership.Status.ACTIVE)
    bare = Role.objects.create(
        company=company, code="bare", name="Bare", is_system=False, is_custom=True, is_active=True
    )
    MembershipRole.objects.create(membership=m, role=bare)
    bare_client = auth_client(outsider, company)
    assert bare_client.head("/api/v1/companies/current/").status_code == 403
    assert bare_client.get("/api/v1/companies/current/").status_code == 403
