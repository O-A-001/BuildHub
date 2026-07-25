from django.contrib import admin

from .models import (
    MembershipRole,
    MembershipScope,
    Permission,
    Role,
    RolePermission,
)


@admin.register(Permission)
class PermissionAdmin(admin.ModelAdmin):
    list_display = ["code", "module", "action", "risk_level"]
    list_filter = ["module", "risk_level"]
    search_fields = ["code"]


class RolePermissionInline(admin.TabularInline):
    model = RolePermission
    extra = 0
    raw_id_fields = ["permission"]


@admin.register(Role)
class RoleAdmin(admin.ModelAdmin):
    list_display = ["code", "name", "company", "is_system", "is_custom", "is_active"]
    list_filter = ["is_system", "is_custom", "is_active"]
    search_fields = ["code", "name"]
    raw_id_fields = ["company"]
    inlines = [RolePermissionInline]


@admin.register(MembershipRole)
class MembershipRoleAdmin(admin.ModelAdmin):
    list_display = ["membership", "role", "assigned_at"]
    raw_id_fields = ["membership", "role", "assigned_by"]


@admin.register(MembershipScope)
class MembershipScopeAdmin(admin.ModelAdmin):
    list_display = ["membership", "scope_type", "branch", "own_records_only"]
    list_filter = ["scope_type", "own_records_only"]
    raw_id_fields = ["membership", "branch"]
