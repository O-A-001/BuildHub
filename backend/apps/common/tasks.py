"""Maintenance Celery tasks for the common app."""

from __future__ import annotations

import logging

from celery import shared_task
from django.utils import timezone

log = logging.getLogger("buildhub.tasks")


@shared_task(name="apps.common.tasks.cleanup_idempotency_records", queue="maintenance")
def cleanup_idempotency_records() -> int:
    """Delete expired idempotency records. Returns the number removed."""
    from .models import IdempotencyRecord

    deleted, _ = IdempotencyRecord.objects.filter(expires_at__lt=timezone.now()).delete()
    if deleted:
        log.info(
            "cleanup_idempotency", extra={"event": "cleanup_idempotency", "duration_ms": deleted}
        )
    return deleted
