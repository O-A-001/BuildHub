"""Serializer-ҳои PO/Amendment/Delivery (Phase 6.6 — қисми PO, Agent P).

*** ЧАРО ҲЕҶ SERIALIZER МАЙДОНИ ҶАМЪ НАДОРАД ***

``subtotal``/``discount_amount``/``tax_amount``/``total_amount``/``line_total``
дар шакли навишт умуман МАВҶУД нестанд — клиент танҳо сатрҳо мефиристад ва
сервер ҳисоб мекунад (``services_orders.recalc_order_totals``). Агар клиент
бо вуҷуди ин total фиристад, view онро бо ``verify_client_totals`` месанҷад
ва нохониро 422 мекунад.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from rest_framework import serializers

from apps.common.serializers import (
    ProjectScopedPrimaryKeyRelatedField,
    TenantPrimaryKeyRelatedField,
)
from apps.finance.models_foundation import CostCode
from apps.projects.models import Project
from apps.warehouse.models import Material, UnitOfMeasure, Warehouse

from .models_orders import (
    DeliverySchedule,
    PurchaseOrder,
    PurchaseOrderAmendment,
    PurchaseOrderLine,
    SupplierDelivery,
    SupplierDeliveryLine,
)
from .models_requests import PurchaseRequest, RequestForQuotation
from .models_suppliers import Supplier

_AUDIT_FIELDS = ["archived_at", "created_at", "updated_at", "row_version"]

_CURRENCY_KWARGS: dict[str, Any] = {
    "regex": r"^[A-Z]{3}$",
    "required": False,
    "error_messages": {"invalid": "Асъор бояд коди се-ҳарфаи ISO 4217 бошад (масалан TJS)."},
}

_QTY_KWARGS: dict[str, Any] = {
    "max_digits": 16,
    "decimal_places": 3,
    "min_value": Decimal("0.001"),
}

_TAX_KWARGS: dict[str, Any] = {
    "max_digits": 5,
    "decimal_places": 2,
    "min_value": Decimal("0"),
    "max_value": Decimal("100"),
    "required": False,
}


# =============================================================================
# PurchaseOrder
# =============================================================================
class PurchaseOrderLineSerializer(serializers.ModelSerializer):
    """Сатри PO барои viewset-и сатрҳо; ҷамъ ва received танҳо read-only."""

    order = ProjectScopedPrimaryKeyRelatedField(
        PurchaseOrder, project_field="project_id", nullable=True
    )
    #: Коди хароҷот ИХТИЁРӢ аст: фармоиши кӯҳна ва хариди хоҷагии умумӣ онро
    #: надоранд — ниг. docstring-и ``PurchaseOrderLine``.
    cost_code = TenantPrimaryKeyRelatedField(CostCode, required=False, allow_null=True)
    material = TenantPrimaryKeyRelatedField(Material)
    unit = TenantPrimaryKeyRelatedField(UnitOfMeasure)
    quantity = serializers.DecimalField(**_QTY_KWARGS)
    unit_price = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0"))
    discount_percent = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        min_value=Decimal("0"),
        max_value=Decimal("100"),
        required=False,
        default=Decimal("0.00"),
    )

    class Meta:
        model = PurchaseOrderLine
        fields = [
            "id",
            "order",
            "cost_code",
            "material",
            "quantity",
            "unit",
            "unit_price",
            "discount_percent",
            "line_total",
            "received_quantity",
            "source_quotation_line",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = [
            "id",
            "line_total",
            "received_quantity",
            "source_quotation_line",
            *_AUDIT_FIELDS,
        ]


class PurchaseOrderLineNestedSerializer(serializers.Serializer):
    cost_code = TenantPrimaryKeyRelatedField(CostCode, required=False, allow_null=True)
    material = TenantPrimaryKeyRelatedField(Material)
    quantity = serializers.DecimalField(**_QTY_KWARGS)
    unit = TenantPrimaryKeyRelatedField(UnitOfMeasure)
    unit_price = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0"))
    discount_percent = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        min_value=Decimal("0"),
        max_value=Decimal("100"),
        required=False,
        default=Decimal("0.00"),
    )


class PurchaseOrderCreateSerializer(serializers.Serializer):
    """Create: танҳо сатрҳо ва header — ҳеҷ майдони ҷамъ қабул намешавад."""

    supplier = TenantPrimaryKeyRelatedField(Supplier)
    project = ProjectScopedPrimaryKeyRelatedField(
        Project, project_field="id", required=False, allow_null=True
    )
    warehouse = ProjectScopedPrimaryKeyRelatedField(
        Warehouse, project_field="project_id", nullable=True
    )
    currency = serializers.RegexField(**_CURRENCY_KWARGS)
    tax_percent = serializers.DecimalField(**_TAX_KWARGS)
    delivery_terms = serializers.CharField(
        required=False, allow_blank=True, default="", max_length=255
    )
    payment_terms = serializers.CharField(
        required=False, allow_blank=True, default="", max_length=255
    )
    source_rfq = TenantPrimaryKeyRelatedField(RequestForQuotation, required=False, allow_null=True)
    source_request = ProjectScopedPrimaryKeyRelatedField(
        PurchaseRequest, project_field="project_id", nullable=True, required=False, allow_null=True
    )
    lines = PurchaseOrderLineNestedSerializer(many=True, required=False, default=list)


class PurchaseOrderUpdateSerializer(serializers.ModelSerializer):
    """Таҳрири header — view инро танҳо дар draft иҷозат медиҳад."""

    project = ProjectScopedPrimaryKeyRelatedField(
        Project, project_field="id", required=False, allow_null=True
    )
    warehouse = ProjectScopedPrimaryKeyRelatedField(
        Warehouse, project_field="project_id", nullable=True, required=False
    )
    currency = serializers.RegexField(**_CURRENCY_KWARGS)
    tax_percent = serializers.DecimalField(**_TAX_KWARGS)

    class Meta:
        model = PurchaseOrder
        fields = [
            "project",
            "warehouse",
            "currency",
            "tax_percent",
            "delivery_terms",
            "payment_terms",
        ]


class PurchaseOrderAmendmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = PurchaseOrderAmendment
        fields = [
            "id",
            "order",
            "sequence",
            "reason",
            "changes",
            "approved_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class PurchaseOrderSerializer(serializers.ModelSerializer):
    lines = PurchaseOrderLineSerializer(many=True, read_only=True)
    amendments = PurchaseOrderAmendmentSerializer(many=True, read_only=True)

    class Meta:
        model = PurchaseOrder
        fields = [
            "id",
            "number",
            "supplier",
            "project",
            "warehouse",
            "currency",
            "tax_percent",
            "subtotal",
            "discount_amount",
            "tax_amount",
            "total_amount",
            "delivery_terms",
            "payment_terms",
            "status",
            "source_rfq",
            "source_request",
            "issued_at",
            "cancel_reason",
            "lines",
            "amendments",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class _StrictFieldsSerializer(serializers.Serializer):
    """Калиди номаълум дар payload — 400, на партофтани хомӯшона.

    Маҳз ``to_internal_value`` (на ``validate``): serializer-и nested
    ``initial_data`` надорад — санҷиш бояд бо худи ``data`` кор кунад.
    """

    def to_internal_value(self, data):
        if isinstance(data, dict):
            unknown = set(data) - set(self.fields)
            if unknown:
                raise serializers.ValidationError(
                    {
                        "fields": (
                            f"Майдонҳои номаълум: {sorted(unknown)}; иҷозат: {sorted(self.fields)}."
                        )
                    }
                )
        return super().to_internal_value(data)


class PurchaseOrderAmendHeaderSerializer(_StrictFieldsSerializer):
    """Танҳо майдонҳои AMENDABLE_HEADER_FIELDS-и services_orders."""

    delivery_terms = serializers.CharField(required=False, allow_blank=True, max_length=255)
    payment_terms = serializers.CharField(required=False, allow_blank=True, max_length=255)


class PurchaseOrderAmendLineSerializer(_StrictFieldsSerializer):
    """Қиматҳои нави сатр — ҳамон ҳудудҳои сатри PO (қатъӣ, на DictField).

    Пеш аз ин ислоҳ ``DictField`` буд: сатри бе ``id`` KeyError -> 500 медод,
    матни ғайрирақамӣ InvalidOperation -> 500, quantity<=0 то IntegrityError-и
    constraint мерасид ва аниқии зиёдатӣ хомӯшона мудаввар мешуд.
    """

    id = serializers.UUIDField()
    quantity = serializers.DecimalField(required=False, allow_null=True, **_QTY_KWARGS)
    unit_price = serializers.DecimalField(
        max_digits=14,
        decimal_places=4,
        min_value=Decimal("0"),
        required=False,
        allow_null=True,
    )
    discount_percent = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        min_value=Decimal("0"),
        max_value=Decimal("100"),
        required=False,
        allow_null=True,
    )


class PurchaseOrderAmendSerializer(serializers.Serializer):
    """amend: сабаб ҳатмӣ; header/lines — танҳо қиматҳои НАВ, snapshot аз сервер."""

    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField()
    header = PurchaseOrderAmendHeaderSerializer(required=False)
    lines = PurchaseOrderAmendLineSerializer(many=True, required=False)


# =============================================================================
# DeliverySchedule ва SupplierDelivery
# =============================================================================
class DeliveryScheduleSerializer(serializers.ModelSerializer):
    order = ProjectScopedPrimaryKeyRelatedField(
        PurchaseOrder, project_field="project_id", nullable=True
    )

    class Meta:
        model = DeliverySchedule
        fields = ["id", "order", "expected_date", "note", *_AUDIT_FIELDS]
        read_only_fields = ["id", *_AUDIT_FIELDS]


class SupplierDeliveryLineSerializer(serializers.ModelSerializer):
    class Meta:
        model = SupplierDeliveryLine
        fields = ["id", "delivery", "order_line", "quantity_delivered", *_AUDIT_FIELDS]
        read_only_fields = fields


class SupplierDeliveryLineNestedSerializer(serializers.Serializer):
    order_line = ProjectScopedPrimaryKeyRelatedField(
        PurchaseOrderLine, project_field="order__project_id", nullable=True
    )
    quantity_delivered = serializers.DecimalField(**_QTY_KWARGS)


class SupplierDeliveryCreateSerializer(serializers.Serializer):
    """Create: сатрҳо nested; сатри фармоиши дигар 400 медиҳад."""

    order = ProjectScopedPrimaryKeyRelatedField(
        PurchaseOrder, project_field="project_id", nullable=True
    )
    delivery_reference = serializers.CharField(max_length=64)
    vehicle = serializers.CharField(required=False, allow_blank=True, default="", max_length=64)
    driver_name = serializers.CharField(
        required=False, allow_blank=True, default="", max_length=255
    )
    arrived_at = serializers.DateTimeField(required=False, allow_null=True)
    note = serializers.CharField(required=False, allow_blank=True, default="", max_length=512)
    lines = SupplierDeliveryLineNestedSerializer(many=True, required=False, default=list)

    def validate(self, attrs: dict) -> dict:
        order = attrs["order"]
        for line in attrs.get("lines", []):
            if line["order_line"].order_id != order.pk:
                raise serializers.ValidationError(
                    {"lines": "Сатри фармоиш ба ҳамин фармоиш тааллуқ надорад."}
                )
        return attrs


class SupplierDeliverySerializer(serializers.ModelSerializer):
    lines = SupplierDeliveryLineSerializer(many=True, read_only=True)

    class Meta:
        model = SupplierDelivery
        fields = [
            "id",
            "order",
            "delivery_reference",
            "vehicle",
            "driver_name",
            "arrived_at",
            "note",
            "lines",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields
