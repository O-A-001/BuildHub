"""API-и ҷамъбаст ва пайвасти provider — ``/api/v1/integrations/`` (§W2-E).

Сарҳади ДОХИЛӢ: JWT + ``HasActiveCompany`` + RBAC. Сарҳади БЕРУНӢ
(``/api/ext/v1/``) ба ин ҷо роҳ надорад — ҳамон далели ``views_api_key`` ва
``views_webhook``.

*** ЧАРО ``overview`` ИҶОЗАТИ ПАСТ МЕГИРАД ***

``integration.view`` (хатари паст), на ``manage_api_keys``. Ҷавоб ҳеҷ
эътимоднома, ҳеҷ префикс, ҳеҷ URL ва ҳеҷ номи калидро надорад — танҳо РАҚАМ
ва рӯйхати мушкилот бо ``object_id``. Директор бояд битавонад бифаҳмад «оё
интегратсияҳо кор мекунанд?» бе он ки ҳуқуқи сохтани калиди доимиро гирад
(ниг. эзоҳи ``_INTEGRATIONS_VIEW`` дар ``apps/permissions/constants.py``).

Истиснои ошкор: ``attention`` ``object_label`` дорад — яъне НОМИ endpoint ё
калид. Ин қасдан аст ва ҳадди эҳтиётро вайрон намекунад: бе ном сатри огоҳӣ
ба «чизе шикастааст» табдил меёфт ва ҳеҷ кас намедонист чиро кушояд. Ном
сирр нест; сирр префикс, URL ва доира мебошанд ва онҳо ин ҷо НЕСТАНД.

*** ЧАРО ``connections``-и ХОНИШ ``view`` МЕГИРАД, ВАЛЕ НАВИШТАН ``manage`` ***

Ҳамон марзи RBAC: дидани «чанд интегратсия ҳаст ва оё онҳо зиндаанд» ҳеҷ дари
навро намекушояд, вале сохтан/тағйир додани пайванд қарори танзимотист.
``integration.manage`` маҳз барои ҳамин код мавҷуд аст.
"""

from __future__ import annotations

from typing import ClassVar

from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.mixins import TenantScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.throttling import CompanyScopedRateThrottle, ThrottleScope
from apps.common.versioning import LockedVersionMixin, lock_and_check

from . import services_overview as services
from .models_provider import CompanyIntegration
from .providers import provider_catalog_payload
from .serializers_overview import (
    CompanyIntegrationCreateSerializer,
    CompanyIntegrationSerializer,
    CompanyIntegrationUpdateSerializer,
    IntegrationOverviewSerializer,
    ProviderDefinitionSerializer,
)

__all__ = [
    "CompanyIntegrationViewSet",
    "IntegrationOverviewView",
    "ProviderCatalogView",
]

INTEGRATIONS_TAG = "integrations"
VIEW_PERMISSION = "integration.view"
MANAGE_PERMISSION = "integration.manage"
#: Калиди пӯшидаи ``default`` — ҳамон қоидаи Phase 5/10/11: action-и нав, ки ба
#: харита илова нашудааст, ба коди мавҷуднабуда меафтад ва рад мешавад.
_PERMISSION_DENY_ALL = "integration.__unmapped_action__"


class IntegrationOverviewView(APIView):
    """``GET /api/v1/integrations/overview/`` — саҳифаи асосии Маркази интегратсия.

    Ҷавоб дар МАҲЗ 8 пурсиш сохта мешавад ва рақами он аз андозаи маълумот
    вобаста нест — ниг. ``services_overview.build_overview``.
    """

    permission_classes = [HasPermission]
    required_permission = VIEW_PERMISSION
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope = ThrottleScope.WEBHOOK_MANAGE

    @extend_schema(tags=[INTEGRATIONS_TAG], responses=IntegrationOverviewSerializer)
    def get(self, request):
        payload = services.build_overview(request.company)
        return Response(IntegrationOverviewSerializer(payload).data)


class ProviderCatalogView(APIView):
    """``GET /api/v1/integrations/providers/`` — каталоги provider-ҳо.

    Каталог СОБИТ аст (ҳеҷ пурсиши база) ва сирр надорад, вале ҳамоно auth
    талаб мекунад — ҳамон қарори ``ApiScopeCatalogView`` ва
    ``WebhookEventCatalogView``: рӯйхати имкониятҳои маҳсулот ба меҳмон ҳеҷ
    фоида надорад.
    """

    permission_classes = [HasPermission]
    required_permission = VIEW_PERMISSION
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope = ThrottleScope.WEBHOOK_MANAGE

    @extend_schema(tags=[INTEGRATIONS_TAG], responses=ProviderDefinitionSerializer(many=True))
    def get(self, request):
        return Response(ProviderDefinitionSerializer(provider_catalog_payload(), many=True).data)


class CompanyIntegrationViewSet(
    TenantScopedViewSetMixin,
    LockedVersionMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """``/api/v1/integrations/connections/``."""

    queryset = CompanyIntegration.objects.all()
    serializer_class = CompanyIntegrationSerializer
    permission_classes = [HasPermission]
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope = ThrottleScope.WEBHOOK_MANAGE
    audit_entity = "CompanyIntegration"
    filterset_fields: ClassVar[list[str]] = ["status", "provider_code", "is_demo"]
    ordering_fields: ClassVar[list[str]] = ["created_at", "provider_code"]
    ordering: ClassVar[list[str]] = ["provider_code"]
    required_permissions: ClassVar[dict[str, str]] = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": MANAGE_PERMISSION,
        "partial_update": MANAGE_PERMISSION,
        "update": MANAGE_PERMISSION,
        "destroy": MANAGE_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_object(self) -> CompanyIntegration:
        """404-и cross-tenant аз ``TenantScopedViewSetMixin``.

        Ширкати бегона 404 мегирад (на 403): худи мавҷудияти пайванд маълумоти
        ширкати дигар аст — ҳамон қарордоди ``WebhookEndpointViewSet``.
        """
        instance = self.get_queryset().filter(pk=self.kwargs.get("pk")).first()
        if instance is None:
            raise err.NotFound("Пайванди интегратсия ёфт нашуд.")
        return instance

    def get_serializer_context(self) -> dict:
        """Шумориши объектҳои пуштибон — ЯК бор барои тамоми ҷавоб.

        Ду пурсиш новобаста аз он, ки ҷавоб як сатр дорад ё сад. Агар ҳамин
        ҳисоб дар ``get_status``-и serializer мебуд, ҳар сатр ду пурсиши худро
        мезад — ``N+1``-и классикӣ.
        """
        context = super().get_serializer_context()
        company = getattr(self.request, "company", None)
        if company is not None:
            context["integration_backing"] = services.backing_state(company)
        return context

    # --- сохтан ------------------------------------------------------------
    @extend_schema(
        tags=[INTEGRATIONS_TAG],
        request=CompanyIntegrationCreateSerializer,
        responses={201: CompanyIntegrationSerializer},
    )
    @idempotent("integration_connection_create")
    def create(self, request, *args, **kwargs):
        serializer = CompanyIntegrationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        connection = services.create_connection(
            request.company,
            provider_code=serializer.validated_data["provider_code"],
            settings=serializer.validated_data.get("settings"),
            is_demo=serializer.validated_data.get("is_demo", False),
            actor=request.user,
            request=request,
        )
        data = CompanyIntegrationSerializer(connection, context=self.get_serializer_context()).data
        return Response(data, status=status.HTTP_201_CREATED)

    # --- тағйир ------------------------------------------------------------
    @extend_schema(
        tags=[INTEGRATIONS_TAG],
        request=CompanyIntegrationUpdateSerializer,
        responses={200: CompanyIntegrationSerializer},
    )
    def partial_update(self, request, *args, **kwargs):
        """``PATCH`` бо optimistic locking — ``expected_version`` ҲАТМӢ."""
        serializer = CompanyIntegrationUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        expected = self.get_expected_version()
        instance = self.get_object()
        with transaction.atomic():
            locked = lock_and_check(
                CompanyIntegration,
                pk=instance.pk,
                company=request.company,
                expected_version=expected,
                entity_type=self.audit_entity,
            )
            updated = services.update_connection(
                locked,
                data=serializer.validated_data,
                actor=request.user,
                request=request,
            )
        data = CompanyIntegrationSerializer(updated, context=self.get_serializer_context()).data
        return Response(data)

    @extend_schema(tags=[INTEGRATIONS_TAG], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        """Soft-delete. Калидҳо ва endpoint-ҳо даст намехӯранд —
        ниг. ``services_overview.delete_connection``."""
        instance = self.get_object()
        services.delete_connection(instance, actor=request.user, request=request)
        return Response(status=status.HTTP_204_NO_CONTENT)
