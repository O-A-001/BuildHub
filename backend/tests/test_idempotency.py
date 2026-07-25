"""Idempotency-Key behaviour on unsafe writes."""

from __future__ import annotations

import pytest

from apps.memberships.models import Invitation

pytestmark = [pytest.mark.django_db, pytest.mark.api]

INVITE = "/api/v1/invitations/"


def test_same_key_same_body_replays(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    body = {"channel": "email", "email": "x@example.com", "roles": []}
    r1 = client.post(INVITE, body, format="json", HTTP_IDEMPOTENCY_KEY="k1")
    r2 = client.post(INVITE, body, format="json", HTTP_IDEMPOTENCY_KEY="k1")
    assert r1.status_code == 201 and r2.status_code == 201
    assert r1.json()["id"] == r2.json()["id"]
    assert Invitation.objects.filter(email="x@example.com").count() == 1


def test_same_key_different_body_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    client.post(
        INVITE,
        {"channel": "email", "email": "a@example.com"},
        format="json",
        HTTP_IDEMPOTENCY_KEY="k2",
    )
    resp = client.post(
        INVITE,
        {"channel": "email", "email": "b@example.com"},
        format="json",
        HTTP_IDEMPOTENCY_KEY="k2",
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "idempotency_key_conflict"


def test_missing_key_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    resp = client.post(INVITE, {"channel": "email", "email": "a@example.com"}, format="json")
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "idempotency_key_missing"
