"""Celery application for BuildHub."""

from __future__ import annotations

import os

from celery import Celery
from celery.schedules import crontab

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.local")

app = Celery("buildhub")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()

# Periodic maintenance tasks (Celery Beat).
app.conf.beat_schedule = {
    "cleanup-expired-otp": {
        "task": "apps.authentication.tasks.cleanup_expired_otp",
        "schedule": crontab(minute="*/15"),
        "options": {"queue": "maintenance"},
    },
    "cleanup-expired-invitations": {
        "task": "apps.memberships.tasks.cleanup_expired_invitations",
        "schedule": crontab(minute="0", hour="*/1"),
        "options": {"queue": "maintenance"},
    },
    "cleanup-idempotency-records": {
        "task": "apps.common.tasks.cleanup_idempotency_records",
        "schedule": crontab(minute="30", hour="*/1"),
        "options": {"queue": "maintenance"},
    },
}


@app.task(name="apps.common.tasks.health_check_task")
def health_check_task() -> str:
    """Trivial task used to verify worker connectivity."""
    return "ok"
