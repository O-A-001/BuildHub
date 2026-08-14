"""Рӯйдодҳои realtime-и CRM (Phase 12 — расмикунонии қарордод).

Пеш аз ин файл кодҳои рӯйдоди CRM ҳамчун **сатри чопӣ** дар ҷои даъват
навишта мешуданд ва payload БЕ ҳеҷ филтр ба гурӯҳи WebSocket-и ширкат
мерафт. Ин модул ҳамон қарордоди ``apps/workforce/events.py``-ро меорад:
константаҳо, ``EVENTS``, рӯйхати сафед ва пахши best-effort.

*** ЧАРО ЛИФОФА «inventory.event» АСТ, НА «crm.event» ***

Рӯйдодҳои CRM аз рӯзи аввал ба ҳамон лифофаи ``inventory.event`` мерафтанд:
шоҳмоти инвентар ва тахтаи CRM як канали ягона доранд, ``NotificationConsumer``
методи ``inventory_event`` дорад ва frontend маҳз ба он обуна аст. Иваз кардани
навъи лифофа ба ``crm.event`` consumer-ро (dispatch пайвастагиро мекушад) ва
frontend-ро мешикаст — ин **тағйири вайронкунанда** мебуд ва ба доираи Phase 12
дохил намешавад.

Бинобар ин қарор: **лифофа бетағйир**, вале рӯйхати сафед ҶУДО. ``broadcast_crm``
payload-ро бо рӯйхати сафеди CRM тоза мекунад ва сипас қабати пасти
``properties.events.send_inventory_envelope``-ро даъват мекунад. Ҳамин тавр:

* ҳеҷ рӯйдод номи худро иваз намекунад;
* ``properties`` маҷбур намешавад калидҳои CRM-ро (``is_private``,
  ``scheduled_start``, ``interest_level`` …) ба рӯйхати сафеди худ дарорад;
* ҳар домен танҳо ба филтри худ ҷавобгар аст.

*** PII — ҚОИДАИ САХТИ ИН ДОМЕН ***

CRM феҳристи муштариён аст. Ба payload ТАНҲО ҳувияти истинодӣ (``*_id``),
кодҳои ҳолати серверӣ ва вақти таъиншуда роҳ доранд. ``subject``,
``description``, ``outcome``, ``location``, ``body``, ``reason``, ном, телефон
ва email дар рӯйхати сафед НЕСТАНД ва ҳеҷ гоҳ илова намешаванд — гиранда бо
``*_id`` сатрро аз API мехонад ва он ҷо ҳам иҷозат ва ҳам қоидаи ``is_private``
аллакай татбиқ мешавад.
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
ACTIVITY_CREATED: Final = "crm.activity.created"
ACTIVITY_ASSIGNED: Final = "crm.activity.assigned"
ACTIVITY_COMPLETED: Final = "crm.activity.completed"
ACTIVITY_CANCELLED: Final = "crm.activity.cancelled"
ACTIVITY_RESCHEDULED: Final = "crm.activity.rescheduled"
ACTIVITY_REOPENED: Final = "crm.activity.reopened"

NOTE_CREATED: Final = "crm.note.created"
NOTE_REVISED: Final = "crm.note.revised"
NOTE_ARCHIVED: Final = "crm.note.archived"

SHOWING_SCHEDULED: Final = "crm.showing.scheduled"
SHOWING_CONFIRMED: Final = "crm.showing.confirmed"
SHOWING_RESCHEDULED: Final = "crm.showing.rescheduled"
SHOWING_COMPLETED: Final = "crm.showing.completed"
SHOWING_CANCELLED: Final = "crm.showing.cancelled"
SHOWING_NO_SHOW: Final = "crm.showing.no_show"

#: *** ТАРИХӢ — префикс ``crm_unit_interest``, на ``crm`` ***
#: Ин чор код аз Phase 3 мондаанд ва ``apps/integrations/event_catalog.py``
#: онҳоро ҳамчун истиснои ОШКОР ба домени ``crm`` мансуб медонад. Ном иваз
#: НАМЕШАВАД — frontend ба ҳамин сатрҳо обуна аст.
UNIT_INTEREST_CREATED: Final = "crm_unit_interest.created"
UNIT_INTEREST_MADE_PRIMARY: Final = "crm_unit_interest.made_primary"
UNIT_INTEREST_REJECTED: Final = "crm_unit_interest.rejected"
UNIT_INTEREST_RESTORED: Final = "crm_unit_interest.restored"

ACTIVITY_EVENTS: Final[frozenset[str]] = frozenset(
    {
        ACTIVITY_CREATED,
        ACTIVITY_ASSIGNED,
        ACTIVITY_COMPLETED,
        ACTIVITY_CANCELLED,
        ACTIVITY_RESCHEDULED,
        ACTIVITY_REOPENED,
    }
)
NOTE_EVENTS: Final[frozenset[str]] = frozenset({NOTE_CREATED, NOTE_REVISED, NOTE_ARCHIVED})
SHOWING_EVENTS: Final[frozenset[str]] = frozenset(
    {
        SHOWING_SCHEDULED,
        SHOWING_CONFIRMED,
        SHOWING_RESCHEDULED,
        SHOWING_COMPLETED,
        SHOWING_CANCELLED,
        SHOWING_NO_SHOW,
    }
)
UNIT_INTEREST_EVENTS: Final[frozenset[str]] = frozenset(
    {
        UNIT_INTEREST_CREATED,
        UNIT_INTEREST_MADE_PRIMARY,
        UNIT_INTEREST_REJECTED,
        UNIT_INTEREST_RESTORED,
    }
)

#: Манбаи ЯГОНАИ ҳақиқат — ``event_catalog`` маҳз ҳаминро import мекунад.
EVENTS: Final[frozenset[str]] = (
    ACTIVITY_EVENTS | NOTE_EVENTS | SHOWING_EVENTS | UNIT_INTEREST_EVENTS
)


# =============================================================================
# Филтри payload — рӯйхати САФЕД (на сиёҳ; ниг. docstring-и модул)
# =============================================================================
ALLOWED_PAYLOAD_KEYS: Final[frozenset[str]] = frozenset(
    {
        "event",
        # Ҳолат ва таснифот — ҲАМА аз ``TextChoices``-и сервер, на вуруди корбар
        "status",
        "from_status",
        "to_status",
        "priority",
        "interest_level",
        "kind",
        "channel",
        "direction",
        "outcome_code",
        "source",
        # Истиноди ҳувият (UUID) — на ном, на телефон, на email
        "assigned_to",
        "assigned_agent",
        "supersedes",
        # Байрақҳои сервер
        "is_private",
        "is_current",
        "is_primary",
        "is_active",
        # Вақти таъиншуда (аз ``__str__`` не — аз майдони санавӣ)
        "scheduled_start",
        "scheduled_end",
        "due_at",
        "completed_at",
        "date",
        # Ададҳо
        "count",
        "duration_minutes",
    }
)

_ID_SUFFIXES: Final = ("_id", "_ids")


def is_allowed_key(key: str) -> bool:
    """Оё чунин калид ба payload-и оммавии ширкат роҳ дорад."""
    return key in ALLOWED_PAYLOAD_KEYS or key.endswith(_ID_SUFFIXES)


def scrub_payload(payload: Mapping[str, Any] | None) -> dict[str, Any]:
    """Payload-ро то калидҳои иҷозатдодашуда маҳдуд ва JSON-бехатар мекунад.

    Табдили қиматҳо АЙНАН ҳамон қарордоди ``properties``-ро истифода мебарад
    (``Decimal``/``UUID`` → сатр, сана → ISO, ``Mapping`` → рекурсия, объекти
    ношинос → партофта мешавад) — то ду нусхаи ҷудошаванда пайдо нашавад.
    """
    if not payload:
        return {}
    clean: dict[str, Any] = {}
    for key, value in payload.items():
        name = str(key)
        if not is_allowed_key(name):
            log.debug("crm_payload_key_dropped", extra={"payload_key": name})
            continue
        coerced = coerce_value(value, scrub_payload)
        if coerced is DROPPED:
            log.debug("crm_payload_value_dropped", extra={"payload_key": name})
            continue
        clean[name] = coerced
    return clean


# =============================================================================
# Пахш
# =============================================================================
def broadcast_crm(company_id: Any, event: str, payload: Mapping[str, Any] | None = None) -> None:
    """Рӯйдоди CRM-ро ба гурӯҳи ``company.<company_id>`` мефиристад.

    Лифофа ҳамон ``inventory.event`` аст (ниг. docstring-и модул), вале филтр
    рӯйхати сафеди CRM. Best-effort: ҳеҷ хатои қабати каналҳо ба даъваткунанда
    намерасад.
    """
    if event not in EVENTS:
        # Хатои барномасозист, на садама — пахш бекор намешавад, вале сабт
        # мемонад, то номи хатонавишт хомӯш гум нашавад.
        log.warning("crm_event_unknown", extra={"crm_event": event})
    send_inventory_envelope(company_id, event, scrub_payload(payload))


__all__ = [
    "ACTIVITY_ASSIGNED",
    "ACTIVITY_CANCELLED",
    "ACTIVITY_COMPLETED",
    "ACTIVITY_CREATED",
    "ACTIVITY_EVENTS",
    "ACTIVITY_REOPENED",
    "ACTIVITY_RESCHEDULED",
    "ALLOWED_PAYLOAD_KEYS",
    "CONSUMER_HANDLER",
    "EVENTS",
    "EVENT_TYPE",
    "GROUP_PREFIX",
    "NOTE_ARCHIVED",
    "NOTE_CREATED",
    "NOTE_EVENTS",
    "NOTE_REVISED",
    "SHOWING_CANCELLED",
    "SHOWING_COMPLETED",
    "SHOWING_CONFIRMED",
    "SHOWING_EVENTS",
    "SHOWING_NO_SHOW",
    "SHOWING_RESCHEDULED",
    "SHOWING_SCHEDULED",
    "UNIT_INTEREST_CREATED",
    "UNIT_INTEREST_EVENTS",
    "UNIT_INTEREST_MADE_PRIMARY",
    "UNIT_INTEREST_REJECTED",
    "UNIT_INTEREST_RESTORED",
    "broadcast_crm",
    "group_for",
    "is_allowed_key",
    "scrub_payload",
]
