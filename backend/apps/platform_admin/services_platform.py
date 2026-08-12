"""Сервисҳои платформа: узвият ва боздоштани ширкат (11.14 / 11.16).

*** ЧАРО БОЗДОШТАН ДАРВОЗАИ НАВ НАМЕСОЗАД ***

Дарвозаи марказӣ аллакай вуҷуд дорад: ``apps/common/tenancy.py`` дар ҳар
дархости API мепурсад ``if not company.is_active: raise CompanyInactive()``.
``Company.is_active`` бошад маънои ``status == ACTIVE``-ро дорад. Яъне барои
хомӯш кардани ширкат ба мо ЯГОН санҷиши нав лозим нест — кофист, ки ``status``
ба ``suspended`` гузарад ва тамоми ``/api/v1/**` худ ба худ пӯшида шавад.

Ҳар қулфи дуюм дар ин ҷо зарар мебуд: ду манбаи ҳақиқат дар бораи «оё ин
ширкат кор мекунад?» ҳатман рӯзе аз ҳам ҷудо мешаванд.

*** МАЪЛУМОТ ҲАРГИЗ ҲАЗФ НАМЕШАВАД ***

Боздоштан ТАНҲО ``status``-ро мегардонад. Ҳеҷ сатре нест намешавад, ҳеҷ
файле пок намешавад ва ҳеҷ сессияе (``UserSession``) бекор карда намешавад —
муштарӣ пас аз пардохт бояд ҳамон лаҳза ҳамон маълумотро бинад. Тести
``test_platform_suspension`` шумориши объектҳоро пеш ва пас муқоиса мекунад.
"""

from __future__ import annotations

from typing import Any

from django.db import transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.companies.models import Company

from . import errors_platform as perr
from .constants import PLATFORM_PERMISSIONS, PlatformRole
from .models import CompanySuspension, PlatformMembership

#: ``source``-и рӯйдодҳои аудити панели платформа.
AUDIT_SOURCE_PLATFORM = "platform"


# --- узвияти платформа -------------------------------------------------------
def live_membership(user) -> PlatformMembership | None:
    """Узвияти ЗИНДАи платформаи корбар (ё ``None``)."""
    if user is None or not getattr(user, "is_authenticated", True):
        return None
    return PlatformMembership.objects.filter(
        user=user, is_active=True, revoked_at__isnull=True
    ).first()


def membership_permissions(membership: PlatformMembership | None) -> tuple[str, ...]:
    """Кодҳои иҷозати узвият; узвияти набуда/нақши ношинос → холӣ."""
    if membership is None:
        return ()
    return PLATFORM_PERMISSIONS.get(membership.role, ())


@transaction.atomic
def grant_membership(
    *,
    user,
    role: str,
    granted_by,
    note: str = "",
    request=None,
) -> PlatformMembership:
    """Ба корбар нақши платформа медиҳад (узвияти зиндаи пешинро мебандад).

    Узвияти кӯҳна ҲАЗФ намешавад, балки ``revoke("role_changed")`` мегирад:
    таърихи «кӣ кай кадом ҳақ дошт» бояд пурра бимонад. Constraint-и
    ``uq_platform_membership_live_user`` кафолат медиҳад, ки танҳо як сатри
    зинда боқӣ монад — ҳатто агар ду дархост ҳамзамон ояд.
    """
    if role not in PLATFORM_PERMISSIONS:
        raise perr.PlatformRoleInvalid(
            details={"role": role, "allowed": list(PLATFORM_PERMISSIONS)}
        )

    existing = PlatformMembership.objects.filter(
        user=user, is_active=True, revoked_at__isnull=True
    ).first()
    if existing is not None:
        if existing.role == role:
            return existing
        existing.revoke("role_changed")

    membership = PlatformMembership.objects.create(
        user=user,
        role=role,
        granted_by=granted_by,
        granted_at=timezone.now(),
        note=note or "",
    )
    audit.record(
        "platform.membership_granted",
        actor=granted_by,
        entity_type="platform_membership",
        entity_id=membership.pk,
        entity_label=str(getattr(user, "email", "") or user.pk),
        new_values={"role": role},
        severity="critical",
        source=AUDIT_SOURCE_PLATFORM,
        request=request,
        metadata={"target_user_id": str(user.pk), "role": role},
    )
    return membership


@transaction.atomic
def revoke_membership(membership: PlatformMembership, *, actor, reason: str = "", request=None):
    """Узвиятро мебандад. Такрор бехатар аст."""
    if membership.revoked_at is not None:
        return membership
    membership.revoke(reason or "revoked")
    audit.record(
        "platform.membership_revoked",
        actor=actor,
        entity_type="platform_membership",
        entity_id=membership.pk,
        reason=reason or "",
        severity="critical",
        source=AUDIT_SOURCE_PLATFORM,
        request=request,
        metadata={"target_user_id": str(membership.user_id), "role": membership.role},
    )
    return membership


def is_super_admin(user) -> bool:
    """Ёвари хониш барои сервисҳои берунӣ (мисли `SupportSession`)."""
    membership = live_membership(user)
    return membership is not None and membership.role == PlatformRole.SUPER_ADMIN


# --- боздоштан ва барқарор кардани ширкат (11.16) ----------------------------
def _require_reason(reason: str | None, *, field: str = "reason") -> str:
    cleaned = (reason or "").strip()
    if not cleaned:
        raise perr.CompanySuspensionReasonRequired(details={"field": field})
    return cleaned


@transaction.atomic
def suspend_company(
    company: Company,
    *,
    actor,
    reason: str,
    request=None,
    metadata: dict[str, Any] | None = None,
) -> CompanySuspension:
    """``Company.status → suspended`` + сатри таърих + аудити критикӣ.

    Ҳолати ПЕШИНА дар ``metadata`` нигоҳ дошта мешавад, то ҳисобот баъдтар
    фарқи «аз ``active`` хомӯш шуд» ва «аз ``pending`` хомӯш шуд»-ро дида
    тавонад. Барқарорсозӣ бошад ҳамеша ба ``active`` мебарад — ниг.
    ``reactivate_company``.
    """
    cleaned = _require_reason(reason)

    locked = Company.all_objects.select_for_update().get(pk=company.pk)
    if locked.status == Company.Status.SUSPENDED:
        raise perr.CompanyAlreadySuspended(details={"company_id": str(locked.pk)})

    previous_status = locked.status
    locked.status = Company.Status.SUSPENDED
    locked.save(update_fields=["status", "updated_at"])

    row = CompanySuspension.objects.create(
        company=locked,
        action=CompanySuspension.Action.SUSPENDED,
        reason=cleaned,
        actor=actor,
        metadata={**(metadata or {}), "previous_status": previous_status},
    )
    audit.record(
        "platform.company_suspended",
        company=locked,
        actor=actor,
        entity_type="company",
        entity_id=locked.pk,
        entity_label=locked.name,
        old_values={"status": previous_status},
        new_values={"status": Company.Status.SUSPENDED.value},
        reason=cleaned,
        severity="critical",
        source=AUDIT_SOURCE_PLATFORM,
        request=request,
        metadata={"suspension_id": str(row.pk), "previous_status": previous_status},
    )
    # Phase 11.20: огоҳиномаи ширкат. Import-и дохилӣ — ``platform_admin`` ба
    # ``subscriptions`` вобастагии сатҳи модул надорад ва набояд дошта бошад.
    # Огоҳинома пас аз commit меравад ва нокомии он амали боздоштро намепартояд.
    from apps.subscriptions import notifications as saas_notify

    saas_notify.notify_company(
        company=locked,
        event=saas_notify.COMPANY_SUSPENDED,
        data={"suspension_id": str(row.pk)},
        dedupe_key=f"{saas_notify.COMPANY_SUSPENDED}:{row.pk}",
    )
    # Объекти даъваткунанда низ ҳолати навро бинад (view онро serialize мекунад).
    company.status = locked.status
    return row


@transaction.atomic
def reactivate_company(
    company: Company,
    *,
    actor,
    reason: str,
    request=None,
    metadata: dict[str, Any] | None = None,
) -> CompanySuspension:
    """``Company.status → active`` + сатри таърих + аудити критикӣ.

    Ҳамеша ба ``active`` мебарад, ҳатто агар ширкат пеш аз боздоштан
    ``pending`` буд. Сабаб амалӣ аст: маънои «барқарор кун» барои оператор
    маҳз «муштарӣ бояд кор кунад» аст, на «ба ҳолати нимкораи пештара
    баргард». Ҳолати пешина дар ``metadata`` намоён мемонад.
    """
    cleaned = _require_reason(reason)

    locked = Company.all_objects.select_for_update().get(pk=company.pk)
    if locked.status != Company.Status.SUSPENDED:
        raise perr.CompanyNotSuspended(
            details={"company_id": str(locked.pk), "status": locked.status}
        )

    locked.status = Company.Status.ACTIVE
    locked.save(update_fields=["status", "updated_at"])

    row = CompanySuspension.objects.create(
        company=locked,
        action=CompanySuspension.Action.REACTIVATED,
        reason=cleaned,
        actor=actor,
        metadata={**(metadata or {}), "restored_status": Company.Status.ACTIVE.value},
    )
    audit.record(
        "platform.company_reactivated",
        company=locked,
        actor=actor,
        entity_type="company",
        entity_id=locked.pk,
        entity_label=locked.name,
        old_values={"status": Company.Status.SUSPENDED.value},
        new_values={"status": Company.Status.ACTIVE.value},
        reason=cleaned,
        severity="critical",
        source=AUDIT_SOURCE_PLATFORM,
        request=request,
        metadata={"suspension_id": str(row.pk)},
    )
    # Phase 11.20 — ниг. эзоҳи ҳамон ҷой дар ``suspend_company``.
    from apps.subscriptions import notifications as saas_notify

    saas_notify.notify_company(
        company=locked,
        event=saas_notify.COMPANY_REACTIVATED,
        data={"suspension_id": str(row.pk)},
        dedupe_key=f"{saas_notify.COMPANY_REACTIVATED}:{row.pk}",
    )
    company.status = locked.status
    return row
