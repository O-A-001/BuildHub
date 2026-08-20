"""Корҳои даврии модули workforce (Phase 8.9).

Шаш вазифа, ҳамаашон дар навбати ``maintenance``:

1. ``detect_worker_absences`` — flag-и ғоибӣ барои рӯзи гузаштаи маҳаллӣ;
2. ``detect_missing_checkouts`` — сабти кушодае, ки бастааш кайҳо тамом шуд;
3. ``notify_expiring_certifications`` — сертификатҳои мӯҳлаташон наздик/гузашта;
4. ``notify_expiring_worker_documents`` — ҳуҷҷатҳои корманд (8.8, try-import);
5. ``refresh_worker_availability`` — гузариши active<->on_leave аз рӯи рухсатии
   тасдиқшуда (қарзи ҳуҷҷатишудаи 8.6–8.7 — ниг. docstring-и services_time);
6. ``notify_pending_timesheet_approvals`` — varaqaҳои дар навбати тасдиқмонда.

*** ЧАРО ЁРИДИҲАНДАҲО АЗ ``apps.construction.tasks_maintenance`` ***

Ҳастаи механикӣ (лаҳзаи корӣ, дафтари идемпотентӣ, батчи tenant, қулфи сатрӣ)
дар Phase 5 навишта ва бо тест мустаҳкам шудааст; Phase 6/7 маҳз ҳаминро
reuse карданд. Нусхабардорӣ маънои ду ҳақиқат дошт.

*** ДАРСИ PHASE 5: ҲАМА ҲИСОБҲОИ САНА АЗ ``resolve_moment(now)`` ***

Ҳеҷ ҷо ``timezone.now()``/``localdate()`` бе ``moment`` даъват намешавад —
вагарна иҷрои 20:30 UTC (01:30-и маҳаллии Asia/Dushanbe) ду «имрӯз»-и гуногун
медид. ``detect_worker_absences`` маҳз ҳамин марзро санҷиши махсус дорад:
рӯзи ҳадаф РӮЗИ ГУЗАШТАИ МАҲАЛЛӢ аст (басташ тамом шуд), на санаи UTC.

*** ИДЕМПОТЕНТӢ ***

Ҳар вазифаи огоҳинома калиди дафтарӣ дорад (``<event>:<pk>:<сана>`` —
намунаи construction, ``dedup_key``); флагҳо (absence/missing_checkout)
илова бар ин табиатан идемпотентанд: сатри мавҷуда номзадии навро мебандад.
"""

from __future__ import annotations

import datetime as dt
import logging
from typing import Any

from celery import shared_task
from django.db import OperationalError
from django.db.models import Q
from django.utils import timezone

from apps.construction.tasks_maintenance import (
    company_of,
    day_start,
    notification_key_exists,
    notification_ledger,
    pick_recipients,
    recipients_by_id,
    resolve_moment,
    run_batch,
    run_for_tenants,
    send_notifications,
)

from . import events
from .notifications import (
    APPROVE_TIMESHEETS_PERMISSION,
    MANAGE_ATTENDANCE_PERMISSION,
    MANAGE_DOCUMENTS_PERMISSION,
    MANAGE_PERMISSION,
    permission_holder_ids,
)

log = logging.getLogger("buildhub.workforce")

RETRYABLE_ERRORS = (OperationalError, ConnectionError, TimeoutError)

# --- Навъҳои огоҳинома (ҳамон номҳои рӯйдодҳои ``events.py``) ----------------
NOTIFY_ABSENCE = events.ATTENDANCE_ABSENCE_DETECTED
NOTIFY_MISSING_CHECKOUT = events.ATTENDANCE_MISSING_CHECKOUT
NOTIFY_CERT_EXPIRING = events.CERTIFICATION_EXPIRING
NOTIFY_CERT_EXPIRED = events.CERTIFICATION_EXPIRED
NOTIFY_DOCUMENT_EXPIRING = events.WORKER_DOCUMENT_EXPIRING
NOTIFY_DOCUMENT_EXPIRED = events.WORKER_DOCUMENT_EXPIRED
NOTIFY_TIMESHEET_PENDING = events.TIMESHEET_APPROVAL_REQUIRED

#: Тирезаи дафтари калиди ҳаррӯза — ду рӯз кофист ва пурсишро кӯтоҳ мекунад.
DAILY_LEDGER_WINDOW_DAYS = 2

#: Марзи «ба қарибӣ мегузарад» — ҳамон 30 рӯзи 8.2.
EXPIRING_SOON_DAYS = 30

#: Сабти бе баст пас аз ҳамин қадар соат аз check-in «фаромӯшшуда» ҳисоб
#: мешавад (басти дарозтарин + изофакорӣ аз ин намегузарад).
OPEN_RECORD_MAX_HOURS = 16

#: Пешфарзҳо (аз settings хонда намешаванд — setting-и нав ҲАТМӢ нест).
DEFAULT_ROW_BATCH = 200
DEFAULT_TENANT_BATCH = 100


def _empty() -> dict[str, int]:
    return {"scanned": 0, "processed": 0, "notified": 0, "skipped": 0, "failed": 0}


# =============================================================================
# 1) Ошкорсозии ғоибӣ
# =============================================================================
@shared_task(
    bind=True,
    name="apps.workforce.tasks.detect_worker_absences",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def detect_worker_absences(
    self,
    *,
    now: dt.datetime | str | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Барои РӮЗИ ГУЗАШТАИ МАҲАЛЛӢ flag-и ғоибӣ мегузорад ва огоҳ мекунад.

    Худи мантиқ дар ``services_time.detect_absences`` аст (басти нақшавӣ +
    на ҳозирӣ + на рухсатӣ) — ин ҷо танҳо батчи tenant, дафтари огоҳинома
    ва пахши realtime. Рӯзи ҳадаф ``localdate(moment) - 1`` аст: рӯзе, ки
    бастҳояш аллакай тамом шудаанд — иҷрои 20:30 UTC (01:30-и маҳаллӣ)
    маҳз рӯзи дурустро мебинад (марзи нимашаб).

    Идемпотентӣ дучанда: сабти мавҷудаи ҳамон рӯз flag-и навро мебандад
    (детектор) ва калиди дафтарӣ огоҳиномаи такрориро (retry).
    """
    from .models_attendance import WorkShift, WorkShiftStatus
    from .services_time import detect_absences

    moment = resolve_moment(now)
    target = timezone.localdate(moment) - dt.timedelta(days=1)
    since = day_start(moment) - dt.timedelta(days=DAILY_LEDGER_WINDOW_DAYS)

    scope = WorkShift.objects.filter(
        date=target,
        worker__isnull=False,
        status__in=[WorkShiftStatus.SCHEDULED, WorkShiftStatus.IN_PROGRESS],
    )

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return _empty()
        created = detect_absences(company, target, actor=None)
        stats = _empty()
        stats["scanned"] = len(created)
        if not created:
            return stats
        managers = set(permission_holder_ids(company_id, MANAGE_ATTENDANCE_PERMISSION))
        users = recipients_by_id(company_id=company_id, user_ids=managers)
        recipients = pick_recipients(managers, users)
        _ids, sent_keys = notification_ledger(
            company_id=company_id, event=NOTIFY_ABSENCE, since=since
        )
        for record in created:
            key = f"{NOTIFY_ABSENCE}:{record.worker_id}:{target.isoformat()}"
            stats["processed"] += 1
            if key in sent_keys or not recipients:
                stats["skipped"] += 1
                continue
            payload = events.attendance_payload(record)
            stats["notified"] += send_notifications(
                company=company,
                recipients=recipients,
                event=NOTIFY_ABSENCE,
                title="Ғоибии эҳтимолӣ ошкор шуд",
                body=f"{record.worker.worker_number} — {target.isoformat()}",
                data={
                    "dedup_key": key,
                    "object_id": str(record.pk),
                    **events.scrub_payload(payload),
                },
            )
            events.broadcast_workforce(company_id, NOTIFY_ABSENCE, payload)
            sent_keys.add(key)
        return stats

    result = run_for_tenants(
        scope=scope,
        tenant_limit=int(tenant_limit or DEFAULT_TENANT_BATCH),
        process=process,
        event=NOTIFY_ABSENCE,
    )
    if result.get("processed") or result.get("failed"):
        log.info("workforce_absences_detected", extra={"event": NOTIFY_ABSENCE, **result})
    return result


# =============================================================================
# 2) Check-out-ҳои фаромӯшшуда
# =============================================================================
@shared_task(
    bind=True,
    name="apps.workforce.tasks.detect_missing_checkouts",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def detect_missing_checkouts(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Сабти кушода (check-in ҳаст, check-out нест) -> ``missing_checkout``.

    Номзад: ё басташ аллакай тамом шудааст (``planned_end < moment``), ё бе
    баст ва аз check-in зиёда аз ``OPEN_RECORD_MAX_HOURS`` соат гузашт.
    Танҳо ҲОЛАТ flag мешавад — check_out НАВИШТА НАМЕШАВАД: вақти воқеии
    рафтанро танҳо supervisor бо correction-и 8.5 сабт мекунад (ҳамон
    қоидаи «сабти аслӣ далел аст»). Гузоштани flag бе correction ҳамон
    қарори ``_mark_attendance_on_leave`` аст — оқибати расмии соат, на ислоҳ.

    Идемпотентӣ: сатри аллакай flag-шуда дигар номзад нест (criteria).
    """
    from .models_attendance import AttendanceRecord, AttendanceStatus

    moment = resolve_moment(now)
    since = day_start(moment) - dt.timedelta(days=DAILY_LEDGER_WINDOW_DAYS)
    size = int(batch_size or DEFAULT_ROW_BATCH)
    cutoff = moment - dt.timedelta(hours=OPEN_RECORD_MAX_HOURS)

    criteria: dict[str, Any] = {
        "check_in__isnull": False,
        "check_out__isnull": True,
    }
    candidate_q = Q(shift__isnull=False, shift__planned_end__lt=moment) | Q(
        shift__isnull=True, check_in__lt=cutoff
    )

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return _empty()
        _ids, sent_keys = notification_ledger(
            company_id=company_id, event=NOTIFY_MISSING_CHECKOUT, since=since
        )
        row_ids = list(
            AttendanceRecord.objects.filter(company_id=company_id, **criteria)
            .filter(candidate_q)
            .exclude(status=AttendanceStatus.MISSING_CHECKOUT)
            .order_by("date", "pk")
            .values_list("pk", flat=True)[:size]
        )
        managers = set(permission_holder_ids(company_id, MANAGE_ATTENDANCE_PERMISSION))
        users = recipients_by_id(company_id=company_id, user_ids=managers)
        recipients = pick_recipients(managers, users)

        def handle(record: Any) -> int | None:
            if record.status == AttendanceStatus.MISSING_CHECKOUT:
                return None
            record.status = AttendanceStatus.MISSING_CHECKOUT
            record.bump_version()
            record.save(update_fields=["status", "row_version", "updated_at"])
            key = f"{NOTIFY_MISSING_CHECKOUT}:{record.pk}:{record.date.isoformat()}"
            if key in sent_keys or notification_key_exists(
                company_id=company_id, event=NOTIFY_MISSING_CHECKOUT, since=since, key=key
            ):
                return 0
            payload = events.attendance_payload(record)
            sent = 0
            if recipients:
                sent = send_notifications(
                    company=company,
                    recipients=recipients,
                    event=NOTIFY_MISSING_CHECKOUT,
                    title="Check-out сабт нашудааст",
                    body=f"{record.worker.worker_number} — {record.date.isoformat()}",
                    data={
                        "dedup_key": key,
                        "object_id": str(record.pk),
                        **events.scrub_payload(payload),
                    },
                )
            events.broadcast_workforce(company_id, NOTIFY_MISSING_CHECKOUT, payload)
            sent_keys.add(key)
            return sent

        return run_batch(
            model=AttendanceRecord,
            company_id=company_id,
            criteria=criteria,
            row_ids=row_ids,
            handle=handle,
            event=NOTIFY_MISSING_CHECKOUT,
            select_related=("worker", "shift"),
        )

    result = run_for_tenants(
        scope=AttendanceRecord.objects.filter(**criteria).filter(candidate_q),
        tenant_limit=int(tenant_limit or DEFAULT_TENANT_BATCH),
        process=process,
        event=NOTIFY_MISSING_CHECKOUT,
    )
    if result.get("processed") or result.get("failed"):
        log.info("workforce_missing_checkouts", extra={"event": NOTIFY_MISSING_CHECKOUT, **result})
    return result


# =============================================================================
# 3) Сертификатҳои мӯҳлаташон наздик/гузашта
# =============================================================================
@shared_task(
    bind=True,
    name="apps.workforce.tasks.notify_expiring_certifications",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def notify_expiring_certifications(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Сертификати expiring_soon -> ``certification.expiring``; expired ->
    ``certification.expired``. Ду рӯйдоди ҶУДО бо ду калиди дафтарии ҷудо.

    Калид ҲАРРӮЗА аст (намунаи ``notify_overdue_invoices``): то нав шудани
    сертификат ҳар рӯз як ёдрас — вале ду иҷрои ҳамон рӯз дубл намесозад.
    Марзҳо ҳамон 8.2: ``expiry == имрӯз`` ҳанӯз expired НЕСТ.
    """
    from .models_qualification import WorkerCertification

    moment = resolve_moment(now)
    today = timezone.localdate(moment)
    soon = today + dt.timedelta(days=EXPIRING_SOON_DAYS)
    since = day_start(moment) - dt.timedelta(days=DAILY_LEDGER_WINDOW_DAYS)
    size = int(batch_size or DEFAULT_ROW_BATCH)

    criteria: dict[str, Any] = {
        "revoked": False,
        "expiry_date__isnull": False,
        "expiry_date__lte": soon,
    }

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return _empty()
        rows = list(
            WorkerCertification.objects.filter(company_id=company_id, **criteria)
            .order_by("expiry_date", "pk")
            .values_list("pk", "worker__user_id")[:size]
        )
        row_ids = [row[0] for row in rows]
        managers = set(permission_holder_ids(company_id, MANAGE_PERMISSION))
        wanted = {row[1] for row in rows if row[1] is not None} | managers
        users = recipients_by_id(company_id=company_id, user_ids=wanted)

        ledgers: dict[str, set[str]] = {}
        for event in (NOTIFY_CERT_EXPIRING, NOTIFY_CERT_EXPIRED):
            _ids, keys = notification_ledger(company_id=company_id, event=event, since=since)
            ledgers[event] = keys

        def handle(certification: Any) -> int | None:
            expired = certification.expiry_date < today
            event = NOTIFY_CERT_EXPIRED if expired else NOTIFY_CERT_EXPIRING
            key = f"{event}:{certification.pk}:{today.isoformat()}"
            if key in ledgers[event] or notification_key_exists(
                company_id=company_id, event=event, since=since, key=key
            ):
                return None
            recipients = pick_recipients(
                {getattr(certification.worker, "user_id", None), *managers}, users
            )
            if not recipients:
                return None
            payload = events.certification_payload(certification)
            days_left = (certification.expiry_date - today).days
            sent = send_notifications(
                company=company,
                recipients=recipients,
                event=event,
                title="Мӯҳлати сертификат гузашт"
                if expired
                else "Мӯҳлати сертификат ба охир мерасад",
                body=f"{certification.worker.worker_number} — "
                f"{certification.expiry_date.isoformat()}",
                data={
                    "dedup_key": key,
                    "object_id": str(certification.pk),
                    "days_left": days_left,
                    **events.scrub_payload(payload),
                },
            )
            events.broadcast_workforce(company_id, event, payload)
            ledgers[event].add(key)
            return sent

        return run_batch(
            model=WorkerCertification,
            company_id=company_id,
            criteria=criteria,
            row_ids=row_ids,
            handle=handle,
            event=NOTIFY_CERT_EXPIRING,
            select_related=("worker", "certification_type"),
        )

    result = run_for_tenants(
        scope=WorkerCertification.objects.filter(**criteria),
        tenant_limit=int(tenant_limit or DEFAULT_TENANT_BATCH),
        process=process,
        event=NOTIFY_CERT_EXPIRING,
    )
    if result.get("processed") or result.get("failed"):
        log.info(
            "workforce_certifications_expiring", extra={"event": NOTIFY_CERT_EXPIRING, **result}
        )
    return result


# =============================================================================
# 4) Ҳуҷҷатҳои корманд (8.8 — try-import, вобастагии сахт МАНЪ)
# =============================================================================
@shared_task(
    bind=True,
    name="apps.workforce.tasks.notify_expiring_worker_documents",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def notify_expiring_worker_documents(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, Any]:
    """Ҳамон нақшаи сертификатҳо, вале барои ``WorkerDocument``-и 8.8.

    8.8 ҳамзамон сохта мешавад: агар ``models_safety`` ҳанӯз набошад, вазифа
    ХОМӮШОНА ``available=False`` бармегардонад — beat метавонад онро аллакай
    ҷадвалбандӣ кунад ва ҳеҷ чиз намеафтад.
    """
    try:
        from .models_safety import (  # type: ignore[attr-defined]
            WorkerDocument,
            WorkerDocumentStatus,
        )
    except Exception:
        return {**_empty(), "available": False}

    #: Ҳуҷҷати бекоршуда/радшуда «мегузарад» гуфта ёдрас намешавад — шовқин.
    final_statuses = [WorkerDocumentStatus.REVOKED, WorkerDocumentStatus.REJECTED]

    moment = resolve_moment(now)
    today = timezone.localdate(moment)
    soon = today + dt.timedelta(days=EXPIRING_SOON_DAYS)
    since = day_start(moment) - dt.timedelta(days=DAILY_LEDGER_WINDOW_DAYS)
    size = int(batch_size or DEFAULT_ROW_BATCH)

    criteria: dict[str, Any] = {"expiry_date__isnull": False, "expiry_date__lte": soon}

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return _empty()
        row_ids = list(
            WorkerDocument.objects.filter(company_id=company_id, **criteria)
            .exclude(status__in=final_statuses)
            .order_by("expiry_date", "pk")
            .values_list("pk", flat=True)[:size]
        )
        managers = set(permission_holder_ids(company_id, MANAGE_DOCUMENTS_PERMISSION))
        users = recipients_by_id(company_id=company_id, user_ids=managers)
        recipients = pick_recipients(managers, users)

        ledgers: dict[str, set[str]] = {}
        for event in (NOTIFY_DOCUMENT_EXPIRING, NOTIFY_DOCUMENT_EXPIRED):
            _ids, keys = notification_ledger(company_id=company_id, event=event, since=since)
            ledgers[event] = keys

        def handle(document: Any) -> int | None:
            expired = document.expiry_date < today
            event = NOTIFY_DOCUMENT_EXPIRED if expired else NOTIFY_DOCUMENT_EXPIRING
            key = f"{event}:{document.pk}:{today.isoformat()}"
            if key in ledgers[event] or notification_key_exists(
                company_id=company_id, event=event, since=since, key=key
            ):
                return None
            if not recipients:
                return None
            worker = document.worker
            payload = {
                **events.worker_ref(worker),
                "document_id": document.pk,
                "document_type_id": document.document_type_id,
                "document_type": getattr(document.document_type, "code", ""),
                "expiry_date": document.expiry_date,
            }
            sent = send_notifications(
                company=company,
                recipients=recipients,
                event=event,
                title="Мӯҳлати ҳуҷҷати корманд гузашт"
                if expired
                else "Мӯҳлати ҳуҷҷати корманд ба охир мерасад",
                body=f"{worker.worker_number} — {document.expiry_date.isoformat()}",
                data={
                    "dedup_key": key,
                    "object_id": str(document.pk),
                    "days_left": (document.expiry_date - today).days,
                    **events.scrub_payload(payload),
                },
            )
            events.broadcast_workforce(company_id, event, payload)
            ledgers[event].add(key)
            return sent

        return run_batch(
            model=WorkerDocument,
            company_id=company_id,
            criteria=criteria,
            row_ids=row_ids,
            handle=handle,
            event=NOTIFY_DOCUMENT_EXPIRING,
            select_related=("worker", "document_type"),
        )

    result: dict[str, Any] = run_for_tenants(
        scope=WorkerDocument.objects.filter(**criteria).exclude(status__in=final_statuses),
        tenant_limit=int(tenant_limit or DEFAULT_TENANT_BATCH),
        process=process,
        event=NOTIFY_DOCUMENT_EXPIRING,
    )
    result["available"] = True
    if result.get("processed") or result.get("failed"):
        log.info(
            "workforce_documents_expiring", extra={"event": NOTIFY_DOCUMENT_EXPIRING, **result}
        )
    return result


# =============================================================================
# 5) Дастрасии корманд — гузариши active <-> on_leave аз рӯи рухсатӣ
# =============================================================================
@shared_task(
    bind=True,
    name="apps.workforce.tasks.refresh_worker_availability",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def refresh_worker_availability(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Қарзи ҳуҷҷатишудаи 8.6–8.7: рухсатии тасдиқшудаи ФАРОГИРИ имрӯз
    worker-ро ба ``on_leave`` мебарад; анҷоми рухсатӣ — бармегардонад.

    approve-и рухсатии ҶОРӢ инро фавран мекунад (services_time); ин вазифа
    рухсатиҳои ОЯНДА-ро дар санаи оғоз ва бозгаштро дар санаи анҷом мепӯшад.

    **Идемпотентӣ.** Ҳарду самт аз ҳолати ҶОРИИ база ҳисоб мешаванд: worker-и
    аллакай гузашта дигар номзад нест — ду иҷрои паиҳам ҳамон натиҷа медиҳанд.
    """
    from apps.audit import services as audit

    from .models_time import LeaveRequest, LeaveStatus
    from .models_worker import WorkerProfile

    moment = resolve_moment(now)
    today = timezone.localdate(moment)
    size = int(batch_size or DEFAULT_ROW_BATCH)

    covering = Q(
        leave_requests__status=LeaveStatus.APPROVED,
        leave_requests__start_date__lte=today,
        leave_requests__end_date__gte=today,
        leave_requests__deleted_at__isnull=True,
    )
    scope = WorkerProfile.objects.filter(
        Q(status=WorkerProfile.Status.ACTIVE) & covering | Q(status=WorkerProfile.Status.ON_LEAVE)
    )

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return _empty()
        stats = _empty()

        def _covered(worker_id: Any) -> bool:
            return LeaveRequest.objects.filter(
                company_id=company_id,
                worker_id=worker_id,
                status=LeaveStatus.APPROVED,
                start_date__lte=today,
                end_date__gte=today,
            ).exists()

        def _flip(worker: Any, new_status: str, reason: str) -> int:
            old_status = worker.status
            worker.status = new_status
            worker.bump_version()
            worker.save(update_fields=["status", "row_version", "updated_at"])
            audit.record(
                f"worker.{new_status}",
                company=company,
                actor=None,
                entity_type="worker",
                entity_id=worker.pk,
                entity_label=str(worker)[:255],
                old_values={"status": old_status},
                new_values={"status": new_status},
                reason=reason,
                severity="notice",
            )
            return 0

        # --- active -> on_leave ------------------------------------------------
        to_leave = list(
            WorkerProfile.objects.filter(company_id=company_id, status=WorkerProfile.Status.ACTIVE)
            .filter(covering)
            .order_by("pk")
            .values_list("pk", flat=True)[:size]
        )
        part = run_batch(
            model=WorkerProfile,
            company_id=company_id,
            criteria={"status": WorkerProfile.Status.ACTIVE},
            row_ids=to_leave,
            handle=lambda worker: (
                _flip(worker, WorkerProfile.Status.ON_LEAVE, "leave_started")
                if _covered(worker.pk)
                else None
            ),
            event="workforce_availability_to_leave",
        )
        for key in stats:
            stats[key] += part.get(key, 0)

        # --- on_leave -> active ------------------------------------------------
        to_active = list(
            WorkerProfile.objects.filter(
                company_id=company_id, status=WorkerProfile.Status.ON_LEAVE
            )
            .exclude(covering)
            .order_by("pk")
            .values_list("pk", flat=True)[:size]
        )
        part = run_batch(
            model=WorkerProfile,
            company_id=company_id,
            criteria={"status": WorkerProfile.Status.ON_LEAVE},
            row_ids=to_active,
            handle=lambda worker: (
                None
                if _covered(worker.pk)
                else _flip(worker, WorkerProfile.Status.ACTIVE, "leave_ended")
            ),
            event="workforce_availability_to_active",
        )
        for key in stats:
            stats[key] += part.get(key, 0)
        return stats

    result = run_for_tenants(
        scope=scope,
        tenant_limit=int(tenant_limit or DEFAULT_TENANT_BATCH),
        process=process,
        event="workforce_availability_refresh",
    )
    if result.get("processed") or result.get("failed"):
        log.info(
            "workforce_availability_refreshed",
            extra={"event": "workforce_availability_refresh", **result},
        )
    return result


# =============================================================================
# 6) Varaqaҳои дар навбати тасдиқмонда
# =============================================================================
@shared_task(
    bind=True,
    name="apps.workforce.tasks.notify_pending_timesheet_approvals",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def notify_pending_timesheet_approvals(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Varaqaи ``submitted``-и дар навбат монда — ёдраси ҲАРРӮЗА ба
    тасдиқкунандагон, то ҳал шудан (ҳамон намунаи ҳисобномаи мӯҳлатгузашта).

    Ҳолати varaqa ДАСТ НАМЕХӮРАД — танҳо огоҳинома + пахш.
    """
    from .models_time import Timesheet, TimesheetStatus

    moment = resolve_moment(now)
    today = timezone.localdate(moment)
    since = day_start(moment) - dt.timedelta(days=DAILY_LEDGER_WINDOW_DAYS)
    size = int(batch_size or DEFAULT_ROW_BATCH)

    criteria: dict[str, Any] = {"status": TimesheetStatus.SUBMITTED}

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return _empty()
        _ids, sent_keys = notification_ledger(
            company_id=company_id, event=NOTIFY_TIMESHEET_PENDING, since=since
        )
        row_ids = list(
            Timesheet.objects.filter(company_id=company_id, **criteria)
            .order_by("period_start", "pk")
            .values_list("pk", flat=True)[:size]
        )
        approvers = set(permission_holder_ids(company_id, APPROVE_TIMESHEETS_PERMISSION))
        users = recipients_by_id(company_id=company_id, user_ids=approvers)
        recipients = pick_recipients(approvers, users)

        def handle(timesheet: Any) -> int | None:
            key = f"{NOTIFY_TIMESHEET_PENDING}:{timesheet.pk}:{today.isoformat()}"
            if key in sent_keys or notification_key_exists(
                company_id=company_id, event=NOTIFY_TIMESHEET_PENDING, since=since, key=key
            ):
                return None
            if not recipients:
                return None
            payload = events.timesheet_payload(timesheet)
            sent = send_notifications(
                company=company,
                recipients=recipients,
                event=NOTIFY_TIMESHEET_PENDING,
                title="Varaqaи корвақт тасдиқ мехоҳад",
                body=f"{timesheet.worker.worker_number} — "
                f"{timesheet.period_start.isoformat()}..{timesheet.period_end.isoformat()}",
                data={
                    "dedup_key": key,
                    "object_id": str(timesheet.pk),
                    **events.scrub_payload(payload),
                },
            )
            events.broadcast_workforce(company_id, NOTIFY_TIMESHEET_PENDING, payload)
            sent_keys.add(key)
            return sent

        return run_batch(
            model=Timesheet,
            company_id=company_id,
            criteria=criteria,
            row_ids=row_ids,
            handle=handle,
            event=NOTIFY_TIMESHEET_PENDING,
            select_related=("worker",),
        )

    result = run_for_tenants(
        scope=Timesheet.objects.filter(**criteria),
        tenant_limit=int(tenant_limit or DEFAULT_TENANT_BATCH),
        process=process,
        event=NOTIFY_TIMESHEET_PENDING,
    )
    if result.get("processed") or result.get("failed"):
        log.info(
            "workforce_timesheets_pending", extra={"event": NOTIFY_TIMESHEET_PENDING, **result}
        )
    return result


__all__ = [
    "detect_missing_checkouts",
    "detect_worker_absences",
    "notify_expiring_certifications",
    "notify_expiring_worker_documents",
    "notify_pending_timesheet_approvals",
    "refresh_worker_availability",
]
