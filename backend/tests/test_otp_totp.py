"""OTP and TOTP security behaviour."""

from __future__ import annotations

import pyotp
import pytest

from apps.authentication import services
from apps.authentication.models import TOTPDevice

pytestmark = [pytest.mark.django_db, pytest.mark.security]

OTP_REQ = "/api/v1/auth/otp/request/"
OTP_VERIFY = "/api/v1/auth/otp/verify/"


def test_otp_request_and_verify(api):
    req = api.post(
        OTP_REQ, {"purpose": "login", "channel": "sms", "target": "907001122"}, format="json"
    )
    assert req.status_code == 200
    code = req.json()["debug_code"]  # exposed only because OTP_EXPOSE_CODE in tests
    verify = api.post(
        OTP_VERIFY,
        {"purpose": "login", "channel": "sms", "target": "907001122", "code": code},
        format="json",
    )
    assert verify.status_code == 200


def test_otp_raw_code_not_stored(db):
    challenge, code = services.request_otp("login", "sms", "907001122")
    assert challenge.code_hash != code
    assert len(challenge.code_hash) == 64  # sha256 hex


def test_otp_blocks_after_max_attempts(db):
    from apps.common import exceptions as err

    challenge, code = services.request_otp("login", "sms", "907003344")
    for _ in range(challenge.max_attempts):
        with pytest.raises(err.AppError):
            services.verify_otp("login", "907003344", "000000")
    with pytest.raises(err.AppError) as exc:
        services.verify_otp("login", "907003344", code)
    assert exc.value.code == "otp_blocked"


def test_totp_setup_confirm_and_verify(make_user):
    user = make_user("2fa@example.com")
    secret, uri = services.setup_totp(user)
    assert uri.startswith("otpauth://")
    code = pyotp.TOTP(secret).now()
    recovery = services.confirm_totp(user, code)
    assert len(recovery) == 8
    user.refresh_from_db()
    assert TOTPDevice.objects.get(user=user).confirmed
    assert services.verify_totp(user, pyotp.TOTP(secret).now()) is True


def test_totp_secret_encrypted_at_rest(make_user):
    user = make_user("2fa@example.com")
    secret, _ = services.setup_totp(user)
    device = TOTPDevice.objects.get(user=user)
    assert secret not in device.secret_encrypted  # stored encrypted, not plaintext
