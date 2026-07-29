"""Филтрҳои соҳавии банди объект.

Ин ҷо танҳо он чизҳое ҳастанд, ки ``filterset_fields``-и оддӣ ифода карда
наметавонад: диапазони мӯҳлат, филтри «фаъол» ва расидан ба лоиҳа тавассути
объект.
"""

from __future__ import annotations

from django_filters import rest_framework as filters

from .models import ACTIVE_RESERVATION_STATUSES, Reservation


class ReservationFilter(filters.FilterSet):
    """Филтри бандҳо барои рӯйхат ва панели назорат."""

    #: Лоиҳа дар худи ``Reservation`` нест — тавассути объект гирифта мешавад.
    project = filters.UUIDFilter(field_name="unit__project_id")
    building = filters.UUIDFilter(field_name="unit__building_id")

    expires_before = filters.IsoDateTimeFilter(field_name="hold_expires_at", lookup_expr="lte")
    expires_after = filters.IsoDateTimeFilter(field_name="hold_expires_at", lookup_expr="gte")
    created_before = filters.IsoDateTimeFilter(field_name="created_at", lookup_expr="lte")
    created_after = filters.IsoDateTimeFilter(field_name="created_at", lookup_expr="gte")

    active = filters.BooleanFilter(method="filter_active")

    class Meta:
        model = Reservation
        fields = [
            "status",
            "reservation_type",
            "unit",
            "contact",
            "lead",
            "opportunity",
            "assigned_to",
            "deposit_status",
        ]

    def filter_active(self, queryset, name, value):
        """Бандҳои объектнигоҳдоранда (``pending``/``active``/``confirmed``).

        ``active=false`` баръакси онро медиҳад — бандҳои хотимаёфта. Рӯйхати
        ҳолатҳо аз худи модел гирифта мешавад, то дар ду ҷо аз ҳам намонад.
        """
        if value is None:
            return queryset
        if value:
            return queryset.filter(status__in=ACTIVE_RESERVATION_STATUSES)
        return queryset.exclude(status__in=ACTIVE_RESERVATION_STATUSES)
