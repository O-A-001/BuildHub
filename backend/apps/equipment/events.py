"""Рӯйдодҳои realtime-и модули таҷҳизот (Phase 6.9, §18.7).

Ҳамон қарордоди ``apps/procurement/events.py``: қабати транспорт, пахши
best-effort, филтри рӯйхати САФЕД, ``Decimal`` ҳамчун сатри дақиқ.

Ба чор рӯйдоди §18.7 як рӯйдоди иловагии ``equipment.assigned`` дохил
шудааст: супориши 6.9 васли ошкорои «assign»-ро талаб мекунад ва экрани
кушодаи диспетчер бояд таъинро зинда бинад — вагарна рӯйхати «дастрас»
то refresh дурӯғ мемонд.
"""

from __future__ import annotations

import datetime
import logging
import uuid
from collections.abc import Mapping
from decimal import Decimal
from typing import Any, Final

log = logging.getLogger("buildhub.events")

# =============================================================================
# Қарордоди транспорт
# =============================================================================

#: Consumer БОЯД методи ``equipment_event`` дошта бошад (ниг. procurement).
EVENT_TYPE: Final = "equipment.event"
CONSUMER_HANDLER: Final = EVENT_TYPE.replace(".", "_")
GROUP_PREFIX: Final = "company."


def group_for(company_id: Any) -> str:
    """Номи гурӯҳи WebSocket-и як ширкат."""
    return f"{GROUP_PREFIX}{company_id}"


# =============================================================================
# Луғати рӯйдодҳо (§18.7 + ``equipment.assigned`` — ниг. docstring)
# =============================================================================
MAINTENANCE_DUE: Final = "equipment.maintenance_due"
MAINTENANCE_OVERDUE: Final = "equipment.maintenance_overdue"
ASSIGNMENT_OVERDUE: Final = "equipment.assignment_overdue"
DOWNTIME_STARTED: Final = "equipment.downtime_started"
ASSIGNED: Final = "equipment.assigned"

MAINTENANCE_EVENTS: Final[frozenset[str]] = frozenset({MAINTENANCE_DUE, MAINTENANCE_OVERDUE})
ASSIGNMENT_EVENTS: Final[frozenset[str]] = frozenset({ASSIGNMENT_OVERDUE, ASSIGNED})
DOWNTIME_EVENTS: Final[frozenset[str]] = frozenset({DOWNTIME_STARTED})

#: Манбаи ЯГОНАИ ҳақиқат — frontend аз ҳамин рӯйхат router месозад.
EVENTS: Final[frozenset[str]] = MAINTENANCE_EVENTS | ASSIGNMENT_EVENTS | DOWNTIME_EVENTS


# =============================================================================
# Филтри payload — рӯйхати САФЕД
# =============================================================================
ALLOWED_PAYLOAD_KEYS: Final[frozenset[str]] = frozenset(
    {
        "event",
        # Ҳувият ва рамзҳои хондашаванда
        "code",
        "name",
        "number",
        # Ҳолат ва таснифот
        "status",
        "from_status",
        "to_status",
        "severity",
        "kind",
        "ownership",
        "meter_type",
        # Ададҳо (Decimal -> сатри дақиқ)
        "meter_value",
        "next_due_meter",
        "hours",
        "count",
        "days_overdue",
        "days_left",
        # Санаҳо
        "started_at",
        "ended_at",
        "expected_return_at",
        "returned_at",
        "next_due_at",
        "scheduled_at",
    }
)

_ID_SUFFIXES: Final = ("_id", "_ids")


def is_allowed_key(key: str) -> bool:
    """Оё чунин калид ба payload-и оммавии ширкат роҳ дорад."""
    return key in ALLOWED_PAYLOAD_KEYS or key.endswith(_ID_SUFFIXES)


class _Dropped:
    """Нишонаи «қимат серияликунонӣ намешавад» — аз ``None`` фарқ мекунад."""


_DROPPED: Final = _Dropped()


def _coerce(value: Any) -> Any:
    """Қиматро JSON/msgpack-бехатар мекунад; объекти ношинос партофта мешавад."""
    if value is None or isinstance(value, (bool, int, float, str)):
        return value
    if isinstance(value, (Decimal, uuid.UUID)):
        return str(value)
    if isinstance(value, (datetime.datetime, datetime.date, datetime.time)):
        return value.isoformat()
    if isinstance(value, Mapping):
        return scrub_payload(value)
    if isinstance(value, (set, frozenset)):
        return [
            item for item in (_coerce(v) for v in sorted(value, key=str)) if item is not _DROPPED
        ]
    if isinstance(value, (list, tuple)):
        return [item for item in (_coerce(v) for v in value) if item is not _DROPPED]
    return _DROPPED


def scrub_payload(payload: Mapping[str, Any] | None) -> dict[str, Any]:
    """Payload-ро то калидҳои иҷозатдодашуда маҳдуд ва JSON-бехатар мекунад."""
    if not payload:
        return {}
    clean: dict[str, Any] = {}
    for key, value in payload.items():
        name = str(key)
        if not is_allowed_key(name):
            log.debug("equipment_payload_key_dropped", extra={"payload_key": name})
            continue
        coerced = _coerce(value)
        if coerced is _DROPPED:
            log.debug("equipment_payload_value_dropped", extra={"payload_key": name})
            continue
        clean[name] = coerced
    return clean


# =============================================================================
# Payload-и доменҳо
# =============================================================================
def equipment_payload(equipment: Any) -> dict[str, Any]:
    return {
        "equipment_id": equipment.pk,
        "category_id": equipment.category_id,
        "project_id": equipment.current_project_id,
        "code": equipment.code,
        "name": equipment.name,
        "status": equipment.status,
    }


def assignment_payload(assignment: Any) -> dict[str, Any]:
    return {
        "assignment_id": assignment.pk,
        "equipment_id": assignment.equipment_id,
        "project_id": assignment.project_id,
        "task_id": assignment.task_id,
        "responsible_id": assignment.responsible_id,
        "status": assignment.status,
        "started_at": assignment.started_at,
        "expected_return_at": assignment.expected_return_at,
    }


def downtime_payload(downtime: Any) -> dict[str, Any]:
    return {
        "downtime_id": downtime.pk,
        "equipment_id": downtime.equipment_id,
        "status": downtime.status,
        "severity": downtime.severity,
        "started_at": downtime.started_at,
        "ended_at": downtime.ended_at,
    }


def maintenance_plan_payload(plan: Any) -> dict[str, Any]:
    return {
        "maintenance_plan_id": plan.pk,
        "equipment_id": plan.equipment_id,
        "kind": plan.kind,
        "next_due_at": plan.next_due_at,
        "next_due_meter": plan.next_due_meter,
    }


# =============================================================================
# Пахш
# =============================================================================
def broadcast_equipment(
    company_id: Any, event: str, payload: Mapping[str, Any] | None = None
) -> None:
    """Рӯйдоди таҷҳизотро ба гурӯҳи ``company.<company_id>`` мефиристад.

    Best-effort: ҳеҷ хатои қабати каналҳо ба даъваткунанда намерасад.
    """
    if event not in EVENTS:
        log.warning("equipment_event_unknown", extra={"equipment_event": event})
    try:
        from asgiref.sync import async_to_sync
        from channels.layers import get_channel_layer

        layer = get_channel_layer()
        if layer is None:
            return
        async_to_sync(layer.group_send)(
            group_for(company_id),
            {"type": EVENT_TYPE, "payload": {**scrub_payload(payload), "event": event}},
        )
    except Exception:
        log.debug("equipment_broadcast_failed", extra={"equipment_event": event})
