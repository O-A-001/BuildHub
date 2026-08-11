"""API-и бахшҳои аналитикӣ (Phase 10.7 + 10.8 — §95).

Ҳамон қарордоди ``views_dashboard``: ``APIView``-и бе захира, ``HasPermission``
ва serializer-ҳо ТАНҲО барои схемаи OpenAPI.

*** ЧАРО ҲАШТ VIEW, НА ЯК VIEW БО ``?section=`` ***

Иҷозат. Бо як роҳ ва параметр, ``HasPermission`` наметавонист коди дурустро
пеш аз иҷрои ``get`` ҳал кунад ва ҳар санҷиш ба дохили сервис мекӯчид. Ҳашт
роҳи ҷудо маънои онро дорад, ки схемаи OpenAPI низ ҳақиқатро мегӯяд: ҳар
роҳ иҷозати худро дар ҳуҷҷат дорад ва frontend пеш аз дархост медонад, ки
кадом бахшро бор карда метавонад.

*** ДУ ЗИНАИ ДАРВОЗА ***

1. ``HasPermission`` — иҷозати БАХШ (масалан ``executive.view_sales``);
2. ``build_query`` → ``accessible_project_ids`` — дарвозаи ``executive.view``
   ва scope-и лоиҳа.

Ҳарду ҳатмист: якум бе дуюм ба корбари дорои ``view_sales``, вале бе роҳ ба
Марказ, дарро мекушод; дуюм бе якум ҳар соҳиби ``executive.view``-ро ба
ҳамаи бахшҳо мебурд.
"""

from __future__ import annotations

from typing import Any, ClassVar

from django.urls import path
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers
from rest_framework.request import Request
from rest_framework.response import Response

from . import services_sections as sections
from .views_dashboard import EXECUTIVE_TAG, ExecutiveQueryParamsSerializer, _BaseExecutiveView

__all__ = [
    "EXECUTIVE_SECTION_URLPATTERNS",
    "ExecutiveConstructionSectionView",
    "ExecutiveCustomersSectionView",
    "ExecutiveFinanceSectionView",
    "ExecutiveProcurementSectionView",
    "ExecutiveQualitySectionView",
    "ExecutiveSalesSectionView",
    "ExecutiveWarehouseSectionView",
    "ExecutiveWorkforceSectionView",
]


class SectionEnvelopeSerializer(serializers.Serializer):
    """Сарлавҳаи ЯГОНАи ҳамаи бахшҳо.

    Мазмуни бахш ҳамчун майдонҳои иловагӣ меояд ва дар схема ошкоро
    эълон НАМЕШАВАД: набори калидҳо ба ИҶОЗАТ вобаста аст (§107, §134) ва
    схемаи собит ба мизоҷ ваъдаи дурӯғ медод.
    """

    section = serializers.CharField()
    generated_at = serializers.DateTimeField()
    period = serializers.DictField()
    cached = serializers.BooleanField()
    filters = serializers.DictField()


class _BaseSectionView(_BaseExecutiveView):
    """Асоси ҳашт бахш — ЯК ҷои ҳалли иҷозат ва ЯК ҷои сохтани ҷавоб."""

    section_code: ClassVar[str] = ""

    def get_required_permission(self, request: Request) -> str:
        if (request.method or "") not in {"GET", "HEAD", "OPTIONS"}:
            return "executive.__unmapped_action__"
        return sections.SECTION_PERMISSIONS[self.section_code]

    def _aging_days(self, request: Request) -> int | None:
        raw = request.query_params.get("aging_days")
        if raw is None or raw == "":
            return None
        try:
            return int(raw)
        except (TypeError, ValueError):
            from apps.common import exceptions as err

            raise err.ValidationError(details={"field": "aging_days"}) from None

    def _respond(self, request: Request) -> Response:
        query = self.build_query(request)
        return Response(
            sections.section(
                query,
                self.section_code,
                use_cache=True,
                aging_days=self._aging_days(request),
            )
        )


def _schema(summary: str, *, aging: bool = False):
    parameters: list[Any] = [ExecutiveQueryParamsSerializer]
    if aging:
        parameters.append(
            OpenApiParameter(
                "aging_days",
                int,
                description=(
                    "Марзи «фонди пиршуда» бо рӯз (§33). Пешфарз "
                    f"{sections.DEFAULT_INVENTORY_AGING_DAYS}, ҳадди боло "
                    f"{sections.MAX_INVENTORY_AGING_DAYS}."
                ),
            )
        )
    return extend_schema(
        tags=[EXECUTIVE_TAG],
        summary=summary,
        parameters=parameters,
        responses={200: SectionEnvelopeSerializer},
    )


class ExecutiveSalesSectionView(_BaseSectionView):
    """``GET /executive/dashboard/sales/`` — §32, §33."""

    section_code = "sales"

    @_schema("Бахши фурӯш: фонд, суръат, пиршавӣ, воронкаи CRM", aging=True)
    def get(self, request: Request) -> Response:
        return self._respond(request)


class ExecutiveFinanceSectionView(_BaseSectionView):
    """``GET /executive/dashboard/finance/`` — §70, §71, §73."""

    section_code = "finance"

    @_schema("Бахши молия: буҷет/факт/EAC, ҷамъоварии муштарӣ ҶУДО, ҷараёни пул")
    def get(self, request: Request) -> Response:
        return self._respond(request)


class ExecutiveConstructionSectionView(_BaseSectionView):
    """``GET /executive/dashboard/construction/``."""

    section_code = "construction"

    @_schema("Бахши сохтмон: пешрафт, қафомонӣ, marra, вазифа, нуқс")
    def get(self, request: Request) -> Response:
        return self._respond(request)


class ExecutiveProcurementSectionView(_BaseSectionView):
    """``GET /executive/dashboard/procurement/``."""

    section_code = "procurement"

    @_schema("Бахши таъминот: дархост, фармоиш, таъминкунандаи дермон, қабул")
    def get(self, request: Request) -> Response:
        return self._respond(request)


class ExecutiveWarehouseSectionView(_BaseSectionView):
    """``GET /executive/dashboard/warehouse/``."""

    section_code = "warehouse"

    @_schema("Бахши анбор: огоҳиҳо, low stock, stockout, карантин, арзиш")
    def get(self, request: Request) -> Response:
        return self._respond(request)


class ExecutiveWorkforceSectionView(_BaseSectionView):
    """``GET /executive/dashboard/workforce/`` — ҳеҷ PII (§106)."""

    section_code = "workforce"

    @_schema("Бахши қувваи корӣ: дар объект, ҳозирӣ, изофакорӣ, сертификат")
    def get(self, request: Request) -> Response:
        return self._respond(request)


class ExecutiveQualitySectionView(_BaseSectionView):
    """``GET /executive/dashboard/quality/``."""

    section_code = "quality"

    @_schema("Бахши сифат: фоизи қабул, нуқс, вақти ҳал, snag-и супоридан")
    def get(self, request: Request) -> Response:
        return self._respond(request)


class ExecutiveCustomersSectionView(_BaseSectionView):
    """``GET /executive/dashboard/customers/`` — ҳеҷ PII (§106)."""

    section_code = "customers"

    @_schema("Бахши муштариён: қарз, дархост, навбати супоридан, кафолат")
    def get(self, request: Request) -> Response:
        return self._respond(request)


#: Роҳҳои СОБИТ. Ҳамаашон зери ``dashboard/`` мебошанд ва аз ин рӯ бо
#: ``router.urls`` бархӯрд намекунанд — вале мувофиқи қарордоди ``urls.py``
#: ҳамоно ПЕШ аз router меистанд.
EXECUTIVE_SECTION_URLPATTERNS = [
    path(
        "dashboard/sales/",
        ExecutiveSalesSectionView.as_view(),
        name="executive-section-sales",
    ),
    path(
        "dashboard/finance/",
        ExecutiveFinanceSectionView.as_view(),
        name="executive-section-finance",
    ),
    path(
        "dashboard/construction/",
        ExecutiveConstructionSectionView.as_view(),
        name="executive-section-construction",
    ),
    path(
        "dashboard/procurement/",
        ExecutiveProcurementSectionView.as_view(),
        name="executive-section-procurement",
    ),
    path(
        "dashboard/warehouse/",
        ExecutiveWarehouseSectionView.as_view(),
        name="executive-section-warehouse",
    ),
    path(
        "dashboard/workforce/",
        ExecutiveWorkforceSectionView.as_view(),
        name="executive-section-workforce",
    ),
    path(
        "dashboard/quality/",
        ExecutiveQualitySectionView.as_view(),
        name="executive-section-quality",
    ),
    path(
        "dashboard/customers/",
        ExecutiveCustomersSectionView.as_view(),
        name="executive-section-customers",
    ),
]
