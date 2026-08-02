"""Phase 4.9 — ҳимояи формаҳои оммавӣ (``apps/public_site/antispam.py``).

Панҷ қабати ҳимоя ҷудогона ва баъд дар сатҳи HTTP санҷида мешаванд:

1. honeypot — сатр НАМЕСОЗАД ва рақами СОХТА бармегардонад;
2. маҳдудияти суръат аз рӯи IP;
3. маҳдудияти суръат аз рӯи ТЕЛЕФОН (ботнет: даҳ IP, як рақам);
4. идемпотентӣ (дар ``test_public_inquiry_api.py``);
5. тозакунии вуруд — байти ``NUL``, аломати ноаён, bidi-override, роҳи
   беруна.

Ҳамчунин мебандад: ҳеҷ PII дар log ва ҳеҷ IP-и ХОМ дар база.
"""

from __future__ import annotations

import logging

import pytest
from django.core.cache import cache

from apps.common import exceptions as err
from apps.public_site import antispam
from apps.public_site.models_inquiry import PublicInquiry
from tests.test_public_inquiry_api import INQUIRY_URLCONF, payload, post, tenant_factory

pytestmark = [pytest.mark.django_db, pytest.mark.security]


@pytest.fixture
def tenant(make_company):
    """Ҳамон муҳити ``test_public_inquiry_api`` (ниг. ``build_tenant`` он ҷо)."""
    return tenant_factory(make_company)


@pytest.fixture(autouse=True)
def _public_hosts(settings):
    settings.ALLOWED_HOSTS = ["testserver", "localhost", ".localhost"]
    settings.ROOT_URLCONF = INQUIRY_URLCONF
    cache.clear()
    yield
    cache.clear()


@pytest.fixture(autouse=True)
def _capturable_logs():
    """``buildhub``-логгер дар танзимот ``propagate=False`` дорад.

    Ин барои production дуруст аст (як handler-и JSON), вале ``caplog``-и
    pytest танҳо ба root мебандад ва сабтҳоро НАМЕБИНАД. Бе ин фикстура тести
    «ҳеҷ PII дар log» ҳамеша сабз мешуд — яъне ҳеҷ чизро намебаст.
    """
    logger = logging.getLogger("buildhub")
    previous = logger.propagate
    logger.propagate = True
    yield
    logger.propagate = previous


# --- Тозакунии матн -----------------------------------------------------------
class TestCleanText:
    def test_nul_byte_is_removed(self):
        """Байти ``NUL`` то драйвери PostgreSQL нарасад — вагарна 500."""
        assert antispam.clean_text("a\x00b", limit=50) == "ab"

    @pytest.mark.parametrize("char", ["​", "‎", "‮", "⁦", "﻿"])
    def test_invisible_and_bidi_chars_removed(self, char):
        assert antispam.clean_text(f"Ali{char}Vali", limit=50) == "AliVali"

    def test_whitespace_is_collapsed(self):
        assert antispam.clean_text("Ali \t  Vali", limit=50) == "Ali Vali"

    def test_newlines_are_limited(self):
        assert antispam.clean_text("a\n\n\n\n\nb", limit=50) == "a\n\nb"

    def test_nfkc_makes_fingerprint_stable(self):
        """Ду шакли Unicode-и як матн бояд як нақш диҳанд."""
        assert antispam.clean_text("ﬁn", limit=50) == antispam.clean_text("fin", limit=50)

    def test_limit_is_applied(self):
        assert len(antispam.clean_text("x" * 500, limit=10)) == 10

    def test_none_is_empty(self):
        assert antispam.clean_text(None, limit=10) == ""


class TestCleanSourcePage:
    @pytest.mark.parametrize(
        "value",
        [
            "https://evil.example/tg",
            "//evil.example/tg",
            "javascript:alert(1)",
            "tg/apartments",
            "/tg/<script>",
            "/tg/apartments'",
        ],
    )
    def test_unsafe_values_are_dropped(self, value):
        assert antispam.clean_source_page(value) == ""

    def test_query_and_fragment_are_stripped(self):
        assert antispam.clean_source_page("/tg/apartments/a-1?token=x#y") == "/tg/apartments/a-1"

    def test_plain_path_is_kept(self):
        assert antispam.clean_source_page("/tg/apartments/a-1") == "/tg/apartments/a-1"


# --- Валидатсия ---------------------------------------------------------------
class TestValidators:
    def test_consent_true_only(self):
        assert antispam.validate_consent(True) is True
        for value in (False, None, "true", 1):
            with pytest.raises(err.ValidationError):
                antispam.validate_consent(value)

    def test_phone_normalization_matches_crm(self):
        normalized, display = antispam.validate_phone(" +992 44 600 61 61 ")
        assert normalized == "992446006161"
        assert display == "+992 44 600 61 61"

    @pytest.mark.parametrize("value", ["", "12345", "abc", "9" * 20])
    def test_invalid_phone_raises(self, value):
        with pytest.raises(err.ValidationError):
            antispam.validate_phone(value)

    def test_email_is_lowercased(self):
        assert antispam.validate_email(" Ali@Example.COM ") == "ali@example.com"

    def test_blank_email_is_allowed(self):
        assert antispam.validate_email("") == ""

    @pytest.mark.parametrize("value", ["ali", "ali@", "@example.com", "ali@example"])
    def test_invalid_email_raises(self, value):
        with pytest.raises(err.ValidationError):
            antispam.validate_email(value)

    def test_message_over_limit_raises_not_truncates(self):
        with pytest.raises(err.ValidationError) as excinfo:
            antispam.validate_message("x" * (antispam.MAX_MESSAGE_LENGTH + 1))
        assert excinfo.value.details["reason"] == "message_too_long"

    def test_message_at_limit_is_accepted(self):
        text = "x" * antispam.MAX_MESSAGE_LENGTH
        assert antispam.validate_message(text) == text

    @pytest.mark.parametrize(
        ("raw", "expected"),
        [("short", ""), ("ok-key-12345", "ok-key-12345"), ("bad key!", ""), ("x" * 80, "")],
    )
    def test_idempotency_key_normalization(self, raw, expected):
        assert antispam.normalize_idempotency_key(raw) == expected


class TestHoneypotDetection:
    def test_empty_field_is_not_a_bot(self):
        assert antispam.is_honeypot_filled({antispam.HONEYPOT_FIELD: ""}) is False
        assert antispam.is_honeypot_filled({}) is False

    @pytest.mark.parametrize("value", ["x", " ", "https://spam.example"])
    def test_any_value_is_a_bot(self, value):
        assert antispam.is_honeypot_filled({antispam.HONEYPOT_FIELD: value}) is bool(value.strip())


class TestHashing:
    def test_hash_is_deterministic_and_salted(self):
        first = antispam.hash_value("10.0.0.1", salt="ip")
        assert first == antispam.hash_value("10.0.0.1", salt="ip")
        assert first != antispam.hash_value("10.0.0.1", salt="phone")
        assert len(first) == 64

    def test_empty_value_has_no_hash(self):
        assert antispam.hash_value("", salt="ip") == ""

    def test_forwarded_host_ignored_without_trusted_proxy(self, rf, settings):
        settings.TRUSTED_PROXY = False
        request = rf.post("/", REMOTE_ADDR="10.0.0.1", HTTP_X_FORWARDED_FOR="1.2.3.4")
        assert antispam.client_ip(request) == "10.0.0.1"

    def test_forwarded_for_takes_the_entry_our_proxy_appended(self, rf, settings):
        """Элементи ОХИРИН, на аввалин.

        nginx `X-Forwarded-For`-ро ИЛОВА мекунад, бинобар ин занҷир чунин аст:
        `<он чи клиент навишт>, <IP-и ВОҚЕИИ клиент>`. Гирифтани элементи
        аввалин маънои бовар кардан ба худи клиентро дошт.
        """
        settings.TRUSTED_PROXY = True
        request = rf.post("/", REMOTE_ADDR="10.0.0.1", HTTP_X_FORWARDED_FOR="1.2.3.4, 5.6.7.8")
        assert antispam.client_ip(request) == "5.6.7.8"

    def test_spoofed_forwarded_for_cannot_change_the_bucket(self, rf, settings):
        """Ду дархости ҳамон клиент бо XFF-и ҷаълии ГУНОГУН — ҳамон як IP.

        Маҳз ҳамин камбудӣ ҳадди суръатро мегузаронд: пас аз `429` дархост бо
        `X-Forwarded-For: 203.0.113.x` сатили нав мегирифт.
        """
        settings.TRUSTED_PROXY = True
        first = rf.post("/", REMOTE_ADDR="10.0.0.1", HTTP_X_FORWARDED_FOR="203.0.113.7, 5.6.7.8")
        second = rf.post("/", REMOTE_ADDR="10.0.0.1", HTTP_X_FORWARDED_FOR="198.51.100.9, 5.6.7.8")
        assert antispam.client_ip(first) == antispam.client_ip(second) == "5.6.7.8"

    def test_real_ip_is_the_fallback_when_no_forwarded_chain(self, rf, settings):
        settings.TRUSTED_PROXY = True
        request = rf.post("/", REMOTE_ADDR="10.0.0.1", HTTP_X_REAL_IP="5.6.7.8")
        assert antispam.client_ip(request) == "5.6.7.8"


@pytest.fixture
def rf():
    from django.test import RequestFactory

    return RequestFactory()


# --- Маҳдудияти суръат --------------------------------------------------------
class TestRateLimits:
    def test_ip_limit_blocks_after_threshold(self, settings, make_company):
        settings.PUBLIC_INQUIRY_IP_LIMIT = 3
        company, _o, _m = make_company(name="Limits", slug="limits")
        for index in range(3):
            antispam.enforce_rate_limits(company=company, ip="10.0.0.1", phone=f"99244600{index}00")
        with pytest.raises(err.RateLimited):
            antispam.enforce_rate_limits(company=company, ip="10.0.0.1", phone="992446009999")

    def test_phone_limit_blocks_across_many_ips(self, settings, make_company):
        """Ботнет: ҳар дархост аз IP-и нав, вале рақам як хел."""
        settings.PUBLIC_INQUIRY_IP_LIMIT = 100
        settings.PUBLIC_INQUIRY_PHONE_LIMIT = 2
        company, _o, _m = make_company(name="Limits", slug="limits")
        for index in range(2):
            antispam.enforce_rate_limits(
                company=company, ip=f"10.0.0.{index}", phone="992446006161"
            )
        with pytest.raises(err.RateLimited):
            antispam.enforce_rate_limits(company=company, ip="10.0.0.99", phone="992446006161")

    def test_limits_are_per_tenant(self, settings, make_company):
        settings.PUBLIC_INQUIRY_IP_LIMIT = 1
        alpha, _o1, _m1 = make_company(name="A", slug="a")
        beta, _o2, _m2 = make_company(name="B", slug="b")
        antispam.enforce_rate_limits(company=alpha, ip="10.0.0.1", phone="992446006161")
        # Ширкати дигар — сатили дигар.
        antispam.enforce_rate_limits(company=beta, ip="10.0.0.1", phone="992446006161")
        with pytest.raises(err.RateLimited):
            antispam.enforce_rate_limits(company=alpha, ip="10.0.0.1", phone="992446006162")

    def test_zero_setting_falls_back_to_default(self, settings):
        """``0`` маънои «маҳдудият нест»-ро НАДОРАД."""
        settings.PUBLIC_INQUIRY_IP_LIMIT = 0
        assert antispam.ip_limit() == antispam.DEFAULT_IP_LIMIT

    def test_invalid_setting_falls_back_to_default(self, settings):
        settings.PUBLIC_INQUIRY_PHONE_LIMIT = "many"
        assert antispam.phone_limit() == antispam.DEFAULT_PHONE_LIMIT


# --- Дар сатҳи HTTP -----------------------------------------------------------
class TestHttpProtection:
    def test_honeypot_creates_no_row_and_no_reference(self, api, tenant):
        env = tenant()
        resp = post(api, payload(company_website="https://spam.example"))
        assert resp.status_code == 202
        body = resp.json()
        # Рақами СОХТА ҳеҷ гоҳ бармегардад — вагарна корбари воқеӣ бовар
        # мекард, ки паёмаш расид.
        assert body["reference"] is None
        assert body["status"] == "received"
        assert set(body) == {"reference", "status", "message_key", "next_steps"}
        assert PublicInquiry.objects.for_company(env["company"]).count() == 0

    def test_honeypot_creates_no_crm_rows(self, api, tenant):
        env = tenant()
        from apps.crm.models import CRMContact, Lead

        post(api, payload(company_website="x"))
        assert CRMContact.objects.for_company(env["company"]).count() == 0
        assert Lead.objects.for_company(env["company"]).count() == 0

    def test_rate_limit_returns_429(self, api, tenant, settings):
        tenant()
        settings.PUBLIC_INQUIRY_IP_LIMIT = 2
        for index in range(2):
            assert post(api, payload(message=f"Паём {index}")).status_code == 201
        resp = post(api, payload(message="Паёми сеюм"))
        assert resp.status_code == 429
        assert resp.json()["error"]["code"] == "rate_limited"

    def test_rate_limit_error_carries_no_pii(self, api, tenant, settings):
        tenant()
        settings.PUBLIC_INQUIRY_IP_LIMIT = 1
        post(api, payload())
        details = post(api, payload(message="дуюм")).json()["error"]["details"]
        assert details["scope"] == "ip"
        serialized = str(details)
        for secret in ("992446006161", "ahmad@example.com", "Аҳмад"):
            assert secret not in serialized

    def test_raw_ip_is_never_stored(self, api, tenant):
        env = tenant()
        post(api, payload(), REMOTE_ADDR="203.0.113.7")
        row = PublicInquiry.objects.for_company(env["company"]).get()
        assert row.ip_hash and row.ip_hash != "203.0.113.7"
        assert len(row.ip_hash) == 64
        for field in row._meta.fields:
            assert getattr(row, field.name, None) != "203.0.113.7"

    def test_no_pii_in_logs(self, api, tenant, caplog):
        tenant()
        with caplog.at_level(logging.DEBUG):
            post(api, payload(company_website="bot"))
            post(api, payload())
        blob = "\n".join([record.getMessage() + str(record.__dict__) for record in caplog.records])
        for secret in ("992446006161", "ahmad@example.com", "Аҳмад Раҳимов", "нархро"):
            assert secret not in blob

    def test_honeypot_is_logged_with_hash_only(self, api, tenant, caplog):
        tenant()
        with caplog.at_level(logging.WARNING, logger="buildhub.public_inquiry"):
            post(api, payload(company_website="bot"), REMOTE_ADDR="203.0.113.7")
        events = [r for r in caplog.records if getattr(r, "event", "") == "public_inquiry_honeypot"]
        assert events, "ҳодисаи honeypot сабт нашуд"
        assert events[0].ip_hash != "203.0.113.7"
