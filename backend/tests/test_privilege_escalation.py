"""Audit fixes — role-assignment escalation, invitation back door, cross-tenant FKs.

Each test reproduces an escalation path the audit proved at runtime.
"""

from __future__ import annotations

import pytest

from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.properties.models import Building

pytestmark = [pytest.mark.django_db]


def _member(company, user, role):
    m = Membership.objects.create(company=company, user=user, status=Membership.Status.ACTIVE)
    assign_role(m, role)
    create_default_scope(m, "company")
    return m


def _roles(membership) -> set[str]:
    from apps.permissions.models import MembershipRole

    return set(
        MembershipRole.objects.filter(membership=membership).values_list("role__code", flat=True)
    )


def test_director_cannot_self_assign_owner(make_company, make_user, auth_client):
    """role.assign must not be a path to owner: a director POSTing owner onto
    their own membership is refused (was: HTTP 200 + full escalation)."""
    company, _owner, _ = make_company("Acme", slug="acme")
    user = make_user("director@example.com")
    membership = _member(company, user, "director")
    client = auth_client(user, company)

    resp = client.post(
        f"/api/v1/memberships/{membership.id}/roles/", {"roles": ["owner"]}, format="json"
    )
    assert resp.status_code == 403
    assert "owner" not in _roles(membership)


def test_director_cannot_grant_owner_to_another_member(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    director = make_user("d@example.com")
    _member(company, director, "director")
    victim = make_user("e@example.com")
    target = _member(company, victim, "employee")
    client = auth_client(director, company)

    resp = client.post(
        f"/api/v1/memberships/{target.id}/roles/", {"roles": ["owner"]}, format="json"
    )
    assert resp.status_code == 403
    assert "owner" not in _roles(target)


def test_owner_can_still_assign_roles(make_company, make_user, auth_client):
    """The hardening must not break the legitimate owner flow."""
    company, owner, _ = make_company("Acme", slug="acme")
    other = make_user("staff@example.com")
    target = _member(company, other, "employee")
    client = auth_client(owner, company)
    resp = client.post(
        f"/api/v1/memberships/{target.id}/roles/", {"roles": ["accountant"]}, format="json"
    )
    assert resp.status_code == 200
    assert "accountant" in _roles(target)


def test_inviter_cannot_preassign_owner_role(make_company, make_user, auth_client):
    """membership.invite alone must not mint owners via intended_roles."""
    company, _owner, _ = make_company("Acme", slug="acme")
    manager = make_user("bm@example.com")
    _member(company, manager, "branch_manager")  # has membership.invite, not role.assign
    client = auth_client(manager, company)

    # The endpoint is idempotent — supply the key so we exercise RBAC, not the
    # idempotency guard.
    resp = client.post(
        "/api/v1/invitations/",
        {"channel": "email", "email": "new@example.com", "roles": ["owner"], "ttl_hours": 24},
        format="json",
        HTTP_IDEMPOTENCY_KEY="inv-esc-1",
    )
    assert resp.status_code == 403, resp.json()
    assert resp.json()["error"]["details"]["reason"] == "role_assignment_not_permitted"

    # A role the inviter may grant still works.
    ok = client.post(
        "/api/v1/invitations/",
        {"channel": "email", "email": "new2@example.com", "roles": ["employee"], "ttl_hours": 24},
        format="json",
        HTTP_IDEMPOTENCY_KEY="inv-esc-2",
    )
    assert ok.status_code == 201, ok.json()


def test_import_rejects_cross_tenant_project(make_company, auth_client):
    """ImportJob must not persist another tenant's project id."""
    from django.core.files.uploadedfile import SimpleUploadedFile

    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    p_a = Project.objects.create(company=company_a, name="A", code="A1")
    b_a = Building.objects.create(company=company_a, project=p_a, name="BA", code="BA")
    p_b = Project.objects.create(company=company_b, name="B", code="B1")

    client = auth_client(owner_a, company_a)
    upload = SimpleUploadedFile("u.csv", b"number\n1\n", content_type="text/csv")
    resp = client.post(
        "/api/v1/unit-imports/",
        {"building": str(b_a.id), "project": str(p_b.id), "file": upload},
        format="multipart",
    )
    assert resp.status_code == 404  # cross-tenant project is simply not found


def test_construction_stage_rejects_foreign_responsible_user(make_company, make_user, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, owner_b, _ = make_company("Beta", slug="beta")
    project = Project.objects.create(company=company_a, name="A", code="A1")
    client = auth_client(owner_a, company_a)

    resp = client.post(
        "/api/v1/construction-stages/",
        {
            "project": str(project.id),
            "name": "Foundation",
            "sequence": 1,
            "responsible_user": str(owner_b.id),  # member of another company
        },
        format="json",
    )
    assert resp.status_code == 400
    # A same-company user is accepted.
    ok = client.post(
        "/api/v1/construction-stages/",
        {
            "project": str(project.id),
            "name": "Frame",
            "sequence": 2,
            "responsible_user": str(owner_a.id),
        },
        format="json",
    )
    assert ok.status_code == 201, ok.json()
