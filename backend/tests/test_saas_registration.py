"""Phase 11.2 — бақайдгирии худхизматии ширкат ва тасдиқи email.

Ин файл се сарҳадро месанҷад:

1. **Атомият (§4).** Signup ҳашт амали гуногунро дар бар мегирад; агар қадами
   ОХИРИН афтад, ҳеҷ корбар ва ҳеҷ ширкат намемонад. Маҳз ҳамин тест роҳи
   «ширкати бе соҳиб»-ро мебандад.
2. **Идемпотентӣ (§32).** Ду дархост бо ҳамон ``Idempotency-Key`` як tenant
   месозанд. То Phase 11 маҳдудияти ягонагӣ барои сатрҳои БЕ ширкат умуман
   кор намекард (``NULL != NULL``) — ниг. ``uq_idempotency_global_scope_key``.
   Аз Phase 19 такрор баданро НАМЕГИРАД, балки 409
   ``idempotency_secret_not_replayable``: ҷавоби signup JWT-и зинда дорад ва
   он дигар дар ҷадвали идемпотентӣ нигоҳ дошта намешавад.
3. **Дарвозаи мулоими тасдиқи email.** То тасдиқ ТАНҲО даъвати одамони нав
   баста мемонад; ҳамаи ҳалқаҳои дигар кушоданд.
"""

from __future__ import annotations

import json
from datetime import timedelta

import pytest
from django.core.cache import cache as django_cache
from django.core.management import call_command
from django.utils import timezone

from apps.accounts.models import User
from apps.authentication.models import OTPChallenge
from apps.common import exceptions as err
from apps.common.api.errors import DEFAULT_HTTP_STATUS, ErrorCode
from apps.common.throttling import SAAS_SCOPES, ThrottleScope
from apps.companies.models import Company
from apps.companies.models_onboarding import CompanyOnboarding
from apps.memberships.models import Membership
from apps.subscriptions.models import Plan, Subscription, SubscriptionEvent

pytestmark = [pytest.mark.django_db, pytest.mark.api]

SIGNUP_URL = "/api/v1/signup/"
VERIFY_URL = "/api/v1/signup/verify-email/"
RESEND_URL = "/api/v1/signup/resend-verification/"
INVITE_URL = "/api/v1/invitations/"

#: Кодҳои нави Phase 11.2–11.3 (§12-и супориш) бо статуси интизорӣ.
SIGNUP_ERROR_CODES: dict[str, int] = {
    "signup_email_taken": 409,
    "signup_slug_taken": 409,
    "signup_plan_invalid": 422,
    "email_verification_required": 403,
    "email_verification_invalid": 400,
    "email_verification_expired": 410,
    "onboarding_step_invalid": 422,
    "onboarding_already_completed": 409,
}

#: Кодҳои панели платформа — синфҳо ва статусҳо дар файли МУШТАРАК эълон
#: мешаванд, ҳатто агар онҳоро мавҷи дигар истифода барад.
PLATFORM_ERROR_CODES: dict[str, int] = {
    "platform_access_denied": 403,
    "platform_role_invalid": 422,
    "platform_mfa_required": 403,
    "company_suspension_reason_required": 422,
    "company_already_suspended": 409,
    "company_not_suspended": 409,
    "impersonation_not_allowed": 403,
    "impersonation_session_expired": 401,
    "impersonation_read_only": 403,
    "support_session_restricted": 403,
}


@pytest.fixture(autouse=True)
def _clean_cache():
    """Ҳисобкунакҳои throttle дар LocMemCache-и МУШТАРАК мемонанд.

    Бе тозакунӣ як тести бисёрдархостӣ тести дигарро 429 мекард — маҳз ҳамон
    доми ``tests/test_public_throttling.py``.
    """
    django_cache.clear()
    yield
    django_cache.clear()


@pytest.fixture
def plans(db):
    call_command("seed_plans")
    return {plan.code: plan for plan in Plan.objects.all()}


def payload(**overrides):
    data = {
        "account": {
            "first_name": "Аҳмад",
            "last_name": "Раҳимов",
            "email": "ahmad@example.com",
            "password": "Str0ng-Passw0rd!",
        },
        "company": {
            "name": "Алфа Сохтмон",
            "legal_name": "ҶДММ «Алфа Сохтмон»",
            "country": "TJ",
            "city": "Душанбе",
            "timezone": "Asia/Dushanbe",
            "preferred_language": "tg",
            "currency": "TJS",
        },
        "workspace": {"slug": "alfa-sohtmon"},
        "plan_code": "starter",
    }
    for key, value in overrides.items():
        if isinstance(value, dict) and isinstance(data.get(key), dict):
            data[key] = {**data[key], **value}
        else:
            data[key] = value
    return data


def do_signup(api, body=None, *, key="idem-1"):
    return api.post(SIGNUP_URL, body or payload(), format="json", HTTP_IDEMPOTENCY_KEY=key)


# =============================================================================
# 1. Signup-и муваффақ
# =============================================================================
def test_signup_creates_full_tenant(api, plans):
    response = do_signup(api)
    assert response.status_code == 201, response.data

    body = response.data
    assert body["access"]
    assert body["csrf_token"]
    assert body["email_verification_sent"] is True

    user = User.objects.get(email="ahmad@example.com")
    company = Company.objects.get(slug="alfa-sohtmon")
    assert body["company"]["id"] == str(company.id)

    membership = Membership.objects.get(company=company, user=user)
    assert membership.status == Membership.Status.ACTIVE
    assert membership.membership_roles.filter(role__code="owner").exists()

    subscription = Subscription.objects.for_company(company).get()
    assert subscription.plan_code == "starter"
    assert subscription.plan_id == plans["starter"].id
    assert subscription.status == Subscription.Status.TRIAL
    assert subscription.trial_ends_at is not None
    assert subscription.current_period_start is not None
    assert subscription.current_period_end is not None
    # Override-ҳо ҚАСДАН холӣ мемонанд — манбаи ҳақиқат ҳамоно ПЛАН аст.
    assert subscription.entitlements == {}
    assert subscription.merged_entitlements() == plans["starter"].entitlements

    events = set(
        SubscriptionEvent.objects.for_company(company).values_list("event_type", flat=True)
    )
    assert {"created", "trial_started"} <= events

    onboarding = CompanyOnboarding.objects.for_company(company).get()
    assert onboarding.status == CompanyOnboarding.Status.IN_PROGRESS
    assert onboarding.context["country"] == "TJ"
    assert onboarding.context["city"] == "Душанбе"

    assert OTPChallenge.objects.filter(
        purpose=OTPChallenge.Purpose.EMAIL_VERIFICATION,
        target_normalized="ahmad@example.com",
    ).exists()
    # Cookie-и refresh ҳамеша HttpOnly аст — ҳамон қарордоди ``LoginView``.
    assert any("refresh" in name for name in response.cookies)


def test_signup_stores_locality_and_head_office(api, plans):
    do_signup(api)
    company = Company.objects.get(slug="alfa-sohtmon")
    assert company.settings["country"] == "TJ"
    assert company.companies_branch_set.filter(is_head_office=True, code="HEAD").exists()


# =============================================================================
# 2. Атомият — қадами охирин меафтад
# =============================================================================
def test_signup_is_atomic_when_last_step_fails(api, plans, monkeypatch):
    """Нокомии қадами ОХИРИН (аудит) тамоми tenant-ро бекор мекунад."""
    from apps.companies import services_signup

    original = services_signup.audit.record

    def flaky(action, **kwargs):
        # Танҳо ҲОДИСАИ ОХИРИНи ҷараён меафтад — ҳамаи қадамҳои пешин
        # муваффақ мешаванд, бинобар ин тест маҳз rollback-и ПУРРАРО месанҷад,
        # на нокомии барвақтро.
        if action == "saas.signup":
            raise RuntimeError("audit down")
        return original(action, **kwargs)

    monkeypatch.setattr(services_signup.audit, "record", flaky)

    # DRF хатои ғайримунтазираро ба 500 табдил медиҳад; муҳим он аст, ки БАЗА
    # ҳеҷ пораи tenant-ро нигоҳ надорад.
    response = do_signup(api)
    assert response.status_code == 500

    assert not User.objects.filter(email="ahmad@example.com").exists()
    assert not Company.all_objects.filter(slug="alfa-sohtmon").exists()
    assert not CompanyOnboarding.all_objects.exists()


# =============================================================================
# 3. Валидатсия: email, slug, план
# =============================================================================
def test_signup_email_taken(api, plans, make_user):
    make_user(email="ahmad@example.com")
    response = do_signup(api)
    assert response.status_code == 409
    assert response.data["error"]["code"] == ErrorCode.SIGNUP_EMAIL_TAKEN


def test_signup_slug_taken(api, plans, make_company):
    make_company(name="Дигар", slug="alfa-sohtmon")
    response = do_signup(api)
    assert response.status_code == 409
    assert response.data["error"]["code"] == ErrorCode.SIGNUP_SLUG_TAKEN


def test_signup_non_public_plan_rejected(api, plans):
    """`enterprise` шартномавист (``is_public=False``) — аз форма интихоб намешавад."""
    response = do_signup(api, payload(plan_code="enterprise"))
    assert response.status_code == 422
    assert response.data["error"]["code"] == ErrorCode.SIGNUP_PLAN_INVALID
    assert not Company.objects.filter(slug="alfa-sohtmon").exists()


def test_signup_unknown_plan_rejected(api, plans):
    response = do_signup(api, payload(plan_code="no-such-plan"))
    assert response.status_code == 422
    assert response.data["error"]["code"] == ErrorCode.SIGNUP_PLAN_INVALID


def test_signup_weak_password_rejected(api, plans):
    response = do_signup(api, payload(account={"password": "12345"}))
    assert response.status_code == 400
    assert response.data["error"]["code"] == ErrorCode.VALIDATION_ERROR
    assert not User.objects.filter(email="ahmad@example.com").exists()


# =============================================================================
# 4. Идемпотентӣ (§32)
# =============================================================================
def test_signup_same_idempotency_key_creates_one_company(api, plans):
    """Такрори ҳамон калид АМАЛРО такрор намекунад — ва баданро НАМЕДИҲАД.

    *** ЧАРО ТАКРОР 409 АСТ, НА 201 ***

    Ҷавоби `POST /signup/` ду сирри ЯКДАФЪАИНА дорад: `access` (JWT-и зинда)
    ва `csrf_token`. Декоратори `@idempotent` баданро ба
    `IdempotencyRecord.response_body` (JSONField, БЕ рамз) менависад ва 24
    соат нигоҳ медорад — яъне ҳар dump/replica/backup эътимодномаи зиндаро
    мебурд. Дар пойгоҳи корӣ сатри `saas_signup` бо JWT-и воқеии 484-аломата
    ёфт шуд. `apps/common/idempotency.py` (коммити `cef2e2c`) акнун чунин
    майдонҳоро ҲАНГОМИ САБТ ниқоб мекунад ва такрорро бо
    `idempotency_secret_not_replayable` рад мекунад.

    Ҷавоби «нимкора» (сирр = сатри холӣ) бадтар мебуд: мизоҷ онро ҳамчун
    токени воқеӣ қабул мекард ва бо 401-и номафҳум меафтод.

    ИНВАРИАНТИ номи тест — «ЯК ширкат» — бетағйир аст ва маҳз ҳамин ҷо
    санҷида мешавад; иваз шудани он рамзи ҳолат аст, на рафтор.
    """
    first = do_signup(api, key="same-key")
    second = do_signup(api, key="same-key")

    assert first.status_code == 201
    assert second.status_code == 409
    assert second.data["error"]["code"] == "idempotency_secret_not_replayable"
    # Сирри зинда набояд дар ҷадвали идемпотентӣ бошад — ҳамон ваъдаи `cef2e2c`.
    from apps.common.models import IdempotencyRecord

    record = IdempotencyRecord.objects.get(scope="saas_signup", key="same-key")
    assert record.response_body["access"] == "__redacted_secret__"
    assert first.data["access"] not in json.dumps(record.response_body, ensure_ascii=False)
    # Ва такрор НАБОЯД ширкати дуюм созад — ҳамон ваъдаи аслии ин тест.
    assert Company.objects.filter(slug="alfa-sohtmon").count() == 1
    assert User.objects.filter(email="ahmad@example.com").count() == 1


def test_signup_requires_idempotency_key(api, plans):
    response = api.post(SIGNUP_URL, payload(), format="json")
    assert response.status_code == 400
    assert response.data["error"]["code"] == "idempotency_key_missing"


# =============================================================================
# 5. Throttle
# =============================================================================
def test_signup_is_throttled(api, plans, settings):
    conf = dict(settings.REST_FRAMEWORK)
    rates = dict(conf["DEFAULT_THROTTLE_RATES"])
    rates[ThrottleScope.SAAS_SIGNUP] = "2/hour"
    conf["DEFAULT_THROTTLE_RATES"] = rates
    settings.REST_FRAMEWORK = conf

    # Дархостҳои НОДУРУСТ ҳам ба сатил меафтанд — маҳз ҳамин боти
    # бақайдгириро мебандад, на танҳо кӯшишҳои муваффақ.
    bad = payload(plan_code="no-such-plan")
    assert api.post(SIGNUP_URL, bad, format="json", HTTP_IDEMPOTENCY_KEY="a").status_code == 422
    assert api.post(SIGNUP_URL, bad, format="json", HTTP_IDEMPOTENCY_KEY="b").status_code == 422
    third = api.post(SIGNUP_URL, bad, format="json", HTTP_IDEMPOTENCY_KEY="c")
    assert third.status_code == 429
    assert third.data["error"]["code"] == ErrorCode.RATE_LIMITED


def test_saas_throttle_scopes_configured(settings):
    rates = settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]
    for scope in SAAS_SCOPES:
        assert rates.get(scope), f"scope-и {scope} дар танзимот нест"
    assert rates.get(ThrottleScope.PLATFORM_LOGIN)


def test_signup_view_declares_throttle_classes():
    """Доми аудит: scope бе ``throttle_classes`` аз system check берун мемонад."""
    from apps.common.throttling import BaseScopedRateThrottle
    from apps.companies.views_signup import (
        ResendVerificationView,
        SignupView,
        VerifyEmailView,
    )

    for view in (SignupView, VerifyEmailView, ResendVerificationView):
        assert view.throttle_classes, f"{view.__name__} бе throttle_classes"
        assert all(issubclass(cls, BaseScopedRateThrottle) for cls in view.throttle_classes)
        assert view.throttle_scope in SAAS_SCOPES


# =============================================================================
# 6. Тасдиқи email
# =============================================================================
def test_verify_email_flow(api, plans):
    response = do_signup(api)
    code = response.data["debug_code"]
    email = "ahmad@example.com"

    bad = api.post(VERIFY_URL, {"email": email, "code": "000000"}, format="json")
    assert bad.status_code == 400
    assert bad.data["error"]["code"] == ErrorCode.EMAIL_VERIFICATION_INVALID
    assert User.objects.get(email=email).email_verified_at is None

    ok = api.post(VERIFY_URL, {"email": email, "token": code}, format="json")
    assert ok.status_code == 200
    assert User.objects.get(email=email).email_verified_at is not None


def test_verify_email_expired(api, plans):
    do_signup(api)
    email = "ahmad@example.com"
    challenge = OTPChallenge.objects.filter(
        purpose=OTPChallenge.Purpose.EMAIL_VERIFICATION, target_normalized=email
    ).latest("created_at")
    challenge.expires_at = timezone.now() - timedelta(minutes=1)
    challenge.save(update_fields=["expires_at"])

    response = api.post(VERIFY_URL, {"email": email, "code": "123456"}, format="json")
    assert response.status_code == 410
    assert response.data["error"]["code"] == ErrorCode.EMAIL_VERIFICATION_EXPIRED


def test_resend_verification_is_neutral_for_unknown_email(api, plans):
    response = api.post(RESEND_URL, {"email": "nobody@example.com"}, format="json")
    assert response.status_code == 200
    assert "debug_code" not in response.data


def test_resend_verification_issues_new_code(api, plans, settings):
    do_signup(api)
    settings.OTP_RESEND_COOLDOWN_SECONDS = 0
    OTPChallenge.objects.update(resend_after=None)
    response = api.post(RESEND_URL, {"email": "ahmad@example.com"}, format="json")
    assert response.status_code == 200
    assert response.data["debug_code"]
    assert (
        OTPChallenge.objects.filter(
            purpose=OTPChallenge.Purpose.EMAIL_VERIFICATION,
            target_normalized="ahmad@example.com",
        ).count()
        == 2
    )


# =============================================================================
# 7. Дарвозаи мулоим: даъват то тасдиқ манъ
# =============================================================================
def _owner_client(api_client_factory, response):
    client = api_client_factory
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")
    return client


def test_invite_blocked_until_email_verified(api, plans):
    signup = do_signup(api)
    email = "ahmad@example.com"
    client = _owner_client(api, signup)

    blocked = client.post(
        INVITE_URL,
        {"channel": "email", "email": "hamkor@example.com"},
        format="json",
        HTTP_IDEMPOTENCY_KEY="inv-1",
    )
    assert blocked.status_code == 403
    assert blocked.data["error"]["code"] == ErrorCode.EMAIL_VERIFICATION_REQUIRED

    api.post(VERIFY_URL, {"email": email, "code": signup.data["debug_code"]}, format="json")
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {signup.data['access']}")
    allowed = client.post(
        INVITE_URL,
        {"channel": "email", "email": "hamkor@example.com"},
        format="json",
        HTTP_IDEMPOTENCY_KEY="inv-2",
    )
    assert allowed.status_code == 201, allowed.data


def test_legacy_accounts_are_not_blocked_from_inviting(auth_client, make_company):
    """Регресс: ҳисоби ТО Phase 11 ``email_verified_at`` надорад ва набояд бандад."""
    company, owner, _membership = make_company()
    assert owner.email_verified_at is None
    client = auth_client(owner, company)
    response = client.post(
        INVITE_URL,
        {"channel": "email", "email": "legacy@example.com"},
        format="json",
        HTTP_IDEMPOTENCY_KEY="legacy-1",
    )
    assert response.status_code == 201, response.data


# =============================================================================
# 8. Реестри хатоҳо (§12)
# =============================================================================
def test_new_error_codes_registered():
    for code, status in {**SIGNUP_ERROR_CODES, **PLATFORM_ERROR_CODES}.items():
        attribute = code.upper()
        assert hasattr(ErrorCode, attribute), f"ErrorCode.{attribute} нест"
        assert getattr(ErrorCode, attribute) == code
        assert DEFAULT_HTTP_STATUS[code] == status, code


def test_new_error_codes_have_exception_classes():
    for code, status in {**SIGNUP_ERROR_CODES, **PLATFORM_ERROR_CODES}.items():
        classes = [
            obj
            for obj in vars(err).values()
            if isinstance(obj, type) and issubclass(obj, err.AppError) and obj.code == code
        ]
        assert len(classes) == 1, f"барои {code} дақиқан як синф лозим аст"
        assert classes[0]().http_status == status, code


def test_existing_error_anchors_untouched():
    assert DEFAULT_HTTP_STATUS[ErrorCode.SAAS_STALE_VERSION] == 409
    assert DEFAULT_HTTP_STATUS[ErrorCode.EXECUTIVE_SAVED_VIEW_NOT_FOUND] == 404
    assert DEFAULT_HTTP_STATUS[ErrorCode.VALIDATION_ERROR] == 400
