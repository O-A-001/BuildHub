"""Корҳои даврии модули молия (Phase 7.9).

Се вазифа, ҳамаашон дар навбати ``maintenance``:

1. ``notify_overdue_invoices`` — ҳисобномаи пардохтшаванда бо мӯҳлати гузашта;
2. ``notify_budget_thresholds`` — буҷете, ки истифодаи он аз 90% гузашт, ва
   лоиҳае, ки пешбинии он аз буҷет мебарояд (``VAC < 0``);
3. ``refresh_finance_analytics`` — гарм кардани кэши ``portfolio``.

*** ЧАРО ЁРИДИҲАНДАҲО АЗ ``apps.construction.tasks_maintenance`` ***

Ҳастаи механикӣ (лаҳзаи корӣ, дафтари идемпотентӣ, батчи tenant, қулфи сатрӣ)
дар Phase 5 навишта ва бо тест мустаҳкам шудааст, ва Phase 6 маҳз ҳаминро
reuse кард. Нусхабардорӣ маънои ду ҳақиқат дошт: ислоҳи дарси марзи нимашаб
танҳо дар як нусха мемонд.

*** ДАРСИ PHASE 5: ҲАМА ҲИСОБҲОИ САНА АЗ ``resolve_moment(now)`` ***

Ҳеҷ ҷо ``timezone.now()``/``localdate()`` бе ``moment`` даъват намешавад —
вагарна иҷрои 20:30 UTC (01:30-и маҳаллӣ) ду «имрӯз»-и гуногун медид. Ҳатто
``AnalyticsQuery`` ҳамон ``moment``-ро мегирад, то «мӯҳлат гузашт»-и dashboard
ва «мӯҳлат гузашт»-и worker як сана бошанд.

*** ИДЕМПОТЕНТӢ ***

Ҳар се вазифа калиди ҲАРРӮЗА доранд (``<event>:<pk>:<сана>``): ҳисобномаи
мӯҳлатгузашта ва буҷети пуршуда то ҳал шудан бояд ҳар рӯз як бор ёдрас шаванд
— вале ду иҷрои ҳамон рӯз огоҳиномаи дуюм намесозад.

*** ЧАРО ``dedup_key``, НА ``dedupe_key`` ***

Дафтари ``notification_ledger``-и Phase 5 маҳз калиди ``dedup_key``-ро мехонад;
``notifications.notify_finance`` бошад қарордоди худро (``dedupe_key``) дорад.
Ду роҳ қасдан ҷудо мемонанд: вазифаи даврӣ бояд дафтари муштараки Phase 5-ро
бубинад — ҳамон қарори ``procurement/tasks_maintenance``.
"""

from __future__ import annotations

import datetime as dt
import logging
from typing import Any

from celery import shared_task
from django.core.cache import cache
from django.db import OperationalError
from django.db.models import F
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
from . import services_analytics as analytics
from .notifications import (
    APPROVE_INVOICE_PERMISSION,
    MANAGE_BUDGET_PERMISSION,
    MANAGE_INVOICE_PERMISSION,
    permission_holder_ids,
)

log = logging.getLogger("buildhub.finance")

RETRYABLE_ERRORS = (OperationalError, ConnectionError, TimeoutError)

# --- Навъҳои огоҳинома (ҳамон номҳои рӯйдодҳои ``events.py``) ----------------
NOTIFY_INVOICE_OVERDUE = events.INVOICE_OVERDUE
NOTIFY_BUDGET_THRESHOLD = events.BUDGET_THRESHOLD_EXCEEDED
NOTIFY_FORECAST_OVERRUN = events.FORECAST_OVERRUN

#: Тирезаи дафтари калиди ҳаррӯза — ду рӯз кофист ва пурсишро кӯтоҳ мекунад.
DAILY_LEDGER_WINDOW_DAYS = 2

#: Пешфарзҳо (аз settings хонда мешаванд, вале setting-и нав ҲАТМӢ нест).
DEFAULT_ROW_BATCH = 200
DEFAULT_TENANT_BATCH = 100


def _empty() -> dict[str, int]:
    return {"scanned": 0, "processed": 0, "notified": 0, "skipped": 0, "failed": 0}


# =============================================================================
# 1) Ҳисобномаҳои мӯҳлатгузашта
# =============================================================================
@shared_task(
    bind=True,
    name="apps.finance.tasks.notify_overdue_invoices",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def notify_overdue_invoices(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Ҳисобномаи пардохтшаванда бо ``due_date``-и гузашта ва боқимондаи мусбат.

    Ҳолати ҳисобнома ДАСТ НАМЕХӮРАД: «мӯҳлат гузашт» натиҷаи соат аст, на
    қарори бизнес — пардохт метавонад имрӯз ояд ва ҳолат тавассути
    ``recalc_paid_amount`` худаш ҳаракат мекунад (ҳамон қарори
    ``mark_overdue_purchase_orders``). Танҳо огоҳинома + пахши realtime.

    ``disputed`` номзад НЕСТ: он дар ``PAYABLE_INVOICE_STATUSES`` нест — то
    ҳалли баҳс пардохт баста аст ва ёдрасии ҳаррӯза танҳо шовқин мебуд.
    """
    from .models_invoice import PAYABLE_INVOICE_STATUSES, VendorInvoice

    moment = resolve_moment(now)
    today = timezone.localdate(moment)
    since = day_start(moment) - dt.timedelta(days=DAILY_LEDGER_WINDOW_DAYS)
    size = int(batch_size or DEFAULT_ROW_BATCH)

    criteria: dict[str, Any] = {
        "status__in": PAYABLE_INVOICE_STATUSES,
        "due_date__isnull": False,
        "due_date__lt": today,
        # Боқимондаи мусбат: ҳисобномаи пурра пардохтшуда мӯҳлат надорад.
        "total_amount__gt": F("paid_amount"),
    }

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return _empty()
        _sent_ids, sent_keys = notification_ledger(
            company_id=company_id, event=NOTIFY_INVOICE_OVERDUE, since=since
        )
        rows = list(
            VendorInvoice.objects.filter(company_id=company_id, **criteria)
            .order_by("due_date", "pk")
            .values_list("pk", "created_by_id")[:size]
        )
        row_ids = [row[0] for row in rows]
        managers = set(permission_holder_ids(company_id, MANAGE_INVOICE_PERMISSION))
        managers |= set(permission_holder_ids(company_id, APPROVE_INVOICE_PERMISSION))
        wanted = {row[1] for row in rows if row[1] is not None} | managers
        users = recipients_by_id(company_id=company_id, user_ids=wanted)

        def handle(invoice: Any) -> int | None:
            key = f"{NOTIFY_INVOICE_OVERDUE}:{invoice.pk}:{today.isoformat()}"
            if key in sent_keys or notification_key_exists(
                company_id=company_id, event=NOTIFY_INVOICE_OVERDUE, since=since, key=key
            ):
                return None
            recipients = pick_recipients({invoice.created_by_id, *managers}, users)
            if not recipients:
                # Гиранда нест — чизе навишта намешавад; иҷрои фардо ҳамон
                # сатрро аз нав мебинад.
                return None
            outstanding = invoice.total_amount - invoice.paid_amount
            sent = send_notifications(
                company=company,
                recipients=recipients,
                event=NOTIFY_INVOICE_OVERDUE,
                title="Мӯҳлати пардохти ҳисобнома гузашт",
                body=f"{invoice.number} — {invoice.due_date.isoformat()}",
                data={
                    "dedup_key": key,
                    "object_id": str(invoice.pk),
                    "invoice_id": str(invoice.pk),
                    "number": invoice.number,
                    "status": invoice.status,
                    "currency": invoice.currency,
                    "due_date": invoice.due_date.isoformat(),
                    "days_overdue": (today - invoice.due_date).days,
                    "outstanding_amount": str(outstanding),
                },
            )
            events.broadcast_finance(
                company_id, NOTIFY_INVOICE_OVERDUE, events.invoice_payload(invoice)
            )
            sent_keys.add(key)
            return sent

        return run_batch(
            model=VendorInvoice,
            company_id=company_id,
            criteria=criteria,
            row_ids=row_ids,
            handle=handle,
            event=NOTIFY_INVOICE_OVERDUE,
        )

    result = run_for_tenants(
        scope=VendorInvoice.objects.filter(**criteria),
        tenant_limit=int(tenant_limit or DEFAULT_TENANT_BATCH),
        process=process,
        event=NOTIFY_INVOICE_OVERDUE,
    )
    if result.get("processed") or result.get("failed"):
        log.info("finance_invoices_overdue", extra={"event": NOTIFY_INVOICE_OVERDUE, **result})
    return result


# =============================================================================
# 2) Ҳадди буҷет ва пешбинии аз буҷет гузаштан
# =============================================================================
@shared_task(
    bind=True,
    name="apps.finance.tasks.notify_budget_thresholds",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def notify_budget_thresholds(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
    threshold: str | None = None,
) -> dict[str, int]:
    """Буҷети наздик ба ҳад (``actual ≥ 90%``) ва пешбинии барзиёд (``VAC < 0``).

    Ҳарду ҳисоб аз ``services_analytics`` мегиранд — ҳамон формулаҳое, ки
    dashboard нишон медиҳад. Такрори формула ин ҷо маънои онро дошт, ки
    огоҳинома ва экран рӯзе ду рақами гуногун мегӯянд.

    Ду рӯйдоди ҶУДО: ``budget.threshold_exceeded`` (пул аллакай харҷ шуд) ва
    ``forecast.overrun`` (ҳанӯз нашуд, вале ваъдаҳо аз буҷет мегузаранд). Онҳо
    маънои гуногун доранд ва ду калиди дафтари гуногун — вагарна лоиҳае, ки
    ҳарду ҳолатро дорад, танҳо якеро мегирифт.
    """
    from decimal import Decimal

    from .models_budget import ProjectBudget

    moment = resolve_moment(now)
    today = timezone.localdate(moment)
    since = day_start(moment) - dt.timedelta(days=DAILY_LEDGER_WINDOW_DAYS)
    size = int(batch_size or DEFAULT_ROW_BATCH)
    limit = Decimal(threshold) if threshold is not None else analytics.BUDGET_WARNING_THRESHOLD

    criteria: dict[str, Any] = {"status": ProjectBudget.Status.APPROVED}

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return _empty()
        query = analytics.build_query(company_id, now=moment)
        rows = analytics.project_rows(query)
        # ``budget_id -> сатри ҳисобшуда``: ``run_batch`` объекти буҷетро зери
        # қулф аз нав мехонад, вале рақамҳо аллакай як бор ҳисоб шудаанд —
        # ҳеҷ пурсиши иловагӣ дар дохили ҳалқа намемонад.
        by_budget = {row["budget_id"]: row for row in rows if row["budget_id"]}
        candidates = {
            budget_id: row
            for budget_id, row in by_budget.items()
            if Decimal(row["current_budget"]) > 0
            and (
                Decimal(row["actual"]) >= limit * Decimal(row["current_budget"])
                or Decimal(row["vac"]) < 0
            )
        }
        if not candidates:
            return _empty()

        managers = set(permission_holder_ids(company_id, MANAGE_BUDGET_PERMISSION))
        users = recipients_by_id(company_id=company_id, user_ids=managers)
        recipients = pick_recipients(managers, users)
        row_ids = sorted(candidates, key=str)[:size]

        ledgers: dict[str, set[str]] = {}
        for event in (NOTIFY_BUDGET_THRESHOLD, NOTIFY_FORECAST_OVERRUN):
            _ids, keys = notification_ledger(company_id=company_id, event=event, since=since)
            ledgers[event] = keys

        def _send(budget: Any, event: str, row: dict[str, Any], title: str) -> int:
            key = f"{event}:{budget.pk}:{today.isoformat()}"
            if key in ledgers[event] or notification_key_exists(
                company_id=company_id, event=event, since=since, key=key
            ):
                return 0
            sent = send_notifications(
                company=company,
                recipients=recipients,
                event=event,
                title=title,
                body=f"{budget.number} — {row['project_code']}",
                data={
                    "dedup_key": key,
                    "object_id": str(budget.pk),
                    "budget_id": str(budget.pk),
                    "project_id": row["project_id"],
                    "number": budget.number,
                    "currency": row["currency"],
                    "current_total": row["current_budget"],
                    "actual": row["actual"],
                    "committed": row["committed"],
                    "eac": row["eac"],
                    "vac": row["vac"],
                    "variance_percent": row["variance_percent"],
                    "threshold_percent": str(limit * 100),
                },
            )
            ledgers[event].add(key)
            events.broadcast_finance(company_id, event, events.budget_payload(budget))
            return sent

        def handle(budget: Any) -> int | None:
            row = candidates.get(str(budget.pk))
            if row is None:  # pragma: no cover — байни скан ва қулф гум шуд
                return None
            if not recipients:
                return None
            sent = 0
            current = Decimal(row["current_budget"])
            if Decimal(row["actual"]) >= limit * current:
                sent += _send(budget, NOTIFY_BUDGET_THRESHOLD, row, "Ҳадди буҷет гузашт")
            if Decimal(row["vac"]) < 0:
                sent += _send(budget, NOTIFY_FORECAST_OVERRUN, row, "Пешбинии аз буҷет гузаштан")
            return sent or None

        return run_batch(
            model=ProjectBudget,
            company_id=company_id,
            criteria=criteria,
            row_ids=row_ids,
            handle=handle,
            event=NOTIFY_BUDGET_THRESHOLD,
        )

    result = run_for_tenants(
        scope=ProjectBudget.objects.filter(**criteria),
        tenant_limit=int(tenant_limit or DEFAULT_TENANT_BATCH),
        process=process,
        event=NOTIFY_BUDGET_THRESHOLD,
    )
    if result.get("processed") or result.get("failed"):
        log.info("finance_budget_thresholds", extra={"event": NOTIFY_BUDGET_THRESHOLD, **result})
    return result


# =============================================================================
# 3) Гарм кардани кэши analytics
# =============================================================================
@shared_task(
    bind=True,
    name="apps.finance.tasks.refresh_finance_analytics",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def refresh_finance_analytics(
    self,
    *,
    now: dt.datetime | str | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Кэши ``portfolio``-и ҳар ширкатро аз нав ҳисоб мекунад.

    *** ЧАРО ``cache.delete`` ПЕШ АЗ ҲИСОБ ***

    ``portfolio(use_cache=True)`` ҳангоми мавҷудияти калид ФАВРАН
    бармегардад — бе ин тозакунӣ вазифа ҳеҷ гоҳ рақами навро намесохт ва
    танҳо TTL-и кӯҳнаро аз нав мехонд.

    **Идемпотентӣ.** Натиҷа аз ҳолати ҶОРИИ база ҳисоб мешавад ва ҳеҷ сатри
    нав намесозад: ду иҷрои паиҳам ҳамон калиди кэшро бо ҳамон қимат пур
    мекунанд. Ҳар ширкат калиди ҶУДО дорад (``portfolio_cache_key`` ID-и
    ширкатро дар hash дорад) — гарм кардани як tenant ба tenant-и дигар
    ҳеҷ гоҳ нарасад.
    """
    from apps.projects.models import Project

    moment = resolve_moment(now)
    criteria: dict[str, Any] = {"status__in": analytics.PORTFOLIO_PROJECT_STATUSES}
    result = {"tenants": 0, "refreshed": 0, "failed": 0}

    def process(company_id: Any) -> dict[str, int]:
        query = analytics.build_query(company_id, now=moment)
        cache.delete(analytics.portfolio_cache_key(query))
        analytics.portfolio(query, use_cache=True)
        return {"tenants": 1, "refreshed": 1, "failed": 0}

    stats = run_for_tenants(
        scope=Project.objects.filter(**criteria),
        tenant_limit=int(tenant_limit or DEFAULT_TENANT_BATCH),
        process=process,
        event="finance_analytics_refresh",
    )
    for key in result:
        result[key] = stats.get(key, 0)
    result["failed"] = stats.get("failed", 0)
    if result["refreshed"] or result["failed"]:
        log.info(
            "finance_analytics_refreshed", extra={"event": "finance_analytics_refresh", **result}
        )
    return result


__all__ = [
    "notify_budget_thresholds",
    "notify_overdue_invoices",
    "refresh_finance_analytics",
]
