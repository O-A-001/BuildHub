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

import uuid

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, viewsets
from rest_framework import status as http_status
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import AuditContextMixin, ProjectScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_receiving, services_receiving_attachments
from .models_receiving import (
    GoodsReceipt,
    GoodsReceiptAttachment,
    ReceivingInspection,
    SupplierReturn,
)
from .serializers_receiving import (
    GoodsReceiptAttachmentCompleteSerializer,
    GoodsReceiptAttachmentSerializer,
    GoodsReceiptAttachmentUploadResponseSerializer,
    GoodsReceiptAttachmentUploadSerializer,
    GoodsReceiptCreateSerializer,
    GoodsReceiptDownloadUrlSerializer,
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
    ProjectScopedViewSetMixin,
    InventoryViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    #: GRN майдони лоиҳа надорад ва ``order`` ихтиёрист (қабули бе фармоиш
    #: ҳаст) — доира аз АНБОРи қабул меравад, ки ҳатмист. Анбори бе лоиҳа
    #: марказист ва умумиширкатӣ мемонад.
    project_scope_field = "warehouse__project_id"
    project_scope_nullable = True

    queryset = (
        GoodsReceipt.objects.select_related("order", "supplier", "warehouse", "movement")
        .prefetch_related("lines", "attachments__file")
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
        # Аксбардорӣ ҳамон амали ҳаррӯзаи анбордор аст — ҳамон `receive`;
        # боркашии акс бошад хониш аст — `view` (коди нави иҷозат сохта
        # НАШУД, ниг. docstring-и `equipment.views`).
        "attachments": RECEIVE_PERMISSION,
        "complete_attachment": RECEIVE_PERMISSION,
        "attachment_download_url": VIEW_PERMISSION,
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

    # --- замимаҳои акс (Phase 15) --------------------------------------------
    # Қарордоди домении мавҷуд: presign -> PUT-и мустақим ба анбор -> complete.
    # Худи байт ҳеҷ гоҳ аз backend намегузарад.
    @extend_schema(
        tags=["warehouse-receiving"],
        request=GoodsReceiptAttachmentUploadSerializer,
        responses=GoodsReceiptAttachmentUploadResponseSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent("goods_receipt_attachment_upload", required=False)
    def attachments(self, request, pk=None):
        """Presign барои акси қабул — файл ҳамеша ПРИВАТ."""
        receipt = self.get_object()
        payload = GoodsReceiptAttachmentUploadSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        attachment, presign = services_receiving_attachments.request_attachment_upload(
            receipt,
            actor=request.user,
            filename=data["filename"],
            content_type=data["content_type"],
            size=data["size"],
            attachment_kind=data["attachment_kind"],
            line=data.get("line"),
            caption=data.get("caption", ""),
            request=request,
        )
        body = {
            "attachment": self._attachment_payload(attachment),
            "upload": presign,
        }
        return Response(body, status=http_status.HTTP_201_CREATED)

    @extend_schema(
        tags=["warehouse-receiving"],
        request=GoodsReceiptAttachmentCompleteSerializer,
        responses=GoodsReceiptAttachmentSerializer,
        parameters=[OpenApiParameter("attachment_id", OpenApiTypes.UUID, OpenApiParameter.PATH)],
    )
    @action(
        detail=True,
        methods=["post"],
        url_path=r"attachments/(?P<attachment_id>[^/.]+)/complete",
        url_name="complete-attachment",
    )
    @idempotent("goods_receipt_attachment_complete", required=False)
    def complete_attachment(self, request, pk=None, attachment_id=None):
        """Тасдиқи анҷоми боркунӣ — `expected_version`-и ХУДИ замима."""
        receipt = self.get_object()
        attachment = self._attachment_or_404(receipt, attachment_id)
        payload = GoodsReceiptAttachmentCompleteSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        attachment = services_receiving_attachments.complete_attachment_upload(
            attachment,
            actor=request.user,
            expected_version=data["expected_version"],
            checksum=data.get("checksum", ""),
            request=request,
        )
        attachment.refresh_from_db()
        return Response(self._attachment_payload(attachment))

    @extend_schema(
        tags=["warehouse-receiving"],
        request=None,
        responses=GoodsReceiptDownloadUrlSerializer,
        parameters=[OpenApiParameter("attachment_id", OpenApiTypes.UUID, OpenApiParameter.PATH)],
    )
    @action(
        detail=True,
        methods=["post"],
        url_path=r"attachments/(?P<attachment_id>[^/.]+)/download-url",
        url_name="attachment-download-url",
    )
    def attachment_download_url(self, request, pk=None, attachment_id=None):
        """URL-и имзошудаи кӯтоҳумр — ҳар боркашӣ audit мешавад."""
        receipt = self.get_object()
        attachment = self._attachment_or_404(receipt, attachment_id)
        url, expires_in = services_receiving_attachments.attachment_download_url(
            attachment, actor=request.user, request=request
        )
        return Response({"url": url, "expires_in": expires_in})

    def _attachment_payload(self, attachment: GoodsReceiptAttachment) -> dict:
        return dict(
            GoodsReceiptAttachmentSerializer(attachment, context=self.get_serializer_context()).data
        )

    def _attachment_or_404(self, receipt: GoodsReceipt, attachment_id) -> GoodsReceiptAttachment:
        """Замимаро дар доираи ҲАМОН ҳуҷҷат ва ҲАМОН ширкат меёбад."""
        try:
            pk = uuid.UUID(str(attachment_id))
        except (TypeError, ValueError) as exc:
            raise err.NotFound() from exc
        attachment = (
            GoodsReceiptAttachment.objects.for_company(self.request.company)
            .select_related("file")
            .filter(receipt=receipt, pk=pk)
            .first()
        )
        if attachment is None:
            raise err.NotFound()
        return attachment


class ReceivingInspectionViewSet(
    AuditContextMixin,
    ProjectScopedViewSetMixin,
    InventoryViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Санҷишҳо танҳо хониш: онҳоро амали `inspect`-и GRN месозад."""

    #: Санҷиш ба GRN баста аст — ҳамон роҳи анбор, як зина дуртар.
    project_scope_field = "receipt__warehouse__project_id"
    project_scope_nullable = True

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
    ProjectScopedViewSetMixin,
    InventoryViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    #: Баргардонӣ ба таъминкунанда ҳамеша аз ҳуҷҷати қабул мебарояд —
    #: ҳамон роҳи анбор, як зина дуртар.
    project_scope_field = "receipt__warehouse__project_id"
    project_scope_nullable = True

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
