"""Филтри ``UnitInterest``.

Дар ин ҷо танҳо он чизе ҳаст, ки ``filterset_fields``-и оддӣ ифода карда
наметавонад: гузариш ба лоиҳа тавассути объект (``unit__project``) ва диапазони
``created_at``. Боқимонда — филтрҳои мустақими майдонҳо.
"""

from __future__ import annotations

from django_filters import rest_framework as filters

from .models import UnitInterest


class UnitInterestFilter(filters.FilterSet):
    """Филтри таваҷҷуҳ барои саҳифаи deal ва рӯйхати умумӣ."""

    # Лоиҳа дар худи ``UnitInterest`` нест — он аз объект гирифта мешавад.
    # Ҳамин филтр ба саволи амалии «муштариён ба кадом лоиҳа таваҷҷуҳ доранд»
    # ҷавоб медиҳад, бе он ки лоиҳа дар CRM дубора нигоҳ дошта шавад.
    project = filters.UUIDFilter(field_name="unit__project_id")

    created_after = filters.IsoDateTimeFilter(field_name="created_at", lookup_expr="gte")
    created_before = filters.IsoDateTimeFilter(field_name="created_at", lookup_expr="lte")

    class Meta:
        model = UnitInterest
        fields = [
            "opportunity",
            "lead",
            "contact",
            "unit",
            "interest_level",
            "is_primary",
            "is_active",
        ]
