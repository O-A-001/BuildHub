"""Ticket-и якдафъаинаи WebSocket.

Чаро: браузер дар handshake-и WebSocket сарлавҳаи ``Authorization`` гузошта
наметавонад, бинобар ин токен то ҳол дар query string мерафт (``?token=``) ва
nginx онро дар access log пурра сабт мекард (log_format-и пешфарз ``$request``-и
пурраро дар бар мегирад) — ихроҷи JWT-и дарозумр ба log.

Ҳалли ин ҷо: клиент пеш аз ҳар пайваст ticket-и кӯтоҳумри якдафъаина мегирад
(``POST /api/v1/notifications/ws-ticket/``) ва онро ба ҷои токен ба query
мегузорад. Ticket ҳатто агар ба log афтад ҳам беарзиш аст:

* TTL <= 60 сония;
* маҳз ЯК БОР истифода мешавад (consume атомист — ``cache.delete`` танҳо ба як
  даъваткунанда ``True`` бармегардонад);
* дар cache на худи ticket, балки SHA-256-и он калид аст — ҳатто дампи Redis
  ticket-и корношоямро намедиҳад;
* ба user + company баста аст, бинобар ин бо он scope-и дигар гирифтан
  номумкин аст.
"""

from __future__ import annotations

import hashlib
import secrets
from dataclasses import dataclass

from django.core.cache import cache

# TTL қасдан хурд аст: ticket танҳо барои ЯК handshake лозим аст, ки фавран пас
# аз гирифтанаш рӯй медиҳад. Ҳадди супориш — 60 сония.
TICKET_TTL_SECONDS = 60

_KEY_PREFIX = "ws-ticket"


@dataclass(frozen=True)
class WsTicketScope:
    """Он чи ticket медиҳад: айнан ҳамон scope, ки ҳангоми додан дошт."""

    user_id: str
    company_id: str


def _cache_key(ticket: str) -> str:
    # Ҳэш, на худи ticket: қимати махфӣ ҳеҷ гоҳ калиди cache намешавад.
    digest = hashlib.sha256(ticket.encode()).hexdigest()
    return f"{_KEY_PREFIX}:{digest}"


def issue_ticket(user_id: str, company_id: str) -> tuple[str, int]:
    """Ticket-и нав медиҳад ва scope-и онро дар cache сабт мекунад."""
    ticket = secrets.token_urlsafe(32)
    cache.set(
        _cache_key(ticket),
        {"user_id": str(user_id), "company_id": str(company_id)},
        TICKET_TTL_SECONDS,
    )
    return ticket, TICKET_TTL_SECONDS


def consume_ticket(ticket: str) -> WsTicketScope | None:
    """Ticket-ро атомӣ «месӯзонад»: танҳо ЯК даъват scope мегирад.

    ``cache.delete`` дар Redis ба фармони атомии ``DEL`` мерасад ва танҳо ба он
    даъваткунандае ``True`` бармегардонад, ки калидро воқеан нест кард. Агар ду
    handshake бо ҳамон ticket ҳамзамон оянд, ``get`` шояд ба ҳарду қимат диҳад,
    вале ``delete`` танҳо ба яке ``True`` медиҳад — дуюмӣ рад мешавад.
    """
    if not ticket:
        return None
    key = _cache_key(ticket)
    data = cache.get(key)
    if not isinstance(data, dict):
        return None
    if not cache.delete(key):
        # Касе дигар аллакай истифода бурд (race) — такрор қатъиян рад.
        return None
    user_id = data.get("user_id")
    company_id = data.get("company_id")
    if not user_id or not company_id:
        return None
    return WsTicketScope(user_id=str(user_id), company_id=str(company_id))
