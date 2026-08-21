"""API-и analytics-и модули таъминот (Phase 6.9).

Ҳамон қарордоди ``apps/construction/views_analytics.py`` (Phase 5):

* ``APIView``, на ``ViewSet`` — endpoint-ҳо захира надоранд (на ``pk``, на
  ``create``); ``HasPermission`` + ``required_permission`` ҳамон аст;
* роҳҳо ин ҷо ҳамчун ``ANALYTICS_URLPATTERNS`` эълон мешаванд ва дар
  ``apps/procurement/urls.py`` ПЕШ аз ``router.urls`` дохил мегарданд —
  сегменти собити ``analytics/`` набояд ба ``DefaultRouter`` ҳамчун ``pk``
  афтад (дарси ``filter-options``-и Phase 4);
* истинодҳои филтр дар view ҳал мешаванд: ID-и бегона ё нобуда 404 медиҳад,
  на натиҷаи ХОЛИИ гумроҳкунанда (қарордоди 06-api/errors.md §14);
* serializer-ҳои ҷавоб ТАНҲО барои ҳуҷҷати OpenAPI мебошанд — худи ҷавоб
  ``dict``-и қабати service аст (ҳамон қарори Phase 5).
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
from apps.permissions.services import authz
from apps.projects.models import Project
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresAdvancedAnalytics, RequiresFeature

from . import services_analytics as analytics
from .models_suppliers import Supplier

TAG = "procurement-analytics"


# =============================================================================
# Serializer-ҳо (танҳо барои схемаи OpenAPI)
# =============================================================================
class ProcurementAnalyticsQuerySerializer(serializers.Serializer):
    """Филтрҳои умумии се endpoint; ҳамаашон ихтиёрӣ."""

    date_from = serializers.DateField(required=False)
    date_to = serializers.DateField(required=False)
    project = serializers.UUIDField(required=False)
    supplier = serializers.UUIDField(required=False)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        date_from = attrs.get("date_from")
        date_to = attrs.get("date_to")
        if date_from and date_to and date_from > date_to:
            raise serializers.ValidationError({"date_to": "date_to пеш аз date_from аст."})
        return attrs


class ProcurementAnalyticsFiltersSerializer(serializers.Serializer):
    project = serializers.CharField(allow_null=True)
    supplier = serializers.CharField(allow_null=True)


class ProcurementSummarySerializer(serializers.Serializer):
    date_from = serializers.DateField(allow_null=True)
    date_to = serializers.DateField(allow_null=True)
    generated_at = serializers.DateTimeField()
    filters = ProcurementAnalyticsFiltersSerializer()
    cached = serializers.BooleanField()
    open_purchase_requests = serializers.IntegerField()
    pending_approvals = serializers.IntegerField()
    active_rfqs = serializers.IntegerField()
    quotations_awaiting = serializers.IntegerField()
    purchase_order_total = serializers.CharField()
    overdue_purchase_orders = serializers.IntegerField()
    partial_deliveries = serializers.IntegerField()
    rejected_receipts = serializers.IntegerField()


class ProcurementSupplierRowSerializer(serializers.Serializer):
    supplier_id = serializers.CharField()
    name = serializers.CharField()
    receipts = serializers.IntegerField()
    on_time_rate = serializers.CharField()
    acceptance_rate = serializers.CharField()
    rejection_rate = serializers.CharField()
    average_lead_time_days = serializers.CharField(allow_null=True)
    active_contracts = serializers.IntegerField()
    expiring_contracts = serializers.IntegerField()
    next_contract_expiry = serializers.DateField(allow_null=True)


class ProcurementSupplierAnalyticsSerializer(serializers.Serializer):
    date_from = serializers.DateField(allow_null=True)
    date_to = serializers.DateField(allow_null=True)
    generated_at = serializers.DateTimeField()
    filters = ProcurementAnalyticsFiltersSerializer()
    suppliers = ProcurementSupplierRowSerializer(many=True)


class ProcurementOrderMonthSerializer(serializers.Serializer):
    month = serializers.DateField(allow_null=True)
    orders = serializers.IntegerField()
    amount = serializers.CharField()


class ProcurementOrderAnalyticsSerializer(serializers.Serializer):
    date_from = serializers.DateField(allow_null=True)
    date_to = serializers.DateField(allow_null=True)
    generated_at = serializers.DateTimeField()
    filters = ProcurementAnalyticsFiltersSerializer()
    total = serializers.IntegerField()
    total_amount = serializers.CharField()
    by_status = serializers.DictField(child=serializers.IntegerField())
    by_month = ProcurementOrderMonthSerializer(many=True)


# =============================================================================
# View-ҳо
# =============================================================================
class _BaseProcurementAnalyticsView(APIView):
    """Асоси се endpoint: иҷозати ягона + ҳалли филтрҳо + даъвати ҳисоб."""

    # `advanced_analytics` дар паҳлӯи дарвозаи МОДУЛ: нархнома `professional`-ро
    # маҳз бо «Ҳамаи модулҳо, содирот ва ТАҲЛИЛИ АМИҚ» мефурӯшад, дар ҳоле ки
    # `starter` модулҳои худро пурра мегирад. Сабаби пурра — docstring-и
    # `RequiresAdvancedAnalytics`.
    permission_classes = [HasPermission, RequiresFeature, RequiresAdvancedAnalytics]
    required_feature = Feature.PROCUREMENT
    required_permission = analytics.VIEW_PERMISSION
    #: Функсияи ҳисоб аз ``services_analytics`` — зерсинф ҳатман эълон мекунад.
    compute: ClassVar[Any] = None

    def _resolve(self, model: Any, raw_id: Any) -> Any:
        """Истиноди tenant-дор; ID-и бегона ё нобуда → ЯК ҷавоби 404."""
        if raw_id is None:
            return None
        row = model.objects.for_company(self.request.company).filter(pk=raw_id).first()
        if row is None:
            raise err.NotFound()
        return row

    def project_scope(self) -> tuple[Any, ...] | None:
        """Доираи лоиҳаи даъваткунанда — ``None`` = тамоми ширкат."""
        return authz.project_scope_ids(getattr(self.request, "membership", None))

    def _resolve_project(self, raw_id: Any, scope: tuple[Any, ...] | None) -> Any:
        """``?project=`` дар доираи даъваткунанда; берун аз доира → **404**.

        *** ЧАРО 404, НА 403 ***
        Ҳамон қарордоди ҷудокунии tenant (06-api/errors.md §14): 403 тасдиқ
        мекард, ки лоиҳаи бо ин ID ВУҶУД ДОРАД. ``get_queryset`` ба ин
        сарҳад намерасад — лоиҳа аз ПАРАМЕТР меояд, бинобар ин санҷиш ин ҷо
        ошкоро аст.
        """
        project = self._resolve(Project, raw_id)
        if project is not None and not authz.scope_contains(scope, project.pk):
            raise err.NotFound()
        return project

    def build_query(self, request: Request) -> analytics.AnalyticsQuery:
        params = ProcurementAnalyticsQuerySerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        data = params.validated_data
        scope = self.project_scope()
        return analytics.build_query(
            request.company,
            date_from=data.get("date_from"),
            date_to=data.get("date_to"),
            project=self._resolve_project(data.get("project"), scope),
            supplier=self._resolve(Supplier, data.get("supplier")),
            project_scope=scope,
        )

    def _respond(self, request: Request) -> Response:
        return Response(type(self).compute(self.build_query(request)))


class ProcurementAnalyticsSummaryView(_BaseProcurementAnalyticsView):
    """``GET /procurement/analytics/summary/`` — сарлавҳаи dashboard (кэшдор)."""

    @extend_schema(
        tags=[TAG],
        parameters=[ProcurementAnalyticsQuerySerializer],
        responses=ProcurementSummarySerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Майдони ``cached`` кӯҳнагии эҳтимолиро ошкоро нишон медиҳад."""
        return Response(analytics.summary(self.build_query(request), use_cache=True))


class ProcurementSupplierAnalyticsView(_BaseProcurementAnalyticsView):
    """``GET /procurement/analytics/suppliers/`` — сифати таъминкунандагон."""

    compute = staticmethod(analytics.suppliers)

    @extend_schema(
        tags=[TAG],
        parameters=[ProcurementAnalyticsQuerySerializer],
        responses=ProcurementSupplierAnalyticsSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Ҳамаи метрикаҳо аз GRN/PO деривативӣ — на баҳои дастӣ."""
        return self._respond(request)


class ProcurementOrderAnalyticsView(_BaseProcurementAnalyticsView):
    """``GET /procurement/analytics/purchase-orders/`` — ҳолат ва моҳ."""

    compute = staticmethod(analytics.purchase_orders)

    @extend_schema(
        tags=[TAG],
        parameters=[ProcurementAnalyticsQuerySerializer],
        responses=ProcurementOrderAnalyticsSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Тиреза аз рӯи санаи сабт — фармоиш дар моҳи вурудаш ҳисоб мешавад."""
        return self._respond(request)


#: Роҳҳои СОБИТ — ``urls.py`` онҳоро ПЕШ аз ``router.urls`` дохил мекунад.
ANALYTICS_URLPATTERNS = [
    path(
        "analytics/summary/",
        ProcurementAnalyticsSummaryView.as_view(),
        name="procurement-analytics-summary",
    ),
    path(
        "analytics/suppliers/",
        ProcurementSupplierAnalyticsView.as_view(),
        name="procurement-analytics-suppliers",
    ),
    path(
        "analytics/purchase-orders/",
        ProcurementOrderAnalyticsView.as_view(),
        name="procurement-analytics-purchase-orders",
    ),
]
