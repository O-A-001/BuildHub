"""OTP and TOTP security behaviour."""

from __future__ import annotations

import pyotp
import pytest
from django.core.cache import cache as django_cache

from apps.authentication import services
from apps.authentication.models import TOTPDevice

pytestmark = [pytest.mark.django_db, pytest.mark.security]

OTP_REQ = "/api/v1/auth/otp/request/"
OTP_VERIFY = "/api/v1/auth/otp/verify/"

#: Пароли нав дар тестҳои барқарорсозӣ.
RESET_PASSWORD = "N3w-Str0ng-Passw0rd!"


@pytest.fixture(autouse=True)
def _clean_throttle_buckets():
    """Сатилҳои throttle дар cache-и муштараки locmem байни тестҳо мемонанд.

    ``totp_setup`` ҳадди 10/дақ дорад ва бе тозакунӣ тестҳои поёнӣ ба ҷои
    натиҷаи интизорӣ 429 мегирифтанд — ҳамон дарси
    ``tests/test_auth_password_reset.py``.
    """
    django_cache.clear()
    yield
    django_cache.clear()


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
    assert secret not in device.pending_secret_encrypted


# =============================================================================
# Phase 18 — `setup` набояд 2FA-и ТАСДИҚШУДАРО хомӯш кунад
# =============================================================================
# Камбудии аслӣ: ``setup_totp`` сатри дастгоҳро ҶОЙ БА ҶОЙ менавишт
# (``confirmed=False``, ``recovery_code_hashes=[]``). Як ``POST /auth/2fa/setup/``
# бо танҳо access-токен (ҳатто токени пеш аз фаъол шудани 2FA гирифташуда)
# 2FA-ро комилан хомӯш мекард ва вуруди навбатӣ дигар ``mfa_required`` намедод.
SETUP_URL = "/api/v1/auth/2fa/setup/"
CONFIRM_URL = "/api/v1/auth/2fa/confirm/"
LOGIN_URL = "/api/v1/auth/login/"


def _enable_totp(user) -> str:
    secret, _uri = services.setup_totp(user)
    services.confirm_totp(user, pyotp.TOTP(secret).now())
    user.refresh_from_db()
    return secret


@pytest.mark.django_db
def test_setup_without_password_cannot_disarm_confirmed_device(make_user, auth_client, password):
    """Ҳамлаи асосӣ: setup бе парол рӯи дастгоҳи ТАСДИҚШУДА."""
    user = make_user("victim@example.com")
    secret = _enable_totp(user)
    device = TOTPDevice.objects.get(user=user)
    before = {
        "secret": device.secret_encrypted,
        "confirmed_at": device.confirmed_at,
        "recovery": list(device.recovery_code_hashes),
    }
    assert len(before["recovery"]) == 8

    response = auth_client(user).post(SETUP_URL, {}, format="json")

    assert response.status_code in (401, 403), response.json()
    device.refresh_from_db()
    assert device.confirmed is True
    assert device.confirmed_at == before["confirmed_at"]
    assert device.recovery_code_hashes == before["recovery"]
    assert device.secret_encrypted == before["secret"]
    assert device.pending_secret_encrypted == ""
    # Сирри кӯҳна ҳанӯз кор мекунад — яъне ҳисоб қулф нашуд.
    assert services.verify_totp(user, pyotp.TOTP(secret).now()) is True


@pytest.mark.django_db
def test_setup_with_password_keeps_active_device_until_confirm(make_user, auth_client, password):
    """Бо пароли дуруст setup иҷозат аст, вале дастгоҳи ФАЪОЛ то confirm намемирад."""
    user = make_user("rotate@example.com")
    old_secret = _enable_totp(user)

    response = auth_client(user).post(SETUP_URL, {"password": password}, format="json")
    assert response.status_code == 200
    new_secret = response.json()["secret"]
    assert new_secret != old_secret

    device = TOTPDevice.objects.get(user=user)
    assert device.confirmed is True
    assert len(device.recovery_code_hashes) == 8
    assert device.has_pending_secret is True
    # То тасдиқ ФАҚАТ сирри кӯҳна кор мекунад.
    assert services.verify_totp(user, pyotp.TOTP(old_secret).now()) is True

    user.refresh_from_db()
    services.confirm_totp(user, pyotp.TOTP(new_secret).now())
    device.refresh_from_db()
    assert device.pending_secret_encrypted == ""
    assert services.verify_totp(user, pyotp.TOTP(new_secret).now()) is True


@pytest.mark.django_db
def test_half_finished_setup_does_not_break_login(make_user, api, password):
    """Setup бе confirm — вуруд ҳамоно ``mfa_required`` талаб мекунад."""
    user = make_user("halfway@example.com")
    secret = _enable_totp(user)

    services.setup_totp(user, password=password)  # оғоз шуд, вале тасдиқ НАШУД

    denied = api.post(LOGIN_URL, {"identifier": user.email, "password": password}, format="json")
    assert denied.status_code == 401
    assert denied.json()["error"]["code"] == "mfa_required"

    allowed = api.post(
        LOGIN_URL,
        {
            "identifier": user.email,
            "password": password,
            "totp_code": pyotp.TOTP(secret).now(),
        },
        format="json",
    )
    assert allowed.status_code == 200
    assert allowed.json()["access"]


@pytest.mark.django_db
def test_first_time_setup_flow_is_untouched(make_user, api, auth_client, password):
    """Ҷараёни МУҚАРРАРӢ: корбари бе 2FA → setup → confirm → вуруд бо рамз."""
    user = make_user("newbie@example.com")
    client = auth_client(user)

    setup = client.post(SETUP_URL, {}, format="json")
    assert setup.status_code == 200, setup.json()
    secret = setup.json()["secret"]
    assert setup.json()["provisioning_uri"].startswith("otpauth://")

    # То тасдиқ вуруд ҳанӯз рамз талаб НАМЕКУНАД.
    assert (
        api.post(
            LOGIN_URL, {"identifier": user.email, "password": password}, format="json"
        ).status_code
        == 200
    )

    confirmed = client.post(CONFIRM_URL, {"code": pyotp.TOTP(secret).now()}, format="json")
    assert confirmed.status_code == 200
    assert len(confirmed.json()["recovery_codes"]) == 8

    denied = api.post(LOGIN_URL, {"identifier": user.email, "password": password}, format="json")
    assert denied.status_code == 401
    assert denied.json()["error"]["code"] == "mfa_required"

    ok = api.post(
        LOGIN_URL,
        {
            "identifier": user.email,
            "password": password,
            "totp_code": pyotp.TOTP(secret).now(),
        },
        format="json",
    )
    assert ok.status_code == 200


def _complete_password_reset(api, email: str) -> None:
    """Ҷараёни ПУРРАи барқарорсозӣ аз рӯи истиноди воқеии нома."""
    from tests.test_auth_password_reset import CONFIRM, issued_link

    cid, token = issued_link(api, email)
    response = api.post(
        CONFIRM,
        {"challenge_id": cid, "token": token, "new_password": RESET_PASSWORD},
        format="json",
    )
    assert response.status_code == 200, response.json()


@pytest.mark.django_db
def test_password_reset_clears_pending_totp_device(make_user, api):
    """Setup-и нотамом набояд роҳи барқарорсозиро банд кунад."""
    user = make_user("reset2fa@example.com")
    services.setup_totp(user)  # дастгоҳи pending, ҳанӯз тасдиқнашуда
    assert TOTPDevice.objects.filter(user=user, confirmed=False).exists()

    _complete_password_reset(api, "reset2fa@example.com")

    assert TOTPDevice.objects.filter(user=user).exists() is False


@pytest.mark.django_db
def test_password_reset_keeps_confirmed_device_but_drops_pending_secret(make_user, api, password):
    """Дастгоҳи ТАСДИҚШУДА бо истиноди почта хомӯш НАМЕШАВАД."""
    user = make_user("reset2fa2@example.com")
    secret = _enable_totp(user)
    services.setup_totp(user, password=password)

    _complete_password_reset(api, "reset2fa2@example.com")

    device = TOTPDevice.objects.get(user=user)
    assert device.confirmed is True
    assert device.pending_secret_encrypted == ""
    user.refresh_from_db()
    assert services.verify_totp(user, pyotp.TOTP(secret).now()) is True


@pytest.mark.django_db
def test_totp_setup_declares_a_configured_throttle_scope():
    from apps.common.throttling import AUTH_SCOPES, missing_throttle_scopes, routed_throttle_scopes

    from apps.authentication.views import TOTPSetupView  # isort: skip

    assert TOTPSetupView.throttle_scope in routed_throttle_scopes()
    assert missing_throttle_scopes(AUTH_SCOPES) == ()


# =============================================================================
# Phase 19 — нокомии ТАҲВИЛИ OTP ҳеҷ гоҳ хомӯш намемонад (P1)
# =============================================================================
#
# *** ЧАРО ИН ГУРӮҲ ВУҶУД ДОРАД ***
#
# ``_deliver_otp`` то Phase 19 ``except Exception: pass`` дошт ва натиҷаи
# ``send_mail(fail_silently=True)``-ро УМУМАН намехонд. Се ҳолати тамоман
# гуногун — «фиристода шуд», «SMTP ҷавоб надод» ва «adapter истисно партофт» —
# айнан як натиҷа медоданд: ҳеҷ чиз. ``request_otp`` дар ҳар ҳол
# ``auth.otp_requested``-ро сабт мекард ва 200 бармегардонд.
#
# Оқибат: хомӯшии gateway = ҳеҷ кас ворид шуда наметавонад, ва ops ЯГОН
# сигнал надорад. Ҳамин синфи камбудӣ дар Phase 18 барои мактуби ДАЪВАТ
# ошкоро ислоҳ шуда буд; роҳи OTP аз назар афтода буд.


def _capture_auth_log(caplog, level: int):
    """``buildhub.auth``-ро ба ``caplog`` мерасонад.

    ``config/settings/base.py`` барои логгери ``buildhub`` ``propagate: False``
    мегузорад, вале ``caplog`` handler-и худро ба логгери РЕША мечаспонад —
    бе ин печонак ``caplog.records`` ҳамеша холӣ мемонд ва санҷиш «лог ҳаст»-ро
    на исбот, балки сохта нишон медод. Ҳамон намунаи
    ``tests/test_auth_password_reset.py::capture_auth_log``.
    """
    import logging
    from contextlib import contextmanager

    @contextmanager
    def _inner():
        logger = logging.getLogger("buildhub")
        previous = logger.propagate
        logger.propagate = True
        try:
            with caplog.at_level(level, logger="buildhub.auth"):
                yield
        finally:
            logger.propagate = previous

    return _inner()


def test_undelivered_otp_email_is_logged_as_an_error(api, caplog, monkeypatch):
    """`send_mail` -> 0 маънои «нома нарафт»-ро дорад ва бояд дида шавад."""
    import logging

    from apps.authentication import services as auth_services

    monkeypatch.setattr(auth_services, "_client_ip", auth_services._client_ip)
    monkeypatch.setattr("django.core.mail.send_mail", lambda *a, **k: 0)

    with _capture_auth_log(caplog, logging.ERROR):
        response = api.post(
            OTP_REQ,
            {"purpose": "login", "channel": "email", "target": "nobody@example.com"},
            format="json",
        )

    # Ҷавоб бетағйир мемонад: нокомии таҳвил набояд ба сарҳад бирасад —
    # вагарна он ба оракли «ин почта ҳаст/нест» табдил меёфт.
    assert response.status_code == 200
    events = [record.message for record in caplog.records]
    assert "otp_not_delivered" in events, events


def test_otp_delivery_exception_is_logged_and_never_reaches_the_client(api, caplog, monkeypatch):
    """Истиснои adapter вурудро НАМЕШИКАНАД, вале хомӯш ҳам намемонад."""
    import logging

    def _boom(*args, **kwargs):
        raise RuntimeError("gateway down")

    monkeypatch.setattr("apps.notifications.sms.get_sms_adapter", _boom)

    with _capture_auth_log(caplog, logging.ERROR):
        response = api.post(
            OTP_REQ,
            {"purpose": "login", "channel": "sms", "target": "907009988"},
            format="json",
        )

    assert response.status_code == 200
    events = [record.message for record in caplog.records]
    assert "otp_delivery_failed" in events, events


def test_a_successful_delivery_logs_nothing(api, caplog):
    """Роҳи муваффақ бояд ХОМӮШ бошад — вагарна огоҳӣ маъно гум мекунад."""
    import logging

    with _capture_auth_log(caplog, logging.ERROR):
        response = api.post(
            OTP_REQ,
            {"purpose": "login", "channel": "email", "target": "someone@example.com"},
            format="json",
        )

    assert response.status_code == 200
    events = [record.message for record in caplog.records]
    assert "otp_not_delivered" not in events
    assert "otp_delivery_failed" not in events
