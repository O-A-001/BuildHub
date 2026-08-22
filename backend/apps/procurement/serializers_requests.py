"""Serializer-ҳои PR/RFQ/Quotation (Phase 6.5 — Agent P).

Тақсими масъулият ҳамон услуби W1/W2 аст: serializer ШАКЛ ва истинодҳои
tenant-ро месанҷад (``TenantPrimaryKeyRelatedField`` — ID-и бегона 400
медиҳад, на 404-и ифшокунанда); қоидаҳои lifecycle дар ``services_requests``
зиндагӣ мекунанд.

*** ҶАМЪҲО ДАР ИН ФАЙЛ ФАҚАТ READ-ONLY ***

``total_estimated``, ``line_total``, ``total``, ``sourced_quantity``,
``awarded_quantity`` — ҳеҷ кадоме аз клиент қабул намешавад; ҳамаро танҳо
сервер ҳисоб мекунад.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from rest_framework import serializers

from apps.common.serializers import (
    ProjectScopedPrimaryKeyRelatedField,
    TenantPrimaryKeyRelatedField,
)
from apps.construction.models import ConstructionTask
from apps.projects.models import Project
from apps.warehouse.models import Material, UnitOfMeasure, Warehouse

from .models_requests import (
    MaterialRequirement,
    PurchaseRequest,
    PurchaseRequestLine,
    RequestForQuotation,
    RequirementPriority,
    RFQLine,
    RFQSupplier,
    SupplierQuotation,
    SupplierQuotationLine,
)
from .models_suppliers import Supplier

_AUDIT_FIELDS = ["archived_at", "created_at", "updated_at", "row_version"]

_CURRENCY_KWARGS: dict[str, Any] = {
    "regex": r"^[A-Z]{3}$",
    "required": False,
    "error_messages": {"invalid": "Асъор бояд коди се-ҳарфаи ISO 4217 бошад (масалан TJS)."},
}

#: Миқдор бо 3 рақами касрӣ; ``min_value`` қимати мусбати хурдтаринро мебандад.
_QTY_KWARGS: dict[str, Any] = {
    "max_digits": 16,
    "decimal_places": 3,
    "min_value": Decimal("0.001"),
}


class ProcurementTransitionSerializer(serializers.Serializer):
    """Payload-и умумии action-ҳои гузариш: version ҳатмӣ, reason ихтиёрӣ.

    Ҳатмияти reason барои reject/cancel дар қабати service аст — то ду
    ҳақиқат пайдо нашавад (ҳамон қоидаи ``SupplierTransitionSerializer``).
    """

    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(required=False, allow_blank=True, default="")


# =============================================================================
# MaterialRequirement
# =============================================================================
class MaterialRequirementSerializer(serializers.ModelSerializer):
    material = TenantPrimaryKeyRelatedField(Material)
    unit = TenantPrimaryKeyRelatedField(UnitOfMeasure)
    project = ProjectScopedPrimaryKeyRelatedField(
        Project, project_field="id", required=False, allow_null=True
    )
    task = ProjectScopedPrimaryKeyRelatedField(
        ConstructionTask, project_field="project_id", required=False, allow_null=True
    )
    preferred_warehouse = ProjectScopedPrimaryKeyRelatedField(
        Warehouse, project_field="project_id", nullable=True, required=False, allow_null=True
    )
    quantity = serializers.DecimalField(**_QTY_KWARGS)

    class Meta:
        model = MaterialRequirement
        fields = [
            "id",
            "material",
            "quantity",
            "unit",
            "required_date",
            "project",
            "task",
            "priority",
            "specification",
            "preferred_warehouse",
            "source",
            "status",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = ["id", "status", *_AUDIT_FIELDS]


# =============================================================================
# PurchaseRequest
# =============================================================================
class PurchaseRequestLineSerializer(serializers.ModelSerializer):
    """Сатри PR барои viewset-и сатрҳо (CRUD-и мустақил)."""

    request = ProjectScopedPrimaryKeyRelatedField(
        PurchaseRequest, project_field="project_id", nullable=True
    )
    material = TenantPrimaryKeyRelatedField(Material)
    unit = TenantPrimaryKeyRelatedField(UnitOfMeasure)
    requirement = ProjectScopedPrimaryKeyRelatedField(
        MaterialRequirement,
        project_field="project_id",
        nullable=True,
        required=False,
        allow_null=True,
    )
    quantity = serializers.DecimalField(**_QTY_KWARGS)
    estimated_price = serializers.DecimalField(
        max_digits=14,
        decimal_places=4,
        min_value=Decimal("0"),
        required=False,
        allow_null=True,
    )

    class Meta:
        model = PurchaseRequestLine
        fields = [
            "id",
            "request",
            "material",
            "quantity",
            "unit",
            "estimated_price",
            "requirement",
            "sourced_quantity",
            "note",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = ["id", "sourced_quantity", *_AUDIT_FIELDS]


class PurchaseRequestLineNestedSerializer(serializers.Serializer):
    """Сатр дар дохили create-и PR — бе майдони ``request``."""

    material = TenantPrimaryKeyRelatedField(Material)
    quantity = serializers.DecimalField(**_QTY_KWARGS)
    unit = TenantPrimaryKeyRelatedField(UnitOfMeasure)
    estimated_price = serializers.DecimalField(
        max_digits=14,
        decimal_places=4,
        min_value=Decimal("0"),
        required=False,
        allow_null=True,
    )
    requirement = ProjectScopedPrimaryKeyRelatedField(
        MaterialRequirement,
        project_field="project_id",
        nullable=True,
        required=False,
        allow_null=True,
    )
    note = serializers.CharField(required=False, allow_blank=True, default="", max_length=512)


class PurchaseRequestCreateSerializer(serializers.Serializer):
    """Create: сатрҳо nested; number/status/total аз сервер."""

    project = ProjectScopedPrimaryKeyRelatedField(
        Project, project_field="id", required=False, allow_null=True
    )
    required_date = serializers.DateField()
    priority = serializers.ChoiceField(
        choices=RequirementPriority.choices, default=RequirementPriority.NORMAL
    )
    lines = PurchaseRequestLineNestedSerializer(many=True, required=False, default=list)


class PurchaseRequestUpdateSerializer(serializers.ModelSerializer):
    """Таҳрири header дар draft/rejected — сатрҳо viewset-и худро доранд."""

    project = ProjectScopedPrimaryKeyRelatedField(
        Project, project_field="id", required=False, allow_null=True
    )

    class Meta:
        model = PurchaseRequest
        fields = ["project", "required_date", "priority"]


class PurchaseRequestSerializer(serializers.ModelSerializer):
    lines = PurchaseRequestLineSerializer(many=True, read_only=True)

    class Meta:
        model = PurchaseRequest
        fields = [
            "id",
            "number",
            "project",
            "required_date",
            "priority",
            "status",
            "cancel_reason",
            "total_estimated",
            "lines",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


# =============================================================================
# RFQ
# =============================================================================
class RFQLineSerializer(serializers.ModelSerializer):
    class Meta:
        model = RFQLine
        fields = [
            "id",
            "rfq",
            "material",
            "quantity",
            "unit",
            "source_request_line",
            "awarded_quantity",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class RFQSupplierSerializer(serializers.ModelSerializer):
    class Meta:
        model = RFQSupplier
        fields = ["id", "rfq", "supplier", "invited_at", "responded", *_AUDIT_FIELDS]
        read_only_fields = fields


class RFQLineNestedSerializer(serializers.Serializer):
    material = TenantPrimaryKeyRelatedField(Material)
    quantity = serializers.DecimalField(**_QTY_KWARGS)
    unit = TenantPrimaryKeyRelatedField(UnitOfMeasure)
    source_request_line = ProjectScopedPrimaryKeyRelatedField(
        PurchaseRequestLine,
        project_field="request__project_id",
        nullable=True,
        required=False,
        allow_null=True,
    )


class RFQCreateSerializer(serializers.Serializer):
    """Create: сатрҳо ва даъватҳо якҷоя; блокшуда дар service 422 мешавад."""

    currency = serializers.RegexField(**_CURRENCY_KWARGS)
    response_deadline = serializers.DateField(required=False, allow_null=True)
    terms = serializers.CharField(required=False, allow_blank=True, default="")
    # 【ЧАРО ҲАТМӢ ВА НОХОЛӢ】`RFQViewSet.http_method_names` `patch` НАДОРАД ва
    # ҳеҷ сарҳади «сатр илова кун» вуҷуд надорад — сохтан ЯГОНА лаҳзаест, ки
    # сатр ва таъминкунанда дода мешавад. Вақте инҳо ихтиёрӣ буданд,
    # `POST /procurement/rfqs/ {}` HTTP 201 медод ва объекти МУРДА месохт:
    # `issue_rfq` онро абадан бо `lines_and_suppliers_required` рад мекард ва
    # роҳи пур кардан набуд. Ягона чораи корбар ҳазф ва аз нав сохтан буд.
    #
    # Дарвоза дар `issue` дуруст аст ва бетағйир мемонад; ин ҷо танҳо гузоштани
    # объекте манъ мешавад, ки ҳеҷ гоҳ ба он дарвоза расида наметавонад.
    lines = RFQLineNestedSerializer(many=True, allow_empty=False)
    suppliers = TenantPrimaryKeyRelatedField(Supplier, many=True, allow_empty=False)


class RFQSerializer(serializers.ModelSerializer):
    lines = RFQLineSerializer(many=True, read_only=True)
    suppliers = RFQSupplierSerializer(many=True, read_only=True)

    class Meta:
        model = RequestForQuotation
        fields = [
            "id",
            "number",
            "status",
            "issue_date",
            "response_deadline",
            "currency",
            "terms",
            "lines",
            "suppliers",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class RFQRecordResponseSerializer(serializers.Serializer):
    """record-response: таъминкунанда ҳатмӣ, нархнома ихтиёрӣ."""

    expected_version = serializers.IntegerField(min_value=0)
    supplier = TenantPrimaryKeyRelatedField(Supplier)
    quotation = TenantPrimaryKeyRelatedField(SupplierQuotation, required=False, allow_null=True)


class RFQAwardSelectionSerializer(serializers.Serializer):
    quotation_line = serializers.UUIDField()
    quantity = serializers.DecimalField(
        max_digits=16, decimal_places=3, min_value=Decimal("0.001"), required=False
    )


class RFQAwardSerializer(serializers.Serializer):
    """Award: интихоби ОДАМ — рӯйхати сатрҳои нархнома + анбори PO."""

    expected_version = serializers.IntegerField(min_value=0)
    warehouse = ProjectScopedPrimaryKeyRelatedField(
        Warehouse, project_field="project_id", nullable=True
    )
    selections = RFQAwardSelectionSerializer(many=True)


# =============================================================================
# SupplierQuotation
# =============================================================================
class SupplierQuotationLineSerializer(serializers.ModelSerializer):
    class Meta:
        model = SupplierQuotationLine
        fields = [
            "id",
            "quotation",
            "rfq_line",
            "unit_price",
            "discount_percent",
            "quantity",
            "line_total",
            "awarded_quantity",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class SupplierQuotationLineNestedSerializer(serializers.Serializer):
    rfq_line = TenantPrimaryKeyRelatedField(RFQLine)
    unit_price = serializers.DecimalField(max_digits=14, decimal_places=4, min_value=Decimal("0"))
    discount_percent = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        min_value=Decimal("0"),
        max_value=Decimal("100"),
        required=False,
        default=Decimal("0.00"),
    )
    quantity = serializers.DecimalField(**_QTY_KWARGS)


class SupplierQuotationCreateSerializer(serializers.Serializer):
    """Create: сатрҳо nested; ``line_total``/``total`` танҳо аз сервер."""

    rfq = TenantPrimaryKeyRelatedField(RequestForQuotation)
    supplier = TenantPrimaryKeyRelatedField(Supplier)
    quotation_number = serializers.CharField(max_length=64)
    quote_date = serializers.DateField()
    valid_until = serializers.DateField(required=False, allow_null=True)
    currency = serializers.RegexField(**_CURRENCY_KWARGS)
    tax_percent = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        min_value=Decimal("0"),
        max_value=Decimal("100"),
        required=False,
        default=Decimal("0.00"),
    )
    delivery_days = serializers.IntegerField(required=False, allow_null=True, min_value=0)
    payment_terms = serializers.CharField(
        required=False, allow_blank=True, default="", max_length=255
    )
    lines = SupplierQuotationLineNestedSerializer(many=True, required=False, default=list)

    def validate(self, attrs: dict) -> dict:
        rfq = attrs["rfq"]
        for line in attrs.get("lines", []):
            if line["rfq_line"].rfq_id != rfq.pk:
                raise serializers.ValidationError(
                    {"lines": "Сатри RFQ ба ҳамин RFQ тааллуқ надорад."}
                )
        return attrs


class SupplierQuotationSerializer(serializers.ModelSerializer):
    lines = SupplierQuotationLineSerializer(many=True, read_only=True)

    class Meta:
        model = SupplierQuotation
        fields = [
            "id",
            "rfq",
            "supplier",
            "quotation_number",
            "quote_date",
            "valid_until",
            "currency",
            "tax_percent",
            "delivery_days",
            "payment_terms",
            "status",
            "total",
            "lines",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields
