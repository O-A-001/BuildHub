"""Append-only audit log (ADR-010).

Rows are immutable: update and delete are blocked at the model level. There is
no update/delete API. Sensitive values are masked before write.
"""

from __future__ import annotations

from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.common.models import TimeStampedModel, UUIDModel


class AuditImmutableError(Exception):
    pass


class AuditEvent(UUIDModel, TimeStampedModel):
    class Severity(models.TextChoices):
        INFO = "info", "Info"
        NOTICE = "notice", "Notice"
        WARNING = "warning", "Warning"
        CRITICAL = "critical", "Critical"

    # company nullable -> platform-level events (super-admin, provisioning).
    company = models.ForeignKey(
        "companies.Company", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    membership = models.ForeignKey(
        "memberships.Membership", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    actor_role = models.CharField(max_length=100, blank=True, default="")  # snapshot

    action = models.CharField(max_length=100, db_index=True)  # e.g. "membership.invite"
    category = models.CharField(max_length=50, blank=True, default="")
    entity_type = models.CharField(max_length=100, blank=True, default="")
    entity_id = models.CharField(max_length=64, blank=True, default="")
    entity_label = models.CharField(max_length=255, blank=True, default="")

    old_values = models.JSONField(null=True, blank=True)
    new_values = models.JSONField(null=True, blank=True)
    reason = models.CharField(max_length=500, blank=True, default="")

    request_id = models.CharField(max_length=64, blank=True, default="", db_index=True)
    correlation_id = models.CharField(max_length=64, blank=True, default="")
    ip = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=400, blank=True, default="")
    source = models.CharField(max_length=50, blank=True, default="api")
    severity = models.CharField(max_length=10, choices=Severity.choices, default=Severity.INFO)
    metadata = models.JSONField(default=dict, blank=True)
    occurred_at = models.DateTimeField(default=timezone.now, db_index=True)

    class Meta:
        db_table = "audit_event"
        ordering = ["-occurred_at"]
        indexes = [
            models.Index(fields=["company", "occurred_at"]),
            models.Index(fields=["company", "action", "occurred_at"]),
            models.Index(fields=["actor", "occurred_at"]),
        ]

    def save(self, *args, **kwargs) -> None:
        if not self._state.adding:
            raise AuditImmutableError("AuditEvent is append-only and cannot be modified.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise AuditImmutableError("AuditEvent is append-only and cannot be deleted.")

    def __str__(self) -> str:
        return f"{self.action} @ {self.occurred_at.isoformat()}"
