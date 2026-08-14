"""Рӯйдодҳои realtime-и маркази иртибот (Phase 14, §W0-B).

Ҳамон қарордоди ``apps/workforce/events.py`` (Phase 8) ва
``apps/documents/events.py`` (Phase 13):

* қабати ТРАНСПОРТ — аз моделҳо ҳеҷ чиз import намекунад; маълумот ҳамчун
  ``payload`` меояд ва ин ҷо танҳо филтр ва пахш мешавад;
* пахш BEST-EFFORT аст — афтидани қабати каналҳо (Redis) дархости кориро
  вайрон намекунад;
* payload филтри РӮЙХАТИ САФЕД дорад — гурӯҳи ``company.<id>`` ба ҲАМАИ
  узвҳои ширкат мерасад.

*** PII ВА МАЗМУН — ҚОИДАИ САХТТАРИНИ ИН ДОМЕН ***

Ин домен бо МАЗМУНИ ПАЁМ кор мекунад ва маҳз ҳамин онро аз ҳамаи доменҳои
пештара фарқ мекунад. Гурӯҳи ``company.<id>`` ба ҳар корманди ширкат мерасад,
аз ҷумла ба онҳое, ки ``message.view`` надоранд. Бинобар ин ба payload ҲЕҶ ГОҲ
роҳ намеёбанд:

* ``body``/``message_body``/``text``/``preview`` — матни худи паём;
* ``subject`` — мавзӯъ (он одатан мазмунро такрор мекунад:
  «Қарзи шумо 12 400 сомонӣ»);
* ``to``/``cc``/``recipient_email``/``recipient_phone`` — суроға ва телефони
  ГИРАНДА, яъне PII-и мустақим;
* ``error_message`` — ҷавоби provider метавонад суроғаро айнан такрор кунад
  («550 5.1.1 <ali@example.com> unknown»).

Рӯйдод сигнали «ҳолат иваз шуд» аст, на нусхаи паём: мизоҷ тафсилотро аз
``GET /messages/{id}/`` мегирад — сарҳади дорои ``message.view``.

*** ҲАМОН РӮЙХАТ ДАР КАНАЛИ БЕРУНӢ ***

``apps/integrations/hooks.py::EXTERNAL_DENY_KEYS`` ҳамин калидҳоро БОЗ ЯК БОР
манъ мекунад. Ин такрори нолозим НЕСТ: филтри ин ҷо ба канали ДОХИЛӢ тааллуқ
дорад, филтри он ҷо — ба сервери БЕГОНА. Агар рӯзе касе ``subject``-ро ба
рӯйхати сафеди зерин илова кунад (масалан барои UI-и «паёми охирин»), мазмуни
паёми муштарӣ бе он филтри дуюм фавран ба сервери шарик мерафт.

*** ҲОЛАТИ ВАСЛ ***

Ҳар чор код ҲОЛО дар ``tests/test_integrations_event_wiring.py::NOT_YET_WIRED``
бо сабаб қайд шудаанд: сервиси паём (``services_message``) ва муҳаррики
автоматизатсия дар мавҷи W1 меоянд. Нуқтаи васл ҳамин ҷо мемонад —
``broadcast_messaging`` тайёр аст ва даъваткунанда танҳо як сатр илова
мекунад.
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
#: (``type.replace(".", "_")``) — consumer БОЯД методи ``messaging_event``
#: дошта бошад, вагарна dispatch пайвастагиро мекушад.
#:
#: 【ЧАРО ``messaging``, НА ``notifications``】``notify.message`` аллакай банд
#: аст: он лифофаи огоҳиномаи ЯКТОГИИ корбар (гурӯҳи ``user.<id>``) мебошад ва
#: аз рӯзи Phase 1 кор мекунад. Ин ҷо гурӯҳи ШИРКАТ аст ва мавзӯъ дигар —
#: паёми БЕРУНшаванда ва автоматизатсия. Як ном барои ду қарордоди гуногун
#: маҳз он ҷоест, ки мизоҷи frontend ба хатои хомӯш меафтад.
EVENT_TYPE: Final = "messaging.event"

#: Номи методи consumer — ҲОСИЛШУДА, то қарордод ҳеҷ гоҳ ҷудо нашавад.
CONSUMER_HANDLER: Final = EVENT_TYPE.replace(".", "_")

#: Ҳамон гурӯҳи tenant, ки ``NotificationConsumer`` ҳангоми пайвастшавӣ ба он
#: ҳамроҳ мешавад.
GROUP_PREFIX: Final = "company."


def group_for(company_id: Any) -> str:
    """Номи гурӯҳи WebSocket-и як ширкат."""
    return f"{GROUP_PREFIX}{company_id}"


# =============================================================================
# Луғати рӯйдодҳо
# =============================================================================
#: Паём аз ҳама каналҳои интихобшуда бомуваффақият рафт.
MESSAGE_SENT: Final = "message.sent"
#: Паём нарафт — ``reason_code`` сабаби МАШИНӢ мебарад, на матни provider.
MESSAGE_FAILED: Final = "message.failed"
#: Фиристодани оммавӣ хотима ёфт (муваффақ + ноком дар як ҷамъбаст).
#:
#: 【ЧАРО ЯК КОДИ ҶАМЪБАСТ, НА N-ТО ``message.sent``】Фиристодани оммавӣ ба
#: 500 муштарӣ 500 рӯйдод медод ва ҳам браузери ҳар корманд, ҳам сервери
#: шарикро бо садо пур мекард. Ҳодисаи МАЪНОДОР якто аст: «партия анҷом ёфт».
MESSAGE_BULK_COMPLETED: Final = "message.bulk_completed"
#: Қоидаи автоматизатсия кор кард ва паём(ҳо)-ро ба навбат гузошт.
AUTOMATION_TRIGGERED: Final = "automation.triggered"

MESSAGE_EVENTS: Final[frozenset[str]] = frozenset(
    {MESSAGE_SENT, MESSAGE_FAILED, MESSAGE_BULK_COMPLETED}
)
AUTOMATION_EVENTS: Final[frozenset[str]] = frozenset({AUTOMATION_TRIGGERED})

#: Манбаи ЯГОНАИ ҳақиқат — ``apps/integrations/event_catalog.py`` маҳз ҳаминро
#: import мекунад ва frontend аз ҳамин рӯйхат router месозад.
EVENTS: Final[frozenset[str]] = MESSAGE_EVENTS | AUTOMATION_EVENTS


# =============================================================================
# Филтри payload — рӯйхати САФЕД (на сиёҳ; ниг. docstring-и модул)
# =============================================================================
#: 【ЧАРО ``title`` ДАР РӮЙХАТ НЕСТ, ГАРЧАНДЕ ДОМЕНҲОИ ДИГАР ОНРО ДОРАНД】
#: Дар ``workforce``/``construction`` ``title`` номи объекти корист («Девори
#: ошёнаи 3»). Ин ҷо ``title``-и паём МАВЗӮИ он аст ва мазмунро айнан такрор
#: мекунад. Ҳамон калид, ду маънои тамоман гуногун — бинобар ин ин ҷо ҳатто
#: ном ҳам роҳ надорад.
ALLOWED_PAYLOAD_KEYS: Final[frozenset[str]] = frozenset(
    {
        "event",
        # Таснифот (аз ``TextChoices``/реестри код, на вуруди корбар)
        "channel",
        "channels",
        "status",
        "from_status",
        "to_status",
        "category",
        "template_code",
        "trigger",
        "trigger_code",
        "reason_code",
        "kind",
        "severity",
        "scope",
        "source",
        # Ададҳо — ҷамъбасти партия ва кӯшишҳо
        "attempt",
        "count",
        "total",
        "succeeded",
        "failed",
        "skipped",
        "queued",
        "recipients",
        # Санаҳо
        "sent_at",
        "failed_at",
        "scheduled_for",
        "completed_at",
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
    """Қиматро ба шакли барои JSON бехатар табдил медиҳад.

    Объекти ношинос ба ``str(...)`` табдил ДОДА НАМЕШАВАД — ``__str__``-и модел
    роҳи маъмултарини ихроҷи матни дохилист (ҳамон қарори Phase 5/6/7/8/13).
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
            log.debug("messaging_payload_key_dropped", extra={"payload_key": name})
            continue
        coerced = _coerce(value)
        if coerced is _DROPPED:
            log.debug("messaging_payload_value_dropped", extra={"payload_key": name})
            continue
        clean[name] = coerced
    return clean


# =============================================================================
# Payload-и домен — ЯГОНА таъриф барои пахш ва ``data``-и огоҳинома
# =============================================================================
def message_payload(message: Any, *, channel: str = "", reason_code: str = "") -> dict[str, Any]:
    """Ҳолати як паём. Матн, мавзӯъ ва суроғаи гиранда ҚАСДАН нестанд.

    ``reason_code`` коди МАШИНӢ аст (``channel_unavailable``,
    ``consent_missing``, ``provider_rejected``), на ҷавоби provider: ҷавоби
    хом метавонад суроғаи гирандаро айнан такрор кунад ва бо як сатр тамоми
    сиёсати PII-и ин файлро бекор мекард.
    """
    return {
        "message_id": getattr(message, "pk", None),
        "template_code": getattr(message, "template_code", "") or "",
        "category": getattr(message, "category", "") or "",
        "channel": channel or getattr(message, "channel", "") or "",
        "status": getattr(message, "status", "") or "",
        "reason_code": reason_code,
        "sent_at": getattr(message, "sent_at", None),
    }


def bulk_payload(batch: Any) -> dict[str, Any]:
    """Ҷамъбасти партия — РАҚАМ, на рӯйхати гирандагон.

    Рӯйхати ``recipient_ids`` ҳатто ҳамчун идентификатор дода намешавад:
    партияи 500-нафара payload-и 20 КБ месохт ва онро ба ҳар браузери ҳар
    корманд мефиристод. ``recipients`` ҳамагӣ ШУМОРА аст.
    """
    return {
        "batch_id": getattr(batch, "pk", None),
        "template_code": getattr(batch, "template_code", "") or "",
        "status": getattr(batch, "status", "") or "",
        "recipients": int(getattr(batch, "recipient_count", 0) or 0),
        "succeeded": int(getattr(batch, "succeeded_count", 0) or 0),
        "failed": int(getattr(batch, "failed_count", 0) or 0),
        "skipped": int(getattr(batch, "skipped_count", 0) or 0),
        "completed_at": getattr(batch, "completed_at", None),
    }


def automation_payload(rule: Any, *, queued: int = 0) -> dict[str, Any]:
    """Қоидаи автоматизатсия; ``name``-и дилхоҳи корбар ҚАСДАН нест.

    Номи қоидаро худи корбар менависад ва он метавонад ҳар чизро дар бар
    гирад («Ёддиҳонии қарзи Раҳимов»). ``trigger_code`` бошад аз реестри КОД
    меояд ва ҳеҷ маълумоти шахсӣ надорад.
    """
    return {
        "automation_id": getattr(rule, "pk", None),
        "trigger_code": getattr(rule, "trigger_code", "") or "",
        "template_code": getattr(rule, "template_code", "") or "",
        "status": getattr(rule, "status", "") or "",
        "queued": int(queued or 0),
    }


# =============================================================================
# Пахш
# =============================================================================
def broadcast_messaging(
    company_id: Any, event: str, payload: Mapping[str, Any] | None = None
) -> None:
    """Рӯйдоди иртиботро ба гурӯҳи ``company.<company_id>`` мефиристад.

    Best-effort: ҳеҷ хатои қабати каналҳо ба даъваткунанда намерасад.
    """
    if event not in EVENTS:
        # Хатои барномасозист, на садама — пахш бекор намешавад, вале сабт
        # мемонад, то номи хатонавишт хомӯш гум нашавад.
        log.warning("messaging_event_unknown", extra={"messaging_event": event})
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
        log.debug("messaging_broadcast_failed", extra={"messaging_event": event})


__all__ = [
    "ALLOWED_PAYLOAD_KEYS",
    "AUTOMATION_EVENTS",
    "AUTOMATION_TRIGGERED",
    "CONSUMER_HANDLER",
    "EVENTS",
    "EVENT_TYPE",
    "GROUP_PREFIX",
    "MESSAGE_BULK_COMPLETED",
    "MESSAGE_EVENTS",
    "MESSAGE_FAILED",
    "MESSAGE_SENT",
    "automation_payload",
    "broadcast_messaging",
    "bulk_payload",
    "group_for",
    "is_allowed_key",
    "message_payload",
    "scrub_payload",
]
