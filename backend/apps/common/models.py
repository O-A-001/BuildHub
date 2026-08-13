"""
Abstract base models and tenant-aware managers.

Composition:
- ``UUIDModel``        — UUID primary key (public-safe, non-enumerable).
- ``TimeStampedModel`` — created_at / updated_at.
- ``SoftDeleteModel``  — deleted_at / deleted_by; default manager hides deleted.
- ``VersionedModel``   — row_version for optimistic concurrency.
- ``TenantOwnedModel`` — company FK + tenant-aware manager; company is immutable.

Tenant isolation rule (04-architecture/data-isolation.md): tenant-owned app code
MUST scope explicitly via ``Model.objects.for_company(company)`` (or the view
mixin). The default manager is NOT globally auto-filtered by company because
admin/migrations/maintenance jobs legitimately need cross-company access — but
API/service code must always scope. Enforced by ``TenantScopedViewSetMixin`` and
review/tests.
"""

from __future__ import annotations

import uuid
from typing import TYPE_CHECKING, Any, ClassVar, Self

from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import models
from django.utils import timezone


class UUIDModel(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    class Meta:
        abstract = True


class TimeStampedModel(models.Model):
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


# --- Managers ---------------------------------------------------------------
class SoftDeleteQuerySet(models.QuerySet):
    def alive(self) -> Self:
        return self.filter(deleted_at__isnull=True)

    def dead(self) -> Self:
        return self.filter(deleted_at__isnull=False)


class TenantQuerySet(SoftDeleteQuerySet):
    def for_company(self, company) -> Self:
        return self.filter(company=company)

    def for_company_id(self, company_id) -> Self:
        return self.filter(company_id=company_id)

    def active(self) -> Self:
        return self.alive()

    def visible(self) -> Self:
        return self.alive()

    def owned_by_context(self, ctx) -> Self:
        if ctx is None or ctx.company_id is None:
            return self.none()
        return self.for_company_id(ctx.company_id).alive()


# ``Manager.from_queryset(...)`` синфро дар runtime месозад — mypy синфи
# асосии динамикиро дастгирӣ намекунад (маҳдудияти маълуми худи mypy, на
# хатои код). Барои type checker ҳамон қарордод ошкоро эълон мешавад: маҳз
# ҳамон методҳое, ки ``from_queryset`` аз queryset ба manager мекӯчонад.
if TYPE_CHECKING:

    class _SoftDeleteManagerBase(models.Manager[Any]):
        def get_queryset(self) -> SoftDeleteQuerySet: ...
        def alive(self) -> SoftDeleteQuerySet: ...
        def dead(self) -> SoftDeleteQuerySet: ...

else:
    _SoftDeleteManagerBase = models.Manager.from_queryset(SoftDeleteQuerySet)


class AliveManager(_SoftDeleteManagerBase):
    """Default manager that hides soft-deleted rows."""

    def get_queryset(self) -> SoftDeleteQuerySet:
        return super().get_queryset().filter(deleted_at__isnull=True)


class AllObjectsManager(_SoftDeleteManagerBase):
    """Includes soft-deleted rows (internal/recovery/admin only)."""


# Manager-ҳои tenant аз manager-ҳои soft-delete мерос мегиранд (``cls`` дар
# ``from_queryset`` синфи асосӣ мешавад), бинобар ин ``TenantManager`` воқеан
# зернавъи ``AliveManager`` аст — ҳам дар runtime ва ҳам барои type checker.
if TYPE_CHECKING:

    class _TenantAliveManagerBase(AliveManager):
        def get_queryset(self) -> TenantQuerySet: ...
        def alive(self) -> TenantQuerySet: ...
        def dead(self) -> TenantQuerySet: ...
        def for_company(self, company: Any) -> TenantQuerySet: ...
        def for_company_id(self, company_id: Any) -> TenantQuerySet: ...
        def active(self) -> TenantQuerySet: ...
        def visible(self) -> TenantQuerySet: ...
        def owned_by_context(self, ctx: Any) -> TenantQuerySet: ...

    class _TenantAllObjectsManagerBase(AllObjectsManager):
        def get_queryset(self) -> TenantQuerySet: ...
        def alive(self) -> TenantQuerySet: ...
        def dead(self) -> TenantQuerySet: ...
        def for_company(self, company: Any) -> TenantQuerySet: ...
        def for_company_id(self, company_id: Any) -> TenantQuerySet: ...
        def active(self) -> TenantQuerySet: ...
        def visible(self) -> TenantQuerySet: ...
        def owned_by_context(self, ctx: Any) -> TenantQuerySet: ...

else:
    _TenantAliveManagerBase = AliveManager.from_queryset(TenantQuerySet)
    _TenantAllObjectsManagerBase = AllObjectsManager.from_queryset(TenantQuerySet)


class TenantManager(_TenantAliveManagerBase):
    """Default manager for tenant-owned models; hides soft-deleted rows.

    ``get_queryset`` аз ``AliveManager`` мерос мегирад — филтри
    ``deleted_at__isnull=True`` маҳз дар як ҷо боқӣ мемонад.
    """


class TenantAllObjectsManager(_TenantAllObjectsManagerBase):
    """Tenant-aware manager that includes soft-deleted rows."""


# --- Abstract models --------------------------------------------------------
class SoftDeleteModel(models.Model):
    deleted_at = models.DateTimeField(null=True, blank=True, db_index=True)
    deleted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )

    objects: ClassVar[AliveManager] = AliveManager()
    all_objects: ClassVar[AllObjectsManager] = AllObjectsManager()

    class Meta:
        abstract = True

    @property
    def is_deleted(self) -> bool:
        return self.deleted_at is not None

    def soft_delete(self, *, by=None, save: bool = True) -> None:
        if self.deleted_at is not None:
            return
        self.deleted_at = timezone.now()
        self.deleted_by = by
        if save:
            self.save(update_fields=["deleted_at", "deleted_by", "updated_at"])

    def restore(self, *, save: bool = True) -> None:
        self.deleted_at = None
        self.deleted_by = None
        if save:
            self.save(update_fields=["deleted_at", "deleted_by", "updated_at"])

    def hard_delete(self) -> None:
        """Explicit physical delete — internal use only, never from API code."""
        super().delete()


class VersionedModel(models.Model):
    row_version = models.PositiveIntegerField(default=1)

    class Meta:
        abstract = True

    def bump_version(self) -> None:
        self.row_version = (self.row_version or 0) + 1


class TenantOwnedModel(UUIDModel, TimeStampedModel, SoftDeleteModel):
    """Base for every entity that belongs to a Company (tenant)."""

    company = models.ForeignKey(
        "companies.Company",
        on_delete=models.CASCADE,
        related_name="%(app_label)s_%(class)s_set",
        db_index=True,
    )

    objects: ClassVar[TenantManager] = TenantManager()
    all_objects: ClassVar[TenantAllObjectsManager] = TenantAllObjectsManager()

    #: ``company_id``-и аз база хондашуда — барои санҷиши тағйирнопазирии
    #: tenant ҳангоми ``save()``. Майдони база НЕСТ, танҳо ҳолати объект.
    _loaded_company_id: uuid.UUID | None = None

    class Meta:
        abstract = True

    @classmethod
    def from_db(cls, db, field_names, values):
        instance = super().from_db(db, field_names, values)
        instance._loaded_company_id = getattr(instance, "company_id", None)
        return instance

    def save(self, *args, **kwargs) -> None:
        loaded = self._loaded_company_id
        if not self._state.adding and loaded is not None and self.company_id != loaded:
            raise DjangoValidationError({"company": "company is immutable after creation"})
        super().save(*args, **kwargs)
        self._loaded_company_id = self.company_id


class IdempotencyRecord(UUIDModel, TimeStampedModel):
    """Stores the outcome of an idempotent write so retries are safe."""

    class Status(models.TextChoices):
        IN_PROGRESS = "in_progress", "In progress"
        COMPLETED = "completed", "Completed"

    company = models.ForeignKey(
        "companies.Company", null=True, blank=True, on_delete=models.CASCADE, related_name="+"
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    key = models.CharField(max_length=255)
    scope = models.CharField(max_length=100)
    method = models.CharField(max_length=10)
    request_hash = models.CharField(max_length=64)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.IN_PROGRESS)
    response_code = models.PositiveSmallIntegerField(null=True, blank=True)
    response_body = models.JSONField(null=True, blank=True)
    locked_at = models.DateTimeField(default=timezone.now)
    completed_at = models.DateTimeField(null=True, blank=True)
    expires_at = models.DateTimeField(db_index=True)

    class Meta:
        db_table = "common_idempotency_record"
        constraints = [
            models.UniqueConstraint(
                fields=["company", "scope", "key"], name="uq_idempotency_company_scope_key"
            ),
            # *** ЧАРО МАҲДУДИЯТИ ДУЮМ ***
            # Дар SQL ``NULL != NULL``, бинобар ин маҳдудияти болоӣ барои
            # сатрҳои БЕ ширкат умуман кор НАМЕКУНАД: ду дархост бо ҳамон
            # ``Idempotency-Key`` ду сатри ҷудо месохтанд ва ``idempotent``
            # ҳеҷ гоҳ ба шохаи «такрор» намеафтод. Ин маҳз ҳолати сарҳадҳои
            # БЕ auth аст — ``signup``, ``invitation_accept``, ``otp_request``:
            # яъне ҳамон ҷойҳое, ки такрори дархост қиматтарин аст (дубора
            # сохтани tenant). Индекси ҷузъӣ ҳамон калидро барои ``company IS
            # NULL`` ягона мекунад.
            models.UniqueConstraint(
                fields=["scope", "key"],
                condition=models.Q(company__isnull=True),
                name="uq_idempotency_global_scope_key",
            ),
        ]
        indexes = [models.Index(fields=["expires_at"])]

    def __str__(self) -> str:
        return f"{self.scope}:{self.key}:{self.status}"
