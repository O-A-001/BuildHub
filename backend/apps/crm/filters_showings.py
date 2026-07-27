"""Филтри ``PropertyShowing``.

Дар ин ҷо танҳо он чизе ҳаст, ки ``filterset_fields``-и оддӣ ифода карда
наметавонад: гузариш ба лоиҳа тавассути объект (``unit__project``), диапазони
ҷадвал ва «намоишҳои пешистода» (``upcoming``). Боқимонда — филтрҳои мустақими
майдонҳо.
"""

from __future__ import annotations

from django.db.models import Q
from django.utils import timezone
from django_filters import rest_framework as filters

from .models import PropertyShowing
from .services_showings import ACTIVE_STATUSES


class ShowingFilter(filters.FilterSet):
    """Филтри намоиш барои тақвими агент ва рӯйхати умумӣ."""

    # Лоиҳа дар худи ``PropertyShowing`` нест — он аз объект гирифта мешавад.
    # Ҳамин филтр ба саволи амалии «дар кадом лоиҳа чанд намоиш ҳаст» ҷавоб
    # медиҳад, бе он ки лоиҳа дар CRM дубора нигоҳ дошта шавад.
    project = filters.UUIDFilter(field_name="unit__project_id")

    scheduled_after = filters.IsoDateTimeFilter(field_name="scheduled_start", lookup_expr="gte")
    scheduled_before = filters.IsoDateTimeFilter(field_name="scheduled_start", lookup_expr="lte")
    created_after = filters.IsoDateTimeFilter(field_name="created_at", lookup_expr="gte")
    created_before = filters.IsoDateTimeFilter(field_name="created_at", lookup_expr="lte")
    upcoming = filters.BooleanFilter(method="filter_upcoming")

    class Meta:
        model = PropertyShowing
        fields = [
            "status",
            "assigned_agent",
            "contact",
            "lead",
            "opportunity",
            "unit",
        ]

    def filter_upcoming(self, queryset, name, value):
        """Намоишҳои пешистода — ҲИСОБ мешавад, на аз майдон.

        Шарт: ҳолати ЗИНДА (``scheduled``/``confirmed``/``rescheduled``) ВА
        ``scheduled_start >= now``. Рӯйхати ҳолатҳо аз ҳамон як манбаъ
        (``services_showings.ACTIVE_STATUSES``) гирифта мешавад — ду нусхаи
        қоида ҳатман аз ҳам мемонанд.

        Майдони boolean дар база нигоҳ дошта НАМЕШАВАД: «пешистода» функсияи
        вақти ҷорӣ аст ва дар лаҳзаи гузаштани соат дурӯғ мешуд — барои рост
        нигоҳ доштанаш job-и даврӣ бояд ҳар сатрро UPDATE мекард.
        """
        if value is None:
            return queryset
        condition = Q(status__in=ACTIVE_STATUSES, scheduled_start__gte=timezone.now())
        return queryset.filter(condition) if value else queryset.exclude(condition)
