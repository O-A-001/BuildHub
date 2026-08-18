"""Phase 12 W2-E — фармони ``seed_integrations``.

Сид маълумоти НАМОИШӢ дар базаи ҲАҚИҚӢ менависад, бинобар ин чор кафолати он
худи қиматашро муайян мекунад:

* иҷрои такрорӣ ҳеҷ чиз илова намекунад (идемпотентӣ);
* пас аз сид ``overview`` рақами ВОҚЕӢ медиҳад ва диаграмма 7 сутун дорад;
* дар база ҳеҷ сирри ХОМ нест — танҳо ``sha256`` ва Fernet;
* дар маълумоти сид ҳеҷ ``localhost``/хости маҳаллӣ нест.

DNS mock карда мешавад: ``seed_integrations`` дарвозаи ВОҚЕИИ SSRF-ро даъват
мекунад ва тест набояд аз шабакаи CI вобаста бошад.
"""

from __future__ import annotations

import io
import socket
from types import SimpleNamespace

import pytest
from django.core.cache import cache
from django.core.management import call_command
from django.core.management.base import CommandError

from apps.integrations.management.commands import seed_integrations as seed
from apps.integrations.models import (
    ApiKey,
    ApiKeyStatus,
    CompanyIntegration,
    WebhookDelivery,
    WebhookDeliveryStatus,
    WebhookEndpoint,
    WebhookEndpointStatus,
)
from apps.subscriptions.models import Subscription

OVERVIEW_URL = "/api/v1/integrations/overview/"

#: Ҳар сатре, ки хости МАҲАЛЛӢ маъно дорад. Тест айнан ҳамин рӯйхатро дар
#: ҳамаи URL-ҳои базавӣ меҷӯяд.
LOCAL_HINTS = ("localhost", "127.0.0.1", "0.0.0.0", "::1", "host.docker.internal", ".local")


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.fixture(autouse=True)
def _public_dns(monkeypatch):
    """``example.com`` ҳамеша ба IP-и ОММАВӢ ҳал мешавад.

    Бе ин фармон дар CI-и офлайн ба шохаи ``dns_failed`` меафтод ва тест
    дигар дарвозаи ВОҚЕИИ SSRF-ро намесанҷид.
    """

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
        return [
            (socket.AF_INET, socket.SOCK_STREAM, socket.IPPROTO_TCP, "", ("93.184.216.34", port))
        ]

    monkeypatch.setattr(socket, "getaddrinfo", _fake)


@pytest.fixture
def demo(make_company):
    """Ширкат бо slug-и ``demo`` — маҳз онро фармон бе аргумент меҷӯяд."""
    company, owner, membership = make_company(name="Demo LLC", slug="demo")
    return SimpleNamespace(company=company, owner=owner, membership=membership)


def _run(**options) -> str:
    out = io.StringIO()
    call_command("seed_integrations", demo=True, stdout=out, stderr=out, **options)
    return out.getvalue()


def _counts(company) -> dict[str, int]:
    return {
        "keys": ApiKey.all_objects.filter(company=company).count(),
        "endpoints": WebhookEndpoint.all_objects.filter(company=company).count(),
        "deliveries": WebhookDelivery.all_objects.filter(company=company).count(),
        "connections": CompanyIntegration.all_objects.filter(company=company).count(),
    }


# =============================================================================
# 9. Идемпотентӣ
# =============================================================================
@pytest.mark.django_db
def test_inactive_subscription_stops_the_seed_with_a_clear_message(demo):
    """Обунаи гузашта → паёми фаҳмо, на ``FeatureNotAvailable``-и хом.

    Ин ҳолати ВОҚЕИИ базаи dev буд: ширкати ``demo`` trial-и кӯҳна дорад
    (Phase 11 онро қасдан чунин гузошт). Фармон override-и ``api_access``-ро
    менавишт ва баъд дар ``create_api_key`` бо traceback меафтод, зеро
    ``has_feature`` пеш аз ҳама ``is_active``-ро месанҷад.

    Кафолати дуюм низ санҷида мешавад: сид обунаро ЗИНДА НАМЕКУНАД. Ҳолати
    биллинги маълумоти намоишӣ қасдан танзим шудааст ва сиди интегратсия ҳақ
    надорад онро хомӯшона иваз кунад.
    """
    subscription = Subscription.objects.get(company=demo.company)
    subscription.status = Subscription.Status.EXPIRED
    subscription.save(update_fields=["status", "updated_at"])

    with pytest.raises(CommandError) as excinfo:
        _run()

    message = str(excinfo.value)
    assert "api_access" in message
    assert Subscription.Status.EXPIRED in message
    assert "--company-slug" in message

    subscription.refresh_from_db()
    assert subscription.status == Subscription.Status.EXPIRED
    assert _counts(demo.company) == {"keys": 0, "endpoints": 0, "deliveries": 0, "connections": 0}


@pytest.mark.django_db
def test_auto_choice_skips_a_company_whose_subscription_is_inactive(make_company):
    """Интихоби худкор ширкати обунаи фаъолдорро тарҷеҳ медиҳад.

    Дар базаи dev ҳарду номзад мавҷуданд: ``demo`` (trial-и гузашта) ва
    ``saas-demo-a`` (обунаи фаъол). Бе ин қоида фармон ҳамеша аввалиро
    мегирифт ва ҳеҷ гоҳ кор намекард.
    """
    stale, _owner, _m = make_company(name="Demo LLC", slug="demo")
    healthy, _owner_b, _m_b = make_company(name="SaaS Demo A", slug="saas-demo-a")

    subscription = Subscription.objects.get(company=stale)
    subscription.status = Subscription.Status.EXPIRED
    subscription.save(update_fields=["status", "updated_at"])

    _run()

    assert _counts(healthy)["keys"] > 0
    assert _counts(stale)["keys"] == 0


@pytest.mark.django_db
def test_seed_is_idempotent(demo):
    """Иҷрои дуюм ҲЕҶ сатри нав наменависад."""
    _run()
    first = _counts(demo.company)
    assert first == {"keys": 3, "endpoints": 3, "deliveries": 43, "connections": 2}

    output = _run()
    assert _counts(demo.company) == first
    assert "аллакай" in output


@pytest.mark.django_db
def test_reset_rebuilds_the_same_dataset(demo):
    """``--reset`` ҳамон маҷмӯаро аз нав месозад — на бештар, на камтар."""
    _run()
    before = _counts(demo.company)
    _run(reset=True)
    assert _counts(demo.company) == before


@pytest.mark.django_db
def test_reset_never_touches_real_rows(demo):
    """``--reset`` танҳо сатрҳои МАРКЕРДОРро мебарад."""
    _run()
    real = WebhookEndpoint.objects.create(
        company=demo.company,
        name="Канали ВОҚЕИИ мизоҷ",
        url="https://example.com/hooks/real",
        secret_encrypted="x",
        events=[],
    )
    _run(reset=True)
    real.refresh_from_db()
    assert real.deleted_at is None
    assert WebhookEndpoint.objects.filter(name__startswith=seed.DEMO_PREFIX).count() == 3


@pytest.mark.django_db
def test_seed_without_demo_flag_writes_nothing(demo):
    out = io.StringIO()
    call_command("seed_integrations", stdout=out)
    assert _counts(demo.company) == {
        "keys": 0,
        "endpoints": 0,
        "deliveries": 0,
        "connections": 0,
    }


@pytest.mark.django_db
def test_seed_never_creates_a_company(db):
    """Ширкати намоишӣ набошад — хатои ОШКОР, на tenant-и нав."""
    from django.core.management.base import CommandError

    with pytest.raises(CommandError, match="Ширкати намоишӣ ёфт нашуд"):
        _run()


# =============================================================================
# 10. Сид ба ``overview`` маълумоти ВОҚЕӢ медиҳад
# =============================================================================
@pytest.mark.django_db
def test_overview_after_seed_is_not_empty(demo, auth_client):
    _run()
    response = auth_client(demo.owner, demo.company).get(OVERVIEW_URL)
    assert response.status_code == 200
    body = response.data

    assert body["api_keys"] == {"total": 3, "active": 2, "revoked": 1, "expiring_soon": 1}
    assert body["webhooks"] == {
        "total": 3,
        "active": 1,
        "paused": 1,
        "disabled_by_failures": 1,
    }
    assert body["deliveries_24h"]["total"] > 0
    assert body["deliveries_24h"]["succeeded"] > 0
    assert body["last_delivery_at"] is not None
    assert body["last_failure_at"] is not None

    series = body["deliveries_7d"]
    assert len(series) == 7
    # Ҳар рӯзи ҳафта маълумот дорад — маҳз ҳамин ҳадафи ``DELIVERY_PLAN`` аст.
    assert all(point["succeeded"] > 0 for point in series)
    assert sum(point["failed"] for point in series) > 0

    codes = {item["code"] for item in body["attention"]}
    assert codes == {
        "webhook_disabled_by_failures",
        "api_key_expiring_soon",
        "delivery_exhausted",
    }


@pytest.mark.django_db
def test_seed_marks_every_connection_as_demo(demo):
    _run()
    connections = CompanyIntegration.objects.for_company(demo.company)
    assert connections.count() == 2
    assert {row.provider_code for row in connections} == {"generic_webhook", "rest_api_key"}
    assert all(row.is_demo for row in connections)


@pytest.mark.django_db
def test_seed_creates_the_three_documented_states(demo):
    _run()
    statuses = set(
        WebhookEndpoint.objects.for_company(demo.company).values_list("status", flat=True)
    )
    assert statuses == {
        WebhookEndpointStatus.ACTIVE,
        WebhookEndpointStatus.PAUSED,
        WebhookEndpointStatus.DISABLED_BY_FAILURES,
    }
    key_statuses = list(ApiKey.objects.for_company(demo.company).values_list("status", flat=True))
    assert key_statuses.count(ApiKeyStatus.ACTIVE) == 2
    assert key_statuses.count(ApiKeyStatus.REVOKED) == 1


@pytest.mark.django_db
def test_seed_never_queues_a_real_delivery(demo):
    """Ҳар сатр ҳолати НИҲОИИ тайёр дорад ва ба навбат намеафтад.

    ``sweep_webhook_retries`` маҳз ``pending`` + ``next_attempt_at <= now``-ро
    мегирад. Ҳеҷ сатри сид ин ду шартро якҷоя надорад — вагарна сервери
    production ба ``example.com`` дархости воқеӣ мефиристод.
    """
    _run()
    pending = WebhookDelivery.objects.for_company(demo.company).filter(
        status=WebhookDeliveryStatus.PENDING
    )
    assert pending.exists()
    assert not pending.exclude(next_attempt_at=None).exists()
    # ``pending`` ба endpoint-и ПАУЗАШУДА баста аст — қулфи дуюм.
    assert set(pending.values_list("endpoint__status", flat=True)) == {WebhookEndpointStatus.PAUSED}


# =============================================================================
# 11. Ҳеҷ сирри хом дар база
# =============================================================================
@pytest.mark.django_db
def test_no_raw_secret_lands_in_the_database(demo):
    """Калид → ``sha256``; сирри webhook → Fernet. Ҳеҷ сатри хом.

    Сатри хом дар ин файл умуман вуҷуд надорад (сирр ҳангоми ИҶРО сохта
    мешавад), бинобар ин тест хосиятҳои САХТИ шакли онро месанҷад: дарозии
    hash, набудани тамғаҳои ``bh_live_``/``bh_test_``/``whsec_`` дар база ва
    баргаштани сирри webhook аз рамз.
    """
    _run()
    for key in ApiKey.objects.for_company(demo.company):
        assert len(key.secret_hash) == 64
        assert all(char in "0123456789abcdef" for char in key.secret_hash)
        assert "bh_live_" not in key.secret_hash
        assert "bh_test_" not in key.secret_hash

    from apps.integrations import services_webhook

    for endpoint in WebhookEndpoint.objects.for_company(demo.company):
        assert not endpoint.secret_encrypted.startswith("whsec_")
        # Рамз бояд ВОҚЕАН кушода шавад — вагарна тест метавонист бо сатри
        # тасодуфии дилхоҳ гузарад.
        opened = services_webhook.decrypt_secret(endpoint.secret_encrypted)
        assert opened.startswith("whsec_")
        assert opened not in endpoint.secret_encrypted
        assert endpoint.secret_prefix == opened[6:10]


@pytest.mark.django_db
def test_raw_keys_are_printed_only_on_demand(demo):
    """Пешфарз сирр чоп НАМЕШАВАД; бо парчам — бо огоҳии ошкор."""
    quiet = _run()
    assert "bh_test_" not in quiet
    assert "bh_live_" not in quiet
    assert "--show-secrets" in quiet

    _run(reset=True, show_secrets=True)
    loud = _run(reset=True, show_secrets=True)
    assert "ДИҚҚАТ" in loud
    assert "dev" in loud
    assert ("bh_test_" in loud) or ("bh_live_" in loud)


@pytest.mark.django_db
def test_seed_module_contains_no_hardcoded_secret():
    """Дар ХУДИ файли сид ҳеҷ эътимодномаи омода нест."""
    import inspect

    source = inspect.getsource(seed)
    for label in ("bh_live_", "whsec_"):
        assert label not in source, f"сирри омода дар seed: {label}"


# =============================================================================
# 12. Ҳеҷ ``localhost``
# =============================================================================
@pytest.mark.django_db
def test_no_local_url_in_the_seeded_data(demo):
    _run()
    urls = list(
        WebhookEndpoint.all_objects.filter(company=demo.company).values_list("url", flat=True)
    )
    assert len(urls) == 3
    for url in urls:
        assert url.startswith("https://")
        lowered = url.lower()
        for hint in LOCAL_HINTS:
            assert hint not in lowered, f"URL-и маҳаллӣ дар сид: {url}"


def test_seed_urls_are_declared_public():
    """Ҷадвали ``WEBHOOK_URLS`` худаш низ хости маҳаллӣ надорад."""
    assert set(seed.WEBHOOK_URLS) == {"partner", "analytics", "legacy"}
    for url in seed.WEBHOOK_URLS.values():
        assert url.startswith("https://example.com/")
        assert not any(hint in url.lower() for hint in LOCAL_HINTS)


@pytest.mark.django_db
def test_static_url_check_rejects_a_local_host(demo):
    """Санҷиши статикӣ бе DNS кор мекунад — қулфи ҳатто дар CI-и офлайн."""
    from django.core.management.base import CommandError

    command = seed.Command()
    for bad in (
        "http://example.com/hooks/x",
        "https://localhost/hooks/x",
        "https://example.com:8443/hooks/x",
        "https://buildhub.local/hooks/x",
    ):
        with pytest.raises(CommandError):
            command._static_url_check(bad)
    command._static_url_check("https://example.com/hooks/ok")


# =============================================================================
# Дарвозаи плани ``api_access``
# =============================================================================
@pytest.mark.django_db
def test_seed_enables_api_access_explicitly(demo):
    """Override ошкоро гузошта мешавад ва дар ҷамъбаст эълон меёбад."""
    subscription = Subscription.objects.get(company=demo.company)
    assert subscription.has_feature("api_access") is False

    output = _run()
    subscription.refresh_from_db()
    assert subscription.has_feature("api_access") is True
    assert "api_access" in output
