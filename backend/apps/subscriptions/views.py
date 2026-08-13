"""View-ҳои платформаи SaaS — каталоги план ва обунаи ҷорӣ (Phase 11 W0).

*** ДУ САРҲАДИ ГУНОГУН ДАР ЯК ФАЙЛ ***

``PlanCatalogView`` сарҳади ОММАВӢ аст (саҳифаи `/signup` онро пеш аз ҳар
логин мехонад): ``authentication_classes = []`` + ``AllowAny`` +
``PublicScopedRateThrottle``. ``authentication_classes = []`` ҳатмист, на
ороишӣ — бе он токени нодуруст дар сарлавҳа 401 медод ва саҳифаи
бақайдгирӣ барои корбари дорои сессияи кӯҳна вайрон мешуд.

Ҳамаи view-ҳои дигар сарҳади ДОХИЛӢ мебошанд ва ``HasPermission``-и
муқаррариро мегиранд — яъне ``HasActiveCompany``, дарвозаи ``member_type``
ва RBAC ҳама ҷои худро доранд.

*** ЧАРО ИЗОЛЯТСИЯИ TENANT ДАР ЯК ҶОСТ ***

``Subscription.objects.for_company(request.company)`` — ҳамон қоидаи
``data-isolation.md``. Обунаи ширкати дигар ҳатто бо ID-и дуруст 404
мегирад, зеро ``request.company`` аз tenancy меояд ва view ҳеҷ гоҳ ID-и
дархостро ҳамчун калид намегирад.
"""

from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common import exceptions as err
from apps.common.permissions_drf import HasPermission
from apps.common.throttling import PublicScopedRateThrottle, ThrottleScope

from . import services_entitlements as entitlements
from .models import Plan, Subscription
from .serializers import (
    EntitlementSnapshotSerializer,
    FeatureDefinitionSerializer,
    LimitDefinitionSerializer,
    PlanSerializer,
    SubscriptionSerializer,
    feature_catalog,
    limit_catalog,
)

SAAS_TAG = "subscriptions"


class PlanCatalogView(APIView):
    """``GET /api/v1/plans/`` — каталоги оммавии планҳо.

    Танҳо ``is_public=True`` ва ``archived_at IS NULL``. Плани архившуда аз
    каталог мебарояд, вале обунаҳои мавҷуда бо он кор мекунанд (ниг.
    ``Plan``-и модел) — маҳз барои ҳамин ду филтри ҶУДО, на як `is_active`.
    """

    authentication_classes: list = []
    permission_classes = [AllowAny]
    throttle_classes = [PublicScopedRateThrottle]
    throttle_scope = ThrottleScope.SAAS_PLANS

    @extend_schema(tags=[SAAS_TAG], responses=PlanSerializer(many=True))
    def get(self, request):
        plans = Plan.objects.filter(is_public=True, archived_at__isnull=True).order_by(
            "sort_order", "code"
        )
        return Response(PlanSerializer(plans, many=True).data)


class FeatureCatalogView(APIView):
    """``GET /api/v1/plans/features/`` — реестри имконият ва ҳудуд.

    Ҳам оммавист: саҳифаи нархнома барои ҳар план ҷадвали муқоиса мекашад ва
    ба калидҳои тарҷумаи ҳамин реестр ниёз дорад.
    """

    authentication_classes: list = []
    permission_classes = [AllowAny]
    throttle_classes = [PublicScopedRateThrottle]
    throttle_scope = ThrottleScope.SAAS_PLANS

    @extend_schema(
        tags=[SAAS_TAG],
        responses={
            200: FeatureDefinitionSerializer(many=True),
        },
    )
    def get(self, request):
        return Response(
            {
                "features": FeatureDefinitionSerializer(feature_catalog(), many=True).data,
                "limits": LimitDefinitionSerializer(limit_catalog(), many=True).data,
            }
        )


class CurrentSubscriptionView(APIView):
    """``GET /api/v1/subscriptions/current/`` — обунаи ширкати ҶОРӢ."""

    permission_classes = [HasPermission]
    required_permission = "subscription.view"

    @extend_schema(tags=[SAAS_TAG], responses=SubscriptionSerializer)
    def get(self, request):
        # ``for_company`` АВВАЛ меистад — вай методи ``TenantQuerySet`` аст ва
        # пас аз ``select_related`` танҳо ``QuerySet``-и оддӣ мемонад.
        subscription = (
            Subscription.objects.for_company(request.company).select_related("plan").first()
        )
        if subscription is None:
            raise err.SubscriptionNotFound()
        return Response(SubscriptionSerializer(subscription).data)


class EntitlementsView(APIView):
    """``GET /api/v1/subscriptions/entitlements/`` — снапшоти дарвозаҳо.

    Иҷозати ``subscription.view`` (на ``usage.view``) талаб мешавад: ин ҷавоб
    пеш аз ҳама дар бораи ПЛАН аст ва ҳар корбари мизи корӣ бояд донад, ки
    кадом модул барои ӯ кушода аст. Рақами истифода ҳамроҳ меояд, вале маҳз
    он `usage.view`-и ҷудогонаро дар endpoint-и таърих талаб мекунад
    (мавҷи оянда).
    """

    permission_classes = [HasPermission]
    required_permission = "subscription.view"

    @extend_schema(tags=[SAAS_TAG], responses=EntitlementSnapshotSerializer)
    def get(self, request):
        snapshot = entitlements.entitlement_snapshot(request.company)
        return Response(EntitlementSnapshotSerializer(snapshot).data)
