"""API-и ҳисоботҳои содиротии workforce (Phase 8.9).

``GET /workforce/reports/`` — каталог; ``GET /workforce/reports/<slug>/`` —
файл. Ҳамон қоидаҳои ``apps/finance/views_reports.py``:

* иҷозати ЯГОНА — ``workforce.export`` (дидани саҳифа кофӣ НЕСТ);
* PII дар файл танҳо бо ``workforce.view_sensitive`` — вагарна маск (қарори
  дар ``services_reports`` ҳуҷҷатишуда);
* ҷавоб ``HttpResponse``-и файл; ``_RawFileNegotiation`` доми ``?format=``-и
  DRF-ро мебандад (дарси Phase 7 — вагарна ``?format=xlsx`` 404 медод);
* ҳар боркашӣ дар audit сабт мешавад;
* ``operation_id``-и ошкоро (дарси Phase 7 — суффикси рақамии spectacular);
* роҳҳо СОБИТанд ва дар ``urls.py`` ПЕШ аз ``router.urls`` меоянд.
"""

from __future__ import annotations

from typing import Any

from django.http import HttpResponse
from django.urls import path
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers
from rest_framework.negotiation import BaseContentNegotiation
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit import services as audit
from apps.common.permissions_drf import HasPermission
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature, require_feature_gate

from . import services_reports as reports
from .views_analytics import _BaseWorkforceAnalyticsView

TAG = "workforce-reports"

#: Slug-и entity дар audit.
AUDIT_ENTITY = "workforce_report"


class _RawFileNegotiation(BaseContentNegotiation):
    """Муҳокимаи навъи мазмунро хомӯш мекунад — ниг. дарси Phase 7.

    DRF ``?format=xlsx``-ро ҳамчун «renderer-и xlsx» мефаҳмад ва чун чунин
    renderer нест, ПЕШ аз расидан ба ``get`` 404 мепартояд. Ҷавоби муваффақ
    ``HttpResponse``-и хом аст; ҷавоби хато бо renderer-и якум (JSON) меравад.
    """

    def select_renderer(self, request, renderers, format_suffix=None):
        return renderers[0], renderers[0].media_type

    def select_parser(self, request, parsers):
        return parsers[0] if parsers else None


class WorkforceReportQuerySerializer(serializers.Serializer):
    """Ҳамон филтрҳои analytics + формати файл."""

    format = serializers.ChoiceField(choices=reports.FORMATS, required=False)
    date_from = serializers.DateField(required=False)
    date_to = serializers.DateField(required=False)
    project = serializers.UUIDField(required=False)


class WorkforceReportCatalogItemSerializer(serializers.Serializer):
    slug = serializers.CharField()
    title = serializers.CharField()
    columns = serializers.ListField(child=serializers.CharField())


class WorkforceReportCatalogSerializer(serializers.Serializer):
    reports = WorkforceReportCatalogItemSerializer(many=True)
    formats = serializers.ListField(child=serializers.CharField())


class WorkforceReportCatalogView(APIView):
    """``GET /workforce/reports/`` — кадом ҳисоботҳо ва кадом сутунҳо."""

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    required_permission = reports.EXPORT_PERMISSION

    @extend_schema(
        tags=[TAG],
        operation_id="workforce_reports_catalog",
        responses=WorkforceReportCatalogSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Каталог аз ҲАМОН реестри ``services_reports.REPORTS`` меояд."""
        return Response({"reports": reports.report_catalog(), "formats": list(reports.FORMATS)})


class WorkforceReportDownloadView(_BaseWorkforceAnalyticsView):
    """``GET /workforce/reports/<slug>/`` — худи файл.

    Аз ``_BaseWorkforceAnalyticsView`` ``build_query`` мерос мегирад: ҳисобот
    ва dashboard бояд ҳамон филтрҳоро якхела фаҳманд (аз ҷумла 404-и ID-и
    бегона). Танҳо иҷозат ҷудост.
    """

    required_permission = reports.EXPORT_PERMISSION
    #: Ниг. ``_RawFileNegotiation`` — бе он ``?format=xlsx`` 404 медиҳад.
    content_negotiation_class = _RawFileNegotiation

    def parse_params(self, request: Request) -> dict[str, Any]:
        params = WorkforceReportQuerySerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        return params.validated_data

    @extend_schema(
        tags=[TAG],
        operation_id="workforce_reports_download",
        parameters=[
            WorkforceReportQuerySerializer,
            OpenApiParameter(
                name="slug",
                location=OpenApiParameter.PATH,
                enum=list(reports.REPORT_SLUGS),
                description="Номи ҳисобот аз каталог.",
            ),
        ],
        responses={(200, "text/csv"): bytes},
    )
    # *** ЧАРО ДАР ИН ҶО ДАРВОЗАИ ДУЮМ ***
    #
    # Дарвозаи синф (`required_feature = Feature.WORKFORCE`) МОДУЛРО месанҷад.
    # Худи СОДИРОТ имконияти ҷудогонаи фурӯхташаванда аст: `starter`
    # (490 сомонӣ) онро НАДОРАД, ва `professional` (1490 сомонӣ) маҳз бо
    # ҷумлаи «Ҳамаи модулҳо, содирот ва таҳлили амиқ» фурӯхта мешавад
    # (`seed_plans.py`).
    #
    # 【ЧЕНИ ВОҚЕӢ】`grep -rn "Feature.EXPORTS" backend/apps/` дар ин домен ҲЕҶ
    # истифода надошт: файли CSV/XLSX-и ҳозирӣ, табел ва ҳайат ба ҳар ширкате
    # мерафт, ки модули `workforce`-ро харидааст — новобаста аз он ки содирот
    # дар плани ӯ ҳаст ё не.
    #
    # Декоратори МАВҶУДА истифода мешавад, на абстраксияи нав: `RequiresFeature`
    # ЯК код мегирад ва ин ҷо ДУ лозим аст (модул ВА содирот). Ҳамон қолиби
    # `finance/views_reports.py`, `crm/views_exports.py`, `executive/views_reports.py`.
    #
    # ``reports/`` (КАТАЛОГ) қасдан дарвозаи дуюм НАМЕГИРАД: он танҳо номи
    # ҳисоботҳо ва сутунҳоро медиҳад, ягон сатри маълумот надорад, ва UI бояд
    # тавонад рӯйхатро нишон дода бартарии планро пешниҳод кунад.
    @require_feature_gate(Feature.EXPORTS)
    def get(self, request: Request, slug: str, *args: Any, **kwargs: Any) -> HttpResponse:
        """Slug-и номаълум -> 404 бо рӯйхати иҷозатдодашуда (на 500)."""
        from apps.permissions.services import authz

        spec = reports.resolve_report(slug)
        export_format = reports.resolve_format(request.query_params.get("format"))
        query = self.build_query(request)
        include_sensitive = authz.has_permission(request.membership, reports.SENSITIVE_PERMISSION)
        content, content_type, filename, row_count = reports.build_report(
            slug=spec.slug,
            export_format=export_format,
            query=query,
            include_sensitive=include_sensitive,
        )
        audit.record(
            f"{AUDIT_ENTITY}.exported",
            company=request.company,
            actor=request.user,
            membership=getattr(request, "membership", None),
            entity_type=AUDIT_ENTITY,
            entity_label=spec.slug,
            new_values={
                "report": spec.slug,
                "format": export_format,
                "rows": row_count,
                # Танҳо ФАКТи кушода будани PII — на худи қиматҳо.
                "include_sensitive": include_sensitive,
                "project_id": str(query.project_id) if query.project_id else None,
                "date_from": query.date_from.isoformat() if query.date_from else None,
                "date_to": query.date_to.isoformat() if query.date_to else None,
            },
            severity="notice",
            request=request,
        )
        response = HttpResponse(content, content_type=content_type)
        response["Content-Disposition"] = f'attachment; filename="{filename}"'
        response["X-Report-Rows"] = str(row_count)
        return response


#: Роҳҳои СОБИТ — ``urls.py`` онҳоро ПЕШ аз ``router.urls`` дохил мекунад.
REPORT_URLPATTERNS = [
    path("reports/", WorkforceReportCatalogView.as_view(), name="workforce-reports-catalog"),
    path(
        "reports/<slug:slug>/",
        WorkforceReportDownloadView.as_view(),
        name="workforce-reports-download",
    ),
]
