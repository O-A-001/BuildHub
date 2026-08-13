"""Огоҳиномаҳои дохилии модули анбор — рӯйи ``apps.notifications.services``.

Ҳамон қарордоди ``apps/procurement/notifications.py`` (ва Phase 5):
идемпотентӣ бо ``data[dedupe_key]``, ``body`` ҳамеша холӣ, гирандагон аз
дарвозаи узвияти фаъол, payload аз созандаҳои ``events.py``.

Илова: ``broadcast_stock_levels`` — санҷиши сатҳи захира ПАС АЗ ПОСТи
ҳаракати камкунанда (issue/transfer). Танҳо пахши realtime, БЕ огоҳиномаи
устувор: сатри устуворро вазифаи даврии ``notify_low_stock`` месозад, то
ҳар пост дар анбори серкор садо надиҳад.
"""

from __future__ import annotations

import datetime
import logging
from collections.abc import Callable, Iterable, Mapping
from typing import Any, Final

from django.contrib.auth import get_user_model
from django.db.models import Sum

from apps.memberships.models import Membership
from apps.notifications import services as notification_services
from apps.notifications.models import Notification

from . import events

__all__ = [
    "DEDUPE_FIELD",
    "EVENT_LABELS",
    "TITLE_MAX_LENGTH",
    "broadcast_stock_levels",
    "dedupe_key",
    "emit_goods_receipt",
    "emit_material_issue",
    "emit_stock_count",
    "emit_transfer",
    "notify_warehouse",
    "permission_holder_ids",
    "resolve_users",
]

log = logging.getLogger("buildhub.warehouse")

DEDUPE_FIELD: Final = "dedupe_key"
TITLE_MAX_LENGTH: Final = 255

EVENT_LABELS: Final[Mapping[str, str]] = {
    events.GOODS_RECEIPT_INSPECTION_REQUIRED: "Қабул санҷиши сифат мехоҳад",
    events.GOODS_RECEIPT_REJECTED: "Қабул рад шуд",
    events.GOODS_RECEIPT_POSTED: "Қабул пост шуд",
    events.STOCK_LOW: "Захира кам шуд",
    events.STOCK_OUT: "Захира тамом шуд",
    events.STOCK_EXPIRY_NEAR: "Мӯҳлати партия наздик аст",
    events.STOCK_NEGATIVE_ATTEMPT: "Кӯшиши баланси манфӣ",
    events.STOCK_COUNT_VARIANCE: "Барӯйхатгирӣ фарқият дорад",
    events.MATERIAL_ISSUE_APPROVAL_REQUIRED: "Додани мавод тасдиқ мехоҳад",
    events.MATERIAL_ISSUE_ISSUED: "Мавод дода шуд",
    events.MATERIAL_TRANSFER_DISPATCHED: "Интиқол фиристода шуд",
    events.MATERIAL_TRANSFER_RECEIVED: "Интиқол қабул шуд",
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
def notify_warehouse(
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
        raise ValueError(f"unknown warehouse event: {event!r}")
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
    events.broadcast_warehouse(instance.company_id, event, payload)
    try:
        notify_warehouse(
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
        log.debug("warehouse_notify_failed", extra={"warehouse_event": event})
    publish_webhook(instance.company, event, payload, dedupe=(instance.pk, marker))


def publish_webhook(company: Any, event: str, payload: Mapping[str, Any], *, dedupe) -> None:
    """Ҳамон рӯйдодро ба муҳаррики webhook мефиристад.

    Бе ``on_commit``-и дуюм: ҳам ``emit_*`` ва ҳам ``broadcast_stock_levels``
    аллакай аз ``transaction.on_commit``-и ``services_stock``/``services_issues``
    даъват мешаванд.
    """
    try:
        from apps.integrations.hooks import publish_domain_event

        publish_domain_event(company, event, payload, dedupe=dedupe)
    except Exception:
        log.warning("warehouse_webhook_failed", extra={"warehouse_event": event})


def emit_goods_receipt(receipt: Any, event: str, *, actor: Any = None) -> None:
    _emit(
        receipt,
        event,
        payload_builder=events.goods_receipt_payload,
        subject=receipt.number,
        recipient_ids={receipt.created_by_id},
        marker=receipt.status,
        actor=actor,
    )


def emit_material_issue(issue: Any, event: str, *, actor: Any = None) -> None:
    """Гиранда — дархосткунанда (``requested_by``) ва муаллифи ҳуҷҷат."""
    _emit(
        issue,
        event,
        payload_builder=events.material_issue_payload,
        subject=issue.number,
        recipient_ids={issue.requested_by_id, issue.created_by_id},
        marker=issue.status,
        actor=actor,
    )


def emit_transfer(movement: Any, event: str, *, actor: Any = None) -> None:
    """Ҷуфти transfer_out/transfer_in — ҳар ҳаракат рӯйдоди худро мегирад."""
    _emit(
        movement,
        event,
        payload_builder=events.transfer_payload,
        subject=movement.number,
        recipient_ids={movement.created_by_id},
        marker=movement.status,
        actor=actor,
    )


def emit_stock_count(count: Any, event: str, *, actor: Any = None) -> None:
    _emit(
        count,
        event,
        payload_builder=events.stock_count_payload,
        subject=count.number,
        recipient_ids={count.created_by_id},
        marker=count.status,
        actor=actor,
    )


# =============================================================================
# Сатҳи захира пас аз пост
# =============================================================================
def broadcast_stock_levels(company_id: Any, material_ids: Iterable[Any]) -> None:
    """Пас аз пости камкунанда: ``stock.out``/``stock.low`` барои маводҳо.

    ЯК пурсиши aggregate барои тамоми рӯйхат; муқоиса бо ``reorder_level``
    дар сатрҳои аллакай ҷамъшуда меравад (шумораи сатр = шумораи мавод, на
    шумораи slot). Танҳо маводи дорои ``reorder_level`` санҷида мешавад —
    бе остона «кам» таъриф надорад. Best-effort: даъват аз ``on_commit``.
    """
    from .models_stock import StockItem

    ids = [pk for pk in material_ids if pk is not None]
    if not ids:
        return
    try:
        rows = (
            StockItem.objects.filter(
                company_id=company_id,
                material_id__in=ids,
                material__reorder_level__isnull=False,
            )
            .values("material_id", "material__reorder_level")
            .annotate(on_hand=Sum("quantity_on_hand"))
            .order_by()
        )
        for row in rows:
            on_hand = row["on_hand"] or 0
            reorder = row["material__reorder_level"]
            if on_hand <= 0:
                event = events.STOCK_OUT
            elif on_hand < reorder:
                event = events.STOCK_LOW
            else:
                continue
            payload = events.stock_level_payload(
                material_id=row["material_id"], on_hand=on_hand, reorder_level=reorder
            )
            events.broadcast_warehouse(company_id, event, payload)
            # ``on_hand`` ба калиди идемпотентӣ меравад: ҳамон мавод дар ҳамон
            # сатҳ ду таҳвил намедиҳад, вале ҳар камшавии НАВ рӯйдоди худро
            # мегирад — вагарна анбори холишаванда пас аз як паём хомӯш мешуд.
            publish_webhook(company_id, event, payload, dedupe=(row["material_id"], str(on_hand)))
    except Exception:
        log.debug("warehouse_stock_level_broadcast_failed")
