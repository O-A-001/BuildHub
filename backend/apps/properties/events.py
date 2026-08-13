"""Рӯйдодҳои realtime-и инвентар (Phase 2I, то қарордоди пурра — Phase 12).

Ҳамон қарордоди ``apps/workforce/events.py``, ``apps/finance/events.py`` ва
``apps/construction/events.py``:

* қабати ТРАНСПОРТ — аз моделҳо ҳеҷ чиз import намекунад; маълумот ҳамчун
  ``payload`` меояд ва ин ҷо танҳо филтр ва пахш мешавад;
* пахш BEST-EFFORT аст — афтидани қабати каналҳо (Redis) дархости кориро
  вайрон намекунад;
* payload филтри РӮЙХАТИ САФЕД дорад — гурӯҳи ``company.<id>`` ба ҲАМАИ
  узвҳои ширкат мерасад.

*** ҚАРОРИ НАРХ — ОШКОРО ҲУҶҶАТ ШУДААСТ ***

Доменҳои ``portal`` ва ``executive`` ҳар маблағро аз payload ҚАСДАН манъ
мекунанд (он ҷо маблағ маълумоти шартномавӣ/молиявии махфист), домени
``finance`` бошад иҷозат медиҳад. Инвентар ба гурӯҳи СЕЮМ мансуб аст:

    нархи объект (``base_price`` / ``current_price`` / ``price_per_sqm``)
    маълумоти ОММАВИСТ — маҳз ҳамин рақам дар сайти оммавии ширкат
    (``apps/public_site``) ба ҳар меҳмони беному нишон дода мешавад.

Бинобар ин манъ кардани он дар канали ДОХИЛИИ ширкат ҳеҷ чизро ҳифз
намекунад, вале шоҳмоти зиндаро мешиканад: ``unit.price_changed`` бе рақам
маъно надорад. Қарор: **нарх ИҶОЗАТ аст**. Ин истисно танҳо ба нархи
объект дахл дорад — тахфиф, ҳисоббаробаркунӣ ва нақшаи пардохт ба
инвентар тааллуқ надоранд ва дар рӯйхати сафед НЕСТАНД.

*** Матни озод — ҳеҷ гоҳ ***

``reason``, ``description``, ``note``, ``notes`` ва ҳар матни дигари
дастнависи корбар дар рӯйхати сафед НЕСТАНД: дар онҳо ном, телефон ва
шартҳои шахсии муштарӣ буда метавонад.

*** Ҳамсоягони канал ***

``apps/crm/events.py`` ва ``apps/reservations/events.py`` ҲАМИН лифофаро
(``inventory.event``) истифода мебаранд — сабабро дар docstring-и ҳамон
модулҳо бинед. Онҳо ``send_inventory_envelope``-ро бо payload-и АЛЛАКАЙ
тозашуда даъват мекунанд, то ҳар домен рӯйхати сафеди худро дошта бошад.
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
#: (``type.replace(".", "_")``) — consumer БОЯД методи ``inventory_event``
#: дошта бошад, вагарна dispatch пайвастагиро мекушад.
#:
#: *** ИН САТРРО ТАҒЙИР НАДИҲЕД *** — ``NotificationConsumer.inventory_event``
#: ва frontend аллакай ба он обуна ҳастанд.
EVENT_TYPE: Final = "inventory.event"

#: Номи методи consumer — ҲОСИЛШУДА, то қарордод ҳеҷ гоҳ ҷудо нашавад.
CONSUMER_HANDLER: Final = EVENT_TYPE.replace(".", "_")

#: Ҳамон гурӯҳи tenant, ки ``NotificationConsumer`` ҳангоми пайвастшавӣ
#: ба он ҳамроҳ мешавад.
GROUP_PREFIX: Final = "company."


def group_for(company_id: Any) -> str:
    """Номи гурӯҳи WebSocket-и як ширкат."""
    return f"{GROUP_PREFIX}{company_id}"


# =============================================================================
# Луғати рӯйдодҳо
# =============================================================================
UNIT_CREATED: Final = "unit.created"
UNIT_ARCHIVED: Final = "unit.archived"
UNIT_RESTORED: Final = "unit.restored"

UNIT_STATUS_CHANGED: Final = "unit.status_changed"
UNIT_PRICE_CHANGED: Final = "unit.price_changed"
UNIT_SALE_REVERSED: Final = "unit.sale_reversed"

UNIT_BULK_CHANGED: Final = "unit.bulk_changed"
UNIT_IMPORT_COMPLETED: Final = "unit.import_completed"

LIFECYCLE_EVENTS: Final[frozenset[str]] = frozenset({UNIT_CREATED, UNIT_ARCHIVED, UNIT_RESTORED})
STATE_EVENTS: Final[frozenset[str]] = frozenset(
    {UNIT_STATUS_CHANGED, UNIT_PRICE_CHANGED, UNIT_SALE_REVERSED}
)
BATCH_EVENTS: Final[frozenset[str]] = frozenset({UNIT_BULK_CHANGED, UNIT_IMPORT_COMPLETED})

#: Манбаи ЯГОНАИ ҳақиқат — frontend аз ҳамин рӯйхат router месозад ва
#: ``apps/integrations/event_catalog.py`` маҳз ҳаминро import мекунад.
EVENTS: Final[frozenset[str]] = LIFECYCLE_EVENTS | STATE_EVENTS | BATCH_EVENTS


# =============================================================================
# Филтри payload — рӯйхати САФЕД (на сиёҳ; ниг. docstring-и модул)
# =============================================================================
ALLOWED_PAYLOAD_KEYS: Final[frozenset[str]] = frozenset(
    {
        "event",
        # Ҳувият ва рамзҳои хондашаванда (аз ``__str__``-и модел НЕ — аз майдон)
        "number",
        "code",
        "name",
        "title",
        "floor",
        "entrance",
        "block",
        # Ҳолат ва таснифот (аз ``TextChoices``-и сервер, на вуруди корбар)
        "status",
        "from_status",
        "to_status",
        "unit_type",
        "layout",
        "finish_level",
        "op",
        # *** Нарх — ИҶОЗАТ (ниг. «ҚАРОРИ НАРХ» дар docstring-и модул) ***
        "base_price",
        "current_price",
        "price_per_sqm",
        "currency",
        # Ададҳо ва ченакҳо
        "area",
        "total_area",
        "living_area",
        "rooms",
        "count",
        "created",
        "updated",
        "failed",
        "total",
        # Санаҳо
        "date",
        "available_from",
        "reservation_expires_at",
    }
)

_ID_SUFFIXES: Final = ("_id", "_ids")


def is_allowed_key(key: str) -> bool:
    """Оё чунин калид ба payload-и оммавии ширкат роҳ дорад."""
    return key in ALLOWED_PAYLOAD_KEYS or key.endswith(_ID_SUFFIXES)


class _Dropped:
    """Нишонаи «қимат серияликунонӣ намешавад» — аз ``None`` фарқ мекунад."""

    def __repr__(self) -> str:  # pragma: no cover - танҳо барои сабт
        return "<DROPPED>"


#: Нишонаи ОММАВӢ — ``apps/crm`` ва ``apps/reservations`` ҳамин як нусхаи
#: қоидаи табдилро истифода мебаранд, то се нусхаи ҷудошаванда пайдо нашавад.
DROPPED: Final = _Dropped()

_Scrubber = Any  # ``Callable[[Mapping[str, Any]], dict[str, Any]]``


def coerce_value(value: Any, scrubber: _Scrubber = None) -> Any:
    """Қиматро ба шакли барои JSON/msgpack бехатар табдил медиҳад.

    Объекти ношинос ба ``str(...)`` табдил ДОДА НАМЕШАВАД — ``__str__``-и
    модел роҳи маъмултарини ихроҷи матни дохилист; чунин қимат ``DROPPED``
    мегардад (ҳамон қарори Phase 5/6/7/8.9).

    ``scrubber`` филтри домени даъваткунанда аст ва ба ``Mapping``-и дохилӣ
    татбиқ мешавад — ҳамин тавр рекурсия рӯйхати сафеди ХУДИ домен мемонад.
    """
    if value is None or isinstance(value, (bool, int, float, str)):
        return value
    if isinstance(value, (Decimal, uuid.UUID)):
        return str(value)
    if isinstance(value, (datetime.datetime, datetime.date, datetime.time)):
        return value.isoformat()
    if isinstance(value, Mapping):
        return (scrubber or scrub_payload)(value)
    if isinstance(value, (set, frozenset)):
        return [
            item
            for item in (coerce_value(v, scrubber) for v in sorted(value, key=str))
            if item is not DROPPED
        ]
    if isinstance(value, (list, tuple)):
        return [item for item in (coerce_value(v, scrubber) for v in value) if item is not DROPPED]
    return DROPPED


def scrub_payload(payload: Mapping[str, Any] | None) -> dict[str, Any]:
    """Payload-ро то калидҳои иҷозатдодашуда маҳдуд ва JSON-бехатар мекунад."""
    if not payload:
        return {}
    clean: dict[str, Any] = {}
    for key, value in payload.items():
        name = str(key)
        if not is_allowed_key(name):
            log.debug("inventory_payload_key_dropped", extra={"payload_key": name})
            continue
        coerced = coerce_value(value, scrub_payload)
        if coerced is DROPPED:
            log.debug("inventory_payload_value_dropped", extra={"payload_key": name})
            continue
        clean[name] = coerced
    return clean


# =============================================================================
# Пахш
# =============================================================================
def send_inventory_envelope(
    company_id: Any, event: str, payload: Mapping[str, Any] | None = None
) -> None:
    """Лифофаи ``inventory.event``-ро мефиристад — БЕ филтр.

    Қабати ПАСТ. ``payload`` бояд АЛЛАКАЙ аз ``scrub_payload``-и домени худ
    гузашта бошад. Ин функсия барои ``apps/crm`` ва ``apps/reservations``
    кушода аст, ки ҳамин лифофаро истифода мебаранд, вале рӯйхати сафеди
    ХУДРО доранд (ниг. docstring-и ҳамон модулҳо).

    Best-effort: ҳеҷ хатои қабати каналҳо ба даъваткунанда намерасад.
    """
    try:
        from asgiref.sync import async_to_sync
        from channels.layers import get_channel_layer

        layer = get_channel_layer()
        if layer is None:
            return
        async_to_sync(layer.group_send)(
            group_for(company_id),
            # ``event`` ПАС аз spread — payload номи рӯйдодро иваз карда наметавонад.
            {"type": EVENT_TYPE, "payload": {**(payload or {}), "event": event}},
        )
    except Exception:  # pragma: no cover - realtime is best effort
        log.debug("inventory_broadcast_failed", extra={"inventory_event": event})


def broadcast_inventory(
    company_id: Any, event: str, payload: Mapping[str, Any] | None = None
) -> None:
    """Рӯйдоди инвентарро ба гурӯҳи ``company.<company_id>`` мефиристад."""
    if event not in EVENTS:
        # Хатои барномасозист, на садама — пахш бекор намешавад, вале сабт
        # мемонад, то номи хатонавишт хомӯш гум нашавад.
        log.warning("inventory_event_unknown", extra={"inventory_event": event})
    send_inventory_envelope(company_id, event, scrub_payload(payload))


__all__ = [
    "ALLOWED_PAYLOAD_KEYS",
    "BATCH_EVENTS",
    "CONSUMER_HANDLER",
    "DROPPED",
    "EVENTS",
    "EVENT_TYPE",
    "GROUP_PREFIX",
    "LIFECYCLE_EVENTS",
    "STATE_EVENTS",
    "UNIT_ARCHIVED",
    "UNIT_BULK_CHANGED",
    "UNIT_CREATED",
    "UNIT_IMPORT_COMPLETED",
    "UNIT_PRICE_CHANGED",
    "UNIT_RESTORED",
    "UNIT_SALE_REVERSED",
    "UNIT_STATUS_CHANGED",
    "broadcast_inventory",
    "coerce_value",
    "group_for",
    "is_allowed_key",
    "scrub_payload",
    "send_inventory_envelope",
]
