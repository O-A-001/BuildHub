"""Рӯйдодҳои realtime-и модули сохтмон — пахш ба гурӯҳи WebSocket-и ширкат.

*** ЧАРО ИН ФАЙЛ АЗ МОДЕЛҲО ЧИЗЕ IMPORT НАМЕКУНАД ***

Ин қабати ТРАНСПОРТ аст: луғати номи рӯйдодҳо ва як функсияи фиристодан, бас.
Ҳар import-и модел онро ба ҳалқаи import (``models.py`` -> ``services_*`` ->
``events``) наздик мекунад ва барои санҷиши воҳидӣ база талаб мекард. Ҳамаи
маълумот аз даъваткунанда ҳамчун ``payload`` меояд.

*** ЧАРО ПАХШ BEST-EFFORT АСТ ***

Ҳамон қарордоди ``apps/properties/events.py``: набудан ё афтидани қабати
каналҳо (Redis) НАБОЯД дархости кориро вайрон кунад. Прораб вазифаро мебандад
— ин амал бояд иҷро шавад ҳатто агар ҳеҷ кас дар он лаҳза dashboard накушода
бошад. Бинобар ин ҳар истисно фурӯ бурда ва танҳо сабт мешавад.

*** ЧАРО PAYLOAD ФИЛТРИ РӮЙХАТИ САФЕД ДОРАД ***

Гурӯҳи ``company.<id>`` ба ҲАМАИ узвҳои пайвастшудаи ширкат мерасад — новобаста
аз он ки корбар ба ин лоиҳа дастрасӣ дорад ё не (``NotificationConsumer`` танҳо
узвияти фаъолро талаб мекунад, на иҷозати сатҳи лоиҳаро). Бинобар ин дар payload
ТАНҲО идентификатор, ҳолат ва НОМИ объект иҷозат дода мешавад; матни дохилӣ
(тавсиф, сабаби бастан, сабаби рад, шарҳ, шартҳои қабул) ҳеҷ гоҳ намеравад.

Филтр маҳз рӯйхати САФЕД аст, на сиёҳ: рӯйхати сиёҳ ҳар майдони наверо, ки касе
дар оянда илова мекунад, худ ба худ мегузаронд ва ихроҷи маълумот хомӯш рӯй
медод. Бо рӯйхати сафед калиди нав танҳо бо қарори ошкоро дар ҳамин файл
мегузарад.

*** ЧАРО ``Decimal`` БА САТР ТАБДИЛ МЕШАВАД, НА БА ``float`` ***

Дар prod қабати каналҳо Redis + msgpack аст: ``Decimal``, ``UUID`` ва ``date``
серияликунонӣ намешаванд ва ``group_send`` бо ``TypeError`` меафтод. ``float(...)``
роҳи ҳал нест — фоизи иҷро ва маблағ бо хатои дуӣ ба dashboard мерафт
(``0.1 + 0.2``). Бинобар ин ``Decimal`` ҳамчун САТРИ ДАҚИҚ мераваду сарисатр.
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

#: Навъи «лифофа»-и паём. Channels аз он номи методи consumer-ро ҳосил мекунад
#: тавассути ``type.replace(".", "_")`` (ниг. ``channels/consumer.py``), яъне
#: consumer БОЯД методи ``construction_event`` дошта бошад — вагарна dispatch бо
#: ``ValueError: No handler for message type`` пайвастагиро мекушад.
EVENT_TYPE: Final = "construction.event"

#: Номи методе, ки consumer бояд дошта бошад. Ҳосилшуда, на дастнавис — то
#: тағйири ``EVENT_TYPE`` ва интизории consumer ҳеҷ гоҳ аз ҳам ҷудо нашаванд.
CONSUMER_HANDLER: Final = EVENT_TYPE.replace(".", "_")

#: Префикси гурӯҳи tenant. Ҳамон гурӯҳе, ки ``NotificationConsumer`` ҳангоми
#: пайвастшавӣ ба он ҳамроҳ мешавад — ягона сарҳади изолятсияи tenant дар
#: realtime.
GROUP_PREFIX: Final = "company."


def group_for(company_id: Any) -> str:
    """Номи гурӯҳи WebSocket-и як ширкат."""
    return f"{GROUP_PREFIX}{company_id}"


# =============================================================================
# Луғати рӯйдодҳо (§19)
# =============================================================================
# Ҳамаи номҳо бо ``construction.`` сар мешаванд, то дар як гурӯҳи ширкат бо
# рӯйдодҳои ``inventory.*`` ва ``notification`` омехта нашаванд.

TASK_CREATED: Final = "construction.task.created"
TASK_ASSIGNED: Final = "construction.task.assigned"
TASK_UPDATED: Final = "construction.task.updated"
TASK_BLOCKED: Final = "construction.task.blocked"
TASK_COMPLETED: Final = "construction.task.completed"
TASK_VERIFIED: Final = "construction.task.verified"

DAILY_REPORT_SUBMITTED: Final = "construction.daily_report.submitted"
DAILY_REPORT_APPROVED: Final = "construction.daily_report.approved"
DAILY_REPORT_REJECTED: Final = "construction.daily_report.rejected"

PROGRESS_UPDATED: Final = "construction.progress.updated"
PROGRESS_APPROVED: Final = "construction.progress.approved"

INSPECTION_SCHEDULED: Final = "construction.inspection.scheduled"
INSPECTION_FAILED: Final = "construction.inspection.failed"
INSPECTION_PASSED: Final = "construction.inspection.passed"

DEFECT_CREATED: Final = "construction.defect.created"
DEFECT_ASSIGNED: Final = "construction.defect.assigned"
DEFECT_RESOLVED: Final = "construction.defect.resolved"
DEFECT_VERIFIED: Final = "construction.defect.verified"
DEFECT_REOPENED: Final = "construction.defect.reopened"

DOCUMENT_REVIEW_REQUESTED: Final = "construction.document.review_requested"
DOCUMENT_APPROVED: Final = "construction.document.approved"
DOCUMENT_ISSUED: Final = "construction.document.issued"

MILESTONE_AT_RISK: Final = "construction.milestone.at_risk"
MILESTONE_ACHIEVED: Final = "construction.milestone.achieved"
MILESTONE_MISSED: Final = "construction.milestone.missed"

TASK_EVENTS: Final[frozenset[str]] = frozenset(
    {TASK_CREATED, TASK_ASSIGNED, TASK_UPDATED, TASK_BLOCKED, TASK_COMPLETED, TASK_VERIFIED}
)
DAILY_REPORT_EVENTS: Final[frozenset[str]] = frozenset(
    {DAILY_REPORT_SUBMITTED, DAILY_REPORT_APPROVED, DAILY_REPORT_REJECTED}
)
PROGRESS_EVENTS: Final[frozenset[str]] = frozenset({PROGRESS_UPDATED, PROGRESS_APPROVED})
INSPECTION_EVENTS: Final[frozenset[str]] = frozenset(
    {INSPECTION_SCHEDULED, INSPECTION_FAILED, INSPECTION_PASSED}
)
DEFECT_EVENTS: Final[frozenset[str]] = frozenset(
    {DEFECT_CREATED, DEFECT_ASSIGNED, DEFECT_RESOLVED, DEFECT_VERIFIED, DEFECT_REOPENED}
)
DOCUMENT_EVENTS: Final[frozenset[str]] = frozenset(
    {DOCUMENT_REVIEW_REQUESTED, DOCUMENT_APPROVED, DOCUMENT_ISSUED}
)
MILESTONE_EVENTS: Final[frozenset[str]] = frozenset(
    {MILESTONE_AT_RISK, MILESTONE_ACHIEVED, MILESTONE_MISSED}
)

#: Ҳамаи рӯйдодҳои модул. Frontend аз ҳамин рӯйхат router месозад, бинобар ин
#: он манбаи ЯГОНАИ ҳақиқат аст — ҳеҷ ҷои дигар номи рӯйдодро сатрӣ нанависед.
EVENTS: Final[frozenset[str]] = (
    TASK_EVENTS
    | DAILY_REPORT_EVENTS
    | PROGRESS_EVENTS
    | INSPECTION_EVENTS
    | DEFECT_EVENTS
    | DOCUMENT_EVENTS
    | MILESTONE_EVENTS
)


# =============================================================================
# Филтри payload
# =============================================================================

#: Калидҳои иҷозатдодашуда (ба ғайр аз қоидаи пасванди ``_id``/``_ids``).
#: Ҳар банд қасдан бе матни озод аст — ниг. docstring-и модул.
ALLOWED_PAYLOAD_KEYS: Final[frozenset[str]] = frozenset(
    {
        "event",
        # Ҳувият ва рамзҳои хондашаванда
        "code",
        "short_code",
        "number",
        "document_number",
        "revision_code",
        # Номи объект — ягона матне, ки иҷозат дорад
        "name",
        "title",
        # Ҳолат ва таснифот (ҳамаашон аз ``TextChoices``, на вуруди корбар)
        "status",
        "from_status",
        "to_status",
        "decision",
        "result",
        "severity",
        "priority",
        "category",
        "role",
        "method",
        "shift",
        "inspection_type",
        "doc_type",
        "discipline",
        # Ададҳо
        "percent",
        "previous_percent",
        "delta_percent",
        "attempt",
        "count",
        "reopened_count",
        "critical_count",
        "failed_count",
        "days_late",
        # Парчамҳо
        "is_critical",
        "passed",
        # Санаҳо
        "report_date",
        "planned_date",
        "actual_date",
        "due_date",
        "scheduled_at",
        "occurred_at",
    }
)

#: Пасвандҳое, ки ҳамеша иҷозат доранд: идентификатор маълумоти ҳассос нест ва
#: бе он frontend наметавонад сатрро нав кунад.
_ID_SUFFIXES: Final = ("_id", "_ids")


def is_allowed_key(key: str) -> bool:
    """Оё чунин калид ба payload-и оммавии ширкат роҳ дорад."""
    return key in ALLOWED_PAYLOAD_KEYS or key.endswith(_ID_SUFFIXES)


class _Dropped:
    """Нишонаи «қимат серияликунонӣ намешавад» — аз ``None`` фарқ мекунад."""


_DROPPED: Final = _Dropped()


def _coerce(value: Any) -> Any:
    """Қиматро ба шакли барои JSON/msgpack бехатар табдил медиҳад.

    Объекти ношинос ба ``str(...)`` табдил ДОДА НАМЕШАВАД: ``str(model)``-и
    аксари моделҳо ``__str__``-и худро бо матни дохилӣ бармегардонад ва маҳз
    ҳамин роҳи маъмултарини ихроҷи маълумот мебуд. Чунин қимат партофта мешавад.
    """
    if value is None or isinstance(value, (bool, int, float, str)):
        return value
    if isinstance(value, Decimal):
        # Сатри дақиқ — ниг. docstring-и модул.
        return str(value)
    if isinstance(value, uuid.UUID):
        return str(value)
    if isinstance(value, (datetime.datetime, datetime.date, datetime.time)):
        return value.isoformat()
    if isinstance(value, Mapping):
        return scrub_payload(value)
    if isinstance(value, (set, frozenset)):
        # Тартиб бо ``str`` — маҷмӯа тартиб надорад ва бе ин санҷиши баробарӣ
        # дар тест ва cache-и frontend ноустувор мешуд.
        return [
            item for item in (_coerce(v) for v in sorted(value, key=str)) if item is not _DROPPED
        ]
    if isinstance(value, (list, tuple)):
        return [item for item in (_coerce(v) for v in value) if item is not _DROPPED]
    return _DROPPED


def scrub_payload(payload: Mapping[str, Any] | None) -> dict[str, Any]:
    """Payload-ро то калидҳои иҷозатдодашуда маҳдуд ва ба JSON мувофиқ мекунад.

    Ҳамон функсия ҳам барои пахши realtime ва ҳам барои ``data``-и огоҳинома
    кор мекунад — ду филтри ҷудогона ҳатман аз ҳам дур мешуданд.
    """
    if not payload:
        return {}
    clean: dict[str, Any] = {}
    for key, value in payload.items():
        name = str(key)
        if not is_allowed_key(name):
            log.debug("construction_payload_key_dropped", extra={"payload_key": name})
            continue
        coerced = _coerce(value)
        if coerced is _DROPPED:
            log.debug("construction_payload_value_dropped", extra={"payload_key": name})
            continue
        clean[name] = coerced
    return clean


# =============================================================================
# Payload-и доменҳо
# =============================================================================
# Ин ҷо ЯГОНА таърифи payload барои ҳар домен аст: ҳам пахши realtime ва ҳам
# ``data``-и огоҳинома аз ҳамин функсияҳо мехонанд. Бе ин ду рӯйхати майдон ба
# вуҷуд меомад ва frontend барои ЯК ҳодиса ду шакли гуногун мегирифт — вобаста
# аз он ки корбар онлайн буд ё паёмро баъд аз воридшавӣ мехонад.
#
# Функсияҳо модел import НАМЕКУНАНД — танҳо хосиятро мехонанд, бинобар ин қабати
# транспорт аз реестри Django мустақил мемонад (ниг. docstring-и модул).
# Табдили ``Decimal``/``UUID``/сана ва филтри калид дертар, дар
# ``scrub_payload`` рӯй медиҳад.


def task_payload(task: Any) -> dict[str, Any]:
    return {
        "task_id": task.pk,
        "project_id": task.project_id,
        "wbs_node_id": task.wbs_node_id,
        "location_id": task.location_id,
        "status": task.status,
        "priority": task.priority,
    }


def daily_report_payload(report: Any) -> dict[str, Any]:
    return {
        "report_id": report.pk,
        "project_id": report.project_id,
        "status": report.status,
        "report_date": report.report_date,
        "shift": report.shift,
    }


def progress_payload(update: Any) -> dict[str, Any]:
    return {
        "progress_id": update.pk,
        "project_id": update.project_id,
        "wbs_node_id": update.wbs_node_id,
        "task_id": update.task_id,
        "status": update.status,
        "percent": update.percent,
        "previous_percent": update.previous_percent,
        "delta_percent": update.delta_percent,
    }


def inspection_payload(inspection: Any) -> dict[str, Any]:
    return {
        "inspection_id": inspection.pk,
        "project_id": inspection.project_id,
        "location_id": inspection.location_id,
        "status": inspection.status,
        "inspection_type": inspection.inspection_type,
        "scheduled_at": inspection.scheduled_at,
        "reopened_count": inspection.reopened_count,
    }


def defect_payload(defect: Any) -> dict[str, Any]:
    return {
        "defect_id": defect.pk,
        "project_id": defect.project_id,
        "location_id": defect.location_id,
        "short_code": defect.short_code,
        "status": defect.status,
        "severity": defect.severity,
        "priority": defect.priority,
        "category": defect.category,
        "due_date": defect.due_date,
        "reopened_count": defect.reopened_count,
    }


def document_payload(document: Any) -> dict[str, Any]:
    return {
        "document_id": document.pk,
        "project_id": document.project_id,
        "revision_id": document.current_revision_id,
        "document_number": document.document_number,
        "status": document.status,
        "doc_type": document.doc_type,
        "discipline": document.discipline,
    }


def milestone_payload(milestone: Any) -> dict[str, Any]:
    return {
        "milestone_id": milestone.pk,
        "project_id": milestone.project_id,
        "code": milestone.code,
        "status": milestone.status,
        "planned_date": milestone.planned_date,
        "actual_date": milestone.actual_date,
        "is_critical": milestone.is_critical,
    }


# =============================================================================
# Пахш
# =============================================================================


def broadcast_construction(
    company_id: Any, event: str, payload: Mapping[str, Any] | None = None
) -> None:
    """Рӯйдоди сохтмонро ба гурӯҳи ``company.<company_id>`` мефиристад.

    Best-effort: ҳеҷ хатои қабати каналҳо ба даъваткунанда намерасад.
    """
    if event not in EVENTS:
        # Хатои барномасозӣ, на садамаи инфрасохтор. Пахш бекор НАМЕШАВАД (беҳтар
        # аст, ки паём расад), вале дар лог ҳамчун огоҳӣ мемонад — вагарна номи
        # хатонавишт хомӯш гум мешуд ва frontend бесабаб «мурда» менамуд.
        log.warning("construction_event_unknown", extra={"construction_event": event})
    try:
        from asgiref.sync import async_to_sync
        from channels.layers import get_channel_layer

        layer = get_channel_layer()
        if layer is None:
            return
        async_to_sync(layer.group_send)(
            group_for(company_id),
            # ``event`` ПАС аз spread гузошта мешавад: payload-и тасодуфан
            # дорои калиди ``event`` набояд номи рӯйдодро иваз кунад.
            {"type": EVENT_TYPE, "payload": {**scrub_payload(payload), "event": event}},
        )
    except Exception:
        log.debug("construction_broadcast_failed", extra={"construction_event": event})
