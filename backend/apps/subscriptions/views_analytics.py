"""Аналитикаи ШИРКАТ: таърихи истифода ва ҷамъбасти ҳисоб (Phase 11.32).

Ҳарду view сарҳади ДОХИЛианд ва ``HasPermission``-и муқаррариро мегиранд —
яъне ``HasActiveCompany``, дарвозаи ``member_type`` ва RBAC ҳама ҷои худро
доранд.

*** ЧАРО ДУ ИҶОЗАТИ ГУНОГУН ***

``usage/history/`` иҷозати ``usage.view`` дорад ва ``billing/summary/`` —
``billing.view``. Ин ҷудоӣ маънои амалӣ дорад: роҳбари лоиҳа бояд бубинад,
ки ширкат ба ҳадди корбарон наздик мешавад, вале рақами пул ба ӯ дахл
надорад. Як иҷозати муштарак ё графики истифодаро аз нисфи ширкат мепӯшонд,
ё ҳисобномаро ба ҳама мекушод.

``request.company`` ЯГОНА манбаи tenant аст: ҳеҷ кадоме аз ин ду view ID-и
ширкатро аз дархост намегирад, бинобар ин ишора ба маълумоти ширкати дигар
умуман имконнопазир аст.
"""

from __future__ import annotations

from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.permissions_drf import HasPermission

from . import services_analytics
from .limit_registry import LIMIT_CODES
from .serializers_analytics import (
    SaasBillingSummarySerializer,
    SaasUsageHistorySerializer,
)

__all__ = ["BillingSummaryView", "UsageHistoryView"]

SAAS_TAG = "subscriptions"
BILLING_TAG = "billing"


class UsageHistoryView(APIView):
    """``GET /api/v1/usage/history/?metric=&window=`` — ``usage.view``.

    Пешфарзҳо: ``metric=users``, ``window=30d``. Ҳарду параметр ихтиёрӣ
    мебошанд, зеро графики бе параметр бояд чизи маънодор нишон диҳад, на
    хатои «параметр ҳатмист». Калиди ношинос бошад ХОМӮШ намемонад:
    ``usage_metric_unknown``/``usage_window_invalid`` (ҳарду 422) бо рӯйхати
    пурраи қиматҳои эътирофшуда дар ``details``.
    """

    permission_classes = [HasPermission]
    required_permission = "usage.view"

    @extend_schema(
        tags=[SAAS_TAG],
        parameters=[
            OpenApiParameter(
                name="metric",
                required=False,
                type=str,
                enum=list(LIMIT_CODES),
                description="Калиди метрика аз `limit_registry` (пешфарз `users`).",
            ),
            OpenApiParameter(
                name="window",
                required=False,
                type=str,
                enum=sorted(services_analytics.USAGE_WINDOWS),
                description="Тиреза: `30d`, `90d` ё `12m` (пешфарз `30d`).",
            ),
        ],
        responses=SaasUsageHistorySerializer,
    )
    def get(self, request):
        metric = (request.query_params.get("metric") or LIMIT_CODES[0]).strip()
        payload = services_analytics.usage_history(
            request.company,
            metric=metric,
            window=request.query_params.get("window"),
        )
        return Response(SaasUsageHistorySerializer(payload).data)


class BillingSummaryView(APIView):
    """``GET /api/v1/billing/summary/`` — ``billing.view``.

    Таърифи ҳар рақам дар ``services_analytics.billing_summary`` аст ва
    ҳамон ҷо як маротиба навишта шудааст — ин view ҳеҷ ҳисоби худро надорад.
    """

    permission_classes = [HasPermission]
    required_permission = "billing.view"

    @extend_schema(tags=[BILLING_TAG], responses=SaasBillingSummarySerializer)
    def get(self, request):
        payload = services_analytics.billing_summary(request.company)
        return Response(SaasBillingSummarySerializer(payload).data)
