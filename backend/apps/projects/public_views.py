"""Anonymous, tenant-resolved public project endpoints."""

from __future__ import annotations

from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.public_site.resolution import resolve_tenant, select_locale
from apps.public_site.views_public import PublicSiteBaseView

from . import public_services
from .public_serializers import PublicProjectCatalogSerializer, PublicProjectDetailSerializer


def _preview_context(request):
    resolved = resolve_tenant(request)
    if resolved is None or resolved.company.status != "active":
        raise err.NotFound("Project not found.", details={"reason": "PROJECT_NOT_FOUND"})
    locale = select_locale(resolved.site, request.query_params.get("locale"))
    return resolved, locale


class PublicProjectCatalogView(PublicSiteBaseView):
    @extend_schema(
        tags=["public-projects"],
        operation_id="public_projects_catalog",
        parameters=[
            OpenApiParameter("locale", str),
            OpenApiParameter("search", str),
            OpenApiParameter("status", str),
            OpenApiParameter("city", str),
            OpenApiParameter("completion", str),
            OpenApiParameter("featured", bool),
            OpenApiParameter("sort", str),
            OpenApiParameter("page", int),
            OpenApiParameter("page_size", int),
        ],
        responses=PublicProjectCatalogSerializer,
    )
    def get(self, request):
        resolved, locale = self.get_public_context(request)
        if not resolved.site.feature_projects:
            raise err.NotFound("Projects not found.", details={"reason": "PROJECT_NOT_FOUND"})
        payload = public_services.catalog_payload(resolved.company, locale, request.query_params)
        data = dict(PublicProjectCatalogSerializer(payload).data)
        return self.conditional_response(request, data)


class PublicProjectDetailView(PublicSiteBaseView):
    @extend_schema(
        tags=["public-projects"],
        operation_id="public_project_detail",
        parameters=[
            OpenApiParameter("locale", str),
            OpenApiParameter("preview_token", str, required=False),
        ],
        responses=PublicProjectDetailSerializer,
    )
    def get(self, request, slug):
        preview_token = request.query_params.get("preview_token")
        if preview_token:
            resolved, locale = _preview_context(request)
            payload = public_services.detail_payload(
                resolved.company,
                locale,
                slug=slug,
                preview_token=preview_token,
            )
            data = dict(PublicProjectDetailSerializer(payload).data)
            return Response(
                data,
                headers={
                    "Cache-Control": "private, no-store, max-age=0",
                    "Pragma": "no-cache",
                    "X-Robots-Tag": "noindex, nofollow",
                },
            )
        resolved, locale = self.get_public_context(request)
        if not resolved.site.feature_projects:
            raise err.NotFound("Project not found.", details={"reason": "PROJECT_NOT_FOUND"})
        payload = public_services.detail_payload(resolved.company, locale, slug=slug)
        data = dict(PublicProjectDetailSerializer(payload).data)
        return self.conditional_response(request, data)
