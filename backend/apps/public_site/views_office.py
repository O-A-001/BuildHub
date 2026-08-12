"""View-ҳои офисҳои оммавӣ (Phase 4.13).

Ду сарҳад дар як модул, зеро онҳо ҲАМОН модели маълумотро мебинанд:

* **Оммавӣ (беном):** ``GET /api/public/v1/offices/``;
* **Manage (dashboard):** ``/api/v1/public-site/offices/…`` — CRUD, тартиб,
  тарҷума, publish/unpublish.

**ФОРМАИ ТАМОС ИН ҶО НЕСТ — ҚАСДАН.** Phase 4.9 аллакай
``POST /api/public/v1/inquiries/`` (``views_inquiry`` + ``services_inquiry``)
дорад: он antispam, ҳадди суръат, идемпотентӣ, рақами истинод, audit-и бе-PII
ва занҷири пурраи CRM (Contact → Lead → UnitInterest → Activity) дорад.
Саҳифаи «Тамос» ҲАМОН endpoint-ро бо ``topic=general`` ва ``source_page``-и
саҳифаи тамос истифода мебарад. Роҳи дуюми навиштан маънои ду маҷмӯи қоидаи
antispam ва ду ҷои ислоҳи ҳар камбудиро медошт — маҳз ҳамон камбудӣ, ки
қарордоди фаза онро ошкоро манъ мекунад.

Мантиқи домен дар ``services_office`` аст; view танҳо оркестратсия ва
HTTP-семантика (кэш, ETag, кодҳои хато) мекунад.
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
from apps.common.versioning import LockedVersionMixin
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services, services_office
from .models_office import PublicOffice
from .serializers_office import (
    OfficeManageSerializer,
    OfficeReorderSerializer,
    OfficeTranslationsWriteSerializer,
    OfficeWriteSerializer,
    PublicOfficesResponseSerializer,
)
from .views_public import PublicSiteBaseView

_LOCALE_PARAM = OpenApiParameter(
    name="locale",
    type=str,
    location=OpenApiParameter.QUERY,
    required=False,
    description="tg|ru|en; бе он — default_locale-и сайт.",
)


# --- Сарҳади оммавӣ ---------------------------------------------------------------
class PublicOfficeListView(PublicSiteBaseView):
    """``GET /api/public/v1/offices/`` — офисҳои НАШРШУДАи tenant."""

    @extend_schema(
        tags=["public-site"],
        operation_id="public_offices",
        parameters=[_LOCALE_PARAM],
        responses=PublicOfficesResponseSerializer,
        description=(
            "Рӯйхати офисҳои нашршудаи ширкат бо суроға, тамос, соатҳои корӣ ва "
            "координати оммавӣ. Офиси `show_map=False` координат НАМЕГИРАД; "
            "`show_phones`/`show_emails`/`show_working_hours` ҳамон тавр блоки "
            "худро тамоман мебанданд. Матн аз snapshot-и НАШРШУДА меояд. "
            "Хатоҳо: 404 `tenant_not_found` / `site_not_published` / "
            "`company_suspended`, 400 `locale_not_supported`, 429 `rate_limited`."
        ),
    )
    def get(self, request: Request) -> Response:
        resolved, locale = self.get_public_context(request)
        payload = services_office.public_offices_payload(resolved.company, resolved.site, locale)
        return self.conditional_response(request, payload)


# --- Manage API (dashboard) --------------------------------------------------------
def _company_of(request):
    company = getattr(request, "company", None)
    if company is None:
        raise err.CompanyRequired()
    return company


@extend_schema(tags=["public-site-manage"])
class PublicOfficeViewSet(
    AuditContextMixin,
    TenantScopedViewSetMixin,
    LockedVersionMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Идоракунии офисҳо: CRUD, тартиб, тарҷума, publish/unpublish.

    ``lookup_field`` ``public_id`` аст, на ``pk``: dashboard низ бо
    идентификатори оммавӣ кор мекунад, то ҳеҷ компонент тасодуфан ID-и
    дохилиро ба URL-и оммавӣ набарорад.
    """

    queryset = PublicOffice.objects.all()
    serializer_class = OfficeManageSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.PUBLIC_WEBSITE
    throttle_classes = [WriteScopedRateThrottle]
    throttle_scope = "default_write"
    lookup_field = "public_id"
    lookup_url_kwarg = "public_id"
    http_method_names = ["get", "post", "patch", "put", "delete", "head", "options"]
    audit_entity = services_office.OFFICE_ENTITY
    required_permissions = {
        "list": services.VIEW_PERMISSION,
        "retrieve": services.VIEW_PERMISSION,
        "create": services.MANAGE_PERMISSION,
        "partial_update": services.MANAGE_PERMISSION,
        "destroy": services.MANAGE_PERMISSION,
        "translations": services.MANAGE_PERMISSION,
        "reorder": services.MANAGE_PERMISSION,
        "publish": services.PUBLISH_PERMISSION,
        "unpublish": services.PUBLISH_PERMISSION,
    }

    def get_queryset(self):
        return (
            super()
            .get_queryset()
            .prefetch_related("translations")
            .order_by("display_order", "created_at")
        )

    # --- намоиш -----------------------------------------------------------------
    def _payload(self, office: PublicOffice) -> dict:
        translations = {
            row.locale: {
                "title": row.title,
                "address_line": row.address_line,
                "description": row.description,
                "directions": row.directions,
            }
            for row in office.translations.all()
        }
        from .validators_office import normalize_working_hours

        raw = {
            "public_id": office.public_id,
            "name": office.name,
            "office_type": office.office_type,
            "address": office.address,
            "city": office.city,
            "district": office.district,
            "region": office.region,
            "country": office.country,
            "postal_code": office.postal_code,
            "latitude": office.latitude,
            "longitude": office.longitude,
            "phones": list(office.phones or []),
            "emails": list(office.emails or []),
            "working_hours": normalize_working_hours(office.working_hours),
            "display_order": office.display_order,
            "is_primary": office.is_primary,
            "show_map": office.show_map,
            "show_phones": office.show_phones,
            "show_emails": office.show_emails,
            "show_working_hours": office.show_working_hours,
            "publication_status": office.publication_status,
            "is_public": office.is_public,
            "published_at": office.published_at,
            "row_version": office.row_version,
            "translations": translations,
            "publish_blockers": services_office.office_publish_blockers(office),
        }
        return dict(OfficeManageSerializer(raw).data)

    def _render(self, office: PublicOffice, *, status_code: int = 200) -> Response:
        return Response(self._payload(office), status=status_code)

    def list(self, request, *args, **kwargs) -> Response:
        rows = [self._payload(office) for office in self.get_queryset()]
        return Response({"count": len(rows), "results": rows})

    def retrieve(self, request, *args, **kwargs) -> Response:
        return self._render(self.get_object())

    # --- mutation ---------------------------------------------------------------
    def create(self, request, *args, **kwargs) -> Response:
        payload = OfficeWriteSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        office = services_office.create_office(
            _company_of(request),
            dict(payload.validated_data),
            actor=request.user,
            request=request,
        )
        return self._render(office, status_code=201)

    def partial_update(self, request, *args, **kwargs) -> Response:
        payload = OfficeWriteSerializer(data=request.data, partial=True)
        payload.is_valid(raise_exception=True)
        data = dict(payload.validated_data)
        office = self.atomic_locked(
            lambda row: services_office.update_office(
                row, data, actor=request.user, request=request
            )
        )
        return self._render(office)

    def destroy(self, request, *args, **kwargs) -> Response:
        services_office.delete_office(self.get_object(), actor=request.user, request=request)
        return Response(status=204)

    # ``PUT`` семантикаи дурустро ифода мекунад (ивази пурраи локалҳои
    # додашуда), вале ``POST`` низ қабул мешавад: adapter-и HTTP-и
    # ``@buildhub/api-client`` ба зерсохторҳо танҳо ``get/post/patch/del``
    # медиҳад. Илова кардани ``put`` ба он interface файли МУШТАРАКИ
    # ``index.ts``-ро талаб мекард; ду метод дар як action арзонтар ва
    # бехатартар аст — рафтор айнан як хел мемонад.
    @action(detail=True, methods=["put", "post"])
    def translations(self, request, *args, **kwargs) -> Response:
        payload = OfficeTranslationsWriteSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        rows = {
            locale: dict(values)
            for locale, values in dict(payload.validated_data)["translations"].items()
        }
        office = services_office.replace_translations(
            self.get_object(), rows, actor=request.user, request=request
        )
        office.refresh_from_db()
        return self._render(office)

    @action(detail=False, methods=["post"])
    def reorder(self, request, *args, **kwargs) -> Response:
        payload = OfficeReorderSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        services_office.reorder_offices(
            _company_of(request),
            [str(value) for value in payload.validated_data["order"]],
            actor=request.user,
            request=request,
        )
        return self.list(request, *args, **kwargs)

    @action(detail=True, methods=["post"])
    def publish(self, request, *args, **kwargs) -> Response:
        office = self.atomic_locked(
            lambda row: services_office.publish_office(row, actor=request.user, request=request)
        )
        return self._render(office)

    @action(detail=True, methods=["post"])
    def unpublish(self, request, *args, **kwargs) -> Response:
        office = self.atomic_locked(
            lambda row: services_office.unpublish_office(row, actor=request.user, request=request)
        )
        return self._render(office)
