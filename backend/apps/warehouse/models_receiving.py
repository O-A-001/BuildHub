"""Қабули мол (Phase 6.6 — GRN, Agent G): GoodsReceipt, санҷиш ва баргардонӣ.

*** ЧАРО GRN АЗ ҲАРАКАТ ҶУДО АСТ ***

`GoodsReceipt` ҳуҷҷати АМАЛИЁТИИ қабул аст: чӣ омад, чӣ қабул шуд, чӣ рад
шуд. Балансро вай мустақим тағйир НАМЕДИҲАД — пости он як `StockMovement`
месозад (FK-и `movement`) ва танҳо ҳамон ҳаракат аз дари ягонаи ledger
мегузарад (ниг. docstring-и `models_stock`). Ҳамин тавр GRN метавонад
inspection, қисман-қабул ва рад доша бошад, бе он ки ledger мураккаб шавад.

*** ЧАРО accepted + rejected + damaged <= received CONSTRAINT-И БАЗА АСТ ***

Ин арифметикаи ҳуҷҷат аст, на қоидаи флоу: сатре, ки аз миқдори омада зиёд
«тақсим» мекунад, дар ҲЕҶ ҳолати флоу дуруст нест. Қабати service инро
месанҷад, вале ду transaction-и ҳамзамони inspection маҳз дар база аз ҳам
ҷудо мешаванд.

*** ЧАРО МАЙДОНИ FK «return» НОМИ `supplier_return` ДОРАД ***

`return` калидвожаи Python аст — номи майдон шуда наметавонад; номи пурра
хондании кодро ҳам осон мекунад.

*** ЧАРО ЗАМИМА БА ҲУҶҶАТ БАСТА МЕШАВАД, НА БА САТР (Phase 15) ***

Анбордор дар майдон як бор аксбардорӣ мекунад: мошин, борхатта ва мол.
Аксарияти ин аксҳо ба ЯГОН сатр тааллуқ надоранд — онҳо тамоми таҳвилро
тавсиф мекунанд. Бинобар ин соҳиби замима `GoodsReceipt` аст, ва пайванд
ба сатр (`line`) ИХТИЁРӢ мемонад: вақте ки маҳз як мавод вайрон омад, акс
далели ҳамон сатр мешавад ва баҳси баргардонӣ адреси дақиқ мегирад.
Модели алоҳидаи «акси сатр» сохта НАШУД — он ҳамон ҷадвалро ду бор
такрор мекард ва дар UI ду рӯйхати ҷудогонаи акс медод.

Ҳамон қарордоди `construction.InspectionEvidence` (санҷиш + банди ихтиёрӣ)
— яъне ин шакл дар лоиҳа аллакай санҷида шудааст.
"""

from __future__ import annotations

from decimal import Decimal

from django.conf import settings
from django.db import models

from apps.common.domain import InventoryModel

__all__ = [
    "GoodsReceipt",
    "GoodsReceiptAttachment",
    "GoodsReceiptLine",
    "ReceivingInspection",
    "ReceivingInspectionLine",
    "SupplierReturn",
    "SupplierReturnLine",
]


class GoodsReceipt(InventoryModel):
    """Ҳуҷҷати қабули мол — бо PO ё ад-hoc (ҳарду `order`/`supplier` null).

    `movement` ҳаракатеро нигоҳ медорад, ки ПОСТИ ҳамин GRN сохт — барои
    reverse ва пайгирии ledger. PROTECT: ҳаракати постшуда бе ҳуҷҷаташ
    намемонад.
    """

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        RECEIVED = "received", "Received"
        INSPECTION_PENDING = "inspection_pending", "Inspection pending"
        ACCEPTED = "accepted", "Accepted"
        PARTIALLY_ACCEPTED = "partially_accepted", "Partially accepted"
        REJECTED = "rejected", "Rejected"
        POSTED = "posted", "Posted"
        REVERSED = "reversed", "Reversed"

    number = models.CharField(max_length=32)
    order = models.ForeignKey(
        "procurement.PurchaseOrder",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="goods_receipts",
    )
    supplier = models.ForeignKey(
        "procurement.Supplier",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="goods_receipts",
    )
    warehouse = models.ForeignKey(
        "warehouse.Warehouse", on_delete=models.PROTECT, related_name="goods_receipts"
    )
    delivery = models.ForeignKey(
        "procurement.SupplierDelivery",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="goods_receipts",
    )
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)
    received_at = models.DateTimeField(null=True, blank=True)
    posted_at = models.DateTimeField(null=True, blank=True)
    movement = models.ForeignKey(
        "warehouse.StockMovement",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="+",
    )

    class Meta:
        db_table = "warehouse_goods_receipt"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "number"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_goods_receipt_company_number",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "warehouse", "status"]),
            models.Index(fields=["company", "order"]),
            models.Index(fields=["company", "supplier"]),
        ]

    def __str__(self) -> str:
        return f"{self.number} ({self.status})"


class GoodsReceiptLine(InventoryModel):
    """Сатри қабул: чӣ қадар омад ва тақсими accepted/rejected/damaged.

    Миқдорҳо дар ВОҲИДИ АСОСИИ мавод нигоҳ дошта мешаванд — GRN ҳуҷҷати
    анборӣ аст ва ledger ҳам маҳз бо воҳиди асосӣ кор мекунад; табдил ба
    воҳиди сатри PO танҳо ҳангоми навсозии `received_quantity` меравад.
    """

    receipt = models.ForeignKey(GoodsReceipt, on_delete=models.CASCADE, related_name="lines")
    order_line = models.ForeignKey(
        "procurement.PurchaseOrderLine",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="receipt_lines",
    )
    material = models.ForeignKey(
        "warehouse.Material", on_delete=models.PROTECT, related_name="receipt_lines"
    )
    quantity_received = models.DecimalField(max_digits=16, decimal_places=3)
    quantity_accepted = models.DecimalField(max_digits=16, decimal_places=3, default=Decimal("0"))
    quantity_rejected = models.DecimalField(max_digits=16, decimal_places=3, default=Decimal("0"))
    quantity_damaged = models.DecimalField(max_digits=16, decimal_places=3, default=Decimal("0"))
    batch = models.ForeignKey(
        "warehouse.StockBatch",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="receipt_lines",
    )
    expiry_date = models.DateField(null=True, blank=True)
    location = models.ForeignKey(
        "warehouse.WarehouseLocation",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="receipt_lines",
    )
    note = models.CharField(max_length=512, blank=True, default="")

    class Meta:
        db_table = "warehouse_goods_receipt_line"
        ordering = ["created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(quantity_received__gt=0),
                name="ck_grn_line_received_gt0",
            ),
            models.CheckConstraint(
                condition=models.Q(
                    quantity_accepted__gte=0,
                    quantity_rejected__gte=0,
                    quantity_damaged__gte=0,
                ),
                name="ck_grn_line_splits_gte0",
            ),
            # Арифметикаи ҳуҷҷат: тақсим аз миқдори омада зиёд намешавад.
            models.CheckConstraint(
                condition=models.Q(
                    quantity_received__gte=models.F("quantity_accepted")
                    + models.F("quantity_rejected")
                    + models.F("quantity_damaged")
                ),
                name="ck_grn_line_split_lte_received",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "receipt"]),
            models.Index(fields=["company", "order_line"]),
        ]

    def __str__(self) -> str:
        return f"{self.material_id} x{self.quantity_received}"


class GoodsReceiptAttachment(InventoryModel):
    """Замимаи визуалии қабул (акс/скани борхатта) — ҳамеша файли ПРИВАТ.

    Байт дар `files.FileObject` мемонад ва танҳо аз тариқи URL-и имзошудаи
    кӯтоҳумр гирифта мешавад; `object_key`/`bucket` ба ҳеҷ ҷавоб намебарояд
    (ҳамон қарордоди `crm.services_attachments` ва `construction`).

    *** ЧАРО `attachment_kind` ЛОЗИМ АСТ ***

    Акси «мол омад» ва акси «мол вайрон омад» ду ҳуҷҷати гуногунанд: якум
    факти таҳвилро тасдиқ мекунад, дуюм асоси РАД ва баргардонӣ ба
    таъминкунанда мешавад. Бе ин фарқ ҳангоми баҳси шартномавӣ касе бояд
    даҳҳо аксро аз назар гузаронад, то далели радро ёбад.

    *** ЧАРО НОМИ МАЙДОН `attachment_kind` АСТ, НА `kind` ***

    Дар система аллакай зиёда аз 14 маҷмӯи гуногуни choice бо номи майдони
    `kind` ҳаст ва ҳар яки онҳо дар `SPECTACULAR_SETTINGS.ENUM_NAME_OVERRIDES`
    ДАСТӢ пин шудааст. Маҷмӯи нави пиннашуда бо номи `kind` дар схема номи
    хэшдор мегирад (`Kind9d6Enum`) — ва он хэш аз тартиби бор шудани модулҳо
    ҳисоб мешавад, яъне номи компоненти ОММАВӢ дар ҳар мавҷи нав хомӯшона
    ҷойиваз мешуд (`tests/test_openapi_schema.py` маҳз инро сурх мекунад).
    Номи ЯГОНАИ майдон ҳамон масъаларо БЕ тағйири танзимоти умумӣ мебандад.
    Агар боз як `attachment_kind`-и дигар пайдо шавад, ҳамон вақт ин ҷадвал
    ҳам пин талаб мекунад — ниг. қарзи мавҷ дар ҳисобот.

    *** ЧАРО FILE БО PROTECT ***

    Файли ҳазфшуда замимаи «холӣ»-ро мегузошт — далели қабул бе далел.
    Ҳазфи худи замима файлро ятим мекунад ва онро task-и `files` тоза
    мекунад (ҳамон қубури ягона).
    """

    class Kind(models.TextChoices):
        GOODS = "goods", "Goods"
        DAMAGE = "damage", "Damage"
        DOCUMENT = "document", "Document"

    receipt = models.ForeignKey(GoodsReceipt, on_delete=models.CASCADE, related_name="attachments")
    #: Ихтиёрӣ — ниг. docstring-и модул: акси умумии таҳвил сатр надорад.
    #: CASCADE: агар сатр аз ҳуҷҷат равад, акси маҳз ҳамон сатр маъно надорад.
    line = models.ForeignKey(
        GoodsReceiptLine,
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="attachments",
    )
    file = models.ForeignKey("files.FileObject", on_delete=models.PROTECT, related_name="+")
    attachment_kind = models.CharField(max_length=16, choices=Kind.choices, default=Kind.GOODS)
    caption = models.CharField(max_length=255, blank=True, default="")
    #: Кай боркунӣ ВОҚЕАН анҷом ёфт (қадами `complete`) — сатри `pending`
    #: ҳанӯз ҳеҷ байт надорад ва ҳамчун далел ҳисоб намешавад.
    captured_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "warehouse_goods_receipt_attachment"
        ordering = ["created_at"]
        indexes = [
            models.Index(fields=["company", "receipt"]),
            models.Index(fields=["company", "line"]),
        ]

    def __str__(self) -> str:
        return f"attachment:{self.receipt_id}:{self.file_id}"


class ReceivingInspection(InventoryModel):
    """Санҷиши сифати қабул — кӣ, кай ва бо кадом натиҷа дид."""

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        PASSED = "passed", "Passed"
        FAILED = "failed", "Failed"
        PARTIAL = "partial", "Partial"

    receipt = models.ForeignKey(GoodsReceipt, on_delete=models.PROTECT, related_name="inspections")
    inspector = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+"
    )
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING)
    notes = models.TextField(blank=True, default="")

    class Meta:
        db_table = "warehouse_receiving_inspection"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["company", "receipt"]),
        ]

    def __str__(self) -> str:
        return f"inspection {self.receipt_id} ({self.status})"


class ReceivingInspectionLine(InventoryModel):
    """Сатри санҷиш: чӣ қадар гузашт/афтод ва оё quarantine лозим аст."""

    inspection = models.ForeignKey(
        ReceivingInspection, on_delete=models.CASCADE, related_name="lines"
    )
    receipt_line = models.ForeignKey(
        GoodsReceiptLine, on_delete=models.PROTECT, related_name="inspection_lines"
    )
    quantity_passed = models.DecimalField(max_digits=16, decimal_places=3, default=Decimal("0"))
    quantity_failed = models.DecimalField(max_digits=16, decimal_places=3, default=Decimal("0"))
    reason = models.CharField(max_length=512, blank=True, default="")
    quarantine = models.BooleanField(default=False)

    class Meta:
        db_table = "warehouse_receiving_inspection_line"
        ordering = ["created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(quantity_passed__gte=0, quantity_failed__gte=0),
                name="ck_inspection_line_qty_gte0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "inspection"]),
        ]

    def __str__(self) -> str:
        return f"{self.receipt_line_id}: +{self.quantity_passed}/-{self.quantity_failed}"


class SupplierReturn(InventoryModel):
    """Баргардонӣ ба таъминкунанда — танҳо аз GRN-и posted ва то ҳадди accepted.

    `reason` ҳатмист (service месанҷад): молро бе асос бармегардонанд —
    баҳси шартномавӣ бе ҳуҷҷат мемонад. `movement` ҳаракати
    `return_to_supplier`-ро нигоҳ медорад, ки dispatch сохт.
    """

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        APPROVED = "approved", "Approved"
        DISPATCHED = "dispatched", "Dispatched"
        CLOSED = "closed", "Closed"
        CANCELLED = "cancelled", "Cancelled"

    number = models.CharField(max_length=32)
    receipt = models.ForeignKey(
        GoodsReceipt, on_delete=models.PROTECT, related_name="supplier_returns"
    )
    supplier = models.ForeignKey(
        "procurement.Supplier", on_delete=models.PROTECT, related_name="returns"
    )
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.DRAFT)
    reason = models.TextField()
    movement = models.ForeignKey(
        "warehouse.StockMovement",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="+",
    )

    class Meta:
        db_table = "warehouse_supplier_return"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "number"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_supplier_return_company_number",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "receipt"]),
            models.Index(fields=["company", "supplier", "status"]),
        ]

    def __str__(self) -> str:
        return f"{self.number} ({self.status})"


class SupplierReturnLine(InventoryModel):
    """Сатри баргардонӣ; ҳадди миқдор дар service санҷида мешавад."""

    supplier_return = models.ForeignKey(
        SupplierReturn, on_delete=models.CASCADE, related_name="lines"
    )
    receipt_line = models.ForeignKey(
        GoodsReceiptLine, on_delete=models.PROTECT, related_name="return_lines"
    )
    quantity = models.DecimalField(max_digits=16, decimal_places=3)

    class Meta:
        db_table = "warehouse_supplier_return_line"
        ordering = ["created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(quantity__gt=0),
                name="ck_supplier_return_line_qty_gt0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "supplier_return"]),
        ]

    def __str__(self) -> str:
        return f"{self.receipt_line_id} x{self.quantity}"
