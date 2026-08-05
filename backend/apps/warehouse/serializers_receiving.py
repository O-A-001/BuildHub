"""Serializer-ҳои қабули мол (Phase 6.6 — GRN, Agent G).

Ҳамон тақсими масъулияти `serializers_stock`: serializer ШАКЛ ва истинодҳои
tenant-ро месанҷад; қоидаҳои вобаста ба ҳолат (over-receipt, статус, ledger)
дар `services_receiving` зери қулф мераванд. Ҳуҷҷатҳои қабул пас аз сохтан
танҳо бо АМАЛҲО тағйир меёбанд — serializer-и update нест.
"""

from __future__ import annotations

from decimal import Decimal

from rest_framework import serializers

from apps.procurement.models_orders import PurchaseOrder, PurchaseOrderLine, SupplierDelivery
from apps.procurement.models_suppliers import Supplier

from .models_catalog import Material
from .models_receiving import (
    GoodsReceipt,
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
    "GoodsReceiptCreateSerializer",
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


class GoodsReceiptSerializer(_ReadSerializer):
    lines = GoodsReceiptLineSerializer(many=True, read_only=True)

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
    warehouse = serializers.PrimaryKeyRelatedField(queryset=Warehouse.objects.all())
    order = serializers.PrimaryKeyRelatedField(
        queryset=PurchaseOrder.objects.all(), required=False, allow_null=True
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
