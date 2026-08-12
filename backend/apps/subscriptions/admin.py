from django.contrib import admin

from .models import Plan, Subscription, SubscriptionEvent
from .models_billing import (
    BillingInvoice,
    BillingInvoiceLine,
    BillingPayment,
    BillingProfile,
    BillingSequence,
    BillingWebhookEvent,
)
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


# =============================================================================
# Phase 11.8–11.9: биллинги платформа
#
# 【ЧАРО САБТИ ADMIN ИН ҶО ҲАТМИСТ, ГАРЧАНДЕ КАСЕ ОНРО ОРО НАМЕДИҲАД】
# ``apps/subscriptions/models_billing.py`` аз ``models.py`` import НАМЕШАВАД,
# бинобар ин ягона роҳи БОВАРИБАХШИ бор шудани он ҳангоми оғози app маҳз
# ҳамин файл аст (``admin.py`` худ ҳамин корро барои ``models_usage``
# мекунад). Бе ин import модел танҳо он вақт сабт мешуд, ки ягон модули
# дигар онро тасодуфан кашад — ва ҳам ``mypy`` (django-stubs реестрро
# мехонад), ҳам ``makemigrations`` ба тартиби import вобаста мешуданд.
#
# Ҳамаи ин ҷадвалҳо ҳуҷҷати МОЛИЯВианд, бинобар ин admin онҳоро танҳо
# МЕХОНАД: таҳрири дастии ҳисобнома ё пардохт аз панел ҳар инварианти
# ``services_billing``-ро дар як зеркунӣ мешикаст.
# =============================================================================
class _ReadOnlyAdmin(admin.ModelAdmin):
    """Пойгоҳи муштарак: на илова, на таҳрир, на ҳазф."""

    def has_add_permission(self, request) -> bool:
        return False

    def has_change_permission(self, request, obj=None) -> bool:
        return False

    def has_delete_permission(self, request, obj=None) -> bool:
        return False


@admin.register(BillingProfile)
class BillingProfileAdmin(admin.ModelAdmin):
    list_display = ["company", "legal_name", "billing_email", "currency"]
    raw_id_fields = ["company"]
    search_fields = ["legal_name", "billing_email", "tax_id"]


@admin.register(BillingInvoice)
class BillingInvoiceAdmin(_ReadOnlyAdmin):
    list_display = ["number", "company", "status", "total", "amount_paid", "currency", "due_date"]
    list_filter = ["status", "currency", "plan_code"]
    raw_id_fields = ["company", "subscription"]
    search_fields = ["number"]
    date_hierarchy = "created_at"


@admin.register(BillingInvoiceLine)
class BillingInvoiceLineAdmin(_ReadOnlyAdmin):
    list_display = ["invoice", "description", "quantity", "unit_price", "amount"]
    raw_id_fields = ["company", "invoice"]


@admin.register(BillingPayment)
class BillingPaymentAdmin(_ReadOnlyAdmin):
    list_display = ["external_id", "company", "provider", "status", "amount", "received_at"]
    list_filter = ["provider", "status", "currency"]
    raw_id_fields = ["company", "invoice"]
    search_fields = ["external_id", "reference"]


@admin.register(BillingWebhookEvent)
class BillingWebhookEventAdmin(_ReadOnlyAdmin):
    list_display = ["provider", "external_id", "event_type", "signature_verified", "processed_at"]
    list_filter = ["provider", "signature_verified"]
    search_fields = ["external_id"]


@admin.register(BillingSequence)
class BillingSequenceAdmin(_ReadOnlyAdmin):
    list_display = ["prefix", "year", "last_number"]
