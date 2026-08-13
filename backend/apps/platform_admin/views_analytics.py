"""``GET /api/v1/platform/analytics/`` — аналитикаи ПЛАТФОРМА (Phase 11.32).

*** ЧАРО ``platform.usage_view``, НА ``billing_manage`` ***

Ин саҳифа саволи МАҲСУЛОТ мепурсад («тамоюли рушд чӣ гуна аст?»), на саволи
муҳосибӣ. Ҳар се нақши платформа онро мебинанд: ``support`` бояд бифаҳмад,
ки ҳаҷми муштариён чӣ қадар меафзояд, ва ``platform.usage_view`` маҳз ҳамин
маъноро дорад (он аллакай ба ҳар се нақш дода шудааст).

Маълумоти нозуки молиявӣ (рӯйхати ҳисобномаҳо, пардохтҳо, қарзи ҳар ширкат)
ин ҷо НЕСТ — он дар ``/platform/invoices/`` ва ``/platform/payments/`` бо
дарвозаи ``billing_manage`` мемонад. Дар ин ҷавоб танҳо ҷамъбасти умумӣ
(MRR/ARR ва тақсими планҳо) ҳаст.

``ReadOnlyPlatformPermission`` — саҳифаи ҳисоботӣ ҳеҷ гоҳ набояд навиштан
қабул кунад, ҳатто агар рӯзе касе ба ин синф ``post()`` илова кунад.
"""

from __future__ import annotations

from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.response import Response

from apps.common import exceptions as err

from . import services_analytics
from .constants import PlatformPermission, PlatformThrottleScope
from .permissions_platform import ReadOnlyPlatformPermission
from .serializers_analytics import PlatformAnalyticsSerializer
from .views_platform import PLATFORM_TAG, PlatformBaseView

__all__ = ["PlatformAnalyticsView"]

#: Ҳадди тирезаи қатор (моҳ). Ҳадди боло ҳимояи содда аст: ``?months=100000``
#: сад ҳазор сатри холӣ месохт ва ҷавобро бе ҳеҷ фоида варам мекард.
MIN_MONTHS = 1
MAX_MONTHS = 36


class PlatformAnalyticsView(PlatformBaseView):
    """Ҳамаи қаторҳо ва коэффисиентҳои саҳифаи «Аналитика»."""

    permission_classes = [ReadOnlyPlatformPermission]
    required_platform_permission = PlatformPermission.USAGE_VIEW
    throttle_scope = PlatformThrottleScope.READ

    @extend_schema(
        tags=[PLATFORM_TAG],
        parameters=[
            OpenApiParameter(
                name="months",
                required=False,
                type=int,
                description="Тирезаи қаторҳои моҳона (1–36, пешфарз 12).",
            )
        ],
        responses=PlatformAnalyticsSerializer,
    )
    def get(self, request):
        months = self._months(request)
        snapshot = services_analytics.platform_analytics(months)
        return Response(PlatformAnalyticsSerializer(snapshot).data)

    def _months(self, request) -> int:
        raw = request.query_params.get("months")
        if not raw:
            return services_analytics.DEFAULT_TREND_MONTHS
        try:
            months = int(raw)
        except (TypeError, ValueError):
            raise err.ValidationError(
                "Параметри `months` бояд адад бошад.",
                details=[{"field": "months", "code": "invalid"}],
            ) from None
        if not (MIN_MONTHS <= months <= MAX_MONTHS):
            raise err.ValidationError(
                f"Параметри `months` бояд аз {MIN_MONTHS} то {MAX_MONTHS} бошад.",
                details=[{"field": "months", "code": "out_of_range"}],
            )
        return months
