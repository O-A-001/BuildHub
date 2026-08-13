"""Ядрои ledger-и захира (Phase 6.4): анбор, ҷойгир, StockItem ва ҳаракатҳо.

*** ЧАРО БАЛАНС ТАНҲО БО ҲАРАКАТ ТАҒЙИР МЕЁБАД ***

`StockItem` кэши ҷамъи ҳаракатҳост, на «майдони таҳриршаванда»: ҳеҷ API ва
ҳеҷ service балансро мустақим намесозад ё дигар намекунад — ҳамааш аз пости
`StockMovement` мегузарад. Ин ду чизро медиҳад: (1) ҳар тағйири захира сабаби
ҳуҷҷатии худро дорад (аудит), (2) ислоҳи хато танҳо бо reversal-и append-only
мешавад, на бо «ислоҳи хомӯшонаи» рақам.

*** ЧАРО `quantity_available` PROPERTY АСТ, НА СУТУНИ БАЗА ***

`available = on_hand - reserved` ҳамеша аз ду сутуни воқеӣ ҳисоб мешавад.
Агар он дар база нигоҳ дошта мешуд, ҳар навиштан бояд СЕ сутунро дар як
transaction ҳамоҳанг мекард ва ҳар фаромӯшӣ мувозинати ноаён месохт —
хатои классикии кэши дучанд. Ду сутун + ҳисоб = як манбаи ҳақиқат.

*** ЧАРО ДАР `StockItem` CheckConstraint-и `reserved <= on_hand` ҲАСТ ***

Ин инварианти асосии ledger аст: ваъда карда наметавонӣ он чи надорӣ.
Қабати service инро пеш аз навиштан месанҷад, вале constraint ҳимояи
охирин дар сатҳи база аст — ду transaction-и ҳамзамон, ки ҳарду «ҷой ҳаст»
диданд, маҳз ин ҷо аз ҳам ҷудо мешаванд.
"""

from __future__ import annotations

from decimal import Decimal

from django.conf import settings
from django.db import models

from apps.common.domain import InventoryModel

__all__ = [
    "MAX_LOCATION_DEPTH",
    "StockBatch",
    "StockCount",
    "StockCountLine",
    "StockItem",
    "StockMovement",
    "StockMovementLine",
    "StockReservation",
    "StockSerial",
    "Warehouse",
    "WarehouseLocation",
]

#: Умқи ҳадди аксари дарахти ҷойгирҳо (zone → aisle → rack → shelf → bin).
#: Панҷ сатҳ барои анбори сохтмон кофист; чуқуртар танҳо UI-ро мекушад.
#: Санҷиш дар қабати serializer аст (умқ аз занҷири волидайн ҳисоб мешавад).
MAX_LOCATION_DEPTH = 5


class Warehouse(InventoryModel):
    """Анбор — марзи ҳисоби захира.

    `branch`/`project` ихтиёрианд: анбори марказӣ ба филиал баста мешавад,
    анбори майдонӣ ба лоиҳа; PROTECT, то ҳазфи волидайн таърихи захираро
    бе марказ нагузорад. Ҷойгирҳои пешфарзи қабул/додан низ ихтиёрианд —
    онҳо танҳо ҳангоми набудани location дар сатри ҳаракат истифода мешаванд.
    """

    class WarehouseType(models.TextChoices):
        CENTRAL = "central", "Central"
        PROJECT = "project", "Project"
        TEMPORARY = "temporary", "Temporary"
        SITE = "site", "Site"
        RETURNS = "returns", "Returns"
        QUARANTINE = "quarantine", "Quarantine"

    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        INACTIVE = "inactive", "Inactive"

    branch = models.ForeignKey(
        "companies.Branch",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="warehouses",
    )
    project = models.ForeignKey(
        "projects.Project",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="warehouses",
    )
    code = models.CharField(max_length=64)
    name = models.CharField(max_length=255)
    warehouse_type = models.CharField(
        max_length=16, choices=WarehouseType.choices, default=WarehouseType.CENTRAL
    )
    address = models.CharField(max_length=255, blank=True, default="")
    manager = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.ACTIVE)
    default_receiving_location = models.ForeignKey(
        "warehouse.WarehouseLocation",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    default_issue_location = models.ForeignKey(
        "warehouse.WarehouseLocation",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )

    class Meta:
        db_table = "warehouse_warehouse"
        ordering = ["code"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_warehouse_company_code",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status"]),
            models.Index(fields=["company", "warehouse_type"]),
            models.Index(fields=["company", "project"]),
        ]

    def __str__(self) -> str:
        return f"{self.code} {self.name}"


class WarehouseLocation(InventoryModel):
    """Ҷойгир дар дохили анбор — дарахти self-referencing бо умқи ≤ 5.

    Қоидаҳо (санҷиш дар serializer, ҳамон услуби `MaterialCategory`):
    volume волидайн ҳамон анбор; давра манъ; умқ ≤ `MAX_LOCATION_DEPTH`.
    """

    class Kind(models.TextChoices):
        ZONE = "zone", "Zone"
        AISLE = "aisle", "Aisle"
        RACK = "rack", "Rack"
        SHELF = "shelf", "Shelf"
        BIN = "bin", "Bin"

    warehouse = models.ForeignKey(Warehouse, on_delete=models.CASCADE, related_name="locations")
    parent = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.PROTECT, related_name="children"
    )
    kind = models.CharField(max_length=16, choices=Kind.choices, default=Kind.ZONE)
    code = models.CharField(max_length=64)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "warehouse_location"
        ordering = ["code"]
        constraints = [
            models.UniqueConstraint(
                fields=["warehouse", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_warehouse_location_wh_code",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "warehouse"]),
            models.Index(fields=["company", "is_active"]),
        ]

    def __str__(self) -> str:
        return self.code


def location_depth(location: WarehouseLocation | None) -> int:
    """Умқи гиреҳ аз реша (реша = 1); барои `None` сифр.

    Ҳамон намунаи `models_catalog.category_depth`: аз `MAX_LOCATION_DEPTH + 1`
    зиёд намеравад — муҳофизат аз давраи тасодуфӣ дар маълумоти вайрон.
    """
    depth = 0
    node = location
    while node is not None and depth <= MAX_LOCATION_DEPTH:
        depth += 1
        node = node.parent
    return depth


class StockBatch(InventoryModel):
    """Партияи мавод — барои маводи batch-tracked (семент, ранг, арматура)."""

    class QualityStatus(models.TextChoices):
        OK = "ok", "OK"
        QUARANTINE = "quarantine", "Quarantine"
        REJECTED = "rejected", "Rejected"

    material = models.ForeignKey(
        "warehouse.Material", on_delete=models.PROTECT, related_name="batches"
    )
    batch_number = models.CharField(max_length=64)
    manufacture_date = models.DateField(null=True, blank=True)
    expiry_date = models.DateField(null=True, blank=True)
    supplier_batch = models.CharField(max_length=64, blank=True, default="")
    quality_status = models.CharField(
        max_length=16, choices=QualityStatus.choices, default=QualityStatus.OK
    )

    class Meta:
        db_table = "warehouse_stock_batch"
        ordering = ["batch_number"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "material", "batch_number"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_stock_batch_company_material_number",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "material"]),
            models.Index(fields=["company", "expiry_date"]),
        ]

    def __str__(self) -> str:
        return self.batch_number


class StockSerial(InventoryModel):
    """Рақами силсилавӣ — барои маводи serial-tracked (таҷҳизоти хурд)."""

    class Status(models.TextChoices):
        IN_STOCK = "in_stock", "In stock"
        ISSUED = "issued", "Issued"
        RETIRED = "retired", "Retired"

    material = models.ForeignKey(
        "warehouse.Material", on_delete=models.PROTECT, related_name="serials"
    )
    serial_number = models.CharField(max_length=128)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.IN_STOCK)

    class Meta:
        db_table = "warehouse_stock_serial"
        ordering = ["serial_number"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "material", "serial_number"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_stock_serial_company_material_number",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "material", "status"]),
        ]

    def __str__(self) -> str:
        return self.serial_number


class StockItem(InventoryModel):
    """Баланси мавод дар буриши (анбор, ҷойгир, мавод, партия, силсила).

    ФАҚАТ хониш барои API — балансро танҳо `services_stock` зери қулф
    тағйир медиҳад (ниг. docstring-и модул).
    """

    warehouse = models.ForeignKey(Warehouse, on_delete=models.PROTECT, related_name="stock_items")
    location = models.ForeignKey(
        WarehouseLocation,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="stock_items",
    )
    material = models.ForeignKey(
        "warehouse.Material", on_delete=models.PROTECT, related_name="stock_items"
    )
    batch = models.ForeignKey(
        StockBatch, null=True, blank=True, on_delete=models.PROTECT, related_name="stock_items"
    )
    serial = models.ForeignKey(
        StockSerial, null=True, blank=True, on_delete=models.PROTECT, related_name="stock_items"
    )
    quantity_on_hand = models.DecimalField(max_digits=16, decimal_places=3, default=Decimal("0"))
    quantity_reserved = models.DecimalField(max_digits=16, decimal_places=3, default=Decimal("0"))
    quantity_in_transit = models.DecimalField(max_digits=16, decimal_places=3, default=Decimal("0"))
    average_cost = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)

    class Meta:
        db_table = "warehouse_stock_item"
        ordering = ["created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["warehouse", "location", "material", "batch", "serial"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_stock_item_slot",
            ),
            models.CheckConstraint(
                condition=models.Q(quantity_on_hand__gte=0),
                name="ck_stock_item_on_hand_gte0",
            ),
            models.CheckConstraint(
                condition=models.Q(quantity_reserved__gte=0),
                name="ck_stock_item_reserved_gte0",
            ),
            # Инварианти асосӣ: ваъда аз мавҷуда зиёд шуда наметавонад.
            models.CheckConstraint(
                condition=models.Q(quantity_reserved__lte=models.F("quantity_on_hand")),
                name="ck_stock_item_reserved_lte_on_hand",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "warehouse", "material"]),
            models.Index(fields=["company", "material"]),
            # Синхронизатсияи инкременталии ``/api/ext/v1/warehouse/stock/``:
            # ``?updated_since=`` + тартиби курсорӣ ``(-updated_at, -id)``. Ин
            # ҷадвали гармтарини анбор аст — ҳар ҳаракат бақияро мехезонад ва BI
            # маҳз «чӣ аз кашиши гузашта тағйир ёфт»-ро мепурсад.
            models.Index(fields=["company", "updated_at"], name="idx_stockitem_company_updated"),
        ]

    def __str__(self) -> str:
        return f"{self.material_id}@{self.warehouse_id}: {self.quantity_on_hand}"

    @property
    def quantity_available(self) -> Decimal:
        """Дастрас = on_hand - reserved. ҚАСДАН дар база нигоҳ дошта НАМЕШАВАД."""
        return self.quantity_on_hand - self.quantity_reserved


class StockMovement(InventoryModel):
    """Ҳаракати захира — ҳуҷҷати ledger; пас аз пост тағйирнопазир.

    `reversed_movement` ба ҳаракате ишора мекунад, ки ҲАМИН сатр reversal-и
    он аст. Constraint-и поён кафолат медиҳад, ки як ҳаракат танҳо ЯК
    reversal-и posted дошта метавонад — reversal-и дуюм дар сатҳи база
    мешиканад, ҳатто агар ду transaction ҳамзамон аз санҷиши service гузаранд.
    """

    class MovementType(models.TextChoices):
        RECEIPT = "receipt", "Receipt"
        ISSUE = "issue", "Issue"
        TRANSFER_OUT = "transfer_out", "Transfer out"
        TRANSFER_IN = "transfer_in", "Transfer in"
        RETURN_TO_WAREHOUSE = "return_to_warehouse", "Return to warehouse"
        RETURN_TO_SUPPLIER = "return_to_supplier", "Return to supplier"
        ADJUSTMENT_IN = "adjustment_in", "Adjustment in"
        ADJUSTMENT_OUT = "adjustment_out", "Adjustment out"
        RESERVATION = "reservation", "Reservation"
        RESERVATION_RELEASE = "reservation_release", "Reservation release"
        CONSUMPTION = "consumption", "Consumption"
        REVERSAL = "reversal", "Reversal"

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        POSTED = "posted", "Posted"
        REVERSED = "reversed", "Reversed"
        CANCELLED = "cancelled", "Cancelled"

    number = models.CharField(max_length=32)
    movement_type = models.CharField(max_length=32, choices=MovementType.choices)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.DRAFT)
    warehouse = models.ForeignKey(Warehouse, on_delete=models.PROTECT, related_name="movements")
    destination_warehouse = models.ForeignKey(
        Warehouse,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="incoming_movements",
    )
    #: Ҳуҷҷати манбаъ (GRN/ISS/stock_count/...) — ҷуфти generic, на FK: ҳуҷҷатҳо
    #: дар app-ҳои гуногун ва мавҷҳои гуногун меоянд (ҳамон дарси ApprovalDecision).
    reference_type = models.CharField(max_length=64, blank=True, default="")
    reference_id = models.CharField(max_length=64, blank=True, default="")
    reason = models.TextField(blank=True, default="")
    posted_at = models.DateTimeField(null=True, blank=True)
    posted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    reversed_movement = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.PROTECT, related_name="reversals"
    )
    #: Нисфи дигари ҷуфти transfer (transfer_out <-> transfer_in). Бе ин
    #: пайванд reversal-и як тараф захираи фантомӣ месохт — ҷуфтро ёфтан
    #: номумкин буд. Reversal-и transfer ҳарду тарафро атомӣ бармегардонад.
    transfer_pair = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )

    class Meta:
        db_table = "warehouse_stock_movement"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "number"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_stock_movement_company_number",
            ),
            # Як ҳаракат — танҳо як reversal-и posted (ниг. docstring).
            models.UniqueConstraint(
                fields=["reversed_movement"],
                condition=models.Q(deleted_at__isnull=True, status="posted"),
                name="uq_stock_movement_single_posted_reversal",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "warehouse", "status"]),
            models.Index(fields=["company", "movement_type"]),
            models.Index(fields=["company", "reference_type", "reference_id"]),
            # Синхронизатсияи инкременталии ``/api/ext/v1/warehouse/movements/``:
            # ``?updated_since=`` + тартиби курсорӣ ``(-updated_at, -id)``.
            models.Index(fields=["company", "updated_at"], name="idx_stockmove_company_updated"),
        ]

    def __str__(self) -> str:
        return f"{self.number} ({self.movement_type}/{self.status})"


class StockMovementLine(InventoryModel):
    """Сатри ҳаракат — миқдор дар воҳиди додашуда (ҳангоми пост ба воҳиди
    асосии мавод табдил меёбад, ниг. `services_stock._apply_post`)."""

    movement = models.ForeignKey(StockMovement, on_delete=models.CASCADE, related_name="lines")
    material = models.ForeignKey(
        "warehouse.Material", on_delete=models.PROTECT, related_name="movement_lines"
    )
    batch = models.ForeignKey(
        StockBatch, null=True, blank=True, on_delete=models.PROTECT, related_name="movement_lines"
    )
    serial = models.ForeignKey(
        StockSerial, null=True, blank=True, on_delete=models.PROTECT, related_name="movement_lines"
    )
    from_location = models.ForeignKey(
        WarehouseLocation, null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    to_location = models.ForeignKey(
        WarehouseLocation, null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    quantity = models.DecimalField(max_digits=16, decimal_places=3)
    unit = models.ForeignKey(
        "warehouse.UnitOfMeasure", on_delete=models.PROTECT, related_name="movement_lines"
    )
    #: Ҷойгири ҲАЛШУДА дар лаҳзаи пост (location-и сатр ё пешфарзи анбор).
    #: Reversal маҳз ҳаминро истифода мебарад — пешфарзи анбор байни пост ва
    #: reversal тағйир ёбад ҳам, reversal ба slot-и ДИГАР намезанад.
    resolved_from_location = models.ForeignKey(
        WarehouseLocation, null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    resolved_to_location = models.ForeignKey(
        WarehouseLocation, null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    #: Делтаи воқеан татбиқшуда дар ВОҲИДИ АСОСИИ мавод (лаҳзаи пост).
    #: Reversal маҳз онро бармегардонад — таҳрири factor-и UnitConversion
    #: пас аз пост дигар миқдори дигарро баргардонда наметавонад.
    posted_base_quantity = models.DecimalField(
        max_digits=16, decimal_places=3, null=True, blank=True
    )

    class Meta:
        db_table = "warehouse_stock_movement_line"
        ordering = ["created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(quantity__gt=0),
                name="ck_stock_movement_line_qty_gt0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "movement"]),
            models.Index(fields=["company", "material"]),
        ]

    def __str__(self) -> str:
        return f"{self.material_id} x{self.quantity}"


class StockReservation(InventoryModel):
    """Банди захира — ваъдаи «ин миқдор барои ин лоиҳа/вазифа нигоҳ дошта шуд».

    Худи банд ҳаракат НЕСТ: он танҳо `quantity_reserved`-и StockItem-ро зиёд
    мекунад (зери қулф). Истеъмоли банд аллакай ҳаракати consumption месозад.
    """

    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        RELEASED = "released", "Released"
        CONSUMED = "consumed", "Consumed"
        EXPIRED = "expired", "Expired"

    warehouse = models.ForeignKey(Warehouse, on_delete=models.PROTECT, related_name="reservations")
    material = models.ForeignKey(
        "warehouse.Material", on_delete=models.PROTECT, related_name="reservations"
    )
    batch = models.ForeignKey(
        StockBatch, null=True, blank=True, on_delete=models.PROTECT, related_name="reservations"
    )
    quantity = models.DecimalField(max_digits=16, decimal_places=3)
    project = models.ForeignKey(
        "projects.Project",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="stock_reservations",
    )
    task = models.ForeignKey(
        "construction.ConstructionTask",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="stock_reservations",
    )
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.ACTIVE)
    expires_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "warehouse_stock_reservation"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(quantity__gt=0),
                name="ck_stock_reservation_qty_gt0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "warehouse", "material", "status"]),
            models.Index(fields=["company", "status", "expires_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.material_id}@{self.warehouse_id} x{self.quantity} ({self.status})"


class StockCount(InventoryModel):
    """Барӯйхатгирӣ — муқоисаи ҳисоби ledger бо шумориши воқеӣ.

    Фарқият ҲЕҶ ГОҲ мустақим ба баланс навишта намешавад: пости барӯйхатгирӣ
    ҳаракатҳои adjustment_in/adjustment_out месозад ва маҳз онҳо балансро
    тағйир медиҳанд — ҳамон дари ягонаи ledger.
    """

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        IN_PROGRESS = "in_progress", "In progress"
        SUBMITTED = "submitted", "Submitted"
        APPROVED = "approved", "Approved"
        POSTED = "posted", "Posted"
        CANCELLED = "cancelled", "Cancelled"

    number = models.CharField(max_length=32)
    warehouse = models.ForeignKey(Warehouse, on_delete=models.PROTECT, related_name="stock_counts")
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.DRAFT)
    snapshot_taken_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "warehouse_stock_count"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "number"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_stock_count_company_number",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "warehouse", "status"]),
        ]

    def __str__(self) -> str:
        return f"{self.number} ({self.status})"


class StockCountLine(InventoryModel):
    """Сатри барӯйхатгирӣ: snapshot-и лаҳзаи freeze + шумориши воқеӣ."""

    count = models.ForeignKey(StockCount, on_delete=models.CASCADE, related_name="lines")
    material = models.ForeignKey(
        "warehouse.Material", on_delete=models.PROTECT, related_name="count_lines"
    )
    batch = models.ForeignKey(
        StockBatch, null=True, blank=True, on_delete=models.PROTECT, related_name="count_lines"
    )
    #: Бе serial сатри барӯйхатгирӣ slot-и serial-дорро аз slot-и оддӣ фарқ
    #: карда наметавонист ва variance ба slot-и НОДУРУСТ пост мешуд.
    serial = models.ForeignKey(
        StockSerial, null=True, blank=True, on_delete=models.PROTECT, related_name="count_lines"
    )
    location = models.ForeignKey(
        WarehouseLocation,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="count_lines",
    )
    snapshot_quantity = models.DecimalField(max_digits=16, decimal_places=3, default=Decimal("0"))
    #: NULL то шумурдан — «ҳанӯз нашумурдем» ва «шумурдем: 0» ду ҳолати гуногун аст.
    counted_quantity = models.DecimalField(max_digits=16, decimal_places=3, null=True, blank=True)

    class Meta:
        db_table = "warehouse_stock_count_line"
        ordering = ["created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(counted_quantity__isnull=True)
                | models.Q(counted_quantity__gte=0),
                name="ck_stock_count_line_counted_gte0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "count"]),
        ]

    def __str__(self) -> str:
        return f"{self.material_id}: {self.snapshot_quantity} -> {self.counted_quantity}"

    @property
    def variance(self) -> Decimal | None:
        """Фарқият = counted - snapshot; то шумурдан `None`."""
        if self.counted_quantity is None:
            return None
        return self.counted_quantity - self.snapshot_quantity
