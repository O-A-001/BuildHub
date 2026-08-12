"""Мизи кории КОРМАНД — супоридан ва кафолат (``/api/v1/customers/…``, 9.8).

Ҳамон се қоидаи viewset-ҳои лоиҳа: калиди иҷозат барои ҲАР action (+
``default``-и пӯшида), ``expected_version`` барои ҳар mutation ва
soft-delete бо version.

*** ЧАРО ДУ ИҶОЗАТИ ҶУДО ***

``customers.manage_handover`` иҷозати БАЛАНДХАТАР аст: он калиди квартираро
медиҳад ва санади ҳуқуқӣ мебандад. ``customers.manage_warranty`` бошад кори
ҳаррӯзаи шӯъбаи хидматрасонист. Дар як иҷозат ҷамъ кардани онҳо маънои онро
дошт, ки барои қабули даъвои оддии кафолатӣ ба корманд ҳуқуқи бастани санади
супоридан дода мешуд.
"""

from __future__ import annotations

from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import status as http_status
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import AuditContextMixin
from apps.common.permissions_drf import HasPermission
from apps.common.utils import safe_json
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_handover, services_warranty
from .models_handover import (
    HandoverAcceptance,
    HandoverAppointment,
    HandoverChecklistItem,
    HandoverDefectReporter,
    HandoverDocument,
)
from .models_warranty import WarrantyPeriod
from .serializers_staff_handover import (
    HandoverAcceptanceSerializer,
    HandoverAcceptStaffSerializer,
    HandoverAppointmentSerializer,
    HandoverChecklistCreateSerializer,
    HandoverChecklistItemUpdateSerializer,
    HandoverChecklistSerializer,
    HandoverDefectCreateSerializer,
    HandoverDefectSerializer,
    HandoverDocumentCreateSerializer,
    HandoverDocumentSerializer,
    HandoverReadinessSerializer,
    HandoverScheduleSerializer,
    HandoverTransitionSerializer,
    PropertyHandoverCreateSerializer,
    PropertyHandoverSerializer,
    PropertyHandoverUpdateSerializer,
    WarrantyPeriodCreateSerializer,
    WarrantyPeriodSerializer,
    WarrantyRequestCreateSerializer,
    WarrantyRequestSerializer,
    WarrantyStatusHistorySerializer,
    WarrantyTransitionSerializer,
)

VIEW_PERMISSION = "customers.view"
MANAGE_HANDOVER = "customers.manage_handover"
MANAGE_WARRANTY = "customers.manage_warranty"

#: Коди «ҳеҷ кас надорад» — action-и ба ``required_permissions``
#: илованашуда бо он пӯшида мемонад (доми Phase 5).
_PERMISSION_DENY_ALL = "customers.__unmapped_action__"

STAFF_HANDOVER_TAG = "customers-handover"
STAFF_WARRANTY_TAG = "customers-warranty"


class CustomerHandoverViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """``/api/v1/customers/handovers/`` — тамоми раванди супоридан."""

    queryset = services_handover.handover_queryset()
    serializer_class = PropertyHandoverSerializer
    detail_serializer_class = PropertyHandoverSerializer
    audit_entity = services_handover.ENTITY_TYPE
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CUSTOMER_PORTAL
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["status", "customer", "property"]
    search_fields = ["handover_number"]
    ordering_fields = ["created_at", "status"]
    ordering = ["-created_at"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "readiness": VIEW_PERMISSION,
        "appointments": VIEW_PERMISSION,
        "acceptance": VIEW_PERMISSION,
        "checklist": MANAGE_HANDOVER,
        "defects": MANAGE_HANDOVER,
        "documents": MANAGE_HANDOVER,
        "create": MANAGE_HANDOVER,
        "update": MANAGE_HANDOVER,
        "partial_update": MANAGE_HANDOVER,
        "destroy": MANAGE_HANDOVER,
        "transition": MANAGE_HANDOVER,
        "schedule": MANAGE_HANDOVER,
        "accept": MANAGE_HANDOVER,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return PropertyHandoverCreateSerializer
        if self.action in {"update", "partial_update"}:
            return PropertyHandoverUpdateSerializer
        return PropertyHandoverSerializer

    # --- CRUD -----------------------------------------------------------------
    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        request=PropertyHandoverCreateSerializer,
        responses={201: PropertyHandoverSerializer},
    )
    @idempotent("customer_handover_create", required=False)
    def create(self, request, *args, **kwargs):
        write = PropertyHandoverCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        row = services_handover.create_handover(
            company=request.company,
            property=write.validated_data["property"],
            note=write.validated_data.get("note", ""),
            actor=request.user,
            request=request,
        )
        body = safe_json(PropertyHandoverSerializer(row).data)
        return Response(body, status=201, headers=self.get_success_headers(body))

    @extend_schema(tags=[STAFF_HANDOVER_TAG], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    # --- омодагӣ ---------------------------------------------------------------
    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        summary="Санҷиши омодагии супоридан (§63)",
        responses={200: HandoverReadinessSerializer},
    )
    @action(detail=True, methods=["get"], url_path="readiness")
    def readiness(self, request, pk=None):
        handover = self.get_object()
        result = services_handover.refresh_readiness(handover, actor=request.user)
        # *** ЧАРО ИН ҶО ``safe_json`` НЕСТ ***
        # ``mask_sensitive`` калиди ``code``-ро СЕКРЕТ мешуморад (он барои
        # ``otp_code``/``recovery_code`` навишта шудааст) ва ҳар blocker-ро ба
        # ``"***"`` табдил медод — яъне корманд рӯйхати сабабҳоро умуман
        # намедид. Ин ҷавоб ҳеҷ сирр надорад: сатрҳои ``code``/``message``-и
        # СЕРВЕР ва ду адад.
        return Response(HandoverReadinessSerializer(result).data)

    # --- гузариш ---------------------------------------------------------------
    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        summary="Гузариши ҳолати супоридан",
        request=HandoverTransitionSerializer,
        responses={200: PropertyHandoverSerializer},
    )
    @action(detail=True, methods=["post"], url_path="transition")
    def transition(self, request, pk=None):
        payload = HandoverTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        row = services_handover.transition_handover(
            handover=self.get_object(),
            to_status=payload.validated_data["to_status"],
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            reason=payload.validated_data.get("reason", ""),
            request=request,
        )
        return Response(safe_json(PropertyHandoverSerializer(row).data))

    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        summary="Таъини вохӯрии супоридан",
        request=HandoverScheduleSerializer,
        responses={201: HandoverAppointmentSerializer},
    )
    @action(detail=True, methods=["post"], url_path="schedule")
    def schedule(self, request, pk=None):
        payload = HandoverScheduleSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        staff = None
        user_id = payload.validated_data.get("staff")
        if user_id is not None:
            from apps.memberships.models import Membership

            membership = (
                Membership.objects.filter(
                    company=request.company, user_id=user_id, status=Membership.Status.ACTIVE
                )
                .select_related("user")
                .first()
            )
            if membership is None:
                raise err.ValidationError(
                    "Корманди интихобшуда узви фаъоли ин ширкат нест.",
                    details={"staff": str(user_id)},
                )
            staff = membership.user
        appointment = services_handover.schedule_appointment(
            handover=self.get_object(),
            scheduled_at=payload.validated_data["scheduled_at"],
            expected_version=payload.validated_data["expected_version"],
            location=payload.validated_data.get("location", ""),
            staff=staff,
            note=payload.validated_data.get("note", ""),
            actor=request.user,
            request=request,
        )
        return Response(safe_json(HandoverAppointmentSerializer(appointment).data), status=201)

    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        summary="Қабули объект аз ҷониби корманд",
        request=HandoverAcceptStaffSerializer,
        responses={200: PropertyHandoverSerializer},
    )
    @action(detail=True, methods=["post"], url_path="accept")
    def accept(self, request, pk=None):
        payload = HandoverAcceptStaffSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        payload.is_valid(raise_exception=True)
        row = services_handover.accept_handover(
            handover=self.get_object(),
            expected_version=payload.validated_data["expected_version"],
            side=HandoverDefectReporter.STAFF,
            actor=request.user,
            signed_document=payload.validated_data.get("signed_document"),
            note=payload.validated_data.get("note", ""),
            request=request,
        )
        return Response(safe_json(PropertyHandoverSerializer(row).data))

    # --- рӯйхати санҷиш --------------------------------------------------------
    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        methods=["GET"],
        summary="Рӯйхати санҷиши супоридан",
        responses={200: HandoverChecklistSerializer},
    )
    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        methods=["POST"],
        summary="Сохтани рӯйхат ё гузоштани натиҷаи сатр",
        request=HandoverChecklistItemUpdateSerializer,
        responses={200: HandoverChecklistSerializer},
    )
    @action(detail=True, methods=["get", "post"], url_path="checklist")
    def checklist(self, request, pk=None):
        handover = self.get_object()
        if request.method == "GET":
            row = getattr(handover, "checklist", None)
            if row is None:
                return Response({"detail": None, "items": []})
            return Response(safe_json(HandoverChecklistSerializer(row).data))

        # POST бо ``item`` натиҷаро мегузорад; POST бе он рӯйхатро месозад.
        if "item" in request.data:
            update = HandoverChecklistItemUpdateSerializer(
                data=request.data, context=self.get_serializer_context()
            )
            update.is_valid(raise_exception=True)
            item: HandoverChecklistItem = update.validated_data["item"]
            if item.checklist.handover_id != handover.pk:
                raise err.CustomerWrongTenant(details={"item": str(item.pk)})
            services_handover.set_checklist_result(
                item=item,
                result=update.validated_data["result"],
                reading_value=update.validated_data.get("reading_value", ""),
                note=update.validated_data.get("note", ""),
                actor=request.user,
                request=request,
            )
            handover.refresh_from_db()
            return Response(safe_json(HandoverChecklistSerializer(handover.checklist).data))

        create = HandoverChecklistCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        create.is_valid(raise_exception=True)
        checklist = services_handover.build_checklist(
            handover=handover,
            template=create.validated_data.get("template"),
            actor=request.user,
        )
        return Response(safe_json(HandoverChecklistSerializer(checklist).data), status=201)

    # --- нуқсҳо ---------------------------------------------------------------
    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        methods=["GET"],
        summary="Нуқсҳои супоридан",
        responses={200: HandoverDefectSerializer(many=True)},
    )
    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        methods=["POST"],
        summary="Сабти нуқс (нуқси воқеии Phase 5 сохта мешавад)",
        request=HandoverDefectCreateSerializer,
        responses={201: HandoverDefectSerializer},
    )
    @action(detail=True, methods=["get", "post"], url_path="defects")
    def defects(self, request, pk=None):
        handover = self.get_object()
        if request.method == "GET":
            services_handover.sync_handover_defects(handover)
            rows = handover.defects.filter(deleted_at__isnull=True).order_by("-created_at")
            return Response(safe_json(HandoverDefectSerializer(rows, many=True).data))

        payload = HandoverDefectCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        payload.is_valid(raise_exception=True)
        row = services_handover.add_defect(
            handover=handover,
            title=payload.validated_data["title"],
            description=payload.validated_data.get("description", ""),
            checklist_item=payload.validated_data.get("checklist_item"),
            reported_by_kind=payload.validated_data["reported_by_kind"],
            severity=payload.validated_data.get("severity", "medium"),
            actor=request.user,
            request=request,
        )
        return Response(safe_json(HandoverDefectSerializer(row).data), status=201)

    # --- ҳуҷҷатҳо --------------------------------------------------------------
    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        methods=["GET"],
        summary="Ҳуҷҷатҳои супоридан",
        responses={200: HandoverDocumentSerializer(many=True)},
    )
    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        methods=["POST"],
        summary="Васли ҳуҷҷат",
        request=HandoverDocumentCreateSerializer,
        responses={201: HandoverDocumentSerializer},
    )
    @action(detail=True, methods=["get", "post"], url_path="documents")
    def documents(self, request, pk=None):
        handover = self.get_object()
        if request.method == "GET":
            rows = (
                HandoverDocument.objects.for_company(request.company)
                .select_related("file")
                .filter(handover=handover)
                .order_by("-created_at")
            )
            return Response(safe_json(HandoverDocumentSerializer(rows, many=True).data))

        payload = HandoverDocumentCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        payload.is_valid(raise_exception=True)
        row = services_handover.add_document(
            handover=handover,
            file=payload.validated_data["file"],
            document_type=payload.validated_data["document_type"],
            visibility=payload.validated_data["visibility"],
            title=payload.validated_data.get("title", ""),
            actor=request.user,
            request=request,
        )
        return Response(safe_json(HandoverDocumentSerializer(row).data), status=201)

    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        summary="Вохӯриҳои супоридан",
        responses={200: HandoverAppointmentSerializer(many=True)},
    )
    @action(detail=True, methods=["get"], url_path="appointments")
    def appointments(self, request, pk=None):
        rows = (
            HandoverAppointment.objects.for_company(request.company)
            .filter(handover=self.get_object())
            .order_by("-scheduled_at")
        )
        return Response(safe_json(HandoverAppointmentSerializer(rows, many=True).data))

    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        summary="Ҳолати қабули дутарафа",
        responses={200: HandoverAcceptanceSerializer},
    )
    @action(detail=True, methods=["get"], url_path="acceptance")
    def acceptance(self, request, pk=None):
        row = (
            HandoverAcceptance.objects.for_company(request.company)
            .filter(handover=self.get_object())
            .first()
        )
        if row is None:
            raise err.HandoverNotFound("Санади қабул ҳанӯз сохта нашудааст.")
        return Response(safe_json(HandoverAcceptanceSerializer(row).data))


class WarrantyPeriodViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """``/api/v1/customers/warranty-periods/`` — давраҳои кафолат."""

    queryset = WarrantyPeriod.objects.select_related("property", "unit", "project").all()
    serializer_class = WarrantyPeriodSerializer
    detail_serializer_class = WarrantyPeriodSerializer
    audit_entity = services_warranty.PERIOD_ENTITY_TYPE
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CUSTOMER_PORTAL
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["warranty_type", "property", "unit", "project"]
    ordering_fields = ["ends_at", "starts_at", "created_at"]
    ordering = ["-ends_at"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": MANAGE_WARRANTY,
        "update": MANAGE_WARRANTY,
        "partial_update": MANAGE_WARRANTY,
        "destroy": MANAGE_WARRANTY,
        "default": _PERMISSION_DENY_ALL,
    }

    @extend_schema(
        tags=[STAFF_WARRANTY_TAG],
        request=WarrantyPeriodCreateSerializer,
        responses={201: WarrantyPeriodSerializer},
    )
    def create(self, request, *args, **kwargs):
        write = WarrantyPeriodCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        unit = None
        project = None
        if write.validated_data.get("unit") is not None:
            from apps.properties.models import Unit

            unit = (
                Unit.objects.for_company(request.company)
                .filter(pk=write.validated_data["unit"])
                .first()
            )
            if unit is None:
                raise err.ValidationError(
                    "Квартира ёфт нашуд.", details={"unit": str(write.validated_data["unit"])}
                )
        if write.validated_data.get("project") is not None:
            from apps.projects.models import Project

            project = (
                Project.objects.for_company(request.company)
                .filter(pk=write.validated_data["project"])
                .first()
            )
            if project is None:
                raise err.ValidationError(
                    "Лоиҳа ёфт нашуд.",
                    details={"project": str(write.validated_data["project"])},
                )
        row = services_warranty.create_period(
            company=request.company,
            starts_at=write.validated_data["starts_at"],
            ends_at=write.validated_data["ends_at"],
            warranty_type=write.validated_data["warranty_type"],
            property=write.validated_data.get("property"),
            unit=unit,
            project=project,
            terms=write.validated_data.get("terms", ""),
            actor=request.user,
            request=request,
        )
        body = safe_json(WarrantyPeriodSerializer(row).data)
        return Response(body, status=201, headers=self.get_success_headers(body))

    @extend_schema(tags=[STAFF_WARRANTY_TAG], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)


class CustomerWarrantyRequestViewSet(
    AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """``/api/v1/customers/warranty-requests/`` — даъвоҳои кафолатӣ."""

    queryset = services_warranty.request_queryset()
    serializer_class = WarrantyRequestSerializer
    detail_serializer_class = WarrantyRequestSerializer
    audit_entity = services_warranty.ENTITY_TYPE
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CUSTOMER_PORTAL
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["status", "category", "customer", "property"]
    search_fields = ["request_number"]
    ordering_fields = ["created_at", "status"]
    ordering = ["-created_at"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "history": VIEW_PERMISSION,
        "create": MANAGE_WARRANTY,
        "update": MANAGE_WARRANTY,
        "partial_update": MANAGE_WARRANTY,
        "destroy": MANAGE_WARRANTY,
        "transition": MANAGE_WARRANTY,
        "default": _PERMISSION_DENY_ALL,
    }

    @extend_schema(
        tags=[STAFF_WARRANTY_TAG],
        request=WarrantyRequestCreateSerializer,
        responses={201: WarrantyRequestSerializer},
    )
    @idempotent("customer_warranty_create", required=False)
    def create(self, request, *args, **kwargs):
        write = WarrantyRequestCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        row = services_warranty.create_request(
            company=request.company,
            customer=write.validated_data["customer"],
            property=write.validated_data["property"],
            description=write.validated_data["description"],
            category=write.validated_data["category"],
            location_note=write.validated_data.get("location_note", ""),
            preferred_contact=write.validated_data.get("preferred_contact", ""),
            actor=request.user,
            allow_expired=write.validated_data.get("allow_expired", False),
            request=request,
        )
        body = safe_json(WarrantyRequestSerializer(row).data)
        return Response(body, status=201, headers=self.get_success_headers(body))

    @extend_schema(tags=[STAFF_WARRANTY_TAG], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    @extend_schema(
        tags=[STAFF_WARRANTY_TAG],
        summary="Гузариши ҳолати даъвои кафолатӣ",
        request=WarrantyTransitionSerializer,
        responses={200: WarrantyRequestSerializer},
    )
    @action(detail=True, methods=["post"], url_path="transition")
    def transition(self, request, pk=None):
        payload = WarrantyTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        row = services_warranty.transition_request(
            row=self.get_object(),
            to_status=payload.validated_data["to_status"],
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            reason=payload.validated_data.get("reason", ""),
            scheduled_at=payload.validated_data.get("scheduled_at"),
            create_internal_defect=payload.validated_data.get("create_internal_defect", False),
            request=request,
        )
        return Response(safe_json(WarrantyRequestSerializer(row).data))

    @extend_schema(
        tags=[STAFF_WARRANTY_TAG],
        summary="Таърихи ҳолати даъво",
        responses={200: WarrantyStatusHistorySerializer(many=True)},
    )
    @action(detail=True, methods=["get"], url_path="history")
    def history(self, request, pk=None):
        rows = self.get_object().status_history.all().order_by("created_at")
        return Response(WarrantyStatusHistorySerializer(rows, many=True).data)


__all__ = [
    "MANAGE_HANDOVER",
    "MANAGE_WARRANTY",
    "STAFF_HANDOVER_TAG",
    "STAFF_WARRANTY_TAG",
    "CustomerHandoverViewSet",
    "CustomerWarrantyRequestViewSet",
    "WarrantyPeriodViewSet",
]
