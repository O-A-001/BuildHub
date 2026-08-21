"""API-и analytics-и модули молия (Phase 7.9).

Ҳамон қарордоди ``apps/procurement/views_analytics.py`` (Phase 6):

* ``APIView``, на ``ViewSet`` — endpoint-ҳо захира надоранд (на ``pk``, на
  ``create``); ``HasPermission`` + ``required_permission`` ҳамон аст;
* роҳҳо ин ҷо ҳамчун ``ANALYTICS_URLPATTERNS`` эълон мешаванд ва дар
  ``apps/finance/urls.py`` ПЕШ аз ``router.urls`` дохил мегарданд —
  сегменти собити ``analytics/`` набояд ба ``DefaultRouter`` ҳамчун ``pk``
  афтад (дарси ``filter-options``-и Phase 4);
* истинодҳои филтр дар view ҳал мешаванд: ID-и бегона ё нобуда 404 медиҳад,
  на натиҷаи ХОЛИИ гумроҳкунанда (қарордоди 06-api/errors.md §14);
* serializer-ҳои ҷавоб ТАНҲО барои ҳуҷҷати OpenAPI мебошанд — худи ҷавоб
  ``dict``-и қабати service аст (ҳамон қарори Phase 5/6).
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
from .models_foundation import CostCode

TAG = "finance-analytics"


# =============================================================================
# Serializer-ҳо (танҳо барои схемаи OpenAPI)
# =============================================================================
class FinanceAnalyticsQuerySerializer(serializers.Serializer):
    """Филтрҳои умумии ҳамаи endpoint-ҳо; ҳамаашон ихтиёрӣ."""

    date_from = serializers.DateField(required=False)
    date_to = serializers.DateField(required=False)
    project = serializers.UUIDField(required=False)
    cost_code = serializers.UUIDField(required=False)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        date_from = attrs.get("date_from")
        date_to = attrs.get("date_to")
        if date_from and date_to and date_from > date_to:
            raise serializers.ValidationError({"date_to": "date_to пеш аз date_from аст."})
        return attrs


class FinanceAnalyticsFiltersSerializer(serializers.Serializer):
    project = serializers.CharField(allow_null=True)
    cost_code = serializers.CharField(allow_null=True)


class _EnvelopeSerializer(serializers.Serializer):
    date_from = serializers.DateField(allow_null=True)
    date_to = serializers.DateField(allow_null=True)
    generated_at = serializers.DateTimeField()
    filters = FinanceAnalyticsFiltersSerializer()


class FinanceProjectRowSerializer(serializers.Serializer):
    project_id = serializers.CharField()
    project_name = serializers.CharField()
    project_code = serializers.CharField()
    project_status = serializers.CharField()
    currency = serializers.CharField()
    budget_id = serializers.CharField(allow_null=True)
    total_budget = serializers.CharField()
    current_budget = serializers.CharField()
    contingency = serializers.CharField()
    approved_changes = serializers.CharField()
    committed = serializers.CharField()
    accrual = serializers.CharField()
    actual = serializers.CharField()
    paid = serializers.CharField()
    invoiced = serializers.CharField()
    invoice_paid = serializers.CharField()
    outstanding = serializers.CharField()
    etc = serializers.CharField()
    eac = serializers.CharField()
    vac = serializers.CharField()
    etc_method = serializers.CharField()
    effective_etc_method = serializers.CharField()
    variance_percent = serializers.CharField()
    at_risk = serializers.BooleanField()


class FinanceTotalsSerializer(serializers.Serializer):
    total_budget = serializers.CharField()
    current_budget = serializers.CharField()
    contingency = serializers.CharField()
    approved_changes = serializers.CharField()
    committed = serializers.CharField()
    accrual = serializers.CharField()
    actual = serializers.CharField()
    paid = serializers.CharField()
    invoiced = serializers.CharField()
    invoice_paid = serializers.CharField()
    outstanding = serializers.CharField()
    etc = serializers.CharField()
    eac = serializers.CharField()
    vac = serializers.CharField()
    variance_percent = serializers.CharField()
    projects = serializers.IntegerField()
    projects_at_risk = serializers.IntegerField()


class FinancePortfolioSerializer(_EnvelopeSerializer):
    cached = serializers.BooleanField()
    totals = FinanceTotalsSerializer()
    projects = FinanceProjectRowSerializer(many=True)


class FinanceCostCodeRowSerializer(serializers.Serializer):
    cost_code_id = serializers.CharField()
    code = serializers.CharField()
    name = serializers.CharField()
    category_id = serializers.CharField(allow_null=True)
    budget = serializers.CharField()
    contingency = serializers.CharField()
    committed = serializers.CharField()
    accrual = serializers.CharField()
    actual = serializers.CharField()
    paid = serializers.CharField()
    etc = serializers.CharField()
    eac = serializers.CharField()
    vac = serializers.CharField()
    variance_percent = serializers.CharField()


class FinanceProjectAnalyticsSerializer(_EnvelopeSerializer):
    project = FinanceProjectRowSerializer(allow_null=True)
    totals = FinanceTotalsSerializer()
    cost_codes = FinanceCostCodeRowSerializer(many=True)


class FinanceBudgetAnalyticsSerializer(_EnvelopeSerializer):
    budgets = serializers.ListField(child=serializers.DictField())
    by_cost_code = FinanceCostCodeRowSerializer(many=True)
    by_category = serializers.ListField(child=serializers.DictField())


class FinanceCommitmentAnalyticsSerializer(_EnvelopeSerializer):
    count = serializers.IntegerField()
    original_amount = serializers.CharField()
    current_amount = serializers.CharField()
    released_amount = serializers.CharField()
    open_amount = serializers.CharField()
    by_source = serializers.ListField(child=serializers.DictField())
    by_status = serializers.ListField(child=serializers.DictField())


class FinanceActualsAnalyticsSerializer(_EnvelopeSerializer):
    count = serializers.IntegerField()
    total = serializers.CharField()
    by_cost_code = serializers.ListField(child=serializers.DictField())
    by_month = serializers.ListField(child=serializers.DictField())


class FinanceInvoiceAnalyticsSerializer(_EnvelopeSerializer):
    count = serializers.IntegerField()
    invoiced = serializers.CharField()
    paid = serializers.CharField()
    outstanding = serializers.CharField()
    unapproved_count = serializers.IntegerField()
    overdue_count = serializers.IntegerField()
    overdue_outstanding = serializers.CharField()
    without_purchase_order = serializers.IntegerField()
    by_status = serializers.ListField(child=serializers.DictField())


class FinanceCashFlowSerializer(_EnvelopeSerializer):
    months = serializers.ListField(child=serializers.DictField())
    invoiced = serializers.CharField()
    due = serializers.CharField()
    paid = serializers.CharField()


class FinanceVarianceSerializer(_EnvelopeSerializer):
    threshold_percent = serializers.CharField()
    totals = FinanceTotalsSerializer()
    projects = FinanceProjectRowSerializer(many=True)
    high_variance_projects = serializers.ListField(child=serializers.CharField())


class FinanceChangeOrderAnalyticsSerializer(_EnvelopeSerializer):
    count = serializers.IntegerField()
    cost_impact = serializers.CharField()
    applied_count = serializers.IntegerField()
    applied_cost_impact = serializers.CharField()
    applied_schedule_impact_days = serializers.IntegerField()
    by_type = serializers.ListField(child=serializers.DictField())
    by_status = serializers.ListField(child=serializers.DictField())


class FinanceAlertsSerializer(_EnvelopeSerializer):
    count = serializers.IntegerField()
    by_code = serializers.DictField(child=serializers.IntegerField())
    alerts = serializers.ListField(child=serializers.DictField())


# =============================================================================
# View-ҳо
# =============================================================================
class _BaseFinanceAnalyticsView(APIView):
    """Асоси ҳамаи endpoint-ҳо: иҷозати ягона + ҳалли филтрҳо + даъвати ҳисоб."""

    # `advanced_analytics` дар паҳлӯи дарвозаи МОДУЛ: нархнома `professional`-ро
    # маҳз бо «Ҳамаи модулҳо, содирот ва ТАҲЛИЛИ АМИҚ» мефурӯшад, дар ҳоле ки
    # `starter` модулҳои худро пурра мегирад. Сабаби пурра — docstring-и
    # `RequiresAdvancedAnalytics`.
    permission_classes = [HasPermission, RequiresFeature, RequiresAdvancedAnalytics]
    required_feature = Feature.FINANCE
    required_permission = analytics.VIEW_PERMISSION
    #: Функсияи ҳисоб аз ``services_analytics`` — зерсинф ҳатман эълон мекунад.
    compute: ClassVar[Any] = None
    #: Оё ``?project=`` ҳатмист (танҳо барои endpoint-и як лоиҳа).
    require_project: ClassVar[bool] = False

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
        мекард, ки лоиҳаи бо ин ID ВУҶУД ДОРАД. Лоиҳаи ширкати бегона ва
        лоиҳаи ҳамин ширкат, вале берун аз таъиноти корбар, бояд ЯК ҷавоб
        диҳанд.

        Далели зинда, ки ин банд мебандад: то ин ислоҳ
        ``/finance/analytics/project/?project=<лоиҳаи бегона>`` барои мудири
        лоиҳа **200** бо рақамҳои ҳамон лоиҳа медод.
        """
        project = self._resolve(Project, raw_id)
        if project is not None and not authz.scope_contains(scope, project.pk):
            raise err.NotFound()
        return project

    def build_query(self, request: Request) -> analytics.AnalyticsQuery:
        params = FinanceAnalyticsQuerySerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        data = params.validated_data
        if self.require_project and data.get("project") is None:
            raise err.ValidationError(
                "Барои ин ҳисобот лоиҳа ҳатмист.", details={"field": "project"}
            )
        scope = self.project_scope()
        return analytics.build_query(
            request.company,
            date_from=data.get("date_from"),
            date_to=data.get("date_to"),
            project=self._resolve_project(data.get("project"), scope),
            cost_code=self._resolve(CostCode, data.get("cost_code")),
            project_scope=scope,
        )

    def _respond(self, request: Request) -> Response:
        return Response(type(self).compute(self.build_query(request)))


class FinancePortfolioAnalyticsView(_BaseFinanceAnalyticsView):
    """``GET /finance/analytics/portfolio/`` — ҳамаи лоиҳаҳо (кэшдор)."""

    @extend_schema(
        tags=[TAG],
        parameters=[FinanceAnalyticsQuerySerializer],
        responses=FinancePortfolioSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Майдони ``cached`` кӯҳнагии эҳтимолиро ошкоро нишон медиҳад."""
        return Response(analytics.portfolio(self.build_query(request), use_cache=True))


class FinanceProjectAnalyticsView(_BaseFinanceAnalyticsView):
    """``GET /finance/analytics/project/?project=<id>`` — як лоиҳа + кодҳо."""

    compute = staticmethod(analytics.project_analytics)
    require_project = True

    @extend_schema(
        tags=[TAG],
        parameters=[FinanceAnalyticsQuerySerializer],
        responses=FinanceProjectAnalyticsSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Бе ``?project=`` ин ҷавоб маънои «портфел» медод — 400, на ҳама."""
        return self._respond(request)


class FinanceBudgetAnalyticsView(_BaseFinanceAnalyticsView):
    """``GET /finance/analytics/budget/`` — аз рӯи коди хароҷот ва категория."""

    compute = staticmethod(analytics.budget_analytics)

    @extend_schema(
        tags=[TAG],
        parameters=[FinanceAnalyticsQuerySerializer],
        responses=FinanceBudgetAnalyticsSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Танҳо версияи ``approved`` — сатри draft план нест."""
        return self._respond(request)


class FinanceCommitmentAnalyticsView(_BaseFinanceAnalyticsView):
    """``GET /finance/analytics/commitments/`` — аз рӯи манбаъ ва ҳолат."""

    compute = staticmethod(analytics.commitment_analytics)

    @extend_schema(
        tags=[TAG],
        parameters=[FinanceAnalyticsQuerySerializer],
        responses=FinanceCommitmentAnalyticsSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """``cancelled`` ҳисоб намешавад — ваъдаи бекоршуда пул нест."""
        return self._respond(request)


class FinanceActualsAnalyticsView(_BaseFinanceAnalyticsView):
    """``GET /finance/analytics/actuals/`` — аз рӯи коди хароҷот ва моҳ."""

    compute = staticmethod(analytics.actuals_analytics)

    @extend_schema(
        tags=[TAG],
        parameters=[FinanceAnalyticsQuerySerializer],
        responses=FinanceActualsAnalyticsSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Танҳо ченаки ``actual`` — ниг. docstring-и service."""
        return self._respond(request)


class FinanceInvoiceAnalyticsView(_BaseFinanceAnalyticsView):
    """``GET /finance/analytics/invoices/`` — ҳолат, мӯҳлатгузашта, қарз."""

    compute = staticmethod(analytics.invoice_analytics)

    @extend_schema(
        tags=[TAG],
        parameters=[FinanceAnalyticsQuerySerializer],
        responses=FinanceInvoiceAnalyticsSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """``overdue`` аз ``today``-и дархост ҳисоб мешавад, на аз кэш."""
        return self._respond(request)


class FinanceCashFlowAnalyticsView(_BaseFinanceAnalyticsView):
    """``GET /finance/analytics/cash-flow/`` — моҳонаи портфел."""

    compute = staticmethod(analytics.cash_flow_analytics)

    @extend_schema(
        tags=[TAG],
        parameters=[FinanceAnalyticsQuerySerializer],
        responses=FinanceCashFlowSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Се сатр (invoiced/due/paid) ҶУДОанд ва ҷамъ намешаванд."""
        return self._respond(request)


class FinanceVarianceAnalyticsView(_BaseFinanceAnalyticsView):
    """``GET /finance/analytics/variance/`` — лоиҳаҳо аз рӯи VAC."""

    compute = staticmethod(analytics.variance_analytics)

    @extend_schema(
        tags=[TAG],
        parameters=[FinanceAnalyticsQuerySerializer],
        responses=FinanceVarianceSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Бадтарин (VAC-и хурдтарин) аввал — рӯйхати кории роҳбар."""
        return self._respond(request)


class FinanceChangeOrderAnalyticsView(_BaseFinanceAnalyticsView):
    """``GET /finance/analytics/change-orders/`` — аз рӯи навъ ва ҳолат."""

    compute = staticmethod(analytics.change_order_analytics)

    @extend_schema(
        tags=[TAG],
        parameters=[FinanceAnalyticsQuerySerializer],
        responses=FinanceChangeOrderAnalyticsSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """``applied_*`` танҳо ``implemented``-ро мешуморад — ваъда не, факт."""
        return self._respond(request)


class FinanceAlertsView(_BaseFinanceAnalyticsView):
    """``GET /finance/analytics/alerts/`` — ҳамаи нӯҳ навъи огоҳӣ."""

    compute = staticmethod(analytics.alerts)

    @extend_schema(
        tags=[TAG],
        parameters=[FinanceAnalyticsQuerySerializer],
        responses=FinanceAlertsSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Ҳамон таърифҳое, ки Celery ҳангоми фиристодани огоҳинома мехонад."""
        return self._respond(request)


#: Роҳҳои СОБИТ — ``urls.py`` онҳоро ПЕШ аз ``router.urls`` дохил мекунад.
ANALYTICS_URLPATTERNS = [
    path(
        "analytics/portfolio/",
        FinancePortfolioAnalyticsView.as_view(),
        name="finance-analytics-portfolio",
    ),
    path(
        "analytics/project/",
        FinanceProjectAnalyticsView.as_view(),
        name="finance-analytics-project",
    ),
    path(
        "analytics/budget/",
        FinanceBudgetAnalyticsView.as_view(),
        name="finance-analytics-budget",
    ),
    path(
        "analytics/commitments/",
        FinanceCommitmentAnalyticsView.as_view(),
        name="finance-analytics-commitments",
    ),
    path(
        "analytics/actuals/",
        FinanceActualsAnalyticsView.as_view(),
        name="finance-analytics-actuals",
    ),
    path(
        "analytics/invoices/",
        FinanceInvoiceAnalyticsView.as_view(),
        name="finance-analytics-invoices",
    ),
    path(
        "analytics/cash-flow/",
        FinanceCashFlowAnalyticsView.as_view(),
        name="finance-analytics-cash-flow",
    ),
    path(
        "analytics/variance/",
        FinanceVarianceAnalyticsView.as_view(),
        name="finance-analytics-variance",
    ),
    path(
        "analytics/change-orders/",
        FinanceChangeOrderAnalyticsView.as_view(),
        name="finance-analytics-change-orders",
    ),
    path(
        "analytics/alerts/",
        FinanceAlertsView.as_view(),
        name="finance-analytics-alerts",
    ),
]
