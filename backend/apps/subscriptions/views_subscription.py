"""API-и давраи ҳаёти обуна ва истифода (Phase 11.7 + 11.10).

*** ЧАРО ``@idempotent`` МАҲЗ ДАР ``change-plan`` ***

``change_plan`` ягона нуқтаи ин фазаст, ки як дархост ҳисоби МОЛИЯВИРО иваз
мекунад. Такрори шабакавӣ (дукарата зеркунӣ, retry-и мизоҷ, бозгашти
браузер) бе идемпотентӣ ду сатри ``SubscriptionEvent``-и «план иваз шуд»
месохт ва ҳисоботи upgrade/downgrade-и моро дурӯғ мекард.

``cancel``/``reactivate`` онро НАМЕГИРАНД ва ин қасдан: ҳарду амали
ИДЕМПОТЕНТӢ мебошанд (бекори такрорӣ ҳамон ҳолатро мемонад), ва талаби
``Idempotency-Key`` барои онҳо танҳо як монеаи иловагӣ дар роҳи муштарӣ
мешуд.

*** СЕ ҚАБАТИ ҲИМОЯИ ``change-plan`` (§32) ***

1. ``Idempotency-Key`` — такрори ШАБАКАВӢ;
2. ``select_for_update`` дар сервис — ду дархости ҲАМЗАМОН;
3. ``expected_version`` — дархости дуюм ``saas_stale_version`` (409) мегирад.

*** ``?force=true`` ВА ИҶОЗАТ ***

Роҳи алтернативии §12 (пасткунӣ бо истифодаи зиёд) ``subscription.change``-ро
ТАЛАБ мекунад — ҳамон иҷозате, ки худи ивази план мехоҳад. Иҷозати дуюм
сохта нашуд: ``subscription.change`` дар ҳеҷ бандли нақш нест ва танҳо ба
``owner`` тааллуқ дорад (ниг. ``apps/permissions/constants.py``), яъне
дарвоза аллакай хеле танг аст.
"""

from __future__ import annotations

from django.db import transaction
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.permissions_drf import HasPermission

from . import services_entitlements as entitlements
from . import services_subscription as lifecycle
from .limit_registry import LIMIT_CODES, get_limit_definition
from .models import Subscription
from .serializers import SubscriptionSerializer
from .serializers_billing import (
    SaasCancelRequestSerializer,
    SaasPlanChangePreviewSerializer,
    SaasPlanChangeRequestSerializer,
    SaasUsageSerializer,
)

__all__ = [
    "PlanChangePreviewView",
    "SubscriptionCancelView",
    "SubscriptionChangePlanView",
    "SubscriptionReactivateView",
    "UsageView",
]

SAAS_TAG = "subscriptions"
CHANGE_PERMISSION = "subscription.change"
VIEW_PERMISSION = "subscription.view"
USAGE_PERMISSION = "usage.view"


def _subscription_or_404(request) -> Subscription:
    """Обунаи ширкати ҶОРӢ. ID аз дархост ҳеҷ гоҳ гирифта намешавад.

    Ҳамин як сатр тамоми хатари cross-tenant-ро мебандад: view умуман
    имконияти ишора ба обунаи ширкати дигарро надорад.
    """
    subscription = (
        Subscription.objects.for_company(request.company).select_related("plan", "company").first()
    )
    if subscription is None:
        raise err.SubscriptionNotFound()
    return subscription


class SubscriptionChangePlanView(APIView):
    """``POST /api/v1/subscriptions/change-plan/`` — ``subscription.change``."""

    permission_classes = [HasPermission]
    required_permission = CHANGE_PERMISSION

    @extend_schema(
        tags=[SAAS_TAG],
        request=SaasPlanChangeRequestSerializer,
        responses=SubscriptionSerializer,
    )
    @idempotent(scope="saas_change_plan")
    def post(self, request):
        serializer = SaasPlanChangeRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        # ``?force=true`` ҳам аз query, ҳам аз body қабул мешавад: қарордоди
        # фаза query-ро номбар мекунад, вале мизоҷи POST-и оддӣ онро дар body
        # мефиристад ва ду роҳи нофаҳмо аз як роҳи ошкор бадтар аст.
        force = bool(data.get("force")) or str(request.query_params.get("force", "")).lower() in (
            "1",
            "true",
            "yes",
        )

        plan = lifecycle.resolve_plan(data["plan_code"])
        subscription = _subscription_or_404(request)
        with transaction.atomic():
            updated = lifecycle.change_plan(
                subscription,
                new_plan=plan,
                actor=request.user,
                expected_version=int(data["expected_version"]),
                force=force,
                reason=data.get("reason", ""),
                request=request,
            )
        return Response(SubscriptionSerializer(updated).data)


class PlanChangePreviewView(APIView):
    """``GET /api/v1/subscriptions/plan-change-preview/?plan_code=`` — БЕ тағйир.

    Иҷозат ``subscription.view`` (на ``change``): ин ҷавоб танҳо маълумот аст
    ва маҳз он ба корбар нишон медиҳад, ки чаро тугма хомӯш аст. Талаби
    иҷозати навиштан барои НИШОН ДОДАНИ сабаб корбарро ба дархости кӯр мебурд.
    """

    permission_classes = [HasPermission]
    required_permission = VIEW_PERMISSION

    @extend_schema(
        tags=[SAAS_TAG],
        parameters=[
            OpenApiParameter(
                name="plan_code", required=True, type=str, description="Коди плани нав."
            )
        ],
        responses=SaasPlanChangePreviewSerializer,
    )
    def get(self, request):
        plan_code = (request.query_params.get("plan_code") or "").strip()
        if not plan_code:
            raise err.ValidationError(
                "Параметри plan_code ҳатмист.",
                details=[{"field": "plan_code", "code": "required"}],
            )
        plan = lifecycle.resolve_plan(plan_code)
        subscription = _subscription_or_404(request)
        preview = lifecycle.preview_plan_change(subscription, plan)
        return Response(SaasPlanChangePreviewSerializer(preview).data)


class SubscriptionCancelView(APIView):
    """``POST /api/v1/subscriptions/cancel/`` — ``subscription.change``."""

    permission_classes = [HasPermission]
    required_permission = CHANGE_PERMISSION

    @extend_schema(
        tags=[SAAS_TAG],
        request=SaasCancelRequestSerializer,
        responses=SubscriptionSerializer,
    )
    def post(self, request):
        serializer = SaasCancelRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        subscription = _subscription_or_404(request)
        updated = lifecycle.cancel(
            subscription,
            at_period_end=bool(serializer.validated_data.get("at_period_end", True)),
            reason=serializer.validated_data.get("reason", ""),
            actor=request.user,
        )
        return Response(SubscriptionSerializer(updated).data)


class SubscriptionReactivateView(APIView):
    """``POST /api/v1/subscriptions/reactivate/`` — ``subscription.change``."""

    permission_classes = [HasPermission]
    required_permission = CHANGE_PERMISSION

    @extend_schema(tags=[SAAS_TAG], request=None, responses=SubscriptionSerializer)
    def post(self, request):
        subscription = _subscription_or_404(request)
        updated = lifecycle.reactivate(subscription, actor=request.user)
        return Response(SubscriptionSerializer(updated).data)


class UsageView(APIView):
    """``GET /api/v1/usage/`` — метрикаҳо бо ҳудуд ва фоиз (``usage.view``).

    Ҷавоб ҳамеша ПУРРА аст: ҳар коди реестр ҳозир аст, ҳатто агар план онро
    надошта бошад. Ҷавоби «камбудӣ»-дор frontend-ро маҷбур мекард набудани
    калидро худаш тафсир кунад — ва ҳар тафсир хатари «ҳамчун бемаҳдудият
    хондан»-ро дошт.

    ``percent`` ``None`` мешавад, вақте ҳад ``None`` (бемаҳдудият) аст: фоизи
    бемаҳдудият маъно надорад ва ``0`` дар UI «ҳанӯз холӣ»-ро менамуд.
    """

    permission_classes = [HasPermission]
    required_permission = USAGE_PERMISSION

    @extend_schema(tags=[SAAS_TAG], responses=SaasUsageSerializer)
    def get(self, request):
        company = request.company
        subscription = Subscription.objects.for_company(company).select_related("plan").first()
        metrics = []
        for code in LIMIT_CODES:
            definition = get_limit_definition(code)
            current = entitlements.get_usage(company, code)
            limit = entitlements.get_limit(company, code)
            # 【ҲАДДИ 0】Ҳадди сифр маънои «ин имконият дар ин план НЕСТ»-ро
            # дорад. Пештар percent бечунучаро 100 мешуд, ва сатр худ ба худ
            # мухолиф мебаромад: `{"current": 0, "limit": 0, "percent": 100,
            # "over_limit": false}` — ҳамзамон «пур» ва «пур нест». Ҳоло percent
            # ба ҳақиқат мувофиқ аст: 0 то он даме, ки истифода набошад.
            if limit is None:
                percent = None
            elif limit:
                percent = current * 100 // limit
            else:
                percent = 100 if current else 0
            metrics.append(
                {
                    "resource": code,
                    "unit": definition.unit,
                    "current": current,
                    "limit": limit,
                    "percent": percent,
                    "over_limit": limit is not None and current > limit,
                }
            )
        payload = {
            "plan_code": subscription.plan_code if subscription else "",
            "status": subscription.status if subscription else "",
            "is_active": bool(subscription and subscription.is_active),
            "over_limit_since": subscription.over_limit_since if subscription else None,
            "over_limit_resources": (subscription.over_limit_resources or [])
            if subscription
            else [],
            "metrics": metrics,
        }
        return Response(SaasUsageSerializer(payload).data)
