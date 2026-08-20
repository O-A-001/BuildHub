"""Phase 12 W1-B — дарвозаи SSRF-и суроғаи webhook.

Ин файл ЯГОНА чизро месанҷад: оё ``validate_webhook_url`` метавонад ба
шабакаи дохилӣ роҳ диҳад. Ҳама чиз ҷадвалист, зеро камбудии SSRF маҳз дар
ҳолати «фаромӯшшуда» пайдо мешавад — на дар ҳолати асосӣ.

ҲЕҶ дархости шабакавии ВОҚЕӢ дар ин файл нест: DNS бо mock-и
``socket.getaddrinfo`` ҳал мешавад, то тест дар CI бе шабака ва
детерминистӣ давад.

``DEBUG=False`` дар ``config/settings/test`` аст ва ``WEBHOOK_ALLOW_LOCAL``
пешфарз аз он мегирад — яъне тестҳои поён ҳолати PRODUCTION-ро месанҷанд.
"""

from __future__ import annotations

import socket

import pytest
from django.test import override_settings

from apps.common import exceptions as err
from apps.integrations.ssrf import (
    MAX_URL_LENGTH,
    ForbidReason,
    local_targets_allowed,
    validate_webhook_url,
)

# =============================================================================
# Ёридиҳандаҳо — DNS ҲЕҶ ГОҲ ба шабакаи воқеӣ намеравад
# =============================================================================


def _addrinfo(*addresses: str):
    """``getaddrinfo``-и қалбакӣ, ки маҳз ҳамин суроғаҳоро бармегардонад."""

    def _fake(host, port, *args, **kwargs):
        result = []
        for address in addresses:
            family = socket.AF_INET6 if ":" in address else socket.AF_INET
            sockaddr = (address, port, 0, 0) if family == socket.AF_INET6 else (address, port)
            result.append((family, socket.SOCK_STREAM, socket.IPPROTO_TCP, "", sockaddr))
        return result

    return _fake


@pytest.fixture
def public_dns(monkeypatch):
    """Ҳар хост ба IP-и ОММАВӢ ҳал мешавад — то танҳо қабати URL санҷида шавад."""
    monkeypatch.setattr(socket, "getaddrinfo", _addrinfo("93.184.216.34"))


#: Номҳое, ки resolver-и ВОҚЕӢ ба loopback ҳал мекунад.
_LOCAL_NAMES = {"localhost": "127.0.0.1", "localhost.localdomain": "127.0.0.1"}


@pytest.fixture
def literal_dns(monkeypatch):
    """IP-литерал ҳамон IP-ро медиҳад; ``localhost`` ба loopback ҳал мешавад.

    Ин рафтори resolver-и ВОҚЕИСТ ва маҳз он муҳим аст: ``localhost`` бо
    санҷиши сатрӣ гирифта НАМЕШАВАД — вай бояд аз қабати IP афтад.
    """

    def _fake(host, port, *args, **kwargs):
        cleaned = _LOCAL_NAMES.get(str(host).lower(), str(host).strip("[]"))
        family = socket.AF_INET6 if ":" in cleaned else socket.AF_INET
        sockaddr = (cleaned, port, 0, 0) if family == socket.AF_INET6 else (cleaned, port)
        return [(family, socket.SOCK_STREAM, socket.IPPROTO_TCP, "", sockaddr)]

    monkeypatch.setattr(socket, "getaddrinfo", _fake)


def _reason(url: str) -> str:
    with pytest.raises(err.WebhookUrlForbidden) as exc:
        validate_webhook_url(url)
    assert exc.value.http_status == 422
    return (exc.value.details or {}).get("reason", "")


# =============================================================================
# 1) Ҷадвали ҳадафҳои МАМНӮЪ
# =============================================================================

#: (URL, сабаби интизорӣ). Ҳар сатр як синфи ҳамлаи воқеист.
FORBIDDEN_TARGETS = [
    # --- loopback: Redis/Postgres/админи мо дар ҳамон мошин ---
    ("http://localhost/hook", ForbidReason.SCHEME),
    ("https://localhost/hook", ForbidReason.LOOPBACK),
    ("http://127.0.0.1/hook", ForbidReason.SCHEME),
    ("https://127.0.0.1/hook", ForbidReason.LOOPBACK),
    ("https://[::1]/hook", ForbidReason.LOOPBACK),
    # ``::ffff:127.0.0.1`` — IPv6-и ба IPv4 хариташуда. ``is_loopback``-и он
    # ``False`` аст ва маҳз ҳамин як сатр дарвозаро мегузаронд.
    ("https://[::ffff:127.0.0.1]/hook", ForbidReason.LOOPBACK),
    # --- метадатаи cloud: эътимодномаи IAM-и худи сервер ---
    ("http://169.254.169.254/latest/meta-data/", ForbidReason.SCHEME),
    ("https://169.254.169.254/latest/meta-data/", ForbidReason.LINK_LOCAL),
    ("https://[fe80::1]/hook", ForbidReason.LINK_LOCAL),
    # --- шабакаҳои хусусии RFC1918 ---
    ("https://10.0.0.1/hook", ForbidReason.PRIVATE_IP),
    ("https://192.168.1.1/hook", ForbidReason.PRIVATE_IP),
    ("https://172.16.0.1/hook", ForbidReason.PRIVATE_IP),
    ("https://[fc00::1]/hook", ForbidReason.PRIVATE_IP),
    # --- «худи ин мошин» ---
    ("https://0.0.0.0/hook", ForbidReason.UNSPECIFIED),
    # --- CGNAT / Shared Address Space (RFC 6598) ---
    # ``ipaddress`` инро на ``is_private`` мешуморад ва на ``is_reserved``:
    # то ислоҳ ``https://100.64.0.1/`` дарвозаро ПУРРА мегузашт. Дар шабакаи
    # pod-и Kubernetes ва дар CGNAT-и провайдер маҳз ин диапазон дохилист.
    ("https://100.64.0.1/hook", ForbidReason.SHARED_ADDRESS_SPACE),
    ("https://100.127.255.254/hook", ForbidReason.SHARED_ADDRESS_SPACE),
    # --- схемаҳои умуман бегона ---
    ("file:///etc/passwd", ForbidReason.SCHEME),
    ("gopher://127.0.0.1:6379/_INFO", ForbidReason.SCHEME),
    ("ftp://example.com/hook", ForbidReason.SCHEME),
    ("data:text/plain;base64,aGk=", ForbidReason.SCHEME),
    ("//example.com/hook", ForbidReason.SCHEME),
]


@pytest.mark.security
@pytest.mark.parametrize(("url", "reason"), FORBIDDEN_TARGETS)
def test_forbidden_target_is_rejected(literal_dns, url, reason):
    """Ҳар ҳадафи ҷадвал рад мешавад ва сабаби ДУРУСТ медиҳад.

    Сабаб қисми қарордод аст: бо як ``private_ip``-и умумӣ журнали таҳқиқот
    «метадатаи cloud»-ро аз «шабакаи дафтар» фарқ карда наметавонист.
    """
    assert _reason(url) == reason


@pytest.mark.security
def test_userinfo_is_rejected(public_dns):
    """``https://user:pass@host`` — ду хатар дар як сатр.

    (1) парол ба база/log/audit меафтад; (2) ``https://трастӣ.com@зараровар``
    барои чашми одам «трастӣ.com» менамояд — яъне тасдиқи дастии маъмур
    бемаъно мешавад.
    """
    assert _reason("https://user:pass@example.com/hook") == ForbidReason.USERINFO
    assert _reason("https://user@example.com/hook") == ForbidReason.USERINFO


@pytest.mark.security
def test_non_standard_port_is_rejected(public_dns):
    """Порти дилхоҳ webhook-ро ба сканери портҳои дохилӣ табдил медод."""
    assert _reason("https://example.com:8080/hook") == ForbidReason.PORT
    assert _reason("https://example.com:6379/hook") == ForbidReason.PORT
    # 443-и ОШКОР иҷозат аст — ҳамон порти пешфарз.
    assert validate_webhook_url("https://example.com:443/hook").port == 443


@pytest.mark.security
def test_domain_resolving_to_private_ip_is_rejected(monkeypatch):
    """Домени комилан «оддӣ», ки ба IP-и ХУСУСӢ ҳал мешавад.

    Ин ҳолати аз ҳама зуд-зуд дар ҳамлаҳои воқеист: ``internal.attacker.tld``
    ба ``10.0.0.5`` ишора мекунад ва ҳеҷ санҷиши сатрӣ онро намегирад.
    """
    monkeypatch.setattr(socket, "getaddrinfo", _addrinfo("10.1.2.3"))
    assert _reason("https://hook.example.com/x") == ForbidReason.PRIVATE_IP


@pytest.mark.security
def test_every_resolved_address_is_checked(monkeypatch):
    """Домен бо ДУ сабт: якум оммавӣ, дуюм хусусӣ → рад.

    Санҷиши танҳо суроғаи ЯКУМ ин ҳолатро мегузаронд ва resolver-и худи
    ``httpx`` метавонист дуюмиро интихоб кунад.
    """
    monkeypatch.setattr(socket, "getaddrinfo", _addrinfo("93.184.216.34", "192.168.10.10"))
    assert _reason("https://split.example.com/x") == ForbidReason.PRIVATE_IP


@pytest.mark.security
def test_dns_failure_is_reported_explicitly(monkeypatch):
    """Хости ҳалнашуда 422-и ``dns_failed`` медиҳад, на 500."""

    def _boom(*args, **kwargs):
        raise socket.gaierror("no such host")

    monkeypatch.setattr(socket, "getaddrinfo", _boom)
    assert _reason("https://nope.invalid/x") == ForbidReason.DNS_FAILED


@pytest.mark.security
def test_url_length_and_emptiness(public_dns):
    assert _reason("") == ForbidReason.URL_EMPTY
    assert _reason("   ") == ForbidReason.URL_EMPTY
    long_url = "https://example.com/" + ("a" * MAX_URL_LENGTH)
    assert _reason(long_url) == ForbidReason.URL_TOO_LONG


@pytest.mark.security
def test_missing_host_is_rejected():
    assert _reason("https:///hook") == ForbidReason.HOST_MISSING


# =============================================================================
# 2) Ҳадафҳои ҚОНУНӢ
# =============================================================================
LEGITIMATE_TARGETS = [
    "https://example.com/hooks/buildhub",
    "https://api.partner.tj/v1/webhook?token=abc",
    "https://sub.domain.example.org/",
    "https://example.com:443/hook",
]


@pytest.mark.parametrize("url", LEGITIMATE_TARGETS)
def test_legitimate_target_is_accepted(public_dns, url):
    target = validate_webhook_url(url)
    assert target.scheme == "https"
    assert target.port == 443
    # Суроғаҳо барои қабати ояндаи пинкунӣ нигоҳ дошта мешаванд, вале ба
    # мизоҷ ҲЕҶ ГОҲ бармегарданд (ниг. ``services_webhook.validate_url``).
    assert target.addresses == ("93.184.216.34",)


@pytest.mark.parametrize("address", ["8.8.8.8", "1.1.1.1", "93.184.216.34"])
def test_public_ip_literal_is_accepted(literal_dns, address):
    assert validate_webhook_url(f"https://{address}/hook").host == address


# =============================================================================
# 3) Реҷаи маҳаллӣ — иҷозат ТАНҲО бо парчами ОШКОР
# =============================================================================


@pytest.mark.security
def test_localhost_is_unconditionally_rejected_without_the_flag(literal_dns):
    """``DEBUG=False`` (танзимоти тест) → ҳеҷ ҳадафи маҳаллӣ.

    Ин маҳз ҳолати production аст: ``WEBHOOK_ALLOW_LOCAL`` пешфарзи худро аз
    ``DEBUG`` мегирад ва он ин ҷо ``False`` мебошад.
    """
    assert local_targets_allowed() is False
    for url in ("http://localhost:8000/h", "https://127.0.0.1/h", "https://[::1]/h"):
        with pytest.raises(err.WebhookUrlForbidden):
            validate_webhook_url(url)


@pytest.mark.security
@override_settings(DEBUG=True, WEBHOOK_ALLOW_LOCAL=False)
def test_debug_alone_does_not_open_the_gate(literal_dns):
    """``DEBUG=True`` бе парчам дарвозаро НАМЕКУШОЯД.

    Маҳз барои ҳамин парчами ҷудо ҳаст: ``DEBUG`` метавонад тасодуфан дар
    staging-и ба интернет кушода ``True`` шавад.
    """
    with pytest.raises(err.WebhookUrlForbidden):
        validate_webhook_url("http://127.0.0.1:8000/hook")


@override_settings(WEBHOOK_ALLOW_LOCAL=True)
def test_local_targets_allowed_with_the_explicit_flag(literal_dns):
    """Бо парчами ошкор ҳам ``http://``, ҳам порти дилхоҳ, ҳам loopback."""
    assert local_targets_allowed() is True
    target = validate_webhook_url("http://127.0.0.1:8000/hook")
    assert target.scheme == "http"
    assert target.port == 8000


@pytest.mark.security
@override_settings(WEBHOOK_ALLOW_LOCAL=True)
def test_foreign_schemes_stay_forbidden_even_locally(literal_dns):
    """Парчами маҳаллӣ ТАНҲО http/порт/IP-ро мекушояд — на схемаро."""
    assert _reason("file:///etc/passwd") == ForbidReason.SCHEME
    assert _reason("gopher://127.0.0.1:6379/_") == ForbidReason.SCHEME


@pytest.mark.security
def test_production_settings_hardcode_the_flag():
    """``config/settings/production.py`` парчамро аз муҳит НАМЕГИРАД.

    Санҷиши МАТНӢ қасдан: import-и худи модули production дар тест
    ``RuntimeError``-и «сирри гумшуда» медиҳад (fail-fast-и он дуруст аст ва
    ламс намешавад). Ҳадаф маҳз он аст, ки касе рӯзе ``env.bool(...)``-ро ба
    ҷои қимати мустаҳкам нагузорад.
    """
    from pathlib import Path

    import config.settings as _settings_package

    path = Path(_settings_package.__file__).parent / "production.py"
    source = path.read_text(encoding="utf-8")
    assert "WEBHOOK_ALLOW_LOCAL = False" in source
    assert 'env.bool("WEBHOOK_ALLOW_LOCAL"' not in source


@pytest.mark.security
def test_shared_address_space_edges_stay_open(literal_dns):
    """Контроли МАНФӢ барои ``100.64.0.0/10``: ҳамсояҳо ИҶОЗАТ мемонанд.

    Бе ин тест «ислоҳ»-и аз ҳад васеъ (масалан тамоми ``100.0.0.0/8``)
    хомӯшона мегузашт ва webhook-ҳои ҳақиқиро мешикаст.
    """
    validate_webhook_url("https://100.63.255.255/hook")
    validate_webhook_url("https://100.128.0.1/hook")


@pytest.mark.security
def test_non_global_address_is_rejected_by_the_catch_all(literal_dns):
    """Тӯрбанди охирин: суроғаи ғайри-глобалии беном ҳам рад мешавад.

    ``192.0.0.0/24`` (IETF Protocol Assignments) ва ``2001::/32`` (Teredo)
    ҳамчун намуна: онҳо ба категорияи «loopback/link-local/multicast»-и мо
    намеафтанд, вале ҳадафи ҷамъиятӣ низ нестанд.
    """
    for url in ("https://192.0.0.1/hook", "https://[2001::1]/hook"):
        assert _reason(url) in (
            ForbidReason.PRIVATE_IP,
            ForbidReason.RESERVED,
            ForbidReason.NOT_GLOBAL,
        )
