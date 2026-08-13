"""Serializer-ҳои аналитикаи ШИРКАТ (Phase 11.32).

Префикси ``Saas`` ҳамон қоидаи ``serializers_billing`` аст: дар система
аллакай даҳҳо ``…SummarySerializer`` ҳаст (finance, executive, portal) ва
``drf-spectacular`` номи компонентро аз номи СИНФ мегирад. Бе префикс гейти
``--fail-on-warn`` бархӯрдро мегирифт ва номи компоненти оммавӣ хэшдор мешуд.
"""

from __future__ import annotations

from rest_framework import serializers

__all__ = [
    "SaasBillingSummarySerializer",
    "SaasUsageHistorySerializer",
]


class SaasUsagePointSerializer(serializers.Serializer):
    """Як нуқтаи қатор. ``date`` сана аст, на вақт — snapshot рӯзона аст."""

    date = serializers.DateField(read_only=True)
    value = serializers.IntegerField(read_only=True)


class SaasUsageHistorySerializer(serializers.Serializer):
    """``GET /api/v1/usage/history/`` — таъриф дар ``services_analytics``.

    ``limit`` ``allow_null`` аст: ``None`` = БЕМАҲДУДИЯТ (ниг.
    ``services_entitlements.get_limit``); ``0`` маънои «тамоман манъ»-ро
    дорад ва ин ду ҳеҷ гоҳ омехта намешаванд.

    ``source`` ҲАМЕША дар ҷавоб аст: мизоҷ бояд донад, ки рақам таърихӣ
    (``usage_snapshot``) аст ва бо рақами лаҳзавии ``GET /usage/`` метавонад
    як рӯз фарқ кунад.
    """

    metric = serializers.CharField(read_only=True)
    unit = serializers.CharField(read_only=True)
    window = serializers.CharField(read_only=True)
    points = SaasUsagePointSerializer(many=True, read_only=True)
    limit = serializers.IntegerField(read_only=True, allow_null=True)
    # ``source`` номи майдони қарордоди мост, вале дар DRF он атрибути
    # ХИЗМАТӢ-и ``Field`` низ ҳаст. Метакласи DRF майдонҳои эълоншударо аз
    # синф ``pop`` мекунад, бинобар ин ``Field.source``-и базавӣ пӯшонида
    # НАМЕШАВАД — ҳамон ҳолати ``PlatformAuditEventSerializer.source``.
    source = serializers.CharField(read_only=True)  # type: ignore[assignment]


class SaasBillingSubscriptionSerializer(serializers.Serializer):
    """Танҳо он майдонҳои обуна, ки ба ПУЛ дахл доранд."""

    plan_code = serializers.CharField(read_only=True, allow_blank=True)
    plan_name = serializers.CharField(read_only=True, allow_blank=True)
    status = serializers.CharField(read_only=True, allow_blank=True)
    is_active = serializers.BooleanField(read_only=True)
    current_period_end = serializers.DateTimeField(read_only=True, allow_null=True)
    cancel_at_period_end = serializers.BooleanField(read_only=True)
    trial_ends_at = serializers.DateTimeField(read_only=True, allow_null=True)


class SaasBillingTotalsSerializer(serializers.Serializer):
    """Се ҷамъи ҶУДО — таърифи ҳар кадом дар ``billing_summary``."""

    invoiced = serializers.DecimalField(max_digits=16, decimal_places=2, read_only=True)
    paid = serializers.DecimalField(max_digits=16, decimal_places=2, read_only=True)
    outstanding = serializers.DecimalField(max_digits=16, decimal_places=2, read_only=True)


class SaasBillingBucketSerializer(serializers.Serializer):
    count = serializers.IntegerField(read_only=True)
    amount = serializers.DecimalField(max_digits=16, decimal_places=2, read_only=True)


class SaasBillingInvoiceRowSerializer(serializers.Serializer):
    """Сатри кӯтоҳи ҳисобнома барои ҷамъбаст (рӯйхати пурра — viewset-и худ)."""

    id = serializers.UUIDField(read_only=True)
    number = serializers.CharField(read_only=True)
    plan_code = serializers.CharField(read_only=True, allow_blank=True)
    period_start = serializers.DateTimeField(read_only=True)
    period_end = serializers.DateTimeField(read_only=True)
    total = serializers.DecimalField(max_digits=16, decimal_places=2, read_only=True)
    amount_paid = serializers.DecimalField(max_digits=16, decimal_places=2, read_only=True)
    amount_due = serializers.DecimalField(max_digits=16, decimal_places=2, read_only=True)
    currency = serializers.CharField(read_only=True)
    status = serializers.CharField(read_only=True)
    issued_at = serializers.DateTimeField(read_only=True, allow_null=True)
    due_date = serializers.DateField(read_only=True, allow_null=True)
    paid_at = serializers.DateTimeField(read_only=True, allow_null=True)


class SaasBillingSummarySerializer(serializers.Serializer):
    """``GET /api/v1/billing/summary/`` — ҳолати ҷорӣ + таърих + ҷамъҳо."""

    currency = serializers.CharField(read_only=True)
    subscription = SaasBillingSubscriptionSerializer(read_only=True)
    totals = SaasBillingTotalsSerializer(read_only=True)
    open_invoices = SaasBillingBucketSerializer(read_only=True)
    overdue_invoices = SaasBillingBucketSerializer(read_only=True)
    last_payment_at = serializers.DateTimeField(read_only=True, allow_null=True)
    invoices = SaasBillingInvoiceRowSerializer(many=True, read_only=True)
    generated_at = serializers.DateTimeField(read_only=True)
