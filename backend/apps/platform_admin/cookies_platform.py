"""Cookie-ҳои сарҳади ПЛАТФОРМА — ДУ маҷмӯи мустақил дар ЯК файл.

*** ЧАРО НУСХАИ СЕЮМ ВА ЧОРУМ, НА ФУНКСИЯИ ПАРАМЕТРИКУНОНИДАШУДА ***

Дар лоиҳа аллакай ду маҷмӯи cookie буд:

* ``bh_refresh``        (роҳ ``/api/v1/auth/``)         — корманд;
* ``bh_portal_refresh`` (роҳ ``/api/v1/portal/auth/``)  — муштарӣ.

Ин файл ду маҷмӯи БОҚИМОНДАро эълон мекунад:

* ``bh_platform_refresh`` (роҳ ``/api/v1/platform/auth/``) — сессияи ВУРУДи
  худи ОПЕРАТОРи платформа (``PlatformLoginView``);
* ``bh_support_refresh``  (роҳ ``/api/v1/platform/``)      — сессияи
  ДАСТГИРӢ (impersonation, ``SupportSessionListCreateView``).

*** ЧАРО ВУРУД ВА ДАСТГИРӢ ДУ COOKIE-и ҶУДО ДОРАНД (қарори 11.W4-A) ***

Ин ду чиз ду ҲУВИЯТи гуногунанд ва набояд якдигарро пахш кунанд:

* cookie-и вуруд ҳувияти ХУДИ super admin аст ва мӯҳлати муқаррарии
  ``SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"]``-ро дорад;
* cookie-и дастгирӣ ҳувияти корбари ҲАДАФ аст ва мӯҳлати он ҳадди аксар
  як соат (``SUPPORT_SESSION_MAX_TTL_MINUTES``).

Агар ҳарду ЯК ном мегирифтанд, кушодани сессияи дастгирӣ cookie-и вуруди
операторро пахш мекард ва пас аз бастани сессия ӯ аз панел мебаромад —
маҳз ҳамон доме, ки Phase 9 барои портал ҳал кард. Ва роҳҳо низ ҷудоянд:
``/api/v1/platform/auth/`` зермаҷмӯи ``/api/v1/platform/`` аст, бинобар ин
браузер ба ``…/auth/refresh/`` ҲАРДУРО мефиристад, вале ҳар функсия ТАНҲО
номи ХУДРО мехонад — омехтагӣ имконнопазир аст.

*** ЧАРО ИН ФАЙЛ БА ``apps/authentication/cookies.py`` ВОБАСТА НЕСТ ***

Сарҳади кормандӣ ва сарҳади платформа набояд як функсияро тақсим кунанд:
як параметри фаромӯшшуда се маҷмӯъро ба як cookie табдил медод. Такрори
40-сатрӣ бо номҳои СОБИТ хаторо дар review намоён мекунад.

*** ФОЛБЭКИ «ТОКЕН ДАР БАДАН» ҚАСДАН НЕСТ ***

``apps/authentication/cookies.py`` барои мутобиқати клиентҳои кӯҳна refresh-ро
аз бадани дархост ҳам мехонад. Ин ҷо чунин фолбэк НЕСТ ва ҳеҷ гоҳ набояд
пайдо шавад: он маънои онро медошт, ки ҳар кас бо доштани сатри токен сессияи
дастгирӣ ё сессияи операторро дароз карда метавонад — бе браузер, бе cookie,
бе ҳеҷ сарҳад.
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

#: Номи cookie-и refresh-и ВУРУДи оператор — ҲАРГИЗ бо ``bh_support_refresh``
#: як нест (ниг. docstring-и модул).
PLATFORM_REFRESH_COOKIE = "bh_platform_refresh"
#: Cookie-и CSRF-и сессияи вуруд (барои JS хондашаванда).
PLATFORM_CSRF_COOKIE = "bh_platform_csrf"
#: Сарлавҳаи double-submit — ҳамон номи қарордоди лоиҳа.
PLATFORM_CSRF_HEADER = "X-CSRF-Token"
#: Роҳи cookie-и refresh: браузер онро ТАНҲО ба auth-и платформа мефиристад,
#: яъне он ҳатто ба ``/api/v1/platform/dashboard/`` намерасад.
PLATFORM_REFRESH_COOKIE_PATH = "/api/v1/platform/auth/"
#: Роҳи cookie-и CSRF — ``/``.
#:
#: *** ЧАРО МАҲЗ ``/``, НА ``/api/v1/platform/`` ***
#: Ин cookie сир НЕСТ: он нимаи ОШКОРАи double-submit аст ва вазифаи ягонаи он
#: — JS-и консол онро хонда, дар сарлавҳаи ``X-CSRF-Token`` баргардонад. Браузер
#: бошад ба ``document.cookie`` танҳо он cookie-ҳоеро медиҳад, ки роҳашон
#: префикси роҳи САҲИФАИ ҶОРӢ бошад. Саҳифаҳои консол дар ``/platform/**``
#: зиндагӣ мекунанд, бинобар ин роҳи ``/api/v1/platform/`` барои онҳо
#: НОХОНДАНӢ буд: пас аз ҳар навсозии саҳифа (ё кушодани URL-и мустақим)
#: ``readCsrfCookie()`` ``null`` бармегардонд, ``POST /platform/auth/refresh/``
#: бе сарлавҳа мерафт ва 403 ``csrf_token_mismatch`` мегирифт — оператор ба
#: саҳифаи вуруд партофта мешуд. Сессияи кормандӣ (``bh_csrf``) маҳз бо ҳамин
#: сабаб аз аввал ``path="/"`` дорад.
#: Ҳимоя аз ин суст НАМЕШАВАД: калиди ҳақиқӣ ``bh_platform_refresh``-и
#: ``HttpOnly`` аст ва роҳи танги худро нигоҳ медорад.
PLATFORM_CSRF_COOKIE_PATH = "/"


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


# =============================================================================
# Сессияи ВУРУДи оператор — ``bh_platform_*``
# =============================================================================
def platform_refresh_max_age() -> int:
    """Мӯҳлати cookie-и вуруд — аз ҳамон танзимоти ``SIMPLE_JWT``.

    Ин ҷо, бар хилофи ``support_cookie_max_age()``, мӯҳлати кӯтоҳи сессияи
    дастгирӣ маъно надорад: оператор дар панел кор мекунад ва ҳар як соат аз
    нав ворид шудан ҳеҷ чизро эмин намекунад — он танҳо 2FA-и такрориро ба
    маросими механикӣ табдил медод.
    """
    lifetime = settings.SIMPLE_JWT.get("REFRESH_TOKEN_LIFETIME")
    return int(lifetime.total_seconds()) if lifetime else 7 * 24 * 3600


def set_platform_cookies(response, refresh_token: str) -> str:
    """Cookie-и refresh + CSRF-и ВУРУДи платформаро мегузорад; CSRF-ро медиҳад."""
    common = _cookie_kwargs()
    age = platform_refresh_max_age()
    response.set_cookie(
        PLATFORM_REFRESH_COOKIE,
        refresh_token,
        max_age=age,
        httponly=True,  # калиди асосии ҳимоя аз XSS
        path=PLATFORM_REFRESH_COOKIE_PATH,
        **common,
    )
    csrf_value = secrets.token_urlsafe(32)
    response.set_cookie(
        PLATFORM_CSRF_COOKIE,
        csrf_value,
        max_age=age,
        httponly=False,  # JS бояд онро хонда, дар сарлавҳа баргардонад
        path=PLATFORM_CSRF_COOKIE_PATH,
        **common,
    )
    return csrf_value


def clear_platform_cookies(response) -> None:
    """Ҳангоми хуруҷи оператор — ТАНҲО cookie-ҳои ВУРУДи платформа тоза мешаванд.

    Cookie-и ``bh_refresh``-и КОРМАНДӢ ва ``bh_support_*`` даст нахӯрда
    мемонанд: баромад аз консол набояд сессияи dashboard-и ҳамон браузерро
    бикушад (доми асосии ин мавҷ).
    """
    common = _cookie_kwargs()
    response.delete_cookie(
        PLATFORM_REFRESH_COOKIE, path=PLATFORM_REFRESH_COOKIE_PATH, domain=common["domain"]
    )
    response.delete_cookie(
        PLATFORM_CSRF_COOKIE, path=PLATFORM_CSRF_COOKIE_PATH, domain=common["domain"]
    )


def read_platform_refresh_token(request) -> str | None:
    """Refresh-токени операторро ТАНҲО аз cookie мехонад — бе фолбэк аз бадан.

    Фолбэки бадан ин ҷо сарҳадро мекушод: refresh-и КОРМАНДӢ метавонист дар
    бадан ба ``/platform/auth/refresh/`` фиристода шавад ва сессияи
    кормандиро аз дарвозаи консол нав кунад. Роҳи
    ``/api/v1/platform/auth/`` чунин омехташавиро аз реша мебандад.
    """
    return request.COOKIES.get(PLATFORM_REFRESH_COOKIE) or None


def enforce_platform_csrf(request) -> None:
    """Double-submit барои сессияи ВУРУДи платформа."""
    if not request.COOKIES.get(PLATFORM_REFRESH_COOKIE):
        return
    header_value = request.headers.get(PLATFORM_CSRF_HEADER)
    cookie_value = request.COOKIES.get(PLATFORM_CSRF_COOKIE)
    if (
        not header_value
        or not cookie_value
        or not secrets.compare_digest(str(header_value), str(cookie_value))
    ):
        raise err.PermissionDenied(
            "Санҷиши CSRF ноком шуд.",
            details={"reason": "csrf_token_mismatch", "header": PLATFORM_CSRF_HEADER},
        )
