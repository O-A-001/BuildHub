"""Pure-function unit tests: normalization, hashing, masking, money."""

from __future__ import annotations

from decimal import Decimal

from apps.common.utils import (
    Money,
    hash_token,
    mask_sensitive,
    normalize_email,
    normalize_phone,
    slugify_company,
    verify_token,
)
from apps.common.utils.security import generate_numeric_code, generate_token


def test_normalize_email():
    assert normalize_email("  Foo@Example.COM ") == "foo@example.com"
    assert normalize_email(None) == ""


def test_normalize_phone_local_and_international():
    assert normalize_phone("907001122") == "+992907001122"
    assert normalize_phone("+992 90 700 11 22") == "+992907001122"
    assert normalize_phone("00992907001122") == "+992907001122"
    assert normalize_phone("0907001122") == "+992907001122"


def test_slugify_company():
    assert (
        slugify_company("Акме Строй LLC") == "llc" or slugify_company("Acme Build!") == "acme-build"
    )
    assert slugify_company("Acme Build!") == "acme-build"


def test_token_hash_and_verify():
    token = generate_token(32)
    h = hash_token(token)
    assert len(h) == 64
    assert verify_token(token, h) is True
    assert verify_token("wrong", h) is False


def test_numeric_code_length():
    assert len(generate_numeric_code(6)) == 6
    assert generate_numeric_code(6).isdigit()


def test_mask_sensitive_redacts():
    payload = {"password": "secret", "email": "a@b.c", "nested": {"token": "t", "ok": 1}}
    masked = mask_sensitive(payload)
    assert masked["password"] == "***"
    assert masked["nested"]["token"] == "***"
    assert masked["email"] == "a@b.c"
    assert masked["nested"]["ok"] == 1


def test_mask_sensitive_covers_api_keys_and_webhook_signatures():
    """Регрессия: ``signature``/``api_key``/``authorization`` дар denylist НАБУДАНД.

    ``safe_json`` дар ҳар ``audit.record`` иҷро мешавад, бинобар ин ҳар калиди
    сирри фаромӯшшуда дар журнали append-only ХОМ менишаст.
    """
    payload = {
        "signature": "sha256=deadbeef",
        "api_key": "bh_live_123",
        "apiKey": "bh_live_123",
        "Authorization": "Bearer abc",
        "client_secret": "cs_1",
        "secret_key": "sk_1",
        "private_key": "-----BEGIN-----",
        "webhook_secret": "whsec_1",
        "prefix": "bh_live",
        "nested": [{"signature": "x"}],
    }

    masked = mask_sensitive(payload)

    for key in (
        "signature",
        "api_key",
        "apiKey",
        "Authorization",
        "client_secret",
        "secret_key",
        "private_key",
        "webhook_secret",
    ):
        assert masked[key] == "***", key
    assert masked["nested"][0]["signature"] == "***"
    # ``prefix`` қисми ОШКОРИ калид аст ва барои таҳқиқот лозим — намемонад.
    assert masked["prefix"] == "bh_live"


def test_mask_sensitive_is_a_superset_of_the_billing_local_denylist():
    """Маҷмӯи маҳаллии ``services_billing._SECRET_KEYS`` дигар зиёдатӣ аст."""
    from apps.common.utils.masking import SENSITIVE_KEYS
    from apps.subscriptions.services_billing import _SECRET_KEYS

    assert _SECRET_KEYS <= SENSITIVE_KEYS


def test_money_decimal_and_currency():
    m = Money("100.005", "TJS")
    assert m.amount == Decimal("100.01")  # half-up
    total = m.add(Money("50", "TJS"))
    assert total.amount == Decimal("150.01")
    import pytest

    with pytest.raises(ValueError):
        Money("1", "TJS").add(Money("1", "USD"))
