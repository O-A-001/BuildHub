"""Дархостҳои харид ва RFQ (Phase 6.5 — Agent P).

*** ЧАРО ЯК ФАЙЛ БАРОИ PR + RFQ + QUOTATION ***

Ин се ҳуҷҷат як занҷири пайдарпайи sourcing-анд: талабот -> дархости харид ->
дархости нархнома -> нархномаи таъминкунанда. Ҳар кадоми онҳо ба сатрҳои
ҳамдигар бо FK ишора мекунад (RFQLine -> PurchaseRequestLine,
SupplierQuotationLine -> RFQLine), бинобар ин тақсим ба ду файл танҳо import-и
даврашакл месохт. Фармоиши харид (PO) бошад ҳуҷҷати МУСТАҚИЛи иҷроиш аст ва
дар ``models_orders.py`` зиндагӣ мекунад — вобастагӣ яктарафа: orders ->
requests, ҳеҷ гоҳ баръакс.

*** ҶАМЪҲО ТАНҲО ДАР СЕРВЕР ***

``total_estimated`` (PR), ``line_total``/``total`` (quotation) кэши
server-ҳисобанд: ҳеҷ serializer онҳоро аз клиент қабул намекунад, танҳо
``services_requests`` онҳоро аз сатрҳо аз нав ҳисоб мекунад. Ҳамон қоидаи
ledger-и W3a: рақами пулӣ ҳамеша аз як манбаъ меояд.

Ҳамаи моделҳо аз ``InventoryModel`` мерос мегиранд (tenant + soft-delete +
row_version + created_by/updated_by/archived_at) — қарордоди Phase 1–5.
"""

from __future__ import annotations

from decimal import Decimal

from django.db import models
from django.utils import timezone

from apps.common.domain import InventoryModel

__all__ = [
    "MaterialRequirement",
    "PurchaseRequest",
    "PurchaseRequestLine",
    "RFQLine",
    "RFQSupplier",
    "RequestForQuotation",
    "RequirementPriority",
    "SupplierQuotation",
    "SupplierQuotationLine",
]


class RequirementPriority(models.TextChoices):
    """Аввалияти умумии талабот/дархост — як рӯйхат барои ҳарду модел."""

    LOW = "low", "Low"
    NORMAL = "normal", "Normal"
    HIGH = "high", "High"
    URGENT = "urgent", "Urgent"


class MaterialRequirement(InventoryModel):
    """Талаботи мавод — «чӣ лозим аст», ҳанӯз на «аз кӣ мехарем».

    Сарчашма сегона аст: дастӣ, аз вазифаи сохтмон (Phase 5) ё аз огоҳии
    захираи кам (W4). Талабот ба PR тавассути ``PurchaseRequestLine.requirement``
    мепайвандад ва ҳолати худро аз рӯи ҳамин пайванд иваз мекунад.
    """

    class Source(models.TextChoices):
        MANUAL = "manual", "Manual"
        CONSTRUCTION_TASK = "construction_task", "Construction task"
        LOW_STOCK = "low_stock", "Low stock"

    class Status(models.TextChoices):
        OPEN = "open", "Open"
        IN_REQUEST = "in_request", "In request"
        SOURCED = "sourced", "Sourced"
        CANCELLED = "cancelled", "Cancelled"

    material = models.ForeignKey(
        "warehouse.Material", on_delete=models.PROTECT, related_name="requirements"
    )
    quantity = models.DecimalField(max_digits=16, decimal_places=3)
    unit = models.ForeignKey("warehouse.UnitOfMeasure", on_delete=models.PROTECT, related_name="+")
    required_date = models.DateField()
    project = models.ForeignKey(
        "projects.Project",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="material_requirements",
    )
    task = models.ForeignKey(
        "construction.ConstructionTask",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="material_requirements",
    )
    priority = models.CharField(
        max_length=8, choices=RequirementPriority.choices, default=RequirementPriority.NORMAL
    )
    specification = models.TextField(blank=True, default="")
    preferred_warehouse = models.ForeignKey(
        "warehouse.Warehouse",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="+",
    )
    source = models.CharField(max_length=20, choices=Source.choices, default=Source.MANUAL)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.OPEN)

    class Meta:
        db_table = "procurement_material_requirement"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(quantity__gt=0),
                name="ck_material_requirement_qty_gt0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status"]),
            models.Index(fields=["company", "project"]),
            models.Index(fields=["company", "material"]),
        ]

    def __str__(self) -> str:
        return f"req {self.material_id} x{self.quantity}"


class PurchaseRequest(InventoryModel):
    """Дархости харид — ҳуҷҷати расмии «инро харед».

    ``number`` аз ``services_sequences.allocate_number`` меояд ва ҳеҷ гоҳ
    такрор намешавад — constraint қасдан шарти ``deleted_at`` НАДОРАД (ҳамон
    мантиқи NumberSequence: рақами ҳуҷҷат ба бойгонӣ дохил мешавад).
    """

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        SUBMITTED = "submitted", "Submitted"
        IN_REVIEW = "in_review", "In review"
        APPROVED = "approved", "Approved"
        PARTIALLY_SOURCED = "partially_sourced", "Partially sourced"
        FULLY_SOURCED = "fully_sourced", "Fully sourced"
        REJECTED = "rejected", "Rejected"
        CANCELLED = "cancelled", "Cancelled"
        CLOSED = "closed", "Closed"

    number = models.CharField(max_length=32)
    project = models.ForeignKey(
        "projects.Project",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="purchase_requests",
    )
    required_date = models.DateField()
    priority = models.CharField(
        max_length=8, choices=RequirementPriority.choices, default=RequirementPriority.NORMAL
    )
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)
    cancel_reason = models.TextField(blank=True, default="")
    #: SERVER-ҳисоб аз сатрҳо (``services_requests.recalc_request_total``).
    total_estimated = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))

    class Meta:
        db_table = "procurement_purchase_request"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "number"],
                name="uq_purchase_request_company_number",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status"]),
            models.Index(fields=["company", "project"]),
        ]

    def __str__(self) -> str:
        return self.number


class PurchaseRequestLine(InventoryModel):
    """Сатри дархости харид.

    ``sourced_quantity`` — чӣ қадараш аллакай ба RFQ/PO рафтааст; онро ТАНҲО
    ``services_requests`` ҳангоми award навсозӣ мекунад (server-ҳисоб).
    """

    request = models.ForeignKey(PurchaseRequest, on_delete=models.CASCADE, related_name="lines")
    material = models.ForeignKey("warehouse.Material", on_delete=models.PROTECT, related_name="+")
    quantity = models.DecimalField(max_digits=16, decimal_places=3)
    unit = models.ForeignKey("warehouse.UnitOfMeasure", on_delete=models.PROTECT, related_name="+")
    estimated_price = models.DecimalField(max_digits=14, decimal_places=4, null=True, blank=True)
    requirement = models.ForeignKey(
        MaterialRequirement,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="request_lines",
    )
    sourced_quantity = models.DecimalField(max_digits=16, decimal_places=3, default=Decimal("0"))
    note = models.CharField(max_length=512, blank=True, default="")

    class Meta:
        db_table = "procurement_purchase_request_line"
        ordering = ["created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(quantity__gt=0),
                name="ck_pr_line_qty_gt0",
            ),
            models.CheckConstraint(
                condition=models.Q(sourced_quantity__gte=0),
                name="ck_pr_line_sourced_gte0",
            ),
            models.CheckConstraint(
                condition=models.Q(estimated_price__isnull=True) | models.Q(estimated_price__gte=0),
                name="ck_pr_line_price_gte0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "request"]),
        ]

    def __str__(self) -> str:
        return f"{self.request_id}: {self.material_id} x{self.quantity}"


class RequestForQuotation(InventoryModel):
    """Дархости нархнома (RFQ) — аз таъминкунандагон нарх мепурсем."""

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        ISSUED = "issued", "Issued"
        RESPONSES_PENDING = "responses_pending", "Responses pending"
        RESPONSES_RECEIVED = "responses_received", "Responses received"
        EVALUATING = "evaluating", "Evaluating"
        AWARDED = "awarded", "Awarded"
        CLOSED = "closed", "Closed"
        CANCELLED = "cancelled", "Cancelled"

    number = models.CharField(max_length=32)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)
    issue_date = models.DateField(null=True, blank=True)
    response_deadline = models.DateField(null=True, blank=True)
    currency = models.CharField(max_length=3, default="TJS")
    terms = models.TextField(blank=True, default="")

    class Meta:
        db_table = "procurement_rfq"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "number"],
                name="uq_rfq_company_number",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status"]),
        ]

    def __str__(self) -> str:
        return self.number


class RFQLine(InventoryModel):
    """Сатри RFQ; ``awarded_quantity`` ҷамъи бурдҳост — ҳимояи over-award."""

    rfq = models.ForeignKey(RequestForQuotation, on_delete=models.CASCADE, related_name="lines")
    material = models.ForeignKey("warehouse.Material", on_delete=models.PROTECT, related_name="+")
    quantity = models.DecimalField(max_digits=16, decimal_places=3)
    unit = models.ForeignKey("warehouse.UnitOfMeasure", on_delete=models.PROTECT, related_name="+")
    source_request_line = models.ForeignKey(
        PurchaseRequestLine,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="rfq_lines",
    )
    #: SERVER-ҳисоб ҳангоми award; ҳеҷ serializer инро қабул намекунад.
    awarded_quantity = models.DecimalField(max_digits=16, decimal_places=3, default=Decimal("0"))

    class Meta:
        db_table = "procurement_rfq_line"
        ordering = ["created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(quantity__gt=0),
                name="ck_rfq_line_qty_gt0",
            ),
            # Ҳимояи охирини over-award дар сатҳи база — service пештар
            # месанҷад, вале ду transaction-и ҳамзамон маҳз ин ҷо ҷудо мешаванд.
            models.CheckConstraint(
                condition=models.Q(awarded_quantity__gte=0)
                & models.Q(awarded_quantity__lte=models.F("quantity")),
                name="ck_rfq_line_awarded_within_qty",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "rfq"]),
        ]

    def __str__(self) -> str:
        return f"{self.rfq_id}: {self.material_id} x{self.quantity}"


class RFQSupplier(InventoryModel):
    """Таъминкунандаи даъватшуда ба RFQ.

    Ҳангоми илова ``ensure_supplier_usable`` ҳатмист (санҷиш дар serializer/
    service) — таъминкунандаи блокшуда даъвати нав намегирад.
    """

    rfq = models.ForeignKey(RequestForQuotation, on_delete=models.CASCADE, related_name="suppliers")
    supplier = models.ForeignKey(
        "procurement.Supplier", on_delete=models.PROTECT, related_name="rfq_invitations"
    )
    invited_at = models.DateTimeField(default=timezone.now)
    responded = models.BooleanField(default=False)

    class Meta:
        db_table = "procurement_rfq_supplier"
        ordering = ["invited_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["rfq", "supplier"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_rfq_supplier_pair",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "rfq"]),
        ]

    def __str__(self) -> str:
        return f"{self.rfq_id} -> {self.supplier_id}"


class SupplierQuotation(InventoryModel):
    """Нархномаи таъминкунанда дар ҷавоби RFQ.

    ``total`` server-ҳисоб аст: ҷамъи ``line_total``-ҳо + андоз аз рӯи
    ``tax_percent`` (ниг. ``services_requests.recalc_quotation``).
    """

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        SUBMITTED = "submitted", "Submitted"
        SELECTED = "selected", "Selected"
        REJECTED = "rejected", "Rejected"
        EXPIRED = "expired", "Expired"

    rfq = models.ForeignKey(
        RequestForQuotation, on_delete=models.CASCADE, related_name="quotations"
    )
    supplier = models.ForeignKey(
        "procurement.Supplier", on_delete=models.PROTECT, related_name="quotations"
    )
    quotation_number = models.CharField(max_length=64)
    quote_date = models.DateField()
    valid_until = models.DateField(null=True, blank=True)
    currency = models.CharField(max_length=3, default="TJS")
    tax_percent = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("0.00"))
    delivery_days = models.PositiveIntegerField(null=True, blank=True)
    payment_terms = models.CharField(max_length=255, blank=True, default="")
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.DRAFT)
    total = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))

    class Meta:
        db_table = "procurement_supplier_quotation"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(tax_percent__gte=0, tax_percent__lte=100),
                name="ck_quotation_tax_pct",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "rfq"]),
            models.Index(fields=["company", "supplier"]),
        ]

    def __str__(self) -> str:
        return f"{self.quotation_number} ({self.supplier_id})"


class SupplierQuotationLine(InventoryModel):
    """Сатри нархнома; ``quantity`` метавонад аз сатри RFQ фарқ кунад.

    ``line_total`` ва ``awarded_quantity`` server-ҳисобанд.
    """

    quotation = models.ForeignKey(SupplierQuotation, on_delete=models.CASCADE, related_name="lines")
    rfq_line = models.ForeignKey(RFQLine, on_delete=models.PROTECT, related_name="quotation_lines")
    unit_price = models.DecimalField(max_digits=14, decimal_places=4)
    discount_percent = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("0.00"))
    quantity = models.DecimalField(max_digits=16, decimal_places=3)
    line_total = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    awarded_quantity = models.DecimalField(max_digits=16, decimal_places=3, default=Decimal("0"))

    class Meta:
        db_table = "procurement_supplier_quotation_line"
        ordering = ["created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(unit_price__gte=0),
                name="ck_quotation_line_price_gte0",
            ),
            models.CheckConstraint(
                condition=models.Q(discount_percent__gte=0, discount_percent__lte=100),
                name="ck_quotation_line_discount_pct",
            ),
            models.CheckConstraint(
                condition=models.Q(quantity__gt=0),
                name="ck_quotation_line_qty_gt0",
            ),
            models.CheckConstraint(
                condition=models.Q(awarded_quantity__gte=0),
                name="ck_quotation_line_awarded_gte0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "quotation"]),
        ]

    def __str__(self) -> str:
        return f"{self.quotation_id}: {self.rfq_line_id} @ {self.unit_price}"
