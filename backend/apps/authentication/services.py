"""Authentication services: staff login, JWT rotation (with reuse detection),
company selection, password change/reset, OTP and TOTP."""

from __future__ import annotations

import hashlib
import logging
from datetime import timedelta
from typing import TYPE_CHECKING
from urllib.parse import urlencode

import pyotp
from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.locale import DEFAULT_LOCALE, locale_for_recipient, normalize_locale
from apps.common.utils import (
    client_ip,
    generate_token,
    hash_token,
    normalize_email,
    normalize_phone,
    verify_token,
)
from apps.common.utils.security import generate_numeric_code

from .crypto import decrypt_secret, encrypt_secret
from .models import OTPChallenge, TOTPDevice, UserSession

if TYPE_CHECKING:
    from apps.companies.models import Company

User = get_user_model()

log = logging.getLogger("buildhub.auth")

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
def _token_claims(request, claims=None):
    """Claim-ҳои токени ҶОРӢ — аз аргумент ё аз ``request.auth``."""
    if claims is not None:
        return claims
    return getattr(request, "auth", None)


def is_support_session_token(claims) -> bool:
    """Оё токен ба сессияи дастгирӣ (impersonation) тааллуқ дорад?"""
    if not claims:
        return False
    getter = getattr(claims, "get", None)
    if getter is None:
        return False
    return bool(getter("impersonated") or getter("support_session_id"))


def select_company(
    user, company_id, *, session_id=None, claims=None, request=None
) -> tuple[str, Company]:
    """Токени НАВи access бо ``company_id``-и интихобшуда медиҳад.

    *** ЧАРО ТОКЕНИ СЕССИЯИ ДАСТГИРӢ ИН ҶО РАД МЕШАВАД ***

    Ин ҷо токени НАВ бо ``AccessToken.for_user(user)`` сохта мешуд ва танҳо
    ``company_id``/``session_id``/``family_id`` кӯчонида мешуданд. Claim-ҳои
    ``IMPERSONATION_CARRIED_CLAIMS`` (``impersonated``, ``act_sub``,
    ``support_session_id``) мепариданд — яъне як ``POST /auth/select-company/``
    токени сессияи дастгириро ба токени ОДДИИ корбари ҳадаф табдил медод.
    Пас аз он ҳамаи қулфҳо хомӯш буданд: ҳам ``enforce_impersonation_guard``,
    ҳам ``BlocksImpersonatedWrites`` маҳз аз claim-и ``impersonated`` оғоз
    мешаванд. Оператори дастгирӣ метавонист 2FA гузорад, парол иваз кунад ва
    ҳамаи сессияҳоро бандад — ва ҳеҷ як сабти аудит дигар тамғаи
    ``impersonation`` намегирифт.

    Танҳо КӮЧОНИДАНИ claim-ҳо (ҳамон тавре ки ``rotate_refresh`` мекунад)
    камбудии дуюмро мекушода мемонд: сессияи дастгирӣ ба ЯК ширкат баста
    мешавад (``SupportSession.company``) ва бо кӯчонидани claim оператор
    ҳамоно метавонист ба ширкати ДИГАРи ҳамон корбар гузарад — берун аз
    доираи иҷозатдодашуда ва берун аз он чи дар аудит навишта шудааст. Аз ин
    рӯ ин ҷо РАД мешавад: сессияи дастгирӣ ширкат иваз намекунад. Токени он
    аллакай ``company_id``-и ҳадафро дорад (``services_support`` онро ҳангоми
    оғоз мегузорад), бинобар ин ҳеҷ ҷараёни кории impersonation ба ин
    endpoint ниёз надорад.

    Ҷараёни МУҚАРРАРИИ корбари оддӣ (бе claim-и ``impersonated``) тамоман даст
    нахӯрдааст.
    """
    from apps.companies.models import Company
    from apps.memberships.models import Membership

    if is_support_session_token(_token_claims(request, claims)):
        raise err.SupportSessionRestricted(
            details={"reason": "restricted_action", "action": "select_company"}
        )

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


# --- password reset (Phase 16) ----------------------------------------------
#
# 【ЧАРО ``OTPChallenge``, НА ҶАДВАЛИ НАВИ «ТОКЕНИ БАРҚАРОРСОЗӢ»】
# Ҳамон қароре, ки ``Purpose.EMAIL_VERIFICATION`` дар Phase 11.2 гирифт
# (ниг. шарҳи он дар ``models.py``): ин ҷадвал АЛЛАКАЙ ҳар чизи лозимро
# дорад — hash-и сирр (матни хом ҳеҷ гоҳ нигоҳ дошта намешавад), мӯҳлат,
# ҳисоби кӯшишҳо, cooldown-и такрорфиристӣ ва канал. ``Purpose.PASSWORD_RESET``
# аз рӯзи migration-и 0001 эълон шуда буд ва то ин мавҷ ҳеҷ ҷо истифода
# намешуд — ин ҷо он ниҳоят соҳиб мегирад.
#
# 【ЧАРО СИРР ТОКЕНИ 32-БАЙТӢ АСТ, НА КОДИ 6-РАҚАМА】``request_otp``-и умумӣ
# коди рақамӣ месозад, зеро одам онро аз SMS кӯчонида менависад. Ин ҷо сирр
# дар ИСТИНОДИ почта меравад ва касе онро дастӣ намедарорад, бинобар ин
# энтропия ройгон аст. Фарқ амалӣ мешавад дар ҳамон ҷое, ки ``challenge_id``
# аз истинод меояд: бо коди 6-рақама ҳатто ҳадди панҷ кӯшиш ҳам таносуби
# нохуш медод, бо 256 бит бошад ҳадс тамоман маъно надорад.
#
# 【ЧАРО ҲАМ ``challenge_id``, ҲАМ ТОКЕН ДАР ИСТИНОД】Ҷустуҷӯ бо ID меравад,
# на бо «охирин challenge-и ин почта»: бо ID ҳисоби кӯшишҳо ба сатри ДУРУСТ
# мечаспад, вагарна ҳар кӯшиши нодуруст ба challenge-и бегона навишта мешуд.
# ``challenge_id`` худаш сирр нест, вале он ТАНҲО дар почта пайдо мешавад:
# ҷавоби дархост онро ҳеҷ гоҳ бармегардонад (ниг. ``request_password_reset``).
#
# 【ЧАРО САТРИ БАРҚАРОРСОЗӢ АЗ САТРИ ``/auth/otp/request/`` ҶУДО АСТ】
# Ин ҷудоӣ ҳамон чизест, ки дар нусхаи аввал НАБУД ва се камбудии ҷиддӣ дод.
# Endpoint-и оммавии ``/auth/otp/request/`` (``AllowAny``) метавонист бо
# ``purpose=password_reset`` сатр созад ва:
#   1. cooldown-и ҲАМОН почта ба он сатр мечаспид — ҳамла бо як дархост дар
#      ҳар 60 сония барқарорсозии қурбониро АБАДӢ мекушт (қурбонӣ «нома
#      фиристода шуд»-ро мебинад ва ҳеҷ нома намеояд);
#   2. ҳамон cooldown барои почтаи МАВҶУДА 429 ва барои мавҷуднабуда 200
#      медод — оракли пурраи «ҳаст/нест»;
#   3. code_hash-и он сатр hash-и коди 6-РАҚАМА буд, вале
#      ``/password/reset/confirm/`` онро қабул мекард — яъне ҳимояи 256-бита
#      амалан ба 10^6 бо панҷ кӯшиш меафтод.
# Аз ин рӯ ``Purpose.PASSWORD_RESET`` акнун ХУСУСӢ аст: онро танҳо
# ``request_password_reset`` месозад (ниг. ``PRIVATE_OTP_PURPOSES``), ва
# ``confirm_password_reset`` илова бар ин дарозии токенро низ месанҷад — то
# ҳатто сатри бо роҳи дигар пайдошуда бо коди кӯтоҳ кушода нашавад.

#: Purpose-ҳое, ки сарҳади ОММАВИИ ``/auth/otp/**`` ба онҳо ҳақ надорад.
#:
#: 【ЧАРО ИН ҶО, НА ТАНҲО ДАР SERIALIZER】Serializer қабати HTTP аст ва фардо
#: як view-и нав метавонад ҳамон ``request_otp``-ро бе он даъват кунад. Худи
#: сервис инвариантро нигоҳ медорад: сатре, ки ҳамлагар бе auth сохта
#: метавонад, ҳеҷ гоҳ набояд challenge-и барқарорсозии парол шавад.
PRIVATE_OTP_PURPOSES: frozenset[str] = frozenset({OTPChallenge.Purpose.PASSWORD_RESET})

#: Пешфарзҳои КОДӢ — тӯри эҳтиётӣ, на манбаи ҳақиқат.
#:
#: Қиматҳои амалкунанда аз ``config/settings`` меоянд
#: (``PASSWORD_RESET_TTL_SECONDS`` ва ғ.), то ops онҳоро бе deploy-и код
#: танзим карда тавонад. Ин рақамҳо танҳо вақте кор мекунанд, ки калид
#: тамоман набошад ё қимати бемаънӣ (сифр, матн) гирад.
#:
#: Мӯҳлат нисбат ба Django (3 шабонарӯз) кӯтоҳ аст: истинод дар қуттии почта
#: мемонад ва ҳар соати иловагӣ тирезаи истифодаи почтаи рабудашударо васеъ
#: мекунад. 30 дақиқа барои кушодани нома аз телефон бас аст.
PASSWORD_RESET_TTL_SECONDS_DEFAULT = 1800
#: Фосилаи ҳатмӣ байни ду фиристодан ба ҲАМОН почта.
#:
#: Ин қабат аз throttle-и HTTP ҶУДОСТ ва ҳадафи дигар дорад: throttle сатили
#: IP аст ва ботнет онро давр зада метавонад, вале ин ҷо калид худи ГИРАНДА
#: аст — яъне қуттии почтаи як одам ҳатто аз ҳазор IP бомбборон намешавад.
PASSWORD_RESET_COOLDOWN_SECONDS_DEFAULT = 60
#: Ҳадди кӯшиши токен барои ЯК challenge.
PASSWORD_RESET_MAX_ATTEMPTS_DEFAULT = 5

#: Ҳадди ақали дарозии токени барқарорсозӣ.
#:
#: 【ЧАРО ИН САНҶИШ ЛОЗИМ АСТ, АГАР ТОКЕНРО ХУДИ МО МЕСОЗЕМ】``generate_token(32)``
#: ҳамеша 43 аломат медиҳад, бинобар ин барои истиноди ҳақиқӣ ин шарт ҳеҷ гоҳ
#: кор намекунад. Вазифаи он дигар аст: он қабати ОХИРИН аст, ки challenge-и
#: бо КОДИ 6-РАҚАМА сохташударо (аз кадом роҳе ки бошад — migration-и кӯҳна,
#: fixture, хатои коди оянда) ҳамчун истиноди барқарорсозӣ қабул намекунад.
#: Санҷиш маҳз дар ҷои муқоисаи токен меистад, то кӯшиш ба ҳисоб гирифта
#: шавад ва рафтори «токени нодуруст» айнан як хел бошад.
PASSWORD_RESET_TOKEN_MIN_LENGTH = 32

#: Ҷавоби ЯГОНАИ дархост — новобаста аз он ки чунин корбар ҳаст ё не.
PASSWORD_RESET_REQUEST_MESSAGE = (
    "Агар ин e-mail дар система бошад, дастури барқарорсозии парол фиристода шуд."
)


def _password_reset_setting(name: str, default: int) -> int:
    """Танзими бутунсон аз settings бо тӯри эҳтиётии КОДӢ.

    ``getattr`` (на ``settings.NAME``) қасдан аст: агар калид дар як муҳити
    кӯҳна набошад, ҷараён бояд кор кунад, на бо ``AttributeError`` афтад.
    Қимати ғайримантиқӣ (0, манфӣ, матн) низ ба пешфарз бармегардад — «TTL=0»
    маънои истиноди фавран мурда дошт ва ҳеҷ гоҳ нияти оператор нест.
    """
    value = getattr(settings, name, None)
    try:
        parsed = int(value)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return default
    return parsed if parsed > 0 else default


def mask_email_for_audit(email: str) -> str:
    """``ahmad@example.com`` -> ``a***@example.com``.

    Аудити барқарорсозӣ бояд ба саволи «кӣ ва кай» ҷавоб диҳад, вале худи
    рӯйхати почтаҳоро НЕ: журнали аудитро доираи васеътари кормандон
    мехонанд, назар ба онҳое, ки ҳақи дидани маълумоти тамос доранд.
    """
    email = (email or "").strip()
    local, _, domain = email.partition("@")
    if not domain:
        return "***"
    return f"{local[:1]}***@{domain}"


def password_reset_url_base() -> str:
    """Асоси истиноди барқарорсозӣ — ТАНҲО аз ``PASSWORD_RESET_URL_BASE``.

    *** ЧАРО ДАРХОСТ ДАР ИН ҶО УМУМАН ИШТИРОК НАМЕКУНАД ***

    Нусхаи пешин ҳангоми набудани танзимот ба ``request.build_absolute_uri("/")``
    мефаромад ва даъво мекард, ки ``ALLOWED_HOSTS`` кофист. Ин ДУРУСТ НЕСТ:
    ``.env.example`` барои зерсоҳаҳои tenant wildcard-и ``.localhost`` дорад ва
    ҳамин гуна wildcard дар production низ ҳатмист. Яъне дархост бо
    ``Host: attacker-tenant.example.com`` аз ``ALLOWED_HOSTS`` мегузашт ва
    қурбонӣ номаи бо токени ҲАҚИҚӢ, вале бо host-и ҲАМЛАГАР мегирифт — як
    клик ва ҳисоб дасти каси дигар. Host сарлавҳаи клиент аст ва ҳеҷ гоҳ
    манбаи истиноди сирдор шуда наметавонад.

    Пас аз ин, ягона манбаи асос — танзимот аст: dev пешфарзи кориро мегирад
    (``base.py``), production бошад набудани калидро дар вақти ОҒОЗ мебандад
    (``production.py``, ҳамон намунаи ``PORTAL_ACTIVATION_URL_BASE``).
    """
    return str(getattr(settings, "PASSWORD_RESET_URL_BASE", "") or "").strip().rstrip("/")


def portal_password_reset_url_base() -> str:
    """Ҳамон асос, вале барои МУШТАРИИ портал — ``PORTAL_PASSWORD_RESET_URL_BASE``.

    Фолбэк ба асоси кормандӣ ҚАСДАН НЕСТ. Он «хуб» менамуд (линк ҳамеша ҳаст),
    вале маънои воқеиаш ин буд: агар ops калиди навро фаромӯш кунад, ҳар
    муштарӣ ба кабинети КОРМАНД мерафт ва ҳеҷ хато сабт намешуд — маҳз ҳамон
    навъи камбудӣ, ки ин мавҷ ислоҳ мекунад, танҳо аз тарафи дигар. Дар
    production набудани калид оғозро мебандад; дар dev пешфарзи корӣ ҳаст.
    """
    return str(getattr(settings, "PORTAL_PASSWORD_RESET_URL_BASE", "") or "").strip().rstrip("/")


def password_reset_url_base_for(user) -> str:
    """Асоси линк барои ҲАМИН корбар: кабинети корманд ё портали муштарӣ.

    *** ЧАРО ИНТИХОБ ДАР СЕРВЕР АСТ ***

    Форма набояд бипурсад «шумо корманд ҳастед ё муштарӣ». Ҷавоби корбар ҳеҷ
    чизро исбот намекунад, ва аз ин ҳам муҳимтар — ҳар шохаи КЛИЕНТӢ (ду тугма,
    ду масир, ду ҷавоб) роҳи «ин почта ҳаст»-ро аз роҳи «нест» ҷудо мекард.
    Сарҳад маҳз бо ҳамин як хосият зинда аст (ниг. ``request_password_reset``).

    *** ЧАРО ҲАРДУ ПУРСИШ ҲАМЕША ИҶРО МЕШАВАНД ***

    ``has_staff`` ва ``has_customer`` бе шохабандии кӯтоҳ ҳисоб мешаванд. Ин
    микрооптимизатсияи гумшуда нест, балки ҳамон қоидаи «ҳамаи роҳҳо як хел
    тамом мешаванд»: агар пурсиши дуюм танҳо барои муштариён мерафт, вақти
    ҷавоб ду синфи корбарро аз ҳам ҷудо мекард. Ин функсия дар ҳар ҳол ТАНҲО
    дар дохили шохаи «корбар вуҷуд дорад» даъват мешавад — яъне пас аз он ки
    ҷавоби ягона аллакай кафолат шудааст.

    *** ЧАРО ``all_objects`` ***

    ``Membership.objects`` мудири tenant-огоҳ аст ва дар дархости ОММАВИИ бе
    ``X-Company-ID`` ҳеҷ сатр намедид — интихоб ҳамеша ба асоси кормандӣ
    меафтод ва камбудии аслӣ барои муштарӣ бетағйир мемонд.
    """
    from apps.memberships.models import Membership, MemberType

    rows = list(Membership.all_objects.filter(user=user).values_list("member_type", flat=True))
    has_staff = any(value != MemberType.CUSTOMER for value in rows)
    has_customer = any(value == MemberType.CUSTOMER for value in rows)
    # Корбари БЕ узвият (масалан ҳисоби нав, ки ҳанӯз ба ҳеҷ ширкат наомадааст)
    # ба кабинети корманд меравад: маҳз аз он ҷо ӯ ба signup/даъват баргашта
    # метавонад, дар ҳоле ки портали муштарӣ бе профили муштарӣ ӯро ҳеҷ ҷо
    # намебарад.
    return (
        portal_password_reset_url_base()
        if has_customer and not has_staff
        else (password_reset_url_base())
    )


def _password_reset_link(challenge: OTPChallenge, raw_token: str, base: str) -> str:
    """``<base>?cid=…&token=…`` ё сатри холӣ, агар асос танзим нашуда бошад.

    ``base`` аргумент аст, на хониши танзимот: аз Phase 19 ду асос вуҷуд дорад
    (корманд/муштарӣ) ва интихобро ``password_reset_url_base_for`` мекунад.

    ``urlencode`` муҳофизати иловагист: токен аллакай ``token_urlsafe`` аст,
    вале ин ягона ҷои сохтани URL мемонад ва набояд ба шакли манбаъ такя кунад
    (ҳамон қарори ``portal.services_customer.build_activation_url``).
    """
    if not base:
        return ""
    separator = "&" if "?" in base else "?"
    query = urlencode({"cid": str(challenge.pk), "token": raw_token})
    return f"{base}{separator}{query}"


#: Матни номаи БАРҚАРОРСОЗӢ дар ҳар се забони маҳсулот.
#:
#: *** ЧАРО ЛУҒАТ, НА ЯК САТРИ ТОҶИКӢ ***
#: То ин ҷо ҳам ин нома ва ҳам номаи OTP матни ТАНҲО тоҷикӣ доштанд, дар ҳоле
#: ки ``User.preferred_language`` аллакай се қимат дорад ва ``/crm/meta/*``
#: ҳамон корбарро бо забони ӯ ҷавоб медиҳад. Яъне корбари русзабон
#: интерфейсро бо забони худ мебинад, вале дар қуттии почта матни бегона
#: мегирад — маҳз дар лаҳзае, ки ӯ ба система ворид шуда НАМЕТАВОНАД ва ҳеҷ
#: роҳи дигари фаҳмиш надорад.
#:
#: 【ЧАРО РЕЕСТРИ ``notifications.templates`` НЕ】Он реестр ба ``EmailTemplate``-и
#: ШИРКАТ баста аст, вале сарҳади аутентификатсия ширкатро умуман намедонад:
#: корбар метавонад узви чанд ширкат бошад ё ҳанӯз ҳеҷ яке (даъвати
#: қабулнашуда). Ҳамон қарори ``portal.notifications.INVITE_EMAIL_TEXTS``:
#: се сатри константа дар ҷои даъват.
PASSWORD_RESET_EMAIL_TEXTS: dict[str, tuple[str, str]] = {
    "tg": (
        "BuildHub — барқарорсозии парол",
        "Салом!\n\n"
        "Барои ҳисоби BuildHub дархости барқарорсозии парол қабул шуд.\n"
        "Барои гузоштани пароли нав ба ин истинод гузаред:\n\n"
        "{link}\n\n"
        "Истинод {minutes} дақиқа эътибор дорад ва ТАНҲО ЯК БОР кор мекунад.\n"
        "Агар шумо дархост накарда бошед, ин номаро нодида гиред — "
        "пароли шумо бетағйир мемонад.\n",
    ),
    "ru": (
        "BuildHub — восстановление пароля",
        "Здравствуйте!\n\n"
        "Для вашей учётной записи BuildHub запрошено восстановление пароля.\n"
        "Чтобы задать новый пароль, перейдите по ссылке:\n\n"
        "{link}\n\n"
        "Ссылка действует {minutes} мин. и срабатывает ТОЛЬКО ОДИН раз.\n"
        "Если запрос отправляли не вы, просто проигнорируйте письмо — "
        "пароль останется прежним.\n",
    ),
    "en": (
        "BuildHub — password reset",
        "Hello,\n\n"
        "A password reset was requested for your BuildHub account.\n"
        "Follow this link to set a new password:\n\n"
        "{link}\n\n"
        "The link is valid for {minutes} min and works ONCE only.\n"
        "If you did not request it, just ignore this email — "
        "your password stays unchanged.\n",
    ),
}

#: Матни рамзи якдафъаина. Ҳамон матн ба SMS низ меравад, бинобар ин он
#: ҚАСДАН кӯтоҳ аст: як ҷумла, бе саловот ва бе истинод.
OTP_TEXTS: dict[str, tuple[str, str]] = {
    "tg": ("BuildHub — рамзи тасдиқ", "Рамзи BuildHub: {code}"),
    "ru": ("BuildHub — код подтверждения", "Код BuildHub: {code}"),
    "en": ("BuildHub — verification code", "BuildHub code: {code}"),
}


def _locale_for_target(channel: str, target_normalized: str) -> str:
    """Забони соҳиби ин почта/телефон — ё забони пешфарзи маҳсулот.

    *** ЧАРО ИН ҶУСТУҶӮ ОРАКЛИ МАВҶУДИЯТ НАМЕСОЗАД ***

    Дархост БЕҚАЙД аз он иҷро мешавад, ки корбар ҳаст ё не: ҳамон як
    ``filter().first()`` дар ҳарду роҳ, ва натиҷаи ``None`` ба ҳамон
    ``DEFAULT_LOCALE`` мебарад. Ба клиент ҳеҷ фарқе намерасад — на дар матн,
    на дар вақт, зеро худи нома дар ҳарду ҳолат бо ҳамон қолаб сохта мешавад.

    ``channel`` майдонро интихоб мекунад: ``target_normalized`` барои SMS
    рақами НОРМАЛИЗОНИДАШУДА аст, бинобар ин ``phone_normalized`` пурсида
    мешавад, на ``phone`` (майдони ХОМ, ки корбар онро бо ҳар шакл менависад —
    ``+992 90 123-45-67``). Ҷустуҷӯ дар майдони нодуруст ҳамеша холӣ мебуд ва
    забон хомӯшона ба ``tg`` мефаромад — яъне камбудӣ ноаён мемонд.
    """
    field = "phone_normalized" if channel == OTPChallenge.Channel.SMS else "email"
    user = User.objects.filter(**{field: target_normalized}).first()
    return locale_for_recipient(user=user)


def _deliver_password_reset(
    challenge: OTPChallenge, raw_token: str, base: str, locale: str | None = None
) -> None:
    """Номаи барқарорсозиро ПАС АЗ commit мефиристад — ҳеҷ гоҳ истисно намепартояд.

    *** ЧАРО ``on_commit`` ***

    Ду сабаб, ва ҳарду ҷиддӣ. Якум — дурустӣ: мактуб ФАКТи анҷомёфтаро эълон
    мекунад ва баргардонида намешавад, бинобар ин он набояд дохили транзаксия
    равад (ҳамон далели ``notifications.templates.send_email_after_commit``);
    rollback-и баъдӣ challenge-ро нест мекард, вале нома аллакай рафта буд.
    Дуюм — оракли ВАҚТ: SMTP-и синхронӣ дар дохили транзаксия роҳи «почта
    ҳаст»-ро аз роҳи «нест» бо садҳо миллисония ҷудо мекард ва ҳамлагар
    мавҷудияти ҳисобро на аз матни ҷавоб, балки аз соат мехонд.

    *** ЧАРО НАБУДАНИ АСОС ХАТО НАМЕПАРТОЯД ***

    ``portal.services_customer.activation_url_base`` дар ҳамин ҳолат 503
    мепартояд — он ҷо ин дуруст аст, зеро корманди даъваткунанда бояд хабар
    гирад. Ин ҷо айнан баръакс: истисно ТАНҲО дар роҳи «корбар вуҷуд дорад»
    рух медод, яъне 503 барои почтаи мавҷуда ва 200 барои мавҷуднабуда —
    оракли комил. Аз ин рӯ ин ҷо танҳо ``log.error`` мемонад: онро оператор
    мебинад, ҳамлагар не.
    """
    link = _password_reset_link(challenge, raw_token, base)
    if not link:
        log.error(
            "password_reset_url_base_missing",
            extra={
                "event": "password_reset_url_base_missing",
                "setting": "PASSWORD_RESET_URL_BASE|PORTAL_PASSWORD_RESET_URL_BASE",
                "challenge_id": str(challenge.pk),
            },
        )
        return

    minutes = max(int((challenge.expires_at - timezone.now()).total_seconds()) // 60, 1)
    code = normalize_locale(locale) or DEFAULT_LOCALE
    subject, template = PASSWORD_RESET_EMAIL_TEXTS[code]
    body = template.format(link=link, minutes=minutes)
    recipient = challenge.target_normalized
    transaction.on_commit(lambda: _send_password_reset_mail(recipient, subject, body))


def _send_password_reset_mail(recipient: str, subject: str, body: str) -> None:
    """Худи фиристодан — ҳеҷ гоҳ истисно намепартояд.

    Хатои SMTP набояд ба клиент бирасад: ҷавоби «ноком» барои почтаи мавҷуда
    ва ҷавоби «хуб» барои почтаи мавҷуднабуда маҳз ҳамон фарқест, ки формаро
    ба абзори санҷиши мавҷудияти корбар табдил медиҳад. Дар ``on_commit``
    истисно ба ҳар ҳол ба клиент намерасад, вале log-и возеҳ мемонад.
    """
    from django.core.mail import send_mail

    try:
        send_mail(
            subject,
            body,
            settings.DEFAULT_FROM_EMAIL,
            [recipient],
            fail_silently=True,
        )
    except Exception:  # pragma: no cover - таҳвил ҳамеша best effort аст
        log.warning("password_reset_mail_failed", extra={"event": "password_reset_mail_failed"})


def request_password_reset(email: str, *, request=None) -> None:
    """Истиноди барқарорсозиро мефиристад — БЕ ҳеҷ аломати мавҷудияти корбар.

    *** ҚОИДАИ ЯКУМ: ҲАМАИ РОҲҲО ЯК ХЕЛ ТАМОМ МЕШАВАНД ***

    Функсия ҳамеша ``None`` бармегардонад ва ҳеҷ гоҳ истисно намепартояд —
    на барои почтаи ношинос, на барои ҳисоби хомӯшшуда, на ҳангоми cooldown.
    Маҳз cooldown ҷои хатарноктарин буд: агар он ``RateLimited`` мепартофт,
    дархости дуюм барои почтаи МАВҶУДА 429 медод ва барои почтаи МАВҶУДНАБУДА
    200 — яъне форма бо ду клик рӯйхати муштариёни ширкатро ошкор мекард.

    *** ҚОИДАИ ДУЮМ: ИСТИНОДҲОИ ПЕШИН МЕМИРАНД ***

    Ҳамон қоидаи ``invite_customer``: challenge-и қаблии ҳамон почта масраф
    карда мешавад, то дар як вақт ЯК истиноди зинда бошад.

    *** ҚОИДАИ СЕЮМ: АУДИТ ҲАМ ОРАКЛ НАШАВАД ***

    Пештар ду action-и ҷудогона навишта мешуд
    (``…_requested`` бо ``actor``/``entity_id`` ва ``…_requested_unknown`` бе
    онҳо). Фарқи ҳамин ду сатр барои ҳар хонандаи журнали аудит кофӣ буд, ки
    рӯйхати почтаҳои МАВҶУДАро ҷудо кунад — яъне ҳамон ҳисобкунӣ, танҳо аз
    дари дигар. Акнун ҳарду роҳ ЯК action бо ҳадафи ниқобшуда менависанд ва
    ``actor``/``entity_id`` умуман истифода намешаванд.
    """
    target = normalize_email(email or "")
    if not target:
        return

    now = timezone.now()
    ttl = _password_reset_setting("PASSWORD_RESET_TTL_SECONDS", PASSWORD_RESET_TTL_SECONDS_DEFAULT)
    cooldown = _password_reset_setting(
        "PASSWORD_RESET_COOLDOWN_SECONDS", PASSWORD_RESET_COOLDOWN_SECONDS_DEFAULT
    )
    max_attempts = _password_reset_setting(
        "PASSWORD_RESET_MAX_ATTEMPTS", PASSWORD_RESET_MAX_ATTEMPTS_DEFAULT
    )

    # 【ЧАРО ТОКЕН ПЕШ АЗ ҲАР ШОХА СОХТА МЕШАВАД】Ин ягона кори ҳисоббари роҳи
    # «почта ҳаст» буд, ки роҳи «нест» онро надошт. Фарқ хурд менамояд, вале
    # маҳз чунин фарқҳо оракли ВАҚТ месозанд; ҳоло ҳарду роҳ айнан ҳамон
    # ``token_urlsafe`` + ``sha256``-ро иҷро мекунанд ва натиҷаи истифоданашуда
    # партофта мешавад.
    raw_token = generate_token(32)
    code_hash = hash_token(raw_token)

    outstanding = OTPChallenge.objects.filter(
        target_normalized=target,
        purpose=OTPChallenge.Purpose.PASSWORD_RESET,
    ).order_by("-created_at")

    last = outstanding.first()
    if last is not None and last.resend_after and last.resend_after > now:
        # Cooldown — барои клиент хомӯшона (ҳеҷ нома, ҳеҷ хато, ҳамон 200),
        # вале НА барои оператор: бе ин сатр дастгирӣ ҳеҷ роҳи фаҳмидани
        # «чаро нома наомад»-ро надошт. PII нест — на почта, на токен;
        # ``challenge_id`` бо log ҳамон сатрро ёфтан мумкин аст.
        log.info(
            "password_reset_cooldown",
            extra={
                "event": "password_reset_cooldown",
                "challenge_id": str(last.pk),
                "retry_after_seconds": int((last.resend_after - now).total_seconds()),
            },
        )
        return

    # Аудит ПЕШ аз шоха ва бо ҳамон майдонҳо — ниг. «ҚОИДАИ СЕЮМ» дар боло.
    audit.record(
        "auth.password_reset_requested",
        entity_type="user",
        # На токен, на почтаи пурра — ниг. ``mask_email_for_audit``.
        entity_label=mask_email_for_audit(target),
        severity="notice",
        request=request,
    )

    user = User.objects.filter(email=target, is_active=True).first()
    if user is None:
        # Ҳисоб нест ё хомӯш аст. Ҳеҷ challenge, ҳеҷ нома — ва ҳамон ҷавоб.
        return

    with transaction.atomic():
        outstanding.filter(consumed_at__isnull=True).update(consumed_at=now, updated_at=now)
        challenge = OTPChallenge.objects.create(
            purpose=OTPChallenge.Purpose.PASSWORD_RESET,
            channel=OTPChallenge.Channel.EMAIL,
            target_normalized=target,
            code_hash=code_hash,
            expires_at=now + timedelta(seconds=ttl),
            max_attempts=max_attempts,
            resend_after=now + timedelta(seconds=cooldown),
            ip=_client_ip(request),
        )
        # Асос МАҲЗ ин ҷо ҳисоб мешавад — дар дохили шохаи «корбар вуҷуд
        # дорад», ки аллакай пас аз ҷавоби ягона меистад.
        _deliver_password_reset(
            challenge,
            raw_token,
            password_reset_url_base_for(user),
            locale_for_recipient(user=user),
        )


def _load_reset_challenge(challenge_id) -> OTPChallenge:
    """Challenge-и барқарорсозиро меёбад ё хатои ЯКХЕЛА мепартояд."""
    challenge = OTPChallenge.objects.filter(
        pk=challenge_id,
        purpose=OTPChallenge.Purpose.PASSWORD_RESET,
        channel=OTPChallenge.Channel.EMAIL,
    ).first()
    if challenge is None:
        raise err.AppError("Истинод нодуруст аст.", code="otp_invalid", http_status=401)
    if challenge.is_blocked:
        raise err.AppError(
            "Кӯшишҳо аз ҳад зиёд; истинод баста шуд.", code="otp_blocked", http_status=429
        )
    if challenge.is_consumed:
        # Истифодашуда ва «умуман набуда» ЯК хато медиҳанд: фарқи онҳо ба
        # ҳамла хабар медод, ки ин challenge воқеан вуҷуд дошт.
        raise err.AppError("Истинод нодуруст аст.", code="otp_invalid", http_status=401)
    if challenge.is_expired:
        raise err.AppError("Мӯҳлати истинод гузашт.", code="otp_expired", http_status=401)
    return challenge


def confirm_password_reset(challenge_id, token: str, new_password: str, *, request=None):
    """Токенро масраф мекунад, пароли навро мегузорад ва сессияҳоро мебандад.

    *** ЧАРО МАСРАФ БО ``UPDATE ... WHERE consumed_at IS NULL`` ***

    Якдафъаинагӣ бо ``if challenge.is_consumed`` кафолат дода намешавад: ду
    дархости ҳамзамон (ду клик рӯи ҳамон истинод) ҳарду шартро гузашта,
    ҳарду паролро мегузоштанд. Дар ин ҷо ҷумлаи шартии базавӣ қулф аст — маҳз
    ЯК дархост ``updated == 1`` мегирад ва боқимонда хатои оддии «истинод
    нодуруст» мебинанд.

    *** ЧАРО ПАРОЛИ СУСТ ТОКЕНРО НАМЕСӮЗОНАД ***

    Тасдиқи парол ПЕШ аз масраф меравад. Вагарна корбаре, ки «12345»-ро
    навишт, истиноди худро гум мекард ва маҷбур мешуд аз нав аз почта оғоз
    кунад — ҷазо барои хатои беозор.
    """
    challenge = _load_reset_challenge(challenge_id)

    # Токени кӯтоҳ ҳатто ҳисоб карда намешавад — ниг.
    # ``PASSWORD_RESET_TOKEN_MIN_LENGTH``. Санҷиш дар ҲАМИН ҷо (дохили шарти
    # муқоиса) аст, то рафтор бо «токени нодуруст» комилан як хел бошад:
    # ҳамон 401, ҳамон ``attempt_count += 1``, ҳамон бастани сатр пас аз
    # ``max_attempts``. Ҷои дигар (масалан serializer) 400 медод ва шакли
    # ҷавобро аз рӯи мазмуни токен фарқ мекард.
    if len(token or "") < PASSWORD_RESET_TOKEN_MIN_LENGTH or not verify_token(
        token or "", challenge.code_hash
    ):
        challenge.attempt_count += 1
        challenge.save(update_fields=["attempt_count", "updated_at"])
        audit.record(
            "auth.password_reset_failed",
            entity_type="otp",
            entity_id=challenge.pk,
            entity_label=mask_email_for_audit(challenge.target_normalized),
            severity="warning",
            request=request,
        )
        if challenge.is_blocked:
            raise err.AppError(
                "Кӯшишҳо аз ҳад зиёд; истинод баста шуд.", code="otp_blocked", http_status=429
            )
        raise err.AppError("Истинод нодуруст аст.", code="otp_invalid", http_status=401)

    user = User.objects.filter(email=challenge.target_normalized, is_active=True).first()
    if user is None:
        # Ҳисоб пас аз фиристодани нома хомӯш шуд ё почтаро иваз кард.
        raise err.AppError("Истинод нодуруст аст.", code="otp_invalid", http_status=401)

    try:
        validate_password(new_password, user=user)
    except DjangoValidationError as exc:
        raise err.ValidationError(
            "Пароли нав талаботро қонеъ намекунад.",
            details=[
                {"field": "new_password", "code": "invalid", "message": m} for m in exc.messages
            ],
        ) from exc

    now = timezone.now()
    consumed = OTPChallenge.objects.filter(pk=challenge.pk, consumed_at__isnull=True).update(
        consumed_at=now, updated_at=now
    )
    if not consumed:  # pragma: no cover — танҳо мусобиқаи ҳамзамон
        raise err.AppError("Истинод нодуруст аст.", code="otp_invalid", http_status=401)

    user.set_password(new_password)
    user.save(update_fields=["password"])
    # Ҳамон сиёсати ``change_password``: пароли нав маънои «дастгоҳҳои кӯҳна
    # берун» дорад. Ин ҷо он ҳатто муҳимтар аст — сабаби маъмулии
    # барқарорсозӣ маҳз он аст, ки касе ба ҳисоб дастрасӣ гирифтааст.
    UserSession.objects.filter(user=user, revoked_at__isnull=True).update(
        revoked_at=now, revoke_reason="password_reset"
    )
    # *** ЧАРО SETUP-и НОТАМОМИ 2FA ИН ҶО ТОЗА МЕШАВАД ***
    #
    # Барқарорсозии парол роҳи ОХИРИНи корбар аст. Сатри ``TOTPDevice``-и
    # ``confirmed=False`` (ё сирри pending-и оғозкардаи каси дигар) метавонад
    # маҳз ҳамин роҳро банд кунад: пас аз гузоштани пароли нав корбар боз ба
    # ҳамон ҷараёни нимкора мерасид. Дастгоҳи ТАСДИҚШУДА қасдан даст нарасида
    # мемонад — вагарна як истиноди почта 2FA-ро хомӯш мекард ва тамоми
    # маънои омили дуюм гум мешуд.
    TOTPDevice.objects.filter(user=user, confirmed=False).delete()
    TOTPDevice.objects.filter(user=user, confirmed=True).exclude(
        pending_secret_encrypted=""
    ).update(pending_secret_encrypted="", updated_at=now)
    audit.record(
        "auth.password_reset_completed",
        actor=user,
        entity_type="user",
        entity_id=user.pk,
        entity_label=mask_email_for_audit(user.email),
        severity="warning",
        request=request,
    )
    return user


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
def _reject_private_purpose(purpose: str) -> None:
    """Purpose-и ХУСУСӢ аз ҷараёни умумии OTP берун аст.

    ``request_otp`` ва ``verify_otp`` ҳарду сарҳади ``AllowAny`` доранд ва
    ҳарду бо ҷуфти ``target + purpose`` кор мекунанд. Барои
    ``password_reset`` ин маънои дастрасии пурраи бегона ба сатрҳои
    барқарорсозии ҳар почтаро дошт:

    * ``request_otp`` сатри «худӣ»-и қурбониро месохт ва cooldown-и ӯро
      мебаст (DoS-и абадӣ) ва бо 429/200 мавҷудияти ҳисобро ошкор мекард;
    * ``verify_otp`` challenge-и ҲАҚИҚИИ қурбониро меёфт ва бо панҷ рамзи
      тасодуфӣ онро ``otp_blocked`` мекард — яъне истиноди воқеии почтаи ӯ
      пеш аз кушодани нома мемурд.

    Хато ба ҳадаф вобаста НЕСТ (танҳо ба худи ``purpose``), бинобар ин он
    ягон аломати мавҷудияти корбар намедиҳад.
    """
    if purpose in PRIVATE_OTP_PURPOSES:
        raise err.ValidationError(
            "Ин намуди рамз аз ин ҷо дастрас нест.",
            details=[{"field": "purpose", "code": "invalid", "message": "Purpose дастнорас аст."}],
        )


def request_otp(purpose: str, channel: str, target: str, *, request=None):
    _reject_private_purpose(purpose)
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
    """Рамзро мефиристад — best effort, вале ҲЕҶ ГОҲ хомӯш НЕ.

    *** ЧАРО ИН ҶО ЛОГ ПАЙДО ШУД (Phase 19) ***

    Нусхаи пешин ``except Exception: pass`` дошт ва ``send_mail`` -ро бо
    ``fail_silently=True`` даъват мекард, БЕ хондани натиҷа. Яъне се ҳолати
    тамоман гуногун — «фиристода шуд», «SMTP ҷавоб надод» ва «adapter истисно
    партофт» — айнан як натиҷа медоданд: ҳеҷ чиз. ``request_otp`` дар ҳар ҳол
    ``auth.otp_requested``-ро сабт мекард ва 200 бармегардонд.

    Оқибати амалӣ: хомӯшии gateway маънои «ҳеҷ кас ворид шуда наметавонад»-ро
    дорад, ва ops ЯГОН сигнал надошт — на хато, на метрика, на сатри журнал.
    Маҳз ҳамин синфи камбудӣ дар Phase 18 барои мактуби ДАЪВАТ ошкоро ислоҳ
    шуда буд (``apps/notifications/tasks.send_invitation_email``), вале роҳи
    OTP аз назар афтода буд. Ин ҷо ҳамон намуна такрор мешавад, на нусхаи нав.

    *** ЧАРО ИСТИСНО ҲАМОНО ФУРӮ БУРДА МЕШАВАД ***

    Партофтани он ҷавоби сарҳадро ба ҳолати таҳвил мебаст. Барои
    ``request_password_reset`` ин рост оракли ҳисобкунии корбар мешуд (503
    барои почтаи мавҷуда, 200 барои мавҷуднабуда) ва барои ``otp/request/``
    вуруди корбарро дар ҳар нокомии муваққатии gateway мешикаст. Ҳақиқат ба
    ЖУРНАЛ меравад — онро оператор мебинад, ҳамлагар не.

    *** ЧАРО ДАР ЖУРНАЛ НА ГИРАНДА ҲАСТ ВА НА РАМЗ ***

    ``challenge_id`` барои ташхис кофист ва ҳамон қоидаи
    ``password_reset_cooldown``-ро нигоҳ медорад: журнали кориро доираи васеи
    кормандон мехонад, ва он набояд ба рӯйхати почта/телефон табдил ёбад.
    """
    locale = _locale_for_target(challenge.channel, challenge.target_normalized)
    subject, template = OTP_TEXTS[locale]
    text = template.format(code=code)
    is_sms = challenge.channel == OTPChallenge.Channel.SMS
    try:
        if is_sms:
            from apps.notifications.sms import get_sms_adapter

            # ``SmsAdapter.send`` -> ``bool``; adapter-и берунӣ метавонад
            # ``None`` диҳад, бинобар ин натиҷа ошкоро ба ``bool`` бурда
            # мешавад — вагарна ҳар adapter-и бе ``return`` «ноком» мешуд.
            delivered = bool(get_sms_adapter().send(challenge.target_normalized, text))
        else:
            from django.core.mail import send_mail

            delivered = bool(
                send_mail(
                    subject,
                    text,
                    settings.DEFAULT_FROM_EMAIL,
                    [challenge.target_normalized],
                    fail_silently=True,
                )
            )
    except Exception:  # pragma: no cover - таҳвил ҳамеша best effort аст
        log.exception(
            "otp_delivery_failed",
            extra={
                "event": "otp_delivery_failed",
                "challenge_id": str(challenge.pk),
                "channel": "sms" if is_sms else "email",
                "purpose": str(challenge.purpose),
            },
        )
        return
    if not delivered:
        # `fail_silently=True` истисно намепартояд ва танҳо `0` бармегардонад —
        # маҳз ин ҷо «фиристода шуд»-и дурӯғ таваллуд мешуд.
        log.error(
            "otp_not_delivered",
            extra={
                "event": "otp_not_delivered",
                "challenge_id": str(challenge.pk),
                "channel": "sms" if is_sms else "email",
                "purpose": str(challenge.purpose),
            },
        )


def verify_otp(
    purpose: str, target: str, code: str, *, channel: str = OTPChallenge.Channel.SMS, request=None
) -> OTPChallenge:
    _reject_private_purpose(purpose)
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
def setup_totp(user, *, password: str | None = None, request=None) -> tuple[str, str]:
    """Ҷараёни танзими TOTP-ро оғоз мекунад ва сирри НАВи ТАСДИҚНАШУДА медиҳад.

    *** ЧАРО ИН ҶО ПАРОЛ ТАЛАБ МЕШАВАД ***

    Нусхаи пештара сатри дастгоҳро ҶОЙ БА ҶОЙ менавишт
    (``update_or_create(confirmed=False, recovery_code_hashes=[])``). Барои
    корбари бе 2FA ин дуруст буд, вале барои корбари ТАСДИҚШУДА ин як роҳи
    пурраи ХОМӮШ КАРДАНИ 2FA бе ҳеҷ эътимоднома буд: як ``POST`` бо танҳо
    access-токен (ҳатто токени КӮҲНА, ки то фаъол шудани 2FA гирифта шуда буд)
    ``confirmed``-ро ба ``False`` мебурд, ``confirmed_at``-ро тоза мекард ва
    ҳашт рамзи барқарорсозиро нест мекард — вуруди навбатӣ дигар
    ``mfa_required`` намедод.

    Ҳоло иваз кардани дастгоҳи ФАЪОЛ ҳамон эътимодномаеро мехоҳад, ки
    ``disable_totp`` талаб мекунад — паролро. Ин қасдан симметрия аст: ҳарду
    амал натиҷаи амниятии ЯКХЕЛА доранд (дастгоҳи кӯҳна дигар кор намекунад),
    бинобар ин нархи онҳо низ бояд якхела бошад.

    *** ЧАРО СИРР БА ``pending_secret_encrypted`` МЕРАВАД ***

    Танҳо талаби парол кофӣ нест: setup-и НИМКОРА (парол дуруст, вале корбар
    ``confirm``-ро иҷро накард — саҳифа баста шуд, телефон гум шуд) ҳамоно 2FA-и
    кориро мекушт. Сирри нав то ``confirm_totp``-и МУВАФФАҚ дар майдони pending
    мехобад ва дастгоҳи фаъол даст нарасида мемонад.
    """
    device = getattr(user, "totp_device", None)
    replacing = device is not None and device.confirmed
    if replacing and not user.check_password(password or ""):
        raise err.InvalidCredentials("Парол нодуруст.")

    secret = pyotp.random_base32()
    if device is None:
        device = TOTPDevice.objects.create(
            user=user,
            secret_encrypted="",
            pending_secret_encrypted=encrypt_secret(secret),
        )
    else:
        device.pending_secret_encrypted = encrypt_secret(secret)
        device.save(update_fields=["pending_secret_encrypted", "updated_at"])
    uri = pyotp.TOTP(secret).provisioning_uri(name=user.email, issuer_name=settings.TOTP_ISSUER)
    audit.record(
        "auth.2fa_setup_started",
        actor=user,
        entity_type="user",
        entity_id=user.pk,
        # Иваз кардани дастгоҳи ТАСДИҚШУДА пастшавии эҳтимолии амният аст —
        # он бо ҳамон вазни ``auth.2fa_disabled`` сабт мешавад, на ҳамчун
        # амали муқаррарии «корбар 2FA-ро насб карда истодааст».
        severity="warning" if replacing else "info",
        request=request,
    )
    return secret, uri


def confirm_totp(user, code: str, *, request=None) -> list[str]:
    """Рамзро месанҷад ва ТАНҲО пас аз он сирри pending-ро фаъол мекунад."""
    device = getattr(user, "totp_device", None)
    if device is None:
        raise err.AppError("Аввал 2FA-ро оғоз кунед.", code="mfa_required", http_status=400)
    # Фолбэк ба сирри фаъол қасдан аст: сатрҳое, ки пеш аз ин ислоҳ ё аз
    # ҷараёни seed сохта шудаанд, ``pending``-и худро надоранд ва бояд ҳамоно
    # тасдиқ шаванд.
    pending = device.pending_secret_encrypted or ""
    source = pending or device.secret_encrypted
    if not source:
        raise err.AppError("Аввал 2FA-ро оғоз кунед.", code="mfa_required", http_status=400)
    secret = decrypt_secret(source)
    if not pyotp.TOTP(secret).verify(code, valid_window=1):
        raise err.AppError("Рамз нодуруст.", code="otp_invalid", http_status=401)
    recovery = [generate_numeric_code(10) for _ in range(8)]
    was_confirmed = device.confirmed
    device.secret_encrypted = source
    device.pending_secret_encrypted = ""
    device.confirmed = True
    device.confirmed_at = timezone.now()
    device.recovery_code_hashes = [hash_token(c) for c in recovery]
    device.save(
        update_fields=[
            "secret_encrypted",
            "pending_secret_encrypted",
            "confirmed",
            "confirmed_at",
            "recovery_code_hashes",
            "updated_at",
        ]
    )
    audit.record(
        "auth.2fa_enabled",
        actor=user,
        entity_type="user",
        entity_id=user.pk,
        # Иваз кардани дастгоҳи аллакай фаъол — ҳодисаи баландтари амниятӣ.
        severity="warning" if was_confirmed and pending else "notice",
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
