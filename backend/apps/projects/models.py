"""Project and ConstructionStage — top of the property hierarchy.

Company -> Project -> Building -> Block -> Entrance -> Floor -> Unit.
Money is Decimal (currency-aware); ``row_version`` gives optimistic locking;
``archived_at`` is the business archive (distinct from soft-delete).
"""

from __future__ import annotations

import uuid

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models.functions import Lower

from apps.common.domain import InventoryModel
from apps.common.models import TenantOwnedModel, TimeStampedModel, UUIDModel, VersionedModel


class Project(InventoryModel):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PLANNED = "planned", "Planned"
        ACTIVE = "active", "Active"
        PAUSED = "paused", "Paused"
        COMPLETED = "completed", "Completed"
        ARCHIVED = "archived", "Archived"
        CANCELLED = "cancelled", "Cancelled"

    class Type(models.TextChoices):
        RESIDENTIAL = "residential", "Residential"
        COMMERCIAL = "commercial", "Commercial"
        MIXED_USE = "mixed_use", "Mixed use"
        INDUSTRIAL = "industrial", "Industrial"
        RENOVATION = "renovation", "Renovation"
        OTHER = "other", "Other"

    name = models.CharField(max_length=255)
    code = models.CharField(max_length=32)
    slug = models.SlugField(max_length=80, blank=True, default="")
    description = models.TextField(blank=True, default="")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)
    project_type = models.CharField(max_length=20, choices=Type.choices, default=Type.RESIDENTIAL)

    country = models.CharField(max_length=64, blank=True, default="")
    region = models.CharField(max_length=128, blank=True, default="")
    city = models.CharField(max_length=128, blank=True, default="")
    district = models.CharField(max_length=128, blank=True, default="")
    address = models.CharField(max_length=512, blank=True, default="")
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)

    planned_start_date = models.DateField(null=True, blank=True)
    actual_start_date = models.DateField(null=True, blank=True)
    planned_completion_date = models.DateField(null=True, blank=True)
    actual_completion_date = models.DateField(null=True, blank=True)

    total_land_area = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    total_building_area = models.DecimalField(
        max_digits=14, decimal_places=2, null=True, blank=True
    )

    currency = models.CharField(max_length=3, default="TJS")
    default_price_per_m2 = models.DecimalField(
        max_digits=14, decimal_places=2, null=True, blank=True
    )
    cover_image = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "projects_project"
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_project_company_code",
            )
        ]
        indexes = [
            models.Index(fields=["company", "status"]),
            models.Index(fields=["company", "city"]),
            models.Index(fields=["company", "project_type"]),
            # Синхронизатсияи инкременталии ``/api/ext/v1/``: ``?updated_since=``
            # (баробарӣ аз рӯи company, диапазон аз рӯи updated_at) + тартиби
            # курсорӣ ``(-updated_at, -id)``. Бе он ҳар кашиши мизоҷ seq-scan аст.
            models.Index(fields=["company", "updated_at"], name="idx_proj_company_updated"),
        ]

    def __str__(self) -> str:
        return f"{self.name} [{self.code}]"


class ConstructionStage(TenantOwnedModel, VersionedModel):
    class Status(models.TextChoices):
        PLANNED = "planned", "Planned"
        IN_PROGRESS = "in_progress", "In progress"
        COMPLETED = "completed", "Completed"
        DELAYED = "delayed", "Delayed"
        CANCELLED = "cancelled", "Cancelled"

    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name="stages")
    name = models.CharField(max_length=255)
    code = models.CharField(max_length=32, blank=True, default="")
    description = models.TextField(blank=True, default="")
    sequence = models.PositiveIntegerField(default=1)
    planned_start_date = models.DateField(null=True, blank=True)
    planned_end_date = models.DateField(null=True, blank=True)
    actual_start_date = models.DateField(null=True, blank=True)
    actual_end_date = models.DateField(null=True, blank=True)
    progress_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PLANNED)
    responsible_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "projects_construction_stage"
        ordering = ["project", "sequence"]
        constraints = [
            models.UniqueConstraint(
                fields=["project", "sequence"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_stage_project_sequence",
            ),
            models.CheckConstraint(
                condition=models.Q(progress_percent__gte=0) & models.Q(progress_percent__lte=100),
                name="ck_stage_progress_range",
            ),
        ]
        indexes = [models.Index(fields=["company", "status"])]

    def __str__(self) -> str:
        return f"{self.project_id}:{self.sequence}:{self.name}"


class ProjectPublicProfile(TenantOwnedModel, VersionedModel):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PUBLISHED = "published", "Published"

    project = models.OneToOneField(Project, on_delete=models.CASCADE, related_name="public_profile")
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
    starting_price_override = models.DecimalField(
        max_digits=16, decimal_places=2, null=True, blank=True
    )
    show_starting_price = models.BooleanField(default=True)
    show_available_units = models.BooleanField(default=True)
    show_progress = models.BooleanField(default=True)
    show_completion_date = models.BooleanField(default=True)
    show_location = models.BooleanField(default=True)
    show_buildings = models.BooleanField(default=True)
    show_documents = models.BooleanField(default=True)
    show_amenities = models.BooleanField(default=True)
    published_snapshot = models.JSONField(null=True, blank=True)
    published_at = models.DateTimeField(null=True, blank=True)
    published_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "projects_public_profile"
        constraints = [
            models.UniqueConstraint(
                Lower("public_slug"), "company", name="uq_project_public_slug_company_ci"
            )
        ]
        indexes = [
            models.Index(fields=["company", "publication_status", "display_order"]),
            models.Index(fields=["company", "is_featured", "publication_status"]),
        ]

    def __str__(self) -> str:
        # Ҳамон сабаби ``BuildingPublicProfile.__str__``: ``self.project.name``
        # дархости иловагӣ дар ҳар ``str()`` мехост.
        return f"public:{self.public_slug} [{self.publication_status}]"


class ProjectPublicTranslation(UUIDModel, TimeStampedModel):
    profile = models.ForeignKey(
        ProjectPublicProfile, on_delete=models.CASCADE, related_name="translations"
    )
    locale = models.CharField(max_length=5)
    title = models.CharField(max_length=255)
    short_description = models.CharField(max_length=500, blank=True, default="")
    full_description = models.TextField(blank=True, default="")
    location_label = models.CharField(max_length=255, blank=True, default="")
    status_label = models.CharField(max_length=120, blank=True, default="")
    hero_eyebrow = models.CharField(max_length=120, blank=True, default="")
    cta_label = models.CharField(max_length=120, blank=True, default="")
    seo_title = models.CharField(max_length=70, blank=True, default="")
    seo_description = models.CharField(max_length=180, blank=True, default="")
    image_alt = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "projects_public_translation"
        constraints = [
            models.UniqueConstraint(fields=["profile", "locale"], name="uq_project_public_locale")
        ]


class ProjectPublicGalleryItem(TenantOwnedModel):
    profile = models.ForeignKey(
        ProjectPublicProfile, on_delete=models.CASCADE, related_name="gallery"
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
        db_table = "projects_public_gallery"
        ordering = ["sort_order", "created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["profile", "file"], name="uq_project_public_gallery_file"
            )
        ]


class ProjectAmenity(TenantOwnedModel):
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
    )
    profile = models.ForeignKey(
        ProjectPublicProfile, on_delete=models.CASCADE, related_name="amenities"
    )
    key = models.SlugField(max_length=50)
    icon = models.CharField(max_length=20, choices=ICONS)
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
        db_table = "projects_public_amenity"
        ordering = ["sort_order", "created_at"]
        constraints = [
            models.UniqueConstraint(fields=["profile", "key"], name="uq_project_public_amenity_key")
        ]


class ProjectPublicDocument(TenantOwnedModel):
    TYPES = (
        ("brochure", "Brochure"),
        ("floor_plan", "Floor plan"),
        ("presentation", "Presentation"),
        ("permit_summary", "Permit summary"),
        ("price_list", "Price list"),
        ("other", "Other"),
    )
    profile = models.ForeignKey(
        ProjectPublicProfile, on_delete=models.CASCADE, related_name="public_documents"
    )
    file = models.ForeignKey("files.FileObject", on_delete=models.PROTECT, related_name="+")
    document_type = models.CharField(max_length=30, choices=TYPES, default="other")
    locale = models.CharField(max_length=5, blank=True, default="")
    title_tg = models.CharField(max_length=255)
    title_ru = models.CharField(max_length=255, blank=True, default="")
    title_en = models.CharField(max_length=255, blank=True, default="")
    sort_order = models.PositiveIntegerField(default=0)
    is_public = models.BooleanField(default=False)
    published_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "projects_public_document"
        ordering = ["sort_order", "created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["profile", "file"], name="uq_project_public_document_file"
            )
        ]

    def __str__(self) -> str:
        return f"{self.title_tg} [{self.document_type}]"
