"""API-и ИДОРАИ калидҳо — ``/api/v1/integrations/`` (Phase 12, §W0-A).

Ин сарҳади ДОХИЛӢ аст: он аз мизи корӣ бо токени муқаррарӣ кушода мешавад ва
ҳамаи қулфҳои маъмулӣ дорад (``HasActiveCompany`` → дарвозаи ``member_type``
→ RBAC). Сарҳади БЕРУНӢ (``/api/ext/v1/``) файли ҷудо дорад ва ҳеҷ гоҳ ба
идораи калидҳо роҳ намеёбад: калид набояд битавонад калиди нав созад, вагарна
як сирри фошшуда занҷири беохири калидҳои нав месохт.

*** ЧАРО ``ReadOnly`` + ду action, НА ``ModelViewSet`` ***

Калид ТАҲРИР НАМЕШАВАД. Ивази доира ё мӯҳлат маънои онро дорад, ки ҳамон
сирри кӯҳна ҳуқуқи НАВ мегирад — ва аудити «ин калид чӣ карда метавонист?»
ба таърихи тағйирот вобаста мешуд. Ба ҷои он ду амали ошкор ҳаст: ``revoke``
(куштан) ва ``rotate`` (калиди нав бо ҳамон доира). ``DELETE`` низ вуҷуд
надорад: сатр барои аудит зинда мемонад.
"""

from __future__ import annotations

from typing import ClassVar

from drf_spectacular.utils import extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.idempotency import idempotent
from apps.common.mixins import TenantScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.throttling import CompanyScopedRateThrottle, ThrottleScope

from . import services_api_key as services
from .models_api_key import ApiKey
from .serializers_api_key import (
    ApiKeyCreatedSerializer,
    ApiKeyCreateSerializer,
    ApiKeyRevokeSerializer,
    ApiKeySerializer,
    ScopeDefinitionSerializer,
    scope_catalog,
)

__all__ = ["ApiKeyViewSet", "ApiScopeCatalogView"]

INTEGRATIONS_TAG = "integrations"
VIEW_PERMISSION = "integration.view"
MANAGE_KEYS_PERMISSION = "integration.manage_api_keys"
#: Ҳамон қоидаи Phase 5/10/11: калиди ``"default"``-и ПӮШИДА. Action-и нав, ки
#: ба ``required_permissions`` илова нашудааст, ба коди мавҷуднабуда меафтад ва
#: ``authz.has_permission`` онро рад мекунад — яъне кушода намемонад.
_PERMISSION_DENY_ALL = "integration.__unmapped_action__"


class ApiScopeCatalogView(APIView):
    """``GET /api/v1/integrations/scopes/`` — реестри доираҳо барои UI.

    Каталог СОБИТ аст ва сирр надорад, вале ҳамоно auth талаб мекунад: рӯйхати
    доираҳо харитаи сатҳи ҳамлаи API-и мост ва ба меҳмон нишон додани он ҳеҷ
    фоида надорад.

    §W2-C: ҷавоб дигар пурра собит НЕСТ — ``grantable``/``missing_permissions``
    ба узвияти ХОНАНДА вобастаанд. Иҷозатҳо ЯК бор гирифта мешаванд ва ба
    ``scope_catalog`` дода мешаванд: ҳисоб дар ҳалқа ҳеҷ пурсиши нав намезанад.
    """

    permission_classes = [HasPermission]
    required_permission = VIEW_PERMISSION
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope = ThrottleScope.API_KEY_MANAGE

    @extend_schema(tags=[INTEGRATIONS_TAG], responses=ScopeDefinitionSerializer(many=True))
    def get(self, request):
        granted = services.membership_permission_codes(getattr(request, "membership", None))
        return Response(ScopeDefinitionSerializer(scope_catalog(granted), many=True).data)


class ApiKeyViewSet(
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """``/api/v1/integrations/api-keys/``."""

    queryset = ApiKey.objects.all().select_related("membership")
    serializer_class = ApiKeySerializer
    permission_classes = [HasPermission]
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope = ThrottleScope.API_KEY_MANAGE
    filterset_fields: ClassVar[list[str]] = ["status"]
    search_fields: ClassVar[list[str]] = ["name", "prefix"]
    ordering_fields: ClassVar[list[str]] = ["created_at", "last_used_at", "name"]
    ordering: ClassVar[list[str]] = ["-created_at"]
    required_permissions: ClassVar[dict[str, str]] = {
        # ХОНИШ ва ИДОРА як иҷозат мегиранд ва маҳз ``manage_api_keys``.
        # Сабаб: ҳатто рӯйхати калидҳо (ном, доира, кай истифода шуд) харитаи
        # пурраи интегратсияҳои ширкат аст — ҳамон маълумоте, ки ҳамлакунанда
        # барои интихоби ҳадаф мехоҳад. ``integration.view`` барои каталоги
        # доираҳо ва (дар мавҷи оянда) таърихи таҳвил мемонад.
        "list": MANAGE_KEYS_PERMISSION,
        "retrieve": MANAGE_KEYS_PERMISSION,
        "create": MANAGE_KEYS_PERMISSION,
        "revoke": MANAGE_KEYS_PERMISSION,
        "rotate": MANAGE_KEYS_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }

    @extend_schema(
        tags=[INTEGRATIONS_TAG],
        request=ApiKeyCreateSerializer,
        responses={201: ApiKeyCreatedSerializer},
    )
    @idempotent("api_key_create")
    def create(self, request, *args, **kwargs):
        """Сирри хом ТАНҲО ин ҷо ва дар ``rotate`` бармегардад — як бор."""
        serializer = ApiKeyCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        key, raw = services.create_api_key(
            request.company,
            request.membership,
            name=serializer.validated_data["name"],
            scopes=serializer.validated_data["scopes"],
            expires_at=serializer.validated_data.get("expires_at"),
            actor=request.user,
            request=request,
        )
        data = ApiKeyCreatedSerializer(key, context={"raw_key": raw}).data
        return Response(data, status=status.HTTP_201_CREATED)

    @extend_schema(
        tags=[INTEGRATIONS_TAG],
        request=ApiKeyRevokeSerializer,
        responses={200: ApiKeySerializer},
    )
    @action(detail=True, methods=["post"])
    def revoke(self, request, pk=None):
        key = self.get_object()
        serializer = ApiKeyRevokeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        key = services.revoke_api_key(
            key,
            actor=request.user,
            reason=serializer.validated_data.get("reason", ""),
            request=request,
        )
        return Response(ApiKeySerializer(key).data)

    @extend_schema(tags=[INTEGRATIONS_TAG], request=None, responses={201: ApiKeyCreatedSerializer})
    @action(detail=True, methods=["post"])
    def rotate(self, request, pk=None):
        key = self.get_object()
        new_key, raw = services.rotate_api_key(key, actor=request.user, request=request)
        data = ApiKeyCreatedSerializer(new_key, context={"raw_key": raw}).data
        return Response(data, status=status.HTTP_201_CREATED)
