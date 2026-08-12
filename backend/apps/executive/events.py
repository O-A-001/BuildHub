"""Рӯйдодҳои realtime-и Маркази назорати роҳбарият (Phase 10).

Ҳамон қарордоди ``apps/portal/events.py`` (Phase 9), ``apps/workforce/events.py``
(Phase 8) ва ``apps/finance/events.py`` (Phase 7):

* қабати ТРАНСПОРТ — аз моделҳо ҳеҷ чиз import намекунад;
* пахш BEST-EFFORT аст — афтидани қабати каналҳо (Redis) дархости кориро
  вайрон намекунад;
* payload филтри РӮЙХАТИ САФЕД дорад — гурӯҳи ``company.<id>`` ба ҲАМАИ
  узвҳои ширкат мерасад.

*** ЧАРО РӮЙХАТИ ИН ДОМЕН АЗ ҲАМА ТАНГТАР АСТ ***

Маркази назорат маҳз ҷамъбасти РАҚАМҲОИ ҲАССОС аст: даромад, фарқи буҷет,
қарзи муштариён. Ҳамин ки як маблағ ба payload афтад, он ба ҳар узви фаъоли
ширкат мерасад — аз ҷумла ба муҳандиси навбатдор, ки ҳеҷ гоҳ
``executive.view_financial`` надошт. WebSocket иҷозатро НАМЕСАНҶАД: гурӯҳ
ба сатҳи tenant аст, на ба сатҳи RBAC.

Бинобар ин ба payload ТАНҲО инҳо роҳ доранд:

* идентификатор (``*_id`` / ``*_ids``);
* коди ҲОЛАТ ё таснифот аз ``TextChoices``-и сервер (``status``,
  ``severity``, ``health``, ``kpi_code``, ``domain``);
* шумораи безарар (``count``) ва сана.

Ба payload ҲЕҶ ГОҲ намераванд:

* МАБЛАҒ ва қимати KPI — на ``value``, на ``amount``, на ``delta``, на
  ``target_value``. Клиент рақамро аз REST-и муҳофизатшуда мегирад, ки
  ``executive.view_financial`` -ро месанҷад;
* ном, насаб, логин, телефон, email — ҳар PII;
* ҳар матни озоди муаллиф (тавсифи хатар, сабаби огоҳӣ, ёддошт).

Яъне рӯйдод сигнали «чизе иваз шуд, аз нав хон» аст, на интиқоли маълумот.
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
#: (``type.replace(".", "_")``) — consumer БОЯД методи ``executive_event``
#: дошта бошад, вагарна dispatch пайвастагиро мекушад.
EVENT_TYPE: Final = "executive.event"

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
ALERT_CREATED: Final = "executive.alert.created"
ALERT_RESOLVED: Final = "executive.alert.resolved"

RISK_CREATED: Final = "executive.risk.created"
RISK_UPDATED: Final = "executive.risk.updated"

#: ЯГОНА рӯйдоде, ки префикси ``executive.`` НАДОРАД ва ин қасдан: тағйири
#: «саломатии лоиҳа» на танҳо ба мизи кории роҳбар, балки ба ҳар экрани
#: лоиҳа тааллуқ дорад — номи он аз субъект (``project``) сар мешавад.
PROJECT_HEALTH_CHANGED: Final = "project.health.changed"

ALERT_EVENTS: Final[frozenset[str]] = frozenset({ALERT_CREATED, ALERT_RESOLVED})
RISK_EVENTS: Final[frozenset[str]] = frozenset({RISK_CREATED, RISK_UPDATED})
HEALTH_EVENTS: Final[frozenset[str]] = frozenset({PROJECT_HEALTH_CHANGED})

#: Манбаи ЯГОНАИ ҳақиқат — frontend аз ҳамин рӯйхат router месозад.
EVENTS: Final[frozenset[str]] = ALERT_EVENTS | RISK_EVENTS | HEALTH_EVENTS


# =============================================================================
# Филтри payload — рӯйхати САФЕД (на сиёҳ; ниг. docstring-и модул)
# =============================================================================
ALLOWED_PAYLOAD_KEYS: Final[frozenset[str]] = frozenset(
    {
        "event",
        # Ҳолат ва таснифот — ҲАМА аз сервер, на вуруди корбар.
        "status",
        "from_status",
        "to_status",
        "severity",
        "from_severity",
        "to_severity",
        "health",
        "from_health",
        "to_health",
        "kind",
        "category",
        "domain",
        "scope",
        # Сатҳи хатар (``low|medium|high|critical``) — он аз
        # ``models_risk.RiskLevel`` меояд, яъне коди СЕРВЕРӢ аст ва аз
        # ``probability × impact`` ҳосил мешавад. Худи ду тира ва матни
        # тавсиф ин ҷо ҚАСДАН НЕСТАНД.
        "level",
        # Коди KPI — он аз реестри БАСТАИ код меояд (``kpi_registry``), яъне
        # матни озоди корбар нест ва ҳеҷ маълумоти шахсӣ дар бар надорад.
        # Худи ҚИМАТ бошад ин ҷо ҚАСДАН НЕСТ.
        "kpi_code",
        # Адади безарар: чанд сатр иваз шуд. Қимати KPI НЕСТ.
        "count",
        # Санаҳо — рӯзи воқеа/давра.
        "date",
        "period_start",
        "period_end",
        "detected_at",
        "resolved_at",
    }
)

_ID_SUFFIXES: Final = ("_id", "_ids")

#: Калидҳое, ки бо суффикси иҷозатдодашуда тамом мешаванд, вале ҲАМЕША
#: партофта мешаванд (ҳамон рӯйхати Phase 9).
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
    мешавад (ҳамон қарори Phase 5–9).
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
            log.debug("executive_payload_key_dropped", extra={"payload_key": name})
            continue
        coerced = _coerce(value)
        if coerced is _DROPPED:
            log.debug("executive_payload_value_dropped", extra={"payload_key": name})
            continue
        clean[name] = coerced
    return clean


# =============================================================================
# Пахш
# =============================================================================
def broadcast_executive(
    company_id: Any, event: str, payload: Mapping[str, Any] | None = None
) -> None:
    """Рӯйдоди Маркази назоратро ба гурӯҳи ``company.<company_id>`` мефиристад.

    Best-effort: ҳеҷ хатои қабати каналҳо ба даъваткунанда намерасад.
    """
    if event not in EVENTS:
        # Хатои барномасозист, на садама — пахш бекор намешавад, вале сабт
        # мемонад, то номи хатонавишт хомӯш гум нашавад.
        log.warning("executive_event_unknown", extra={"executive_event": event})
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
        log.debug("executive_broadcast_failed", extra={"executive_event": event})


__all__ = [
    "ALERT_CREATED",
    "ALERT_EVENTS",
    "ALERT_RESOLVED",
    "ALLOWED_PAYLOAD_KEYS",
    "CONSUMER_HANDLER",
    "EVENTS",
    "EVENT_TYPE",
    "GROUP_PREFIX",
    "HEALTH_EVENTS",
    "PROJECT_HEALTH_CHANGED",
    "RISK_CREATED",
    "RISK_EVENTS",
    "RISK_UPDATED",
    "broadcast_executive",
    "group_for",
    "is_allowed_key",
    "scrub_payload",
]
