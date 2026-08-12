from django.contrib import admin

from .models import Plan, Subscription, SubscriptionEvent
from .models_usage import CompanyUsage, UsageSnapshot


@admin.register(Plan)
class PlanAdmin(admin.ModelAdmin):
    list_display = ["code", "name", "billing_period", "monthly_price", "is_public", "archived_at"]
    list_filter = ["billing_period", "is_public", "is_active"]
    search_fields = ["code", "name"]
    ordering = ["sort_order", "code"]
    #: Ҳазфи физикӣ дар модел манъ аст (``Plan.delete``) — амали admin низ
    #: хомӯш карда мешавад, то маъмур ба хатои ValidationError нарасад.
    actions = None

    def has_delete_permission(self, request, obj=None) -> bool:
        return False


@admin.register(Subscription)
class SubscriptionAdmin(admin.ModelAdmin):
    list_display = ["company", "plan_code", "status", "trial_ends_at", "current_period_end"]
    list_filter = ["status", "plan_code"]
    raw_id_fields = ["company", "plan"]
    readonly_fields = ["id", "created_at", "updated_at", "previous_plan_code", "changed_at"]


@admin.register(SubscriptionEvent)
class SubscriptionEventAdmin(admin.ModelAdmin):
    list_display = ["subscription", "event_type", "from_status", "to_status", "created_at"]
    list_filter = ["event_type"]
    raw_id_fields = ["company", "subscription", "actor"]
    #: Журнал append-only аст — admin онро танҳо мехонад.
    readonly_fields = [field.name for field in SubscriptionEvent._meta.fields]

    def has_add_permission(self, request) -> bool:
        return False

    def has_change_permission(self, request, obj=None) -> bool:
        return False


@admin.register(CompanyUsage)
class CompanyUsageAdmin(admin.ModelAdmin):
    list_display = ["company", "metric", "value", "computed_at"]
    list_filter = ["metric"]
    raw_id_fields = ["company"]


@admin.register(UsageSnapshot)
class UsageSnapshotAdmin(admin.ModelAdmin):
    list_display = ["company", "snapshot_date"]
    raw_id_fields = ["company"]
    date_hierarchy = "snapshot_date"
