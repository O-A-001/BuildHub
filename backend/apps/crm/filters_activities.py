"""Филтрҳои ``CRMActivity`` ва ``CRMNote``.

Дар ин ҷо танҳо он чизе ҳаст, ки ``filterset_fields``-и оддӣ ифода карда
наметавонад: диапазони ҷадвал ва «мӯҳлат гузашт» (``overdue``). Боқимонда —
филтрҳои мустақими майдонҳо.
"""

from __future__ import annotations

from django.db.models import Q
from django.utils import timezone
from django_filters import rest_framework as filters

from .models import CRMActivity, CRMNote
from .services_activities import OPEN_STATUSES


class ActivityFilter(filters.FilterSet):
    """Филтри фаъолият барои тақвим ва рӯйхати вазифаҳо."""

    scheduled_after = filters.IsoDateTimeFilter(field_name="scheduled_start", lookup_expr="gte")
    scheduled_before = filters.IsoDateTimeFilter(field_name="scheduled_start", lookup_expr="lte")
    created_after = filters.IsoDateTimeFilter(field_name="created_at", lookup_expr="gte")
    created_before = filters.IsoDateTimeFilter(field_name="created_at", lookup_expr="lte")
    overdue = filters.BooleanFilter(method="filter_overdue")

    class Meta:
        model = CRMActivity
        fields = [
            "activity_type",
            "status",
            "assigned_to",
            "contact",
            "lead",
            "opportunity",
            "priority",
            "is_private",
        ]

    def filter_overdue(self, queryset, name, value):
        """Фаъолиятҳое, ки мӯҳлаташон гузашт — ҲИСОБ мешавад, на аз майдон.

        Шарт маҳз ҳамонест, ки ``services_activities.is_overdue`` дар Python
        месанҷад: ҳолати КУШОДА ВА ``scheduled_end < now``. Ду нусхаи қоида хатар
        доранд, бинобар ин рӯйхати ҳолатҳо аз ҳамон як манбаъ
        (``OPEN_STATUSES``) гирифта мешавад ва мутобиқати онҳо бо тест баста аст.

        ``scheduled_end IS NULL`` ҳеҷ гоҳ overdue нест: фаъолияти бе мӯҳлат
        мӯҳлати гузашта надорад — бинобар ин он дар ``overdue=false`` мемонад.
        """
        if value is None:
            return queryset
        condition = Q(status__in=OPEN_STATUSES, scheduled_end__lt=timezone.now())
        return queryset.filter(condition) if value else queryset.exclude(condition)


class NoteFilter(filters.FilterSet):
    """Филтри ёддошт.

    ``is_current`` филтри оддист, вале маҳз ӯ дар амал муҳимтарин аст: рӯйхати
    пешфарзи UI бояд танҳо ревизияҳои ҷориро нишон диҳад, вагарна ҳар таҳрир
    сатри такрориро дар экран мемонд.
    """

    created_after = filters.IsoDateTimeFilter(field_name="created_at", lookup_expr="gte")
    created_before = filters.IsoDateTimeFilter(field_name="created_at", lookup_expr="lte")

    class Meta:
        model = CRMNote
        fields = [
            "contact",
            "lead",
            "opportunity",
            "is_private",
            "is_current",
            "supersedes",
            "created_by",
        ]
