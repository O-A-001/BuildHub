"""Пешрафти сохтмон дар портали муштарӣ (Phase 9.6) — ТАНҲО ХОНДАН.

*** ЧАРО ``get_queryset`` ПУРРА ИВАЗ МЕШАВАД ***

``CustomerScopedViewSetMixin`` queryset-ро бо ``filter(customer=profile)``
маҳдуд мекунад — вале ``CustomerProgressPublication`` ба муштарӣ ``ForeignKey``
НАДОРАД ва ҳеҷ гоҳ нахоҳад дошт: як нашр ба даҳҳо харидор тааллуқ дорад ва
сатри такрорӣ барои ҳар харидор ҳам ҷадвалро варам мекард, ҳам ду ҷои
ҳақиқат месохт.

Ба ҷои он эгадорӣ бо ПАЙВАНД ҳисоб мешавад:
``services_progress.customer_visible_publications``. Mixin ҳамоно нигоҳ дошта
мешавад — вай дарвозаи ``IsCustomerMembership`` ва ҳалли профилро медиҳад.
"""

from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework import viewsets
from rest_framework.response import Response

from apps.common import exceptions as err

from . import services_progress
from .mixins import CustomerScopedViewSetMixin
from .models_progress import CustomerProgressPublication
from .serializers_portal_progress import PortalProgressSerializer, build_progress_row

PORTAL_PROGRESS_TAG = "portal-progress"


class PortalProgressViewSet(CustomerScopedViewSetMixin, viewsets.ReadOnlyModelViewSet):
    """``GET /api/v1/portal/progress/`` ва ``…/{id}/``.

    Нашри ``draft``/``unpublished`` барои муштарӣ УМУМАН вуҷуд надорад: он ба
    queryset намеояд ва ``retrieve`` 404 медиҳад. Ҷавоби 403 худи МАВҶУДИЯТи
    нашрро тасдиқ мекард.
    """

    queryset = CustomerProgressPublication.objects.all()
    serializer_class = PortalProgressSerializer
    http_method_names = ["get", "head", "options"]
    # Филтр ҚАСДАН маҳдуд аст: ҳар майдони филтршаванда роҳи санҷиши
    # мавҷудияти маълумот аст.
    filterset_fields = ["project", "building"]
    ordering_fields = ["as_of_date", "published_at"]
    ordering = ["-as_of_date"]

    def get_queryset(self):
        # ҚАСДАН БЕ ``super()`` — ниг. docstring-и модул.
        if getattr(self.request, "company", None) is None:
            raise err.CompanyRequired()
        return services_progress.customer_visible_publications(self.get_customer_profile())

    def _row(self, publication):
        return build_progress_row(
            publication, preferred_locale=self.get_customer_profile().preferred_language
        )

    @extend_schema(
        tags=[PORTAL_PROGRESS_TAG],
        summary="Нашрҳои пешрафти объектҳои муштарӣ",
        responses={200: PortalProgressSerializer(many=True)},
    )
    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        source = page if page is not None else queryset
        data = PortalProgressSerializer([self._row(row) for row in source], many=True).data
        if page is not None:
            return self.get_paginated_response(data)
        return Response(data)

    @extend_schema(
        tags=[PORTAL_PROGRESS_TAG],
        summary="Тафсилоти нашри пешрафт",
        responses={200: PortalProgressSerializer},
    )
    def retrieve(self, request, *args, **kwargs):
        return Response(PortalProgressSerializer(self._row(self.get_object())).data)


__all__ = ["PORTAL_PROGRESS_TAG", "PortalProgressViewSet"]
