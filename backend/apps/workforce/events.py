"""Рӯйдодҳои realtime-и модули workforce (Phase 8.9).

Ҳамон қарордоди ``apps/finance/events.py`` (Phase 7) ва
``apps/construction/events.py`` (Phase 5):

* қабати ТРАНСПОРТ — аз моделҳо ҳеҷ чиз import намекунад; маълумот ҳамчун
  ``payload`` меояд ва ин ҷо танҳо филтр ва пахш мешавад;
* пахш BEST-EFFORT аст — афтидани қабати каналҳо (Redis) дархости кориро
  вайрон намекунад;
* payload филтри РӮЙХАТИ САФЕД дорад — гурӯҳи ``company.<id>`` ба ҲАМАИ
  узвҳои ширкат мерасад.

*** PII — ҚОИДАИ САХТТАРИНИ ИН ДОМЕН ***

Феҳристи кормандон PII дорад (телефон, email, санаи таваллуд, суроға,
рақами сертификат). Ба payload-и оммавӣ ТАНҲО се майдони ҳувият роҳ доранд:
``*_id``, ``worker_number`` ва ``display_name`` — маҳз ҳамонҳое, ки
``__str__``-и моделҳо низ истифода мебаранд (ниг. ``models_worker``).
``certificate_number``, ``personal_phone``, ``reason`` ва ҲАР матни озоди
дигар дар рӯйхати сафед НЕСТАНД ва ҳеҷ гоҳ илова намешаванд.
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

#: Навъи «лифофа». Channels аз он номи методи consumer-ро ҳосил мекунад
#: (``type.replace(".", "_")``) — consumer БОЯД методи ``workforce_event``
#: дошта бошад, вагарна dispatch пайвастагиро мекушад.
EVENT_TYPE: Final = "workforce.event"

#: Номи методи consumer — ҲОСИЛШУДА, то қарордод ҳеҷ гоҳ ҷудо нашавад.
CONSUMER_HANDLER: Final = EVENT_TYPE.replace(".", "_")

#: Ҳамон гурӯҳи tenant, ки ``NotificationConsumer`` ҳангоми пайвастшавӣ
#: ба он ҳамроҳ мешавад.
GROUP_PREFIX: Final = "company."


def group_for(company_id: Any) -> str:
    """Номи гурӯҳи WebSocket-и як ширкат."""
    return f"{GROUP_PREFIX}{company_id}"


# =============================================================================
# Луғати рӯйдодҳо (§80)
# =============================================================================
WORKER_ASSIGNED: Final = "workforce.worker.assigned"
WORKER_ASSIGNMENT_ENDED: Final = "workforce.worker.assignment_ended"

ATTENDANCE_MISSING_CHECKOUT: Final = "workforce.attendance.missing_checkout"
ATTENDANCE_ABSENCE_DETECTED: Final = "workforce.attendance.absence_detected"

TIMESHEET_SUBMITTED: Final = "workforce.timesheet.submitted"
TIMESHEET_APPROVAL_REQUIRED: Final = "workforce.timesheet.approval_required"
TIMESHEET_REJECTED: Final = "workforce.timesheet.rejected"

OVERTIME_APPROVAL_REQUIRED: Final = "workforce.overtime.approval_required"

LEAVE_SUBMITTED: Final = "workforce.leave.submitted"
LEAVE_APPROVED: Final = "workforce.leave.approved"
LEAVE_REJECTED: Final = "workforce.leave.rejected"

CERTIFICATION_EXPIRING: Final = "workforce.certification.expiring"
CERTIFICATION_EXPIRED: Final = "workforce.certification.expired"

WORKER_DOCUMENT_EXPIRING: Final = "workforce.worker_document.expiring"
WORKER_DOCUMENT_EXPIRED: Final = "workforce.worker_document.expired"

SITE_ACCESS_BLOCKED: Final = "workforce.site_access.blocked"

TEAM_ASSIGNMENT_CHANGED: Final = "workforce.team.assignment_changed"

ASSIGNMENT_EVENTS: Final[frozenset[str]] = frozenset(
    {WORKER_ASSIGNED, WORKER_ASSIGNMENT_ENDED, TEAM_ASSIGNMENT_CHANGED}
)
ATTENDANCE_EVENTS: Final[frozenset[str]] = frozenset(
    {ATTENDANCE_MISSING_CHECKOUT, ATTENDANCE_ABSENCE_DETECTED}
)
TIMESHEET_EVENTS: Final[frozenset[str]] = frozenset(
    {TIMESHEET_SUBMITTED, TIMESHEET_APPROVAL_REQUIRED, TIMESHEET_REJECTED}
)
OVERTIME_EVENTS: Final[frozenset[str]] = frozenset({OVERTIME_APPROVAL_REQUIRED})
LEAVE_EVENTS: Final[frozenset[str]] = frozenset({LEAVE_SUBMITTED, LEAVE_APPROVED, LEAVE_REJECTED})
COMPLIANCE_EVENTS: Final[frozenset[str]] = frozenset(
    {
        CERTIFICATION_EXPIRING,
        CERTIFICATION_EXPIRED,
        WORKER_DOCUMENT_EXPIRING,
        WORKER_DOCUMENT_EXPIRED,
        SITE_ACCESS_BLOCKED,
    }
)

#: Манбаи ЯГОНАИ ҳақиқат — frontend аз ҳамин рӯйхат router месозад.
EVENTS: Final[frozenset[str]] = (
    ASSIGNMENT_EVENTS
    | ATTENDANCE_EVENTS
    | TIMESHEET_EVENTS
    | OVERTIME_EVENTS
    | LEAVE_EVENTS
    | COMPLIANCE_EVENTS
)


# =============================================================================
# Филтри payload — рӯйхати САФЕД (на сиёҳ; ниг. docstring-и модул)
# =============================================================================
ALLOWED_PAYLOAD_KEYS: Final[frozenset[str]] = frozenset(
    {
        "event",
        # Ҳувияти иҷозатдодашуда (ниг. docstring-и модул — БЕ PII)
        "worker_number",
        "display_name",
        "number",
        "code",
        "name",
        "title",
        # Ҳолат ва таснифот (аз ``TextChoices``, на вуруди корбар)
        "status",
        "from_status",
        "to_status",
        "employment_type",
        "source",
        "kind",
        "severity",
        "scope",
        "document_type",
        "leave_kind",
        "certification_code",
        "trade_code",
        "team_code",
        # Ададҳо
        "worked_minutes",
        "overtime_minutes",
        "regular_minutes",
        "late_minutes",
        "early_leave_minutes",
        "break_minutes",
        "minutes",
        "allocation_percent",
        "days",
        "days_left",
        "days_overdue",
        "count",
        "members",
        # Санаҳо
        "date",
        "start_date",
        "end_date",
        "period_start",
        "period_end",
        "issued_date",
        "expiry_date",
        "check_in",
        "check_out",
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
    """Қиматро ба шакли барои JSON/msgpack бехатар табдил медиҳад.

    Объекти ношинос ба ``str(...)`` табдил ДОДА НАМЕШАВАД — ``__str__``-и
    модел роҳи маъмултарини ихроҷи матни дохилист; чунин қимат партофта
    мешавад (ҳамон қарори Phase 5/6/7).
    """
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
            log.debug("workforce_payload_key_dropped", extra={"payload_key": name})
            continue
        coerced = _coerce(value)
        if coerced is _DROPPED:
            log.debug("workforce_payload_value_dropped", extra={"payload_key": name})
            continue
        clean[name] = coerced
    return clean


# =============================================================================
# Payload-и доменҳо — ЯГОНА таъриф барои пахш ва ``data``-и огоҳинома
# =============================================================================
def worker_ref(worker: Any) -> dict[str, Any]:
    """Се майдони иҷозатдодашудаи ҳувияти корманд — ва ҲЕҶ чизи дигар."""
    return {
        "worker_id": worker.pk,
        "worker_number": worker.worker_number,
        "display_name": worker.display_name,
    }


def assignment_payload(assignment: Any) -> dict[str, Any]:
    """Таъиноти корманд; ``reason``-и гузариш ҚАСДАН нест (матни озод)."""
    return {
        **worker_ref(assignment.worker),
        "assignment_id": assignment.pk,
        "project_id": assignment.project_id,
        "task_id": assignment.task_id,
        "trade_id": assignment.trade_id,
        "status": assignment.status,
        "start_date": assignment.start_date,
        "end_date": assignment.end_date,
        "allocation_percent": assignment.allocation_percent,
    }


def team_assignment_payload(assignment: Any) -> dict[str, Any]:
    return {
        "team_assignment_id": assignment.pk,
        "team_id": assignment.team_id,
        "project_id": assignment.project_id,
        "status": assignment.status,
        "start_date": assignment.start_date,
        "end_date": assignment.end_date,
        "members": len(assignment.members_snapshot or []),
    }


def attendance_payload(record: Any) -> dict[str, Any]:
    return {
        **worker_ref(record.worker),
        "attendance_id": record.pk,
        "project_id": record.project_id,
        "shift_id": record.shift_id,
        "date": record.date,
        "status": record.status,
        "source": record.source,
        "check_in": record.check_in,
        "check_out": record.check_out,
        "worked_minutes": record.worked_minutes,
        "overtime_minutes": record.overtime_minutes,
    }


def timesheet_payload(timesheet: Any) -> dict[str, Any]:
    return {
        **worker_ref(timesheet.worker),
        "timesheet_id": timesheet.pk,
        "period_start": timesheet.period_start,
        "period_end": timesheet.period_end,
        "status": timesheet.status,
        "regular_minutes": timesheet.regular_minutes,
        "overtime_minutes": timesheet.overtime_minutes,
    }


def overtime_payload(overtime: Any) -> dict[str, Any]:
    """``reason`` ҚАСДАН нест — матни озоди муаллиф."""
    return {
        **worker_ref(overtime.worker),
        "overtime_id": overtime.pk,
        "date": overtime.date,
        "minutes": overtime.minutes,
        "status": overtime.status,
    }


def leave_payload(leave: Any) -> dict[str, Any]:
    """``reason`` ҚАСДАН нест — сабаби рухсатӣ маълумоти шахсист."""
    return {
        **worker_ref(leave.worker),
        "leave_id": leave.pk,
        "leave_type_id": leave.leave_type_id,
        "leave_kind": leave.leave_type.kind if leave.leave_type_id else "",
        "start_date": leave.start_date,
        "end_date": leave.end_date,
        "status": leave.status,
    }


def certification_payload(certification: Any) -> dict[str, Any]:
    """``certificate_number`` ҚАСДАН нест — PII (ниг. ``models_qualification``)."""
    return {
        **worker_ref(certification.worker),
        "certification_id": certification.pk,
        "certification_type_id": certification.certification_type_id,
        "certification_code": certification.certification_type.code
        if certification.certification_type_id
        else "",
        "issued_date": certification.issued_date,
        "expiry_date": certification.expiry_date,
    }


# =============================================================================
# Пахш
# =============================================================================
def broadcast_workforce(
    company_id: Any, event: str, payload: Mapping[str, Any] | None = None
) -> None:
    """Рӯйдоди workforce-ро ба гурӯҳи ``company.<company_id>`` мефиристад.

    Best-effort: ҳеҷ хатои қабати каналҳо ба даъваткунанда намерасад.
    """
    if event not in EVENTS:
        # Хатои барномасозист, на садама — пахш бекор намешавад, вале сабт
        # мемонад, то номи хатонавишт хомӯш гум нашавад.
        log.warning("workforce_event_unknown", extra={"workforce_event": event})
    try:
        from asgiref.sync import async_to_sync
        from channels.layers import get_channel_layer

        layer = get_channel_layer()
        if layer is None:
            return
        async_to_sync(layer.group_send)(
            group_for(company_id),
            # ``event`` ПАС аз spread — payload номи рӯйдодро иваз карда наметавонад.
            {"type": EVENT_TYPE, "payload": {**scrub_payload(payload), "event": event}},
        )
    except Exception:
        log.debug("workforce_broadcast_failed", extra={"workforce_event": event})


__all__ = [
    "ALLOWED_PAYLOAD_KEYS",
    "ASSIGNMENT_EVENTS",
    "ATTENDANCE_ABSENCE_DETECTED",
    "ATTENDANCE_EVENTS",
    "ATTENDANCE_MISSING_CHECKOUT",
    "CERTIFICATION_EXPIRED",
    "CERTIFICATION_EXPIRING",
    "COMPLIANCE_EVENTS",
    "CONSUMER_HANDLER",
    "EVENTS",
    "EVENT_TYPE",
    "GROUP_PREFIX",
    "LEAVE_APPROVED",
    "LEAVE_EVENTS",
    "LEAVE_REJECTED",
    "LEAVE_SUBMITTED",
    "OVERTIME_APPROVAL_REQUIRED",
    "OVERTIME_EVENTS",
    "SITE_ACCESS_BLOCKED",
    "TEAM_ASSIGNMENT_CHANGED",
    "TIMESHEET_APPROVAL_REQUIRED",
    "TIMESHEET_EVENTS",
    "TIMESHEET_REJECTED",
    "TIMESHEET_SUBMITTED",
    "WORKER_ASSIGNED",
    "WORKER_ASSIGNMENT_ENDED",
    "WORKER_DOCUMENT_EXPIRED",
    "WORKER_DOCUMENT_EXPIRING",
    "assignment_payload",
    "attendance_payload",
    "broadcast_workforce",
    "certification_payload",
    "group_for",
    "is_allowed_key",
    "leave_payload",
    "overtime_payload",
    "scrub_payload",
    "team_assignment_payload",
    "timesheet_payload",
    "worker_ref",
]
