"""Рӯйдодҳои realtime-и модули анбор (Phase 6.9, §18.7).

Ҳамон қарордоди ``apps/procurement/events.py`` / ``apps/construction/events.py``:
қабати транспорт, пахши best-effort, филтри рӯйхати САФЕД, ``Decimal`` ҳамчун
сатри дақиқ. Тафсилот дар docstring-и ҳамон файлҳо — ин ҷо танҳо луғати
доменӣ фарқ мекунад.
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

#: Consumer БОЯД методи ``warehouse_event`` дошта бошад (ниг. procurement).
EVENT_TYPE: Final = "warehouse.event"
CONSUMER_HANDLER: Final = EVENT_TYPE.replace(".", "_")
GROUP_PREFIX: Final = "company."


def group_for(company_id: Any) -> str:
    """Номи гурӯҳи WebSocket-и як ширкат."""
    return f"{GROUP_PREFIX}{company_id}"


# =============================================================================
# Луғати рӯйдодҳо (§18.7)
# =============================================================================
GOODS_RECEIPT_INSPECTION_REQUIRED: Final = "warehouse.goods_receipt.inspection_required"
GOODS_RECEIPT_REJECTED: Final = "warehouse.goods_receipt.rejected"
GOODS_RECEIPT_POSTED: Final = "warehouse.goods_receipt.posted"

STOCK_LOW: Final = "warehouse.stock.low"
STOCK_OUT: Final = "warehouse.stock.out"
STOCK_EXPIRY_NEAR: Final = "warehouse.stock.expiry_near"
STOCK_NEGATIVE_ATTEMPT: Final = "warehouse.stock.negative_attempt"

STOCK_COUNT_VARIANCE: Final = "warehouse.stock_count.variance"

MATERIAL_ISSUE_APPROVAL_REQUIRED: Final = "warehouse.material_issue.approval_required"
MATERIAL_ISSUE_ISSUED: Final = "warehouse.material_issue.issued"

MATERIAL_TRANSFER_DISPATCHED: Final = "warehouse.material_transfer.dispatched"
MATERIAL_TRANSFER_RECEIVED: Final = "warehouse.material_transfer.received"

RECEIPT_EVENTS: Final[frozenset[str]] = frozenset(
    {GOODS_RECEIPT_INSPECTION_REQUIRED, GOODS_RECEIPT_REJECTED, GOODS_RECEIPT_POSTED}
)
STOCK_EVENTS: Final[frozenset[str]] = frozenset(
    {STOCK_LOW, STOCK_OUT, STOCK_EXPIRY_NEAR, STOCK_NEGATIVE_ATTEMPT}
)
STOCK_COUNT_EVENTS: Final[frozenset[str]] = frozenset({STOCK_COUNT_VARIANCE})
ISSUE_EVENTS: Final[frozenset[str]] = frozenset(
    {MATERIAL_ISSUE_APPROVAL_REQUIRED, MATERIAL_ISSUE_ISSUED}
)
TRANSFER_EVENTS: Final[frozenset[str]] = frozenset(
    {MATERIAL_TRANSFER_DISPATCHED, MATERIAL_TRANSFER_RECEIVED}
)

#: Манбаи ЯГОНАИ ҳақиқат — frontend аз ҳамин рӯйхат router месозад.
EVENTS: Final[frozenset[str]] = (
    RECEIPT_EVENTS | STOCK_EVENTS | STOCK_COUNT_EVENTS | ISSUE_EVENTS | TRANSFER_EVENTS
)


# =============================================================================
# Филтри payload — рӯйхати САФЕД
# =============================================================================
ALLOWED_PAYLOAD_KEYS: Final[frozenset[str]] = frozenset(
    {
        "event",
        # Ҳувият ва рамзҳои хондашаванда
        "number",
        "code",
        "sku",
        "batch_number",
        "name",
        "title",
        # Ҳолат ва таснифот
        "status",
        "from_status",
        "to_status",
        "movement_type",
        "quality_status",
        "condition",
        "severity",
        # Ададҳо (Decimal -> сатри дақиқ)
        "quantity",
        "on_hand",
        "reserved",
        "available",
        "reorder_level",
        "counted_quantity",
        "snapshot_quantity",
        "variance",
        "count",
        "lines",
        "days_left",
        # Санаҳо
        "expiry_date",
        "expected_date",
        "posted_at",
        "received_at",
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
            log.debug("warehouse_payload_key_dropped", extra={"payload_key": name})
            continue
        coerced = _coerce(value)
        if coerced is _DROPPED:
            log.debug("warehouse_payload_value_dropped", extra={"payload_key": name})
            continue
        clean[name] = coerced
    return clean


# =============================================================================
# Payload-и доменҳо
# =============================================================================
def goods_receipt_payload(receipt: Any) -> dict[str, Any]:
    return {
        "goods_receipt_id": receipt.pk,
        "order_id": receipt.order_id,
        "supplier_id": receipt.supplier_id,
        "warehouse_id": receipt.warehouse_id,
        "number": receipt.number,
        "status": receipt.status,
        "posted_at": receipt.posted_at,
    }


def material_issue_payload(issue: Any) -> dict[str, Any]:
    return {
        "material_issue_id": issue.pk,
        "warehouse_id": issue.warehouse_id,
        "project_id": issue.project_id,
        "task_id": issue.task_id,
        "number": issue.number,
        "status": issue.status,
    }


def transfer_payload(movement: Any) -> dict[str, Any]:
    return {
        "movement_id": movement.pk,
        "warehouse_id": movement.warehouse_id,
        "destination_warehouse_id": movement.destination_warehouse_id,
        "number": movement.number,
        "movement_type": movement.movement_type,
        "status": movement.status,
    }


def stock_count_payload(count: Any) -> dict[str, Any]:
    return {
        "stock_count_id": count.pk,
        "warehouse_id": count.warehouse_id,
        "number": count.number,
        "status": count.status,
    }


def stock_level_payload(
    *, material_id: Any, warehouse_id: Any = None, on_hand: Any = None, reorder_level: Any = None
) -> dict[str, Any]:
    return {
        "material_id": material_id,
        "warehouse_id": warehouse_id,
        "on_hand": on_hand,
        "reorder_level": reorder_level,
    }


# =============================================================================
# Пахш
# =============================================================================
def broadcast_warehouse(
    company_id: Any, event: str, payload: Mapping[str, Any] | None = None
) -> None:
    """Рӯйдоди анборро ба гурӯҳи ``company.<company_id>`` мефиристад.

    Best-effort: ҳеҷ хатои қабати каналҳо ба даъваткунанда намерасад.
    """
    if event not in EVENTS:
        log.warning("warehouse_event_unknown", extra={"warehouse_event": event})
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
        log.debug("warehouse_broadcast_failed", extra={"warehouse_event": event})
