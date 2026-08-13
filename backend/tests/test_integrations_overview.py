"""Phase 12 W2-E — ҷамъбасти Маркази интегратсия ва қабати provider.

Ин файл сарҳадҳои ҚАРОРДОДро месанҷад:

* ҳар рақами ``overview`` бо маълумоти МАЪЛУМ муқоиса мешавад (на «>0»);
* рақами ширкати бегона ҳеҷ гоҳ дохил намешавад;
* ``integration.view`` ҳатмист ва объекти ширкати дигар ҳамеша 404 медиҳад;
* БУҶЕТИ ДАРХОСТ собит аст — бо 3 ва бо 30 endpoint ҳамон рақам;
* ``attention`` пайдо мешавад ва пас аз БАРҚАРОРСОЗӢ мераваад;
* каталоги provider МАҲЗ ду сатр дорад ва ҳеҷ тарафи сеюм дар он нест;
* ҳолати ``connected`` ВОҚЕӢ аст: endpoint паузашуд → пайваст дигар пайваст нест.

ҲЕҶ дархости шабакавии ВОҚЕӢ нест: endpoint-ҳо рост навишта мешаванд ва
``post_webhook`` ҳеҷ гоҳ даъват намешавад.
"""

from __future__ import annotations

import datetime as dt
import uuid
from types import SimpleNamespace

import pytest
from django.core.cache import cache
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.common.api.errors import ErrorCode
from apps.integrations import services_api_key as key_services
from apps.integrations import services_overview as services
from apps.integrations import services_webhook
from apps.integrations.event_catalog import EVENT_CATALOG
from apps.integrations.models import (
    ApiKey,
    ApiKeyStatus,
    CompanyIntegration,
    CompanyIntegrationStatus,
    WebhookDelivery,
    WebhookDeliveryStatus,
    WebhookEndpoint,
    WebhookEndpointStatus,
)
from apps.integrations.providers import PROVIDER_REGISTRY, ProviderKind
from apps.integrations.scope_registry import ApiScope
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.subscriptions.models import Subscription

OVERVIEW_URL = "/api/v1/integrations/overview/"
PROVIDERS_URL = "/api/v1/integrations/providers/"
CONNECTIONS_URL = "/api/v1/integrations/connections/"

#: Ду рӯйдоди ВОҚЕӢ аз каталог — рӯйхати дастӣ ҳангоми ивази ном хомӯшона
#: кӯҳна мешуд (ҳамон қарори ``test_integrations_webhooks``).
KNOWN_EVENTS = sorted(EVENT_CATALOG)[:2]

#: Provider-ҳое, ки дар Phase 12 набояд вуҷуд дошта бошанд. Рӯйхат ОШКОР аст:
#: маҳз ин номҳо васваси «каталогро ғафс кунем» месозанд.
FORBIDDEN_PROVIDER_HINTS = ("1c", "1с", "telegram", "sms", "whatsapp", "bitrix", "quickbooks")


# =============================================================================
# Fixtures ва ёрирасонҳо
# =============================================================================
@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    cache.clear()
    yield
    cache.clear()


def _enable_api_access(company) -> None:
    subscription = Subscription.objects.get(company=company)
    subscription.entitlements = {"api_access": True}
    subscription.save(update_fields=["entitlements", "updated_at"])


@pytest.fixture
def ctx(make_company):
    company, owner, membership = make_company(name="Overview LLC", slug="overview-llc")
    _enable_api_access(company)
    return SimpleNamespace(company=company, owner=owner, membership=membership)


@pytest.fixture
def client(auth_client, ctx):
    return auth_client(ctx.owner, ctx.company)


def _endpoint(company, *, name="Партнёр", status=WebhookEndpointStatus.ACTIVE, **kwargs):
    """Endpoint рост навишта мешавад — қасдан.

    ``create_endpoint`` ҳамеша ``active`` месозад ва DNS-и ВОҚЕИРО мехонад
    (``validate_url``). Ин тестҳо на дарвозаи SSRF-ро месанҷанд (барои он
    ``test_integrations_ssrf`` ҳаст), балки рақамҳои ҷамъбастро — бинобар ин
    ҳеҷ шабака ва ҳеҷ ҳолати «сохта нашуд» лозим нест.
    """
    secret = services_webhook.generate_secret()
    return WebhookEndpoint.objects.create(
        company=company,
        name=name,
        url=f"https://example.com/hooks/{uuid.uuid4().hex[:8]}",
        secret_encrypted=services_webhook.encrypt_secret(secret),
        secret_prefix=secret[6:10],
        events=KNOWN_EVENTS,
        status=status,
        **kwargs,
    )


def _delivery(company, endpoint, *, status, days_ago=0):
    """Сатри журнал бо ``created_at``-и ГУЗАШТА.

    ``created_at`` ``auto_now_add`` аст, бинобар ин кӯчонидан танҳо бо
    ``UPDATE``-и ошкор мумкин аст.
    """
    delivery = WebhookDelivery.objects.create(
        company=company,
        endpoint=endpoint,
        event_code=KNOWN_EVENTS[0],
        payload={"demo": True},
        status=status,
    )
    if days_ago:
        moment = timezone.make_aware(
            dt.datetime.combine(timezone.localdate() - dt.timedelta(days=days_ago), dt.time(12, 0)),
            timezone.get_current_timezone(),
        )
        WebhookDelivery.objects.filter(pk=delivery.pk).update(created_at=moment)
        delivery.refresh_from_db()
    return delivery


def _limited_member(company, user, role="employee"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


# =============================================================================
# 1. Рақамҳои ``overview``
# =============================================================================
@pytest.mark.django_db
def test_overview_numbers_match_the_known_dataset(ctx, client):
    """Ҳар рақам бо маълумоти дақиқ муқоиса мешавад, на бо «>0»."""
    now = timezone.now()
    # --- калидҳо: 4 сатр, аз он 3 фаъол, 1 бекор, 1 наздики анҷом ---
    key_services.create_api_key(
        ctx.company, ctx.membership, name="Доимӣ", scopes=[ApiScope.PROJECTS_READ]
    )
    key_services.create_api_key(
        ctx.company,
        ctx.membership,
        name="Наздики анҷом",
        scopes=[ApiScope.PROJECTS_READ],
        expires_at=now + dt.timedelta(days=5),
    )
    key_services.create_api_key(
        ctx.company,
        ctx.membership,
        name="Дур",
        scopes=[ApiScope.PROJECTS_READ],
        expires_at=now + dt.timedelta(days=90),
    )
    dead, _raw = key_services.create_api_key(
        ctx.company, ctx.membership, name="Мурда", scopes=[ApiScope.PROJECTS_READ]
    )
    key_services.revoke_api_key(dead)

    # --- endpoint-ҳо: 3 сатр бо се ҳолат ---
    active = _endpoint(ctx.company, name="Фаъол")
    _endpoint(ctx.company, name="Паузашуда", status=WebhookEndpointStatus.PAUSED)
    _endpoint(
        ctx.company,
        name="Хомӯшшуда",
        status=WebhookEndpointStatus.DISABLED_BY_FAILURES,
        consecutive_failures=20,
    )

    # --- таҳвилҳо: 7 сатр имрӯз + 3 сатр се рӯз пеш ---
    for _ in range(3):
        _delivery(ctx.company, active, status=WebhookDeliveryStatus.SUCCEEDED)
    for _ in range(2):
        _delivery(ctx.company, active, status=WebhookDeliveryStatus.FAILED)
    _delivery(ctx.company, active, status=WebhookDeliveryStatus.EXHAUSTED)
    _delivery(ctx.company, active, status=WebhookDeliveryStatus.PENDING)
    for _ in range(2):
        _delivery(ctx.company, active, status=WebhookDeliveryStatus.SUCCEEDED, days_ago=3)
    _delivery(ctx.company, active, status=WebhookDeliveryStatus.EXHAUSTED, days_ago=3)

    response = client.get(OVERVIEW_URL)
    assert response.status_code == 200
    body = response.data

    assert body["api_keys"] == {"total": 4, "active": 3, "revoked": 1, "expiring_soon": 1}
    assert body["webhooks"] == {
        "total": 3,
        "active": 1,
        "paused": 1,
        "disabled_by_failures": 1,
    }
    assert body["deliveries_24h"] == {
        "total": 7,
        "succeeded": 3,
        "failed": 2,
        "pending": 1,
        "exhausted": 1,
    }

    # Диаграмма ҲАМЕША 7 сутун дорад — рӯзи холӣ низ бо сифр меояд.
    series = body["deliveries_7d"]
    assert len(series) == 7
    today = timezone.localdate()
    # ``DateField`` санаро ҳамчун сатри ISO мебарорад — маҳз ҳамин чизро UI
    # мегирад, бинобар ин муқоиса низ бо сатр меравад.
    assert series[-1]["date"] == today.isoformat()
    assert series[0]["date"] == (today - dt.timedelta(days=6)).isoformat()
    # ``failed`` дар силсила ``failed`` + ``exhausted`` аст (ниг. serializer).
    assert series[-1] == {"date": today.isoformat(), "succeeded": 3, "failed": 3}
    assert series[3] == {
        "date": (today - dt.timedelta(days=3)).isoformat(),
        "succeeded": 2,
        "failed": 1,
    }
    assert sum(point["succeeded"] for point in series) == 5
    assert sum(point["failed"] for point in series) == 4

    assert body["last_delivery_at"] is not None
    assert body["last_failure_at"] is not None
    assert body["window_hours"] == 24


@pytest.mark.django_db
def test_overview_is_empty_but_well_formed_without_data(client):
    """Ширкати нав ҷавоби ПУРРА мегирад, на ``null``-и нимкора."""
    response = client.get(OVERVIEW_URL)
    assert response.status_code == 200
    assert response.data["api_keys"] == {
        "total": 0,
        "active": 0,
        "revoked": 0,
        "expiring_soon": 0,
    }
    assert response.data["last_delivery_at"] is None
    assert response.data["last_failure_at"] is None
    assert response.data["attention"] == []
    assert len(response.data["deliveries_7d"]) == 7


# =============================================================================
# 2. Изолятсияи tenant
# =============================================================================
@pytest.mark.django_db
def test_overview_never_counts_another_tenant(ctx, client, make_company):
    """Рақами ширкати бегона ба ҷавоб ворид намешавад."""
    other, _owner, other_membership = make_company(name="Other LLC", slug="other-llc")
    _enable_api_access(other)
    key_services.create_api_key(
        other, other_membership, name="Бегона", scopes=[ApiScope.PROJECTS_READ]
    )
    foreign_endpoint = _endpoint(other, name="Бегона")
    for _ in range(5):
        _delivery(other, foreign_endpoint, status=WebhookDeliveryStatus.SUCCEEDED)
    _endpoint(other, name="Бегонаи мурда", status=WebhookEndpointStatus.DISABLED_BY_FAILURES)

    response = client.get(OVERVIEW_URL)
    assert response.status_code == 200
    assert response.data["api_keys"]["total"] == 0
    assert response.data["webhooks"]["total"] == 0
    assert response.data["deliveries_24h"]["total"] == 0
    assert response.data["attention"] == []
    assert all(point["succeeded"] == 0 for point in response.data["deliveries_7d"])


# =============================================================================
# 3. Иҷозат ва 404-и cross-tenant
# =============================================================================
@pytest.mark.django_db
def test_overview_requires_the_view_permission(ctx, make_user, auth_client):
    """Узви бе ``integration.view`` → 403 бо коди устувор."""
    user = make_user("employee@example.com")
    _limited_member(ctx.company, user)
    response = auth_client(user, ctx.company).get(OVERVIEW_URL)
    assert response.status_code == 403
    assert response.data["error"]["code"] == ErrorCode.PERMISSION_DENIED
    assert response.data["error"]["details"]["required_permission"] == "integration.view"


@pytest.mark.django_db
def test_connection_of_another_company_is_404(ctx, client, make_company):
    """Ширкати бегона 404 мегирад, на 403: худи мавҷудият маълумоти ӯст."""
    other, _owner, _membership = make_company(name="Other LLC", slug="other-llc-2")
    foreign = services.create_connection(other, provider_code="generic_webhook")

    assert client.get(f"{CONNECTIONS_URL}{foreign.pk}/").status_code == 404
    assert client.delete(f"{CONNECTIONS_URL}{foreign.pk}/").status_code == 404
    # Сатри бегона нест нашуд.
    foreign.refresh_from_db()
    assert foreign.deleted_at is None


@pytest.mark.django_db
def test_connection_write_requires_the_manage_permission(ctx, make_user, auth_client):
    """Хониш ``integration.view`` мегирад, навиштан — ``integration.manage``."""
    user = make_user("director@example.com")
    _limited_member(ctx.company, user, role="director")
    limited = auth_client(user, ctx.company)

    assert limited.get(CONNECTIONS_URL).status_code == 200
    response = limited.post(
        CONNECTIONS_URL,
        {"provider_code": "generic_webhook"},
        format="json",
        HTTP_IDEMPOTENCY_KEY=str(uuid.uuid4()),
    )
    assert response.status_code == 403
    assert response.data["error"]["details"]["required_permission"] == "integration.manage"


# =============================================================================
# 4. Буҷети дархост
# =============================================================================
@pytest.mark.django_db
def test_overview_query_budget_is_flat(ctx, client):
    """Буҷет бо 3 ва бо 30 endpoint ЯКХЕЛА аст.

    Маҳз ин тест мантиқи «дар Python давр занем» -ро манъ мекунад: сол пас
    касе метавонист ``attention``-ро бо ҳалқаи объектҳо созад ва саҳифа дар
    ширкати калон ба сад пурсиш мерасид.
    """
    endpoints = [_endpoint(ctx.company, name=f"E-{index}") for index in range(3)]
    for endpoint in endpoints:
        _delivery(ctx.company, endpoint, status=WebhookDeliveryStatus.SUCCEEDED)

    # Гармкунӣ: пурсишҳои як-карата (нақшҳо, обуна, кэши иҷозат) набояд ба
    # муқоиса дохил шаванд.
    client.get(OVERVIEW_URL)

    with CaptureQueriesContext(connection) as small:
        assert client.get(OVERVIEW_URL).status_code == 200

    for index in range(3, 30):
        endpoint = _endpoint(ctx.company, name=f"E-{index}")
        _delivery(ctx.company, endpoint, status=WebhookDeliveryStatus.SUCCEEDED)
        _delivery(ctx.company, endpoint, status=WebhookDeliveryStatus.FAILED, days_ago=2)

    with CaptureQueriesContext(connection) as large:
        assert client.get(OVERVIEW_URL).status_code == 200

    assert len(large) == len(small), (
        f"буҷети дархост шино мекунад: {len(small)} → {len(large)}\n"
        + "\n".join(query["sql"][:120] for query in large.captured_queries)
    )


@pytest.mark.django_db
def test_overview_service_budget_is_eight_queries(ctx, django_assert_num_queries):
    """Худи сервис МАҲЗ 8 пурсиш мезанад — рақами ҳуҷҷатшуда."""
    endpoint = _endpoint(ctx.company)
    _delivery(ctx.company, endpoint, status=WebhookDeliveryStatus.SUCCEEDED)
    with django_assert_num_queries(8):
        services.build_overview(ctx.company)


# =============================================================================
# 5. ``attention``
# =============================================================================
@pytest.mark.django_db
def test_attention_reports_disabled_endpoint_and_clears_after_recovery(ctx, client):
    """Мушкилӣ пайдо мешавад ва пас аз БАРҚАРОРСОЗӢ мераваад."""
    endpoint = _endpoint(
        ctx.company,
        name="Мурда",
        status=WebhookEndpointStatus.DISABLED_BY_FAILURES,
        consecutive_failures=20,
        disabled_at=timezone.now(),
    )

    body = client.get(OVERVIEW_URL).data
    items = [item for item in body["attention"] if item["code"] == "webhook_disabled_by_failures"]
    assert len(items) == 1
    assert items[0]["severity"] == "critical"
    assert items[0]["object_id"] == str(endpoint.pk)
    assert items[0]["object_type"] == "WebhookEndpoint"
    assert items[0]["object_label"] == "Мурда"
    assert items[0]["context"]["consecutive_failures"] == 20

    # Барқарорсозӣ аз роҳи РАСМӢ: ``PATCH`` бо ``status=active``.
    response = client.patch(
        f"/api/v1/integrations/webhooks/{endpoint.pk}/",
        {"status": "active", "expected_version": endpoint.row_version},
        format="json",
    )
    assert response.status_code == 200

    body = client.get(OVERVIEW_URL).data
    assert body["attention"] == []
    assert body["webhooks"] == {
        "total": 1,
        "active": 1,
        "paused": 0,
        "disabled_by_failures": 0,
    }


@pytest.mark.django_db
def test_attention_reports_expiring_key_and_exhausted_delivery(ctx, client):
    """Ҳар се навъи мушкилӣ коди ҶУДО ва объекти мушаххас доранд."""
    key, _raw = key_services.create_api_key(
        ctx.company,
        ctx.membership,
        name="Наздики анҷом",
        scopes=[ApiScope.PROJECTS_READ],
        expires_at=timezone.now() + dt.timedelta(days=3),
    )
    endpoint = _endpoint(ctx.company)
    delivery = _delivery(ctx.company, endpoint, status=WebhookDeliveryStatus.EXHAUSTED)

    items = {item["code"]: item for item in client.get(OVERVIEW_URL).data["attention"]}
    assert set(items) == {"api_key_expiring_soon", "delivery_exhausted"}
    assert items["api_key_expiring_soon"]["object_id"] == str(key.pk)
    assert items["api_key_expiring_soon"]["severity"] == "warning"
    assert items["api_key_expiring_soon"]["context"]["days_left"] <= 3
    assert items["delivery_exhausted"]["object_id"] == str(delivery.pk)


@pytest.mark.django_db
def test_attention_never_leaks_a_secret_or_a_url(ctx, client):
    """Ҷавоб ҳеҷ префикс, ҳеҷ сирр ва ҳеҷ URL надорад — ниг. ``views_overview``."""
    key, raw = key_services.create_api_key(
        ctx.company,
        ctx.membership,
        name="Наздики анҷом",
        scopes=[ApiScope.PROJECTS_READ],
        expires_at=timezone.now() + dt.timedelta(days=3),
    )
    endpoint = _endpoint(ctx.company, status=WebhookEndpointStatus.DISABLED_BY_FAILURES)

    dumped = str(client.get(OVERVIEW_URL).data)
    assert raw not in dumped
    assert key.prefix not in dumped
    assert endpoint.url not in dumped
    assert endpoint.secret_encrypted not in dumped


# =============================================================================
# 6. Каталоги provider
# =============================================================================
@pytest.mark.django_db
def test_provider_catalog_has_exactly_two_real_providers(client):
    response = client.get(PROVIDERS_URL)
    assert response.status_code == 200
    codes = [item["code"] for item in response.data]
    assert codes == ["generic_webhook", "rest_api_key"]
    assert len(response.data) == len(PROVIDER_REGISTRY) == 2


@pytest.mark.django_db
def test_no_third_party_provider_is_advertised(client):
    """Дар Phase 12 ҳеҷ 1С, Telegram, SMS ва ғайра пайваст намешавад.

    Нишон додани онҳо ҳамчун «дастрас» дурӯғи ҳуҷҷат мебуд — ниг. docstring-и
    ``providers``.
    """
    dumped = str(client.get(PROVIDERS_URL).data).lower()
    for hint in FORBIDDEN_PROVIDER_HINTS:
        assert hint not in dumped, f"provider-и тарафи сеюм дар каталог: {hint}"


def test_no_demo_provider_in_registry():
    """Каталог provider-и НАМОИШӢ надорад — ҳар ду адаптери ВОҚЕӢ доранд."""
    assert [definition.is_demo for definition in PROVIDER_REGISTRY.values()] == [False, False]
    kinds = {definition.kind for definition in PROVIDER_REGISTRY.values()}
    assert kinds == {ProviderKind.OUTBOUND_WEBHOOK, ProviderKind.INBOUND_API_KEY}


# =============================================================================
# 7. Пайвандҳо: 422 / 409 / қулфи версия
# =============================================================================
@pytest.mark.django_db
def test_unknown_provider_code_is_422(client):
    response = client.post(
        CONNECTIONS_URL,
        {"provider_code": "1c_enterprise"},
        format="json",
        HTTP_IDEMPOTENCY_KEY=str(uuid.uuid4()),
    )
    assert response.status_code == 422
    error = response.data["error"]
    assert error["code"] == ErrorCode.BUSINESS_RULE_VIOLATION
    assert error["details"]["reason"] == "unknown_provider"
    assert error["details"]["known"] == ["generic_webhook", "rest_api_key"]
    assert not CompanyIntegration.objects.exists()


@pytest.mark.django_db
def test_duplicate_provider_is_409(ctx, client):
    first = client.post(
        CONNECTIONS_URL,
        {"provider_code": "generic_webhook"},
        format="json",
        HTTP_IDEMPOTENCY_KEY=str(uuid.uuid4()),
    )
    assert first.status_code == 201
    assert first.data["requested_status"] == CompanyIntegrationStatus.CONNECTED
    assert first.data["is_demo"] is False

    second = client.post(
        CONNECTIONS_URL,
        {"provider_code": "generic_webhook"},
        format="json",
        HTTP_IDEMPOTENCY_KEY=str(uuid.uuid4()),
    )
    assert second.status_code == 409
    assert second.data["error"]["code"] == ErrorCode.CONFLICT
    assert second.data["error"]["details"]["reason"] == "duplicate"
    assert CompanyIntegration.objects.for_company(ctx.company).count() == 1


@pytest.mark.django_db
def test_patch_with_a_stale_version_is_409(ctx, client):
    connection_row = services.create_connection(ctx.company, provider_code="rest_api_key")
    stale = connection_row.row_version

    ok = client.patch(
        f"{CONNECTIONS_URL}{connection_row.pk}/",
        {"settings": {"channel": "erp"}, "expected_version": stale},
        format="json",
    )
    assert ok.status_code == 200
    assert ok.data["row_version"] == stale + 1

    conflict = client.patch(
        f"{CONNECTIONS_URL}{connection_row.pk}/",
        {"settings": {"channel": "boom"}, "expected_version": stale},
        format="json",
    )
    assert conflict.status_code == 409
    assert conflict.data["error"]["code"] == ErrorCode.STALE_VERSION


@pytest.mark.django_db
def test_patch_without_expected_version_is_rejected(ctx, client):
    connection_row = services.create_connection(ctx.company, provider_code="rest_api_key")
    response = client.patch(
        f"{CONNECTIONS_URL}{connection_row.pk}/", {"settings": {}}, format="json"
    )
    assert response.status_code == 400
    assert response.data["error"]["code"] == ErrorCode.EXPECTED_VERSION_REQUIRED


@pytest.mark.django_db
def test_settings_cannot_carry_a_secret(ctx, client):
    """Калиди ба сирр монанд РАД мешавад, на ниқоб — ниг. ``validate_settings``."""
    response = client.post(
        CONNECTIONS_URL,
        {"provider_code": "rest_api_key", "settings": {"api_token": "bh_live_xxx"}},
        format="json",
        HTTP_IDEMPOTENCY_KEY=str(uuid.uuid4()),
    )
    assert response.status_code == 422
    assert response.data["error"]["details"]["reason"] == "secret_like_key"
    assert response.data["error"]["details"]["keys"] == ["api_token"]
    assert not CompanyIntegration.objects.exists()


@pytest.mark.django_db
def test_error_status_cannot_be_set_by_hand(ctx, client):
    """``error`` хулосаи СИСТЕМА аст — одам онро гузошта наметавонад."""
    connection_row = services.create_connection(ctx.company, provider_code="rest_api_key")
    response = client.patch(
        f"{CONNECTIONS_URL}{connection_row.pk}/",
        {"status": "error", "expected_version": connection_row.row_version},
        format="json",
    )
    assert response.status_code == 422
    assert response.data["error"]["details"]["allowed"] == ["connected", "disconnected"]


@pytest.mark.django_db
def test_delete_is_soft_and_frees_the_provider_code(ctx, client):
    connection_row = services.create_connection(ctx.company, provider_code="generic_webhook")
    assert client.delete(f"{CONNECTIONS_URL}{connection_row.pk}/").status_code == 204
    connection_row.refresh_from_db()
    assert connection_row.deleted_at is not None

    # Маҳдудияти ягонагӣ ``deleted_at IS NULL`` дорад — бозсабт мумкин аст.
    again = client.post(
        CONNECTIONS_URL,
        {"provider_code": "generic_webhook"},
        format="json",
        HTTP_IDEMPOTENCY_KEY=str(uuid.uuid4()),
    )
    assert again.status_code == 201


@pytest.mark.django_db
def test_delete_does_not_touch_keys_or_endpoints(ctx, client):
    """Ҳазфи пайванд канали ВОҚЕИРО намекушад — ниг. ``delete_connection``."""
    endpoint = _endpoint(ctx.company)
    key, _raw = key_services.create_api_key(
        ctx.company, ctx.membership, name="Зинда", scopes=[ApiScope.PROJECTS_READ]
    )
    for code in ("generic_webhook", "rest_api_key"):
        row = services.create_connection(ctx.company, provider_code=code)
        assert client.delete(f"{CONNECTIONS_URL}{row.pk}/").status_code == 204

    endpoint.refresh_from_db()
    key.refresh_from_db()
    assert endpoint.status == WebhookEndpointStatus.ACTIVE
    assert key.status == ApiKeyStatus.ACTIVE


# =============================================================================
# 8. Ҳолати ВОҚЕИИ пайваст
# =============================================================================
@pytest.mark.django_db
def test_connection_is_connected_only_while_the_backing_object_lives(ctx, client):
    """Endpoint паузашуд → пайваст дигар ``connected`` нест."""
    endpoint = _endpoint(ctx.company)
    row = services.create_connection(ctx.company, provider_code="generic_webhook")

    response = client.get(f"{CONNECTIONS_URL}{row.pk}/")
    assert response.status_code == 200
    assert response.data["status"] == CompanyIntegrationStatus.CONNECTED
    assert response.data["status_reason"] == ""
    assert response.data["requested_status"] == CompanyIntegrationStatus.CONNECTED

    endpoint.status = WebhookEndpointStatus.PAUSED
    endpoint.save(update_fields=["status", "updated_at"])

    response = client.get(f"{CONNECTIONS_URL}{row.pk}/")
    assert response.data["status"] == CompanyIntegrationStatus.ERROR
    assert response.data["status_reason"] == "no_active_backing"
    # НИЯТ тағйир наёфт — сатри база ҳамоно ``connected`` аст.
    assert response.data["requested_status"] == CompanyIntegrationStatus.CONNECTED
    row.refresh_from_db()
    assert row.status == CompanyIntegrationStatus.CONNECTED


@pytest.mark.django_db
def test_api_key_connection_follows_the_key_lifecycle(ctx, client):
    """Ҳамон қоида барои ``rest_api_key``: калид бекор шуд → пайваст мурд."""
    key, _raw = key_services.create_api_key(
        ctx.company, ctx.membership, name="Зинда", scopes=[ApiScope.PROJECTS_READ]
    )
    row = services.create_connection(ctx.company, provider_code="rest_api_key")
    assert client.get(f"{CONNECTIONS_URL}{row.pk}/").data["status"] == "connected"

    key_services.revoke_api_key(key)
    body = client.get(f"{CONNECTIONS_URL}{row.pk}/").data
    assert body["status"] == CompanyIntegrationStatus.ERROR
    assert body["status_reason"] == "no_active_backing"


@pytest.mark.django_db
def test_expired_key_does_not_keep_the_connection_alive(ctx, client):
    """Мӯҳлатгузашта = мурда, ҳатто агар ``status`` ҳанӯз ``active`` бошад.

    Ҳеҷ задачаи даврӣ калидро ба ``expired`` намегардонад (ниг.
    ``ApiKey.is_usable``), бинобар ин ҳисоб бо ВАҚТ меравад.
    """
    key, _raw = key_services.create_api_key(
        ctx.company, ctx.membership, name="Мӯҳлатнок", scopes=[ApiScope.PROJECTS_READ]
    )
    ApiKey.objects.filter(pk=key.pk).update(expires_at=timezone.now() - dt.timedelta(minutes=1))
    row = services.create_connection(ctx.company, provider_code="rest_api_key")

    body = client.get(f"{CONNECTIONS_URL}{row.pk}/").data
    assert body["status"] == CompanyIntegrationStatus.ERROR
    assert body["status_reason"] == "no_active_backing"


@pytest.mark.django_db
def test_disconnected_connection_stays_disconnected(ctx, client):
    """Ҳолати дастии ``disconnected`` бо мавҷудияти endpoint ҳам барнамегардад."""
    _endpoint(ctx.company)
    row = services.create_connection(ctx.company, provider_code="generic_webhook")
    response = client.patch(
        f"{CONNECTIONS_URL}{row.pk}/",
        {"status": "disconnected", "expected_version": row.row_version},
        format="json",
    )
    assert response.status_code == 200
    assert response.data["status"] == CompanyIntegrationStatus.DISCONNECTED
    assert response.data["status_reason"] == ""


@pytest.mark.django_db
def test_connection_list_budget_is_flat(ctx, client):
    """Рӯйхати пайвандҳо ``N+1`` надорад — ``backing_state`` ЯК бор мехонад."""
    _endpoint(ctx.company)
    services.create_connection(ctx.company, provider_code="generic_webhook")
    client.get(CONNECTIONS_URL)

    with CaptureQueriesContext(connection) as one:
        assert client.get(CONNECTIONS_URL).status_code == 200

    services.create_connection(ctx.company, provider_code="rest_api_key")
    with CaptureQueriesContext(connection) as two:
        assert client.get(CONNECTIONS_URL).status_code == 200

    assert len(two) == len(one)
