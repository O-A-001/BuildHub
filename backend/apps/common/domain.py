"""Shared abstract base for tenant-owned, versioned, archivable domain entities.

Composes the Phase-1 foundation (``TenantOwnedModel`` + ``VersionedModel``) and
adds ``created_by`` / ``updated_by`` audit-actor columns and an ``archived_at``
business-archive marker (distinct from soft-delete's ``deleted_at``):

- ``deleted_at`` (SoftDeleteModel) — technical removal; hidden from ``.objects``.
- ``archived_at`` — business archive; row stays queryable, filtered from default
  lists unless explicitly included. Status enums per model carry the ``archived``
  state; archive/restore transitions live in each domain's service layer.

Abstract -> no migration of its own.
"""

from __future__ import annotations

from django.conf import settings
from django.db import models

from .models import TenantOwnedModel, VersionedModel


class InventoryModel(TenantOwnedModel, VersionedModel):
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    archived_at = models.DateTimeField(null=True, blank=True, db_index=True)

    class Meta:
        abstract = True

    @property
    def is_archived(self) -> bool:
        return self.archived_at is not None
