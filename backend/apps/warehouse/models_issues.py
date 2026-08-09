"""Додани мавод, истеъмол, баргардонӣ ва партов (Phase 6.7, Agent G).

*** ЗАНҶИРИ ҲУҶҶАТҲО ***

`MaterialIssue` (аз анбор ба лоиҳа дод) -> `MaterialConsumption` (дар кор
воқеан сарф шуд) -> `MaterialReturn` (боқимонда баргашт). Ҳар се ҳуҷҷати
амалиётианд; балансро танҳо `StockMovement`-и алоқаманд тағйир медиҳад
(ниг. docstring-и `models_stock`). Инвариантҳои миқдорӣ:

- ҷамъи consumption-и як issue_line <= issued - returned;
- ҷамъи return-и як issue_line <= issued - consumed - already_returned.

Ҳарду дар қабати service зери қулф санҷида мешаванд — онҳо аз ҲОЛАТИ
якчанд ҳуҷҷат вобастаанд ва constraint-и як сатр онҳоро ифода карда
наметавонад.

*** ЧАРО МАЙДОНИ FK «return» НОМИ `material_return` ДОРАД ***

`return` калидвожаи Python аст (ҳамон қарори `models_receiving`).
"""

from __future__ import annotations

from decimal import Decimal

from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.common.domain import InventoryModel

__all__ = [
    "MaterialConsumption",
    "MaterialConsumptionLine",
    "MaterialIssue",
    "MaterialIssueLine",
    "MaterialReturn",
    "MaterialReturnLine",
    "MaterialWaste",
]


class MaterialIssue(InventoryModel):
    """Додани мавод ба лоиҳа/вазифа — ҳуҷҷати ISS.

    `reservation` ихтиёрист: агар пешакӣ банд шуда бошад, ҳангоми issue
    аввал банд озод мешавад, баъд ҳамон миқдор дода мешавад — захираи
    бандшуда ба каси дигар намеравад.
    """

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        REQUESTED = "requested", "Requested"
        APPROVED = "approved", "Approved"
        ISSUED = "issued", "Issued"
        PARTIALLY_RETURNED = "partially_returned", "Partially returned"
        CLOSED = "closed", "Closed"
        CANCELLED = "cancelled", "Cancelled"

    number = models.CharField(max_length=32)
    warehouse = models.ForeignKey(
        "warehouse.Warehouse", on_delete=models.PROTECT, related_name="material_issues"
    )
    project = models.ForeignKey(
        "projects.Project", on_delete=models.PROTECT, related_name="material_issues"
    )
    task = models.ForeignKey(
        "construction.ConstructionTask",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="material_issues",
    )
    wbs_node = models.ForeignKey(
        "construction.WorkBreakdownNode",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="material_issues",
    )
    requested_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+"
    )
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)
    movement = models.ForeignKey(
        "warehouse.StockMovement",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="+",
    )
    reservation = models.ForeignKey(
        "warehouse.StockReservation",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="material_issues",
    )

    class Meta:
        db_table = "warehouse_material_issue"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "number"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_material_issue_company_number",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "warehouse", "status"]),
            models.Index(fields=["company", "project"]),
        ]

    def __str__(self) -> str:
        return f"{self.number} ({self.status})"


class MaterialIssueLine(InventoryModel):
    """Сатри додан: чӣ пурсида шуд ва воқеан чӣ қадар дода/баргашт."""

    issue = models.ForeignKey(MaterialIssue, on_delete=models.CASCADE, related_name="lines")
    material = models.ForeignKey(
        "warehouse.Material", on_delete=models.PROTECT, related_name="issue_lines"
    )
    quantity = models.DecimalField(max_digits=16, decimal_places=3)
    unit = models.ForeignKey(
        "warehouse.UnitOfMeasure", on_delete=models.PROTECT, related_name="issue_lines"
    )
    batch = models.ForeignKey(
        "warehouse.StockBatch",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="issue_lines",
    )
    issued_quantity = models.DecimalField(max_digits=16, decimal_places=3, default=Decimal("0"))
    returned_quantity = models.DecimalField(max_digits=16, decimal_places=3, default=Decimal("0"))

    class Meta:
        db_table = "warehouse_material_issue_line"
        ordering = ["created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(quantity__gt=0),
                name="ck_material_issue_line_qty_gt0",
            ),
            models.CheckConstraint(
                condition=models.Q(issued_quantity__gte=0, returned_quantity__gte=0),
                name="ck_material_issue_line_progress_gte0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "issue"]),
        ]

    def __str__(self) -> str:
        return f"{self.material_id} x{self.quantity}"


class MaterialConsumption(InventoryModel):
    """Истеъмоли воқеӣ дар кор — ҳисоботи прораб, баъд тасдиқи роҳбар.

    Ҳаракати нав НАМЕсозад: мавод аллакай ҳангоми issue аз анбор баромад;
    consumption танҳо «дар куҷо сарф шуд»-ро ҳуҷҷатӣ мекунад. `movement`
    барои ояндаи имконпазир (истеъмоли мустақим аз банд) нигоҳ дошта
    мешавад ва ҳоло холӣ мемонад.
    """

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        SUBMITTED = "submitted", "Submitted"
        APPROVED = "approved", "Approved"

    issue = models.ForeignKey(MaterialIssue, on_delete=models.PROTECT, related_name="consumptions")
    project = models.ForeignKey(
        "projects.Project", on_delete=models.PROTECT, related_name="material_consumptions"
    )
    task = models.ForeignKey(
        "construction.ConstructionTask",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="material_consumptions",
    )
    consumed_at = models.DateTimeField(default=timezone.now)
    reported_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+"
    )
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.DRAFT)
    movement = models.ForeignKey(
        "warehouse.StockMovement",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="+",
    )

    class Meta:
        db_table = "warehouse_material_consumption"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["company", "issue", "status"]),
            models.Index(fields=["company", "project"]),
        ]

    def __str__(self) -> str:
        return f"consumption {self.issue_id} ({self.status})"


class MaterialConsumptionLine(InventoryModel):
    """Сатри истеъмол; ҳадди `issued - returned` дар service санҷида мешавад."""

    consumption = models.ForeignKey(
        MaterialConsumption, on_delete=models.CASCADE, related_name="lines"
    )
    issue_line = models.ForeignKey(
        MaterialIssueLine, on_delete=models.PROTECT, related_name="consumption_lines"
    )
    quantity = models.DecimalField(max_digits=16, decimal_places=3)

    class Meta:
        db_table = "warehouse_material_consumption_line"
        ordering = ["created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(quantity__gt=0),
                name="ck_material_consumption_line_qty_gt0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "consumption"]),
        ]

    def __str__(self) -> str:
        return f"{self.issue_line_id} x{self.quantity}"


class MaterialReturn(InventoryModel):
    """Баргардонии маводи додашуда ба анбор.

    `condition=damaged` ҳангоми қабул партияи quarantine месозад — маводи
    вайрон ба захираи дастрас ҲЕҶ ГОҲ намедарояд.
    """

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        APPROVED = "approved", "Approved"
        RECEIVED = "received", "Received"
        CANCELLED = "cancelled", "Cancelled"

    class Condition(models.TextChoices):
        OK = "ok", "OK"
        DAMAGED = "damaged", "Damaged"

    issue = models.ForeignKey(
        MaterialIssue, on_delete=models.PROTECT, related_name="material_returns"
    )
    warehouse = models.ForeignKey(
        "warehouse.Warehouse", on_delete=models.PROTECT, related_name="material_returns"
    )
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.DRAFT)
    condition = models.CharField(max_length=16, choices=Condition.choices, default=Condition.OK)
    movement = models.ForeignKey(
        "warehouse.StockMovement",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="+",
    )

    class Meta:
        db_table = "warehouse_material_return"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["company", "issue", "status"]),
            models.Index(fields=["company", "warehouse"]),
        ]

    def __str__(self) -> str:
        return f"return {self.issue_id} ({self.status}/{self.condition})"


class MaterialReturnLine(InventoryModel):
    """Сатри баргардонӣ; ҳадди боқимонда дар service санҷида мешавад."""

    material_return = models.ForeignKey(
        MaterialReturn, on_delete=models.CASCADE, related_name="lines"
    )
    issue_line = models.ForeignKey(
        MaterialIssueLine, on_delete=models.PROTECT, related_name="return_lines"
    )
    quantity = models.DecimalField(max_digits=16, decimal_places=3)

    class Meta:
        db_table = "warehouse_material_return_line"
        ordering = ["created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(quantity__gt=0),
                name="ck_material_return_line_qty_gt0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "material_return"]),
        ]

    def __str__(self) -> str:
        return f"{self.issue_line_id} x{self.quantity}"


class MaterialWaste(InventoryModel):
    """Партов/талафот — adjustment_out бо сабаби ҳатмӣ.

    Сабаб ҳатмист (service месанҷад): партови бе сабаб маҳз ҳамон роҳест,
    ки камбуди воқеиро «хомӯшона» пинҳон мекунанд.
    """

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        APPROVED = "approved", "Approved"
        POSTED = "posted", "Posted"

    warehouse = models.ForeignKey(
        "warehouse.Warehouse", on_delete=models.PROTECT, related_name="material_wastes"
    )
    project = models.ForeignKey(
        "projects.Project",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="material_wastes",
    )
    material = models.ForeignKey(
        "warehouse.Material", on_delete=models.PROTECT, related_name="wastes"
    )
    quantity = models.DecimalField(max_digits=16, decimal_places=3)
    reason = models.TextField()
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.DRAFT)
    movement = models.ForeignKey(
        "warehouse.StockMovement",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="+",
    )

    class Meta:
        db_table = "warehouse_material_waste"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(quantity__gt=0),
                name="ck_material_waste_qty_gt0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "warehouse", "status"]),
        ]

    def __str__(self) -> str:
        return f"waste {self.material_id} x{self.quantity} ({self.status})"
