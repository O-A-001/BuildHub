"""API-и ҳисоботҳо ва бастаи баррасӣ (Phase 10.9 — §83, §84, §134).

Ҳамон қарордоди ``apps/finance/views_reports.py``, бо ҳамон ДОМИ ``?format=``:

*** ЧАРО ``_RawFileNegotiation`` ЛОЗИМ АСТ ***

DRF ``URL_FORMAT_OVERRIDE = "format"`` дорад ва ``?format=xlsx``-ро ҳамчун
ФОРМАТИ RENDERER мехонад — на ҳамчун параметри мо. Натиҷа 404-и ҳайратангез
пеш аз расидан ба ``get`` буд. Муҳокимаи навъи мазмун ин ҷо хомӯш карда
мешавад ва ҷавоб ҳамчун ``HttpResponse``-и хом меравад.

*** ҲАР СОДИРОТ ДАР AUDIT ***

Файли CSV аз система БЕРУН меравад ва ин ҳодисаи бехатарист, на хониши
оддӣ. Дар сабт танҳо номи ҳисобот, формат, шумораи сатр ва филтрҳо мераванд
— ҳеҷ мазмуни сатр ва ҳеҷ PII.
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

from apps.audit import services as audit
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import require_feature_gate

from . import services_reports as reports
from .views_dashboard import EXECUTIVE_TAG, ExecutiveQueryParamsSerializer, _BaseExecutiveView

__all__ = [
    "EXECUTIVE_REPORT_URLPATTERNS",
    "ExecutiveReportCatalogView",
    "ExecutiveReportDownloadView",
    "ExecutiveReviewView",
]

AUDIT_ENTITY = "executive_report"
_PERMISSION_DENY_ALL = "executive.__unmapped_action__"


class _RawFileNegotiation(BaseContentNegotiation):
    """Муҳокимаи навъи мазмунро хомӯш мекунад — ниг. docstring-и модул."""

    def select_renderer(self, request, renderers, format_suffix=None):
        return renderers[0], renderers[0].media_type

    def select_parser(self, request, parsers):
        return parsers[0] if parsers else None


# =============================================================================
# Serializer-ҳо (танҳо схема)
# =============================================================================
class ReportCatalogItemSerializer(serializers.Serializer):
    slug = serializers.CharField()
    title = serializers.CharField()
    columns = serializers.ListField(child=serializers.CharField())


class ReportCatalogSerializer(serializers.Serializer):
    reports = ReportCatalogItemSerializer(many=True)
    formats = serializers.ListField(child=serializers.CharField())


class ReviewSerializer(serializers.Serializer):
    generated_at = serializers.DateTimeField()
    period = serializers.DictField()
    sections_order = serializers.ListField(child=serializers.CharField())
    summary = serializers.ListField(child=serializers.DictField())
    summary_inputs = serializers.DictField(child=serializers.IntegerField())
    sections = serializers.DictField(
        help_text=(
            "Бахшҳои 1–9. Бахши манъшуда қимати ``null`` дорад — калид "
            "ҳамеша ҳаст, то тартиби чоп нашиканад."
        )
    )


# =============================================================================
# View-ҳо
# =============================================================================
class ExecutiveReportCatalogView(_BaseExecutiveView):
    """``GET /executive/reports/`` — рӯйхати ҳисоботҳо бо сутунҳои НАМОЁН."""

    def get_required_permission(self, request: Request) -> str:
        if (request.method or "") not in {"GET", "HEAD", "OPTIONS"}:
            return _PERMISSION_DENY_ALL
        return reports.EXPORT_PERMISSION

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        summary="Каталоги ҳисоботҳои роҳбарият",
        parameters=[ExecutiveQueryParamsSerializer],
        responses={200: ReportCatalogSerializer},
    )
    def get(self, request: Request) -> Response:
        query = self.build_query(request)
        return Response(
            {
                "reports": reports.report_catalog(query),
                "formats": list(reports.FORMATS),
            }
        )


class ExecutiveReportDownloadView(_BaseExecutiveView):
    """``GET /executive/reports/{slug}/?format=csv|xlsx`` — §83, §134."""

    #: Ниг. ``_RawFileNegotiation`` — бе он ``?format=xlsx`` 404 медиҳад.
    content_negotiation_class = _RawFileNegotiation

    def get_required_permission(self, request: Request) -> str:
        if (request.method or "") not in {"GET", "HEAD", "OPTIONS"}:
            return _PERMISSION_DENY_ALL
        return reports.EXPORT_PERMISSION

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        operation_id="executive_reports_download",
        summary="Боркунии ҳисобот (CSV/XLSX). PDF нест — ниг. §83.",
        parameters=[
            ExecutiveQueryParamsSerializer,
            OpenApiParameter(
                "slug",
                str,
                location=OpenApiParameter.PATH,
                enum=list(reports.REPORT_SLUGS),
                description="Номи ҳисобот аз каталог.",
            ),
            OpenApiParameter("format", str, enum=list(reports.FORMATS)),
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
    def get(self, request: Request, slug: str) -> HttpResponse:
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
                "columns": list(reports.visible_columns(spec, query)),
                "project_id": str(query.project_id) if query.project_id else None,
                "date_from": query.date_from.isoformat(),
                "date_to": query.date_to.isoformat(),
            },
            severity="notice",
            request=request,
        )
        response = HttpResponse(content, content_type=content_type)
        response["Content-Disposition"] = f'attachment; filename="{filename}"'
        response["X-Report-Rows"] = str(row_count)
        return response


class ExecutiveReviewView(_BaseExecutiveView):
    """``GET /executive/review/`` — бастаи баррасӣ барои ЧОП (§84).

    Ин роҳ ``executive.export``-ро талаб НАМЕКУНАД: он ҳеҷ файл намедиҳад ва
    ҳеҷ чиз аз система берун намебарорад — он ҳамон маълумоти мизи корист,
    вале дар як ҷои сохторӣ. Ҳар бахши дохили он иҷозати ХУДРО дорад ва
    бахши манъшуда ``null`` мешавад.
    """

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        summary="Бастаи баррасӣ: бахшҳои 1–9 + ҷамъбасти ҚОИДАВӢ (бе AI)",
        parameters=[ExecutiveQueryParamsSerializer],
        responses={200: ReviewSerializer},
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        return Response(reports.review(self.build_query(request)))


#: Роҳҳои СОБИТ — ҲАТМАН пеш аз ``router.urls``.
EXECUTIVE_REPORT_URLPATTERNS = [
    path("reports/", ExecutiveReportCatalogView.as_view(), name="executive-reports-catalog"),
    path(
        "reports/<slug:slug>/",
        ExecutiveReportDownloadView.as_view(),
        name="executive-reports-download",
    ),
    path("review/", ExecutiveReviewView.as_view(), name="executive-review"),
]
