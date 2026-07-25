from django.contrib import admin

from .models import Plan, Subscription


@admin.register(Plan)
class PlanAdmin(admin.ModelAdmin):
    list_display = ["code", "name", "is_active"]
    search_fields = ["code", "name"]


@admin.register(Subscription)
class SubscriptionAdmin(admin.ModelAdmin):
    list_display = ["company", "plan_code", "status", "trial_ends_at", "ends_at"]
    list_filter = ["status", "plan_code"]
    raw_id_fields = ["company", "plan"]
    readonly_fields = ["id", "created_at", "updated_at"]
