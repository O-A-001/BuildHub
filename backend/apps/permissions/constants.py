"""Phase-1 permission registry and system role templates.

SOURCE OF TRUTH for permission codes is 02-product/permissions-matrix.md; this
module is the executable subset seeded for Phase 1. Future domain permissions
(units.*, bookings.*, ...) will be added here as those modules land — they must
NOT be seeded before the endpoints exist (implementation brief §10).
"""

from __future__ import annotations

# (code, module, action, risk_level, description)
PERMISSIONS: list[tuple[str, str, str, str, str]] = [
    ("company.view", "company", "view", "low", "Дидани маълумоти ширкат"),
    ("company.manage", "company", "manage", "high", "Идораи ширкат"),
    ("company.manage_settings", "company", "manage_settings", "high", "Танзимоти ширкат"),
    ("branch.view", "branch", "view", "low", "Дидани филиалҳо"),
    ("branch.create", "branch", "create", "medium", "Сохтани филиал"),
    ("branch.update", "branch", "update", "medium", "Таҳрири филиал"),
    ("branch.archive", "branch", "archive", "high", "Бойгонии филиал"),
    ("membership.view", "membership", "view", "low", "Дидани аъзоён"),
    ("membership.invite", "membership", "invite", "medium", "Даъвати аъзо"),
    ("membership.update", "membership", "update", "medium", "Таҳрири узвият"),
    ("membership.suspend", "membership", "suspend", "high", "Боздории узвият"),
    ("membership.revoke", "membership", "revoke", "high", "Бекоркунии узвият"),
    ("role.view", "role", "view", "low", "Дидани нақшҳо"),
    ("role.create", "role", "create", "high", "Сохтани нақш"),
    ("role.update", "role", "update", "high", "Таҳрири нақш"),
    ("role.assign", "role", "assign", "high", "Таъини нақш"),
    ("permission.view", "permission", "view", "low", "Дидани иҷозатҳо"),
    ("audit.view", "audit", "view", "high", "Дидани журнали аудит"),
    ("subscription.view", "subscription", "view", "low", "Дидани обуна"),
    ("subscription.manage", "subscription", "manage", "high", "Идораи обуна"),
    ("file.upload", "file", "upload", "medium", "Боркунии файл"),
    ("file.view", "file", "view", "low", "Дидани файл"),
    ("file.delete", "file", "delete", "medium", "Ҳазфи файл"),
    ("notification.view", "notification", "view", "low", "Дидани огоҳиномаҳо"),
    (
        "notification.manage_preferences",
        "notification",
        "manage_preferences",
        "low",
        "Идораи танзимоти огоҳинома",
    ),
    # --- Property inventory (Phase 2) ---
    ("project.view", "project", "view", "low", "Дидани лоиҳаҳо"),
    ("project.create", "project", "create", "medium", "Сохтани лоиҳа"),
    ("project.update", "project", "update", "medium", "Таҳрири лоиҳа"),
    ("project.archive", "project", "archive", "high", "Бойгонии лоиҳа"),
    ("project.restore", "project", "restore", "high", "Барқарори лоиҳа"),
    ("building.view", "building", "view", "low", "Дидани биноҳо"),
    ("building.create", "building", "create", "medium", "Сохтани бино"),
    ("building.update", "building", "update", "medium", "Таҳрири бино"),
    ("building.archive", "building", "archive", "high", "Бойгонии бино"),
    ("building.restore", "building", "restore", "high", "Барқарори бино"),
    ("block.view", "block", "view", "low", "Дидани блокҳо"),
    ("block.manage", "block", "manage", "medium", "Идораи блокҳо"),
    ("entrance.view", "entrance", "view", "low", "Дидани даромадгоҳҳо"),
    ("entrance.manage", "entrance", "manage", "medium", "Идораи даромадгоҳҳо"),
    ("floor.view", "floor", "view", "low", "Дидани ошёнаҳо"),
    ("floor.manage", "floor", "manage", "medium", "Идораи ошёнаҳо"),
    ("unit.view", "unit", "view", "low", "Дидани объектҳо"),
    ("unit.create", "unit", "create", "medium", "Сохтани объект"),
    ("unit.update", "unit", "update", "medium", "Таҳрири объект"),
    ("unit.archive", "unit", "archive", "high", "Бойгонии объект"),
    ("unit.restore", "unit", "restore", "high", "Барқарори объект"),
    ("unit.change_status", "unit", "change_status", "high", "Тағйири ҳолати объект"),
    ("unit.change_price", "unit", "change_price", "high", "Тағйири нархи объект"),
    ("unit.lock_price", "unit", "lock_price", "high", "Гузоштани қулфи нархи объект"),
    ("unit.bulk_create", "unit", "bulk_create", "high", "Сохтани оммавии объектҳо"),
    ("unit.bulk_update", "unit", "bulk_update", "high", "Навсозии оммавии объектҳо"),
    ("unit.export", "unit", "export", "medium", "Содироти объектҳо"),
    ("unit.reverse_sale", "unit", "reverse_sale", "high", "Бекор кардани фурӯш"),
    ("unit_feature.view", "unit_feature", "view", "low", "Дидани хусусиятҳо"),
    ("unit_feature.manage", "unit_feature", "manage", "medium", "Идораи хусусиятҳо"),
    ("project_media.view", "project_media", "view", "low", "Дидани медиаи лоиҳа"),
    ("project_media.upload", "project_media", "upload", "medium", "Боркунии медиаи лоиҳа"),
    ("project_media.delete", "project_media", "delete", "medium", "Ҳазфи медиаи лоиҳа"),
    ("project_document.view", "project_document", "view", "low", "Дидани ҳуҷҷати лоиҳа"),
    ("project_document.upload", "project_document", "upload", "medium", "Боркунии ҳуҷҷати лоиҳа"),
    ("project_document.delete", "project_document", "delete", "medium", "Ҳазфи ҳуҷҷати лоиҳа"),
    (
        "project_document.view_confidential",
        "project_document",
        "view_confidential",
        "high",
        "Дидани ҳуҷҷати махфии лоиҳа",
    ),
    ("unit_status_history.view", "unit_status_history", "view", "low", "Таърихи ҳолат"),
    ("unit_price_history.view", "unit_price_history", "view", "medium", "Таърихи нарх"),
    ("unit_media.view", "unit_media", "view", "low", "Дидани медиа"),
    ("unit_media.upload", "unit_media", "upload", "medium", "Боркунии медиа"),
    ("unit_media.delete", "unit_media", "delete", "medium", "Ҳазфи медиа"),
    ("unit_document.view", "unit_document", "view", "low", "Дидани ҳуҷҷат"),
    ("unit_document.upload", "unit_document", "upload", "medium", "Боркунии ҳуҷҷат"),
    ("unit_document.delete", "unit_document", "delete", "medium", "Ҳазфи ҳуҷҷат"),
    (
        "unit_document.view_confidential",
        "unit_document",
        "view_confidential",
        "high",
        "Дидани ҳуҷҷати махфӣ",
    ),
    ("unit_import.view", "unit_import", "view", "low", "Дидани воридот"),
    ("unit_import.create", "unit_import", "create", "medium", "Сохтани воридот"),
    ("unit_import.confirm", "unit_import", "confirm", "high", "Тасдиқи воридот"),
    ("unit_import.cancel", "unit_import", "cancel", "medium", "Бекоркунии воридот"),
    ("inventory_stats.view", "inventory_stats", "view", "low", "Дидани омори инвентар"),
]

ALL_CODES = [p[0] for p in PERMISSIONS]

# --- Phase 2 inventory permission groups ---
_INVENTORY_VIEW = [
    "project.view",
    "building.view",
    "block.view",
    "entrance.view",
    "floor.view",
    "unit.view",
    "unit_status_history.view",
    "unit_media.view",
    "unit_document.view",
    "unit_feature.view",
    "project_media.view",
    "project_document.view",
    "inventory_stats.view",
]
_INVENTORY_STRUCTURE = [
    *_INVENTORY_VIEW,
    "project.create",
    "project.update",
    "building.create",
    "building.update",
    "block.manage",
    "entrance.manage",
    "floor.manage",
    "unit.create",
    "unit.update",
    "unit_media.upload",
    "unit_document.upload",
    "unit_feature.manage",
    "project_media.upload",
    "project_document.upload",
]
_INVENTORY_SALES = [*_INVENTORY_VIEW, "unit.change_status", "unit_price_history.view"]
_INVENTORY_FINANCE = [
    *_INVENTORY_VIEW,
    "unit.change_price",
    "unit.lock_price",
    "unit_price_history.view",
    "unit.bulk_update",
]
_INVENTORY_FULL = list(
    dict.fromkeys(
        [
            *_INVENTORY_STRUCTURE,
            "project.archive",
            "project.restore",
            "building.archive",
            "building.restore",
            "unit.archive",
            "unit.restore",
            "unit.change_status",
            "unit.change_price",
            "unit.lock_price",
            "unit.bulk_create",
            "unit.bulk_update",
            "unit.export",
            "unit_price_history.view",
            "unit_media.delete",
            "unit_document.delete",
            "unit_document.view_confidential",
            "unit_import.view",
            "unit_import.create",
            "unit_import.confirm",
            "unit_import.cancel",
            "unit.reverse_sale",
            "project_media.delete",
            "project_document.delete",
            "project_document.view_confidential",
        ]
    )
)

# Owner is granted ALL permissions (also short-circuited in authz).
_MANAGER = [
    "company.view",
    "company.manage",
    "company.manage_settings",
    "branch.view",
    "branch.create",
    "branch.update",
    "branch.archive",
    "membership.view",
    "membership.invite",
    "membership.update",
    "membership.suspend",
    "membership.revoke",
    "role.view",
    "role.assign",
    "permission.view",
    "audit.view",
    "subscription.view",
    "file.upload",
    "file.view",
    "file.delete",
    "notification.view",
    "notification.manage_preferences",
]
_BRANCH_MANAGER = [
    "company.view",
    "branch.view",
    "branch.update",
    "membership.view",
    "membership.invite",
    "membership.update",
    "role.view",
    "file.upload",
    "file.view",
    "notification.view",
    "notification.manage_preferences",
]
_SALES = [
    "company.view",
    "branch.view",
    "membership.view",
    "file.upload",
    "file.view",
    "notification.view",
    "notification.manage_preferences",
]
_ACCOUNTING = [
    "company.view",
    "branch.view",
    "subscription.view",
    "audit.view",
    "file.view",
    "notification.view",
    "notification.manage_preferences",
]
_EMPLOYEE = [
    "company.view",
    "file.view",
    "notification.view",
    "notification.manage_preferences",
]
_CONTRACTOR = ["company.view", "file.view", "notification.view"]


def _merge(*groups: list[str]) -> list[str]:
    out: list[str] = []
    for group in groups:
        out.extend(group)
    return list(dict.fromkeys(out))


# Extend Phase-1 roles with Phase-2 inventory permissions.
_MANAGER = _merge(_MANAGER, _INVENTORY_FULL)
_BRANCH_MANAGER = _merge(_BRANCH_MANAGER, _INVENTORY_STRUCTURE)
_SALES = _merge(_SALES, _INVENTORY_SALES)
_ACCOUNTING = _merge(_ACCOUNTING, _INVENTORY_FINANCE)
_EMPLOYEE = _merge(_EMPLOYEE, _INVENTORY_VIEW)
_CONTRACTOR = _merge(_CONTRACTOR, ["project.view", "building.view", "unit.view"])

# role_code -> (display name, [permission codes] | "*" for all)
ROLE_TEMPLATES: dict[str, tuple[str, str | list[str]]] = {
    "owner": ("Owner", "*"),
    "director": ("Director", _MANAGER),
    "branch_manager": ("Branch Manager", _BRANCH_MANAGER),
    "sales_director": ("Sales Director", _MANAGER),
    "sales_manager": ("Sales Manager", _SALES),
    "project_manager": ("Project Manager", _BRANCH_MANAGER),
    "engineer": ("Engineer", _EMPLOYEE),
    "foreman": ("Foreman", _EMPLOYEE),
    "accountant": ("Accountant", _ACCOUNTING),
    "cashier": ("Cashier", _ACCOUNTING),
    "procurement_manager": ("Procurement Manager", _SALES),
    "warehouse_manager": ("Warehouse Manager", _SALES),
    "hr_manager": ("HR Manager", _BRANCH_MANAGER),
    "document_controller": ("Document Controller", _SALES),
    "support_manager": ("Support Manager", _SALES),
    "employee": ("Employee", _EMPLOYEE),
    "contractor": ("Contractor", _CONTRACTOR),
}

OWNER_ROLE_CODE = "owner"
#: Baseline role every invitee may receive (the accept-time fallback). Granting
#: it confers no privilege the inviter lacks, so ``membership.invite`` alone is
#: allowed to pre-assign it — anything above this needs ``role.assign``.
DEFAULT_MEMBER_ROLE_CODE = "employee"
