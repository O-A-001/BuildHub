"""Моделҳои модули таҷҳизот (Phase 6.8).

*** ЧАРО ЯК ASSIGNMENT-И ФАЪОЛ БАРОИ ЯК ТАҶҲИЗОТ ***

Таҷҳизоти ҷисмонӣ дар як вақт танҳо дар як ҷо буда метавонад. Қабати service
инро пеш аз навиштан месанҷад, вале ҳимояи охирин UniqueConstraint-и шартӣ
(`status=active`) дар сатҳи база аст — ду transaction-и ҳамзамон, ки ҳарду
«таъин озод аст» диданд, маҳз дар ҳамин constraint аз ҳам ҷудо мешаванд ва
дархости дуюм 409 `equipment_already_assigned` мегирад.

*** ЧАРО `meter_value` ТАНҲО АЗ ТАРИҚИ SERVICE НАВ МЕШАВАД ***

Ҳисобкунаки моторӣ (соат/км) монотонист: қимати нав ҳеҷ гоҳ аз пешина кам
буда наметавонад. API онро мустақим навишта наметавонад — танҳо
`services_equipment.log_usage` зери қулф онро пеш мебарад ва дар баробари он
`EquipmentMeterReading` (изи таърихӣ) месозад. Ин ҳамон фалсафаи ledger-и
анбор аст: кэш + изи append-only, на «майдони таҳриршаванда».
"""

from __future__ import annotations

from decimal import Decimal

from django.conf import settings
from django.db import models

from apps.common.domain import InventoryModel

__all__ = [
    "Equipment",
    "EquipmentAssignment",
    "EquipmentCategory",
    "EquipmentDocument",
    "EquipmentDowntime",
    "EquipmentDowntimeAttachment",
    "EquipmentMaintenancePlan",
    "EquipmentMaintenanceRecord",
    "EquipmentMeterReading",
    "EquipmentUsageLog",
    "MaintenanceKind",
]


class EquipmentCategory(InventoryModel):
    """Категорияи таҷҳизот — феҳристи содда бо коди ягона дар ширкат."""

    name = models.CharField(max_length=255)
    code = models.CharField(max_length=64)

    class Meta:
        db_table = "equipment_category"
        ordering = ["code"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_equipment_category_company_code",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "code"]),
        ]

    def __str__(self) -> str:
        return f"{self.code} {self.name}"


class Equipment(InventoryModel):
    """Воҳиди таҷҳизот — мошин, кран, бетономешалка ва ғайра.

    `status` танҳо аз тариқи service тағйир меёбад (assign/return/
    maintenance) — API-и CRUD онро танҳо мехонад, то гузаришҳо ҳамеша аз
    матритсаи ягона гузаранд ва audit дошта бошанд.
    """

    class Ownership(models.TextChoices):
        OWNED = "owned", "Owned"
        RENTED = "rented", "Rented"
        LEASED = "leased", "Leased"

    class Status(models.TextChoices):
        AVAILABLE = "available", "Available"
        ASSIGNED = "assigned", "Assigned"
        IN_USE = "in_use", "In use"
        MAINTENANCE = "maintenance", "Maintenance"
        OUT_OF_SERVICE = "out_of_service", "Out of service"
        RETIRED = "retired", "Retired"

    class MeterType(models.TextChoices):
        NONE = "none", "None"
        HOURS = "hours", "Hours"
        KM = "km", "Kilometres"

    code = models.CharField(max_length=64)
    name = models.CharField(max_length=255)
    category = models.ForeignKey(
        EquipmentCategory, null=True, blank=True, on_delete=models.PROTECT, related_name="equipment"
    )
    manufacturer = models.CharField(max_length=255, blank=True, default="")
    model_name = models.CharField(max_length=255, blank=True, default="")
    serial_number = models.CharField(max_length=128, blank=True, default="")
    year = models.PositiveIntegerField(null=True, blank=True)
    ownership = models.CharField(max_length=16, choices=Ownership.choices, default=Ownership.OWNED)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.AVAILABLE)
    warehouse = models.ForeignKey(
        "warehouse.Warehouse",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="equipment",
    )
    current_project = models.ForeignKey(
        "projects.Project",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="equipment",
    )
    meter_type = models.CharField(max_length=8, choices=MeterType.choices, default=MeterType.NONE)
    meter_value = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0"))
    #: Ҳар N соат/км хизматрасонӣ — дар воҳиди `meter_type`.
    maintenance_interval_value = models.DecimalField(
        max_digits=12, decimal_places=2, null=True, blank=True
    )
    maintenance_interval_days = models.PositiveIntegerField(null=True, blank=True)
    last_maintenance_at = models.DateTimeField(null=True, blank=True)
    notes = models.TextField(blank=True, default="")

    class Meta:
        db_table = "equipment_equipment"
        ordering = ["code"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_equipment_company_code",
            ),
            models.CheckConstraint(
                condition=models.Q(meter_value__gte=0),
                name="ck_equipment_meter_value_gte0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status"]),
            models.Index(fields=["company", "category"]),
            models.Index(fields=["company", "current_project"]),
        ]

    def __str__(self) -> str:
        return f"{self.code} {self.name}"


class EquipmentAssignment(InventoryModel):
    """Таъини таҷҳизот ба лоиҳа/вазифа бо масъул ва ҳолати ҳангоми додан."""

    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        RETURNED = "returned", "Returned"
        OVERDUE = "overdue", "Overdue"

    equipment = models.ForeignKey(Equipment, on_delete=models.PROTECT, related_name="assignments")
    project = models.ForeignKey(
        "projects.Project", on_delete=models.PROTECT, related_name="equipment_assignments"
    )
    task = models.ForeignKey(
        "construction.ConstructionTask",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="equipment_assignments",
    )
    responsible = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+"
    )
    started_at = models.DateTimeField()
    expected_return_at = models.DateTimeField(null=True, blank=True)
    returned_at = models.DateTimeField(null=True, blank=True)
    condition_out = models.TextField(blank=True, default="")
    condition_in = models.TextField(blank=True, default="")
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.ACTIVE)

    class Meta:
        db_table = "equipment_assignment"
        ordering = ["-started_at"]
        constraints = [
            # Як таҷҳизот — танҳо ЯК таъини фаъол (ниг. docstring-и модул).
            models.UniqueConstraint(
                fields=["equipment"],
                condition=models.Q(status="active", deleted_at__isnull=True),
                name="uq_equipment_assignment_single_active",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "equipment", "status"]),
            models.Index(fields=["company", "project", "status"]),
        ]

    def __str__(self) -> str:
        return f"{self.equipment_id} -> {self.project_id} ({self.status})"


class EquipmentUsageLog(InventoryModel):
    """Сабти истифодаи рӯзона — соатҳо ва ҳисобкунак; БЕ интегратсияи HR."""

    equipment = models.ForeignKey(Equipment, on_delete=models.PROTECT, related_name="usage_logs")
    date = models.DateField()
    hours = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    #: Бояд >= қимати пешинаи ҳисобкунак (монотонӣ; санҷиш дар service зери қулф).
    meter_reading = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    operator_label = models.CharField(max_length=255, blank=True, default="")
    project = models.ForeignKey(
        "projects.Project",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="equipment_usage_logs",
    )
    task = models.ForeignKey(
        "construction.ConstructionTask",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="equipment_usage_logs",
    )
    notes = models.TextField(blank=True, default="")

    class Meta:
        db_table = "equipment_usage_log"
        ordering = ["-date", "-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(hours__isnull=True) | models.Q(hours__gte=0),
                name="ck_equipment_usage_hours_gte0",
            ),
            models.CheckConstraint(
                condition=models.Q(meter_reading__isnull=True) | models.Q(meter_reading__gte=0),
                name="ck_equipment_usage_meter_gte0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "equipment", "date"]),
            models.Index(fields=["company", "project"]),
        ]

    def __str__(self) -> str:
        return f"{self.equipment_id} @ {self.date}"


class MaintenanceKind(models.TextChoices):
    """Навъи хизматрасонӣ — муштарак барои нақша ва сабт."""

    PREVENTIVE = "preventive", "Preventive"
    CORRECTIVE = "corrective", "Corrective"
    INSPECTION = "inspection", "Inspection"
    CALIBRATION = "calibration", "Calibration"


class EquipmentMaintenancePlan(InventoryModel):
    """Нақшаи хизматрасонӣ: ҳар N рӯз ва/ё ҳар N соат/км."""

    equipment = models.ForeignKey(
        Equipment, on_delete=models.CASCADE, related_name="maintenance_plans"
    )
    kind = models.CharField(
        max_length=16, choices=MaintenanceKind.choices, default=MaintenanceKind.PREVENTIVE
    )
    interval_days = models.PositiveIntegerField(null=True, blank=True)
    interval_meter = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    next_due_at = models.DateTimeField(null=True, blank=True)
    next_due_meter = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "equipment_maintenance_plan"
        ordering = ["created_at"]
        indexes = [
            models.Index(fields=["company", "equipment", "is_active"]),
            models.Index(fields=["company", "next_due_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.equipment_id} {self.kind}"


class EquipmentMaintenanceRecord(InventoryModel):
    """Сабти хизматрасонӣ — lifecycle: planned -> scheduled -> in_progress ->
    completed / cancelled. `cost` танҳо иттилоотист — ба молия намеравад."""

    class Status(models.TextChoices):
        PLANNED = "planned", "Planned"
        SCHEDULED = "scheduled", "Scheduled"
        IN_PROGRESS = "in_progress", "In progress"
        COMPLETED = "completed", "Completed"
        CANCELLED = "cancelled", "Cancelled"

    equipment = models.ForeignKey(
        Equipment, on_delete=models.PROTECT, related_name="maintenance_records"
    )
    plan = models.ForeignKey(
        EquipmentMaintenancePlan,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="records",
    )
    kind = models.CharField(
        max_length=16, choices=MaintenanceKind.choices, default=MaintenanceKind.PREVENTIVE
    )
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PLANNED)
    scheduled_at = models.DateTimeField(null=True, blank=True)
    started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    cost = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    notes = models.TextField(blank=True, default="")
    performed_by = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "equipment_maintenance_record"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(cost__isnull=True) | models.Q(cost__gte=0),
                name="ck_equipment_maintenance_cost_gte0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "equipment", "status"]),
        ]

    def __str__(self) -> str:
        return f"{self.equipment_id} {self.kind} ({self.status})"


class EquipmentDowntime(InventoryModel):
    """Мӯҳлати корношоямӣ — аз кушодан то ҳалл; метавонад ба сабти
    хизматрасонӣ пайваст шавад."""

    class Severity(models.TextChoices):
        LOW = "low", "Low"
        MEDIUM = "medium", "Medium"
        HIGH = "high", "High"

    class Status(models.TextChoices):
        OPEN = "open", "Open"
        RESOLVED = "resolved", "Resolved"

    equipment = models.ForeignKey(Equipment, on_delete=models.PROTECT, related_name="downtimes")
    started_at = models.DateTimeField()
    ended_at = models.DateTimeField(null=True, blank=True)
    reason = models.TextField()
    severity = models.CharField(max_length=8, choices=Severity.choices, default=Severity.MEDIUM)
    maintenance = models.ForeignKey(
        EquipmentMaintenanceRecord,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="downtimes",
    )
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.OPEN)

    class Meta:
        db_table = "equipment_downtime"
        ordering = ["-started_at"]
        indexes = [
            models.Index(fields=["company", "equipment", "status"]),
        ]

    def __str__(self) -> str:
        return f"{self.equipment_id} ({self.status})"


class EquipmentDowntimeAttachment(InventoryModel):
    """Акси шикаст ва таъмир — ҳамеша файли ПРИВАТ (Phase 15).

    *** ЧАРО ЗАБТИ ҶУДОГОНА, НА `EquipmentDocument` ***

    `EquipmentDocument` ҳуҷҷати ХУДИ ТАҶҲИЗОТ аст (шаҳодатнома, дастур,
    суғурта): он ба таҷҳизот баста мешавад ва мӯҳлати эътибор дорад.
    Акси шикаст ба ҲОДИСА тааллуқ дорад — ба ҳамон як `EquipmentDowntime`.
    Онҳоро дар як ҷадвал ҷамъ кардан маънои онро дошт, ки ҳуҷҷати расмии
    техника ва аксҳои саҳроии даҳҳо шикаст дар як рӯйхат омехта мешуданд ва
    «ҳуҷҷатҳои эътибораш гузашта» бемаъно мешуд.

    *** ЧАРО ҲОЛАТИ `resolved` АКС ГИРИФТАНРО НАМЕБАНДАД ***

    Акси таъмиршуда маҳз ПАС аз ҳалли шикаст пайдо мешавад
    (`photo_kind=repair`). Гейти ҳолат ин ҷо далели асосии «кор иҷро шуд»-ро
    мебурд.

    *** ЧАРО НОМИ МАЙДОН `photo_kind` АСТ, НА `kind` ***

    Ҳамон сабабе, ки дар `warehouse.GoodsReceiptAttachment` шарҳ дода шуд:
    маҷмӯи нави choice бо номи `kind` дар схемаи OpenAPI номи хэшдор мегирад,
    зеро ҳамаи `kind`-ҳои мавҷуда дар `ENUM_NAME_OVERRIDES` дастӣ пин
    шудаанд. Ду замимаи ин мавҷ ҚАСДАН ду номи гуногун доранд: агар ҳарду
    `attachment_kind` мешуданд, худи онҳо бо ҳам бархӯрд мекарданд.
    """

    class Kind(models.TextChoices):
        BREAKDOWN = "breakdown", "Breakdown"
        REPAIR = "repair", "Repair"

    downtime = models.ForeignKey(
        EquipmentDowntime, on_delete=models.CASCADE, related_name="attachments"
    )
    #: PROTECT: файл то мавҷуд будани замима ҳазф намешавад (ҳамон
    #: қарордоди `EquipmentDocument`).
    file = models.ForeignKey("files.FileObject", on_delete=models.PROTECT, related_name="+")
    photo_kind = models.CharField(max_length=16, choices=Kind.choices, default=Kind.BREAKDOWN)
    caption = models.CharField(max_length=255, blank=True, default="")
    #: Кай боркунӣ ВОҚЕАН анҷом ёфт (қадами `complete`).
    captured_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "equipment_downtime_attachment"
        ordering = ["created_at"]
        indexes = [
            models.Index(fields=["company", "downtime"]),
        ]

    def __str__(self) -> str:
        return f"attachment:{self.downtime_id}:{self.file_id}"


class EquipmentDocument(InventoryModel):
    """Ҳуҷҷати таҷҳизот — файли хусусӣ (files.FileObject) бо мӯҳлати эътибор."""

    class Kind(models.TextChoices):
        REGISTRATION = "registration", "Registration"
        CERTIFICATE = "certificate", "Certificate"
        MANUAL = "manual", "Manual"
        INSPECTION = "inspection", "Inspection"
        INSURANCE = "insurance", "Insurance"
        SERVICE_REPORT = "service_report", "Service report"

    equipment = models.ForeignKey(Equipment, on_delete=models.CASCADE, related_name="documents")
    kind = models.CharField(max_length=16, choices=Kind.choices)
    #: PROTECT: файл то мавҷуд будани ҳуҷҷат ҳазф намешавад.
    file = models.ForeignKey("files.FileObject", on_delete=models.PROTECT, related_name="+")
    title = models.CharField(max_length=255)
    expires_at = models.DateField(null=True, blank=True)

    class Meta:
        db_table = "equipment_document"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["company", "equipment", "kind"]),
            models.Index(fields=["company", "expires_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.kind}: {self.title}"


class EquipmentMeterReading(InventoryModel):
    """Изи append-only-и ҳисобкунак — ҳар навсозии `meter_value` як сатр."""

    class Source(models.TextChoices):
        MANUAL = "manual", "Manual"
        USAGE_LOG = "usage_log", "Usage log"

    equipment = models.ForeignKey(
        Equipment, on_delete=models.CASCADE, related_name="meter_readings"
    )
    reading = models.DecimalField(max_digits=12, decimal_places=2)
    read_at = models.DateTimeField()
    source = models.CharField(max_length=16, choices=Source.choices, default=Source.MANUAL)

    class Meta:
        db_table = "equipment_meter_reading"
        ordering = ["-read_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(reading__gte=0),
                name="ck_equipment_meter_reading_gte0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "equipment", "read_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.equipment_id}: {self.reading}"
