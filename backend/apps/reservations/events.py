"""Рӯйдодҳои realtime-и банди объект (Phase 12 — расмикунонии қарордод).

Пеш аз ин файл кодҳои рӯйдоди банд ҳамчун **сатри чопӣ** дар
``apps/reservations/services.py`` навишта мешуданд ва payload БЕ ҳеҷ филтр ба
гурӯҳи WebSocket-и ширкат мерафт. Ин модул ҳамон қарордоди
``apps/workforce/events.py``-ро меорад.

*** ЧАРО ЛИФОФА «inventory.event» АСТ, НА «reservation.event» ***

Банд ҳолати объектро иваз мекунад ва аз рӯзи аввал ҳамон шоҳмоти инвентарро
навсозӣ мекард: ``NotificationConsumer`` методи ``inventory_event`` дорад ва
frontend маҳз ба он обуна аст. Иваз кардани навъи лифофа dispatch-и Channels-ро
мешикаст. Қарор: **лифофа бетағйир**, вале рӯйхати сафед ҶУДО —
``broadcast_reservation`` payload-ро бо филтри худ тоза мекунад ва сипас қабати
пасти ``properties.events.send_inventory_envelope``-ро даъват мекунад. Ҳамин
далел дар ``apps/crm/events.py`` низ такрор мешавад.

*** Матни озод — ҳеҷ гоҳ ***

``reason`` (сабаби бекоркунӣ/озодкунӣ) ҲАТМист ва матни озоди корбар аст —
дар рӯйхати сафед НЕСТ. Маблағи пешпардохт низ нест: он маълумоти шартномавист
ва канали ширкат ҷои он нест (ҳамон қарори доменҳои ``portal``/``executive``).
"""

from __future__ import annotations

import logging
from collections.abc import Mapping
from typing import Any, Final

from apps.properties.events import (
    CONSUMER_HANDLER,
    DROPPED,
    EVENT_TYPE,
    GROUP_PREFIX,
    coerce_value,
    group_for,
    send_inventory_envelope,
)

log = logging.getLogger("buildhub.events")

# =============================================================================
# Қарордоди транспорт — АЙНАН ҳамон лифофаи инвентар (ниг. docstring-и модул)
# =============================================================================
__transport__ = (EVENT_TYPE, CONSUMER_HANDLER, GROUP_PREFIX, group_for)


# =============================================================================
# Луғати рӯйдодҳо
# =============================================================================
RESERVATION_CREATED: Final = "reservation.created"
RESERVATION_CONFIRMED: Final = "reservation.confirmed"
RESERVATION_CANCELLED: Final = "reservation.cancelled"
RESERVATION_RELEASED: Final = "reservation.released"
RESERVATION_EXTENDED: Final = "reservation.extended"
RESERVATION_EXPIRED: Final = "reservation.expired"
#: Банд ба шартнома гузашт (P0-1). Дар ``LIFECYCLE`` аст, на дар
#: ``TERMINATION``: объект озод НАМЕШАВАД — вай ``booked`` мемонад ва
#: ӯҳдадорӣ ба шартнома мегузарад. Шоҳмоти инвентар маҳз ҳаминро бояд
#: бифаҳмад, вагарна квартираи фурӯхташуда «озод шуд» намоиш дода мешуд.
RESERVATION_CONVERTED: Final = "reservation.converted"

LIFECYCLE_EVENTS: Final[frozenset[str]] = frozenset(
    {RESERVATION_CREATED, RESERVATION_CONFIRMED, RESERVATION_EXTENDED, RESERVATION_CONVERTED}
)
TERMINATION_EVENTS: Final[frozenset[str]] = frozenset(
    {RESERVATION_CANCELLED, RESERVATION_RELEASED, RESERVATION_EXPIRED}
)

#: Манбаи ЯГОНАИ ҳақиқат — ``event_catalog`` маҳз ҳаминро import мекунад.
EVENTS: Final[frozenset[str]] = LIFECYCLE_EVENTS | TERMINATION_EVENTS


# =============================================================================
# Филтри payload — рӯйхати САФЕД (на сиёҳ; ниг. docstring-и модул)
# =============================================================================
ALLOWED_PAYLOAD_KEYS: Final[frozenset[str]] = frozenset(
    {
        "event",
        # Ҳувияти хондашаванда — рақами банд аз counter-и сервер аст, на матн
        "reservation_number",
        "number",
        # Ҳолат ва таснифот (аз ``TextChoices``-и сервер)
        "status",
        "from_status",
        "to_status",
        "unit_status",
        "kind",
        "source",
        # Байрақҳои сервер
        "unit_released",
        "was_hold_owner",
        "auto_released",
        # Санаҳо ва мӯҳлат
        "hold_expires_at",
        "expires_at",
        "confirmed_at",
        "cancelled_at",
        "released_at",
        "date",
        # Ададҳо
        "count",
        "scanned",
        "expired",
        "released_units",
        "hold_hours",
    }
)

_ID_SUFFIXES: Final = ("_id", "_ids")


def is_allowed_key(key: str) -> bool:
    """Оё чунин калид ба payload-и оммавии ширкат роҳ дорад."""
    return key in ALLOWED_PAYLOAD_KEYS or key.endswith(_ID_SUFFIXES)


def scrub_payload(payload: Mapping[str, Any] | None) -> dict[str, Any]:
    """Payload-ро то калидҳои иҷозатдодашуда маҳдуд ва JSON-бехатар мекунад."""
    if not payload:
        return {}
    clean: dict[str, Any] = {}
    for key, value in payload.items():
        name = str(key)
        if not is_allowed_key(name):
            log.debug("reservation_payload_key_dropped", extra={"payload_key": name})
            continue
        coerced = coerce_value(value, scrub_payload)
        if coerced is DROPPED:
            log.debug("reservation_payload_value_dropped", extra={"payload_key": name})
            continue
        clean[name] = coerced
    return clean


# =============================================================================
# Пахш
# =============================================================================
def broadcast_reservation(
    company_id: Any, event: str, payload: Mapping[str, Any] | None = None
) -> None:
    """Рӯйдоди бандро ба гурӯҳи ``company.<company_id>`` мефиристад.

    Лифофа ҳамон ``inventory.event`` аст (ниг. docstring-и модул), вале филтр
    рӯйхати сафеди банд. Best-effort: ҳеҷ хатои қабати каналҳо ба даъваткунанда
    намерасад.
    """
    if event not in EVENTS:
        # Хатои барномасозист, на садама — пахш бекор намешавад, вале сабт
        # мемонад, то номи хатонавишт хомӯш гум нашавад.
        log.warning("reservation_event_unknown", extra={"reservation_event": event})
    send_inventory_envelope(company_id, event, scrub_payload(payload))


__all__ = [
    "ALLOWED_PAYLOAD_KEYS",
    "CONSUMER_HANDLER",
    "EVENTS",
    "EVENT_TYPE",
    "GROUP_PREFIX",
    "LIFECYCLE_EVENTS",
    "RESERVATION_CANCELLED",
    "RESERVATION_CONFIRMED",
    "RESERVATION_CONVERTED",
    "RESERVATION_CREATED",
    "RESERVATION_EXPIRED",
    "RESERVATION_EXTENDED",
    "RESERVATION_RELEASED",
    "TERMINATION_EVENTS",
    "broadcast_reservation",
    "group_for",
    "is_allowed_key",
    "scrub_payload",
]
