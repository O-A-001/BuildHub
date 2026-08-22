"""Company (Tenant) and Branch. Company is the tenant root — it has no
``company_id`` of its own; every other tenant-owned model points at it."""

from __future__ import annotations

from typing import ClassVar

from django.db import models

from apps.common.locale import DEFAULT_LOCALE, LOCALES
from apps.common.models import (
    AliveManager,
    AllObjectsManager,
    SoftDeleteModel,
    TenantOwnedModel,
    TimeStampedModel,
    UUIDModel,
)


class Company(UUIDModel, TimeStampedModel, SoftDeleteModel):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        ACTIVE = "active", "Active"
        SUSPENDED = "suspended", "Suspended"
        ARCHIVED = "archived", "Archived"

    name = models.CharField(max_length=255)
    legal_name = models.CharField(max_length=255, blank=True, default="")
    slug = models.SlugField(max_length=63, unique=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.ACTIVE)
    # Зинаи 3-и ``apps.common.locale.resolve_locale``. То ин мавҷ майдон ҳеҷ
    # ``choices`` надошт, вале ``CompanyUpdateSerializer`` онро НАВИШТАШАВАНДА
    # мекунад — яъне соҳиби ширкат метавонист ``default_language="zz"`` нигоҳ
    # дорад. Он гоҳ ҳар хонандаи ин майдон маҷбур мешуд худаш ҳимоя созад, ва
    # маҳз ҳамин шуд: ``public_site.services`` як санҷиши ``in ALLOWED_LOCALES``
    # дорад, ``crm.meta`` қимати бадро ба ``None`` табдил медод. Манбаи ганда
    # ҳимояро дар ҳар даъваткунанда талаб мекунад; беҳтараш онро дар сарҳади
    # НАВИШТ бигирем.
    default_language = models.CharField(
        max_length=2,
        choices=[(code, code) for code in LOCALES],
        default=DEFAULT_LOCALE,
    )
    timezone = models.CharField(max_length=64, default="Asia/Dushanbe")
    base_currency = models.CharField(max_length=3, default="TJS")
    registration_number = models.CharField(max_length=64, blank=True, default="")
    tax_number = models.CharField(max_length=64, blank=True, default="")
    phone = models.CharField(max_length=32, blank=True, default="")
    email = models.EmailField(blank=True, default="")
    website = models.URLField(blank=True, default="")
    logo = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    # Only for genuinely flexible, low-risk values (never for access control).
    settings = models.JSONField(default=dict, blank=True)
    archived_at = models.DateTimeField(null=True, blank=True)

    objects: ClassVar[AliveManager] = AliveManager()
    all_objects: ClassVar[AllObjectsManager] = AllObjectsManager()

    class Meta:
        db_table = "companies_company"
        verbose_name_plural = "companies"

    @property
    def is_active(self) -> bool:
        return self.status == self.Status.ACTIVE

    def __str__(self) -> str:
        return f"{self.name} ({self.slug})"


class Branch(TenantOwnedModel):
    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        INACTIVE = "inactive", "Inactive"

    name = models.CharField(max_length=255)
    code = models.CharField(max_length=32)
    address = models.CharField(max_length=512, blank=True, default="")
    phone = models.CharField(max_length=32, blank=True, default="")
    email = models.EmailField(blank=True, default="")
    timezone = models.CharField(max_length=64, blank=True, default="")
    is_head_office = models.BooleanField(default=False)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.ACTIVE)

    class Meta:
        db_table = "companies_branch"
        verbose_name_plural = "branches"
        ordering = ["code"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_branch_company_code",
            )
        ]

    def __str__(self) -> str:
        return f"{self.name} [{self.code}]"


# Phase 11.3 — ҳолати онбординг дар модули ҷудо мемонад (файл калон нашавад),
# вале ин ҷо ошкоро re-export мешавад: Django моделҳоро танҳо аз ``models``-и
# апп бор мекунад ва бе ин сатр ``CompanyOnboarding`` ба реестр намеафтод.
from .models_onboarding import CompanyOnboarding  # noqa: E402

__all__ = ["Branch", "Company", "CompanyOnboarding"]
