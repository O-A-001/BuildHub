"""Serializer-ҳои биллинги ПЛАТФОРМА (Phase 11.19).

*** ЧАРО ПРЕФИКСИ ``Platform`` ***

``BillingInvoiceSerializer``/``BillingPaymentSerializer`` аллакай банданд
(``apps/subscriptions/serializers_billing.py`` — ҳамон ҳуҷҷат аз назари
МУШТАРӢ). Ин ҷо ҷавоби ОПЕРАТОР аст ва он майдонҳои дигар дорад: ном ва ID-и
ширкат, ҳиссаи MRR, ``external_id``-и provider. Як синфи муштарак ду
сарҳадро ба ҳам мечаспонд — ва рӯзе ``company_name`` ба ҷавоби муштарӣ
мебаромад, яъне номи ширкати бегона аз API-и tenant-ӣ дида мешуд.

``drf-spectacular`` низ ҳамин ҷудоиро талаб мекунад: ду синфи ҳамном
компоненти хэшдор месозанд ва гейти ``--fail-on-warn`` онро мегирад.

*** ЧАРО ``Serializer``, НА ``ModelSerializer`` ***

Сатрҳо аз ``services_platform_billing`` ҳамчун ``dict`` меоянд (онҳо аз чанд
ҷадвал ҷамъ мешаванд ва майдони ҳисобшуда доранд). ``ModelSerializer`` ин ҷо
танҳо васвасаи ``fields = "__all__"`` меовард — яъне ҳар майдони нави модел
худ ба худ ба сарҳади платформа мебаромад.
"""

from __future__ import annotations

from rest_framework import serializers

__all__ = [
    "PlatformBillingSummarySerializer",
    "PlatformInvoiceRowSerializer",
    "PlatformPaymentRowSerializer",
    "PlatformSubscriptionRowSerializer",
]


def _money_field(**kwargs) -> serializers.DecimalField:
    """Ҳамон қарордоди ``apps/common/utils/money.py`` — ҳеҷ ҷо ``FloatField``."""
    return serializers.DecimalField(max_digits=16, decimal_places=2, read_only=True, **kwargs)


class PlatformSubscriptionRowSerializer(serializers.Serializer):
    """Сатри рӯйхати обунаҳо. ``mrr`` ҳиссаи ҲАМИН обуна аст, на ҷамъи умумӣ."""

    id = serializers.UUIDField(read_only=True)
    company_id = serializers.UUIDField(read_only=True)
    company_name = serializers.CharField(read_only=True, allow_blank=True)
    company_slug = serializers.CharField(read_only=True, allow_blank=True)
    plan_code = serializers.CharField(read_only=True, allow_blank=True)
    plan_name = serializers.CharField(read_only=True, allow_blank=True)
    billing_period = serializers.CharField(read_only=True, allow_blank=True)
    status = serializers.CharField(read_only=True)
    is_trial = serializers.BooleanField(read_only=True)
    trial_ends_at = serializers.DateTimeField(read_only=True, allow_null=True)
    current_period_end = serializers.DateTimeField(read_only=True, allow_null=True)
    cancel_at_period_end = serializers.BooleanField(read_only=True)
    grace_until = serializers.DateTimeField(read_only=True, allow_null=True)
    mrr = _money_field()
    created_at = serializers.DateTimeField(read_only=True)


class PlatformInvoiceRowSerializer(serializers.Serializer):
    """Сатри рӯйхати ҳисобномаҳои ПЛАТФОРМА (BuildHub → ширкат)."""

    id = serializers.UUIDField(read_only=True)
    number = serializers.CharField(read_only=True)
    company_id = serializers.UUIDField(read_only=True)
    company_name = serializers.CharField(read_only=True, allow_blank=True)
    plan_code = serializers.CharField(read_only=True, allow_blank=True)
    period_start = serializers.DateTimeField(read_only=True)
    period_end = serializers.DateTimeField(read_only=True)
    subtotal = _money_field()
    discount = _money_field()
    tax = _money_field()
    total = _money_field()
    amount_paid = _money_field()
    #: ``property``-и модел (``total − amount_paid``) — сутун НЕСТ ва ҳеҷ гоҳ
    #: набояд бошад (ниг. ``models_billing``).
    amount_due = _money_field()
    currency = serializers.CharField(read_only=True)
    status = serializers.CharField(read_only=True)
    issued_at = serializers.DateTimeField(read_only=True, allow_null=True)
    due_date = serializers.DateField(read_only=True, allow_null=True)
    paid_at = serializers.DateTimeField(read_only=True, allow_null=True)
    created_at = serializers.DateTimeField(read_only=True)


class PlatformPaymentRowSerializer(serializers.Serializer):
    """Сатри рӯйхати пардохтҳо.

    ``external_id`` ин ҷо ҲАСТ (дар ҷавоби муштарӣ низ ҳаст) — он барои
    муқоиса бо дафтари provider ва барои таҳқиқи replay лозим аст.
    """

    id = serializers.UUIDField(read_only=True)
    company_id = serializers.UUIDField(read_only=True)
    company_name = serializers.CharField(read_only=True, allow_blank=True)
    invoice_id = serializers.UUIDField(read_only=True, allow_null=True)
    invoice_number = serializers.CharField(read_only=True, allow_blank=True)
    provider = serializers.CharField(read_only=True)
    external_id = serializers.CharField(read_only=True)
    amount = _money_field()
    currency = serializers.CharField(read_only=True)
    status = serializers.CharField(read_only=True)
    received_at = serializers.DateTimeField(read_only=True, allow_null=True)
    reference = serializers.CharField(read_only=True, allow_blank=True)
    failure_reason = serializers.CharField(read_only=True, allow_blank=True)
    created_at = serializers.DateTimeField(read_only=True)


class PlatformMoneyBucketSerializer(serializers.Serializer):
    """``{count, amount}`` — шакли ЯГОНАИ ҳар «сатили пулӣ»-и ҷамъбаст."""

    count = serializers.IntegerField(read_only=True)
    amount = _money_field()


class PlatformPlanDistributionSerializer(serializers.Serializer):
    plan_code = serializers.CharField(read_only=True, allow_blank=True)
    plan_name = serializers.CharField(read_only=True, allow_blank=True)
    count = serializers.IntegerField(read_only=True)
    mrr = _money_field()


class PlatformBillingSummarySerializer(serializers.Serializer):
    """Ҷамъбасти §21. Таърифи ҲАР майдон дар ``billing_summary``-и сервис аст."""

    mrr = _money_field()
    arr = _money_field()
    currency = serializers.CharField(read_only=True)
    active_subscriptions = serializers.IntegerField(read_only=True)
    trials_ending = serializers.IntegerField(read_only=True)
    trials_ending_window_days = serializers.IntegerField(read_only=True)
    overdue_invoices = PlatformMoneyBucketSerializer(read_only=True)
    paid_this_month = PlatformMoneyBucketSerializer(read_only=True)
    churn_count = serializers.IntegerField(read_only=True)
    plan_distribution = PlatformPlanDistributionSerializer(many=True, read_only=True)
    period_start = serializers.DateTimeField(read_only=True)
    period_end = serializers.DateTimeField(read_only=True)
    generated_at = serializers.DateTimeField(read_only=True)
