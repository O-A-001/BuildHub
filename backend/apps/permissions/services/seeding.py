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
    """Нақшҳои системавиро (company=NULL) бо ``ROLE_TEMPLATES`` МУТОБИҚ мекунад.

    *** ЧАРО ИН ИЛОВА НЕСТ, БАЛКИ МУТОБИҚСОЗӢ АСТ ***

    Нусхаи пешин танҳо ``to_add`` мешумурд ва ҳеҷ гоҳ ``RolePermission``-и
    зиёдатиро намебаровард. Оқибат: ҳар ТАНГ кардани нақш дар код ба пойгоҳи
    МАВҶУДА ҲЕҶ ГОҲ намерасид. Иҷозат танҳо боло мерафт ва ҳеҷ гоҳ поён
    намефаромад — яъне матритсаи иҷозати `constants.py` барои ҳар ширкати
    кӯҳна афсона мешуд.

    Дар пойгоҳи ЗИНДА фарқ чунин чен шуд:

        нақш                  сарчашма   пойгоҳ   зиёдатӣ
        hr_manager                  41       94       +53
        procurement_manager         26       45       +19
        warehouse_manager           28       47       +19

    Ва ин танҳо назариявӣ набуд: мудири КАДР ҳисобномаи фурӯшанда
    (`INV-2026-000006`), дархости харид (`PR-2026-000004`) ва лоиҳаи нав
    (`HR221872`) сохт — зеро `finance.manage_invoice`, `procurement.manage` ва
    `project.create`-и кӯҳна дар пойгоҳ монда буданд.

    *** ЧАРО БАРҲАМ ДОДАН БЕХАТАР АСТ ***

    Нақши системавӣ аз API таҳриршаванда НЕСТ: ``RoleViewSet.partial_update``
    ҳангоми ``role.is_system`` ошкоро рад мекунад, ва ``create`` кодҳои
    ``ROLE_TEMPLATES``-ро мамнӯъ эълон мекунад. Пас ягона манбаи ҳақиқати
    иҷозати нақши системавӣ ҳамин ҷадвали код аст, ва ҳар сатри зиёдатӣ дар
    пойгоҳ таърих аст, на ният. Нақшҳои ФАРМОИШИИ ширкат (``company``-и
    ғайри-NULL) ба ин ҳалқа тамоман намеафтанд ва даст нахӯрда мемонанд.
    """
    perms = {p.code: p for p in Permission.objects.all()}
    all_perm_ids = {p.id for p in perms.values()}
    for code, (name, grant) in ROLE_TEMPLATES.items():
        role, _ = Role.objects.update_or_create(
            company=None,
            code=code,
            defaults={"name": name, "is_system": True, "is_custom": False, "is_active": True},
        )
        wanted = all_perm_ids if grant == "*" else {perms[c].id for c in grant if c in perms}
        existing = set(
            RolePermission.objects.filter(role=role).values_list("permission_id", flat=True)
        )
        RolePermission.objects.bulk_create(
            [RolePermission(role=role, permission_id=pid) for pid in wanted - existing]
        )
        stale = existing - wanted
        if stale:
            RolePermission.objects.filter(role=role, permission_id__in=stale).delete()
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
