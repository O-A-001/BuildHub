"""Сервиси делегатсияи тасдиқ (Phase 13, W1-A).

*** ҚАРОРИ МЕЪМОРИИ №1 — ЗАНҶИР ҲАЛ НАМЕШАВАД ***

Агар A ҳуқуқи худро ба B диҳад ва B ба C, оё C метавонад аз номи A қарор
гирад? Ҷавоби ин модул: **НЕ**. Делегатсия ЯК қадам аст ва ҳеҷ гоҳ transitive
намешавад.

Сабабҳо, аз муҳимтарин ба камтар:

1. **Ҳеҷ кас ба он розигӣ надодааст.** A ба B бовар кард — ин қарори ошкори
   ӯст. C-ро A шояд умуман нашиносад. Занҷири ҳалшаванда маънои онро дошт, ки
   B метавонад ҳуқуқи A-ро ба ҳар кас гузаронад ва A инро ҳатто набинад.
2. **Аудит хондашаванда мемонад.** ``on_behalf_of`` ЯК ном аст, на роҳи
   «A→B→C». Ҳисоботи мутобиқат бо ҷуфти «кӣ пахш кард / аз номи кӣ» кор
   мекунад; занҷири чуқур ҳар сатрро ба таҳқиқот табдил медод.
3. **Ҳалли занҷир пурсиши бе ҳадди боло аст.** Дар ҳар қарор гузариши графи
   делегатсия лозим мешуд — дар роҳи ГАРМИ муҳаррики тасдиқ.

Ин қарор ОШКОР аст ва тести ``test_chain_does_not_grant_transitive_rights``
маҳз ҳаминро мустаҳкам мекунад. Сохтани занҷири A→B→C МАНЪ НЕСТ (ҳар кадоме
делегатсияи мустақили худ аст), вале ҳал НАМЕШАВАД.

*** ҚАРОРИ МЕЪМОРИИ №2 — ДАВР БА ҲАР ҲОЛ МАНЪ АСТ ***

Азбаски занҷир ҳал намешавад, давр (A→B, B→A) техникӣ безарар аст. Бо вуҷуди
ин он 422 мегирад: давр ҲАМЕША хатои корбар аст («ҳарду ба рухсатӣ мераванд ва
ҳуҷҷат ба ҳеҷ кас намемонад»), ва агар рӯзе қоидаи ҳал иваз шавад, маълумоти
аллакай вайрон дар база мемонд. Дарвоза ҳоло арзон аст, баъдтар — мигратсияи
маълумот.

*** ҚАРОРИ МЕЪМОРИИ №3 — ДЕЛЕГАТСИЯ ИҶОЗАТ НАМЕДИҲАД, СУПОРИШ МЕДИҲАД ***

Сатри делегатсия ҳуқуқи RBAC-и делегаторро ба делегат НАМЕКӮЧОНАД. Он танҳо
СУПОРИШи қадами тасдиқро мекӯчонад (``ApprovalStep.approver_user``/
``approver_role``). Яъне делегат бояд иҷозати домении худро (масалан
``finance.approve_invoice``) ДОШТА БОШАД, ва делегатор низ бояд онро ҲОЛО
дошта бошад.

Бе ин қоида делегатсия ба муҳаррики эскалатсияи имтиёз табдил меёфт: ҳар
директор метавонист ба ҳар корманди бе ҳеҷ иҷозат ҳуқуқи имзои молиявӣ диҳад
ва тамоми ҷадвали нақшҳо бемаъно мешуд. Ҳамон қарори Phase 12 дар доираи
(scope) калидҳои API: калид наметавонад аз соҳиби худ зиёдтар тавонад.
"""

from __future__ import annotations

import datetime as dt
from typing import Any, Final

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err

from . import events
from .models_approval import ApprovalDelegation

__all__ = [
    "DELEGATION_ENTITY_TYPE",
    "MAX_DELEGATION_DAYS",
    "active_delegations_for",
    "announce_delegated_decision",
    "create_delegation",
    "delegation_queryset",
    "max_delegation_days",
    "revoke_delegation",
    "update_delegation",
]

#: Slug-и audit — ҳамон қарордоди ``procurement_approval_decision``.
DELEGATION_ENTITY_TYPE: Final = "approval_delegation"

#: Ҳадди ПЕШФАРЗи давомнокӣ. Делегатсияи «то охири сол» ҳамон делегатсияи
#: беохир аст: касе, ки онро сохт, то моҳи сеюм фаромӯш мекунад. Ним сол ҳадди
#: болост, ва такрори ошкор аз сатри абадӣ хеле беҳтар аст.
MAX_DELEGATION_DAYS: Final = 180


def max_delegation_days() -> int:
    """Ҳадди давомнокӣ; бо ``APPROVAL_DELEGATION_MAX_DAYS`` иваз мешавад.

    Аз ``settings`` бо ``getattr`` хонда мешавад, на ҳамчун калиди ҳатмӣ:
    ҳамон намунаи ``IDEMPOTENCY_TTL_SECONDS`` — набудани калид маънои
    «пешфарзи сахтгирона»-ро дорад, на садама ҳангоми оғоз.
    """
    value = getattr(settings, "APPROVAL_DELEGATION_MAX_DAYS", MAX_DELEGATION_DAYS)
    try:
        days = int(value)
    except (TypeError, ValueError):  # pragma: no cover — танзимоти вайрон
        return MAX_DELEGATION_DAYS
    return days if days > 0 else MAX_DELEGATION_DAYS


# =============================================================================
# Хониш
# =============================================================================
def delegation_queryset(company):
    """Ҳамаи делегатсияҳои ширкат бо ``select_related``-и ҳатмӣ.

    ``delegator__user``/``delegate__user`` ҳамеша кашида мешаванд: ҳар банди
    рӯйхат ва ҳар сатри аудит номи ҳарду тарафро талаб мекунад ва бе ин ду
    ``JOIN`` ҳар сатр ду пурсиши иловагӣ мегирифт.
    """
    return ApprovalDelegation.objects.for_company(company).select_related(
        "delegator", "delegator__user", "delegate", "delegate__user"
    )


def active_delegations_for(membership, *, kind: str = "", at: Any = None):
    """Делегатсияҳое, ки ҲОЗИР ба ``membership`` кор мекунанд.

    ЯК пурсиш. Филтри тиреза дар SQL меравад (индекси
    ``ix_apprdeleg_delegate_win``), филтри ``document_types`` дар Python —
    рӯйхати JSON дар SQLite ва PostgreSQL ду синтаксиси гуногун дорад ва
    шумораи сатрҳо ин ҷо ҳамеша якрақама аст.

    ``kind`` — коди ЯГОНАИ сабад (``purchase_request``, ``construction_document``…).
    Холӣ будани он маънои «ҳамаи навъҳо»-ро дорад.
    """
    if membership is None or not getattr(membership, "is_active", False):
        return []
    moment = at or timezone.now()
    rows = list(
        ApprovalDelegation.objects.for_company_id(membership.company_id)
        .filter(
            delegate_id=membership.pk,
            is_active=True,
            revoked_at__isnull=True,
            starts_at__lte=moment,
            ends_at__gt=moment,
        )
        .select_related("delegator", "delegator__user")
        .order_by("starts_at", "pk")
    )
    if not kind:
        return rows
    return [row for row in rows if row.covers(kind)]


# =============================================================================
# Санҷишҳо
# =============================================================================
def _membership_or_404(company, membership_id):
    """Узвияти ҲАМИН ширкат; ширкати бегона → 404, на 403.

    404 қасдан аст: мавҷудияти узвият дар ширкати дигар худаш маълумот аст
    (ҳамон қоидаи ``TenantScopedViewSetMixin``).
    """
    from apps.memberships.models import Membership

    row = (
        Membership.objects.filter(company=company, pk=membership_id)
        .select_related("user", "company")
        .first()
    )
    if row is None:
        raise err.NotFound(
            "Узвият ёфт нашуд.",
            details={"entity": "membership", "membership_id": str(membership_id)},
        )
    return row


def _validate_window(starts_at: dt.datetime, ends_at: dt.datetime) -> None:
    if ends_at <= starts_at:
        raise err.ApprovalDelegationInvalid(
            details={
                "reason": "dates",
                "field": "ends_at",
                "message": "Санаи анҷом бояд аз санаи оғоз дертар бошад.",
            }
        )
    limit = max_delegation_days()
    if (ends_at - starts_at) > dt.timedelta(days=limit):
        raise err.ApprovalDelegationInvalid(
            details={
                "reason": "duration",
                "field": "ends_at",
                "max_days": limit,
                "message": f"Давомнокии делегатсия аз {limit} рӯз зиёд шуда наметавонад.",
            }
        )


def _validate_kinds(document_types: list[str]) -> list[str]:
    """Кодҳои навъро бо реестри сабад месанҷад — коди «озод» ба база намеафтад.

    *** ДУ ДАРВОЗА, НА ЯК ***

    1. коди НОШИНОС (``reason="scope"``) — имлои вайрон ё навъи ихтироъшуда;
    2. коди ШИНОС, вале ДЕЛЕГАТСИЯНОПАЗИР (``reason="not_delegatable"``).

    Дарвозаи дуюм аз мавҷи W3-A аст. То он ``document_types=["construction_document"]``
    бе ҳеҷ хато ба база меафтод ва делегатсия ХОМӮШОНА ҳеҷ кор намекард:
    ``_delegated_step`` танҳо дар муҳаррики МАРКАЗӢ даъват мешавад, бинобар ин
    сатр «фаъол» менамуд ва ҳеҷ супоришро намекӯчонид. Корбар инро танҳо пас
    аз он мефаҳмид, ки ҳуҷҷат дар навбат мехобид ва ҳеҷ кас имзо намекард —
    яъне бадтарин навъи хатои хомӯш.
    """
    from .services_inbox import inbox_kinds

    known = inbox_kinds()
    cleaned = [str(code).strip() for code in (document_types or []) if str(code).strip()]
    unknown = sorted({code for code in cleaned if code not in known})
    delegatable = sorted(code for code, row in known.items() if row.supports_delegation)
    if unknown:
        raise err.ApprovalDelegationInvalid(
            details={
                "reason": "scope",
                "field": "document_types",
                "unknown": unknown,
                "known": sorted(known),
            }
        )
    blocked = sorted({code for code in cleaned if not known[code].supports_delegation})
    if blocked:
        raise err.ApprovalDelegationInvalid(
            details={
                "reason": "not_delegatable",
                "field": "document_types",
                "not_delegatable": blocked,
                "delegatable": delegatable,
            }
        )
    # Тартиби устувор ва бе такрор — ду сатри якхела дар JSON маъно надоранд.
    return sorted(set(cleaned))


def _validate_pair(delegator, delegate) -> None:
    if delegator.pk == delegate.pk:
        raise err.ApprovalDelegationInvalid(
            details={"reason": "self", "field": "delegate"},
        )
    if delegator.company_id != delegate.company_id:  # pragma: no cover — ҳарду аз ҳамон ширкат
        raise err.TenantMismatch()
    for row, field in ((delegator, "delegator"), (delegate, "delegate")):
        if not row.is_active:
            raise err.ApprovalDelegationInvalid(
                details={
                    "reason": "inactive",
                    "field": field,
                    "membership_id": str(row.pk),
                    "status": row.status,
                }
            )
    from apps.memberships.models import MemberType

    for row, field in ((delegator, "delegator"), (delegate, "delegate")):
        if row.member_type == MemberType.CUSTOMER:
            # Узвияти муштарӣ ҳеҷ иҷозати дохилӣ надорад ва наметавонад
            # тасдиқкунанда бошад — ин дарвоза ҳамон дарвозаи
            # ``HasActiveCompany._check_member_type`` аст, вале дар ҷои сервис.
            raise err.ApprovalDelegationInvalid(
                details={"reason": "inactive", "field": field, "member_type": row.member_type}
            )


def _assert_no_cycle(*, company, delegator, delegate, starts_at, ends_at, exclude_pk=None) -> None:
    """Давр манъ аст — ҳатто он даври чуқур, ки ҳоло ҳал намешавад.

    Граф аз ДЕЛЕГАТ ба ДЕЛЕГАТОР гашта мешавад: агар аз ``delegate`` бо
    делегатсияҳои бо ин тиреза ҳамҷоя ба ``delegator`` расидан мумкин бошад,
    сатри нав ҳалқа мебандад.

    Танҳо делегатсияҳое, ки тирезаи онҳо бо тирезаи сатри нав БУРИШ доранд,
    ба ҳисоб мераванд: делегатсияи моҳи гузашта ва делегатсияи соли оянда
    ҳеҷ гоҳ ҳамзамон кор намекунанд ва «давр»-и онҳо тахайюлист.
    """
    rows = list(
        ApprovalDelegation.objects.for_company(company)
        .filter(
            is_active=True, revoked_at__isnull=True, starts_at__lt=ends_at, ends_at__gt=starts_at
        )
        .exclude(pk=exclude_pk)
        .values_list("pk", "delegator_id", "delegate_id")
    )
    outgoing: dict[Any, list[tuple[Any, Any]]] = {}
    for pk, from_id, to_id in rows:
        outgoing.setdefault(from_id, []).append((to_id, pk))

    target = delegator.pk
    stack: list[tuple[Any, list[Any]]] = [(delegate.pk, [])]
    seen: set[Any] = set()
    while stack:
        current, path = stack.pop()
        if current == target:
            raise err.ApprovalDelegationCycle(
                details={
                    "chain": [str(delegator.pk), str(delegate.pk), *(str(pk) for pk in path)],
                    "delegator_id": str(delegator.pk),
                    "delegate_id": str(delegate.pk),
                }
            )
        if current in seen:
            continue
        seen.add(current)
        for next_id, edge_pk in outgoing.get(current, ()):
            stack.append((next_id, [*path, edge_pk]))


# =============================================================================
# Навиштан
# =============================================================================
def create_delegation(
    *,
    company,
    delegator_id,
    delegate_id,
    starts_at: dt.datetime,
    ends_at: dt.datetime,
    document_types: list[str] | None = None,
    reason: str = "",
    actor=None,
    actor_membership=None,
    request: Any = None,
) -> ApprovalDelegation:
    """Делегатсияи нав. Ҳамаи дарвозаҳо ПЕШ аз навиштан.

    ``actor_membership`` узвияти касест, ки дархостро мефиристад. Агар он аз
    ``delegator`` фарқ кунад, иҷозати ``approval.delegate_for_others`` талаб
    мешавад — вагарна ҳар соҳиби ``approval.delegate_manage`` метавонист
    ҳуқуқи директорро ба худаш «супорад».
    """
    delegator = _membership_or_404(company, delegator_id)
    delegate = _membership_or_404(company, delegate_id)
    _ensure_may_delegate_for(actor_membership, delegator)
    _validate_pair(delegator, delegate)
    _validate_window(starts_at, ends_at)
    kinds = _validate_kinds(document_types or [])
    _assert_no_cycle(
        company=company,
        delegator=delegator,
        delegate=delegate,
        starts_at=starts_at,
        ends_at=ends_at,
    )

    with transaction.atomic():
        row = ApprovalDelegation.objects.create(
            company=company,
            delegator=delegator,
            delegate=delegate,
            starts_at=starts_at,
            ends_at=ends_at,
            document_types=kinds,
            reason=(reason or "").strip()[:2000],
            is_active=True,
            created_by=actor,
            updated_by=actor,
        )
        _audit("created", row, actor=actor, actor_membership=actor_membership, request=request)
        _announce(row, events.DELEGATION_CREATED)
    return row


def update_delegation(
    delegation: ApprovalDelegation,
    *,
    expected_version: int,
    starts_at: dt.datetime | None = None,
    ends_at: dt.datetime | None = None,
    document_types: list[str] | None = None,
    reason: str | None = None,
    actor=None,
    actor_membership=None,
    request: Any = None,
) -> ApprovalDelegation:
    """Таҳрири тирезаву доира бо қулфи оптимистӣ.

    Ивази ``delegator``/``delegate`` МУМКИН НЕСТ: он делегатсияи ДИГАР аст ва
    бояд аудити худро дошта бошад. Таҳрири «кӣ ба кӣ» сатри аллакай истифодашуда
    ва қарорҳои бо он гирифташударо бемаъно мекард.
    """
    from apps.common.versioning import lock_and_check

    _ensure_may_delegate_for(actor_membership, delegation.delegator)
    with transaction.atomic():
        locked = lock_and_check(
            ApprovalDelegation,
            pk=delegation.pk,
            company=delegation.company,
            expected_version=expected_version,
            entity_type=DELEGATION_ENTITY_TYPE,
        )
        if not locked.is_active or locked.revoked_at is not None:
            raise err.ApprovalDelegationInvalid(
                details={
                    "reason": "inactive",
                    "field": "is_active",
                    "delegation_id": str(locked.pk),
                }
            )
        before = _snapshot(locked)
        new_starts = starts_at or locked.starts_at
        new_ends = ends_at or locked.ends_at
        _validate_window(new_starts, new_ends)
        _assert_no_cycle(
            company=locked.company,
            delegator=locked.delegator,
            delegate=locked.delegate,
            starts_at=new_starts,
            ends_at=new_ends,
            exclude_pk=locked.pk,
        )
        locked.starts_at = new_starts
        locked.ends_at = new_ends
        if document_types is not None:
            locked.document_types = _validate_kinds(document_types)
        if reason is not None:
            locked.reason = reason.strip()[:2000]
        locked.updated_by = actor
        locked.bump_version()
        locked.save(
            update_fields=[
                "starts_at",
                "ends_at",
                "document_types",
                "reason",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )
        _audit(
            "updated",
            locked,
            actor=actor,
            actor_membership=actor_membership,
            request=request,
            old_values=before,
        )
    return locked


def revoke_delegation(
    delegation: ApprovalDelegation,
    *,
    expected_version: int | None = None,
    reason: str = "",
    actor=None,
    actor_membership=None,
    request: Any = None,
) -> ApprovalDelegation:
    """Бекоркунии ПЕШ АЗ МӮҲЛАТ — сатр soft-delete НАМЕШАВАД.

    Делегатсияи бекоршуда далели аудит аст: маҳз ӯ мефаҳмонад, чаро қарори
    дирӯза аз номи каси дигар гирифта шуд ва имрӯз дигар не. Ҳазфи сатр ин
    ҷавобро нест мекард.

    Такрори бекоркунӣ idempotent аст: сатри аллакай бекоршуда ҳамон тавр
    бармегардад ва 409 намедиҳад — тугмаи дубора пахшшуда хатои корбар нест.
    """
    from apps.common.versioning import lock_and_check

    _ensure_may_delegate_for(actor_membership, delegation.delegator)
    with transaction.atomic():
        if expected_version is None:
            locked = (
                ApprovalDelegation.objects.for_company(delegation.company)
                .select_for_update()
                .select_related("delegator", "delegate")
                .get(pk=delegation.pk)
            )
        else:
            locked = lock_and_check(
                ApprovalDelegation,
                pk=delegation.pk,
                company=delegation.company,
                expected_version=expected_version,
                entity_type=DELEGATION_ENTITY_TYPE,
            )
        if not locked.is_active:
            return locked
        locked.is_active = False
        locked.revoked_at = timezone.now()
        locked.revoked_by = actor
        locked.updated_by = actor
        locked.bump_version()
        locked.save(
            update_fields=[
                "is_active",
                "revoked_at",
                "revoked_by",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )
        _audit(
            "revoked",
            locked,
            actor=actor,
            actor_membership=actor_membership,
            request=request,
            reason=reason,
            severity="notice",
        )
        _announce(locked, events.DELEGATION_REVOKED)
    return locked


# =============================================================================
# Иҷозат
# =============================================================================
#: Делегатсия барои ХУД.
MANAGE_PERMISSION: Final = "approval.delegate_manage"
#: Делегатсия аз номи КАСИ ДИГАР — ниг. сабаб дар ``_ensure_may_delegate_for``.
FOR_OTHERS_PERMISSION: Final = "approval.delegate_for_others"


def _ensure_may_delegate_for(actor_membership, delegator) -> None:
    """Сохтани делегатсия барои каси дигар иҷозати ҶУДО талаб мекунад.

    ``approval.delegate_manage`` ба даҳҳо нақш дода мешавад ва маънои «ман
    метавонам супоришҳои ХУДРО супорам»-ро дорад. Бе дарвозаи дуюм ҳамон код
    маънои «ман метавонам супоришҳои ҲАР КАСРО ба ҳар кас супорам»-ро мегирифт
    — яъне як иҷозати сатҳи миёна тамоми ҷадвали тасдиқи ширкатро мекушод.
    Ҳамон қарори ``integration.manage_api_keys``: коди пурқувват дар ҳеҷ
    шаблони нақш нест ва танҳо ба ``owner`` (бо ``*``) меафтад.
    """
    if actor_membership is None:  # даъвати дохилӣ (seed, вазифаи даврӣ)
        return
    if actor_membership.pk == delegator.pk:
        return
    from apps.permissions.services import authz

    if not authz.has_permission(actor_membership, FOR_OTHERS_PERMISSION):
        raise err.PermissionDenied(
            "Делегатсия аз номи корбари дигар иҷозати алоҳида талаб мекунад.",
            details={
                "required_permission": FOR_OTHERS_PERMISSION,
                "delegator_id": str(delegator.pk),
            },
        )


# =============================================================================
# Аудит ва рӯйдод
# =============================================================================
def _snapshot(row: ApprovalDelegation) -> dict[str, Any]:
    """Ҳолати сатр барои audit; ``reason`` матни озод аст ва ба log намеравад."""
    return {
        "delegator_id": str(row.delegator_id),
        "delegate_id": str(row.delegate_id),
        "starts_at": row.starts_at.isoformat() if row.starts_at else None,
        "ends_at": row.ends_at.isoformat() if row.ends_at else None,
        "document_types": list(row.document_types or []),
        "is_active": row.is_active,
    }


def _audit(
    action: str,
    row: ApprovalDelegation,
    *,
    actor,
    actor_membership,
    request,
    old_values: dict[str, Any] | None = None,
    reason: str = "",
    severity: str = "notice",
) -> None:
    """Аудити делегатсия — ҲАР ДУ тараф дар ҳар сатр.

    ``metadata`` ҷуфти «делегатор / делегат»-ро ҷудогона мебарад, то ҷустуҷӯи
    «ҳамаи делегатсияҳои фалонӣ» филтри оддии луғат бошад, на хондани матн.
    """
    audit.record(
        f"documents.approval_delegation.{action}",
        company=row.company,
        actor=actor,
        membership=actor_membership,
        entity_type=DELEGATION_ENTITY_TYPE,
        entity_id=row.pk,
        entity_label=str(row),
        old_values=old_values,
        new_values=_snapshot(row),
        metadata={
            "delegator": _membership_ref(row.delegator),
            "delegate": _membership_ref(row.delegate),
        },
        reason=reason,
        severity=severity,
        request=request,
    )


def _membership_ref(membership) -> dict[str, str]:
    user = getattr(membership, "user", None)
    return {
        "membership_id": str(getattr(membership, "pk", "") or ""),
        "user_id": str(getattr(membership, "user_id", "") or ""),
        "display_name": (getattr(user, "get_full_name", lambda: "")() or getattr(user, "email", ""))
        if user is not None
        else "",
    }


def _announce(row: ApprovalDelegation, event_code: str) -> None:
    """Пахши дохилӣ + канали берунӣ — ҳарду BEST-EFFORT.

    Тартиб муҳим аст: ``publish_domain_event_after_commit`` рӯйдодро ПАС аз
    commit мефиристад (ҳодисаи rollback-шуда ба сервери шарик намеравад), дар
    ҳоле ки пахши WebSocket дар ҳамин ҷо меравад — он паёми муваққатист ва
    такрори он зараре надорад.
    """
    from apps.integrations.hooks import publish_domain_event_after_commit

    payload = events.delegation_payload(row)
    events.broadcast_documents(row.company_id, event_code, payload)
    publish_domain_event_after_commit(
        row.company,
        event_code,
        payload,
        dedupe=(str(row.pk), event_code, row.row_version),
    )


def announce_delegated_decision(
    decision,
    *,
    delegate_membership,
    delegator_membership,
    kind: str,
) -> None:
    """``approval.delegated_decision`` — соҳиби қадам БОЯД инро фавран бубинад.

    Даъваткунанда ``apps/procurement/services_approvals.decide`` аст. Функсия
    маҳз ин ҷо зиндагӣ мекунад (на дар ``procurement``), зеро рӯйдод ба домени
    ``documents`` тааллуқ дорад ва каталог ҳамон домени соҳибро талаб мекунад.
    """
    from apps.integrations.hooks import publish_domain_event_after_commit

    payload = events.delegated_decision_payload(
        decision,
        kind=kind,
        delegate_membership_id=getattr(delegate_membership, "pk", None),
        on_behalf_of_membership_id=getattr(delegator_membership, "pk", None),
    )
    company = getattr(delegate_membership, "company", None)
    company_id = getattr(delegate_membership, "company_id", None)
    events.broadcast_documents(company_id, events.DELEGATED_DECISION, payload)
    if company is not None:
        publish_domain_event_after_commit(
            company,
            events.DELEGATED_DECISION,
            payload,
            dedupe=(str(decision.pk), events.DELEGATED_DECISION),
        )
