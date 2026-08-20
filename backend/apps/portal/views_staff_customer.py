"""Мизи кории КОРМАНД барои муштариён — ``/api/v1/customers/…`` (9.1–9.2).

Се қоидаи ҳатмии viewset-ҳои лоиҳа (услуби Phase 6/7/8):

1. **Ҳар action калиди худро дар ``required_permissions`` дорад** ва калиди
   ``default`` ба коди «ҳеҷ кас надорад» баста аст — action-и фаромӯшшуда
   ПӮШИДА мемонад, на кушода.
2. **Ҳар mutation бо ``expected_version`` дар дохили transaction пас аз
   ``select_for_update``.**
3. **DELETE = soft-delete бо version.**

*** PII ***

Флаги ``pii_visible`` (``customers.view_sensitive``) ЯК БОР дар context
ҳисоб мешавад; бе он телефон ва email маскшуда мебароянд. Ҷустуҷӯ аз рӯи
телефон/email ҚАСДАН НЕСТ — вагарна ҳар корманд метавонист мавҷудияти
рақамро бе иҷозати ҳассос тасдиқ кунад.

*** ТОКЕНИ ДАЪВАТ ***

``POST /customers/{id}/invite/`` токени хомро ТАНҲО вақте бармегардонад, ки
``settings.PORTAL_EXPOSE_INVITE_TOKEN`` рост бошад (дар dev/test пешфарз
рост, дар production ҳатман хомӯш ва ``config/settings/production.py`` онро
дар вақти оғоз месанҷад). Вагарна ҷавоб танҳо ``expires_at`` дорад. Токен ба
``log``/``audit`` ҲЕҶ ГОҲ намеравад.

【PHASE 16】Ин ҷавоб дигар ягона роҳи расидани токен НЕСТ: худи
``services_customer.invite_customer`` акнун мактуби даъватро мефиристад. То
Phase 16 ҳарду роҳ дар production баста буданд ва ҷараён мурда буд — калиди
``PORTAL_EXPOSE_INVITE_TOKEN`` танҳо барои QA/e2e мемонад, на ҳамчун канали
таҳвил.
"""

from __future__ import annotations

from django.conf import settings
from django.db import transaction
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status as http_status
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import AuditContextMixin
from apps.common.permissions_drf import HasPermission
from apps.common.utils import json_safe
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_customer, services_dashboard, services_property
from .models_customer import CustomerProfile
from .models_property import CustomerProperty
from .serializers_staff import (
    CustomerCreateSerializer,
    CustomerInviteResponseSerializer,
    CustomerInviteSerializer,
    CustomerPropertyCreateSerializer,
    CustomerPropertySerializer,
    CustomerPropertyTransitionSerializer,
    CustomerSerializer,
    CustomerStatusSerializer,
    CustomerUpdateSerializer,
)
from .serializers_staff_handover import CustomerTimelineRowSerializer

VIEW_PERMISSION = "customers.view"
MANAGE_PERMISSION = "customers.manage"
INVITE_PERMISSION = "customers.invite"
SENSITIVE_PERMISSION = "customers.view_sensitive"

#: Коди «ҳеҷ кас надорад» — action-и ба ``required_permissions`` илованашуда
#: бо он пӯшида мемонад (ҳамон доми Phase 5).
_PERMISSION_DENY_ALL = "customers.__unmapped_action__"

STAFF_TAG = "customers"


def expose_invite_token() -> bool:
    """Оё токени хом дар ҷавоб бармегардад (dev/QA)."""
    return bool(getattr(settings, "PORTAL_EXPOSE_INVITE_TOKEN", False))


#: Сохтани линк ЯК нусха дорад ва он дар ``services_customer`` аст.
#:
#: 【ЧАРО КӮЧИД】То Phase 16 ин ҷо нусхаи ХУДИ view буд ва он линки шакли
#: ``<base>/<token>`` месохт — саҳифаи фаъолсозӣ бошад ``?token=`` мехонад.
#: Ҳоло, ки ҳамон линк ба МАКТУБ низ меравад, ду нусха маънои онро дошт, ки
#: муштарӣ ва QA ду линки ГУНОГУН мегиранд ва танҳо яктояш кор мекунад.
build_activation_url = services_customer.build_activation_url


def raise_link_not_found() -> None:
    """404-и ягона — cross-customer ҳеҷ гоҳ 403 намедиҳад (§98, банди 1)."""
    raise err.CustomerPropertyNotFound()


class CustomerViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """CRUD-и муштариён + даъват + ҳолати портал."""

    queryset = CustomerProfile.objects.select_related("contact", "user", "membership").all()
    serializer_class = CustomerSerializer
    detail_serializer_class = CustomerSerializer
    audit_entity = services_customer.ENTITY_TYPE
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CUSTOMER_PORTAL
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["portal_status", "preferred_language"]
    #: ДИҚҚАТ: телефон/email ҚАСДАН дар ҷустуҷӯ нестанд (ниг. шарҳи модул).
    search_fields = ["customer_number", "contact__display_name"]
    ordering_fields = ["customer_number", "portal_status", "created_at"]
    ordering = ["customer_number"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": MANAGE_PERMISSION,
        "update": MANAGE_PERMISSION,
        "partial_update": MANAGE_PERMISSION,
        "destroy": MANAGE_PERMISSION,
        "invite": INVITE_PERMISSION,
        "status": MANAGE_PERMISSION,
        "timeline": VIEW_PERMISSION,
        "properties": MANAGE_PERMISSION,
        "link_property": MANAGE_PERMISSION,
        "property_status": MANAGE_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_serializer_context(self):
        context = super().get_serializer_context()
        # Лazy import — ҳамон сабаби ``permissions_drf``: давраи import.
        from apps.permissions.services import authz

        context["pii_visible"] = authz.has_permission(
            context.get("membership"), SENSITIVE_PERMISSION
        )
        return context

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return CustomerCreateSerializer
        if self.action in {"update", "partial_update"}:
            return CustomerUpdateSerializer
        return CustomerSerializer

    # --- CRUD -----------------------------------------------------------------
    @extend_schema(tags=[STAFF_TAG], request=CustomerCreateSerializer, responses=CustomerSerializer)
    @idempotent("customer_create", required=False)
    def create(self, request, *args, **kwargs):
        write = CustomerCreateSerializer(data=request.data, context=self.get_serializer_context())
        write.is_valid(raise_exception=True)
        customer = services_customer.create_customer(
            company=request.company,
            contact=write.validated_data["contact"],
            actor=request.user,
            preferred_language=write.validated_data.get("preferred_language"),
            notes=write.validated_data.get("notes", ""),
            request=request,
        )
        rendered = json_safe(self._render(customer))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    def perform_update(self, serializer):
        """Audit-и навсозӣ БЕ қиматҳо — танҳо номи майдонҳои тағйирёфта."""
        instance = serializer.instance
        kwargs = self._actor_kwargs(creating=False)
        kwargs["row_version"] = instance.row_version + 1
        updated = serializer.save(**kwargs)
        self._record("updated", updated, new={"fields": sorted(serializer.validated_data.keys())})

    @extend_schema(tags=[STAFF_TAG], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            instance.soft_delete(by=request.user)
            services_customer.revoke_customer_sessions(instance, reason="customer_deleted")
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    # --- даъват ---------------------------------------------------------------
    @extend_schema(
        tags=[STAFF_TAG],
        summary="Даъвати муштарӣ ба портал",
        request=CustomerInviteSerializer,
        responses={200: CustomerInviteResponseSerializer},
    )
    @action(detail=True, methods=["post"])
    def invite(self, request, pk=None):
        payload = CustomerInviteSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        customer = self.get_object()
        invitation, raw_token = services_customer.invite_customer(
            customer=customer,
            actor=request.user,
            channel=payload.validated_data["channel"],
            ttl_hours=payload.validated_data["ttl_hours"],
            request=request,
        )
        exposed = expose_invite_token()
        body = {
            "invitation_id": invitation.id,
            "channel": invitation.channel,
            "expires_at": invitation.expires_at,
            # Дар production ҳарду ``null``-анд — токен ҳеҷ ҷо намемонад.
            "activation_token": raw_token if exposed else None,
            "activation_url": build_activation_url(raw_token) if exposed else None,
        }
        return Response(json_safe(CustomerInviteResponseSerializer(body).data))

    # --- ҳолати портал --------------------------------------------------------
    @extend_schema(
        tags=[STAFF_TAG],
        summary="Тағйири ҳолати портали муштарӣ",
        request=CustomerStatusSerializer,
        responses=CustomerSerializer,
    )
    @action(detail=True, methods=["post"], url_path="status")
    def status(self, request, pk=None):
        payload = CustomerStatusSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            customer = self.locked_instance(
                expected_version=payload.validated_data["expected_version"]
            )
            services_customer.set_portal_status(
                customer=customer,
                to_status=payload.validated_data["to_status"],
                actor=request.user,
                reason=payload.validated_data.get("reason", ""),
                request=request,
            )
        return Response(json_safe(self._render(customer)))

    # --- timeline (§77) -------------------------------------------------------
    @extend_schema(
        tags=[STAFF_TAG],
        summary="Timeline-и муштарӣ (шартнома, пардохт, ҳуҷҷат, дархост, супоридан)",
        responses={200: CustomerTimelineRowSerializer(many=True)},
    )
    @action(detail=True, methods=["get"], url_path="timeline")
    def timeline(self, request, pk=None):
        """Ҳикояи КОРИИ як муштарӣ — аз ҷадвалҳои домен, на аз audit.

        Сабаб дар ``services_dashboard`` навишта шудааст: ``AuditEvent`` сабти
        техникист ва ``old_values``-и он метавонад ёддошти дохилиро дар бар
        гирад, бинобар ин ба сатҳи муросилот бароварда намешавад — ҳатто ба
        корманд, зеро ҳамон endpoint пагоҳ ба нақши поёнтар кушода мешавад.
        """
        rows = services_dashboard.build_customer_timeline(self.get_object())
        return Response(json_safe(CustomerTimelineRowSerializer(rows, many=True).data))

    # --- алоқаи объект --------------------------------------------------------
    def _links_queryset(self, customer):
        return (
            CustomerProperty.objects.for_company(self.request.company)
            .select_related("unit", "project")
            .filter(customer=customer)
        )

    @extend_schema(
        tags=[STAFF_TAG],
        summary="Рӯйхати объектҳои муштарӣ",
        responses={200: CustomerPropertySerializer(many=True)},
    )
    @action(detail=True, methods=["get"], url_path="properties")
    def properties(self, request, pk=None):
        customer = self.get_object()
        queryset = self._links_queryset(customer).order_by("-created_at")
        page = self.paginate_queryset(queryset)
        source = page if page is not None else queryset
        data = CustomerPropertySerializer(source, many=True).data
        if page is not None:
            return self.get_paginated_response(data)
        return Response(data)

    @extend_schema(
        tags=[STAFF_TAG],
        summary="Бастани объект ба муштарӣ",
        request=CustomerPropertyCreateSerializer,
        responses={201: CustomerPropertySerializer},
    )
    @action(detail=True, methods=["post"], url_path="properties/link")
    @idempotent("customer_property_link", required=False)
    def link_property(self, request, pk=None):
        customer = self.get_object()
        write = CustomerPropertyCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        link = services_property.link_property(
            company=request.company,
            customer=customer,
            unit=write.validated_data["unit"],
            role=write.validated_data["role"],
            status=write.validated_data["status"],
            reservation=write.validated_data.get("reservation"),
            opportunity=write.validated_data.get("opportunity"),
            share_percent=write.validated_data.get("share_percent"),
            actor=request.user,
            request=request,
        )
        return Response(json_safe(CustomerPropertySerializer(link).data), status=201)

    @extend_schema(
        tags=[STAFF_TAG],
        summary="Гузариши ҳолати алоқаи объект",
        request=CustomerPropertyTransitionSerializer,
        responses=CustomerPropertySerializer,
        # ``link_id`` майдони ``CustomerProfile`` нест, бинобар ин spectacular
        # навъи онро аз модел ҳосил карда наметавонад — ошкоро эълон мешавад.
        parameters=[
            OpenApiParameter(
                name="link_id",
                type=OpenApiTypes.UUID,
                location=OpenApiParameter.PATH,
                description="UUID-и алоқаи муштарӣ ↔ объект.",
            )
        ],
    )
    @action(detail=True, methods=["post"], url_path="properties/(?P<link_id>[^/.]+)/status")
    def property_status(self, request, pk=None, link_id=None):
        customer = self.get_object()
        payload = CustomerPropertyTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        # Cross-customer/cross-tenant -> 404 (объект дар queryset нест).
        link = self._links_queryset(customer).filter(pk=link_id).first()
        if link is None:
            raise_link_not_found()
        updated = services_property.transition_property(
            link=link,
            to_status=payload.validated_data["to_status"],
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            reason=payload.validated_data.get("reason", ""),
            request=request,
        )
        return Response(json_safe(CustomerPropertySerializer(updated).data))


class CustomerPropertyViewSet(
    AuditContextMixin, InventoryViewSetMixin, viewsets.ReadOnlyModelViewSet
):
    """Рӯйхати ҳамаи алоқаҳои ширкат (мизи кории корманд).

    Танҳо ХОНДАН: сохтан ва гузариш аз зерроҳҳои ``/customers/{id}/properties/``
    мераванд, то ҳар навиштан ҳатман контексти муштариро дошта бошад ва
    ``lock_and_check`` ҷои ягона монад.
    """

    queryset = CustomerProperty.objects.select_related("unit", "project", "customer").all()
    serializer_class = CustomerPropertySerializer
    detail_serializer_class = CustomerPropertySerializer
    audit_entity = services_property.ENTITY_TYPE
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CUSTOMER_PORTAL
    http_method_names = ["get", "head", "options"]
    filterset_fields = ["status", "role", "project", "unit", "customer"]
    ordering_fields = ["created_at", "status"]
    ordering = ["-created_at"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }
