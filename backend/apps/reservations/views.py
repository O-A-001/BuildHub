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

from apps.common.mixins import (
    AuditContextMixin,
    ProjectScopedViewSetMixin,
    TenantScopedViewSetMixin,
)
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
    ConvertToContractResultSerializer,
    ConvertToContractSerializer,
    ExtendSerializer,
    HoldCreateSerializer,
    ReservationListSerializer,
    ReservationSerializer,
    ReservationStatusHistorySerializer,
    TerminateSerializer,
)


class ReservationViewSet(
    AuditContextMixin,
    ProjectScopedViewSetMixin,
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Бандҳои объект: рӯйхат, банди нав, тасдиқ, дарозкунӣ, бекоркунӣ, озодкунӣ.

    *** КАМБУДИИ ВОҚЕИИ ЗИНДА, КИ ``ProjectScopedViewSetMixin`` МЕБАНДАД ***

    То ин тағйир ин ҷо танҳо ``TenantScopedViewSetMixin`` буд ва дар тамоми
    ``apps/reservations/`` ягон қабати доира вуҷуд надошт. Дар стеки зинда бо
    корбари ба ЯК лоиҳа маҳдуд чунин чен шуд::

        GET  /api/v1/projects/                       -> count 1  ['HR221872']
        GET  /api/v1/reservations/                   -> count 2  (ҳамон 2, ки соҳиб мебинад)
        GET  /api/v1/reservations/<банди лоиҳаи бегона>/ -> 200  base_price_snapshot 210000.00
        POST /api/v1/reservations/<ҳамон>/cancel/    -> 200  "cancelled"

    Яъне на танҳо ХОНИШ, балки НАВИШТАН низ кушода буд: банди ТАСДИҚШУДАИ
    210 000 TJS-и лоиҳаи бегона аз тарафи касе бекор шуд, ки ҳатто лоиҳаи онро
    дида наметавонист. Азбаски ҳар ``@action`` (``confirm``, ``extend``,
    ``cancel``, ``release``, ``convert-to-contract``, ``history``,
    ``allowed-actions``) объектро аз ``self.get_object()`` мегирад, як филтри
    queryset ҲАМАИ онҳоро якбора мебандад — ва ҳар кадом **404** медиҳад, на
    403 (қарордоди 06-api/errors.md §14).

    *** ЧАРО РОҲ ``unit__building__project_id`` АСТ ***

    ``Reservation`` майдони лоиҳа НАДОРАД — банд ба ОБЪЕКТ баста аст ва лоиҳа
    аз ҳамон ҷо меояд. Роҳ ҚАСДАН аз ``building`` меравад, на аз сутуни
    ``Unit.project``: ҳамон қарори ``UnitViewSet.project_scope_field`` —
    ``building`` роҳи СОХТОРист, дар ҳоле ки ``Unit.project`` нусхаи
    денормализатсияшуда аст ва такя ба нусха маънои гум кардани хомӯшонаи
    доираро дошт. ``unit__building`` аллакай дар ``select_related`` аст, яъне
    ҳеҷ ``JOIN``-и нав ва ҳеҷ пурсиши иловагӣ.

    ``nullable`` ГУЗОШТА НАМЕШАВАД: ``Building.project`` ва ``Unit.building``
    ҳарду FK-и ҲАТМианд — «банди берун аз лоиҳа» вуҷуд надорад.
    """

    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``).
    project_scope_field = "unit__building__project_id"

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
        # *** ЧАРО ``customers.manage_contracts``, НА КОДИ НАВИ ``reservation.*`` ***
        #
        # Амали ВОҚЕИИ ин роҳ сохтани ``CustomerContract`` аст; гузариши банд
        # натиҷаи он мебошад. Коди нав маънои онро дошт, ки касе онро мегирад ва
        # бе ҳуқуқи шартномасозӣ шартнома месозад. ҲАМОН код дар
        # ``services.allowed_actions`` низ ҳаст — рӯйхати тугмаҳо ва худи дарвоза
        # набояд ду манбаъ дошта бошанд.
        "convert_to_contract": "customers.manage_contracts",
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

    @extend_schema(
        tags=["reservations"],
        request=ConvertToContractSerializer,
        responses={201: ConvertToContractResultSerializer},
    )
    @action(detail=True, methods=["post"], url_path="convert-to-contract")
    def convert_to_contract(self, request, pk=None):
        """Аз банди тасдиқшуда шартномаи ``draft`` месозад (P0-1).

        *** ЧАРО ENDPOINT МАҲЗ ИН ҶО, ВА НА ДАР ``/customers/contracts/`` ***

        Корбар ин амалро аз КОРТИ БАНД мекунад ва ҳамон ҷо ``allowed-actions``
        мебинад. Гузоштани endpoint дар ҷои дигар маънои онро дошт, ки як
        ҷараён ду манбаи ҳақиқат дорад: рӯйхати амалҳо ин ҷо, худи амал он ҷо.
        Гузариши ҳолати банд низ ин ҷо аст, бинобар ин дарвозаи
        ``expected_version`` низ ҳамон дарвозаи ҳамаи амалҳои дигари банд аст.

        *** ЧАРО ДУ ДАРВОЗАИ FEATURE ***

        Худи viewset ``Feature.CRM``-ро талаб мекунад (банд ҷузъи CRM аст),
        вале шартномаи муштарӣ ба ``Feature.CUSTOMER_PORTAL`` тааллуқ дорад ва
        ``RequiresFeature`` барои як action ду код гирифта наметавонад. Аз ин рӯ
        дарвозаи дуюм ошкоро ин ҷо даъват мешавад — ҳамон
        ``entitlements.gate_feature``, ки худи ``RequiresFeature`` истифода
        мебарад, яъне ҳарду сарҳад як хел рафтор мекунанд.
        """
        from apps.portal import services_contract
        from apps.subscriptions import services_entitlements as entitlements

        entitlements.gate_feature(request.company, Feature.CUSTOMER_PORTAL)

        reservation = self.get_object()
        expected = self._expected_version()
        payload = ConvertToContractSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data

        contract, link = services_contract.create_contract_from_reservation(
            reservation=reservation,
            expected_version=expected,
            contract_type=data["contract_type"],
            contract_value=data["contract_value"],
            external_number=data["external_number"],
            effective_date=data["effective_date"],
            internal_note=data["internal_note"],
            actor=request.user,
            request=request,
        )
        reservation.refresh_from_db()
        body = {
            "reservation": ReservationSerializer(
                reservation, context=self.get_serializer_context()
            ).data,
            "contract_id": str(contract.pk),
            "contract_number": contract.contract_number,
            "contract_status": contract.status,
            "customer_id": str(link.customer_id),
            "customer_property_id": str(link.pk),
        }
        return Response(body, status=201)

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
