"""Огоҳиномаҳои дохилии модули workforce — рӯйи ``apps.notifications.services``.

Ҳамон қарордоди ``apps/finance/notifications.py`` (Phase 7):

* ``events.py`` пахши якбораи realtime аст; ин ҷо сатри УСТУВОРИ огоҳинома
  сохта мешавад — корбари офлайн пагоҳ ҳам мебинад;
* ИДЕМПОТЕНТӢ: калиди такрорнашаванда дар ``data[dedupe_key]`` аз
  (рӯйдод, объект, нишонаи гузариш) — retry-и Celery ва такрори дархост
  огоҳиномаи дуюм намесозад;
* ``data`` аз ҲАМОН созандаҳои payload-и ``events.py`` мегузарад — корбари
  онлайн ва офлайн як шаклро мебинанд ва ҳарду БЕ PII;
* ``body`` ҲАМЕША холист: матни дохилӣ (сабаби рад, сабаби рухсатӣ) аз
  назорати дастрасии объект намегузарад;
* гиранда ҳамеша аз дарвозаи ``resolve_users`` мегузарад — танҳо узви
  ФАЪОЛИ ҳамин ширкат.

*** ЧАРО ҲАМА ЧИЗ ДАР ``transaction.on_commit`` ***

Огоҳинома ва пахш ФАКТи анҷомёфтаро эълон мекунанд. Агар онҳо дар дохили
транзаксия равон мешуданд, rollback-и баъдӣ сатри огоҳиномаро бекор мекард —
вале пахши WebSocket аллакай рафта буд ва ҳеҷ гоҳ барнамегашт. Бинобар ин
ҲАР даъват ба ``notify_after_commit`` меравад (ҳамон қарори Phase 5/6/7).

*** ЧАРО ``resolve_users``/``permission_holder_ids`` АЗ ``procurement`` ***

Онҳо ба домен вобаста нестанд (узвияти фаъол + дорандаи иҷозат) ва аз Phase 6
бо тест мустаҳкаманд — ҳамон далели ``finance/notifications``.
"""

from __future__ import annotations

import datetime
import logging
from collections.abc import Callable, Iterable, Mapping
from typing import Any, Final

from django.db import transaction

from apps.notifications.models import Notification
from apps.procurement.notifications import permission_holder_ids, resolve_users

from . import events

log = logging.getLogger("buildhub.workforce")

#: Калиди идемпотентӣ дар ``Notification.data``.
DEDUPE_FIELD: Final = "dedupe_key"

#: ``Notification.title`` дар база ``max_length=255`` аст (ниг. Phase 5).
TITLE_MAX_LENGTH: Final = 255

# --- Иҷозатҳое, ки гирандаи пешфарзро муайян мекунанд -------------------------
APPROVE_TIMESHEETS_PERMISSION: Final = "workforce.approve_timesheets"
APPROVE_LEAVE_PERMISSION: Final = "workforce.approve_leave"
MANAGE_ATTENDANCE_PERMISSION: Final = "workforce.manage_attendance"
MANAGE_PERMISSION: Final = "workforce.manage"
MANAGE_TEAMS_PERMISSION: Final = "workforce.manage_teams"
MANAGE_DOCUMENTS_PERMISSION: Final = "workforce.manage_documents"
MANAGE_SITE_ACCESS_PERMISSION: Final = "workforce.manage_site_access"
ASSIGN_PERMISSION: Final = "workforce.assign"

#: Сарлавҳаи кӯтоҳи ҳар рӯйдод — ягона матни статикӣ.
EVENT_LABELS: Final[Mapping[str, str]] = {
    events.WORKER_ASSIGNED: "Корманд ба лоиҳа таъин шуд",
    events.WORKER_ASSIGNMENT_ENDED: "Таъиноти корманд анҷом ёфт",
    events.ATTENDANCE_MISSING_CHECKOUT: "Check-out сабт нашудааст",
    events.ATTENDANCE_ABSENCE_DETECTED: "Ғоибии эҳтимолӣ ошкор шуд",
    events.TIMESHEET_SUBMITTED: "Varaqaи корвақт пешниҳод шуд",
    events.TIMESHEET_APPROVAL_REQUIRED: "Varaqaи корвақт тасдиқ мехоҳад",
    events.TIMESHEET_REJECTED: "Varaqaи корвақт рад шуд",
    events.OVERTIME_APPROVAL_REQUIRED: "Изофакорӣ тасдиқ мехоҳад",
    events.LEAVE_SUBMITTED: "Дархости рухсатӣ пешниҳод шуд",
    events.LEAVE_APPROVED: "Рухсатӣ тасдиқ шуд",
    events.LEAVE_REJECTED: "Рухсатӣ рад шуд",
    events.CERTIFICATION_EXPIRING: "Мӯҳлати сертификат ба охир мерасад",
    events.CERTIFICATION_EXPIRED: "Мӯҳлати сертификат гузашт",
    events.WORKER_DOCUMENT_EXPIRING: "Мӯҳлати ҳуҷҷати корманд ба охир мерасад",
    events.WORKER_DOCUMENT_EXPIRED: "Мӯҳлати ҳуҷҷати корманд гузашт",
    events.SITE_ACCESS_BLOCKED: "Дастрасӣ ба объект баста шуд",
    events.TEAM_ASSIGNMENT_CHANGED: "Таъиноти даста тағйир ёфт",
}


# =============================================================================
# Ёридиҳандаҳо
# =============================================================================
def _marker_text(value: Any) -> str:
    """Нишонаи гузаришро ба сатри устувор табдил медиҳад (``None`` -> «-»)."""
    if value is None:
        return "-"
    if isinstance(value, (datetime.datetime, datetime.date, datetime.time)):
        return value.isoformat()
    return str(value)


def dedupe_key(event: str, entity_id: Any, marker: Any = None) -> str:
    """Калиди такрорнашавандаи як ҳодиса."""
    return f"{event}:{entity_id}:{_marker_text(marker)}"


def _truncate(value: str) -> str:
    return value if len(value) <= TITLE_MAX_LENGTH else value[: TITLE_MAX_LENGTH - 1] + "…"


def _title(event: str, subject: str) -> str:
    label = EVENT_LABELS[event]
    return _truncate(f"{label}: {subject}") if subject else label


def _unique_recipients(recipients: Iterable[Any], *, actor: Any = None) -> list[Any]:
    """Такрор ва худи иҷрокунандаро мебарорад; тартиби устувор."""
    actor_pk = getattr(actor, "pk", None)
    seen: dict[Any, Any] = {}
    for recipient in recipients or ():
        pk = getattr(recipient, "pk", None)
        if pk is None or pk == actor_pk or pk in seen:
            continue
        seen[pk] = recipient
    return [seen[pk] for pk in sorted(seen, key=str)]


# =============================================================================
# Ҳастаи умумӣ — идемпотентӣ дар як пурсиш барои ҳамаи гирандагон
# =============================================================================
def notify_workforce(
    *,
    company: Any,
    event: str,
    entity_id: Any,
    recipients: Iterable[Any],
    subject: str = "",
    marker: Any = None,
    data: Mapping[str, Any] | None = None,
    actor: Any = None,
) -> list[Notification]:
    """Огоҳиномаи идемпотентиро барои як гурӯҳи гирандагон месозад."""
    if event not in events.EVENTS:
        raise ValueError(f"unknown workforce event: {event!r}")
    targets = _unique_recipients(recipients, actor=actor)
    if not targets:
        return []

    from apps.notifications import services as notification_services

    key = dedupe_key(event, entity_id, marker)
    payload = events.scrub_payload(data)
    payload[DEDUPE_FIELD] = key
    payload["event"] = event

    delivered = set(
        Notification.objects.filter(
            company=company,
            type=event,
            recipient__in=targets,
            **{f"data__{DEDUPE_FIELD}": key},
        ).values_list("recipient_id", flat=True)
    )
    title = _title(event, subject)
    created: list[Notification] = []
    for recipient in targets:
        if recipient.pk in delivered:
            continue
        created.append(
            notification_services.notify(
                company=company,
                recipient=recipient,
                type=event,
                title=title,
                body="",  # қасдан холӣ — ниг. docstring-и модул
                data=dict(payload),
            )
        )
    return created


# =============================================================================
# Васлкунандаи умумӣ — ҳамеша ПАС аз commit
# =============================================================================
def _emit_now(
    instance: Any,
    event: str,
    *,
    payload_builder: Callable[[Any], dict[str, Any]],
    subject: str,
    recipient_ids: Iterable[Any],
    marker: Any,
    actor: Any,
) -> None:
    """Пахш + огоҳинома + webhook дар як даъват; ҳамааш best-effort."""
    payload = payload_builder(instance)
    events.broadcast_workforce(instance.company_id, event, payload)
    try:
        notify_workforce(
            company=instance.company,
            event=event,
            entity_id=instance.pk,
            recipients=resolve_users(instance.company, recipient_ids),
            subject=subject,
            marker=marker,
            data=payload,
            actor=actor,
        )
    except Exception:
        log.debug("workforce_notify_failed", extra={"workforce_event": event})
    _publish_webhook(instance, event, payload, marker)


def _publish_webhook(instance: Any, event: str, payload: Mapping[str, Any], marker: Any) -> None:
    """Ҳамон рӯйдодро ба муҳаррики webhook мефиристад.

    Бе ``on_commit``-и дуюм: ``_emit_now`` ҳамеша callback-и
    ``notify_after_commit`` аст.

    *** ДИҚҚАТ: PII ***

    ``worker_ref`` ба ҲАР payload-и workforce ``display_name`` (ном ва насаби
    корманд) мегузорад. Барои ҳамкори дохилӣ ин зарур аст, вале ба сервери
    БЕГОНА рафта наметавонад. Филтр ин ҷо ТАКРОР НАМЕШАВАД — он дар
    ``apps/integrations/hooks.py::EXTERNAL_DENY_KEYS_BY_DOMAIN`` як ҷои
    марказӣ аст ва тести ошкор дорад; нусхаи дуюм ҳатман аз он дур мешуд.
    """
    try:
        from apps.integrations.hooks import publish_domain_event

        publish_domain_event(
            instance.company,
            event,
            payload,
            dedupe=(instance.pk, marker, getattr(instance, "row_version", None)),
        )
    except Exception:
        log.warning("workforce_webhook_failed", extra={"workforce_event": event})


def notify_after_commit(
    instance: Any,
    event: str,
    *,
    payload_builder: Callable[[Any], dict[str, Any]],
    subject: str,
    recipient_ids: Iterable[Any],
    marker: Any = None,
    actor: Any = None,
) -> None:
    """Даъвати ``_emit_now``-ро ба ПАС аз commit мегузаронад.

    Идентификаторҳои гиранда ҲОЗИР ҳисоб мешаванд (ҳанӯз дар транзаксия), вале
    худи фиристодан пас аз commit — ҳамон қарордоди Phase 7.
    """
    frozen_ids = sorted({pk for pk in recipient_ids if pk is not None}, key=str)
    transaction.on_commit(
        lambda: _emit_now(
            instance,
            event,
            payload_builder=payload_builder,
            subject=subject,
            recipient_ids=frozen_ids,
            marker=marker,
            actor=actor,
        )
    )


# =============================================================================
# Васлкунандаҳои домен (даъват аз ``services_*``)
# =============================================================================
def emit_assignment(assignment: Any, event: str, *, actor: Any = None) -> None:
    """Таъинот: худи корманд (агар user дошта бошад) + масъулони таъинот."""
    recipients = set(permission_holder_ids(assignment.company_id, ASSIGN_PERMISSION))
    user_id = getattr(assignment.worker, "user_id", None)
    if user_id is not None:
        recipients.add(user_id)
    notify_after_commit(
        assignment,
        event,
        payload_builder=events.assignment_payload,
        subject=str(assignment.worker.worker_number),
        recipient_ids=recipients,
        # Ҳолати нав нишонаи гузариш аст: active ва completed ду калиди гуногун.
        marker=assignment.status,
        actor=actor,
    )


def emit_team_assignment(assignment: Any, *, actor: Any = None) -> None:
    recipients = permission_holder_ids(assignment.company_id, MANAGE_TEAMS_PERMISSION)
    notify_after_commit(
        assignment,
        events.TEAM_ASSIGNMENT_CHANGED,
        payload_builder=events.team_assignment_payload,
        subject="",
        recipient_ids=recipients,
        marker=assignment.status,
        actor=actor,
    )


def emit_timesheet(timesheet: Any, event: str, *, actor: Any = None) -> None:
    """Varaqa: тасдиқталаб -> тасдиқкунандагон; натиҷа -> муаллиф."""
    if event in {events.TIMESHEET_SUBMITTED, events.TIMESHEET_APPROVAL_REQUIRED}:
        recipients: Iterable[Any] = permission_holder_ids(
            timesheet.company_id, APPROVE_TIMESHEETS_PERMISSION
        )
    else:
        recipients = {timesheet.created_by_id}
    notify_after_commit(
        timesheet,
        event,
        payload_builder=events.timesheet_payload,
        subject=str(timesheet.worker.worker_number),
        recipient_ids=recipients,
        marker=timesheet.status,
        actor=actor,
    )


def emit_overtime(overtime: Any, event: str, *, actor: Any = None) -> None:
    recipients = permission_holder_ids(overtime.company_id, APPROVE_TIMESHEETS_PERMISSION)
    notify_after_commit(
        overtime,
        event,
        payload_builder=events.overtime_payload,
        subject=str(overtime.worker.worker_number),
        recipient_ids=recipients,
        marker=overtime.status,
        actor=actor,
    )


def emit_leave(leave: Any, event: str, *, actor: Any = None) -> None:
    """Рухсатӣ: пешниҳод -> тасдиқкунандагон; натиҷа -> муаллиф + худи корманд."""
    if event == events.LEAVE_SUBMITTED:
        recipients = set(permission_holder_ids(leave.company_id, APPROVE_LEAVE_PERMISSION))
    else:
        recipients = {leave.created_by_id}
        user_id = getattr(leave.worker, "user_id", None)
        if user_id is not None:
            recipients.add(user_id)
    notify_after_commit(
        leave,
        event,
        payload_builder=events.leave_payload,
        subject=str(leave.worker.worker_number),
        recipient_ids=recipients,
        marker=leave.status,
        actor=actor,
    )


__all__ = [
    "APPROVE_LEAVE_PERMISSION",
    "APPROVE_TIMESHEETS_PERMISSION",
    "ASSIGN_PERMISSION",
    "DEDUPE_FIELD",
    "EVENT_LABELS",
    "MANAGE_ATTENDANCE_PERMISSION",
    "MANAGE_DOCUMENTS_PERMISSION",
    "MANAGE_PERMISSION",
    "MANAGE_SITE_ACCESS_PERMISSION",
    "MANAGE_TEAMS_PERMISSION",
    "dedupe_key",
    "emit_assignment",
    "emit_leave",
    "emit_overtime",
    "emit_team_assignment",
    "emit_timesheet",
    "notify_after_commit",
    "notify_workforce",
    "permission_holder_ids",
    "resolve_users",
]
