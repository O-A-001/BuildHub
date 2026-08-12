"""API-и қабули мол (Phase 6.6 — GRN, Agent G).

Қоидаҳои иҷозат (ниг. `permissions/constants.py`):

- дидан — `warehouse.view`;
- қабул/санҷиш/пост — `warehouse.receive` (амалиёти ҳаррӯзаи анбордор);
- reverse — `warehouse.adjust`: ислоҳи ҳуҷҷати постшуда амали ислоҳист,
  на қабул — ҳамон қоидаи reverse-и ҳаракатҳо;
- баргардонӣ ба таъминкунанда: сохтан/фиристодан — `warehouse.issue`
  (мол аз анбор МЕБАРОЯД), тасдиқ — `warehouse.manage` (қарори роҳбар).
"""

from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework import status as http_status
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.idempotency import idempotent
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import AuditContextMixin
from apps.common.permissions_drf import HasPermission
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_receiving
from .models_receiving import GoodsReceipt, ReceivingInspection, SupplierReturn
from .serializers_receiving import (
    GoodsReceiptCreateSerializer,
    GoodsReceiptSerializer,
    InspectReceiptSerializer,
    ReceiptReverseSerializer,
    ReceiveActionSerializer,
    ReceivingInspectionSerializer,
    SupplierReturnCreateSerializer,
    SupplierReturnSerializer,
)
from .serializers_stock import MovementActionSerializer

VIEW_PERMISSION = "warehouse.view"
MANAGE_PERMISSION = "warehouse.manage"
RECEIVE_PERMISSION = "warehouse.receive"
ISSUE_PERMISSION = "warehouse.issue"
ADJUST_PERMISSION = "warehouse.adjust"

#: Коди «ҳеҷ кас надорад» — action-и фаромӯшшуда пӯшида мемонад.
_PERMISSION_DENY_ALL = "warehouse.__unmapped_action__"


class GoodsReceiptViewSet(
    AuditContextMixin,
    InventoryViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = (
        GoodsReceipt.objects.select_related("order", "supplier", "warehouse", "movement")
        .prefetch_related("lines")
        .all()
    )
    serializer_class = GoodsReceiptSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WAREHOUSE
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": RECEIVE_PERMISSION,
        "receive": RECEIVE_PERMISSION,
        "inspect": RECEIVE_PERMISSION,
        "post_receipt": RECEIVE_PERMISSION,
        "reverse": ADJUST_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }
    http_method_names = ["get", "post", "head", "options"]
    filterset_fields = ["warehouse", "order", "supplier", "status"]
    ordering_fields = ["created_at", "number", "posted_at"]
    ordering = ["-created_at"]
    audit_entity = services_receiving.AUDIT_ENTITY_RECEIPT
    detail_serializer_class = GoodsReceiptSerializer

    @extend_schema(
        tags=["warehouse-receiving"],
        request=GoodsReceiptCreateSerializer,
        responses=GoodsReceiptSerializer,
    )
    @idempotent("goods_receipt_create", required=False)
    def create(self, request, *args, **kwargs):
        write = GoodsReceiptCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        receipt = services_receiving.create_receipt(
            request.company,
            actor=request.user,
            warehouse=data["warehouse"],
            lines=data["lines"],
            order=data.get("order"),
            supplier=data.get("supplier"),
            delivery=data.get("delivery"),
        )
        self._record("created", receipt, severity="notice")
        return Response(self._render(receipt), status=http_status.HTTP_201_CREATED)

    @extend_schema(
        tags=["warehouse-receiving"],
        request=ReceiveActionSerializer,
        responses=GoodsReceiptSerializer,
    )
    @action(detail=True, methods=["post"])
    def receive(self, request, pk=None):
        payload = ReceiveActionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        receipt = self.get_object()
        received = services_receiving.receive_receipt(
            receipt,
            actor=request.user,
            expected_version=payload.validated_data["expected_version"],
            require_inspection=payload.validated_data["require_inspection"],
        )
        self._record("received", received, severity="notice")
        return Response(self._render(received))

    @extend_schema(
        tags=["warehouse-receiving"],
        request=InspectReceiptSerializer,
        responses=ReceivingInspectionSerializer,
    )
    @action(detail=True, methods=["post"])
    def inspect(self, request, pk=None):
        payload = InspectReceiptSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        receipt = self.get_object()
        inspection = services_receiving.inspect_receipt(
            receipt,
            actor=request.user,
            expected_version=payload.validated_data["expected_version"],
            lines=payload.validated_data["lines"],
            notes=payload.validated_data.get("notes", ""),
        )
        self._record("inspected", receipt, severity="notice")
        return Response(
            ReceivingInspectionSerializer(inspection, context=self.get_serializer_context()).data
        )

    @extend_schema(
        tags=["warehouse-receiving"],
        request=MovementActionSerializer,
        responses=GoodsReceiptSerializer,
    )
    @action(detail=True, methods=["post"], url_path="post")
    @idempotent("goods_receipt_post", required=False)
    def post_receipt(self, request, pk=None):
        payload = MovementActionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        receipt = self.get_object()
        posted = services_receiving.post_receipt(
            receipt,
            actor=request.user,
            expected_version=payload.validated_data["expected_version"],
        )
        self._record("posted", posted, severity="notice")
        return Response(self._render(posted))

    @extend_schema(
        tags=["warehouse-receiving"],
        request=ReceiptReverseSerializer,
        responses=GoodsReceiptSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent("goods_receipt_reverse", required=False)
    def reverse(self, request, pk=None):
        payload = ReceiptReverseSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        receipt = self.get_object()
        reversed_receipt = services_receiving.reverse_receipt(
            receipt,
            actor=request.user,
            reason=payload.validated_data["reason"],
            expected_version=payload.validated_data["expected_version"],
        )
        self._record(
            "reversed",
            reversed_receipt,
            severity="notice",
            reason=payload.validated_data["reason"],
        )
        return Response(self._render(reversed_receipt))


class ReceivingInspectionViewSet(
    AuditContextMixin,
    InventoryViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Санҷишҳо танҳо хониш: онҳоро амали `inspect`-и GRN месозад."""

    queryset = ReceivingInspection.objects.select_related("receipt").prefetch_related("lines").all()
    serializer_class = ReceivingInspectionSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WAREHOUSE
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "default": VIEW_PERMISSION,
    }
    http_method_names = ["get", "head", "options"]
    filterset_fields = ["receipt", "status"]
    ordering_fields = ["created_at"]
    ordering = ["-created_at"]
    audit_entity = services_receiving.AUDIT_ENTITY_INSPECTION


class SupplierReturnViewSet(
    AuditContextMixin,
    InventoryViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = (
        SupplierReturn.objects.select_related("receipt", "supplier", "movement")
        .prefetch_related("lines")
        .all()
    )
    serializer_class = SupplierReturnSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WAREHOUSE
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": ISSUE_PERMISSION,
        "approve": MANAGE_PERMISSION,
        "dispatch_return": ISSUE_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }
    http_method_names = ["get", "post", "head", "options"]
    filterset_fields = ["receipt", "supplier", "status"]
    ordering_fields = ["created_at", "number"]
    ordering = ["-created_at"]
    audit_entity = services_receiving.AUDIT_ENTITY_SUPPLIER_RETURN
    detail_serializer_class = SupplierReturnSerializer

    @extend_schema(
        tags=["warehouse-receiving"],
        request=SupplierReturnCreateSerializer,
        responses=SupplierReturnSerializer,
    )
    @idempotent("supplier_return_create", required=False)
    def create(self, request, *args, **kwargs):
        write = SupplierReturnCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        supplier_return = services_receiving.create_supplier_return(
            data["receipt"],
            actor=request.user,
            reason=data["reason"],
            lines=data["lines"],
        )
        self._record("created", supplier_return, severity="notice")
        return Response(self._render(supplier_return), status=http_status.HTTP_201_CREATED)

    @extend_schema(
        tags=["warehouse-receiving"],
        request=MovementActionSerializer,
        responses=SupplierReturnSerializer,
    )
    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        payload = MovementActionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        supplier_return = self.get_object()
        approved = services_receiving.approve_supplier_return(
            supplier_return,
            actor=request.user,
            expected_version=payload.validated_data["expected_version"],
        )
        self._record("approved", approved, severity="notice")
        return Response(self._render(approved))

    @extend_schema(
        tags=["warehouse-receiving"],
        request=MovementActionSerializer,
        responses=SupplierReturnSerializer,
    )
    # ДИҚҚАТ: номи методи Python НАБОЯД `dispatch` бошад — вагарна action
    # методи асосии `View.dispatch`-ро мепӯшонад ва ТАМОМИ route-ҳои viewset
    # (аз ҷумла бе аутентификатсия) рост ба коди action меафтанд.
    # URL-и берунӣ бетағйир мемонад: `.../dispatch/`.
    @action(detail=True, methods=["post"], url_path="dispatch", url_name="dispatch")
    @idempotent("supplier_return_dispatch", required=False)
    def dispatch_return(self, request, pk=None):
        payload = MovementActionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        supplier_return = self.get_object()
        dispatched = services_receiving.dispatch_supplier_return(
            supplier_return,
            actor=request.user,
            expected_version=payload.validated_data["expected_version"],
        )
        self._record("dispatched", dispatched, severity="notice")
        return Response(self._render(dispatched))
