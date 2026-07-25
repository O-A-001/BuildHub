"""FileObject — metadata for objects stored in S3/MinIO (or local dev storage).

Binary lives in object storage; only metadata lives here. The object key never
contains the original filename and is always tenant-prefixed
(companies/<company_uuid>/<category>/<uuid>) — 04-architecture/file-storage.md.
"""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.common.models import TenantOwnedModel


class FileObject(TenantOwnedModel):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        UPLOADED = "uploaded", "Uploaded"
        READY = "ready", "Ready"
        QUARANTINED = "quarantined", "Quarantined"
        FAILED = "failed", "Failed"
        DELETED = "deleted", "Deleted"

    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    category = models.CharField(max_length=50, default="general")
    original_filename = models.CharField(max_length=255)
    object_key = models.CharField(max_length=512, unique=True)
    bucket = models.CharField(max_length=100)
    content_type = models.CharField(max_length=120)
    size = models.PositiveBigIntegerField(default=0)
    checksum = models.CharField(max_length=128, blank=True, default="")
    status = models.CharField(max_length=15, choices=Status.choices, default=Status.PENDING)
    is_private = models.BooleanField(default=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "files_file_object"
        indexes = [models.Index(fields=["company", "category", "status"])]

    def __str__(self) -> str:
        return f"{self.original_filename} ({self.status})"
