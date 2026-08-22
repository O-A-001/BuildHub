"""Мизи кории КОРМАНД барои дархостҳои оммавӣ — ``/api/v1/public-site/…`` (P0-4).

*** ЧӢ БУД ***

``public_site`` муроҷиат ва дархости бандро қабул мекард, аз онҳо
``CRMContact``/``Lead``/``UnitInterest`` месохт ва... тамом. Ҳеҷ endpoint-и
идора вуҷуд надошт, ҳеҷ сатр дар Django admin набуд ва dashboard 0 истинод
дошт. ``mark_reviewed``, ``reject_request`` ва ``convert_reservation_request``
пурра навишта шуда буданд ва ТАНҲО аз тестҳо даъват мешуданд. Яъне ҷадвал
фақат МЕНАВИШТ: муроҷиати меҳмон ба база меафтод ва касе онро дида
наметавонист.

Ин модул ҳамон се сервисро ба сарҳади HTTP мебарорад — ҳеҷ мантиқи нав,
ҳеҷ гузариши нав.

*** СЕ ҚОИДАИ ИН ФАЙЛ ***

1. **Ҳар action калиди иҷозати худро дорад** ва ``default`` ба коди «ҳеҷ кас
   надорад» баста аст — ҳамон доми Phase 5.
2. **Табдил ДУ дарвоза дорад.** ``public_site.manage`` иҷозати «сайтро идора
   кун» аст ва онро маркетолог мегирад. Вале ``convert`` объекти ВОҚЕИИ
   инвентарро мебандад (``reservations.services.create_hold``). Як калид барои
   ҳарду маънои онро дошт, ки муҳаррири сайт квартираҳоро банд карда
   метавонад. Аз ин рӯ ``convert`` иловатан ``reservation.create_hold``-ро
   ошкоро месанҷад.
3. **Ҳеҷ ``PATCH``, ҳеҷ ``DELETE``.** Дархости меҳмон ҳуҷҷати ВУРУДӢ аст:
   таҳрири матни он маънои сохтакории далелро дошт, ва нест кардани он —
   гум кардани сарчашмаи lead. Танҳо се гузариши ҳолати матритса.
"""

from __future__ import annotations

from django.db.models import Q
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.mixins import AuditContextMixin, TenantScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.throttling import WriteScopedRateThrottle
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services, services_inquiry
from .models_inquiry import PublicInquiry, PublicRequestStatus, PublicReservationRequest
from .serializers_inquiry_manage import (
    PublicInquiryManageSerializer,
    PublicReservationRequestManageSerializer,
    RequestRejectSerializer,
    RequestReviewSerializer,
    ReservationRequestConvertSerializer,
)

MANAGE_TAG = "public-site-manage"

#: Коди «ҳеҷ кас надорад» — action-и ба ``required_permissions`` илованашуда бо
#: он ПӮШИДА мемонад.
_PERMISSION_DENY_ALL = "public_site.__unmapped_action__"

#: Иҷозати ИЛОВАГӢ барои табдил — ниг. қоидаи 2 дар docstring-и модул.
RESERVATION_HOLD_PERMISSION = "reservation.create_hold"


class _RequestManageBase(
    AuditContextMixin,
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Рӯйхат/корт + ``review``/``reject`` — муштарак барои ҳар ду навъ."""

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.PUBLIC_WEBSITE
    throttle_classes = [WriteScopedRateThrottle]
    throttle_scope = "default_write"
    http_method_names = ["get", "post", "head", "options"]
    filterset_fields = ["status"]
    search_fields = ["reference", "full_name", "phone", "email"]
    ordering_fields = ["created_at", "processed_at", "status", "reference"]
    ordering = ["-created_at"]
    required_permissions = {
        "list": services.VIEW_PERMISSION,
        "retrieve": services.VIEW_PERMISSION,
        "review": services.MANAGE_PERMISSION,
        "reject": services.MANAGE_PERMISSION,
        "convert": services.MANAGE_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_queryset(self):
        queryset = super().get_queryset()
        # ``open`` — филтри қулай барои «чизе, ки ҳанӯз кор талаб мекунад».
        # Ҳарду ҳолати кушода дар ЯК ҷо муайян мешаванд, то саҳифаи нав онро
        # аз нав ихтироъ накунад.
        if str(self.request.query_params.get("open", "")).lower() in {"1", "true", "yes"}:
            queryset = queryset.filter(
                Q(status=PublicRequestStatus.NEW) | Q(status=PublicRequestStatus.REVIEWED)
            )
        return queryset

    def _render(self, row, *, status_code: int = 200) -> Response:
        serializer = self.get_serializer(row)
        return Response(serializer.data, status=status_code)

    @extend_schema(tags=[MANAGE_TAG], request=RequestReviewSerializer)
    @action(detail=True, methods=["post"])
    def review(self, request, *args, **kwargs) -> Response:
        """``new`` → ``reviewed``: менеҷер дархостро ба кор гирифт."""
        row = self.get_object()
        payload = RequestReviewSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        row = services_inquiry.mark_reviewed(
            row,
            actor=request.user,
            internal_note=payload.validated_data["internal_note"],
            request=request,
        )
        return self._render(row)

    @extend_schema(tags=[MANAGE_TAG], request=RequestRejectSerializer)
    @action(detail=True, methods=["post"])
    def reject(self, request, *args, **kwargs) -> Response:
        """Рад — ҳолати ХОТИМА, сабаб ҳатмист."""
        row = self.get_object()
        payload = RequestRejectSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        row = services_inquiry.reject_request(
            row,
            actor=request.user,
            reason=payload.validated_data["reason"],
            request=request,
        )
        return self._render(row)


@extend_schema(tags=[MANAGE_TAG])
class PublicInquiryManageViewSet(_RequestManageBase):
    """``/api/v1/public-site/inquiries/`` — муроҷиатҳои формаи сайт."""

    queryset = PublicInquiry.objects.select_related(
        "project", "unit", "contact", "lead", "processed_by"
    ).all()
    serializer_class = PublicInquiryManageSerializer
    filterset_fields = ["status", "topic", "project", "unit"]


@extend_schema(tags=[MANAGE_TAG])
class PublicReservationRequestManageViewSet(_RequestManageBase):
    """``/api/v1/public-site/reservation-requests/`` — дархостҳои банди сайт."""

    queryset = PublicReservationRequest.objects.select_related(
        "unit", "unit__project", "contact", "lead", "opportunity", "processed_by"
    ).all()
    serializer_class = PublicReservationRequestManageSerializer
    filterset_fields = ["status", "unit", "financing_type"]

    @extend_schema(tags=[MANAGE_TAG], request=ReservationRequestConvertSerializer)
    @action(detail=True, methods=["post"])
    def convert(self, request, *args, **kwargs) -> Response:
        """Табдил ба банди ВОҚЕИИ дохилӣ (``reservations.Reservation``).

        Дарвозаи ДУЮМ ин ҷо ошкоро санҷида мешавад: ``public_site.manage``
        иҷозати муҳаррири сайт аст, вале ин амал инвентарро мебандад.
        """
        from apps.permissions.services import authz

        membership = getattr(request, "membership", None)
        if not authz.has_permission(membership, RESERVATION_HOLD_PERMISSION):
            raise err.PermissionDenied(
                "Барои сохтани банд иҷозати алоҳида лозим аст.",
                details={"required_permission": RESERVATION_HOLD_PERMISSION},
            )

        row = self.get_object()
        payload = ReservationRequestConvertSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        row = services_inquiry.convert_reservation_request(
            row,
            actor=request.user,
            expected_unit_version=payload.validated_data["expected_unit_version"],
            duration_hours=payload.validated_data["duration_hours"],
            membership=membership,
            request=request,
        )
        return self._render(row, status_code=201)


__all__ = [
    "PublicInquiryManageViewSet",
    "PublicReservationRequestManageViewSet",
]
