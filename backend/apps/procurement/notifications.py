"""Огоҳиномаҳои дохилии модули таъминот — рӯйи ``apps.notifications.services``.

Ҳамон қарордоди ``apps/construction/notifications.py`` (Phase 5):

* ``events.py`` пахши якбораи realtime аст; ин ҷо сатри УСТУВОРИ огоҳинома
  сохта мешавад — корбари офлайн пагоҳ ҳам мебинад;
* ИДЕМПОТЕНТӢ: калиди такрорнашаванда дар ``data[dedupe_key]`` аз
  (рӯйдод, объект, нишонаи гузариш) — retry-и Celery ва takрори webhook
  огоҳиномаи дуюм намесозад;
* ``data`` аз ҲАМОН созандаҳои payload-и ``events.py`` мегузарад — корбари
  онлайн ва офлайн як шаклро мебинанд;
* ``body`` ҲАМЕША холист: матни дохилӣ (сабаби рад, шартҳои пардохт) аз
  назорати дастрасии объект намегузарад — ниг. docstring-и Phase 5;
* гиранда ҳамеша аз дарвозаи ``resolve_users`` мегузарад — танҳо узви
  ФАЪОЛИ ҳамин ширкат; сатри вайрон огоҳиномаро ба tenant-и бегона
  намебарад.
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
    "emit_purchase_order",
    "emit_purchase_request",
    "emit_quotation",
    "emit_rfq",
    "notify_procurement",
    "permission_holder_ids",
    "resolve_users",
]

log = logging.getLogger("buildhub.procurement")

#: Калиди идемпотентӣ дар ``Notification.data``.
DEDUPE_FIELD: Final = "dedupe_key"

#: ``Notification.title`` дар база ``max_length=255`` аст (ниг. Phase 5).
TITLE_MAX_LENGTH: Final = 255

#: Сарлавҳаи кӯтоҳи ҳар рӯйдод — ягона матни статикӣ.
EVENT_LABELS: Final[Mapping[str, str]] = {
    events.PR_SUBMITTED: "Дархости харид пешниҳод шуд",
    events.PR_APPROVAL_REQUIRED: "Дархости харид тасдиқ мехоҳад",
    events.PR_APPROVED: "Дархости харид тасдиқ шуд",
    events.PR_REJECTED: "Дархости харид рад шуд",
    events.RFQ_ISSUED: "RFQ содир шуд",
    events.QUOTATION_RECEIVED: "Нархнома расид",
    events.QUOTATION_AWARDED: "Нархнома интихоб шуд",
    events.PO_APPROVAL_REQUIRED: "Фармоиши харид тасдиқ мехоҳад",
    events.PO_APPROVED: "Фармоиши харид тасдиқ шуд",
    events.PO_ISSUED: "Фармоиши харид содир шуд",
    events.PO_OVERDUE: "Мӯҳлати фармоиши харид гузашт",
    events.DELIVERY_EXPECTED: "Интиқоли интизорӣ наздик аст",
    events.DELIVERY_DELAYED: "Интиқол дер шуд",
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
    """Корбарони дорои иҷозати додашуда дар ширкат — ду пурсиш.

    Реестри permissions коди ``procurement.*``-ро аллакай дорад; ин ҷо танҳо
    ХОНДА мешавад. Соҳиб (нақши системавии ``owner``) ҳамеша дохил аст —
    ``authz.has_permission`` барои ӯ short-circuit дорад ва ҷадвали
    ``RolePermission`` метавонад сатри ошкорои ӯро надошта бошад.
    """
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
def notify_procurement(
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
        raise ValueError(f"unknown procurement event: {event!r}")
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
# Васлкунандаҳо (realtime + огоҳинома дар як даъват, best-effort)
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
    events.broadcast_procurement(instance.company_id, event, payload)
    try:
        notify_procurement(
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
        log.debug("procurement_notify_failed", extra={"procurement_event": event})
    _publish_webhook(instance, event, payload, marker)


def _publish_webhook(instance: Any, event: str, payload: Mapping[str, Any], marker: Any) -> None:
    """Ҳамон рӯйдодро ба муҳаррики webhook мефиристад.

    Бе ``on_commit``-и дуюм: ҳамаи даъватҳои ``emit_*`` аллакай дар
    ``transaction.on_commit``-и сервисҳо мебошанд. ``marker`` (одатан ҳолати
    нав) ба калиди идемпотентӣ меравад — ду гузариши гуногуни ҳамон ҳуҷҷат
    ду рӯйдоди ҷудогона мемонанд.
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
        log.warning("procurement_webhook_failed", extra={"procurement_event": event})


def emit_purchase_request(request_doc: Any, event: str, *, actor: Any = None) -> None:
    """PR: гиранда — муаллифи дархост (worker-ҳои даврӣ доираашро васеъ мекунанд)."""
    _emit(
        request_doc,
        event,
        payload_builder=events.purchase_request_payload,
        subject=request_doc.number,
        recipient_ids={request_doc.created_by_id},
        # Ҳолати нав нишонаи гузариш аст: submit -> approve ду калиди гуногун.
        marker=request_doc.status,
        actor=actor,
    )


def emit_rfq(rfq: Any, event: str, *, actor: Any = None) -> None:
    _emit(
        rfq,
        event,
        payload_builder=events.rfq_payload,
        subject=rfq.number,
        recipient_ids={rfq.created_by_id},
        marker=rfq.status,
        actor=actor,
    )


def emit_quotation(quotation: Any, event: str, *, actor: Any = None) -> None:
    """Нархнома: гиранда — муаллифи RFQ (ӯ ҷавобро интизор аст)."""
    rfq_author = getattr(quotation.rfq, "created_by_id", None)
    _emit(
        quotation,
        event,
        payload_builder=events.quotation_payload,
        subject=quotation.quotation_number,
        recipient_ids={rfq_author, quotation.created_by_id},
        marker=quotation.status,
        actor=actor,
    )


def emit_purchase_order(order: Any, event: str, *, actor: Any = None) -> None:
    _emit(
        order,
        event,
        payload_builder=events.purchase_order_payload,
        subject=order.number,
        recipient_ids={order.created_by_id},
        marker=order.status,
        actor=actor,
    )
