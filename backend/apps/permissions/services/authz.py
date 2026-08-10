"""Authorization service — the single evaluator for RBAC + scope.

Views/permission-classes call these; they never inspect roles directly.
Design (02-product/permissions-matrix.md, 08-security/authorization-security.md):
- ``owner`` role is an all-permissions superset (also seeded explicitly).
- A membership with NO scope rows is company-wide by default (owners/admins).
- Branch scope restricts to listed branches; own-record scope narrows further.
"""

from __future__ import annotations

from apps.common import exceptions as err
from apps.permissions.constants import (
    CUSTOMER_ROLE_CODE,
    DEFAULT_MEMBER_ROLE_CODE,
    OWNER_ROLE_CODE,
)
from apps.permissions.models import MembershipRole, MembershipScope, RolePermission


def _active_role_codes(membership) -> set[str]:
    return set(
        MembershipRole.objects.filter(membership=membership, role__is_active=True).values_list(
            "role__code", flat=True
        )
    )


def _active_system_role_codes(membership) -> set[str]:
    """Codes of active SYSTEM roles only — the owner short-circuit must never
    be triggerable by a company-created custom role that reuses the code."""
    return set(
        MembershipRole.objects.filter(
            membership=membership, role__is_active=True, role__is_system=True
        ).values_list("role__code", flat=True)
    )


def has_permission(membership, code: str) -> bool:
    if membership is None or not membership.is_active:
        return False
    if OWNER_ROLE_CODE in _active_system_role_codes(membership):
        return True
    return RolePermission.objects.filter(
        role__assignments__membership=membership,
        role__is_active=True,
        permission__code=code,
    ).exists()


def require_permission(membership, code: str) -> None:
    if not has_permission(membership, code):
        raise err.PermissionDenied(details={"required_permission": code})


def permission_codes(membership) -> list[str]:
    """All permission codes effectively granted to a membership (for the UI)."""
    if membership is None or not membership.is_active:
        return []
    if OWNER_ROLE_CODE in _active_system_role_codes(membership):
        from apps.permissions.constants import ALL_CODES

        return sorted(ALL_CODES)
    return sorted(
        set(
            RolePermission.objects.filter(
                role__assignments__membership=membership, role__is_active=True
            ).values_list("permission__code", flat=True)
        )
    )


def has_company_access(membership) -> bool:
    if membership is None or not membership.is_active:
        return False
    company = membership.company
    return company is not None and company.is_active


def has_branch_access(membership, branch) -> bool:
    if not has_company_access(membership):
        return False
    scopes = list(MembershipScope.objects.filter(membership=membership))
    if not scopes:
        return True  # company-wide by default
    types = {s.scope_type for s in scopes}
    if MembershipScope.ScopeType.COMPANY in types:
        return True
    branch_ids = {s.branch_id for s in scopes if s.scope_type == MembershipScope.ScopeType.BRANCH}
    if branch_ids:
        return branch is not None and branch.pk in branch_ids
    return False


def is_own_records_only(membership) -> bool:
    scopes = list(MembershipScope.objects.filter(membership=membership))
    if not scopes:
        return False
    if any(s.scope_type == MembershipScope.ScopeType.COMPANY for s in scopes):
        return False
    return all(s.own_records_only for s in scopes)


def is_owner(membership) -> bool:
    return membership is not None and OWNER_ROLE_CODE in _active_system_role_codes(membership)


def active_owner_count(company) -> int:
    return (
        MembershipRole.objects.filter(
            role__code=OWNER_ROLE_CODE,
            role__is_system=True,
            membership__company=company,
            membership__status="active",
            membership__deleted_at__isnull=True,
        )
        .values("membership_id")
        .distinct()
        .count()
    )


def protect_last_owner(membership) -> None:
    """Raise if removing/suspending ``membership`` would leave no active owner."""
    if not is_owner(membership):
        return
    if active_owner_count(membership.company) <= 1:
        raise err.BusinessRuleViolation(
            "Наметавон охирин Owner-и ширкатро хориҷ кард.",
            code="business_rule_violation",
            details={"rule": "membership.last_owner_protected"},
        )


def can_assign_role(actor_membership, role, *, target_membership=None) -> bool:
    """Can ``actor_membership`` grant ``role`` (optionally to ``target_membership``)?

    Beyond the ``role.assign`` permission this enforces no-privilege-escalation:

    - the owner role can only be granted by an actual owner;
    - a non-owner can never grant a role carrying permissions they do not
      themselves hold (otherwise ``role.assign`` alone would be a path to every
      permission in the system);
    - self-granting is refused for non-owners, so a compromised manager account
      cannot elevate itself;
    - нақши ``customer`` (Phase 9) ҲЕҶ ГОҲ аз ин ҷо дода намешавад.
    """
    if actor_membership is None or not has_permission(actor_membership, "role.assign"):
        return False
    # A role must be a system template or belong to the actor's company.
    if not (role.company_id is None or role.company_id == actor_membership.company_id):
        return False

    # 【Phase 9】Нақши портали муштарӣ аз занҷири маъмулии RBAC БЕРУН аст.
    # Он ҳамроҳи ``member_type="customer"`` ва ``CustomerProfile`` танҳо дар
    # раванди даъвати муштарӣ дода мешавад. Ҳатто ``owner`` онро аз мизи кории
    # нақшҳо дода наметавонад: узвияти корманд бо нақши ``customer`` узвиятест,
    # ки на ба портал роҳ дорад (member_type-и он ``staff`` аст), на ба API-и
    # дохилӣ (нақш холист) — яъне ҳисоби «мурда» месохт.
    if role.code == CUSTOMER_ROLE_CODE:
        return False

    actor_is_owner = is_owner(actor_membership)
    if role.code == OWNER_ROLE_CODE:
        return actor_is_owner
    if actor_is_owner:
        return True

    # No self-elevation for non-owners.
    if target_membership is not None and target_membership.pk == actor_membership.pk:
        return False

    # The granted role must not exceed the actor's own permission set.
    granted = set(
        RolePermission.objects.filter(role=role).values_list("permission__code", flat=True)
    )
    return granted.issubset(set(permission_codes(actor_membership)))


def can_invite_with_role(actor_membership, role) -> bool:
    """Roles an inviter may pre-assign on an invitation.

    ``membership.invite`` on its own may only pre-assign the baseline member
    role (the accept-time default, so no escalation). Anything above it goes
    through the full ``can_assign_role`` check.
    """
    if role is None:
        return False
    if role.code == DEFAULT_MEMBER_ROLE_CODE:
        return True
    return can_assign_role(actor_membership, role)
