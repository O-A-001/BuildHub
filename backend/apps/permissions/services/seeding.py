"""Idempotent seeding of permissions and system role templates + assignment."""

from __future__ import annotations

from django.db import transaction

from apps.permissions.constants import PERMISSIONS, ROLE_TEMPLATES
from apps.permissions.models import (
    MembershipRole,
    MembershipScope,
    Permission,
    Role,
    RolePermission,
)


@transaction.atomic
def seed_permissions() -> int:
    """Create/refresh the global permission registry. Returns count."""
    count = 0
    for code, module, action, risk, desc in PERMISSIONS:
        _, created = Permission.objects.update_or_create(
            code=code,
            defaults={"module": module, "action": action, "risk_level": risk, "description": desc},
        )
        count += 1 if created else 0
    return len(PERMISSIONS)


@transaction.atomic
def seed_system_roles() -> int:
    """Create system role templates (company=NULL) with their grants. Idempotent."""
    perms = {p.code: p for p in Permission.objects.all()}
    all_perm_ids = [p.id for p in perms.values()]
    for code, (name, grant) in ROLE_TEMPLATES.items():
        role, _ = Role.objects.update_or_create(
            company=None,
            code=code,
            defaults={"name": name, "is_system": True, "is_custom": False, "is_active": True},
        )
        codes = all_perm_ids if grant == "*" else [perms[c].id for c in grant if c in perms]
        existing = set(
            RolePermission.objects.filter(role=role).values_list("permission_id", flat=True)
        )
        to_add = [pid for pid in codes if pid not in existing]
        RolePermission.objects.bulk_create(
            [RolePermission(role=role, permission_id=pid) for pid in to_add]
        )
    return len(ROLE_TEMPLATES)


def assign_role(membership, role_code: str, *, assigned_by=None) -> MembershipRole:
    """Assign a system (or company) role to a membership by code (idempotent)."""
    role = (
        Role.objects.filter(company=membership.company, code=role_code).first()
        or Role.objects.filter(company__isnull=True, code=role_code).first()
    )
    if role is None:
        raise ValueError(f"Role not found: {role_code}")
    mr, _ = MembershipRole.objects.get_or_create(
        membership=membership, role=role, defaults={"assigned_by": assigned_by}
    )
    return mr


def create_default_scope(membership, scope_type: str = "company", branch=None) -> MembershipScope:
    return MembershipScope.objects.create(
        membership=membership, scope_type=scope_type, branch=branch
    )
