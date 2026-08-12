"""API-и мизи кории роҳбарият (Phase 10.3/10.4).

Ҳамон қарордоди ``apps/warehouse/views_analytics.py``: ``APIView``-и бе
захира, ``HasPermission``, ҳалли филтрҳо бо 404-и ягона ва serializer-ҳо
ТАНҲО барои схемаи OpenAPI.

*** ЧАРО ҶАВОБҲО ``DictField``-и ОЗОД ДОРАНД ***

Набори майдонҳои сатри лоиҳа ба ИҶОЗАТ вобаста аст (§107): корбари бе
``executive.view_financial`` майдонҳои буҷетро умуман намебинад. Схемаи
собит ин ҷо дурӯғ мебуд — он ба мизоҷ ваъда медод, ки ``budget`` ҳамеша
ҳаст. Бинобар ин майдонҳои устувор ошкоро эълон мешаванд ва бахши тағйирёбанда
ҳамчун ``DictField`` меояд, бо эзоҳи ошкор дар ``description``.
"""

from __future__ import annotations

from typing import Any, ClassVar

from django.urls import path
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common import exceptions as err
from apps.common.permissions_drf import HasPermission
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_dashboard as dashboards
from . import services_engine as engine
from .kpi_registry import KPI_DOMAINS
from .models_portfolio import ProjectPortfolio

__all__ = [
    "EXECUTIVE_DASHBOARD_URLPATTERNS",
    "ExecutiveActionRequiredView",
    "ExecutiveCompanyKPIView",
    "ExecutiveDashboardView",
    "ExecutivePortfolioKPIView",
    "ExecutiveProjectCompareView",
    "ExecutiveProjectDetailView",
    "ExecutiveProjectKPIView",
    "ExecutiveProjectListView",
]

EXECUTIVE_TAG = "executive"
VIEW_PERMISSION = "executive.view"
_PERMISSION_DENY_ALL = "executive.__unmapped_action__"


# =============================================================================
# Serializer-ҳо (танҳо барои схемаи OpenAPI)
# =============================================================================
class ExecutiveQueryParamsSerializer(serializers.Serializer):
    """Филтрҳои умумии ҳамаи endpoint-ҳои Марказ — ҳамаашон ихтиёрӣ."""

    period = serializers.ChoiceField(
        choices=[(code, code) for code in engine.PERIOD_CODES], required=False
    )
    date_from = serializers.DateField(required=False)
    date_to = serializers.DateField(required=False)
    project = serializers.UUIDField(required=False)
    portfolio = serializers.UUIDField(required=False)


class PeriodSerializer(serializers.Serializer):
    code = serializers.CharField()
    date_from = serializers.DateField()
    date_to = serializers.DateField()


class HealthDimensionSerializer(serializers.Serializer):
    code = serializers.CharField()
    status = serializers.CharField()
    points = serializers.IntegerField()
    reason_key = serializers.CharField()
    detail = serializers.DictField()


class HealthSerializer(serializers.Serializer):
    status = serializers.CharField()
    system_status = serializers.CharField()
    score = serializers.IntegerField()
    blocking_dimensions = serializers.ListField(child=serializers.CharField())
    dimensions = HealthDimensionSerializer(many=True)
    override = serializers.DictField(allow_null=True)


class DashboardCardSerializer(serializers.Serializer):
    code = serializers.CharField()
    value = serializers.CharField()
    unit = serializers.CharField()


class ExecutiveDashboardSerializer(serializers.Serializer):
    generated_at = serializers.DateTimeField()
    period = PeriodSerializer()
    cached = serializers.BooleanField()
    cards = DashboardCardSerializer(many=True)
    projects = serializers.IntegerField()
    health = serializers.DictField(child=serializers.IntegerField())
    totals = serializers.DictField(
        help_text="Набори калидҳо ба иҷозати дархосткунанда вобаста аст (§107)."
    )
    last_refreshed = serializers.DateField(allow_null=True)


class ActionItemSerializer(serializers.Serializer):
    code = serializers.CharField()
    severity = serializers.CharField()
    impact = serializers.CharField()
    count = serializers.IntegerField()
    reason_key = serializers.CharField()
    project_id = serializers.CharField()
    project_code = serializers.CharField()
    project_name = serializers.CharField()
    source_link = serializers.DictField()
    priority = serializers.CharField()
    priority_inputs = serializers.DictField()


class ActionRequiredSerializer(serializers.Serializer):
    generated_at = serializers.DateTimeField()
    period = PeriodSerializer()
    count = serializers.IntegerField()
    items = ActionItemSerializer(many=True)


class ExecutiveProjectListSerializer(serializers.Serializer):
    generated_at = serializers.DateTimeField()
    period = PeriodSerializer()
    count = serializers.IntegerField()
    projects = serializers.ListField(
        child=serializers.DictField(),
        help_text="Ҳар сатр майдони ``health`` ва KPI-и лоиҳа дорад; набори "
        "калидҳо ба иҷозат вобаста аст (§107).",
    )


class ExecutiveProjectDetailSerializer(serializers.Serializer):
    generated_at = serializers.DateTimeField()
    period = PeriodSerializer()
    project = serializers.DictField()
    health = HealthSerializer()
    sections = serializers.DictField(
        help_text="Бахшҳо: finance, progress, schedule, quality, procurement, "
        "sales, workforce, customers. Бахши манъшуда умуман нест."
    )
    action_required = ActionItemSerializer(many=True)


class ExecutiveCompareSerializer(serializers.Serializer):
    generated_at = serializers.DateTimeField()
    period = PeriodSerializer()
    columns = serializers.ListField(child=serializers.CharField())
    projects = serializers.ListField(child=serializers.DictField())


class KPIValueSerializer(serializers.Serializer):
    code = serializers.CharField()
    name_key = serializers.CharField()
    domain = serializers.CharField()
    unit = serializers.CharField()
    direction = serializers.CharField()
    value = serializers.CharField(allow_null=True)
    previous = serializers.CharField(allow_null=True)
    delta = serializers.CharField(allow_null=True)
    delta_percent = serializers.CharField(allow_null=True)
    target = serializers.DictField(allow_null=True)
    status = serializers.CharField()
    # ``source`` номи атрибути дохилии ``serializers.Field`` аст, бинобар ин
    # эълони он аз рӯи навъ бо синфи асосӣ бархӯрд мекунад. Номи майдон
    # ҚАРОРДОДИ ОММАВӢ аст ва иваз намешавад (ҳамон ҳолати
    # ``crm/serializers_analytics.py``).
    source = serializers.CharField(allow_null=True)  # type: ignore[assignment]


class KPIValueListSerializer(serializers.Serializer):
    generated_at = serializers.DateTimeField()
    period = PeriodSerializer()
    cached = serializers.BooleanField()
    count = serializers.IntegerField()
    kpis = KPIValueSerializer(many=True)


# =============================================================================
# Асоси view-ҳо
# =============================================================================
class _BaseExecutiveView(APIView):
    """Дарвозаи ягона: иҷозат + сохтани ``ExecutiveQuery``.

    ``APIView`` атрибути ``action`` надорад, бинобар ин иҷозат аз рӯи МЕТОД
    ҳал мешавад ва методи ношинос коди бесоҳиб мегирад — ҳамон қоидаи
    «пешфарз рад кун»-и ``views_foundation``.
    """

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.EXECUTIVE
    _METHOD_PERMISSIONS: ClassVar[dict[str, str]] = {
        "GET": VIEW_PERMISSION,
        "HEAD": VIEW_PERMISSION,
        "OPTIONS": VIEW_PERMISSION,
    }

    def get_required_permission(self, request: Request) -> str:
        return self._METHOD_PERMISSIONS.get(request.method or "", _PERMISSION_DENY_ALL)

    def build_query(self, request: Request, **overrides: Any) -> engine.ExecutiveQuery:
        params = ExecutiveQueryParamsSerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        data = params.validated_data
        return engine.build_query(
            request.company,
            membership=request.membership,
            period=overrides.get("period", data.get("period")),
            date_from=data.get("date_from"),
            date_to=data.get("date_to"),
            project=overrides.get("project", self._project(request, data.get("project"))),
            portfolio=overrides.get("portfolio", self._portfolio(request, data.get("portfolio"))),
        )

    def _project(self, request: Request, raw_id):
        if raw_id is None:
            return None
        from apps.projects.models import Project

        # ``for_company`` ҳатмист: лоиҳаи ширкати бегона бояд ҲАМОН 404-ро
        # гирад, на ``EXECUTIVE_WRONG_TENANT`` — ҷавоби гуногун худаш
        # мегуфт «чунин лоиҳа вуҷуд дорад» (тести cross-tenant).
        project = Project.objects.for_company(request.company).filter(pk=raw_id).first()
        if project is None:
            raise err.ExecutiveProjectNotFound(details={"project": str(raw_id)})
        return project

    def _portfolio(self, request: Request, raw_id):
        if raw_id is None:
            return None
        portfolio = ProjectPortfolio.objects.for_company(request.company).filter(pk=raw_id).first()
        if portfolio is None:
            raise err.ExecutivePortfolioNotFound(details={"portfolio": str(raw_id)})
        return portfolio


# =============================================================================
# 10.3 — Мизи корӣ
# =============================================================================
class ExecutiveDashboardView(_BaseExecutiveView):
    """``GET /executive/dashboard/`` — ҷамъбасти САБУК (§24, §95)."""

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        summary="Мизи кории роҳбарият — кортҳо ва саломатии портфел",
        parameters=[ExecutiveQueryParamsSerializer],
        responses={200: ExecutiveDashboardSerializer},
    )
    def get(self, request: Request) -> Response:
        return Response(dashboards.dashboard(self.build_query(request)))


class ExecutiveActionRequiredView(_BaseExecutiveView):
    """``GET /executive/dashboard/action-required/`` — §26, §27."""

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        summary="Масъалаҳои талаби амал бо афзалияти ФОРМУЛАВӢ",
        parameters=[ExecutiveQueryParamsSerializer],
        responses={200: ActionRequiredSerializer},
    )
    def get(self, request: Request) -> Response:
        query = self.build_query(request)
        rows = engine.project_kpi_rows(query, use_cache=True)
        items = dashboards.action_required(query, rows)
        return Response(
            {
                "generated_at": query.now,
                "period": engine.period_echo(query),
                "count": len(items),
                "items": items,
            }
        )


class ExecutiveProjectListView(_BaseExecutiveView):
    """``GET /executive/projects/`` — §91."""

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        summary="Лоиҳаҳо бо саломатӣ ва KPI-и асосӣ",
        operation_id="executive_projects_list",
        parameters=[ExecutiveQueryParamsSerializer],
        responses={200: ExecutiveProjectListSerializer},
    )
    def get(self, request: Request) -> Response:
        return Response(dashboards.project_list(self.build_query(request)))


class ExecutiveProjectCompareView(_BaseExecutiveView):
    """``GET /executive/projects/compare/?ids=a,b,c`` — §22."""

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        summary="Муқоисаи 2–10 лоиҳа дар як ҷадвал",
        parameters=[
            ExecutiveQueryParamsSerializer,
            OpenApiParameter("ids", str, description="ID-ҳои лоиҳа бо вергул"),
        ],
        responses={200: ExecutiveCompareSerializer},
    )
    def get(self, request: Request) -> Response:
        raw = request.query_params.get("ids") or ""
        ids = [item.strip() for item in raw.split(",") if item.strip()]
        return Response(dashboards.projects_compare(self.build_query(request), ids))


class ExecutiveProjectDetailView(_BaseExecutiveView):
    """``GET /executive/projects/{project_id}/`` — §129, §130."""

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        summary="Тафсилоти як лоиҳа бо бахшҳои ҷудо",
        operation_id="executive_project_detail",
        parameters=[ExecutiveQueryParamsSerializer],
        responses={200: ExecutiveProjectDetailSerializer},
    )
    def get(self, request: Request, project_id=None) -> Response:
        project = self._project(request, project_id)
        query = self.build_query(request, project=project)
        return Response(dashboards.project_detail(query, str(project.pk)))


# =============================================================================
# 10.4 — KPI бо қиматҳои ВОҚЕӢ
# =============================================================================
class _BaseKPIView(_BaseExecutiveView):
    def _respond(self, query: engine.ExecutiveQuery, request: Request) -> Response:
        raw = request.query_params.get("domain") or ""
        domains = tuple(item.strip() for item in raw.split(",") if item.strip())
        unknown = [item for item in domains if item not in KPI_DOMAINS]
        if unknown:
            raise err.ValidationError(details={"domain": unknown})
        cached = engine.is_cached(query)
        items = engine.kpi_values(query, domains=domains or None, use_cache=True)
        return Response(
            {
                "generated_at": query.now,
                "period": engine.period_echo(query),
                "cached": cached,
                "count": len(items),
                "kpis": items,
            }
        )


class ExecutiveCompanyKPIView(_BaseKPIView):
    """``GET /executive/kpis/values/`` — KPI-и тамоми доираи дастрас."""

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        summary="Қиматҳои KPI бо муқоисаи давраи гузашта",
        parameters=[
            ExecutiveQueryParamsSerializer,
            OpenApiParameter("domain", str, description="Доменҳои KPI бо вергул"),
        ],
        responses={200: KPIValueListSerializer},
    )
    def get(self, request: Request) -> Response:
        return self._respond(self.build_query(request), request)


class ExecutiveProjectKPIView(_BaseKPIView):
    """``GET /executive/projects/{project_id}/kpis/``."""

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        summary="KPI-и як лоиҳа",
        parameters=[
            ExecutiveQueryParamsSerializer,
            OpenApiParameter("domain", str, description="Доменҳои KPI бо вергул"),
        ],
        responses={200: KPIValueListSerializer},
    )
    def get(self, request: Request, project_id=None) -> Response:
        project = self._project(request, project_id)
        return self._respond(self.build_query(request, project=project), request)


class ExecutivePortfolioKPIView(_BaseKPIView):
    """``GET /executive/portfolios/{portfolio_id}/kpis/``."""

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        summary="KPI-и як портфел",
        parameters=[
            ExecutiveQueryParamsSerializer,
            OpenApiParameter("domain", str, description="Доменҳои KPI бо вергул"),
        ],
        responses={200: KPIValueListSerializer},
    )
    def get(self, request: Request, portfolio_id=None) -> Response:
        portfolio = self._portfolio(request, portfolio_id)
        return self._respond(self.build_query(request, portfolio=portfolio), request)


#: Роҳҳои СОБИТ. Тартиб муҳим: ``projects/compare/`` ҲАТМАН пеш аз
#: ``projects/<project_id>/`` меистад, вагарна ``compare`` ҳамчун ID хонда
#: мешавад (доми Phase 4/5).
EXECUTIVE_DASHBOARD_URLPATTERNS = [
    path("dashboard/", ExecutiveDashboardView.as_view(), name="executive-dashboard"),
    path(
        "dashboard/action-required/",
        ExecutiveActionRequiredView.as_view(),
        name="executive-action-required",
    ),
    path("projects/compare/", ExecutiveProjectCompareView.as_view(), name="executive-compare"),
    path("projects/", ExecutiveProjectListView.as_view(), name="executive-projects"),
    path(
        "projects/<uuid:project_id>/",
        ExecutiveProjectDetailView.as_view(),
        name="executive-project-detail",
    ),
    path(
        "projects/<uuid:project_id>/kpis/",
        ExecutiveProjectKPIView.as_view(),
        name="executive-project-kpis",
    ),
    path(
        "portfolios/<uuid:portfolio_id>/kpis/",
        ExecutivePortfolioKPIView.as_view(),
        name="executive-portfolio-kpis",
    ),
    path("kpis/values/", ExecutiveCompanyKPIView.as_view(), name="executive-kpi-values"),
]
