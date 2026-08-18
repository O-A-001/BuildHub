"""Building hierarchy: Building -> Block -> Entrance -> Floor, plus UnitType.

Block/Entrance are optional (a building can hold floors/units directly). Floor
uniqueness within (building, block, entrance) is enforced primarily in the
service layer (dual-DB safe: SQLite locally, PostgreSQL in Docker) with a
best-effort DB unique for the fully-populated case.
"""

from __future__ import annotations

import uuid
from decimal import Decimal

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models.functions import Lower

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
            # Синхронизатсияи инкременталии ``/api/ext/v1/`` — ниг. изоҳи
            # ҳамноми ``Project.Meta``.
            models.Index(fields=["company", "updated_at"], name="idx_building_company_updated"),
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
        # Ягонагии рақами ошёна дар сатҳи БАЗА кафолат дода мешавад. Дар SQL
        # NULL != NULL, бинобар ин як constraint ҳолати block/entrance = NULL-ро
        # намепӯшонад. Барои ҳамин ҳар чор комбинатсия constraint-и алоҳида
        # дорад — ин дар PostgreSQL ва SQLite якхела кор мекунад (бар хилофи
        # nulls_distinct, ки танҳо PostgreSQL 15+ дастгирӣ мекунад).
        constraints = [
            models.UniqueConstraint(
                fields=["building", "number"],
                condition=models.Q(
                    deleted_at__isnull=True, block__isnull=True, entrance__isnull=True
                ),
                name="uq_floor_b_number",
            ),
            models.UniqueConstraint(
                fields=["building", "block", "number"],
                condition=models.Q(
                    deleted_at__isnull=True, block__isnull=False, entrance__isnull=True
                ),
                name="uq_floor_b_block_number",
            ),
            models.UniqueConstraint(
                fields=["building", "entrance", "number"],
                condition=models.Q(
                    deleted_at__isnull=True, block__isnull=True, entrance__isnull=False
                ),
                name="uq_floor_b_entrance_number",
            ),
            models.UniqueConstraint(
                fields=["building", "block", "entrance", "number"],
                condition=models.Q(
                    deleted_at__isnull=True, block__isnull=False, entrance__isnull=False
                ),
                name="uq_floor_b_block_entrance_number",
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


class FinishingType(models.TextChoices):
    """Навъи ороиш (отделка)."""

    NONE = "none", "None"
    ROUGH = "rough", "Rough"
    PRE_FINISHED = "pre_finished", "Pre-finished"
    FINISHED = "finished", "Finished"
    TURNKEY = "turnkey", "Turnkey"
    DESIGNER = "designer", "Designer"


class UnitCondition(models.TextChoices):
    """Ҳолати техникии объект."""

    UNDER_CONSTRUCTION = "under_construction", "Under construction"
    NEW = "new", "New"
    GOOD = "good", "Good"
    NEEDS_REPAIR = "needs_repair", "Needs repair"


class ViewType(models.TextChoices):
    """Манзара аз тиреза."""

    STREET = "street", "Street"
    COURTYARD = "courtyard", "Courtyard"
    PARK = "park", "Park"
    MOUNTAIN = "mountain", "Mountain"
    RIVER = "river", "River"
    CITY = "city", "City"
    MIXED = "mixed", "Mixed"


class DiscountType(models.TextChoices):
    """Навъи тахфиф: фоизӣ ё маблағи собит."""

    NONE = "none", "None"
    PERCENT = "percent", "Percent"
    FIXED = "fixed", "Fixed amount"


class PricingAreaType(models.TextChoices):
    """Кадом масоҳат барои ҳисоби нарх истифода мешавад."""

    TOTAL = "total", "Total area"
    LIVING = "living", "Living area"
    WEIGHTED = "weighted", "Weighted area"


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
        # Пештар `unavailable` буд; бо migration ба `not_for_sale` кӯчонида шуд.
        NOT_FOR_SALE = "not_for_sale", "Not for sale"
        CANCELLED = "cancelled", "Cancelled"
        ARCHIVED = "archived", "Archived"

    #: Ҳолати кӯҳна -> ҳолати нав (мутобиқати API-и қаблӣ).
    LEGACY_STATUS_ALIASES = {"unavailable": "not_for_sale"}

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

    # --- шиносоӣ (identity) ---
    number = models.CharField(max_length=32)
    code = models.CharField(max_length=64, blank=True, default="")
    label = models.CharField(max_length=128, blank=True, default="")
    #: Рамзи дохилии ширкат (аз рақами оммавӣ фарқ мекунад).
    internal_code = models.CharField(max_length=64, blank=True, default="")
    #: Рақами кадастрӣ.
    cadastral_number = models.CharField(max_length=64, blank=True, default="")
    #: Истиноди системаи берунӣ (CRM/1C ва ғ.).
    external_reference = models.CharField(max_length=128, blank=True, default="")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)

    # --- geometry / геометрия ---
    rooms = models.PositiveSmallIntegerField(default=0)
    bedrooms = models.PositiveSmallIntegerField(default=0)
    bathrooms = models.PositiveSmallIntegerField(default=0)
    balconies_count = models.PositiveSmallIntegerField(default=0)
    floor_number = models.IntegerField(null=True, blank=True)
    total_area = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    living_area = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    kitchen_area = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    balcony_area = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    terrace_area = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    commercial_area = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    #: Масоҳати вазндор (балкон бо коэффитсиент) — барои нархгузорӣ.
    weighted_area = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    land_area = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    ceiling_height = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    orientation = models.CharField(max_length=32, blank=True, default="")
    view = models.CharField(max_length=64, blank=True, default="")

    # --- хусусиятҳо (attributes) ---
    finishing_type = models.CharField(
        max_length=20, choices=FinishingType.choices, blank=True, default=""
    )
    condition = models.CharField(
        max_length=20, choices=UnitCondition.choices, blank=True, default=""
    )
    view_type = models.CharField(max_length=20, choices=ViewType.choices, blank=True, default="")
    is_furnished = models.BooleanField(default=False)
    is_corner = models.BooleanField(default=False)
    is_duplex = models.BooleanField(default=False)
    is_accessible = models.BooleanField(default=False)
    is_featured = models.BooleanField(default=False)
    #: Дар каталоги оммавӣ нишон дода шавад?
    is_public = models.BooleanField(default=False)

    # --- фурӯш (sales) ---
    availability_date = models.DateField(null=True, blank=True)
    reservation_expires_at = models.DateTimeField(null=True, blank=True)
    sales_note = models.CharField(max_length=512, blank=True, default="")
    blocked_reason = models.CharField(max_length=255, blank=True, default="")
    #: То ин сана нархро тағйир додан мумкин нест.
    price_locked_until = models.DateTimeField(null=True, blank=True)
    price_note = models.CharField(max_length=512, blank=True, default="")

    # --- нархгузорӣ (pricing); ҳамеша Decimal ---
    currency = models.CharField(max_length=3, default="TJS")
    price_per_m2 = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    base_price = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    discount_type = models.CharField(
        max_length=20, choices=DiscountType.choices, default=DiscountType.NONE
    )
    #: Қимати тахфиф: фоиз (0..100) ё маблағи собит — вобаста ба discount_type.
    discount_value = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    #: Маблағи ҳисобшудаи тахфиф.
    discount_amount = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    #: Майдони таърихӣ — бо discount_type=percent баробари discount_value.
    discount_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    #: Нархи ниҳоӣ баъди тахфиф (манбаи ҳақиқат барои фурӯш).
    final_price = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    #: Майдони таърихӣ, ҳамеша баробари final_price нигоҳ дошта мешавад.
    current_price = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    pricing_area_type = models.CharField(
        max_length=20, choices=PricingAreaType.choices, default=PricingAreaType.TOTAL
    )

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
            # Тахфифи фоизӣ бояд дар ҳудуди 0..100 бошад; тахфифи собит танҳо
            # ғайриманфӣ. Дар сатҳи база кафолат дода мешавад.
            models.CheckConstraint(
                condition=(
                    ~models.Q(discount_type="percent")
                    | (models.Q(discount_value__gte=0) & models.Q(discount_value__lte=100))
                ),
                name="ck_unit_percent_discount_range",
            ),
            models.CheckConstraint(
                condition=models.Q(discount_value__gte=0),
                name="ck_unit_discount_value_nonnegative",
            ),
            # Пул ҳеҷ гоҳ манфӣ намешавад.
            models.CheckConstraint(
                condition=models.Q(base_price__isnull=True) | models.Q(base_price__gte=0),
                name="ck_unit_base_price_nonnegative",
            ),
            models.CheckConstraint(
                condition=models.Q(price_per_m2__isnull=True) | models.Q(price_per_m2__gte=0),
                name="ck_unit_price_per_m2_nonnegative",
            ),
            models.CheckConstraint(
                condition=models.Q(final_price__isnull=True) | models.Q(final_price__gte=0),
                name="ck_unit_final_price_nonnegative",
            ),
            models.CheckConstraint(
                condition=models.Q(current_price__isnull=True) | models.Q(current_price__gte=0),
                name="ck_unit_current_price_nonnegative",
            ),
            models.CheckConstraint(
                condition=models.Q(discount_amount__isnull=True) | models.Q(discount_amount__gte=0),
                name="ck_unit_discount_amount_nonnegative",
            ),
            # Масоҳатҳо ғайриманфӣ.
            models.CheckConstraint(
                condition=models.Q(total_area__isnull=True) | models.Q(total_area__gte=0),
                name="ck_unit_total_area_nonnegative",
            ),
            models.CheckConstraint(
                condition=models.Q(living_area__isnull=True) | models.Q(living_area__gte=0),
                name="ck_unit_living_area_nonnegative",
            ),
            models.CheckConstraint(
                condition=models.Q(weighted_area__isnull=True) | models.Q(weighted_area__gte=0),
                name="ck_unit_weighted_area_nonnegative",
            ),
            # Масоҳати зист аз масоҳати умумӣ зиёд буда наметавонад.
            models.CheckConstraint(
                condition=(
                    models.Q(total_area__isnull=True)
                    | models.Q(living_area__isnull=True)
                    | models.Q(living_area__lte=models.F("total_area"))
                ),
                name="ck_unit_living_le_total",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status"]),
            models.Index(fields=["building", "status"]),
            models.Index(fields=["project", "status"]),
            models.Index(fields=["floor"]),
            models.Index(fields=["building", "floor_number"]),
            # Синхронизатсияи инкременталии ``/api/ext/v1/`` — ниг. ``Building.Meta``.
            models.Index(fields=["company", "updated_at"], name="idx_unit_company_updated"),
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


class HistorySource(models.TextChoices):
    """Манбаи тағйирот — аз кадом ҷараён сар зад."""

    MANUAL = "manual", "Manual"
    BULK_UPDATE = "bulk_update", "Bulk update"
    IMPORT = "import", "Import"
    CAMPAIGN = "campaign", "Campaign"
    MARKET_ADJUSTMENT = "market_adjustment", "Market adjustment"
    CORRECTION = "correction", "Correction"
    SYSTEM = "system", "System"
    REVERSE_SALE = "reverse_sale", "Reverse sale"


class UnitStatusHistory(_AppendOnlyModel):
    """Сабти тағйирнопазири ҳар гузариши ҳолати объект."""

    Source = HistorySource

    unit = models.ForeignKey(Unit, on_delete=models.CASCADE, related_name="status_history")
    from_status = models.CharField(max_length=20, blank=True, default="")
    to_status = models.CharField(max_length=20)
    reason = models.CharField(max_length=255, blank=True, default="")
    source = models.CharField(
        max_length=20, choices=HistorySource.choices, default=HistorySource.MANUAL
    )
    #: Маълумоти иловагӣ (масалан истиноди шартнома ҳангоми reverse sale).
    metadata = models.JSONField(default=dict, blank=True)
    #: Нақши иҷрокунанда дар лаҳзаи тағйирот (барои таърих).
    actor_role = models.CharField(max_length=64, blank=True, default="")
    version_before = models.PositiveIntegerField(null=True, blank=True)
    version_after = models.PositiveIntegerField(null=True, blank=True)
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "properties_unit_status_history"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["company", "unit"]),
            models.Index(fields=["unit", "created_at"]),
            models.Index(fields=["company", "source"]),
            models.Index(fields=["unit", "to_status"]),
        ]

    def __str__(self) -> str:
        return f"{self.unit_id}: {self.from_status}->{self.to_status}"


class UnitPriceHistory(_AppendOnlyModel):
    """Сабти тағйирнопазири ҳар тағйири нархи объект. Пул ҳамеша Decimal."""

    Source = HistorySource

    unit = models.ForeignKey(Unit, on_delete=models.CASCADE, related_name="price_history")
    currency = models.CharField(max_length=3, default="TJS")
    old_price_per_m2 = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    new_price_per_m2 = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    old_base_price = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    new_base_price = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    old_discount_type = models.CharField(max_length=20, blank=True, default="")
    new_discount_type = models.CharField(max_length=20, blank=True, default="")
    old_discount_value = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    new_discount_value = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    old_discount_amount = models.DecimalField(
        max_digits=16, decimal_places=2, null=True, blank=True
    )
    new_discount_amount = models.DecimalField(
        max_digits=16, decimal_places=2, null=True, blank=True
    )
    old_final_price = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    new_final_price = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    #: Майдонҳои таърихии қаблӣ (мутобиқати рӯйхати кӯҳна).
    old_current_price = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    new_current_price = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    price_per_m2 = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    discount_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    reason = models.CharField(max_length=255, blank=True, default="")
    source = models.CharField(
        max_length=20, choices=HistorySource.choices, default=HistorySource.MANUAL
    )
    metadata = models.JSONField(default=dict, blank=True)
    actor_role = models.CharField(max_length=64, blank=True, default="")
    version_before = models.PositiveIntegerField(null=True, blank=True)
    version_after = models.PositiveIntegerField(null=True, blank=True)
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "properties_unit_price_history"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["company", "unit"]),
            models.Index(fields=["unit", "created_at"]),
            models.Index(fields=["company", "source"]),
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


class UnitFeatureDefinition(UUIDModel, TimeStampedModel):
    """Таърифи хусусияти объект — глобалӣ (company=NULL) ё аз они як ширкат.

    Ба ҷои JSON-и озод, ҳар хусусият навъи қимати муайян дорад, бинобар ин
    қиматҳо тафтишшаванда ва филтршавандаанд.
    """

    class ValueType(models.TextChoices):
        BOOLEAN = "boolean", "Boolean"
        TEXT = "text", "Text"
        INTEGER = "integer", "Integer"
        DECIMAL = "decimal", "Decimal"
        CHOICE = "choice", "Choice"

    company = models.ForeignKey(
        "companies.Company",
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="unit_feature_definitions",
    )
    code = models.SlugField(max_length=64)
    name = models.CharField(max_length=128)
    description = models.CharField(max_length=255, blank=True, default="")
    value_type = models.CharField(
        max_length=10, choices=ValueType.choices, default=ValueType.BOOLEAN
    )
    #: Барои кадом категорияи объект татбиқ мешавад (холӣ = ҳама).
    applies_to_category = models.CharField(max_length=20, blank=True, default="")
    #: Барои value_type=choice: рӯйхати қиматҳои иҷозатдодашуда.
    choices = models.JSONField(default=list, blank=True)
    is_filterable = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "properties_unit_feature_definition"
        ordering = ["sort_order", "name"]
        constraints = [
            models.UniqueConstraint(
                fields=["code"],
                condition=models.Q(company__isnull=True),
                name="uq_feature_global_code",
            ),
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(company__isnull=False),
                name="uq_feature_company_code",
            ),
        ]
        indexes = [models.Index(fields=["company", "is_active"])]

    def __str__(self) -> str:
        scope = "global" if self.company_id is None else str(self.company_id)
        return f"{self.code}@{scope}"


class UnitFeatureValue(TenantOwnedModel):
    """Қимати як хусусият барои як объект.

    Танҳо майдони ба ``feature.value_type`` мувофиқ пур карда мешавад; инро
    ҳам service ва ҳам serializer тафтиш мекунанд.
    """

    unit = models.ForeignKey(Unit, on_delete=models.CASCADE, related_name="feature_values")
    feature = models.ForeignKey(
        UnitFeatureDefinition, on_delete=models.CASCADE, related_name="values"
    )
    value_boolean = models.BooleanField(null=True, blank=True)
    value_text = models.CharField(max_length=255, blank=True, default="")
    value_integer = models.IntegerField(null=True, blank=True)
    value_decimal = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    value_choice = models.CharField(max_length=64, blank=True, default="")

    class Meta:
        db_table = "properties_unit_feature_value"
        ordering = ["unit", "feature"]
        constraints = [
            # Барои як unit + feature танҳо як қимат.
            models.UniqueConstraint(
                fields=["unit", "feature"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_unit_feature_value",
            )
        ]
        indexes = [
            models.Index(fields=["company", "feature"]),
            models.Index(fields=["unit"]),
        ]

    def __str__(self) -> str:
        return f"{self.unit_id}:{self.feature_id}"

    @property
    def value(self):
        """Қимати воқеӣ мувофиқи навъи хусусият."""
        # Калид ``str`` аст, зеро ``feature.value_type`` аз база ҳамчун сатри
        # оддӣ меояд, на ҳамчун узви enum.
        mapping: dict[str, str | int | Decimal | None] = {
            UnitFeatureDefinition.ValueType.BOOLEAN: self.value_boolean,
            UnitFeatureDefinition.ValueType.TEXT: self.value_text,
            UnitFeatureDefinition.ValueType.INTEGER: self.value_integer,
            UnitFeatureDefinition.ValueType.DECIMAL: self.value_decimal,
            UnitFeatureDefinition.ValueType.CHOICE: self.value_choice,
        }
        return mapping.get(self.feature.value_type)


class BuildingPublicProfile(TenantOwnedModel, VersionedModel):
    """Draft/published public projection for an operational ``Building``."""

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PUBLISHED = "published", "Published"

    building = models.OneToOneField(
        Building, on_delete=models.CASCADE, related_name="public_profile"
    )
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    public_slug = models.SlugField(max_length=120)
    publication_status = models.CharField(
        max_length=16, choices=Status.choices, default=Status.DRAFT
    )
    is_public = models.BooleanField(default=False)
    is_featured = models.BooleanField(default=False)
    display_order = models.PositiveIntegerField(default=0)
    cover_image = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    hero_image = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    og_image = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    public_progress = models.PositiveSmallIntegerField(
        default=0, validators=[MinValueValidator(0), MaxValueValidator(100)]
    )
    public_stage = models.CharField(max_length=120, blank=True, default="")
    progress_updated_at = models.DateField(null=True, blank=True)
    show_progress = models.BooleanField(default=True)
    show_completion_date = models.BooleanField(default=True)
    show_floors = models.BooleanField(default=True)
    show_available_units = models.BooleanField(default=True)
    show_prices = models.BooleanField(default=True)
    show_documents = models.BooleanField(default=True)
    show_amenities = models.BooleanField(default=True)
    published_snapshot = models.JSONField(null=True, blank=True)
    published_at = models.DateTimeField(null=True, blank=True)
    published_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "properties_building_public_profile"
        constraints = [
            models.UniqueConstraint(
                Lower("public_slug"),
                "company",
                name="uq_building_public_slug_company_ci",
            )
        ]
        indexes = [
            models.Index(fields=["company", "publication_status", "display_order"]),
            models.Index(fields=["company", "building", "publication_status"]),
            models.Index(fields=["company", "is_featured", "publication_status"]),
        ]

    def __str__(self) -> str:
        # ``public_slug`` ягона матни ХОНДАШАВАНДАи худи профил аст; номи бино
        # ``self.building.name`` мебуд, вале он дархости иловагӣ дар ҳар ``str()``
        # мехост — дар ҳалқаи индексатсия ва дар admin ин N+1 мешуд.
        return f"public:{self.public_slug} [{self.publication_status}]"


class BuildingPublicTranslation(UUIDModel, TimeStampedModel):
    profile = models.ForeignKey(
        BuildingPublicProfile, on_delete=models.CASCADE, related_name="translations"
    )
    locale = models.CharField(max_length=5)
    title = models.CharField(max_length=255)
    short_description = models.CharField(max_length=500, blank=True, default="")
    full_description = models.TextField(blank=True, default="")
    public_location = models.CharField(max_length=255, blank=True, default="")
    stage_label = models.CharField(max_length=120, blank=True, default="")
    status_label = models.CharField(max_length=120, blank=True, default="")
    cta_label = models.CharField(max_length=120, blank=True, default="")
    seo_title = models.CharField(max_length=70, blank=True, default="")
    seo_description = models.CharField(max_length=180, blank=True, default="")
    image_alt = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "properties_building_public_translation"
        constraints = [
            models.UniqueConstraint(
                fields=["profile", "locale"],
                name="uq_building_public_translation_locale",
            )
        ]


class BuildingPublicGalleryItem(TenantOwnedModel):
    profile = models.ForeignKey(
        BuildingPublicProfile, on_delete=models.CASCADE, related_name="gallery"
    )
    file = models.ForeignKey("files.FileObject", on_delete=models.PROTECT, related_name="+")
    sort_order = models.PositiveIntegerField(default=0)
    caption_tg = models.CharField(max_length=255, blank=True, default="")
    caption_ru = models.CharField(max_length=255, blank=True, default="")
    caption_en = models.CharField(max_length=255, blank=True, default="")
    alt_tg = models.CharField(max_length=255, blank=True, default="")
    alt_ru = models.CharField(max_length=255, blank=True, default="")
    alt_en = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "properties_building_public_gallery"
        ordering = ["sort_order", "created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["profile", "file"],
                name="uq_building_public_gallery_file",
            )
        ]


class BuildingAmenity(TenantOwnedModel):
    ICONS = (
        ("parking", "Parking"),
        ("playground", "Playground"),
        ("security", "Security"),
        ("elevator", "Elevator"),
        ("heating", "Heating"),
        ("green", "Green area"),
        ("gym", "Gym"),
        ("school", "School"),
        ("shop", "Shop"),
        ("cctv", "CCTV"),
        ("accessibility", "Accessibility"),
        ("storage", "Storage"),
    )
    profile = models.ForeignKey(
        BuildingPublicProfile, on_delete=models.CASCADE, related_name="amenities"
    )
    key = models.SlugField(max_length=50)
    icon = models.CharField(max_length=24, choices=ICONS)
    category = models.CharField(max_length=50, blank=True, default="")
    title_tg = models.CharField(max_length=120)
    title_ru = models.CharField(max_length=120, blank=True, default="")
    title_en = models.CharField(max_length=120, blank=True, default="")
    description_tg = models.CharField(max_length=300, blank=True, default="")
    description_ru = models.CharField(max_length=300, blank=True, default="")
    description_en = models.CharField(max_length=300, blank=True, default="")
    sort_order = models.PositiveIntegerField(default=0)
    is_visible = models.BooleanField(default=True)

    class Meta:
        db_table = "properties_building_public_amenity"
        ordering = ["sort_order", "created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["profile", "key"],
                name="uq_building_public_amenity_key",
            )
        ]


class BuildingPublicDocument(TenantOwnedModel):
    TYPES = (
        ("brochure", "Brochure"),
        ("building_plan", "Building plan"),
        ("technical_overview", "Technical overview"),
        ("permit_summary", "Permit summary"),
        ("price_list", "Price list"),
        ("presentation", "Presentation"),
        ("other", "Other"),
    )
    profile = models.ForeignKey(
        BuildingPublicProfile, on_delete=models.CASCADE, related_name="public_documents"
    )
    file = models.ForeignKey("files.FileObject", on_delete=models.PROTECT, related_name="+")
    document_type = models.CharField(max_length=32, choices=TYPES, default="other")
    locale = models.CharField(max_length=5, blank=True, default="")
    title_tg = models.CharField(max_length=255)
    title_ru = models.CharField(max_length=255, blank=True, default="")
    title_en = models.CharField(max_length=255, blank=True, default="")
    sort_order = models.PositiveIntegerField(default=0)
    is_public = models.BooleanField(default=False)
    published_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "properties_building_public_document"
        ordering = ["sort_order", "created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["profile", "file"],
                name="uq_building_public_document_file",
            )
        ]

    def __str__(self) -> str:
        return f"{self.title_tg} [{self.document_type}]"


class FloorPublicProfile(TenantOwnedModel, VersionedModel):
    """Public configuration and immutable snapshot for one floor."""

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PUBLISHED = "published", "Published"

    floor = models.OneToOneField(Floor, on_delete=models.CASCADE, related_name="public_profile")
    building_profile = models.ForeignKey(
        BuildingPublicProfile, on_delete=models.CASCADE, related_name="floor_profiles"
    )
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    public_identifier = models.SlugField(max_length=80)
    is_visible = models.BooleanField(default=True)
    display_order = models.IntegerField(default=0)
    plan_image = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    show_unit_numbers = models.BooleanField(default=True)
    show_prices = models.BooleanField(default=True)
    show_statuses = models.BooleanField(default=True)
    show_areas = models.BooleanField(default=True)
    publication_status = models.CharField(
        max_length=16, choices=Status.choices, default=Status.DRAFT
    )
    published_snapshot = models.JSONField(null=True, blank=True)
    published_at = models.DateTimeField(null=True, blank=True)
    published_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "properties_floor_public_profile"
        ordering = ["display_order", "floor__number", "public_id"]
        constraints = [
            models.UniqueConstraint(
                Lower("public_identifier"),
                "building_profile",
                name="uq_floor_public_identifier_building_ci",
            )
        ]
        indexes = [
            models.Index(fields=["company", "building_profile", "publication_status"]),
            models.Index(fields=["building_profile", "is_visible", "display_order"]),
        ]


class FloorPublicTranslation(UUIDModel, TimeStampedModel):
    profile = models.ForeignKey(
        FloorPublicProfile, on_delete=models.CASCADE, related_name="translations"
    )
    locale = models.CharField(max_length=5)
    public_label = models.CharField(max_length=120)
    plan_alt = models.CharField(max_length=255, blank=True, default="")
    seo_title = models.CharField(max_length=70, blank=True, default="")
    seo_description = models.CharField(max_length=180, blank=True, default="")

    class Meta:
        db_table = "properties_floor_public_translation"
        constraints = [
            models.UniqueConstraint(
                fields=["profile", "locale"],
                name="uq_floor_public_translation_locale",
            )
        ]


class UnitPublicProfile(TenantOwnedModel, VersionedModel):
    """Проексияи оммавии як объект (квартира) — draft/published.

    Худи ``Unit`` аллакай ``is_public``/``is_featured`` дорад, вале онҳо
    майдонҳои ДОХИЛИИ инвентарӣ мебошанд (филтри chessboard, ҳисоботи фурӯш).
    Сарҳади оммавӣ бояд тоза бошад, бинобар ин ҳамон намунаи
    ``BuildingPublicProfile``/``FloorPublicProfile`` такрор мешавад: як сатри
    алоҳида, ки ТАНҲО он чиро нигоҳ медорад, ки ба меҳмони сайт нишон додан
    мумкин аст, ҷамъи ``published_snapshot``-и тағйирнопазир.

    ``publication_status`` се ҳолат дорад (қарордоди §2): ``draft`` —
    ҳанӯз ҳеҷ гоҳ нашр нашудааст, ``published`` — дар каталог аст,
    ``unpublished`` — нашр шуда буд ва баъд гирифта шуд. Фарқи draft ва
    unpublished барои аудит ва барои интерфейси dashboard муҳим аст.
    """

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PUBLISHED = "published", "Published"
        UNPUBLISHED = "unpublished", "Unpublished"

    unit = models.OneToOneField(Unit, on_delete=models.CASCADE, related_name="public_profile")
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    #: Барои роҳи оммавии сафҳаи алоҳидаи квартира (Phase 4.6).
    public_slug = models.SlugField(max_length=120)
    publication_status = models.CharField(
        max_length=16, choices=Status.choices, default=Status.DRAFT
    )
    is_public = models.BooleanField(default=False)
    is_featured = models.BooleanField(default=False)
    display_order = models.PositiveIntegerField(default=0)
    #: Сарлавҳаи оммавии бетарҷума (fallback барои ҳамаи локалҳо).
    public_title = models.CharField(max_length=255, blank=True, default="")
    cover_image = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    floor_plan_image = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    show_unit_number = models.BooleanField(default=True)
    show_price = models.BooleanField(default=True)
    show_price_per_m2 = models.BooleanField(default=True)
    show_status = models.BooleanField(default=True)
    show_area = models.BooleanField(default=True)
    show_floor = models.BooleanField(default=True)
    show_project = models.BooleanField(default=True)
    show_building = models.BooleanField(default=True)
    show_features = models.BooleanField(default=True)
    published_snapshot = models.JSONField(null=True, blank=True)
    published_at = models.DateTimeField(null=True, blank=True)
    published_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "properties_unit_public_profile"
        # Тартиби пешфарз ҚАСДАН гузошта намешавад (ҳамон қарори
        # ``BuildingPublicProfile``): селектори каталог facet-ҳоро бо
        # ``values()``+``annotate()`` мешуморад, ва ``Meta.ordering`` ба
        # ``GROUP BY`` сутуни зиёдатӣ илова карда, ҳисобро вайрон мекунад.
        # Ҳар пурсиш тартиби худро ошкоро мегузорад.
        constraints = [
            models.UniqueConstraint(
                Lower("public_slug"),
                "company",
                name="uq_unit_public_slug_company_ci",
            )
        ]
        indexes = [
            # Пурсиши асосии каталог: company + publication_status, баъд
            # тартиби пешфарз бо display_order.
            models.Index(fields=["company", "publication_status", "display_order"]),
            # Блоки «Тавсияшуда» дар сафҳаи асосӣ ва sort=featured.
            models.Index(fields=["company", "is_featured", "publication_status"]),
            # sort=newest ва tie-breaker-и ҳатмии ҳамаи тартибҳо
            # (display_order, published_at, public_id).
            models.Index(fields=["company", "publication_status", "published_at"]),
        ]
        # Index-и алоҳида барои ``unit`` лозим НЕСТ: ``OneToOneField`` аллакай
        # unique index месозад, ва ``public_id`` низ ``unique=True`` аст.

    def __str__(self) -> str:
        return f"unit-public:{self.public_slug}@{self.company_id}"


class UnitPublicTranslation(UUIDModel, TimeStampedModel):
    """Матни оммавии квартира барои як локал (tg/ru/en)."""

    profile = models.ForeignKey(
        UnitPublicProfile, on_delete=models.CASCADE, related_name="translations"
    )
    locale = models.CharField(max_length=5)
    public_title = models.CharField(max_length=255)
    short_description = models.CharField(max_length=500, blank=True, default="")

    class Meta:
        db_table = "properties_unit_public_translation"
        constraints = [
            models.UniqueConstraint(
                fields=["profile", "locale"],
                name="uq_unit_public_translation_locale",
            ),
            # Қарордод локалҳоро маҳдуд мекунад; локали нодуруст ба snapshot
            # афтода, дар сайт сатри холӣ месохт, бинобар ин дар САТҲИ БАЗА
            # баста мешавад (ҳам PostgreSQL ҳам SQLite ин шаклро дастгирӣ
            # мекунанд).
            models.CheckConstraint(
                condition=models.Q(locale__in=["tg", "ru", "en"]),
                name="ck_unit_public_translation_locale",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.profile_id}:{self.locale}"


class UnitPublicSlugHistory(TenantOwnedModel):
    """Slug-и КӮҲНАИ як квартира — барои redirect-и доимӣ (Phase 4.6).

    Slug пас аз нашр тағйирнопазир аст (``_validate_unit_slug``), вале профили
    ``unpublished`` метавонад номи худро иваз кунад ва боз нашр шавад. Бе ин
    ҷадвал ҳамаи истинодҳои берунӣ ба slug-и кӯҳна 404 мегирифтанд ва арзиши
    SEO-и ҷамъшуда гум мешуд.

    Маҳдудияти ``Lower(slug) + company`` кафолат медиҳад, ки як slug дар доираи
    як tenant ду ҳадафи гуногун надошта бошад. Ҳангоми ҳалли роҳ профили ЗИНДА
    ҳамеша авлавият дорад — сабти таърих танҳо вақте кор мекунад, ки ягон
    профили ҷорӣ ин slug-ро надошта бошад.
    """

    profile = models.ForeignKey(
        UnitPublicProfile, on_delete=models.CASCADE, related_name="slug_history"
    )
    slug = models.SlugField(max_length=120)

    class Meta:
        db_table = "properties_unit_public_slug_history"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                Lower("slug"),
                "company",
                name="uq_unit_public_slug_history_ci",
            )
        ]
        indexes = [models.Index(fields=["company", "profile"])]

    def __str__(self) -> str:
        return f"unit-public-slug:{self.slug}@{self.company_id}"


# Медиа/ҳуҷҷатҳои Лоиҳа ва Бино дар модули алоҳида таъриф шудаанд; импорт дар
# охир аст, то Django онҳоро ҳангоми боркунии app бақайд гирад (вобастагии
# даврӣ нест: attachment_models танҳо аз ин модул Building-ро мегирад).
from .attachment_models import *  # noqa: E402,F403
