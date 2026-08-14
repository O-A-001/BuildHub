"""Celery tasks for the properties app (async unit import)."""

from __future__ import annotations

import logging

from celery import shared_task

log = logging.getLogger("buildhub.tasks")


@shared_task(name="apps.properties.tasks.import_units_from_job", queue="files")
def import_units_from_job(job_id: str, actor_id: str | None = None) -> int:
    """Create units from a validated ImportJob. Returns the number created."""
    from django.contrib.auth import get_user_model
    from django.db import transaction

    from . import import_units
    from .models import ImportJob

    # Atomic claim: lock the row and flip VALIDATED -> IMPORTING in one
    # transaction so a double-confirm (two enqueued tasks) can never both run
    # and duplicate units — the loser sees IMPORTING and bails out.
    with transaction.atomic():
        job = ImportJob.objects.select_for_update().filter(id=job_id).first()
        if job is None or job.status != ImportJob.Status.VALIDATED:
            return 0
        job.status = ImportJob.Status.IMPORTING
        job.save(update_fields=["status", "updated_at"])

    actor = None
    if actor_id:
        actor = get_user_model().objects.filter(id=actor_id).first()
    try:
        created = import_units.create_from_job(job, actor=actor)
    except Exception:  # pragma: no cover - defensive
        log.exception("import_units_failed", extra={"job_id": str(job_id)})
        job.status = ImportJob.Status.FAILED
        job.save(update_fields=["status", "updated_at"])
        raise

    _on_import_completed(job, actor, created)
    return created


def _on_import_completed(job, actor, created: int) -> None:
    """Broadcast a live inventory event and notify the uploader.

    Ҳамон рӯйдод ба webhook-и берунӣ низ меравад — пас аз commit, то шарик
    воридоти ним-роҳ бекоршударо нагирад (ниг. ``publish_inventory_event``).
    """
    from apps.integrations.hooks import publish_inventory_event

    from . import events

    payload = {"job_id": str(job.id), "created": created, "building_id": str(job.building_id)}
    events.broadcast_inventory(job.company_id, events.UNIT_IMPORT_COMPLETED, payload)
    publish_inventory_event(job.company_id, events.UNIT_IMPORT_COMPLETED, payload)
    if actor is not None:
        try:
            from apps.notifications import services as notifications

            notifications.notify(
                company=job.company,
                recipient=actor,
                type="unit_import.completed",
                title="Воридоти объектҳо анҷом ёфт",
                body=f"{created} объект ворид карда шуд.",
                data={"job_id": str(job.id), "created": created},
            )
        except Exception:  # pragma: no cover - notification is best effort
            log.debug("import_notify_failed", extra={"job_id": str(job.id)})
