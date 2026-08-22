"""API-и ҳисоботҳои содиротии молия (Phase 7.9).

``GET /finance/reports/`` — каталоги ҳисоботҳо (slug + сутунҳо);
``GET /finance/reports/<slug>/?format=csv|xlsx&project=…&date_from=…``.

Қоидаҳо:

* иҷозати ЯГОНА — ``finance.export``. Дидани саҳифа (``finance.view``) кофӣ
  НЕСТ: файли содирот аз худи саҳифа осонтар аз ширкат мебарояд ва маҳз барои
  ҳамин дар реестри permissions коди ҷудо ҳаст;
* ҷавоб ``HttpResponse``-и файл аст, на JSON — бинобар ин ``APIView``-и
  оддӣ бо ``Content-Disposition``-и ``attachment``;
* ҳар боркашӣ дар audit сабт мешавад: «кӣ, кай, кадом ҳисобот, чанд сатр» —
  содироти молиявӣ бидуни пайраҳа набояд бошад;
* роҳҳо СОБИТанд ва дар ``urls.py`` ПЕШ аз ``router.urls`` меоянд, вагарна
  ``DefaultRouter`` калимаи ``reports``-ро ҳамчун ``pk`` мегирад.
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
from .views_analytics import _BaseFinanceAnalyticsView

TAG = "finance-reports"

#: Slug-и entity дар audit.
AUDIT_ENTITY = "finance_report"


class _RawFileNegotiation(BaseContentNegotiation):
    """Муҳокимаи навъи мазмунро ХОМӮШ мекунад.

    *** ЧАРО ҲАТМИСТ (доми ``?format=``) ***

    DRF танзими ``URL_FORMAT_OVERRIDE = "format"``-ро дорад: ``?format=xlsx``
    барои ӯ маънои «renderer-и бо номи xlsx-ро интихоб кун» дорад ва чун чунин
    renderer нест, ``DefaultContentNegotiation`` ПЕШ аз расидан ба ``get``
    **404** мепартояд. Яъне қарордоди ``?format=csv|xlsx``-и ин ҳисобот бе ин
    синф умуман кор намекард ва хатои формат ба ҷои 400 ҳамеша 404 медод.

    Ҷавоби муваффақ ``HttpResponse``-и хом аст (renderer лозим нест); ҷавоби
    хато аз exception handler мегузарад ва бо ҳамон renderer-и якум (JSON)
    рендер мешавад.
    """

    def select_renderer(self, request, renderers, format_suffix=None):
        return renderers[0], renderers[0].media_type

    def select_parser(self, request, parsers):
        return parsers[0] if parsers else None


class FinanceReportQuerySerializer(serializers.Serializer):
    """Ҳамон филтрҳои analytics + формати файл."""

    format = serializers.ChoiceField(choices=reports.FORMATS, required=False)
    date_from = serializers.DateField(required=False)
    date_to = serializers.DateField(required=False)
    project = serializers.UUIDField(required=False)
    cost_code = serializers.UUIDField(required=False)


class FinanceReportCatalogItemSerializer(serializers.Serializer):
    slug = serializers.CharField()
    title = serializers.CharField()
    columns = serializers.ListField(child=serializers.CharField())


class FinanceReportCatalogSerializer(serializers.Serializer):
    reports = FinanceReportCatalogItemSerializer(many=True)
    formats = serializers.ListField(child=serializers.CharField())


class FinanceReportCatalogView(APIView):
    """``GET /finance/reports/`` — кадом ҳисоботҳо ҳастанд ва кадом сутунҳо."""

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.FINANCE
    required_permission = reports.EXPORT_PERMISSION

    @extend_schema(tags=[TAG], responses=FinanceReportCatalogSerializer)
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Каталог аз ҲАМОН реестри ``services_reports.REPORTS`` меояд."""
        return Response({"reports": reports.report_catalog(), "formats": list(reports.FORMATS)})


class FinanceReportDownloadView(_BaseFinanceAnalyticsView):
    """``GET /finance/reports/<slug>/`` — худи файл.

    Аз ``_BaseFinanceAnalyticsView`` ``build_query`` мерос гирифта мешавад:
    ҳисобот ва dashboard бояд ҲАМОН филтрҳоро ҳамон тавр бифаҳманд (аз ҷумла
    404-и ID-и бегона), вагарна корбар ду натиҷаи гуногун мегирифт. Танҳо
    иҷозат ҷудост.
    """

    required_permission = reports.EXPORT_PERMISSION
    #: Ниг. ``_RawFileNegotiation`` — бе он ``?format=xlsx`` 404 медиҳад.
    content_negotiation_class = _RawFileNegotiation

    @extend_schema(
        tags=[TAG],
        # `operation_id`-и ошкоро: ҳарду роҳ (`/reports/` ва `/reports/{slug}/`)
        # ба `finance_reports_retrieve` ном мегирифтанд ва spectacular бо
        # суффикси рақамӣ ҳал мекард — номи API-и ноустувор барои клиентҳо.
        operation_id="finance_reports_download",
        parameters=[
            FinanceReportQuerySerializer,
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
    # Дарвозаи синф (`required_feature`) МОДУЛРО месанҷад. Худи СОДИРОТ бошад
    # имконияти ҷудогонаи фурӯхташаванда аст: плани `starter` (490 сомонӣ) онро
    # НАДОРАД, ва плани `professional` (1490 сомонӣ) маҳз бо ҷумлаи «Ҳамаи
    # модулҳо, содирот ва таҳлили амиқ» фурӯхта мешавад.
    #
    # 【ЧЕНИ ВОҚЕӢ】`grep` дар тамоми `apps/`: `Feature.EXPORTS` ЯК истифода
    # дошт ва он дар DOCSTRING-и намуна буд, на дарвозаи воқеӣ. Яъне ҳар
    # ширкати `starter` ҳамаи ҳисоботро содир карда метавонист — ҳамон чизе,
    # ки барои он 1000 сомонии иловагӣ талаб мешавад.
    #
    # Декоратори мавҷуда истифода мешавад, на дарвозаи нав: `RequiresFeature`
    # як код мегирад ва ин ҷо ДУ лозим аст (модул ВА содирот). Тартиб дуруст
    # аст — дарвозаи модул дар қабати DRF пештар кор мекунад.
    @require_feature_gate(Feature.EXPORTS)
    def get(self, request: Request, slug: str, *args: Any, **kwargs: Any) -> HttpResponse:
        """Slug-и номаълум -> 404 бо рӯйхати иҷозатдодашуда (на 500)."""
        spec = reports.resolve_report(slug)
        export_format = reports.resolve_format(request.query_params.get("format"))
        query = self.build_query(request)
        content, content_type, filename, row_count = reports.build_report(
            slug=spec.slug, export_format=export_format, query=query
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
    path("reports/", FinanceReportCatalogView.as_view(), name="finance-reports-catalog"),
    path(
        "reports/<slug:slug>/",
        FinanceReportDownloadView.as_view(),
        name="finance-reports-download",
    ),
]
