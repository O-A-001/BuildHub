"""Қабати service-и пардохти муштарӣ, расид ва далел (Phase 9.5).

*** ПАНҶ ҚОИДАИ ҚАТЪӢ ***

1. **Танҳо ``confirmed`` ба тавозун таъсир мекунад.** ``recalc_item_paid``
   ``Sum``-и худро маҳз бо ҳамин ҳолат маҳдуд мекунад.
2. **Ҳеҷ гоҳ ``paid_amount += x``.** Ҳамеша АЗ НАВ: ``Sum`` → ``to_money`` →
   ҳолат. Инкремент пас аз аввалин сторно, аввалин retry ё аввалин race
   тавозуни бардурӯғ медод ва хатогӣ ХОМӮШ мемонд.
3. **``Σ(allocations) == payment.amount``** — баробарӣ. Тақсими ХОЛӢ иҷозат
   аст ва маънои пешпардохтро дорад (пул расид, қисти мушаххас ҳанӯз не).
4. **Тақсим танҳо дар ``pending``.** Пас аз тасдиқ сатр тағйирнопазир аст;
   ислоҳ = ``reverse_payment`` + пардохти нав. Таҳрири тақсимоти тасдиқшуда
   маънои онро дошт, ки расиди кайҳо додашуда бесадо дигар мешавад.
5. **Қулфи ДЕТЕРМИНИСТӢ.** Сатрҳо ҳамеша бо ``sorted(pk)`` як-як қулф
   мешаванд (намунаи ``apps/finance/services_payment.py::_lock_invoices``):
   ду пардохти ҳамзамон ба ҳамон қистҳо дар тартиби мухолиф — ин классикии
   deadlock аст.

*** МАХФИЯТ ***

``reference`` (рақами супоришномаи бонкӣ) ва ``notes`` дар ҳеҷ log ва дар
ҳеҷ payload-и рӯйдод намераванд. Дар audit танҳо шакли МАСКШУДА
(``mask_reference``) — ҳамон қоидаи ``SupplierBankDetail``-и Phase 6.

*** РАСИД ФИСКАЛӢ НЕСТ ***

``receipt_document`` HTML/JSON-и тайёр барои ЧОП медиҳад. Он на рақами ККМ
дорад, на имзои фискалӣ ва ҳеҷ гоҳ нахоҳад дошт — сохтани намуди чек бе
интегратсияи воқеӣ ҷиноятро осон мекард.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal
from typing import Any

from django.db import IntegrityError, transaction
from django.db.models import ExpressionWrapper, Sum
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.company_time import company_localdate
from apps.common.utils.money import to_money
from apps.common.versioning import lock_and_check
from apps.procurement import services_sequences
from apps.procurement.models_foundation import DocumentType

from . import events, notifications
from .models_contract import CustomerContract
from .models_customer import CustomerProfile
from .models_installment import (
    ACTIVE_SCHEDULE_STATUSES,
    OPEN_ITEM_STATUSES,
    InstallmentItemStatus,
    InstallmentPlan,
    InstallmentPlanStatus,
    InstallmentScheduleItem,
)
from .models_payment import (
    CustomerPayment,
    CustomerPaymentAllocation,
    CustomerPaymentStatus,
    CustomerReceipt,
    PaymentProof,
    PaymentProofStatus,
)
from .models_property import ACTIVE_PROPERTY_STATUSES, CustomerProperty
from .services_contract import check_tenant
from .services_installment import derive_item_status, recalc_plan_status

#: Slug-и audit.
ENTITY_TYPE = "customer_payment"
PROOF_ENTITY_TYPE = "payment_proof"
RECEIPT_ENTITY_TYPE = "customer_receipt"

_ZERO = Decimal("0.00")

#: Стратегияи тақсими ХУДКОР (§42) — серверӣ ва детерминистӣ.
AUTO_ALLOCATION_STRATEGY = "oldest_due_first"

#: Ҳолатҳое, ки нақшаро номзади тақсим мешуморанд.
ALLOCATABLE_PLAN_STATUSES: frozenset[str] = frozenset(
    {InstallmentPlanStatus.ACTIVE, InstallmentPlanStatus.DRAFT}
)


def mask_reference(value: str) -> str:
    """Рақами супоришномаро барои audit маск мекунад: ``****4321``."""
    text = (value or "").strip()
    if not text:
        return ""
    tail = text[-4:]
    return f"{'*' * max(len(text) - 4, 0)}{tail}"


# =============================================================================
# Қулфи детерминистӣ
# =============================================================================
def lock_items(company, item_ids) -> dict[str, InstallmentScheduleItem]:
    """Сатрҳои ҷадвалро дар тартиби ДЕТЕРМИНИСТӢ (сорт аз рӯи pk) қулф мекунад.

    ``order_by()``-и холӣ дарси Phase 5 аст: ``Meta.ordering`` зери
    ``FOR UPDATE`` метавонад JOIN-и нолозим орад.
    """
    locked: dict[str, InstallmentScheduleItem] = {}
    for pk in sorted({str(value) for value in item_ids}):
        row = (
            InstallmentScheduleItem.objects.for_company(company)
            .order_by()
            .select_for_update()
            .filter(pk=pk)
            .first()
        )
        if row is None:
            raise err.InstallmentPlanNotFound("Сатри ҷадвал ёфт нашуд.", details={"item_id": pk})
        locked[str(row.pk)] = row
    return locked


# =============================================================================
# Кэши пардохти сатр — ЯГОНА нависанда
# =============================================================================
def recalc_item_paid(item: InstallmentScheduleItem, *, actor=None) -> InstallmentScheduleItem:
    """``paid_amount`` ва ҳолати сатрро АЗ НАВ мебарорад (қоидаи №2).

    Барзиёдпардохт хатои 422-и ФАҲМО медиҳад, на ``IntegrityError``-и 500:
    ``INSTALLMENT_OVERPAYMENT`` ба корманд мегӯяд, ки маблағро кам кунад ё
    боқимондаро ҳамчун пешпардохт бе тақсим гузорад.
    """
    total = (
        CustomerPaymentAllocation.objects.for_company_id(item.company_id)
        .filter(
            item=item,
            payment__status=CustomerPaymentStatus.CONFIRMED,
            payment__deleted_at__isnull=True,
        )
        .aggregate(total=Sum("amount"))["total"]
    )
    paid = to_money(total or _ZERO)
    amount = to_money(item.amount or _ZERO)
    if paid > amount:
        raise err.InstallmentOverpayment(
            details={
                "item_id": str(item.pk),
                "amount": str(amount),
                "paid_amount": str(paid),
                "excess": str(to_money(paid - amount)),
            }
        )

    item.paid_amount = paid
    # РӮЗ аз рӯи минтақаи вақти ШИРКАТ, на сервер (§33): сатри `overdue`
    # набояд аз он вобаста бошад, ки сервери мо дар кадом нимкура истодааст.
    item.status = derive_item_status(item, today=company_localdate(item.company))
    item.updated_by = actor or item.updated_by
    item.bump_version()
    item.save(update_fields=["paid_amount", "status", "updated_by", "row_version", "updated_at"])
    return item


def recalc_payment_targets(payment: CustomerPayment, *, actor=None) -> None:
    """Ҳамаи сатрҳо ва нақшаҳои ба ин пардохт вобастаро аз нав мешуморад."""
    item_ids = list(
        CustomerPaymentAllocation.objects.for_company_id(payment.company_id)
        .filter(payment=payment)
        .values_list("item_id", flat=True)
    )
    if not item_ids:
        return
    items = lock_items(payment.company, item_ids)
    plan_ids = set()
    for item in items.values():
        recalc_item_paid(item, actor=actor)
        plan_ids.add(item.plan_id)
    for plan in InstallmentPlan.objects.for_company_id(payment.company_id).filter(
        pk__in=sorted(plan_ids, key=str)
    ):
        recalc_plan_status(plan, actor=actor)


# =============================================================================
# Тақсимот
# =============================================================================
def allocation_total(payment: CustomerPayment) -> Decimal:
    total = (
        CustomerPaymentAllocation.objects.for_company_id(payment.company_id)
        .filter(payment=payment)
        .aggregate(total=Sum("amount"))["total"]
    )
    return to_money(total or _ZERO)


def ensure_allocations_balanced(payment: CustomerPayment) -> Decimal:
    """``Σ(allocations) == payment.amount`` — ё тақсим тамоман холӣ бошад."""
    total = allocation_total(payment)
    if total == _ZERO:
        # Пешпардохт: пул расид, вале ҳанӯз ба қисти мушаххас баста нашуд.
        return total
    amount = to_money(payment.amount or _ZERO)
    if total != amount:
        raise err.CustomerPaymentInvalid(
            "Ҷамъи тақсимот ба маблағи пардохт баробар нест.",
            details={
                "payment_id": str(payment.pk),
                "allocation_total": str(total),
                "amount": str(amount),
                "difference": str(to_money(total - amount)),
            },
        )
    return total


def _open_items(plan: InstallmentPlan):
    """Сатрҳои КУШОДАи нақша дар тартиби ``oldest_due_first``.

    Тартиб ``(due_date, sequence)`` аст, на танҳо ``due_date``: ду қисти як
    рӯз бояд ҳамеша дар ҳамон пайдарпайӣ пур шаванд, вагарна ду иҷрои
    ҳамон амал ду натиҷаи гуногун медод.
    """
    return (
        InstallmentScheduleItem.objects.for_company_id(plan.company_id)
        .filter(plan=plan, status__in=sorted(OPEN_ITEM_STATUSES))
        .order_by("due_date", "sequence")
    )


def plan_auto_allocation(*, plan: InstallmentPlan, amount: Decimal) -> list[dict[str, Any]]:
    """Нақшаи тақсими ХУДКОР — ``oldest_due_first`` (§42).

    Функсияи СОФ: базаро тағйир намедиҳад, то тест ва пешнамоиши UI ҳамон
    мантиқро бе навиштан истифода баранд.
    """
    remaining = to_money(amount)
    rows: list[dict[str, Any]] = []
    for item in _open_items(plan):
        if remaining <= _ZERO:
            break
        take = min(remaining, item.outstanding_amount)
        if take <= _ZERO:
            continue
        rows.append({"item": item, "amount": to_money(take)})
        remaining = to_money(remaining - take)
    return rows


def set_allocations(
    *,
    payment: CustomerPayment,
    rows: list[dict[str, Any]],
    expected_version: int,
    actor=None,
    request: Any = None,
) -> CustomerPayment:
    """Тақсимотро пурра иваз мекунад — ТАНҲО дар ҳолати ``pending``."""
    with transaction.atomic():
        locked = lock_and_check(
            CustomerPayment,
            pk=payment.pk,
            company=payment.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        if locked.status != CustomerPaymentStatus.PENDING:
            raise err.Conflict(
                "Тақсимот танҳо то тасдиқ тағйир меёбад — ислоҳ сторно + пардохти нав аст.",
                details={"payment_id": str(locked.pk), "status": locked.status},
            )
        _write_allocations(payment=locked, rows=rows, actor=actor)
        ensure_allocations_balanced(locked)
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=["updated_by", "row_version", "updated_at"])

    audit.record(
        f"{ENTITY_TYPE}.allocated",
        company=locked.company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=locked.pk,
        entity_label=str(locked),
        new_values={"count": len(rows)},
        severity="notice",
        request=request,
    )
    return locked


def _write_allocations(*, payment: CustomerPayment, rows: list[dict[str, Any]], actor=None) -> None:
    """Сатрҳои тақсимотро аз нав менависад (дар дохили транзаксия ва қулф)."""
    CustomerPaymentAllocation.objects.for_company_id(payment.company_id).filter(
        payment=payment
    ).delete()
    if not rows:
        return

    item_ids = [row["item"].pk for row in rows]
    if len(set(map(str, item_ids))) != len(item_ids):
        raise err.CustomerPaymentInvalid(
            "Як қист дар тақсимот ду бор омадааст.",
            details={"reason": "duplicate_item"},
        )
    locked_items = lock_items(payment.company, item_ids)

    payload = []
    for row in rows:
        item = locked_items[str(row["item"].pk)]
        amount = to_money(row["amount"])
        if amount <= _ZERO:
            raise err.CustomerPaymentInvalid(
                "Маблағи тақсимот мусбат бошад.",
                details={"item_id": str(item.pk), "amount": str(amount)},
            )
        if item.status == InstallmentItemStatus.CANCELLED:
            raise err.CustomerPaymentInvalid(
                "Ба қисти бекоршуда пардохт тақсим намешавад.",
                details={"item_id": str(item.pk)},
            )
        payload.append(
            CustomerPaymentAllocation(
                company=payment.company,
                payment=payment,
                item=item,
                amount=amount,
                created_by=actor,
                updated_by=actor,
            )
        )
    CustomerPaymentAllocation.objects.bulk_create(payload)


# =============================================================================
# Сабти пардохт
# =============================================================================
def record_payment(
    *,
    company,
    customer: CustomerProfile,
    amount: Decimal | str | int,
    payment_date: dt.date | None = None,
    method: str = CustomerPayment.Method.BANK_TRANSFER,
    currency: str = "TJS",
    reference: str = "",
    property: CustomerProperty | None = None,
    contract: CustomerContract | None = None,
    plan: InstallmentPlan | None = None,
    allocations: list[dict[str, Any]] | None = None,
    auto_allocate: bool = False,
    notes: str = "",
    actor=None,
    request: Any = None,
) -> CustomerPayment:
    """Пардохти нав дар ҳолати ``pending`` (тавозунро ҳанӯз ТАҒЙИР НАМЕДИҲАД).

    ``reference``-и такрорӣ хатои 409-и фаҳмо медиҳад, на ``IntegrityError``:
    маҳз ҳамин идемпотентии ТАБИИИ воридоти выписка аст.

    *** ЧАРО ``payment_date``-и ПЕШФАРЗ МАҲЗ ИН ҶО ҲАЛ МЕШАВАД ***

    Пештар serializer онро бо ``dt.date.today()`` пур мекард. Ин ду хато
    дошт. Якум — ``date.today()`` ҳатто ``settings.TIME_ZONE``-и Django-ро
    НАМЕБИНАД ва соати системаи контейнерро мегирад. Дуюм — ва муҳимтараш —
    «имрӯз»-и ҳар tenant аз ``Company.timezone`` меояд (§33,
    ``apps/common/company_time.py``), ва serializer ширкатро НАМЕДОНАД.
    Барои ширкати берун аз ``Asia/Dushanbe`` пардохт бо рӯзи НОДУРУСТ сабт
    мешуд — ва маҳз ҳамин сана қистро «мӯҳлатгузашта» ё «пардохтшуда»
    мекунад.
    """
    check_tenant(company, customer, label="customer_id")
    payment_date = payment_date or company_localdate(company)
    check_tenant(company, property, label="property_id")
    check_tenant(company, contract, label="contract_id")
    check_tenant(company, plan, label="plan_id")

    value = to_money(amount)
    if value <= _ZERO:
        raise err.CustomerPaymentInvalid(
            "Маблағи пардохт мусбат бошад.", details={"amount": str(value)}
        )
    if method not in CustomerPayment.Method.values:
        raise err.ValidationError(
            "Роҳи пардохт номаълум аст.",
            details={"method": method, "allowed": list(CustomerPayment.Method.values)},
        )
    for label, related in (("property", property), ("contract", contract), ("plan", plan)):
        if related is not None and related.customer_id != customer.pk:
            raise err.ValidationError(
                "Объекти вобаста ба ин муштарӣ тааллуқ надорад.",
                details={f"{label}_id": str(related.pk)},
            )

    rows = list(allocations or [])
    if auto_allocate:
        if plan is None:
            raise err.CustomerPaymentInvalid(
                "Барои тақсими худкор нақшаи қистҳо лозим аст.",
                details={"reason": "plan_required"},
            )
        if plan.status not in ALLOCATABLE_PLAN_STATUSES:
            raise err.CustomerPaymentInvalid(
                "Нақша дар ин ҳолат тақсимот қабул намекунад.",
                details={"plan_id": str(plan.pk), "status": plan.status},
            )
        rows = plan_auto_allocation(plan=plan, amount=value)

    try:
        with transaction.atomic():
            number = services_sequences.allocate_number(company, DocumentType.CUSTOMER_PAYMENT)
            payment = CustomerPayment.objects.create(
                company=company,
                customer=customer,
                property=property,
                contract=contract,
                plan=plan,
                payment_number=number,
                payment_date=payment_date,
                amount=value,
                currency=currency,
                method=method,
                reference=(reference or "").strip()[:128],
                status=CustomerPaymentStatus.PENDING,
                notes=notes or "",
                created_by=actor,
                updated_by=actor,
            )
            _write_allocations(payment=payment, rows=rows, actor=actor)
            ensure_allocations_balanced(payment)
    except IntegrityError as exc:
        raise err.Conflict(
            "Пардохт бо ҳамин рақами истинод аллакай сабт шудааст.",
            details={"reference": mask_reference(reference)},
        ) from exc

    audit.record(
        f"{ENTITY_TYPE}.recorded",
        company=company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=payment.pk,
        entity_label=str(payment),
        # МАБЛАҒ ва рақами истинод ба audit НАМЕРАВАНД (ниг. docstring).
        new_values={"method": method, "status": payment.status},
        severity="notice",
        request=request,
    )
    return payment


# =============================================================================
# Тасдиқ / рад / сторно
# =============================================================================
def confirm_payment(
    *,
    payment: CustomerPayment,
    expected_version: int,
    actor=None,
    request: Any = None,
) -> CustomerPayment:
    """``pending`` → ``confirmed`` ва аз нав ҳисоби ҳамаи тавозунҳо."""
    with transaction.atomic():
        locked = lock_and_check(
            CustomerPayment,
            pk=payment.pk,
            company=payment.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        if locked.status == CustomerPaymentStatus.CONFIRMED:
            raise err.Conflict(
                "Пардохт аллакай тасдиқ шудааст.",
                details={"payment_id": str(locked.pk), "status": locked.status},
            )
        if locked.status != CustomerPaymentStatus.PENDING:
            raise err.Conflict(
                "Танҳо пардохти интизорӣ тасдиқ мешавад.",
                details={"payment_id": str(locked.pk), "status": locked.status},
            )
        ensure_allocations_balanced(locked)

        locked.status = CustomerPaymentStatus.CONFIRMED
        locked.confirmed_by = actor
        locked.confirmed_at = timezone.now()
        locked.updated_by = actor
        locked.bump_version()
        locked.save(
            update_fields=[
                "status",
                "confirmed_by",
                "confirmed_at",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )
        recalc_payment_targets(locked, actor=actor)
        # Расид ФАВРАН дода мешавад: агар он танҳо бо дархости муштарӣ сохта
        # мешуд, худи МУШТАРӢ рақами ҳуҷҷатро сарф мекард ва реестри расидҳо
        # аз рафтори корбар вобаста мешуд. ``issue_receipt`` идемпотентӣ аст.
        issue_receipt(payment=locked, actor=actor, request=request)
        _announce_payment(locked, events.PAYMENT_CONFIRMED)

    audit.record(
        f"{ENTITY_TYPE}.confirmed",
        company=locked.company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=locked.pk,
        entity_label=str(locked),
        old_values={"status": CustomerPaymentStatus.PENDING},
        new_values={"status": locked.status},
        severity="notice",
        request=request,
    )
    return locked


def reject_payment(
    *,
    payment: CustomerPayment,
    reason: str,
    expected_version: int,
    actor=None,
    request: Any = None,
) -> CustomerPayment:
    """``pending`` → ``rejected``; сабаб ҲАТМӢ (ҳам дар сатҳи база)."""
    text = (reason or "").strip()
    if not text:
        raise err.ValidationError(
            "Барои рад кардани пардохт сабаб ҳатмист.",
            details=[{"field": "reason", "code": "required", "message": "Сабабро нависед."}],
        )
    with transaction.atomic():
        locked = lock_and_check(
            CustomerPayment,
            pk=payment.pk,
            company=payment.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        if locked.status != CustomerPaymentStatus.PENDING:
            raise err.Conflict(
                "Танҳо пардохти интизорӣ рад мешавад.",
                details={"payment_id": str(locked.pk), "status": locked.status},
            )
        locked.status = CustomerPaymentStatus.REJECTED
        locked.reject_reason = text[:500]
        locked.updated_by = actor
        locked.bump_version()
        locked.save(
            update_fields=["status", "reject_reason", "updated_by", "row_version", "updated_at"]
        )
        _announce_payment(locked, events.PAYMENT_REJECTED)

    audit.record(
        f"{ENTITY_TYPE}.rejected",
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


def reverse_payment(
    *,
    payment: CustomerPayment,
    reason: str,
    expected_version: int,
    actor=None,
    request: Any = None,
) -> CustomerPayment:
    """Сторнои пардохти ТАСДИҚШУДА — сатри ОИНАВӢ + аз нав ҳисоби тавозун.

    Сатри аслӣ НЕСТ намешавад ва маблағаш тағйир намеёбад: он ба ``reversed``
    мегузарад ва аз ``Sum``-и ``recalc_item_paid`` худ ба худ мебарояд.
    Сатри оинавӣ таърихро мебандад — «кай ва чаро баргардонида шуд».

    Маблағи МАНФӢ сохта НАМЕШАВАД (``ck_customer_payment_amount_gt0``): «пули
    манфӣ» дар ҳисоботи cash-flow ҳамеша ба ҷамъи нодуруст меовард — ҳолат
    манбаи ягонаи ҳақиқат аст, на аломати адад.
    """
    text = (reason or "").strip()
    if not text:
        raise err.ValidationError(
            "Барои сторно сабаб ҳатмист.",
            details=[{"field": "reason", "code": "required", "message": "Сабабро нависед."}],
        )
    with transaction.atomic():
        locked = lock_and_check(
            CustomerPayment,
            pk=payment.pk,
            company=payment.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        if locked.status == CustomerPaymentStatus.REVERSED:
            raise err.CustomerPaymentAlreadyReversed(details={"payment_id": str(locked.pk)})
        if locked.status != CustomerPaymentStatus.CONFIRMED:
            raise err.Conflict(
                "Танҳо пардохти тасдиқшуда сторно мешавад.",
                details={"payment_id": str(locked.pk), "status": locked.status},
            )

        number = services_sequences.allocate_number(locked.company, DocumentType.CUSTOMER_PAYMENT)
        mirror = CustomerPayment.objects.create(
            company=locked.company,
            customer_id=locked.customer_id,
            property_id=locked.property_id,
            contract_id=locked.contract_id,
            plan_id=locked.plan_id,
            payment_number=number,
            payment_date=company_localdate(locked.company),
            amount=locked.amount,
            currency=locked.currency,
            method=locked.method,
            # ``reference``-и ХОЛӢ: калиди ягона ба сатри аслӣ тааллуқ дорад.
            reference="",
            status=CustomerPaymentStatus.REVERSED,
            notes=f"[reversal of {locked.payment_number}] {text}"[:4000],
            created_by=actor,
            updated_by=actor,
        )

        locked.status = CustomerPaymentStatus.REVERSED
        locked.reversed_by = mirror
        locked.updated_by = actor
        locked.bump_version()
        locked.save(
            update_fields=["status", "reversed_by", "updated_by", "row_version", "updated_at"]
        )
        # Ҳоло сатри аслӣ дигар ``confirmed`` нест — тавозунҳо худ ба худ
        # ба ҳолати пеш аз пардохт бармегарданд.
        recalc_payment_targets(locked, actor=actor)

    audit.record(
        f"{ENTITY_TYPE}.reversed",
        company=locked.company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=locked.pk,
        entity_label=str(locked),
        old_values={"status": CustomerPaymentStatus.CONFIRMED},
        new_values={"status": locked.status, "mirror_id": str(mirror.pk)},
        reason=text,
        severity="warning",
        request=request,
    )
    return locked


def _announce_payment(payment: CustomerPayment, event: str) -> None:
    """Рӯйдод + огоҳинома. Payload МАБЛАҒ надорад — ниг. ``events.py``."""
    payload = {
        "payment_id": str(payment.pk),
        "customer_id": str(payment.customer_id),
        "status": payment.status,
        "date": payment.payment_date,
    }
    notifications.broadcast_after_commit(payment.company_id, event, payload)
    notifications.notify_customer(
        customer=payment.customer,
        event=event,
        data=payload,
        dedupe_key=f"{event}:{payment.pk}",
    )


# =============================================================================
# Расид
# =============================================================================
def issue_receipt(*, payment: CustomerPayment, actor=None, request: Any = None) -> CustomerReceipt:
    """Расиди ЯХКАРДА барои пардохти ТАСДИҚШУДА — идемпотентӣ."""
    if payment.status != CustomerPaymentStatus.CONFIRMED:
        raise err.CustomerPaymentInvalid(
            "Расид танҳо барои пардохти тасдиқшуда дода мешавад.",
            details={"payment_id": str(payment.pk), "status": payment.status},
        )
    existing = (
        CustomerReceipt.objects.for_company_id(payment.company_id).filter(payment=payment).first()
    )
    if existing is not None:
        return existing

    allocations = list(
        CustomerPaymentAllocation.objects.for_company_id(payment.company_id)
        .select_related("item", "item__plan")
        .filter(payment=payment)
        .order_by("item__due_date", "item__sequence")
    )
    snapshot = {
        "payment_number": payment.payment_number,
        "payment_date": payment.payment_date.isoformat(),
        "amount": str(to_money(payment.amount)),
        "currency": payment.currency,
        "method": payment.method,
        "customer_number": payment.customer.customer_number,
        "property": _property_label(payment.property),
        "allocations": [
            {
                "plan_number": row.item.plan.plan_number,
                "sequence": row.item.sequence,
                "due_date": row.item.due_date.isoformat(),
                "amount": str(to_money(row.amount)),
            }
            for row in allocations
        ],
    }

    try:
        with transaction.atomic():
            number = services_sequences.allocate_number(
                payment.company, DocumentType.CUSTOMER_RECEIPT
            )
            receipt = CustomerReceipt.objects.create(
                company=payment.company,
                payment=payment,
                receipt_number=number,
                issued_at=timezone.now(),
                issued_by=actor,
                snapshot=snapshot,
                created_by=actor,
                updated_by=actor,
            )
    except IntegrityError:
        # Ду дархости ҳамзамон: ғолиб сатрро сохт, мағлуб ҳамонро мегирад.
        receipt = (
            CustomerReceipt.objects.for_company_id(payment.company_id)
            .filter(payment=payment)
            .first()
        )
        if receipt is None:  # pragma: no cover — race бохт ва сатр нопадид шуд
            raise
        return receipt

    audit.record(
        f"{RECEIPT_ENTITY_TYPE}.issued",
        company=payment.company,
        actor=actor,
        entity_type=RECEIPT_ENTITY_TYPE,
        entity_id=receipt.pk,
        entity_label=str(receipt),
        new_values={"payment_id": str(payment.pk)},
        severity="notice",
        request=request,
    )
    return receipt


def _property_label(link: CustomerProperty | None) -> str:
    if link is None:
        return ""
    unit = getattr(link, "unit", None)
    project = getattr(link, "project", None)
    parts = [getattr(project, "name", "") or "", getattr(unit, "number", "") or ""]
    return " / ".join(part for part in parts if part)


def receipt_document(receipt: CustomerReceipt) -> dict[str, Any]:
    """Маълумоти расид барои ЧОП — аз ``snapshot``, на аз сатрҳои зинда.

    PDF-и воқеӣ сохта НАМЕШАВАД: дар лоиҳа ҳеҷ инфрасохтори PDF нест ва
    овардани яке аз он ҳатто барои як ҳуҷҷат вобастагии нави вазнин мешуд.
    Клиент ҳамин JSON-ро ба саҳифаи чоп табдил медиҳад.
    """
    data = dict(receipt.snapshot or {})
    data["receipt_number"] = receipt.receipt_number
    data["issued_at"] = receipt.issued_at.isoformat()
    # Ин ҳуҷҷат ФИСКАЛӢ НЕСТ — нишонаи ошкор, то ҳеҷ кас онро чунин нанамояд.
    data["is_fiscal"] = False
    return data


# =============================================================================
# Тавозун — МАНБАИ ҲАҚИҚАТ СЕРВЕР АСТ (§42)
# =============================================================================
def customer_balance(
    customer: CustomerProfile, *, property: CustomerProperty | None = None
) -> dict[str, Any]:
    """Тавозуни муштарӣ — frontend ҲЕҶ ЧИЗ ҳисоб намекунад.

    ``outstanding = max(ҷамъи ҷадвал − ҳамаи пардохтҳои тасдиқшуда, 0)``:
    пешпардохти ҳанӯз тақсимнашуда низ қарзро кам мекунад, вагарна муштарӣ
    пулро гузаронда, дар кабинети худ ҳамон рақами кӯҳнаро медид.

    ``overdue`` бошад ТАНҲО аз тақсимоти воқеӣ меояд: пешпардохти
    тақсимнашуда қистҳои гузаштаро ХУДКОР намепӯшонад — ин қарори корманд
    аст ва он бояд ошкор бошад.
    """
    company_id = customer.company_id
    today = company_localdate(customer.company)

    contracts = CustomerContract.objects.for_company_id(company_id).filter(
        customer=customer,
        status__in=[
            CustomerContract.Status.SIGNED,
            CustomerContract.Status.ACTIVE,
            CustomerContract.Status.COMPLETED,
        ],
    )
    plans = InstallmentPlan.objects.for_company_id(company_id).filter(
        customer=customer,
        status__in=[InstallmentPlanStatus.ACTIVE, InstallmentPlanStatus.COMPLETED],
    )
    payments = CustomerPayment.objects.for_company_id(company_id).filter(
        customer=customer, status=CustomerPaymentStatus.CONFIRMED
    )
    if property is not None:
        contracts = contracts.filter(property=property)
        plans = plans.filter(property=property)
        payments = payments.filter(property=property)

    plan_ids = list(plans.values_list("pk", flat=True))
    items = list(
        InstallmentScheduleItem.objects.for_company_id(company_id)
        .filter(plan_id__in=plan_ids, status__in=sorted(ACTIVE_SCHEDULE_STATUSES))
        .order_by("due_date", "sequence")
    )

    scheduled = to_money(sum((to_money(row.amount or _ZERO) for row in items), _ZERO))
    paid = to_money(payments.aggregate(total=Sum("amount"))["total"] or _ZERO)
    overdue = to_money(
        sum((row.outstanding_amount for row in items if row.due_date < today), _ZERO)
    )
    open_items = [row for row in items if row.outstanding_amount > _ZERO]
    next_item = open_items[0] if open_items else None
    # Асъор аз нақшаи аввал меояд; агар нақша набошад — асъори пешфарзи
    # лоиҳа. Ҳеҷ гоҳ ``None`` барнамегардад: клиент маблағро бе асъор
    # намоиш дода наметавонад.
    first_plan = plans.first()
    currency = first_plan.currency if first_plan is not None else "TJS"

    return {
        "currency": currency,
        "contract_value": to_money(
            contracts.aggregate(total=Sum("contract_value"))["total"] or _ZERO
        ),
        "down_payment": to_money(plans.aggregate(total=Sum("down_payment"))["total"] or _ZERO),
        "paid": paid,
        "outstanding": to_money(max(scheduled - paid, _ZERO)),
        "overdue": overdue,
        "next_due_date": next_item.due_date if next_item else None,
        "next_due_amount": next_item.outstanding_amount if next_item else None,
    }


# =============================================================================
# Ҷамъбасти қарзи ШИРКАТ (Phase 10 — талаби Маркази назорати роҳбарият)
# =============================================================================
def company_receivables_summary(company, *, project_ids=None) -> dict[str, Any]:
    """Қарзи муштариён дар сатҳи ШИРКАТ — як сатр ва тақсим аз рӯи лоиҳа.

    *** ЧАРО ИН ФУНКСИЯ ДАР ``portal`` АСТ, НА ДАР ``executive`` ***

    ``customer_balance`` тавозуни ЯК муштариро медиҳад; ҷамъбасти сатҳи
    ширкат дар система вуҷуд надошт. Он метавонист дар Маркази назорат
    навишта шавад, вале он гоҳ ду таърифи «қарз» пайдо мешуд ва рӯзе
    кабинети муштарӣ ва мизи кории роҳбар ду рақами гуногун нишон медоданд.
    Таъриф ЯК ҷо мемонад — ҳамин ҷо, дар паҳлӯи ``customer_balance``.

    *** ҲАМОН ТАЪРИФҲО ***

    * ба «пардохт» ТАНҲО ``confirmed`` дохил мешавад
      (``CustomerPaymentStatus.CONFIRMED`` — ҳамон қоидаи №1-и модул);
    * ба «ҷадвал» танҳо қистҳои ``ACTIVE_SCHEDULE_STATUSES`` (бекоршуда не);
    * «мӯҳлатгузашта» аз ``due_date < today`` меояд ва бо
      ``amount − paid_amount`` ҳисоб мешавад — ҳамон ``outstanding_amount``,
      вале дар SQL (``customer_balance`` онро дар Python мекунад, зеро он ҷо
      сухан аз даҳҳо сатр меравад, ин ҷо аз даҳҳо ҳазор).

    *** ЧАРО ``outstanding`` ИН ҶО АЗ ``customer_balance`` ФАРҚ МЕКУНАД ***

    ``customer_balance`` ``max(ҷадвал − ҳамаи пардохтҳо, 0)``-ро БАРОИ ЯК
    МУШТАРӢ мегирад — маҳз ҳамон ҷо буриш дуруст аст. Дар сатҳи ширкат
    ҳамон формула зиёдпардохти як муштариро аз қарзи дигаре тарҳ мекард ва
    қарзи умумиро СУСТ нишон медод. Бинобар ин ин ҷо ``outstanding`` ҷамъи
    ``amount − paid_amount``-и қистҳои КУШОДА аст: он ҳеҷ гоҳ манфӣ
    намешавад ва зиёдпардохт алоҳида дар ``unallocated_payments`` дида
    мешавад.

    ``project_ids``: ``None`` = тамоми ширкат; ``()`` = ҳеҷ лоиҳа (ва
    ҳамаи рақамҳо сифр). Ин ҳамон қарордоди ``accessible_project_ids`` аст
    ва ``if not project_ids`` ин ҷо ҚАСДАН навишта нашудааст.

    Роҳи лоиҳа: ``InstallmentScheduleItem → plan → property → project``.
    ``CustomerProperty.project`` майдони ҳатмист (денормализатсия аз
    ``unit.project``), бинобар ин ҳар қист ҳамеша ба як лоиҳа мерасад.

    БУҶЕТИ ПУРСИШ: 3 (қистҳо аз рӯи лоиҳа, пардохтҳо аз рӯи лоиҳа,
    муштариёни фаъол) — аз шумораи лоиҳа ва муштарӣ вобаста НЕСТ.
    """
    from django.db.models import Case, Count, DecimalField, F, Q, Value, When
    from django.db.models.functions import Coalesce

    company_id = getattr(company, "pk", company)
    today = timezone.localdate()

    item_scope = Q(status__in=sorted(ACTIVE_SCHEDULE_STATUSES))
    payment_scope = Q(status=CustomerPaymentStatus.CONFIRMED)
    if project_ids is not None:
        ids = list(project_ids)
        item_scope &= Q(plan__property__project_id__in=ids)
        # Пардохт метавонад на ``property`` ва на ``plan`` надошта бошад
        # (пешпардохти умумӣ) — чунин сатр ба ҳеҷ лоиҳа тааллуқ надорад ва
        # ҳангоми буриши scope БЕРУН мемонад. Ин қасдан аст: нисбат додани
        # он ба лоиҳаи тасодуфӣ рақами бардурӯғ месохт.
        payment_scope &= Q(property__project_id__in=ids) | Q(
            plan__property__project_id__in=ids, property__isnull=True
        )

    outstanding_expr = ExpressionWrapper(
        F("amount") - F("paid_amount"), output_field=DecimalField(max_digits=18, decimal_places=2)
    )
    overdue_expr = Case(
        When(due_date__lt=today, then=outstanding_expr),
        default=Value(_ZERO),
        output_field=DecimalField(max_digits=18, decimal_places=2),
    )

    item_rows = list(  # пурсиши №1
        InstallmentScheduleItem.objects.for_company_id(company_id)
        .filter(item_scope)
        .values(project=F("plan__property__project_id"))
        .annotate(
            scheduled=Coalesce(Sum("amount"), Value(_ZERO)),
            allocated=Coalesce(Sum("paid_amount"), Value(_ZERO)),
            outstanding=Coalesce(Sum(outstanding_expr), Value(_ZERO)),
            overdue=Coalesce(Sum(overdue_expr), Value(_ZERO)),
            overdue_items=Count(
                "pk", filter=Q(due_date__lt=today) & Q(status__in=OPEN_ITEM_STATUSES)
            ),
            open_items=Count("pk", filter=Q(status__in=OPEN_ITEM_STATUSES)),
        )
        .order_by()
    )

    payment_rows = list(  # пурсиши №2
        CustomerPayment.objects.for_company_id(company_id)
        .filter(payment_scope)
        .values(project=Coalesce(F("property__project_id"), F("plan__property__project_id")))
        .annotate(paid=Coalesce(Sum("amount"), Value(_ZERO)), payments=Count("pk"))
        .order_by()
    )

    by_project: dict[str, dict[str, Any]] = {}

    def _bucket(project_id) -> dict[str, Any]:
        key = str(project_id) if project_id is not None else ""
        return by_project.setdefault(
            key,
            {
                "scheduled": _ZERO,
                "allocated": _ZERO,
                "outstanding": _ZERO,
                "overdue": _ZERO,
                "overdue_items": 0,
                "open_items": 0,
                "paid": _ZERO,
                "payments": 0,
            },
        )

    for row in item_rows:
        bucket = _bucket(row["project"])
        bucket["scheduled"] = to_money(row["scheduled"] or _ZERO)
        bucket["allocated"] = to_money(row["allocated"] or _ZERO)
        bucket["outstanding"] = to_money(row["outstanding"] or _ZERO)
        bucket["overdue"] = to_money(row["overdue"] or _ZERO)
        bucket["overdue_items"] = row["overdue_items"]
        bucket["open_items"] = row["open_items"]
    for row in payment_rows:
        bucket = _bucket(row["project"])
        bucket["paid"] = to_money(row["paid"] or _ZERO)
        bucket["payments"] = row["payments"]

    def _sum(key: str):
        return to_money(sum((bucket[key] for bucket in by_project.values()), _ZERO))

    def _count(key: str) -> int:
        return sum(bucket[key] for bucket in by_project.values())

    scheduled = _sum("scheduled")
    paid = _sum("paid")
    allocated = _sum("allocated")

    customer_scope = Q(status__in=sorted(ACTIVE_PROPERTY_STATUSES))
    if project_ids is not None:
        customer_scope &= Q(project_id__in=list(project_ids))
    customers = (  # пурсиши №3
        CustomerProperty.objects.for_company_id(company_id)
        .filter(customer_scope)
        .values("customer_id")
        .distinct()
        .count()
    )

    return {
        "scheduled": scheduled,
        "paid": paid,
        "allocated": allocated,
        # Пешпардохти ҳанӯз ба ягон қист тақсимнашуда. Он ҳеҷ гоҳ манфӣ
        # намешавад: ``paid < allocated`` танҳо дар ҳолати маълумоти вайрон
        # мумкин аст ва он ҷо ҳам сифр беҳтар аз рақами манфист.
        "unallocated_payments": to_money(max(paid - allocated, _ZERO)),
        "outstanding": _sum("outstanding"),
        "overdue": _sum("overdue"),
        "overdue_items": _count("overdue_items"),
        "open_items": _count("open_items"),
        "payments": _count("payments"),
        "customers": customers,
        "collection_rate": (
            to_money(allocated / scheduled * Decimal("100")) if scheduled > _ZERO else _ZERO
        ),
        "by_project": by_project,
    }


# =============================================================================
# Далели пардохт
# =============================================================================
def submit_proof(
    *,
    company,
    customer: CustomerProfile,
    file,
    amount_claimed: Decimal | str | int,
    paid_at_claimed: dt.date,
    property: CustomerProperty | None = None,
    payment: CustomerPayment | None = None,
    actor=None,
    request: Any = None,
) -> PaymentProof:
    """Далели пардохтро сабт мекунад (муштарӣ бор мекунад).

    Ин амал ба тавозун ҲЕҶ таъсир НАДОРАД — маҳз аз ин рӯ он ягона амали
    навиштани муштарӣ дар ин домен аст.
    """
    check_tenant(company, customer, label="customer_id")
    check_tenant(company, file, label="file_id")
    check_tenant(company, property, label="property_id")
    check_tenant(company, payment, label="payment_id")

    value = to_money(amount_claimed)
    if value <= _ZERO:
        raise err.PaymentProofInvalid(
            "Маблағи эъломшуда мусбат бошад.", details={"amount_claimed": str(value)}
        )
    if paid_at_claimed > company_localdate(company):
        raise err.PaymentProofInvalid(
            "Санаи пардохт аз имрӯз дертар шуда наметавонад.",
            details={"paid_at_claimed": paid_at_claimed.isoformat()},
        )
    if property is not None and property.customer_id != customer.pk:
        raise err.CustomerPropertyNotFound()
    if payment is not None and payment.customer_id != customer.pk:
        raise err.CustomerPaymentNotFound()

    proof = PaymentProof.objects.create(
        company=company,
        customer=customer,
        payment=payment,
        property=property,
        file=file,
        amount_claimed=value,
        paid_at_claimed=paid_at_claimed,
        status=PaymentProofStatus.SUBMITTED,
        created_by=actor,
        updated_by=actor,
    )
    audit.record(
        f"{PROOF_ENTITY_TYPE}.submitted",
        company=company,
        actor=actor,
        entity_type=PROOF_ENTITY_TYPE,
        entity_id=proof.pk,
        entity_label=str(proof),
        new_values={"status": proof.status},
        severity="notice",
        request=request,
    )
    return proof


def review_proof(
    *,
    proof: PaymentProof,
    decision: str,
    expected_version: int,
    note: str = "",
    create_payment: bool = False,
    payment: CustomerPayment | None = None,
    actor=None,
    request: Any = None,
) -> PaymentProof:
    """Корманд далелро дида мебарояд.

    *** ТАСДИҚИ МОЛИЯВИИ ХУДКОР НЕСТ ***

    ``accepted`` ҳадди аксар пардохти ``pending`` месозад ё далелро ба
    пардохти мавҷуда мебандад. Худи тасдиқи молиявӣ амали ҶУДОГОНА бо
    иҷозати ҶУДОГОНАи ``customers.confirm_payments`` мемонад.
    """
    allowed = {
        PaymentProofStatus.UNDER_REVIEW,
        PaymentProofStatus.ACCEPTED,
        PaymentProofStatus.REJECTED,
    }
    if decision not in allowed:
        raise err.ValidationError(
            "Қарори баррасӣ номаълум аст.",
            details={"decision": decision, "allowed": sorted(allowed)},
        )
    text = (note or "").strip()
    if decision == PaymentProofStatus.REJECTED and not text:
        raise err.ValidationError(
            "Барои рад кардани далел сабаб ҳатмист.",
            details=[{"field": "review_note", "code": "required", "message": "Сабабро нависед."}],
        )
    if create_payment and payment is not None:
        raise err.ValidationError(
            "Ё пардохти нав созед, ё далелро ба пардохти мавҷуда бандед.",
            details={"fields": ["create_payment", "payment"]},
        )

    with transaction.atomic():
        locked = lock_and_check(
            PaymentProof,
            pk=proof.pk,
            company=proof.company,
            expected_version=expected_version,
            entity_type=PROOF_ENTITY_TYPE,
        )
        if locked.status in {PaymentProofStatus.ACCEPTED, PaymentProofStatus.REJECTED}:
            raise err.Conflict(
                "Далел аллакай баррасӣ шудааст.",
                details={"proof_id": str(locked.pk), "status": locked.status},
            )
        if payment is not None:
            check_tenant(locked.company, payment, label="payment_id")
            if payment.customer_id != locked.customer_id:
                raise err.CustomerPaymentNotFound()

        created = None
        if decision == PaymentProofStatus.ACCEPTED and create_payment:
            created = record_payment(
                company=locked.company,
                customer=locked.customer,
                amount=locked.amount_claimed,
                payment_date=locked.paid_at_claimed,
                property=locked.property,
                notes=f"[from proof {locked.pk}]",
                actor=actor,
                request=request,
            )

        updates = ["status", "review_note", "reviewed_by", "reviewed_at"]
        locked.status = decision
        locked.review_note = text[:500]
        locked.reviewed_by = actor
        locked.reviewed_at = timezone.now()
        if created is not None:
            locked.created_payment = created
            locked.payment = created
            updates.extend(["created_payment", "payment"])
        elif payment is not None:
            locked.payment = payment
            updates.append("payment")
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=[*updates, "updated_by", "row_version", "updated_at"])

    audit.record(
        f"{PROOF_ENTITY_TYPE}.reviewed",
        company=locked.company,
        actor=actor,
        entity_type=PROOF_ENTITY_TYPE,
        entity_id=locked.pk,
        entity_label=str(locked),
        new_values={"status": locked.status},
        reason=text,
        severity="notice",
        request=request,
    )
    return locked


__all__ = [
    "ALLOCATABLE_PLAN_STATUSES",
    "AUTO_ALLOCATION_STRATEGY",
    "ENTITY_TYPE",
    "PROOF_ENTITY_TYPE",
    "RECEIPT_ENTITY_TYPE",
    "allocation_total",
    "company_receivables_summary",
    "confirm_payment",
    "customer_balance",
    "ensure_allocations_balanced",
    "issue_receipt",
    "lock_items",
    "mask_reference",
    "plan_auto_allocation",
    "recalc_item_paid",
    "recalc_payment_targets",
    "receipt_document",
    "record_payment",
    "reject_payment",
    "reverse_payment",
    "review_proof",
    "set_allocations",
    "submit_proof",
]
