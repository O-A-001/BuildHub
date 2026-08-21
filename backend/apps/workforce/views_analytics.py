"""API-и analytics-и модули workforce (Phase 8.9).

Ҳамон қарордоди ``apps/finance/views_analytics.py`` (Phase 7):

* ``APIView``, на ``ViewSet`` — endpoint-ҳо захира надоранд; ``HasPermission``
  + ``required_permission`` ҳамон аст;
* роҳҳо ин ҷо ҳамчун ``ANALYTICS_URLPATTERNS`` эълон мешаванд ва дар
  ``apps/workforce/urls.py`` ПЕШ аз ``router.urls`` дохил мегарданд —
  сегменти собити ``analytics/`` набояд ба ``DefaultRouter`` ҳамчун ``pk``
  афтад (дарси Phase 4);
* истиноди филтр дар view ҳал мешавад: ID-и бегона ё нобуда 404 медиҳад,
  на натиҷаи ХОЛИИ гумроҳкунанда;
* serializer-ҳои ҷавоб ТАНҲО барои ҳуҷҷати OpenAPI мебошанд — худи ҷавоб
  ``dict``-и қабати service аст.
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

TAG = "workforce-analytics"


# =============================================================================
# Serializer-ҳо (танҳо барои схемаи OpenAPI)
# =============================================================================
class WorkforceAnalyticsQuerySerializer(serializers.Serializer):
    """Филтрҳои умумии ҳамаи endpoint-ҳо; ҳамаашон ихтиёрӣ."""

    date_from = serializers.DateField(required=False)
    date_to = serializers.DateField(required=False)
    project = serializers.UUIDField(required=False)
    #: Танҳо барои ``attendance`` — рӯзи дархостшаванда.
    date = serializers.DateField(required=False)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        date_from = attrs.get("date_from")
        date_to = attrs.get("date_to")
        if date_from and date_to and date_from > date_to:
            raise serializers.ValidationError({"date_to": "date_to пеш аз date_from аст."})
        return attrs


class _EnvelopeSerializer(serializers.Serializer):
    date_from = serializers.DateField(allow_null=True)
    date_to = serializers.DateField(allow_null=True)
    generated_at = serializers.DateTimeField()
    filters = serializers.DictField()


class WorkforceSummarySerializer(_EnvelopeSerializer):
    cached = serializers.BooleanField()
    active_workers = serializers.IntegerField()
    workers_by_status = serializers.DictField(child=serializers.IntegerField())
    workers_by_employment_type = serializers.ListField(child=serializers.DictField())
    active_teams = serializers.IntegerField()
    active_contractors = serializers.IntegerField()
    on_site_now = serializers.IntegerField()


class WorkforceAttendanceSummarySerializer(_EnvelopeSerializer):
    date = serializers.DateField()
    scheduled = serializers.IntegerField()
    present = serializers.IntegerField()
    late = serializers.IntegerField()
    absent = serializers.IntegerField()
    on_leave = serializers.IntegerField()
    excused = serializers.IntegerField()
    missing_checkout = serializers.IntegerField()
    by_status = serializers.DictField(child=serializers.IntegerField())


class WorkforceHoursSerializer(_EnvelopeSerializer):
    window = serializers.DictField()
    attendance = serializers.DictField()
    timesheets = serializers.DictField()


class WorkforceProjectsSerializer(_EnvelopeSerializer):
    window = serializers.DictField()
    projects = serializers.ListField(child=serializers.DictField())


class WorkforceTradesSerializer(_EnvelopeSerializer):
    trades = serializers.ListField(child=serializers.DictField())


class WorkforceContractorsSerializer(_EnvelopeSerializer):
    contractors = serializers.ListField(child=serializers.DictField())


class WorkforceComplianceSerializer(_EnvelopeSerializer):
    certifications = serializers.DictField()
    documents_available = serializers.BooleanField()
    documents = serializers.DictField(allow_null=True)


class WorkforceProductivitySerializer(_EnvelopeSerializer):
    window = serializers.DictField()
    projects = serializers.ListField(child=serializers.DictField())


class WorkforceLeaveSerializer(_EnvelopeSerializer):
    active = serializers.IntegerField()
    upcoming = serializers.IntegerField()
    pending = serializers.IntegerField()
    by_kind = serializers.ListField(child=serializers.DictField())


# =============================================================================
# View-ҳо
# =============================================================================
class _BaseWorkforceAnalyticsView(APIView):
    """Асоси ҳамаи endpoint-ҳо: иҷозати ягона + ҳалли филтрҳо + даъвати ҳисоб."""

    # `advanced_analytics` дар паҳлӯи дарвозаи МОДУЛ: нархнома `professional`-ро
    # маҳз бо «Ҳамаи модулҳо, содирот ва ТАҲЛИЛИ АМИҚ» мефурӯшад, дар ҳоле ки
    # `starter` модулҳои худро пурра мегирад. Сабаби пурра — docstring-и
    # `RequiresAdvancedAnalytics`.
    permission_classes = [HasPermission, RequiresFeature, RequiresAdvancedAnalytics]
    required_feature = Feature.WORKFORCE
    required_permission = analytics.VIEW_PERMISSION
    #: Функсияи ҳисоб аз ``services_analytics`` — зерсинф ҳатман эълон мекунад.
    compute: ClassVar[Any] = None

    def project_scope(self) -> tuple[Any, ...] | None:
        """Доираи лоиҳаи даъваткунанда — ``None`` = тамоми ширкат.

        Мустақим аз эвалюатори ЯГОНА: қабати мобайнии домен ин ҷо ҳеҷ чиз
        илова намекард ва танҳо як номи дигар барои ҳамон даъват месохт.
        """
        return authz.project_scope_ids(getattr(self.request, "membership", None))

    def _resolve_project(self, raw_id: Any, scope: tuple[Any, ...] | None = None) -> Any:
        """Истиноди tenant-дор ва ДОИРАДОР; бегона/нобуда/берун → ЯК ҷавоби 404.

        *** ЧАРО 404, НА 403 ***
        403 тасдиқ мекард, ки лоиҳаи бо ин ID вуҷуд дорад. Далели зинда:
        то ин ислоҳ ``/workforce/analytics/attendance/?project=<лоиҳаи бегона>``
        барои мудири лоиҳаи дигар **200** бо ҳозирии ҳамон объект медод.
        """
        if raw_id is None:
            return None
        row = Project.objects.for_company(self.request.company).filter(pk=raw_id).first()
        if row is None:
            raise err.NotFound()
        if not authz.scope_contains(scope, row.pk):
            raise err.NotFound()
        return row

    def parse_params(self, request: Request) -> dict[str, Any]:
        params = WorkforceAnalyticsQuerySerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        return params.validated_data

    def build_query(self, request: Request, data: dict[str, Any] | None = None):
        data = self.parse_params(request) if data is None else data
        scope = self.project_scope()
        return analytics.build_query(
            request.company,
            date_from=data.get("date_from"),
            date_to=data.get("date_to"),
            project=self._resolve_project(data.get("project"), scope),
            project_scope=scope,
        )

    def _respond(self, request: Request) -> Response:
        return Response(type(self).compute(self.build_query(request)))


class WorkforceSummaryAnalyticsView(_BaseWorkforceAnalyticsView):
    """``GET /workforce/analytics/summary/`` — тасвири умумӣ (кэшдор)."""

    @extend_schema(
        tags=[TAG],
        parameters=[WorkforceAnalyticsQuerySerializer],
        responses=WorkforceSummarySerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Майдони ``cached`` кӯҳнагии эҳтимолиро ошкоро нишон медиҳад."""
        return Response(analytics.summary(self.build_query(request), use_cache=True))


class WorkforceAttendanceAnalyticsView(_BaseWorkforceAnalyticsView):
    """``GET /workforce/analytics/attendance/?date=`` — тасвири як рӯз."""

    @extend_schema(
        tags=[TAG],
        parameters=[WorkforceAnalyticsQuerySerializer],
        responses=WorkforceAttendanceSummarySerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Бе ``?date=`` рӯзи ҷории маҳаллӣ гирифта мешавад."""
        data = self.parse_params(request)
        query = self.build_query(request, data)
        return Response(analytics.attendance_summary(query, data.get("date")))


class WorkforceHoursAnalyticsView(_BaseWorkforceAnalyticsView):
    """``GET /workforce/analytics/hours/`` — дақиқаҳои оддӣ/изофа."""

    compute = staticmethod(analytics.hours_analytics)

    @extend_schema(
        tags=[TAG],
        parameters=[WorkforceAnalyticsQuerySerializer],
        responses=WorkforceHoursSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Attendance ва timesheets ду манбаи ҶУДОянд — ҷамъ намешаванд."""
        return self._respond(request)


class WorkforceProjectsAnalyticsView(_BaseWorkforceAnalyticsView):
    """``GET /workforce/analytics/projects/`` — roster, ҳозирӣ, соатҳо."""

    compute = staticmethod(analytics.projects_analytics)

    @extend_schema(
        tags=[TAG],
        parameters=[WorkforceAnalyticsQuerySerializer],
        responses=WorkforceProjectsSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """``roster`` = таъиноти фаъол — манбаи ҳақиқати 8.4."""
        return self._respond(request)


class WorkforceTradesAnalyticsView(_BaseWorkforceAnalyticsView):
    """``GET /workforce/analytics/trades/`` — тақсимот аз рӯи касб."""

    compute = staticmethod(analytics.trades_analytics)

    @extend_schema(
        tags=[TAG],
        parameters=[WorkforceAnalyticsQuerySerializer],
        responses=WorkforceTradesSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Сатри ``trade_id=None`` кормандони бе касби асосианд."""
        return self._respond(request)


class WorkforceContractorsAnalyticsView(_BaseWorkforceAnalyticsView):
    """``GET /workforce/analytics/contractors/`` — ҳайат ва ҳозирии имрӯз."""

    compute = staticmethod(analytics.contractors_analytics)

    @extend_schema(
        tags=[TAG],
        parameters=[WorkforceAnalyticsQuerySerializer],
        responses=WorkforceContractorsSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Танҳо пайвандҳои фаъол (ended_at NULL) ҳисоб мешаванд."""
        return self._respond(request)


class WorkforceComplianceAnalyticsView(_BaseWorkforceAnalyticsView):
    """``GET /workforce/analytics/compliance/`` — сертификат ва ҳуҷҷат."""

    compute = staticmethod(analytics.compliance_analytics)

    @extend_schema(
        tags=[TAG],
        parameters=[WorkforceAnalyticsQuerySerializer],
        responses=WorkforceComplianceSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Бе ``models_safety`` ҳам кор мекунад — ``documents_available``."""
        return self._respond(request)


class WorkforceProductivityAnalyticsView(_BaseWorkforceAnalyticsView):
    """``GET /workforce/analytics/productivity/`` — соатҳо ба лоиҳа."""

    compute = staticmethod(analytics.productivity_analytics)

    @extend_schema(
        tags=[TAG],
        parameters=[WorkforceAnalyticsQuerySerializer],
        responses=WorkforceProductivitySerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """ҲЕҶ рейтинги фардӣ — танҳо сатҳи лоиҳа (қарори §80)."""
        return self._respond(request)


class WorkforceLeaveAnalyticsView(_BaseWorkforceAnalyticsView):
    """``GET /workforce/analytics/leave/`` — рухсатиҳои фаъол/пешистода."""

    compute = staticmethod(analytics.leave_analytics)

    @extend_schema(
        tags=[TAG],
        parameters=[WorkforceAnalyticsQuerySerializer],
        responses=WorkforceLeaveSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """``pending`` рӯйхати кории тасдиқкунанда аст."""
        return self._respond(request)


#: Роҳҳои СОБИТ — ``urls.py`` онҳоро ПЕШ аз ``router.urls`` дохил мекунад.
ANALYTICS_URLPATTERNS = [
    path(
        "analytics/summary/",
        WorkforceSummaryAnalyticsView.as_view(),
        name="workforce-analytics-summary",
    ),
    path(
        "analytics/attendance/",
        WorkforceAttendanceAnalyticsView.as_view(),
        name="workforce-analytics-attendance",
    ),
    path(
        "analytics/hours/",
        WorkforceHoursAnalyticsView.as_view(),
        name="workforce-analytics-hours",
    ),
    path(
        "analytics/projects/",
        WorkforceProjectsAnalyticsView.as_view(),
        name="workforce-analytics-projects",
    ),
    path(
        "analytics/trades/",
        WorkforceTradesAnalyticsView.as_view(),
        name="workforce-analytics-trades",
    ),
    path(
        "analytics/contractors/",
        WorkforceContractorsAnalyticsView.as_view(),
        name="workforce-analytics-contractors",
    ),
    path(
        "analytics/compliance/",
        WorkforceComplianceAnalyticsView.as_view(),
        name="workforce-analytics-compliance",
    ),
    path(
        "analytics/productivity/",
        WorkforceProductivityAnalyticsView.as_view(),
        name="workforce-analytics-productivity",
    ),
    path(
        "analytics/leave/",
        WorkforceLeaveAnalyticsView.as_view(),
        name="workforce-analytics-leave",
    ),
]
