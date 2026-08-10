"""Рӯйдодҳои realtime-и портали муштарӣ (Phase 9, §60).

Ҳамон қарордоди ``apps/workforce/events.py`` (Phase 8), ``apps/finance/events.py``
(Phase 7) ва ``apps/construction/events.py`` (Phase 5):

* қабати ТРАНСПОРТ — аз моделҳо ҳеҷ чиз import намекунад; маълумот ҳамчун
  ``payload`` меояд ва ин ҷо танҳо филтр ва пахш мешавад;
* пахш BEST-EFFORT аст — афтидани қабати каналҳо (Redis) дархости кориро
  вайрон намекунад;
* payload филтри РӮЙХАТИ САФЕД дорад — гурӯҳи ``company.<id>`` ба ҲАМАИ
  узвҳои ширкат мерасад.

*** PII — ҚОИДАИ САХТТАРИНИ ТАМОМИ ЛОИҲА ***

Ин домен маълумоти шахсии ХАРИДОР ва рақамҳои шартномаро дар бар мегирад.
Бинобар ин рӯйхати сафед ин ҷо аз ҳамаи фазаҳои пешин ТАНГТАР аст: ба payload
ТАНҲО идентификатор (``*_id``), навъ/ҳолати аз ``TextChoices`` гирифташуда ва
ададҳои БЕЗАРАР (шумора, шумораи рӯз) роҳ доранд.

Ба payload ҲЕҶ ГОҲ намераванд:

* ном, насаб, номи намоишӣ, логин;
* телефон, email, суроға, рақами ҳуҷҷати шахсият;
* МАБЛАҒ — на ``amount``, на ``total``, на ``balance``, на ``currency``.
  Маблағи қист маълумоти тиҷоратии шахсист ва гурӯҳи ``company.<id>`` ба
  ҳамаи узвҳо (аз ҷумла ба корманди навбатдор) мерасад. Клиент маблағро
  тавассути REST-и муҳофизатшуда мегирад, на аз WebSocket;
* ҳар матни озоди муаллиф (шарҳ, сабаб, ёддошт).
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
#: (``type.replace(".", "_")``) — consumer БОЯД методи ``portal_event``
#: дошта бошад, вагарна dispatch пайвастагиро мекушад.
EVENT_TYPE: Final = "portal.event"

#: Номи методи consumer — ҲОСИЛШУДА, то қарордод ҳеҷ гоҳ ҷудо нашавад.
CONSUMER_HANDLER: Final = EVENT_TYPE.replace(".", "_")

#: Ҳамон гурӯҳи tenant, ки ``NotificationConsumer`` ҳангоми пайвастшавӣ
#: ба он ҳамроҳ мешавад.
GROUP_PREFIX: Final = "company."


def group_for(company_id: Any) -> str:
    """Номи гурӯҳи WebSocket-и як ширкат."""
    return f"{GROUP_PREFIX}{company_id}"


# =============================================================================
# Луғати рӯйдодҳо (§60)
# =============================================================================
CONTRACT_AVAILABLE: Final = "portal.contract.available"

INSTALLMENT_DUE_SOON: Final = "portal.installment.due_soon"
INSTALLMENT_OVERDUE: Final = "portal.installment.overdue"

PAYMENT_CONFIRMED: Final = "portal.payment.confirmed"
PAYMENT_REJECTED: Final = "portal.payment.rejected"

DOCUMENT_AVAILABLE: Final = "portal.document.available"

PROGRESS_UPDATED: Final = "portal.progress.updated"

REQUEST_REPLIED: Final = "portal.request.replied"
REQUEST_RESOLVED: Final = "portal.request.resolved"

HANDOVER_SCHEDULED: Final = "portal.handover.scheduled"
HANDOVER_READY: Final = "portal.handover.ready"

WARRANTY_UPDATED: Final = "portal.warranty.updated"

CONTRACT_EVENTS: Final[frozenset[str]] = frozenset({CONTRACT_AVAILABLE})
INSTALLMENT_EVENTS: Final[frozenset[str]] = frozenset({INSTALLMENT_DUE_SOON, INSTALLMENT_OVERDUE})
PAYMENT_EVENTS: Final[frozenset[str]] = frozenset({PAYMENT_CONFIRMED, PAYMENT_REJECTED})
DOCUMENT_EVENTS: Final[frozenset[str]] = frozenset({DOCUMENT_AVAILABLE})
PROGRESS_EVENTS: Final[frozenset[str]] = frozenset({PROGRESS_UPDATED})
REQUEST_EVENTS: Final[frozenset[str]] = frozenset({REQUEST_REPLIED, REQUEST_RESOLVED})
HANDOVER_EVENTS: Final[frozenset[str]] = frozenset({HANDOVER_SCHEDULED, HANDOVER_READY})
WARRANTY_EVENTS: Final[frozenset[str]] = frozenset({WARRANTY_UPDATED})

#: Манбаи ЯГОНАИ ҳақиқат — frontend аз ҳамин рӯйхат router месозад.
EVENTS: Final[frozenset[str]] = (
    CONTRACT_EVENTS
    | INSTALLMENT_EVENTS
    | PAYMENT_EVENTS
    | DOCUMENT_EVENTS
    | PROGRESS_EVENTS
    | REQUEST_EVENTS
    | HANDOVER_EVENTS
    | WARRANTY_EVENTS
)


# =============================================================================
# Филтри payload — рӯйхати САФЕД (на сиёҳ; ниг. docstring-и модул)
# =============================================================================
ALLOWED_PAYLOAD_KEYS: Final[frozenset[str]] = frozenset(
    {
        "event",
        # Ҳолат ва таснифот — ҲАМА аз ``TextChoices``-и сервер, на вуруди корбар.
        "status",
        "from_status",
        "to_status",
        "kind",
        "document_kind",
        "request_kind",
        "channel",
        "severity",
        "scope",
        # Ададҳои БЕЗАРАР. Маблағ ин ҷо ҚАСДАН НЕСТ (ниг. docstring-и модул).
        "count",
        "days_left",
        "days_overdue",
        "installment_index",
        "progress_percent",
        # Санаҳо — рӯзи муҳлат/воқеа; вақти дақиқи пардохт ҳам маълумоти
        # шахсӣ нест, вале маблағи он ҳаст ва он ин ҷо намеояд.
        "date",
        "due_date",
        "scheduled_date",
        "period_start",
        "period_end",
        "published_at",
    }
)

_ID_SUFFIXES: Final = ("_id", "_ids")

#: Калидҳое, ки бо суффикси иҷозатдодашуда тамом мешаванд, вале ҲАМЕША
#: партофта мешаванд. ``*_id``-и умумӣ роҳ дорад, зеро UUID худ ба худ
#: маънои шахсӣ надорад — вале ин чанд ном истиснои қасдананд.
_DENIED_KEYS: Final[frozenset[str]] = frozenset(
    {"national_id", "passport_id", "tax_id", "personal_id", "document_number_id"}
)


def is_allowed_key(key: str) -> bool:
    """Оё чунин калид ба payload-и оммавии ширкат роҳ дорад."""
    if key in _DENIED_KEYS:
        return False
    return key in ALLOWED_PAYLOAD_KEYS or key.endswith(_ID_SUFFIXES)


class _Dropped:
    """Нишонаи «қимат серияликунонӣ намешавад» — аз ``None`` фарқ мекунад."""


_DROPPED: Final = _Dropped()


def _coerce(value: Any) -> Any:
    """Қиматро ба шакли барои JSON/msgpack бехатар табдил медиҳад.

    Объекти ношинос ба ``str(...)`` табдил ДОДА НАМЕШАВАД — ``__str__``-и
    модел роҳи маъмултарини ихроҷи матни дохилист; чунин қимат партофта
    мешавад (ҳамон қарори Phase 5/6/7/8).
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
            log.debug("portal_payload_key_dropped", extra={"payload_key": name})
            continue
        coerced = _coerce(value)
        if coerced is _DROPPED:
            log.debug("portal_payload_value_dropped", extra={"payload_key": name})
            continue
        clean[name] = coerced
    return clean


# =============================================================================
# Пахш
# =============================================================================
def broadcast_portal(company_id: Any, event: str, payload: Mapping[str, Any] | None = None) -> None:
    """Рӯйдоди порталро ба гурӯҳи ``company.<company_id>`` мефиристад.

    Best-effort: ҳеҷ хатои қабати каналҳо ба даъваткунанда намерасад.
    """
    if event not in EVENTS:
        # Хатои барномасозист, на садама — пахш бекор намешавад, вале сабт
        # мемонад, то номи хатонавишт хомӯш гум нашавад.
        log.warning("portal_event_unknown", extra={"portal_event": event})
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
        log.debug("portal_broadcast_failed", extra={"portal_event": event})


__all__ = [
    "ALLOWED_PAYLOAD_KEYS",
    "CONSUMER_HANDLER",
    "CONTRACT_AVAILABLE",
    "CONTRACT_EVENTS",
    "DOCUMENT_AVAILABLE",
    "DOCUMENT_EVENTS",
    "EVENTS",
    "EVENT_TYPE",
    "GROUP_PREFIX",
    "HANDOVER_EVENTS",
    "HANDOVER_READY",
    "HANDOVER_SCHEDULED",
    "INSTALLMENT_DUE_SOON",
    "INSTALLMENT_EVENTS",
    "INSTALLMENT_OVERDUE",
    "PAYMENT_CONFIRMED",
    "PAYMENT_EVENTS",
    "PAYMENT_REJECTED",
    "PROGRESS_EVENTS",
    "PROGRESS_UPDATED",
    "REQUEST_EVENTS",
    "REQUEST_REPLIED",
    "REQUEST_RESOLVED",
    "WARRANTY_EVENTS",
    "WARRANTY_UPDATED",
    "broadcast_portal",
    "group_for",
    "is_allowed_key",
    "scrub_payload",
]
