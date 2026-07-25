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
]

ALL_CODES = [p[0] for p in PERMISSIONS]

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

# role_code -> (display name, [permission codes] | "*" for all)
ROLE_TEMPLATES: dict[str, tuple[str, object]] = {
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
