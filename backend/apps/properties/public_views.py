"""Anonymous tenant-resolved public building and floor endpoints."""

from __future__ import annotations

from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.public_site.resolution import resolve_tenant, select_locale
from apps.public_site.views_public import PublicSiteBaseView

from . import public_services
from .public_serializers import (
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
