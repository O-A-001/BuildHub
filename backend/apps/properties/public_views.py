"""Anonymous tenant-resolved public building and floor endpoints."""

from __future__ import annotations

from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.api.errors import ErrorCode
from apps.public_site.resolution import resolve_tenant, select_locale
from apps.public_site.views_public import PublicSiteBaseView

from . import public_catalog, public_services
from .public_serializers import (
    PublicApartmentCatalogSerializer,
    PublicApartmentFilterOptionsSerializer,
    PublicBuildingDetailSerializer,
    PublicBuildingListSerializer,
    PublicFloorDetailSerializer,
    PublicFloorListSerializer,
)


def _preview_context(request):
    resolved = resolve_tenant(request)
    if resolved is None or resolved.company.status != "active":
        raise err.NotFound(
            "Building not found.",
            details={"reason": "BUILDING_NOT_FOUND"},
        )
    locale = select_locale(resolved.site, request.query_params.get("locale"))
    return resolved, locale


class PublicBuildingListView(PublicSiteBaseView):
    @extend_schema(
        tags=["public-buildings"],
        operation_id="public_buildings_list",
        parameters=[OpenApiParameter("locale", str)],
        responses=PublicBuildingListSerializer,
    )
    def get(self, request, project_slug):
        resolved, locale = self.get_public_context(request)
        if not resolved.site.feature_projects:
            raise err.NotFound(
                "Buildings not found.",
                details={"reason": "BUILDING_NOT_FOUND"},
            )
        payload = public_services.building_list_payload(
            resolved.company,
            locale,
            project_slug=project_slug,
        )
        data = dict(PublicBuildingListSerializer(payload).data)
        return self.conditional_response(request, data)


class PublicBuildingDetailView(PublicSiteBaseView):
    @extend_schema(
        tags=["public-buildings"],
        operation_id="public_building_detail",
        parameters=[
            OpenApiParameter("locale", str),
            OpenApiParameter("preview_token", str, required=False),
        ],
        responses=PublicBuildingDetailSerializer,
    )
    def get(self, request, project_slug, building_slug):
        preview_token = request.query_params.get("preview_token")
        if preview_token:
            resolved, locale = _preview_context(request)
            payload = public_services.building_detail_payload(
                resolved.company,
                locale,
                project_slug=project_slug,
                building_slug=building_slug,
                preview_token=preview_token,
            )
            data = dict(PublicBuildingDetailSerializer(payload).data)
            return Response(
                data,
                headers={
                    "Cache-Control": "private, no-store, max-age=0",
                    "Pragma": "no-cache",
                    "X-Robots-Tag": "noindex, nofollow",
                },
            )
        resolved, locale = self.get_public_context(request)
        payload = public_services.building_detail_payload(
            resolved.company,
            locale,
            project_slug=project_slug,
            building_slug=building_slug,
        )
        data = dict(PublicBuildingDetailSerializer(payload).data)
        return self.conditional_response(request, data)


class PublicFloorListView(PublicSiteBaseView):
    @extend_schema(
        tags=["public-buildings"],
        operation_id="public_building_floors",
        parameters=[OpenApiParameter("locale", str)],
        responses=PublicFloorListSerializer,
    )
    def get(self, request, project_slug, building_slug):
        resolved, locale = self.get_public_context(request)
        payload = public_services.floor_list_payload(
            resolved.company,
            locale,
            project_slug=project_slug,
            building_slug=building_slug,
        )
        data = dict(PublicFloorListSerializer(payload).data)
        return self.conditional_response(request, data)


class PublicFloorDetailView(PublicSiteBaseView):
    @extend_schema(
        tags=["public-buildings"],
        operation_id="public_floor_detail",
        parameters=[
            OpenApiParameter("locale", str),
            OpenApiParameter("preview_token", str, required=False),
        ],
        responses=PublicFloorDetailSerializer,
    )
    def get(self, request, project_slug, building_slug, floor_identifier):
        preview_token = request.query_params.get("preview_token")
        if preview_token:
            resolved, locale = _preview_context(request)
            payload = public_services.floor_detail_payload(
                resolved.company,
                locale,
                project_slug=project_slug,
                building_slug=building_slug,
                floor_identifier=floor_identifier,
                preview_token=preview_token,
            )
            data = dict(PublicFloorDetailSerializer(payload).data)
            return Response(
                data,
                headers={
                    "Cache-Control": "private, no-store, max-age=0",
                    "Pragma": "no-cache",
                    "X-Robots-Tag": "noindex, nofollow",
                },
            )
        resolved, locale = self.get_public_context(request)
        payload = public_services.floor_detail_payload(
            resolved.company,
            locale,
            project_slug=project_slug,
            building_slug=building_slug,
            floor_identifier=floor_identifier,
        )
        data = dict(PublicFloorDetailSerializer(payload).data)
        return self.conditional_response(request, data)


# --- Phase 4.5 — каталоги оммавии квартираҳо --------------------------------

#: Ҳамаи параметрҳои каталог ҳамчун як рӯйхат: ҳам ``/apartments/`` ва ҳам
#: ``filter-options/`` аз ҳамон луғати §6 истифода мебаранд.
_APARTMENT_PARAMETERS = [
    OpenApiParameter("locale", str, description="tg|ru|en; бе он — default_locale-и сайт."),
    OpenApiParameter("search", str, description="Ҷустуҷӯ дар сарлавҳа, тавсиф ва рақам."),
    OpenApiParameter("project", str, description="public_slug-и лоиҳа."),
    OpenApiParameter("building", str, description="public_slug-и бино."),
    OpenApiParameter("floor", str, description="public_identifier-и ошёна."),
    OpenApiParameter("unit_type", str, description="Рамзҳои навъ бо вергул (`studio,1k`)."),
    OpenApiParameter("rooms", str, description="`1,2` ё `4+` (чор ва зиёда)."),
    OpenApiParameter("bedrooms", str, description="`1,2` ё `3+`."),
    OpenApiParameter("min_area", str, description="Масоҳати ҳадди ақал (Decimal)."),
    OpenApiParameter("max_area", str, description="Масоҳати ҳадди аксар (Decimal)."),
    OpenApiParameter("min_price", str, description="Нархи ҳадди ақал (Decimal)."),
    OpenApiParameter("max_price", str, description="Нархи ҳадди аксар (Decimal)."),
    OpenApiParameter(
        "currency",
        str,
        description=(
            "Коди ISO-и 3-ҳарфа. Агар tenant зиёда аз як валюта дошта бошад, "
            "филтри нарх бе он рад мешавад (табдили валюта иҷро НАМЕШАВАД)."
        ),
    ),
    OpenApiParameter(
        "status",
        str,
        description="available|reserved|sold|not_available (бо вергул).",
    ),
    OpenApiParameter("finishing", str, description="Навъи ороиш бо вергул."),
    OpenApiParameter("orientation", str, description="Самти тиреза бо вергул."),
    OpenApiParameter(
        "features",
        str,
        description="Рамзи хусусиятҳо бо вергул; ТАНҲО хусусияти `is_filterable`.",
    ),
    OpenApiParameter("available_from", str, description="Сана ISO (YYYY-MM-DD)."),
    OpenApiParameter(
        "sort",
        str,
        enum=list(public_catalog.SORTS),
        description="Tie-breaker ҳамеша display_order → published_at → public_id.",
    ),
    OpenApiParameter("page", int, description="Аз 1; берун аз ҳудуд → 404."),
    OpenApiParameter(
        "page_size",
        int,
        enum=list(public_catalog.ALLOWED_PAGE_SIZES),
        description="Пешфарз 24.",
    ),
    OpenApiParameter("view", str, enum=list(public_catalog.ALLOWED_VIEWS)),
    OpenApiParameter(
        "preview_token",
        str,
        required=False,
        description="Токени пешнамоиш (signed); ҷавоб no-store ва noindex мешавад.",
    ),
]

_PREVIEW_HEADERS = {
    "Cache-Control": "private, no-store, max-age=0",
    "Pragma": "no-cache",
    "X-Robots-Tag": "noindex, nofollow",
}


class PublicApartmentCatalogBaseView(PublicSiteBaseView):
    """Контексти муштараки ду endpoint-и каталог.

    Preview ҚАСДАН аз ``_preview_context`` истифода мебарад, на аз
    ``get_public_context``: таҳриргар бояд каталогро ПЕШ аз нашри сайт ҳам
    дида тавонад, вале дар он ҳолат ҷавоб ҳеҷ гоҳ cache/индексатсия намешавад.
    """

    def get_catalog_context(self, request):
        preview_token = request.query_params.get("preview_token")
        if preview_token:
            resolved, locale = _preview_context(request)
            return resolved, locale, preview_token
        resolved, locale = self.get_public_context(request)
        if not resolved.site.feature_apartments:
            raise err.NotFound(
                "Apartment catalog is not available.",
                code=ErrorCode.APARTMENT_NOT_PUBLIC,
                details={"reason": "APARTMENT_CATALOG_DISABLED"},
            )
        return resolved, locale, None


class PublicApartmentCatalogView(PublicApartmentCatalogBaseView):
    @extend_schema(
        tags=["public-apartments"],
        operation_id="public_apartments_catalog",
        parameters=_APARTMENT_PARAMETERS,
        responses=PublicApartmentCatalogSerializer,
        description=(
            "Каталоги оммавии квартираҳои tenant. Танҳо объектҳое, ки худашон "
            "нашр шудаанд ВА ҳамаи волидайнашон (лоиҳа, бино, ошёна) нашр "
            "шудаанд. Ҳар facet танҳо он чизеро филтр мекунад, ки худи ҳамон "
            "объект нишон доданашро иҷозат медиҳад — нархи пинҳон ба филтри "
            "нарх ва ба `sort=price_*` намеафтад. Мисоли дархост: "
            "`?rooms=2,3&min_area=50&sort=price_asc&page_size=24`. Хатоҳо: "
            "400 `apartment_catalog_invalid_filter` / "
            "`apartment_catalog_invalid_sort`, 404 "
            "`apartment_catalog_page_out_of_range` / `apartment_not_public` / "
            "`tenant_not_found` / `site_not_published`, 401 "
            "`apartment_preview_invalid` / `apartment_preview_expired`, "
            "429 `rate_limited`."
        ),
    )
    def get(self, request):
        resolved, locale, preview_token = self.get_catalog_context(request)
        payload = public_catalog.catalog_payload(
            resolved.company,
            locale,
            request.query_params,
            preview_token=preview_token,
        )
        data = dict(PublicApartmentCatalogSerializer(payload).data)
        if preview_token:
            return Response(data, headers=_PREVIEW_HEADERS)
        return self.conditional_response(request, data)


class PublicApartmentFilterOptionsView(PublicApartmentCatalogBaseView):
    @extend_schema(
        tags=["public-apartments"],
        operation_id="public_apartments_filter_options",
        parameters=[
            OpenApiParameter("locale", str),
            OpenApiParameter(
                "project", str, description="public_slug-и лоиҳа — биноҳоро маҳдуд мекунад."
            ),
            OpenApiParameter(
                "building", str, description="public_slug-и бино — ошёнаҳоро маҳдуд мекунад."
            ),
            OpenApiParameter("preview_token", str, required=False),
        ],
        responses=PublicApartmentFilterOptionsSerializer,
        description=(
            "Метадодаи филтрҳои каталог: занҷири вобастаи лоиҳа → бино → ошёна, "
            "ҳудуди нарх/масоҳат, миқдори ҳуҷраҳо, навъи объект, ороиш, самт, "
            "манзара, хусусиятҳо ва ҳолатҳо — ҳама бо шумора ва ҳама аз ҲАМОН "
            "selector-и каталог. Варианте, ки ягон натиҷаи оммавӣ надорад, "
            "умуман бармегардонида намешавад. Мисол: "
            "`?project=residence-a&building=tower-1`."
        ),
    )
    def get(self, request):
        resolved, locale, preview_token = self.get_catalog_context(request)
        payload = public_catalog.filter_options_payload(
            resolved.company,
            locale,
            request.query_params,
            preview_token=preview_token,
        )
        data = dict(PublicApartmentFilterOptionsSerializer(payload).data)
        if preview_token:
            return Response(data, headers=_PREVIEW_HEADERS)
        return self.conditional_response(request, data)
