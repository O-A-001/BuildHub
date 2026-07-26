"""Direct unit tests for the authz evaluator — the security-critical branches.

The API-level tests cover the happy paths; these pin every decision branch of
can_assign_role / can_invite_with_role and the scope helpers, which carry the
privilege-escalation logic.
"""

from __future__ import annotations

import pytest

from apps.companies.models import Branch
from apps.memberships.models import Membership
from apps.permissions.models import (
    MembershipRole,
    MembershipScope,
    Permission,
    Role,
    RolePermission,
)
from apps.permissions.services import assign_role, authz, create_default_scope

pytestmark = [pytest.mark.django_db]


def _member(company, user, role=None):
    m = Membership.objects.create(company=company, user=user, status=Membership.Status.ACTIVE)
    if role:
        assign_role(m, role)
    create_default_scope(m, "company")
    return m


def _role_with(company, code, perm_codes, *, is_system=False):
    role = Role.objects.create(
        company=company, code=code, name=code, is_system=is_system, is_active=True
    )
    for pc in perm_codes:
        perm = Permission.objects.filter(code=pc).first()
        if perm:
            RolePermission.objects.create(role=role, permission=perm)
    return role


# --- can_assign_role branches ----------------------------------------------
def test_no_membership_or_no_permission_cannot_assign(make_company, make_user):
    company, _owner, _ = make_company("Acme", slug="acme")
    role = _role_with(company, "viewer", ["unit.view"])
    assert authz.can_assign_role(None, role) is False
    employee = _member(company, make_user("e@example.com"), "employee")  # no role.assign
    assert authz.can_assign_role(employee, role) is False


def test_role_from_another_company_cannot_be_assigned(make_company, make_user):
    company_a, owner_a, membership_a = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    foreign_role = _role_with(company_b, "foreign", ["unit.view"])
    assert authz.can_assign_role(membership_a, foreign_role) is False


def test_non_owner_cannot_grant_permissions_they_lack(make_company, make_user):
    """The subset rule: role.assign must not become a path to every permission."""
    company, _owner, _ = make_company("Acme", slug="acme")
    director = _member(company, make_user("d@example.com"), "director")
    target = _member(company, make_user("t@example.com"), "employee")
    # A role carrying a permission the director does not hold.
    powerful = _role_with(company, "powerful", ["subscription.manage"])
    assert authz.has_permission(director, "subscription.manage") is False
    assert authz.can_assign_role(director, powerful, target_membership=target) is False

    # A role fully inside the director's own permission set is grantable.
    modest = _role_with(company, "modest", ["unit.view"])
    assert authz.has_permission(director, "unit.view") is True
    assert authz.can_assign_role(director, modest, target_membership=target) is True


def test_non_owner_cannot_self_assign_even_a_subset_role(make_company, make_user):
    company, _owner, _ = make_company("Acme", slug="acme")
    director = _member(company, make_user("d@example.com"), "director")
    modest = _role_with(company, "modest", ["unit.view"])
    # Grantable to others...
    other = _member(company, make_user("o@example.com"), "employee")
    assert authz.can_assign_role(director, modest, target_membership=other) is True
    # ...but never to self.
    assert authz.can_assign_role(director, modest, target_membership=director) is False


def test_owner_may_assign_anything_including_owner(make_company, make_user):
    company, _owner, owner_membership = make_company("Acme", slug="acme")
    target = _member(company, make_user("t@example.com"), "employee")
    system_owner = Role.objects.filter(code="owner", is_system=True).first()
    assert system_owner is not None
    assert authz.can_assign_role(owner_membership, system_owner, target_membership=target) is True
    powerful = _role_with(company, "powerful", ["subscription.manage"])
    assert authz.can_assign_role(owner_membership, powerful, target_membership=target) is True


def test_non_owner_never_assigns_owner_even_with_role_assign(make_company, make_user):
    company, _owner, _ = make_company("Acme", slug="acme")
    director = _member(company, make_user("d@example.com"), "director")
    system_owner = Role.objects.filter(code="owner", is_system=True).first()
    assert authz.has_permission(director, "role.assign") is True
    assert authz.can_assign_role(director, system_owner) is False


# --- can_invite_with_role ---------------------------------------------------
def test_invite_allows_baseline_role_but_nothing_above(make_company, make_user):
    company, _owner, _ = make_company("Acme", slug="acme")
    inviter = _member(company, make_user("bm@example.com"), "branch_manager")
    employee_role = Role.objects.filter(code="employee", is_system=True).first()
    system_owner = Role.objects.filter(code="owner", is_system=True).first()
    assert authz.can_invite_with_role(inviter, employee_role) is True
    assert authz.can_invite_with_role(inviter, system_owner) is False
    assert authz.can_invite_with_role(inviter, None) is False


# --- scope helpers ----------------------------------------------------------
def test_branch_scope_restricts_access(make_company, make_user):
    company, _owner, _ = make_company("Acme", slug="acme")
    user = make_user("b@example.com")
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, "employee")
    allowed = Branch.objects.create(company=company, name="North", code="N")
    denied = Branch.objects.create(company=company, name="South", code="S")
    MembershipScope.objects.create(
        membership=membership, scope_type=MembershipScope.ScopeType.BRANCH, branch=allowed
    )
    assert authz.has_branch_access(membership, allowed) is True
    assert authz.has_branch_access(membership, denied) is False
    # No scope rows at all = company-wide.
    wide = _member(company, make_user("w@example.com"), "employee")
    MembershipScope.objects.filter(membership=wide).delete()
    assert authz.has_branch_access(wide, denied) is True


def test_own_records_only_detection(make_company, make_user):
    company, _owner, _ = make_company("Acme", slug="acme")
    user = make_user("own@example.com")
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    branch = Branch.objects.create(company=company, name="N", code="N")
    MembershipScope.objects.create(
        membership=membership,
        scope_type=MembershipScope.ScopeType.BRANCH,
        branch=branch,
        own_records_only=True,
    )
    assert authz.is_own_records_only(membership) is True
    company_wide = _member(company, make_user("cw@example.com"), "employee")
    assert authz.is_own_records_only(company_wide) is False


def test_inactive_membership_has_no_permissions(make_company, make_user):
    company, _owner, _ = make_company("Acme", slug="acme")
    membership = _member(company, make_user("s@example.com"), "director")
    Membership.objects.filter(pk=membership.pk).update(status=Membership.Status.SUSPENDED)
    membership.refresh_from_db()
    assert authz.has_permission(membership, "unit.view") is False
    assert authz.permission_codes(membership) == []
    assert authz.has_company_access(membership) is False


def test_protect_last_owner_blocks_removal(make_company, make_user):
    company, _owner, owner_membership = make_company("Acme", slug="acme")
    from apps.common import exceptions as err

    with pytest.raises(err.BusinessRuleViolation):
        authz.protect_last_owner(owner_membership)

    # With a second real (system) owner, removal is allowed.
    second = _member(company, make_user("o2@example.com"), "employee")
    system_owner = Role.objects.filter(code="owner", is_system=True).first()
    MembershipRole.objects.create(membership=second, role=system_owner)
    assert authz.active_owner_count(company) == 2
    authz.protect_last_owner(owner_membership)  # no raise
