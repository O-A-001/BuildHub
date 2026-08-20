"""Сессияи дастгирӣ (impersonation) — 11.17 §19.

*** ЧАРО ТОКЕН ``user_id``-и ҲАДАФРО МЕБАРАД ***

Дар токени сессияи дастгирӣ ``user_id`` ҳамон корбари ҳадаф мемонад ва
``act_sub`` super admin-и воқеиро нишон медиҳад. Варианти муқобил (токен бо
``user_id``-и super admin + claim-и «ман акнун фалонӣ ҳастам») зоҳиран
бехатартар менамояд, вале дар амал ҳар queryset-и лоиҳаро мешикаст: сад ҷой
``request.user``-ро мехонад ва ҳамаи онҳо бояд аз нав навишта мешуданд. Як
ҷои фаромӯшшуда = super admin маълумоти ХУДРО дар ҳисоби муштарӣ мебинад.

Ҷавобгарӣ бо ``act_sub`` нигоҳ дошта мешавад: ҳар рӯйдоди аудит дар дохили
сессия ``source="impersonation"`` ва ``metadata.acting_user_id`` мегирад,
яъне саволи «ин амалро ки кард?» ҳамеша ҷавоби дуруст дорад.

*** СЕ ҚАБАТИ ҲИМОЯ ***

1. **Кушодан** — ``platform.impersonate``, сабаби ҲАТМӢ, TTL ≤ 60 дақиқа,
   ҳадаф набояд худаш корманди платформа бошад;
2. **Ҳар дархост** — ``verify_support_session`` сессияро зинда будан месанҷад
   (``CompanyJWTAuthentication`` онро даъват мекунад);
3. **Ҳар навиштан** — ``enforce_impersonation_guard``: ``read_only`` ҳама
   навиштанро мебандад, ва рӯйхати ``IMPERSONATION_RESTRICTED_WRITE_MARKERS``
   амалҳои хатарнокро ҲАТТО дар сессияи навиштанӣ мебандад.
"""

from __future__ import annotations

from datetime import timedelta

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone
from rest_framework.permissions import SAFE_METHODS

from apps.audit import services as audit
from apps.companies.models import Company

from . import errors_platform as perr
from .constants import (
    CLAIM_ACT_SUB,
    CLAIM_IMPERSONATED,
    CLAIM_SUPPORT_SESSION_ID,
    IMPERSONATION_FORBIDDEN_PATH_MARKERS,
    IMPERSONATION_RESTRICTED_WRITE_MARKERS,
    SUPPORT_SESSION_DEFAULT_TTL_MINUTES,
    SUPPORT_SESSION_MAX_TTL_MINUTES,
    PlatformPermission,
)
from .models import SupportSession

#: ``source``-и рӯйдодҳои аудит, ки ДАР ДОХИЛИ сессияи дастгирӣ рӯй медиҳанд.
AUDIT_SOURCE_IMPERSONATION = "impersonation"

#: Атрибути кэши сессия дар ``request`` — то як дархост як маротиба ба база равад.
SESSION_ATTR = "support_session"


# --- кушодани сессия ---------------------------------------------------------
def _validate_ttl(ttl_minutes: int | None) -> int:
    if ttl_minutes is None:
        return SUPPORT_SESSION_DEFAULT_TTL_MINUTES
    try:
        value = int(ttl_minutes)
    except (TypeError, ValueError) as exc:
        raise perr.SupportSessionTtlInvalid(
            "Мӯҳлати сессия нодуруст аст.",
            details={"field": "ttl_minutes", "reason": "not_an_integer"},
        ) from exc
    if value <= 0 or value > SUPPORT_SESSION_MAX_TTL_MINUTES:
        raise perr.SupportSessionTtlInvalid(
            "Мӯҳлати сессияи дастгирӣ аз ҳадди иҷозатдодашуда берун аст.",
            details={
                "field": "ttl_minutes",
                "reason": "ttl_out_of_range",
                "max_ttl_minutes": SUPPORT_SESSION_MAX_TTL_MINUTES,
            },
        )
    return value


def _validate_reason(reason: str | None) -> str:
    cleaned = (reason or "").strip()
    if not cleaned:
        raise perr.SupportSessionReasonRequired(
            "Барои сессияи дастгирӣ сабаб ҳатмист.",
            details={"field": "reason", "reason": "support_session_reason_required"},
        )
    return cleaned


def _validate_target(company: Company, target_user, *, actor) -> None:
    """Ба кӣ даромадан МУМКИН НЕСТ.

    Се рад: худи худ, корманди дигари платформа ва корбари бе узвияти фаъол
    дар ҳамон ширкат. Ҳамаашон ``impersonation_not_allowed`` мегиранд —
    фарқи сабабҳо дар ``details`` аст, то оператор бифаҳмад, вале рӯйхати
    корбарони платформа аз берун ошкор нашавад.
    """
    from apps.memberships.models import Membership

    from .models import PlatformMembership

    if target_user.pk == getattr(actor, "pk", None):
        raise perr.ImpersonationNotAllowed(details={"reason": "self_impersonation"})

    if PlatformMembership.objects.filter(
        user=target_user, is_active=True, revoked_at__isnull=True
    ).exists():
        # Даромадан ба ҳисоби корманди дигари платформа занҷири ҷавобгариро
        # мешиканад: амали ӯ аз номи ӯ мерафт, вале қарор аз они дигаре буд.
        raise perr.ImpersonationNotAllowed(details={"reason": "target_is_platform_staff"})

    membership = Membership.all_objects.filter(company=company, user=target_user).first()
    if membership is None or membership.status != Membership.Status.ACTIVE:
        raise perr.ImpersonationNotAllowed(details={"reason": "target_membership_inactive"})

    if not company.is_active:
        # Ширкати боздошта ҳар дархостро бо ``company_inactive`` мебандад
        # (``apps/common/tenancy.py``), яъне чунин сессия аз рӯзи аввал бекора
        # мебуд. Рад кардани ошкор аз токени бефоида беҳтар аст.
        raise perr.ImpersonationNotAllowed(details={"reason": "company_inactive"})


@transaction.atomic
def start_support_session(
    *,
    actor,
    actor_membership,
    company: Company,
    target_user,
    reason: str,
    consent_ref: str = "",
    read_only: bool = True,
    ttl_minutes: int | None = None,
    request=None,
) -> tuple[SupportSession, str, str]:
    """Сессияро месозад ва ҷуфти токенро (access, refresh) бармегардонад.

    Тартиб муҳим аст: аввал сатри ``SupportSession`` сохта мешавад (то ID-и он
    ба claim-и токен равад), баъд токен бароварда мешавад ва танҳо баъд
    ``user_session`` ба сатр баста мешавад. Ҳамаи ин дар ЯК транзаксия — сатри
    бе токен ё токени бе сатр ҳеҷ гоҳ намемонад.
    """
    from .services_platform import membership_permissions

    cleaned_reason = _validate_reason(reason)
    ttl = _validate_ttl(ttl_minutes)
    _validate_target(company, target_user, actor=actor)

    granted = membership_permissions(actor_membership)
    if not read_only and PlatformPermission.IMPERSONATE_WRITE not in granted:
        raise perr.ImpersonationNotAllowed(
            details={
                "reason": "write_session_not_permitted",
                "required_permission": PlatformPermission.IMPERSONATE_WRITE,
            }
        )

    session = SupportSession.objects.create(
        actor=actor,
        target_user=target_user,
        company=company,
        reason=cleaned_reason,
        consent_ref=(consent_ref or "").strip(),
        read_only=bool(read_only),
        expires_at=timezone.now() + timedelta(minutes=ttl),
    )

    # Import-и дохилӣ: ``apps.authentication`` набояд ба ин апп вобаста бошад.
    from apps.authentication import services as auth_services

    access, refresh, user_session = auth_services.issue_tokens(
        target_user,
        request=request,
        company=company,
        extra_claims={
            CLAIM_IMPERSONATED: True,
            CLAIM_ACT_SUB: str(actor.pk),
            CLAIM_SUPPORT_SESSION_ID: str(session.pk),
        },
    )
    session.user_session = user_session
    session.save(update_fields=["user_session", "updated_at"])

    audit.record(
        "platform.impersonation_started",
        company=company,
        actor=actor,
        entity_type="support_session",
        entity_id=session.pk,
        entity_label=str(getattr(target_user, "email", "") or target_user.pk),
        reason=cleaned_reason,
        severity="critical",
        source=AUDIT_SOURCE_IMPERSONATION,
        request=request,
        metadata=impersonation_metadata(
            acting_user_id=actor.pk,
            support_session_id=session.pk,
            target_user_id=target_user.pk,
            read_only=session.read_only,
            ttl_minutes=ttl,
        ),
    )
    return session, access, refresh


@transaction.atomic
def end_support_session(session: SupportSession, *, actor, reason: str = "manual", request=None):
    """Сессияро мебандад ва ТАНҲО токени онро бекор мекунад. Идемпотент.

    ``session.user_session`` маҳз ҳамон сатрест, ки ``issue_tokens`` барои
    токени impersonation сохта буд — сессияи КОРБАРИ ҲАДАФ. Сессияи худи
    оператор дар панели платформа объекти дигар аст ва ин ҷо ҳеҷ гоҳ ламс
    намешавад.
    """
    already_closed = session.revoked_at is not None
    session.end(reason)

    user_session = session.user_session
    if user_session is not None and user_session.revoked_at is None:
        user_session.revoke(f"support_session_{reason}")

    if not already_closed:
        audit.record(
            "platform.impersonation_ended",
            company=session.company,
            actor=actor,
            entity_type="support_session",
            entity_id=session.pk,
            reason=reason,
            severity="critical",
            source=AUDIT_SOURCE_IMPERSONATION,
            request=request,
            metadata=impersonation_metadata(
                acting_user_id=session.actor_id,
                support_session_id=session.pk,
                target_user_id=session.target_user_id,
                ended_reason=reason,
                # `acting_user_id` ҳамеша СОҲИБИ сессия аст (то филтри «ҳамаи
                # амалҳои сессияи X» як хел монад). Вале бастанро метавонад
                # `super_admin`-и дигар иҷро кунад — бе ин калид ҷавоби «кӣ
                # буррид?» танҳо дар майдони `actor` мемонд ва дар metadata
                # хилофи он менамуд.
                ended_by_id=getattr(actor, "pk", None),
            ),
        )
    return session


def impersonation_metadata(*, acting_user_id, support_session_id, **extra) -> dict:
    """Сохти ЯГОНАи ``metadata``-и ҳар рӯйдоди дохили сессия.

    Ҳар даъваткунанда ҳамин функсияро истифода мебарад, то калидҳо дар лог
    ҳеҷ гоҳ фарқ накунанд — ҷустуҷӯи «ҳамаи амалҳои сессияи X» бояд бо ЯК
    филтр кор кунад.
    """
    payload = {
        "acting_user_id": str(acting_user_id) if acting_user_id else None,
        "support_session_id": str(support_session_id) if support_session_id else None,
    }
    for key, value in extra.items():
        payload[key] = str(value) if hasattr(value, "hex") else value
    return payload


# --- санҷиши ҳар дархост -----------------------------------------------------
def _claim(claims, key):
    if claims is None:
        return None
    try:
        return claims.get(key)
    except (AttributeError, TypeError):
        return None


def load_session(claims, *, request=None) -> SupportSession | None:
    """Сатри сессияро аз claim мегирад (бо кэш дар ``request``)."""
    if request is not None and hasattr(request, SESSION_ATTR):
        return getattr(request, SESSION_ATTR)

    session_id = _claim(claims, CLAIM_SUPPORT_SESSION_ID)
    session = None
    if session_id:
        try:
            session = (
                SupportSession.objects.select_related("company", "actor", "target_user")
                .filter(pk=session_id)
                .first()
            )
        except (ValueError, TypeError, DjangoValidationError):
            # Claim-и вайрон (UUID-и нодуруст) — сессия ёфт нашуд, на 500.
            session = None
    if request is not None:
        setattr(request, SESSION_ATTR, session)
    return session


def verify_support_session(request, claims) -> SupportSession | None:
    """Дарвозаи ҳар дархости токени impersonation.

    ``CompanyJWTAuthentication`` онро танҳо барои токени дорои
    ``support_session_id`` даъват мекунад. Ду вазифа: сессия зинда бошад ва
    маҳдудиятҳои навиштан риоя шаванд.
    """
    session = load_session(claims, request=request)
    if session is None or not session.is_live:
        raise perr.ImpersonationSessionExpired()
    enforce_impersonation_guard(request, claims)
    return session


def enforce_impersonation_guard(request, claims) -> None:
    """READ-ONLY ва амалҳои манъшудаи сессияи дастгирӣ (§19).

    Барои токени муқаррарӣ (бе claim-и ``impersonated``) ҳеҷ коре намекунад —
    яъне онро ба ҳар ҷои занҷир гузоштан бехатар аст.
    """
    if not _claim(claims, CLAIM_IMPERSONATED):
        return

    path = getattr(request, "path", "") or ""
    if any(marker in path for marker in IMPERSONATION_FORBIDDEN_PATH_MARKERS):
        raise perr.SupportSessionRestricted(details={"reason": "forbidden_area", "path": path})

    method = (getattr(request, "method", "") or "").upper()
    if method in SAFE_METHODS:
        return

    if any(marker in path for marker in IMPERSONATION_RESTRICTED_WRITE_MARKERS):
        raise perr.SupportSessionRestricted(details={"reason": "restricted_action", "path": path})

    session = load_session(claims, request=request)
    if session is None or not session.is_live:
        raise perr.ImpersonationSessionExpired()
    if session.read_only:
        raise perr.ImpersonationReadOnly(
            details={"reason": "read_only_session", "support_session_id": str(session.pk)}
        )
