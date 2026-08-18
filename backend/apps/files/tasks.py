"""Давраи ҳаёти файл: ҳазфи объект, тозакунии ятимҳо ва retention.

Се кор дар ин модул зиндагӣ мекунад:

* ``delete_orphaned_object`` — ҳазфи объекти анбор барои файли аллакай
  soft-delete-шуда (навбати ``files``, аз ``services.delete_file`` даъват
  мешавад);
* ``cleanup_pending_uploads`` — тозакунии УМУМИИ боркуниҳои нотамом
  (навбати ``maintenance``, ҳар соат);
* ``purge_deleted_files`` — retention: баровардани байтҳои файли
  soft-delete-шудаи кӯҳна аз анбор (навбати ``files``, шабона).

*** МАСЪАЛА: БОРКУНИИ НОТАМОМ ***

``services.initiate_upload`` сатри ``pending`` месозад ва presigned URL
медиҳад. Агар мизоҷ қадами ``complete``-ро иҷро накунад (браузер баста шуд,
шабака қатъ шуд, корбар фикрашро иваз кард), сатр АБАДӢ мемонад. Бадтар аз
сатр — БАЙТҲО: мизоҷ метавонист файлро ба анбор нависад ва баъд ғайб занад.
Чунин байт ба ҳисоби ``storage_bytes`` НАМЕАФТАД (resolver танҳо
``ready``/``uploaded``-ро мешуморад), яъне ҳисоби ширкат дуруст менамояд, вале
ҳисоби МО дар анбори абрӣ мерӯяд ва ҳеҷ кас онро намебинад.

То W2-A ягона тозакунӣ ``apps.crm.tasks.cleanup_orphan_uploads`` буд ва он
ТАНҲО ``CRMAttachment``-ро медид. Ҳамаи домейнҳои дигар (construction, portal,
workforce, finance, procurement, properties, public_site …) ҳимоя надоштанд.

*** ЧАРО НАВБАТИ ҲАР TASK ЧУНИН АСТ ***

``cleanup_pending_uploads`` -> ``maintenance``: он сканкунандаи БАЗАст ва кори
анборро ба ``delete_orphaned_object`` (навбати ``files``) вогузор мекунад.
Ҷои он дар қатори ҳамаи ``cleanup-*``-ҳои дигари beat аст.

``purge_deleted_files`` -> ``files``: он бар хилофи якум худаш ба анбор
муроҷиат мекунад ва то ҷавоби анбор интизор мешавад, зеро ``purged_at`` танҳо
пас аз МУВАФФАҚИЯТи воқеӣ гузошта мешавад. Агар он дар ``maintenance`` мебуд,
як endpoint-и сустҷавоби S3 метавонист OTP, idempotency ва мӯҳлати бандҳоро
дар навбат нигоҳ дорад — ҳамон сабабе, ки ``webhooks`` навбати ҷудо гирифт.

*** ИДЕМПОТЕНТӢ ***

Ҳар ду task аз ҲОЛАТИ БАЗА такя мекунанд, на аз ҳисобкунаки дохилӣ: сатри
ҳазфшуда дигар вуҷуд надорад, сатри ``purged_at``-дор дигар номзад нест.
Иҷрои такрорӣ (retry, ду worker, ду beat) ҳамон натиҷаро медиҳад.
``select_for_update(skip_locked=True)`` сатрҳои қулфшударо хомӯшона мегузарад
ва шарти интихоб дар ДОХИЛИ қулф дубора санҷида мешавад: байни сканкунӣ ва
қулф мизоҷ метавонист ``complete`` кунад ё домен ба ҳамин файл ишора созад.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta
from typing import Any

from celery import shared_task
from django.conf import settings
from django.db import OperationalError, transaction
from django.db.models import ProtectedError
from django.utils import timezone
from django.utils.dateparse import parse_datetime

log = logging.getLogger("buildhub.files")

#: Хатоҳои ГУЗАРОи база/шабака — маҳз инҳо retry-и худкорро сазоворанд.
#: Хатои домен ё маълумот такрор карда намешавад: retry онро ислоҳ намекунад.
RETRYABLE_ERRORS = (OperationalError, ConnectionError, TimeoutError)

#: Пешфарзҳо, агар settings онҳоро надиҳад (ҳамон намунаи ``audit.retention``).
DEFAULT_PENDING_TTL_HOURS = 24
DEFAULT_PENDING_BATCH_SIZE = 200
DEFAULT_RETENTION_DAYS = 90
DEFAULT_RETENTION_BATCH_SIZE = 200

__all__ = [
    "cleanup_pending_uploads",
    "delete_orphaned_object",
    "purge_deleted_files",
    "resolve_moment",
]


def resolve_moment(now: datetime | str | None = None) -> datetime:
    """Лаҳзаи корӣ — ҳамеша timezone-aware.

    ``None`` -> ҳозира. Сатр (ISO-8601) низ қабул мешавад, зеро Celery
    аргументҳоро ба JSON сериализатсия мекунад ва даъвати дастӣ аз shell
    ``datetime`` фиристода наметавонад.
    """
    if now is None:
        return timezone.now()
    moment = parse_datetime(now) if isinstance(now, str) else now
    if moment is None:
        raise ValueError(f"Формати вақт нодуруст аст: {now!r}")
    if timezone.is_naive(moment):
        return timezone.make_aware(moment, timezone.get_current_timezone())
    return moment


# --- A) ҳазфи объекти анбор --------------------------------------------------
@shared_task(name="apps.files.tasks.delete_orphaned_object", queue="files", max_retries=3)
def delete_orphaned_object(object_key: str) -> str:
    """Remove the underlying object from storage for a soft-deleted file.

    Хатоҳо ФУРӮ БУРДА мешаванд (``"failed"``): ҳазфи файл набояд ба сабаби
    қатъии лаҳзавии анбор ноком шавад. Маҳз барои ҳамин ``purge_deleted_files``
    вуҷуд дорад — вай ҳамон байтҳои «фаромӯшшуда»-ро дертар мебарад.
    """
    from .storage import get_storage

    try:
        get_storage().delete(object_key)
    except Exception:  # pragma: no cover - best effort cleanup
        log.warning("file_object_delete_failed", extra={"object_key": object_key}, exc_info=True)
        return "failed"
    return "deleted"


# --- B) тозакунии УМУМИИ боркуниҳои нотамом ----------------------------------
@shared_task(
    bind=True,
    name="apps.files.tasks.cleanup_pending_uploads",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def cleanup_pending_uploads(
    self, *, now: datetime | str | None = None, batch_size: int | None = None
) -> dict[str, int]:
    """Файлҳои ``pending``-и кӯҳна ва БЕСОҲИБРО бо байтҳояшон нест мекунад.

    Номзад — ``FileObject``, ки:

    * ``status=pending`` аст (қадами ``complete`` ҳеҷ гоҳ нарасид);
    * аз ``FILE_PENDING_TTL_HOURS`` кӯҳнатар аст;
    * ҲЕҶ объекти домен ба он ишора НАМЕКУНАД.

    *** ЧАРО TTL БОЯД АЗ PRESIGN ХЕЛЕ ДАРОЗТАР БОШАД ***

    ``FILE_SIGNED_URL_TTL`` пешфарз 300 сония аст, вале TTL-и тозакунӣ 24 СОАТ.
    Ин фарқ қасдан аст: боркунӣ метавонад дароз кашад, мизоҷ метавонад URL-и
    навро гирад ва идома диҳад, ва — муҳимтараш — қадами ``complete``
    метавонад пас аз навишта шудани байтҳо ноком шавад. TTL-и кӯтоҳ файли
    ВОҚЕАН боршударо мебурд.

    *** ЧАРО САНҶИШИ ИШОРА МУҲИМТАРИН ҚИСМ АСТ ***

    Қадами ``complete`` метавонад ноком шавад, дар ҳоле ки сатри домен аллакай
    сохта шудааст (``CRMAttachment``, ``ConstructionDocumentRevision`` ва ғ.).
    Чунин файл ``pending`` аст, вале ЯТИМ НЕСТ. Санҷиш аз рӯи ҳамаи FK-ҳои
    воридотии реестри Django меравад, на аз рӯи рӯйхати дастӣ — ниг.
    ``apps/files/references.py``. Пайвандҳои ``SET_NULL`` (``cover_image``,
    ``photo``, ``logo`` …) хатари асосианд: онҳо ҳеҷ хатое намедиҳанд ва
    маълумотро ХОМӮШОНА мекушанд.

    ``ProtectedError`` илова бар ин ҳамчун тӯри дуюм гирифта мешавад: агар
    кашфи пайвандҳо рӯзе шикаст хӯрад, база то ҳол ҳазфро манъ мекунад ва мо
    сатрро ҳамчун ``referenced`` мешуморем, на ҳамчун нокомии беном.

    Бармегардонад: ``scanned``, ``deleted``, ``referenced``, ``skipped``,
    ``failed``.
    """
    from apps.audit import services as audit

    from .models import FileObject
    from .references import referenced_file_ids

    moment = resolve_moment(now)
    ttl_hours = int(getattr(settings, "FILE_PENDING_TTL_HOURS", DEFAULT_PENDING_TTL_HOURS))
    cutoff = moment - timedelta(hours=ttl_hours)
    default_batch: int = getattr(
        settings, "FILE_PENDING_CLEANUP_BATCH_SIZE", DEFAULT_PENDING_BATCH_SIZE
    )
    size = int(batch_size or default_batch)
    criteria: dict[str, Any] = {
        "status": FileObject.Status.PENDING,
        "created_at__lt": cutoff,
        "deleted_at__isnull": True,
    }

    candidate_ids = list(
        FileObject.all_objects.filter(**criteria)
        .order_by("created_at")
        .values_list("pk", flat=True)[:size]
    )
    # Як пурсиш ба ҳар пайванд барои ТАМОМИ батч — на ба ҳар сатр.
    referenced_ids = referenced_file_ids(candidate_ids)

    deleted = 0
    referenced = 0
    skipped = 0
    failed = 0
    for row_id in candidate_ids:
        if row_id in referenced_ids:
            referenced += 1
            continue
        purge_key: str | None = None
        try:
            with transaction.atomic():
                locked = (
                    FileObject.all_objects.select_for_update(skip_locked=True)
                    .filter(pk=row_id, **criteria)
                    .first()
                )
                if locked is None:
                    # Дар байни сканкунӣ ва қулф ``complete`` шуд, файл ҳазф
                    # шуд, ё worker-и дигар онро гирифт.
                    skipped += 1
                    continue
                # Санҷиши ТАКРОРӢ дар дохили қулф: байни скан ва қулф домен
                # метавонист сатри худро бо ҳамин файл созад.
                if referenced_file_ids([row_id]):
                    referenced += 1
                    continue

                company = locked.company
                purge_key = locked.object_key
                audit.record(
                    "file.orphan_cleaned",
                    company=company,
                    actor=None,
                    entity_type="file",
                    entity_id=locked.pk,
                    entity_label=locked.original_filename[:255],
                    old_values={"status": locked.status},
                    new_values={
                        "object_key": purge_key,
                        "size": int(locked.size or 0),
                        "created_at": locked.created_at.isoformat(),
                        "ttl_hours": ttl_hours,
                    },
                    reason="Боркунии нотамом аз TTL кӯҳнатар аст ва ҳеҷ кас ба он ишора надорад",
                    severity="notice",
                    source="system",
                )
                # Ҳазфи ҶИСМОНӢ: сатри ``pending`` таърих нест, он пораи
                # presign аст. Санади ҳазф дар audit мемонад.
                locked.hard_delete()
        except ProtectedError:
            # Тӯри дуюм: кашфи пайвандҳо чизе надид, вале база дид.
            referenced += 1
            log.warning(
                "file_pending_cleanup_protected",
                extra={"event": "file.orphan_cleanup", "file_id": str(row_id)},
            )
            continue
        except Exception:  # як сатри мушкил тамоми батчро набандад
            failed += 1
            log.warning(
                "file_pending_cleanup_failed",
                extra={"event": "file.orphan_cleanup", "file_id": str(row_id)},
                exc_info=True,
            )
            continue

        if purge_key is not None:
            # ПАС аз commit: агар транзаксия бекор мешуд, мо байтеро мебурдем,
            # ки сатраш то ҳол зинда аст.
            delete_orphaned_object.delay(purge_key)
            deleted += 1

    result = {
        "scanned": len(candidate_ids),
        "deleted": deleted,
        "referenced": referenced,
        "skipped": skipped,
        "failed": failed,
    }
    if deleted or failed:
        log.info("file_pending_cleanup", extra={"event": "file.orphan_cleanup", **result})
    return result


# --- C) retention: баровардани байтҳои файли ҳазфшуда ------------------------
@shared_task(
    bind=True,
    name="apps.files.tasks.purge_deleted_files",
    queue="files",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def purge_deleted_files(
    self,
    *,
    now: datetime | str | None = None,
    days: int | None = None,
    batch_size: int | None = None,
) -> dict[str, Any]:
    """Байтҳои файли soft-delete-шудаи кӯҳнаро аз анбор мебарорад.

    *** САТР ВА AUDIT МЕМОНАНД — ИН ҚАРОРДОД АСТ, НА ФАРОМӮШӢ ***

    Танҳо объекти АНБОР нест мешавад. Сатри ``FileObject`` ва ҳамаи сабтҳои
    audit-и он дар ҷои худ мемонанд ва ``purged_at`` мегиранд. Сабаб: ҳар
    ревизияи ҳуҷҷат, ҳар замима ва ҳар транзаксия ба ҳамин сатр ишора мекунад
    (``PROTECT``). Ҳазфи сатр ё занҷири ҳуқуқиро мешикаст, ё ҷавоби «ин файл
    кай ва аз ҷониби кӣ гузошта шуда буд»-ро абадӣ мекушт. Пас аз purge
    метаданна («чунин файл буд ва фалон рӯз нест карда шуд») мемонад, вале
    мазмун баргардонида намешавад.

    *** ЧАРО ПЕШФАРЗ ХОМӮШ (``FILE_RETENTION_ENABLED=False``) ***

    Ҳамон қоидаи ``AUDIT_RETENTION_ENABLED``: тозакунии ХУДКОРи ҳуҷҷати мизоҷ
    бе қарори ОШКОРи ӯ хатарнок аст. Ҳангоми хомӯш будан task ҳисоб мекунад,
    лог менависад ва ҳеҷ байтро даст намерасонад (``would_purge``) — то сиёсат
    пеш аз фаъол кардан санҷида шавад.

    ``purged_at`` танҳо пас аз ҷавоби МУВАФФАҚИ анбор гузошта мешавад: агар
    анбор хато диҳад, сатр номзад мемонад ва иҷрои оянда онро аз нав мегирад.

    *** ЧАРО САНҶИШИ ИШОРА ИН ҶО АЗ ``cleanup_pending_uploads`` ФАРҚ МЕКУНАД ***

    Нусхабардории соддалавҳонаи ``referenced_file_ids`` ин ҷо нуқси НАВ месохт:
    ``CRMExportJob.result_file`` ва ``DataExportJob.result_file`` ``PROTECT``-анд
    ва пас аз ``expired`` шудани job АБАДӢ ба файл ишора мекунанд. Санҷиши
    умумӣ retention-ро барои ҳамаи чунин job-ҳо абадӣ мебаст ва байтҳо ҳеҷ гоҳ
    намерафтанд — яъне ислоҳ маҳз ҳамон мушкилро месохт, ки бояд ҳал мекард.

    Хатари ВОҚЕӢ як шакл дорад: майдони ``SET_NULL`` дар сатри ЗИНДА
    (``UnitPublicProfile.cover_image`` …). Он на ҳимоя мекунад ва на хато
    медиҳад — UI хомӯшона ба FK-и мурда ишора мекунад. Маҳз ҳамин шакл ин ҷо
    санҷида мешавад (``live_nullable_references``), на ҳар пайванд.
    """
    from apps.audit import services as audit

    from .models import FileObject
    from .references import live_nullable_references
    from .storage import get_storage

    moment = resolve_moment(now)
    enabled = bool(getattr(settings, "FILE_RETENTION_ENABLED", False))
    default_days: int = getattr(settings, "FILE_RETENTION_DAYS", DEFAULT_RETENTION_DAYS)
    retention_days = int(days if days is not None else default_days)
    default_batch: int = getattr(
        settings, "FILE_RETENTION_BATCH_SIZE", DEFAULT_RETENTION_BATCH_SIZE
    )
    size = int(batch_size or default_batch)

    result: dict[str, Any] = {
        "enabled": enabled,
        "retention_days": retention_days,
        "scanned": 0,
        "purged": 0,
        "would_purge": 0,
        "referenced": 0,
        "skipped": 0,
        "failed": 0,
        "cutoff": None,
        "reason": None,
    }

    # Муҳлати нодуруст — беҳтараш ҳеҷ чиз накунем, вагарна танзимоти нодуруст
    # тамоми анборро дар як иҷро холӣ мекард.
    if retention_days <= 0:
        result["reason"] = "invalid_retention_days"
        log.warning("file_retention_invalid_days", extra={"event": "file.retention", **result})
        return result

    cutoff = moment - timedelta(days=retention_days)
    result["cutoff"] = cutoff.isoformat()
    criteria: dict[str, Any] = {
        "deleted_at__isnull": False,
        "deleted_at__lt": cutoff,
        "purged_at__isnull": True,
    }
    candidate_ids = list(
        FileObject.all_objects.filter(**criteria)
        .order_by("deleted_at")
        .values_list("pk", flat=True)[:size]
    )
    result["scanned"] = len(candidate_ids)

    # Як пурсиш ба ҳар пайванди ``SET_NULL`` барои ТАМОМИ батч — ҳамон намунаи
    # ``cleanup_pending_uploads``, на пурсиш ба ҳар сатр.
    protected_ids = set(live_nullable_references(candidate_ids))
    purgeable_ids = [row_id for row_id in candidate_ids if row_id not in protected_ids]
    result["referenced"] = len(candidate_ids) - len(purgeable_ids)

    if not enabled:
        result["reason"] = "disabled"
        result["would_purge"] = len(purgeable_ids)
        log.info("file_retention_disabled", extra={"event": "file.retention", **result})
        return result

    storage = get_storage()
    for row_id in purgeable_ids:
        try:
            with transaction.atomic():
                locked = (
                    FileObject.all_objects.select_for_update(skip_locked=True)
                    .filter(pk=row_id, **criteria)
                    .first()
                )
                if locked is None:
                    result["skipped"] += 1
                    continue
                # Санҷиши ТАКРОРӢ дар дохили қулф: байни скан ва қулф домен
                # метавонист сатри худро ба ҳамин файл васл кунад.
                if live_nullable_references([row_id]):
                    result["referenced"] += 1
                    continue
                # Аввал анбор, баъд тамға: агар анбор ноком шавад, истисно
                # транзаксияро бекор мекунад ва сатр номзад мемонад.
                storage.delete(locked.object_key)
                locked.purged_at = moment
                locked.save(update_fields=["purged_at", "updated_at"])
                audit.record(
                    "file.storage_purged",
                    company=locked.company,
                    actor=None,
                    entity_type="file",
                    entity_id=locked.pk,
                    entity_label=locked.original_filename[:255],
                    new_values={
                        "object_key": locked.object_key,
                        "deleted_at": locked.deleted_at.isoformat() if locked.deleted_at else None,
                        "purged_at": moment.isoformat(),
                        "retention_days": retention_days,
                    },
                    reason="Мӯҳлати нигоҳдории файли ҳазфшуда гузашт",
                    severity="warning",
                    source="system",
                )
            result["purged"] += 1
        except Exception:  # як сатри мушкил тамоми батчро набандад
            result["failed"] += 1
            log.warning(
                "file_retention_failed",
                extra={"event": "file.retention", "file_id": str(row_id)},
                exc_info=True,
            )

    log.info("file_retention_completed", extra={"event": "file.retention", **result})
    return result
