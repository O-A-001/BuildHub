"""Phase 2I — Realtime inventory events (WebSocket group) + import notification."""

from __future__ import annotations

import asyncio
from decimal import Decimal

import pytest
from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.core.files.uploadedfile import SimpleUploadedFile

from apps.notifications.models import Notification
from apps.projects.models import Project
from apps.properties import events
from apps.properties.models import Building, Unit

pytestmark = [pytest.mark.django_db]


def _subscribe(company_id, channel="test.inv"):
    layer = get_channel_layer()
    async_to_sync(layer.group_add)(f"company.{company_id}", channel)
    return layer, channel


def _receive(layer, channel):
    async def _recv():
        return await asyncio.wait_for(layer.receive(channel), timeout=2)

    return async_to_sync(_recv)()


def _unit(company, **extra):
    project = Project.objects.create(company=company, name="P", code="P1")
    building = Building.objects.create(company=company, project=project, name="B", code="B1")
    return Unit.objects.create(
        company=company, project=project, building=building, number="1", **extra
    )


def test_broadcast_delivers_to_company_group(make_company):
    company, _owner, _ = make_company("Acme", slug="acme")
    layer, channel = _subscribe(company.id)
    events.broadcast_inventory(company.id, "unit.created", {"unit_id": "x"})
    msg = _receive(layer, channel)
    assert msg["type"] == "inventory.event"
    assert msg["payload"]["event"] == "unit.created"
    assert msg["payload"]["unit_id"] == "x"


def test_change_status_broadcasts(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=Unit.Status.AVAILABLE)
    layer, channel = _subscribe(company.id)
    client = auth_client(owner, company)
    resp = client.post(
        f"/api/v1/units/{unit.id}/change-status/",
        {"to_status": "reserved", "expected_version": unit.row_version},
        format="json",
    )
    assert resp.status_code == 200
    msg = _receive(layer, channel)
    assert msg["payload"]["event"] == "unit.status_changed"
    assert msg["payload"]["status"] == "reserved"


def test_change_price_broadcasts(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(
        company,
        status=Unit.Status.AVAILABLE,
        base_price=Decimal("100000.00"),
        current_price=Decimal("100000.00"),
    )
    layer, channel = _subscribe(company.id)
    client = auth_client(owner, company)
    resp = client.post(
        f"/api/v1/units/{unit.id}/change-price/",
        {"base_price": "200000.00", "expected_version": unit.row_version},
        format="json",
    )
    assert resp.status_code == 200
    msg = _receive(layer, channel)
    assert msg["payload"]["event"] == "unit.price_changed"


def test_unit_create_broadcasts(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = Project.objects.create(company=company, name="P", code="P1")
    building = Building.objects.create(company=company, project=project, name="B", code="B1")
    layer, channel = _subscribe(company.id)
    client = auth_client(owner, company)
    resp = client.post(
        "/api/v1/units/",
        {"project": str(project.id), "building": str(building.id), "number": "5"},
        format="json",
    )
    assert resp.status_code == 201
    msg = _receive(layer, channel)
    assert msg["payload"]["event"] == "unit.created"


def test_import_completed_broadcasts_and_notifies(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = Project.objects.create(company=company, name="P", code="P1")
    building = Building.objects.create(company=company, project=project, name="B", code="B1")
    client = auth_client(owner, company)
    upload = SimpleUploadedFile("u.csv", b"number,base_price\n1,100000\n", content_type="text/csv")
    job_id = client.post(
        "/api/v1/unit-imports/",
        {"building": str(building.id), "file": upload},
        format="multipart",
    ).json()["id"]
    layer, channel = _subscribe(company.id)
    resp = client.post(f"/api/v1/unit-imports/{job_id}/confirm/")
    assert resp.status_code == 200
    msg = _receive(layer, channel)
    assert msg["payload"]["event"] == "unit.import_completed"
    assert msg["payload"]["created"] == 1
    # Uploader got an in-app notification.
    assert Notification.objects.filter(recipient=owner, type="unit_import.completed").exists()
