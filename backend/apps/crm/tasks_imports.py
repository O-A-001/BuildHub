"""Task-ҳои Celery-и воридоти CRM — ФАЙЛИ НАВ, ҷудо аз ``tasks.py``-и мавҷуда.

Ду task дар ин модул зиндагӣ мекунад:

* ``process_crm_import`` — коркарди сатрҳои job-и тасдиқшуда (навбати
  ``files``, ҳамон навбати воридоти Phase 2);
* ``expire_stale_import_jobs`` — job-ҳои то confirm нарасидаи кӯҳнаро
  ``expired`` мекунад (навбати ``maintenance``, дар ``CELERY_BEAT_SCHEDULE``).

**Идемпотентӣ.** Ҳарду task ба ҲОЛАТИ БАЗА такя мекунанд, на ба ҳисобкунаки
дохилӣ: коркард танҳо job-и ``processing``-ро мегирад ва аз checkpoint-и
``processed_rows`` идома меёбад — retry (ё иҷрои такрории тасодуфӣ) сатрҳои
аллакай коркардшударо ТАКРОР намекунад; экспайр бошад сатри аллакай
``expired``-ро дигар намебинад. Танҳо хатоҳои ГУЗАРОи инфрасохтор retry
мешаванд — хатои маълумот бо retry ислоҳ намешавад.
"""

from __future__ import annotations

import logging
from datetime import datetime

from celery import shared_task
from django.db import OperationalError

log = logging.getLogger("buildhub.crm")

#: Хатоҳои гузаро — ҳамон рӯйхати ``apps/crm/tasks.py``.
RETRYABLE_ERRORS = (OperationalError, ConnectionError, TimeoutError)


@shared_task(
    bind=True,
    name="apps.crm.tasks_imports.process_crm_import",
    queue="files",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def process_crm_import(self, job_id: str, actor_id: str | None = None) -> dict[str, int]:
    """Сатрҳои job-и тасдиқшударо коркард мекунад. Ҳастаи кор дар service аст."""
    from .services_imports import process_import_job

    return process_import_job(job_id, actor_id)


@shared_task(
    bind=True,
    name="apps.crm.tasks_imports.expire_stale_import_jobs",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def expire_stale_import_jobs(
    self, *, now: datetime | str | None = None, batch_size: int = 100
) -> dict[str, int]:
    """Job-ҳои кӯҳнаи то confirm нарасидаро мепӯшад (``expired``).

    ``now`` метавонад сатри ISO-8601 бошад (Celery аргументҳоро JSON мекунад);
    таҳлили он ба ``resolve_moment``-и мавҷудаи ``tasks.py`` супурда мешавад —
    ҳамеша timezone-aware.
    """
    from .services_imports import expire_stale_jobs
    from .tasks import resolve_moment

    moment = resolve_moment(now)
    expired = expire_stale_jobs(now=moment, batch_size=int(batch_size))
    if expired:
        log.info(
            "crm_import_jobs_expired",
            extra={"event": "crm_import.expired", "expired": expired},
        )
    return {"expired": expired}
