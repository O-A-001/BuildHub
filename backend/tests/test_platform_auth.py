"""Phase 11.W4-A — сессияи ҶУДОГОНАи консоли платформа.

Ин файл ЯК саволро месанҷад: оё сессияи ``/platform`` ва сессияи dashboard
дар ҲАМОН браузер ду чизи мустақиланд. То ин мавҷ ҷавоб «не» буд — консол
``/api/v1/auth/refresh/``-и кормандӣ ва cookie-и муштараки ``bh_refresh``-ро
истифода мебурд, яъне баромад аз консол сессияи кормандро мекушт ва 401 дар
консол онро барқарор мекард.

Ҳамон нақшаи ``tests/test_portal_customer.py`` (§98, банди 7), вале барои
сарҳади сеюм.

*** ЭЗОҲИ МУҲИМ ДАР БОРАИ ``path``-и COOKIE ***

Клиенти тестии Django роҳи cookie-ро ЭМУЛЯТСИЯ НАМЕКУНАД: он ҳамаи
cookie-ҳоро ба ҳар роҳ мефиристад. Аз ин рӯ ҷудоӣ ин ҷо бо ду восита
санҷида мешавад:

1. ``Set-Cookie``-и ВОҚЕӢ — ном ва ``path`` (он чи браузери ҳақиқӣ мебинад);
2. рафтори сервер — ҳар endpoint ТАНҲО номи cookie-и ХУДРО мехонад, бинобар
   ин ҳатто дар клиенти «беэътибор ба роҳ» ҳам омехтагӣ рӯй намедиҳад.
"""

from __future__ import annotations

import pyotp
import pytest
from django.core.cache import cache

from apps.authentication import services as auth_services
from apps.authentication.models import UserSession
from apps.platform_admin.constants import PLATFORM_PERMISSIONS, PlatformRole
from apps.platform_admin.cookies_platform import (
    PLATFORM_CSRF_COOKIE,
    PLATFORM_REFRESH_COOKIE,
)
from apps.platform_admin.models import PlatformMembership
from tests.test_platform_admin import error_code

PLATFORM_LOGIN = "/api/v1/platform/auth/login/"
PLATFORM_REFRESH = "/api/v1/platform/auth/refresh/"
PLATFORM_LOGOUT = "/api/v1/platform/auth/logout/"
PLATFORM_ME = "/api/v1/platform/me/"
STAFF_LOGIN = "/api/v1/auth/login/"
STAFF_REFRESH = "/api/v1/auth/refresh/"

PASSWORD = "Str0ng-Passw0rd!"


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    """``platform_login`` 5/min аст ва cache байни тестҳо мемонад.

    Бе тозакунӣ файли панҷум ба баъд 429 мегирифт ва хатои сохта ҳамчун
    носозии код хонда мешуд.
    """
    cache.clear()
    yield
    cache.clear()


def _totp_secret(user) -> str:
    """Дастгоҳи 2FA-и ВОҚЕӢ (на сохта): рамз бояд санҷида шавад.

    ``tests/test_platform_admin.enable_totp`` рамзи сохта мегузорад — он
    барои дарвозаи ``IsPlatformStaff`` кофист (вай танҳо ``confirmed``-ро
    мебинад), вале вуруд рамзро ҲАҚИҚАТАН месанҷад (``verify_totp`` онро
    рамзкушоӣ мекунад).
    """
    secret, _uri = auth_services.setup_totp(user)
    auth_services.confirm_totp(user, pyotp.TOTP(secret).now())
    return secret


def _operator(make_user, role: str = PlatformRole.SUPER_ADMIN, *, mfa: bool = True):
    """Оператори платформа бо узвият ва (ихтиёран) 2FA-и воқеӣ."""
    user = make_user()
    membership = PlatformMembership.objects.create(user=user, role=role)
    secret = _totp_secret(user) if mfa else None
    return user, membership, secret


def _login(api, user, secret: str | None):
    body = {"identifier": user.email, "password": PASSWORD}
    if secret:
        body["totp_code"] = pyotp.TOTP(secret).now()
    return api.post(PLATFORM_LOGIN, body, format="json")


# =============================================================================
# 1. Дарвозаи вуруд
# =============================================================================
def test_plain_user_gets_404_not_403(api, make_user):
    """Корбари бе узвияти платформа набояд донад, ки консол умуман ҳаст."""
    user = make_user()
    resp = api.post(PLATFORM_LOGIN, {"identifier": user.email, "password": PASSWORD}, format="json")
    assert resp.status_code == 404
    assert error_code(resp) == "not_found"
    # Ҳеҷ cookie ва ҳеҷ сессия сохта нашуд — дарвоза ПЕШ аз ``issue_tokens``.
    assert PLATFORM_REFRESH_COOKIE not in resp.cookies
    assert UserSession.objects.filter(user=user).count() == 0


def test_wrong_password_never_reveals_membership(api, make_user):
    """Пароли нодуруст ҳамон ``invalid_credentials`` — ҳатто барои оператор."""
    user, _membership, _secret = _operator(make_user)
    resp = api.post(
        PLATFORM_LOGIN, {"identifier": user.email, "password": "not-the-password"}, format="json"
    )
    assert resp.status_code == 401
    assert error_code(resp) == "invalid_credentials"


def test_member_without_2fa_is_told_to_enable_it(api, make_user):
    """Узви платформа бе дастгоҳи 2FA — 403 ``platform_mfa_required``.

    Ин НЕ «ҳақ надорӣ» (404) ва НЕ «рамз нодуруст» (401): ҳисоб ҳақ дорад,
    вале танзимоти он нопурра аст ва матни консол бояд маҳз инро гӯяд.
    """
    user, _membership, _secret = _operator(make_user, mfa=False)
    resp = api.post(PLATFORM_LOGIN, {"identifier": user.email, "password": PASSWORD}, format="json")
    assert resp.status_code == 403
    assert error_code(resp) == "platform_mfa_required"
    assert UserSession.objects.filter(user=user).count() == 0


def test_member_with_2fa_but_no_code_gets_mfa_required(api, make_user):
    user, _membership, _secret = _operator(make_user)
    resp = api.post(PLATFORM_LOGIN, {"identifier": user.email, "password": PASSWORD}, format="json")
    assert resp.status_code == 401
    assert error_code(resp) == "mfa_required"


def test_member_with_wrong_code_gets_otp_invalid(api, make_user):
    user, _membership, _secret = _operator(make_user)
    resp = api.post(
        PLATFORM_LOGIN,
        {"identifier": user.email, "password": PASSWORD, "totp_code": "000000"},
        format="json",
    )
    assert resp.status_code == 401
    assert error_code(resp) == "otp_invalid"


# =============================================================================
# 2. Вуруди бомуваффақият ва cookie-и ХУДИ платформа
# =============================================================================
def test_successful_login_returns_session_and_platform_cookies(api, make_user):
    user, membership, secret = _operator(make_user)
    resp = _login(api, user, secret)

    assert resp.status_code == 200
    data = resp.json()
    assert data["access"]
    assert data["csrf_token"]
    # ``refresh`` ҲЕҶ ГОҲ дар бадан намеравад — танҳо дар cookie-и HttpOnly.
    assert "refresh" not in data
    assert data["user"]["email"] == user.email
    assert data["platform_membership"]["role"] == membership.role
    assert data["platform_membership"]["granted_at"]
    assert data["permissions"] == list(PLATFORM_PERMISSIONS[PlatformRole.SUPER_ADMIN])

    # ``Set-Cookie``-и ВОҚЕӢ: ду cookie-и платформа ва ҳеҷ cookie-и кормандӣ.
    assert set(resp.cookies) == {PLATFORM_REFRESH_COOKIE, PLATFORM_CSRF_COOKIE}
    refresh_cookie = resp.cookies[PLATFORM_REFRESH_COOKIE]
    assert refresh_cookie["path"] == "/api/v1/platform/auth/"
    assert refresh_cookie["httponly"] is True
    csrf_cookie = resp.cookies[PLATFORM_CSRF_COOKIE]
    # Роҳи cookie-и CSRF ҲАТМАН ``/`` аст, на ``/api/v1/platform/``.
    #
    # Ин cookie сир нест — он нимаи ОШКОРАи double-submit аст ва JS-и консол
    # бояд онро аз `document.cookie` хонда тавонад. Саҳифаҳои консол дар
    # ``/platform/**`` мезиянд, бинобар ин роҳи ``/api/v1/platform/`` барои
    # онҳо нохондашаванда буд ва пас аз ҳар навсозии саҳифа ``refresh`` бе
    # сарлавҳа мерафт → 403 ``csrf_token_mismatch`` → оператор ба саҳифаи
    # вуруд партофта мешуд. Ҳамин сатр қаблан маҳз ҳамон камбудиро мустаҳкам
    # мекард.
    assert csrf_cookie["path"] == "/"
    # CSRF бояд барои JS хондашаванда бошад (double-submit).
    assert csrf_cookie["httponly"] == ""


def test_platform_token_carries_no_company_claim(api, make_user):
    """Консол tenant надорад — токен набояд ӯро ба як ширкат бибандад."""
    from rest_framework_simplejwt.tokens import AccessToken

    user, _membership, secret = _operator(make_user)
    access = _login(api, user, secret).json()["access"]
    assert "company_id" not in AccessToken(access).payload


def test_refresh_rotates_the_platform_cookie(api, make_user):
    user, _membership, secret = _operator(make_user)
    login = _login(api, user, secret)
    first_refresh = login.cookies[PLATFORM_REFRESH_COOKIE].value

    api.credentials(HTTP_X_CSRF_TOKEN=login.json()["csrf_token"])
    resp = api.post(PLATFORM_REFRESH, {}, format="json")

    assert resp.status_code == 200
    assert resp.json()["access"]
    assert resp.cookies[PLATFORM_REFRESH_COOKIE].value != first_refresh
    assert resp.cookies[PLATFORM_REFRESH_COOKIE]["path"] == "/api/v1/platform/auth/"


def test_refresh_requires_the_csrf_header(api, make_user):
    """Cookie-ро браузер ХУДКОР мефиристад — бе double-submit CSRF кушода буд."""
    user, _membership, secret = _operator(make_user)
    _login(api, user, secret)
    resp = api.post(PLATFORM_REFRESH, {}, format="json")
    assert resp.status_code == 403
    assert error_code(resp) == "permission_denied"


# =============================================================================
# 3. ҶУДОИИ ду сарҳад — асли ин мавҷ
# =============================================================================
def test_platform_cookie_does_not_work_on_staff_refresh(api, make_user):
    """Токени консол сессияи кормандиро нав карда НАМЕТАВОНАД.

    Дар браузери воқеӣ ``path``-и cookie инро аз реша мебандад; ин ҷо
    (клиенти тестӣ ҳамаро мефиристад) ҳимояи ДУЮМ санҷида мешавад — ном:
    ``apps/authentication/cookies.read_refresh_token`` танҳо ``bh_refresh``-ро
    мехонад.
    """
    user, _membership, secret = _operator(make_user)
    login = _login(api, user, secret)
    assert PLATFORM_REFRESH_COOKIE in api.cookies

    api.credentials(HTTP_X_CSRF_TOKEN=login.json()["csrf_token"])
    resp = api.post(STAFF_REFRESH, {}, format="json")
    assert resp.status_code == 401
    assert error_code(resp) == "authentication_required"


def test_staff_cookie_does_not_work_on_platform_refresh(api, make_user):
    """Ва баръакс: ``bh_refresh``-и кормандӣ ба консол роҳ надорад."""
    user, _membership, _secret = _operator(make_user, mfa=False)
    login = api.post(STAFF_LOGIN, {"identifier": user.email, "password": PASSWORD}, format="json")
    assert login.status_code == 200
    assert "bh_refresh" in api.cookies

    api.credentials(HTTP_X_CSRF_TOKEN=login.json()["csrf_token"])
    resp = api.post(PLATFORM_REFRESH, {}, format="json")
    assert resp.status_code == 401
    assert error_code(resp) == "authentication_required"


def test_platform_logout_leaves_the_staff_session_alive(api, make_user):
    """Ду сессия дар ЯК браузер — баромад аз консол яктояшро мекушад."""
    from rest_framework.test import APIClient

    staff = make_user("staff@example.com")
    operator, _membership, secret = _operator(make_user)

    browser = APIClient()
    staff_login = browser.post(
        STAFF_LOGIN, {"identifier": staff.email, "password": PASSWORD}, format="json"
    )
    assert staff_login.status_code == 200
    staff_refresh = browser.cookies["bh_refresh"].value

    console_login = _login(browser, operator, secret)
    assert console_login.status_code == 200
    # Cookie-и корманд ҳатто пас аз вуруди консол ҳамон қимат мондааст.
    assert browser.cookies["bh_refresh"].value == staff_refresh
    assert browser.cookies[PLATFORM_REFRESH_COOKIE].value != staff_refresh

    browser.credentials(HTTP_AUTHORIZATION=f"Bearer {console_login.json()['access']}")
    logout = browser.post(PLATFORM_LOGOUT, {}, format="json")
    assert logout.status_code == 204
    # ТАНҲО cookie-ҳои консол тоза мешаванд.
    assert set(logout.cookies) == {PLATFORM_REFRESH_COOKIE, PLATFORM_CSRF_COOKIE}

    assert UserSession.objects.filter(user=staff, revoked_at__isnull=True).count() == 1
    assert UserSession.objects.filter(user=operator, revoked_at__isnull=True).count() == 0


# =============================================================================
# 4. ``GET /platform/me/`` — қарзи ``probeRole`` баста шуд
# =============================================================================
def test_me_returns_role_and_permissions(api, make_user):
    user, membership, secret = _operator(make_user, PlatformRole.SUPPORT)
    access = _login(api, user, secret).json()["access"]

    api.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    resp = api.get(PLATFORM_ME)

    assert resp.status_code == 200
    data = resp.json()
    assert data["user"]["email"] == user.email
    assert data["platform_membership"]["role"] == membership.role
    assert data["permissions"] == list(PLATFORM_PERMISSIONS[PlatformRole.SUPPORT])
    # Иҷозати ``company_manage`` танҳо аз они ``super_admin`` аст.
    assert "platform.company_manage" not in data["permissions"]


@pytest.mark.parametrize(
    "role", [PlatformRole.SUPER_ADMIN, PlatformRole.SUPPORT, PlatformRole.BILLING]
)
def test_me_mirrors_the_permission_registry_for_every_role(api, make_user, role):
    user, _membership, secret = _operator(make_user, role)
    access = _login(api, user, secret).json()["access"]
    api.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    assert api.get(PLATFORM_ME).json()["permissions"] == list(PLATFORM_PERMISSIONS[role])


def test_me_is_404_for_a_plain_user(api, make_user, auth_client):
    """Ҳамон қоидаи дарвоза: мавҷудияти консол пинҳон мемонад."""
    user = make_user()
    resp = auth_client(user).get(PLATFORM_ME)
    assert resp.status_code == 404
    assert error_code(resp) == "not_found"


def test_me_requires_confirmed_2fa(api, make_user, auth_client):
    """Узвият ҳаст, 2FA нест — 403, на 404: фарқи ду ҳолат нигоҳ дошта мешавад."""
    user, _membership, _secret = _operator(make_user, mfa=False)
    resp = auth_client(user).get(PLATFORM_ME)
    assert resp.status_code == 403
    assert error_code(resp) == "platform_mfa_required"


def test_me_is_denied_for_a_revoked_membership(api, make_user):
    user, membership, secret = _operator(make_user)
    access = _login(api, user, secret).json()["access"]
    membership.revoke("offboarding")

    api.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    resp = api.get(PLATFORM_ME)
    # Токен ҳанӯз эътибор дорад, вале ҳақиқат дар DB аст — маҳз барои ҳамин
    # ҳеҷ claim-и ``platform=True`` дар токен нест.
    assert resp.status_code == 404
