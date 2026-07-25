"""Building hierarchy: Building -> Block -> Entrance -> Floor, plus UnitType.

Block/Entrance are optional (a building can hold floors/units directly). Floor
uniqueness within (building, block, entrance) is enforced primarily in the
service layer (dual-DB safe: SQLite locally, PostgreSQL in Docker) with a
best-effort DB unique for the fully-populated case.
"""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.common.domain import InventoryModel
from apps.common.models import (
    TenantOwnedModel,
    TimeStampedModel,
    UUIDModel,
    VersionedModel,
)


class Building(InventoryModel):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PLANNED = "planned", "Planned"
        UNDER_CONSTRUCTION = "under_construction", "Under construction"
        COMPLETED = "completed", "Completed"
        COMMISSIONED = "commissioned", "Commissioned"
        PAUSED = "paused", "Paused"
        ARCHIVED = "archived", "Archived"
        CANCELLED = "cancelled", "Cancelled"

    class ConstructionType(models.TextChoices):
        MONOLITHIC = "monolithic", "Monolithic"
        BRICK = "brick", "Brick"
        PANEL = "panel", "Panel"
        FRAME = "frame", "Frame"
        MIXED = "mixed", "Mixed"
        OTHER = "other", "Other"

    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="buildings"
    )
    name = models.CharField(max_length=255)
    code = models.CharField(max_length=32)
    building_number = models.CharField(max_length=32, blank=True, default="")
    description = models.TextField(blank=True, default="")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)
    construction_type = models.CharField(
        max_length=20, choices=ConstructionType.choices, blank=True, default=""
    )
    floors_above_ground = models.PositiveSmallIntegerField(default=0)
    floors_below_ground = models.PositiveSmallIntegerField(default=0)
    planned_completion_date = models.DateField(null=True, blank=True)
    actual_completion_date = models.DateField(null=True, blank=True)
    total_area = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    saleable_area = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    address = models.CharField(max_length=512, blank=True, default="")
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    cover_image = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    sort_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "properties_building"
        ordering = ["project", "sort_order", "name"]
        constraints = [
            models.UniqueConstraint(
                fields=["project", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_building_project_code",
            )
        ]
        indexes = [
            models.Index(fields=["company", "status"]),
            models.Index(fields=["project", "status"]),
        ]

    def __str__(self) -> str:
        return f"{self.name} [{self.code}]"


class Block(InventoryModel):
    building = models.ForeignKey(Building, on_delete=models.CASCADE, related_name="blocks")
    name = models.CharField(max_length=255)
    code = models.CharField(max_length=32)
    description = models.TextField(blank=True, default="")
    sort_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "properties_block"
        ordering = ["building", "sort_order", "name"]
        constraints = [
            models.UniqueConstraint(
                fields=["building", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_block_building_code",
            )
        ]
        indexes = [models.Index(fields=["company", "building"])]

    def __str__(self) -> str:
        return f"{self.name} [{self.code}]"


class Entrance(InventoryModel):
    building = models.ForeignKey(Building, on_delete=models.CASCADE, related_name="entrances")
    block = models.ForeignKey(
        Block, null=True, blank=True, on_delete=models.SET_NULL, related_name="entrances"
    )
    name = models.CharField(max_length=255, blank=True, default="")
    code = models.CharField(max_length=32)
    description = models.TextField(blank=True, default="")
    min_floor = models.IntegerField(null=True, blank=True)
    max_floor = models.IntegerField(null=True, blank=True)
    sort_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "properties_entrance"
        ordering = ["building", "sort_order", "code"]
        constraints = [
            models.UniqueConstraint(
                fields=["building", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_entrance_building_code",
            )
        ]
        indexes = [models.Index(fields=["company", "building"])]

    def __str__(self) -> str:
        return f"entrance:{self.code}@{self.building_id}"


class Floor(TenantOwnedModel, VersionedModel):
    class FloorType(models.TextChoices):
        BASEMENT = "basement", "Basement"
        PARKING = "parking", "Parking"
        TECHNICAL = "technical", "Technical"
        GROUND = "ground", "Ground"
        RESIDENTIAL = "residential", "Residential"
        COMMERCIAL = "commercial", "Commercial"
        PENTHOUSE = "penthouse", "Penthouse"
        ROOF = "roof", "Roof"
        OTHER = "other", "Other"

    building = models.ForeignKey(Building, on_delete=models.CASCADE, related_name="floors")
    block = models.ForeignKey(
        Block, null=True, blank=True, on_delete=models.SET_NULL, related_name="floors"
    )
    entrance = models.ForeignKey(
        Entrance, null=True, blank=True, on_delete=models.SET_NULL, related_name="floors"
    )
    number = models.IntegerField()  # negative=basement, 0=ground, positive=up
    label = models.CharField(max_length=32, blank=True, default="")
    floor_type = models.CharField(
        max_length=20, choices=FloorType.choices, default=FloorType.RESIDENTIAL
    )
    sort_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "properties_floor"
        ordering = ["building", "entrance", "number"]
        constraints = [
            # Best-effort DB uniqueness for the fully-populated case; the service
            # layer is authoritative and also covers null block/entrance.
            models.UniqueConstraint(
                fields=["building", "entrance", "number"],
                condition=models.Q(deleted_at__isnull=True, entrance__isnull=False),
                name="uq_floor_building_entrance_number",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "building"]),
            models.Index(fields=["building", "entrance", "number"]),
        ]

    def __str__(self) -> str:
        return f"floor {self.number}@{self.building_id}"


class UnitType(UUIDModel, TimeStampedModel):
    """Company-scoped or global (company=NULL) unit type."""

    class Category(models.TextChoices):
        RESIDENTIAL = "residential", "Residential"
        COMMERCIAL = "commercial", "Commercial"
        PARKING = "parking", "Parking"
        STORAGE = "storage", "Storage"
        TECHNICAL = "technical", "Technical"
        LAND = "land", "Land"
        OTHER = "other", "Other"

    company = models.ForeignKey(
        "companies.Company",
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="unit_types",
    )
    code = models.SlugField(max_length=40)
    name = models.CharField(max_length=100)
    category = models.CharField(
        max_length=20, choices=Category.choices, default=Category.RESIDENTIAL
    )
    description = models.CharField(max_length=255, blank=True, default="")
    icon = models.CharField(max_length=64, blank=True, default="")
    is_active = models.BooleanField(default=True)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "properties_unit_type"
        ordering = ["sort_order", "name"]
        constraints = [
            models.UniqueConstraint(
                fields=["code"],
                condition=models.Q(company__isnull=True),
                name="uq_unit_type_global_code",
            ),
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(company__isnull=False),
                name="uq_unit_type_company_code",
            ),
        ]

    def __str__(self) -> str:
        scope = "global" if self.company_id is None else str(self.company_id)
        return f"{self.code}@{scope}"


class Unit(InventoryModel):
    """A sellable object (apartment, office, parking, storage, ...).

    ``status`` and price fields are NOT mutable through the ordinary update
    endpoint: status changes require ``unit.change_status`` and price changes
    require ``unit.change_price`` (Phase 2C), each with its own history table.
    Money is always Decimal and currency-tagged.
    """

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        AVAILABLE = "available", "Available"
        RESERVED = "reserved", "Reserved"
        BOOKED = "booked", "Booked"
        SOLD = "sold", "Sold"
        BLOCKED = "blocked", "Blocked"
        UNAVAILABLE = "unavailable", "Unavailable"
        ARCHIVED = "archived", "Archived"

    #: statuses that count as "sellable inventory" for analytics/chessboard.
    OPEN_STATUSES = (Status.AVAILABLE,)
    SOLD_STATUSES = (Status.BOOKED, Status.SOLD)

    project = models.ForeignKey("projects.Project", on_delete=models.CASCADE, related_name="units")
    building = models.ForeignKey(Building, on_delete=models.CASCADE, related_name="units")
    block = models.ForeignKey(
        Block, null=True, blank=True, on_delete=models.SET_NULL, related_name="units"
    )
    entrance = models.ForeignKey(
        Entrance, null=True, blank=True, on_delete=models.SET_NULL, related_name="units"
    )
    floor = models.ForeignKey(
        Floor, null=True, blank=True, on_delete=models.SET_NULL, related_name="units"
    )
    unit_type = models.ForeignKey(
        UnitType, null=True, blank=True, on_delete=models.SET_NULL, related_name="units"
    )

    number = models.CharField(max_length=32)
    code = models.CharField(max_length=64, blank=True, default="")
    label = models.CharField(max_length=128, blank=True, default="")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)

    # --- geometry ---
    rooms = models.PositiveSmallIntegerField(default=0)
    bathrooms = models.PositiveSmallIntegerField(default=0)
    floor_number = models.IntegerField(null=True, blank=True)
    total_area = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    living_area = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    kitchen_area = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    balcony_area = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    ceiling_height = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    orientation = models.CharField(max_length=32, blank=True, default="")
    view = models.CharField(max_length=64, blank=True, default="")

    # --- pricing (Decimal only; history/service in Phase 2C) ---
    currency = models.CharField(max_length=3, default="TJS")
    price_per_m2 = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    base_price = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    discount_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    current_price = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)

    # --- layout / chessboard ---
    position = models.PositiveIntegerField(default=0)
    sort_order = models.PositiveIntegerField(default=0)
    cover_image = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "properties_unit"
        ordering = ["building", "floor_number", "position", "number"]
        constraints = [
            models.UniqueConstraint(
                fields=["building", "number"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_unit_building_number",
            ),
            models.CheckConstraint(
                condition=models.Q(discount_percent__gte=0) & models.Q(discount_percent__lte=100),
                name="ck_unit_discount_range",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status"]),
            models.Index(fields=["building", "status"]),
            models.Index(fields=["project", "status"]),
            models.Index(fields=["floor"]),
            models.Index(fields=["building", "floor_number"]),
        ]

    def __str__(self) -> str:
        return f"unit {self.number}@{self.building_id}"


class _AppendOnlyModel(TenantOwnedModel):
    """Base for append-only history rows: INSERT once, never UPDATE.

    Instance-level deletes are also blocked; DB-level CASCADE (unit deletion)
    still works because Django's collector deletes via queryset SQL.
    """

    class Meta:
        abstract = True

    def save(self, *args, **kwargs) -> None:
        if not self._state.adding:
            from django.core.exceptions import ValidationError as DjangoValidationError

            raise DjangoValidationError("History rows are append-only and cannot be modified.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):  # pragma: no cover - guarded path
        from django.core.exceptions import ValidationError as DjangoValidationError

        raise DjangoValidationError("History rows are append-only and cannot be deleted.")


class UnitStatusHistory(_AppendOnlyModel):
    """Append-only record of every unit status transition (Phase 2C)."""

    unit = models.ForeignKey(Unit, on_delete=models.CASCADE, related_name="status_history")
    from_status = models.CharField(max_length=20, blank=True, default="")
    to_status = models.CharField(max_length=20)
    reason = models.CharField(max_length=255, blank=True, default="")
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "properties_unit_status_history"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["company", "unit"]),
            models.Index(fields=["unit", "created_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.unit_id}: {self.from_status}->{self.to_status}"


class UnitPriceHistory(_AppendOnlyModel):
    """Append-only record of every unit price change (Phase 2C). Money is Decimal."""

    unit = models.ForeignKey(Unit, on_delete=models.CASCADE, related_name="price_history")
    currency = models.CharField(max_length=3, default="TJS")
    old_base_price = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    new_base_price = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    old_current_price = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    new_current_price = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    price_per_m2 = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    discount_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    reason = models.CharField(max_length=255, blank=True, default="")
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "properties_unit_price_history"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["company", "unit"]),
            models.Index(fields=["unit", "created_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.unit_id}: {self.old_current_price}->{self.new_current_price}"


class ImportJob(TenantOwnedModel):
    """A CSV/XLSX unit-import job: parse+validate on upload, create on confirm.

    ``row_results`` holds the per-row validation outcome and the cleaned data
    (formula-injection sanitized), so confirm creates units without re-parsing.
    """

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        VALIDATED = "validated", "Validated"
        IMPORTING = "importing", "Importing"
        COMPLETED = "completed", "Completed"
        FAILED = "failed", "Failed"
        CANCELLED = "cancelled", "Cancelled"

    class Kind(models.TextChoices):
        UNITS = "units", "Units"

    kind = models.CharField(max_length=20, choices=Kind.choices, default=Kind.UNITS)
    project = models.ForeignKey(
        "projects.Project", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    building = models.ForeignKey(
        Building, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    original_filename = models.CharField(max_length=255, blank=True, default="")
    content_type = models.CharField(max_length=128, blank=True, default="")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    total_rows = models.PositiveIntegerField(default=0)
    valid_rows = models.PositiveIntegerField(default=0)
    error_rows = models.PositiveIntegerField(default=0)
    created_rows = models.PositiveIntegerField(default=0)
    header_errors = models.JSONField(default=list, blank=True)
    row_results = models.JSONField(default=list, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    started_at = models.DateTimeField(null=True, blank=True)
    finished_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "properties_import_job"
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["company", "status"])]

    def __str__(self) -> str:
        return f"import:{self.kind}:{self.status}:{self.id}"


class UnitMedia(TenantOwnedModel):
    """A photo/render/floorplan for a unit, backed by a FileObject."""

    class Kind(models.TextChoices):
        PHOTO = "photo", "Photo"
        RENDER = "render", "Render"
        FLOORPLAN = "floorplan", "Floor plan"
        PANORAMA = "panorama", "Panorama"
        VIDEO = "video", "Video"
        OTHER = "other", "Other"

    unit = models.ForeignKey(Unit, on_delete=models.CASCADE, related_name="media")
    file = models.ForeignKey("files.FileObject", on_delete=models.PROTECT, related_name="+")
    kind = models.CharField(max_length=20, choices=Kind.choices, default=Kind.PHOTO)
    title = models.CharField(max_length=255, blank=True, default="")
    caption = models.CharField(max_length=512, blank=True, default="")
    is_cover = models.BooleanField(default=False)
    sort_order = models.PositiveIntegerField(default=0)
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "properties_unit_media"
        ordering = ["unit", "sort_order", "created_at"]
        indexes = [
            models.Index(fields=["company", "unit"]),
            models.Index(fields=["unit", "is_cover"]),
        ]

    def __str__(self) -> str:
        return f"media:{self.kind}@{self.unit_id}"


class UnitDocument(TenantOwnedModel):
    """A document (contract/plan/certificate) attached to a unit."""

    class DocType(models.TextChoices):
        CONTRACT = "contract", "Contract"
        PLAN = "plan", "Plan"
        PASSPORT = "passport", "Passport"
        CERTIFICATE = "certificate", "Certificate"
        LEGAL = "legal", "Legal"
        OTHER = "other", "Other"

    unit = models.ForeignKey(Unit, on_delete=models.CASCADE, related_name="documents")
    file = models.ForeignKey("files.FileObject", on_delete=models.PROTECT, related_name="+")
    doc_type = models.CharField(max_length=20, choices=DocType.choices, default=DocType.OTHER)
    title = models.CharField(max_length=255, blank=True, default="")
    is_confidential = models.BooleanField(default=False)
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "properties_unit_document"
        ordering = ["unit", "-created_at"]
        indexes = [
            models.Index(fields=["company", "unit"]),
            models.Index(fields=["unit", "doc_type"]),
        ]

    def __str__(self) -> str:
        return f"doc:{self.doc_type}@{self.unit_id}"
