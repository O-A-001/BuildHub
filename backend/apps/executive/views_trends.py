"""API-и тренд ва ҷустуҷӯи умумӣ (Phase 10.9 — §82, §87, §136).

Ҳарду роҳ ``APIView``-и бе захира мебошанд ва ҳамон ``_BaseExecutiveView``-ро
истифода мебаранд, то дарвозаи ``executive.view`` ва scope-и лоиҳа ЯК ҷо
бошанд.

*** ЧАРО ``metrics/`` РОҲИ ҶУДО ДОРАД ***

Frontend бояд рӯйхати ченакҳоро ПЕШ аз сохтани интихобкунанда бидонад. Бе
ин роҳ он рӯйхатро дар код такрор мекард ва ҳар ченаки нави backend то
релизи frontend нонамоён мемонд.
"""

from __future__ import annotations

from django.urls import path
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers
from rest_framework.request import Request
from rest_framework.response import Response

from . import services_search as search_service
from . import services_trends as trends
from .views_dashboard import EXECUTIVE_TAG, ExecutiveQueryParamsSerializer, _BaseExecutiveView

__all__ = [
    "EXECUTIVE_TREND_URLPATTERNS",
    "ExecutiveSearchView",
    "ExecutiveTrendMetricsView",
    "ExecutiveTrendView",
]


# =============================================================================
# Serializer-ҳо (танҳо схема)
# =============================================================================
class TrendPointSerializer(serializers.Serializer):
    date = serializers.DateField()
    value = serializers.CharField()


class TrendTableRowSerializer(serializers.Serializer):
    date = serializers.DateField()
    value = serializers.CharField()
    delta = serializers.CharField(allow_null=True)
    delta_percent = serializers.CharField(allow_null=True)


class TrendSerializer(serializers.Serializer):
    metric = serializers.CharField()
    name_key = serializers.CharField()
    unit = serializers.CharField()
    aggregate = serializers.CharField()
    window = serializers.CharField()
    date_from = serializers.DateField()
    date_to = serializers.DateField()
    #: §136 — ``snapshot`` ё ``live``. Номи майдон ``source`` аст ва он
    #: атрибути дохилии ``serializers.Field``-ро мепӯшонад (ҳамон ҳолати
    #: ``KPIValueSerializer``); ном ҚАРОРДОДИ ОММАВӢ аст ва иваз намешавад.
    source = serializers.CharField()  # type: ignore[assignment]
    as_of = serializers.DateField(allow_null=True)
    points = TrendPointSerializer(many=True)
    table = TrendTableRowSerializer(many=True)
    generated_at = serializers.DateTimeField()
    filters = serializers.DictField()


class TrendMetricSerializer(serializers.Serializer):
    code = serializers.CharField()
    name_key = serializers.CharField()
    unit = serializers.CharField()
    aggregate = serializers.CharField()
    permission = serializers.CharField()


class TrendMetricListSerializer(serializers.Serializer):
    count = serializers.IntegerField()
    windows = serializers.ListField(child=serializers.CharField())
    metrics = TrendMetricSerializer(many=True)


class SearchResultSerializer(serializers.Serializer):
    type = serializers.CharField()
    id = serializers.CharField()
    #: ``label`` низ атрибути дохилии ``serializers.Field`` аст (ҳамон ҳолати
    #: ``source``-и ``KPIValueSerializer``). Номи майдон ҚАРОРДОДИ ОММАВИИ
    #: §87 аст ва иваз намешавад — metaclass-и DRF онро ҳамчун майдони
    #: эъломшуда ҷамъ мекунад ва рафтор дуруст мемонад.
    label = serializers.CharField()  # type: ignore[assignment]
    sublabel = serializers.CharField()
    url = serializers.CharField()


class SearchSerializer(serializers.Serializer):
    query = serializers.CharField()
    types = serializers.ListField(child=serializers.CharField())
    count = serializers.IntegerField()
    truncated = serializers.BooleanField()
    counts = serializers.DictField(child=serializers.IntegerField())
    results = SearchResultSerializer(many=True)


# =============================================================================
# View-ҳо
# =============================================================================
class ExecutiveTrendView(_BaseExecutiveView):
    """``GET /executive/trends/?metric=&window=&project=`` — §82, §136."""

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        summary="Тренди як ченак: диаграмма ва ҷадвал",
        parameters=[
            ExecutiveQueryParamsSerializer,
            OpenApiParameter(
                "metric",
                str,
                required=True,
                enum=list(trends.TREND_METRIC_CODES),
                description="Коди ченак аз ``/executive/trends/metrics/``.",
            ),
            OpenApiParameter(
                "window",
                str,
                enum=list(trends.TREND_WINDOWS),
                description="Тирезаи тренд. Пешфарз ``30d``.",
            ),
        ],
        responses={200: TrendSerializer},
    )
    def get(self, request: Request) -> Response:
        query = self.build_query(request)
        return Response(
            trends.trend(
                query,
                metric_code=request.query_params.get("metric"),
                window_code=request.query_params.get("window"),
            )
        )


class ExecutiveTrendMetricsView(_BaseExecutiveView):
    """``GET /executive/trends/metrics/`` — реестри ченакҳо.

    Ченаки домени МАНЪШУДА дар рӯйхат НЕСТ: тугмаи ҳамеша-403 ба frontend
    дода намешавад (ҳамон қоидаи ``report_catalog``).
    """

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        summary="Ченакҳои дастраси тренд",
        responses={200: TrendMetricListSerializer},
    )
    def get(self, request: Request) -> Response:
        query = self.build_query(request)
        items = [item for item in trends.metric_catalog() if query.allows(str(item["permission"]))]
        return Response(
            {
                "count": len(items),
                "windows": list(trends.TREND_WINDOWS),
                "metrics": items,
            }
        )


class ExecutiveSearchView(_BaseExecutiveView):
    """``GET /executive/search/?q=&types=`` — §87, §135."""

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        summary="Ҷустуҷӯи умумӣ дар доменҳо (бе PII)",
        parameters=[
            OpenApiParameter("q", str, required=True, description="Матни ҷустуҷӯ."),
            OpenApiParameter(
                "types",
                str,
                description=(
                    "Навъҳо бо вергул. Иҷозатдодашуда: "
                    + ", ".join(search_service.SEARCH_TYPES)
                    + ". Холӣ = ҳама."
                ),
            ),
            OpenApiParameter(
                "limit",
                int,
                description=f"Ҳадди натиҷа барои ҳар навъ (то {search_service.PER_TYPE_LIMIT}).",
            ),
        ],
        responses={200: SearchSerializer},
    )
    def get(self, request: Request) -> Response:
        raw_limit = request.query_params.get("limit")
        limit: int | None = None
        if raw_limit:
            try:
                limit = int(raw_limit)
            except (TypeError, ValueError):
                from apps.common import exceptions as err

                raise err.ValidationError(details={"field": "limit"}) from None
        return Response(
            search_service.search(
                request.company,
                membership=request.membership,
                term=request.query_params.get("q"),
                types=request.query_params.get("types"),
                limit=limit,
            )
        )


#: Тартиб муҳим: ``trends/metrics/`` ҲАТМАН пеш аз ``trends/`` набояд бошад
#: (ҳарду роҳи пурраанд ва бархӯрд надоранд), вале ҳарду ПЕШ аз
#: ``router.urls`` меистанд — ҳамон қарордоди ``urls.py``.
EXECUTIVE_TREND_URLPATTERNS = [
    path("trends/metrics/", ExecutiveTrendMetricsView.as_view(), name="executive-trend-metrics"),
    path("trends/", ExecutiveTrendView.as_view(), name="executive-trends"),
    path("search/", ExecutiveSearchView.as_view(), name="executive-search"),
]
