"""API-и ИДОРАИ webhook — ``/api/v1/integrations/`` (Phase 12, §W1-B).

Сарҳади ДОХИЛӢ: JWT + ``HasActiveCompany`` + RBAC. Сарҳади БЕРУНӢ
(``/api/ext/v1/``) ба идораи webhook ҲЕҶ ГОҲ роҳ намеёбад — ҳамон далели
``views_api_key``: калиди фошшуда набояд битавонад канали содироти маълумот
созад.

*** ДУ ИҶОЗАТ, НА ЯК ***

* ``integration.manage_webhooks`` (хатари БАЛАНД) — рӯйхат, сохтан, тағйир,
  ротатсия, санҷиш, ҳазф. Ҳатто ``list`` ҳаминро мегирад: рӯйхати webhook-ҳо
  харитаи пурраи каналҳои содироти маълумоти ширкат аст.
* ``integration.view_deliveries`` (хатари ПАСТ) — журнали таҳвил ва такрор.
  Он барои ислоҳи хато лозим аст ва payload дар он аллакай ниқоб шудааст.

Калиди ``"default"``-и ПӮШИДА ҳамон қоидаи Phase 5/10/11: action-и нав, ки ба
харита илова нашудааст, ба коди мавҷуднабуда меафтад ва рад мешавад.

*** ЧАРО ``rotate-secret`` ВА ``test`` ДАР ``manage_webhooks``, НА ДАР ЯКЕ ***

``test`` дар назари аввал амали безарар аст. Вале он дархости ВОҚЕИИ шабакавӣ
аз IP-и сервери мо ба суроғаи мизоҷ мефиристад — яъне онро ҳар кас метавонист
ҳамчун генератори трафик истифода барад. Throttle (``webhook_manage``, 30/min)
қабати дуюм аст.
"""

from __future__ import annotations

from typing import ClassVar

from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.mixins import TenantScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.throttling import CompanyScopedRateThrottle, ThrottleScope
from apps.common.versioning import LockedVersionMixin, lock_and_check

from . import services_webhook as services
from .models_webhook import WebhookDelivery, WebhookEndpoint
from .serializers_webhook import (
    EventDefinitionSerializer,
    WebhookDeliverySerializer,
    WebhookEndpointCreatedSerializer,
    WebhookEndpointCreateSerializer,
    WebhookEndpointSerializer,
    WebhookEndpointUpdateSerializer,
    event_catalog_payload,
)

__all__ = ["WebhookDeliveryViewSet", "WebhookEndpointViewSet", "WebhookEventCatalogView"]

INTEGRATIONS_TAG = "integrations"
MANAGE_WEBHOOKS_PERMISSION = "integration.manage_webhooks"
VIEW_DELIVERIES_PERMISSION = "integration.view_deliveries"
VIEW_PERMISSION = "integration.view"
#: Калиди пӯшидаи ``default`` — ниг. docstring-и модул.
_PERMISSION_DENY_ALL = "integration.__unmapped_action__"


class WebhookEventCatalogView(APIView):
    """``GET /api/v1/integrations/events/`` — каталоги рӯйдодҳо барои UI.

    Каталог СОБИТ аст ва сирр надорад, вале ҳамоно auth талаб мекунад: рӯйхати
    рӯйдодҳо харитаи имкониятҳои маҳсулот аст ва ба меҳмон нишон додани он ҳеҷ
    фоида надорад — ҳамон қарори ``ApiScopeCatalogView``.
    """

    permission_classes = [HasPermission]
    required_permission = VIEW_PERMISSION
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope = ThrottleScope.WEBHOOK_MANAGE

    @extend_schema(tags=[INTEGRATIONS_TAG], responses=EventDefinitionSerializer(many=True))
    def get(self, request):
        return Response(EventDefinitionSerializer(event_catalog_payload(), many=True).data)


class WebhookEndpointViewSet(
    TenantScopedViewSetMixin,
    LockedVersionMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """``/api/v1/integrations/webhooks/``."""

    queryset = WebhookEndpoint.objects.all()
    serializer_class = WebhookEndpointSerializer
    permission_classes = [HasPermission]
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope = ThrottleScope.WEBHOOK_MANAGE
    audit_entity = "WebhookEndpoint"
    filterset_fields: ClassVar[list[str]] = ["status"]
    search_fields: ClassVar[list[str]] = ["name", "url", "description"]
    ordering_fields: ClassVar[list[str]] = ["created_at", "name", "last_success_at"]
    ordering: ClassVar[list[str]] = ["-created_at"]
    required_permissions: ClassVar[dict[str, str]] = {
        "list": MANAGE_WEBHOOKS_PERMISSION,
        "retrieve": MANAGE_WEBHOOKS_PERMISSION,
        "create": MANAGE_WEBHOOKS_PERMISSION,
        "partial_update": MANAGE_WEBHOOKS_PERMISSION,
        "update": MANAGE_WEBHOOKS_PERMISSION,
        "destroy": MANAGE_WEBHOOKS_PERMISSION,
        "rotate_secret": MANAGE_WEBHOOKS_PERMISSION,
        "test": MANAGE_WEBHOOKS_PERMISSION,
        # Журнали таҳвил иҷозати ПАСТтар мегирад — ниг. docstring-и модул.
        "deliveries": VIEW_DELIVERIES_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_object(self) -> WebhookEndpoint:
        """404-и cross-tenant аз ``TenantScopedViewSetMixin``, вале КОДИ ХУДӢ.

        ``get_object``-и стандартӣ ``Http404`` мепартояд ва он ба
        ``not_found``-и умумӣ табдил меёбад. Қарордоди §W1-B коди ҶУДОи
        ``webhook_not_found``-ро талаб мекунад, то UI бидонад кадом рӯйхатро
        аз нав бор кунад. Ширкати бегона ҳамоно 404 мегирад (на 403): худи
        мавҷудияти endpoint маълумоти ширкати дигар аст.
        """
        instance = self.get_queryset().filter(pk=self.kwargs.get("pk")).first()
        if instance is None:
            raise err.WebhookNotFound()
        return instance

    # --- сохтан ------------------------------------------------------------
    @extend_schema(
        tags=[INTEGRATIONS_TAG],
        request=WebhookEndpointCreateSerializer,
        responses={201: WebhookEndpointCreatedSerializer},
    )
    @idempotent("webhook_create")
    def create(self, request, *args, **kwargs):
        """Сирри хом ТАНҲО ин ҷо ва дар ``rotate-secret`` бармегардад — як бор."""
        serializer = WebhookEndpointCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        endpoint, secret = services.create_endpoint(
            request.company,
            name=serializer.validated_data["name"],
            url=serializer.validated_data["url"],
            events=serializer.validated_data["events"],
            description=serializer.validated_data.get("description", ""),
            headers_extra=serializer.validated_data.get("headers_extra"),
            actor=request.user,
            request=request,
        )
        data = WebhookEndpointCreatedSerializer(endpoint, context={"raw_secret": secret}).data
        return Response(data, status=status.HTTP_201_CREATED)

    # --- тағйир ------------------------------------------------------------
    @extend_schema(
        tags=[INTEGRATIONS_TAG],
        request=WebhookEndpointUpdateSerializer,
        responses={200: WebhookEndpointSerializer},
    )
    def partial_update(self, request, *args, **kwargs):
        """``PATCH`` бо optimistic locking — ``expected_version`` ҲАТМӢ.

        Бе қулф ду маъмур метавонистанд ҳамзамон ``events``-ро таҳрир кунанд ва
        охирин навишт бидуни ҳеҷ аломат обунаи дигареро нест мекард.
        """
        serializer = WebhookEndpointUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        expected = self.get_expected_version()
        instance = self.get_object()
        with transaction.atomic():
            locked = lock_and_check(
                WebhookEndpoint,
                pk=instance.pk,
                company=request.company,
                expected_version=expected,
                entity_type=self.audit_entity,
            )
            updated = services.update_endpoint(
                locked,
                data=serializer.validated_data,
                actor=request.user,
                request=request,
            )
        return Response(WebhookEndpointSerializer(updated).data)

    @extend_schema(tags=[INTEGRATIONS_TAG], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        """Soft-delete + партофтани навбати нотамом (ниг. ``delete_endpoint``)."""
        instance = self.get_object()
        services.delete_endpoint(instance, actor=request.user, request=request)
        return Response(status=status.HTTP_204_NO_CONTENT)

    # --- амалҳо ------------------------------------------------------------
    @extend_schema(
        tags=[INTEGRATIONS_TAG], request=None, responses={200: WebhookEndpointCreatedSerializer}
    )
    @action(detail=True, methods=["post"], url_path="rotate-secret")
    def rotate_secret(self, request, pk=None):
        endpoint = self.get_object()
        endpoint, secret = services.rotate_secret(endpoint, actor=request.user, request=request)
        data = WebhookEndpointCreatedSerializer(endpoint, context={"raw_secret": secret}).data
        return Response(data)

    @extend_schema(
        tags=[INTEGRATIONS_TAG], request=None, responses={202: WebhookDeliverySerializer}
    )
    @action(detail=True, methods=["post"])
    def test(self, request, pk=None):
        """Рӯйдоди ``integration.ping``-ро ВОҚЕАН мефиристад.

        Ҷавоб сатри ``WebhookDelivery``-и воқеиро бармегардонад, на паёми
        «фиристода шуд». Ҳолати он дар лаҳзаи ҷавоб метавонад ``pending``
        бошад (task ҳанӯз нарасидааст) — маҳз ҳамин ҳақиқат аст ва мизоҷ
        метавонад бо ``GET /deliveries/`` натиҷаро пайгирӣ кунад.
        """
        endpoint = self.get_object()
        delivery = services.enqueue_test_event(endpoint, actor=request.user)
        delivery.refresh_from_db()
        return Response(WebhookDeliverySerializer(delivery).data, status=status.HTTP_202_ACCEPTED)

    @extend_schema(tags=[INTEGRATIONS_TAG], responses={200: WebhookDeliverySerializer(many=True)})
    @action(detail=True, methods=["get"])
    def deliveries(self, request, pk=None):
        """Журнали таҳвили ҳамин endpoint бо филтри ``status``/``event_code``.

        Филтр дастӣ хонда мешавад, на бо ``filterset_fields``: ин action аст ва
        ``DjangoFilterBackend`` ба queryset-и АСОСИИ viewset (endpoint-ҳо)
        баста мебуд, на ба таҳвилҳо.
        """
        endpoint = self.get_object()
        queryset = WebhookDelivery.objects.for_company(request.company).filter(endpoint=endpoint)
        status_filter = request.query_params.get("status")
        if status_filter:
            queryset = queryset.filter(status=status_filter)
        event_filter = request.query_params.get("event_code")
        if event_filter:
            queryset = queryset.filter(event_code=event_filter)
        queryset = queryset.order_by("-created_at")

        page = self.paginate_queryset(queryset)
        if page is not None:
            return self.get_paginated_response(WebhookDeliverySerializer(page, many=True).data)
        return Response(WebhookDeliverySerializer(queryset, many=True).data)


class WebhookDeliveryViewSet(
    TenantScopedViewSetMixin,
    viewsets.GenericViewSet,
):
    """``/api/v1/integrations/deliveries/`` — ҳозир танҳо ``replay``.

    ViewSet-и ҷудо (на action дар endpoint) қасдан: такрор аз рӯи ID-и ТАҲВИЛ
    иҷро мешавад ва даъваткунанда (панели дастгирӣ) метавонад ID-и endpoint-ро
    надонад. ``list``/``retrieve`` ҳозир нестанд — журнал ҳамеша дар контексти
    endpoint хонда мешавад.
    """

    queryset = WebhookDelivery.objects.all()
    serializer_class = WebhookDeliverySerializer
    permission_classes = [HasPermission]
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope = ThrottleScope.WEBHOOK_MANAGE
    required_permissions: ClassVar[dict[str, str]] = {
        "replay": VIEW_DELIVERIES_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_object(self) -> WebhookDelivery:
        instance = (
            self.get_queryset().select_related("endpoint").filter(pk=self.kwargs.get("pk")).first()
        )
        if instance is None:
            raise err.WebhookDeliveryNotFound()
        return instance

    @extend_schema(
        tags=[INTEGRATIONS_TAG], request=None, responses={201: WebhookDeliverySerializer}
    )
    @action(detail=True, methods=["post"])
    def replay(self, request, pk=None):
        """Таҳвили НАВ месозад; сатри кӯҳна тағйир НАМЕЁБАД."""
        delivery = self.get_object()
        replay = services.replay_delivery(delivery, actor=request.user, request=request)
        replay.refresh_from_db()
        return Response(WebhookDeliverySerializer(replay).data, status=status.HTTP_201_CREATED)
