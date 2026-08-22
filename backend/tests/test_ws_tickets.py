"""Тестҳои ws-ticket-и якдафъаинаи WebSocket.

Сабаб: токени access дар ``?token=`` ба access log-и nginx пурра меафтод
(аудити зинда тасдиқ кард). Роҳи нав: ticket-и кӯтоҳумри якдафъаина аз
``POST /api/v1/notifications/ws-ticket/`` ва handshake бо ``?ticket=``.

Ин ҷо ҳам сатҳи unit (issue/consume) ва ҳам stack-и воқеии
``JWTAuthMiddleware -> NotificationConsumer`` санҷида мешавад.
"""

from __future__ import annotations

import asyncio

import pytest
from channels.testing import WebsocketCommunicator
from django.core.cache import cache

from apps.authentication.channels_auth import JWTAuthMiddleware
from apps.memberships.models import Membership
from apps.notifications.consumers import NotificationConsumer
from apps.notifications.ws_tickets import (
    TICKET_TTL_SECONDS,
    consume_ticket,
    issue_ticket,
)

APP = JWTAuthMiddleware(NotificationConsumer.as_asgi())

TICKET_URL = "/api/v1/notifications/ws-ticket/"


def _connect(query: str):
    return WebsocketCommunicator(APP, f"/ws/notifications/{query}")


async def _try_connect(query: str) -> tuple[bool, int | None]:
    comm = _connect(query)
    connected, code = await comm.connect()
    await comm.disconnect()
    return connected, (None if connected else code)


# --- unit: issue/consume ------------------------------------------------------


class TestTicketPrimitives:
    def test_ttl_is_at_most_60_seconds(self):
        assert TICKET_TTL_SECONDS <= 60

    def test_issue_returns_random_urlsafe_ticket(self, db):
        ticket, expires_in = issue_ticket("u1", "c1")
        other, _ = issue_ticket("u1", "c1")
        assert expires_in == TICKET_TTL_SECONDS
        assert len(ticket) >= 43  # token_urlsafe(32) -> 43 аломат
        assert ticket != other  # ҳар даъват ticket-и нав

    def test_consume_is_single_use(self, db):
        ticket, _ = issue_ticket("u1", "c1")
        scope = consume_ticket(ticket)
        assert scope is not None
        assert scope.user_id == "u1"
        assert scope.company_id == "c1"
        # Даъвати дуюм бо ҲАМОН ticket — ҳатман None.
        assert consume_ticket(ticket) is None

    def test_consume_unknown_or_empty_is_rejected(self, db):
        assert consume_ticket("no-such-ticket") is None
        assert consume_ticket("") is None

    def test_expired_ticket_is_rejected(self, db, monkeypatch):
        # TTL=0 -> cache фавран мепартояд: рафтори expiry бе интизории воқеӣ.
        monkeypatch.setattr("apps.notifications.ws_tickets.TICKET_TTL_SECONDS", 0)
        ticket, _ = issue_ticket("u1", "c1")
        assert consume_ticket(ticket) is None

    def test_raw_ticket_never_stored_as_cache_key(self, db):
        # Дар cache танҳо ҳэши sha256 меистад, на худи ticket.
        ticket, _ = issue_ticket("u1", "c1")
        assert cache.get(f"ws-ticket:{ticket}") is None
        assert consume_ticket(ticket) is not None


# --- endpoint -----------------------------------------------------------------


class TestWsTicketEndpoint:
    def test_anonymous_is_rejected(self, api):
        response = api.post(TICKET_URL)
        assert response.status_code == 401

    def test_member_gets_ticket_bound_to_scope(self, make_company, auth_client):
        company, owner, _ = make_company("Acme", slug="acme")
        client = auth_client(owner, company)
        response = client.post(TICKET_URL)
        assert response.status_code == 200
        body = response.json()
        assert body["expires_in"] <= 60
        scope = consume_ticket(body["ticket"])
        assert scope is not None
        assert scope.user_id == str(owner.id)
        assert scope.company_id == str(company.id)

    def test_outsider_cannot_get_ticket_for_foreign_company(
        self, make_company, make_user, auth_client
    ):
        """Cross-user/cross-company: бе узвият ticket дода намешавад."""
        company, _owner, _ = make_company("Acme", slug="acme")
        outsider = make_user("outsider@example.com")
        client = auth_client(outsider, company)  # токен бо company-и бегона
        response = client.post(TICKET_URL)
        assert response.status_code in (401, 403)


# --- stack-и воқеии WS --------------------------------------------------------


@pytest.mark.django_db(transaction=True)
def test_ws_connects_with_fresh_ticket(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    ticket = auth_client(owner, company).post(TICKET_URL).json()["ticket"]

    async def run():
        comm = _connect(f"?ticket={ticket}")
        connected, _ = await comm.connect()
        assert connected is True
        ready = await comm.receive_json_from(timeout=3)
        await comm.disconnect()
        return ready

    assert asyncio.run(run())["type"] == "connection.ready"


@pytest.mark.django_db(transaction=True)
def test_used_ticket_is_rejected_with_4401(make_company, auth_client):
    """Ticket якдафъаина аст: пайвасти дуюм бо ҳамон ticket рад мешавад."""
    company, owner, _ = make_company("Acme", slug="acme")
    ticket = auth_client(owner, company).post(TICKET_URL).json()["ticket"]

    async def run():
        first_connected, _ = await _try_connect(f"?ticket={ticket}")
        assert first_connected is True
        return await _try_connect(f"?ticket={ticket}")

    connected, code = asyncio.run(run())
    assert connected is False
    assert code == 4401


@pytest.mark.django_db(transaction=True)
def test_garbage_ticket_is_rejected(db):
    connected, code = asyncio.run(_try_connect("?ticket=garbage"))
    assert connected is False
    assert code == 4401


@pytest.mark.django_db(transaction=True)
def test_bad_ticket_does_not_fall_back_to_token(make_company):
    """Ticket-и нодуруст ҚАСДАН ба token= намеафтад — омехтан манъ."""
    from rest_framework_simplejwt.tokens import RefreshToken

    company, owner, _ = make_company("Acme", slug="acme")
    token = RefreshToken.for_user(owner).access_token
    token["company_id"] = str(company.id)

    connected, code = asyncio.run(_try_connect(f"?ticket=garbage&token={token}"))
    assert connected is False
    assert code == 4401


@pytest.mark.django_db(transaction=True)
def test_ticket_of_deactivated_membership_is_rejected(make_company, auth_client):
    """Ticket дуруст, вале узвият дигар фаъол нест -> 4403 (гейти consumer)."""
    company, owner, _ = make_company("Acme", slug="acme")
    ticket = auth_client(owner, company).post(TICKET_URL).json()["ticket"]
    Membership.objects.filter(company=company, user=owner).update(
        status=Membership.Status.SUSPENDED
    )

    connected, code = asyncio.run(_try_connect(f"?ticket={ticket}"))
    assert connected is False
    assert code == 4403


@pytest.mark.django_db(transaction=True)
def test_valid_jwt_in_token_query_is_rejected(make_company, auth_client):
    """``?token=<JWT>`` дигар ҚАБУЛ НАМЕШАВАД — роҳ бартараф шудааст.

    Пештар ин ҷо тести баръакс меистод («fallback-и deprecated кор мекунад»).
    Аудити зинда нишон дод, ки ҳамон роҳ дар стеки бо танзимоти ИСТЕҲСОЛӢ низ
    фаъол буд ва JWT-и пурраи корӣ ба ``error_log``-и nginx ва ба логи ASGI
    меафтод; токени аз лог гирифташуда ҳам ``/auth/me/`` ва ҳам гирифтани
    ticket-и НАВРО мекушод. Ниг. docstring-и ``apps/authentication/channels_auth``.

    Контроли манфӣ дар ҳамин тест аст: ҲАМОН корбар бо ``?ticket=`` мегузарад,
    яъне рад маҳз аз сабаби роҳи ``token=`` аст, на аз сабаби эътимоднома.
    """
    from rest_framework_simplejwt.tokens import RefreshToken

    company, owner, _ = make_company("Acme", slug="acme")
    token = RefreshToken.for_user(owner).access_token
    token["company_id"] = str(company.id)

    connected, code = asyncio.run(_try_connect(f"?token={token}"))
    assert connected is False
    assert code == 4401

    # Контроли манфӣ: ҳамон корбар бо ticket ВОҚЕАН пайваст мешавад.
    ticket = auth_client(owner, company).post(TICKET_URL).json()["ticket"]
    ok, _ = asyncio.run(_try_connect(f"?ticket={ticket}"))
    assert ok is True
