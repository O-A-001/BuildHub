"""Manage API-и вебсайти оммавӣ (/api/v1/public-site/).

Қоидаҳои ҳатмӣ (ҳамон услуби CRM):

1. **Ҳар action калиди иҷозати худро дорад.** Танзимот онро динамикӣ ҳал
   мекунад (``get_required_permission``) — аз ҷумла ҳолати корбари «танҳо
   SEO» (``public_site.manage_seo``).
2. **Ҳеҷ мантиқи домен дар view нест.** View танҳо payload месанҷад ва ба
   ``services`` месупорад; қулф ва санҷиши version тавассути
   ``LockedVersionMixin`` мегузарад.
3. **Изолятсияи tenant.** Доменҳо ва навигатсия ``TenantOwnedModel``-анд ва бо
   ``TenantScopedViewSetMixin`` доира мегиранд — сатри ширкати дигар 404
   медиҳад, на 403. Танзимот бошад ҳамеша аз ``request.company`` худи корбар
   ҳал мешавад — ID-и беруна умуман қабул намешавад.
"""

from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.mixins import AuditContextMixin, TenantScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.throttling import WriteScopedRateThrottle
from apps.common.versioning import VERSION_KEYS, LockedVersionMixin

from . import services
from .models import CompanyDomain, PublicNavigationItem, PublicSiteSettings
from .serializers_manage import (
    CompanyDomainCreateSerializer,
    CompanyDomainSerializer,
    CompanyDomainUpdateSerializer,
    CompanyDomainVerifySerializer,
    PublicNavigationItemSerializer,
    PublicNavigationItemWriteSerializer,
    PublicSiteSettingsSerializer,
    PublicSiteSettingsUpdateSerializer,
)


def _company_of(request):
    """Ширкати дархост; HasPermission аллакай мавҷудияташро кафолат медиҳад."""
    company = getattr(request, "company", None)
    if company is None:
        raise err.CompanyRequired()
    return company


@extend_schema(tags=["public-site-manage"])
class PublicSiteSettingsViewSet(AuditContextMixin, LockedVersionMixin, viewsets.GenericViewSet):
    """Танзимоти сайти оммавӣ: GET/PATCH + publish/unpublish.

    Объект ҲАМЕША аз ``request.company`` ҳал мешавад (singleton барои tenant):
    lazy ``ensure_site_settings`` — дархости аввал сатри draft месозад ва ҳеҷ
    чизро publish намекунад.
    """

    permission_classes = [HasPermission]
    throttle_classes = [WriteScopedRateThrottle]
    throttle_scope = "default_write"
    audit_entity = services.SETTINGS_ENTITY
    serializer_class = PublicSiteSettingsSerializer
    # Барои GenericViewSet лозим аст; доираи воқеӣ дар ``get_object`` аст.
    queryset = PublicSiteSettings.objects.all()

    def get_object(self) -> PublicSiteSettings:
        return services.ensure_site_settings(_company_of(self.request))

    def get_required_permission(self, request) -> str:
        """Иҷозат вобаста ба action ва таркиби payload.

        Ҳолати махсус: агар PATCH ТАНҲО майдонҳои SEO-ро дошта бошад ва корбар
        ``public_site.manage_seo`` дошта бошад, ҳамон кифоя аст — вагарна
        ``public_site.manage`` талаб мешавад. Санҷиши иловагии authz ин ҷо
        танҳо ИНТИХОБИ код аст, на худи қарори иҷозат — қарорро ``HasPermission``
        бо ҳамин код мебарорад.
        """
        current_action = getattr(self, "action", None)
        if current_action == "retrieve":
            return services.VIEW_PERMISSION
        if current_action in ("publish", "unpublish"):
            return services.PUBLISH_PERMISSION
        if current_action == "partial_update":
            payload_fields = set(request.data or ()) - set(VERSION_KEYS)
            if payload_fields and payload_fields <= set(services.SEO_FIELDS):
                from apps.permissions.services import authz

                membership = getattr(request, "membership", None)
                if membership is not None and authz.has_permission(
                    membership, services.MANAGE_SEO_PERMISSION
                ):
                    return services.MANAGE_SEO_PERMISSION
            return services.MANAGE_PERMISSION
        return services.MANAGE_PERMISSION

    def _render(self, instance: PublicSiteSettings) -> Response:
        serializer = PublicSiteSettingsSerializer(instance, context=self.get_serializer_context())
        return Response(serializer.data)

    def retrieve(self, request, *args, **kwargs) -> Response:
        """GET — сатри танзимот (lazy сохта мешавад, ҳамеша draft оғоз)."""
        return self._render(self.get_object())

    def partial_update(self, request, *args, **kwargs) -> Response:
        """PATCH бо ``expected_version`` — қулфи сатр + навсозӣ дар service."""
        payload = PublicSiteSettingsUpdateSerializer(data=request.data, partial=True)
        payload.is_valid(raise_exception=True)
        updated = self.atomic_locked(
            lambda row: services.apply_settings_update(
                row, dict(payload.validated_data), actor=request.user, request=request
            )
        )
        return self._render(updated)

    def publish(self, request, *args, **kwargs) -> Response:
        """POST settings/publish/ — transactional, бо валидатсияи пурраи §25."""
        updated = self.atomic_locked(
            lambda row: services.publish_site(row, actor=request.user, request=request)
        )
        return self._render(updated)

    def unpublish(self, request, *args, **kwargs) -> Response:
        """POST settings/unpublish/ — сайтро аз омма мегирад."""
        updated = self.atomic_locked(
            lambda row: services.unpublish_site(row, actor=request.user, request=request)
        )
        return self._render(updated)


@extend_schema(tags=["public-site-manage"])
class CompanyDomainViewSet(
    AuditContextMixin,
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Доменҳои сайти оммавӣ: CRUD + verify (қадами дастии тасдиқ)."""

    queryset = CompanyDomain.objects.all()
    serializer_class = CompanyDomainSerializer
    permission_classes = [HasPermission]
    throttle_classes = [WriteScopedRateThrottle]
    throttle_scope = "default_write"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    required_permissions = {
        "list": services.VIEW_PERMISSION,
        "retrieve": services.VIEW_PERMISSION,
        "create": services.MANAGE_DOMAIN_PERMISSION,
        "partial_update": services.MANAGE_DOMAIN_PERMISSION,
        "destroy": services.MANAGE_DOMAIN_PERMISSION,
        "verify": services.MANAGE_DOMAIN_PERMISSION,
    }

    def _render(self, row: CompanyDomain, *, status_code: int = 200) -> Response:
        serializer = CompanyDomainSerializer(row, context=self.get_serializer_context())
        return Response(serializer.data, status=status_code)

    def create(self, request, *args, **kwargs) -> Response:
        payload = CompanyDomainCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        row = services.add_domain(
            _company_of(request),
            actor=request.user,
            request=request,
            **dict(payload.validated_data),
        )
        return self._render(row, status_code=201)

    def partial_update(self, request, *args, **kwargs) -> Response:
        row = self.get_object()
        payload = CompanyDomainUpdateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        row = services.update_domain(
            row, dict(payload.validated_data), actor=request.user, request=request
        )
        return self._render(row)

    def destroy(self, request, *args, **kwargs) -> Response:
        row = self.get_object()
        services.remove_domain(row, actor=request.user, request=request)
        return Response(status=204)

    @action(detail=True, methods=["post"])
    def verify(self, request, *args, **kwargs) -> Response:
        """Тасдиқи дастӣ: token-и пешниҳодшуда бо token-и сабтшуда муқоиса мешавад."""
        row = self.get_object()
        payload = CompanyDomainVerifySerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        row = services.verify_domain(
            row, token=payload.validated_data["token"], actor=request.user, request=request
        )
        return self._render(row)


@extend_schema(tags=["public-site-manage"])
class PublicNavigationItemViewSet(
    AuditContextMixin,
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Менюи сайти оммавӣ: CRUD-и ҳамвор (иерархия аз ``parent``)."""

    queryset = PublicNavigationItem.objects.all()
    serializer_class = PublicNavigationItemSerializer
    permission_classes = [HasPermission]
    throttle_classes = [WriteScopedRateThrottle]
    throttle_scope = "default_write"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    required_permissions = {
        "list": services.VIEW_PERMISSION,
        "retrieve": services.VIEW_PERMISSION,
        "create": services.MANAGE_PERMISSION,
        "partial_update": services.MANAGE_PERMISSION,
        "destroy": services.MANAGE_PERMISSION,
    }

    def get_queryset(self):
        # Доираи tenant аз mixin; иловатан танҳо бандҳои сайти ҲАМИН ширкат.
        return super().get_queryset().select_related("parent").order_by("order", "created_at")

    def _render(self, item: PublicNavigationItem, *, status_code: int = 200) -> Response:
        serializer = PublicNavigationItemSerializer(item, context=self.get_serializer_context())
        return Response(serializer.data, status=status_code)

    def create(self, request, *args, **kwargs) -> Response:
        payload = PublicNavigationItemWriteSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        settings_obj = services.ensure_site_settings(_company_of(request))
        item = services.create_navigation_item(
            settings_obj, dict(payload.validated_data), actor=request.user, request=request
        )
        return self._render(item, status_code=201)

    def partial_update(self, request, *args, **kwargs) -> Response:
        item = self.get_object()
        payload = PublicNavigationItemWriteSerializer(data=request.data, partial=True)
        payload.is_valid(raise_exception=True)
        item = services.update_navigation_item(
            item, dict(payload.validated_data), actor=request.user, request=request
        )
        return self._render(item)

    def destroy(self, request, *args, **kwargs) -> Response:
        item = self.get_object()
        services.delete_navigation_item(item, actor=request.user, request=request)
        return Response(status=204)
