"""Филтрҳои соҳавии inventory.

Ин ҷо танҳо филтрҳое ҳастанд, ки `filterset_fields`-и оддӣ ифода карда
наметавонад: диапазони масоҳат ва нарх, санаи дастрасӣ ва ҳолати мӯҳлати бронь.
"""

from __future__ import annotations

from django.db.models import Q
from django.utils import timezone
from django_filters import rest_framework as filters

from .models import Unit


class UnitFilter(filters.FilterSet):
    """Филтри объектҳо барои саҳифаи рӯйхат ва chessboard."""

    min_area = filters.NumberFilter(field_name="total_area", lookup_expr="gte")
    max_area = filters.NumberFilter(field_name="total_area", lookup_expr="lte")
    # Нарх аз рӯи `final_price` филтр мешавад — маҳз ҳамин рақамро харидор
    # мебинад. Объектҳои бе нархи ниҳоӣ ба диапазон намеафтанд.
    min_price = filters.NumberFilter(field_name="final_price", lookup_expr="gte")
    max_price = filters.NumberFilter(field_name="final_price", lookup_expr="lte")
    availability_date_before = filters.DateFilter(field_name="availability_date", lookup_expr="lte")
    availability_date_after = filters.DateFilter(field_name="availability_date", lookup_expr="gte")
    reservation_expired = filters.BooleanFilter(method="filter_reservation_expired")

    class Meta:
        model = Unit
        fields = [
            "project",
            "building",
            "block",
            "entrance",
            "floor",
            "unit_type",
            "status",
            "rooms",
            "bedrooms",
            "internal_code",
            "cadastral_number",
            "finishing_type",
            "condition",
            "view_type",
            "pricing_area_type",
            "is_featured",
            "is_public",
            "is_furnished",
            "is_corner",
            "is_duplex",
            "is_accessible",
            "is_active",
            "availability_date",
        ]

    def filter_reservation_expired(self, queryset, name, value):
        """Объектҳоеро ҷудо мекунад, ки мӯҳлати броншон гузаштааст.

        `False` маънои «мӯҳлаташ нагузашта» дорад — ба он объектҳои бе бронь низ
        дохил мешаванд, зеро мӯҳлати нагузашта ҳолати муқаррарист.
        """
        if value is None:
            return queryset
        now = timezone.now()
        if value:
            return queryset.filter(reservation_expires_at__lt=now)
        return queryset.filter(
            Q(reservation_expires_at__isnull=True) | Q(reservation_expires_at__gte=now)
        )
