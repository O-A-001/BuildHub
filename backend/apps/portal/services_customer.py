"""Қабати service-и муштарӣ: сохтан, даъват, фаъолсозӣ, ҳолати портал (9.1).

*** СЕ ҚОИДАИ ИН МОДУЛ ***

1. **Токен ЯКДАФЪАИНА.** Коди хом як бор бармегардад; дар база танҳо
   sha256 мемонад. Ба ``log``/``audit``/``__str__`` на токен меравад, на
   гиранда (email/телефон) дар шакли пурра — танҳо шакли МАСКШУДА.
2. **Ҳар навиштани муҳим дар ``transaction.atomic`` + ``select_for_update``.**
   Даъватномаро ду дархости ҳамзамон (клик-клик, retry-и клиент) метавонанд
   ҳамзамон қабул кунанд; бе қулф ҳарду ``Membership`` месохтанд.
3. **PII ба audit НАМЕРАВАД.** ``new_values`` танҳо рақами муштарӣ, ҳолат ва
   канал дорад.

*** ЧАРО ``accept_invitation`` ТОКЕНРО ТАКРОР ҚАБУЛ НАМЕКУНАД ***

Идемпотентии амал бо НАТИҶА таъмин мешавад, на бо токен: агар муштарӣ аллакай
``active`` бошад, такрори фаъолсозӣ ҳеҷ чизи навро намесозад. Вале худи токен
эътимодномаи (credential) якдафъаина аст — истифодаи дуюми он маънои онро
дорад, ки код аз почта/SMS дуздида шудааст. Аз ин рӯ кӯшиши дуюм ҳамеша
``customer_invitation_invalid`` мегирад (§98, банди 3).
"""

from __future__ import annotations

import logging
from datetime import timedelta
from typing import Any
from urllib.parse import quote

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.utils import generate_token, hash_token, normalize_email, normalize_phone
from apps.crm.services_contacts import mask_email, mask_phone
from apps.memberships.models import Membership, MemberType
from apps.permissions.constants import CUSTOMER_ROLE_CODE
from apps.permissions.services import assign_role, create_default_scope
from apps.procurement.models_foundation import DocumentType
from apps.procurement.services_sequences import allocate_number

from .models_customer import (
    CustomerInvitation,
    CustomerPreference,
    CustomerProfile,
    PortalStatus,
)

User = get_user_model()

log = logging.getLogger("buildhub.portal")

#: Slug-и audit барои муштарӣ.
ENTITY_TYPE = "customer"

#: Мӯҳлати пешфарзи даъватнома (соат).
DEFAULT_INVITE_TTL_HOURS = 72

#: Матритсаи гузариши ``portal_status`` — нуқтаи ЯГОНАи ҳақиқат.
#:
#: ``archived`` ҳолати ниҳоист. ``disabled`` метавонад ба ``invited``
#: баргардад — маҳз ҳамин роҳи «аз нав кушодани» дастрасӣ бо даъвати нав аст.
PORTAL_TRANSITIONS: dict[str, set[str]] = {
    PortalStatus.INVITED: {PortalStatus.ACTIVE, PortalStatus.DISABLED, PortalStatus.ARCHIVED},
    PortalStatus.ACTIVE: {PortalStatus.SUSPENDED, PortalStatus.DISABLED, PortalStatus.ARCHIVED},
    PortalStatus.SUSPENDED: {PortalStatus.ACTIVE, PortalStatus.DISABLED, PortalStatus.ARCHIVED},
    PortalStatus.DISABLED: {PortalStatus.INVITED, PortalStatus.ACTIVE, PortalStatus.ARCHIVED},
    PortalStatus.ARCHIVED: set(),
}

#: Гузаришҳое, ки БЕ САБАБ манъанд — аудит бояд «кӣ ва чаро»-ро дошта бошад.
REASON_REQUIRED: frozenset[str] = frozenset(
    {PortalStatus.SUSPENDED, PortalStatus.DISABLED, PortalStatus.ARCHIVED}
)

#: Ҳолатҳое, ки ҳамаи сессияҳои фаъоли корбарро мебанданд.
#:
#: 【ЧАРО ``Membership.status`` ДАСТ НАМЕХӮРАД】Агар узвият низ ба
#: ``suspended`` мегузашт, ``HasActiveCompany`` пеш аз ҳар чиз
#: ``membership_inactive`` (403) мепартофт ва клиент ҳеҷ гоҳ
#: ``customer_portal_disabled``-ро намедид — яъне UI сабаби воқеиро гуфта
#: наметавонист. Дарвозаи портал ЯККА дар ``portal_status`` мемонад.
SESSION_REVOKING_STATUSES: frozenset[str] = frozenset(
    {PortalStatus.SUSPENDED, PortalStatus.DISABLED, PortalStatus.ARCHIVED}
)

#: Ҳолатҳое, ки даъвати нав қабул мекунанд.
INVITABLE_STATUSES: frozenset[str] = frozenset({PortalStatus.INVITED, PortalStatus.ACTIVE})


def mask_target(channel: str, target: str) -> str:
    """Гирандаро барои audit/log маск мекунад — қимати пурра ҳеҷ ҷо намемонад."""
    if channel == CustomerInvitation.Channel.PHONE:
        return mask_phone(target)
    return mask_email(target)


# =============================================================================
# Линки фаъолсозӣ
# =============================================================================
def activation_url_base() -> str:
    """Асоси линки фаъолсозӣ ё хатои ВОЗЕҲ, агар танзим набошад.

    *** ЧАРО ХАТО, НА FALLBACK (Phase 16, §W1) ***

    Нусхаи пешина ҳангоми холӣ будани танзимот худи токени ХОМро бармегардонд.
    Натиҷа: муштарӣ дар мактуб ба ҷои линк сатри ``xJ8k…`` мегирифт — на
    кушода мешуд, на фаҳмо буд, ва ҳеҷ ҷо ягон хатогӣ сабт намешуд. Линки
    ВАЙРОН аз хатои возеҳ бадтар аст: он корманди даъваткунандаро мутмаин
    мекунад, ки кор шуд.

    ``ServiceUnavailable`` (503), на ``ValidationError`` (400): вуруди корманд
    комилан дуруст аст — НАСБ нодуруст танзим шудааст ва ислоҳро маҳз маъмур
    мекунад. Коди 400 корманди даъваткунандаро ба ҷустуҷӯи хатои худ мефиристод.
    """
    base = str(getattr(settings, "PORTAL_ACTIVATION_URL_BASE", "") or "").strip()
    if not base:
        raise err.ServiceUnavailable(
            "Даъват фиристода намешавад: асоси линки фаъолсозӣ танзим нашудааст.",
            details={"setting": "PORTAL_ACTIVATION_URL_BASE"},
        )
    return base.rstrip("/")


def build_activation_url(raw_token: str) -> str:
    """``<base>?token=<токен>`` — маҳз ҳамон шакле, ки саҳифа мехонад.

    *** ЧАРО QUERY, НА СЕГМЕНТИ РОҲ ***

    Шакли кӯҳна ``f"{base}/{raw_token}"`` буд, вале
    ``frontend/apps/customer-portal/app/activate/page.tsx`` токенро аз
    ``useSearchParams().get("token")`` мегирад ва ҳеҷ роҳи динамикӣ
    (``activate/[token]/``) надорад. Яъне ҳар линки сохташуда 404 медод — ва ин
    ҳеҷ гоҳ ошкор нашуд, зеро дар production токен умуман фиристода намешуд.

    ``quote`` муҳофизати иловагист: ``generate_token`` ``token_urlsafe``
    истифода мебарад ва аллакай бехатар аст, вале ин ҷо ягона ҷои сохтани URL
    мемонад ва набояд ба шакли манбаи токен такя кунад.
    """
    base = activation_url_base()
    separator = "&" if "?" in base else "?"
    return f"{base}{separator}token={quote(raw_token, safe='')}"


# =============================================================================
# Сохтани муштарӣ
# =============================================================================
def create_customer(
    *,
    company,
    contact,
    actor,
    preferred_language: str | None = None,
    notes: str = "",
    request: Any = None,
) -> CustomerProfile:
    """Профили порталро барои контакти CRM месозад.

    Контакт ҲАТМАН ҳамон tenant бошад; такрор -> 409 ``customer_already_active``.
    Дар як транзаксия ``CustomerPreference``-и пешфарз низ сохта мешавад, то
    ҳеҷ муштарӣ бе танзимоти огоҳинома намонад.
    """
    if getattr(contact, "company_id", None) != company.pk:
        raise err.CustomerWrongTenant(details={"contact_id": str(getattr(contact, "pk", ""))})

    existing = CustomerProfile.objects.for_company(company).filter(contact=contact).first()
    if existing is not None:
        raise err.CustomerAlreadyActive(
            "Барои ин контакт профили муштарӣ аллакай вуҷуд дорад.",
            details={"customer_id": str(existing.pk), "customer_number": existing.customer_number},
        )

    language = preferred_language or getattr(contact, "preferred_language", None) or "tg"
    try:
        with transaction.atomic():
            number = allocate_number(company, DocumentType.CUSTOMER, include_year=False)
            customer = CustomerProfile.objects.create(
                company=company,
                contact=contact,
                customer_number=number,
                portal_status=PortalStatus.INVITED,
                preferred_language=language,
                notes=notes,
                created_by=actor,
                updated_by=actor,
            )
            CustomerPreference.objects.create(
                company=company, customer=customer, created_by=actor, updated_by=actor
            )
    except IntegrityError as exc:
        raise err.CustomerAlreadyActive(
            "Барои ин контакт профили муштарӣ аллакай вуҷуд дорад."
        ) from exc

    audit.record(
        "customer.created",
        company=company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=customer.pk,
        entity_label=customer.customer_number,
        new_values={
            "customer_number": customer.customer_number,
            "portal_status": customer.portal_status,
        },
        severity="notice",
        request=request,
    )
    return customer


# =============================================================================
# Даъват
# =============================================================================
def invite_customer(
    *,
    customer: CustomerProfile,
    actor,
    channel: str = CustomerInvitation.Channel.EMAIL,
    ttl_hours: int = DEFAULT_INVITE_TTL_HOURS,
    request: Any = None,
) -> tuple[CustomerInvitation, str]:
    """Даъватномаи нав месозад, фаъолҳои пешинро бекор мекунад ва МАКТУБ мефиристад.

    Токени ХОМ ТАНҲО ин ҷо бармегардад — қабати view худаш қарор мегирад, ки
    онро ба ҷавоб гузорад ё не (``settings.PORTAL_EXPOSE_INVITE_TOKEN``).

    *** ЧАРО ФИРИСТОДАН ИН ҶО ПАЙДО ШУД (Phase 16, §W1) ***

    То ин мавҷ функсия сатрро менавишт, audit мекард ва ``(invitation,
    raw_token)`` бармегардонд — **ва ҳамин**. Ҳеҷ мактуб, ҳеҷ SMS. Дар dev ин
    ноаён буд, зеро ``PORTAL_EXPOSE_INVITE_TOKEN`` токенро ба ҷавоби API
    мегузошт ва QA онро аз он ҷо мегирифт. Дар production бошад ҳамон калид
    ``False`` аст: токен на фиристода мешуд, на нишон дода — яъне ҷараёни
    даъвати муштарӣ УМУМАН кор намекард ва ҳеҷ хатогӣ ҳам намедод.

    Намуна айнан аз даъвати КОРМАНД гирифта шудааст
    (``apps/memberships/services.py::_notify_invitation``): фиристодан
    best-effort аст ва даъватро ҳеҷ гоҳ намеафтонад — сатр аллакай дар база
    аст ва корманд метавонад даъватро такрор кунад.

    *** ЧАРО ЛИНК ПЕШ АЗ НАВИШТАН САНҶИДА МЕШАВАД ***

    ``activation_url_base()`` ҳанӯз пеш аз ``transaction.atomic`` даъват
    мешавад. Вагарна насби нодуруст танзимшуда сатри даъвати МУРДА месохт (ва
    даъвати пешинаи КОРИро бекор мекард!), баъд мактубро наметавонист созад —
    яъне корманд аз як «даъвати нав» дастрасии қаблиро низ гум мекард.
    """
    if customer.portal_status not in INVITABLE_STATUSES:
        raise err.CustomerPortalDisabled(
            "Даъват танҳо барои муштарии фаъол ё даъватшуда фиристода мешавад.",
            details={"portal_status": customer.portal_status},
        )
    if channel not in CustomerInvitation.Channel.values:
        raise err.ValidationError(
            "Канали даъват номаълум аст.",
            details={"channel": channel, "allowed": list(CustomerInvitation.Channel.values)},
        )

    contact = customer.contact
    if channel == CustomerInvitation.Channel.PHONE:
        target = normalize_phone(contact.primary_phone)
    else:
        target = normalize_email(contact.email)
    if not target:
        raise err.ValidationError(
            "Барои даъват контакт бояд email ё телефон дошта бошад.",
            details=[{"field": channel, "code": "required", "message": "Гиранда холист."}],
        )

    ttl = max(int(ttl_hours or DEFAULT_INVITE_TTL_HOURS), 1)
    # Пеш аз ҳар навиштан — ниг. docstring: даъвати мурда бадтар аз рад аст.
    activation_url_base()
    raw_token = generate_token(32)
    now = timezone.now()

    with transaction.atomic():
        # Даъватҳои фаъоли пешин бекор мешаванд — линки кӯҳна бояд бимирад.
        (
            CustomerInvitation.objects.for_company(customer.company)
            .order_by()
            .filter(customer=customer, accepted_at__isnull=True, revoked_at__isnull=True)
            .update(revoked_at=now, updated_at=now)
        )
        try:
            invitation = CustomerInvitation.objects.create(
                company=customer.company,
                customer=customer,
                channel=channel,
                target_normalized=target,
                token_hash=hash_token(raw_token),
                expires_at=now + timedelta(hours=ttl),
                invited_by=actor,
                created_by=actor,
                updated_by=actor,
            )
        except IntegrityError as exc:  # pragma: no cover — танҳо race-и ҳамзамон
            raise err.Conflict(
                "Даъватномаи фаъол аллакай вуҷуд дорад — дархостро такрор кунед."
            ) from exc

        # 【ҚАРОР】``portal_status`` ба ``invited`` ТАНҲО барои муштарии ҳанӯз
        # фаъолнашуда мемонад. Муштарии ``active`` пас аз даъвати такрорӣ
        # ``active`` мемонад: даъвати нав дар ин ҳолат «линки барқарорсозӣ»
        # аст ва баргардонидани ӯ ба ``invited`` сессияи кориро мекушт.
        customer.updated_by = actor
        customer.bump_version()
        customer.save(update_fields=["updated_by", "row_version", "updated_at"])

    audit.record(
        "customer.invited",
        company=customer.company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=customer.pk,
        entity_label=customer.customer_number,
        # Гиранда ТАНҲО дар шакли маскшуда; токен умуман нест.
        new_values={"channel": channel, "target": mask_target(channel, target)},
        severity="notice",
        request=request,
    )
    _deliver_invitation(invitation, raw_token)
    return invitation, raw_token


def _deliver_invitation(invitation: CustomerInvitation, raw_token: str) -> None:
    """Даъватро ба гиранда мерасонад — best-effort, ҳеҷ гоҳ намепартояд.

    Ҳамон қарордоди ``memberships.services._notify_invitation``: сатри
    даъватнома аллакай сохта шудааст ва нокомии қабати паём набояд амали
    кормандро rollback кунад — вай метавонад тугмаи «даъватро такрор фирист»-ро
    занад.

    【КАНАЛИ ``phone``】SMS ҳанӯз васл нашудааст: реестри канал
    (``apps/notifications/channels.py``) ``sms``-ро дар ҳар насб ``is_demo``
    эълон мекунад, зеро ягона адаптери мавҷуда ``ConsoleSmsAdapter`` аст.
    Сохтани роҳи «фиристода шуд»-и хомӯш маҳз ҳамон дурӯғи ҳуҷҷатист, ки
    Phase 14 манъ кард — бинобар ин ин ҷо сатри УСТУВОРи журнал навишта
    мешавад ва қарз ОШКОР эълон мегардад, на пинҳон.
    """
    from . import notifications as portal_notifications

    try:
        if invitation.channel != CustomerInvitation.Channel.EMAIL:
            log.warning(
                "portal_invite_channel_not_wired",
                extra={"invitation_id": str(invitation.pk), "channel": invitation.channel},
            )
            return
        portal_notifications.send_customer_invitation_email(
            invitation=invitation, activation_url=build_activation_url(raw_token)
        )
    except Exception:  # pragma: no cover — қабати паём даъватро намеафтонад
        log.warning("portal_invite_delivery_failed", extra={"invitation_id": str(invitation.pk)})


def revoke_invitations(*, customer: CustomerProfile, actor=None) -> int:
    """Ҳамаи даъватҳои фаъоли муштариро бекор мекунад."""
    now = timezone.now()
    return (
        CustomerInvitation.objects.for_company(customer.company)
        .order_by()
        .filter(customer=customer, accepted_at__isnull=True, revoked_at__isnull=True)
        .update(revoked_at=now, updated_at=now)
    )


# =============================================================================
# Фаъолсозӣ (қабули даъватнома)
# =============================================================================
def _resolve_or_create_user(contact, *, password: str, first_name: str, last_name: str):
    """Корбарро аз email/телефони контакт меёбад ё месозад."""
    email = normalize_email(contact.email)
    phone = normalize_phone(contact.primary_phone)

    user = None
    if email:
        user = User.objects.filter(email=email).first()
    if user is None and phone:
        user = User.objects.filter(phone_normalized=phone).first()
    if user is not None:
        return user, False

    if not email:
        raise err.ValidationError(
            "Барои сохтани ҳисоби портал email лозим аст.",
            details=[{"field": "email", "code": "required", "message": "Контакт email надорад."}],
        )
    user = User.objects.create_user(
        email=email,
        password=password,
        first_name=first_name or contact.first_name or "",
        last_name=last_name or contact.last_name or "",
        phone=contact.primary_phone or "",
    )
    return user, True


def _validate_password(password: str, *, user=None) -> None:
    try:
        validate_password(password, user=user)
    except DjangoValidationError as exc:
        raise err.ValidationError(
            "Парол талаботро қонеъ намекунад.",
            details=[{"field": "password", "code": "invalid", "message": m} for m in exc.messages],
        ) from exc


def accept_invitation(
    *,
    company,
    raw_token: str,
    password: str,
    first_name: str = "",
    last_name: str = "",
    request: Any = None,
) -> CustomerProfile:
    """Даъватномаро қабул мекунад ва дастрасии порталро мекушояд.

    Дар ЯК транзаксия зери ``select_for_update``: санҷиши revoked/expired/
    attempts → корбар → ``Membership(member_type=customer)`` бо нақши
    ``customer`` → пур кардани ``CustomerProfile.user/membership`` →
    ``portal_status=active``.
    """
    if not raw_token:
        raise err.CustomerInvitationInvalid()

    with transaction.atomic():
        invitation = (
            CustomerInvitation.objects.for_company(company)
            .order_by()
            .select_for_update()
            .filter(token_hash=hash_token(raw_token))
            .first()
        )
        if invitation is None:
            raise err.CustomerInvitationInvalid()
        if invitation.revoked_at is not None:
            raise err.CustomerInvitationInvalid("Даъватнома бекор карда шудааст.")
        # Токен ЯКДАФЪАИНА — ниг. docstring-и модул.
        if invitation.accepted_at is not None:
            raise err.CustomerInvitationInvalid("Даъватнома аллакай истифода шудааст.")
        if invitation.attempt_count >= invitation.max_attempts:
            raise err.CustomerInvitationInvalid(
                "Кӯшишҳо аз ҳад зиёд — даъватномаи нав талаб кунед."
            )
        if invitation.expires_at <= timezone.now():
            raise err.CustomerInvitationExpired()

        # Ҳар кӯшиш ҳисоб мешавад — ҳатто агар парол нодуруст барояд.
        invitation.attempt_count += 1
        invitation.save(update_fields=["attempt_count", "updated_at"])

        customer = (
            CustomerProfile.objects.for_company(company)
            .select_related("contact")
            .filter(pk=invitation.customer_id)
            .first()
        )
        if customer is None:
            raise err.CustomerNotFound()
        if customer.portal_status not in {PortalStatus.INVITED, PortalStatus.ACTIVE}:
            raise err.CustomerPortalDisabled(details={"portal_status": customer.portal_status})

        _validate_password(password)
        user, created_user = _resolve_or_create_user(
            customer.contact, password=password, first_name=first_name, last_name=last_name
        )
        if not created_user and not user.is_active:
            raise err.AccountInactive()

        # Ҳамон корбар аллакай ба муштарии ДИГАРИ ҳамин ширкат баста бошад —
        # партиал unique-и (company, user) сатри дуюмро рад мекунад; хатои
        # тозаро пеш аз IntegrityError медиҳем.
        clash = (
            CustomerProfile.objects.for_company(company)
            .filter(user=user)
            .exclude(pk=customer.pk)
            .first()
        )
        if clash is not None:
            raise err.CustomerAlreadyActive(
                "Ин ҳисоб аллакай ба муштарии дигар баста шудааст.",
                details={"customer_id": str(clash.pk)},
            )

        membership = (
            Membership.all_objects.order_by()
            .select_for_update()
            .filter(company=company, user=user)
            .first()
        )
        if membership is None:
            membership = Membership.objects.create(
                company=company,
                user=user,
                status=Membership.Status.ACTIVE,
                member_type=MemberType.CUSTOMER,
                joined_at=timezone.now(),
                invited_by=invitation.invited_by,
            )
            assign_role(membership, CUSTOMER_ROLE_CODE, assigned_by=invitation.invited_by)
            create_default_scope(membership, "company")
        elif membership.member_type != MemberType.CUSTOMER:
            # Корманди ҳамин ширкат наметавонад тавассути портал ба муштарӣ
            # табдил ёбад — ин дарвозаи ``member_type``-ро аз дарун мекушод.
            raise err.CustomerAccessDenied(
                "Ин ҳисоб узвияти кормандии ҳамин ширкатро дорад.",
                details={"member_type": membership.member_type},
            )
        elif membership.status != Membership.Status.ACTIVE:
            membership.status = Membership.Status.ACTIVE
            membership.joined_at = membership.joined_at or timezone.now()
            membership.save(update_fields=["status", "joined_at", "updated_at"])

        # 【ҚАРОР】Пароли корбари МАВҶУДА ин ҷо аз нав гузошта НАМЕШАВАД.
        # Вагарна доштани линки даъват ба «reset password»-и ҳисоби мавҷуда
        # табдил меёфт — ҳатто барои ҳисобе, ки дар ширкати дигар корманд аст.
        customer.user = user
        customer.membership = membership
        customer.portal_status = PortalStatus.ACTIVE
        customer.email_verified = customer.email_verified or (
            invitation.channel == CustomerInvitation.Channel.EMAIL
        )
        customer.phone_verified = customer.phone_verified or (
            invitation.channel == CustomerInvitation.Channel.PHONE
        )
        customer.bump_version()
        customer.save(
            update_fields=[
                "user",
                "membership",
                "portal_status",
                "email_verified",
                "phone_verified",
                "row_version",
                "updated_at",
            ]
        )

        invitation.accepted_at = timezone.now()
        invitation.save(update_fields=["accepted_at", "updated_at"])

    audit.record(
        "customer.activated",
        company=company,
        actor=user,
        membership=membership,
        entity_type=ENTITY_TYPE,
        entity_id=customer.pk,
        entity_label=customer.customer_number,
        new_values={"portal_status": customer.portal_status, "channel": invitation.channel},
        severity="notice",
        request=request,
    )
    return customer


# =============================================================================
# Ҳолати портал
# =============================================================================
def revoke_customer_sessions(customer: CustomerProfile, *, reason: str = "portal_status") -> int:
    """Ҳамаи сессияҳои фаъоли корбари муштариро мебандад."""
    if customer.user_id is None:
        return 0
    from apps.authentication.models import UserSession

    return UserSession.objects.filter(user_id=customer.user_id, revoked_at__isnull=True).update(
        revoked_at=timezone.now(), revoke_reason=reason
    )


def set_portal_status(
    *,
    customer: CustomerProfile,
    to_status: str,
    actor,
    reason: str = "",
    request: Any = None,
) -> CustomerProfile:
    """Ҳолати порталро тибқи матритса иваз мекунад.

    ``suspended``/``disabled``/``archived`` ҳамаи сессияҳои фаъоли ин корбарро
    фавран мебанданд — вагарна access-токени мавҷуда то анҷоми мӯҳлаташ кор
    мекард ва «бастани дастрасӣ» то 15 дақиқа таъхир мешуд.
    """
    if to_status not in PortalStatus.values:
        raise err.ValidationError(
            "Ҳолати портал номаълум аст.",
            details={"to_status": to_status, "allowed": list(PortalStatus.values)},
        )
    from_status = customer.portal_status
    if to_status == from_status:
        return customer
    allowed = PORTAL_TRANSITIONS.get(from_status, set())
    if to_status not in allowed:
        raise err.Conflict(
            "Гузариши ҳолати портал иҷозат дода намешавад.",
            details={
                "from_status": from_status,
                "to_status": to_status,
                "allowed": sorted(allowed),
            },
        )
    if to_status in REASON_REQUIRED and not (reason or "").strip():
        raise err.ValidationError(
            "Барои ин гузариш сабаб ҳатмист.",
            details=[{"field": "reason", "code": "required", "message": "Сабабро нависед."}],
        )

    customer.portal_status = to_status
    customer.updated_by = actor
    customer.bump_version()
    customer.save(update_fields=["portal_status", "updated_by", "row_version", "updated_at"])

    revoked = 0
    if to_status in SESSION_REVOKING_STATUSES:
        revoked = revoke_customer_sessions(customer, reason=f"portal_{to_status}")
        revoke_invitations(customer=customer, actor=actor)

    audit.record(
        "customer.portal_status_changed",
        company=customer.company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=customer.pk,
        entity_label=customer.customer_number,
        old_values={"portal_status": from_status},
        new_values={"portal_status": to_status, "sessions_revoked": revoked},
        reason=reason,
        severity="warning",
        request=request,
    )
    return customer


def touch_last_login(customer: CustomerProfile) -> None:
    """``last_login_at``-ро нав мекунад — бе bump-и version (шумораи техникӣ)."""
    customer.last_login_at = timezone.now()
    customer.save(update_fields=["last_login_at", "updated_at"])


def get_preference(customer: CustomerProfile) -> CustomerPreference:
    """Танзимоти огоҳиномаро мегирад ё месозад (муштариёни кӯҳна)."""
    preference = getattr(customer, "preference", None)
    if preference is not None:
        return preference
    preference, _created = CustomerPreference.objects.get_or_create(
        company=customer.company, customer=customer
    )
    return preference


def update_preference(
    *,
    customer: CustomerProfile,
    channel_in_app: bool | None = None,
    channel_email: bool | None = None,
    channel_sms: bool | None = None,
    event_types: list[str] | None = None,
) -> CustomerPreference:
    """Танзимоти огоҳиномаро нав мекунад (танҳо майдонҳои фиристодашуда)."""
    preference = get_preference(customer)
    updates: list[str] = []
    for field, value in (
        ("channel_in_app", channel_in_app),
        ("channel_email", channel_email),
        ("channel_sms", channel_sms),
        ("event_types", event_types),
    ):
        if value is not None:
            setattr(preference, field, value)
            updates.append(field)
    if updates:
        preference.bump_version()
        preference.save(update_fields=[*updates, "row_version", "updated_at"])
    return preference


def resolve_customer_for_user(*, company, user) -> CustomerProfile | None:
    """Профили муштариро аз ҷуфти (ширкат, корбар) меёбад."""
    if user is None or not getattr(user, "is_authenticated", False):
        return None
    return (
        CustomerProfile.objects.for_company(company)
        .select_related("contact", "preference")
        .filter(user=user)
        .first()
    )
