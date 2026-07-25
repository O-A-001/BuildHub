"""In-app notifications, per-user preferences and delivery attempts."""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.common.models import TenantOwnedModel, TimeStampedModel, UUIDModel


class Notification(TenantOwnedModel):
    class Status(models.TextChoices):
        UNREAD = "unread", "Unread"
        READ = "read", "Read"

    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications"
    )
    type = models.CharField(max_length=80, db_index=True)  # event type, e.g. "membership.invited"
    title = models.CharField(max_length=255)
    body = models.TextField(blank=True, default="")
    data = models.JSONField(default=dict, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.UNREAD)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "notifications_notification"
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["company", "recipient", "status"])]

    @property
    def is_read(self) -> bool:
        return self.status == self.Status.READ


class NotificationPreference(UUIDModel, TimeStampedModel):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notification_preferences"
    )
    company = models.ForeignKey("companies.Company", on_delete=models.CASCADE, related_name="+")
    event_type = models.CharField(max_length=80)
    in_app_enabled = models.BooleanField(default=True)
    email_enabled = models.BooleanField(default=True)
    sms_enabled = models.BooleanField(default=False)  # future (Q-003)
    quiet_hours_start = models.TimeField(null=True, blank=True)  # future-safe
    quiet_hours_end = models.TimeField(null=True, blank=True)

    class Meta:
        db_table = "notifications_preference"
        constraints = [
            models.UniqueConstraint(
                fields=["user", "company", "event_type"], name="uq_notification_pref"
            )
        ]


class DeliveryAttempt(UUIDModel, TimeStampedModel):
    class Channel(models.TextChoices):
        IN_APP = "in_app", "In-app"
        EMAIL = "email", "Email"
        SMS = "sms", "SMS"

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        SENT = "sent", "Sent"
        FAILED = "failed", "Failed"

    notification = models.ForeignKey(
        Notification, on_delete=models.CASCADE, related_name="delivery_attempts"
    )
    channel = models.CharField(max_length=10, choices=Channel.choices)
    provider = models.CharField(max_length=50, blank=True, default="")
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    attempt = models.PositiveSmallIntegerField(default=1)
    error_code = models.CharField(max_length=80, blank=True, default="")
    sent_at = models.DateTimeField(null=True, blank=True)
    failed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "notifications_delivery_attempt"
