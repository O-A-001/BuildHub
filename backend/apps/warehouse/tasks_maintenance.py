"""Корҳои даврии модули анбор (Phase 6.9).

Ду вазифа: захираи кам/тамомшуда ва партияҳои мӯҳлаташон наздик. Ҳамон
қарордоди Phase 5 (ниг. docstring-и ``apps/procurement/tasks_maintenance.py``):
ёридиҳандаҳо аз ``apps.construction.tasks_maintenance`` reuse мешаванд ва
ҲАМА ҳисобҳои сана аз ``resolve_moment(now)`` мераванд — дарси марзи нимашаб.

*** ИДЕМПОТЕНТӢ ***

* ``notify_low_stock`` — дафтари ``Notification``; калиди ЯКБОРА
  ``<event>:<material_id>`` дар тирезаи lookback: то ҳал нашудани норасоӣ
  такрор танҳо садо мебуд (пас аз пуркунӣ ва афтиши нав калид нав мешавад,
  зеро тиреза мегузарад);
* ``notify_expiring_batches`` — калиди ЯКБОРА ``<event>:<batch_id>`` дар
  тирезаи ``lead + 1`` рӯз.

*** ЧАРО ``notify_low_stock`` БЕ ҚУЛФИ САТРӢ ***

Вазифа ҳолати ҳеҷ сатрро иваз намекунад — номзадҳо ҶАМЪҲОИ ҳисобшудаанд
(GROUP BY material), на сатрҳои ҷадвал, ва «сатре барои қулф» вуҷуд надорад.
Идемпотентӣ пурра аз дафтари огоҳинома меояд (ҳамон кафолати Phase 5:
ду ҷараёни ДАҚИҚАН ҳамзамон метавонанд такрор созанд, retry-и пайдарпай не).
"""

from __future__ import annotations

import datetime as dt
import logging
from typing import Any

from celery import shared_task
from django.conf import settings
from django.db import OperationalError
from django.db.models import F, Q, Sum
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
    tenant_ids,
)

from . import events

log = logging.getLogger("buildhub.warehouse")

RETRYABLE_ERRORS = (OperationalError, ConnectionError, TimeoutError)

# --- Навъҳои огоҳинома (номҳои рӯйдодҳои §18.7) ------------------------------
NOTIFY_STOCK_LOW = events.STOCK_LOW
NOTIFY_STOCK_OUT = events.STOCK_OUT
NOTIFY_EXPIRY_NEAR = events.STOCK_EXPIRY_NEAR

# --- Пешфарзҳо ---------------------------------------------------------------
DEFAULT_LOW_STOCK_LOOKBACK_DAYS = 7
DEFAULT_EXPIRY_LEAD_DAYS = 30

#: Гирандагони пешфарз — дорандагони идораи анбор.
MANAGE_PERMISSION = "warehouse.manage"


def _setting(name: str, default: int) -> int:
    return int(getattr(settings, name, default))


def _manager_ids(company_id: Any) -> set[Any]:
    from .notifications import permission_holder_ids

    return permission_holder_ids(company_id, MANAGE_PERMISSION)


# =============================================================================
# 1) Захираи кам/тамомшуда
# =============================================================================
@shared_task(
    bind=True,
    name="apps.warehouse.tasks.notify_low_stock",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def notify_low_stock(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Маводи аз ``reorder_level`` поин афтидаро ёдрас мекунад.

    Номзад — маводи дорои остона, ки ҷамъи ``quantity_on_hand``-и ҳамаи
    slot-ҳояш аз остона камтар аст: ``total == 0`` → ``stock.out``,
    ``0 < total < reorder_level`` → ``stock.low``. Ҳисоб пурра дар SQL
    (GROUP BY + HAVING) — аз шумораи slot вобаста нест.
    """
    from .models_stock import StockItem

    moment = resolve_moment(now)
    lookback = _setting("WAREHOUSE_LOW_STOCK_LOOKBACK_DAYS", DEFAULT_LOW_STOCK_LOOKBACK_DAYS)
    since = day_start(moment) - dt.timedelta(days=lookback)
    size = int(batch_size or 200)

    scope = StockItem.objects.filter(material__reorder_level__isnull=False)

    def process(company_id: Any) -> dict[str, int]:
        stats = {"scanned": 0, "processed": 0, "notified": 0, "skipped": 0, "failed": 0}
        company = company_of(company_id)
        if company is None:
            return stats
        low_ids, low_keys = notification_ledger(
            company_id=company_id, event=NOTIFY_STOCK_LOW, since=since
        )
        out_ids, out_keys = notification_ledger(
            company_id=company_id, event=NOTIFY_STOCK_OUT, since=since
        )
        # Маводи аллакай огоҳишуда (дар тирезаи lookback) аз номзадҳо ХОРИҶ
        # мешавад — вагарна ҳамон 200 сатри аввал ҷойҳои батчро ишғол мекарда,
        # маводи №201+ ҳеҷ гоҳ навбат намегирифт (гуруснагӣ берун аз batch).
        # Истисно аз рӯи рӯйдоди ҶОРӢ: гузариши low→out бояд боз огоҳӣ диҳад.
        already_notified = Q(total__lte=0, material_id__in=out_ids) | Q(
            total__gt=0, material_id__in=low_ids
        )
        rows = list(
            StockItem.objects.filter(company_id=company_id, material__reorder_level__isnull=False)
            .values("material_id", "material__sku", "material__reorder_level")
            .annotate(total=Sum("quantity_on_hand"))
            .filter(total__lt=F("material__reorder_level"))
            .exclude(already_notified)
            .order_by("material_id")[:size]
        )
        stats["scanned"] = len(rows)
        managers = _manager_ids(company_id)
        users = recipients_by_id(company_id=company_id, user_ids=managers)

        for row in rows:
            try:
                material_id = row["material_id"]
                total = row["total"] or 0
                event = NOTIFY_STOCK_OUT if total <= 0 else NOTIFY_STOCK_LOW
                keys = out_keys if event == NOTIFY_STOCK_OUT else low_keys
                key = f"{event}:{material_id}"
                if key in keys or notification_key_exists(
                    company_id=company_id, event=event, since=since, key=key
                ):
                    stats["skipped"] += 1
                    continue
                recipients = pick_recipients(managers, users)
                data = {
                    "dedup_key": key,
                    "object_id": str(material_id),
                    "material_id": str(material_id),
                    "sku": row["material__sku"],
                    "on_hand": str(total),
                    "reorder_level": str(row["material__reorder_level"]),
                }
                sent = send_notifications(
                    company=company,
                    recipients=recipients,
                    event=event,
                    title="Захира тамом шуд" if total <= 0 else "Захира кам шуд",
                    body=row["material__sku"],
                    data=data,
                )
                events.broadcast_warehouse(
                    company_id,
                    event,
                    events.stock_level_payload(
                        material_id=material_id,
                        on_hand=total,
                        reorder_level=row["material__reorder_level"],
                    ),
                )
                keys.add(key)
                stats["processed"] += 1
                stats["notified"] += sent
            except Exception:
                stats["failed"] += 1
                log.warning(
                    "warehouse_low_stock_row_failed",
                    extra={"company_id": str(company_id)},
                    exc_info=True,
                )
        return stats

    result = {"scanned": 0, "processed": 0, "notified": 0, "skipped": 0, "failed": 0}
    for company_id in tenant_ids(scope, limit=int(tenant_limit or 100)):
        try:
            part = process(company_id)
            for key, value in part.items():
                result[key] = result.get(key, 0) + value
        except Exception:
            result["failed"] += 1
            log.warning(
                "warehouse_low_stock_tenant_failed",
                extra={"company_id": str(company_id)},
                exc_info=True,
            )
    if result.get("processed") or result.get("failed"):
        log.info("warehouse_low_stock", extra={"event": NOTIFY_STOCK_LOW, **result})
    return result


# =============================================================================
# 2) Партияҳои мӯҳлаташон наздик
# =============================================================================
@shared_task(
    bind=True,
    name="apps.warehouse.tasks.notify_expiring_batches",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def notify_expiring_batches(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Партияҳои OK бо мӯҳлати дар 30 рӯз мегузаштаро ёдрас мекунад.

    Танҳо партияе, ки ҲОЛО захира дорад — партияи холӣ огоҳии бардурӯғ
    медод. Калид ЯКБОРА дар тирезаи ``lead + 1`` рӯз.
    """
    from .models_stock import StockBatch

    moment = resolve_moment(now)
    today = timezone.localdate(moment)
    lead = _setting("WAREHOUSE_EXPIRY_LEAD_DAYS", DEFAULT_EXPIRY_LEAD_DAYS)
    since = day_start(moment) - dt.timedelta(days=lead + 1)
    size = int(batch_size or 200)

    criteria: dict[str, Any] = {
        "quality_status": StockBatch.QualityStatus.OK,
        "expiry_date__isnull": False,
        "expiry_date__gte": today,
        "expiry_date__lte": today + dt.timedelta(days=lead),
    }

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return {"scanned": 0, "processed": 0, "notified": 0, "skipped": 0, "failed": 0}
        sent_ids, sent_keys = notification_ledger(
            company_id=company_id, event=NOTIFY_EXPIRY_NEAR, since=since
        )
        rows = list(
            StockBatch.objects.filter(company_id=company_id, **criteria)
            .exclude(pk__in=sent_ids)
            .annotate(on_hand=Sum("stock_items__quantity_on_hand"))
            .filter(on_hand__gt=0)
            .order_by("expiry_date", "pk")
            .values_list("pk", flat=True)[:size]
        )
        managers = _manager_ids(company_id)
        users = recipients_by_id(company_id=company_id, user_ids=managers)

        def handle(batch: Any) -> int | None:
            key = f"{NOTIFY_EXPIRY_NEAR}:{batch.pk}"
            if key in sent_keys or notification_key_exists(
                company_id=company_id, event=NOTIFY_EXPIRY_NEAR, since=since, key=key
            ):
                return None
            # Дар дохили қулф аз нав санҷида мешавад: партия метавонист байни
            # сканкунӣ ва қулф холӣ шуда бошад.
            on_hand = batch.stock_items.aggregate(total=Sum("quantity_on_hand"))["total"] or 0
            if on_hand <= 0:
                return None
            recipients = pick_recipients(managers, users)
            if not recipients:
                return None
            days_left = (batch.expiry_date - today).days
            sent = send_notifications(
                company=company,
                recipients=recipients,
                event=NOTIFY_EXPIRY_NEAR,
                title="Мӯҳлати партия наздик аст",
                body=f"{batch.batch_number} — {batch.expiry_date.isoformat()}",
                data={
                    "dedup_key": key,
                    "object_id": str(batch.pk),
                    "batch_id": str(batch.pk),
                    "material_id": str(batch.material_id),
                    "batch_number": batch.batch_number,
                    "expiry_date": batch.expiry_date.isoformat(),
                    "days_left": days_left,
                    "on_hand": str(on_hand),
                },
            )
            events.broadcast_warehouse(
                company_id,
                NOTIFY_EXPIRY_NEAR,
                {
                    "batch_id": batch.pk,
                    "material_id": batch.material_id,
                    "batch_number": batch.batch_number,
                    "expiry_date": batch.expiry_date,
                    "days_left": days_left,
                },
            )
            return sent

        return run_batch(
            model=StockBatch,
            company_id=company_id,
            criteria=criteria,
            row_ids=rows,
            handle=handle,
            event=NOTIFY_EXPIRY_NEAR,
        )

    result = run_for_tenants(
        scope=StockBatch.objects.filter(**criteria).filter(Q(stock_items__quantity_on_hand__gt=0)),
        tenant_limit=int(tenant_limit or 100),
        process=process,
        event=NOTIFY_EXPIRY_NEAR,
    )
    if result.get("processed") or result.get("failed"):
        log.info("warehouse_expiring_batches", extra={"event": NOTIFY_EXPIRY_NEAR, **result})
    return result
