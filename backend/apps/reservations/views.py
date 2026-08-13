"""API-и банди объект.

View-ҳо танҳо чор кор мекунанд: payload-ро месанҷанд, version-и интизориро
мегиранд, ба қабати service муроҷиат мекунанд ва натиҷаро render мекунанд.
Ҳеҷ як қоидаи гузариши ҳолат ин ҷо такрор намешавад — вагарна ду нусхаи қоида
пайдо мешуд ва онҳо ҳатман аз ҳам мемонданд.

Иҷозатҳо: ``required_permissions`` барои ҲАР action ошкоро эълон шудааст.
Калиди набуда дар ``HasPermission`` маънои «бе санҷиш»-ро дорад — яъне
фаромӯшкорӣ ба сӯрохи амниятӣ табдил меёбад, на ба хато.
"""

from __future__ import annotations

from typing import Any

from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.mixins import AuditContextMixin, TenantScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.throttling import RESERVATION_THROTTLE_SCOPES, CompanyScopedRateThrottle
from apps.common.versioning import parse_expected_version
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services
from .filters import ReservationFilter
from .models import Reservation
from .serializers import (
    AllowedActionsSerializer,
    ConfirmSerializer,
    ExtendSerializer,
    HoldCreateSerializer,
    ReservationListSerializer,
    ReservationSerializer,
    ReservationStatusHistorySerializer,
    TerminateSerializer,
)


class ReservationViewSet(
    AuditContextMixin,
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Бандҳои объект: рӯйхат, банди нав, тасдиқ, дарозкунӣ, бекоркунӣ, озодкунӣ."""

    # ``assigned_to`` барои ``agent_name``-и serializer-и рӯйхат аст: бе он ҳар
    # сатри саҳифа дархости иловагӣ медод (N+1). Ҳудуд бо тест муҳофизат мешавад.
    queryset = Reservation.objects.select_related(
        "unit",
        "unit__building",
        "unit__project",
        "contact",
        "lead",
        "opportunity",
        "assigned_to",
    ).all()
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CRM
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope_map = RESERVATION_THROTTLE_SCOPES
    required_permissions = {
        "list": "reservation.view",
        "retrieve": "reservation.view",
        "history": "reservation.view",
        "allowed_actions": "reservation.view",
        "create": "reservation.create_hold",
        "holds": "reservation.create_hold",
        "confirm": "reservation.confirm",
        "extend": "reservation.extend",
        "cancel": "reservation.cancel",
        "release": "reservation.release",
    }
    http_method_names = ["get", "post", "head", "options"]
    filterset_class = ReservationFilter
    search_fields = ["reservation_number", "customer_comment", "internal_note"]
    ordering_fields = ["created_at", "hold_expires_at", "confirmed_at", "reservation_number"]
    ordering = ["-created_at"]

    def get_serializer_class(self):
        if self.action == "list":
            return ReservationListSerializer
        if self.action in ("create", "holds"):
            return HoldCreateSerializer
        return ReservationSerializer

    # --- ёрирасонҳо ----------------------------------------------------------
    def _has_permission(self, code: str) -> bool:
        """Иҷозати корбари ҷориро месанҷад (барои қабати service)."""
        from apps.permissions.services import authz

        return authz.has_permission(self.request.membership, code)

    def _actor_role(self) -> str:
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
            "membership": getattr(self.request, "membership", None),
            "actor_role": self._actor_role(),
            "request": self.request,
        }

    def _render(self, reservation: Reservation, *, status_code: int = 200) -> Response:
        return Response(
            ReservationSerializer(reservation, context=self.get_serializer_context()).data,
            status=status_code,
        )

    def _create_hold(self, request) -> Response:
        expected = self._expected_version()
        payload = HoldCreateSerializer(data=request.data, context=self.get_serializer_context())
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        reservation = services.create_hold(
            company=request.company,
            unit=data["unit"],
            contact=data["contact"],
            expected_unit_version=expected,
            lead=data.get("lead"),
            opportunity=data.get("opportunity"),
            duration_hours=data.get("duration_hours"),
            comment=data.get("comment", ""),
            internal_note=data.get("internal_note", ""),
            deposit_required=data.get("deposit_required", False),
            deposit_amount=data.get("deposit_amount"),
            **self._service_kwargs(),
        )
        return self._render(reservation, status_code=201)

    # --- action-ҳо -----------------------------------------------------------
    @extend_schema(
        tags=["reservations"], request=HoldCreateSerializer, responses=ReservationSerializer
    )
    def create(self, request, *args, **kwargs):
        """Банди муваққатӣ месозад (роҳи RESTful-и ``holds``)."""
        return self._create_hold(request)

    @extend_schema(
        tags=["reservations"], request=HoldCreateSerializer, responses=ReservationSerializer
    )
    @action(detail=False, methods=["post"], url_path="holds")
    def holds(self, request):
        """Банди муваққатӣ (soft hold) месозад — номи ошкорои амал."""
        return self._create_hold(request)

    @extend_schema(
        tags=["reservations"], request=ConfirmSerializer, responses=ReservationSerializer
    )
    @action(detail=True, methods=["post"])
    def confirm(self, request, pk=None):
        """Бандро тасдиқ мекунад; такрори дархост идемпотент аст."""
        reservation = self.get_object()
        expected = self._expected_version()
        payload = ConfirmSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        reservation = services.confirm_reservation(
            reservation=reservation,
            expected_version=expected,
            expected_unit_version=data.get("expected_unit_version"),
            reason=data.get("reason", ""),
            has_permission=self._has_permission,
            **self._service_kwargs(),
        )
        return self._render(reservation)

    @extend_schema(tags=["reservations"], request=ExtendSerializer, responses=ReservationSerializer)
    @action(detail=True, methods=["post"])
    def extend(self, request, pk=None):
        """Мӯҳлати банди фаъолро дароз мекунад (дар доираи ҳадди умумӣ)."""
        reservation = self.get_object()
        expected = self._expected_version()
        payload = ExtendSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        reservation = services.extend_hold(
            reservation=reservation,
            expected_version=expected,
            hours=data["hours"],
            reason=data.get("reason", ""),
            **self._service_kwargs(),
        )
        return self._render(reservation)

    @extend_schema(
        tags=["reservations"], request=TerminateSerializer, responses=ReservationSerializer
    )
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        """Бандро бекор мекунад — сабаб ҳатмист."""
        reservation = self.get_object()
        expected = self._expected_version()
        payload = TerminateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        reservation = services.cancel_reservation(
            reservation=reservation,
            expected_version=expected,
            reason=payload.validated_data["reason"],
            has_permission=self._has_permission,
            **self._service_kwargs(),
        )
        return self._render(reservation)

    @extend_schema(
        tags=["reservations"], request=TerminateSerializer, responses=ReservationSerializer
    )
    @action(detail=True, methods=["post"])
    def release(self, request, pk=None):
        """Бандро озод мекунад — сабаб ҳатмист."""
        reservation = self.get_object()
        expected = self._expected_version()
        payload = TerminateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        reservation = services.release_reservation(
            reservation=reservation,
            expected_version=expected,
            reason=payload.validated_data["reason"],
            has_permission=self._has_permission,
            **self._service_kwargs(),
        )
        return self._render(reservation)

    @extend_schema(tags=["reservations"], responses=AllowedActionsSerializer)
    @action(detail=True, methods=["get"], url_path="allowed-actions")
    def allowed_actions(self, request, pk=None):
        """Амалҳои имконпазир барои ин банд ва ин корбар."""
        reservation = self.get_object()
        return Response(services.allowed_actions(reservation, has_permission=self._has_permission))

    @extend_schema(tags=["reservations"], responses=ReservationStatusHistorySerializer(many=True))
    @action(detail=True, methods=["get"])
    def history(self, request, pk=None):
        """Таърихи append-only-и гузаришҳои ҳолати банд."""
        reservation = self.get_object()
        queryset = reservation.status_history.for_company(request.company).order_by("-created_at")
        page = self.paginate_queryset(queryset)
        serializer = ReservationStatusHistorySerializer(page, many=True)
        return self.get_paginated_response(serializer.data)
