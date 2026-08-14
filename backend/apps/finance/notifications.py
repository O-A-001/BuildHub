"""Огоҳиномаҳои дохилии модули молия — рӯйи ``apps.notifications.services``.

Ҳамон қарордоди ``apps/procurement/notifications.py`` (Phase 6):

* ``events.py`` пахши якбораи realtime аст; ин ҷо сатри УСТУВОРИ огоҳинома
  сохта мешавад — корбари офлайн пагоҳ ҳам мебинад;
* ИДЕМПОТЕНТӢ: калиди такрорнашаванда дар ``data[dedupe_key]`` аз
  (рӯйдод, объект, нишонаи гузариш) — retry-и Celery ва такрори дархост
  огоҳиномаи дуюм намесозад;
* ``data`` аз ҲАМОН созандаҳои payload-и ``events.py`` мегузарад — корбари
  онлайн ва офлайн як шаклро мебинанд;
* ``body`` ҲАМЕША холист: матни дохилӣ (сабаби рад, шартҳои пардохт) аз
  назорати дастрасии объект намегузарад;
* гиранда ҳамеша аз дарвозаи ``resolve_users`` мегузарад — танҳо узви
  ФАЪОЛИ ҳамин ширкат.

*** ЧАРО ҲАМА ЧИЗ ДАР ``transaction.on_commit`` ***

Огоҳинома ва пахш ФАКТи анҷомёфтаро эълон мекунанд. Агар онҳо дар дохили
транзаксия равон мешуданд, rollback-и баъдӣ (masalan ``IntegrityError``-и
«як буҷети тасдиқшуда» дар ``services_budget.approve``) сатри огоҳиномаро
бекор мекард — вале пахши WebSocket аллакай рафта буд ва ҳеҷ гоҳ барнамегашт.
Корбар «Буҷет тасдиқ шуд»-ро мебинад, дар ҳоле ки дар база чизе тағйир
наёфтааст. Бинобар ин ҲАР даъват ба ``notify_after_commit`` меравад ва танҳо
пас аз commit-и муваффақ иҷро мешавад.

*** ЧАРО ``resolve_users``/``permission_holder_ids`` АЗ ``procurement`` ***

Онҳо ба домен вобаста нестанд (узвияти фаъол + дорандаи иҷозат) ва дар
Phase 6 бо тест мустаҳкам шудаанд. Нусхабардорӣ маънои ду ҳақиқат дошт:
ислоҳи дарвозаи tenant танҳо дар як нусха мемонд — ҳамон далеле, ки
``procurement/tasks_maintenance`` ёридиҳандаҳоро аз ``construction`` мегирад.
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

log = logging.getLogger("buildhub.finance")

#: Калиди идемпотентӣ дар ``Notification.data``.
DEDUPE_FIELD: Final = "dedupe_key"

#: ``Notification.title`` дар база ``max_length=255`` аст (ниг. Phase 5).
TITLE_MAX_LENGTH: Final = 255

# --- Иҷозатҳое, ки гирандаи пешфарзро муайян мекунанд -------------------------
APPROVE_BUDGET_PERMISSION: Final = "finance.approve_budget"
APPROVE_CONTRACT_PERMISSION: Final = "finance.approve_contract"
APPROVE_INVOICE_PERMISSION: Final = "finance.approve_invoice"
APPROVE_CHANGE_ORDER_PERMISSION: Final = "finance.approve_change_order"
MANAGE_BUDGET_PERMISSION: Final = "finance.manage_budget"
MANAGE_INVOICE_PERMISSION: Final = "finance.manage_invoice"

#: Сарлавҳаи кӯтоҳи ҳар рӯйдод — ягона матни статикӣ.
EVENT_LABELS: Final[Mapping[str, str]] = {
    events.BUDGET_APPROVAL_REQUIRED: "Буҷет тасдиқ мехоҳад",
    events.BUDGET_APPROVED: "Буҷет тасдиқ шуд",
    events.BUDGET_REJECTED: "Буҷет рад шуд",
    events.BUDGET_THRESHOLD_EXCEEDED: "Ҳадди буҷет гузашт",
    events.CONTRACT_APPROVAL_REQUIRED: "Шартнома тасдиқ мехоҳад",
    events.CONTRACT_APPROVED: "Шартнома тасдиқ шуд",
    events.INVOICE_APPROVAL_REQUIRED: "Ҳисобнома тасдиқ мехоҳад",
    events.INVOICE_APPROVED: "Ҳисобнома тасдиқ шуд",
    events.INVOICE_REJECTED: "Ҳисобнома рад шуд",
    events.INVOICE_OVERDUE: "Мӯҳлати пардохти ҳисобнома гузашт",
    events.PAYMENT_RECORDED: "Пардохт сабт шуд",
    events.FORECAST_OVERRUN: "Пешбинии аз буҷет гузаштан",
    events.CHANGE_ORDER_APPROVAL_REQUIRED: "Фармоиши тағйирот тасдиқ мехоҳад",
    events.CHANGE_ORDER_APPROVED: "Фармоиши тағйирот тасдиқ шуд",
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
def notify_finance(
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
        raise ValueError(f"unknown finance event: {event!r}")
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
    events.broadcast_finance(instance.company_id, event, payload)
    try:
        notify_finance(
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
        log.debug("finance_notify_failed", extra={"finance_event": event})
    _publish_webhook(instance, event, payload, marker)


def _publish_webhook(instance: Any, event: str, payload: Mapping[str, Any], marker: Any) -> None:
    """Ҳамон рӯйдодро ба муҳаррики webhook мефиристад.

    Бе ``on_commit``-и дуюм: худи ``_emit_now`` ҳамеша callback-и
    ``notify_after_commit`` аст, яъне транзаксия аллакай commit шудааст.
    Печонидани такрорӣ танҳо як қабати иловагӣ мешуд.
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
        log.warning("finance_webhook_failed", extra={"finance_event": event})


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
    худи фиристодан пас аз commit. Ҳамин тавр callback-и on_commit ба ҳолати
    объект вобаста намемонад ва ҳеҷ пурсиши иловагӣ дар дохили қулф намемонад.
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
def emit_budget(budget: Any, event: str, *, actor: Any = None) -> None:
    """Буҷет: тасдиқ мехоҳад -> тасдиқкунандагон; натиҷа -> муаллиф."""
    if event == events.BUDGET_APPROVAL_REQUIRED:
        recipients = permission_holder_ids(budget.company_id, APPROVE_BUDGET_PERMISSION)
    elif event == events.BUDGET_THRESHOLD_EXCEEDED:
        recipients = permission_holder_ids(budget.company_id, MANAGE_BUDGET_PERMISSION)
    else:
        recipients = {budget.created_by_id}
    notify_after_commit(
        budget,
        event,
        payload_builder=events.budget_payload,
        subject=str(budget.number),
        recipient_ids=recipients,
        # Ҳолати нав нишонаи гузариш аст: submit -> approve ду калиди гуногун.
        marker=budget.status,
        actor=actor,
    )


def emit_contract(contract: Any, event: str, *, actor: Any = None) -> None:
    if event == events.CONTRACT_APPROVAL_REQUIRED:
        recipients = permission_holder_ids(contract.company_id, APPROVE_CONTRACT_PERMISSION)
    else:
        recipients = {contract.created_by_id}
    notify_after_commit(
        contract,
        event,
        payload_builder=events.contract_payload,
        subject=str(contract.number),
        recipient_ids=recipients,
        marker=contract.status,
        actor=actor,
    )


def emit_invoice(invoice: Any, event: str, *, actor: Any = None, marker: Any = None) -> None:
    """Ҳисобнома. ``marker``-и ошкоро барои ``overdue`` (калиди ҲАРРӮЗА)."""
    if event == events.INVOICE_APPROVAL_REQUIRED:
        recipients = permission_holder_ids(invoice.company_id, APPROVE_INVOICE_PERMISSION)
    elif event == events.INVOICE_OVERDUE:
        recipients = set(permission_holder_ids(invoice.company_id, MANAGE_INVOICE_PERMISSION)) | {
            invoice.created_by_id
        }
    else:
        recipients = {invoice.created_by_id}
    notify_after_commit(
        invoice,
        event,
        payload_builder=events.invoice_payload,
        subject=str(invoice.number),
        recipient_ids=recipients,
        marker=invoice.status if marker is None else marker,
        actor=actor,
    )


def emit_payment(payment: Any, event: str, *, actor: Any = None) -> None:
    """Пардохт: муаллиф + масъулони ҳисобнома (пул аз ҳисоб баромад)."""
    recipients = set(permission_holder_ids(payment.company_id, MANAGE_INVOICE_PERMISSION)) | {
        payment.created_by_id
    }
    notify_after_commit(
        payment,
        event,
        payload_builder=events.payment_payload,
        subject=str(payment.number),
        recipient_ids=recipients,
        marker=payment.status,
        actor=actor,
    )


def emit_change_order(change_order: Any, event: str, *, actor: Any = None) -> None:
    if event == events.CHANGE_ORDER_APPROVAL_REQUIRED:
        recipients = permission_holder_ids(change_order.company_id, APPROVE_CHANGE_ORDER_PERMISSION)
    else:
        recipients = {change_order.created_by_id}
    notify_after_commit(
        change_order,
        event,
        payload_builder=events.change_order_payload,
        subject=str(change_order.number),
        recipient_ids=recipients,
        marker=change_order.status,
        actor=actor,
    )


__all__ = [
    "APPROVE_BUDGET_PERMISSION",
    "APPROVE_CHANGE_ORDER_PERMISSION",
    "APPROVE_CONTRACT_PERMISSION",
    "APPROVE_INVOICE_PERMISSION",
    "DEDUPE_FIELD",
    "EVENT_LABELS",
    "MANAGE_BUDGET_PERMISSION",
    "MANAGE_INVOICE_PERMISSION",
    "TITLE_MAX_LENGTH",
    "dedupe_key",
    "emit_budget",
    "emit_change_order",
    "emit_contract",
    "emit_invoice",
    "emit_payment",
    "notify_after_commit",
    "notify_finance",
    "permission_holder_ids",
    "resolve_users",
]
