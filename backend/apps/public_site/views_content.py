"""View-ҳои CMS-и мазмуни оммавӣ (Phase 4.12).

Ду сарҳад дар ЯК файл, вале бе ягон коди муштарак дар байнашон:

* ``Public*`` — бе auth, tenant аз host/slug (``resolution.py``), танҳо сайти
  published+enabled; ҷавоб аз ``published_snapshot``;
* ``ContentPage/CategoryViewSet`` — dashboard, ``HasPermission`` + доираи
  tenant, ҳар mutation бо ``expected_version``.

Ҳеҷ мантиқи домен ин ҷо нест: view танҳо payload-ро месанҷад ва ба
``services_content`` месупорад.
"""

from __future__ import annotations

from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.request import Request
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.mixins import AuditContextMixin, TenantScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.throttling import WriteScopedRateThrottle
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_content
from .models_content import PublicContentCategory, PublicContentPage
from .resolution import resolve_tenant, select_locale
from .serializers_content import (
    ContentCategoryReadSerializer,
    ContentCategoryUpdateSerializer,
    ContentCategoryWriteSerializer,
    ContentPageReadSerializer,
    ContentPageUpdateSerializer,
    ContentPageWriteSerializer,
    ContentPreviewTokenSerializer,
    ContentReorderSerializer,
    ContentVersionSerializer,
    PublicContentBannerListSerializer,
    PublicContentDetailSerializer,
    PublicContentListSerializer,
)
from .views_public import PublicSiteBaseView

_LOCALE_PARAM = OpenApiParameter(
    name="locale",
    type=str,
    location=OpenApiParameter.QUERY,
    required=False,
    description="Локали дархост (tg|ru|en); бе он — default_locale-и сайт.",
)


def _company_of(request):
    company = getattr(request, "company", None)
    if company is None:
        raise err.CompanyRequired()
    return company


def _int_param(request: Request, name: str, default: int) -> int:
    """Параметри ададии URL.

    Қимати нодуруст ХОМӮШОНА нодида гирифта намешавад: корбар «натиҷаи
    дигар»-ро бе ягон шарҳ мегирифт (ҳамон дарси Phase 4.5).
    """
    raw = request.query_params.get(name)
    if raw is None or raw == "":
        return default
    try:
        return int(raw)
    except (TypeError, ValueError) as exc:
        raise err.ValidationError(
            "Параметри ададӣ нодуруст аст.",
            details=[{"field": name, "code": "invalid_number"}],
        ) from exc


# =============================================================================
# Сарҳади оммавӣ
# =============================================================================
class PublicContentListView(PublicSiteBaseView):
    """``GET /api/public/v1/content/{content_type}/`` — рӯйхати мазмуни нашршуда."""

    @extend_schema(
        tags=["public-content"],
        operation_id="public_content_list",
        parameters=[
            _LOCALE_PARAM,
            OpenApiParameter(name="page", type=int, required=False),
            OpenApiParameter(name="page_size", type=int, required=False, enum=[12, 24, 36, 48]),
            OpenApiParameter(name="category", type=str, required=False),
            OpenApiParameter(
                name="sort", type=str, required=False, enum=list(services_content.SORT_CHOICES)
            ),
            OpenApiParameter(name="featured", type=bool, required=False),
        ],
        responses=PublicContentListSerializer,
        description=(
            "Рӯйхати саҳифанокшудаи мазмуни НАШРШУДА (news|blog|faq|promotion|"
            "banner|page). Ҷавоб пурра аз snapshot меояд. Хатоҳо: 404 "
            "tenant_not_found / site_not_published / feature disabled, 400 "
            "барои sort/page_size-и нодуруст, 404 барои саҳифаи берун аз ҳудуд."
        ),
    )
    def get(self, request: Request, content_type: str) -> Response:
        resolved, locale = self.get_public_context(request)
        payload = services_content.list_payload(
            resolved.site,
            content_type=content_type,
            locale=locale,
            page_number=_int_param(request, "page", 1),
            page_size=_int_param(request, "page_size", services_content.DEFAULT_LIST_PAGE_SIZE),
            category=request.query_params.get("category") or None,
            sort=request.query_params.get("sort") or "newest",
            featured_only=str(request.query_params.get("featured", "")).lower()
            in ("1", "true", "yes"),
        )
        return self.conditional_response(request, PublicContentListSerializer(payload).data)


class PublicContentDetailView(PublicSiteBaseView):
    """``GET /api/public/v1/content/{content_type}/{slug}/`` — тафсилот ё preview."""

    @extend_schema(
        tags=["public-content"],
        operation_id="public_content_detail",
        parameters=[
            _LOCALE_PARAM,
            OpenApiParameter(
                name="preview_token",
                type=str,
                required=False,
                description="Токени кӯтоҳмуддати имзошуда аз manage API.",
            ),
        ],
        responses=PublicContentDetailSerializer,
        description=(
            "Тафсилоти як воҳиди мазмун. Бе токен — ТАНҲО snapshot-и нашршуда. "
            "Бо токени эътибордор — мазмуни ЗИНДАи draft бо "
            "Cache-Control: no-store ва X-Robots-Tag: noindex."
        ),
    )
    def get(self, request: Request, content_type: str, slug: str) -> Response:
        preview_token = request.query_params.get("preview_token")
        if preview_token:
            resolved = resolve_tenant(request)
            if resolved is None or resolved.company.status != "active":
                raise err.NotFound("Саҳифа ёфт нашуд.", details={"reason": "CONTENT_NOT_FOUND"})
            locale = select_locale(resolved.site, request.query_params.get("locale"))
            payload = services_content.preview_payload(
                preview_token, company=resolved.company, locale=locale
            )
            return Response(
                PublicContentDetailSerializer(payload).data,
                headers={
                    "Cache-Control": "private, no-store, max-age=0",
                    "Pragma": "no-cache",
                    "X-Robots-Tag": "noindex, nofollow",
                },
            )
        resolved, locale = self.get_public_context(request)
        payload = services_content.detail_payload(
            resolved.site, content_type=content_type, slug=slug, locale=locale
        )
        return self.conditional_response(request, PublicContentDetailSerializer(payload).data)


class PublicContentBannersView(PublicSiteBaseView):
    """``GET /api/public/v1/content/banners/`` — баннерҳои фаъол."""

    @extend_schema(
        tags=["public-content"],
        operation_id="public_content_banners",
        parameters=[
            _LOCALE_PARAM,
            OpenApiParameter(
                name="placement",
                type=str,
                required=False,
                enum=list(PublicContentPage.BannerPlacement.values),
            ),
        ],
        responses=PublicContentBannerListSerializer,
        description="Баннерҳои нашршудаи ҷойгиршавии додашуда (ҳадди 20).",
    )
    def get(self, request: Request) -> Response:
        resolved, locale = self.get_public_context(request)
        payload = services_content.banners_payload(
            resolved.site, locale=locale, placement=request.query_params.get("placement") or None
        )
        return self.conditional_response(request, PublicContentBannerListSerializer(payload).data)


# =============================================================================
# Сарҳади dashboard
# =============================================================================
@extend_schema(tags=["public-site-content"])
class ContentPageViewSet(
    AuditContextMixin,
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """CRUD-и мазмун + preview/publish/unpublish/reorder."""

    queryset = PublicContentPage.objects.all()
    serializer_class = ContentPageReadSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.PUBLIC_WEBSITE
    throttle_classes = [WriteScopedRateThrottle]
    throttle_scope = "default_write"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_required_permission(self, request) -> str:
        current = getattr(self, "action", None)
        if current in ("list", "retrieve"):
            return services_content.VIEW_PERMISSION
        if current == "preview":
            return services_content.PREVIEW_PERMISSION
        if current in ("publish", "unpublish"):
            return services_content.PUBLISH_PERMISSION
        return services_content.MANAGE_PERMISSION

    def get_queryset(self):
        queryset = (
            super()
            .get_queryset()
            .select_related("site", "company", "category", "cover_image", "og_image")
            .prefetch_related("translations")
        )
        content_type = self.request.query_params.get("content_type")
        if content_type:
            queryset = queryset.filter(content_type=content_type)
        status_filter = self.request.query_params.get("status")
        if status_filter:
            queryset = queryset.filter(status=status_filter)
        return queryset.order_by("content_type", "display_order", "-created_at")

    def list(self, request, *args, **kwargs) -> Response:
        rows = self.get_queryset()[:500]
        return Response({"results": [services_content.internal_page_payload(row) for row in rows]})

    def retrieve(self, request, *args, **kwargs) -> Response:
        return Response(services_content.internal_page_payload(self.get_object()))

    def create(self, request, *args, **kwargs) -> Response:
        payload = ContentPageWriteSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        page = services_content.create_page(
            _company_of(request), dict(payload.validated_data), actor=request.user, request=request
        )
        return Response(services_content.internal_page_payload(page), status=201)

    def partial_update(self, request, *args, **kwargs) -> Response:
        payload = ContentPageUpdateSerializer(data=request.data, partial=True)
        payload.is_valid(raise_exception=True)
        page = services_content.update_page(
            self.get_object(), dict(payload.validated_data), actor=request.user, request=request
        )
        return Response(services_content.internal_page_payload(page))

    def destroy(self, request, *args, **kwargs) -> Response:
        services_content.delete_page(self.get_object(), actor=request.user, request=request)
        return Response(status=204)

    @action(detail=True, methods=["post"])
    @extend_schema(request=None, responses=ContentPreviewTokenSerializer)
    def preview(self, request, *args, **kwargs) -> Response:
        token, expires_in = services_content.issue_preview_token(
            self.get_object(), actor=request.user, request=request
        )
        return Response({"token": token, "expires_in": expires_in})

    @action(detail=True, methods=["post"])
    @extend_schema(request=ContentVersionSerializer, responses=ContentPageReadSerializer)
    def publish(self, request, *args, **kwargs) -> Response:
        payload = ContentVersionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        page = services_content.publish_page(
            self.get_object(),
            expected_version=payload.validated_data.get("expected_version"),
            actor=request.user,
            request=request,
        )
        return Response(services_content.internal_page_payload(page))

    @action(detail=True, methods=["post"])
    @extend_schema(request=ContentVersionSerializer, responses=ContentPageReadSerializer)
    def unpublish(self, request, *args, **kwargs) -> Response:
        payload = ContentVersionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        page = services_content.unpublish_page(
            self.get_object(),
            expected_version=payload.validated_data.get("expected_version"),
            actor=request.user,
            request=request,
        )
        return Response(services_content.internal_page_payload(page))

    @action(detail=False, methods=["post"])
    @extend_schema(request=ContentReorderSerializer, responses=ContentPageReadSerializer(many=True))
    def reorder(self, request, *args, **kwargs) -> Response:
        payload = ContentReorderSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        rows = services_content.reorder_pages(
            _company_of(request),
            payload.validated_data["content_type"],
            list(payload.validated_data["page_ids"]),
            actor=request.user,
            request=request,
        )
        return Response({"results": [services_content.internal_page_payload(row) for row in rows]})


@extend_schema(tags=["public-site-content"])
class ContentCategoryViewSet(
    AuditContextMixin,
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Рубрикаҳои мазмун (дар доираи як навъ)."""

    queryset = PublicContentCategory.objects.all()
    serializer_class = ContentCategoryReadSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.PUBLIC_WEBSITE
    throttle_classes = [WriteScopedRateThrottle]
    throttle_scope = "default_write"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    required_permissions = {
        "list": services_content.VIEW_PERMISSION,
        "retrieve": services_content.VIEW_PERMISSION,
        "create": services_content.MANAGE_PERMISSION,
        "partial_update": services_content.MANAGE_PERMISSION,
        "destroy": services_content.MANAGE_PERMISSION,
    }

    def get_queryset(self):
        queryset = super().get_queryset()
        content_type = self.request.query_params.get("content_type")
        if content_type:
            queryset = queryset.filter(content_type=content_type)
        return queryset.order_by("content_type", "order", "slug")

    def list(self, request, *args, **kwargs) -> Response:
        return Response(
            {
                "results": [
                    services_content.internal_category_payload(row) for row in self.get_queryset()
                ]
            }
        )

    def retrieve(self, request, *args, **kwargs) -> Response:
        return Response(services_content.internal_category_payload(self.get_object()))

    def create(self, request, *args, **kwargs) -> Response:
        payload = ContentCategoryWriteSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        row = services_content.create_category(
            _company_of(request), dict(payload.validated_data), actor=request.user, request=request
        )
        return Response(services_content.internal_category_payload(row), status=201)

    def partial_update(self, request, *args, **kwargs) -> Response:
        payload = ContentCategoryUpdateSerializer(data=request.data, partial=True)
        payload.is_valid(raise_exception=True)
        row = services_content.update_category(
            self.get_object(), dict(payload.validated_data), actor=request.user, request=request
        )
        return Response(services_content.internal_category_payload(row))

    def destroy(self, request, *args, **kwargs) -> Response:
        services_content.delete_category(self.get_object(), actor=request.user, request=request)
        return Response(status=204)
