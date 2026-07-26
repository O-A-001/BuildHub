"""RBAC + scope models.

- ``Permission``     — global registry of ``module.action`` codes.
- ``Role``           — system template (company=NULL) or company-custom role.
- ``RolePermission`` — allow-grants (no deny rules in Phase 1).
- ``MembershipRole`` — assigns a role to a membership.
- ``MembershipScope``— company / branch / own-record scope (project = extension).
"""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.common.models import TimeStampedModel, UUIDModel


class Permission(UUIDModel, TimeStampedModel):
    class Risk(models.TextChoices):
        LOW = "low", "Low"
        MEDIUM = "medium", "Medium"
        HIGH = "high", "High"
        CRITICAL = "critical", "Critical"

    code = models.SlugField(max_length=100, unique=True)  # e.g. "branch.update"
    module = models.CharField(max_length=50)
    action = models.CharField(max_length=50)
    description = models.CharField(max_length=255, blank=True, default="")
    risk_level = models.CharField(max_length=10, choices=Risk.choices, default=Risk.LOW)

    class Meta:
        db_table = "permissions_permission"
        ordering = ["code"]

    def __str__(self) -> str:
        return self.code


class Role(UUIDModel, TimeStampedModel):
    # company = NULL  -> system template shared by all tenants.
    company = models.ForeignKey(
        "companies.Company", null=True, blank=True, on_delete=models.CASCADE, related_name="roles"
    )
    code = models.SlugField(max_length=50)
    name = models.CharField(max_length=100)
    description = models.CharField(max_length=255, blank=True, default="")
    is_system = models.BooleanField(default=False)
    is_custom = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    permissions: models.ManyToManyField[Permission, RolePermission] = models.ManyToManyField(
        Permission, through="RolePermission", related_name="roles"
    )

    class Meta:
        db_table = "permissions_role"
        constraints = [
            models.UniqueConstraint(
                fields=["code"],
                condition=models.Q(company__isnull=True),
                name="uq_role_system_code",
            ),
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(company__isnull=False),
                name="uq_role_company_code",
            ),
        ]

    def __str__(self) -> str:
        scope = "system" if self.company_id is None else str(self.company_id)
        return f"{self.code}@{scope}"


class RolePermission(UUIDModel, TimeStampedModel):
    role = models.ForeignKey(Role, on_delete=models.CASCADE, related_name="role_permissions")
    permission = models.ForeignKey(Permission, on_delete=models.CASCADE, related_name="+")

    class Meta:
        db_table = "permissions_role_permission"
        constraints = [
            models.UniqueConstraint(fields=["role", "permission"], name="uq_role_permission")
        ]


class MembershipRole(UUIDModel, TimeStampedModel):
    membership = models.ForeignKey(
        "memberships.Membership", on_delete=models.CASCADE, related_name="membership_roles"
    )
    role = models.ForeignKey(Role, on_delete=models.CASCADE, related_name="assignments")
    assigned_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    assigned_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "permissions_membership_role"
        constraints = [
            models.UniqueConstraint(fields=["membership", "role"], name="uq_membership_role")
        ]


class MembershipScope(UUIDModel, TimeStampedModel):
    class ScopeType(models.TextChoices):
        COMPANY = "company", "Company-wide"
        BRANCH = "branch", "Branch"
        PROJECT = "project", "Project (extension point)"
        OWN = "own", "Own records only"

    membership = models.ForeignKey(
        "memberships.Membership", on_delete=models.CASCADE, related_name="scopes"
    )
    scope_type = models.CharField(max_length=20, choices=ScopeType.choices)
    branch = models.ForeignKey(
        "companies.Branch", null=True, blank=True, on_delete=models.CASCADE, related_name="+"
    )
    # Generic (non-GenericForeignKey) extension point for future resources
    # (e.g. project). Kept as plain fields to avoid an unsafe contenttypes FK.
    resource_type = models.CharField(max_length=50, blank=True, default="")
    resource_id = models.CharField(max_length=64, blank=True, default="")
    own_records_only = models.BooleanField(default=False)

    class Meta:
        db_table = "permissions_membership_scope"

    def __str__(self) -> str:
        return f"{self.membership_id}:{self.scope_type}"
