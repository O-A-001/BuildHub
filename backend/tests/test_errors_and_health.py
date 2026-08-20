"""Error envelope contract, request-id header, and health endpoints."""

from __future__ import annotations

import pytest

pytestmark = [pytest.mark.django_db, pytest.mark.api]


def test_health_live(api):
    resp = api.get("/api/v1/health/live/")
    assert resp.status_code == 200
    assert resp.json()["status"] == "alive"


def test_health_ready(api):
    resp = api.get("/api/v1/health/ready/")
    assert resp.status_code == 200
    assert resp.json()["checks"]["database"] is True


def test_error_envelope_shape_on_401(api):
    resp = api.get("/api/v1/companies/current/")
    assert resp.status_code == 401
    error = resp.json()["error"]
    assert set(error.keys()) == {"code", "message", "details", "request_id"}
    assert error["code"] == "authentication_required"
    assert error["request_id"]
    assert resp["X-Request-ID"]


def test_validation_error_details_is_array(api, make_user, password):
    make_user("o@example.com")
    # login with missing password -> validation_error with details array
    resp = api.post("/api/v1/auth/login/", {"identifier": "o@example.com"}, format="json")
    assert resp.status_code == 400
    error = resp.json()["error"]
    assert error["code"] == "validation_error"
    assert isinstance(error["details"], list)
    assert any(item["field"] == "password" for item in error["details"])


def test_request_id_is_echoed_from_header(api):
    rid = "11111111-1111-4111-8111-111111111111"
    resp = api.get("/api/v1/health/live/", HTTP_X_REQUEST_ID=rid)
    assert resp["X-Request-ID"] == rid


def test_an_invalid_token_does_not_leak_python_objects_into_the_message(api):
    """``error.message`` сохти дохилии китобхонаро НАМЕБАРОРАД.

    *** КАМБУДИИ ЗИНДАЕ, КИ ИН ТЕСТ МЕБАНДАД ***

    ``simplejwt.InvalidToken`` ``detail``-и УГНЕЗДАШУДА (``dict``) месозад, ва
    ``exception_handler`` онро бо ``str()``-и кӯр ба ҷавоб мегузошт. Дар стенди
    зинда ``GET /api/v1/auth/me/`` бо токени кӯҳна чунин ҷавоб медод:

        "message": "{'detail': ErrorDetail(string='Given token not valid for
         any token type', code='token_not_valid'), 'code': ErrorDetail(...),
         'messages': [{'token_class': ErrorDetail(string='AccessToken', ...)"

    Яъне номи синфи Python ва сохти истиснои китобхона ба ҷавоби ОММАВӢ
    мерафтанд. Ғайр аз ошкоршавӣ, ин сатр дар қабати
    ``errorMessage(locale, code, fallback)``-и frontend ҳамчун ``fallback``
    метавонад ба ЭКРАН барояд.

    ``code`` канонӣ мемонад — маҳз аз он frontend матни хонданиро мегирад.
    """
    resp = api.get("/api/v1/auth/me/", HTTP_AUTHORIZATION="Bearer not-a-real-token")

    assert resp.status_code == 401
    error = resp.json()["error"]
    assert error["code"] == "authentication_required"

    message = error["message"]
    assert isinstance(message, str)
    for leak in ("ErrorDetail(", "token_class", "'detail':", "{", "}", "["):
        assert leak not in message, f"сохти дохилӣ дар паём: {message!r}"
