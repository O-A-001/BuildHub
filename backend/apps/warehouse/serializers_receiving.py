"""Serializer-ҳои қабули мол (Phase 6.6 — GRN, Agent G).

Ҳамон тақсими масъулияти `serializers_stock`: serializer ШАКЛ ва истинодҳои
tenant-ро месанҷад; қоидаҳои вобаста ба ҳолат (over-receipt, статус, ledger)
дар `services_receiving` зери қулф мераванд. Ҳуҷҷатҳои қабул пас аз сохтан
танҳо бо АМАЛҲО тағйир меёбанд — serializer-и update нест.
"""

from __future__ import annotations

from decimal import Decimal

from rest_framework import serializers

from apps.common.serializers import ProjectScopedPrimaryKeyRelatedField
from apps.procurement.models_orders import PurchaseOrder, PurchaseOrderLine, SupplierDelivery
from apps.procurement.models_suppliers import Supplier

from .models_catalog import Material
from .models_receiving import (
    GoodsReceipt,
    GoodsReceiptAttachment,
    GoodsReceiptLine,
    ReceivingInspection,
    ReceivingInspectionLine,
    SupplierReturn,
    SupplierReturnLine,
)
from .models_stock import StockBatch, Warehouse, WarehouseLocation
from .serializers_catalog import _check_tenant
from .serializers_stock import MovementActionSerializer

__all__ = [
    "GoodsReceiptAttachmentCompleteSerializer",
    "GoodsReceiptAttachmentSerializer",
    "GoodsReceiptAttachmentUploadResponseSerializer",
    "GoodsReceiptAttachmentUploadSerializer",
    "GoodsReceiptCreateSerializer",
    "GoodsReceiptDownloadUrlSerializer",
    "GoodsReceiptSerializer",
    "InspectReceiptSerializer",
    "ReceiptReverseSerializer",
    "ReceiveActionSerializer",
    "ReceivingInspectionSerializer",
    "SupplierReturnCreateSerializer",
    "SupplierReturnSerializer",
]


class _StringPrimaryKeyField(serializers.PrimaryKeyRelatedField):
    """FK-ро ҳамчун САТР render мекунад, на UUID-и хом.

    UUID-и хом дар ҷавоб `@idempotent`-ро мешиканад: сабти replay ҷавобро
    дар JSONField нигоҳ медорад ва `json.dumps` UUID-ро намепазирад.
    """

    def to_representation(self, value):
        return str(value.pk)


class _ReadSerializer(serializers.ModelSerializer):
    """Асоси serializer-ҳои хониш: ҳамаи FK-ҳо сатр мешаванд."""

    serializer_related_field = _StringPrimaryKeyField


# =============================================================================
# Хониш
# =============================================================================
class GoodsReceiptLineSerializer(_ReadSerializer):
    class Meta:
        model = GoodsReceiptLine
        fields = [
            "id",
            "order_line",
            "material",
            "quantity_received",
            "quantity_accepted",
            "quantity_rejected",
            "quantity_damaged",
            "batch",
            "expiry_date",
            "location",
            "note",
            "row_version",
        ]
        read_only_fields = fields


class GoodsReceiptAttachmentSerializer(_ReadSerializer):
    """Замимаи қабул БЕ `object_key`/`bucket` ва БЕ id-и худи файл.

    *** ЧАРО ҲАТТО `file` ДАР ҶАВОБ НЕСТ ***

    `/api/v1/files/{id}/download-url/`-и умумӣ танҳо `file.view`-ро талаб
    мекунад. Додани id-и файл ҳамон боркаширо аз ПАҲЛУИ дарвозаи анбор
    мекушод — ва audit-и он «файл гирифта шуд» мебуд, на «акси қабули GRN
    фалон гирифта шуд». Мизоҷ файлро танҳо аз
    `…/attachments/{id}/download-url/` мегирад; метадоннаи барои UI лозим
    (ном, навъ, ҳаҷм, ҳолат) ҳамин ҷо ҳаст.
    """

    file_name = serializers.CharField(source="file.original_filename", read_only=True, default="")
    file_status = serializers.CharField(source="file.status", read_only=True, default="")
    content_type = serializers.CharField(source="file.content_type", read_only=True, default="")
    size = serializers.IntegerField(source="file.size", read_only=True, default=0)

    class Meta:
        model = GoodsReceiptAttachment
        fields = [
            "id",
            "receipt",
            "line",
            "attachment_kind",
            "caption",
            "captured_at",
            "file_name",
            "file_status",
            "content_type",
            "size",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class GoodsReceiptSerializer(_ReadSerializer):
    lines = GoodsReceiptLineSerializer(many=True, read_only=True)
    attachments = GoodsReceiptAttachmentSerializer(many=True, read_only=True)

    class Meta:
        model = GoodsReceipt
        fields = [
            "id",
            "number",
            "order",
            "supplier",
            "warehouse",
            "delivery",
            "status",
            "received_at",
            "posted_at",
            "movement",
            "lines",
            "attachments",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class ReceivingInspectionLineSerializer(_ReadSerializer):
    class Meta:
        model = ReceivingInspectionLine
        fields = [
            "id",
            "receipt_line",
            "quantity_passed",
            "quantity_failed",
            "reason",
            "quarantine",
            "row_version",
        ]
        read_only_fields = fields


class ReceivingInspectionSerializer(_ReadSerializer):
    lines = ReceivingInspectionLineSerializer(many=True, read_only=True)

    class Meta:
        model = ReceivingInspection
        fields = [
            "id",
            "receipt",
            "inspector",
            "status",
            "notes",
            "lines",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class SupplierReturnLineSerializer(_ReadSerializer):
    class Meta:
        model = SupplierReturnLine
        fields = ["id", "receipt_line", "quantity", "row_version"]
        read_only_fields = fields


class SupplierReturnSerializer(_ReadSerializer):
    lines = SupplierReturnLineSerializer(many=True, read_only=True)

    class Meta:
        model = SupplierReturn
        fields = [
            "id",
            "number",
            "receipt",
            "supplier",
            "status",
            "reason",
            "movement",
            "lines",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


# =============================================================================
# Навиштан
# =============================================================================
class GoodsReceiptLineWriteSerializer(serializers.Serializer):
    material = serializers.PrimaryKeyRelatedField(queryset=Material.objects.all())
    quantity_received = serializers.DecimalField(
        max_digits=16, decimal_places=3, min_value=Decimal("0.001")
    )
    order_line = serializers.PrimaryKeyRelatedField(
        queryset=PurchaseOrderLine.objects.all(), required=False, allow_null=True
    )
    batch = serializers.PrimaryKeyRelatedField(
        queryset=StockBatch.objects.all(), required=False, allow_null=True
    )
    batch_number = serializers.CharField(
        max_length=64, required=False, allow_blank=True, default=""
    )
    expiry_date = serializers.DateField(required=False, allow_null=True)
    location = serializers.PrimaryKeyRelatedField(
        queryset=WarehouseLocation.objects.all(), required=False, allow_null=True
    )
    note = serializers.CharField(max_length=512, required=False, allow_blank=True, default="")

    def validate(self, attrs: dict) -> dict:
        for field in ("material", "order_line", "batch", "location"):
            _check_tenant(self, field, attrs.get(field))
        return attrs


class GoodsReceiptCreateSerializer(serializers.Serializer):
    # Ҳамон сабаби `serializers_issues`: viewset доираи ХОНИШро дорад, вале
    # сериализатори НАВИШТ FK-и хом мегирифт — «хониш баста, навиштан кушода».
    # Анбори МАРКАЗӢ (бе лоиҳа) ба ҳама дастрас мемонад.
    warehouse = ProjectScopedPrimaryKeyRelatedField(
        Warehouse, project_field="project_id", nullable=True
    )
    order = ProjectScopedPrimaryKeyRelatedField(
        PurchaseOrder,
        project_field="project_id",
        nullable=True,
        required=False,
        allow_null=True,
    )
    supplier = serializers.PrimaryKeyRelatedField(
        queryset=Supplier.objects.all(), required=False, allow_null=True
    )
    delivery = serializers.PrimaryKeyRelatedField(
        queryset=SupplierDelivery.objects.all(), required=False, allow_null=True
    )
    lines = GoodsReceiptLineWriteSerializer(many=True, allow_empty=False)

    def validate(self, attrs: dict) -> dict:
        for field in ("warehouse", "order", "supplier", "delivery"):
            _check_tenant(self, field, attrs.get(field))
        return attrs


class ReceiveActionSerializer(MovementActionSerializer):
    """Қабули воқеӣ; `require_inspection=True` постро то санҷиш мебандад."""

    require_inspection = serializers.BooleanField(required=False, default=False)


class InspectionLineWriteSerializer(serializers.Serializer):
    receipt_line_id = serializers.UUIDField()
    quantity_passed = serializers.DecimalField(
        max_digits=16,
        decimal_places=3,
        min_value=Decimal("0"),
        required=False,
        default=Decimal("0"),
    )
    quantity_failed = serializers.DecimalField(
        max_digits=16,
        decimal_places=3,
        min_value=Decimal("0"),
        required=False,
        default=Decimal("0"),
    )
    quantity_damaged = serializers.DecimalField(
        max_digits=16,
        decimal_places=3,
        min_value=Decimal("0"),
        required=False,
        default=Decimal("0"),
    )
    reason = serializers.CharField(max_length=512, required=False, allow_blank=True, default="")
    quarantine = serializers.BooleanField(required=False)


class InspectReceiptSerializer(MovementActionSerializer):
    lines = InspectionLineWriteSerializer(many=True, allow_empty=False)
    notes = serializers.CharField(required=False, allow_blank=True, default="")


class ReceiptReverseSerializer(MovementActionSerializer):
    """Reversal ҳатман сабаб дорад (ҳамон қарордоди ҳаракатҳо)."""

    reason = serializers.CharField()


class SupplierReturnLineWriteSerializer(serializers.Serializer):
    receipt_line = serializers.PrimaryKeyRelatedField(queryset=GoodsReceiptLine.objects.all())
    quantity = serializers.DecimalField(max_digits=16, decimal_places=3, min_value=Decimal("0.001"))

    def validate(self, attrs: dict) -> dict:
        _check_tenant(self, "receipt_line", attrs.get("receipt_line"))
        return attrs


class SupplierReturnCreateSerializer(serializers.Serializer):
    receipt = serializers.PrimaryKeyRelatedField(queryset=GoodsReceipt.objects.all())
    reason = serializers.CharField()
    lines = SupplierReturnLineWriteSerializer(many=True, allow_empty=False)

    def validate(self, attrs: dict) -> dict:
        _check_tenant(self, "receipt", attrs.get("receipt"))
        return attrs


# =============================================================================
# Замимаҳои акс (Phase 15)
# =============================================================================
class GoodsReceiptAttachmentUploadSerializer(serializers.Serializer):
    """Дархости presign. Навъи MIME ва ҳаҷм дар `files.initiate_upload`
    санҷида мешаванд — рӯйхати ягонаи иҷозат дар танзимот аст, на ин ҷо."""

    filename = serializers.CharField(max_length=255, allow_blank=False)
    content_type = serializers.CharField(max_length=128, allow_blank=False)
    size = serializers.IntegerField(min_value=1)
    attachment_kind = serializers.ChoiceField(
        choices=GoodsReceiptAttachment.Kind.choices,
        required=False,
        default=GoodsReceiptAttachment.Kind.GOODS,
    )
    line = serializers.PrimaryKeyRelatedField(
        queryset=GoodsReceiptLine.objects.all(), required=False, allow_null=True
    )
    caption = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")

    def validate(self, attrs: dict) -> dict:
        _check_tenant(self, "line", attrs.get("line"))
        return attrs


class GoodsReceiptAttachmentCompleteSerializer(MovementActionSerializer):
    """Тасдиқи анҷоми боркунӣ — version-и ХУДИ замима, на ҳуҷҷат."""

    checksum = serializers.CharField(max_length=128, required=False, allow_blank=True, default="")


class GoodsReceiptAttachmentUploadResponseSerializer(serializers.Serializer):
    attachment = GoodsReceiptAttachmentSerializer(read_only=True)
    upload = serializers.DictField(read_only=True)


class GoodsReceiptDownloadUrlSerializer(serializers.Serializer):
    url = serializers.CharField(read_only=True)
    expires_in = serializers.IntegerField(read_only=True)
