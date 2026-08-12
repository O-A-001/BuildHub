"""Authentication services: staff login, JWT rotation (with reuse detection),
company selection, password change, OTP and TOTP."""

from __future__ import annotations

import hashlib
from datetime import timedelta
from typing import TYPE_CHECKING

import pyotp
from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils import timezone
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.utils import (
    client_ip,
    hash_token,
    normalize_email,
    normalize_phone,
)
from apps.common.utils.security import generate_numeric_code

from .crypto import decrypt_secret, encrypt_secret
from .models import OTPChallenge, TOTPDevice, UserSession

if TYPE_CHECKING:
    from apps.companies.models import Company

User = get_user_model()

#: Claim-ҳое, ки ҳангоми ротатсияи refresh ҲАТМАН нигоҳ дошта мешаванд.
#:
#: *** ЧАРО ИН РӮЙХАТ ҲАЁТӢ АСТ ***
#: Бе он ротатсия токени сессияи дастгириро ба токени ОДДИИ корбари ҳадаф
#: табдил медод: claim-и ``impersonated`` мепарид, дарвозаи read-only хомӯш
#: мешуд ва оператори дастгирӣ бо як дархости ``/auth/refresh/`` дастрасии
#: пурраи ҳисоби бегонаро мегирифт. Номҳо бо
#: ``apps/platform_admin/constants.py`` як хеланд; такрор қасдан аст, то
#: ``apps.authentication`` ба апп-и платформа вобастагии import надошта бошад.
IMPERSONATION_CARRIED_CLAIMS: tuple[str, ...] = (
    "impersonated",
    "act_sub",
    "support_session_id",
)


# --- helpers ----------------------------------------------------------------
def _ua_hash(request) -> str:
    ua = request.META.get("HTTP_USER_AGENT", "") if request else ""
    return hashlib.sha256(ua.encode("utf-8")).hexdigest()[:64]


def _client_ip(request):
    """IP-и клиент — ҳамон мантиқи ЯГОНАи ``apps.common.utils.net``.

    Пештар ин ҷо элементи ЧАПТАРИНи ``X-Forwarded-For`` гирифта мешуд, яъне
    қимате, ки худи клиент менависад: сессия ва throttle-и воридшавӣ аз рӯи
    «IP»-и ихтиёрӣ сабт мешуданд.
    """
    if not request:
        return None
    return client_ip(request) or None


def _apply_claims(token, *, session, company=None, extra_claims: dict | None = None) -> None:
    """Claim-ҳои устувори токен + claim-ҳои иловагии даъваткунанда.

    *** ЧАРО ``extra_claims`` (Phase 11.17) ***

    Сессияи дастгирӣ (``apps/platform_admin``) ба се claim-и иловагӣ ниёз
    дорад: ``impersonated``, ``act_sub`` (super admin-и ВОҚЕӢ) ва
    ``support_session_id``. ``user_id`` бошад ҳамон корбари ҲАДАФ мемонад —
    вагарна ҳар ``request.user``-и лоиҳа бояд аз нав навишта мешуд ва як ҷои
    фаромӯшшуда маълумоти super admin-ро дар ҳисоби муштарӣ нишон медод.

    Claim-ҳои базавӣ ОХИРИН навишта мешаванд (пас аз ``extra_claims``), то
    даъваткунанда ҳеҷ гоҳ ``session_id``/``company_id``-ро иваз карда
    натавонад — ҳатто бо хатогӣ.
    """
    for key, value in (extra_claims or {}).items():
        token[key] = value
    token["family_id"] = str(session.family_id)
    token["session_id"] = str(session.id)
    if company is not None:
        token["company_id"] = str(company.pk)


def issue_tokens(
    user, *, request=None, company=None, extra_claims: dict | None = None
) -> tuple[str, str, UserSession]:
    refresh = RefreshToken.for_user(user)
    lifetime = settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"]
    session = UserSession.objects.create(
        user=user,
        current_jti=refresh["jti"],
        selected_company=company,
        device_name=(request.META.get("HTTP_USER_AGENT", "")[:120] if request else ""),
        user_agent_hash=_ua_hash(request),
        ip=_client_ip(request),
        expires_at=timezone.now() + lifetime,
    )
    _apply_claims(refresh, session=session, company=company, extra_claims=extra_claims)
    access = refresh.access_token
    _apply_claims(access, session=session, company=company, extra_claims=extra_claims)
    return str(access), str(refresh), session


# --- staff login ------------------------------------------------------------
def authenticate_staff(identifier: str, password: str):
    identifier = (identifier or "").strip()
    user = None
    if "@" in identifier:
        user = User.objects.filter(email=normalize_email(identifier)).first()
    if user is None:
        user = User.objects.filter(phone_normalized=normalize_phone(identifier)).first()
    # Constant-ish behaviour: never reveal which of user/password was wrong.
    if user is None or not user.check_password(password):
        raise err.InvalidCredentials()
    if not user.is_active:
        raise err.AccountInactive()
    return user


def login(identifier: str, password: str, *, totp_code: str | None = None, request=None):
    try:
        user = authenticate_staff(identifier, password)
    except err.AppError:
        audit.record(
            "auth.login_failed",
            entity_type="user",
            entity_label=identifier,
            severity="warning",
            request=request,
        )
        raise

    device = getattr(user, "totp_device", None)
    if device is not None and device.confirmed:
        if not totp_code:
            raise err.AppError(
                "Рамзи 2FA лозим аст.",
                code="mfa_required",
                http_status=401,
                details={"mfa": "totp"},
            )
        if not verify_totp(user, totp_code):
            raise err.AppError("Рамзи 2FA нодуруст.", code="otp_invalid", http_status=401)

    access, refresh, _ = issue_tokens(user, request=request)
    user.mark_logged_in()
    audit.record(
        "auth.login",
        actor=user,
        entity_type="user",
        entity_id=user.pk,
        severity="info",
        request=request,
    )
    return user, access, refresh


# --- refresh rotation with reuse detection ----------------------------------
def rotate_refresh(raw_refresh: str, *, request=None) -> tuple[str, str]:
    # Verify signature + expiry WITHOUT the blacklist check, so a reused (already
    # rotated + blacklisted) refresh still decodes and hits our family logic —
    # which yields the precise ``token_refresh_reuse`` code and revokes the family.
    from rest_framework_simplejwt.exceptions import TokenBackendError
    from rest_framework_simplejwt.state import token_backend

    try:
        # Stub-и simplejwt ``decode``-ро бо ``Token`` эълон мекунад, вале
        # метод маҳз сатри рамзгузошташударо мегирад — stub-и нокифоя.
        payload = token_backend.decode(raw_refresh, verify=True)  # type: ignore[arg-type]
    except (TokenBackendError, TokenError) as exc:
        raise err.AuthenticationRequired("Refresh token нодуруст.") from exc

    family_id = payload.get("family_id")
    session = UserSession.objects.filter(family_id=family_id).first() if family_id else None
    if session is None:
        raise err.AuthenticationRequired("Сессия ёфт нашуд.")

    user_id = payload.get("user_id")
    user = User.objects.filter(id=user_id, is_active=True).first() if user_id else None
    if user is None:
        raise err.AuthenticationRequired()

    # Reuse detection: an already-rotated (old) refresh token was presented,
    # or the session was already revoked.
    if not session.is_active or payload.get("jti") != session.current_jti:
        session.revoke("token_reuse", compromised=True)
        audit.record(
            "auth.token_reuse_detected",
            actor=user,
            entity_type="session",
            entity_id=session.pk,
            severity="critical",
            request=request,
        )
        raise err.AppError(
            "Refresh token такроран истифода шуд; сессия баста шуд.",
            code="token_refresh_reuse",
            http_status=401,
        )

    # Legitimate rotation: blacklist the presented (now-old) token, issue a new one.
    try:
        # Ҳамон нокифоягии stub: constructor сатрро мегирад, на ``Token``.
        RefreshToken(raw_refresh).blacklist()  # type: ignore[arg-type]
    except Exception:  # pragma: no cover - blacklist best effort
        pass
    new_refresh = RefreshToken.for_user(user)
    company = session.selected_company
    # Claim-ҳои сессияи дастгирӣ бояд аз токени кӯҳна КӮЧОНИДА шаванд —
    # ниг. ``IMPERSONATION_CARRIED_CLAIMS``.
    carried = {key: payload[key] for key in IMPERSONATION_CARRIED_CLAIMS if key in payload}
    _apply_claims(new_refresh, session=session, company=company, extra_claims=carried)
    session.current_jti = new_refresh["jti"]
    session.last_used_at = timezone.now()
    session.save(update_fields=["current_jti", "last_used_at", "updated_at"])
    access = new_refresh.access_token
    _apply_claims(access, session=session, company=company, extra_claims=carried)
    return str(access), str(new_refresh)


# --- company selection ------------------------------------------------------
def select_company(user, company_id, *, session_id=None, request=None) -> tuple[str, Company]:
    from apps.companies.models import Company
    from apps.memberships.models import Membership

    company = Company.objects.filter(pk=company_id).first()
    if company is None or not company.is_active:
        raise err.CompanyInactive() if company else err.NotFound("Ширкат ёфт нашуд.")
    membership = Membership.objects.filter(company=company, user=user).first()
    if membership is None:
        raise err.MembershipRequired()
    if not membership.is_active:
        raise err.MembershipInactive()

    session = UserSession.objects.filter(id=session_id, user=user).first() if session_id else None
    access = AccessToken.for_user(user)
    access["company_id"] = str(company.pk)
    if session is not None:
        access["session_id"] = str(session.id)
        access["family_id"] = str(session.family_id)
        session.selected_company = company
        session.save(update_fields=["selected_company", "updated_at"])
    return str(access), company


# --- password change --------------------------------------------------------
def change_password(user, old_password: str, new_password: str, *, request=None) -> None:
    if not user.check_password(old_password):
        raise err.InvalidCredentials("Пароли ҷорӣ нодуруст.")
    try:
        validate_password(new_password, user=user)
    except DjangoValidationError as exc:
        raise err.ValidationError(
            "Пароли нав талаботро қонеъ намекунад.",
            details=[
                {"field": "new_password", "code": "invalid", "message": m} for m in exc.messages
            ],
        ) from exc
    user.set_password(new_password)
    user.save(update_fields=["password"])
    # Security policy: revoke all sessions on password change.
    UserSession.objects.filter(user=user, revoked_at__isnull=True).update(
        revoked_at=timezone.now(), revoke_reason="password_change"
    )
    audit.record(
        "auth.password_changed",
        actor=user,
        entity_type="user",
        entity_id=user.pk,
        severity="warning",
        request=request,
    )


def logout(session_id, *, user, request=None) -> None:
    session = UserSession.objects.filter(id=session_id, user=user).first()
    if session and session.revoked_at is None:
        session.revoke("logout")
        audit.record(
            "auth.logout", actor=user, entity_type="session", entity_id=session.pk, request=request
        )


def logout_all(user, *, request=None) -> int:
    count = UserSession.objects.filter(user=user, revoked_at__isnull=True).update(
        revoked_at=timezone.now(), revoke_reason="logout_all"
    )
    audit.record(
        "auth.logout_all",
        actor=user,
        entity_type="user",
        entity_id=user.pk,
        severity="notice",
        request=request,
    )
    return count


# --- OTP --------------------------------------------------------------------
def request_otp(purpose: str, channel: str, target: str, *, request=None):
    target_norm = (
        normalize_phone(target) if channel == OTPChallenge.Channel.SMS else normalize_email(target)
    )
    if not target_norm:
        raise err.ValidationError("Гиранда нодуруст.")
    # Resend cooldown.
    last = (
        OTPChallenge.objects.filter(target_normalized=target_norm, purpose=purpose)
        .order_by("-created_at")
        .first()
    )
    if last and last.resend_after and last.resend_after > timezone.now():
        raise err.RateLimited("Хеле барвақт; лутфан интизор шавед.", code="otp_rate_limited")

    code = generate_numeric_code(settings.OTP_CODE_LENGTH)
    now = timezone.now()
    challenge = OTPChallenge.objects.create(
        purpose=purpose,
        channel=channel,
        target_normalized=target_norm,
        code_hash=hash_token(code),
        expires_at=now + timedelta(seconds=settings.OTP_TTL_SECONDS),
        max_attempts=settings.OTP_MAX_ATTEMPTS,
        resend_after=now + timedelta(seconds=settings.OTP_RESEND_COOLDOWN_SECONDS),
        ip=_client_ip(request),
    )
    _deliver_otp(challenge, code)
    audit.record(
        "auth.otp_requested",
        entity_type="otp",
        entity_id=challenge.pk,
        entity_label=target_norm,
        request=request,
    )
    exposed = code if settings.OTP_EXPOSE_CODE else None
    return challenge, exposed


def _deliver_otp(challenge: OTPChallenge, code: str) -> None:
    text = f"BuildHub код: {code}"
    try:
        if challenge.channel == OTPChallenge.Channel.SMS:
            from apps.notifications.sms import get_sms_adapter

            get_sms_adapter().send(challenge.target_normalized, text)
        else:
            from django.core.mail import send_mail

            send_mail(
                "BuildHub код",
                text,
                settings.DEFAULT_FROM_EMAIL,
                [challenge.target_normalized],
                fail_silently=True,
            )
    except Exception:  # pragma: no cover - delivery is best effort in dev
        pass


def verify_otp(
    purpose: str, target: str, code: str, *, channel: str = OTPChallenge.Channel.SMS, request=None
) -> OTPChallenge:
    target_norm = (
        normalize_phone(target) if channel == OTPChallenge.Channel.SMS else normalize_email(target)
    )
    challenge = (
        OTPChallenge.objects.filter(
            target_normalized=target_norm, purpose=purpose, consumed_at__isnull=True
        )
        .order_by("-created_at")
        .first()
    )
    if challenge is None:
        raise err.AppError("Код нодуруст аст.", code="otp_invalid", http_status=401)
    if challenge.is_blocked:
        raise err.AppError(
            "Кӯшишҳо аз ҳад зиёд; код баста шуд.", code="otp_blocked", http_status=429
        )
    if challenge.is_expired:
        raise err.AppError("Код муддаташ гузашт.", code="otp_expired", http_status=401)
    if hash_token(code) != challenge.code_hash:
        challenge.attempt_count += 1
        challenge.save(update_fields=["attempt_count", "updated_at"])
        audit.record(
            "auth.otp_failed",
            entity_type="otp",
            entity_id=challenge.pk,
            severity="warning",
            request=request,
        )
        if challenge.is_blocked:
            raise err.AppError(
                "Кӯшишҳо аз ҳад зиёд; код баста шуд.", code="otp_blocked", http_status=429
            )
        raise err.AppError("Код нодуруст аст.", code="otp_invalid", http_status=401)
    challenge.consumed_at = timezone.now()
    challenge.save(update_fields=["consumed_at", "updated_at"])
    audit.record("auth.otp_verified", entity_type="otp", entity_id=challenge.pk, request=request)
    return challenge


# --- TOTP -------------------------------------------------------------------
def setup_totp(user, *, request=None) -> tuple[str, str]:
    secret = pyotp.random_base32()
    TOTPDevice.objects.update_or_create(
        user=user,
        defaults={
            "secret_encrypted": encrypt_secret(secret),
            "confirmed": False,
            "recovery_code_hashes": [],
            "confirmed_at": None,
        },
    )
    uri = pyotp.TOTP(secret).provisioning_uri(name=user.email, issuer_name=settings.TOTP_ISSUER)
    audit.record(
        "auth.2fa_setup_started", actor=user, entity_type="user", entity_id=user.pk, request=request
    )
    return secret, uri


def confirm_totp(user, code: str, *, request=None) -> list[str]:
    device = getattr(user, "totp_device", None)
    if device is None:
        raise err.AppError("Аввал 2FA-ро оғоз кунед.", code="mfa_required", http_status=400)
    secret = decrypt_secret(device.secret_encrypted)
    if not pyotp.TOTP(secret).verify(code, valid_window=1):
        raise err.AppError("Рамз нодуруст.", code="otp_invalid", http_status=401)
    recovery = [generate_numeric_code(10) for _ in range(8)]
    device.confirmed = True
    device.confirmed_at = timezone.now()
    device.recovery_code_hashes = [hash_token(c) for c in recovery]
    device.save(update_fields=["confirmed", "confirmed_at", "recovery_code_hashes", "updated_at"])
    audit.record(
        "auth.2fa_enabled",
        actor=user,
        entity_type="user",
        entity_id=user.pk,
        severity="notice",
        request=request,
    )
    return recovery


def verify_totp(user, code: str) -> bool:
    device = getattr(user, "totp_device", None)
    if device is None or not device.confirmed:
        return False
    secret = decrypt_secret(device.secret_encrypted)
    if pyotp.TOTP(secret).verify(code, valid_window=1):
        device.last_used_at = timezone.now()
        device.save(update_fields=["last_used_at", "updated_at"])
        return True
    code_hash = hash_token(code)
    if code_hash in device.recovery_code_hashes:
        device.recovery_code_hashes = [h for h in device.recovery_code_hashes if h != code_hash]
        device.last_used_at = timezone.now()
        device.save(update_fields=["recovery_code_hashes", "last_used_at", "updated_at"])
        return True
    return False


def disable_totp(user, password: str, *, request=None) -> None:
    if not user.check_password(password):
        raise err.InvalidCredentials("Парол нодуруст.")
    device = getattr(user, "totp_device", None)
    if device is not None:
        device.delete()
    audit.record(
        "auth.2fa_disabled",
        actor=user,
        entity_type="user",
        entity_id=user.pk,
        severity="warning",
        request=request,
    )
