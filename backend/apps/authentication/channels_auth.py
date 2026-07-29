"""WebSocket auth middleware for Channels: ws-ticket (асосӣ) + JWT (fallback).

Браузер дар handshake-и WebSocket сарлавҳаи ``Authorization`` гузошта
наметавонад, бинобар ин эътимоднома тавассути query string меравад. Аммо query
string дар access log-и nginx пурра сабт мешавад (``$request`` дар
log_format-и пешфарз) — гузоштани access JWT дар он ихроҷи токен аст (аудити
зинда инро тасдиқ кард).

Барои ҳамин роҳи асосӣ ``?ticket=<ws-ticket>`` аст: ticket-и якдафъаинаи
кӯтоҳумр аз ``POST /api/v1/notifications/ws-ticket/``
(``apps/notifications/ws_tickets.py``). Ҳатто агар ба log афтад, аллакай
сӯхта ва беарзиш аст.

``?token=<access JWT>`` ҳамчун fallback-и DEPRECATED нигоҳ дошта шудааст:
скрипти smoke ва тестҳои мавҷуда ҳанӯз онро истифода мебаранд ва хориҷ
кардани якбора онҳоро мешикаст. Клиенти нав ҳатман ticket истифода барад;
fallback пас аз муҳоҷирати smoke хориҷ карда мешавад.

Handshake-и беэътимоднома ``AnonymousUser`` мегирад — consumer худаш рад
мекунад (4401/4403).
"""

from __future__ import annotations

from urllib.parse import parse_qs

from channels.db import database_sync_to_async
from channels.middleware import BaseMiddleware
from django.contrib.auth.models import AnonymousUser


@database_sync_to_async
def _get_user_and_company(token_str: str):
    from rest_framework_simplejwt.exceptions import TokenError
    from rest_framework_simplejwt.tokens import AccessToken

    from apps.accounts.models import User

    try:
        # Stub-и simplejwt аргументи аввалро ``Token`` эълон мекунад, вале
        # constructor-и воқеӣ маҳз сатри рамзгузошташударо мегирад.
        token = AccessToken(token_str)  # type: ignore[arg-type]
    except TokenError:
        return AnonymousUser(), None
    user = User.objects.filter(id=token.get("user_id"), is_active=True).first()
    if user is None:
        return AnonymousUser(), None
    session_id = token.get("session_id")
    if session_id:
        from .models import UserSession

        session = UserSession.objects.filter(id=session_id).first()
        if session is None or not session.is_active:
            return AnonymousUser(), None
    return user, token.get("company_id")


@database_sync_to_async
def _resolve_ticket(ticket_str: str):
    """Ticket-ро атомӣ месӯзонад ва user-и онро бор мекунад.

    Ticket ҳангоми ДОДАН аутентификатсия шуда буд (view auth ҳатмӣ дорад),
    вале то consume корбар метавонист ғайрифаъол шавад — барои ҳамин
    ``is_active`` ин ҷо дубора санҷида мешавад. Узвияти фаъоли company-ро,
    мисли роҳи JWT, consumer месанҷад.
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
    async def __call__(self, scope, receive, send):
        query = parse_qs(scope.get("query_string", b"").decode())
        ticket_list = query.get("ticket")
        token_list = query.get("token")
        if ticket_list:
            # Роҳи асосӣ. Ticket-и нодуруст ҚАСДАН ба token= намеафтад:
            # омехтани ду роҳ хатогиҳоро пинҳон мекард.
            user, company_id = await _resolve_ticket(ticket_list[0])
            scope["user"] = user
            scope["company_id"] = company_id
        elif token_list:
            # DEPRECATED: танҳо барои smoke/тестҳои кӯҳна (ниг. docstring).
            user, company_id = await _get_user_and_company(token_list[0])
            scope["user"] = user
            scope["company_id"] = company_id
        else:
            scope["user"] = AnonymousUser()
            scope["company_id"] = None
        return await super().__call__(scope, receive, send)
