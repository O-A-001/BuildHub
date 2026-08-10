"""Сарлавҳаи кабинети муштарӣ — ``GET /api/v1/portal/dashboard/`` (9.9, §74).

Viewset аст, на ``APIView``, то ``CustomerScopedViewSetMixin`` ҳамон дарвозаи
ягона бошад (``IsCustomerMembership`` + ҳалли профил) — ҳамон қарори
``PortalBalanceViewSet``. ``queryset`` танҳо барои қарордоди ``GenericViewSet``
лозим аст ва ҳеҷ гоҳ list намешавад.

Тамоми мантиқ дар ``services_dashboard.build_dashboard`` аст; ин ҷо ягона
кори иловагӣ — serializer-и БАСТА, ки ҳар калиди ғайричашмдоштро партофта
мефиристад (§75).
"""

from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework import viewsets
from rest_framework.response import Response

from apps.common.utils import safe_json

from . import services_dashboard
from .mixins import CustomerScopedViewSetMixin
from .models_property import CustomerProperty
from .serializers_portal_handover import PortalDashboardSerializer

PORTAL_DASHBOARD_TAG = "portal-dashboard"


class PortalDashboardViewSet(CustomerScopedViewSetMixin, viewsets.GenericViewSet):
    """``GET /api/v1/portal/dashboard/`` — ЯК дархост барои тамоми саҳифа."""

    queryset = CustomerProperty.objects.all()
    serializer_class = PortalDashboardSerializer
    http_method_names = ["get", "head", "options"]
    customer_field = "customer"

    @extend_schema(
        tags=[PORTAL_DASHBOARD_TAG],
        summary="Сарлавҳаи кабинети муштарӣ",
        responses={200: PortalDashboardSerializer},
    )
    def list(self, request, *args, **kwargs):
        profile = self.get_customer_profile()
        data = services_dashboard.build_dashboard(profile)
        return Response(safe_json(PortalDashboardSerializer(data).data))


__all__ = ["PORTAL_DASHBOARD_TAG", "PortalDashboardViewSet"]
