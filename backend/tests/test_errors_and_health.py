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
