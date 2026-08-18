"""Task-ҳои Celery-и содироти CRM: иҷрои job ва тозакунии мӯҳлатгузаштаҳо.

Ду task дар ин модул зиндагӣ мекунад:

* ``run_export_job`` — иҷрои як job-и содирот (навбати ``files``); онро view
  ҳангоми ``POST /crm/exports/`` ба навбат мегузорад;
* ``cleanup_expired_exports`` — job-ҳои аз ``expires_at`` гузаштаро ``expired``
  мекунад ва файли натиҷаро нест мекунад (навбати ``maintenance``; ба
  ``CELERY_BEAT_SCHEDULE`` бояд васл шавад — қадами orchestrator).

**Retry-safe.** ``run_export`` бо қулфи атомии ``pending -> processing`` оғоз
мешавад, бинобар ин расонидани такрории task (retry, ду worker) файли дуюм
намесозад. Хатои ГУЗАРОи база (``RETRYABLE_ERRORS``) job-ро ба ``pending``
бармегардонад ва retry-и худкорро мегузорад; ҳар хатои дигар job-ро бо ёддошти
устувор FAILED мекунад — чунин хато бо retry ислоҳ намешавад.

**Идемпотентии тозакунӣ.** Калид ҳолати худи база аст: баъди коркард job
``expired`` ва файл ``deleted`` мешавад, бинобар ин иҷрои дуюм ҳамон сатрро
дигар намебинад. ``select_for_update(skip_locked=True)`` сатрҳои қулфшударо
мегузарад; шарти интихоб дар дохили қулф ДУБОРА санҷида мешавад — ҳамон услуби
``apps/crm/tasks.py``.
"""

from __future__ import annotations

import logging
from datetime import datetime
from typing import Any

from celery import shared_task
from django.db import transaction

#: Хатоҳои гузаро ва ёридиҳандаи вақт аз модули task-ҳои асосии CRM — як
#: манбаъ, то рӯйхат дар ду ҷо аз ҳам намонад.
from .tasks import RETRYABLE_ERRORS, resolve_moment

log = logging.getLogger("buildhub.crm")

#: Slug-и entity барои журнали audit (ҳамон қиймати ``services_exports``).
ENTITY = "crm_export"


@shared_task(
    bind=True,
    name="apps.crm.tasks_exports.run_export_job",
    queue="files",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def run_export_job(self, job_id: str) -> dict[str, Any]:
    """Job-и содиротро иҷро мекунад — ядро дар ``services_exports.run_export``.

    Хатои гузарои база қулфи иҷроро озод мекунад (``processing -> pending``)
    ва ба autoretry дода мешавад — иҷрои навбатӣ job-ро аз нав мегирад ва
    файли дуюм намесозад (файл танҳо дар transaction-и хотимавӣ пайдо
    мешавад). Ҳар хатои ғайричашмдошти дигар job-ро FAILED мекунад — ба клиент
    танҳо ёддошти УСТУВОР меравад, на ``str(exc)``.
    """
    from . import services_exports

    try:
        return services_exports.run_export(job_id)
    except RETRYABLE_ERRORS:
        services_exports.release_claim(job_id)
        raise
    except Exception:
        log.exception(
            "crm_export_failed", extra={"event": "crm_export.failed", "job_id": str(job_id)}
        )
        services_exports.mark_export_failed(job_id, note="internal_error")
        return {"status": "failed", "code": "internal_error"}


@shared_task(
    bind=True,
    name="apps.crm.tasks_exports.cleanup_expired_exports",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def cleanup_expired_exports(
    self, *, now: datetime | str | None = None, batch_size: int = 100
) -> dict[str, int]:
    """Job-ҳои мӯҳлаташон гузаштаро ``expired`` мекунад ва файлашонро нест.

    Номзад — job бо ``expires_at < now`` дар ҳолати ``completed`` (файл нест
    мешавад), ``pending`` ё ``failed`` (файл надоранд). ``processing`` даст
    намехӯрад: worker шояд ҳоло кор мекунад ва натиҷаи худро худаш сабт
    мекунад.

    Ҳар сатр — transaction-и ҷудогона: як сатри мушкил тамоми батчро барбод
    намедиҳад. Ҳазфи файл тавассути ``files.services.delete_file`` меравад
    (soft + task-и мавҷудаи нестсозии объекти storage) — системаи дуюм нест.
    """
    from apps.audit import services as audit
    from apps.files import services as file_services
    from apps.files.models import FileObject

    from .export_models import CRMExportJob

    moment = resolve_moment(now)
    size = int(batch_size or 100)
    criteria: dict[str, Any] = {
        "status__in": (
            CRMExportJob.Status.COMPLETED,
            CRMExportJob.Status.PENDING,
            CRMExportJob.Status.FAILED,
        ),
        "expires_at__isnull": False,
        "expires_at__lt": moment,
    }

    candidate_ids = list(
        CRMExportJob.objects.filter(**criteria)
        .order_by("expires_at")
        .values_list("pk", flat=True)[:size]
    )

    expired = 0
    skipped = 0
    failed = 0
    for row_id in candidate_ids:
        try:
            with transaction.atomic():
                locked = (
                    CRMExportJob.objects.select_for_update(skip_locked=True, of=("self",))
                    .filter(pk=row_id, **criteria)
                    .first()
                )
                if locked is None:
                    # Байни сканкунӣ ва қулф ҳолат тағйир ёфт ё worker-и дигар
                    # сатрро гирифт — коркард лозим нест.
                    skipped += 1
                    continue
                file_object = None
                if locked.result_file_id is not None:
                    file_object = (
                        FileObject.all_objects.select_for_update()
                        .filter(pk=locked.result_file_id)
                        .first()
                    )
                locked.status = CRMExportJob.Status.EXPIRED
                locked.save(update_fields=["status", "updated_at"])
                if file_object is not None and file_object.deleted_at is None:
                    # ``force=True``: ҳамон қарордоди ``expired`` —
                    # ``CRMExportJob.result_file`` (``PROTECT``) қасдан
                    # ба файли рафта ишора карда мемонад.
                    file_services.delete_file(file_object, force=True)
                audit.record(
                    f"{ENTITY}.expired",
                    company=locked.company,
                    actor=None,
                    entity_type=ENTITY,
                    entity_id=locked.pk,
                    new_values={
                        "target": locked.target,
                        "expires_at": locked.expires_at.isoformat() if locked.expires_at else None,
                        "file_id": str(locked.result_file_id) if locked.result_file_id else None,
                    },
                    reason="Мӯҳлати файли содирот гузашт",
                    severity="notice",
                    source="system",
                )
            expired += 1
        except Exception:  # як сатри мушкил тамоми батчро набандад
            failed += 1
            log.warning(
                "crm_export_cleanup_failed",
                extra={"event": "crm_export.cleanup", "row_id": str(row_id)},
                exc_info=True,
            )

    result = {
        "scanned": len(candidate_ids),
        "expired": expired,
        "skipped": skipped,
        "failed": failed,
    }
    if expired or failed:
        log.info("crm_export_cleanup", extra={"event": "crm_export.cleanup", **result})
    return result
