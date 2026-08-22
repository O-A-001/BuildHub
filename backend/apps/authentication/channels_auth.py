"""WebSocket auth middleware for Channels: ТАНҲО ws-ticket.

Браузер дар handshake-и WebSocket сарлавҳаи ``Authorization`` гузошта
наметавонад, бинобар ин эътимоднома маҷбуран тавассути query string меравад.
Query string бошад ба логҳо меафтад — ва на танҳо ба access log-и nginx, ки мо
онро бо ``map $request_uri $bh_path`` буридаем:

* ``error_log``-и худи nginx ``$request``-и ПУРРАро чоп мекунад ва он ҳеҷ
  ``log_format`` надорад, ки онро бурридан мумкин бошад;
* логи ASGI-и uvicorn сатри ``"WebSocket /ws/notifications/?…"``-ро бо query
  чоп мекунад.

Бинобар ин ягона эътимодномаи иҷозатдодашуда ``?ticket=<ws-ticket>`` аст:
ticket-и якдафъаинаи кӯтоҳумр аз ``POST /api/v1/notifications/ws-ticket/``
(``apps/notifications/ws_tickets.py``). Ҳатто агар ба log афтад, аллакай сӯхта
ва беарзиш аст.

*** ЧАРО ``?token=<access JWT>`` ХОРИҶ КАРДА ШУД ***

Он ҳамчун fallback-и «DEPRECATED, танҳо барои smoke/тестҳои кӯҳна» нигоҳ дошта
шуда буд, вале ҳеҷ гейт надошт ва дар build-и ИСТЕҲСОЛӢ низ фаъол монд. Аудити
зинда (§10) инро тасдиқ кард: handshake бо ``?token=<JWT>`` дар стеки бо
танзимоти истеҳсолӣ ``101 Switching Protocols`` гирифт, ва ҳамон JWT пас аз он
ҳам дар ``error_log``-и nginx ва ҳам дар логи backend бо матни пурра пайдо шуд.
Токени аз лог гирифташуда КОРӢ буд — бо он ҳам ``/auth/me/`` ва ҳам гирифтани
ticket-ҳои НАВ муяссар шуд, яъне як хониши лог ба ғасби пурраи сессия мерасид.

Гейти ``settings``-ӣ (мисли ``WEBHOOK_ALLOW_LOCAL``) ин ҷо кофӣ нест: ягона
истифодабарандаи роҳи кӯҳна худи тестҳо буданд (frontend аллакай ба ticket
кӯчида буд), бинобар ин роҳ УМУМАН бартараф шуд — парчами хомӯшнашуданӣ аз
парчами хомӯшшаванда бехатартар аст.

Handshake-и беэътимоднома ``AnonymousUser`` мегирад — consumer худаш рад
мекунад (4401/4403).
"""

from __future__ import annotations

from urllib.parse import parse_qs

from channels.db import database_sync_to_async
from channels.middleware import BaseMiddleware
from django.contrib.auth.models import AnonymousUser


@database_sync_to_async
def _resolve_ticket(ticket_str: str):
    """Ticket-ро атомӣ месӯзонад ва user-и онро бор мекунад.

    Ticket ҳангоми ДОДАН аутентификатсия шуда буд (view auth ҳатмӣ дорад),
    вале то consume корбар метавонист ғайрифаъол шавад — барои ҳамин
    ``is_active`` ин ҷо дубора санҷида мешавад. Узвияти фаъоли company-ро
    consumer месанҷад.
    """
    from apps.accounts.models import User
    from apps.notifications.ws_tickets import consume_ticket

    scope = consume_ticket(ticket_str)
    if scope is None:
        return AnonymousUser(), None
    user = User.objects.filter(id=scope.user_id, is_active=True).first()
    if user is None:
        return AnonymousUser(), None
    return user, scope.company_id


class JWTAuthMiddleware(BaseMiddleware):
    """Ном барои мутобиқат нигоҳ дошта шуд; эътимоднома ТАНҲО ticket аст."""

    async def __call__(self, scope, receive, send):
        query = parse_qs(scope.get("query_string", b"").decode())
        ticket_list = query.get("ticket")
        if ticket_list:
            # ``?token=`` ҚАСДАН ҳатто ҳамчун fallback баррасӣ намешавад — ниг.
            # docstring-и модул.
            user, company_id = await _resolve_ticket(ticket_list[0])
            scope["user"] = user
            scope["company_id"] = company_id
        else:
            scope["user"] = AnonymousUser()
            scope["company_id"] = None
        return await super().__call__(scope, receive, send)
