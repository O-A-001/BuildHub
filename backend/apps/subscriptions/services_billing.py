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

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Sum
from django.utils import timezone

from apps.common import exceptions as err
from apps.common.utils.money import SUPPORTED_CURRENCIES, to_money

from . import notifications as saas_notify
from . import services_email as emails
from .billing_providers import default_provider_code, get_provider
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
    "confirm_payment",
    "create_checkout",
    "create_invoice",
    "declare_payment",
    "get_profile",
    "invoice_html",
    "issue_invoice",
    "mark_invoice_past_due",
    "process_webhook",
    "recalculate_invoice_paid",
    "record_payment",
    "refund_payment",
    "reject_payment",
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
def upsert_profile(
    company, *, expected_version: int | None = None, actor=None, request=None, **fields: Any
) -> BillingProfile:
    """Профилро месозад ё нав мекунад (як сатр ба ҳар ширкат).

    ``currency`` бо ``SUPPORTED_CURRENCIES`` санҷида мешавад: валютаи
    ношинос дар ҳисобномаи баромада дигар ислоҳшаванда набуд.

    *** ЧАРО ``expected_version`` ***

    Реквизити ҳисобнома ҳуҷҷати молиявист (§32). То ин ҷо ду маъмури ҳамзамон
    хомӯшона аз болои ҳам менавиштанд: дуюмаш кори аввалро мебурд ва ҳеҷ кас
    инро намедид, то даме ки ҳисобнома бо суроғаи нодуруст ба муштарӣ мерафт.

    ``0`` = «профил ҳанӯз НЕСТ». Аз ин рӯ аввалин навиштан ва навсозӣ ЯК
    қарордод доранд.

    Санҷиш ДАРУНИ ҳамон транзаксия ва пас аз ``select_for_update`` меравад —
    вагарна ду дархост ҳарду версияи якхеларо мехонданд ва ҳарду мегузаштанд.

    ``None`` санҷишро мегузаронад ва ҚАСДАН барои даъваткунандаи ДОХИЛӢ аст
    (seed, миграция) — он якрежима иҷро мешавад ва ҳеҷ версияи «интизорӣ»
    надорад. Роҳи HTTP (``BillingProfileView.put``) онро ҲАМЕША медиҳад, зеро
    ``BillingProfileWriteSerializer`` майдонро ҳатмӣ кардааст. Пас рақобат
    танҳо аз он ҷо меояд ва маҳз он ҷо баста мешавад.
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

    with transaction.atomic():
        existing = (
            BillingProfile.objects.select_for_update().filter(company=company).first()
        )
        if expected_version is not None:
            actual = 0 if existing is None else existing.row_version
            if int(expected_version) != actual:
                raise err.SaasStaleVersion(
                    details={"expected": int(expected_version), "actual": actual}
                )

        old_values = None if existing is None else _profile_snapshot(existing)
        if existing is None:
            profile = BillingProfile.objects.create(company=company, **fields)
        else:
            profile = existing
            for key, value in fields.items():
                setattr(profile, key, value)
            profile.bump_version()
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

    *** ЧАРО АСЪОР МАҲЗ ИН ҶО САНҶИДА МЕШАВАД ***

    То ин ҷо асъор ЯГОН ҶО санҷида намешуд: ``SUPPORTED_CURRENCIES`` танҳо дар
    ``create_invoice`` ва ``upsert_profile`` кор мекард, яъне роҳи ҲУҶҶАТ баста
    ва роҳи ПУЛ кушода буд. Сатри пардохт бошад маҳз аз ин ҷо мезояд — ҳам аз
    панели платформа, ҳам аз webhook. Ду дарвоза дар як ҷо:

    * асъори ношинос (``ZZZ``) умуман сатр намесозад — вагарна қимате дар
      ҷадвал менишаст, ки ҳеҷ ҳисобкунак онро гардонда наметавонад;
    * асъори НОМУВОФИҚ ба ҳисобнома рад мешавад — ``recalculate_invoice_paid``
      ``Sum``-и хом мегирад ва ``Decimal`` асъор надорад, бинобар ин
      ``245.00 USD + 245.00 EUR`` ҳисобномаи ``490.00 TJS``-ро пардохтшуда
      мекард.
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
    if payment_currency not in SUPPORTED_CURRENCIES:
        raise err.BillingCurrencyMismatch(
            details={
                "invoice_currency": getattr(invoice, "currency", "") or "",
                "payment_currency": payment_currency,
                "supported": list(SUPPORTED_CURRENCIES),
            }
        )
    if invoice is not None and payment_currency != (invoice.currency or "").upper():
        raise err.BillingCurrencyMismatch(
            details={
                "invoice": invoice.number,
                "invoice_currency": invoice.currency,
                "payment_currency": payment_currency,
                "supported": list(SUPPORTED_CURRENCIES),
            }
        )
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
        _revive_subscription_after_payment(invoice, actor=actor)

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


def _revive_subscription_after_payment(invoice: BillingInvoice, *, actor=None) -> None:
    """Обунаи қарздорро пас аз пардохти ПУРРА ба ``active`` бармегардонад.

    *** ЧАРО ИН ҶО, ВА ЧАРО ИН ЯГОНА РОҲ АСТ ***

    Занҷири dunning (``past_due → grace_period → suspended``) обунаро барои
    НАПАРДОХТАН хомӯш мекунад. То ин ислоҳ роҳи БОЗГАШТ умуман ба пул вобаста
    набуд: ``POST /subscriptions/reactivate/`` обунаи ``suspended``-ро бо ЯК
    дархост зинда мекард ва тамоми механизми маҷбуркунии пардохтро бекор менамуд.
    Акнун ``suspended → active`` танҳо бо ``paid=True`` мегузарад (ниг.
    ``services_subscription.PAYMENT_ONLY_TRANSITIONS``) ва ягона ҷое, ки ин
    парчамро гузошта метавонад, ҳамин ҷост — ҷое, ки пул ВОҚЕАН омад.

    Шартҳо қасдан тангед:

    * ҳисобнома бояд воқеан ``paid`` шуда бошад — пардохти ҚИСМАН ҳеҷ чиз
      барнамегардонад, вагарна 1 сомонӣ ширкати хомӯшшударо мекушод;
    * ҳисобнома бояд ба обуна пайваст бошад — ҳисобномаи дастии бе обуна ҳеҷ
      обунаеро ба ҳаракат намеорад;
    * ҳолати обуна бояд қарзӣ бошад (``past_due``/``grace_period``/``suspended``).
      Обунаи ``cancelled``/``expired`` даст намехӯрад: онҳо натиҷаи ҚАРОР ва
      ВАҚТанд, на қарз, ва пардохти ҳисобномаи кӯҳна набояд обунаи бекоршударо
      худсарона зинда кунад;
    * ва пас аз ин пардохт ба обуна ҳеҷ ҳисобномаи пардохтнашуда набояд монад.

    *** ЧАРО ШАРТИ ОХИР ҲАТМӢ АСТ (регрессияи маҷмӯаи пурра) ***

    Нусхаи аввали ин функсия ҲАР ҳисобномаро, ки ``paid`` мешуд, ҳамчун сабаби
    зиндакунӣ мешумурд. Ин ҳамон сӯрохро аз дари паҳлуӣ мекушод, ки мо дар
    ``reactivate`` баста будем: ширкати боздошта метавонист як ҳисобномаи
    КӮҲНАи хурдро пардохт кунад ва обунаи худро зинда созад, дар ҳоле ки қарзи
    аслӣ пардохтнашуда мемонад.

    Шарт ба ҲОЛАТИ ҳисобнома баста НАМЕШАВАД (масалан «бояд ``past_due`` буд»):
    ҳисобномаи мӯҳлаташ гузашта то иҷрои шабонаи ``process_past_due`` ҳанӯз
    ``open`` аст, ва чунин шарт барқарорсозиро ба ВАҚТИ иҷрои вазифа вобаста
    мекард — пардохти ҳамон қарз пеш аз нисфи шаб кор мекард, баъд аз он не.

    Хатои ин ҷо пардохтро БЕКОР НАМЕКУНАД: пул воқеан омад ва сабти он аз
    ҳолати обуна муҳимтар аст. Барқарорсозии ноком дар лог мемонад ва занҷири
    dunning онро дар иҷрои навбатӣ ҳамоно мебинад.
    """
    from . import services_subscription as lifecycle
    from .models import Subscription

    invoice.refresh_from_db(fields=["status"])
    if invoice.status != InvoiceStatus.PAID or invoice.subscription_id is None:
        return

    subscription = (
        Subscription.objects.select_related("plan", "company")
        .filter(pk=invoice.subscription_id)
        .first()
    )
    dunning = (
        Subscription.Status.PAST_DUE,
        Subscription.Status.GRACE_PERIOD,
        Subscription.Status.SUSPENDED,
    )
    if subscription is None or subscription.status not in dunning:
        return

    still_owed = (
        BillingInvoice.objects.filter(subscription_id=invoice.subscription_id)
        .filter(status__in=(InvoiceStatus.OPEN, InvoiceStatus.PAST_DUE))
        .exclude(pk=invoice.pk)
        .exists()
    )
    if still_owed:
        return

    try:
        lifecycle.activate(subscription, reason="invoice_paid", actor=actor, paid=True)
    except err.AppError:  # pragma: no cover — ҳимояи охирин, ниг. docstring
        log.warning(
            "saas_revive_after_payment_failed",
            extra={
                "event": "saas_revive_after_payment_failed",
                "subscription_id": str(subscription.pk),
                "invoice_id": str(invoice.pk),
            },
        )


@transaction.atomic
def recalculate_invoice_paid(
    invoice: BillingInvoice, *, refunding: bool = False, actor=None, request=None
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

    *** ЧАРО ``refunding`` ПАРАМЕТРИ ОШКОР АСТ (17.2) ***

    Аз ``amount_paid``-и нав НАМЕТАВОН фаҳмид, ки чаро вай кам шуд. Ду сабаби
    комилан гуногун ба ҳамон рақам меоранд ва ду ҳолати гуногун мехоҳанд:
    ислоҳи пардохти хато (ҳуҷҷат боз ``open`` — қарз ҳанӯз ҳаст) ва
    баргардонидани ПУЛ (ҳуҷҷат ``refunded`` — мо дигар аз ин муштарӣ чизе
    намепурсем). Тахмин кардани яке аз онҳо аз рӯи рақам ҳатман нисфи ҳолатҳоро
    нодуруст мекард; даъваткунанда сабабро МЕДОНАД ва онро ошкоро мегӯяд.
    """
    from apps.audit import services as audit

    locked = BillingInvoice.objects.select_for_update().order_by().filter(pk=invoice.pk).first()
    if locked is None:  # pragma: no cover — сатр байни ду қадам нест шуд
        return invoice

    # 【ЧАРО ФИЛТРИ ``currency`` ДАР ``Sum``】``Sum("amount")`` рақами БЕАСЪОР
    # медиҳад: ``245.00 USD`` ва ``245.00 EUR`` дар он ба ``490.00`` меомезанд
    # ва ҳисобномаи ``490.00 TJS``-ро «пардохтшуда» мекунанд. ``record_payment``
    # аллакай асъори номувофиқро рад мекунад, вале ин ҷо ҳимояи ДУЮМ аст: сатри
    # кӯҳна (то дарвозаи W2-D), воридоти дастӣ ба база ё ислоҳи асъори ҳуҷҷат
    # набояд ҷамъро вайрон кунад. Пардохти асъори бегона ба ҳисоб НАМЕРАВАД —
    # он қарзро намепӯшонад ва ҳуҷҷат кушода мемонад, ки ҳақиқат ҳам ҳамин аст.
    paid = (
        BillingPayment.objects.filter(
            invoice_id=locked.pk,
            status=PaymentStatus.SUCCEEDED,
            currency=locked.currency,
        )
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
            #
            # Истиснои ЯГОНА: баргардонидани ПУРРА. Он ҷо ҳисобнома ``refunded``
            # мешавад — ҳолати ПӮШИДА. ``open`` дар ин ҳолат ба муштарӣ мегуфт,
            # ки ӯ ҳанӯз қарздор аст, ва task-и ``process_past_due`` ӯро баъд аз
            # мӯҳлат ба ``past_due`` ва ба хомӯшкунӣ мебурд — барои пуле, ки МО
            # худамон баргардонидем.
            terminal = refunding and locked.amount_paid <= Decimal("0.00")
            locked.status = InvoiceStatus.REFUNDED if terminal else InvoiceStatus.OPEN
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
# 4b. Checkout — САРҲАДИ воқеии пардохт (Phase 17.1)
# =============================================================================
#: 【ЧАРО CHECKOUT ЯГОН САТРИ МАҲАЛЛӢ НАМЕСОЗАД】
#: Васваса «сессияи checkout-ро дар база сабт кунем» ҳаст ва он ғалат аст:
#: чунин сатр ҳақиқати ДУЮМ дар бораи пардохт месохт, ки ҳеҷ гоҳ бо тарафи
#: provider ҳамоҳанг намемонад (корбар саҳифаро мебандад, сессия дар provider
#: мӯҳлаташ мегузарад, ду сессияи кушода). Ҳақиқат ЯГОНА аст ва аз webhook-и
#: имзошуда меояд. Checkout танҳо дар кушодани саҳифа кӯмак мекунад.
def create_checkout(
    invoice: BillingInvoice,
    *,
    company,
    provider_code: str = "",
    return_path: str = "",
    actor=None,
    request=None,
) -> dict[str, Any]:
    """Дастур ё истиноди пардохти ин ҳисобнома.

    Ҳар се дарвоза сабаби ХУДРО дорад:

    1. **изолятсияи tenant** — ҳисобномаи ширкати дигар 404 мегирад, на 403;
    2. **ҳолати ҳисобнома** — ``draft``/``void``/``refunded`` пардохт қабул
       намекунанд, ``paid`` коди ҶУДОИ худро мегирад, то UI «аллакай пардохт
       шуд»-ро аз «ин ҳуҷҷат пардохт қабул намекунад» фарқ кунад;
    3. **provider** — коди ношинос 422. Provider-и воқеӣ бе калид ин ҷо УМУМАН
       вуҷуд надорад (ниг. ``billing_providers.available_providers``).

    Ҷавоб ҳамеша ``is_demo``-ро дар бар мегирад — §11.9.
    """
    from apps.audit import services as audit

    if invoice.company_id != company.pk:
        raise err.BillingInvoiceNotFound(details={"invoice": str(invoice.pk)})
    if invoice.status == InvoiceStatus.PAID:
        raise err.BillingInvoiceAlreadyPaid(details={"invoice": invoice.number})
    if not invoice.is_payable:
        raise err.BillingInvoiceNotPayable(
            details={"invoice": invoice.number, "status": invoice.status}
        )

    provider = get_provider(provider_code or default_provider_code())
    result = provider.create_checkout(invoice, return_url=_safe_return_url(return_path))

    audit.record(
        "saas.checkout_started",
        company=company,
        actor=actor,
        entity_type="billing_invoice",
        entity_id=invoice.pk,
        entity_label=invoice.number,
        new_values={"provider": provider.code, "is_demo": bool(provider.is_demo)},
        severity="notice",
        source="billing",
        request=request,
    )
    return result


def _safe_return_url(return_path: str) -> str | None:
    """Роҳи бозгашти мизоҷ → URL-и МУТЛАҚ дар доираи МО.

    *** ЧАРО URL-и МУТЛАҚИ МИЗОҶ ҚАБУЛ НАМЕШАВАД ***

    ``return_url`` ба саҳифаи мизбонии provider меравад ва пас аз пардохт
    браузери корбар маҳз ба он гардонида мешавад. Қабули URL-и мутлақ аз body
    ин сарҳадро ба redirect-и кушода табдил медод: сатри ``https://evil…``
    метавонист аз ҷониби худи мо ба provider дода шавад ва он гоҳ саҳифаи
    бегона ба чашми корбар қисми ҷараёни пардохти мо менамуд — маҳз ҳамон
    заминаи фишинг, ки барои гирифтани эътимоднома лозим аст.

    Аз ин рӯ мизоҷ танҳо РОҲ (``/billing/invoices``) фиристода метавонад ва
    асос ҳамеша аз танзимот меояд. ``//host`` (роҳи протокол-нисбӣ) ва ``\\``
    ошкоро рад мешаванд: ҳарду дар браузер ҳамчун соҳаи БЕГОНА хонда мешаванд.
    """
    base = str(getattr(settings, "BILLING_CHECKOUT_RETURN_URL_BASE", "") or "").rstrip("/")
    cleaned = str(return_path or "").strip()
    if not cleaned:
        return base or None
    if not cleaned.startswith("/") or cleaned.startswith("//") or "\\" in cleaned:
        raise err.ValidationError(
            "Роҳи бозгашт бояд роҳи дохилӣ бошад.",
            details=[{"field": "return_path", "code": "must_be_internal_path"}],
        )
    return f"{base}{cleaned}"


# =============================================================================
# 4c. Пардохти ДАСТӢ: эълон → тасдиқ (Phase 17.2)
# =============================================================================
#: 【ЧАРО МУШТАРӢ ПАРДОХТРО ЭЪЛОН МЕКУНАД, ВАЛЕ ТАСДИҚ НАМЕКУНАД】
#: Ин ягона ҷои фазаст, ки васвасаи ошкор ба сӯрохи мустақим мебарад. Додани
#: ``record_payment``-и рост ба ``billing.manage`` маънои онро дошт, ки муҳосиби
#: ХУДИ муштарӣ ҳисобномаи худро «пардохтшуда» эълон карда метавонад — яъне
#: хидмати ройгон бо ду зеркунӣ, бе ҳеҷ пул. Маҳз ҳамон «пардохт шуд»-и сохта,
#: ки ``billing_providers`` дар docstring-и худ манъ мекунад.
#:
#: Аз ин рӯ роҳи дастӣ ДУ қадам дорад:
#:
#: * ``declare_payment`` — муштарӣ мегӯяд «боҷро фиристодам, рақами он ин аст».
#:   Сатр бо ҳолати ``pending`` менишинад ва ``amount_paid`` ба он ДАХЛ
#:   НАДОРАД (``recalculate_invoice_paid`` танҳо ``succeeded``-ро мешуморад),
#:   яъне ҳисобнома кушода мемонад ва ҳеҷ дастрасӣ пеш аз пул кушода намешавад;
#: * ``confirm_payment`` — оператори ПЛАТФОРМА пулро дар дафтари бонк мебинад
#:   ва онро тасдиқ мекунад. Ин сарҳад ба ``apps/platform_admin`` тааллуқ дорад
#:   (берун аз соҳибии ин фаза) ва то он вақт фармони идоракунии
#:   ``billing_payment`` роҳи кории оператор аст.
def declare_payment(
    company,
    *,
    invoice: BillingInvoice,
    amount: Any,
    reference: str,
    actor=None,
    request=None,
) -> BillingPayment:
    """Эъломияи пардохти боҷи бонкӣ аз тарафи муштарӣ (ҳолати ``pending``).

    ``reference`` ҲАТМИСТ ва ин талаби амалист: оператор эъломияро маҳз бо
    рақами боҷ ба сатри дафтари бонк мебандад. Бе он эъломия ба «касе чизе
    фиристод» табдил меёфт ва тасдиқ ба тахмин.

    Такрори эъломия дар САТҲИ БАЗА баста мешавад: ``external_id`` детерминистӣ
    аст (ҳисобнома + рақами боҷ), бинобар ин эъломияи дуюми ҳамон боҷ
    ``BILLING_PAYMENT_ALREADY_PROCESSED`` (409) мегирад. Ин аз санҷиши пешакӣ
    дар Python устувортар аст — ду дархости ҳамзамон ҳарду онро мегузаронданд.
    """
    cleaned_reference = str(reference or "").strip()
    if not cleaned_reference:
        raise err.ValidationError(
            "Рақами боҷи бонкӣ ҳатмист — бе он пардохт тасдиқ намешавад.",
            details=[{"field": "reference", "code": "required"}],
        )
    value = to_money(amount)
    if value <= Decimal("0.00"):
        raise err.ValidationError(
            "Маблағи пардохт бояд аз сифр зиёд бошад.",
            details=[{"field": "amount", "code": "must_be_positive"}],
        )

    return record_payment(
        company,
        invoice=invoice,
        provider=BillingPayment.Provider.MANUAL,
        external_id=_claim_external_id(invoice, cleaned_reference),
        amount=value,
        currency=invoice.currency,
        status=PaymentStatus.PENDING,
        reference=cleaned_reference,
        actor=actor,
        request=request,
    )


def _claim_external_id(invoice: BillingInvoice, reference: str) -> str:
    """``claim:<рақами ҳисобнома>:<рақами боҷ>`` — калиди такрори эъломия.

    Префикс ``claim:`` эъломияро аз пардохти ВОҚЕИИ ҳамон provider ҷудо
    мекунад: бе он рақами боҷ метавонист бо идентификатори пардохте, ки
    оператор дастӣ месозад, бархӯрад.
    """
    return f"claim:{invoice.number}:{reference}"[:128]


@transaction.atomic
def confirm_payment(payment: BillingPayment, *, actor=None, request=None) -> BillingPayment:
    """``pending`` → ``succeeded``: пул дар дафтари бонк ДИДА шуд.

    Идемпотент аст: пардохти аллакай тасдиқшуда бетағйир бармегардад — фармони
    такрории оператор ҳисобномаро ду бор пардохтшуда намекунад.

    ``select_for_update`` ҳатмист: ду тасдиқи ҳамзамон (оператор ва фармон)
    ҳарду ҳолати ``pending``-ро мехонданд ва ҳарду ``recalculate``-ро оғоз
    мекарданд.
    """
    from apps.audit import services as audit

    locked = _locked_payment(payment)
    if locked.status == PaymentStatus.SUCCEEDED:
        return locked
    if locked.status != PaymentStatus.PENDING:
        raise err.ValidationError(
            "Танҳо пардохти дар интизорбуда тасдиқ мешавад.",
            details=[{"field": "status", "code": "not_pending", "status": locked.status}],
        )

    locked.status = PaymentStatus.SUCCEEDED
    locked.received_at = locked.received_at or timezone.now()
    locked.save(update_fields=["status", "received_at", "updated_at"])

    invoice = locked.invoice
    if invoice is not None:
        recalculate_invoice_paid(invoice, actor=actor, request=request)
        _email_billing_contact(
            locked.company,
            template_code=emails.EmailTemplate.PAYMENT_RECEIVED,
            context={
                "invoice_number": invoice.number,
                "amount": str(locked.amount),
                "currency": locked.currency,
            },
        )
    audit.record(
        "saas.payment_confirmed",
        company=locked.company,
        actor=actor,
        entity_type="billing_payment",
        entity_id=locked.pk,
        entity_label=locked.external_id,
        old_values={"status": PaymentStatus.PENDING},
        new_values={"status": locked.status, "amount": str(locked.amount)},
        severity="notice",
        source="billing",
        request=request,
    )
    return locked


@transaction.atomic
def reject_payment(
    payment: BillingPayment, *, reason: str, actor=None, request=None
) -> BillingPayment:
    """``pending`` → ``failed``: пул дар дафтари бонк ЁФТ НАШУД.

    Сабаб ҲАТМИСТ — ҳамон қоидаи ``void_invoice``. Эъломияи рад шуда ҲАЗФ
    намешавад: ҳазф калиди такрорро озод мекард ва ҳамон эъломияи бардурӯғ
    метавонист беохир такрор шавад, бе ҳеҷ из.
    """
    from apps.audit import services as audit

    cleaned = str(reason or "").strip()
    if not cleaned:
        raise err.ValidationError(
            "Барои рад кардани эъломияи пардохт сабаб ҳатмист.",
            details=[{"field": "reason", "code": "required"}],
        )
    locked = _locked_payment(payment)
    if locked.status == PaymentStatus.FAILED:
        return locked
    if locked.status != PaymentStatus.PENDING:
        raise err.ValidationError(
            "Танҳо пардохти дар интизорбуда рад мешавад.",
            details=[{"field": "status", "code": "not_pending", "status": locked.status}],
        )

    locked.status = PaymentStatus.FAILED
    locked.failure_reason = cleaned[:255]
    locked.save(update_fields=["status", "failure_reason", "updated_at"])

    audit.record(
        "saas.payment_rejected",
        company=locked.company,
        actor=actor,
        entity_type="billing_payment",
        entity_id=locked.pk,
        entity_label=locked.external_id,
        reason=cleaned[:255],
        new_values={"status": locked.status},
        severity="warning",
        source="billing",
        request=request,
    )
    saas_notify.notify_company(
        company=locked.company,
        event=saas_notify.PAYMENT_FAILED,
        data={
            "payment_id": str(locked.pk),
            "invoice_id": str(locked.invoice_id or ""),
        },
        dedupe_key=f"{saas_notify.PAYMENT_FAILED}:{locked.pk}",
    )
    return locked


# =============================================================================
# 4d. Баргардонидани пул (Phase 17.2)
# =============================================================================
#: 【ЧАРО REFUND СОХТА ШУД, НА ҲОЛАТҲОИ МУРДА БАРДОШТА】
#: ``InvoiceStatus.REFUNDED`` ва ``PaymentStatus.REFUNDED`` то ин фаза ҳеҷ
#: нависанда надоштанд ва интихоб байни «сохтани роҳ» ва «бардоштани ҳолат»
#: буд. Бардоштан ғалат мебуд ва сабаб як аст: баргардонидани пул дар ҳаёт
#: ҲАСТ. Бе ҳолати ``refunded`` он ё дар ``void`` пинҳон мешуд (яъне ҳуҷҷате,
#: ки пулаш омада ва баргашта буд, ҳамчун «хатои ҳуҷҷат» хонда мешуд ва аз
#: ҳисоботи даромад тамоман нест мегардид), ё дар ``open`` (яъне мо аз
#: муштарие, ки пулашро худамон гардондем, боз ҳам талаб мекардем ва
#: ``process_past_due`` ӯро хомӯш мекард). Ҳарду натиҷа аз як майдони иловагӣ
#: гаронтаранд.
#:
#: 【ЧАРО ГРАНУЛЯРИЯ — ПАРДОХТ, НА МАБЛАҒ】Баргардонидани ҚИСМАН дафтари
#: алоҳидаи refund-ҳоро талаб мекунад (як пардохт → чанд сатри баргардонида).
#: Тақлиди он бо кам кардани ``BillingPayment.amount`` муқоисаро бо дафтари
#: бонк абадӣ вайрон мекард — он ҷо ду сатр (омад ва рафт) мемонад, дар мо як
#: сатри тағйирёфта. Пардохти пурра ҳамон гранулярияест, ки ҳам provider
#: (``POST /refunds`` бе ``amount``), ҳам боҷи бонкии баръакс медиҳанд.
@transaction.atomic
def refund_payment(
    payment: BillingPayment, *, reason: str, actor=None, request=None
) -> BillingPayment:
    """Пардохти ``succeeded``-ро ПУРРА бармегардонад.

    Тартиб (ҳар қадам сабаби худро дорад):

    1. **қулф** — ду баргардонидани ҳамзамон навбат мегиранд;
    2. **provider** — даъвати ВОҚЕИИ баргардонидан ПЕШ аз навиштани маҳаллӣ.
       Нокомии он тамоми транзаксияро бекор мекунад ва дар база ҳеҷ изи
       «баргардонида шуд» намемонад. Тартиби баръакс ҳуҷҷати моро ба
       ``refunded`` мебурд, дар ҳоле ки пул дар ҳисоби мо мемонд;
    3. **сабт** — ``status``, ``refunded_at``, ``refund_reason``. ``amount``
       ДАСТ НАМЕХӮРАД (ниг. ``models_billing``);
    4. **ҳисобнома** — ``recalculate_invoice_paid(refunding=True)``.
    """
    from apps.audit import services as audit

    cleaned = str(reason or "").strip()
    if not cleaned:
        raise err.ValidationError(
            "Барои баргардонидани пул сабаб ҳатмист.",
            details=[{"field": "reason", "code": "required"}],
        )
    locked = _locked_payment(payment)
    if locked.status == PaymentStatus.REFUNDED:
        return locked
    if locked.status != PaymentStatus.SUCCEEDED:
        raise err.ValidationError(
            "Танҳо пардохти муваффақ баргардонида мешавад.",
            details=[{"field": "status", "code": "not_refundable", "status": locked.status}],
        )

    get_provider(locked.provider).refund(locked, reason=cleaned)

    locked.status = PaymentStatus.REFUNDED
    locked.refunded_at = timezone.now()
    locked.refund_reason = cleaned[:255]
    locked.save(update_fields=["status", "refunded_at", "refund_reason", "updated_at"])

    refunded_invoice = locked.invoice
    if refunded_invoice is not None:
        recalculate_invoice_paid(refunded_invoice, refunding=True, actor=actor, request=request)

    audit.record(
        "saas.payment_refunded",
        company=locked.company,
        actor=actor,
        entity_type="billing_payment",
        entity_id=locked.pk,
        entity_label=locked.external_id,
        reason=cleaned[:255],
        old_values={"status": PaymentStatus.SUCCEEDED},
        new_values={
            "status": locked.status,
            "amount": str(locked.amount),
            "currency": locked.currency,
        },
        severity="warning",
        source="billing",
        request=request,
    )
    return locked


def _locked_payment(payment: BillingPayment) -> BillingPayment:
    """Сатри пардохт бо ``select_for_update``.

    ``order_by()``-и холӣ — ҳамон эҳтиёти ``_locked_sequence``: ``Meta.ordering``
    зери ``FOR UPDATE`` метавонад JOIN-и нолозим орад.

    *** ЧАРО ``of=("self",)`` — ҲАМОН ДОМИ ``change_plan`` ***

    ``BillingPayment.invoice`` FK-и NULL-шаванда аст (пешпардохт), бинобар ин
    ``select_related("invoice")`` ба SQL ``LEFT OUTER JOIN`` меорад. PostgreSQL
    ``FOR UPDATE``-ро ба тарафи NULL-шавандаи outer join ИҶОЗАТ НАМЕДИҲАД ва
    дархостро бо ``NotSupportedError`` мепартояд — яъне ҳар тасдиқ, рад ва
    баргардонидани пардохт дар базаи ВОҚЕӢ 500 медод, дар ҳоле ки дар SQLite
    ``FOR UPDATE`` умуман сарфи назар мешавад ва хато пинҳон мемонд.

    ``of=("self",)`` танҳо сатри ХУДИ пардохтро қулф мекунад — маҳз ҳамон чизе,
    ки ин ҷо лозим аст: ``invoice`` қулфи ХУДРО дар
    ``recalculate_invoice_paid`` мегирад ва ``company`` навишта намешавад.
    """
    locked = (
        BillingPayment.objects.select_for_update(of=("self",))
        .order_by()
        .select_related("invoice", "company")
        .filter(pk=payment.pk)
        .first()
    )
    if locked is None:  # pragma: no cover — сатр байни ду қадам нест шуд
        raise err.NotFound("Пардохт ёфт нашуд.")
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
    """Ҳодисаи тасдиқшударо ба амали дурусти биллинг мебарад.

    *** ЧАРО ИН ФУНКСИЯ БА НАТИҶАИ НОМДОР МЕКӮШАД, НА БА ХАТО ***

    Webhook аллакай имзои дурустро гузаронд. Ҳар ``4xx``-и мо аз ин лаҳза ба
    provider маънои «нарасид» дорад ва ӯ дархостро такрор мекунад. Аз ин рӯ ҳар
    ҳолати ПЕШБИНИШУДА ҳамчун натиҷаи номдор бармегардад ва дар
    ``BillingWebhookEvent.result`` менишинад — оператор онро дар журнал мебинад,
    provider бошад 200-и ором мегирад.

    ҲАМИН ҶУМЛА ПЕШТАР «ҲЕҶ ГОҲ ХАТО НАМЕПАРТОЯД» БУД ВА ИН ДУРӮҒ БУД. Роҳи
    ``normalized["amount"] → record_payment → to_money`` ҳар қимати вайронро
    (``"abc"``, ``"1e400"``, ``{"a": 1}``, ``[1]``) ба ``InvalidOperation`` ва
    аз он ба ``500`` мебурд. Зарар на дар коди статус буд: ``BillingWebhookEvent``
    дар транзаксияи ХУДАШ ПЕШ аз ин ҷо commit мешавад, бинобар ин расонидани
    дуюм ``duplicate``-и ором мегирифт — сатр бо ``result=''`` ва
    ``processed_at=None`` АБАДӢ мемонд, ҳисобнома ``open``, ``external_id``
    «сӯхта», ҳеҷ огоҳинома. Пул хомӯшона гум мешуд. Ҳоло ҳар қимати
    ғайримунтазира ``invalid_amount`` мешавад — намоён ва бебозгашт НЕ.

    *** ЧАРО МАБЛАҒ ВА АСЪОР ИН ҶО БО ҲУҶҶАТ МУҚОИСА МЕШАВАНД ***

    ``verify_payment`` НОМАШ фиребанда аст: вай payload-ро танҳо ба шакли ягона
    меорад ва ҳеҷ пулро тасдиқ намекунад (ниг. ``billing_providers``). Яъне то
    ин ҷо ``amount`` ва ``currency`` ҲАМОН ЧИЗЕ мемонанд, ки фиристанда навишт.
    Бе муқоиса ҳодисаи ``{"amount": "999999.00"}`` ҳисобномаи ҳар ширкатро
    ``paid`` мекард (рақами ҳисобнома ГЛОБАЛӢ аст ва ҳадс задан осон).
    Муқоиса ба ``amount_due`` меравад, на ба ``total``: ҳисобномаи қисман
    пардохтшуда бақияи ХУДРО интизор аст.

    *** ЧАРО ``kind`` ВА НА ``event_type`` ***

    ``event_type`` номи provider аст ва барои ҳар provider дигар (``charge.
    refunded`` дар яке, ``payment.reversed`` дар дигаре). Шохабандии мантиқ аз
    рӯи он маънои нусхаи мантиқи биллинг барои ҳар provider буд. ``kind``
    қарордоди МОСТ ва провайдер онро дар ``verify_payment`` пур мекунад.
    """
    kind = str(normalized.get("kind") or "payment")
    if kind == "refund":
        return _apply_webhook_refund(provider_code, normalized)
    if kind not in ("payment", "failed"):
        return {"status": "ignored"}

    number = (normalized.get("invoice_number") or "").strip()
    if not number:
        return {"status": "ignored"}
    invoice = BillingInvoice.objects.filter(number=number).select_related("company").first()
    if invoice is None:
        return {"status": "invoice_not_found"}
    if invoice.status == InvoiceStatus.PAID:
        return {"status": "already_paid"}

    failed = kind == "failed"

    # ДАРВОЗАИ 1 — рақам. ``to_money`` ин ҷо, НА дар ``record_payment``: он ҷо
    # ҳар истиснои ``Decimal`` то ``views_billing`` мебарояд ва 500 медиҳад.
    try:
        amount = to_money(normalized.get("amount") or invoice.amount_due)
    except (ArithmeticError, TypeError, ValueError):
        log.warning(
            "saas_webhook_invalid_amount",
            extra={"provider": provider_code, "invoice": invoice.number},
        )
        return {"status": "invalid_amount"}

    # ДАРВОЗАИ 2 — асъор. Барои ҳарду навъ (``payment`` ва ``failed``): сатри
    # пардохт бо асъори бегона ҳатто ҳамчун «ноком» дар ҳисоботи асъорӣ
    # заҳролуд аст ва ``record_payment`` онро ҳамин тавр рад мекунад — ин ҷо
    # он ба натиҷаи ОРОМ табдил меёбад, на ба 422-и такроршаванда.
    payment_currency = str(normalized.get("currency") or invoice.currency or "").upper()
    if payment_currency != (invoice.currency or "").upper():
        return {"status": "currency_mismatch"}

    # ДАРВОЗАИ 3 — маблағ. ТАНҲО барои пардохти муваффақ: ҳодисаи ``failed``
    # ҳеҷ пул намеорад (``Sum`` танҳо ``succeeded`` мехонад) ва рад кардани он
    # аз рӯи рақам огоҳиномаи «пардохт нашуд»-и муштариро хомӯш мекард.
    if not failed and amount != invoice.amount_due:
        log.warning(
            "saas_webhook_amount_mismatch",
            extra={"provider": provider_code, "invoice": invoice.number},
        )
        return {
            "status": "amount_mismatch",
            "expected": str(invoice.amount_due),
            "received": str(amount),
        }

    try:
        record_payment(
            invoice.company,
            invoice=invoice,
            provider=provider_code,
            # ``payment_id`` (объекти provider), НА ``external_id`` (ҳодиса):
            # баргардонидани пул баъдтар бо ҳодисаи ДИГАР меояд ва маҳз аз рӯи
            # ин калид пардохти аслиро меёбад — ниг. ``billing_providers``.
            external_id=normalized.get("payment_id") or normalized["external_id"],
            amount=amount,
            currency=payment_currency,
            status=PaymentStatus.FAILED if failed else PaymentStatus.SUCCEEDED,
            reference=normalized.get("reference", ""),
            failure_reason=normalized.get("event_type", "") if failed else "",
        )
    except err.BillingPaymentAlreadyProcessed:
        return {"status": "duplicate_payment"}
    except err.BillingInvoiceNotPayable:
        # Ҳуҷҷат ``void``/``refunded`` шуд, вале пул ҳамоно омад. Ин ҳолати
        # ВОҚЕИИ ҳаёт аст ва он бояд намоён бошад, на ба хатои 500 табдил ёбад.
        return {"status": "invoice_not_payable"}
    except err.BillingCurrencyMismatch:
        # Ҳимояи ДУЮМ: асъори ҳисобнома худаш аз ``SUPPORTED_CURRENCIES`` берун
        # аст (маълумоти кӯҳна). Дарвозаи 2 онро намебинад — он танҳо БАРОБАРӢ
        # месанҷад.
        return {"status": "currency_mismatch"}
    return {"status": "failed" if failed else "paid"}


def _apply_webhook_refund(provider_code: str, normalized: dict[str, Any]) -> dict[str, Any]:
    """Баргардонидани пул, ки дар тарафи PROVIDER аллакай рӯй дод.

    ``refund_payment`` ин ҷо ДАЪВАТ НАМЕШАВАД ва ин қасдан: он ба provider
    даъвати ``refund``-и НАВ мефиристад ва пул ду бор бармегашт. Ҳақиқат
    аллакай дар тарафи provider аст ва вазифаи мо танҳо инъикоси он аст.
    """
    from apps.audit import services as audit

    reference = str(normalized.get("refund_of") or "").strip()
    if not reference:
        return {"status": "ignored"}
    payment = (
        BillingPayment.objects.select_related("invoice", "company")
        .filter(provider=provider_code, external_id=reference)
        .first()
    )
    if payment is None:
        return {"status": "payment_not_found"}
    if payment.status == PaymentStatus.REFUNDED:
        return {"status": "already_refunded"}
    if payment.status != PaymentStatus.SUCCEEDED:
        return {"status": "not_refundable"}

    with transaction.atomic():
        locked = _locked_payment(payment)
        if locked.status != PaymentStatus.SUCCEEDED:  # pragma: no cover — race
            return {"status": "already_refunded"}
        locked.status = PaymentStatus.REFUNDED
        locked.refunded_at = timezone.now()
        locked.refund_reason = str(normalized.get("event_type") or "provider_refund")[:255]
        locked.save(update_fields=["status", "refunded_at", "refund_reason", "updated_at"])
        reversed_invoice = locked.invoice
        if reversed_invoice is not None:
            recalculate_invoice_paid(reversed_invoice, refunding=True)
        audit.record(
            "saas.payment_refunded",
            company=locked.company,
            entity_type="billing_payment",
            entity_id=locked.pk,
            entity_label=locked.external_id,
            reason=locked.refund_reason,
            old_values={"status": PaymentStatus.SUCCEEDED},
            new_values={"status": locked.status, "source": "webhook"},
            severity="warning",
            source="billing",
        )
    return {"status": "refunded"}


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
def billing_locale(company, email: str = "") -> str:
    """Забони ГИРАНДАИ мактуби биллинг — ЯГОНА ҷои қарор барои ҳар чор роҳ.

    *** КАМБУДИЕ, КИ ИН ФУНКСИЯ МЕБАНДАД ***

    Ҳашт қолаби биллинг аз Phase 14 инҷониб ҳар се забонро доранд, вале ҳеҷ
    кадоме аз чор даъваткунанда (``_email_billing_contact``,
    ``services_subscription.suspend``/``cancel``, ``tasks_billing``-и trial)
    аргументи ``locale=``-ро намедод. ``render_email`` бошад пешфарзи ``None``
    дорад ва он ба ``TEMPLATE_FALLBACK_LOCALE`` = ``tg`` мефарояд — яъне
    тарҷумаҳо коди МУРДА буданд ва муштарии русзабон ҳисобномаи тоҷикӣ
    мегирифт.

    *** ЧАРО МАҲЗ ``user=`` + ``company=``, НА ``customer=``/``contact=`` ***

    Гирандаи ин мактуб суроғаи ``BillingProfile.billing_email`` аст ва он
    ҚАСДАН аз почтаи соҳиби ҳисоб ҷудост (ниг. docstring-и ``BillingProfile``):
    ширкат ҳисобномаро аксаран ба муҳосиб мефиристад. Пас саволи «ин ОДАМ бо
    кадом забон мехонад?» ду ҷавоби имконпазир дорад:

    1. Агар ҳамон суроға ба ҳисоби BuildHub тааллуқ дошта бошад —
       ``User.preferred_language``, яъне интихоби ШАХСИИ худи ӯ. Ҳамон зинаи 1-и
       ``locale_for_recipient`` ва ҳамон намунаи ``notifications.tasks.
       _invitation_locale``: он низ гирандаро бо почта меёбад, зеро даъватшуда
       ҳанӯз узви ширкат нест.
    2. Вагарна — ``Company.default_language``: муҳосиби беруна дар BuildHub
       ҳисоб надорад ва ягона сигнали мавҷуда забони ХУДИ ширкат аст. Ин аз
       пешфарзи кӯри ``tg`` беҳтар аст ва маҳз он чизест, ки соҳиби ширкат дар
       танзимот эълон кардааст.

    ``customer=`` ва ``contact=`` ҚАСДАН гузашта намешаванд ва ин на фаромӯшӣ:
    ``portal.CustomerProfile`` ва ``crm.CRMContact`` карточкаҳои МИЗОҶОНИ
    ширкатанд (харидори квартира, лидди CRM). Ҳисобномаи ОБУНАИ платформа ба
    онҳо ҳеҷ рабте надорад — гузоштани забони харидори тасодуфӣ ба мактуби
    муҳосиб хатои ҷиддитар аз пешфарз мебуд. Ҳарду аргумент дар занҷир барои
    ҳамон қабатҳо мемонанд, ки воқеан ба мизоҷ менависанд
    (``portal.notifications``, ``notifications.services_delivery``).

    *** ЧАРО ҶУСТУҶӮИ КОРБАР БЕҚАЙД АСТ (бе филтри узвият) ***

    Муҳосиби беруна метавонад дар ширкати ДИГАР ҳисоб дошта бошад. Маҳдуд
    кардани ҷустуҷӯ ба узвони ҳамин ширкат ӯро аз интихоби ошкори худаш маҳрум
    мекард, дар ҳоле ки ягон маълумот аз ин ҷустуҷӯ ба ҳеҷ ҷо намебарояд:
    натиҷа танҳо забони ҳамон мактубест, ки ба ҲАМОН суроға меравад. Ҳеҷ
    оракли мавҷудият сохта намешавад — ниг. ``authentication.services.
    _locale_for_target``.

    Почта пеш аз ҷустуҷӯ ``normalize_email`` мешавад, зеро ``User.save`` худи
    ҳамон корро мекунад: ``Buh@Firma.TJ``-и дар профил навишташуда вагарна ҳеҷ
    гоҳ ба сатри базаи ``buh@firma.tj`` намерасид ва занҷир хомӯшона ба зинаи
    ширкат мефаромад.
    """
    from django.contrib.auth import get_user_model

    from apps.common.locale import locale_for_recipient
    from apps.common.utils.text import normalize_email

    address = normalize_email(email)
    user = get_user_model().objects.filter(email=address).first() if address else None
    return locale_for_recipient(user=user, company=company)


def _email_billing_contact(company, *, template_code: str, context: dict[str, Any]) -> None:
    """Мактуб ба почтаи ҲИСОБУ КИТОБ (агар он пур бошад).

    Ба почтаи соҳиб бармегардад НЕ: реквизити ҳисобнома қасдан ҷудост ва
    фиристодани ҳуҷҷати молиявӣ ба суроғаи дигар қарори МО набояд бошад.
    Профили нопур маънои «мактуб намеравад» дорад ва ин дар UI намоён аст.

    Забон аз ``billing_locale`` меояд — ҳамон суроғае, ки мактуб ба он меравад,
    гирандаро низ муайян мекунад.
    """
    profile = get_profile(company)
    target = (profile.billing_email if profile else "") or ""
    if not target:
        return
    emails.send_email_after_commit(
        template_code=template_code,
        to=target,
        context={"company_name": company.name, **context},
        locale=billing_locale(company, target),
    )
