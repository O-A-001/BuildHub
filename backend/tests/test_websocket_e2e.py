"""WebSocket end-to-end through the REAL JWT middleware.

The pre-existing test injected ``scope['user']`` directly, so the auth
middleware and the company-membership gate were never exercised. These tests
drive the actual ``JWTAuthMiddleware`` -> ``NotificationConsumer`` stack and pin
tenant isolation of broadcast events.
"""

from __future__ import annotations

import pytest
from asgiref.sync import sync_to_async
from channels.testing import WebsocketCommunicator

from apps.authentication.channels_auth import JWTAuthMiddleware
from apps.memberships.models import Membership
from apps.notifications.consumers import NotificationConsumer
from apps.permissions.services import assign_role, create_default_scope
from apps.properties import events

APP = JWTAuthMiddleware(NotificationConsumer.as_asgi())


def _token_for(user, company) -> str:
    """Эътимодномаи handshake — ws-ticket, на JWT (ниг. ``channels_auth``)."""
    from apps.notifications.ws_tickets import issue_ticket

    ticket, _ = issue_ticket(str(user.id), str(company.id))
    return ticket


def _connect(token: str | None):
    path = "/ws/notifications/" + (f"?ticket={token}" if token else "")
    return WebsocketCommunicator(APP, path)


@pytest.mark.django_db(transaction=True)
def test_anonymous_handshake_is_rejected_by_real_middleware():
    async def run():
        comm = _connect(None)  # no ?token= at all
        connected, _ = await comm.connect()
        await comm.disconnect()
        return connected

    import asyncio

    assert asyncio.run(run()) is False


@pytest.mark.django_db(transaction=True)
def test_garbage_token_is_rejected():
    async def run():
        comm = _connect("not-a-real-jwt")
        connected, _ = await comm.connect()
        await comm.disconnect()
        return connected

    import asyncio

    assert asyncio.run(run()) is False


@pytest.mark.django_db(transaction=True)
def test_authenticated_member_connects_and_receives_own_company_events(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    token = _token_for(owner, company)

    async def run():
        comm = _connect(token)
        connected, _ = await comm.connect()
        assert connected is True
        ready = await comm.receive_json_from(timeout=3)
        assert ready["type"] == "connection.ready"

        await sync_to_async(events.broadcast_inventory)(
            company.id, "unit.created", {"unit_id": "u1"}
        )
        message = await comm.receive_json_from(timeout=3)
        await comm.disconnect()
        return message

    import asyncio

    msg = asyncio.run(run())
    assert msg["type"] == "inventory"
    assert msg["data"]["event"] == "unit.created"


@pytest.mark.django_db(transaction=True)
def test_company_b_never_receives_company_a_events(make_company, make_user):
    """Tenant isolation of the broadcast group, driven through the real stack."""
    company_a, _owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, owner_b, _ = make_company("Beta", slug="beta")
    token_b = _token_for(owner_b, company_b)

    async def run():
        comm_b = _connect(token_b)
        connected, _ = await comm_b.connect()
        assert connected is True
        await comm_b.receive_json_from(timeout=3)  # connection.ready

        # Broadcast for company A only.
        await sync_to_async(events.broadcast_inventory)(
            company_a.id, "unit.created", {"unit_id": "secret-a"}
        )
        leaked = await comm_b.receive_nothing(timeout=1)
        await comm_b.disconnect()
        return leaked

    import asyncio

    assert asyncio.run(run()) is True, "company B received company A's inventory event"


@pytest.mark.django_db(transaction=True)
def test_token_without_active_membership_is_rejected(make_company, make_user):
    """A valid JWT for a company the user is not an active member of is refused."""
    company, _owner, _ = make_company("Acme", slug="acme")
    outsider = make_user("outsider@example.com")
    token = _token_for(outsider, company)  # no membership at all

    async def run():
        comm = _connect(token)
        connected, _ = await comm.connect()
        await comm.disconnect()
        return connected

    import asyncio

    assert asyncio.run(run()) is False


@pytest.mark.django_db(transaction=True)
def test_suspended_membership_is_rejected(make_company, make_user):
    company, _owner, _ = make_company("Acme", slug="acme")
    user = make_user("suspended@example.com")
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, "employee")
    create_default_scope(membership, "company")
    token = _token_for(user, company)
    Membership.objects.filter(pk=membership.pk).update(status=Membership.Status.SUSPENDED)

    async def run():
        comm = _connect(token)
        connected, _ = await comm.connect()
        await comm.disconnect()
        return connected

    import asyncio

    assert asyncio.run(run()) is False
