"""API-и пешбинӣ, тафовут ва ҷараёни пул (Phase 7.7).

*** ЧАРО РОҲҲО ИН ҶО ЭЪЛОН МЕШАВАНД, ВАЛЕ САБТ НЕ ***

``apps/finance/urls.py`` ба оркестратор тааллуқ дорад (мавҷҳо мустақил кор
мекунанд). Ҳамон намунаи ``construction.views_analytics.ANALYTICS_URLPATTERNS``
такрор мешавад: ин модул рӯйхати тайёри ``FORECAST_URLPATTERNS``-ро содир
мекунад ва оркестратор онро ЯК сатр дохил мекунад — то бархӯрди route дар ЯК
ҷо дида шавад, на дар runtime.

ТАРТИБ МУҲИМ АСТ: ``projects/<uuid>/forecast/`` сегменти СОБИТ аст ва бояд ПЕШ
аз ``router.urls`` истад. Вагарна ``DefaultRouter`` калимаи ``projects``-ро
ҳамчун ``pk``-и яке аз ViewSet-ҳо мегирад ва саҳифаи пешбинӣ 404 мегирад —
маҳз ҳамон камбудии ``filter-options``-и Phase 4 ва ``analytics``-и Phase 5.

*** ЧАРО ``APIView``, НА ``ViewSet`` ***

Се endpoint захираи router надоранд: ``forecast`` ба лоиҳа ЯКТОӢ аст ва
клиент ``pk``-и сатрро ҳеҷ гоҳ намебинад — ӯ лоиҳаро медонад. ``ViewSet``
барои ин basename, ``detail=False`` ва URL-и сунъӣ талаб мекард. ``APIView``
ҳамон қарордоди иҷозат ва ҳамон коркарди хаторо мегирад, вале бе захираи
қалбакӣ.

*** ЧАРО ИҶОЗАТ АЗ РӮИ МЕТОД ТАҚСИМ МЕШАВАД ***

``GET`` -> ``finance.view`` (муҳандис ҳам рақамҳоро мебинад),
``POST`` -> ``finance.manage_forecast``. Агар ҳарду як калид медоштанд, ё
муҳандис усули ETC-ро иваз карда метавонист, ё роҳбари лоиҳа рақамҳоро
умуман намедид. ``get_required_permission`` дар ``HasPermission`` маҳз барои
ин ҳолат вуҷуд дорад.

*** ЧАРО POST-и ТАНЗИМ ҶАДВАЛИ ПУЛРО ҲАМ НАВ МЕКУНАД ***

Танзими нави ETC рақамҳои ``forecast_outgoing``-и ҳамаи моҳҳоро тағйир
медиҳад. Агар ҷадвал танҳо ҳангоми хониш аз нав ҳисоб мешуд, сатрҳои
захирашуда (ва ``notes``-и одам, ки ба онҳо часпидааст) ба рақамҳои КӮҲНА
мемонданд. ``GET`` ҳеҷ гоҳ наменависад — ҳамон қоидаи HTTP.
"""

from __future__ import annotations

from typing import Any, ClassVar

from django.urls import path
from drf_spectacular.utils import extend_schema
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common import exceptions as err
from apps.common.permissions_drf import HasPermission
from apps.common.utils import json_safe
from apps.permissions.services import authz
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_forecast
from .models_forecast import ProjectForecastSnapshot
from .serializers_forecast import (
    CashFlowQuerySerializer,
    CashFlowRowSerializer,
    ForecastSnapshotCreateSerializer,
    ForecastSnapshotQuerySerializer,
    ProjectForecastDetailSerializer,
    ProjectForecastSnapshotSerializer,
    ProjectForecastWriteSerializer,
)

TAG = "finance-forecast"

VIEW_PERMISSION = "finance.view"
MANAGE_PERMISSION = "finance.manage_forecast"

#: Коди «ҳеҷ кас надорад» — ҳамон қарордоди ``views_cost``: методи нави
#: фаромӯшшуда бояд БАСТА бошад, на кушода.
_PERMISSION_DENY_ALL = "finance.__unmapped_action__"


class _ProjectScopedView(APIView):
    """Асоси се endpoint: ҳалли лоиҳа дар доираи tenant + иҷозат аз рӯи метод."""

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.FINANCE
    #: ``method -> permission code``; ҳар методи эълоннашуда баста мемонад.
    method_permissions: ClassVar[dict[str, str]] = {"GET": VIEW_PERMISSION}

    def get_required_permission(self, request: Request) -> str:
        """``HasPermission`` маҳз инро мехонад (ниг. ``permissions_drf``)."""
        return type(self).method_permissions.get(request.method or "", _PERMISSION_DENY_ALL)

    def get_project(self, request: Request, project_id: Any):
        """Лоиҳаи ҳамин ширкат ВА дар доираи даъваткунанда; вагарна -> 404.

        Се ҳолат ЯК ҷавоб медиҳанд — нобуда, ширкати бегона, ва лоиҳаи ҳамин
        ширкат, вале БЕРУН аз таъиноти корбар. Ҳар ҷавоби дигар (403) худаш
        мавҷудияти лоиҳаро тасдиқ мекард (қарордоди 06-api/errors.md §14).

        Ин ЯГОНА дарвозаи ҳар се endpoint-и ин файл аст (``forecast``,
        ``snapshots``, ``cash-flow``), бинобар ин ягон роҳи ҷонибӣ намемонад.
        """
        project = services_forecast.load_project(request.company, project_id)
        if not authz.project_in_scope(getattr(request, "membership", None), project.pk):
            raise err.NotFound()
        return project


class ProjectForecastView(_ProjectScopedView):
    """``GET/POST /finance/projects/{project_id}/forecast/``.

    ``GET`` — танзими ҷорӣ (метавонад ``null`` бошад) + ҳамаи рақамҳо.
    ``POST`` — танзимро мегузорад/навсозӣ мекунад, аз нав ҳисоб мекунад ва
    ҷадвали пулро тоза мекунад.
    """

    method_permissions: ClassVar[dict[str, str]] = {
        "GET": VIEW_PERMISSION,
        "POST": MANAGE_PERMISSION,
    }

    @extend_schema(tags=[TAG], responses=ProjectForecastDetailSerializer)
    def get(self, request: Request, project_id: Any) -> Response:
        """Рақамҳо ҳатто бе сатри танзим ҳисоб мешаванд.

        Пешфарз ``budget_remaining`` аст: лоиҳае, ки ҳанӯз касе пешбиниро
        танзим накардааст, бояд ҳамон замон ``VAC``-и худро нишон диҳад —
        вагарна саҳифа то аввалин POST холӣ мемонд ва хатари аз буҷет
        гузаштан маҳз дар марҳилаи аввал ноаён мешуд.
        """
        project = self.get_project(request, project_id)
        forecast = services_forecast.load_forecast(request.company, project)
        return Response(self._render(project, forecast))

    @extend_schema(
        tags=[TAG],
        request=ProjectForecastWriteSerializer,
        responses=ProjectForecastDetailSerializer,
    )
    def post(self, request: Request, project_id: Any) -> Response:
        """Танзим + ҳисоби нав + навсозии ҷадвали пул дар ЯК дархост."""
        project = self.get_project(request, project_id)
        write = ProjectForecastWriteSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)

        forecast = services_forecast.set_forecast(
            request.company,
            project,
            etc_method=data["etc_method"],
            etc_amount=data.get("etc_amount"),
            manual_reason=data.get("manual_reason", ""),
            currency=data.get("currency", "TJS"),
            expected_version=data.get("expected_version"),
            actor=request.user,
            membership=request.membership,
            request=request,
        )
        services_forecast.refresh_cash_flow(project, actor=request.user)
        return Response(self._render(project, forecast))

    def _render(self, project, forecast) -> Any:
        """Танзим (метавонад ``null``) + рақамҳо — ЯК шакли ҷавоб барои GET ва POST."""
        numbers = services_forecast.calculate(project, forecast)
        payload = ProjectForecastDetailSerializer(
            {"forecast": forecast, "calculation": numbers}
        ).data
        return json_safe(payload)


class ProjectForecastSnapshotView(_ProjectScopedView):
    """``GET/POST /finance/projects/{project_id}/forecast/snapshots/``.

    ``POST`` идемпотентӣ аст: такрор дар ҳамон давра ҲАМОН сатрро бармегардонад
    (ниг. ``services_forecast.take_snapshot``). Маҳз барои ҳамин ҷавоби он
    ``200`` аст, на ``201``: дархости дуюм чизи НАВ насохт ва ``201`` ба клиент
    дурӯғ мегуфт.
    """

    method_permissions: ClassVar[dict[str, str]] = {
        "GET": VIEW_PERMISSION,
        "POST": MANAGE_PERMISSION,
    }

    @extend_schema(
        tags=[TAG],
        parameters=[ForecastSnapshotQuerySerializer],
        responses=ProjectForecastSnapshotSerializer(many=True),
    )
    def get(self, request: Request, project_id: Any) -> Response:
        """Таърихи snapshot-ҳо аз НАВ ба кӯҳна, бо ``limit``-и ҳатмӣ."""
        project = self.get_project(request, project_id)
        params = ForecastSnapshotQuerySerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        query = (
            ProjectForecastSnapshot.objects.for_company(request.company)
            .filter(project=project)
            .order_by("-period", "-taken_at")
        )
        period = (params.validated_data.get("period") or "").strip()
        if period:
            query = query.filter(period=services_forecast.normalize_period(period))
        rows = list(query[: params.validated_data["limit"]])
        return Response(json_safe(ProjectForecastSnapshotSerializer(rows, many=True).data))

    @extend_schema(
        tags=[TAG],
        request=ForecastSnapshotCreateSerializer,
        responses=ProjectForecastSnapshotSerializer,
    )
    def post(self, request: Request, project_id: Any) -> Response:
        """Рақамҳои ҷориро ях мекунад — давраи басташуда низ иҷозат аст."""
        project = self.get_project(request, project_id)
        payload = ForecastSnapshotCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        period = (payload.validated_data.get("period") or "").strip() or None
        snapshot = services_forecast.take_snapshot(
            project,
            period,
            actor=request.user,
            membership=request.membership,
            request=request,
        )
        return Response(json_safe(ProjectForecastSnapshotSerializer(snapshot).data))


class ProjectCashFlowView(_ProjectScopedView):
    """``GET /finance/projects/{project_id}/cash-flow/`` — ҷадвали моҳонаи пул.

    ТАНҲО хониш: се рақами ҳар моҳ аз ledger ва ҳуҷҷатҳо аз нав ҳисоб мешаванд.
    Навишти сатрҳо ба ``POST …/forecast/`` тааллуқ дорад — ``GET`` ҳеҷ гоҳ
    наменависад.
    """

    method_permissions: ClassVar[dict[str, str]] = {"GET": VIEW_PERMISSION}

    @extend_schema(
        tags=[TAG],
        parameters=[CashFlowQuerySerializer],
        responses=CashFlowRowSerializer(many=True),
    )
    def get(self, request: Request, project_id: Any) -> Response:
        project = self.get_project(request, project_id)
        params = CashFlowQuerySerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        rows = services_forecast.cash_flow(project, params.validated_data["months"])
        return Response(
            json_safe(
                {
                    "project_id": str(project.pk),
                    "months": params.validated_data["months"],
                    "rows": CashFlowRowSerializer(rows, many=True).data,
                }
            )
        )


#: Роҳҳои СОБИТ — оркестратор онҳоро ПЕШ аз ``router.urls`` дохил мекунад
#: (ниг. docstring-и модул).
FORECAST_URLPATTERNS = [
    path(
        "projects/<uuid:project_id>/forecast/",
        ProjectForecastView.as_view(),
        name="finance-project-forecast",
    ),
    path(
        "projects/<uuid:project_id>/forecast/snapshots/",
        ProjectForecastSnapshotView.as_view(),
        name="finance-project-forecast-snapshots",
    ),
    path(
        "projects/<uuid:project_id>/cash-flow/",
        ProjectCashFlowView.as_view(),
        name="finance-project-cash-flow",
    ),
]
