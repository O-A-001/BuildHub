"""Нигоҳдории refresh-токен дар cookie-и HttpOnly + ҳимояи CSRF.

Чаро: пеш аз ин ҳам access ва ҳам refresh дар ``localStorage`` нигоҳ дошта
мешуданд, яъне ҳар XSS метавонист онҳоро дуздад. Ҳоло:

* ``refresh`` дар cookie-и **HttpOnly** аст — JavaScript ба он дастрасӣ надорад;
* ``access`` танҳо дар ХОТИРАИ вкладка мемонад (дар ҳеҷ ҷо нигоҳ дошта
  намешавад) ва пас аз навсозии саҳифа тавассути refresh барқарор мешавад;
* азбаски refresh акнун cookie аст, браузер онро худкор мефиристад — бинобар ин
  ҳимояи CSRF ҳатмист. Усули **double-submit** истифода мешавад: cookie-и
  хондашавандаи ``bh_csrf`` + сарлавҳаи ``X-CSRF-Token``; онҳо бояд баробар
  бошанд.

``SameSite=Lax`` аллакай дархостҳои POST-и байнисоҳавиро манъ мекунад; санҷиши
double-submit қабати дуюми ҳимоя аст (масалан ҳангоми subdomain-и вайроншуда).
"""

from __future__ import annotations

import secrets

from django.conf import settings

from apps.common import exceptions as err

#: Номи cookie-и refresh (HttpOnly).
REFRESH_COOKIE = "bh_refresh"
#: Номи cookie-и CSRF (барои JS хондашаванда).
CSRF_COOKIE = "bh_csrf"
#: Сарлавҳае, ки клиент бояд қимати CSRF-ро бо он баргардонад.
CSRF_HEADER = "X-CSRF-Token"
#: Масире, ки cookie-и refresh танҳо ба он фиристода мешавад.
REFRESH_COOKIE_PATH = "/api/v1/auth/"


def _cookie_kwargs() -> dict:
    """Танзимоти cookie вобаста ба муҳит (dev бе HTTPS кор мекунад)."""
    secure = bool(getattr(settings, "SESSION_COOKIE_SECURE", False))
    return {
        "secure": secure,
        "samesite": getattr(settings, "AUTH_COOKIE_SAMESITE", "Lax"),
        "domain": getattr(settings, "AUTH_COOKIE_DOMAIN", None) or None,
    }


def refresh_max_age() -> int:
    """Мӯҳлати cookie-и refresh (сония) — аз танзимоти SIMPLE_JWT."""
    lifetime = settings.SIMPLE_JWT.get("REFRESH_TOKEN_LIFETIME")
    return int(lifetime.total_seconds()) if lifetime else 7 * 24 * 3600


def set_auth_cookies(response, refresh_token: str) -> str:
    """Cookie-и refresh ва CSRF-ро мегузорад; қимати CSRF-ро бармегардонад."""
    common = _cookie_kwargs()
    response.set_cookie(
        REFRESH_COOKIE,
        refresh_token,
        max_age=refresh_max_age(),
        httponly=True,  # калиди асосии ҳимоя аз XSS
        path=REFRESH_COOKIE_PATH,
        **common,
    )
    csrf_value = secrets.token_urlsafe(32)
    response.set_cookie(
        CSRF_COOKIE,
        csrf_value,
        max_age=refresh_max_age(),
        httponly=False,  # JS бояд онро хонда, дар сарлавҳа баргардонад
        path="/",
        **common,
    )
    return csrf_value


def clear_auth_cookies(response) -> None:
    """Ҳангоми хуруҷ cookie-ҳоро тоза мекунад."""
    common = _cookie_kwargs()
    response.delete_cookie(REFRESH_COOKIE, path=REFRESH_COOKIE_PATH, domain=common["domain"])
    response.delete_cookie(CSRF_COOKIE, path="/", domain=common["domain"])


def read_refresh_token(request) -> str | None:
    """Refresh-токенро аз cookie мехонад.

    Барои мутобиқати муваққатӣ, агар cookie набошад, аз бадани дархост низ
    хонда мешавад (клиентҳои кӯҳна). Cookie бартарӣ дорад.
    """
    cookie_value = request.COOKIES.get(REFRESH_COOKIE)
    if cookie_value:
        return cookie_value
    body_value = request.data.get("refresh") if hasattr(request, "data") else None
    return body_value or None


def enforce_csrf(request) -> None:
    """Санҷиши double-submit: cookie-и CSRF бояд ба сарлавҳа баробар бошад.

    Танҳо вақте татбиқ мешавад, ки дархост воқеан бо cookie аутентификатсия
    мешавад — агар refresh дар бадан омада бошад (клиенти кӯҳна ё server-to-
    server), cookie нест ва CSRF маъно надорад.
    """
    if not request.COOKIES.get(REFRESH_COOKIE):
        return
    header_value = request.headers.get(CSRF_HEADER)
    cookie_value = request.COOKIES.get(CSRF_COOKIE)
    if (
        not header_value
        or not cookie_value
        or not secrets.compare_digest(str(header_value), str(cookie_value))
    ):
        raise err.PermissionDenied(
            "Санҷиши CSRF ноком шуд.",
            details={"reason": "csrf_token_mismatch", "header": CSRF_HEADER},
        )
