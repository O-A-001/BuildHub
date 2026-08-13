"""Сервиси биллинги ПЛАТФОРМА — ягона дари ҳисобнома ва пардохт (Phase 11.8–11.9).

*** ЧАРО ҲАМА ЧИЗ АЗ ИН ҶО МЕГУЗАРАД ***

Ҳисобнома ҳуҷҷати молиявист ва панҷ инварианти он ҳеҷ гоҳ набояд шикананд:

1. ``Σ(lines.amount) == subtotal``;
2. ``total == subtotal - discount + tax``;
3. ``amount_paid == Σ(payments[succeeded].amount)`` — ҲАМЕША аз нав ҳисоб;
4. ҳисобномаи ``paid`` ТАҒЙИРНОПАЗИР;
5. ``void`` бе сабаб намешавад.

Агар ҳар як аз ин панҷ дар қабати view ё дар task такрор мешуд, рӯзе яке аз
нусхаҳо аз қафо мемонд. Бинобар ин view ҳеҷ гоҳ ба ``BillingInvoice`` мустақим
наменависад — вай маҳз функсияҳои ҳамин модулро даъват мекунад.

*** ЧАРО ``amount_paid`` ҲЕҶ ГОҲ ``+=`` НЕСТ ***

``amount_paid = F("amount_paid") + amount`` табиӣ менамояд ва ХАТОСТ. Роҳи
асосии пардохт webhook аст, ва webhook ТАКРОР мешавад: provider retry
мекунад, шабака паёмро дукарата мерасонад, worker пас аз ack афтода паёмро
дубора мегирад. Ҳар такрор бо ``+=`` маблағро дубора зиёд мекард ва ҳисобномаи
«зиёд пардохтшуда» месохт, ки бе муқоисаи дастии дафтари бонк ошкор намешуд.

``recalculate_invoice_paid`` ба ҷои он ҲАМЕША ``Sum``-и пардохтҳои ``succeeded``
мегирад. Ин амали ИДЕМПОТЕНТ аст: чанд бор иҷро шавад, ҳамон натиҷа. Такрори
webhook бошад дар САТҲИ БАЗА баста мешавад (``uq_billing_payment_external``).

*** ЧАРО РАҚАМ ГЛОБАЛӢ АСТ ***

Ниг. docstring-и ``models_billing`` — ``allocate_number``-и ``procurement``
tenant-scoped аст ва ду ширкатро ба як рақам мебурд.

*** ЧАРО ``select_for_update`` ДАР ҲИСОБКУНАК ВА ДАР ҲИСОБНОМА ***

Ҳисобкунак — вагарна ду дархости ҳамзамон ҳамон рақамро мегирифтанд
(``uq``-и база онро ба 500 табдил медод). Ҳисобнома — вагарна ду webhook-и
ҳамзамон ҳарду ``Sum``-и КӮҲНА-ро мехонданд ва ҳолати ``paid`` гум мешуд.
"""

from __future__ import annotations

import datetime as dt
import logging
import uuid
from decimal import Decimal
from typing import Any

from django.db import IntegrityError, transaction
from django.db.models import Sum
from django.utils import timezone

from apps.common import exceptions as err
from apps.common.utils.money import SUPPORTED_CURRENCIES, to_money

from . import notifications as saas_notify
from . import services_email as emails
from .billing_providers import get_provider
from .models_billing import (
    BillingInvoice,
    BillingInvoiceLine,
    BillingPayment,
    BillingProfile,
    BillingSequence,
    BillingWebhookEvent,
    InvoiceStatus,
    PaymentStatus,
)

log = logging.getLogger("buildhub.subscriptions")

__all__ = [
    "NUMBER_WIDTH",
    "allocate_invoice_number",
    "create_invoice",
    "get_profile",
    "invoice_html",
    "issue_invoice",
    "mark_invoice_past_due",
    "process_webhook",
    "recalculate_invoice_paid",
    "record_payment",
    "require_profile",
    "upsert_profile",
    "void_invoice",
]

#: ``BINV-2026-000001``
NUMBER_WIDTH = 6
INVOICE_PREFIX = "BINV"

#: Мӯҳлати пешфарзи пардохт (рӯз) аз лаҳзаи баровардан.
DEFAULT_DUE_DAYS = 14

#: Калидҳое, ки ҲЕҶ ГОҲ ба журнали webhook намераванд.
_SECRET_KEYS = frozenset(
    {"signature", "secret", "token", "api_key", "apikey", "password", "authorization"}
)


# =============================================================================
# 1. Рақами ГЛОБАЛИИ ҳисобнома
# =============================================================================
def allocate_invoice_number(*, year: int | None = None) -> str:
    """Рақами навбатии ГЛОБАЛӢ (``BINV-2026-000001``).

    Ҳамон намунаи ``procurement.services_sequences``, вале БЕ ``company``:
    сатри ҳисобкунак ба ҳеҷ tenant тааллуқ надорад (ниг. ``models_billing``).

    Рақами бахшидашуда ҳеҷ гоҳ паст намешавад ва такрор намешавад — ҳатто
    агар транзаксияи даъваткунанда rollback шавад, сӯрохи рақамӣ мемонад.
    Сӯрох безарар аст, такрор — не.
    """
    target_year = int(year or timezone.now().year)
    with transaction.atomic():
        sequence = _locked_sequence(target_year)
        sequence.last_number += 1
        sequence.save(update_fields=["last_number", "updated_at"])
        return f"{sequence.prefix}-{sequence.year}-{sequence.last_number:0{NUMBER_WIDTH}d}"


def _locked_sequence(year: int) -> BillingSequence:
    """Сатри ҳисобкунакро меёбад ё месозад ва ҲАТМАН қулфшуда бармегардонад.

    ``order_by()``-и холӣ — ҳамон эҳтиёти Phase 5/6: ``Meta.ordering`` зери
    ``FOR UPDATE`` метавонад JOIN-и нолозим орад.
    """
    locked = (
        BillingSequence.objects.select_for_update()
        .order_by()
        .filter(prefix=INVOICE_PREFIX, year=year)
    )
    sequence = locked.first()
    if sequence is not None:
        return sequence

    # Ду транзаксияи ҳамзамон ҳарду ба ин ҷо мерасанд; яке месозад, дигаре
    # ба ``IntegrityError`` бархӯрда, сатри ғолибро бо қулф аз нав мехонад.
    # Savepoint-и дарунӣ ҳатмист — бе он хато тамоми транзаксияи беруниро
    # месӯзонад.
    try:
        with transaction.atomic():
            BillingSequence.objects.create(prefix=INVOICE_PREFIX, year=year)
    except IntegrityError:
        pass
    sequence = locked.first()
    if sequence is None:  # pragma: no cover — танҳо дар race-и аз даст рафта
        raise err.Conflict("Ҳисобкунаки рақам дастрас нест — дархостро такрор кунед.")
    return sequence


# =============================================================================
# 2. Профили ҳисобу китоб
# =============================================================================
def get_profile(company) -> BillingProfile | None:
    return BillingProfile.objects.for_company(company).first()


def require_profile(company) -> BillingProfile:
    """Профил ё ``BILLING_PROFILE_REQUIRED`` (422).

    Ҳисобномаи бе реквизит ҳуҷҷати нопурра аст — на почтае, ки ба он равад, на
    номи ҳуқуқие, ки дар он навишта шавад.
    """
    profile = get_profile(company)
    if profile is None:
        raise err.BillingProfileRequired(details={"field": "billing_profile"})
    return profile


@transaction.atomic
def upsert_profile(company, *, actor=None, request=None, **fields: Any) -> BillingProfile:
    """Профилро месозад ё нав мекунад (як сатр ба ҳар ширкат).

    ``currency`` бо ``SUPPORTED_CURRENCIES`` санҷида мешавад: валютаи
    ношинос дар ҳисобномаи баромада дигар ислоҳшаванда набуд.
    """
    from apps.audit import services as audit

    currency = (fields.get("currency") or "").upper().strip()
    if currency and currency not in SUPPORTED_CURRENCIES:
        raise err.ValidationError(
            "Валюта дастгирӣ намешавад.",
            details=[
                {"field": "currency", "code": "unsupported", "allowed": list(SUPPORTED_CURRENCIES)}
            ],
        )
    if currency:
        fields["currency"] = currency

    existing = get_profile(company)
    old_values = None if existing is None else _profile_snapshot(existing)
    if existing is None:
        profile = BillingProfile.objects.create(company=company, **fields)
    else:
        profile = existing
        for key, value in fields.items():
            setattr(profile, key, value)
        profile.save()

    audit.record(
        "saas.billing_profile_updated",
        company=company,
        actor=actor,
        entity_type="billing_profile",
        entity_id=profile.pk,
        entity_label=profile.legal_name or str(company),
        old_values=old_values,
        new_values=_profile_snapshot(profile),
        severity="notice",
        source="billing",
        request=request,
    )
    return profile


def _profile_snapshot(profile: BillingProfile) -> dict[str, Any]:
    return {
        "legal_name": profile.legal_name,
        "billing_email": profile.billing_email,
        "address": profile.address,
        "city": profile.city,
        "country": profile.country,
        "tax_id": profile.tax_id,
        "currency": profile.currency,
    }


# =============================================================================
# 3. Сохтани ҳисобнома
# =============================================================================
@transaction.atomic
def create_invoice(
    company,
    *,
    subscription=None,
    plan_code: str = "",
    period_start,
    period_end,
    lines: list[dict[str, Any]],
    discount: Any = "0",
    tax: Any = "0",
    currency: str = "TJS",
    due_date: dt.date | None = None,
    issue: bool = True,
    actor=None,
) -> BillingInvoice:
    """Ҳисобномаро бо сатрҳояш ва ҷамъбасти ДУРУСТ месозад.

    Ҳамаи ҳисоб дар ``Decimal`` меравад ва ҳар қимат аз ``to_money`` мегузарад
    — ``float`` дар ин модул умуман зоҳир намешавад.

    ``issue=True`` ҳисобномаро фавран ба ҳолати ``open`` мебарорад ва
    огоҳинома/мактуб мефиристад. ``issue=False`` ``draft`` мемонад — он барои
    сохтани ҳуҷҷати пешакӣ аз панели платформа лозим аст.

    Такрори ДАВРӢ дар САТҲИ БАЗА баста мешавад
    (``uq_billing_invoice_period``): task-и ду бор иҷрошуда ``IntegrityError``
    мегирад ва даъваткунанда онро ҳамчун «аллакай ҳаст» мехонад
    (``generate_recurring_invoices``).
    """
    normalized_currency = (currency or "TJS").upper()
    if normalized_currency not in SUPPORTED_CURRENCIES:
        raise err.ValidationError(
            "Валюта дастгирӣ намешавад.",
            details=[{"field": "currency", "code": "unsupported"}],
        )
    if not lines:
        raise err.ValidationError(
            "Ҳисобнома бе сатр сохта намешавад.",
            details=[{"field": "lines", "code": "required"}],
        )

    prepared: list[dict[str, Any]] = []
    subtotal = Decimal("0.00")
    for index, raw in enumerate(lines):
        quantity = to_money(raw.get("quantity", "1"))
        unit_price = to_money(raw.get("unit_price", "0"))
        # ``amount`` метавонад ошкоро дода шавад (тахфифи сатрӣ), вагарна аз
        # ``quantity * unit_price`` ҳисоб мешавад. Ҳарду роҳ аз ``to_money``
        # мегузаранд, то ҷамъи сатрҳо ҳатман ба ``subtotal`` баробар шавад.
        amount = (
            to_money(raw["amount"])
            if raw.get("amount") is not None
            else to_money(quantity * unit_price)
        )
        subtotal += amount
        prepared.append(
            {
                "description": str(raw.get("description", ""))[:255],
                "quantity": quantity,
                "unit_price": unit_price,
                "amount": amount,
                "sort_order": int(raw.get("sort_order", index)),
            }
        )

    subtotal = to_money(subtotal)
    discount_value = to_money(discount or "0")
    tax_value = to_money(tax or "0")
    total = to_money(subtotal - discount_value + tax_value)
    if total < Decimal("0.00"):
        raise err.ValidationError(
            "Ҷамъи ҳисобнома манфӣ шуда наметавонад.",
            details=[{"field": "discount", "code": "exceeds_subtotal"}],
        )

    now = timezone.now()
    invoice = BillingInvoice.objects.create(
        company=company,
        number=allocate_invoice_number(year=timezone.localtime(now).year),
        subscription=subscription,
        plan_code=plan_code or (getattr(subscription, "plan_code", "") or ""),
        period_start=period_start,
        period_end=period_end,
        subtotal=subtotal,
        discount=discount_value,
        tax=tax_value,
        total=total,
        amount_paid=Decimal("0.00"),
        currency=normalized_currency,
        status=InvoiceStatus.DRAFT,
        due_date=due_date or (timezone.localdate(now) + dt.timedelta(days=DEFAULT_DUE_DAYS)),
    )
    BillingInvoiceLine.objects.bulk_create(
        [BillingInvoiceLine(company=company, invoice=invoice, **line) for line in prepared]
    )
    if issue:
        issue_invoice(invoice, actor=actor)
    return invoice


@transaction.atomic
def issue_invoice(invoice: BillingInvoice, *, actor=None, request=None) -> BillingInvoice:
    """``draft`` → ``open``: ҳуҷҷат ба муштарӣ мебарояд.

    Идемпотент аст: ҳисобномаи аллакай баровардашуда бетағйир бармегардад —
    task-и такрорӣ огоҳиномаи дуюм намесозад.
    """
    from apps.audit import services as audit

    if invoice.status == InvoiceStatus.PAID:
        raise err.BillingInvoiceAlreadyPaid(details={"invoice": invoice.number})
    if invoice.status != InvoiceStatus.DRAFT:
        return invoice

    invoice.status = InvoiceStatus.OPEN
    invoice.issued_at = timezone.now()
    invoice.save(update_fields=["status", "issued_at", "updated_at"])

    audit.record(
        "saas.invoice_issued",
        company=invoice.company,
        actor=actor,
        entity_type="billing_invoice",
        entity_id=invoice.pk,
        entity_label=invoice.number,
        new_values={"total": str(invoice.total), "currency": invoice.currency},
        severity="notice",
        source="billing",
        request=request,
    )
    saas_notify.notify_company(
        company=invoice.company,
        event=saas_notify.INVOICE_ISSUED,
        data={"invoice_id": str(invoice.pk), "number": invoice.number},
        dedupe_key=f"{saas_notify.INVOICE_ISSUED}:{invoice.pk}",
    )
    _email_billing_contact(
        invoice.company,
        template_code=emails.EmailTemplate.INVOICE_ISSUED,
        context={
            "company_name": invoice.company.name,
            "invoice_number": invoice.number,
            "amount": str(invoice.total),
            "currency": invoice.currency,
            "due_date": invoice.due_date.isoformat() if invoice.due_date else "—",
        },
    )
    return invoice


@transaction.atomic
def void_invoice(
    invoice: BillingInvoice, *, reason: str, actor=None, request=None
) -> BillingInvoice:
    """Ҳисобномаро бекор мекунад. Сабаб ҲАТМИСТ.

    Ҳуҷҷат ҲАЗФ намешавад — ``void`` ҳолати ошкор аст. Ҳазфи физикӣ сӯрохи
    рақамгузориро ба «ҳуҷҷат вуҷуд надошт» табдил медод ва аудити молиявиро
    вайрон мекард.
    """
    from apps.audit import services as audit

    cleaned = (reason or "").strip()
    if not cleaned:
        raise err.ValidationError(
            "Барои бекор кардани ҳисобнома сабаб ҳатмист.",
            details=[{"field": "reason", "code": "required"}],
        )
    if invoice.status == InvoiceStatus.PAID:
        raise err.BillingInvoiceAlreadyPaid(details={"invoice": invoice.number})
    if invoice.status == InvoiceStatus.VOID:
        return invoice

    invoice.status = InvoiceStatus.VOID
    invoice.void_reason = cleaned[:255]
    invoice.save(update_fields=["status", "void_reason", "updated_at"])
    audit.record(
        "saas.invoice_voided",
        company=invoice.company,
        actor=actor,
        entity_type="billing_invoice",
        entity_id=invoice.pk,
        entity_label=invoice.number,
        reason=cleaned[:255],
        severity="warning",
        source="billing",
        request=request,
    )
    return invoice


def mark_invoice_past_due(invoice: BillingInvoice) -> BillingInvoice:
    """``open`` → ``past_due``. Идемпотент; ``paid``/``void`` даст намехӯранд."""
    if invoice.status != InvoiceStatus.OPEN:
        return invoice
    invoice.status = InvoiceStatus.PAST_DUE
    invoice.save(update_fields=["status", "updated_at"])
    return invoice


# =============================================================================
# 4. Пардохт
# =============================================================================
@transaction.atomic
def record_payment(
    company,
    *,
    invoice: BillingInvoice | None = None,
    provider: str = "manual",
    external_id: str = "",
    amount: Any,
    currency: str = "TJS",
    status: str = PaymentStatus.SUCCEEDED,
    reference: str = "",
    failure_reason: str = "",
    actor=None,
    request=None,
) -> BillingPayment:
    """Пардохтро сабт мекунад ва ``amount_paid``-и ҳисобномаро АЗ НАВ мешуморад.

    ``external_id`` ҳамроҳи ``provider`` ЯГОНА аст. Такрор → ``IntegrityError``
    → ``BILLING_PAYMENT_ALREADY_PROCESSED`` (409). Маҳз ин replay protection-и
    сатҳи база аст ва он аз ҳар санҷиши пешакӣ дар Python устувортар мебошад:
    ду webhook-и ҳамзамон ҳарду санҷишро мегузаронданд, вале танҳо яке
    метавонад сатр созад.
    """
    from apps.audit import services as audit

    if invoice is not None:
        if invoice.company_id != company.pk:
            # Ҳисобномаи ширкати дигар — ҳеҷ гоҳ 403, вагарна мавҷудияти
            # ҳуҷҷати бегона тасдиқ мешуд.
            raise err.BillingInvoiceNotFound(details={"invoice": str(invoice.pk)})
        if invoice.status == InvoiceStatus.PAID:
            raise err.BillingInvoiceAlreadyPaid(details={"invoice": invoice.number})
        if not invoice.is_payable:
            raise err.BillingInvoiceNotPayable(
                details={"invoice": invoice.number, "status": invoice.status}
            )

    resolved_id = (external_id or "").strip() or f"{provider}:{uuid.uuid4()}"
    payment_currency = (currency or getattr(invoice, "currency", "TJS") or "TJS").upper()
    try:
        with transaction.atomic():
            payment = BillingPayment.objects.create(
                company=company,
                invoice=invoice,
                provider=provider,
                external_id=resolved_id,
                amount=to_money(amount),
                currency=payment_currency,
                status=status,
                received_at=timezone.now(),
                reference=(reference or "")[:255],
                failure_reason=(failure_reason or "")[:255],
            )
    except IntegrityError as exc:
        raise err.BillingPaymentAlreadyProcessed(
            details={"provider": provider, "external_id": resolved_id}
        ) from exc

    if invoice is not None:
        recalculate_invoice_paid(invoice, actor=actor, request=request)

    audit.record(
        "saas.payment_recorded",
        company=company,
        actor=actor,
        entity_type="billing_payment",
        entity_id=payment.pk,
        entity_label=payment.external_id,
        new_values={
            "amount": str(payment.amount),
            "currency": payment.currency,
            "status": payment.status,
            "provider": payment.provider,
        },
        severity="notice",
        source="billing",
        request=request,
    )
    if status == PaymentStatus.FAILED:
        saas_notify.notify_company(
            company=company,
            event=saas_notify.PAYMENT_FAILED,
            data={
                "payment_id": str(payment.pk),
                "invoice_id": str(invoice.pk) if invoice else "",
            },
            dedupe_key=f"{saas_notify.PAYMENT_FAILED}:{payment.pk}",
        )
        _email_billing_contact(
            company,
            template_code=emails.EmailTemplate.PAYMENT_FAILED,
            context={"invoice_number": invoice.number if invoice else "—"},
        )
    elif status == PaymentStatus.SUCCEEDED and invoice is not None:
        _email_billing_contact(
            company,
            template_code=emails.EmailTemplate.PAYMENT_RECEIVED,
            context={
                "invoice_number": invoice.number,
                "amount": str(payment.amount),
                "currency": payment.currency,
            },
        )
    return payment


@transaction.atomic
def recalculate_invoice_paid(
    invoice: BillingInvoice, *, actor=None, request=None
) -> BillingInvoice:
    """``amount_paid``-ро аз ``Sum``-и пардохтҳои ``succeeded`` АЗ НАВ мешуморад.

    Тартиб (шарти дурустӣ):

    1. сатри ҳисобномаро бо ``select_for_update`` ҚУЛФ мекунад — ду webhook-и
       ҳамзамон ин ҷо навбат мегиранд;
    2. ТАНҲО ПАС аз он ``Sum`` мехонад — рақам натиҷаи ҳамаи пардохтҳои
       коммитшударо дар бар мегирад;
    3. ҳолатро мувофиқ мекунад: пурра пардохт → ``paid``.

    Тартиби баръакс (``Sum`` → қулф) ҳарду webhook-ро ба ҳамон қимати кӯҳна
    мебурд ва ҳолати ``paid`` метавонист умуман нанишинад.
    """
    from apps.audit import services as audit

    locked = BillingInvoice.objects.select_for_update().order_by().filter(pk=invoice.pk).first()
    if locked is None:  # pragma: no cover — сатр байни ду қадам нест шуд
        return invoice

    paid = (
        BillingPayment.objects.filter(invoice_id=locked.pk, status=PaymentStatus.SUCCEEDED)
        .aggregate(total=Sum("amount"))
        .get("total")
    )
    locked.amount_paid = to_money(paid or "0")

    became_paid = False
    if locked.status not in (InvoiceStatus.VOID, InvoiceStatus.REFUNDED):
        if locked.amount_paid >= locked.total and locked.total > Decimal("0.00"):
            became_paid = locked.status != InvoiceStatus.PAID
            locked.status = InvoiceStatus.PAID
            locked.paid_at = locked.paid_at or timezone.now()
        elif locked.status == InvoiceStatus.PAID:
            # Пардохт баргардонида шуд ва ҷамъ дигар кофӣ нест — ҳисобнома боз
            # кушода мешавад. Бе ин шоха ҳуҷҷат абадӣ «пардохтшуда» мемонд.
            locked.status = InvoiceStatus.OPEN
            locked.paid_at = None

    locked.save(update_fields=["amount_paid", "status", "paid_at", "updated_at"])
    if became_paid:
        audit.record(
            "saas.invoice_paid",
            company=locked.company,
            actor=actor,
            entity_type="billing_invoice",
            entity_id=locked.pk,
            entity_label=locked.number,
            new_values={"amount_paid": str(locked.amount_paid)},
            severity="notice",
            source="billing",
            request=request,
        )
    # Объекти даъваткунандаро низ тоза нигоҳ медорем — вагарна вай қимати
    # кӯҳнаро ба ҷавоби API мебурд.
    invoice.amount_paid = locked.amount_paid
    invoice.status = locked.status
    invoice.paid_at = locked.paid_at
    return locked


# =============================================================================
# 5. Webhook
# =============================================================================
def scrub_payload(payload: Any) -> Any:
    """Калидҳои эҳтимолан махфиро аз payload мебарорад (рекурсивӣ).

    Журнали webhook доимӣ аст ва аксар вақт ба системаи беруна содир мешавад —
    он набояд ба анбори секрет табдил ёбад.
    """
    if isinstance(payload, dict):
        return {
            key: ("***" if str(key).lower() in _SECRET_KEYS else scrub_payload(value))
            for key, value in payload.items()
        }
    if isinstance(payload, list):
        return [scrub_payload(item) for item in payload]
    return payload


def process_webhook(
    provider_code: str,
    *,
    raw_body: bytes,
    headers: dict,
    payload: dict,
) -> dict[str, Any]:
    """Webhook-и provider — имзо, replay ва коркард.

    Тартиб (ҳар қадам сабаби худро дорад):

    1. **provider** — коди ношинос → 422 (ва дар ин ҷавоб ҳеҷ секрет нест);
    2. **имзо** — нодуруст → 400. Ҳодиса ҲАМОН ЛАҲЗА бо
       ``signature_verified=False`` сабт мешавад: кӯшиши имзои қалбакӣ сигнали
       амниятист ва набояд бе из бимонад;
    3. **replay** — сатри ҳодиса ПЕШ аз коркард сохта мешавад. Такрори
       ``external_id`` → ``IntegrityError`` → ҷавоби 200-и ИДЕМПОТЕНТӢ бе ҳеҷ
       таъсири дуюм. Тартиби баръакс (коркард → сабт) афтидани process-ро ба
       пардохти дукарата табдил медод;
    4. **коркард** — ҳисобнома аз рӯи рақам ёфта мешавад ва пардохт сабт.

    Ҳеҷ секрет ба ЛОГ ва ба ҶАВОБ намеравад.
    """
    provider = get_provider(provider_code)
    verified = provider.verify_signature(raw_body or b"", headers or {})
    normalized = provider.verify_payment(payload or {})
    external_id = normalized["external_id"]

    if not verified:
        # Сабт мешавад, вале коркард НЕ. ``get_or_create`` то он ки такрори
        # ҳамлаи replay ҳам ҷадвалро варам накунад.
        BillingWebhookEvent.objects.get_or_create(
            provider=provider.code,
            external_id=external_id,
            defaults={
                "event_type": normalized["event_type"],
                "payload": scrub_payload(payload or {}),
                "signature_verified": False,
                "result": "signature_invalid",
            },
        )
        log.warning("saas_webhook_signature_invalid", extra={"provider": provider.code})
        raise err.BillingWebhookSignatureInvalid()

    try:
        with transaction.atomic():
            event = BillingWebhookEvent.objects.create(
                provider=provider.code,
                external_id=external_id,
                event_type=normalized["event_type"],
                payload=scrub_payload(payload or {}),
                signature_verified=True,
            )
    except IntegrityError:
        # ТАКРОР — ҳамон қарордоди идемпотентӣ: 200 бе таъсири дуюм.
        return {"status": "duplicate", "external_id": external_id, "processed": False}

    result = _apply_webhook_payment(provider.code, normalized)
    event.processed_at = timezone.now()
    event.result = result["status"]
    event.save(update_fields=["processed_at", "result", "updated_at"])
    return {**result, "external_id": external_id, "processed": True}


def _apply_webhook_payment(provider_code: str, normalized: dict[str, Any]) -> dict[str, Any]:
    """Пардохтро аз рӯи рақами ҳисобнома сабт мекунад.

    Ҳисобномаи ноёфта ХАТО намепартояд: webhook аллакай тасдиқшуда аст ва
    партофтани 4xx provider-ро ба retry-и абадӣ мебурд. Ҳодиса бо натиҷаи
    ``invoice_not_found`` сабт мешавад ва оператор онро дар журнал мебинад.
    """
    number = (normalized.get("invoice_number") or "").strip()
    if not number:
        return {"status": "ignored"}
    invoice = BillingInvoice.objects.filter(number=number).select_related("company").first()
    if invoice is None:
        return {"status": "invoice_not_found"}
    if invoice.status == InvoiceStatus.PAID:
        return {"status": "already_paid"}
    try:
        record_payment(
            invoice.company,
            invoice=invoice,
            provider=provider_code,
            external_id=normalized["external_id"],
            amount=normalized.get("amount") or invoice.amount_due,
            currency=normalized.get("currency") or invoice.currency,
            status=PaymentStatus.SUCCEEDED,
            reference=normalized.get("reference", ""),
        )
    except err.BillingPaymentAlreadyProcessed:
        return {"status": "duplicate_payment"}
    return {"status": "paid"}


# =============================================================================
# 6. Ҳисобнома барои ЧОП (HTML)
# =============================================================================
#: 【ЧАРО HTML, НА PDF】Қарори Phase 9 такрор мешавад: тавлиди PDF ба
#: вобастагии нави сангин (wkhtmltopdf/weasyprint), ба шрифтҳои кирилликӣ ва ба
#: қабати нави cache ниёз дорад. HTML-и барои чоп омода (``@media print``)
#: ҳамон натиҷаро медиҳад: браузер онро ба PDF табдил медиҳад ва ҳеҷ
#: вобастагии сервер лозим нест.
_INVOICE_HTML = """<!DOCTYPE html>
<html lang="tg"><head><meta charset="utf-8">
<title>{number}</title>
<style>
 body{{font-family:system-ui,Segoe UI,Arial,sans-serif;color:#111;margin:32px}}
 h1{{font-size:20px;margin:0 0 4px}}
 table{{border-collapse:collapse;width:100%;margin-top:16px}}
 th,td{{border:1px solid #ddd;padding:6px 8px;text-align:left;font-size:13px}}
 th{{background:#f5f5f5}}
 .num{{text-align:right}}
 .totals td{{border:none;padding:2px 8px}}
 @media print{{body{{margin:0}}}}
</style></head><body>
<h1>Ҳисобнома {number}</h1>
<div>Сана: {issued}</div>
<div>Давра: {period_start} — {period_end}</div>
<div>Гиранда: {bill_to}</div>
<table><thead><tr><th>Тавсиф</th><th class="num">Миқдор</th>
<th class="num">Нарх</th><th class="num">Маблағ</th></tr></thead>
<tbody>{rows}</tbody></table>
<table class="totals">
<tr><td>Ҷамъ</td><td class="num">{subtotal} {currency}</td></tr>
<tr><td>Тахфиф</td><td class="num">{discount} {currency}</td></tr>
<tr><td>Андоз</td><td class="num">{tax} {currency}</td></tr>
<tr><td><b>Ҳамагӣ</b></td><td class="num"><b>{total} {currency}</b></td></tr>
<tr><td>Пардохтшуда</td><td class="num">{paid} {currency}</td></tr>
<tr><td>Боқимонда</td><td class="num">{due} {currency}</td></tr>
</table>
</body></html>
"""


def invoice_html(invoice: BillingInvoice) -> str:
    """HTML-и барои ЧОП омода. ``escape`` барои ҳар матни аз корбар омада."""
    from django.utils.html import escape

    profile = get_profile(invoice.company)
    bill_to = (profile.legal_name if profile else "") or invoice.company.name
    rows = "".join(
        f"<tr><td>{escape(line.description)}</td><td class='num'>{line.quantity}</td>"
        f"<td class='num'>{line.unit_price}</td><td class='num'>{line.amount}</td></tr>"
        for line in invoice.lines.all().order_by("sort_order", "created_at")
    )
    return _INVOICE_HTML.format(
        number=escape(invoice.number),
        issued=invoice.issued_at.date().isoformat() if invoice.issued_at else "—",
        period_start=invoice.period_start.date().isoformat(),
        period_end=invoice.period_end.date().isoformat(),
        bill_to=escape(bill_to),
        rows=rows,
        subtotal=invoice.subtotal,
        discount=invoice.discount,
        tax=invoice.tax,
        total=invoice.total,
        paid=invoice.amount_paid,
        due=invoice.amount_due,
        currency=escape(invoice.currency),
    )


# =============================================================================
# Ёрирасон
# =============================================================================
def _email_billing_contact(company, *, template_code: str, context: dict[str, Any]) -> None:
    """Мактуб ба почтаи ҲИСОБУ КИТОБ (агар он пур бошад).

    Ба почтаи соҳиб бармегардад НЕ: реквизити ҳисобнома қасдан ҷудост ва
    фиристодани ҳуҷҷати молиявӣ ба суроғаи дигар қарори МО набояд бошад.
    Профили нопур маънои «мактуб намеравад» дорад ва ин дар UI намоён аст.
    """
    profile = get_profile(company)
    target = (profile.billing_email if profile else "") or ""
    if not target:
        return
    emails.send_email_after_commit(
        template_code=template_code, to=target, context={"company_name": company.name, **context}
    )
