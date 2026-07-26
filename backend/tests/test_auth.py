"""Authentication flows: login, refresh rotation + reuse detection, me, logout."""

from __future__ import annotations

import pytest

pytestmark = [pytest.mark.django_db, pytest.mark.api]

LOGIN = "/api/v1/auth/login/"
REFRESH = "/api/v1/auth/refresh/"
ME = "/api/v1/auth/me/"
SELECT = "/api/v1/auth/select-company/"


def test_login_success(api, make_user, password):
    user = make_user("owner@example.com")
    resp = api.post(LOGIN, {"identifier": "owner@example.com", "password": password}, format="json")
    assert resp.status_code == 200
    body = resp.json()
    # `refresh` акнун дар cookie-и HttpOnly аст, на дар бадан (test_auth_cookies.py).
    assert body["access"] and body["csrf_token"]
    assert body["user"]["email"] == "owner@example.com"


def test_login_wrong_password_is_invalid_credentials(api, make_user):
    make_user("owner@example.com")
    resp = api.post(LOGIN, {"identifier": "owner@example.com", "password": "nope"}, format="json")
    assert resp.status_code == 401
    assert resp.json()["error"]["code"] == "invalid_credentials"


def test_login_unknown_user_same_error(api):
    resp = api.post(LOGIN, {"identifier": "ghost@example.com", "password": "x"}, format="json")
    assert resp.status_code == 401
    # No user-enumeration: same code as wrong-password.
    assert resp.json()["error"]["code"] == "invalid_credentials"


def test_refresh_rotation_returns_new_tokens(api, make_user, password):
    make_user("o@example.com")
    tokens = api.post(
        LOGIN, {"identifier": "o@example.com", "password": password}, format="json"
    ).json()
    resp = api.post(
        REFRESH,
        {},
        format="json",
        **{"HTTP_X_CSRF_TOKEN": tokens["csrf_token"]},
    )
    assert resp.status_code == 200
    # Токени нав дар cookie аст; муҳим он аст, ки дархост муваффақ шуд.
    assert resp.json()["access"]


def test_refresh_reuse_detected_revokes_family(api, make_user, password):
    make_user("o@example.com")
    tokens = api.post(
        LOGIN, {"identifier": "o@example.com", "password": password}, format="json"
    ).json()
    # Токени аслӣ акнун дар cookie аст — онро барои санҷиши reuse нигоҳ медорем.
    original_refresh = api.cookies["bh_refresh"].value

    first = api.post(REFRESH, {}, format="json", **{"HTTP_X_CSRF_TOKEN": tokens["csrf_token"]})
    assert first.status_code == 200
    new_refresh = api.cookies["bh_refresh"].value
    assert new_refresh != original_refresh  # гардиш (rotation) воқеан рӯй дод

    # Истифодаи такрории токени АСЛӢ -> ошкоркунии reuse. Онро дар бадан
    # мефиристем (cookie аллакай нав аст); бе cookie CSRF маъно надорад.
    api.cookies.pop("bh_refresh", None)
    reuse = api.post(REFRESH, {"refresh": original_refresh}, format="json")
    assert reuse.status_code == 401
    assert reuse.json()["error"]["code"] == "token_refresh_reuse"

    # Тамоми оила бекор шуд -> ҳатто токени нави дуруст низ кор намекунад.
    after = api.post(REFRESH, {"refresh": new_refresh}, format="json")
    assert after.status_code == 401


def test_me_and_select_company(api, make_company, password):
    company, owner, _ = make_company("Acme", slug="acme")
    tokens = api.post(
        LOGIN, {"identifier": owner.email, "password": password}, format="json"
    ).json()
    api.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")

    me = api.get(ME)
    assert me.status_code == 200
    assert me.json()["current_company_id"] is None  # not selected yet

    sel = api.post(SELECT, {"company_id": str(company.id)}, format="json")
    assert sel.status_code == 200
    api.credentials(HTTP_AUTHORIZATION=f"Bearer {sel.json()['access']}")
    me2 = api.get(ME)
    assert me2.json()["current_company_id"] == str(company.id)
    assert "company.view" in me2.json()["permissions"]  # owner has all perms


def test_logout_revokes_session(api, make_user, password):
    make_user("o@example.com")
    tokens = api.post(
        LOGIN, {"identifier": "o@example.com", "password": password}, format="json"
    ).json()
    api.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    assert api.post("/api/v1/auth/logout/").status_code == 204
    # Access token tied to the revoked session is now rejected.
    assert api.get(ME).status_code == 401
