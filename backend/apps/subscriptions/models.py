"""Subscription foundation (no billing/payment gateway in Phase 1).

Provides plan/entitlement/limit primitives so downstream modules can gate
features. Billing is intentionally out of scope (ASSUMPTIONS A-014).
"""

from __future__ import annotations

from django.db import models
from django.utils import timezone

from apps.common.models import TenantOwnedModel, TimeStampedModel, UUIDModel


class Plan(UUIDModel, TimeStampedModel):
    """A named plan template. Entitlements/limits are plain JSON for now."""

    code = models.SlugField(max_length=50, unique=True)
    name = models.CharField(max_length=100)
    description = models.CharField(max_length=255, blank=True, default="")
    entitlements = models.JSONField(default=dict, blank=True)  # {"feature": true}
    limits = models.JSONField(default=dict, blank=True)  # {"users": 50, "projects": 10}
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "subscriptions_plan"

    def __str__(self) -> str:
        return f"{self.name} ({self.code})"


class Subscription(TenantOwnedModel):
    class Status(models.TextChoices):
        TRIAL = "trial", "Trial"
        ACTIVE = "active", "Active"
        PAST_DUE = "past_due", "Past due"
        SUSPENDED = "suspended", "Suspended"
        CANCELLED = "cancelled", "Cancelled"

    plan = models.ForeignKey(
        Plan, null=True, blank=True, on_delete=models.SET_NULL, related_name="subscriptions"
    )
    plan_code = models.SlugField(max_length=50, default="trial")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.TRIAL)
    starts_at = models.DateTimeField(default=timezone.now)
    ends_at = models.DateTimeField(null=True, blank=True)
    trial_ends_at = models.DateTimeField(null=True, blank=True)
    entitlements = models.JSONField(default=dict, blank=True)
    limits = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "subscriptions_subscription"
        constraints = [
            models.UniqueConstraint(
                fields=["company"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_subscription_one_per_company",
            )
        ]

    @property
    def is_active(self) -> bool:
        if self.status not in (self.Status.TRIAL, self.Status.ACTIVE):
            return False
        if self.ends_at and self.ends_at < timezone.now():
            return False
        return True

    def has_feature(self, code: str) -> bool:
        merged = {**(self.plan.entitlements if self.plan else {}), **self.entitlements}
        return bool(merged.get(code, False))

    def limit_for(self, key: str, default=None):
        merged = {**(self.plan.limits if self.plan else {}), **self.limits}
        return merged.get(key, default)

    def __str__(self) -> str:
        return f"{self.company_id}:{self.plan_code}:{self.status}"
