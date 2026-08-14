"""Огоҳиномаҳои дохилии модули таҷҳизот — рӯйи ``apps.notifications.services``.

Ҳамон қарордоди ``apps/procurement/notifications.py`` (ва Phase 5):
идемпотентӣ бо ``data[dedupe_key]``, ``body`` ҳамеша холӣ, гирандагон аз
дарвозаи узвияти фаъол, payload аз созандаҳои ``events.py``.
"""

from __future__ import annotations

import datetime
import logging
from collections.abc import Callable, Iterable, Mapping
from typing import Any, Final

from django.contrib.auth import get_user_model

from apps.memberships.models import Membership
from apps.notifications import services as notification_services
from apps.notifications.models import Notification

from . import events

__all__ = [
    "DEDUPE_FIELD",
    "EVENT_LABELS",
    "TITLE_MAX_LENGTH",
    "dedupe_key",
    "emit_assignment",
    "emit_downtime",
    "notify_equipment",
    "permission_holder_ids",
    "resolve_users",
]

log = logging.getLogger("buildhub.equipment")

DEDUPE_FIELD: Final = "dedupe_key"
TITLE_MAX_LENGTH: Final = 255

EVENT_LABELS: Final[Mapping[str, str]] = {
    events.MAINTENANCE_DUE: "Мӯҳлати хизматрасонӣ наздик аст",
    events.MAINTENANCE_OVERDUE: "Мӯҳлати хизматрасонӣ гузашт",
    events.ASSIGNMENT_OVERDUE: "Мӯҳлати баргардонии таҷҳизот гузашт",
    events.DOWNTIME_STARTED: "Таҷҳизот аз кор монд",
    events.ASSIGNED: "Таҷҳизот таъин шуд",
}


# =============================================================================
# Ёридиҳандаҳо (ҳамон қарордоди procurement)
# =============================================================================
def _marker_text(value: Any) -> str:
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


def resolve_users(company: Any, user_ids: Iterable[Any]) -> list[Any]:
    """Идентификаторҳо -> корбарони ФАЪОЛИ ҲАМИН ширкат (дарвозаи tenant)."""
    ids = [pk for pk in user_ids if pk is not None]
    if not ids:
        return []
    user_model = get_user_model()
    return list(
        user_model.objects.filter(
            pk__in=ids,
            is_active=True,
            memberships__company=company,
            memberships__status=Membership.Status.ACTIVE,
            memberships__deleted_at__isnull=True,
        )
        .distinct()
        .order_by("pk")
    )


def permission_holder_ids(company_id: Any, code: str) -> set[Any]:
    """Корбарони дорои иҷозати додашуда + соҳиби ширкат — ду пурсиш."""
    from apps.permissions.constants import OWNER_ROLE_CODE
    from apps.permissions.models import MembershipRole, RolePermission

    holders = set(
        RolePermission.objects.filter(
            permission__code=code,
            role__is_active=True,
            role__assignments__membership__company_id=company_id,
            role__assignments__membership__status=Membership.Status.ACTIVE,
        ).values_list("role__assignments__membership__user_id", flat=True)
    )
    holders |= set(
        MembershipRole.objects.filter(
            membership__company_id=company_id,
            membership__status=Membership.Status.ACTIVE,
            role__is_active=True,
            role__is_system=True,
            role__code=OWNER_ROLE_CODE,
        ).values_list("membership__user_id", flat=True)
    )
    return holders


def _unique_recipients(recipients: Iterable[Any], *, actor: Any = None) -> list[Any]:
    actor_pk = getattr(actor, "pk", None)
    seen: dict[Any, Any] = {}
    for recipient in recipients or ():
        pk = getattr(recipient, "pk", None)
        if pk is None or pk == actor_pk or pk in seen:
            continue
        seen[pk] = recipient
    return [seen[pk] for pk in sorted(seen, key=str)]


# =============================================================================
# Ҳастаи умумӣ
# =============================================================================
def notify_equipment(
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
        raise ValueError(f"unknown equipment event: {event!r}")
    targets = _unique_recipients(recipients, actor=actor)
    if not targets:
        return []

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
# Васлкунандаҳо
# =============================================================================
def _emit(
    instance: Any,
    event: str,
    *,
    payload_builder: Callable[[Any], dict[str, Any]],
    subject: str,
    recipient_ids: Iterable[Any],
    marker: Any,
    actor: Any,
) -> None:
    """Пахш + огоҳинома + webhook пас аз commit; ҳамааш best-effort."""
    payload = payload_builder(instance)
    events.broadcast_equipment(instance.company_id, event, payload)
    try:
        notify_equipment(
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
        log.debug("equipment_notify_failed", extra={"equipment_event": event})
    _publish_webhook(instance, event, payload, marker)


def _publish_webhook(instance: Any, event: str, payload: Mapping[str, Any], marker: Any) -> None:
    """Ҳамон рӯйдодро ба муҳаррики webhook мефиристад (бе ``on_commit``-и дуюм)."""
    try:
        from apps.integrations.hooks import publish_domain_event

        publish_domain_event(
            instance.company,
            event,
            payload,
            dedupe=(instance.pk, marker, getattr(instance, "row_version", None)),
        )
    except Exception:
        log.warning("equipment_webhook_failed", extra={"equipment_event": event})


def emit_assignment(assignment: Any, event: str, *, actor: Any = None) -> None:
    """Гиранда — масъули таъин; худи иҷрокунанда хориҷ мешавад."""
    _emit(
        assignment,
        event,
        payload_builder=events.assignment_payload,
        subject=str(assignment.equipment.code) if assignment.equipment_id else "",
        recipient_ids={assignment.responsible_id},
        marker=assignment.status,
        actor=actor,
    )


def emit_downtime(downtime: Any, event: str, *, actor: Any = None) -> None:
    """Гиранда — масъули таъини фаъоли ҳамин таҷҳизот (агар бошад)."""
    from .models_equipment import EquipmentAssignment

    responsible_ids = set(
        EquipmentAssignment.objects.filter(
            company_id=downtime.company_id,
            equipment_id=downtime.equipment_id,
            status=EquipmentAssignment.Status.ACTIVE,
        ).values_list("responsible_id", flat=True)
    )
    responsible_ids.add(downtime.created_by_id)
    _emit(
        downtime,
        event,
        payload_builder=events.downtime_payload,
        subject=str(downtime.equipment.code) if downtime.equipment_id else "",
        recipient_ids=responsible_ids,
        marker=downtime.started_at,
        actor=actor,
    )
