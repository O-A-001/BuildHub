"""Фармоиши харид ва интиқоли таъминкунанда (Phase 6.6 — қисми PO, Agent P).

*** ЧАРО ҲАМАИ ҶАМЪҲО СУТУНИ КЭШАНД, ВАЛЕ ТАНҲО СЕРВЕР МЕНАВИСАД ***

``subtotal``/``discount_amount``/``tax_amount``/``total_amount`` аз сатрҳо
ҳисоб мешаванд (``services_orders.recalc_order_totals``) ва ҳеҷ serializer
онҳоро аз клиент қабул намекунад. Агар клиент total фиристад, ки бо ҳисоби
сервер намехонад — 422 ``purchase_order_total_mismatch``; агар хонад —
хомӯшона нодида гирифта мешавад (client total ҳеҷ гоҳ сарчашма нест).

*** AMENDMENT: PO-И ISSUED ТАҒЙИРНОПАЗИР АСТ ***

Пас аз ``issued`` ҳуҷҷат ба таъминкунанда фиристода шудааст — ҳар тағйири
«хомӯшона» маънои дурӯғ гуфтан ба тарафи шартнома дорад. Ягона роҳи тағйир
``PurchaseOrderAmendment`` аст: сабаб ҳатмӣ, snapshot-и пеш/баъд дар JSON,
рақами пайдарпай. Таҳрири мустақим 422 медиҳад (``services_orders``).

*** PII ***

``SupplierDelivery.driver_name`` номи шахси воқеист: дар ``__str__`` ва
audit-и ин модул ҳеҷ гоҳ намебарояд — танҳо дар ҷавоби API-и муқаррарӣ.
"""

from __future__ import annotations

from decimal import Decimal

from django.conf import settings
from django.db import models

from apps.common.domain import InventoryModel

from .models_requests import PurchaseRequest, RequestForQuotation, SupplierQuotationLine

__all__ = [
    "DeliverySchedule",
    "PurchaseOrder",
    "PurchaseOrderAmendment",
    "PurchaseOrderLine",
    "SupplierDelivery",
    "SupplierDeliveryLine",
]


class PurchaseOrder(InventoryModel):
    """Фармоиши харид — ҳуҷҷати шартномавии «мехарем».

    ``number`` аз ``allocate_number(company, "PO")``; ``supplier`` ҳангоми
    submit/issue аз дарвозаи ``ensure_supplier_usable`` мегузарад.
    ``tax_percent`` дар сатҳи ҳуҷҷат аст (на сатр) — ҳамон тавре ки
    нархномаи таъминкунанда меорад; аз он ``tax_amount`` ҳисоб мешавад.
    """

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        SUBMITTED = "submitted", "Submitted"
        APPROVED = "approved", "Approved"
        ISSUED = "issued", "Issued"
        PARTIALLY_DELIVERED = "partially_delivered", "Partially delivered"
        DELIVERED = "delivered", "Delivered"
        CLOSED = "closed", "Closed"
        CANCELLED = "cancelled", "Cancelled"

    number = models.CharField(max_length=32)
    supplier = models.ForeignKey(
        "procurement.Supplier", on_delete=models.PROTECT, related_name="purchase_orders"
    )
    project = models.ForeignKey(
        "projects.Project",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="purchase_orders",
    )
    warehouse = models.ForeignKey(
        "warehouse.Warehouse", on_delete=models.PROTECT, related_name="purchase_orders"
    )
    currency = models.CharField(max_length=3, default="TJS")
    tax_percent = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("0.00"))
    #: Чор ҷамъи поён ФАҚАТ server-ҳисобанд (``recalc_order_totals``).
    subtotal = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    discount_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    tax_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    total_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    delivery_terms = models.CharField(max_length=255, blank=True, default="")
    payment_terms = models.CharField(max_length=255, blank=True, default="")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)
    source_rfq = models.ForeignKey(
        RequestForQuotation,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="purchase_orders",
    )
    source_request = models.ForeignKey(
        PurchaseRequest,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="purchase_orders",
    )
    issued_at = models.DateTimeField(null=True, blank=True)
    cancel_reason = models.TextField(blank=True, default="")

    class Meta:
        db_table = "procurement_purchase_order"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "number"],
                name="uq_purchase_order_company_number",
            ),
            models.CheckConstraint(
                condition=models.Q(tax_percent__gte=0, tax_percent__lte=100),
                name="ck_po_tax_pct",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status"]),
            models.Index(fields=["company", "supplier"]),
            models.Index(fields=["company", "project"]),
            # Синхронизатсияи инкременталии ``/api/ext/v1/procurement/orders/``:
            # ``?updated_since=`` + тартиби курсорӣ ``(-updated_at, -id)``.
            models.Index(fields=["company", "updated_at"], name="idx_po_company_updated"),
        ]

    def __str__(self) -> str:
        return self.number


class PurchaseOrderLine(InventoryModel):
    """Сатри фармоиш; ``received_quantity``-ро GRN-и W3b навсозӣ мекунад.

    【ЧАРО КОДИ ХАРОҶОТ ДАР САТР, НА ДАР САРЛАВҲА】 як фармоиш метавонад ҳам
    семент (мавод), ҳам иҷораи техника дошта бошад — кодҳои гуногуни хароҷот.
    Коди сарлавҳа ҳамаи сатрҳоро ба як гурӯҳ мебурд ва план-факти лоиҳа аз рӯи
    кодҳо ҳеҷ гоҳ намехонд. Сатр ягона сатҳест, ки корбар воқеан «ин пул ба
    кадом кор меравад»-ро медонад.

    【ЧАРО ``null=True``】 ин майдон баъд аз он ҷорӣ шуд, ки ҳазорон PO аллакай
    навишта шуда буданд. Кӯчонидани онҳо ба коди «тахминӣ» хароҷотро ба гурӯҳи
    нодуруст мебурд ва ҳеҷ кас фарқро намедид. Фармоиши кӯҳна бе код мемонад ва
    роҳи ``goods_receipt.accrual_skipped`` барои ӯ фаъол мемонад — ниг.
    ``finance.services_cost._receipt_cost_code``.
    """

    order = models.ForeignKey(PurchaseOrder, on_delete=models.CASCADE, related_name="lines")
    #: Коди хароҷоти ин сатр. Ҳангоми сохтани ӯҳдадорӣ ҳамчун SNAPSHOT ба
    #: ``Commitment.cost_code`` мекӯчад — ниг.
    #: ``finance.services_commitment.purchase_order_cost_code``.
    cost_code = models.ForeignKey(
        "finance.CostCode",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="purchase_order_lines",
    )
    material = models.ForeignKey("warehouse.Material", on_delete=models.PROTECT, related_name="+")
    quantity = models.DecimalField(max_digits=16, decimal_places=3)
    unit = models.ForeignKey("warehouse.UnitOfMeasure", on_delete=models.PROTECT, related_name="+")
    unit_price = models.DecimalField(max_digits=14, decimal_places=4)
    discount_percent = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("0.00"))
    #: SERVER-ҳисоб (``recalc_order_totals``).
    line_total = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    #: Ҳоло ҳамеша 0 — GRN-и W3b пур мекунад.
    received_quantity = models.DecimalField(max_digits=16, decimal_places=3, default=Decimal("0"))
    source_quotation_line = models.ForeignKey(
        SupplierQuotationLine,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="order_lines",
    )

    class Meta:
        db_table = "procurement_purchase_order_line"
        ordering = ["created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(quantity__gt=0),
                name="ck_po_line_qty_gt0",
            ),
            models.CheckConstraint(
                condition=models.Q(unit_price__gte=0),
                name="ck_po_line_price_gte0",
            ),
            models.CheckConstraint(
                condition=models.Q(discount_percent__gte=0, discount_percent__lte=100),
                name="ck_po_line_discount_pct",
            ),
            models.CheckConstraint(
                condition=models.Q(received_quantity__gte=0),
                name="ck_po_line_received_gte0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "order"]),
        ]

    def __str__(self) -> str:
        return f"{self.order_id}: {self.material_id} x{self.quantity}"


class PurchaseOrderAmendment(InventoryModel):
    """Тағйироти расмии PO-и issued: сабаб + snapshot-и пеш/баъд.

    ``changes`` сохтори ``{"before": {...}, "after": {...}}`` дорад ва онро
    ТАНҲО ``services_orders.amend_order`` месозад — клиент танҳо қиматҳои
    нав пешниҳод мекунад, муқоисаро сервер иҷро мекунад.
    """

    order = models.ForeignKey(PurchaseOrder, on_delete=models.CASCADE, related_name="amendments")
    sequence = models.PositiveIntegerField()
    reason = models.TextField()
    changes = models.JSONField(default=dict, blank=True)
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )

    class Meta:
        db_table = "procurement_purchase_order_amendment"
        ordering = ["order_id", "sequence"]
        constraints = [
            models.UniqueConstraint(
                fields=["order", "sequence"],
                name="uq_po_amendment_order_sequence",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "order"]),
        ]

    def __str__(self) -> str:
        return f"{self.order_id} amendment #{self.sequence}"


class DeliverySchedule(InventoryModel):
    """Ҷадвали интизории интиқол барои PO."""

    order = models.ForeignKey(
        PurchaseOrder, on_delete=models.CASCADE, related_name="delivery_schedules"
    )
    expected_date = models.DateField()
    note = models.CharField(max_length=512, blank=True, default="")

    class Meta:
        db_table = "procurement_delivery_schedule"
        ordering = ["expected_date"]
        indexes = [
            models.Index(fields=["company", "order"]),
        ]

    def __str__(self) -> str:
        return f"{self.order_id} @ {self.expected_date}"


class SupplierDelivery(InventoryModel):
    """Расиши воқеии борхалтаи таъминкунанда (ҳанӯз на GRN).

    ``driver_name`` PII аст — дар ``__str__``/audit намебарояд.
    """

    order = models.ForeignKey(PurchaseOrder, on_delete=models.PROTECT, related_name="deliveries")
    delivery_reference = models.CharField(max_length=64)
    vehicle = models.CharField(max_length=64, blank=True, default="")
    driver_name = models.CharField(max_length=255, blank=True, default="")
    arrived_at = models.DateTimeField(null=True, blank=True)
    note = models.CharField(max_length=512, blank=True, default="")

    class Meta:
        db_table = "procurement_supplier_delivery"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["company", "order"]),
        ]

    def __str__(self) -> str:
        # ҚАСДАН бе driver_name: __str__ ба audit (entity_label) меравад.
        return f"{self.order_id}: {self.delivery_reference}"


class SupplierDeliveryLine(InventoryModel):
    """Сатри интиқол — чӣ қадар омад (қабули анборӣ дар W3b аст)."""

    delivery = models.ForeignKey(SupplierDelivery, on_delete=models.CASCADE, related_name="lines")
    order_line = models.ForeignKey(
        PurchaseOrderLine, on_delete=models.PROTECT, related_name="delivery_lines"
    )
    quantity_delivered = models.DecimalField(max_digits=16, decimal_places=3)

    class Meta:
        db_table = "procurement_supplier_delivery_line"
        ordering = ["created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(quantity_delivered__gt=0),
                name="ck_delivery_line_qty_gt0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "delivery"]),
        ]

    def __str__(self) -> str:
        return f"{self.delivery_id}: {self.order_line_id} x{self.quantity_delivered}"
