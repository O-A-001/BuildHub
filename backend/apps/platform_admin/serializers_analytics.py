"""Serializer-ҳои аналитикаи ПЛАТФОРМА (Phase 11.32).

Ҳамон қоидаи ду файли пешин: префикси ``Platform`` ҳатмист, зеро
``drf-spectacular`` компонентро аз номи СИНФ месозад ва домени аналитикаи
ширкат (``apps/subscriptions/serializers_analytics.py``) синфҳои ба маъно
наздик дорад — бе префикс ҳарду ба як номи хэшдор мерасиданд ва гейти
``--fail-on-warn`` кор мекард.
"""

from __future__ import annotations

from rest_framework import serializers

__all__ = ["PlatformAnalyticsSerializer"]


class PlatformMonthPointSerializer(serializers.Serializer):
    """Як нуқтаи қатори моҳона. ``month`` шакли ``YYYY-MM`` дорад.

    Сатр, на сана: ин калиди ГУРӮҲбандист ва рӯзи дохили моҳ маъно надорад.
    ``DateField`` мизоҷро маҷбур мекард рӯзи сунъии ``01``-ро нодида гирад.
    """

    month = serializers.CharField(read_only=True)
    count = serializers.IntegerField(read_only=True)


class PlatformConversionSerializer(serializers.Serializer):
    """Conversion-и КОГОРТА — таъриф дар ``services_analytics.trial_conversion``.

    ``rate`` ``allow_null`` аст: когортаи ХОЛӢ ``None`` медиҳад, на ``0`` —
    «ҳанӯз ҳеҷ trial набуд» ва «ҳеҷ trial табдил наёфт» ду ҳолати гуногунанд.
    """

    cohort = serializers.IntegerField(read_only=True)
    converted = serializers.IntegerField(read_only=True)
    rate = serializers.FloatField(read_only=True, allow_null=True)
    window_months = serializers.IntegerField(read_only=True)
    window_start = serializers.DateTimeField(read_only=True)


class PlatformUsageDistributionSerializer(serializers.Serializer):
    metric = serializers.CharField(read_only=True)
    companies = serializers.IntegerField(read_only=True)
    total = serializers.IntegerField(read_only=True)
    average = serializers.FloatField(read_only=True)


class PlatformAnalyticsPlanSerializer(serializers.Serializer):
    plan_code = serializers.CharField(read_only=True, allow_blank=True)
    plan_name = serializers.CharField(read_only=True, allow_blank=True)
    count = serializers.IntegerField(read_only=True)
    mrr = serializers.DecimalField(max_digits=16, decimal_places=2, read_only=True)


class PlatformAnalyticsSerializer(serializers.Serializer):
    """``GET /api/v1/platform/analytics/`` — таърифҳо дар ``platform_analytics``."""

    window_months = serializers.IntegerField(read_only=True)
    companies_by_month = PlatformMonthPointSerializer(many=True, read_only=True)
    subscriptions_by_month = PlatformMonthPointSerializer(many=True, read_only=True)
    trial_conversion = PlatformConversionSerializer(read_only=True)
    active_subscriptions = serializers.IntegerField(read_only=True)
    mrr = serializers.DecimalField(max_digits=16, decimal_places=2, read_only=True)
    arr = serializers.DecimalField(max_digits=16, decimal_places=2, read_only=True)
    currency = serializers.CharField(read_only=True)
    churn_by_month = PlatformMonthPointSerializer(many=True, read_only=True)
    plan_distribution = PlatformAnalyticsPlanSerializer(many=True, read_only=True)
    overdue_invoices = serializers.IntegerField(read_only=True)
    usage_distribution = PlatformUsageDistributionSerializer(many=True, read_only=True)
    generated_at = serializers.DateTimeField(read_only=True)
