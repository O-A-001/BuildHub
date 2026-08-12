"""API-и контактҳои CRM.

``required_permissions`` ҲАМАИ action-ҳоро дар бар мегирад — калиди набуда
маънои «бе санҷиш» дорад ва ин хатари воқеии амниятист, на камбудии услуб:
``HasPermission`` барои action-и номаълум ``None`` мегирад ва дархостро
мегузаронад.

Ниқобкунии маълумоти ҳассос ду ҷо иҷро мешавад ва ҳарду ҳатмист: дар
serializer (он чи корбар мебинад) ва дар аудит (он чи дар журнал мемонад).
Барои ҳамин ``perform_create``/``perform_update``-и меросӣ иваз шудаанд —
варианти пешфарзи ``InventoryViewSetMixin`` тамоми ``serializer.data``-ро ба
журнал мебарад ва ин рақами телефони хомро ба журнал мебурд.
"""

from __future__ import annotations

from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import AuditContextMixin
from apps.common.permissions_drf import HasPermission
from apps.common.throttling import CompanyScopedRateThrottle
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_contacts as services
from .filters_contacts import ContactFilter
from .models import CRMContact
from .serializers_contacts import (
    ContactArchiveSerializer,
    ContactDetailSerializer,
    ContactListSerializer,
    ContactMergeSerializer,
    ContactRestoreSerializer,
    ContactWriteSerializer,
)


class CRMContactViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """CRUD + бойгонӣ/барқарорсозӣ + муттаҳидсозӣ + дубликатҳо."""

    audit_entity = "crm_contact"
    detail_serializer_class = ContactDetailSerializer
    queryset = CRMContact.objects.select_related("assigned_to").all()
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CRM
    required_permissions = {
        "list": "crm_contact.view",
        "retrieve": "crm_contact.view",
        "create": "crm_contact.create",
        "update": "crm_contact.update",
        "partial_update": "crm_contact.update",
        "archive": "crm_contact.archive",
        "restore": "crm_contact.restore",
        "merge": "crm_contact.merge",
        "duplicates": "crm_contact.view",
    }
    # ``delete`` умуман нест: контакт ҳазф намешавад, балки бойгонӣ мешавад —
    # ба он таърих, ҳисобот ва шартномаҳо истинод мекунанд.
    http_method_names = ["get", "post", "patch", "head", "options"]
    filterset_class = ContactFilter
    ordering_fields = ["display_name", "created_at", "updated_at", "city"]
    ordering = ["display_name", "-created_at"]
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope_map = {
        "create": "crm_contact_write",
        "update": "crm_contact_write",
        "partial_update": "crm_contact_write",
        "archive": "crm_contact_write",
        "restore": "crm_contact_write",
        "merge": "crm_contact_merge",
    }

    def get_queryset(self):
        """Бойгонӣ аз рӯйхат пинҳон аст, вале аз рӯи ID дастрас мемонад.

        ``retrieve``/``restore`` бояд контакти бойгонишударо ёбанд, вагарна
        барқарорсозӣ ғайриимкон мешуд.
        """
        queryset = super().get_queryset()
        include_archived = str(self.request.query_params.get("include_archived", "")).lower() in (
            "1",
            "true",
            "yes",
        )
        if self.action == "list" and not include_archived:
            queryset = queryset.filter(archived_at__isnull=True)
        return queryset

    def get_serializer_class(self):
        if self.action == "list":
            return ContactListSerializer
        if self.action in ("create", "update", "partial_update"):
            return ContactWriteSerializer
        return ContactDetailSerializer

    def _has_permission(self, code: str) -> bool:
        """Иҷозати корбари ҷориро месанҷад (барои қабати service)."""
        from apps.permissions.services import authz

        return authz.has_permission(self.request.membership, code)

    def _detail(self, contact: CRMContact) -> dict:
        return ContactDetailSerializer(contact, context=self.get_serializer_context()).data

    # --- сохтан ва навсозӣ ---------------------------------------------------
    def create(self, request, *args, **kwargs):
        """Контакти нав — нормализатсия ва санҷиши дубликат дар service."""
        write = ContactWriteSerializer(data=request.data, context=self.get_serializer_context())
        write.is_valid(raise_exception=True)
        contact = services.create_contact(
            company=request.company,
            data=dict(write.validated_data),
            actor=request.user,
            force=write.force_requested,
            has_permission=self._has_permission,
        )
        self._record(
            "created",
            contact,
            new=services.contact_snapshot(contact),
            severity="notice",
        )
        return Response(self._detail(contact), status=201)

    def perform_update(self, serializer):
        """Version аллакай дар ``update()`` дар дохили қулф санҷида шудааст."""
        instance = serializer.instance
        before = services.contact_snapshot(instance)
        data = serializer.validated_data
        # Навсозӣ низ метавонад дубликат созад (телефони контакти дигар ворид
        # шуд) — ҳамон санҷиш бо ҳамон қоидаи ``force`` кор мекунад.
        services.assert_no_duplicate(
            instance.company,
            phone=data.get("primary_phone", instance.primary_phone),
            email=data.get("email", instance.email),
            exclude_pk=instance.pk,
            force=getattr(serializer, "force_requested", False),
            has_permission=self._has_permission,
        )
        updated = serializer.save(
            updated_by=self.request.user,
            row_version=instance.row_version + 1,
        )
        self._record("updated", updated, old=before, new=services.contact_snapshot(updated))

    # ``update()`` аз ``InventoryViewSetMixin`` меояд: он version-и ҳатмиро
    # мехонад, сатрро қулф мекунад ва ҷавобро тавассути
    # ``detail_serializer_class`` (яъне бо ниқобкунӣ) render мекунад — навсозӣ
    # роҳи убури ниқоб шуда наметавонад.

    # --- бойгонӣ ва барқарорсозӣ ---------------------------------------------
    @extend_schema(
        tags=["crm-contacts"], request=ContactArchiveSerializer, responses=ContactDetailSerializer
    )
    @action(detail=True, methods=["post"])
    def archive(self, request, pk=None):
        """Контактро ба бойгонӣ мебарад (soft) — version ҳатмист."""
        payload = ContactArchiveSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        reason = payload.validated_data.get("reason", "")
        expected = self.get_expected_version()
        contact = self.get_object()
        before = services.contact_snapshot(contact)
        contact = services.archive_contact(
            contact, expected_version=expected, actor=request.user, reason=reason
        )
        self._record(
            "archived",
            contact,
            old=before,
            new=services.contact_snapshot(contact),
            severity="warning",
            reason=reason,
        )
        return Response(self._detail(contact))

    @extend_schema(
        tags=["crm-contacts"], request=ContactRestoreSerializer, responses=ContactDetailSerializer
    )
    @action(detail=True, methods=["post"])
    def restore(self, request, pk=None):
        """Контактро аз бойгонӣ бармегардонад."""
        payload = ContactRestoreSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        reason = payload.validated_data.get("reason", "")
        expected = self.get_expected_version()
        contact = self.get_object()
        before = services.contact_snapshot(contact)
        contact = services.restore_contact(
            contact, expected_version=expected, actor=request.user, reason=reason
        )
        self._record(
            "restored",
            contact,
            old=before,
            new=services.contact_snapshot(contact),
            severity="notice",
            reason=reason,
        )
        return Response(self._detail(contact))

    # --- муттаҳидсозӣ ---------------------------------------------------------
    @extend_schema(
        tags=["crm-contacts"], request=ContactMergeSerializer, responses=ContactDetailSerializer
    )
    @action(detail=True, methods=["post"])
    def merge(self, request, pk=None):
        """Контакти манбаъро ба ҳамин контакт (ҳадаф) муттаҳид мекунад.

        Аудит дар дохили худи transaction-и service навишта мешавад (он ҷо
        old/new-и ҳарду сатр дастрас аст), бинобар ин ин ҷо такрор намешавад.
        """
        payload = ContactMergeSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data

        target = self.get_object()
        source = (
            CRMContact.objects.for_company(request.company).filter(pk=data["source_id"]).first()
        )
        if source is None:
            # Контакти ширкати дигар танҳо 404 медиҳад — мавҷудияти он ошкор
            # намешавад (ниг. 06-api/errors.md §14).
            raise err.NotFound()

        target, source, _report = services.merge_contacts(
            company=request.company,
            target=target,
            source=source,
            actor=request.user,
            expected_target_version=data["expected_version"],
            expected_source_version=data["expected_source_version"],
            field_choices=data.get("field_choices") or {},
            reason=data["reason"],
            membership=request.membership,
            request=request,
        )
        transaction.on_commit(lambda: services.notify_merge(target, source, actor=request.user))
        return Response(self._detail(target))

    # --- дубликатҳо -----------------------------------------------------------
    @extend_schema(tags=["crm-contacts"], responses=ContactListSerializer(many=True))
    @action(detail=True, methods=["get"])
    def duplicates(self, request, pk=None):
        """Контактҳои эҳтимолан такрории ҳамин контактро бармегардонад."""
        contact = self.get_object()
        # ``select_related`` ин ҷо ҳатмист: ин action ҳамон
        # ``ContactListSerializer``-ро истифода мебарад, ки ``assigned_to_name``
        # дорад — бе он ҳар сатри дубликат як query-и иловагӣ медод (N+1).
        queryset = (
            services.find_duplicates(
                request.company,
                phone=contact.primary_phone,
                email=contact.email,
                exclude_pk=contact.pk,
            )
            .select_related("assigned_to")
            .order_by("display_name")
        )
        page = self.paginate_queryset(queryset)
        serializer = ContactListSerializer(page, many=True, context=self.get_serializer_context())
        return self.get_paginated_response(serializer.data)
