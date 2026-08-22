"""API-и фармоиши харид ва интиқолҳо (Phase 6.6 — қисми PO, Agent P).

Ҳамон се қоидаи ҳатмии viewset-ҳо (ниг. ``views_requests``); иловаи ин файл:

- **Ҷамъҳо фақат server.** Ҳар create/update пас аз recalc бо
  ``verify_client_totals`` месанҷад, ки клиент total-и дигар нафиристодааст —
  нохонӣ 422 ``purchase_order_total_mismatch``.
- **Issued танҳо бо amendment.** Таҳрири мустақими PO-и issued (header ё
  сатр) 422 медиҳад; action-и ``amend`` сабаб + snapshot-и пеш/баъд месозад.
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
from apps.common.mixins import AuditContextMixin, ProjectScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.utils import json_safe
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_orders
from .models_orders import (
    DeliverySchedule,
    PurchaseOrder,
    PurchaseOrderLine,
    SupplierDelivery,
    SupplierDeliveryLine,
)
from .serializers_orders import (
    DeliveryScheduleSerializer,
    PurchaseOrderAmendmentSerializer,
    PurchaseOrderAmendSerializer,
    PurchaseOrderCreateSerializer,
    PurchaseOrderLineSerializer,
    PurchaseOrderSerializer,
    PurchaseOrderUpdateSerializer,
    SupplierDeliveryCreateSerializer,
    SupplierDeliverySerializer,
)
from .serializers_requests import ProcurementTransitionSerializer
from .views_requests import (
    _MANAGE_CRUD_PERMISSIONS,
    APPROVE_PERMISSION,
    CANCEL_PERMISSION,
    MANAGE_PERMISSION,
    _ProcurementChildViewSet,
)


class PurchaseOrderViewSet(
    AuditContextMixin, ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """PO: create бо сатрҳо, lifecycle ва amendment."""

    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``). FK ихтиёрист:
    #: фармоиши БЕ лоиҳа хариди умумиширкатист (пуркунии анбори марказӣ,
    #: маводи идора) ва ба ҳама дида мешавад — ҳамон қарори
    #: ``finance.CostCenter``. Дар стеки зинда то ин ислоҳ мудири лоиҳа
    #: фармоишҳои ҳамаи лоиҳаҳоро мегирифт.
    project_scope_field = "project_id"
    project_scope_nullable = True

    queryset = (
        PurchaseOrder.objects.select_related("supplier", "warehouse")
        .prefetch_related("lines", "amendments")
        .all()
    )
    serializer_class = PurchaseOrderSerializer
    detail_serializer_class = PurchaseOrderSerializer
    audit_entity = services_orders.PO_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.PROCUREMENT
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["status", "supplier", "project", "warehouse"]
    search_fields = ["number"]
    ordering_fields = ["number", "status", "total_amount", "created_at"]
    ordering = ["-created_at"]
    required_permissions = {
        **_MANAGE_CRUD_PERMISSIONS,
        "submit": MANAGE_PERMISSION,
        # Тасдиқ ваколати молиявист — manage кофӣ НЕСТ.
        "approve": APPROVE_PERMISSION,
        "issue": MANAGE_PERMISSION,
        "cancel": CANCEL_PERMISSION,
        "amend": MANAGE_PERMISSION,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return PurchaseOrderCreateSerializer
        if self.action in {"update", "partial_update"}:
            return PurchaseOrderUpdateSerializer
        return PurchaseOrderSerializer

    @extend_schema(
        tags=["procurement-orders"],
        request=PurchaseOrderCreateSerializer,
        responses=PurchaseOrderSerializer,
    )
    @idempotent("purchase_order_create", required=False)
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        lines = [dict(line) for line in data.pop("lines", [])]
        with transaction.atomic():
            order = services_orders.create_purchase_order(
                request.company, actor=request.user, lines=lines, request=request, **data
            )
            services_orders.verify_client_totals(order, request.data)
        rendered = json_safe(self._render(order))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    def update(self, request, *args, **kwargs):
        """Header танҳо дар draft; issued ошкоро ба amendment фиристода мешавад."""
        partial = kwargs.pop("partial", False)
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            services_orders.ensure_order_editable(instance)
            write = self.get_serializer(instance, data=request.data, partial=partial)
            write.is_valid(raise_exception=True)
            self.perform_update(write)
            services_orders.recalc_order_totals(instance)
            services_orders.verify_client_totals(instance, request.data)
            data = self._render(instance)
        return Response(data)

    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            if instance.status != PurchaseOrder.Status.DRAFT:
                raise err.Conflict(
                    "Танҳо фармоиши draft ҳазф мешавад — боқимондаро бекор кунед.",
                    details={"status": instance.status},
                )
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    # --- lifecycle -----------------------------------------------------------
    def _transition(self, request, service, *, with_reason: bool = True):
        payload = ProcurementTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        reason = payload.validated_data.get("reason", "")
        with transaction.atomic():
            order = self.locked_instance(
                expected_version=payload.validated_data["expected_version"]
            )
            kwargs = {"membership": request.membership, "request": request}
            if with_reason:
                kwargs["reason"] = reason
            service(order, **kwargs)
        return Response(json_safe(self._render(order)))

    @extend_schema(
        tags=["procurement-orders"],
        request=ProcurementTransitionSerializer,
        responses=PurchaseOrderSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent("purchase_order_submit", required=False)
    def submit(self, request, pk=None):
        return self._transition(request, services_orders.submit_order, with_reason=False)

    @extend_schema(
        tags=["procurement-orders"],
        request=ProcurementTransitionSerializer,
        responses=PurchaseOrderSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent("purchase_order_approve", required=False)
    def approve(self, request, pk=None):
        return self._transition(request, services_orders.approve_order)

    @extend_schema(
        tags=["procurement-orders"],
        request=ProcurementTransitionSerializer,
        responses=PurchaseOrderSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent("purchase_order_issue", required=False)
    def issue(self, request, pk=None):
        return self._transition(request, services_orders.issue_order, with_reason=False)

    @extend_schema(
        tags=["procurement-orders"],
        request=ProcurementTransitionSerializer,
        responses=PurchaseOrderSerializer,
    )
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        return self._transition(request, services_orders.cancel_order)

    @extend_schema(
        tags=["procurement-orders"],
        request=PurchaseOrderAmendSerializer,
        responses=PurchaseOrderAmendmentSerializer,
    )
    @action(detail=True, methods=["post"])
    def amend(self, request, pk=None):
        """Тағйири расмии PO-и issued: сабаб + snapshot-и пеш/баъд."""
        payload = PurchaseOrderAmendSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            order = self.locked_instance(
                expected_version=payload.validated_data["expected_version"]
            )
            amendment = services_orders.amend_order(
                order,
                membership=request.membership,
                reason=payload.validated_data["reason"],
                header_changes=payload.validated_data.get("header") or {},
                line_changes=payload.validated_data.get("lines") or [],
                request=request,
            )
        return Response(
            json_safe(
                {
                    "amendment": PurchaseOrderAmendmentSerializer(amendment).data,
                    "order": self._render(order),
                }
            ),
            status=http_status.HTTP_201_CREATED,
        )


class PurchaseOrderLineViewSet(ProjectScopedViewSetMixin, _ProcurementChildViewSet):
    """Сатрҳои PO: mutation танҳо дар draft; ҳар тағйир ҷамъро аз нав ҳисоб мекунад."""

    #: Роҳи ВОБАСТА то лоиҳа — сатр майдони худ надорад. Бе ин, нарх ва
    #: миқдори ҳар лоиҳа аз сарҳади сатрҳо мебаромад, гарчанде худи PO
    #: пӯшида буд.
    project_scope_field = "order__project_id"
    project_scope_nullable = True

    queryset = PurchaseOrderLine.objects.select_related("order", "material", "unit").all()
    serializer_class = PurchaseOrderLineSerializer
    audit_entity = "purchase_order_line"
    required_permissions = _MANAGE_CRUD_PERMISSIONS
    filterset_fields = ["order", "material"]
    search_fields: list[str] = []
    ordering_fields = ["created_at"]
    ordering = ["created_at"]

    def _locked_order(self, order: PurchaseOrder) -> PurchaseOrder:
        return (
            PurchaseOrder.objects.for_company(self.request.company)
            .order_by()
            .select_for_update()
            .get(pk=order.pk)
        )

    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        with transaction.atomic():
            order = self._locked_order(write.validated_data["order"])
            services_orders.ensure_order_editable(order)
            self.perform_create(write)
            services_orders.recalc_order_totals(order)
        data = self._render(write.instance)
        return Response(data, status=201, headers=self.get_success_headers(data))

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            order = self._locked_order(instance.order)
            services_orders.ensure_order_editable(order)
            write = self.get_serializer(instance, data=request.data, partial=partial)
            write.is_valid(raise_exception=True)
            new_order = write.validated_data.get("order")
            if new_order is not None and new_order.pk != order.pk:
                raise err.ValidationError(
                    "Сатр ба фармоиши дигар кӯчонида намешавад.",
                    details={"field": "order"},
                )
            self.perform_update(write)
            services_orders.recalc_order_totals(order)
            data = self._render(write.instance)
        return Response(data)

    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            order = self._locked_order(instance.order)
            services_orders.ensure_order_editable(order)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
            services_orders.recalc_order_totals(order)
        return Response(status=http_status.HTTP_204_NO_CONTENT)


class DeliveryScheduleViewSet(ProjectScopedViewSetMixin, _ProcurementChildViewSet):
    #: Ҷадвали интиқол ба фармоиш баста аст — доираро аз ҳамон ҷо мегирад.
    project_scope_field = "order__project_id"
    project_scope_nullable = True

    queryset = DeliverySchedule.objects.select_related("order").all()
    serializer_class = DeliveryScheduleSerializer
    audit_entity = "delivery_schedule"
    required_permissions = _MANAGE_CRUD_PERMISSIONS
    filterset_fields = ["order"]
    search_fields: list[str] = []
    ordering_fields = ["expected_date", "created_at"]
    ordering = ["expected_date"]


class SupplierDeliveryViewSet(
    AuditContextMixin, ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """Интиқолҳои таъминкунанда: сабти расиши бор (GRN дар W3b аст).

    ``received_quantity``-и сатрҳои PO ин ҷо ТАҒЙИР намеёбад — онро танҳо
    қабули анбории W3b менависад.
    """

    #: Доира аз фармоиш меояд (интиқол майдони лоиҳа надорад).
    project_scope_field = "order__project_id"
    project_scope_nullable = True

    queryset = SupplierDelivery.objects.select_related("order").prefetch_related("lines").all()
    serializer_class = SupplierDeliverySerializer
    detail_serializer_class = SupplierDeliverySerializer
    audit_entity = "supplier_delivery"
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.PROCUREMENT
    http_method_names = ["get", "post", "delete", "head", "options"]
    filterset_fields = ["order"]
    search_fields = ["delivery_reference"]
    ordering_fields = ["created_at", "arrived_at"]
    ordering = ["-created_at"]
    required_permissions = _MANAGE_CRUD_PERMISSIONS

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return SupplierDeliveryCreateSerializer
        return SupplierDeliverySerializer

    @extend_schema(
        tags=["procurement-orders"],
        request=SupplierDeliveryCreateSerializer,
        responses=SupplierDeliverySerializer,
    )
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        lines = [dict(line) for line in data.pop("lines", [])]
        with transaction.atomic():
            services_orders.ensure_delivery_allowed(data["order"])
            delivery = SupplierDelivery.objects.create(
                company=request.company,
                created_by=request.user,
                updated_by=request.user,
                **data,
            )
            for line in lines:
                SupplierDeliveryLine.objects.create(
                    company=request.company,
                    delivery=delivery,
                    created_by=request.user,
                    updated_by=request.user,
                    **line,
                )
        # Audit БЕ driver_name — номи ронанда PII аст ва ба log намеравад.
        self._record(
            "created",
            delivery,
            new={"order": str(delivery.order_id), "reference": delivery.delivery_reference},
            severity="notice",
        )
        rendered = json_safe(self._render(delivery))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)
