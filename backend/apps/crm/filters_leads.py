"""Филтрҳои Lead ва Opportunity.

Дар ин ҷо танҳо он чизе ҳаст, ки ``filterset_fields``-и оддӣ ифода карда
наметавонад: диапазонҳо (буҷа, арзиш, сана) ва «кӯҳнашуда» (stale).
"""

from __future__ import annotations

from datetime import timedelta

from django.db.models import Q
from django.utils import timezone
from django_filters import rest_framework as filters

from .models import Lead, Opportunity

#: Баъди чанд рӯзи бе ҳаракат deal «кӯҳнашуда» ҳисоб мешавад (агар клиент
#: ``stale_days``-и худро нафиристад).
DEFAULT_STALE_DAYS = 14


class LeadFilter(filters.FilterSet):
    """Филтри lead барои саҳифаи рӯйхат ва қубур."""

    # Буҷа: lead-и мувофиқ он аст, ки доираи буҷааш бо доираи дархостшуда
    # мепайвандад — на он ки пурра дар дохили он бошад.
    budget_min = filters.NumberFilter(field_name="estimated_budget_max", lookup_expr="gte")
    budget_max = filters.NumberFilter(field_name="estimated_budget_min", lookup_expr="lte")

    next_follow_up_after = filters.IsoDateTimeFilter(
        field_name="next_follow_up_at", lookup_expr="gte"
    )
    next_follow_up_before = filters.IsoDateTimeFilter(
        field_name="next_follow_up_at", lookup_expr="lte"
    )
    created_after = filters.IsoDateTimeFilter(field_name="created_at", lookup_expr="gte")
    created_before = filters.IsoDateTimeFilter(field_name="created_at", lookup_expr="lte")

    class Meta:
        model = Lead
        fields = [
            "status",
            "source",
            "assigned_to",
            "team",
            "priority",
            "temperature",
            "preferred_project",
            "preferred_unit_type",
            "purchase_timeline",
            "financing_type",
            "contact",
        ]


class OpportunityFilter(filters.FilterSet):
    """Филтри deal барои қубури фурӯш."""

    value_min = filters.NumberFilter(field_name="estimated_value", lookup_expr="gte")
    value_max = filters.NumberFilter(field_name="estimated_value", lookup_expr="lte")
    expected_close_after = filters.DateFilter(field_name="expected_close_date", lookup_expr="gte")
    expected_close_before = filters.DateFilter(field_name="expected_close_date", lookup_expr="lte")
    created_after = filters.IsoDateTimeFilter(field_name="created_at", lookup_expr="gte")
    created_before = filters.IsoDateTimeFilter(field_name="created_at", lookup_expr="lte")
    stale_days = filters.NumberFilter(method="filter_noop")
    stale = filters.BooleanFilter(method="filter_stale")

    class Meta:
        model = Opportunity
        fields = [
            "stage",
            "status",
            "assigned_to",
            "sales_team",
            "primary_project",
            "primary_unit",
            "contact",
            "lead",
            "priority",
        ]

    def filter_noop(self, queryset, name, value):
        """``stale_days`` танҳо параметри ``stale`` аст, худаш филтр намекунад."""
        return queryset

    def filter_stale(self, queryset, name, value):
        """Deal-ҳое, ки аз ``stale_days`` рӯз боз дар як марҳила истодаанд.

        ``stage_entered_at``-и холӣ (deal-и кӯҳна, ки то ин майдон сохта шуда
        буд) ҳамчун КӮҲНАШУДА ҳисоб мешавад: набудани сабти ҳаракат далели
        ҳаракат нест. Deal-и хотимаёфта ҳеҷ гоҳ stale нест — он дигар ҳаракат
        карданӣ нест.
        """
        if value is None:
            return queryset
        try:
            days = int(float(self.data.get("stale_days") or DEFAULT_STALE_DAYS))
        except (TypeError, ValueError):
            days = DEFAULT_STALE_DAYS
        threshold = timezone.now() - timedelta(days=max(days, 0))
        from .services_opportunities import CLOSED_STATUSES

        is_stale = Q(stage_entered_at__lt=threshold) | Q(stage_entered_at__isnull=True)
        if value:
            return queryset.exclude(status__in=CLOSED_STATUSES).filter(is_stale)
        return queryset.exclude(is_stale)
