"""§17 — Refresh-токен дар cookie-и HttpOnly + ҳимояи CSRF.

Ин тестҳо кафолат медиҳанд, ки токени refresh дигар ба JavaScript дастрас
нест ва endpoint-и refresh аз CSRF ҳимоя шудааст.
"""

from __future__ import annotations

import pytest

from apps.authentication.cookies import (
    CSRF_COOKIE,
    REFRESH_COOKIE,
    REFRESH_COOKIE_PATH,
)

pytestmark = [pytest.mark.django_db]


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    """Ҳисобкунакҳои throttle байни тестҳо тоза мешаванд.

    Дар ин файл якчанд бор login иҷро мешавад; бе тозакунӣ throttle-и login
    фаъол шуда, 429 бармегардонад ва сабаби нокомии тестҳо cookie не, балки
    маҳдудияти суръат мешавад.
    """
    from django.core.cache import cache

    cache.clear()
    yield
    cache.clear()


LOGIN = "/api/v1/auth/login/"
REFRESH = "/api/v1/auth/refresh/"
LOGOUT = "/api/v1/auth/logout/"


def _login(api, user, password):
    return api.post(LOGIN, {"identifier": user.email, "password": password}, format="json")


def test_login_puts_refresh_in_httponly_cookie_not_body(api, make_user, password):
    """Refresh дар бадан НЕСТ — танҳо дар cookie-и HttpOnly."""
    user = make_user("u@example.com")
    resp = _login(api, user, password)
    assert resp.status_code == 200, resp.json()

    body = resp.json()
    assert body["access"]  # access ҳамоно дар бадан (танҳо дар хотира мемонад)
    assert "refresh" not in body, "refresh набояд ба JavaScript дастрас бошад"

    cookie = resp.cookies.get(REFRESH_COOKIE)
    assert cookie is not None, "cookie-и refresh гузошта нашуд"
    assert cookie["httponly"], "cookie-и refresh бояд HttpOnly бошад"
    assert cookie["path"] == REFRESH_COOKIE_PATH
    assert cookie["samesite"] == "Lax"


def test_login_sets_readable_csrf_cookie(api, make_user, password):
    user = make_user("u@example.com")
    resp = _login(api, user, password)
    csrf = resp.cookies.get(CSRF_COOKIE)
    assert csrf is not None
    assert not csrf["httponly"], "CSRF бояд барои JS хондашаванда бошад"
    # Ҳамон қимат дар бадан низ бармегардад, то клиент онро нигоҳ дорад.
    assert resp.json()["csrf_token"] == csrf.value


def test_refresh_works_from_cookie_with_csrf_header(api, make_user, password):
    user = make_user("u@example.com")
    login = _login(api, user, password)
    csrf = login.json()["csrf_token"]

    # Cookie-ҳо дар client нигоҳ дошта мешаванд; танҳо сарлавҳа лозим аст.
    resp = api.post(REFRESH, {}, format="json", **{"HTTP_X_CSRF_TOKEN": csrf})
    assert resp.status_code == 200, resp.json()
    assert resp.json()["access"]
    assert "refresh" not in resp.json()
    # Токени нав дубора дар cookie гузошта мешавад (rotation).
    assert resp.cookies.get(REFRESH_COOKIE) is not None


def test_refresh_without_csrf_header_is_rejected(api, make_user, password):
    """Бе сарлавҳаи CSRF дархост рад мешавад — ҳимоя аз CSRF."""
    user = make_user("u@example.com")
    _login(api, user, password)
    resp = api.post(REFRESH, {}, format="json")
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["reason"] == "csrf_token_mismatch"


def test_refresh_with_wrong_csrf_header_is_rejected(api, make_user, password):
    user = make_user("u@example.com")
    _login(api, user, password)
    resp = api.post(REFRESH, {}, format="json", **{"HTTP_X_CSRF_TOKEN": "wrong-value"})
    assert resp.status_code == 403


def test_refresh_without_any_token_is_unauthorized(api):
    """Бе cookie ва бе бадан — 401, на 500."""
    resp = api.post(REFRESH, {}, format="json")
    assert resp.status_code == 401


def test_logout_clears_auth_cookies(api, make_user, password):
    user = make_user("u@example.com")
    login = _login(api, user, password)
    access = login.json()["access"]
    api.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

    resp = api.post(LOGOUT)
    assert resp.status_code == 204
    # Django cookie-ро бо қимати холӣ ва max-age=0 «нест» мекунад.
    refresh_cookie = resp.cookies.get(REFRESH_COOKIE)
    assert refresh_cookie is not None
    assert refresh_cookie.value == ""


def test_refresh_rotation_still_detects_reuse_via_cookie(api, make_user, password):
    """Бехатарии rotation/reuse-detection бо cookie низ нигоҳ дошта мешавад."""
    user = make_user("u@example.com")
    login = _login(api, user, password)
    csrf = login.json()["csrf_token"]
    original = api.cookies[REFRESH_COOKIE].value

    first = api.post(REFRESH, {}, format="json", **{"HTTP_X_CSRF_TOKEN": csrf})
    assert first.status_code == 200
    new_csrf = first.json()["csrf_token"]

    # Истифодаи такрории токени КӮҲНА (аз бадан, зеро cookie аллакай нав аст).
    api.cookies.pop(REFRESH_COOKIE, None)
    reuse = api.post(
        REFRESH, {"refresh": original}, format="json", **{"HTTP_X_CSRF_TOKEN": new_csrf}
    )
    assert reuse.status_code == 401
    assert reuse.json()["error"]["code"] == "token_refresh_reuse"
