"""Рӯйдодҳои realtime-и маркази ҳуҷҷат (Phase 13).

Ҳамон қарордоди ``apps/workforce/events.py`` (Phase 8) ва
``apps/finance/events.py`` (Phase 7):

* қабати ТРАНСПОРТ — аз моделҳо ҳеҷ чиз import намекунад;
* пахш BEST-EFFORT аст — афтидани Redis дархости кориро вайрон намекунад;
* payload филтри РӮЙХАТИ САФЕД дорад — гурӯҳи ``company.<id>`` ба ҲАМАИ
  узвҳои ширкат мерасад.

*** ЧАРО ``document.indexed`` РӮЙДОД НЕСТ ***

Ҷолиб буд ҳар индексатсияро эълон кардан, вале он САДО мебуд, на ҳодиса:
reindex-и шабона метавонад даҳҳо ҳазор сатрро нав кунад ва ҳар кадоме як паём
ба ҳар браузери ҳар корманд мефиристод. Ҳамон сабаб ``document.access_denied``-ро
низ рад мекунад: рад шудани дастрасӣ ҳодисаи АУДИТ аст ва ҷои он
``apps/audit``, на канали realtime-и оммавии ширкат — вагарна ҳар корманд
мебинад, ки ҳамкораш ба кадом ҳуҷҷати махфӣ кӯшиш кард.

Мемонад се ҳодисаи ВОҚЕАН маънодор — ҳамаи онҳо ба ДЕЛЕГАТСИЯи тасдиқ
тааллуқ доранд, зеро танҳо онҳо ҳуқуқи қарори каси дигарро иваз мекунанд ва
бояд фавран намоён шаванд.

*** ВАСЛКУНӢ — АНҶОМ ЁФТ (W1-A) ***

Ҳар се код акнун аз коди ВОҚЕӢ фиристода мешавад ва аз
``tests/test_integrations_event_wiring.py::NOT_YET_WIRED`` бароварда шудааст:

* ``delegation_created``/``delegation_revoked`` —
  ``services_delegation.create_delegation``/``revoke_delegation``;
* ``delegated_decision`` — ``services_delegation.announce_delegated_decision``,
  ки ``apps/procurement/services_approvals.decide`` онро ҳангоми қарори аз номи
  каси дигар даъват мекунад.

Нуқтаи васл ҳамеша дар ``apps/documents/`` мемонад, ҳатто вақте ки ҳодиса дар
``procurement`` рӯй медиҳад: домени рӯйдод соҳиби пахши он аст.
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
#: (``type.replace(".", "_")``) — consumer БОЯД методи ``documents_event``
#: дошта бошад, вагарна dispatch пайвастагиро мекушад.
EVENT_TYPE: Final = "documents.event"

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
#: Корбар ҳуқуқи тасдиқи худро ба каси дигар дод.
DELEGATION_CREATED: Final = "approval.delegation_created"
#: Делегатсия пеш аз мӯҳлат бекор карда шуд.
DELEGATION_REVOKED: Final = "approval.delegation_revoked"
#: Қарори тасдиқ АЗ НОМИ каси дигар қабул шуд. Ин ҳодисаи алоҳидаи муҳим аст:
#: соҳиби аслии қадам бояд бидонад, ки ба ҷои ӯ кӣ ва кай қарор гирифт.
DELEGATED_DECISION: Final = "approval.delegated_decision"

DELEGATION_EVENTS: Final[frozenset[str]] = frozenset(
    {DELEGATION_CREATED, DELEGATION_REVOKED, DELEGATED_DECISION}
)

#: Манбаи ЯГОНАИ ҳақиқат — ``apps/integrations/event_catalog.py`` маҳз ҳаминро
#: import мекунад ва frontend аз ҳамин рӯйхат router месозад.
EVENTS: Final[frozenset[str]] = DELEGATION_EVENTS


# =============================================================================
# Филтри payload — рӯйхати САФЕД (на сиёҳ)
# =============================================================================
#: 【ЧАРО ``reason`` ВА ``title`` ДАР РӮЙХАТ НЕСТАНД】
#: Сабаби делегатсия матни ОЗОДи корбар аст («ба рухсатӣ меравам, дар бемористон
#: ҳастам») ва номи ҳуҷҷат метавонад мазмуни махфиро ошкор кунад
#: («Шартномаи ... — 2.4 млн»). Гурӯҳи ``company.<id>`` ба ҲАМАИ узвҳо мерасад,
#: аз ҷумла ба онҳое, ки ҳатто ``document.register_view`` надоранд. Бинобар ин
#: payload танҳо ҲУВИЯТ ва ТАСНИФОТ мебарад; матни намоишро мизоҷ баъд аз
#: сарҳади дорои иҷозат мегирад.
ALLOWED_PAYLOAD_KEYS: Final[frozenset[str]] = frozenset(
    {
        "event",
        # Таснифот (аз ``TextChoices``/реестри код, на вуруди корбар)
        "kind",
        "module",
        "decision",
        "scope",
        "status",
        # Санаҳо
        "starts_on",
        "ends_on",
        "decided_at",
        # Ададҳо
        "step_order",
        "count",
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
    роҳи маъмултарини ихроҷи матни дохилист (ҳамон қарори Phase 5/6/7/8).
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
            log.debug("documents_payload_key_dropped", extra={"payload_key": name})
            continue
        coerced = _coerce(value)
        if coerced is _DROPPED:
            log.debug("documents_payload_value_dropped", extra={"payload_key": name})
            continue
        clean[name] = coerced
    return clean


# =============================================================================
# Payload-и домен — ЯГОНА таъриф барои пахш ва ``data``-и огоҳинома
# =============================================================================
def delegation_payload(delegation: Any) -> dict[str, Any]:
    """Делегатсия; ``reason`` ҚАСДАН нест — матни озоди муаллиф.

    ``scope`` ТАСНИФОТ аст, на рӯйхат: ``"all"`` ё ``"selected"``. Рӯйхати
    пурраи навъҳо ба гурӯҳи ``company.<id>`` намеравад — он мегӯяд, кадом
    модулҳо дар ширкат ҷараёни тасдиқ доранд, ва ин барои ҳар корманд лозим
    нест. Мизоҷ рӯйхатро аз ``GET /documents/delegations/`` (бо иҷозат) мегирад.
    """
    types = list(getattr(delegation, "document_types", None) or [])
    return {
        "delegation_id": delegation.pk,
        "delegator_membership_id": getattr(delegation, "delegator_id", None),
        "delegate_membership_id": getattr(delegation, "delegate_id", None),
        "scope": "selected" if types else "all",
        "count": len(types),
        "starts_on": getattr(delegation, "starts_at", None),
        "ends_on": getattr(delegation, "ends_at", None),
        "status": "active" if getattr(delegation, "is_active", False) else "revoked",
    }


def delegated_decision_payload(
    decision: Any,
    *,
    kind: str = "",
    delegate_membership_id: Any = None,
    on_behalf_of_membership_id: Any = None,
) -> dict[str, Any]:
    """Қарори аз номи каси дигар; ``comment``/``reason`` ҚАСДАН нест.

    ``kind`` ва ду идентификатори узвият аз ДАЪВАТКУНАНДА меоянд, на аз сатри
    қарор: ``ApprovalDecision`` ҷадвали ``procurement`` аст ва майдони
    «аз номи кӣ»-и алоҳида надорад — он дар ``snapshot`` меистад (ниг.
    ``services_approvals.decide``). Кашидани маълумот аз JSON-и snapshot дар
    қабати транспорт қарордоди хомӯшро месохт.
    """
    return {
        "decision_id": decision.pk,
        "document_id": getattr(decision, "document_id", None),
        "kind": kind,
        "decision": getattr(decision, "decision", ""),
        "step_order": getattr(getattr(decision, "step", None), "sequence", None),
        "on_behalf_of_membership_id": on_behalf_of_membership_id,
        "decided_by_membership_id": delegate_membership_id,
        "decided_at": getattr(decision, "decided_at", None),
    }


# =============================================================================
# Пахш
# =============================================================================
def broadcast_documents(
    company_id: Any, event: str, payload: Mapping[str, Any] | None = None
) -> None:
    """Рӯйдоди маркази ҳуҷҷатро ба гурӯҳи ``company.<company_id>`` мефиристад.

    Best-effort: ҳеҷ хатои қабати каналҳо ба даъваткунанда намерасад.
    """
    if event not in EVENTS:
        # Хатои барномасозист, на садама — пахш бекор намешавад, вале сабт
        # мемонад, то номи хатонавишт хомӯш гум нашавад.
        log.warning("documents_event_unknown", extra={"documents_event": event})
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
        log.debug("documents_broadcast_failed", extra={"documents_event": event})


__all__ = [
    "ALLOWED_PAYLOAD_KEYS",
    "CONSUMER_HANDLER",
    "DELEGATED_DECISION",
    "DELEGATION_CREATED",
    "DELEGATION_EVENTS",
    "DELEGATION_REVOKED",
    "EVENTS",
    "EVENT_TYPE",
    "GROUP_PREFIX",
    "broadcast_documents",
    "delegated_decision_payload",
    "delegation_payload",
    "group_for",
    "is_allowed_key",
    "scrub_payload",
]
