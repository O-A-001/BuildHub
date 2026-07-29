"""Celery task-ҳои банди объект.

Ягона кори даврӣ — бастани бандҳои мӯҳлаташон гузашта. Он дар навбати
``maintenance`` иҷро мешавад ва дар ``CELERY_BEAT_SCHEDULE`` ҳар 5 дақиқа
ба нақша гирифта шудааст (``config/settings/base.py``).
"""

from __future__ import annotations

import logging

from celery import shared_task

log = logging.getLogger("buildhub.tasks")


@shared_task(name="apps.reservations.tasks.expire_reservations", queue="maintenance")
def expire_reservations(batch_size: int | None = None) -> dict[str, int]:
    """Бандҳои мӯҳлатгузаштаро мебандад ва объектҳояшонро озод мекунад.

    Task ба таври пурра идемпотент аст: тамоми қарор дар қабати service дар
    дохили қулфи сатр қабул мешавад, бинобар ин такрори иҷро (retry-и Celery,
    ду worker, ё ду beat-и тасодуфан фаъол) як бандро ду бор коркард намекунад
    ва натиҷа танҳо «0 коркардшуда» мешавад.
    """
    from django.conf import settings

    from . import services

    size = int(batch_size or settings.RESERVATION_EXPIRY_BATCH_SIZE)
    result = services.expire_reservations(batch_size=size)
    if result["expired"]:
        log.info("reservations_expired", extra={"event": "reservations_expired", **result})
    return result
