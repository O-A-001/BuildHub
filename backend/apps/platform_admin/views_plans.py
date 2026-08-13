"""View-ҳои идораи планҳо — ``/api/v1/platform/plans/…`` (Phase 11.18).

*** ЧАРО ХОНИШ ``company_view``-ро ҲАМ ҚАБУЛ МЕКУНАД ***

Нақши ``support`` ``platform.plan_manage`` НАДОРАД ва набояд дошта бошад:
нархнома қарори тиҷоратист. Вале оператори дастгирӣ ҳангоми кӯмак ба муштарӣ
бояд бифаҳмад, ки плани ӯ чӣ дар бар мегирад — вагарна ӯ ҳар савол дар бораи
ҳудудро ба тими billing мефиристод. Аз ин рӯ ``GET`` ду коди эҳтимолиро
қабул мекунад ва навиштан ҳамеша ``plan_manage``-и қатъӣ мехоҳад.

Ин истиснои ЯГОНА дар апп аст ва маҳз бо ``get_required_platform_permission``
ошкоро сохта мешавад — на бо як ``required_platform_permission``-и суст.

*** ЧАРО HARD DELETE МЕТОДИ HTTP НАДОРАД ***

``DELETE`` дар ин router умуман вуҷуд НАДОРАД. Ин аз ``Plan.delete()``-и
муҳофизатшуда қавитар аст: ҳатто хатои роҳ ба сатри «плани нест шуда»
намебарад. Ягона роҳи хориҷкунӣ ``POST …/archive/`` аст.
"""

from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework.permissions import SAFE_METHODS
from rest_framework.response import Response

from apps.common.pagination import DefaultPageNumberPagination

from . import services_plans
from .constants import PlatformPermission, PlatformThrottleScope
from .permissions_platform import resolve_platform_membership, role_permissions
from .serializers_plans import (
    PlatformPlanArchiveSerializer,
    PlatformPlanCreateSerializer,
    PlatformPlanReorderSerializer,
    PlatformPlanSerializer,
    PlatformPlanUpdateSerializer,
)
from .views_platform import PLATFORM_TAG, PlatformBaseView

__all__ = [
    "PlatformPlanArchiveView",
    "PlatformPlanDetailView",
    "PlatformPlanListView",
    "PlatformPlanReorderView",
]


class _PlanBaseView(PlatformBaseView):
    """Дарвозаи муштарак: хониш мулоимтар, навиштан қатъӣ.

    Ҳеҷ ҷо ``required_platform_permission``-и оддӣ гузошта НАМЕШАВАД —
    ``HasPlatformPermission`` аввал ``get_required_platform_permission``-ро
    мебинад ва маҳз он ду ҳолатро ҷудо мекунад.
    """

    #: Кодҳое, ки ҳақи ХОНИШи каталогро медиҳанд (ҳар кадоме кофист).
    READ_CODES = (PlatformPermission.PLAN_MANAGE, PlatformPermission.COMPANY_VIEW)

    def initial(self, request, *args, **kwargs):
        """Scope-и throttle аз рӯи МЕТОД, пеш аз ``check_throttles``.

        Навиштани нархнома аз хониш камтар рух медиҳад ва хатари он баландтар
        аст. ``throttle_scope_map`` кор намекунад: он ба ``view.action``-и
        ``ViewSet`` такя мекунад ва ин ҷо ``APIView`` аст.
        """
        if request.method not in SAFE_METHODS:
            self.throttle_scope = PlatformThrottleScope.WRITE
        super().initial(request, *args, **kwargs)

    def get_required_platform_permission(self, request) -> str:
        if request.method not in SAFE_METHODS:
            return PlatformPermission.PLAN_MANAGE
        membership = resolve_platform_membership(request)
        granted = role_permissions(membership.role) if membership is not None else ()
        for code in self.READ_CODES:
            if code in granted:
                return code
        # Ҳеҷ коди хониш нест — коди САХТро бармегардонем, то дарвоза ҳамон
        # ``platform_access_denied``-и маънодорро бо ``required_permission``
        # диҳад, на «эълон нашуд»-и норавшан.
        return PlatformPermission.PLAN_MANAGE


class PlatformPlanListView(_PlanBaseView):
    """``GET|POST /api/v1/platform/plans/``."""

    throttle_scope = PlatformThrottleScope.READ

    @extend_schema(tags=[PLATFORM_TAG], responses=PlatformPlanSerializer(many=True))
    def get(self, request):
        queryset = services_plans.plan_queryset(request.query_params.dict())
        paginator = DefaultPageNumberPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        rows = services_plans.plan_rows(page or [])
        return paginator.get_paginated_response(PlatformPlanSerializer(rows, many=True).data)

    @extend_schema(
        tags=[PLATFORM_TAG],
        request=PlatformPlanCreateSerializer,
        responses=PlatformPlanSerializer,
    )
    def post(self, request):
        payload = PlatformPlanCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        plan = services_plans.create_plan(
            actor=request.user, request=request, **payload.validated_data
        )
        return Response(PlatformPlanSerializer(services_plans.plan_row(plan)).data, status=201)


class PlatformPlanDetailView(_PlanBaseView):
    """``GET|PATCH /api/v1/platform/plans/{id}/``."""

    throttle_scope = PlatformThrottleScope.READ

    @extend_schema(tags=[PLATFORM_TAG], responses=PlatformPlanSerializer)
    def get(self, request, plan_id):
        plan = services_plans.get_plan_or_404(plan_id)
        counts = services_plans.subscription_counts([plan.pk])
        row = services_plans.plan_row(plan, active_subscriptions=counts.get(plan.pk, 0))
        return Response(PlatformPlanSerializer(row).data)

    @extend_schema(
        tags=[PLATFORM_TAG],
        request=PlatformPlanUpdateSerializer,
        responses=PlatformPlanSerializer,
    )
    def patch(self, request, plan_id):
        plan = services_plans.get_plan_or_404(plan_id)
        payload = PlatformPlanUpdateSerializer(data=request.data, partial=True)
        payload.is_valid(raise_exception=True)
        updated = services_plans.update_plan(
            plan, actor=request.user, request=request, **payload.validated_data
        )
        counts = services_plans.subscription_counts([updated.pk])
        row = services_plans.plan_row(updated, active_subscriptions=counts.get(updated.pk, 0))
        return Response(PlatformPlanSerializer(row).data)


class PlatformPlanArchiveView(_PlanBaseView):
    """``POST /api/v1/platform/plans/{id}/archive/`` — ягона роҳи хориҷкунӣ."""

    throttle_scope = PlatformThrottleScope.WRITE

    @extend_schema(
        tags=[PLATFORM_TAG],
        request=PlatformPlanArchiveSerializer,
        responses=PlatformPlanSerializer,
    )
    def post(self, request, plan_id):
        plan = services_plans.get_plan_or_404(plan_id)
        payload = PlatformPlanArchiveSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        archived, in_use = services_plans.archive_plan(
            plan,
            actor=request.user,
            request=request,
            reason=payload.validated_data.get("reason", ""),
        )
        row = services_plans.plan_row(archived, active_subscriptions=in_use)
        return Response(PlatformPlanSerializer(row).data)


class PlatformPlanReorderView(_PlanBaseView):
    """``POST /api/v1/platform/plans/reorder/`` — тартиби каталог."""

    throttle_scope = PlatformThrottleScope.WRITE

    @extend_schema(
        tags=[PLATFORM_TAG],
        request=PlatformPlanReorderSerializer,
        responses=PlatformPlanSerializer(many=True),
    )
    def post(self, request):
        payload = PlatformPlanReorderSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        plans = services_plans.reorder_plans(
            [dict(item) for item in payload.validated_data["items"]],
            actor=request.user,
            request=request,
        )
        return Response(PlatformPlanSerializer(services_plans.plan_rows(plans), many=True).data)
