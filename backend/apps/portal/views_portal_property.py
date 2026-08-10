"""«Объектҳои ман» дар портали муштарӣ (Phase 9.2).

Танҳо ХОНДАН: муштарӣ алоқаи худро на месозад, на тағйир медиҳад — ин кори
корманд аст (``views_staff_customer.py``). ``http_method_names`` ошкоро
маҳдуд аст, то action-и нав тасодуфан навиштанро накушояд.

Изолятсия комилан аз ``CustomerScopedViewSetMixin`` меояд: queryset ҳам
``for_company``, ҳам ``filter(customer=profile)` мегирад, бинобар ин объекти
муштарии дигар ё tenant-и дигар 404 медиҳад, на 403 (§98, бандҳои 1–2).
"""

from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from . import services_progress
from .mixins import CustomerScopedViewSetMixin
from .models_property import CustomerProperty, PropertyLinkStatus
from .serializers_portal import (
    PortalPropertyDetailSerializer,
    PortalPropertyListSerializer,
    build_property_list_row,
)
from .serializers_portal_progress import PortalProgressSerializer, build_progress_row
from .services_property import customer_property_detail

PORTAL_TAG = "portal-properties"


class PortalPropertyViewSet(CustomerScopedViewSetMixin, viewsets.ReadOnlyModelViewSet):
    """``GET /api/v1/portal/properties/`` ва ``…/{id}/``."""

    queryset = CustomerProperty.objects.select_related(
        "unit",
        "unit__building",
        "unit__floor",
        "project",
        "customer",
    ).all()
    serializer_class = PortalPropertyListSerializer
    http_method_names = ["get", "head", "options"]
    customer_field = "customer"
    # Филтр/тартиб ҚАСДАН маҳдуданд: ҳар майдони филтршаванда роҳи хондани
    # маълумот аст ва рӯйхати кушода метавонист ба oracle табдил ёбад.
    filterset_fields = ["status", "project"]
    ordering_fields = ["created_at", "status"]
    ordering = ["-created_at"]

    def get_queryset(self):
        queryset = super().get_queryset()
        # Алоқаи бекоршуда ба муштарӣ нишон дода намешавад — вай таърихи
        # ДОХИЛӢ аст (мизи кории корманд онро мебинад).
        return queryset.exclude(status=PropertyLinkStatus.CANCELLED)

    @extend_schema(
        tags=[PORTAL_TAG],
        summary="Рӯйхати объектҳои муштарӣ",
        responses={200: PortalPropertyListSerializer(many=True)},
    )
    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        source = page if page is not None else queryset
        rows = [build_property_list_row(link) for link in source]
        data = PortalPropertyListSerializer(rows, many=True).data
        if page is not None:
            return self.get_paginated_response(data)
        return Response(data)

    @extend_schema(
        tags=[PORTAL_TAG],
        summary="Тафсилоти объекти муштарӣ",
        responses={200: PortalPropertyDetailSerializer},
    )
    def retrieve(self, request, *args, **kwargs):
        link = self.get_object()
        return Response(PortalPropertyDetailSerializer(customer_property_detail(link)).data)

    @extend_schema(
        tags=[PORTAL_TAG],
        summary="Пешрафти сохтмони объект",
        responses={200: PortalProgressSerializer(many=True)},
    )
    @action(detail=True, methods=["get"], url_path="progress")
    def progress(self, request, pk=None):
        """Нашрҳои пешрафти лоиҳа ва бинои МАҲЗ ҳамин объект (9.6).

        ``get_object()`` аллакай ҳам ``for_company``, ҳам ``filter(customer=…)``
        -ро гузаштааст, бинобар ин объекти муштарии дигар то ин ҷо НАМЕРАСАД
        (404). Филтри ҳолати нашр дар худи service такрор мешавад.
        """
        link = self.get_object()
        locale = self.get_customer_profile().preferred_language
        queryset = services_progress.customer_publications_for_property(link).order_by(
            "-as_of_date", "-created_at"
        )
        page = self.paginate_queryset(queryset)
        source = page if page is not None else queryset
        data = PortalProgressSerializer(
            [build_progress_row(row, preferred_locale=locale) for row in source], many=True
        ).data
        if page is not None:
            return self.get_paginated_response(data)
        return Response(data)
