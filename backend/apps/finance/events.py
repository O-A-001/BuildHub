"""Рӯйдодҳои realtime-и модули молия (Phase 7.9).

Ҳамон қарордоди ``apps/construction/events.py`` (Phase 5) ва
``apps/procurement/events.py`` (Phase 6):

* қабати ТРАНСПОРТ — аз моделҳо ҳеҷ чиз import намекунад; маълумот ҳамчун
  ``payload`` меояд ва ин ҷо танҳо филтр ва пахш мешавад;
* пахш BEST-EFFORT аст — афтидани қабати каналҳо (Redis) дархости кориро
  вайрон намекунад;
* payload филтри РӮЙХАТИ САФЕД дорад — гурӯҳи ``company.<id>`` ба ҲАМАИ
  узвҳои ширкат мерасад, бинобар ин танҳо идентификатор, рақам, ҳолат ва
  ададҳо мераванд; матни озод (сабаби рад, шартҳои пардохт, эзоҳи ҳисобнома)
  ҲЕҶ ГОҲ;
* ``Decimal`` ба САТРИ ДАҚИҚ табдил меёбад, на ба ``float`` — маблағи
  ҳисобнома бо хатои дуӣ ба dashboard намеравад.

*** ЧАРО МОДУЛИ ҶУДО, НА RE-USE-и ``procurement.events`` ***

Рӯйхати САФЕД қисми қарордоди БЕХАТАРИИ ҳар домен аст: илова кардани калиди
молиявӣ (``total_budget``, ``paid_amount``) ба рӯйхати таъминот маънои онро
дошт, ки ҳар пахши таъминот низ метавонад ин калидҳоро берун барорад. Ҳар
домен рӯйхати худро дорад ва ҳар як илова ба ҳамон домен маҳдуд мемонад —
ҳамон қарори Phase 5/6.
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
#: (``type.replace(".", "_")``) — consumer БОЯД методи ``finance_event``
#: дошта бошад, вагарна dispatch пайвастагиро мекушад.
EVENT_TYPE: Final = "finance.event"

#: Номи методи consumer — ҲОСИЛШУДА, то қарордод ҳеҷ гоҳ ҷудо нашавад.
CONSUMER_HANDLER: Final = EVENT_TYPE.replace(".", "_")

#: Ҳамон гурӯҳи tenant, ки ``NotificationConsumer`` ҳангоми пайвастшавӣ
#: ба он ҳамроҳ мешавад.
GROUP_PREFIX: Final = "company."


def group_for(company_id: Any) -> str:
    """Номи гурӯҳи WebSocket-и як ширкат."""
    return f"{GROUP_PREFIX}{company_id}"


# =============================================================================
# Луғати рӯйдодҳо (7.9)
# =============================================================================
BUDGET_APPROVAL_REQUIRED: Final = "finance.budget.approval_required"
BUDGET_APPROVED: Final = "finance.budget.approved"
BUDGET_REJECTED: Final = "finance.budget.rejected"
BUDGET_THRESHOLD_EXCEEDED: Final = "finance.budget.threshold_exceeded"

CONTRACT_APPROVAL_REQUIRED: Final = "finance.contract.approval_required"
CONTRACT_APPROVED: Final = "finance.contract.approved"

INVOICE_APPROVAL_REQUIRED: Final = "finance.invoice.approval_required"
INVOICE_APPROVED: Final = "finance.invoice.approved"
INVOICE_REJECTED: Final = "finance.invoice.rejected"
INVOICE_OVERDUE: Final = "finance.invoice.overdue"

PAYMENT_RECORDED: Final = "finance.payment.recorded"

FORECAST_OVERRUN: Final = "finance.forecast.overrun"

CHANGE_ORDER_APPROVAL_REQUIRED: Final = "finance.change_order.approval_required"
CHANGE_ORDER_APPROVED: Final = "finance.change_order.approved"

BUDGET_EVENTS: Final[frozenset[str]] = frozenset(
    {BUDGET_APPROVAL_REQUIRED, BUDGET_APPROVED, BUDGET_REJECTED, BUDGET_THRESHOLD_EXCEEDED}
)
CONTRACT_EVENTS: Final[frozenset[str]] = frozenset({CONTRACT_APPROVAL_REQUIRED, CONTRACT_APPROVED})
INVOICE_EVENTS: Final[frozenset[str]] = frozenset(
    {INVOICE_APPROVAL_REQUIRED, INVOICE_APPROVED, INVOICE_REJECTED, INVOICE_OVERDUE}
)
PAYMENT_EVENTS: Final[frozenset[str]] = frozenset({PAYMENT_RECORDED})
FORECAST_EVENTS: Final[frozenset[str]] = frozenset({FORECAST_OVERRUN})
CHANGE_ORDER_EVENTS: Final[frozenset[str]] = frozenset(
    {CHANGE_ORDER_APPROVAL_REQUIRED, CHANGE_ORDER_APPROVED}
)

#: Манбаи ЯГОНАИ ҳақиқат — frontend аз ҳамин рӯйхат router месозад.
EVENTS: Final[frozenset[str]] = (
    BUDGET_EVENTS
    | CONTRACT_EVENTS
    | INVOICE_EVENTS
    | PAYMENT_EVENTS
    | FORECAST_EVENTS
    | CHANGE_ORDER_EVENTS
)


# =============================================================================
# Филтри payload — рӯйхати САФЕД (на сиёҳ; ниг. docstring-и модул)
# =============================================================================
ALLOWED_PAYLOAD_KEYS: Final[frozenset[str]] = frozenset(
    {
        "event",
        # Ҳувият ва рамзҳои хондашаванда
        "number",
        "code",
        "invoice_number",
        "contract_number",
        "name",
        "title",
        "version",
        # Ҳолат ва таснифот (аз ``TextChoices``, на вуруди корбар)
        "status",
        "from_status",
        "to_status",
        "decision",
        "currency",
        "severity",
        "kind",
        "basis",
        "method",
        "match_status",
        "match_flags",
        "change_type",
        "contract_type",
        "source_type",
        "alert",
        # Ададҳо (Decimal -> сатри дақиқ)
        "amount",
        "total_amount",
        "paid_amount",
        "outstanding_amount",
        "total_budget",
        "original_total",
        "current_total",
        "contingency",
        "approved_changes_total",
        "original_value",
        "current_value",
        "committed",
        "actual",
        "paid",
        "eac",
        "vac",
        "cost_impact",
        "schedule_impact_days",
        "threshold_percent",
        "variance_percent",
        "usage_percent",
        "count",
        "lines",
        "days_overdue",
        "days_left",
        # Санаҳо
        "invoice_date",
        "due_date",
        "payment_date",
        "effective_date",
        "start_date",
        "end_date",
        "approved_at",
        "applied_at",
        "posted_at",
        "transaction_date",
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
    мешавад (ҳамон қарори Phase 5/6).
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
            log.debug("finance_payload_key_dropped", extra={"payload_key": name})
            continue
        coerced = _coerce(value)
        if coerced is _DROPPED:
            log.debug("finance_payload_value_dropped", extra={"payload_key": name})
            continue
        clean[name] = coerced
    return clean


# =============================================================================
# Payload-и доменҳо — ЯГОНА таъриф барои пахш ва ``data``-и огоҳинома
# =============================================================================
def budget_payload(budget: Any) -> dict[str, Any]:
    """Ду рақами буҷет ҲАМЕША якҷоя мераванд — ниг. ``ProjectBudget``.

    ``original_total`` ва ``current_total`` ду ҳақиқати ҷудоянд (аслӣ ва
    пас аз фармоишҳои тағйирот); фиристодани танҳо яке аз онҳо ба dashboard
    саволи «кадомаш» -ро кушода мемонд.
    """
    return {
        "budget_id": budget.pk,
        "project_id": budget.project_id,
        "number": budget.number,
        "name": budget.name,
        "version": budget.version,
        "status": budget.status,
        "currency": budget.currency,
        "original_total": budget.original_total,
        "current_total": budget.current_total,
        "contingency": budget.contingency,
        "approved_changes_total": budget.approved_changes_total,
    }


def contract_payload(contract: Any) -> dict[str, Any]:
    return {
        "contract_id": contract.pk,
        "project_id": contract.project_id,
        "supplier_id": contract.counterparty_supplier_id,
        "number": contract.number,
        "contract_number": contract.contract_number,
        "title": contract.title,
        "contract_type": contract.contract_type,
        "status": contract.status,
        "currency": contract.currency,
        "original_value": contract.original_value,
        "current_value": contract.current_value,
        "start_date": contract.start_date,
        "end_date": contract.end_date,
    }


def invoice_payload(invoice: Any) -> dict[str, Any]:
    """Матни ``notes`` қасдан НЕСТ — ниг. docstring-и модул."""
    return {
        "invoice_id": invoice.pk,
        "project_id": invoice.project_id,
        "supplier_id": invoice.supplier_id,
        "contract_id": invoice.contract_id,
        "purchase_order_id": invoice.purchase_order_id,
        "number": invoice.number,
        "invoice_number": invoice.invoice_number,
        "status": invoice.status,
        "match_status": invoice.match_status,
        "currency": invoice.currency,
        "total_amount": invoice.total_amount,
        "paid_amount": invoice.paid_amount,
        "outstanding_amount": invoice.outstanding_amount,
        "invoice_date": invoice.invoice_date,
        "due_date": invoice.due_date,
    }


def payment_payload(payment: Any) -> dict[str, Any]:
    """``payment_reference`` НЕСТ: рақами супоришномаи бонкӣ маълумоти ҳассос
    аст ва ``services_payment.mask_reference`` онро ҳатто дар audit ниқоб
    мекунад — гурӯҳи ``company.<id>`` бошад аз audit ҳам васеътар аст."""
    return {
        "payment_id": payment.pk,
        "project_id": payment.project_id,
        "supplier_id": payment.supplier_id,
        "invoice_id": payment.invoice_id,
        "number": payment.number,
        "status": payment.status,
        "method": payment.method,
        "currency": payment.currency,
        "amount": payment.amount,
        "payment_date": payment.payment_date,
    }


def change_order_payload(change_order: Any) -> dict[str, Any]:
    """``reason`` НЕСТ — матни озоди муаллиф."""
    return {
        "change_order_id": change_order.pk,
        "project_id": change_order.project_id,
        "contract_id": change_order.contract_id,
        "number": change_order.number,
        "title": change_order.title,
        "change_type": change_order.change_type,
        "status": change_order.status,
        "currency": change_order.currency,
        "cost_impact": change_order.cost_impact,
        "schedule_impact_days": change_order.schedule_impact_days,
        "effective_date": change_order.effective_date,
        "applied_at": change_order.applied_at,
    }


# =============================================================================
# Пахш
# =============================================================================
def broadcast_finance(
    company_id: Any, event: str, payload: Mapping[str, Any] | None = None
) -> None:
    """Рӯйдоди молияро ба гурӯҳи ``company.<company_id>`` мефиристад.

    Best-effort: ҳеҷ хатои қабати каналҳо ба даъваткунанда намерасад.
    """
    if event not in EVENTS:
        # Хатои барномасозист, на садама — пахш бекор намешавад, вале сабт
        # мемонад, то номи хатонавишт хомӯш гум нашавад.
        log.warning("finance_event_unknown", extra={"finance_event": event})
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
        log.debug("finance_broadcast_failed", extra={"finance_event": event})


__all__ = [
    "ALLOWED_PAYLOAD_KEYS",
    "BUDGET_APPROVAL_REQUIRED",
    "BUDGET_APPROVED",
    "BUDGET_EVENTS",
    "BUDGET_REJECTED",
    "BUDGET_THRESHOLD_EXCEEDED",
    "CHANGE_ORDER_APPROVAL_REQUIRED",
    "CHANGE_ORDER_APPROVED",
    "CHANGE_ORDER_EVENTS",
    "CONSUMER_HANDLER",
    "CONTRACT_APPROVAL_REQUIRED",
    "CONTRACT_APPROVED",
    "CONTRACT_EVENTS",
    "EVENTS",
    "EVENT_TYPE",
    "FORECAST_EVENTS",
    "FORECAST_OVERRUN",
    "GROUP_PREFIX",
    "INVOICE_APPROVAL_REQUIRED",
    "INVOICE_APPROVED",
    "INVOICE_EVENTS",
    "INVOICE_OVERDUE",
    "INVOICE_REJECTED",
    "PAYMENT_EVENTS",
    "PAYMENT_RECORDED",
    "broadcast_finance",
    "budget_payload",
    "change_order_payload",
    "contract_payload",
    "group_for",
    "invoice_payload",
    "is_allowed_key",
    "payment_payload",
    "scrub_payload",
]
