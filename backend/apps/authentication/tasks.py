"""Maintenance tasks for authentication."""

from __future__ import annotations

from datetime import timedelta

from celery import shared_task
from django.db.models import Q
from django.utils import timezone


@shared_task(name="apps.authentication.tasks.cleanup_expired_otp", queue="maintenance")
def cleanup_expired_otp() -> int:
    """Remove day-old OTP challenges that are expired or already consumed."""
    from .models import OTPChallenge

    cutoff = timezone.now() - timedelta(days=1)
    deleted, _ = OTPChallenge.objects.filter(
        Q(created_at__lt=cutoff) & (Q(expires_at__lt=timezone.now()) | Q(consumed_at__isnull=False))
    ).delete()
    return deleted
