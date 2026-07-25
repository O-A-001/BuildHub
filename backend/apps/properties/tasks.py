"""Celery tasks for the properties app (async unit import)."""

from __future__ import annotations

import logging

from celery import shared_task

log = logging.getLogger("buildhub.tasks")


@shared_task(name="apps.properties.tasks.import_units_from_job", queue="files")
def import_units_from_job(job_id: str, actor_id: str | None = None) -> int:
    """Create units from a validated ImportJob. Returns the number created."""
    from django.contrib.auth import get_user_model

    from . import import_units
    from .models import ImportJob

    job = ImportJob.objects.filter(id=job_id).first()
    if job is None or job.status != ImportJob.Status.VALIDATED:
        return 0

    actor = None
    if actor_id:
        actor = get_user_model().objects.filter(id=actor_id).first()

    job.status = ImportJob.Status.IMPORTING
    job.save(update_fields=["status", "updated_at"])
    try:
        created = import_units.create_from_job(job, actor=actor)
    except Exception:  # pragma: no cover - defensive
        log.exception("import_units_failed", extra={"job_id": str(job_id)})
        job.status = ImportJob.Status.FAILED
        job.save(update_fields=["status", "updated_at"])
        raise
    return created
