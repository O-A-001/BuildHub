"""API-и dashboard, analytics ва timeline-и сохтмон (Phase 5.9).

*** ЧАРО РОҲҲО ИН ҶО ЭЪЛОН МЕШАВАНД, ВАЛЕ САБТ НЕ ***

``apps/construction/urls.py`` ба оркестратор тааллуқ дорад (ҳашт агент якҷоя
кор мекунанд). Ҳамон намунаи ``views_schedule.SCHEDULE_URLPATTERNS`` такрор
мешавад: ин модул рӯйхати тайёри ``ANALYTICS_URLPATTERNS``-ро содир мекунад ва
оркестратор онро ЯК сатр дохил мекунад.

ТАРТИБ МУҲИМ АСТ: ``analytics/...`` ва ``timeline/`` сегментҳои СОБИТанд ва
бояд ПЕШ аз ``router.urls`` истанд, вагарна ``DefaultRouter`` калимаи
``analytics``-ро ҳамчун ``pk``-и яке аз ViewSet-ҳо мегирад ва саҳифаи
dashboard 404 мегирад — маҳз ҳамон камбудии ``filter-options``-и Phase 4.

*** ЧАРО ``APIView``, НА ``ViewSet`` ***

Ҳашт endpoint-и analytics ҳеҷ захира надоранд: на ``pk``, на ``create``, на
``list``-и модел. ``ViewSet`` барои онҳо router, basename ва ``detail=False``
талаб мекард ва URL-и ``analytics/summary/`` танҳо ҳамчун ``@action``-и як
захираи сохта ба даст меомад. ``APIView`` ҳамон қарордоди иҷозат
(``HasPermission`` + ``required_permission``) ва ҳамон коркарди хаторо мегирад,
вале бе захираи қалбакӣ.

*** ЧАРО ИСТИНОДҲОИ ФИЛТР ДАР VIEW ҲАЛ МЕШАВАНД ***

``project``/``building``/``phase``/``work_package``/``manager`` аз ҳамон tenant
хонда мешаванд ва ID-и бегона 404 медиҳад, на натиҷаи ХОЛИИ гумроҳкунанда.
Агар ҳалли истинод дар қабати service мебуд, ҳар даъвати дохилӣ (Celery,
экспорт) низ маҷбур мешуд объекти пурраро бор кунад — ба service танҳо ID
лозим аст.
"""

from __future__ import annotations

from typing import Any, ClassVar

from django.urls import path
from drf_spectacular.utils import extend_schema
from rest_framework import generics
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common import exceptions as err
from apps.common.mixins import TenantScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.projects.models import Project
from apps.properties.models import Building
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresAdvancedAnalytics, RequiresFeature

from . import services_analytics as analytics
from .models import ConstructionStatusHistory, WorkBreakdownNode
from .serializers_analytics import (
    ConstructionAnalyticsQuerySerializer,
    ConstructionDailyReportAnalyticsSerializer,
    ConstructionDefectAnalyticsSerializer,
    ConstructionDocumentAnalyticsSerializer,
    ConstructionInspectionAnalyticsSerializer,
    ConstructionProgressAnalyticsSerializer,
    ConstructionScheduleAnalyticsSerializer,
    ConstructionSummarySerializer,
    ConstructionTaskAnalyticsSerializer,
    ConstructionTimelineEventSerializer,
    ConstructionTimelineQuerySerializer,
)

TAG = "construction-analytics"


class _AnalyticsQueryMixin:
    """Ҳалли филтрҳо ва сохтани ``AnalyticsQuery`` — ЯК ҷо барои нӯҳ endpoint."""

    request: Any
    #: Serializer-и филтрҳо; timeline варианти васеътари худро дорад.
    query_serializer: ClassVar[Any] = ConstructionAnalyticsQuerySerializer

    def _resolve(self, model: Any, raw_id: Any) -> Any:
        """Истиноди tenant-дор; ID-и бегона ё нобуда → 404.

        Ҳарду ҳолат ЯК ҷавоб медиҳанд: вагарна ҷавоб худаш мавҷудияти захираи
        ширкати бегонаро тасдиқ мекард (қарордоди 06-api/errors.md §14).
        """
        if raw_id is None:
            return None
        row = model.objects.for_company(self.request.company).filter(pk=raw_id).first()
        if row is None:
            raise err.NotFound()
        return row

    def _resolve_manager(self, raw_id: Any) -> Any:
        """Масъул — ТАНҲО узви ҳамин ширкат.

        Корбар модели tenant-дор нест, бинобар ин ``for_company`` кор
        намекунад: филтр аз рӯи ``Membership`` меравад. Бе ин санҷиш дархост
        бо ID-и корбари бегона ҷавоби холӣ медод ва ҳамон ҷавоб «ин корбар дар
        ин ширкат кор намекунад»-ро тасдиқ мекард.
        """
        if raw_id is None:
            return None
        from apps.memberships.models import Membership

        exists = (
            Membership.objects.for_company(self.request.company).filter(user_id=raw_id).exists()
        )
        if not exists:
            raise err.NotFound()
        return raw_id

    def _resolve_node(self, raw_id: Any) -> WorkBreakdownNode | None:
        return self._resolve(WorkBreakdownNode, raw_id)

    def project_scope(self) -> tuple[Any, ...] | None:
        """Доираи лоиҳаи даъваткунанда — ``None`` = тамоми ширкат."""
        from apps.permissions.services import authz

        return authz.project_scope_ids(getattr(self.request, "membership", None))

    def _resolve_project(self, raw_id: Any, scope: tuple[Any, ...] | None) -> Any:
        """``?project=`` дар доираи даъваткунанда; берун аз доира → **404**.

        *** ЧАРО 404, НА 403 ***
        Ҳамон қарордоди ҷудокунии tenant (06-api/errors.md §14): 403 тасдиқ
        мекард, ки лоиҳаи бо ин ID ВУҶУД ДОРАД. Далели зинда, ки ин банд
        мебандад: то ин ислоҳ ``/construction/analytics/summary/?project=<лоиҳаи
        бегона>`` барои муҳандиси як лоиҳа **200** бо рақамҳои ҳамон лоиҳа медод.
        """
        from apps.permissions.services import authz

        project = self._resolve(Project, raw_id)
        if project is not None and not authz.scope_contains(scope, project.pk):
            raise err.NotFound()
        return project

    def build_query(self, request: Request) -> tuple[analytics.AnalyticsQuery, dict[str, Any]]:
        params = type(self).query_serializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        data = params.validated_data
        scope = self.project_scope()
        query = analytics.build_query(
            request.company,
            date_from=data.get("date_from"),
            date_to=data.get("date_to"),
            project=self._resolve_project(data.get("project"), scope),
            building=self._resolve(Building, data.get("building")),
            phase=self._resolve_node(data.get("phase")),
            work_package=self._resolve_node(data.get("work_package")),
            manager=self._resolve_manager(data.get("manager")),
            status=data.get("status", ""),
            severity=data.get("severity", ""),
            project_scope=scope,
        )
        return query, data

    def permission_checker(self) -> Any:
        """Callable-и иҷозат барои қабати service (бе объекти ``request``)."""
        from apps.permissions.services import authz

        membership = self.request.membership
        return lambda code: bool(authz.has_permission(membership, code))


class _BaseAnalyticsView(_AnalyticsQueryMixin, APIView):
    """Асоси ҳашт endpoint: иҷозати ягона + даъвати функсияи ҳисоб."""

    # `advanced_analytics` дар паҳлӯи дарвозаи МОДУЛ: нархнома `professional`-ро
    # маҳз бо «Ҳамаи модулҳо, содирот ва ТАҲЛИЛИ АМИҚ» мефурӯшад, дар ҳоле ки
    # `starter` модулҳои худро пурра мегирад. Сабаби пурра — docstring-и
    # `RequiresAdvancedAnalytics`.
    permission_classes = [HasPermission, RequiresFeature, RequiresAdvancedAnalytics]
    required_feature = Feature.CONSTRUCTION
    required_permission = analytics.VIEW_PERMISSION
    #: Функсияи ҳисоб аз ``services_analytics`` — зерсинф ҳатман эълон мекунад.
    compute: ClassVar[Any] = None

    def _respond(self, request: Request) -> Response:
        query, _data = self.build_query(request)
        return Response(type(self).compute(query))


class ConstructionAnalyticsSummaryView(_BaseAnalyticsView):
    """``GET /construction/analytics/summary/`` — сарлавҳаи dashboard.

    Ягона endpoint-и КЭШШАВАНДА: он дар ҳар кушодани саҳифа зада мешавад ва
    даҳ aggregate мебарад. Калид tenant-aware аст ва TTL кӯтоҳ (ниг.
    ``services_analytics.summary_cache_key``); майдони ``cached`` ба клиент
    ошкоро мегӯяд, ки рақамҳо аз кэш омадаанд.
    """

    @extend_schema(
        tags=[TAG],
        parameters=[ConstructionAnalyticsQuerySerializer],
        responses=ConstructionSummarySerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        query, _data = self.build_query(request)
        return Response(analytics.summary(query, use_cache=True))


class ConstructionProgressAnalyticsView(_BaseAnalyticsView):
    """``GET /construction/analytics/progress/`` — нақша бар зидди воқеӣ."""

    compute = staticmethod(analytics.progress)

    @extend_schema(
        tags=[TAG],
        parameters=[ConstructionAnalyticsQuerySerializer],
        responses=ConstructionProgressAnalyticsSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Ҷамъ, trend, тақсимот аз рӯи бино ва марҳила — аз ``ProgressSnapshot``."""
        return self._respond(request)


class ConstructionScheduleAnalyticsView(_BaseAnalyticsView):
    """``GET /construction/analytics/schedule/`` — дар вақт, дер, дар хатар."""

    compute = staticmethod(analytics.schedule)

    @extend_schema(
        tags=[TAG],
        parameters=[ConstructionAnalyticsQuerySerializer],
        responses=ConstructionScheduleAnalyticsSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """``at_risk`` ҳушдор аст: мӯҳлат нагузашт, вале пешгӯӣ лағжид."""
        return self._respond(request)


class ConstructionTaskAnalyticsView(_BaseAnalyticsView):
    """``GET /construction/analytics/tasks/`` — ҳолат, мӯҳлат, вақти тасдиқ."""

    compute = staticmethod(analytics.tasks)

    @extend_schema(
        tags=[TAG],
        parameters=[ConstructionAnalyticsQuerySerializer],
        responses=ConstructionTaskAnalyticsSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """``overdue``/``blocked`` snapshot-и ҲОЗИРАанд, на метрикаи давра."""
        return self._respond(request)


class ConstructionDailyReportAnalyticsView(_BaseAnalyticsView):
    """``GET /construction/analytics/daily-reports/`` — интизом ва захираҳо."""

    compute = staticmethod(analytics.daily_reports)

    @extend_schema(
        tags=[TAG],
        parameters=[ConstructionAnalyticsQuerySerializer],
        responses=ConstructionDailyReportAnalyticsSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """``missing_days`` танҳо лоиҳаҳои ``daily_report_required``-ро мегирад."""
        return self._respond(request)


class ConstructionInspectionAnalyticsView(_BaseAnalyticsView):
    """``GET /construction/analytics/inspections/`` — сифат ва сертификат."""

    compute = staticmethod(analytics.inspections)

    @extend_schema(
        tags=[TAG],
        parameters=[ConstructionAnalyticsQuerySerializer],
        responses=ConstructionInspectionAnalyticsSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Махраҷи ``pass_rate`` танҳо санҷишҳои дорои НАТИҶАи ҳақиқӣ мебошад."""
        return self._respond(request)


class ConstructionDefectAnalyticsView(_BaseAnalyticsView):
    """``GET /construction/analytics/defects/`` — нуқсҳо ва сифати ислоҳ."""

    compute = staticmethod(analytics.defects)

    @extend_schema(
        tags=[TAG],
        parameters=[ConstructionAnalyticsQuerySerializer],
        responses=ConstructionDefectAnalyticsSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Тақсимот аз рӯи категория ва ҷойгиршавӣ — ҳар кадом ЯК пурсиш."""
        return self._respond(request)


class ConstructionDocumentAnalyticsView(_BaseAnalyticsView):
    """``GET /construction/analytics/documents/`` — гардиши ҳуҷҷат."""

    compute = staticmethod(analytics.documents)

    @extend_schema(
        tags=[TAG],
        parameters=[ConstructionAnalyticsQuerySerializer],
        responses=ConstructionDocumentAnalyticsSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """«Мӯҳлат» ду маъно дорад — ҳарду бо номи ошкоро оварда мешаванд."""
        return self._respond(request)


class ConstructionTimelineView(
    _AnalyticsQueryMixin, TenantScopedViewSetMixin, generics.ListAPIView
):
    """``GET /construction/timeline/`` — рӯйдодҳои ЯГОНАИ тамоми домен.

    Манбаъ ``ConstructionStatusHistory`` аст — ҳамон ҷадвали ягонае, ки маҳз
    барои ин савол сохта шудааст (ниг. docstring-и он). Бе он timeline
    ``UNION``-и нӯҳ ҷадвал мешуд ва ҳар домени нав онро аз нав мешикаст.

    Ҷавоб саҳифабандӣ мешавад (``DefaultPageNumberPagination``): таърихи як
    лоиҳа даҳҳо ҳазор сатр дорад ва рӯйхати пурра на танҳо ҷавобро, балки
    браузерро мекушт.
    """

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CONSTRUCTION
    required_permission = analytics.VIEW_PERMISSION
    query_serializer = ConstructionTimelineQuerySerializer
    serializer_class = ConstructionTimelineEventSerializer
    queryset = ConstructionStatusHistory.objects.all()

    def get_queryset(self):
        query, data = self.build_query(self.request)
        return analytics.timeline_queryset(
            super().get_queryset(),
            query,
            has_permission=self.permission_checker(),
            entity_type=data.get("entity_type", ""),
            entity_id=data.get("entity_id"),
        )

    @extend_schema(
        tags=[TAG],
        parameters=[ConstructionTimelineQuerySerializer],
        responses=ConstructionTimelineEventSerializer(many=True),
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Рӯйдодҳо аз нав ба кӯҳна; ҳуҷҷати махфӣ аз рӯйхат хориҷ мешавад."""
        return super().get(request, *args, **kwargs)


#: Роҳҳои СОБИТ — оркестратор онҳоро ПЕШ аз ``router.urls`` дохил мекунад
#: (ниг. docstring-и модул).
ANALYTICS_URLPATTERNS = [
    path(
        "analytics/summary/",
        ConstructionAnalyticsSummaryView.as_view(),
        name="construction-analytics-summary",
    ),
    path(
        "analytics/progress/",
        ConstructionProgressAnalyticsView.as_view(),
        name="construction-analytics-progress",
    ),
    path(
        "analytics/schedule/",
        ConstructionScheduleAnalyticsView.as_view(),
        name="construction-analytics-schedule",
    ),
    path(
        "analytics/tasks/",
        ConstructionTaskAnalyticsView.as_view(),
        name="construction-analytics-tasks",
    ),
    path(
        "analytics/daily-reports/",
        ConstructionDailyReportAnalyticsView.as_view(),
        name="construction-analytics-daily-reports",
    ),
    path(
        "analytics/inspections/",
        ConstructionInspectionAnalyticsView.as_view(),
        name="construction-analytics-inspections",
    ),
    path(
        "analytics/defects/",
        ConstructionDefectAnalyticsView.as_view(),
        name="construction-analytics-defects",
    ),
    path(
        "analytics/documents/",
        ConstructionDocumentAnalyticsView.as_view(),
        name="construction-analytics-documents",
    ),
    path(
        "timeline/",
        ConstructionTimelineView.as_view(),
        name="construction-timeline",
    ),
]
