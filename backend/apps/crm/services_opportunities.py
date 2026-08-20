"""Қабати хидматии Opportunity — марҳилаҳо, талабот ва хотимаи deal.

Фарқи асосии ин модул аз ``services_leads``: ҳаракати марҳила на танҳо ба
матритса, балки ба ҲОЛАТИ ВОҚЕИИ маълумот вобаста аст. «Ба марҳилаи
``reservation`` гузар» бе банди воқеии объект маънои надорад — deal-и дурӯғ
пешравии дурӯғ мебарорад ва ҳисоботи қубур (pipeline) ба он асос меёбад.

Барои ҳамин ҳар марҳилаи калидӣ ТАЛАБОТИ санҷидашаванда дорад ва санҷиш маҳз
дар ҳамин ҷо (қабати service) иҷро мешавад, на дар frontend: frontend танҳо
интерфейс аст ва ҳар клиенти дигар (mobile, import, integration) ҳамон қоидаро
такрор кардан намехоҳад ва набояд.

Тартиби ҳатмии ҳар mutation ҳамон аст: expected_version -> atomic ->
lock_and_check -> санҷиши гузариш -> навишт + row_version -> таърих -> audit ->
огоҳинома.
"""

from __future__ import annotations

from collections.abc import Callable
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.versioning import lock_and_check

from apps.crm import meta as crm_meta
from .models import (
    CRMHistorySource,
    DealStage,
    LostReason,
    Opportunity,
    OpportunityStageHistory,
    PropertyShowing,
    UnitInterest,
)

#: Slug-и entity барои audit ва ``lock_and_check``.
OPPORTUNITY_ENTITY = "crm_opportunity"

_CENTS = Decimal("0.01")

#: Ҳолатҳое, ки deal-ро хотимаёфта мешуморанд — марҳила дигар ҳаракат намекунад.
CLOSED_STATUSES = (
    Opportunity.Status.WON,
    Opportunity.Status.LOST,
    Opportunity.Status.CANCELLED,
    Opportunity.Status.ARCHIVED,
)


# --- Ҳисоби арзиш ------------------------------------------------------------
def compute_weighted_value(estimated_value, probability_percent) -> Decimal | None:
    """``estimated_value * probability_percent / 100`` — ҳамеша ``Decimal``.

    Пул ҳеҷ гоҳ ``float`` намешавад: ҷамъи қубур аз даҳҳо deal ҷамъ мешавад ва
    хатои дуӣ (binary) ҳар дафъа калон мешавад. Ҳисоб бо ``Decimal`` ва
    ``ROUND_HALF_UP`` то ду рақами баъди вергул мешавад — ҳамон қоидаи Phase 2.
    """
    if estimated_value is None:
        return None
    value = Decimal(estimated_value)
    probability = Decimal(int(probability_percent or 0))
    return (value * probability / Decimal(100)).quantize(_CENTS, rounding=ROUND_HALF_UP)


# --- Луғати марҳилаҳо --------------------------------------------------------
def stage_queryset(company):
    """Марҳилаҳои дастрас: сатрҳои глобалӣ (``company IS NULL``) + аз они ширкат.

    ``DealStage`` ``TenantOwnedModel`` НЕСТ (``company`` метавонад NULL бошад),
    бинобар ин ``for_company`` вуҷуд надорад ва доира ошкоро сохта мешавад —
    вагарна марҳилаҳои ширкати дигар ба рӯйхат меафтоданд.
    """
    return DealStage.objects.filter(Q(company__isnull=True) | Q(company=company))


def ensure_system_deal_stages(company) -> None:
    """Марҳилаҳои системавии ширкатро (агар набошанд) месозад — idempotent.

    Луғати марҳилаҳо ҳангоми provisioning-и ширкат seed НАМЕШАВАД, вале
    конверсия бе марҳилаи ибтидоӣ имконнопазир аст. Ба ҷои он ки корбар пеш аз
    аввалин deal маҷбур шавад луғатро дастӣ пур кунад, набудани онро ҳамин ҷо
    ислоҳ мекунем. ``get_or_create`` бо калиди (company, code) такрорро
    намедиҳад, бинобар ин даъвати такрорӣ бехатар аст.
    """
    for index, code in enumerate(DealStage.SYSTEM_CODES):
        DealStage.objects.get_or_create(
            company=company,
            code=code,
            defaults={
                # *** ЧАРО НОМ ХОЛӢ АСТ ***
                #
                # Пештар ин ҷо `code.replace("_", " ").title()` буд, яъне матни
                # АНГЛИСӢ дар сатри пойгоҳ яхбаста мешуд. Дар стеки зинда чен
                # шуд: `?locale=tg`, `?locale=ru` ва `?locale=en` ҳар сеяш
                # ҳамон рӯйхатро медоданд — «New · Contacted · Qualified ·
                # Needs Analysis …» — ва ширкати тоҷикӣ қубури худро бо забони
                # бегона мебинад.
                #
                # Ном ҳоли дар вақти НАМОИШ аз `crm.meta.LABELS["DealStageCode"]`
                # ҳал мешавад. Сатри холӣ маънои «ном надодаанд»-ро дорад, ва
                # маҳз он ба ширкат имкон медиҳад, ки марҳиларо аз НАВ номгузорӣ
                # кунад: ҳар қимати нохолӣ ҳамеша бартарӣ дорад
                # (ниг. `DealStageSerializer.get_name`).
                "name": "",
                "is_system": True,
                "is_closed": code
                in (DealStage.Code.WON, DealStage.Code.LOST, DealStage.Code.CANCELLED),
                "sort_order": index * 10,
            },
        )


def resolve_stage(company, code: str):
    """Марҳиларо аз рӯи код меёбад — сатри ШИРКАТ бартарӣ дорад.

    Сортировкаи SQL истифода намешавад, зеро «аввал сатри ширкат, баъд
    глобалӣ» дар PostgreSQL ва SQLite бо NULL-ҳо ба таври гуногун кор мекунад;
    интихоб дар Python яксон ва ошкор аст (рӯйхат ҳамеша хеле кӯтоҳ аст).
    """
    stages = list(stage_queryset(company).filter(code=code, is_active=True))
    if not stages:
        return None
    for stage in stages:
        if stage.company_id is not None:
            return stage
    return stages[0]


def resolve_initial_stage(company):
    """Марҳилаи ибтидоии қубур: ``new``, вагарна аввалин марҳилаи системавӣ.

    Агар луғат тамоман холӣ бошад, он аз рӯи ``DealStage.Code`` пур мешавад —
    ниг. ``ensure_system_deal_stages``.
    """
    stage = resolve_stage(company, DealStage.Code.NEW)
    if stage is not None:
        return stage
    stage = (
        stage_queryset(company)
        .filter(is_system=True, is_active=True)
        .order_by("sort_order", "name")
        .first()
    )
    if stage is not None:
        return stage
    ensure_system_deal_stages(company)
    stage = resolve_stage(company, DealStage.Code.NEW)
    if stage is None:  # pragma: no cover - ensure_* ҳамеша `new`-ро месозад
        raise err.BusinessRuleViolation(
            "Луғати марҳилаҳои қубур холӣ аст.",
            details={"rule": "crm_deal_stage.missing", "field": "stage"},
        )
    return stage


# --- Талаботи марҳила --------------------------------------------------------
def _contact_is_reachable(opportunity: Opportunity) -> bool:
    """Оё бо муштарӣ тамос гирифтан мумкин аст (телефон ё email)?

    «Contact ҳатмӣ» дар амал маънои «сабти холии контакт» надорад — FK-и
    ``contact`` дар модел аллакай ҳатмист. Маънои воқеӣ ин аст: контакт бояд
    ҲАДДИ АҚАЛ ЯК роҳи тамос дошта бошад, вагарна марҳилаи ``qualified``
    («тасдиқшуда») дурӯғ аст.
    """
    contact = opportunity.contact
    if contact is None:
        return False
    if (contact.primary_phone or "").strip() or (contact.email or "").strip():
        return True
    return contact.phones.exists() or contact.emails.exists()


def _active_unit_interests(opportunity: Opportunity):
    return UnitInterest.objects.for_company(opportunity.company).filter(
        opportunity=opportunity, is_active=True
    )


def _showings(opportunity: Opportunity, *, statuses):
    return PropertyShowing.objects.for_company(opportunity.company).filter(
        opportunity=opportunity, status__in=statuses
    )


def _reservations(opportunity: Opportunity, *, statuses):
    # Вобастагӣ як тарафа аст (``reservations`` -> ``crm``), бинобар ин import
    # дар дохили функсия аст: import-и сатҳи модул давраи import месохт.
    from apps.reservations.models import Reservation

    return Reservation.objects.for_company(opportunity.company).filter(
        opportunity=opportunity, status__in=statuses
    )


# ЭЗОҲ дар бораи имзои санҷишҳо: ҳама ``**_context``-ро қабул мекунанд, ҳарчанд
# танҳо ``_missing_for_negotiation`` онро истифода мебарад. Ин қасдан аст —
# ҳамин тавр ``_STAGE_REQUIREMENTS`` ЯК харитаи якхела мемонад ва
# ``missing_stage_requirements`` барои ягон марҳила истиснои махсус надорад.
def _missing_for_qualified(opportunity: Opportunity, **_context) -> list[dict]:
    if _contact_is_reachable(opportunity):
        return []
    return [
        {
            "requirement": "contact",
            "message": "Контакти муштарӣ бо телефон ё email лозим аст.",
        }
    ]


def _missing_for_unit_selection(opportunity: Opportunity, **_context) -> list[dict]:
    if _active_unit_interests(opportunity).exists():
        return []
    return [
        {
            "requirement": "unit_interest",
            "message": "Ҳадди ақал як объекти интихобшуда (UnitInterest-и фаъол) лозим аст.",
        }
    ]


#: Ҳолатҳои намоиш, ки марҳилаи ``showing``-ро қаноатманд мекунанд.
#:
#: ``scheduled``/``confirmed`` -> вохӯрӣ воқеан таъин шудааст (``confirmed``
#: сахттар аз ``scheduled`` аст, бинобар ин набудани он дар рӯйхат хато мебуд);
#: ``completed`` -> вохӯрӣ аллакай гузаштааст. ``rescheduled`` НЕСТ: он ҳолати
#: «вақт кӯчид, вақти нав ҳанӯз қатъӣ нест» аст ва пешравии deal-ро исбот
#: намекунад. ``cancelled``/``no_show`` низ нестанд — намоиши нашуда далел нест.
SHOWING_STAGE_STATUSES: tuple[str, ...] = (
    PropertyShowing.Status.SCHEDULED,
    PropertyShowing.Status.CONFIRMED,
    PropertyShowing.Status.COMPLETED,
)

#: Иҷозати убури талаботи марҳила — ниг. ``_missing_for_negotiation``.
OVERRIDE_STAGE_REQUIREMENTS_PERMISSION = "crm_opportunity.override_stage_requirements"


def _missing_for_showing(opportunity: Opportunity, **_context) -> list[dict]:
    """Марҳилаи ``showing``: ҳадди ақал ЯК намоиши таъиншуда ё анҷомёфта."""
    if _showings(opportunity, statuses=SHOWING_STAGE_STATUSES).exists():
        return []
    return [
        {
            "requirement": "showing",
            "message": (
                "Ҳадди ақал як намоиши объект (нақшашуда, тасдиқшуда ё анҷомёфта) лозим аст."
            ),
        }
    ]


def _missing_for_negotiation(
    opportunity: Opportunity,
    *,
    has_permission: Callable[[str], bool] | None = None,
    override_reason: str = "",
    **_context,
) -> list[dict]:
    """Марҳилаи ``negotiation``: намоиши АНҶОМЁФТА, ё убури ошкоро.

    Чаро маҳз ``completed``: гуфтугӯи нарх бе он ки мизоҷ объектро БО ЧАШМИ ХУД
    дида бошад, гуфтугӯи хаёлист — вохӯрии танҳо «нақшашуда» ҳанӯз ҳеҷ чизро
    исбот намекунад ва қубур бо deal-ҳои дурӯғ варам мекард.

    Убур (override) ДУ шарт дорад ва ҳарду ҳатмианд:

    * иҷозати ``crm_opportunity.override_stage_requirements`` — он ба ``director``
      ва ``owner`` дода мешавад, вале ба ``sales_manager`` НЕ: маҳз ӯ ҳар рӯз
      марҳиларо мекӯчонад ва «як бор убур» ба одат табдил меёфт;
    * ``reason`` — сабаб дар сатри таърихи deal мемонад ва маҳз ӯ ин истиснои
      бошууронаро аз хатои системавӣ ҷудо мекунад (масалан «мизоҷ объектро дар
      намоиши оммавии рӯзи кушод дид, сабти алоҳида нест»).

    Дар ``details["missing"]`` ҳамеша ``overridable``/``override_permission``
    бармегардад, то UI пеш аз пахши тугма гуфта тавонад, ки роҳи дуюм ҳаст.
    """
    if _showings(opportunity, statuses=(PropertyShowing.Status.COMPLETED,)).exists():
        return []
    if has_permission is not None and has_permission(OVERRIDE_STAGE_REQUIREMENTS_PERMISSION):
        if (override_reason or "").strip():
            return []
        return [
            {
                "requirement": "completed_showing",
                "message": "Убури талабот сабаби ҳатмӣ талаб мекунад.",
                "overridable": True,
                "override_permission": OVERRIDE_STAGE_REQUIREMENTS_PERMISSION,
                "override_requires_reason": True,
                "reason_missing": True,
            }
        ]
    return [
        {
            "requirement": "completed_showing",
            "message": "Ҳадди ақал як намоиши АНҶОМЁФТА лозим аст.",
            "overridable": True,
            "override_permission": OVERRIDE_STAGE_REQUIREMENTS_PERMISSION,
            "override_requires_reason": True,
        }
    ]


def _missing_for_reservation(opportunity: Opportunity, **_context) -> list[dict]:
    from apps.reservations.models import ACTIVE_RESERVATION_STATUSES

    if _reservations(opportunity, statuses=ACTIVE_RESERVATION_STATUSES).exists():
        return []
    return [
        {
            "requirement": "reservation",
            "message": "Банди фаъоли объект лозим аст.",
        }
    ]


def _missing_for_ready_for_contract(opportunity: Opportunity, **_context) -> list[dict]:
    """Талаботи вазнинтарин: банди ТАСДИҚШУДА + маълумоти муштарӣ + нархи қайдшуда.

    Маҳз баъди ин марҳила ҳуҷҷатҳои шартнома тайёр мешаванд, бинобар ин ин ҷо
    се чиз бояд якҷоя бошад: (1) банди тасдиқшудаи объект, (2) маълумоти ҳадди
    ақали муштарӣ барои шартнома, (3) нархи «мунҷамидшуда», то нархи баъдтар
    тағйирёфта ба шартнома нарасад.
    """
    from apps.reservations.models import Reservation

    missing: list[dict] = []
    reservation = (
        _reservations(opportunity, statuses=(Reservation.Status.CONFIRMED,))
        .order_by("-confirmed_at", "-created_at")
        .first()
    )
    if reservation is None:
        missing.append(
            {
                "requirement": "confirmed_reservation",
                "message": "Банди ТАСДИҚШУДАИ объект лозим аст.",
            }
        )

    contact = opportunity.contact
    full_name = ""
    phone = ""
    if contact is not None:
        full_name = (
            contact.display_name
            or f"{contact.first_name} {contact.last_name}".strip()
            or contact.organization_name
        ).strip()
        phone = (contact.primary_phone or "").strip()
        if not phone:
            first_phone = contact.phones.order_by("-is_primary", "created_at").first()
            phone = first_phone.phone_normalized if first_phone else ""
    if not full_name:
        missing.append(
            {"requirement": "customer_name", "message": "Номи пурраи муштарӣ лозим аст."}
        )
    if not phone:
        missing.append({"requirement": "customer_phone", "message": "Телефони муштарӣ лозим аст."})

    has_price_snapshot = bool(
        reservation is not None
        and (reservation.price_snapshot or reservation.final_price_snapshot is not None)
    )
    if not has_price_snapshot and opportunity.final_offered_price is None:
        missing.append(
            {
                "requirement": "price_snapshot",
                "message": "Нархи қайдшуда (price snapshot) лозим аст.",
            }
        )
    return missing


#: Код -> функсияи талабот. Калид ``str`` аст (на худи ``DealStage.Code``),
#: зеро ``stage.code`` аз база сатри оддӣ меояд. Марҳилаҳои дар ин ҷо набуда
#: талаботи иловагӣ надоранд (``contacted``, ``needs_analysis``).
#:
#: Имзои ``Callable[..., list[dict]]`` аст, на ``Callable[[Opportunity], ...]``:
#: ҳамаи санҷишҳо ``**_context``-ро қабул мекунанд ва ``negotiation`` аз он
#: ``has_permission``/``override_reason``-ро мехонад — ҳамин тавр диспетчер
#: истиснои махсус надорад.
_STAGE_REQUIREMENTS: dict[str, Callable[..., list[dict]]] = {
    DealStage.Code.QUALIFIED: _missing_for_qualified,
    DealStage.Code.UNIT_SELECTION: _missing_for_unit_selection,
    DealStage.Code.SHOWING: _missing_for_showing,
    DealStage.Code.NEGOTIATION: _missing_for_negotiation,
    DealStage.Code.RESERVATION: _missing_for_reservation,
    DealStage.Code.READY_FOR_CONTRACT: _missing_for_ready_for_contract,
}


def missing_stage_requirements(
    opportunity: Opportunity,
    stage: DealStage,
    *,
    has_permission: Callable[[str], bool] | None = None,
    override_reason: str = "",
) -> list[dict]:
    """Рӯйхати талаботи ИҶРОНАШУДАИ марҳилаи ҳадаф (холӣ = ҳама тайёр).

    ``has_permission``/``override_reason`` танҳо ба марҳилаи ``negotiation``
    дахл доранд (ниг. ``_missing_for_negotiation``). Барои марҳилаҳои дигар убур
    умуман вуҷуд надорад: талаботи онҳо факти санҷидашавандаанд (контакт, банд),
    на арзёбии инсонӣ.
    """
    check = _STAGE_REQUIREMENTS.get(stage.code)
    if check is None:
        return []
    return check(opportunity, has_permission=has_permission, override_reason=override_reason)


def stage_requirement_codes(stage_code: str) -> list[str]:
    """Номи талаботи марҳила — барои ``allowed-actions`` ва ҳуҷҷатҳо."""
    names: dict[str, list[str]] = {
        DealStage.Code.QUALIFIED: ["contact"],
        DealStage.Code.UNIT_SELECTION: ["unit_interest"],
        DealStage.Code.SHOWING: ["showing"],
        DealStage.Code.NEGOTIATION: ["completed_showing"],
        DealStage.Code.RESERVATION: ["reservation"],
        DealStage.Code.READY_FOR_CONTRACT: [
            "confirmed_reservation",
            "customer_name",
            "customer_phone",
            "price_snapshot",
        ],
    }
    return names.get(stage_code, [])


# --- Ёридиҳандаҳои дохилӣ ----------------------------------------------------
def _require_reason(reason: str, *, field: str = "reason", **details: Any) -> str:
    cleaned = (reason or "").strip()
    if not cleaned:
        raise err.ValidationError(
            "Барои ин амал сабаб ҳатмист.", details={"field": field, **details}
        )
    return cleaned


def record_stage_history(
    opportunity: Opportunity,
    *,
    from_stage,
    to_stage,
    from_status: str,
    to_status: str,
    reason: str,
    source: str,
    metadata: dict | None,
    actor_role: str,
    version_before: int | None,
    actor,
) -> OpportunityStageHistory:
    """Сатри append-only-и таърихи deal."""
    return OpportunityStageHistory.objects.create(
        company=opportunity.company,
        opportunity=opportunity,
        from_stage=from_stage,
        to_stage=to_stage,
        from_status=from_status or "",
        to_status=to_status or "",
        reason=reason or "",
        source=source,
        metadata=metadata or {},
        actor_role=actor_role or "",
        version_before=version_before,
        version_after=opportunity.row_version,
        changed_by=actor,
    )


def _audit_opportunity(
    action: str,
    opportunity: Opportunity,
    *,
    actor,
    old: dict | None = None,
    new: dict | None = None,
    reason: str = "",
    severity: str = "notice",
) -> None:
    audit.record(
        f"{OPPORTUNITY_ENTITY}.{action}",
        company=opportunity.company,
        actor=actor,
        entity_type=OPPORTUNITY_ENTITY,
        entity_id=opportunity.pk,
        entity_label=str(opportunity)[:255],
        old_values=old,
        new_values=new,
        reason=reason,
        severity=severity,
        source="service",
    )


def _notify_assignee(opportunity: Opportunity, *, actor, event: str, title: str, body: str = ""):
    """Огоҳиномаи best-effort ба масъули deal."""
    recipient = opportunity.assigned_to
    if recipient is None or (actor is not None and recipient.pk == actor.pk):
        return
    from apps.notifications import services as notifications

    try:
        notifications.notify(
            company=opportunity.company,
            recipient=recipient,
            type=event,
            title=title,
            body=body,
            data={
                "opportunity_id": str(opportunity.pk),
                "stage": opportunity.stage.code if opportunity.stage_id else "",
                "status": opportunity.status,
            },
        )
    except Exception:  # pragma: no cover - огоҳинома best-effort аст
        pass


def _guard_open(opportunity: Opportunity, *, to: str) -> None:
    """Deal-и хотимаёфта ҳаракат намекунад."""
    if opportunity.status in CLOSED_STATUSES:
        raise err.InvalidDealStageTransition(
            "Deal-и хотимаёфта марҳиларо иваз намекунад.",
            details={
                "status": opportunity.status,
                "to": to,
                "reason": "opportunity_closed",
            },
        )


def _resolve_target_stage(opportunity: Opportunity, to_stage) -> DealStage:
    """Марҳилаи ҳадафро тафтиш мекунад: ҳамон ширкат ё глобалӣ, фаъол."""
    if to_stage is None:
        raise err.ValidationError(
            "Марҳилаи ҳадаф бояд нишон дода шавад.", details={"field": "to_stage"}
        )
    stage = stage_queryset(opportunity.company).filter(pk=to_stage.pk).first()
    if stage is None:
        raise err.CrossTenantReference(
            "Марҳила ба ин ширкат тааллуқ надорад.",
            details={"field": "to_stage", "entity": "deal_stage"},
        )
    if not stage.is_active:
        raise err.InvalidDealStageTransition(
            "Марҳилаи ғайрифаъол интихоб шуд.",
            details={"to": stage.code, "reason": "stage_inactive"},
        )
    return stage


# --- Амалҳои оммавӣ ----------------------------------------------------------
def _permission_checker(company, actor, has_permission: Callable[[str], bool] | None):
    """Санҷандаи иҷозат: ошкоро додашуда, вагарна аз ``actor`` ҳал мешавад.

    View-ҳо ``has_permission=self._has_permission``-ро медиҳанд (ҳамон қоидаи
    ``services_activities.reopen_activity``). Даъватҳои дигар (job, import,
    тестҳои service) онро надоранд, бинобар ин ин ҷо fallback ҳаст: узвияти
    ФАЪОЛи ``actor`` дар ҳамин ширкат ёфта, ``authz`` пурсида мешавад.

    Натиҷа cache мешавад ва худи checker ТАНБАЛ аст: агар марҳилаи ҳадаф
    талаботи убуршаванда надошта бошад, ягон дархости иловагӣ намеравад.
    """
    if has_permission is not None:
        return has_permission

    cache: dict[str, bool] = {}

    def _check(code: str) -> bool:
        if code not in cache:
            from apps.memberships.models import Membership
            from apps.permissions.services import authz

            membership = (
                None
                if actor is None
                else Membership.objects.filter(
                    company=company, user=actor, status=Membership.Status.ACTIVE
                ).first()
            )
            cache[code] = membership is not None and authz.has_permission(membership, code)
        return cache[code]

    return _check


def change_stage(
    *,
    opportunity: Opportunity,
    to_stage,
    actor=None,
    expected_version: int,
    reason: str = "",
    has_permission: Callable[[str], bool] | None = None,
    source: str = CRMHistorySource.MANUAL,
    metadata: dict | None = None,
    actor_role: str = "",
) -> tuple[Opportunity, OpportunityStageHistory]:
    """Deal-ро ба марҳилаи нав мебарад — бо санҷиши ТАЛАБОТИ он марҳила.

    Марҳилаҳои хотимавӣ (``won``/``lost``/``cancelled``) аз ин ҷо дастрас
    НЕСТАНД: онҳо амали ҷудогонаи худро доранд (``mark_won``/``mark_lost``) бо
    иҷозат ва сабаби ҳатмии алоҳида — вагарна «бастани» deal ба як ҳаракати
    оддии марҳила табдил меёфт ва ҳисоботи фурӯш бе ягон қайд иваз мешуд.

    ``reason`` дар марҳилаи ``negotiation`` маънои ДУЮМ низ дорад: якҷоя бо
    иҷозати ``crm_opportunity.override_stage_requirements`` он талаботи «намоиши
    анҷомёфта»-ро убур мекунад ва худи ҳамон матн дар сатри таърих мемонад —
    яъне ҳар убур ҳатман сабаби сабтшуда дорад.
    """
    with transaction.atomic():
        locked = lock_and_check(
            Opportunity,
            pk=opportunity.pk,
            company=opportunity.company,
            expected_version=expected_version,
            entity_type=OPPORTUNITY_ENTITY,
        )
        stage = _resolve_target_stage(locked, to_stage)
        _guard_open(locked, to=stage.code)

        if locked.stage_id == stage.pk:
            raise err.InvalidDealStageTransition(
                "Deal аллакай дар ҳамин марҳила аст.",
                details={"from": stage.code, "to": stage.code, "reason": "same_stage"},
            )
        if stage.is_closed:
            raise err.InvalidDealStageTransition(
                "Марҳилаи хотимавӣ танҳо тавассути mark-won/mark-lost гузошта мешавад.",
                details={
                    "to": stage.code,
                    "reason": "closing_stage",
                    "required_action": "mark_won"
                    if stage.code == DealStage.Code.WON
                    else "mark_lost",
                },
            )

        missing = missing_stage_requirements(
            locked,
            stage,
            has_permission=_permission_checker(locked.company, actor, has_permission),
            override_reason=reason,
        )
        if missing:
            raise err.MissingStageRequirements(
                details={
                    "stage": stage.code,
                    "opportunity_id": str(locked.pk),
                    "missing": missing,
                }
            )

        from_stage = locked.stage
        version_before = locked.row_version
        locked.stage = stage
        locked.stage_entered_at = timezone.now()
        locked.weighted_value = compute_weighted_value(
            locked.estimated_value, locked.probability_percent
        )
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=[
                "stage",
                "stage_entered_at",
                "weighted_value",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )
        history = record_stage_history(
            locked,
            from_stage=from_stage,
            to_stage=stage,
            from_status=locked.status,
            to_status=locked.status,
            reason=reason,
            source=source,
            metadata=metadata,
            actor_role=actor_role,
            version_before=version_before,
            actor=actor,
        )
        _audit_opportunity(
            "stage_changed",
            locked,
            actor=actor,
            old={"stage": from_stage.code if from_stage else None},
            new={"stage": stage.code},
            reason=reason,
        )
    _notify_assignee(
        locked,
        actor=actor,
        event="crm_opportunity.stage_changed",
        title="Марҳилаи deal тағйир ёфт",
        body=f"{from_stage.code if from_stage else ''} -> {stage.code}",
    )
    return locked, history


def assign_opportunity(
    *,
    opportunity: Opportunity,
    assignee,
    actor=None,
    expected_version: int,
    reason: str = "",
    source: str = CRMHistorySource.MANUAL,
    metadata: dict | None = None,
    actor_role: str = "",
) -> tuple[Opportunity, OpportunityStageHistory]:
    """Масъули deal-ро таъин мекунад — ҳамон қоидаи ``assign_lead``.

    ``assignee`` бояд узви ФАЪОЛИ ҳамон ширкат бошад, вагарна
    ``cross_tenant_reference``.
    """
    from apps.memberships.models import Membership

    if assignee is None:
        raise err.ValidationError("Масъул бояд нишон дода шавад.", details={"field": "assigned_to"})
    is_member = Membership.objects.filter(
        company=opportunity.company, user=assignee, status=Membership.Status.ACTIVE
    ).exists()
    if not is_member:
        raise err.CrossTenantReference(
            "Масъул бояд узви фаъоли ҳамин ширкат бошад.",
            details={"field": "assigned_to", "entity": "user", "user_id": str(assignee.pk)},
        )

    with transaction.atomic():
        locked = lock_and_check(
            Opportunity,
            pk=opportunity.pk,
            company=opportunity.company,
            expected_version=expected_version,
            entity_type=OPPORTUNITY_ENTITY,
        )
        _guard_open(locked, to="assign")
        previous = locked.assigned_to_id
        version_before = locked.row_version
        locked.assigned_to = assignee
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=["assigned_to", "updated_by", "row_version", "updated_at"])
        history = record_stage_history(
            locked,
            from_stage=locked.stage,
            to_stage=locked.stage,
            from_status=locked.status,
            to_status=locked.status,
            reason=reason,
            source=source,
            metadata={
                **(metadata or {}),
                "previous_assigned_to": str(previous) if previous else None,
                "assigned_to": str(assignee.pk),
            },
            actor_role=actor_role,
            version_before=version_before,
            actor=actor,
        )
        _audit_opportunity(
            "assigned",
            locked,
            actor=actor,
            old={"assigned_to": str(previous) if previous else None},
            new={"assigned_to": str(assignee.pk)},
            reason=reason,
        )
    _notify_assignee(
        locked,
        actor=actor,
        event="crm_opportunity.assigned",
        title="Ба шумо deal таъин шуд",
        body=locked.title or str(locked.pk),
    )
    return locked, history


def mark_won(
    *,
    opportunity: Opportunity,
    actor=None,
    expected_version: int,
    reason: str,
    external_reference: str,
    source: str = CRMHistorySource.MANUAL,
    metadata: dict | None = None,
    actor_role: str = "",
) -> tuple[Opportunity, OpportunityStageHistory]:
    """Deal-ро ҳамчун БУРДшуда мебандад.

    Ҳам ``reason`` ва ҳам ``external_reference`` ҲАТМИанд, ва ин қасдан аст:
    дар Phase 3 модули шартнома ва пардохт ҳанӯз НЕСТ, бинобар ин «бурд» дар
    BuildHub ягон санади дохилӣ надорад. То он даме ки шартнома пайдо шавад,
    ягона исботи бурд истиноди БЕРУНӢ аст (рақами шартномаи коғазӣ, ҳуҷҷати 1C,
    квитансияи пардохт). Бе он ҷадвали фурӯш ба рақамҳои тасдиқнашуда табдил
    меёфт ва баъдтар бо системаи молиявӣ мувофиқа кардан ғайриимкон мешуд.
    """
    reason = _require_reason(reason, action="mark_won")
    reference = (external_reference or "").strip()
    if not reference:
        raise err.ValidationError(
            "Истиноди берунӣ (external_reference) барои қайди бурд ҳатмист.",
            details={
                "field": "external_reference",
                "rule": "crm_opportunity.external_reference_required",
            },
        )

    with transaction.atomic():
        locked = lock_and_check(
            Opportunity,
            pk=opportunity.pk,
            company=opportunity.company,
            expected_version=expected_version,
            entity_type=OPPORTUNITY_ENTITY,
        )
        _guard_open(locked, to=Opportunity.Status.WON)

        from_stage = locked.stage
        from_status = locked.status
        version_before = locked.row_version
        won_stage = resolve_stage(locked.company, DealStage.Code.WON) or from_stage
        now = timezone.now()

        locked.status = Opportunity.Status.WON
        locked.stage = won_stage
        locked.stage_entered_at = now
        locked.won_at = now
        locked.external_reference = reference[:128]
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=[
                "status",
                "stage",
                "stage_entered_at",
                "won_at",
                "external_reference",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )
        history = record_stage_history(
            locked,
            from_stage=from_stage,
            to_stage=won_stage,
            from_status=from_status,
            to_status=locked.status,
            reason=reason,
            source=source,
            metadata={**(metadata or {}), "external_reference": reference},
            actor_role=actor_role,
            version_before=version_before,
            actor=actor,
        )
        _audit_opportunity(
            "won",
            locked,
            actor=actor,
            old={"status": from_status, "stage": from_stage.code if from_stage else None},
            new={"status": locked.status, "external_reference": reference},
            reason=reason,
            severity="warning",
        )
    _notify_assignee(
        locked,
        actor=actor,
        event="crm_opportunity.won",
        title="Deal бурда шуд",
        body=reason,
    )
    return locked, history


def mark_lost(
    *,
    opportunity: Opportunity,
    actor=None,
    expected_version: int,
    reason: str,
    lost_reason,
    lost_comment: str = "",
    source: str = CRMHistorySource.MANUAL,
    metadata: dict | None = None,
    actor_role: str = "",
) -> tuple[Opportunity, OpportunityStageHistory]:
    """Deal-ро ҳамчун БОХТА мебандад — ``reason`` ва ``lost_reason`` ҳатмиянд.

    ``reason`` матни озоди иҷрокунанда аст, ``lost_reason`` бошад сатри луғат:
    ҳисоботи «чаро мо мебохтем» бе луғати ягона гурӯҳбандӣ намешавад, вале
    луғат танҳо ҳам кофӣ нест — тафсилоти ҳолати мушаххас лозим аст.
    """
    reason = _require_reason(reason, action="mark_lost")
    if lost_reason is None:
        raise err.ValidationError(
            "Сабаби бохт (lost_reason) ҳатмист.",
            details={"field": "lost_reason", "rule": "crm_opportunity.lost_reason_required"},
        )
    allowed_reason = (
        LostReason.objects.filter(Q(company__isnull=True) | Q(company=opportunity.company))
        .filter(pk=lost_reason.pk)
        .exists()
    )
    if not allowed_reason:
        raise err.CrossTenantReference(
            "Сабаби бохт ба ин ширкат тааллуқ надорад.",
            details={"field": "lost_reason", "entity": "lost_reason"},
        )

    with transaction.atomic():
        locked = lock_and_check(
            Opportunity,
            pk=opportunity.pk,
            company=opportunity.company,
            expected_version=expected_version,
            entity_type=OPPORTUNITY_ENTITY,
        )
        _guard_open(locked, to=Opportunity.Status.LOST)

        from_stage = locked.stage
        from_status = locked.status
        version_before = locked.row_version
        lost_stage = resolve_stage(locked.company, DealStage.Code.LOST) or from_stage
        now = timezone.now()

        locked.status = Opportunity.Status.LOST
        locked.stage = lost_stage
        locked.stage_entered_at = now
        locked.lost_at = now
        locked.lost_reason = lost_reason
        locked.lost_comment = (lost_comment or reason)[:512]
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=[
                "status",
                "stage",
                "stage_entered_at",
                "lost_at",
                "lost_reason",
                "lost_comment",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )
        history = record_stage_history(
            locked,
            from_stage=from_stage,
            to_stage=lost_stage,
            from_status=from_status,
            to_status=locked.status,
            reason=reason,
            source=source,
            metadata={**(metadata or {}), "lost_reason": lost_reason.code},
            actor_role=actor_role,
            version_before=version_before,
            actor=actor,
        )
        _audit_opportunity(
            "lost",
            locked,
            actor=actor,
            old={"status": from_status, "stage": from_stage.code if from_stage else None},
            new={"status": locked.status, "lost_reason": lost_reason.code},
            reason=reason,
            severity="warning",
        )
    _notify_assignee(
        locked,
        actor=actor,
        event="crm_opportunity.lost",
        title="Deal бохта шуд",
        body=reason,
    )
    return locked, history


def allowed_actions(
    opportunity: Opportunity, *, has_permission, locale: str | None = None
) -> dict:
    """Амалҳо ва марҳилаҳои дастрас — ҳамон қарордоди ``properties``.

    Ҳар марҳилаи дастрас бо талаботи ИҶРОНАШУДАИ худ бармегардад
    (``missing``), то UI пеш аз пахши тугма гуфта тавонад «аввал банди объектро
    тасдиқ кунед», на он ки корбар 422 гирад.
    """
    closed = opportunity.status in CLOSED_STATUSES
    actions = ["view"]
    if not closed and has_permission("crm_opportunity.update"):
        actions.append("update")
    if not closed and has_permission("crm_opportunity.assign"):
        actions.append("assign")
    if not closed and has_permission("crm_opportunity.mark_won"):
        actions.append("mark_won")
    if not closed and has_permission("crm_opportunity.mark_lost"):
        actions.append("mark_lost")

    stages: list[dict] = []
    if not closed and has_permission("crm_opportunity.change_stage"):
        candidates = (
            stage_queryset(opportunity.company)
            .filter(is_active=True, is_closed=False)
            .exclude(pk=opportunity.stage_id)
            .order_by("sort_order", "name")
        )
        for stage in candidates:
            # ``override_reason`` ин ҷо қасдан холист: ``allowed-actions`` танҳо
            # ҳолати ҶОРИРО тасвир мекунад ва ҳанӯз ягон сабаб фиристода
            # нашудааст. Сатри ``missing`` бо ``overridable``/``override_
            # permission`` ба UI мегӯяд, ки роҳи дуюм ҳаст.
            missing = missing_stage_requirements(opportunity, stage, has_permission=has_permission)
            stages.append(
                {
                    "stage_id": str(stage.pk),
                    "code": stage.code,
                    # Номи марҳилаи системавӣ дар пойгоҳ холист — матн аз
                    # ҷадвали `crm.meta` меояд (ниг. `deal_stage_name`).
                    "name": crm_meta.deal_stage_name(
                        stage, locale or crm_meta.LABEL_FALLBACK_LOCALE
                    ),
                    "requirements": stage_requirement_codes(stage.code),
                    "missing": missing,
                    "available": not missing,
                }
            )

    return {
        "opportunity_id": str(opportunity.pk),
        "stage": opportunity.stage.code if opportunity.stage_id else "",
        "status": opportunity.status,
        "row_version": opportunity.row_version,
        "weighted_value": (
            None if opportunity.weighted_value is None else str(opportunity.weighted_value)
        ),
        "actions": actions,
        "allowed_stages": stages,
    }
