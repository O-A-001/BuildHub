"""Cookie-и сессияи ПЛАТФОРМА — сарҳади сеюм, комилан ҷудо аз ду сарҳади дигар.

*** ЧАРО НУСХАИ СЕЮМ, НА ФУНКСИЯИ ПАРАМЕТРИКУНОНИДАШУДА ***

Дар лоиҳа аллакай ду маҷмӯи cookie ҳаст:

* ``bh_refresh``        (роҳ ``/api/v1/auth/``)         — корманд;
* ``bh_portal_refresh`` (роҳ ``/api/v1/portal/auth/``)  — муштарӣ.

Ҳоло сеюм илова мешавад: ``bh_support_refresh`` (роҳ ``/api/v1/platform/``).
Ҳамон далели ``apps/portal/cookies_portal.py`` ин ҷо боз ҳам вазнинтар аст:
токени сессияи дастгирӣ калиди ҳисоби БЕГОНА мебошад. Агар он ҳамон номро
мегирифт, вуруд ба ҳисоби муштарӣ cookie-и худи super admin-ро пахш мекард ва
ӯ пас аз бастани сессия ба ҳисоби худаш барнамегашт.

Роҳи (``path``) ҷудогона қулфи дуюм аст: браузер cookie-и ``bh_support_*``-ро
ба ``/api/v1/auth/**`` умуман намефиристад, яъне токени impersonation ба
``/auth/refresh/``-и кормандӣ роҳ надорад.

*** ФОЛБЭКИ «ТОКЕН ДАР БАДАН» ҚАСДАН НЕСТ ***

``apps/authentication/cookies.py`` барои мутобиқати клиентҳои кӯҳна refresh-ро
аз бадани дархост ҳам мехонад. Ин ҷо чунин фолбэк НЕСТ ва ҳеҷ гоҳ набояд
пайдо шавад: он маънои онро медошт, ки ҳар кас бо доштани сатри токен сессияи
дастгириро дароз карда метавонад — бе браузер, бе cookie, бе ҳеҷ сарҳад.
"""

from __future__ import annotations

import secrets

from django.conf import settings

from apps.common import exceptions as err

#: Номи cookie-и refresh-и сессияи дастгирӣ — ҲАРГИЗ бо ``bh_refresh`` ё
#: ``bh_portal_refresh`` як нест.
SUPPORT_REFRESH_COOKIE = "bh_support_refresh"
#: Cookie-и CSRF-и платформа (барои JS хондашаванда).
SUPPORT_CSRF_COOKIE = "bh_support_csrf"
#: Сарлавҳаи double-submit — ҳамон номи қарордоди лоиҳа.
SUPPORT_CSRF_HEADER = "X-CSRF-Token"
#: Роҳи ҳарду cookie: браузер онҳоро ТАНҲО ба сарҳади платформа мефиристад.
SUPPORT_COOKIE_PATH = "/api/v1/platform/"


def _cookie_kwargs() -> dict:
    """Танзимоти cookie вобаста ба муҳит (dev бе HTTPS кор мекунад)."""
    return {
        "secure": bool(getattr(settings, "SESSION_COOKIE_SECURE", False)),
        "samesite": getattr(settings, "AUTH_COOKIE_SAMESITE", "Lax"),
        "domain": getattr(settings, "AUTH_COOKIE_DOMAIN", None) or None,
    }


def support_cookie_max_age() -> int:
    """Мӯҳлати cookie — на аз ``SIMPLE_JWT``, балки аз ХУДИ сессия.

    Ин фарқи муҳим аз ду модули дигар аст. Refresh-и кормандӣ ҳафтаҳо зинда
    мемонад; сессияи дастгирӣ бошад ҳадди аксар як соат аст. Cookie-и
    дарозумр танҳо доми фиребанда мебуд: браузер онро мефиристод, сервер ҳар
    бор ``impersonation_session_expired`` медод.
    """
    from .constants import SUPPORT_SESSION_MAX_TTL_MINUTES

    return SUPPORT_SESSION_MAX_TTL_MINUTES * 60


def set_support_cookies(response, refresh_token: str, *, max_age: int | None = None) -> str:
    """Cookie-и refresh + CSRF-и сессияи дастгириро мегузорад; CSRF-ро медиҳад."""
    common = _cookie_kwargs()
    age = max_age if max_age is not None else support_cookie_max_age()
    response.set_cookie(
        SUPPORT_REFRESH_COOKIE,
        refresh_token,
        max_age=age,
        httponly=True,  # калиди асосии ҳимоя аз XSS
        path=SUPPORT_COOKIE_PATH,
        **common,
    )
    csrf_value = secrets.token_urlsafe(32)
    response.set_cookie(
        SUPPORT_CSRF_COOKIE,
        csrf_value,
        max_age=age,
        httponly=False,  # JS бояд онро хонда, дар сарлавҳа баргардонад
        path=SUPPORT_COOKIE_PATH,
        **common,
    )
    return csrf_value


def clear_support_cookies(response) -> None:
    """Ҳангоми бастани сессия — ТАНҲО cookie-ҳои платформа тоза мешаванд."""
    common = _cookie_kwargs()
    response.delete_cookie(
        SUPPORT_REFRESH_COOKIE, path=SUPPORT_COOKIE_PATH, domain=common["domain"]
    )
    response.delete_cookie(SUPPORT_CSRF_COOKIE, path=SUPPORT_COOKIE_PATH, domain=common["domain"])


def read_support_refresh_token(request) -> str | None:
    """Refresh-токенро ТАНҲО аз cookie мехонад — бе ҳеҷ фолбэк аз бадан."""
    return request.COOKIES.get(SUPPORT_REFRESH_COOKIE) or None


def enforce_support_csrf(request) -> None:
    """Double-submit: cookie-и CSRF бояд ба сарлавҳа баробар бошад."""
    if not request.COOKIES.get(SUPPORT_REFRESH_COOKIE):
        return
    header_value = request.headers.get(SUPPORT_CSRF_HEADER)
    cookie_value = request.COOKIES.get(SUPPORT_CSRF_COOKIE)
    if (
        not header_value
        or not cookie_value
        or not secrets.compare_digest(str(header_value), str(cookie_value))
    ):
        raise err.PermissionDenied(
            "Санҷиши CSRF ноком шуд.",
            details={"reason": "csrf_token_mismatch", "header": SUPPORT_CSRF_HEADER},
        )
