"""Task-ҳои Celery-и риояи қонун.

ҲАМА task-ҳо дар ҲАМИН файл эълон мешаванд: autodiscover-и Celery танҳо
модули ``tasks``-и апп-ро мехонад, бинобар ин ``tasks_export.py``-и ҷудогона
хомӯшона сабт намешуд.

* ``run_data_export_job`` — иҷрои як job-и содирот (навбати ``files``);
* ``cleanup_expired_data_exports`` — job-и мӯҳлатгузаштаро ``expired`` мекунад
  ва архивро нест (навбати ``maintenance``);
* ``process_due_account_deletions`` — дархостҳое, ки давраи интизориашон
  гузашт, иҷро мекунад (навбати ``maintenance``).

**Retry-safe.** Ҳар се аз ҲОЛАТИ БАЗА такя мекунанд, на аз ҳисобкунаки дохилӣ:
``pending -> processing`` бо қулфи атомӣ гирифта мешавад ва иҷрои дуюм сатрро
дар ҳолати дигар мебинад. ``select_for_update(skip_locked=True)`` дар тозакунӣ
сатрҳои қулфшударо мегузарад ва шарти интихоб дар ДОХИЛИ қулф дубора санҷида
мешавад — ҳамон услуби ``apps/crm/tasks_exports.py``.

**Ҳеҷ PII дар журнал.** Танҳо ID, scope ва рақамҳо ба ``log`` мераванд.
"""

from __future__ import annotations

import logging
from datetime import datetime
from typing import Any

from celery import shared_task
from django.db import transaction

#: Хатоҳои гузаро ва ёридиҳандаи вақт аз ``apps.files.tasks`` — як манбаъ, то
#: рӯйхат дар ду ҷо аз ҳам намонад.
from apps.files.tasks import RETRYABLE_ERRORS, resolve_moment

log = logging.getLogger("buildhub.compliance")

EXPORT_ENTITY = "compliance_export"

__all__ = [
    "cleanup_expired_data_exports",
    "process_due_account_deletions",
    "run_data_export_job",
]


@shared_task(
    bind=True,
    name="apps.compliance.tasks.run_data_export_job",
    queue="files",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def run_data_export_job(self, job_id: str) -> dict[str, Any]:
    """Job-и содиротро иҷро мекунад — ядро дар ``services_export.run_export``.

    Навбати ``files``, на ``maintenance``: task архиви даҳҳо мегабайтро месозад
    ва ба анбор менависад — ҳамон сабабе, ки ``purge_deleted_files`` навбати
    ``files``-ро гирифт (як S3-и сустҷавоб набояд OTP ва idempotency-ро дар
    навбат нигоҳ дорад).
    """
    from . import services_export

    try:
        return services_export.run_export(job_id)
    except RETRYABLE_ERRORS:
        services_export.release_claim(job_id)
        raise
    except Exception:
        log.exception(
            "compliance_export_failed",
            extra={"event": "compliance.export", "job_id": str(job_id)},
        )
        services_export.mark_export_failed(job_id, note="internal_error")
        return {"status": "failed", "code": "internal_error"}


@shared_task(
    bind=True,
    name="apps.compliance.tasks.cleanup_expired_data_exports",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def cleanup_expired_data_exports(
    self, *, now: datetime | str | None = None, batch_size: int = 100
) -> dict[str, int]:
    """Job-ҳои мӯҳлатгузаштаро ``expired`` мекунад ва архивашонро нест мекунад.

    *** ЧАРО ИН TASK ҲАТМӢ АСТ ***

    Архиви содирот ТАМОМИ PII-и ширкатро дар ЯК файл дорад. Бе тозакунӣ он
    абадӣ дар анбор мемонд ва ҳар ихроҷи ояндаи анбор ба ҷои чанд сатр тамоми
    базаро медод. Мӯҳлат маҳз барои ҳамин ҳаст ва ин task онро воқеӣ мекунад.

    Ҳар сатр — transaction-и ҷудогона: як сатри мушкил тамоми батчро барбод
    намедиҳад. Ҳазфи файл тавассути ``files.services.delete_file`` меравад
    (soft + task-и мавҷудаи нестсозии объекти анбор) — системаи дуюм нест.
    """
    from apps.audit import services as audit
    from apps.files import services as file_services
    from apps.files.models import FileObject

    from .models import DataExportJob

    moment = resolve_moment(now)
    size = int(batch_size or 100)
    criteria: dict[str, Any] = {
        "status__in": (
            DataExportJob.Status.COMPLETED,
            DataExportJob.Status.PENDING,
            DataExportJob.Status.FAILED,
        ),
        "expires_at__isnull": False,
        "expires_at__lt": moment,
    }
    candidate_ids = list(
        DataExportJob.objects.filter(**criteria)
        .order_by("expires_at")
        .values_list("pk", flat=True)[:size]
    )

    expired = skipped = failed = 0
    for row_id in candidate_ids:
        try:
            with transaction.atomic():
                locked = (
                    DataExportJob.objects.select_for_update(skip_locked=True, of=("self",))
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
                locked.status = DataExportJob.Status.EXPIRED
                locked.save(update_fields=["status", "updated_at"])
                if file_object is not None and file_object.deleted_at is None:
                    # ``force=True``: сатри job ҳамчун ТАЪРИХ мемонад ва
                    # ``result_file`` (``PROTECT``) ба файли рафта ишора
                    # мекунад — ин қарордоди тарҳрезишудаи ``expired`` аст.
                    file_services.delete_file(file_object, force=True)
                audit.record(
                    f"{EXPORT_ENTITY}.expired",
                    company=locked.company,
                    actor=None,
                    entity_type=EXPORT_ENTITY,
                    entity_id=locked.pk,
                    new_values={
                        "scope": locked.scope,
                        "expires_at": locked.expires_at.isoformat() if locked.expires_at else None,
                        "file_id": str(locked.result_file_id) if locked.result_file_id else None,
                    },
                    reason="Мӯҳлати архиви содирот гузашт",
                    severity="notice",
                    source="system",
                )
            expired += 1
        except Exception:  # як сатри мушкил тамоми батчро набандад
            failed += 1
            log.warning(
                "compliance_export_cleanup_failed",
                extra={"event": "compliance.export_cleanup", "row_id": str(row_id)},
                exc_info=True,
            )

    result = {
        "scanned": len(candidate_ids),
        "expired": expired,
        "skipped": skipped,
        "failed": failed,
    }
    if expired or failed:
        log.info(
            "compliance_export_cleanup", extra={"event": "compliance.export_cleanup", **result}
        )
    return result


@shared_task(
    bind=True,
    name="apps.compliance.tasks.process_due_account_deletions",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def process_due_account_deletions(
    self, *, now: datetime | str | None = None, batch_size: int = 20
) -> dict[str, int]:
    """Дархостҳои несткуние, ки давраи интизориашон гузашт, иҷро мекунад.

    *** ЧАРО ПЕШФАРЗ ХОМӮШ (``COMPLIANCE_DELETION_ENABLED``) ***

    Ҳамон қоидаи ``AUDIT_RETENTION_ENABLED`` ва ``FILE_RETENTION_ENABLED``:
    task-и худкоре, ки маълумоти tenant-ро бебозгашт пок мекунад, набояд
    танҳо аз сабаби deploy шудани код ба кор дарояд. Ҳангоми хомӯш будан он
    номзадҳоро МЕШУМОРАД ва лог менависад (``would_process``), вале ҳеҷ чизро
    даст намерасонад — то сиёсат ва давраи интизорӣ дар муҳити воқеӣ санҷида
    шавад.

    ``batch_size`` хурд аст (20): ҳар дархост даҳҳо ``UPDATE``-и оммавӣ дар
    даҳҳо ҷадвал иҷро мекунад ва батчи калон қулфи дарози базаро медод.
    """
    from django.conf import settings

    from . import services_deletion

    moment = resolve_moment(now)
    enabled = bool(getattr(settings, "COMPLIANCE_DELETION_ENABLED", False))
    candidate_ids = services_deletion.due_request_ids(now=moment, limit=int(batch_size or 20))

    result: dict[str, Any] = {
        "enabled": enabled,
        "scanned": len(candidate_ids),
        "processed": 0,
        "skipped": 0,
        "failed": 0,
        "would_process": 0,
    }
    if not enabled:
        result["would_process"] = len(candidate_ids)
        result["reason"] = "disabled"
        log.info("compliance_deletion_disabled", extra={"event": "compliance.deletion", **result})
        return result

    for row_id in candidate_ids:
        try:
            outcome = services_deletion.execute_deletion(row_id, now=moment)
            if outcome.get("skipped") or outcome.get("status") == "missing":
                result["skipped"] += 1
            elif outcome.get("status") == "failed":
                result["failed"] += 1
            else:
                result["processed"] += 1
        except Exception:  # як дархости мушкил тамоми батчро набандад
            result["failed"] += 1
            log.exception(
                "compliance_deletion_failed",
                extra={"event": "compliance.deletion", "request_id": str(row_id)},
            )
            services_deletion.mark_deletion_failed(row_id, note="internal_error")

    log.info("compliance_deletion_batch", extra={"event": "compliance.deletion", **result})
    return result
