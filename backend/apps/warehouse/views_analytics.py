"""API-и analytics-и модули анбор (Phase 6.9).

Ҳамон қарордоди ``apps/procurement/views_analytics.py`` (ва Phase 5):
``APIView`` бе захира, ``HasPermission`` + ``required_permission``, ҳалли
истинодҳои филтр бо 404-и ягона, роҳҳои собит ПЕШ аз ``router.urls``,
serializer-ҳо танҳо барои схемаи OpenAPI.
"""

from __future__ import annotations

from typing import Any, ClassVar

from django.urls import path
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common import exceptions as err
from apps.common.permissions_drf import HasPermission
from apps.projects.models import Project
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_analytics as analytics
from .models_catalog import Material
from .models_stock import Warehouse

TAG = "warehouse-analytics"


# =============================================================================
# Serializer-ҳо (танҳо барои схемаи OpenAPI)
# =============================================================================
class WarehouseAnalyticsQuerySerializer(serializers.Serializer):
    """Филтрҳои умумии се endpoint; ҳамаашон ихтиёрӣ."""

    date_from = serializers.DateField(required=False)
    date_to = serializers.DateField(required=False)
    warehouse = serializers.UUIDField(required=False)
    project = serializers.UUIDField(required=False)
    material = serializers.UUIDField(required=False)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        date_from = attrs.get("date_from")
        date_to = attrs.get("date_to")
        if date_from and date_to and date_from > date_to:
            raise serializers.ValidationError({"date_to": "date_to пеш аз date_from аст."})
        return attrs


class WarehouseAnalyticsFiltersSerializer(serializers.Serializer):
    warehouse = serializers.CharField(allow_null=True)
    project = serializers.CharField(allow_null=True)
    material = serializers.CharField(allow_null=True)


class WarehouseStockAnalyticsSerializer(serializers.Serializer):
    date_from = serializers.DateField(allow_null=True)
    date_to = serializers.DateField(allow_null=True)
    generated_at = serializers.DateTimeField()
    filters = WarehouseAnalyticsFiltersSerializer()
    cached = serializers.BooleanField()
    low_stock_materials = serializers.IntegerField()
    out_of_stock_materials = serializers.IntegerField()
    on_hand_total = serializers.CharField()
    reserved_total = serializers.CharField()
    in_transit_total = serializers.CharField()
    expiring_batches = serializers.IntegerField()
    quarantine_batches = serializers.IntegerField()
    pending_stock_counts = serializers.IntegerField()


class _ConsumptionProjectRowSerializer(serializers.Serializer):
    project_id = serializers.CharField()
    quantity = serializers.CharField()


class _ConsumptionMaterialRowSerializer(serializers.Serializer):
    material_id = serializers.CharField()
    sku = serializers.CharField()
    quantity = serializers.CharField()


class _ConsumptionMonthRowSerializer(serializers.Serializer):
    month = serializers.DateField(allow_null=True)
    quantity = serializers.CharField()


class WarehouseConsumptionAnalyticsSerializer(serializers.Serializer):
    date_from = serializers.DateField(allow_null=True)
    date_to = serializers.DateField(allow_null=True)
    generated_at = serializers.DateTimeField()
    filters = WarehouseAnalyticsFiltersSerializer()
    by_project = _ConsumptionProjectRowSerializer(many=True)
    by_material = _ConsumptionMaterialRowSerializer(many=True)
    by_month = _ConsumptionMonthRowSerializer(many=True)


class _MovementDayRowSerializer(serializers.Serializer):
    day = serializers.DateField()
    movements = serializers.IntegerField()


class WarehouseMovementAnalyticsSerializer(serializers.Serializer):
    date_from = serializers.DateField(allow_null=True)
    date_to = serializers.DateField(allow_null=True)
    generated_at = serializers.DateTimeField()
    filters = WarehouseAnalyticsFiltersSerializer()
    window_from = serializers.DateField()
    window_to = serializers.DateField()
    total = serializers.IntegerField()
    by_type = serializers.DictField(child=serializers.IntegerField())
    by_day = _MovementDayRowSerializer(many=True)


# =============================================================================
# View-ҳо
# =============================================================================
class _BaseWarehouseAnalyticsView(APIView):
    """Асоси се endpoint: иҷозати ягона + ҳалли филтрҳо + даъвати ҳисоб."""

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WAREHOUSE
    required_permission = analytics.VIEW_PERMISSION
    compute: ClassVar[Any] = None

    def _resolve(self, model: Any, raw_id: Any) -> Any:
        """Истиноди tenant-дор; ID-и бегона ё нобуда → ЯК ҷавоби 404."""
        if raw_id is None:
            return None
        row = model.objects.for_company(self.request.company).filter(pk=raw_id).first()
        if row is None:
            raise err.NotFound()
        return row

    def build_query(self, request: Request) -> analytics.AnalyticsQuery:
        params = WarehouseAnalyticsQuerySerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        data = params.validated_data
        return analytics.build_query(
            request.company,
            date_from=data.get("date_from"),
            date_to=data.get("date_to"),
            warehouse=self._resolve(Warehouse, data.get("warehouse")),
            project=self._resolve(Project, data.get("project")),
            material=self._resolve(Material, data.get("material")),
        )

    def _respond(self, request: Request) -> Response:
        return Response(type(self).compute(self.build_query(request)))


class WarehouseStockAnalyticsView(_BaseWarehouseAnalyticsView):
    """``GET /warehouse/analytics/stock/`` — сарлавҳаи dashboard (кэшдор)."""

    @extend_schema(
        tags=[TAG],
        parameters=[WarehouseAnalyticsQuerySerializer],
        responses=WarehouseStockAnalyticsSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """«Кам»/«тамом» дар сатҳи МАВОД ҳисоб мешавад, на slot."""
        return Response(analytics.stock(self.build_query(request), use_cache=True))


class WarehouseConsumptionAnalyticsView(_BaseWarehouseAnalyticsView):
    """``GET /warehouse/analytics/consumption/`` — лоиҳа/мавод/моҳ."""

    compute = staticmethod(analytics.consumption)

    @extend_schema(
        tags=[TAG],
        parameters=[WarehouseAnalyticsQuerySerializer],
        responses=WarehouseConsumptionAnalyticsSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Танҳо ҳисоботҳои submitted/approved — draft ҳанӯз факт нест."""
        return self._respond(request)


class WarehouseMovementAnalyticsView(_BaseWarehouseAnalyticsView):
    """``GET /warehouse/analytics/movements/`` — навъ/рӯз (30 рӯз)."""

    compute = staticmethod(analytics.movements)

    @extend_schema(
        tags=[TAG],
        parameters=[WarehouseAnalyticsQuerySerializer],
        responses=WarehouseMovementAnalyticsSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Танҳо ҳаракатҳои ПОСТШУДА — маҳз пост ба баланс таъсир мекунад."""
        return self._respond(request)


#: Роҳҳои СОБИТ — ``urls.py`` онҳоро ПЕШ аз ``router.urls`` дохил мекунад.
ANALYTICS_URLPATTERNS = [
    path(
        "analytics/stock/",
        WarehouseStockAnalyticsView.as_view(),
        name="warehouse-analytics-stock",
    ),
    path(
        "analytics/consumption/",
        WarehouseConsumptionAnalyticsView.as_view(),
        name="warehouse-analytics-consumption",
    ),
    path(
        "analytics/movements/",
        WarehouseMovementAnalyticsView.as_view(),
        name="warehouse-analytics-movements",
    ),
]
