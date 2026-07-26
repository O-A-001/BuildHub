"""Project and ConstructionStage — top of the property hierarchy.

Company -> Project -> Building -> Block -> Entrance -> Floor -> Unit.
Money is Decimal (currency-aware); ``row_version`` gives optimistic locking;
``archived_at`` is the business archive (distinct from soft-delete).
"""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.common.domain import InventoryModel
from apps.common.models import TenantOwnedModel, VersionedModel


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
