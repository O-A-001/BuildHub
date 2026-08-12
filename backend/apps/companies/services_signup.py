"""Бақайдгирии худхизматии ширкат ва тасдиқи email (Phase 11.2).

*** ЯК ДАРХОСТ — ЯК ТРАНЗАКСИЯ ***

Бақайдгирӣ ҳашт амали гуногунро дар бар мегирад (корбар, ширкат, филиал,
узвият, нақш, обуна, онбординг, рамзи тасдиқ). §4 талаб мекунад, ки онҳо
ҲАМА ё ҳеҷ кадом иҷро шаванд: ширкати бе соҳиб ё корбари бе ширкат ҳолати
нимкоранд, ки ҳеҷ саҳифаи UI онро дуруст нишон дода наметавонад ва дастӣ
тоза кардани онҳо ба оператор меафтад. Аз ин рӯ тамоми ҷараён дар ЯК
``transaction.atomic`` аст — нокомии қадами ОХИРИН ҳам тамоми tenant-ро бекор
мекунад (тести ошкори ``test_saas_registration``).

*** ЧАРО ``provision_company`` ТАКРОР НАМЕШАВАД ***

Сохтани tenant аллакай як ҷои ягона дорад: ``services.provision_company``.
Он филиали «Бош офис», узвияти соҳиб, нақши ``owner`` ва доираи дастрасии
пешфарзро месозад. Нусхабардории ин мантиқ дар signup маънои он мебуд, ки
ҳар қоидаи нави provisioning бояд дар ДУ ҷо илова шавад — ва дар амал дар
яке фаромӯш мешуд. Ин ҷо танҳо он чизе илова мешавад, ки ба signup ХОС аст:
мувофиқ кардани обуна ба плани интихобшуда ва ҳолати онбординг.

*** ЧАРО ТАСДИҚИ EMAIL «ДАРВОЗАИ МУЛОИМ» АСТ ***

Ҳисоби тасдиқнашуда БАСТА намешавад: соҳиб фавран ба мизи кории худ медарояд
ва маҳсулотро мебинад — вагарна конверсия мемирад. Танҳо ЯК ҳалқа баста
мемонад — даъвати одамони нав (``require_verified_email``): маҳз он ҳалқаест,
ки email-и тасдиқнашударо ба воситаи фиристодани мактуб аз номи BuildHub ба
шахсони сеюм табдил медод.
"""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.utils import normalize_email, slugify_company

from .models import Company
from .models_onboarding import CompanyOnboarding
from .onboarding_steps import ONBOARDING_STEPS
from .services import provision_company

User = get_user_model()

#: Мӯҳлати давраи ҳисоб барои плани моҳона/солона (рӯз).
_PERIOD_DAYS = {"monthly": 30, "annual": 365}


# --- валидатсияи пеш аз транзаксия -------------------------------------------
def _resolve_plan(plan_code: str):
    """Плани ОММАВИИ архивнашуда. Ҳар ҳолати дигар ``signup_plan_invalid`` аст.

    Плани `trial` ва `enterprise` ошкоро ``is_public=False`` доранд: якум
    ҳолати ХУДКОРИ ширкати нав аст, дуюм шартномавӣ. Ҳарду набояд аз формаи
    оммавӣ интихоб шаванд, вагарна ҳар кас метавонист плани корпоративиро
    ройгон бигирад.
    """
    from apps.subscriptions.models import Plan

    plan = Plan.objects.filter(code=plan_code, archived_at__isnull=True, is_public=True).first()
    if plan is None:
        raise err.SignupPlanInvalid(details={"plan_code": plan_code, "reason": "not_available"})
    return plan


def _validate_email_free(email: str) -> str:
    normalized = normalize_email(email)
    if User.objects.filter(email=normalized).exists():
        raise err.SignupEmailTaken(details={"field": "account.email"})
    return normalized


def _validate_slug_free(slug: str, *, fallback_name: str) -> str:
    # Ҳамон нормализатсияи ``provision_company``: агар signup slug-и ғайри-DNS
    # диҳад, санҷиш ва сохтан бояд ЯК қиматро бинанд.
    resolved = slugify_company(slug or fallback_name)
    if Company.all_objects.filter(slug=resolved).exists():
        raise err.SignupSlugTaken(details={"field": "workspace.slug", "slug": resolved})
    return resolved


def _validate_password(password: str, *, user_fields: dict[str, str]) -> None:
    """``AUTH_PASSWORD_VALIDATORS``-и лоиҳа, бо контексти корбар.

    Корбар ҳанӯз вуҷуд надорад, вале ``UserAttributeSimilarityValidator`` бе
    объект кор намекунад — объекти ҳанӯз НАСАБТШУДА дода мешавад, то «парол =
    email» ҳамон ҷо рад шавад, на пас аз сохтани ширкат.
    """
    probe = User(**user_fields)
    try:
        validate_password(password, user=probe)
    except DjangoValidationError as exc:
        raise err.ValidationError(
            "Парол талаботро қонеъ намекунад.",
            details=[
                {"field": "account.password", "code": "invalid", "message": message}
                for message in exc.messages
            ],
        ) from exc


# --- обуна -------------------------------------------------------------------
def _align_subscription(company: Company, plan, *, actor=None):
    """Обунаи trial-и ``provision_company``-ро ба плани ИНТИХОБШУДА мебарад.

    ``entitlements``/``limits``-и обуна ҚАСДАН холӣ мемонанд. Онҳо дар модел
    override-и сатҳи ШИРКАТанд ва ``merged_entitlements()`` ҳамеша қимати
    планро мехонад; нусхабардории план ба override маънои МУНҶАМИД кардани
    он мебуд — тағйири нархнома ба муштариёни мавҷуда дигар намерасид ва ҳар
    ширкат нусхаи худро мегирифт (маҳз он чизе, ки ``Plan`` глобалӣ будан
    пешгирӣ мекунад).
    """
    from apps.subscriptions.models import Subscription, SubscriptionEvent

    subscription = Subscription.objects.for_company(company).first()
    if subscription is None:  # pragma: no cover — ҳимоя: provision онро месозад
        subscription = Subscription(company=company)

    now = timezone.now()
    trial_days = int(plan.trial_days or 0)
    period_days = _PERIOD_DAYS.get(str(plan.billing_period), 30)

    previous_status = subscription.status
    subscription.plan = plan
    subscription.plan_code = plan.code
    subscription.status = (
        Subscription.Status.TRIAL if trial_days > 0 else Subscription.Status.ACTIVE
    )
    subscription.starts_at = now
    subscription.trial_ends_at = now + timedelta(days=trial_days) if trial_days > 0 else None
    subscription.current_period_start = now
    subscription.current_period_end = now + timedelta(days=trial_days or period_days)
    subscription.changed_at = now
    subscription.save()

    SubscriptionEvent.objects.create(
        company=company,
        subscription=subscription,
        event_type=SubscriptionEvent.EventType.CREATED,
        to_status=subscription.status,
        to_plan_code=plan.code,
        reason="signup",
        actor=actor,
        metadata={"source": "signup"},
    )
    if subscription.status == Subscription.Status.TRIAL:
        SubscriptionEvent.objects.create(
            company=company,
            subscription=subscription,
            event_type=SubscriptionEvent.EventType.TRIAL_STARTED,
            from_status=previous_status,
            to_status=subscription.status,
            to_plan_code=plan.code,
            reason="signup",
            actor=actor,
            metadata={"trial_days": trial_days},
        )
    return subscription


# --- тасдиқи email -----------------------------------------------------------
def issue_email_verification(user, *, request=None):
    """Рамзи тасдиқи email мефиристад ва ``(challenge, exposed_code)`` медиҳад.

    ``request_otp``-и ``apps.authentication`` такрор НАМЕШАВАД: он аллакай
    hash-и рамз, мӯҳлат, cooldown-и такрорфиристӣ ва расонидани мактубро дар
    бар мегирад. Ин ҷо танҳо ``purpose``-и нав дода мешавад.
    """
    from apps.authentication import services as auth_services
    from apps.authentication.models import OTPChallenge

    return auth_services.request_otp(
        OTPChallenge.Purpose.EMAIL_VERIFICATION,
        OTPChallenge.Channel.EMAIL,
        user.email,
        request=request,
    )


def _email_verification_pending(user) -> bool:
    """Оё ба ин корбар ягон бор рамзи тасдиқи email фиристода шудааст.

    *** ЧАРО ДАРВОЗА БА ҲАМА ПАҲН НАМЕШАВАД ***

    ``email_verified_at`` то Phase 11 майдони МУРДА буд: ҳамаи корбарони
    мавҷуда (даъватшудагон, seed, мигратсия) онро ``NULL`` доранд. Агар
    дарвоза танҳо ба ин майдон нигоҳ мекард, он якбора ҳамаи ширкатҳои
    кориро аз даъвати ҳамкорон маҳрум мекард — регресси хомӯш.
    Мавҷудияти ``OTPChallenge(email_verification)`` маҳз аломати «ин ҳисоб аз
    роҳи signup омад ва тасдиқ талаб мекунад» мебошад.
    """
    from apps.authentication.models import OTPChallenge

    return OTPChallenge.objects.filter(
        purpose=OTPChallenge.Purpose.EMAIL_VERIFICATION,
        target_normalized=normalize_email(user.email),
    ).exists()


def require_verified_email(user) -> None:
    """Дарвозаи мулоим: то тасдиқи email даъвати одамони нав манъ аст."""
    if user is None or getattr(user, "email_verified_at", None) is not None:
        return
    if not _email_verification_pending(user):
        return
    raise err.EmailVerificationRequired(details={"email": user.email})


def verify_email(*, email: str, code: str, request=None):
    """Рамзи тасдиқро месанҷад ва ``email_verified_at``-ро пур мекунад.

    ``auth_services.verify_otp`` истифода НАМЕШАВАД: он кодҳои ``otp_invalid``
    (401) ва ``otp_expired`` (401)-ро мепартояд, дар ҳоле ки қарордоди §11.2
    ду коди ҶУДО талаб мекунад — 400 «рамз нодуруст» ва 410 «рамз мурд». Фарқ
    барои UI муҳим аст: дар ҳолати аввал майдони вуруд, дар ҳолати дуюм тугмаи
    «такрор фиристед» нишон дода мешавад.
    """
    from apps.authentication.models import OTPChallenge
    from apps.common.utils import hash_token

    target = normalize_email(email)
    user = User.objects.filter(email=target).first()

    challenge = (
        OTPChallenge.objects.filter(
            target_normalized=target,
            purpose=OTPChallenge.Purpose.EMAIL_VERIFICATION,
            consumed_at__isnull=True,
        )
        .order_by("-created_at")
        .first()
    )
    if challenge is None:
        raise err.EmailVerificationInvalid()
    if challenge.is_blocked:
        raise err.RateLimited("Кӯшишҳо аз ҳад зиёд; рамз баста шуд.", code="otp_blocked")
    if challenge.is_expired:
        raise err.EmailVerificationExpired()
    if hash_token(code or "") != challenge.code_hash:
        challenge.attempt_count += 1
        challenge.save(update_fields=["attempt_count", "updated_at"])
        raise err.EmailVerificationInvalid()

    challenge.consumed_at = timezone.now()
    challenge.save(update_fields=["consumed_at", "updated_at"])
    if user is not None and user.email_verified_at is None:
        user.email_verified_at = timezone.now()
        user.save(update_fields=["email_verified_at", "updated_at"])
    audit.record(
        "saas.email_verified",
        actor=user,
        entity_type="user",
        entity_id=getattr(user, "pk", ""),
        entity_label=target,
        severity="notice",
        source="signup",
        request=request,
    )
    return user


# --- ҷараёни асосӣ -----------------------------------------------------------
@transaction.atomic
def signup(
    *,
    account: dict[str, Any],
    company: dict[str, Any],
    workspace: dict[str, Any],
    plan_code: str,
    request=None,
) -> dict[str, Any]:
    """Аз меҳмон то ширкати кории тайёр — дар ЯК транзаксия."""
    from apps.authentication import services as auth_services

    # 1. Валидатсия — ҳама пеш аз ҳар навиштан.
    plan = _resolve_plan(plan_code)
    email = _validate_email_free(account["email"])
    slug = _validate_slug_free(workspace.get("slug", ""), fallback_name=company["name"])
    _validate_password(
        account["password"],
        user_fields={
            "email": email,
            "first_name": account.get("first_name", ""),
            "last_name": account.get("last_name", ""),
        },
    )

    # 2. Корбар.
    user = User.objects.create_user(
        email=email,
        password=account["password"],
        first_name=account.get("first_name", ""),
        last_name=account.get("last_name", ""),
        preferred_language=company.get("preferred_language", "tg"),
        timezone=company.get("timezone", "Asia/Dushanbe"),
    )

    # 3. Tenant — маҳз ҳамон роҳи ягонаи provisioning.
    company_obj, membership, created = provision_company(
        name=company["name"],
        owner_user=user,
        slug=slug,
        legal_name=company.get("legal_name", ""),
        base_currency=company.get("currency", "TJS"),
        default_language=company.get("preferred_language", "tg"),
        timezone_name=company.get("timezone", "Asia/Dushanbe"),
        request=request,
        trial_days=int(plan.trial_days or 0) or 14,
    )
    if not created:  # pragma: no cover — валидатсияи боло инро мебандад
        raise err.SignupSlugTaken(details={"field": "workspace.slug", "slug": slug})

    # Кишвар/шаҳр майдони моделӣ надоранд ва ба ``settings``-и камхатар
    # мераванд — ҳамон қоидаи docstring-и ``Company.settings``: ҳеҷ гоҳ барои
    # назорати дастрасӣ, танҳо барои маълумоти намоишӣ.
    locality = {
        key: value
        for key, value in (("country", company.get("country")), ("city", company.get("city")))
        if value
    }
    if locality:
        company_obj.settings = {**(company_obj.settings or {}), **locality}
        company_obj.save(update_fields=["settings", "updated_at"])

    # 4. Обуна ба плани интихобшуда.
    subscription = _align_subscription(company_obj, plan, actor=user)

    # 5. Ҳолати онбординг.
    onboarding_context: dict[str, Any] = {"source": "signup", "plan_code": plan.code, **locality}
    # ``logo_file_id`` ҲОЛО ба ``Company.logo`` баста НАМЕШАВАД: ``FileObject``
    # tenant-owned аст ва дар лаҳзаи signup ҳанӯз ҳеҷ ширкате вуҷуд надошт, ки
    # файл ба он тааллуқ дошта бошад. Бастани файли бегона ба ширкати нав
    # сарҳади изолятсияро мешикаст, бинобар ин ID нигоҳ дошта мешавад ва
    # қадами `branding` онро бо файли ВОҚЕИИ ҳамин tenant иваз мекунад.
    if workspace.get("logo_file_id"):
        onboarding_context["logo_file_id"] = str(workspace["logo_file_id"])
    onboarding = CompanyOnboarding.objects.create(
        company=company_obj,
        status=CompanyOnboarding.Status.IN_PROGRESS,
        current_step=ONBOARDING_STEPS[0].code,
        started_at=timezone.now(),
        context=onboarding_context,
    )

    # 6. Рамзи тасдиқи email.
    _challenge, exposed_code = issue_email_verification(user, request=request)

    # 7. Токенҳо (cookie-ҳоро қабати view мегузорад).
    access, refresh, _session = auth_services.issue_tokens(
        user, request=request, company=company_obj
    )

    # 8. Аудит — қадами охирин; нокомии он ҳам тамоми tenant-ро бекор мекунад.
    audit.record(
        "saas.signup",
        company=company_obj,
        actor=user,
        membership=membership,
        entity_type="company",
        entity_id=company_obj.pk,
        entity_label=company_obj.name,
        new_values={"slug": company_obj.slug, "plan_code": plan.code},
        severity="notice",
        source="signup",
        request=request,
    )

    return {
        "user": user,
        "company": company_obj,
        "membership": membership,
        "subscription": subscription,
        "onboarding": onboarding,
        "access": access,
        "refresh": refresh,
        "verification_code": exposed_code,
    }
