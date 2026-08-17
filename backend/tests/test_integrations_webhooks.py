"""Phase 12 W1-B — муҳаррики webhook-и БЕРУНшаванда.

Ин файл сарҳадҳои ҚАРОРДОДро месанҷад:

* сирр як бор берун меравад ва дар база рамзгузошта мемонад;
* обунаи рӯйдоди ношинос ва сарлавҳаи мамнӯъ 422 медиҳанд;
* имзо бо ``verify_signature``-и ХУДИ мо тасдиқ мешавад (на бо такрори
  формула дар тест — вагарна тест ва код як хатогиро дошта метавонистанд);
* матритсаи такрор: ``5xx`` → retry, ``4xx`` → фавран ``failed``, ``429`` бо
  ``Retry-After``, кӯшишҳо тамом → ``exhausted``;
* 20 нокомии пайдарпай → ``disabled_by_failures`` + огоҳинома;
* ``event_id``-и такрорӣ сатри дуюм намесозад;
* ширкати бегона ҳамеша 404 мегирад;
* сирр дар ҳеҷ ҷо (ҷавоб, база, log, audit, ``response_snippet``) нест.

ҲЕҶ дархости шабакавии ВОҚЕӢ нест: ``post_webhook`` mock карда мешавад.
"""

from __future__ import annotations

import logging
import uuid
from types import SimpleNamespace

import pytest
from django.core.cache import cache
from django.test import override_settings
from django.utils import timezone

from apps.audit.models import AuditEvent
from apps.common import exceptions as err
from apps.common.api.errors import DEFAULT_HTTP_STATUS, ErrorCode
from apps.integrations import services_webhook as services
from apps.integrations import tasks_webhook as tasks
from apps.integrations.event_catalog import EVENT_CATALOG
from apps.integrations.http_client import SNIPPET_MAX_BYTES, WebhookResponse, sanitize_snippet
from apps.integrations.models import (
    WebhookDelivery,
    WebhookDeliveryStatus,
    WebhookEndpoint,
    WebhookEndpointStatus,
)
from apps.integrations.signing import (
    DELIVERY_HEADER,
    EVENT_HEADER,
    SIGNATURE_HEADER,
    TIMESTAMP_HEADER,
    verify_signature,
)
from apps.notifications.models import Notification

WEBHOOKS_URL = "/api/v1/integrations/webhooks/"
EVENTS_URL = "/api/v1/integrations/events/"

#: Ҳафт коди нави §W1-B бо статуси интизорӣ.
WEBHOOK_ERROR_CODES: dict[str, int] = {
    "webhook_not_found": 404,
    "webhook_url_forbidden": 422,
    "webhook_event_unknown": 422,
    "webhook_disabled": 422,
    "webhook_delivery_not_found": 404,
    "webhook_replay_not_allowed": 422,
    "webhook_secret_rotation_failed": 500,
}

#: Ду коди воқеӣ аз каталог — рӯйхати дастӣ НАВИШТА НАМЕШАВАД, вагарна
#: тағйири номи рӯйдод тестро хомӯшона мешикаст.
KNOWN_EVENTS = sorted(EVENT_CATALOG)[:2]


# =============================================================================
# Fixtures
# =============================================================================
@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.fixture(autouse=True)
def _public_dns(monkeypatch):
    """DNS ҳамеша ба IP-и ОММАВӢ ҳал мешавад — тест ба шабака намеравад.

    Бе ин ҳар ``https://hooks.example.com`` дар CI-и бе DNS ба
    ``dns_failed`` меафтод ва тестҳо аз муҳит вобаста мешуданд.
    """
    import ipaddress
    import socket

    _real_getaddrinfo = socket.getaddrinfo

    def _fake(host, port, *args, **kwargs):
        # *** ЧАРО HOST-И БЕГОНА БА RESOLVER-И ВОҚЕӢ МЕГУЗАРАД ***
        #
        # Ин fixture ``autouse`` аст, яъне то ҳол ҲАР ҳалли DNS-и модул иваз
        # мешуд — аз ҷумла ҳалли номи PostgreSQL. Одатан ин ноаён буд: пайвасти
        # база аллакай кушода аст ва DNS дигар пурсида намешавад.
        #
        # Вале пас аз тести ``transaction=True``, ки пайвастҳоро мебандад,
        # пайвасти НАВ ҳалли НАВи DNS талаб мекунад — ва ``postgres-test`` ба
        # ``93.184.216.34`` меафтод. Оқибат хеле нофаҳмо буд: ``Q.check()``-и
        # Django ҳангоми санҷиши constraint-и дорои ``Exists()`` хатои базаро
        # мебубад ва ``True`` бармегардонад, яъне хатои ПАЙВАСТ ба
        # «Constraint "uq_user_phone_normalized" is violated» табдил меёфт —
        # дар тести комилан дигар ва танҳо дар PostgreSQL.
        if "example.com" not in str(host):
            return _real_getaddrinfo(host, port, *args, **kwargs)
        cleaned = str(host).strip("[]")
        try:
            # IP-и ОШКОР ҳамон тавре бармегардад, ки resolver-и воқеӣ мекунад —
            # вагарна ``https://127.0.0.1/`` дар тест ҳамчун оммавӣ мегузашт ва
            # тести дарвозаи SSRF маънои худро гум мекард.
            ipaddress.ip_address(cleaned)
            address = cleaned
        except ValueError:
            address = "93.184.216.34"
        family = socket.AF_INET6 if ":" in address else socket.AF_INET
        sockaddr = (address, port, 0, 0) if family == socket.AF_INET6 else (address, port)
        return [(family, socket.SOCK_STREAM, socket.IPPROTO_TCP, "", sockaddr)]

    monkeypatch.setattr(socket, "getaddrinfo", _fake)


@pytest.fixture
def company_ctx(make_company):
    company, owner, membership = make_company(name="Webhook LLC", slug="webhook-llc")
    return SimpleNamespace(company=company, owner=owner, membership=membership)


@pytest.fixture
def client(auth_client, company_ctx):
    return auth_client(company_ctx.owner, company_ctx.company)


@pytest.fixture
def make_endpoint(db):
    def _make(company, *, events=None, url="https://hooks.example.com/buildhub", **kwargs):
        return services.create_endpoint(
            company,
            name=kwargs.pop("name", "Партнёр"),
            url=url,
            events=events or KNOWN_EVENTS,
            **kwargs,
        )

    return _make


@pytest.fixture
def no_auto_retry(monkeypatch):
    """Занҷири такрорро мешиканад.

    Дар тестҳо ``CELERY_TASK_ALWAYS_EAGER=True`` аст, яъне ``apply_async``
    task-ро ФАВРАН иҷро мекунад ва countdown-ро нодида мегирад. Бе ин fixture
    як ҷавоби ``500`` тамоми панҷ кӯшишро дар як даъват месӯзонд ва ҳолати
    мобайнӣ (``pending`` + ``next_attempt_at``) умуман дида намешуд.
    """
    calls: list[tuple[str, int]] = []
    monkeypatch.setattr(
        tasks, "_enqueue_retry", lambda delivery_id, delay: calls.append((str(delivery_id), delay))
    )
    return calls


@pytest.fixture
def transport(monkeypatch):
    """``post_webhook``-и қалбакӣ, ки дархостҳоро сабт мекунад."""

    state = SimpleNamespace(calls=[], responses=[], default=None)

    def _fake(url, *, body, headers, secret=""):
        state.calls.append(
            SimpleNamespace(url=url, body=body, headers=dict(headers), secret=secret)
        )
        if state.responses:
            return state.responses.pop(0)
        return state.default or WebhookResponse(status_code=200, snippet="ok", duration_ms=12)

    monkeypatch.setattr(tasks, "post_webhook", _fake)
    return state


def _create(client, **overrides):
    payload = {
        "name": "Партнёр",
        "url": "https://hooks.example.com/buildhub",
        "events": KNOWN_EVENTS,
    }
    payload.update(overrides)
    return client.post(
        WEBHOOKS_URL,
        payload,
        format="json",
        HTTP_IDEMPOTENCY_KEY=str(uuid.uuid4()),
    )


# =============================================================================
# 1) Сохтан — сирр як бор
# =============================================================================
@pytest.mark.api
def test_create_returns_the_secret_exactly_once(client, company_ctx):
    """``POST`` сиррро медиҳад; ``GET`` танҳо префикс; база рамзгузошта аст."""
    response = _create(client)
    assert response.status_code == 201, response.data
    secret = response.data["secret"]
    assert secret.startswith("whsec_")
    assert response.data["secret_prefix"] == secret[len("whsec_") :][:4]

    endpoint = WebhookEndpoint.objects.get(pk=response.data["id"])
    # Дар база сатри ХОМ нест ва рамзкушоӣ ҳамонро бармегардонад.
    assert secret not in endpoint.secret_encrypted
    assert services.decrypt_secret(endpoint.secret_encrypted) == secret

    detail = client.get(f"{WEBHOOKS_URL}{endpoint.pk}/")
    assert detail.status_code == 200
    assert "secret" not in detail.data
    assert detail.data["secret_prefix"] == endpoint.secret_prefix

    listed = client.get(WEBHOOKS_URL)
    assert listed.status_code == 200
    assert all("secret" not in row for row in listed.data["results"])


@pytest.mark.api
def test_rotate_secret_returns_a_new_secret_once(client):
    created = _create(client)
    endpoint_id = created.data["id"]
    old_secret = created.data["secret"]

    rotated = client.post(f"{WEBHOOKS_URL}{endpoint_id}/rotate-secret/", {}, format="json")
    assert rotated.status_code == 200
    new_secret = rotated.data["secret"]
    assert new_secret != old_secret

    endpoint = WebhookEndpoint.objects.get(pk=endpoint_id)
    # Сирри кӯҳна ФАВРАН мемирад — ҳеҷ «давраи имтиёзӣ».
    assert services.decrypt_secret(endpoint.secret_encrypted) == new_secret


# =============================================================================
# 2) Тасдиқи вуруд
# =============================================================================
@pytest.mark.api
def test_unknown_event_is_rejected_with_422(client):
    response = _create(client, events=["totally.made.up"])
    assert response.status_code == 422
    assert response.data["error"]["code"] == "webhook_event_unknown"
    assert response.data["error"]["details"]["unknown"] == ["totally.made.up"]


@pytest.mark.api
@pytest.mark.security
@pytest.mark.parametrize("header", ["Authorization", "authorization", "Cookie", "X-BuildHub-Event"])
def test_credential_headers_are_rejected(client, header):
    """``Authorization``/``Cookie`` → SSRF бо эътимоднома; ``X-BuildHub-*`` → имзо."""
    response = _create(client, headers_extra={header: "Bearer x"})
    assert response.status_code == 422
    assert response.data["error"]["details"]["reason"] == "forbidden_header"


@pytest.mark.api
@pytest.mark.security
def test_private_url_is_rejected_at_the_api_boundary(client):
    response = _create(client, url="https://127.0.0.1/hook")
    assert response.status_code == 422
    assert response.data["error"]["code"] == "webhook_url_forbidden"
    assert response.data["error"]["details"]["reason"] == "loopback"


@pytest.mark.api
def test_events_catalog_is_exposed_for_the_ui(client):
    response = client.get(EVENTS_URL)
    assert response.status_code == 200
    assert len(response.data) == len(EVENT_CATALOG)
    codes = {row["code"] for row in response.data}
    assert codes == set(EVENT_CATALOG)


# =============================================================================
# 3) Таҳвили муваффақ + имзо
# =============================================================================
@pytest.mark.api
def test_successful_delivery_signs_the_payload(client, transport):
    created = _create(client)
    secret = created.data["secret"]
    endpoint = WebhookEndpoint.objects.get(pk=created.data["id"])

    delivery = services.enqueue_test_event(endpoint)
    tasks.deliver_webhook(str(delivery.pk))

    delivery.refresh_from_db()
    endpoint.refresh_from_db()
    assert delivery.status == WebhookDeliveryStatus.SUCCEEDED
    assert delivery.response_status == 200
    assert delivery.attempt_count == 1
    assert delivery.completed_at is not None
    assert endpoint.consecutive_failures == 0
    assert endpoint.last_success_at is not None

    call = transport.calls[0]
    assert call.headers[EVENT_HEADER] == services.TEST_EVENT_CODE
    assert call.headers[DELIVERY_HEADER] == str(delivery.pk)
    assert call.headers["Content-Type"] == "application/json"
    # Имзо бо ФУНКСИЯИ РАСМӢ тасдиқ мешавад, на бо такрори формула дар тест.
    assert verify_signature(
        secret,
        raw_body=call.body,
        timestamp=call.headers[TIMESTAMP_HEADER],
        signature=call.headers[SIGNATURE_HEADER],
    )
    # Имзо бе timestamp (ё бо timestamp-и дигар) эътибор надорад — маҳз ҳамин
    # такрори бегонаро (replay) мебандад.
    assert not verify_signature(
        secret,
        raw_body=call.body,
        timestamp=int(call.headers[TIMESTAMP_HEADER]) + 1,
        signature=call.headers[SIGNATURE_HEADER],
        tolerance_seconds=0,
    )
    assert not verify_signature(
        "whsec_wrong",
        raw_body=call.body,
        timestamp=call.headers[TIMESTAMP_HEADER],
        signature=call.headers[SIGNATURE_HEADER],
    )


@pytest.mark.security
def test_signature_rejects_a_stale_timestamp(client, transport):
    """Мизоҷ бояд тирезаи 300 сонияро санҷад — ниг. ``DEFAULT_TOLERANCE_SECONDS``."""
    created = _create(client)
    secret = created.data["secret"]
    endpoint = WebhookEndpoint.objects.get(pk=created.data["id"])
    tasks.deliver_webhook(str(services.enqueue_test_event(endpoint).pk))
    call = transport.calls[0]

    moment = int(call.headers[TIMESTAMP_HEADER])
    assert verify_signature(
        secret,
        raw_body=call.body,
        timestamp=moment,
        signature=call.headers[SIGNATURE_HEADER],
        now=moment + 299,
    )
    assert not verify_signature(
        secret,
        raw_body=call.body,
        timestamp=moment,
        signature=call.headers[SIGNATURE_HEADER],
        now=moment + 301,
    )


@pytest.mark.security
def test_extra_headers_cannot_override_our_headers(client, transport, company_ctx):
    """``headers_extra`` АВВАЛ гузошта мешавад, сарлавҳаҳои МО рӯи он."""
    endpoint, _secret = services.create_endpoint(
        company_ctx.company,
        name="X",
        url="https://hooks.example.com/x",
        events=KNOWN_EVENTS,
        headers_extra={"X-Tenant": "acme"},
    )
    tasks.deliver_webhook(str(services.enqueue_test_event(endpoint).pk))
    headers = transport.calls[0].headers
    assert headers["X-Tenant"] == "acme"
    assert headers[EVENT_HEADER] == services.TEST_EVENT_CODE


# =============================================================================
# 4) Матритсаи такрор
# =============================================================================
@pytest.mark.api
def test_server_error_schedules_a_retry_with_backoff(client, transport, no_auto_retry):
    transport.default = WebhookResponse(status_code=500, snippet="boom", duration_ms=5)
    endpoint = WebhookEndpoint.objects.get(pk=_create(client).data["id"])
    delivery = services.enqueue_test_event(endpoint)

    tasks.deliver_webhook(str(delivery.pk))
    delivery.refresh_from_db()

    assert delivery.status == WebhookDeliveryStatus.PENDING
    assert delivery.attempt_count == 1
    assert delivery.response_status == 500
    assert delivery.next_attempt_at is not None
    delay = no_auto_retry[0][1]
    # Кӯшиши аввал → ~60 сония бо jitter-и ±20%.
    assert 48 <= delay <= 72
    # Endpoint ҳанӯз солим аст: ҳисобкунак пас аз ҳолати НИҲОӢ меафзояд.
    endpoint.refresh_from_db()
    assert endpoint.consecutive_failures == 0


@pytest.mark.api
@pytest.mark.parametrize("code", [400, 401, 403, 404, 410, 422])
def test_client_error_fails_immediately_without_retry(client, transport, no_auto_retry, code):
    """``4xx`` бо такрор ислоҳ намешавад — 5 маротиба задан танҳо зарар аст."""
    transport.default = WebhookResponse(status_code=code, snippet="nope", duration_ms=3)
    endpoint = WebhookEndpoint.objects.get(pk=_create(client).data["id"])
    delivery = services.enqueue_test_event(endpoint)

    tasks.deliver_webhook(str(delivery.pk))
    delivery.refresh_from_db()

    assert delivery.status == WebhookDeliveryStatus.FAILED
    assert delivery.attempt_count == 1
    assert delivery.next_attempt_at is None
    assert no_auto_retry == []
    endpoint.refresh_from_db()
    assert endpoint.consecutive_failures == 1


@pytest.mark.api
def test_redirect_is_a_permanent_failure(client, transport, no_auto_retry):
    """``3xx`` роҳи КЛАССИКИИ гузаштан аз дарвозаи SSRF аст."""
    transport.default = WebhookResponse(
        status_code=302, snippet="", duration_ms=2, error="redirect"
    )
    endpoint = WebhookEndpoint.objects.get(pk=_create(client).data["id"])
    delivery = services.enqueue_test_event(endpoint)

    tasks.deliver_webhook(str(delivery.pk))
    delivery.refresh_from_db()
    assert delivery.status == WebhookDeliveryStatus.FAILED
    assert delivery.error_message == "redirect"
    assert no_auto_retry == []


@pytest.mark.api
def test_dns_failure_is_retried_not_dropped(client, transport, no_auto_retry, monkeypatch):
    """Нокомии ҳалли ном ГУЗАРАНДА аст — таҳвил набояд партофта шавад.

    Дар QA-и зиндаи Phase 12 маҳз ҳамин ҳолат рӯй дод: коргар ба DNS дастрасӣ
    надошт ва ҳар таҳвил пас аз ЯК кӯшиш абадӣ «ноком» мешуд. Як қатъии
    кӯтоҳи DNS рӯйдодҳои ҳамаи мизоҷонро мепартофт.
    """

    def _no_dns(*args, **kwargs):
        raise err.WebhookUrlForbidden(details={"reason": "dns_failed"})

    monkeypatch.setattr(tasks, "post_webhook", _no_dns)
    endpoint = WebhookEndpoint.objects.get(pk=_create(client).data["id"])
    delivery = services.enqueue_test_event(endpoint)

    tasks.deliver_webhook(str(delivery.pk))
    delivery.refresh_from_db()

    assert delivery.status == WebhookDeliveryStatus.PENDING
    assert delivery.attempt_count == 1
    assert delivery.next_attempt_at is not None
    assert delivery.error_message == "ssrf:dns_failed"
    assert no_auto_retry != []
    # То ҳолати НИҲОӢ endpoint солим мемонад — вагарна як қатъии DNS ӯро ба
    # ҳадди 20-и хомӯшкунӣ наздик мекард, дар ҳоле ки худи endpoint бегуноҳ аст.
    endpoint.refresh_from_db()
    assert endpoint.consecutive_failures == 0


@pytest.mark.api
def test_policy_rejection_stays_permanent(client, transport, no_auto_retry, monkeypatch):
    """Рад аз рӯи СИЁСАТ ҳақиқати устувори URL аст — такрор бемаъно."""

    def _private(*args, **kwargs):
        raise err.WebhookUrlForbidden(details={"reason": "private_ip"})

    monkeypatch.setattr(tasks, "post_webhook", _private)
    endpoint = WebhookEndpoint.objects.get(pk=_create(client).data["id"])
    delivery = services.enqueue_test_event(endpoint)

    tasks.deliver_webhook(str(delivery.pk))
    delivery.refresh_from_db()

    assert delivery.status == WebhookDeliveryStatus.FAILED
    assert delivery.next_attempt_at is None
    assert delivery.error_message == "ssrf:private_ip"
    assert no_auto_retry == []


@pytest.mark.api
@pytest.mark.parametrize("code", [408, 429])
def test_transient_client_errors_are_retried(client, transport, no_auto_retry, code):
    transport.default = WebhookResponse(status_code=code, snippet="", duration_ms=1)
    endpoint = WebhookEndpoint.objects.get(pk=_create(client).data["id"])
    delivery = services.enqueue_test_event(endpoint)

    tasks.deliver_webhook(str(delivery.pk))
    delivery.refresh_from_db()
    assert delivery.status == WebhookDeliveryStatus.PENDING
    assert no_auto_retry


@pytest.mark.api
def test_retry_after_is_honoured(client, transport, no_auto_retry):
    """``429`` бо ``Retry-After`` — ҷадвали backoff-и мо канор мемонад."""
    transport.default = WebhookResponse(status_code=429, snippet="", duration_ms=1, retry_after=137)
    endpoint = WebhookEndpoint.objects.get(pk=_create(client).data["id"])
    delivery = services.enqueue_test_event(endpoint)

    before = timezone.now()
    tasks.deliver_webhook(str(delivery.pk))
    delivery.refresh_from_db()

    assert no_auto_retry[0][1] == 137
    assert (delivery.next_attempt_at - before).total_seconds() >= 130


def test_retry_after_is_capped():
    """``Retry-After: 86400`` навбати МОро як шабонарӯз банд намекунад."""
    assert tasks.next_delay_seconds(1, retry_after=86400) == tasks.MAX_RETRY_AFTER
    assert tasks.next_delay_seconds(1, retry_after=0) <= 72


def test_network_error_is_retried(client, transport, no_auto_retry, company_ctx):
    transport.default = WebhookResponse(
        status_code=None, snippet="", duration_ms=10000, error="ConnectTimeout: …"
    )
    endpoint, _secret = services.create_endpoint(
        company_ctx.company, name="X", url="https://hooks.example.com/x", events=KNOWN_EVENTS
    )
    delivery = services.enqueue_test_event(endpoint)
    tasks.deliver_webhook(str(delivery.pk))
    delivery.refresh_from_db()
    assert delivery.status == WebhookDeliveryStatus.PENDING
    assert delivery.response_status is None


# =============================================================================
# 5) Кӯшишҳо тамом → exhausted; 20 нокомӣ → хомӯшкунӣ
# =============================================================================
@pytest.mark.api
@override_settings(WEBHOOK_MAX_ATTEMPTS=3)
def test_attempts_exhausted_marks_the_delivery(client, transport, no_auto_retry):
    transport.default = WebhookResponse(status_code=503, snippet="down", duration_ms=4)
    endpoint = WebhookEndpoint.objects.get(pk=_create(client).data["id"])
    delivery = services.enqueue_test_event(endpoint)

    for _ in range(3):
        delivery.refresh_from_db()
        delivery.status = WebhookDeliveryStatus.PENDING
        delivery.save(update_fields=["status"])
        tasks.deliver_webhook(str(delivery.pk))

    delivery.refresh_from_db()
    assert delivery.attempt_count == 3
    assert delivery.status == WebhookDeliveryStatus.EXHAUSTED
    assert delivery.next_attempt_at is None
    endpoint.refresh_from_db()
    # Ҳисобкунак ЯК бор афзуд — аз рӯи ТАҲВИЛ, на аз рӯи кӯшиш.
    assert endpoint.consecutive_failures == 1


@pytest.mark.api
def test_twenty_consecutive_failures_disable_the_endpoint(client, transport, company_ctx):
    """20 нокомии пайдарпай → ``disabled_by_failures`` + огоҳинома ба соҳиб."""
    transport.default = WebhookResponse(status_code=400, snippet="bad", duration_ms=1)
    endpoint = WebhookEndpoint.objects.get(pk=_create(client).data["id"])

    for _ in range(tasks.DISABLE_AFTER_FAILURES):
        delivery = services.enqueue_test_event(endpoint)
        tasks.deliver_webhook(str(delivery.pk))
        endpoint.refresh_from_db()
        if endpoint.status != WebhookEndpointStatus.ACTIVE:
            break
        endpoint.status = WebhookEndpointStatus.ACTIVE

    endpoint.refresh_from_db()
    assert endpoint.consecutive_failures == tasks.DISABLE_AFTER_FAILURES
    assert endpoint.status == WebhookEndpointStatus.DISABLED_BY_FAILURES
    assert endpoint.disabled_at is not None

    notifications = Notification.objects.filter(
        company=company_ctx.company, type="integration.webhook_disabled"
    )
    assert notifications.exists()
    assert notifications.first().recipient_id == company_ctx.owner.pk


@pytest.mark.api
def test_success_resets_the_failure_counter(client, transport, no_auto_retry):
    endpoint = WebhookEndpoint.objects.get(pk=_create(client).data["id"])
    transport.default = WebhookResponse(status_code=400, snippet="", duration_ms=1)
    tasks.deliver_webhook(str(services.enqueue_test_event(endpoint).pk))
    endpoint.refresh_from_db()
    assert endpoint.consecutive_failures == 1

    transport.default = WebhookResponse(status_code=204, snippet="", duration_ms=1)
    tasks.deliver_webhook(str(services.enqueue_test_event(endpoint).pk))
    endpoint.refresh_from_db()
    assert endpoint.consecutive_failures == 0


@pytest.mark.api
def test_disabled_endpoint_drops_a_queued_delivery(client, transport, company_ctx):
    endpoint = WebhookEndpoint.objects.get(pk=_create(client).data["id"])
    delivery = services.enqueue_test_event(endpoint)
    endpoint.status = WebhookEndpointStatus.PAUSED
    endpoint.save(update_fields=["status"])

    tasks.deliver_webhook(str(delivery.pk))
    delivery.refresh_from_db()
    # ``dropped``, на ``failed``: таҳвил НОКОМ нашуд, балки бемаъно шуд.
    assert delivery.status == WebhookDeliveryStatus.DROPPED
    assert transport.calls == []


# =============================================================================
# 6) Идемпотентии рӯйдод
# =============================================================================
@pytest.mark.api
def test_duplicate_event_id_creates_no_second_row(company_ctx, make_endpoint):
    endpoint, _secret = make_endpoint(company_ctx.company, events=[KNOWN_EVENTS[0]])
    event_id = uuid.uuid4()

    first = services.enqueue_event(
        company_ctx.company, KNOWN_EVENTS[0], {"a": 1}, event_id=event_id
    )
    second = services.enqueue_event(
        company_ctx.company, KNOWN_EVENTS[0], {"a": 1}, event_id=event_id
    )

    assert len(first) == 1
    assert second == []
    assert WebhookDelivery.objects.filter(endpoint=endpoint, event_id=event_id).count() == 1


@pytest.mark.api
def test_enqueue_only_reaches_subscribed_active_endpoints(company_ctx, make_endpoint):
    subscribed, _s1 = make_endpoint(company_ctx.company, events=[KNOWN_EVENTS[0]], name="A")
    other, _s2 = make_endpoint(company_ctx.company, events=[KNOWN_EVENTS[1]], name="B")
    paused, _s3 = make_endpoint(company_ctx.company, events=[KNOWN_EVENTS[0]], name="C")
    paused.status = WebhookEndpointStatus.PAUSED
    paused.save(update_fields=["status"])

    created = services.enqueue_event(company_ctx.company, KNOWN_EVENTS[0], {"x": 1})
    assert [d.endpoint_id for d in created] == [subscribed.pk]
    assert not WebhookDelivery.objects.filter(endpoint__in=[other, paused]).exists()


@pytest.mark.api
def test_empty_subscription_means_nothing_not_everything(company_ctx):
    """``events=[]`` дар сатҳи API умуман сохта намешавад — 422."""
    with pytest.raises(err.WebhookEventUnknown):
        services.validate_events([])


# =============================================================================
# 7) Изолятсияи tenant
# =============================================================================
@pytest.mark.isolation
@pytest.mark.api
def test_cross_tenant_endpoint_and_delivery_return_404(
    client, make_company, make_endpoint, company_ctx
):
    other_company, _owner, _membership = make_company(name="Rival LLC", slug="rival-llc")
    foreign, _secret = make_endpoint(other_company)
    foreign_delivery = services.enqueue_test_event(foreign)

    assert client.get(f"{WEBHOOKS_URL}{foreign.pk}/").status_code == 404
    assert client.get(f"{WEBHOOKS_URL}{foreign.pk}/deliveries/").status_code == 404
    assert client.post(f"{WEBHOOKS_URL}{foreign.pk}/test/", {}, format="json").status_code == 404
    assert client.delete(f"{WEBHOOKS_URL}{foreign.pk}/").status_code == 404

    replay_url = f"/api/v1/integrations/deliveries/{foreign_delivery.pk}/replay/"
    response = client.post(replay_url, {}, format="json")
    assert response.status_code == 404
    assert response.data["error"]["code"] == "webhook_delivery_not_found"

    listed = client.get(WEBHOOKS_URL)
    assert all(row["id"] != str(foreign.pk) for row in listed.data["results"])


@pytest.mark.api
def test_missing_endpoint_uses_the_dedicated_code(client):
    response = client.get(f"{WEBHOOKS_URL}{uuid.uuid4()}/")
    assert response.status_code == 404
    assert response.data["error"]["code"] == "webhook_not_found"


# =============================================================================
# 8) Сирр ҳеҷ ҷо намеравад
# =============================================================================
@pytest.mark.security
def test_secret_never_leaks_anywhere(client, transport, caplog, company_ctx):
    """Ҷавоб, база, log, audit ва ``response_snippet`` — ҳама тоза.

    Сервери мизоҷ метавонад сарлавҳаҳои дархостро дар матни хатои худ echo
    кунад; ``sanitize_snippet`` маҳз ҳамин синфи камбудиро мебандад.
    """
    created = _create(client)
    secret = created.data["secret"]
    endpoint = WebhookEndpoint.objects.get(pk=created.data["id"])

    transport.default = WebhookResponse(
        status_code=500,
        # Сервери носоз сирри моро айнан бармегардонад.
        snippet=sanitize_snippet(f"Error while verifying {secret} for hook", secret),
        duration_ms=7,
    )

    with caplog.at_level(logging.DEBUG):
        tasks.deliver_webhook(str(services.enqueue_test_event(endpoint).pk))

    delivery = WebhookDelivery.objects.filter(endpoint=endpoint).first()
    assert secret not in (delivery.response_snippet or "")
    assert secret not in (delivery.error_message or "")
    assert secret not in caplog.text

    audit_events = AuditEvent.objects.filter(
        company=company_ctx.company, action__startswith="integration.webhook."
    )
    assert audit_events.exists()
    for event in audit_events:
        blob = f"{event.old_values}{event.new_values}{event.entity_label}"
        assert secret not in blob
        assert "secret_encrypted" not in blob

    # Ротатсия низ сиррро ба audit намебарад.
    client.post(f"{WEBHOOKS_URL}{endpoint.pk}/rotate-secret/", {}, format="json")
    rotate_event = AuditEvent.objects.filter(action="integration.webhook.rotate_secret").first()
    assert rotate_event is not None
    assert set(rotate_event.new_values) == {"secret_prefix"}


@pytest.mark.security
def test_response_snippet_is_capped_at_one_kilobyte():
    long_body = "x" * (SNIPPET_MAX_BYTES * 4)
    assert len(sanitize_snippet(long_body).encode("utf-8")) <= SNIPPET_MAX_BYTES


# =============================================================================
# 9) ``POST /test/`` воқеан мефиристад
# =============================================================================
@pytest.mark.api
def test_test_endpoint_creates_a_real_delivery(client, transport):
    endpoint = WebhookEndpoint.objects.get(pk=_create(client).data["id"])
    response = client.post(f"{WEBHOOKS_URL}{endpoint.pk}/test/", {}, format="json")

    assert response.status_code == 202
    assert response.data["event_code"] == services.TEST_EVENT_CODE
    delivery = WebhookDelivery.objects.get(pk=response.data["id"])
    assert delivery.endpoint_id == endpoint.pk

    # ``integration.ping`` дар каталог НЕСТ — ҳеҷ кас ба он обуна шуда
    # наметавонад ва ``POST /test/`` ҳамеша бе обуна мефиристад.
    assert services.TEST_EVENT_CODE not in EVENT_CATALOG
    assert _create(client, events=[services.TEST_EVENT_CODE]).status_code == 422


@pytest.mark.api
def test_test_on_a_paused_endpoint_is_rejected(client):
    endpoint = WebhookEndpoint.objects.get(pk=_create(client).data["id"])
    endpoint.status = WebhookEndpointStatus.PAUSED
    endpoint.save(update_fields=["status"])

    response = client.post(f"{WEBHOOKS_URL}{endpoint.pk}/test/", {}, format="json")
    assert response.status_code == 422
    assert response.data["error"]["code"] == "webhook_disabled"


# =============================================================================
# 10) Replay
# =============================================================================
@pytest.mark.api
def test_replay_creates_a_new_delivery_and_keeps_the_old_one(client, transport):
    transport.default = WebhookResponse(status_code=500, snippet="boom", duration_ms=3)
    endpoint = WebhookEndpoint.objects.get(pk=_create(client).data["id"])
    original = services.enqueue_test_event(endpoint)
    original.status = WebhookDeliveryStatus.EXHAUSTED
    original.attempt_count = 5
    original.save(update_fields=["status", "attempt_count"])

    response = client.post(
        f"/api/v1/integrations/deliveries/{original.pk}/replay/", {}, format="json"
    )
    assert response.status_code == 201
    replay = WebhookDelivery.objects.get(pk=response.data["id"])
    assert replay.pk != original.pk
    assert replay.replay_of_id == original.pk
    assert replay.event_code == original.event_code
    assert replay.event_id != original.event_id

    original.refresh_from_db()
    # Сатри кӯҳна ДАСТ НАХӮРД — таърих нигоҳ дошта мешавад.
    assert original.status == WebhookDeliveryStatus.EXHAUSTED
    assert original.attempt_count == 5


@pytest.mark.api
def test_replay_of_a_queued_delivery_is_rejected(client):
    endpoint = WebhookEndpoint.objects.get(pk=_create(client).data["id"])
    pending = services.enqueue_test_event(endpoint)

    response = client.post(
        f"/api/v1/integrations/deliveries/{pending.pk}/replay/", {}, format="json"
    )
    assert response.status_code == 422
    assert response.data["error"]["code"] == "webhook_replay_not_allowed"
    assert response.data["error"]["details"]["reason"] == "pending"


@pytest.mark.api
def test_deliveries_can_be_filtered(client, transport):
    endpoint = WebhookEndpoint.objects.get(pk=_create(client).data["id"])
    tasks.deliver_webhook(str(services.enqueue_test_event(endpoint).pk))
    transport.default = WebhookResponse(status_code=400, snippet="", duration_ms=1)
    tasks.deliver_webhook(str(services.enqueue_test_event(endpoint).pk))

    all_rows = client.get(f"{WEBHOOKS_URL}{endpoint.pk}/deliveries/")
    assert all_rows.status_code == 200
    assert all_rows.data["count"] == 2

    only_failed = client.get(f"{WEBHOOKS_URL}{endpoint.pk}/deliveries/?status=failed")
    assert only_failed.data["count"] == 1

    by_event = client.get(
        f"{WEBHOOKS_URL}{endpoint.pk}/deliveries/?event_code={services.TEST_EVENT_CODE}"
    )
    assert by_event.data["count"] == 2


# =============================================================================
# 11) Optimistic locking, ҳазф, sweep, purge
# =============================================================================
@pytest.mark.api
def test_patch_requires_the_expected_version(client):
    endpoint_id = _create(client).data["id"]

    missing = client.patch(f"{WEBHOOKS_URL}{endpoint_id}/", {"name": "Нав"}, format="json")
    assert missing.status_code == 400
    assert missing.data["error"]["code"] == "expected_version_required"

    stale = client.patch(
        f"{WEBHOOKS_URL}{endpoint_id}/", {"name": "Нав", "expected_version": 99}, format="json"
    )
    assert stale.status_code == 409

    ok = client.patch(
        f"{WEBHOOKS_URL}{endpoint_id}/",
        {"name": "Нав", "events": [KNOWN_EVENTS[0]], "expected_version": 1},
        format="json",
    )
    assert ok.status_code == 200
    assert ok.data["name"] == "Нав"
    assert ok.data["row_version"] == 2
    assert ok.data["events"] == [KNOWN_EVENTS[0]]


@pytest.mark.api
def test_patch_cannot_set_the_system_status(client):
    endpoint_id = _create(client).data["id"]
    response = client.patch(
        f"{WEBHOOKS_URL}{endpoint_id}/",
        {"status": "disabled_by_failures", "expected_version": 1},
        format="json",
    )
    assert response.status_code == 422


@pytest.mark.api
def test_reactivating_clears_the_failure_counter(client):
    endpoint = WebhookEndpoint.objects.get(pk=_create(client).data["id"])
    endpoint.status = WebhookEndpointStatus.DISABLED_BY_FAILURES
    endpoint.consecutive_failures = 20
    endpoint.disabled_at = timezone.now()
    endpoint.save(update_fields=["status", "consecutive_failures", "disabled_at"])

    response = client.patch(
        f"{WEBHOOKS_URL}{endpoint.pk}/",
        {"status": "active", "expected_version": endpoint.row_version},
        format="json",
    )
    assert response.status_code == 200
    endpoint.refresh_from_db()
    assert endpoint.status == WebhookEndpointStatus.ACTIVE
    assert endpoint.consecutive_failures == 0
    assert endpoint.disabled_at is None


@pytest.mark.api
def test_delete_drops_queued_deliveries(client):
    endpoint = WebhookEndpoint.objects.get(pk=_create(client).data["id"])
    delivery = services.enqueue_test_event(endpoint)

    assert client.delete(f"{WEBHOOKS_URL}{endpoint.pk}/").status_code == 204
    delivery.refresh_from_db()
    assert delivery.status == WebhookDeliveryStatus.DROPPED
    assert not WebhookEndpoint.objects.filter(pk=endpoint.pk).exists()
    assert WebhookEndpoint.all_objects.get(pk=endpoint.pk).deleted_at is not None


def test_sweep_requeues_due_deliveries(client, no_auto_retry, company_ctx, make_endpoint):
    endpoint, _secret = make_endpoint(company_ctx.company)
    due = services.enqueue_test_event(endpoint)
    due.next_attempt_at = timezone.now() - timezone.timedelta(minutes=1)
    due.save(update_fields=["next_attempt_at"])

    future = services.enqueue_test_event(endpoint)
    future.next_attempt_at = timezone.now() + timezone.timedelta(hours=1)
    future.save(update_fields=["next_attempt_at"])

    result = tasks.sweep_webhook_retries()
    assert result["requeued"] == 1
    assert no_auto_retry[0][0] == str(due.pk)


def test_purge_removes_only_old_terminal_rows(company_ctx, make_endpoint):
    endpoint, _secret = make_endpoint(company_ctx.company)
    old_done = services.enqueue_test_event(endpoint)
    old_pending = services.enqueue_test_event(endpoint)
    fresh_done = services.enqueue_test_event(endpoint)

    cutoff = timezone.now() - timezone.timedelta(days=40)
    WebhookDelivery.all_objects.filter(pk__in=[old_done.pk, old_pending.pk]).update(
        created_at=cutoff
    )
    WebhookDelivery.all_objects.filter(pk=old_done.pk).update(
        status=WebhookDeliveryStatus.SUCCEEDED
    )
    WebhookDelivery.all_objects.filter(pk=fresh_done.pk).update(
        status=WebhookDeliveryStatus.SUCCEEDED
    )

    result = tasks.purge_webhook_deliveries(days=30)
    assert result["deleted"] == 1
    assert not WebhookDelivery.all_objects.filter(pk=old_done.pk).exists()
    # ``pending``-и кӯҳна МЕМОНАД: ҳазфи он рӯйдоди мизоҷро бесадо гум мекард.
    assert WebhookDelivery.all_objects.filter(pk=old_pending.pk).exists()
    assert WebhookDelivery.all_objects.filter(pk=fresh_done.pk).exists()


# =============================================================================
# 12) Кодҳои хато дар СЕ ҷо
# =============================================================================
@pytest.mark.parametrize(("code", "status"), sorted(WEBHOOK_ERROR_CODES.items()))
def test_error_code_is_declared_in_all_three_places(code, status):
    """Реестр, ҷадвали статус ва синфи истисно — ҳамаашон бояд ҳамоҳанг бошанд.

    Ин камбудии классикӣ аст: код дар ``ErrorCode`` илова мешавад, вале
    ``DEFAULT_HTTP_STATUS`` фаромӯш мемонад ва ҳар истисно 500 медиҳад.
    """
    # 1) Реестри кодҳо (``ErrorCode`` синфи атрибутҳои сатрист, на ``Enum``).
    declared = {
        value
        for name, value in vars(ErrorCode).items()
        if not name.startswith("_") and isinstance(value, str)
    }
    assert code in declared, f"«{code}» дар ErrorCode нест"

    # 2) Ҷадвали статусҳо — маҳз ин ҷо камбудии классикӣ рух медиҳад: код
    #    илова мешавад, вале статус фаромӯш мемонад ва истисно 500 медиҳад.
    assert DEFAULT_HTTP_STATUS[code] == status

    # 3) Синфи истисно — дақиқан ЯК, то сервис ``AppError``-и хом насозад.
    classes = [
        obj
        for obj in vars(err).values()
        if isinstance(obj, type)
        and issubclass(obj, err.AppError)
        and getattr(obj, "code", "") == code
    ]
    assert len(classes) == 1, f"барои «{code}» дақиқан як синф лозим аст"
    assert classes[0]().http_status == status
