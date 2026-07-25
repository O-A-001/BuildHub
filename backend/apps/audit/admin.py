from django.contrib import admin

from .models import AuditEvent


@admin.register(AuditEvent)
class AuditEventAdmin(admin.ModelAdmin):
    """Read-only: audit events are append-only and must never be edited/deleted."""

    list_display = ["occurred_at", "action", "company", "actor", "severity", "entity_type"]
    list_filter = ["severity", "action", "source"]
    search_fields = ["action", "entity_id", "request_id", "actor__email"]
    date_hierarchy = "occurred_at"
    readonly_fields = [f.name for f in AuditEvent._meta.fields]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
