"""API-и ``UnitInterest``.

Се қоидаи ҳатмии ин файл:

1. **Ҳар action калиди худро дар ``required_permissions`` дорад.** Калиди набуда
   маънои «БЕ санҷиш»-ро дорад (ниг. ``HasPermission._required_code``) — яъне як
   action-и фаромӯшшуда фавран сӯрохи амниятӣ мешавад, на хато. Барои ҳамин
   ҳатто ``allowed_actions`` ва ``history`` дар харита ҳастанд.
2. **Ҳеҷ мантиқи домен дар view нест.** View танҳо payload-ро месанҷад,
   ``expected_version``-ро мегирад ва ба service медиҳад; қулф, сиёсати ҳолати
   объект, таърих ва аудит дар қабати service мемонанд.
3. **``DELETE`` вуҷуд надорад.** Таваҷҷуҳ ҳазф намешавад, балки бо ``reject``
   ғайрифаъол мешавад: ба он таърихи фурӯш, ҳисобот ва талаботи марҳилаи deal
   истинод мекунанд. ``http_method_names`` инро дар сатҳи транспорт мебандад ва
   ``mixins.DestroyModelMixin`` умуман васл намешавад.
"""

from __future__ import annotations

from typing import Any

from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.mixins import AuditContextMixin, TenantScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.throttling import CompanyScopedRateThrottle, ThrottleScope
from apps.common.versioning import parse_expected_version
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_interests as services
from .filters_interests import UnitInterestFilter
from .models import CRMHistorySource, UnitInterest
from .serializers_interests import (
    MakePrimarySerializer,
    RejectInterestSerializer,
    RestoreInterestSerializer,
    UnitInterestAllowedActionsSerializer,
    UnitInterestCreatedSerializer,
    UnitInterestCreateSerializer,
    UnitInterestHistorySerializer,
    UnitInterestListSerializer,
    UnitInterestSerializer,
    UnitInterestUpdateSerializer,
)

#: Ҳар action ошкоро номбар шудааст: калиди набуда маънои «бе маҳдудият»-ро
#: дорад, бинобар ин рӯйхати пурра дар як ҷо нигоҳ дошта мешавад.
UNIT_INTEREST_THROTTLE_SCOPES: dict[str, str] = {
    "list": ThrottleScope.CRM_READ,
    "retrieve": ThrottleScope.CRM_READ,
    "history": ThrottleScope.CRM_READ,
    "allowed_actions": ThrottleScope.CRM_READ,
    "create": ThrottleScope.CRM_WRITE,
    "partial_update": ThrottleScope.CRM_WRITE,
    "make_primary": ThrottleScope.CRM_WRITE,
    "reject": ThrottleScope.CRM_WRITE,
    "restore": ThrottleScope.CRM_WRITE,
    "default": ThrottleScope.CRM_WRITE,
}


class UnitInterestViewSet(
    AuditContextMixin,
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Таваҷҷуҳ ба объект: рӯйхат, сохтан, таҳрир, объекти асосӣ, рад/барқарор."""

    audit_entity = services.UNIT_INTEREST_ENTITY
    # ``select_related`` барои serializer-и рӯйхат ҳатмист: он ``unit.number``,
    # ``unit.project.name``, ``contact.display_name``, ``lead.title`` ва
    # ``opportunity.title``-ро мехонад, бинобар ин бе он ҳар сатр дархости
    # иловагӣ медод. ``unit__project`` маҳз барои ``project_name`` аст. Ҳудуди
    # шумораи дархост бо тест муҳофизат мешавад.
    queryset = UnitInterest.objects.select_related(
        "unit", "unit__project", "contact", "opportunity", "lead"
    ).all()
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CRM
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope_map = UNIT_INTEREST_THROTTLE_SCOPES
    required_permissions = {
        "list": services.VIEW_PERMISSION,
        "retrieve": services.VIEW_PERMISSION,
        "history": services.VIEW_PERMISSION,
        "allowed_actions": services.VIEW_PERMISSION,
        "create": services.MANAGE_PERMISSION,
        "partial_update": services.MANAGE_PERMISSION,
        "make_primary": services.MANAGE_PERMISSION,
        "reject": services.MANAGE_PERMISSION,
        "restore": services.MANAGE_PERMISSION,
    }
    # ``delete`` ва ``put`` умуман нестанд — ниг. docstring-и модул.
    http_method_names = ["get", "post", "patch", "head", "options"]
    filterset_class = UnitInterestFilter
    search_fields = ["note", "rejection_reason"]
    ordering_fields = ["created_at", "interest_level", "is_primary"]
    ordering = ["-is_primary", "-created_at"]

    def get_serializer_class(self):
        if self.action == "list":
            return UnitInterestListSerializer
        if self.action == "create":
            return UnitInterestCreateSerializer
        if self.action == "partial_update":
            return UnitInterestUpdateSerializer
        return UnitInterestSerializer

    # --- ёрирасонҳо ----------------------------------------------------------
    def _has_permission(self, code: str) -> bool:
        """Иҷозати корбари ҷориро месанҷад (барои service ва allowed-actions)."""
        from apps.permissions.services import authz

        return authz.has_permission(self.request.membership, code)

    def _actor_role(self) -> str:
        """Нақши иҷрокунанда дар лаҳзаи амал — барои сатри таърих."""
        membership = getattr(self.request, "membership", None)
        if membership is None:
            return ""
        return ",".join(membership.membership_roles.values_list("role__code", flat=True))[:64]

    def _expected_version(self) -> int:
        """``expected_version``-и ҳатмиро аз payload мегирад.

        Ҳатман ПЕШ аз санҷиши serializer даъват мешавад, то набудани он коди
        устувори ``expected_version_required`` диҳад, на хатои умумии майдон.
        """
        return parse_expected_version(self.request.data, required=True)

    def _service_kwargs(self) -> dict[str, Any]:
        return {
            "actor": self.request.user,
            "actor_role": self._actor_role(),
        }

    def _render(self, interest: UnitInterest, *, status_code: int = 200) -> Response:
        return Response(
            UnitInterestSerializer(interest, context=self.get_serializer_context()).data,
            status=status_code,
        )

    # --- сохтан ва навсозӣ ---------------------------------------------------
    @extend_schema(
        tags=["crm-unit-interests"],
        request=UnitInterestCreateSerializer,
        responses=UnitInterestCreatedSerializer,
    )
    def create(self, request, *args, **kwargs):
        """Таваҷҷуҳи нав — snapshot-и нарх/объект маҳз дар ҳамин лаҳза сабт мешавад.

        Ҷавоб ба ғайр аз худи сатр ``warnings``-ро низ дар бар мегирад: сиёсати
        ҳолати объект баъзе ҳолатҳоро (``reserved``/``booked``/``blocked`` ва бо
        ``force`` — ``sold``/``cancelled``) иҷозат медиҳад, вале агент бояд
        бидонад, ки интихоб кафолати дастрасӣ надорад.
        """
        payload = UnitInterestCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        interest, warnings = services.create_interest(
            company=request.company,
            contact=data["contact"],
            unit=data["unit"],
            lead=data.get("lead"),
            opportunity=data.get("opportunity"),
            interest_level=data["interest_level"],
            note=data.get("note", ""),
            quoted_price=data.get("quoted_price"),
            source=data["source"],
            force=data.get("force", False),
            has_permission=self._has_permission,
            **self._service_kwargs(),
        )
        body = UnitInterestSerializer(interest, context=self.get_serializer_context()).data
        body["warnings"] = warnings
        return Response(body, status=201)

    @extend_schema(
        tags=["crm-unit-interests"],
        request=UnitInterestUpdateSerializer,
        responses=UnitInterestSerializer,
    )
    def partial_update(self, request, *args, **kwargs):
        """Навсозии оддӣ: танҳо ``interest_level``/``note``/``quoted_price``/``source``.

        ``PUT`` қасдан вуҷуд надорад: навсозии пурра маънои «ҳамаи майдонҳоро
        фиристед»-ро медод, ва он snapshot-ҳои тағйирнопазирро ба payload-и
        клиент мекашид.
        """
        interest = self.get_object()
        expected = self._expected_version()
        payload = UnitInterestUpdateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        fields = {
            key: value for key, value in payload.validated_data.items() if key != "expected_version"
        }
        interest, _history = services.update_interest(
            interest=interest,
            expected_version=expected,
            history_source=CRMHistorySource.API,
            **self._service_kwargs(),
            **fields,
        )
        return self._render(interest)

    # --- action-ҳо -----------------------------------------------------------
    @extend_schema(
        tags=["crm-unit-interests"],
        request=MakePrimarySerializer,
        responses=UnitInterestSerializer,
    )
    @action(detail=True, methods=["post"], url_path="make-primary")
    def make_primary(self, request, pk=None):
        """Ин объектро асосии deal мекунад — примариҳои кӯҳна атомӣ хомӯш мешавад."""
        interest = self.get_object()
        expected = self._expected_version()
        payload = MakePrimarySerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        interest, _histories = services.make_primary(
            interest=interest,
            expected_version=expected,
            reason=payload.validated_data.get("reason", ""),
            source=CRMHistorySource.API,
            **self._service_kwargs(),
        )
        return self._render(interest)

    @extend_schema(
        tags=["crm-unit-interests"],
        request=RejectInterestSerializer,
        responses=UnitInterestSerializer,
    )
    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        """Таваҷҷуҳро рад мекунад (soft) — сабаб ҲАТМист."""
        interest = self.get_object()
        expected = self._expected_version()
        payload = RejectInterestSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        interest, _history = services.reject_interest(
            interest=interest,
            expected_version=expected,
            reason=payload.validated_data["reason"],
            source=CRMHistorySource.API,
            **self._service_kwargs(),
        )
        return self._render(interest)

    @extend_schema(
        tags=["crm-unit-interests"],
        request=RestoreInterestSerializer,
        responses=UnitInterestSerializer,
    )
    @action(detail=True, methods=["post"])
    def restore(self, request, pk=None):
        """Таваҷҷуҳи радшударо бармегардонад; ``is_primary`` барнамегардад."""
        interest = self.get_object()
        expected = self._expected_version()
        payload = RestoreInterestSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        interest, _history = services.restore_interest(
            interest=interest,
            expected_version=expected,
            reason=payload.validated_data.get("reason", ""),
            source=CRMHistorySource.API,
            **self._service_kwargs(),
        )
        return self._render(interest)

    @extend_schema(tags=["crm-unit-interests"], responses=UnitInterestAllowedActionsSerializer)
    @action(detail=True, methods=["get"], url_path="allowed-actions")
    def allowed_actions(self, request, pk=None):
        """Амалҳои имконпазир — frontend бояд МАҲЗ ҳаминро истифода барад."""
        interest = self.get_object()
        return Response(services.allowed_actions(interest, has_permission=self._has_permission))

    @extend_schema(tags=["crm-unit-interests"], responses=UnitInterestHistorySerializer(many=True))
    @action(detail=True, methods=["get"])
    def history(self, request, pk=None):
        """Таърихи append-only-и тағйироти таваҷҷуҳ."""
        interest = self.get_object()
        queryset = interest.history.for_company(request.company).order_by("-created_at")
        page = self.paginate_queryset(queryset)
        serializer = UnitInterestHistorySerializer(page, many=True)
        return self.get_paginated_response(serializer.data)
