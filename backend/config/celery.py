"""Celery application for BuildHub."""

from __future__ import annotations

import os

from celery import Celery

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.local")

app = Celery("buildhub")
# Ҷадвали корҳои даврӣ (``beat_schedule``) низ маҳз аз ҳамин ҷо — аз
# ``CELERY_BEAT_SCHEDULE``-и settings — меояд. Пештар ин ҷо нусхаи дуюми
# ҷадвал бо даст навишта мешуд ва он нусхаи settings-ро пахш мекард: task-и
# нав ба settings илова мешуду beat онро ҳеҷ гоҳ намедид.
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()


@app.task(name="apps.common.tasks.health_check_task")
def health_check_task() -> str:
    """Trivial task used to verify worker connectivity."""
    return "ok"
