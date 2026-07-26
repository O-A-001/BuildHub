"""WebSocket JWT auth middleware for Channels.

Reads the access token from the ``?token=`` query string (browsers can't set
Authorization headers on WebSocket handshakes) and populates
``scope['user']`` + ``scope['company_id']``. Unauthenticated handshakes get
``AnonymousUser`` — the consumer rejects them.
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


class JWTAuthMiddleware(BaseMiddleware):
    async def __call__(self, scope, receive, send):
        query = parse_qs(scope.get("query_string", b"").decode())
        token_list = query.get("token")
        if token_list:
            user, company_id = await _get_user_and_company(token_list[0])
            scope["user"] = user
            scope["company_id"] = company_id
        else:
            scope["user"] = AnonymousUser()
            scope["company_id"] = None
        return await super().__call__(scope, receive, send)
