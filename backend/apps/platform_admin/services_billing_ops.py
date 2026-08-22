"""Мутатсияи биллинг АЗ ПАНЕЛИ ПЛАТФОРМА (Phase 17.2).

*** МУШКИЛЕ, КИ ИН МОДУЛ МЕБАНДАД ***

Ягона модели пардохти ВОҚЕИИ система пардохти ДАСТӢ аст (боҷи бонкӣ,
``BillingPayment.Provider.MANUAL``). Вале то ин мавҷ оператор ҳеҷ роҳи сабти
он надошт: ҳамаи чор сарҳади ``/platform/…`` танҳо ХОНИШ буданд. Яъне пул
ба ҳисоб меомад ва ҳисобномаи муштарӣ то абад ``open`` мемонд — то он даме
ки касе дар shell ``record_payment``-ро дастӣ мезад. Ин сӯрохии амалии №1
буд.

*** ЧАРО ИН ҶО ҲЕҶ МАНТИҚИ МОЛИЯВӢ НЕСТ ***

Панҷ инварианти молиявӣ (рақамгузории ҳисобнома, замми ``amount_paid``,
``draft → open → paid``, ҳимояи такрори пардохт дар сатҳи база, огоҳинома ва
мактуб) дар ``apps/subscriptions/services_billing.py`` мебошанд ва он ҷо
мемонанд. Ин модул ТАНҲО:

1. объектро cross-tenant меёбад (``all_objects``, зеро панел ҳатман аз болои
   ҳамаи ширкатҳо кор мекунад);
2. сервиси мавҷударо бо ҳамон имзо даъват мекунад;
3. сатри аудити ПЛАТФОРМА илова мекунад.

Ҳар сатри ҳисоб, ки ин ҷо навишта мешуд, нусхаи дуюми ҳақиқат мебуд.

*** ЧАРО ДУ САТРИ АУДИТ ***

``services_billing`` худаш сатри аудит бо ``source="billing"`` менависад ва
он ба ҷадвали ШИРКАТ тааллуқ дорад — ҳисоботи муштарӣ мебинад, ки чӣ шуд.
Сатри ин ҷо ``source="platform"`` дорад ва ба саволи ДИГАР ҷавоб медиҳад:
кадом корманди платформа ин амалро кард. Якеро ба дигаре иваз кардан
мумкин нест — аввалӣ бе актёри платформа буд, дуюмӣ бе контексти домен.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from django.db import transaction

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.subscriptions import services_billing as sbilling
from apps.subscriptions import services_subscription as ssub
from apps.subscriptions.models import Subscription
from apps.subscriptions.models_billing import BillingInvoice, BillingPayment, PaymentStatus

from .services_platform import AUDIT_SOURCE_PLATFORM

__all__ = [
    "cancel_subscription",
    "change_subscription_plan",
    "confirm_payment",
    "create_invoice",
    "get_invoice_or_404",
    "get_payment_or_404",
    "get_subscription_or_404",
    "issue_invoice",
    "reactivate_subscription",
    "record_manual_payment",
    "refund_payment",
    "reject_payment",
    "void_invoice",
]


# =============================================================================
# Ҷустуҷӯи cross-tenant
# =============================================================================
def get_invoice_or_404(invoice_id) -> BillingInvoice:
    """Ҳисобнома аз ``all_objects`` — ҳамон мантиқи ``get_company_or_404``.

    ``select_related("company")`` ҳатмист: ҳар даъваткунанда пас аз ин
    ``invoice.company``-ро ба ``record_payment``/``audit`` медиҳад.
    """
    try:
        invoice = BillingInvoice.all_objects.select_related("company").filter(pk=invoice_id).first()
    except (ValueError, TypeError):
        invoice = None
    if invoice is None:
        raise err.BillingInvoiceNotFound(details={"invoice": str(invoice_id)})
    return invoice


def get_payment_or_404(payment_id) -> BillingPayment:
    """Пардохт аз ``all_objects`` — ҳамон мантиқи ``get_invoice_or_404``.

    ``select_related("company", "invoice")`` ҳатмист: ҳар даъваткунанда пас
    аз ин ҳам ``payment.company``-ро ба аудит медиҳад ва ҳам сатри ҷавобро аз
    ``payment.invoice`` месозад.

    【ЧАРО ``err.NotFound``, НА ХАТОИ ДОМЕНИИ ``Billing…``】``BillingInvoiceNotFound``
    коди устувори худро дорад, зеро он ба сарҳади МУШТАРӢ низ мебарояд
    (``/billing/invoices/…``) ва фронти муштарӣ ба он такя мекунад. Пардохт бо
    ID ТАНҲО аз панели платформа гирифта мешавад ва ҳамон роҳест, ки
    ``get_company_or_404``, ``views_support`` ва ``views_operations`` аллакай
    бо ``err.NotFound`` мебанданд. Коди нави устувор дар реестр ҳеҷ
    даъваткунандаи дуюм намеёфт — яъне сатҳи API-и оммавӣ бе сабаб калон мешуд.
    """
    try:
        payment = (
            BillingPayment.all_objects.select_related("company", "invoice")
            .filter(pk=payment_id)
            .first()
        )
    except (ValueError, TypeError):
        payment = None
    if payment is None:
        raise err.NotFound("Пардохт ёфт нашуд.", details={"payment": str(payment_id)})
    return payment


def get_subscription_or_404(subscription_id) -> Subscription:
    try:
        subscription = (
            Subscription.all_objects.select_related("company", "plan")
            .filter(pk=subscription_id)
            .first()
        )
    except (ValueError, TypeError):
        subscription = None
    if subscription is None:
        raise err.SubscriptionNotFound(details={"subscription": str(subscription_id)})
    return subscription


def _platform_audit(
    action: str,
    *,
    company,
    actor,
    entity_type: str,
    entity_id,
    entity_label: str,
    new_values: dict[str, Any] | None = None,
    reason: str = "",
    severity: str = "notice",
    request=None,
) -> None:
    audit.record(
        action,
        company=company,
        actor=actor,
        entity_type=entity_type,
        entity_id=entity_id,
        entity_label=entity_label,
        new_values=new_values,
        reason=reason,
        severity=severity,
        source=AUDIT_SOURCE_PLATFORM,
        request=request,
    )


# =============================================================================
# 1. Пардохти ДАСТӢ
# =============================================================================
@transaction.atomic
def record_manual_payment(
    company,
    *,
    actor,
    amount: Decimal | str,
    currency: str = "TJS",
    invoice: BillingInvoice | None = None,
    external_id: str = "",
    reference: str = "",
    status: str = PaymentStatus.SUCCEEDED,
    failure_reason: str = "",
    request=None,
) -> BillingPayment:
    """Боҷи бонкии ВОҚЕИро сабт мекунад ва ҳисобномаро аз нав мешуморад.

    ``external_id`` — рақами амалиёти бонкӣ, агар оператор онро донад.
    Гузоштани он ТАВСИЯ мешавад: ``(provider, external_id)`` дар база ЯГОНА
    аст, яъне ду бор фиристодани ҳамон варақаи бонкӣ 409
    ``billing_payment_already_processed`` мегирад, на пардохти дукарата.
    Агар холӣ монад, ``record_payment`` худаш UUID месозад ва он гоҳ ҳимоя
    танҳо аз ``Idempotency-Key``-и HTTP боқӣ мемонад.

    ``invoice`` метавонад холӣ бошад: пешпардохт бе ҳисобнома ҳолати воқеист
    ва ``record_payment`` онро дастгирӣ мекунад.
    """
    if invoice is not None and invoice.company_id != company.pk:
        # Ҳеҷ гоҳ 403: мавҷудияти ҳуҷҷати ширкати бегона тасдиқ намешавад —
        # ҳамон қоидаи ``record_payment``.
        raise err.BillingInvoiceNotFound(details={"invoice": str(invoice.pk)})

    payment = sbilling.record_payment(
        company,
        invoice=invoice,
        provider=BillingPayment.Provider.MANUAL,
        external_id=external_id,
        amount=amount,
        currency=currency,
        status=status,
        reference=reference,
        failure_reason=failure_reason,
        actor=actor,
        request=request,
    )
    _platform_audit(
        "platform.payment_recorded",
        company=company,
        actor=actor,
        entity_type="billing_payment",
        entity_id=payment.pk,
        entity_label=payment.external_id,
        new_values={
            "amount": str(payment.amount),
            "currency": payment.currency,
            "status": payment.status,
            "invoice": invoice.number if invoice else "",
        },
        reason=reference,
        request=request,
    )
    return payment


# =============================================================================
# 1b. Эъломияи муштарӣ → қарори ОПЕРАТОР (P0-2)
# =============================================================================
#
# *** МУШКИЛЕ, КИ ИН СЕ ФУНКСИЯ МЕБАНДАНД ***
#
# ``services_billing`` аллакай ``confirm_payment``/``reject_payment``/
# ``refund_payment``-и пурраро дошт ва ҳатто docstring-и он ошкоро менавишт,
# ки сарҳади онҳо «ба ``apps/platform_admin`` тааллуқ дорад». Он ҷо сохта
# нашуд. Натиҷа: ``POST /platform/payments/{id}/confirm/`` → 404, ва ягона
# роҳи кории оператор ``manage.py billing_payment`` мемонд.
#
# Дар якҷоягӣ бо занҷири dunning ин маънои воқеӣ дошт: муштарӣ боҷи бонкиро
# мефиристод, эъломия дар ``pending`` мемонд, ва ``process_past_due`` ӯро ба
# ``past_due → grace_period → suspended`` мебурд — гарчанде пул расида буд.
#
# *** ЧАРО ИН ҶО БОЗ ҲАМ ҲЕҶ МАНТИҚ НЕСТ ***
#
# Ҳамон қоидаи модул: қулф, гузариши ҳолат, аз нав ҳисоб кардани ҳисобнома,
# мактуб ва огоҳинома — ҳама дар ``services_billing`` мемонанд. Ин ҷо танҳо
# сатри аудити ПЛАТФОРМА илова мешавад, ки ба саволи «кадом корманди
# платформа ин пулро тасдиқ кард» ҷавоб медиҳад.
@transaction.atomic
def confirm_payment(payment: BillingPayment, *, actor, request=None) -> BillingPayment:
    """``pending`` → ``succeeded`` аз панел. Идемпотентӣ дар сервис аст."""
    result = sbilling.confirm_payment(payment, actor=actor, request=request)
    _platform_audit(
        "platform.payment_confirmed",
        company=result.company,
        actor=actor,
        entity_type="billing_payment",
        entity_id=result.pk,
        entity_label=result.external_id,
        new_values={
            "status": result.status,
            "amount": str(result.amount),
            "currency": result.currency,
            "invoice": getattr(result.invoice, "number", ""),
        },
        reason=result.reference,
        request=request,
    )
    return result


@transaction.atomic
def reject_payment(payment: BillingPayment, *, actor, reason: str, request=None) -> BillingPayment:
    """``pending`` → ``failed``: пул дар дафтари бонк ЁФТ НАШУД.

    Сабаб ҳатмист ва он ба ҳарду сатри аудит меравад — ҳамон қоидаи
    ``void_invoice``.
    """
    result = sbilling.reject_payment(payment, reason=reason, actor=actor, request=request)
    _platform_audit(
        "platform.payment_rejected",
        company=result.company,
        actor=actor,
        entity_type="billing_payment",
        entity_id=result.pk,
        entity_label=result.external_id,
        new_values={"status": result.status},
        reason=reason,
        severity="warning",
        request=request,
    )
    return result


@transaction.atomic
def refund_payment(payment: BillingPayment, *, actor, reason: str, request=None) -> BillingPayment:
    """Пардохти ``succeeded``-ро ПУРРА бармегардонад.

    ``sbilling.refund_payment`` пеш аз навиштани маҳаллӣ ба provider муроҷиат
    мекунад; нокомии он тамоми транзаксияро — сатри аудити ин ҷоро низ —
    бекор мекунад. Маҳз барои ҳамин ``@transaction.atomic`` ин ҷо ҳам ҳаст.
    """
    result = sbilling.refund_payment(payment, reason=reason, actor=actor, request=request)
    _platform_audit(
        "platform.payment_refunded",
        company=result.company,
        actor=actor,
        entity_type="billing_payment",
        entity_id=result.pk,
        entity_label=result.external_id,
        new_values={
            "status": result.status,
            "amount": str(result.amount),
            "currency": result.currency,
        },
        reason=reason,
        severity="warning",
        request=request,
    )
    return result


# =============================================================================
# 2. Ҳисобнома
# =============================================================================
@transaction.atomic
def create_invoice(
    company,
    *,
    actor,
    lines: list[dict[str, Any]],
    period_start,
    period_end,
    subscription: Subscription | None = None,
    plan_code: str = "",
    discount: Any = "0",
    tax: Any = "0",
    currency: str = "TJS",
    due_date=None,
    issue: bool = True,
    request=None,
) -> BillingInvoice:
    """Ҳисобномаи ДАСТӢ (хидмати иловагӣ, ислоҳ, шартномаи хусусӣ).

    ``issue=False`` ҳуҷҷати ``draft`` мемонад — оператор метавонад онро
    санҷад ва баъд бо ``issue_invoice`` барорад.
    """
    invoice = sbilling.create_invoice(
        company,
        subscription=subscription,
        plan_code=plan_code,
        period_start=period_start,
        period_end=period_end,
        lines=lines,
        discount=discount,
        tax=tax,
        currency=currency,
        due_date=due_date,
        issue=issue,
        actor=actor,
    )
    _platform_audit(
        "platform.invoice_created",
        company=company,
        actor=actor,
        entity_type="billing_invoice",
        entity_id=invoice.pk,
        entity_label=invoice.number,
        new_values={
            "total": str(invoice.total),
            "currency": invoice.currency,
            "status": invoice.status,
            "issued": bool(issue),
        },
        request=request,
    )
    return invoice


@transaction.atomic
def issue_invoice(invoice: BillingInvoice, *, actor, request=None) -> BillingInvoice:
    """``draft`` → ``open``. Идемпотентӣ аз худи сервис меояд.

    Сатри аудити платформа танҳо ҳангоми тағйири ВОҚЕӢ навишта мешавад:
    даъвати такрорӣ ҳеҷ чиз накард ва сабти он журнали операторро бо
    амалҳои холӣ пур мекард.
    """
    previous = invoice.status
    result = sbilling.issue_invoice(invoice, actor=actor, request=request)
    if result.status != previous:
        _platform_audit(
            "platform.invoice_issued",
            company=result.company,
            actor=actor,
            entity_type="billing_invoice",
            entity_id=result.pk,
            entity_label=result.number,
            new_values={"status": result.status, "total": str(result.total)},
            request=request,
        )
    return result


@transaction.atomic
def void_invoice(invoice: BillingInvoice, *, actor, reason: str, request=None) -> BillingInvoice:
    """Бекор кардан. Сабаб ҲАТМИСТ (санҷиш дар худи сервис)."""
    previous = invoice.status
    result = sbilling.void_invoice(invoice, reason=reason, actor=actor, request=request)
    if result.status != previous:
        _platform_audit(
            "platform.invoice_voided",
            company=result.company,
            actor=actor,
            entity_type="billing_invoice",
            entity_id=result.pk,
            entity_label=result.number,
            new_values={"status": result.status},
            reason=(reason or "").strip()[:255],
            severity="warning",
            request=request,
        )
    return result


# =============================================================================
# 3. Обуна
# =============================================================================
@transaction.atomic
def change_subscription_plan(
    subscription: Subscription,
    *,
    actor,
    plan_code: str,
    expected_version: int,
    force: bool = False,
    reason: str = "",
    request=None,
) -> Subscription:
    """Иваз кардани плани муштарӣ аз панели платформа.

    ``expected_version`` ҲАТМИСТ ва пешфарз надорад — ҳамон қарордоди
    ``services_subscription.change_plan``. Пешфарзи «версияи охирин» ин ҷо
    ҳимояи optimistic locking-ро хомӯш мекард: ду оператор метавонистанд
    ҳамзамон ду плани гуногун таъин кунанд ва дуюмӣ якумиро хомӯшона
    мепӯшонд. Мизоҷ версияро аз ``/platform/subscriptions/`` мегирад.

    ``force=True`` танҳо downgrade-и аз ҳад зиёдро мекушояд ва он қарори
    ошкори оператор аст (``DowngradeUsageExceeded`` рӯйхати
    ``over_limits``-ро бармегардонад).
    """
    new_plan = ssub.resolve_plan(plan_code)
    previous_code = subscription.plan_code
    result = ssub.change_plan(
        subscription,
        new_plan=new_plan,
        actor=actor,
        expected_version=expected_version,
        force=force,
        reason=reason,
        request=request,
    )
    _platform_audit(
        "platform.subscription_plan_changed",
        company=result.company,
        actor=actor,
        entity_type="subscription",
        entity_id=result.pk,
        entity_label=result.plan_code,
        new_values={
            "previous_plan_code": previous_code,
            "plan_code": result.plan_code,
            "status": result.status,
            "forced": bool(force),
        },
        reason=reason,
        severity="warning",
        request=request,
    )
    return result


@transaction.atomic
def cancel_subscription(
    subscription: Subscription,
    *,
    actor,
    at_period_end: bool = True,
    reason: str = "",
    request=None,
) -> Subscription:
    """Бекор кардани обуна.

    ``at_period_end=True`` (пешфарз) танҳо байрақ мегузорад ва хидмат то
    охири давра кор мекунад; ``False`` фавран ба ``cancelled`` мебарад.
    Пешфарз қасдан «мулоим» аст: хомӯш кардани фаврии муштарӣ бояд қарори
    ОШКОРи оператор бошад, на натиҷаи майдони фаромӯшшуда.

    ``cancel`` параметри ``request`` НАДОРАД — сатри аудити домен онро бе
    контексти HTTP менависад ва ин фарқ дар ин ҷо ошкоро сабт мешавад.
    """
    result = ssub.cancel(subscription, at_period_end=at_period_end, reason=reason, actor=actor)
    _platform_audit(
        "platform.subscription_cancelled",
        company=result.company,
        actor=actor,
        entity_type="subscription",
        entity_id=result.pk,
        entity_label=result.plan_code,
        new_values={
            "status": result.status,
            "at_period_end": bool(at_period_end),
            "cancel_at_period_end": bool(result.cancel_at_period_end),
        },
        reason=reason,
        severity="warning",
        request=request,
    )
    return result


@transaction.atomic
def reactivate_subscription(
    subscription: Subscription, *, actor, reason: str = "", request=None
) -> Subscription:
    """Баргардонидани обунаи бекоршуда ё бекоркунии «дар охири давра»."""
    result = ssub.reactivate(subscription, actor=actor, reason=reason)
    _platform_audit(
        "platform.subscription_reactivated",
        company=result.company,
        actor=actor,
        entity_type="subscription",
        entity_id=result.pk,
        entity_label=result.plan_code,
        new_values={
            "status": result.status,
            "cancel_at_period_end": bool(result.cancel_at_period_end),
        },
        reason=reason,
        request=request,
    )
    return result
