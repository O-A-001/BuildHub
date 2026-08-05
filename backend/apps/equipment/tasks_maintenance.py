"""Корҳои даврии модули таҷҳизот (Phase 6.9).

Ду вазифа: баргардониҳои дермонда ва хизматрасонии расида/гузашта. Ҳамон
қарордоди Phase 5 (ниг. docstring-и ``apps/procurement/tasks_maintenance.py``):
ёридиҳандаҳо аз ``apps.construction.tasks_maintenance`` reuse мешаванд ва
ҲАМА ҳисобҳои сана аз ``resolve_moment(now)`` мераванд — дарси марзи нимашаб.

*** ИДЕМПОТЕНТӢ ***

* ``notify_overdue_equipment_returns`` — калиди ҲАРРӮЗА
  ``<event>:<assignment_id>:<сана>``: то баргардонидан ҳар рӯз ёдрас
  мешавад (ҳамон мантиқи ``notify_overdue_defects``-и Phase 5). Ҳолати
  таъин ДАСТ НАМЕХӮРАД — «дер шуд» натиҷаи соат аст ва баргардонӣ дари
  хидматии худро дорад (``return_equipment``);
* ``notify_due_maintenance`` — ду рӯйдод: ``maintenance_due`` (то мӯҳлат
  camtar аз lead рӯз, калиди ЯКБОРА) ва ``maintenance_overdue`` (мӯҳлат
  гузашт, калиди ҲАРРӮЗА).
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

log = logging.getLogger("buildhub.equipment")

RETRYABLE_ERRORS = (OperationalError, ConnectionError, TimeoutError)

# --- Навъҳои огоҳинома (номҳои рӯйдодҳои §18.7) ------------------------------
NOTIFY_ASSIGNMENT_OVERDUE = events.ASSIGNMENT_OVERDUE
NOTIFY_MAINTENANCE_DUE = events.MAINTENANCE_DUE
NOTIFY_MAINTENANCE_OVERDUE = events.MAINTENANCE_OVERDUE

# --- Пешфарзҳо ---------------------------------------------------------------
DEFAULT_MAINTENANCE_LEAD_DAYS = 7
DAILY_LEDGER_WINDOW_DAYS = 2

#: Гирандагони пешфарз — ҳамон дорандагони идораи анбор (қарори W3:
#: таҷҳизот дороии анбор аст ва коди нави permission сохта намешавад).
MANAGE_PERMISSION = "warehouse.manage"


def _setting(name: str, default: int) -> int:
    return int(getattr(settings, name, default))


def _manager_ids(company_id: Any) -> set[Any]:
    from .notifications import permission_holder_ids

    return permission_holder_ids(company_id, MANAGE_PERMISSION)


# =============================================================================
# 1) Баргардониҳои дермонда — ҲАРРӮЗА то ҳал
# =============================================================================
@shared_task(
    bind=True,
    name="apps.equipment.tasks.notify_overdue_equipment_returns",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def notify_overdue_equipment_returns(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Таъинҳои фаъоли аз ``expected_return_at`` гузаштаро ёдрас мекунад."""
    from .models_equipment import EquipmentAssignment

    moment = resolve_moment(now)
    today = timezone.localdate(moment)
    since = day_start(moment) - dt.timedelta(days=DAILY_LEDGER_WINDOW_DAYS)
    size = int(batch_size or 200)

    criteria: dict[str, Any] = {
        "status": EquipmentAssignment.Status.ACTIVE,
        "expected_return_at__isnull": False,
        "expected_return_at__lt": moment,
    }

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return {"scanned": 0, "processed": 0, "notified": 0, "skipped": 0, "failed": 0}
        _sent_ids, sent_keys = notification_ledger(
            company_id=company_id, event=NOTIFY_ASSIGNMENT_OVERDUE, since=since
        )
        rows = list(
            EquipmentAssignment.objects.filter(company_id=company_id, **criteria)
            .order_by("expected_return_at", "pk")
            .values_list("pk", "responsible_id")[:size]
        )
        row_ids = [row[0] for row in rows]
        wanted = {row[1] for row in rows if row[1] is not None}
        managers = _manager_ids(company_id)
        wanted |= managers
        users = recipients_by_id(company_id=company_id, user_ids=wanted)

        def handle(assignment: Any) -> int | None:
            key = f"{NOTIFY_ASSIGNMENT_OVERDUE}:{assignment.pk}:{today.isoformat()}"
            if key in sent_keys or notification_key_exists(
                company_id=company_id, event=NOTIFY_ASSIGNMENT_OVERDUE, since=since, key=key
            ):
                return None
            recipients = pick_recipients({assignment.responsible_id, *managers}, users)
            if not recipients:
                return None
            days_overdue = (moment - assignment.expected_return_at).days
            sent = send_notifications(
                company=company,
                recipients=recipients,
                event=NOTIFY_ASSIGNMENT_OVERDUE,
                title="Мӯҳлати баргардонии таҷҳизот гузашт",
                body=f"{assignment.equipment.code} — "
                f"{assignment.expected_return_at.date().isoformat()}",
                data={
                    "dedup_key": key,
                    "object_id": str(assignment.pk),
                    "assignment_id": str(assignment.pk),
                    "equipment_id": str(assignment.equipment_id),
                    "project_id": str(assignment.project_id),
                    "expected_return_at": assignment.expected_return_at.isoformat(),
                    "days_overdue": days_overdue,
                },
            )
            events.broadcast_equipment(
                company_id,
                NOTIFY_ASSIGNMENT_OVERDUE,
                events.assignment_payload(assignment),
            )
            return sent

        return run_batch(
            model=EquipmentAssignment,
            company_id=company_id,
            criteria=criteria,
            row_ids=row_ids,
            handle=handle,
            event=NOTIFY_ASSIGNMENT_OVERDUE,
            # ``handle`` коди таҷҳизотро мехонад — бе ин ҳар сатр пурсиши нав.
            select_related=("equipment",),
        )

    result = run_for_tenants(
        scope=EquipmentAssignment.objects.filter(**criteria),
        tenant_limit=int(tenant_limit or 100),
        process=process,
        event=NOTIFY_ASSIGNMENT_OVERDUE,
    )
    if result.get("processed") or result.get("failed"):
        log.info("equipment_returns_overdue", extra={"event": NOTIFY_ASSIGNMENT_OVERDUE, **result})
    return result


# =============================================================================
# 2) Хизматрасонии расида/гузашта
# =============================================================================
@shared_task(
    bind=True,
    name="apps.equipment.tasks.notify_due_maintenance",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def notify_due_maintenance(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Нақшаҳои фаъоли хизматрасониро месанҷад: наздик ё гузашта.

    Номзад — нақшаи фаъоли дорои ``next_due_at``-и то ``имрӯз + lead``.
    Ду рӯйдод: ``maintenance_due`` (ҳанӯз нагузашта — калиди ЯКБОРА дар
    тирезаи lead) ва ``maintenance_overdue`` (гузашта — калиди ҲАРРӮЗА).
    Интервали «ҳар N соат/км» бо хониши ҳисобкунак дар лаҳзаи assign санҷида
    мешавад (``services_equipment.maintenance_due``) — ин ҷо танҳо нақшаҳо.
    """
    from .models_equipment import EquipmentMaintenancePlan

    moment = resolve_moment(now)
    today = timezone.localdate(moment)
    lead = _setting("EQUIPMENT_MAINTENANCE_LEAD_DAYS", DEFAULT_MAINTENANCE_LEAD_DAYS)
    due_since = day_start(moment) - dt.timedelta(days=lead + 1)
    overdue_since = day_start(moment) - dt.timedelta(days=DAILY_LEDGER_WINDOW_DAYS)
    size = int(batch_size or 200)

    horizon = day_start(moment) + dt.timedelta(days=lead + 1)
    criteria: dict[str, Any] = {
        "is_active": True,
        "next_due_at__isnull": False,
        "next_due_at__lt": horizon,
    }

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return {"scanned": 0, "processed": 0, "notified": 0, "skipped": 0, "failed": 0}
        _due_ids, due_keys = notification_ledger(
            company_id=company_id, event=NOTIFY_MAINTENANCE_DUE, since=due_since
        )
        _over_ids, over_keys = notification_ledger(
            company_id=company_id, event=NOTIFY_MAINTENANCE_OVERDUE, since=overdue_since
        )
        rows = list(
            EquipmentMaintenancePlan.objects.filter(company_id=company_id, **criteria)
            .order_by("next_due_at", "pk")
            .values_list("pk", flat=True)[:size]
        )
        managers = _manager_ids(company_id)
        users = recipients_by_id(company_id=company_id, user_ids=managers)

        def handle(plan: Any) -> int | None:
            overdue = plan.next_due_at < moment
            if overdue:
                event = NOTIFY_MAINTENANCE_OVERDUE
                key = f"{event}:{plan.pk}:{today.isoformat()}"
                keys, since = over_keys, overdue_since
            else:
                event = NOTIFY_MAINTENANCE_DUE
                key = f"{event}:{plan.pk}"
                keys, since = due_keys, due_since
            if key in keys or notification_key_exists(
                company_id=company_id, event=event, since=since, key=key
            ):
                return None
            recipients = pick_recipients(managers, users)
            if not recipients:
                return None
            sent = send_notifications(
                company=company,
                recipients=recipients,
                event=event,
                title="Мӯҳлати хизматрасонӣ гузашт"
                if overdue
                else "Мӯҳлати хизматрасонӣ наздик аст",
                body=f"{plan.equipment.code} — {plan.next_due_at.date().isoformat()}",
                data={
                    "dedup_key": key,
                    "object_id": str(plan.pk),
                    "maintenance_plan_id": str(plan.pk),
                    "equipment_id": str(plan.equipment_id),
                    "kind": plan.kind,
                    "next_due_at": plan.next_due_at.isoformat(),
                },
            )
            events.broadcast_equipment(company_id, event, events.maintenance_plan_payload(plan))
            keys.add(key)
            return sent

        return run_batch(
            model=EquipmentMaintenancePlan,
            company_id=company_id,
            criteria=criteria,
            row_ids=rows,
            handle=handle,
            event=NOTIFY_MAINTENANCE_DUE,
            select_related=("equipment",),
        )

    result = run_for_tenants(
        scope=EquipmentMaintenancePlan.objects.filter(**criteria),
        tenant_limit=int(tenant_limit or 100),
        process=process,
        event=NOTIFY_MAINTENANCE_DUE,
    )
    if result.get("processed") or result.get("failed"):
        log.info("equipment_maintenance_due", extra={"event": NOTIFY_MAINTENANCE_DUE, **result})
    return result
