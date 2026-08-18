"""Cookie-и сессияи ПОРТАЛ — комилан ҷудо аз cookie-и корманд (Phase 9.1).

*** ЧАРО НУСХАИ ҶУДОГОНА, НА ПАРАМЕТРИКУНОНИИ ``apps/authentication/cookies.py`` ***

Ду сарҳади амниятӣ бояд бо ду НОМ ва ду РОҲ ҷудо бошанд:

* ``bh_refresh`` (роҳ ``/api/v1/auth/``) — корманд;
* ``bh_portal_refresh`` (роҳ ``/api/v1/portal/auth/``) — муштарӣ.

Агар ҳарду як номро мегирифтанд, вуруди муштарӣ дар ҳамон браузер cookie-и
кормандро ПАХШ мекард (ҳамон ном + ҳамон домен = ҳамон cookie) ва корманд
хомӯшона аз система мебаромад. Роҳи (``path``) гуногун низ муҳим аст: браузер
cookie-ро танҳо ба ҳамон зерроҳ мефиристад, бинобар ин токени портал ҳатто ба
endpoint-и кормандӣ намерасад.

Функсияи ягона бо параметр ин фарқро ба як аргументи фаромӯшшаванда табдил
медод. Нусхаи 40-сатрӣ бо номҳои СОБИТ хаторо дар review намоён мекунад.
"""

from __future__ import annotations

import secrets

from django.conf import settings

from apps.common import exceptions as err

#: Номи cookie-и refresh-и портал (HttpOnly) — ҲАРГИЗ бо ``bh_refresh`` як нест.
PORTAL_REFRESH_COOKIE = "bh_portal_refresh"
#: Cookie-и CSRF-и портал (барои JS хондашаванда).
PORTAL_CSRF_COOKIE = "bh_portal_csrf"
#: Сарлавҳаи double-submit — ҳамон номи қарордоди лоиҳа.
PORTAL_CSRF_HEADER = "X-CSRF-Token"
#: Роҳи cookie-и refresh: браузер онро ТАНҲО ба auth-и портал мефиристад.
PORTAL_REFRESH_COOKIE_PATH = "/api/v1/portal/auth/"
#: Роҳи cookie-и CSRF — ``/``, зеро JS-и саҳифа бояд онро ХОНДА тавонад.
#
# *** ЧАРО ИН ҶО ТАНГ КАРДАН МУМКИН НЕСТ (QA-и зинда, Phase 18) ***
#
# Ин доимӣ пештар ``/api/v1/portal/`` буд — бо ниятти дуруст, вале он
# double-submit-ро аз реша мешикаст. Cookie-и CSRF маҳз барои он
# ``httponly=False`` аст, ки JS онро хонда, дар ``X-CSRF-Token`` баргардонад.
# Бо роҳи ``/api/v1/portal/`` браузер онро ба саҳифаи ``/customer/*`` УМУМАН
# намедиҳад: ``document.cookie`` дар кабинет сатри ХОЛӢ буд, сарлавҳа ҳеҷ гоҳ
# фиристода намешуд ва ``enforce_portal_csrf`` ҳар refresh-ро бо
# ``csrf_token_mismatch`` рад мекард.
#
# Оқибат барои муштарӣ: сессия дар ҳар боркунии ПУРРАИ саҳифа мемурд — F5,
# истиноди мустақим, bookmark, табаки нав. Танҳо навигатсияи дохилии SPA кор
# мекард, бинобар ин камбудӣ дар клики муқаррарӣ ноаён монд.
#
# Ҷудоии сарҳад аз ин ТАНГ НАМЕШАВАД: он ба cookie-и REFRESH такя мекунад,
# ки ``HttpOnly`` аст ва роҳи ``/api/v1/portal/auth/``-и худро нигоҳ медорад.
# Токени CSRF ба танҳоӣ эътимоднома нест — он танҳо дар ҷуфт бо refresh маъно
# дорад. Ҳамин сабаб барномаи КОРМАНДӢ аз рӯзи аввал ``path="/"`` дорад
# (``apps/authentication/cookies.py``); портал намунаро нусхабардорӣ карда,
# маҳз ҳамин як сатрро «мустаҳкамтар» карда буд.
PORTAL_CSRF_COOKIE_PATH = "/"


def _cookie_kwargs() -> dict:
    """Танзимоти cookie вобаста ба муҳит (dev бе HTTPS кор мекунад)."""
    return {
        "secure": bool(getattr(settings, "SESSION_COOKIE_SECURE", False)),
        "samesite": getattr(settings, "AUTH_COOKIE_SAMESITE", "Lax"),
        "domain": getattr(settings, "AUTH_COOKIE_DOMAIN", None) or None,
    }


def refresh_max_age() -> int:
    """Мӯҳлати cookie-и refresh (сония) — аз ҳамон танзимоти SIMPLE_JWT."""
    lifetime = settings.SIMPLE_JWT.get("REFRESH_TOKEN_LIFETIME")
    return int(lifetime.total_seconds()) if lifetime else 7 * 24 * 3600


def set_portal_cookies(response, refresh_token: str) -> str:
    """Cookie-и refresh + CSRF-и порталро мегузорад; қимати CSRF-ро медиҳад."""
    common = _cookie_kwargs()
    response.set_cookie(
        PORTAL_REFRESH_COOKIE,
        refresh_token,
        max_age=refresh_max_age(),
        httponly=True,  # калиди асосии ҳимоя аз XSS
        path=PORTAL_REFRESH_COOKIE_PATH,
        **common,
    )
    csrf_value = secrets.token_urlsafe(32)
    response.set_cookie(
        PORTAL_CSRF_COOKIE,
        csrf_value,
        max_age=refresh_max_age(),
        httponly=False,  # JS бояд онро хонда, дар сарлавҳа баргардонад
        path=PORTAL_CSRF_COOKIE_PATH,
        **common,
    )
    return csrf_value


def clear_portal_cookies(response) -> None:
    """Ҳангоми хуруҷи муштарӣ — ТАНҲО cookie-ҳои портал тоза мешаванд."""
    common = _cookie_kwargs()
    response.delete_cookie(
        PORTAL_REFRESH_COOKIE, path=PORTAL_REFRESH_COOKIE_PATH, domain=common["domain"]
    )
    response.delete_cookie(
        PORTAL_CSRF_COOKIE, path=PORTAL_CSRF_COOKIE_PATH, domain=common["domain"]
    )


def read_portal_refresh_token(request) -> str | None:
    """Refresh-токенро ТАНҲО аз cookie-и портал мехонад.

    Бар хилофи ``apps/authentication/cookies.py`` ин ҷо фолбэки «токен дар
    бадани дархост» ҚАСДАН НЕСТ. Он фолбэк барои мутобиқати клиентҳои кӯҳнаи
    кормандӣ гузошта шудааст; дар портал он сарҳадро мекушод — токени
    refresh-и КОРМАНД метавонист дар бадан ба ``/portal/auth/refresh/``
    фиристода шавад ва сессияи кормандиро аз дарвозаи портал нав кунад.
    Cookie бо ``path=/api/v1/portal/auth/`` чунин омехташавиро аз реша
    мебандад: браузер cookie-и кормандро ба ин роҳ умуман намефиристад.
    """
    return request.COOKIES.get(PORTAL_REFRESH_COOKIE) or None


def enforce_portal_csrf(request) -> None:
    """Double-submit: cookie-и CSRF-и портал бояд ба сарлавҳа баробар бошад."""
    if not request.COOKIES.get(PORTAL_REFRESH_COOKIE):
        return
    header_value = request.headers.get(PORTAL_CSRF_HEADER)
    cookie_value = request.COOKIES.get(PORTAL_CSRF_COOKIE)
    if (
        not header_value
        or not cookie_value
        or not secrets.compare_digest(str(header_value), str(cookie_value))
    ):
        raise err.PermissionDenied(
            "Санҷиши CSRF ноком шуд.",
            details={"reason": "csrf_token_mismatch", "header": PORTAL_CSRF_HEADER},
        )
