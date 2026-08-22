"""Membership & invitation services (invite, accept, suspend, activate, revoke)."""

from __future__ import annotations

from datetime import timedelta
from urllib.parse import quote

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.utils import (
    generate_token,
    hash_token,
    normalize_email,
    normalize_phone,
)
from apps.permissions.services import assign_role, authz, create_default_scope
from apps.subscriptions import services_entitlements as entitlements
from apps.subscriptions.limit_registry import Limit

from .models import Invitation, Membership


# =============================================================================
# Линки қабули даъват (Phase 19)
# =============================================================================
def invitation_url_base() -> str:
    """Асоси линки қабул — ТАНҲО аз ``INVITATION_URL_BASE``.

    ``request`` ин ҷо ҳеҷ иштирок надорад ва набояд дошта бошад: ҳамон далели
    ``apps.authentication.services.password_reset_url_base`` — ``ALLOWED_HOSTS``
    барои зерсоҳаҳои tenant wildcard дорад, яъне ``Host``-и ҳамлагар аз он
    мегузашт ва даъватшуда линки бо токени ҲАҚИҚӢ, вале ба сайти бегона
    мегирифт.
    """
    return str(getattr(settings, "INVITATION_URL_BASE", "") or "").strip().rstrip("/")


def build_invitation_url(raw_token: str) -> str:
    """``<base>?token=<токен>`` ё сатри холӣ, агар асос танзим нашуда бошад.

    *** ЧАРО QUERY, НА СЕГМЕНТИ РОҲ ***

    Саҳифаи қабул (``frontend/apps/dashboard/app/accept-invitation/page.tsx``)
    токенро аз ``useSearchParams().get("token")`` мехонад ва роҳи динамикӣ
    надорад — ҳамон дарси ``portal.services_customer.build_activation_url``,
    ки шакли ``<base>/<token>`` дошт ва ҳар линки сохташуда 404 медод.

    *** ЧАРО САТРИ ХОЛӢ, НА ИСТИСНО ***

    ``activation_url_base`` дар ҳамин ҳолат 503 мепартояд, зеро он дар роҳи
    СИНХРОНИИ дархости корманд аст ва даъваткунанда бояд фавран хабар гирад.
    Ин ҷо баръакс: линк дар вазифаи Celery сохта мешавад, ки аллакай пас аз
    ҷавоби 201 иҷро мешавад. Истиснои он танҳо як сатри «task failed» медод ва
    даъватро тамоман мекушт. Аз ин рӯ ин ҷо тасмим ба даъваткунандаи вазифа
    мемонад: ӯ log-и ошкор менависад ва мактубро БЕ линк (бо токени хом)
    мефиристад — камтарин зарар.
    """
    base = invitation_url_base()
    if not base:
        return ""
    separator = "&" if "?" in base else "?"
    return f"{base}{separator}token={quote(raw_token, safe='')}"


@transaction.atomic
def create_invitation(
    company,
    *,
    invited_by,
    channel: str = Invitation.Channel.EMAIL,
    email: str = "",
    phone: str = "",
    roles: list[str] | None = None,
    scopes: list[dict] | None = None,
    ttl_hours: int = 72,
    request=None,
) -> tuple[Invitation, str]:
    if channel == Invitation.Channel.EMAIL:
        email = normalize_email(email)
        target = email
    else:
        phone = normalize_phone(phone)
        target = phone
    if not target:
        raise err.ValidationError(
            "Даъватнома ба email ё телефон лозим аст.",
            details=[{"field": "email", "code": "required", "message": "email ё phone лозим."}],
        )

    # Санҷиши ПЕШАКӢ (мулоим): ҷои корбар ҳанӯз банд НАМЕШАВАД — даъватнома
    # метавонад ҳеҷ гоҳ қабул нашавад. Он ин ҷо танҳо барои он аст, ки корбар
    # даҳ даъватномаро нафиристад ва баъд бифаҳмад, ки ҳеҷ кадоме қабул шуда
    # наметавонад. Ҳудуди ҲАҚИҚӢ дар ``accept_invitation`` банд мешавад.
    entitlements.require_capacity(company, Limit.USERS)

    raw_token = generate_token(32)
    try:
        invitation = Invitation.objects.create(
            company=company,
            channel=channel,
            email=email,
            phone=phone,
            target_normalized=target,
            invited_by=invited_by,
            token_hash=hash_token(raw_token),
            intended_roles=roles or [],
            intended_scopes=scopes or [],
            expires_at=timezone.now() + timedelta(hours=ttl_hours),
        )
    except IntegrityError as exc:
        raise err.Conflict(
            "Даъватномаи фаъол барои ин гиранда аллакай вуҷуд дорад.",
            code="invitation_invalid",
            http_status=409,
        ) from exc

    audit.record(
        "membership.invited",
        company=company,
        actor=invited_by,
        entity_type="invitation",
        entity_id=invitation.pk,
        entity_label=target,
        new_values={"roles": roles or [], "channel": channel},
        severity="notice",
        request=request,
    )
    _notify_invitation(invitation, raw_token)
    return invitation, raw_token


def _notify_invitation(invitation: Invitation, raw_token: str) -> None:
    """Best-effort notification; never blocks invitation creation."""
    try:
        from apps.notifications.services import queue_email_invitation

        queue_email_invitation(invitation, raw_token)
    except Exception:  # pragma: no cover - notifications are non-critical here
        pass


@transaction.atomic
def accept_invitation(
    raw_token: str,
    *,
    user=None,
    first_name: str = "",
    last_name: str = "",
    password: str | None = None,
    request=None,
) -> Membership:
    from apps.accounts.models import User

    invitation = (
        Invitation.objects.select_for_update().filter(token_hash=hash_token(raw_token)).first()
    )
    if invitation is None:
        raise err.AppError("Даъватнома нодуруст аст.", code="invitation_invalid", http_status=400)

    if invitation.revoked_at is not None:
        raise err.AppError(
            "Даъватнома бекор карда шуд.", code="invitation_invalid", http_status=400
        )

    # Resolve the target user (existing or newly created from the invite target).
    if user is None:
        target_email = invitation.email or ""
        if target_email:
            user = User.objects.filter(email=normalize_email(target_email)).first()
        if user is None and invitation.phone:
            user = User.objects.filter(phone_normalized=normalize_phone(invitation.phone)).first()

    # Idempotent: already accepted -> return the existing membership, no dup.
    if invitation.accepted_at is not None:
        membership = Membership.all_objects.filter(company=invitation.company, user=user).first()
        if membership is not None:
            return membership

    if invitation.expires_at <= timezone.now():
        raise err.AppError(
            "Даъватнома муддаташ гузашт.", code="invitation_expired", http_status=409
        )

    # *** ЧАРО ПАРОЛ БАРОИ ҲИСОБИ АЛЛАКАЙ МАВҶУД РАД МЕШАВАД ***
    #
    # ``password`` танҳо дар шохаи «корбари НАВ сохта мешавад» истифода
    # мешуд. Агар корбар аллакай вуҷуд медошт, он ХОМӮШОНА партофта мешуд, ва
    # ҷавоб ба ҳар ҳол ``201`` буд.
    #
    # 【ЧЕНИ ЗИНДА】Соҳиби ширкати дуюм корбари мавҷудро даъват кард; он одам
    # дар формаи қабул пароли НАВ навишт:
    #
    #     POST /invitations/accept/  (password: нав)  -> 201 муваффақ
    #     POST /auth/login/          (пароли НАВ)     -> 401
    #     POST /auth/login/          (пароли КӮҲНА)   -> 200
    #
    # Яъне система «шуд» мегӯяд, вале маҳз ҳамон чизе, ки одам навишт, кор
    # намекунад — ва ҳеҷ паём инро намегӯяд. Дар UI бадтар: формаи
    # ``accept-invitation`` пароли ҳатмиро ТАЛАБ мекунад, бинобар ин ҳар
    # корбари мавҷуд маҷбур буд чизе нависад, ки партофта мешавад.
    #
    # Ду роҳи ҳал буд:
    #   * пароли навро ГУЗОШТАН — рад шуд: ҳар кас, ки токени даъватро дошта
    #     бошад, пароли ҳисоби МАВҶУДРО иваз мекард, яъне даъватнома ба
    #     воситаи рабудани ҳисоб табдил меёфт;
    #   * дархостро РАД кардан бо коди ҷудогона — интихоб шуд.
    #
    # Ном низ қасдан гузошта намешавад: профили корбар ба ҳамаи ширкатҳои ӯ
    # тааллуқ дорад ва даъвати як ширкат набояд онро аз нав нависад.
    if user is not None and password:
        raise err.AppError(
            "Ин суроға аллакай ҳисоби BuildHub дорад. Даъват бе парол қабул "
            "мешавад — баъд бо пароли МАВҶУДАИ худ ворид шавед.",
            code="invitation_account_exists",
            http_status=409,
        )

    if user is None:
        if not invitation.email:
            raise err.ValidationError("Барои сохтани корбар email лозим аст.")
        user = User.objects.create_user(
            email=invitation.email,
            password=password,
            first_name=first_name,
            last_name=last_name,
            phone=invitation.phone or "",
        )

    # 【ЧАРО ҶОЙ МАҲЗ ИН ҶО БАНД МЕШАВАД】Ҳудуди ``users`` шумораи узвиятҳои
    # ФАЪОЛИ КОРМАНД аст (``limit_registry._resolve_users``), на шумораи
    # корбарон ва на шумораи даъватномаҳо. Бинобар ин ягона лаҳзаи дуруст —
    # маҳз пеш аз сохтани ``Membership``. Аз ин ҳам муҳимтар: даъват КАРДАН
    # ҳеҷ ҷойро банд намекунад (даъватнома метавонад беҷавоб монад), вале
    # ҚАБУЛ мекунад — аз ин рӯ санҷиш дар ин тараф ҳатмист.
    #
    # Санҷиш ПЕШ аз ``get_or_create`` меравад: пас аз он сатр аллакай вуҷуд
    # дорад ва resolver онро мешумурд, яъне ``current + 1 > limit`` як ҷойро
    # дучанд ҳисоб мекард (хатои off-by-one, ки ҳадди 10-ро ба 9 табдил медод).
    # Тамоми функсия ``@transaction.atomic`` аст, бинобар ин қулфи обунаи
    # ``consume_slot`` то охири ҳамин транзаксия нигоҳ дошта мешавад — ду
    # қабули ҳамзамон дар ҷои охирин навбат мегиранд.
    if not Membership.objects.filter(company=invitation.company, user=user).exists():
        entitlements.consume_slot(invitation.company, Limit.USERS)

    membership, created = Membership.objects.get_or_create(
        company=invitation.company,
        user=user,
        defaults={
            "status": Membership.Status.ACTIVE,
            "joined_at": timezone.now(),
            "invited_by": invitation.invited_by,
        },
    )
    if created:
        # Re-validate the pre-assigned roles against the INVITER's authority at
        # accept time (defense in depth: invitations issued before the grant
        # rules tightened, or an inviter whose permissions were since reduced,
        # must not confer roles the inviter could not grant today).
        from apps.permissions.models import Role
        from apps.permissions.services import authz

        inviter_membership = (
            Membership.objects.filter(
                company=invitation.company,
                user=invitation.invited_by,
                status=Membership.Status.ACTIVE,
            ).first()
            if invitation.invited_by_id
            else None
        )
        for role_code in invitation.intended_roles or ["employee"]:
            role = (
                Role.objects.filter(company=invitation.company, code=role_code).first()
                or Role.objects.filter(company__isnull=True, code=role_code).first()
            )
            if role is None:
                continue
            if not authz.can_invite_with_role(inviter_membership, role):
                continue
            try:
                assign_role(membership, role_code, assigned_by=invitation.invited_by)
            except ValueError:
                continue
        create_default_scope(membership, "company")

    invitation.accepted_at = timezone.now()
    invitation.save(update_fields=["accepted_at", "updated_at"])

    audit.record(
        "membership.accepted",
        company=invitation.company,
        actor=user,
        membership=membership,
        entity_type="membership",
        entity_id=membership.pk,
        new_values={"status": membership.status},
        severity="notice",
        request=request,
    )
    return membership


def _set_membership_status(membership, status, *, by, action, request=None):
    old = membership.status
    membership.status = status
    membership.suspended_at = timezone.now() if status == Membership.Status.SUSPENDED else None
    membership.save(update_fields=["status", "suspended_at", "updated_at"])
    audit.record(
        action,
        company=membership.company,
        actor=by,
        entity_type="membership",
        entity_id=membership.pk,
        old_values={"status": old},
        new_values={"status": status},
        severity="warning",
        request=request,
    )
    return membership


@transaction.atomic
def suspend_membership(membership, *, by, request=None) -> Membership:
    authz.protect_last_owner(membership)
    return _set_membership_status(
        membership,
        Membership.Status.SUSPENDED,
        by=by,
        action="membership.suspended",
        request=request,
    )


@transaction.atomic
def activate_membership(membership, *, by, request=None) -> Membership:
    return _set_membership_status(
        membership, Membership.Status.ACTIVE, by=by, action="membership.activated", request=request
    )


@transaction.atomic
def revoke_membership(membership, *, by, request=None) -> Membership:
    authz.protect_last_owner(membership)
    return _set_membership_status(
        membership, Membership.Status.REVOKED, by=by, action="membership.revoked", request=request
    )
