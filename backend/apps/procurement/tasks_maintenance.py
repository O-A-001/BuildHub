"""Корҳои даврии модули таъминот (Phase 6.9, §20-и Phase 5 ҳамчун намуна).

Се вазифа: тамғаи PO-и мӯҳлатгузашта, ёдрасии интиқолҳои интизорӣ ва
ёдрасии тасдиқҳои мунтазир. Ҳамаашон ба навбати ``maintenance`` мераванд ва
ҳамон қарордоди Phase 5-ро доранд: сканкунӣ → батчи tenant → коркарди сатр
дар transaction-и ҷудогона → ҳисобкунакҳо.

*** ЧАРО ЁРИДИҲАНДАҲО АЗ ``apps.construction.tasks_maintenance`` ***

Ҳастаи механикӣ (лаҳзаи корӣ, дафтари идемпотентӣ, батчи tenant, қулфи
сатрӣ) дар Phase 5 навишта ва бо тестҳо мустаҳкам шудааст. Нусхабардорӣ
маънои ду ҳақиқат дошт: ислоҳи дарси марзи нимашаб (commit 2e0b20d) танҳо
дар як нусха мемонд. Import-и ошкоро ҳамон як ҳақиқатро нигоҳ медорад.

*** ДАРСИ PHASE 5: ҲАМА ҲИСОБҲОИ САНА АЗ ``resolve_moment(now)`` ***

Ҳеҷ ҷо ``timezone.now()``/``localdate()`` бе ``moment`` даъват намешавад —
вагарна иҷрои 20:30 UTC (01:30-и маҳаллӣ) ду «имрӯз»-и гуногун медид
(ниг. тести марзи нимашаб дар ``tests/test_phase6_celery.py``).

*** ИДЕМПОТЕНТӢ ***

* ``mark_overdue_purchase_orders`` — дафтари ``AuditEvent`` (ФАКТ бояд сабт
  шавад ҳатто бе гиранда) + огоҳинома; калиди ЯКБОРА ``<action>:<pk>``;
* ``notify_expected_deliveries`` — дафтари ``Notification``; калиди ЯКБОРА
  ``<event>:<schedule_pk>`` дар тирезаи lead;
* ``notify_pending_procurement_approvals`` — калиди ҲАРРӮЗА
  ``<event>:<pk>:<сана>`` — маҳз такрор кор мекунад, вагарна ҳуҷҷати
  мунтазир абадӣ дар рӯйхат мемонд.
"""

from __future__ import annotations

import datetime as dt
import logging
from typing import Any

from celery import shared_task
from django.conf import settings
from django.db import OperationalError
from django.utils import timezone

from apps.construction.tasks_maintenance import (
    audit_key_exists,
    audit_ledger,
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

log = logging.getLogger("buildhub.procurement")

RETRYABLE_ERRORS = (OperationalError, ConnectionError, TimeoutError)

# --- Навъҳои огоҳинома (ҳамон номҳои рӯйдодҳои §18.7) ------------------------
NOTIFY_PO_OVERDUE = events.PO_OVERDUE
NOTIFY_DELIVERY_EXPECTED = events.DELIVERY_EXPECTED
NOTIFY_PR_APPROVAL_PENDING = events.PR_APPROVAL_REQUIRED
NOTIFY_PO_APPROVAL_PENDING = events.PO_APPROVAL_REQUIRED

# --- Action-ҳои audit --------------------------------------------------------
AUDIT_PO_OVERDUE = "purchase_order.overdue"

PO_ENTITY = "purchase_order"

# --- Пешфарзҳо (аз settings хонда мешаванд, вале setting-и нав ҳатмӣ нест) ---
DEFAULT_OVERDUE_LOOKBACK_DAYS = 30
DEFAULT_DELIVERY_LEAD_DAYS = 3
DAILY_LEDGER_WINDOW_DAYS = 2

#: Иҷозате, ки гирандагони пешфарзи огоҳиномаҳои харидро муайян мекунад.
MANAGE_PERMISSION = "procurement.manage"
APPROVE_PERMISSION = "procurement.approve"


def _setting(name: str, default: int) -> int:
    return int(getattr(settings, name, default))


def _overdue_po_statuses() -> tuple[str, ...]:
    from .models_orders import PurchaseOrder

    return (PurchaseOrder.Status.ISSUED, PurchaseOrder.Status.PARTIALLY_DELIVERED)


def _manager_ids(company_id: Any, code: str) -> set[Any]:
    from .notifications import permission_holder_ids

    return permission_holder_ids(company_id, code)


# =============================================================================
# 1) PO-и мӯҳлатгузашта — ТАМҒА (audit + огоҳинома), бе тағйири ҳолат
# =============================================================================
@shared_task(
    bind=True,
    name="apps.procurement.tasks.mark_overdue_purchase_orders",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def mark_overdue_purchase_orders(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """PO-и зинда бо интиқоли нақшавии гузаштаро тамға мезанад.

    Ҳолати PO ДАСТ НАМЕХӮРАД: «дер шуд» натиҷаи соат аст, на қарори бизнес —
    интиқол метавонад фардо расад ва ҳолат тавассути GRN худаш ҳаракат
    мекунад (ҳамон қарори ``mark_overdue_construction_tasks``). Танҳо ФАКТ
    сабт мешавад: сатри audit + огоҳинома + пахши realtime, ҳама дар як
    transaction-и сатрӣ.
    """
    from .models_orders import PurchaseOrder

    moment = resolve_moment(now)
    today = timezone.localdate(moment)
    lookback = _setting("PROCUREMENT_OVERDUE_LOOKBACK_DAYS", DEFAULT_OVERDUE_LOOKBACK_DAYS)
    since = day_start(moment) - dt.timedelta(days=lookback)
    size = int(batch_size or 200)

    criteria: dict[str, Any] = {
        "status__in": _overdue_po_statuses(),
        "delivery_schedules__expected_date__lt": today,
        "delivery_schedules__expected_date__gte": today - dt.timedelta(days=lookback),
    }

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return {"scanned": 0, "processed": 0, "notified": 0, "skipped": 0, "failed": 0}
        marked_ids, marked_keys = audit_ledger(
            company_id=company_id, action=AUDIT_PO_OVERDUE, since=since
        )
        rows = list(
            PurchaseOrder.objects.filter(company_id=company_id, **criteria)
            .exclude(pk__in=marked_ids)
            .order_by("pk")
            .distinct()
            .values_list("pk", "created_by_id")[:size]
        )
        row_ids = [row[0] for row in rows]
        wanted = {row[1] for row in rows if row[1] is not None}
        wanted |= _manager_ids(company_id, MANAGE_PERMISSION)
        users = recipients_by_id(company_id=company_id, user_ids=wanted)
        managers = _manager_ids(company_id, MANAGE_PERMISSION)

        def handle(order: Any) -> int | None:
            from apps.audit import services as audit

            key = f"{AUDIT_PO_OVERDUE}:{order.pk}"
            if key in marked_keys or audit_key_exists(
                company_id=company_id, action=AUDIT_PO_OVERDUE, since=since, key=key
            ):
                return None
            expected = (
                order.delivery_schedules.order_by("expected_date")
                .values_list("expected_date", flat=True)
                .first()
            )
            days_overdue = (today - expected).days if expected else 0
            sent = send_notifications(
                company=company,
                recipients=pick_recipients({order.created_by_id, *managers}, users),
                event=NOTIFY_PO_OVERDUE,
                title="Мӯҳлати фармоиши харид гузашт",
                body=f"{order.number} — {expected.isoformat() if expected else ''}",
                data={
                    "dedup_key": key,
                    "object_id": str(order.pk),
                    "purchase_order_id": str(order.pk),
                    "supplier_id": str(order.supplier_id),
                    "status": order.status,
                    "expected_date": expected.isoformat() if expected else None,
                    "days_overdue": days_overdue,
                },
            )
            audit.record(
                AUDIT_PO_OVERDUE,
                company=company,
                actor=None,
                entity_type=PO_ENTITY,
                entity_id=order.pk,
                entity_label=str(order)[:255],
                new_values={
                    "expected_date": expected.isoformat() if expected else None,
                    "days_overdue": days_overdue,
                    # Ошкоро сабт мешавад, ки ҳолат ДАСТ НАХӮРДААСТ.
                    "status": order.status,
                    "notified": bool(sent),
                },
                reason="Санаи нақшавии интиқол гузашт",
                severity="warning",
                source="system",
                metadata={"dedup_key": key},
            )
            events.broadcast_procurement(
                company_id, events.PO_OVERDUE, events.purchase_order_payload(order)
            )
            marked_keys.add(key)
            return sent

        return run_batch(
            model=PurchaseOrder,
            company_id=company_id,
            criteria=criteria,
            row_ids=row_ids,
            handle=handle,
            event=AUDIT_PO_OVERDUE,
        )

    result = run_for_tenants(
        scope=PurchaseOrder.objects.filter(**criteria),
        tenant_limit=int(tenant_limit or 100),
        process=process,
        event=AUDIT_PO_OVERDUE,
    )
    if result.get("processed") or result.get("failed"):
        log.info("procurement_orders_overdue", extra={"event": AUDIT_PO_OVERDUE, **result})
    return result


# =============================================================================
# 2) Интиқолҳои интизорӣ — ЯКБОРА барои ҳар сатри ҷадвал
# =============================================================================
@shared_task(
    bind=True,
    name="apps.procurement.tasks.notify_expected_deliveries",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def notify_expected_deliveries(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Ба масъулони харид дар бораи интиқолҳои наздик хабар медиҳад.

    Номзад — сатри ҷадвали интиқоли PO-и зинда бо ``expected_date`` дар
    фосилаи ``[имрӯз, имрӯз + lead]``. Калид ЯКБОРА аст: такрори ҳаррӯза дар
    ҳафтаи интизорӣ танҳо садо мебуд.
    """
    from .models_orders import DeliverySchedule

    moment = resolve_moment(now)
    today = timezone.localdate(moment)
    lead = _setting("PROCUREMENT_DELIVERY_LEAD_DAYS", DEFAULT_DELIVERY_LEAD_DAYS)
    since = day_start(moment) - dt.timedelta(days=lead + 1)
    size = int(batch_size or 200)

    criteria: dict[str, Any] = {
        "order__status__in": _overdue_po_statuses(),
        "expected_date__gte": today,
        "expected_date__lte": today + dt.timedelta(days=lead),
    }

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return {"scanned": 0, "processed": 0, "notified": 0, "skipped": 0, "failed": 0}
        sent_ids, sent_keys = notification_ledger(
            company_id=company_id, event=NOTIFY_DELIVERY_EXPECTED, since=since
        )
        rows = list(
            DeliverySchedule.objects.filter(company_id=company_id, **criteria)
            .exclude(pk__in=sent_ids)
            .order_by("expected_date", "pk")
            .values_list("pk", flat=True)[:size]
        )
        managers = _manager_ids(company_id, MANAGE_PERMISSION)
        users = recipients_by_id(company_id=company_id, user_ids=managers)

        def handle(schedule: Any) -> int | None:
            key = f"{NOTIFY_DELIVERY_EXPECTED}:{schedule.pk}"
            if key in sent_keys or notification_key_exists(
                company_id=company_id, event=NOTIFY_DELIVERY_EXPECTED, since=since, key=key
            ):
                return None
            recipients = pick_recipients(managers, users)
            if not recipients:
                # Гиранда нест — чизе навишта намешавад; ҳамин ки масъул
                # пайдо шавад, иҷрои оянда ҳамон сатрро аз нав мебинад.
                return None
            return send_notifications(
                company=company,
                recipients=recipients,
                event=NOTIFY_DELIVERY_EXPECTED,
                title="Интиқоли интизорӣ наздик аст",
                body=f"{schedule.order.number} — {schedule.expected_date.isoformat()}",
                data={
                    "dedup_key": key,
                    "object_id": str(schedule.pk),
                    "delivery_schedule_id": str(schedule.pk),
                    "purchase_order_id": str(schedule.order_id),
                    "expected_date": schedule.expected_date.isoformat(),
                    "days_left": (schedule.expected_date - today).days,
                },
            )

        return run_batch(
            model=DeliverySchedule,
            company_id=company_id,
            criteria=criteria,
            row_ids=rows,
            handle=handle,
            event=NOTIFY_DELIVERY_EXPECTED,
            # ``handle`` рақами фармоишро мехонад — бе ин ҳар сатр пурсиши нав.
            select_related=("order",),
        )

    result = run_for_tenants(
        scope=DeliverySchedule.objects.filter(**criteria),
        tenant_limit=int(tenant_limit or 100),
        process=process,
        event=NOTIFY_DELIVERY_EXPECTED,
    )
    if result.get("processed") or result.get("failed"):
        log.info(
            "procurement_deliveries_expected",
            extra={"event": NOTIFY_DELIVERY_EXPECTED, **result},
        )
    return result


# =============================================================================
# 3) Тасдиқҳои мунтазир — ҲАРРӮЗА то ҳал шудан
# =============================================================================
@shared_task(
    bind=True,
    name="apps.procurement.tasks.notify_pending_procurement_approvals",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def notify_pending_procurement_approvals(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Ба тасдиқкунандагон ҳуҷҷатҳои мунтазирро ёдрас мекунад.

    Ду навъи ҳуҷҷат: PR дар ``in_review`` ва PO дар ``submitted``. Калид
    ҲАРРӮЗА аст (``<event>:<pk>:<сана>``) — маҳз такрор кор мекунад, вагарна
    ҳуҷҷат абадӣ мунтазир мемонд. Гирандагон — дорандагони
    ``procurement.approve``.
    """
    from .models_orders import PurchaseOrder
    from .models_requests import PurchaseRequest

    moment = resolve_moment(now)
    today = timezone.localdate(moment)
    since = day_start(moment) - dt.timedelta(days=DAILY_LEDGER_WINDOW_DAYS)
    size = int(batch_size or 200)

    pr_criteria: dict[str, Any] = {"status": PurchaseRequest.Status.IN_REVIEW}
    po_criteria: dict[str, Any] = {"status": PurchaseOrder.Status.SUBMITTED}

    def process_model(
        company_id: Any,
        company: Any,
        *,
        model: Any,
        criteria: dict[str, Any],
        event: str,
        title: str,
        id_field: str,
    ) -> dict[str, int]:
        _sent_ids, sent_keys = notification_ledger(company_id=company_id, event=event, since=since)
        rows = list(
            model.objects.filter(company_id=company_id, **criteria)
            .order_by("pk")
            .values_list("pk", flat=True)[:size]
        )
        approvers = _manager_ids(company_id, APPROVE_PERMISSION)
        users = recipients_by_id(company_id=company_id, user_ids=approvers)

        def handle(document: Any) -> int | None:
            key = f"{event}:{document.pk}:{today.isoformat()}"
            if key in sent_keys or notification_key_exists(
                company_id=company_id, event=event, since=since, key=key
            ):
                return None
            recipients = pick_recipients(approvers, users)
            if not recipients:
                return None
            return send_notifications(
                company=company,
                recipients=recipients,
                event=event,
                title=title,
                body=document.number,
                data={
                    "dedup_key": key,
                    "object_id": str(document.pk),
                    id_field: str(document.pk),
                    "number": document.number,
                    "status": document.status,
                },
            )

        return run_batch(
            model=model,
            company_id=company_id,
            criteria=criteria,
            row_ids=rows,
            handle=handle,
            event=event,
        )

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        empty = {"scanned": 0, "processed": 0, "notified": 0, "skipped": 0, "failed": 0}
        if company is None:
            return empty
        total = empty
        for part in (
            process_model(
                company_id,
                company,
                model=PurchaseRequest,
                criteria=pr_criteria,
                event=NOTIFY_PR_APPROVAL_PENDING,
                title="Дархости харид тасдиқ мехоҳад",
                id_field="purchase_request_id",
            ),
            process_model(
                company_id,
                company,
                model=PurchaseOrder,
                criteria=po_criteria,
                event=NOTIFY_PO_APPROVAL_PENDING,
                title="Фармоиши харид тасдиқ мехоҳад",
                id_field="purchase_order_id",
            ),
        ):
            for key, value in part.items():
                total[key] = total.get(key, 0) + value
        return total

    # Ҳарду навъи ҳуҷҷат як scope-ро ташкил медиҳанд — иттиҳоди tenant-ҳо.
    from .models_requests import PurchaseRequest as _PR

    limit = int(tenant_limit or 100)
    result = run_for_tenants(
        scope=_PR.objects.filter(**pr_criteria),
        tenant_limit=limit,
        process=process,
        event=NOTIFY_PR_APPROVAL_PENDING,
    )
    # Ширкатҳое, ки ТАНҲО PO-и мунтазир доранд, дар scope-и боло нестанд.
    # «Пӯшида» ТАНҲО ширкатҳоест, ки давраи якум ВОҚЕАН коркард кард — яъне
    # ҳамон буриши детерминистии `tenant_ids(..., limit)`, на пурсиши бемаҳдуд:
    # вагарна ширкати №limit+1 бо PR-и мунтазир на дар давраи якум меафтод,
    # на дар давраи дуюм (истиснои нодуруст = гуруснагии tenant).
    covered = set(tenant_ids(_PR.objects.filter(**pr_criteria), limit=limit))
    from .models_orders import PurchaseOrder as _PO

    extra_scope = _PO.objects.filter(**po_criteria).exclude(company_id__in=covered)
    extra = run_for_tenants(
        scope=extra_scope,
        tenant_limit=limit,
        process=process,
        event=NOTIFY_PO_APPROVAL_PENDING,
    )
    for key, value in extra.items():
        result[key] = result.get(key, 0) + value
    if result.get("processed") or result.get("failed"):
        log.info(
            "procurement_approvals_pending",
            extra={"event": NOTIFY_PR_APPROVAL_PENDING, **result},
        )
    return result
