"""Phase 12 W1-B (идома) — пинкунии суроға ҳангоми ТАҲВИЛ (SSRF TOCTOU).

*** ЧАРО ФАЙЛИ ҶУДО АЗ ``test_integrations_ssrf`` ***

Он файл ЯГОНА саволро месанҷад: оё ``validate_webhook_url`` ҳадафи бадро рад
мекунад. Ин ҷо саволи ДИГАР аст ва вай як қабат поёнтар меистад: оё дархости
ВОҚЕӢ маҳз ба ҳамон суроғае меравад, ки тасдиқ шуда буд. Тасдиқи бенуқсон бе
пинкунӣ бемаъно аст — ҳамлакунанда байни ду лаҳза DNS-ро иваз мекунад.

*** МОДЕЛИ ҲАМЛА, КИ ИН ҶО ТАҚЛИД МЕШАВАД (DNS rebinding) ***

Домени ҳамлакунанда TTL=0 дорад ва навбат ба навбат ҷавоби гуногун медиҳад:

1. даъвати ЯКУМ (тасдиқи мо) → ``93.184.216.34``, IP-и комилан оммавӣ →
   дарвоза мегузаронад;
2. даъвати ДУЮМ (``httpx`` худаш хостро аз нав ҳал мекунад) →
   ``169.254.169.254``, metadata-и cloud.

Азбаски ``response_snippet`` ба UI бармегардад, ин канали ХОНИШ мебуд —
эътимодномаи IAM-и худи сервер ба экрани мизоҷ мерасид.

ҲЕҶ дархости шабакавии ВОҚЕӢ ин ҷо нест: ``socket.getaddrinfo`` mock мешавад
ва ``httpx.Client`` бо дубли сабткунанда иваз мешавад — тест маҳз он чизеро
месанҷад, ки ба қабати транспорт ДОДА мешуд.
"""

from __future__ import annotations

import socket

import httpx
import pytest
from django.test import override_settings

from apps.common import exceptions as err
from apps.integrations import http_client
from apps.integrations.ssrf import validate_webhook_url

pytestmark = pytest.mark.django_db(transaction=False)


# =============================================================================
# Ёридиҳандаҳо
# =============================================================================
def _addrinfo_sequence(monkeypatch, *addresses: str) -> dict:
    """``getaddrinfo``, ки барои ҳар даъват суроғаи НАВБАТӢ медиҳад.

    Суроғаи охирин барои ҳамаи даъватҳои минбаъда такрор мешавад — ҳамон
    рафтори домени TTL=0-и ҳамлакунанда.
    """
    state = {"calls": 0, "hosts": []}

    def _fake(host, port, *args, **kwargs):
        index = min(state["calls"], len(addresses) - 1)
        state["calls"] += 1
        state["hosts"].append(str(host))
        address = addresses[index]
        family = socket.AF_INET6 if ":" in address else socket.AF_INET
        sockaddr = (address, port, 0, 0) if family == socket.AF_INET6 else (address, port)
        return [(family, socket.SOCK_STREAM, socket.IPPROTO_TCP, "", sockaddr)]

    monkeypatch.setattr(socket, "getaddrinfo", _fake)
    return state


class _FakeResponse:
    """Ҷавоби ҳадди ақал — ``post_webhook`` танҳо ҳамин чор чизро мехонад."""

    status_code = 200
    text = "ok"
    headers: dict[str, str] = {}


def _capture_client(monkeypatch) -> dict:
    """``httpx.Client``-ро бо дубл иваз мекунад ва даъвати ``post``-ро мегирад."""
    captured: dict = {}

    class _FakeClient:
        def __init__(self, **kwargs):
            captured["client_kwargs"] = kwargs

        def __enter__(self):
            return self

        def __exit__(self, *exc):
            return False

        def post(self, url, **kwargs):
            captured["url"] = str(url)
            captured["kwargs"] = kwargs
            return _FakeResponse()

    monkeypatch.setattr(httpx, "Client", _FakeClient)
    return captured


# =============================================================================
# 1. Пинкунӣ — ядрои ин файл
# =============================================================================
@override_settings(DEBUG=False, WEBHOOK_ALLOW_LOCAL=False)
def test_delivery_connects_to_the_validated_address_not_the_hostname(monkeypatch):
    """Дархост ба IP-и ТАСДИҚШУДА меравад, на ба ном.

    Ин тести марказии TOCTOU аст: агар ``httpx`` хостро аз нав ҳал кунад,
    даъвати дуюми DNS ``169.254.169.254``-ро медиҳад ва мо ба metadata-и
    cloud мезанем.
    """
    _addrinfo_sequence(monkeypatch, "93.184.216.34", "169.254.169.254")
    captured = _capture_client(monkeypatch)

    response = http_client.post_webhook(
        "https://hook.example.com/inbound",
        body=b"{}",
        headers={"X-BuildHub-Signature": "v1=abc"},
    )

    assert response.ok, response.error
    # Хости URL-и додашуда бояд маҳз суроғаи тасдиқшуда бошад.
    assert httpx.URL(captured["url"]).host == "93.184.216.34"
    # Роҳ ва схема нигоҳ дошта мешаванд — пинкунӣ ҳадафро иваз намекунад.
    assert httpx.URL(captured["url"]).path == "/inbound"
    assert httpx.URL(captured["url"]).scheme == "https"


@override_settings(DEBUG=False, WEBHOOK_ALLOW_LOCAL=False)
def test_pinned_request_keeps_host_header_and_sni(monkeypatch):
    """Пинкунӣ набояд ни virtual hosting ва ни тасдиқи TLS-ро вайрон кунад.

    Бе сарлавҳаи ``Host`` сервери мизоҷ дархостро ба сайти нодуруст мебарад;
    бе ``sni_hostname`` даст додани TLS ба IP меравад ва сертификат рад
    мешавад — яъне пинкунӣ ҳамаи webhook-ҳои ҳақиқиро мешикаст.
    """
    _addrinfo_sequence(monkeypatch, "93.184.216.34")
    captured = _capture_client(monkeypatch)

    http_client.post_webhook(
        "https://hook.example.com/inbound",
        body=b"{}",
        headers={"X-BuildHub-Signature": "v1=abc"},
    )

    headers = captured["kwargs"]["headers"]
    assert headers["Host"] == "hook.example.com"
    # Сарлавҳаҳои даъваткунанда гум намешаванд.
    assert headers["X-BuildHub-Signature"] == "v1=abc"
    assert captured["kwargs"]["extensions"]["sni_hostname"] == "hook.example.com"


@override_settings(DEBUG=False, WEBHOOK_ALLOW_LOCAL=False)
def test_dns_is_resolved_exactly_once_per_delivery(monkeypatch):
    """Як таҳвил — як ҳалли DNS. Ҳалли дуюм маҳз тирезаи ҳамла аст."""
    state = _addrinfo_sequence(monkeypatch, "93.184.216.34", "169.254.169.254")
    _capture_client(monkeypatch)

    http_client.post_webhook("https://hook.example.com/inbound", body=b"{}", headers={})

    assert state["calls"] == 1, f"DNS {state['calls']} бор ҳал шуд: {state['hosts']}"


@override_settings(DEBUG=False, WEBHOOK_ALLOW_LOCAL=False)
def test_ipv6_target_is_pinned_with_brackets(monkeypatch):
    """IP-и IPv6 дар URL қавс мехоҳад — вагарна ``httpx`` онро парс намекунад."""
    _addrinfo_sequence(monkeypatch, "2606:2800:220:1:248:1893:25c8:1946")
    captured = _capture_client(monkeypatch)

    http_client.post_webhook("https://hook.example.com/inbound", body=b"{}", headers={})

    assert httpx.URL(captured["url"]).host == "2606:2800:220:1:248:1893:25c8:1946"
    assert captured["kwargs"]["headers"]["Host"] == "hook.example.com"


@override_settings(DEBUG=False, WEBHOOK_ALLOW_LOCAL=False)
def test_non_default_port_survives_pinning(monkeypatch):
    """Порт дар ҳарду ҷо мемонад: дар URL-и пиншуда ва дар сарлавҳаи ``Host``."""
    _addrinfo_sequence(monkeypatch, "93.184.216.34")
    captured = _capture_client(monkeypatch)

    # ``ALLOWED_PORT`` ягона порти иҷозатдодашуда аст — вай ошкоро навишта
    # мешавад, то тест ҳолати «порт дар URL ҳаст» -ро бигирад.
    http_client.post_webhook("https://hook.example.com:443/inbound", body=b"{}", headers={})

    assert httpx.URL(captured["url"]).host == "93.184.216.34"
    assert captured["kwargs"]["headers"]["Host"] == "hook.example.com"


# =============================================================================
# 2. Дарвоза ҳанӯз пеш аз ҳар дархост меистад
# =============================================================================
@override_settings(DEBUG=False, WEBHOOK_ALLOW_LOCAL=False)
def test_rebinding_to_a_private_address_is_still_refused_at_validation(monkeypatch):
    """Агар даъвати ЯКУМ хусусӣ бошад — ҳеҷ дархост умуман намешавад."""
    _addrinfo_sequence(monkeypatch, "169.254.169.254")
    captured = _capture_client(monkeypatch)

    with pytest.raises(err.WebhookUrlForbidden):
        http_client.post_webhook("https://hook.example.com/inbound", body=b"{}", headers={})

    assert "url" not in captured, "дархост бо вуҷуди рад шудани ҳадаф фиристода шуд"


@override_settings(DEBUG=False, WEBHOOK_ALLOW_LOCAL=False)
def test_validated_target_exposes_the_addresses_it_checked(monkeypatch):
    """``addresses`` бояд ҲАМАИ суроғаҳои санҷидашударо дошта бошад."""
    _addrinfo_sequence(monkeypatch, "93.184.216.34")

    target = validate_webhook_url("https://hook.example.com/inbound")

    assert target.addresses == ("93.184.216.34",)
    assert target.host == "hook.example.com"


# =============================================================================
# 3. Реҷаи МАҲАЛЛӢ
# =============================================================================
@override_settings(DEBUG=True, WEBHOOK_ALLOW_LOCAL=True)
def test_local_mode_does_not_pin(monkeypatch):
    """Бо парчами маҳаллӣ дарвоза умуман хомӯш аст — пинкунӣ ҳам хомӯш мемонад.

    Сабаб амалист: ``localhost`` ҳам ба ``::1`` ва ҳам ба ``127.0.0.1`` ҳал
    мешавад ва пинкунӣ ба якуми онҳо стеки маҳаллиро дар мошини разработчик
    мешикаст. Дар ин реҷа ҳеҷ чиз ҳимоя намешавад — ин ошкоро аст.
    """
    _addrinfo_sequence(monkeypatch, "127.0.0.1")
    captured = _capture_client(monkeypatch)

    http_client.post_webhook("http://localhost:8000/hook", body=b"{}", headers={})

    assert httpx.URL(captured["url"]).host == "localhost"
    assert "sni_hostname" not in (captured["kwargs"].get("extensions") or {})
