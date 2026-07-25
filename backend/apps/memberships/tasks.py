"""Maintenance tasks for memberships."""

from __future__ import annotations

from celery import shared_task
from django.utils import timezone


@shared_task(name="apps.memberships.tasks.cleanup_expired_invitations", queue="maintenance")
def cleanup_expired_invitations() -> int:
    """Mark long-expired, unaccepted invitations as revoked. Returns count."""
    from .models import Invitation

    stale = Invitation.objects.filter(
        accepted_at__isnull=True, revoked_at__isnull=True, expires_at__lt=timezone.now()
    )
    return stale.update(revoked_at=timezone.now())
