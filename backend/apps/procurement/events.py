"""Рӯйдодҳои realtime-и модули таъминот (Phase 6.9, §18.7).

Ҳамон қарордоди ``apps/construction/events.py`` (Phase 5):

* қабати ТРАНСПОРТ — аз моделҳо ҳеҷ чиз import намекунад; маълумот ҳамчун
  ``payload`` меояд ва ин ҷо танҳо филтр ва пахш мешавад;
* пахш BEST-EFFORT аст — афтидани қабати каналҳо (Redis) дархости кориро
  вайрон намекунад;
* payload филтри РӮЙХАТИ САФЕД дорад — гурӯҳи ``company.<id>`` ба ҲАМАИ
  узвҳои ширкат мерасад, бинобар ин танҳо идентификатор, рақам, ҳолат ва
  ададҳо мераванд; матни озод (сабаби рад, шартҳои пардохт, эзоҳ) ҲЕҶ ГОҲ;
* ``Decimal`` ба САТРИ ДАҚИҚ табдил меёбад, на ба ``float`` — маблағи PO бо
  хатои дуӣ ба dashboard намеравад.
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
#: (``type.replace(".", "_")``) — consumer БОЯД методи ``procurement_event``
#: дошта бошад, вагарна dispatch пайвастагиро мекушад.
EVENT_TYPE: Final = "procurement.event"

#: Номи методи consumer — ҲОСИЛШУДА, то қарордод ҳеҷ гоҳ ҷудо нашавад.
CONSUMER_HANDLER: Final = EVENT_TYPE.replace(".", "_")

#: Ҳамон гурӯҳи tenant, ки ``NotificationConsumer`` ҳангоми пайвастшавӣ
#: ба он ҳамроҳ мешавад.
GROUP_PREFIX: Final = "company."


def group_for(company_id: Any) -> str:
    """Номи гурӯҳи WebSocket-и як ширкат."""
    return f"{GROUP_PREFIX}{company_id}"


# =============================================================================
# Луғати рӯйдодҳо (§18.7)
# =============================================================================
PR_SUBMITTED: Final = "procurement.purchase_request.submitted"
PR_APPROVAL_REQUIRED: Final = "procurement.purchase_request.approval_required"
PR_APPROVED: Final = "procurement.purchase_request.approved"
PR_REJECTED: Final = "procurement.purchase_request.rejected"

RFQ_ISSUED: Final = "procurement.rfq.issued"
QUOTATION_RECEIVED: Final = "procurement.quotation.received"
QUOTATION_AWARDED: Final = "procurement.quotation.awarded"

PO_APPROVAL_REQUIRED: Final = "procurement.purchase_order.approval_required"
PO_APPROVED: Final = "procurement.purchase_order.approved"
PO_ISSUED: Final = "procurement.purchase_order.issued"
PO_OVERDUE: Final = "procurement.purchase_order.overdue"

DELIVERY_EXPECTED: Final = "procurement.delivery.expected"
DELIVERY_DELAYED: Final = "procurement.delivery.delayed"

PR_EVENTS: Final[frozenset[str]] = frozenset(
    {PR_SUBMITTED, PR_APPROVAL_REQUIRED, PR_APPROVED, PR_REJECTED}
)
RFQ_EVENTS: Final[frozenset[str]] = frozenset({RFQ_ISSUED})
QUOTATION_EVENTS: Final[frozenset[str]] = frozenset({QUOTATION_RECEIVED, QUOTATION_AWARDED})
PO_EVENTS: Final[frozenset[str]] = frozenset(
    {PO_APPROVAL_REQUIRED, PO_APPROVED, PO_ISSUED, PO_OVERDUE}
)
DELIVERY_EVENTS: Final[frozenset[str]] = frozenset({DELIVERY_EXPECTED, DELIVERY_DELAYED})

#: Манбаи ЯГОНАИ ҳақиқат — frontend аз ҳамин рӯйхат router месозад.
EVENTS: Final[frozenset[str]] = (
    PR_EVENTS | RFQ_EVENTS | QUOTATION_EVENTS | PO_EVENTS | DELIVERY_EVENTS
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
        "sku",
        "quotation_number",
        "contract_number",
        "name",
        "title",
        # Ҳолат ва таснифот (аз ``TextChoices``, на вуруди корбар)
        "status",
        "from_status",
        "to_status",
        "decision",
        "priority",
        "currency",
        "severity",
        "movement_type",
        "condition",
        "kind",
        # Ададҳо (Decimal -> сатри дақиқ)
        "quantity",
        "total",
        "total_amount",
        "total_estimated",
        "count",
        "lines",
        "orders",
        "days_overdue",
        "days_left",
        # Санаҳо
        "required_date",
        "expected_date",
        "issue_date",
        "issued_at",
        "posted_at",
        "due_date",
        "expiry_date",
        "quote_date",
        "valid_until",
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
    мешавад (ҳамон қарори Phase 5).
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
            log.debug("procurement_payload_key_dropped", extra={"payload_key": name})
            continue
        coerced = _coerce(value)
        if coerced is _DROPPED:
            log.debug("procurement_payload_value_dropped", extra={"payload_key": name})
            continue
        clean[name] = coerced
    return clean


# =============================================================================
# Payload-и доменҳо — ЯГОНА таъриф барои пахш ва ``data``-и огоҳинома
# =============================================================================
def purchase_request_payload(request_doc: Any) -> dict[str, Any]:
    return {
        "purchase_request_id": request_doc.pk,
        "project_id": request_doc.project_id,
        "number": request_doc.number,
        "status": request_doc.status,
        "priority": request_doc.priority,
        "required_date": request_doc.required_date,
        "total_estimated": request_doc.total_estimated,
    }


def rfq_payload(rfq: Any) -> dict[str, Any]:
    return {
        "rfq_id": rfq.pk,
        "number": rfq.number,
        "status": rfq.status,
        "issue_date": rfq.issue_date,
        "currency": rfq.currency,
    }


def quotation_payload(quotation: Any) -> dict[str, Any]:
    return {
        "quotation_id": quotation.pk,
        "rfq_id": quotation.rfq_id,
        "supplier_id": quotation.supplier_id,
        "quotation_number": quotation.quotation_number,
        "status": quotation.status,
        "total": quotation.total,
        "currency": quotation.currency,
    }


def purchase_order_payload(order: Any) -> dict[str, Any]:
    return {
        "purchase_order_id": order.pk,
        "supplier_id": order.supplier_id,
        "project_id": order.project_id,
        "warehouse_id": order.warehouse_id,
        "number": order.number,
        "status": order.status,
        "total_amount": order.total_amount,
        "currency": order.currency,
        "issued_at": order.issued_at,
    }


def delivery_schedule_payload(schedule: Any) -> dict[str, Any]:
    return {
        "delivery_schedule_id": schedule.pk,
        "purchase_order_id": schedule.order_id,
        "expected_date": schedule.expected_date,
    }


# =============================================================================
# Пахш
# =============================================================================
def broadcast_procurement(
    company_id: Any, event: str, payload: Mapping[str, Any] | None = None
) -> None:
    """Рӯйдоди таъминотро ба гурӯҳи ``company.<company_id>`` мефиристад.

    Best-effort: ҳеҷ хатои қабати каналҳо ба даъваткунанда намерасад.
    """
    if event not in EVENTS:
        # Хатои барномасозист, на садама — пахш бекор намешавад, вале сабт
        # мемонад, то номи хатонавишт хомӯш гум нашавад.
        log.warning("procurement_event_unknown", extra={"procurement_event": event})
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
        log.debug("procurement_broadcast_failed", extra={"procurement_event": event})
