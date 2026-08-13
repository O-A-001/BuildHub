"""API-и ``PropertyShowing``.

Чор қоидаи ҳатмии ин файл:

1. **Ҳар action калиди худро дар ``required_permissions`` дорад.** Калиди набуда
   маънои «БЕ санҷиш»-ро дорад (ниг. ``HasPermission._required_code``) — яъне як
   action-и фаромӯшшуда фавран сӯрохи амниятӣ мешавад, на хато. Барои ҳамин
   ҳатто ``allowed_actions`` ва ``history`` дар харита ҳастанд.
2. **Ҳеҷ мантиқи домен дар view нест.** View танҳо payload-ро месанҷад,
   ``expected_version``-ро мегирад ва ба service медиҳад; матритса, қулф,
   сиёсати ҳолати объект, таърих ва аудит дар қабати service мемонанд.
3. **``DELETE`` ва ``PUT`` вуҷуд надоранд.** Намоиш бо ``cancel`` баста мешавад:
   ба он таърихи фурӯш, ҳисобот ва талаботи марҳилаи deal истинод мекунанд.
   ``http_method_names`` инро дар сатҳи транспорт мебандад ва
   ``mixins.DestroyModelMixin`` умуман васл намешавад.
4. **Ҳар ҷавоби mutation ``warnings`` дорад** (ҳатто холӣ) — бархӯрди ҷадвал ва
   сиёсати ҳолати объект маҳз аз ҳамин ҷо ба клиент мерасанд.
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

from . import services_showings as services
from .filters_showings import ShowingFilter
from .models import CRMHistorySource, PropertyShowing
from .serializers_showings import (
    CancelShowingSerializer,
    CompleteShowingSerializer,
    ConfirmShowingSerializer,
    NoShowSerializer,
    RescheduleShowingSerializer,
    ShowingAllowedActionsSerializer,
    ShowingCreateSerializer,
    ShowingHistorySerializer,
    ShowingListSerializer,
    ShowingSerializer,
    ShowingUpdateSerializer,
    ShowingWithWarningsSerializer,
)

#: Ҳар action ошкоро номбар шудааст: калиди набуда маънои «бе маҳдудият»-ро
#: дорад, бинобар ин рӯйхати пурра дар як ҷо нигоҳ дошта мешавад.
SHOWING_THROTTLE_SCOPES: dict[str, str] = {
    "list": ThrottleScope.CRM_READ,
    "retrieve": ThrottleScope.CRM_READ,
    "history": ThrottleScope.CRM_READ,
    "allowed_actions": ThrottleScope.CRM_READ,
    "create": ThrottleScope.CRM_WRITE,
    "partial_update": ThrottleScope.CRM_WRITE,
    "confirm": ThrottleScope.CRM_WRITE,
    "complete": ThrottleScope.CRM_WRITE,
    "cancel": ThrottleScope.CRM_WRITE,
    "reschedule": ThrottleScope.CRM_WRITE,
    "mark_no_show": ThrottleScope.CRM_WRITE,
    "default": ThrottleScope.CRM_WRITE,
}


class PropertyShowingViewSet(
    AuditContextMixin,
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Намоиши объект: рӯйхат, сохтан, таҳрир ва ҳамаи гузаришҳои ҳолат."""

    audit_entity = services.SHOWING_ENTITY
    # ``select_related`` барои serializer-и рӯйхат ҳатмист: он ``unit.number``,
    # ``unit.project_id``/``unit.project.name``, ``contact.display_name``,
    # ``assigned_agent.full_name`` ва ``opportunity.title``-ро мехонад, бинобар
    # ин бе он ҳар сатр дархости иловагӣ медод. ``unit__project`` маҳз барои
    # ``project_name`` аст. Ҳудуд бо тест муҳофизат мешавад.
    queryset = PropertyShowing.objects.select_related(
        "unit", "unit__project", "contact", "lead", "opportunity", "assigned_agent"
    ).all()
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CRM
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope_map = SHOWING_THROTTLE_SCOPES
    required_permissions = {
        "list": services.VIEW_PERMISSION,
        "retrieve": services.VIEW_PERMISSION,
        "history": services.VIEW_PERMISSION,
        "allowed_actions": services.VIEW_PERMISSION,
        "create": services.CREATE_PERMISSION,
        "partial_update": services.UPDATE_PERMISSION,
        "confirm": services.UPDATE_PERMISSION,
        "complete": services.UPDATE_PERMISSION,
        "reschedule": services.UPDATE_PERMISSION,
        "mark_no_show": services.UPDATE_PERMISSION,
        "cancel": services.CANCEL_PERMISSION,
    }
    # ``delete`` ва ``put`` умуман нестанд — ниг. docstring-и модул.
    http_method_names = ["get", "post", "patch", "head", "options"]
    filterset_class = ShowingFilter
    search_fields = ["meeting_location", "outcome", "next_step", "agent_comment"]
    ordering_fields = ["scheduled_start", "scheduled_end", "created_at", "status"]
    ordering = ["-scheduled_start"]

    def get_serializer_class(self):
        if self.action == "list":
            return ShowingListSerializer
        if self.action == "create":
            return ShowingCreateSerializer
        if self.action == "partial_update":
            return ShowingUpdateSerializer
        return ShowingSerializer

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
        return {"actor": self.request.user, "actor_role": self._actor_role()}

    def _render(
        self,
        showing: PropertyShowing,
        warnings: list[dict[str, Any]] | None = None,
        *,
        status_code: int = 200,
    ) -> Response:
        body = ShowingSerializer(showing, context=self.get_serializer_context()).data
        body["warnings"] = warnings or []
        return Response(body, status=status_code)

    # --- сохтан ва навсозӣ ---------------------------------------------------
    @extend_schema(
        tags=["crm-showings"],
        request=ShowingCreateSerializer,
        responses=ShowingWithWarningsSerializer,
    )
    def create(self, request, *args, **kwargs):
        """Намоиши нав — ҳамеша дар ҳолати ``scheduled``.

        Агар намоиш ба deal пайваст бошад, сатри ``UnitInterest``-и ХУДКОР
        (``source="showing"``, ``interest_level="viewed"``) сохта мешавад —
        ниг. ``services_showings.ensure_unit_interest``.
        """
        payload = ShowingCreateSerializer(data=request.data, context=self.get_serializer_context())
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        showing, warnings = services.create_showing(
            company=request.company,
            contact=data["contact"],
            unit=data["unit"],
            lead=data.get("lead"),
            opportunity=data.get("opportunity"),
            scheduled_start=data["scheduled_start"],
            scheduled_end=data["scheduled_end"],
            assigned_agent=data.get("assigned_agent"),
            meeting_location=data.get("meeting_location", ""),
            customer_comment=data.get("customer_comment", ""),
            agent_comment=data.get("agent_comment", ""),
            next_step=data.get("next_step", ""),
            strict=data.get("strict", False),
            force=data.get("force", False),
            has_permission=self._has_permission,
            source=CRMHistorySource.API,
            **self._service_kwargs(),
        )
        return self._render(showing, warnings, status_code=201)

    @extend_schema(
        tags=["crm-showings"],
        request=ShowingUpdateSerializer,
        responses=ShowingWithWarningsSerializer,
    )
    def partial_update(self, request, *args, **kwargs):
        """Навсозии оддӣ — ``status``/``outcome`` дар payload УМУМАН нестанд.

        ``PUT`` қасдан вуҷуд надорад: навсозии пурра маънои «ҳамаи майдонҳоро
        фиристед»-ро медод ва он майдонҳои танҳо аз action тағйирёбандаро ба
        payload-и клиент мекашид.
        """
        showing = self.get_object()
        expected = self._expected_version()
        payload = ShowingUpdateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        fields = dict(payload.validated_data)
        fields.pop("expected_version", None)
        strict = fields.pop("strict", False)
        showing, warnings = services.update_showing(
            showing=showing,
            expected_version=expected,
            strict=strict,
            history_source=CRMHistorySource.API,
            **self._service_kwargs(),
            **fields,
        )
        return self._render(showing, warnings)

    # --- action-ҳо -----------------------------------------------------------
    @extend_schema(
        tags=["crm-showings"],
        request=ConfirmShowingSerializer,
        responses=ShowingWithWarningsSerializer,
    )
    @action(detail=True, methods=["post"])
    def confirm(self, request, pk=None):
        """Тасдиқи намоиш — мизоҷ омаданашро тасдиқ кард."""
        showing = self.get_object()
        expected = self._expected_version()
        payload = ConfirmShowingSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        showing, _history, warnings = services.confirm_showing(
            showing=showing,
            expected_version=expected,
            reason=payload.validated_data.get("reason", ""),
            source=CRMHistorySource.API,
            **self._service_kwargs(),
        )
        return self._render(showing, warnings)

    @extend_schema(
        tags=["crm-showings"],
        request=CompleteShowingSerializer,
        responses=ShowingWithWarningsSerializer,
    )
    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        """Хотимаи намоиш — ``outcome`` ҲАТМист."""
        showing = self.get_object()
        expected = self._expected_version()
        payload = CompleteShowingSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        showing, _history, warnings = services.complete_showing(
            showing=showing,
            expected_version=expected,
            outcome=data["outcome"],
            next_step=data.get("next_step", ""),
            reason=data.get("reason", ""),
            source=CRMHistorySource.API,
            **self._service_kwargs(),
        )
        return self._render(showing, warnings)

    @extend_schema(
        tags=["crm-showings"],
        request=CancelShowingSerializer,
        responses=ShowingWithWarningsSerializer,
    )
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        """Бекоркунии намоиш — ``reason`` ҲАТМист."""
        showing = self.get_object()
        expected = self._expected_version()
        payload = CancelShowingSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        showing, _history, warnings = services.cancel_showing(
            showing=showing,
            expected_version=expected,
            reason=payload.validated_data["reason"],
            source=CRMHistorySource.API,
            **self._service_kwargs(),
        )
        return self._render(showing, warnings)

    @extend_schema(
        tags=["crm-showings"],
        request=RescheduleShowingSerializer,
        responses=ShowingWithWarningsSerializer,
    )
    @action(detail=True, methods=["post"])
    def reschedule(self, request, pk=None):
        """Азнавтаъинкунии вақт — ниг. ``services_showings.reschedule_target``."""
        showing = self.get_object()
        expected = self._expected_version()
        payload = RescheduleShowingSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        showing, _history, warnings = services.reschedule_showing(
            showing=showing,
            expected_version=expected,
            scheduled_start=data["scheduled_start"],
            scheduled_end=data["scheduled_end"],
            reason=data.get("reason", ""),
            strict=data.get("strict", False),
            source=CRMHistorySource.API,
            **self._service_kwargs(),
        )
        return self._render(showing, warnings)

    @extend_schema(
        tags=["crm-showings"], request=NoShowSerializer, responses=ShowingWithWarningsSerializer
    )
    @action(detail=True, methods=["post"], url_path="mark-no-show")
    def mark_no_show(self, request, pk=None):
        """Қайди «мизоҷ наомад» — ``reason`` ҲАТМист."""
        showing = self.get_object()
        expected = self._expected_version()
        payload = NoShowSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        showing, _history, warnings = services.mark_no_show(
            showing=showing,
            expected_version=expected,
            reason=payload.validated_data["reason"],
            source=CRMHistorySource.API,
            **self._service_kwargs(),
        )
        return self._render(showing, warnings)

    @extend_schema(tags=["crm-showings"], responses=ShowingAllowedActionsSerializer)
    @action(detail=True, methods=["get"], url_path="allowed-actions")
    def allowed_actions(self, request, pk=None):
        """Амалҳои имконпазир — frontend бояд МАҲЗ ҳаминро истифода барад."""
        showing = self.get_object()
        return Response(services.allowed_actions(showing, has_permission=self._has_permission))

    @extend_schema(tags=["crm-showings"], responses=ShowingHistorySerializer(many=True))
    @action(detail=True, methods=["get"])
    def history(self, request, pk=None):
        """Таърихи append-only-и гузаришҳои намоиш."""
        showing = self.get_object()
        queryset = showing.history.for_company(request.company).order_by("-created_at")
        page = self.paginate_queryset(queryset)
        serializer = ShowingHistorySerializer(page, many=True)
        return self.get_paginated_response(serializer.data)
