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

from django.db import transaction
from django.db.models import Q
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.mixins import AuditContextMixin, TenantScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.throttling import WriteScopedRateThrottle
from apps.common.versioning import VERSION_KEYS, LockedVersionMixin
from apps.subscriptions import services_entitlements as entitlements
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.limit_registry import Limit
from apps.subscriptions.permissions_saas import RequiresFeature

from . import landing_services, services
from .models import (
    CompanyDomain,
    LandingPageSection,
    Partner,
    PublicNavigationItem,
    PublicSiteSettings,
    Testimonial,
)
from .serializers_landing import (
    LandingFeaturedOptionsSerializer,
    LandingMutationVersionSerializer,
    LandingPageSerializer,
    LandingPageWriteSerializer,
    LandingPreviewTokenSerializer,
    LandingSectionCreateSerializer,
    LandingSectionReorderSerializer,
    LandingSectionSerializer,
    LandingSectionUpdateSerializer,
)
from .serializers_manage import (
    CompanyDomainCreateSerializer,
    CompanyDomainSerializer,
    CompanyDomainUpdateSerializer,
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

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.PUBLIC_WEBSITE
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

    # *** ЧАРО `request=` ОШКОР АСТ ***
    #
    # Ин се амал `expected_version`-и ҲАТМӢ мехоҳанд — онро
    # `LockedVersionMixin.get_expected_version()` мустақиман аз `request.data`
    # мехонад, на аз serializer. Аз ин рӯ spectacular ҳеҷ баданро намедид ва
    # дар `openapi.yaml` барои ҳар се `requestBody` УМУМАН набуд.
    #
    # 【ЧЕНИ ВОҚЕӢ】`POST /public-site/settings/publish/ {}` ->
    # `400 expected_version_required`, дар ҳоле ки схема мегуфт бадан лозим
    # нест. Ҳар мизоҷи аз схема ТАВЛИДШУДА маҳз дар ин се ҷо мешикаст.
    #
    # `LandingMutationVersionSerializer` ҳамон қарордодро дар ҳамин файл
    # аллакай дуруст эълон мекунад (`LandingPageViewSet.publish`).
    @extend_schema(
        request=PublicSiteSettingsUpdateSerializer,
        responses=PublicSiteSettingsSerializer,
    )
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

    @extend_schema(
        request=LandingMutationVersionSerializer,
        responses=PublicSiteSettingsSerializer,
    )
    def publish(self, request, *args, **kwargs) -> Response:
        """POST settings/publish/ — transactional, бо валидатсияи пурраи §25."""
        updated = self.atomic_locked(
            lambda row: services.publish_site(row, actor=request.user, request=request)
        )
        return self._render(updated)

    @extend_schema(
        request=LandingMutationVersionSerializer,
        responses=PublicSiteSettingsSerializer,
    )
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
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.PUBLIC_WEBSITE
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
        """Домени нав. Барои ``custom`` — дарвозаи имконият ва ҳудуди план.

        *** ЧАРО ДАРВОЗА ИН ҶОСТ, НА ДАР ``required_feature``-и синф ***

        ``RequiresFeature`` як коди феҳристро барои тамоми action месанҷад ва
        то хондани БАДАН кор мекунад. Вале қарор ин ҷо аз ``domain_type``
        вобаста аст: зердомени платформа (``acme.buildhub.tj``) на фурӯхта
        мешавад ва на ба ҳудуди ``custom_domains`` дохил аст
        (``_resolve_custom_domains`` танҳо ``domain_type=custom``-ро
        мешуморад). Бастани он ҳар ширкатро аз сайти оммавии худ маҳрум
        мекард — яъне як дарвозаи умумӣ хеле зиёд мебаст.

        *** ЧАРО ``consume_slot``, НА ``require_capacity`` ***

        ``require_capacity`` қулф намегирад ва ду дархости ҳамзамон ҳарду аз
        он мегузаштанд — ширкати плани ``business`` чор домен мегирифт.
        ``consume_slot`` сатри обунаро ``select_for_update`` мекунад ва
        қулфро то охири ҳамон транзаксия нигоҳ медорад, бинобар ин ``INSERT``
        бояд ДАР ҲАМОН транзаксия бошад — ҳамон қарори
        ``apps/projects/views.py::perform_create``.
        """
        payload = CompanyDomainCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = dict(payload.validated_data)
        company = _company_of(request)

        if data.get("domain_type", CompanyDomain.DomainType.CUSTOM) == (
            CompanyDomain.DomainType.CUSTOM
        ):
            entitlements.gate_feature(company, Feature.CUSTOM_DOMAIN)
            with transaction.atomic():
                entitlements.consume_slot(company, Limit.CUSTOM_DOMAINS)
                row = services.add_domain(company, actor=request.user, request=request, **data)
        else:
            row = services.add_domain(company, actor=request.user, request=request, **data)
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

    @extend_schema(request=None, responses=CompanyDomainSerializer)
    @action(detail=True, methods=["post"])
    def verify(self, request, *args, **kwargs) -> Response:
        """Санҷиши DNS: сабти TXT-и зонаи домен хонда мешавад. БЕ бадан.

        【ЧАРО дар дархости web, на дар Celery】Санҷиш бучети сахт дорад
        (``dns_check.DNS_TOTAL_BUDGET`` = 4 сония дар сатҳи resolver), пас
        nameserver-и суст воркерро дароз нигоҳ дошта наметавонад ва
        ``WriteScopedRateThrottle`` шумораи дархостро маҳдуд мекунад. Ба ивазаш
        корбар ҷавоби ФАВРӢ мегирад — ба ҷои 202 ва poll-и чархзананда, ки
        барои як зеркунии тугма меъмории зиёдатӣ мебуд. Такрорсанҷии ХУДКОР
        (бе корбар) кори task-и даврии ``recheck_pending_domains`` аст.

        TLS ҳамин ҷо низ санҷида мешавад, вале ТАНҲО пас аз муваффақияти DNS:
        то исботи моликият ҳеҷ пайвасти TCP ба номи бегона кушода намешавад.
        """
        row = self.get_object()
        if row.domain_type == CompanyDomain.DomainType.CUSTOM:
            # Тасдиқ қадамест, ки доменро ЗИНДА мекунад. Бе ин санҷиш ширкате,
            # ки планро паст кард, доменро бо ҳамон роҳ фаъол мекард — яъне
            # дарвозаи ``create`` як дархост дуртар давр зада мешуд.
            entitlements.gate_feature(row.company, Feature.CUSTOM_DOMAIN)
        row = services.verify_domain(row, actor=request.user, request=request)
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
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.PUBLIC_WEBSITE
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


@extend_schema(tags=["public-site-cms"])
class LandingPageViewSet(AuditContextMixin, viewsets.GenericViewSet):
    """Tenant homepage singleton: retrieve/update/reorder/preview/publish."""

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.PUBLIC_WEBSITE
    throttle_classes = [WriteScopedRateThrottle]
    throttle_scope = "default_write"
    queryset = LandingPageSection.objects.none()
    serializer_class = LandingPageSerializer

    def get_required_permission(self, request) -> str:
        current_action = getattr(self, "action", None)
        if current_action == "retrieve":
            return landing_services.VIEW_PERMISSION
        if current_action == "preview":
            return landing_services.PREVIEW_PERMISSION
        if current_action in ("publish", "unpublish"):
            return landing_services.PUBLISH_PERMISSION
        return landing_services.MANAGE_PERMISSION

    def get_object(self):
        return landing_services.ensure_landing_page(_company_of(self.request))

    @extend_schema(
        operation_id="public_site_homepage_retrieve",
        responses=LandingPageSerializer,
    )
    def retrieve(self, request, *args, **kwargs) -> Response:
        return Response(landing_services.internal_page_payload(self.get_object()))

    @extend_schema(
        operation_id="public_site_homepage_update",
        request=LandingPageWriteSerializer,
        responses=LandingPageSerializer,
    )
    def partial_update(self, request, *args, **kwargs) -> Response:
        payload = LandingPageWriteSerializer(data=request.data, partial=True)
        payload.is_valid(raise_exception=True)
        page = landing_services.update_page(
            self.get_object(),
            dict(payload.validated_data),
            actor=request.user,
            request=request,
        )
        return Response(landing_services.internal_page_payload(page))

    @action(detail=False, methods=["post"])
    @extend_schema(
        operation_id="public_site_homepage_reorder",
        request=LandingSectionReorderSerializer,
        responses=LandingPageSerializer,
    )
    def reorder(self, request, *args, **kwargs) -> Response:
        payload = LandingSectionReorderSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        page = landing_services.reorder_sections(
            self.get_object(),
            list(payload.validated_data["section_ids"]),
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            request=request,
        )
        return Response(landing_services.internal_page_payload(page))

    @action(detail=False, methods=["post"])
    @extend_schema(
        operation_id="public_site_homepage_preview",
        request=None,
        responses=LandingPreviewTokenSerializer,
    )
    def preview(self, request, *args, **kwargs) -> Response:
        page = self.get_object()
        token, expires_in = landing_services.issue_preview_token(
            page, actor=request.user, request=request
        )
        return Response(
            {"token": token, "expires_in": expires_in, "page_version": page.row_version}
        )

    @action(detail=False, methods=["post"])
    @extend_schema(
        operation_id="public_site_homepage_publish",
        request=LandingMutationVersionSerializer,
        responses=LandingPageSerializer,
    )
    def publish(self, request, *args, **kwargs) -> Response:
        payload = LandingMutationVersionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        page = landing_services.publish_page(
            self.get_object(),
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            request=request,
        )
        return Response(landing_services.internal_page_payload(page))

    @action(detail=False, methods=["post"])
    @extend_schema(
        operation_id="public_site_homepage_unpublish",
        request=LandingMutationVersionSerializer,
        responses=LandingPageSerializer,
    )
    def unpublish(self, request, *args, **kwargs) -> Response:
        payload = LandingMutationVersionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        page = landing_services.unpublish_page(
            self.get_object(),
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            request=request,
        )
        return Response(landing_services.internal_page_payload(page))


@extend_schema(tags=["public-site-cms"])
class LandingSectionViewSet(
    AuditContextMixin,
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Tenant-scoped section CRUD. The homepage is implicit from request.company."""

    queryset = LandingPageSection.objects.all()
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.PUBLIC_WEBSITE
    throttle_classes = [WriteScopedRateThrottle]
    throttle_scope = "default_write"
    serializer_class = LandingSectionSerializer
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    required_permissions = {
        "list": landing_services.VIEW_PERMISSION,
        "retrieve": landing_services.VIEW_PERMISSION,
        "create": landing_services.MANAGE_PERMISSION,
        "partial_update": landing_services.MANAGE_PERMISSION,
        "destroy": landing_services.MANAGE_PERMISSION,
        "duplicate": landing_services.MANAGE_PERMISSION,
    }

    def get_queryset(self):
        return (
            super()
            .get_queryset()
            .select_related("landing_page", "image")
            .prefetch_related(
                "translations", "featured_projects", "featured_units", "testimonials", "partners"
            )
            .order_by("position")
        )

    @extend_schema(
        operation_id="public_site_homepage_section_list",
        responses=LandingSectionSerializer(many=True),
    )
    def list(self, request, *args, **kwargs) -> Response:
        return Response(
            [landing_services.internal_section_payload(row) for row in self.get_queryset()]
        )

    @extend_schema(
        operation_id="public_site_homepage_section_retrieve",
        responses=LandingSectionSerializer,
    )
    def retrieve(self, request, *args, **kwargs) -> Response:
        return Response(landing_services.internal_section_payload(self.get_object()))

    @extend_schema(
        operation_id="public_site_homepage_section_create",
        request=LandingSectionCreateSerializer,
        responses={201: LandingSectionSerializer},
    )
    def create(self, request, *args, **kwargs) -> Response:
        payload = LandingSectionCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        page = landing_services.ensure_landing_page(_company_of(request))
        section = landing_services.create_section(
            page, dict(payload.validated_data), actor=request.user, request=request
        )
        return Response(landing_services.internal_section_payload(section), status=201)

    @extend_schema(
        operation_id="public_site_homepage_section_update",
        request=LandingSectionUpdateSerializer,
        responses=LandingSectionSerializer,
    )
    def partial_update(self, request, *args, **kwargs) -> Response:
        payload = LandingSectionUpdateSerializer(data=request.data, partial=True)
        payload.is_valid(raise_exception=True)
        section = landing_services.update_section(
            self.get_object(),
            dict(payload.validated_data),
            actor=request.user,
            request=request,
        )
        return Response(landing_services.internal_section_payload(section))

    @extend_schema(
        operation_id="public_site_homepage_section_delete",
        responses={204: None},
    )
    def destroy(self, request, *args, **kwargs) -> Response:
        landing_services.delete_section(self.get_object(), actor=request.user, request=request)
        return Response(status=204)

    @action(detail=True, methods=["post"])
    @extend_schema(
        operation_id="public_site_homepage_section_duplicate",
        request=None,
        responses={201: LandingSectionSerializer},
    )
    def duplicate(self, request, *args, **kwargs) -> Response:
        section = landing_services.duplicate_section(
            self.get_object(), actor=request.user, request=request
        )
        return Response(landing_services.internal_section_payload(section), status=201)


@extend_schema(tags=["public-site-cms"])
class LandingFeaturedOptionsViewSet(viewsets.GenericViewSet):
    """Small tenant-scoped selector source for CMS featured-content pickers."""

    queryset = Testimonial.objects.none()
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.PUBLIC_WEBSITE
    required_permission = landing_services.VIEW_PERMISSION
    serializer_class = LandingFeaturedOptionsSerializer

    @extend_schema(
        operation_id="public_site_homepage_featured_options",
        parameters=[
            OpenApiParameter(
                name="kind",
                type=str,
                enum=("projects", "apartments", "testimonials", "partners"),
                description="Tenant-owned entity type to list.",
            ),
            OpenApiParameter(
                name="q",
                type=str,
                description="Optional case-insensitive label search.",
            ),
        ],
        responses=LandingFeaturedOptionsSerializer,
    )
    def list(self, request, *args, **kwargs) -> Response:
        company = _company_of(request)
        kind = request.query_params.get("kind", "projects")
        query = str(request.query_params.get("q", "")).strip()
        if kind == "projects":
            from apps.projects.models import Project

            rows = Project.objects.for_company(company).filter(
                is_active=True,
                status__in=(Project.Status.ACTIVE, Project.Status.COMPLETED),
            )
            if query:
                rows = rows.filter(name__icontains=query)
            data = [{"id": str(row.pk), "label": row.name} for row in rows.order_by("name")[:50]]
        elif kind == "apartments":
            from apps.properties.models import Unit

            rows = (
                Unit.objects.for_company(company)
                .filter(
                    is_active=True,
                    status=Unit.Status.AVAILABLE,
                    project__is_active=True,
                    building__is_active=True,
                )
                .select_related("project", "building")
            )
            if query:
                rows = rows.filter(Q(number__icontains=query) | Q(project__name__icontains=query))
            data = [
                {
                    "id": str(row.pk),
                    "label": f"{row.project.name} · {row.building.name} · {row.number}",
                }
                for row in rows.order_by("project__name", "number")[:50]
            ]
        elif kind == "testimonials":
            rows = Testimonial.objects.for_company(company)
            if query:
                rows = rows.filter(author_name__icontains=query)
            data = [
                {"id": str(row.pk), "label": row.author_name, "status": row.status}
                for row in rows.order_by("author_name")[:50]
            ]
        elif kind == "partners":
            rows = Partner.objects.for_company(company)
            if query:
                rows = rows.filter(name__icontains=query)
            data = [
                {"id": str(row.pk), "label": row.name, "status": row.status}
                for row in rows.order_by("name")[:50]
            ]
        else:
            raise err.ValidationError(
                "Unknown selector kind.",
                details=[{"field": "kind", "code": "invalid_choice"}],
            )
        return Response({"results": data})
