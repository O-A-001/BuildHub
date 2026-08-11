"""Қабати service-и нақшаи қистҳо (Phase 9.4).

*** ЧОР ИНВАРИАНТИ ҚАТЪӢ (§33) ***

1. ``financed_amount == total_amount - down_payment`` — сервис онро ҳамеша
   ХУДАШ мебарорад; вуруди корбар барои ин майдон умуман қабул намешавад.
2. ``Σ(items.amount) == plan.financed_amount`` — БАРОБАРӢ, на ``<=``
   (``ensure_schedule_balanced``). Ниг. docstring-и ``models_installment``.
3. Ҳеҷ маблағи манфӣ ва ҳеҷ ``sequence``-и такрорӣ — ҳарду дар сатҳи БАЗА.
4. Санаҳо ДЕТЕРМИНИСТӢ: ``generate_schedule`` барои ҳамон вуруд ҳамон
   ҷадвалро медиҳад ва рӯзи охири моҳро дуруст коркард мекунад (31 январ →
   28/29 феврал → 31 март, на «суридан» ба 28-уми ҳар моҳ).

*** ЧАРО ЯКЛУХТКУНӢ ДАР САТРИ ОХИРИН ҶАМЪ МЕШАВАД ***

``financed / n`` кам вақт бе бақия тақсим мешавад. Агар ҳар сатр ҷудогона
яклухт мешуд, ҷамъ метавонист то ``n × 0.005`` фарқ кунад ва инварианти №2
вайрон мешуд. Аз ин рӯ ``n - 1`` сатр қимати яклухтшуда мегиранд ва сатри
ОХИРИН фарқро мегирад — ҷамъ ҳамеша ДАҚИҚ баробар мемонад.

*** ЧАРО РЕСТРУКТУРИЗАТСИЯ ҚАРЗИ БОҚИМОНДАРО МЕГИРАД ***

Нақшаи ``v2`` ба ``total_amount``-и шартнома НЕ, балки ба он чизе, ки муштарӣ
ҲОЛО қарздор аст, баста мешавад. Нусхаи «ҳамон ҷамъ, вале аз нав» пардохтҳои
аллакай кардашударо ду бор ба ҳисоб мегирифт ва муштарӣ бори дуюм ҳамон пулро
қарздор мешуд. Ҷамъи аслӣ ва пардохтшуда дар ``snapshot`` мемонанд.
"""

from __future__ import annotations

import calendar
import datetime as dt
from decimal import Decimal
from typing import Any

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.utils.money import to_money
from apps.common.versioning import lock_and_check
from apps.procurement import services_sequences
from apps.procurement.models_foundation import DocumentType

from .models_contract import CustomerContract
from .models_customer import CustomerProfile
from .models_installment import (
    ACTIVE_SCHEDULE_STATUSES,
    EDITABLE_PLAN_STATUSES,
    InstallmentAdjustment,
    InstallmentAdjustmentKind,
    InstallmentFrequency,
    InstallmentItemStatus,
    InstallmentPlan,
    InstallmentPlanStatus,
    InstallmentPlanVersion,
    InstallmentScheduleItem,
)
from .models_property import CustomerProperty
from .services_contract import check_tenant

#: Slug-и audit.
ENTITY_TYPE = "installment_plan"
ITEM_ENTITY_TYPE = "installment_item"

_ZERO = Decimal("0.00")

#: Қадами моҳ барои ҳар даврият. ``custom`` генератор надорад (ҷадвали дастӣ).
FREQUENCY_STEP_MONTHS: dict[str, int] = {
    InstallmentFrequency.MONTHLY: 1,
    InstallmentFrequency.QUARTERLY: 3,
}

#: Ҳадди аксари сатрҳои ҷадвал — муҳофиз аз дархости «10000 қист», ки
#: транзаксияро дақиқаҳо банд мекард.
MAX_SCHEDULE_ITEMS = 600


# =============================================================================
# Ёридиҳандаҳои сана
# =============================================================================
def add_months(anchor: dt.date, months: int) -> dt.date:
    """``anchor`` + ``months`` бо нигоҳ доштани РӮЗИ лангар.

    Рӯз ба рӯзи охири моҳи ҳадаф маҳдуд мешавад, вале ЛАНГАР намесурад:
    ҳисоб ҳамеша аз санаи АВВАЛ меравад, на аз натиҷаи қадами гузашта.
    Маҳз ҳамин 31 январ → 28 феврал → 31 мартро медиҳад.
    """
    total = anchor.month - 1 + months
    year = anchor.year + total // 12
    month = total % 12 + 1
    day = min(anchor.day, calendar.monthrange(year, month)[1])
    return dt.date(year, month, day)


# =============================================================================
# Дарвозаҳо ва санҷишҳо
# =============================================================================
def ensure_plan_editable(plan: InstallmentPlan) -> None:
    """Таҳрири мустақим танҳо дар ``draft``."""
    if plan.status in EDITABLE_PLAN_STATUSES:
        return
    if plan.status == InstallmentPlanStatus.ACTIVE:
        raise err.CustomerPlanNotEditable(
            "Нақшаи фаъол танҳо тавассути реструктуризатсия тағйир меёбад.",
            details={
                "plan_id": str(plan.pk),
                "status": plan.status,
                "reason": "plan_requires_restructuring",
            },
        )
    raise err.CustomerPlanNotEditable(
        "Нақша дар ин ҳолат таҳрир намешавад.",
        details={
            "plan_id": str(plan.pk),
            "status": plan.status,
            "reason": "plan_not_editable",
        },
    )


def schedule_total(plan: InstallmentPlan) -> Decimal:
    """Ҷамъи сатрҳои ФАЪОЛи ҷадвал (``cancelled`` ба ҳисоб намеравад)."""
    total = (
        InstallmentScheduleItem.objects.for_company_id(plan.company_id)
        .filter(plan=plan, status__in=sorted(ACTIVE_SCHEDULE_STATUSES))
        .aggregate(total=Sum("amount"))["total"]
    )
    return to_money(total or _ZERO)


def ensure_schedule_balanced(plan: InstallmentPlan) -> Decimal:
    """``Σ(items.amount) == plan.financed_amount`` — вагарна 422-и фаҳмо."""
    total = schedule_total(plan)
    expected = to_money(plan.financed_amount or _ZERO)
    if total != expected:
        raise err.InstallmentScheduleInvalid(
            "Ҷамъи ҷадвал ба маблағи қарз баробар нест.",
            details={
                "plan_id": str(plan.pk),
                "schedule_total": str(total),
                "financed_amount": str(expected),
                "difference": str(to_money(total - expected)),
            },
        )
    return total


def derive_item_status(item: InstallmentScheduleItem, *, today: dt.date) -> str:
    """Ҳолати сатрро аз ФАКТҲО мебарорад — ЯГОНА ҷои ин мантиқ.

    Тартиби афзалият қасдан ҳамин аст:

    1. пурра пардохтшуда → ``paid`` (ҳатто агар муҳлат гузашта бошад);
    2. муҳлат гузашт ва қарз мондааст → ``overdue`` — ҳолати АМАЛӢ, ки
       ёддиҳонӣ ва ҳисоботро ба ҳаракат меорад; факти пардохти қисман дар
       ``paid_amount``/``outstanding_amount`` бетағйир мемонад;
    3. қисман пардохтшуда ва муҳлат ҳанӯз нагузашта → ``partially_paid``;
    4. муҳлат имрӯз ё пештар → ``due``;
    5. вагарна ``upcoming``.
    """
    if item.status == InstallmentItemStatus.CANCELLED:
        return InstallmentItemStatus.CANCELLED
    amount = to_money(item.amount or _ZERO)
    paid = to_money(item.paid_amount or _ZERO)
    if paid >= amount and amount > _ZERO:
        return InstallmentItemStatus.PAID
    if item.due_date < today:
        return InstallmentItemStatus.OVERDUE
    if paid > _ZERO:
        return InstallmentItemStatus.PARTIALLY_PAID
    if item.due_date <= today:
        return InstallmentItemStatus.DUE
    return InstallmentItemStatus.UPCOMING


def refresh_item_statuses(plan: InstallmentPlan, *, today: dt.date | None = None) -> int:
    """Ҳолати ҳамаи сатрҳоро аз нав мебарорад; шумораи тағйирёфтаро медиҳад."""
    day = today or timezone.localdate()
    changed = 0
    items = InstallmentScheduleItem.objects.for_company_id(plan.company_id).filter(plan=plan)
    for item in items:
        fresh = derive_item_status(item, today=day)
        if fresh != item.status:
            item.status = fresh
            item.bump_version()
            item.save(update_fields=["status", "row_version", "updated_at"])
            changed += 1
    return changed


def recalc_plan_status(plan: InstallmentPlan, *, actor=None) -> InstallmentPlan:
    """``active`` → ``completed`` вақте ҳамаи сатрҳо пардохт шуданд.

    Танҳо ин функсия ``completed``-ро мегузорад ва он ҳамеша аз ҲОЛАТИ
    сатрҳо ҳосил мешавад — ҳеҷ ҷо «баъд аз пардохти охирин» -и дастӣ нест,
    вагарна сторнои баъдӣ нақшаро дар ``completed`` мегузошт.
    """
    if plan.status not in {InstallmentPlanStatus.ACTIVE, InstallmentPlanStatus.COMPLETED}:
        return plan
    open_left = (
        InstallmentScheduleItem.objects.for_company_id(plan.company_id)
        .filter(plan=plan, status__in=sorted(ACTIVE_SCHEDULE_STATUSES))
        .exclude(status=InstallmentItemStatus.PAID)
        .exists()
    )
    target = InstallmentPlanStatus.ACTIVE if open_left else InstallmentPlanStatus.COMPLETED
    if plan.status == target:
        return plan
    plan.status = target
    plan.updated_by = actor or plan.updated_by
    plan.bump_version()
    plan.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
    return plan


# =============================================================================
# Сохтан
# =============================================================================
def create_plan(
    *,
    company,
    customer: CustomerProfile,
    property: CustomerProperty,
    total_amount: Decimal | str | int,
    down_payment: Decimal | str | int = _ZERO,
    contract: CustomerContract | None = None,
    currency: str = "TJS",
    frequency: str = InstallmentFrequency.MONTHLY,
    start_date=None,
    note: str = "",
    actor=None,
    request: Any = None,
) -> InstallmentPlan:
    """Нақшаи НАВ дар ҳолати ``draft`` — ҳанӯз бе ҷадвал."""
    check_tenant(company, customer, label="customer_id")
    check_tenant(company, property, label="property_id")
    check_tenant(company, contract, label="contract_id")
    if property.customer_id != customer.pk:
        raise err.ValidationError(
            "Объекти интихобшуда ба ин муштарӣ тааллуқ надорад.",
            details={"property_id": str(property.pk), "customer_id": str(customer.pk)},
        )
    if contract is not None and contract.customer_id != customer.pk:
        raise err.ValidationError(
            "Шартнома ба ин муштарӣ тааллуқ надорад.",
            details={"contract_id": str(contract.pk)},
        )
    if frequency not in InstallmentFrequency.values:
        raise err.ValidationError(
            "Даврияти қистҳо номаълум аст.",
            details={"frequency": frequency, "allowed": list(InstallmentFrequency.values)},
        )

    total = to_money(total_amount or _ZERO)
    down = to_money(down_payment or _ZERO)
    if total < _ZERO or down < _ZERO:
        raise err.ValidationError(
            "Маблағҳои нақша манфӣ шуда наметавонанд.",
            details={"total_amount": str(total), "down_payment": str(down)},
        )
    if down > total:
        raise err.InstallmentScheduleInvalid(
            "Пешпардохт аз маблағи умумӣ зиёд аст.",
            details={"total_amount": str(total), "down_payment": str(down)},
        )

    with transaction.atomic():
        number = services_sequences.allocate_number(company, DocumentType.INSTALLMENT_PLAN)
        plan = InstallmentPlan.objects.create(
            company=company,
            customer=customer,
            property=property,
            contract=contract,
            plan_number=number,
            currency=currency,
            total_amount=total,
            down_payment=down,
            # Ягона ҷои ҳисоби ин майдон — инварианти №1.
            financed_amount=to_money(total - down),
            start_date=start_date,
            frequency=frequency,
            status=InstallmentPlanStatus.DRAFT,
            note=note or "",
            created_by=actor,
            updated_by=actor,
        )

    audit.record(
        f"{ENTITY_TYPE}.created",
        company=company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=plan.pk,
        entity_label=str(plan),
        new_values={"frequency": frequency, "status": plan.status},
        severity="notice",
        request=request,
    )
    return plan


# =============================================================================
# Ҷадвал
# =============================================================================
def build_schedule_rows(
    *,
    financed_amount: Decimal,
    count: int,
    first_due_date: dt.date,
    frequency: str,
) -> list[dict[str, Any]]:
    """Сатрҳои ҷадвалро ҲИСОБ мекунад — функсияи СОФ, бе даст задан ба база.

    Ҷудо будани он қасдан аст: маҳз ҳамин ҷо тест метавонад детерминизм ва
    дақиқии ҷамъро бе ягон миграция ва fixture санҷад.
    """
    step = FREQUENCY_STEP_MONTHS.get(frequency)
    if step is None:
        raise err.InstallmentScheduleInvalid(
            "Барои ин даврият ҷадвал худкор сохта намешавад — сатрҳоро дастӣ диҳед.",
            details={"frequency": frequency, "allowed": sorted(FREQUENCY_STEP_MONTHS)},
        )
    if count < 1 or count > MAX_SCHEDULE_ITEMS:
        raise err.InstallmentScheduleInvalid(
            "Шумораи қистҳо нодуруст аст.",
            details={"count": count, "min": 1, "max": MAX_SCHEDULE_ITEMS},
        )
    financed = to_money(financed_amount or _ZERO)
    if financed <= _ZERO:
        raise err.InstallmentScheduleInvalid(
            "Маблағи қарз барои ҷадвал сифр аст.",
            details={"financed_amount": str(financed)},
        )

    base = to_money(financed / count)
    rows: list[dict[str, Any]] = []
    for index in range(count):
        # Сатри ОХИРИН фарқи яклухткуниро мегирад — ниг. docstring-и модул.
        amount = base if index < count - 1 else to_money(financed - base * (count - 1))
        if amount < _ZERO:
            raise err.InstallmentScheduleInvalid(
                "Маблағи қист манфӣ мешавад — шумораи қистҳоро кам кунед.",
                details={"count": count, "financed_amount": str(financed)},
            )
        rows.append(
            {
                "sequence": index + 1,
                "due_date": add_months(first_due_date, index * step),
                "amount": amount,
                "principal": amount,
                "fee": _ZERO,
            }
        )
    return rows


def _normalize_rows(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Сатрҳои ДАСТИИ корманд (§35) — ҳамон қоидаҳо, ҳамон яклухткунӣ."""
    if not rows:
        raise err.InstallmentScheduleInvalid("Ҷадвали холӣ қабул намешавад.", details={"count": 0})
    if len(rows) > MAX_SCHEDULE_ITEMS:
        raise err.InstallmentScheduleInvalid(
            "Шумораи қистҳо аз ҳадди иҷозат зиёд аст.",
            details={"count": len(rows), "max": MAX_SCHEDULE_ITEMS},
        )
    clean: list[dict[str, Any]] = []
    for index, row in enumerate(sorted(rows, key=lambda item: item["due_date"])):
        amount = to_money(row["amount"])
        principal = to_money(row.get("principal") or amount)
        fee = to_money(row.get("fee") or _ZERO)
        if amount <= _ZERO or principal < _ZERO or fee < _ZERO:
            raise err.InstallmentScheduleInvalid(
                "Маблағи сатри ҷадвал нодуруст аст.",
                details={"sequence": index + 1, "amount": str(amount)},
            )
        clean.append(
            {
                "sequence": index + 1,
                "due_date": row["due_date"],
                "amount": amount,
                "principal": principal,
                "fee": fee,
            }
        )
    return clean


def set_schedule(
    *,
    plan: InstallmentPlan,
    rows: list[dict[str, Any]],
    expected_version: int,
    actor=None,
    request: Any = None,
) -> InstallmentPlan:
    """Ҷадвали нақшаро пурра иваз мекунад (танҳо ``draft``).

    Сатрҳои кӯҳна НЕСТ мешаванд, на бо ҳам муттаҳид: ҷадвали қисман
    навшуда се ҳолати мухталиф месохт (сатри кӯҳна, нав, ҳарду) ва ҳеҷ
    санҷиши ягона онҳоро фаро гирифта наметавонист.
    """
    with transaction.atomic():
        locked = lock_and_check(
            InstallmentPlan,
            pk=plan.pk,
            company=plan.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        ensure_plan_editable(locked)
        clean = _normalize_rows(rows)

        # Сатре, ки ба он аллакай пардохт тақсим шудааст, нест намешавад:
        # ``PROTECT``-и ``CustomerPaymentAllocation.item`` дар ин ҷо
        # ``ProtectedError``-и 500 медод. Хатои ФАҲМО беҳтар аст — ислоҳ
        # тақсимотро аввал бекор кардан аст.
        from .models_payment import CustomerPaymentAllocation

        blocked = (
            CustomerPaymentAllocation.objects.for_company_id(locked.company_id)
            .filter(item__plan=locked)
            .exists()
        )
        if blocked:
            raise err.Conflict(
                "Ҷадвал тағйир намеёбад: ба сатрҳои он пардохт тақсим шудааст.",
                details={"plan_id": str(locked.pk), "reason": "allocations_exist"},
            )

        InstallmentScheduleItem.objects.for_company_id(locked.company_id).filter(
            plan=locked
        ).delete()
        InstallmentScheduleItem.objects.bulk_create(
            [
                InstallmentScheduleItem(
                    company=locked.company,
                    plan=locked,
                    sequence=row["sequence"],
                    due_date=row["due_date"],
                    amount=row["amount"],
                    principal=row["principal"],
                    fee=row["fee"],
                    status=InstallmentItemStatus.UPCOMING,
                    paid_amount=_ZERO,
                    created_by=actor,
                    updated_by=actor,
                )
                for row in clean
            ]
        )
        # Санҷиш ФАВРАН пас аз ҳар тағйири ҷадвал — ниг. инварианти №2.
        ensure_schedule_balanced(locked)

        locked.start_date = clean[0]["due_date"]
        locked.end_date = clean[-1]["due_date"]
        locked.updated_by = actor
        locked.bump_version()
        locked.save(
            update_fields=["start_date", "end_date", "updated_by", "row_version", "updated_at"]
        )

    audit.record(
        f"{ENTITY_TYPE}.schedule_set",
        company=locked.company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=locked.pk,
        entity_label=str(locked),
        new_values={"count": len(clean)},
        severity="notice",
        request=request,
    )
    return locked


def generate_schedule(
    *,
    plan: InstallmentPlan,
    count: int,
    first_due_date: dt.date,
    expected_version: int,
    frequency: str | None = None,
    actor=None,
    request: Any = None,
) -> InstallmentPlan:
    """Ҷадвалро ХУДКОР месозад ва фавран онро месанҷад."""
    rows = build_schedule_rows(
        financed_amount=plan.financed_amount,
        count=count,
        first_due_date=first_due_date,
        frequency=frequency or plan.frequency,
    )
    return set_schedule(
        plan=plan,
        rows=rows,
        expected_version=expected_version,
        actor=actor,
        request=request,
    )


# =============================================================================
# Фаъолсозӣ
# =============================================================================
def activate_plan(
    *,
    plan: InstallmentPlan,
    expected_version: int,
    actor=None,
    request: Any = None,
) -> InstallmentPlan:
    """``draft`` → ``active`` пас аз санҷиши БАРОБАРИИ ҷадвал."""
    with transaction.atomic():
        locked = lock_and_check(
            InstallmentPlan,
            pk=plan.pk,
            company=plan.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        if locked.status != InstallmentPlanStatus.DRAFT:
            raise err.Conflict(
                "Танҳо нақшаи лоиҳавӣ фаъол мешавад.",
                details={"status": locked.status},
            )
        if (
            not InstallmentScheduleItem.objects.for_company_id(locked.company_id)
            .filter(plan=locked)
            .exists()
        ):
            raise err.InstallmentScheduleInvalid(
                "Нақша ҷадвал надорад.", details={"plan_id": str(locked.pk)}
            )
        ensure_schedule_balanced(locked)

        locked.status = InstallmentPlanStatus.ACTIVE
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
        refresh_item_statuses(locked)

    audit.record(
        f"{ENTITY_TYPE}.activated",
        company=locked.company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=locked.pk,
        entity_label=str(locked),
        new_values={"status": locked.status},
        severity="notice",
        request=request,
    )
    return locked


def cancel_plan(
    *,
    plan: InstallmentPlan,
    reason: str,
    expected_version: int,
    actor=None,
    request: Any = None,
) -> InstallmentPlan:
    """Бекор кардани нақша — сабаб ҲАТМӢ, сатрҳои кушода баста мешаванд."""
    text = (reason or "").strip()
    if not text:
        raise err.ValidationError(
            "Барои бекор кардани нақша сабаб ҳатмист.",
            details=[{"field": "reason", "code": "required", "message": "Сабабро нависед."}],
        )
    with transaction.atomic():
        locked = lock_and_check(
            InstallmentPlan,
            pk=plan.pk,
            company=plan.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        if locked.status in {
            InstallmentPlanStatus.CANCELLED,
            InstallmentPlanStatus.RESTRUCTURED,
            InstallmentPlanStatus.COMPLETED,
        }:
            raise err.Conflict(
                "Нақша дар ин ҳолат бекор намешавад.", details={"status": locked.status}
            )
        _cancel_open_items(locked, actor=actor)
        locked.status = InstallmentPlanStatus.CANCELLED
        locked.note = (locked.note + f"\n[cancelled] {text}").strip()[:4000]
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=["status", "note", "updated_by", "row_version", "updated_at"])

    audit.record(
        f"{ENTITY_TYPE}.cancelled",
        company=locked.company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=locked.pk,
        entity_label=str(locked),
        new_values={"status": locked.status},
        reason=text,
        severity="notice",
        request=request,
    )
    return locked


def _cancel_open_items(plan: InstallmentPlan, *, actor=None) -> int:
    """Сатрҳои КУШОДАро мебандад; сатрҳои пардохтшуда даст нахӯрда мемонанд."""
    rows = (
        InstallmentScheduleItem.objects.for_company_id(plan.company_id)
        .filter(plan=plan)
        .exclude(status__in=[InstallmentItemStatus.PAID, InstallmentItemStatus.CANCELLED])
    )
    closed = 0
    for item in rows:
        item.status = InstallmentItemStatus.CANCELLED
        item.updated_by = actor
        item.bump_version()
        item.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
        closed += 1
    return closed


# =============================================================================
# Реструктуризатсия
# =============================================================================
def outstanding_total(plan: InstallmentPlan) -> Decimal:
    """Қарзи БОҚИМОНДАИ нақша аз рӯи сатрҳои фаъол."""
    rows = (
        InstallmentScheduleItem.objects.for_company_id(plan.company_id)
        .filter(plan=plan, status__in=sorted(ACTIVE_SCHEDULE_STATUSES))
        .aggregate(amount=Sum("amount"), paid=Sum("paid_amount"))
    )
    amount = to_money(rows["amount"] or _ZERO)
    paid = to_money(rows["paid"] or _ZERO)
    return to_money(max(amount - paid, _ZERO))


def plan_snapshot(plan: InstallmentPlan) -> dict[str, Any]:
    """Ҳолати нақша бо ТАВОЗУНИ БОҚИМОНДА — барои ``snapshot``-и версия."""
    rows = (
        InstallmentScheduleItem.objects.for_company_id(plan.company_id)
        .filter(plan=plan, status__in=sorted(ACTIVE_SCHEDULE_STATUSES))
        .aggregate(amount=Sum("amount"), paid=Sum("paid_amount"))
    )
    return {
        "plan_number": plan.plan_number,
        "status": plan.status,
        "version": plan.version,
        "currency": plan.currency,
        "total_amount": str(to_money(plan.total_amount or _ZERO)),
        "down_payment": str(to_money(plan.down_payment or _ZERO)),
        "financed_amount": str(to_money(plan.financed_amount or _ZERO)),
        "scheduled_amount": str(to_money(rows["amount"] or _ZERO)),
        "paid_amount": str(to_money(rows["paid"] or _ZERO)),
        "outstanding_amount": str(outstanding_total(plan)),
    }


def restructure_plan(
    *,
    plan: InstallmentPlan,
    reason: str,
    new_items: list[dict[str, Any]],
    effective_date: dt.date | None = None,
    expected_version: int,
    actor=None,
    request: Any = None,
) -> InstallmentPlan:
    """Нақшаи ``v2``-ро аз ҚАРЗИ БОҚИМОНДА месозад; ``v1`` → ``restructured``.

    Сабаб ҲАТМИСТ — ҳам ин ҷо, ҳам дар сатҳи база. Сатрҳои кушодаи нақшаи
    кӯҳна баста мешаванд, то ҳамон қарз ду бор ҳисоб нашавад; сатрҳои
    пардохтшуда бетағйир мемонанд ва таърихи пардохт гум намешавад.
    """
    text = (reason or "").strip()
    if not text:
        raise err.ValidationError(
            "Барои реструктуризатсия сабаб ҳатмист.",
            details=[{"field": "reason", "code": "required", "message": "Сабабро нависед."}],
        )

    with transaction.atomic():
        old = lock_and_check(
            InstallmentPlan,
            pk=plan.pk,
            company=plan.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        if old.status != InstallmentPlanStatus.ACTIVE:
            raise err.Conflict(
                "Танҳо нақшаи фаъол реструктуризатсия мешавад.",
                details={"status": old.status},
            )

        before = plan_snapshot(old)
        remaining = outstanding_total(old)
        if remaining <= _ZERO:
            raise err.InstallmentScheduleInvalid(
                "Қарзи боқимонда нест — реструктуризатсия маъно надорад.",
                details={"outstanding_amount": str(remaining)},
            )

        clean = _normalize_rows(new_items)
        proposed = to_money(sum((row["amount"] for row in clean), _ZERO))
        if proposed != remaining:
            raise err.InstallmentScheduleInvalid(
                "Ҷамъи ҷадвали нав ба қарзи боқимонда баробар нест.",
                details={
                    "schedule_total": str(proposed),
                    "outstanding_amount": str(remaining),
                    "difference": str(to_money(proposed - remaining)),
                },
            )

        number = services_sequences.allocate_number(old.company, DocumentType.INSTALLMENT_PLAN)
        fresh = InstallmentPlan.objects.create(
            company=old.company,
            customer_id=old.customer_id,
            property_id=old.property_id,
            contract_id=old.contract_id,
            plan_number=number,
            currency=old.currency,
            # v2 маҳз қарзи БОҚИМОНДАро мебарад — ниг. docstring-и модул.
            total_amount=remaining,
            down_payment=_ZERO,
            financed_amount=remaining,
            start_date=clean[0]["due_date"],
            end_date=clean[-1]["due_date"],
            frequency=old.frequency,
            status=InstallmentPlanStatus.DRAFT,
            version=old.version + 1,
            supersedes=old,
            note=old.note,
            created_by=actor,
            updated_by=actor,
        )
        InstallmentScheduleItem.objects.bulk_create(
            [
                InstallmentScheduleItem(
                    company=old.company,
                    plan=fresh,
                    sequence=row["sequence"],
                    due_date=row["due_date"],
                    amount=row["amount"],
                    principal=row["principal"],
                    fee=row["fee"],
                    status=InstallmentItemStatus.UPCOMING,
                    paid_amount=_ZERO,
                    created_by=actor,
                    updated_by=actor,
                )
                for row in clean
            ]
        )
        ensure_schedule_balanced(fresh)
        fresh.status = InstallmentPlanStatus.ACTIVE
        fresh.bump_version()
        fresh.save(update_fields=["status", "row_version", "updated_at"])
        refresh_item_statuses(fresh)

        _cancel_open_items(old, actor=actor)
        old.status = InstallmentPlanStatus.RESTRUCTURED
        old.updated_by = actor
        old.bump_version()
        old.save(update_fields=["status", "updated_by", "row_version", "updated_at"])

        sequence = (
            InstallmentPlanVersion.objects.for_company_id(old.company_id).filter(plan=old).count()
            + 1
        )
        InstallmentPlanVersion.objects.create(
            company=old.company,
            plan=old,
            sequence=sequence,
            reason=text,
            snapshot={"before": before, "after": plan_snapshot(fresh)},
            effective_date=effective_date,
            applied_at=timezone.now(),
            applied=True,
            new_plan=fresh,
            created_by=actor,
            updated_by=actor,
        )

    audit.record(
        f"{ENTITY_TYPE}.restructured",
        company=old.company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=old.pk,
        entity_label=str(old),
        old_values={"status": before["status"], "version": before["version"]},
        new_values={"plan_id": str(fresh.pk), "version": fresh.version},
        reason=text,
        severity="notice",
        request=request,
    )
    return fresh


def adjust_schedule_item(
    *,
    item: InstallmentScheduleItem,
    kind: str,
    reason: str,
    expected_version: int,
    due_date: dt.date | None = None,
    amount: Decimal | str | int | None = None,
    effective_date: dt.date | None = None,
    actor=None,
    request: Any = None,
) -> InstallmentScheduleItem:
    """Ислоҳи НУҚТАВИИ як сатр — бо сабаби ҲАТМӢ ва сабти append-only.

    Ду амали механикӣ дастгирӣ мешаванд:

    * **тағйири санаи муҳлат** — дар нақшаи ``draft`` ва ``active`` ҳарду:
      ҷамъи ҷадвал даст намехӯрад, пас инварианти №2 бетағйир мемонад;
    * **тағйири маблағ** — ТАНҲО дар ``draft``. Дар нақшаи фаъол ҳар тағйири
      маблағ ҷамъи ҷадвалро мешиканад ва он бояд аз ``restructure_plan``
      гузарад, вагарна ислоҳи нуқтавӣ роҳи гурез аз версиягузорӣ мешуд.

    ``kind`` таснифоти корманд аст (бахшидани ҷарима, тахфиф) — он ба
    таърих меравад ва мантиқи механикиро тағйир намедиҳад.
    """
    text = (reason or "").strip()
    if not text:
        raise err.ValidationError(
            "Барои ислоҳи ҷадвал сабаб ҳатмист.",
            details=[{"field": "reason", "code": "required", "message": "Сабабро нависед."}],
        )
    if kind not in InstallmentAdjustmentKind.values:
        raise err.ValidationError(
            "Навъи ислоҳ номаълум аст.",
            details={"kind": kind, "allowed": list(InstallmentAdjustmentKind.values)},
        )
    if due_date is None and amount is None:
        raise err.ValidationError(
            "Ҳеҷ тағйире фиристода нашуд.",
            details={"fields": ["due_date", "amount"]},
        )

    with transaction.atomic():
        locked = lock_and_check(
            InstallmentScheduleItem,
            pk=item.pk,
            company=item.company,
            expected_version=expected_version,
            entity_type=ITEM_ENTITY_TYPE,
        )
        plan = InstallmentPlan.objects.for_company_id(locked.company_id).get(pk=locked.plan_id)
        if locked.status in {InstallmentItemStatus.PAID, InstallmentItemStatus.CANCELLED}:
            raise err.InstallmentAlreadyPaid(
                "Сатри пардохтшуда ё бекоршуда ислоҳ намешавад.",
                details={"item_id": str(locked.pk), "status": locked.status},
            )
        if plan.status not in {InstallmentPlanStatus.DRAFT, InstallmentPlanStatus.ACTIVE}:
            raise err.CustomerPlanNotEditable(
                "Нақша дар ин ҳолат ислоҳ намешавад.",
                details={"plan_id": str(plan.pk), "status": plan.status},
            )
        if amount is not None and plan.status != InstallmentPlanStatus.DRAFT:
            raise err.CustomerPlanNotEditable(
                "Маблағи қисти нақшаи фаъол танҳо тавассути реструктуризатсия иваз мешавад.",
                details={
                    "plan_id": str(plan.pk),
                    "status": plan.status,
                    "reason": "plan_requires_restructuring",
                },
            )

        before = {
            "due_date": locked.due_date.isoformat(),
            "amount": str(to_money(locked.amount or _ZERO)),
            "status": locked.status,
        }
        updates = ["updated_by", "row_version", "updated_at"]
        delta = _ZERO
        if due_date is not None:
            locked.due_date = due_date
            updates.append("due_date")
        if amount is not None:
            fresh_amount = to_money(amount)
            if fresh_amount <= _ZERO:
                raise err.InstallmentScheduleInvalid(
                    "Маблағи қист мусбат бошад.", details={"amount": str(fresh_amount)}
                )
            if fresh_amount < to_money(locked.paid_amount or _ZERO):
                raise err.InstallmentOverpayment(
                    "Маблағи нав аз пардохти аллакай кардашуда камтар аст.",
                    details={
                        "amount": str(fresh_amount),
                        "paid_amount": str(locked.paid_amount),
                    },
                )
            delta = to_money(fresh_amount - to_money(locked.amount or _ZERO))
            locked.amount = fresh_amount
            locked.principal = fresh_amount
            updates.append("amount")
            updates.append("principal")
        locked.status = derive_item_status(locked, today=timezone.localdate())
        updates.append("status")
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=updates)

        if amount is not None:
            ensure_schedule_balanced(plan)

        sequence = (
            InstallmentAdjustment.objects.for_company_id(plan.company_id).filter(plan=plan).count()
            + 1
        )
        InstallmentAdjustment.objects.create(
            company=plan.company,
            plan=plan,
            item=locked,
            sequence=sequence,
            kind=kind,
            reason=text,
            amount_delta=delta,
            snapshot={
                "before": before,
                "after": {
                    "due_date": locked.due_date.isoformat(),
                    "amount": str(to_money(locked.amount or _ZERO)),
                    "status": locked.status,
                },
            },
            effective_date=effective_date,
            applied_at=timezone.now(),
            applied=True,
            created_by=actor,
            updated_by=actor,
        )

    audit.record(
        f"{ENTITY_TYPE}.item_adjusted",
        company=plan.company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=plan.pk,
        entity_label=str(plan),
        old_values=before,
        new_values={"kind": kind, "item_id": str(locked.pk)},
        reason=text,
        severity="notice",
        request=request,
    )
    return locked


# =============================================================================
# Ҷамъбаст барои портал
# =============================================================================
def plan_summary(plan: InstallmentPlan) -> dict[str, Any]:
    """Ҷамъбасти нақша — сервер онро мешуморад, на frontend (§42)."""
    today = timezone.localdate()
    items = list(
        InstallmentScheduleItem.objects.for_company_id(plan.company_id)
        .filter(plan=plan, status__in=sorted(ACTIVE_SCHEDULE_STATUSES))
        .order_by("sequence")
    )
    scheduled = to_money(sum((to_money(row.amount or _ZERO) for row in items), _ZERO))
    paid = to_money(sum((to_money(row.paid_amount or _ZERO) for row in items), _ZERO))
    overdue = to_money(
        sum(
            (row.outstanding_amount for row in items if row.due_date < today),
            _ZERO,
        )
    )
    upcoming = [row for row in items if row.outstanding_amount > _ZERO]
    next_item = upcoming[0] if upcoming else None
    return {
        "currency": plan.currency,
        "total_amount": to_money(plan.total_amount or _ZERO),
        "down_payment": to_money(plan.down_payment or _ZERO),
        "financed_amount": to_money(plan.financed_amount or _ZERO),
        "scheduled_amount": scheduled,
        "paid_amount": paid,
        "outstanding_amount": to_money(max(scheduled - paid, _ZERO)),
        "overdue_amount": overdue,
        "items_count": len(items),
        "next_due_date": next_item.due_date if next_item else None,
        "next_due_amount": next_item.outstanding_amount if next_item else None,
    }


__all__ = [
    "ENTITY_TYPE",
    "FREQUENCY_STEP_MONTHS",
    "ITEM_ENTITY_TYPE",
    "MAX_SCHEDULE_ITEMS",
    "activate_plan",
    "add_months",
    "adjust_schedule_item",
    "build_schedule_rows",
    "cancel_plan",
    "create_plan",
    "derive_item_status",
    "ensure_plan_editable",
    "ensure_schedule_balanced",
    "generate_schedule",
    "outstanding_total",
    "plan_snapshot",
    "plan_summary",
    "recalc_plan_status",
    "refresh_item_statuses",
    "restructure_plan",
    "schedule_total",
    "set_schedule",
]
