"""Қабати service-и пардохт ва тақсими он (Phase 7.5).

*** ЧАРО ``paid_amount`` АЗ НАВ ҲИСОБ МЕШАВАД, НА «+=» ***

Ҳар навсозии қарзи ҳисобнома аз ``recalc_paid_amount`` мегузарад: ҷамъи
``PaymentAllocation``-ҳои пардохтҳои ПОСТШУДА. Илова кардани дельта (``+=``)
дар назари аввал арзонтар менамояд, вале ҳар retry, ҳар сторно ва ҳар хатои
нимроҳ кэшро аз ҳақиқат ҷудо мекард ва пас аз як моҳ ҳеҷ кас намедонист
рақами дуруст кадом аст. Ҳисоби аз нав ИДЕМПОТЕНТ аст: ду маротиба давондан
ҳамон натиҷа медиҳад ва сторно худ аз худ дуруст кор мекунад — пардохти
``reversed`` дигар ``posted`` нест, пас аз ҷамъ мебарояд.

*** ЧАРО ҚУЛФ ДЕТЕРМИНИСТӢ АСТ ***

Як пардохт метавонад чор ҳисобномаро бандад ва ду пардохти ҳамзамон
метавонанд ҳамон чор ҳисобномаро дар тартиби МУХОЛИФ қулф кунанд — ин
классикии deadlock аст. Бинобар ин ``_lock_invoices`` ҳамеша аз рӯи ``pk``
сорт карда, сатрҳоро ЯК-ЯК қулф мекунад: тартиби қулф барои ҳамаи
транзаксияҳо якхела мешавад ва ҳалқаи интизор пайдо намешавад.

*** МАХФИЯТ ***

``payment_reference`` ва ``notes`` маълумоти ҳассоси молиявианд. Дар audit ва
дар ҳар паёми хато танҳо шакли МАСКШУДА меравад (``mask_reference``) — ҳамон
қоидаи ``SupplierBankDetail``-и Phase 6. Дар log ҲЕҶ ГОҲ, ҳатто дар ҳолати
хато: рақами супоришномаи бонкӣ дар файли log ҳамон қадар хатарнок аст, ки
дар ҷавоби API.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from django.db import IntegrityError, transaction
from django.db.models import Sum
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.utils.money import to_money
from apps.common.versioning import lock_and_check
from apps.procurement import services_sequences
from apps.procurement.models_foundation import DocumentType
from apps.procurement.models_suppliers import Supplier
from apps.procurement.services_suppliers import mask_account
from apps.projects.models import Project

from . import events as finance_events
from . import notifications as finance_notifications
from . import services_cost, services_invoice, services_periods
from .models_invoice import (
    PAYABLE_INVOICE_STATUSES,
    PaymentAllocation,
    PaymentRecord,
    VendorInvoice,
)

__all__ = [
    "ALLOCATION_ENTITY",
    "ENTITY_TYPE",
    "allocate",
    "cancel_payment",
    "cash_cost_code",
    "create_payment",
    "load_payment",
    "locked_payment",
    "mask_reference",
    "payment_summary",
    "post_payment",
    "recalc_paid_amount",
    "record_payment",
    "reverse_payment",
]

#: Slug-ҳои ягона барои audit.
ENTITY_TYPE = "finance_payment_record"
ALLOCATION_ENTITY = "finance_payment_allocation"

_STATUS = PaymentRecord.Status
_INVOICE_STATUS = VendorInvoice.Status
_ZERO = Decimal("0.00")

#: Ҳолатҳое, ки дар онҳо пардохт ДИГАР пул нест — на ҳамчун натиҷаи
#: идемпотентӣ бармегардад, на ба ҷамъҳо дохил мешавад.
_DEAD_PAYMENT_STATUSES: frozenset[str] = frozenset(
    {PaymentRecord.Status.REVERSED, PaymentRecord.Status.CANCELLED}
)

#: Ҳолатҳои ҳисобнома, ки ``recalc_paid_amount`` иҷозат дорад онҳоро иваз
#: кунад. ``disputed``/``cancelled`` даст нахӯрда мемонанд: ҳолати онҳо қарори
#: ОДАМ аст, на натиҷаи арифметика, ва сторнои пардохт набояд баҳсро хомӯшона
#: «ҳалшуда» эълон кунад.
_DERIVED_INVOICE_STATUSES: frozenset[str] = frozenset(
    {_INVOICE_STATUS.APPROVED, _INVOICE_STATUS.PARTIALLY_PAID, _INVOICE_STATUS.PAID}
)


# =============================================================================
# Ёридиҳандаҳо
# =============================================================================
def mask_reference(value: str | None) -> str:
    """Реквизити пардохт дар шакли бехатар — танҳо 4 аломати охир.

    【ЧАРО ФУНКСИЯИ ТАЪМИНОТ ТАКРОР НАМЕШАВАД】 ``mask_account``-и Phase 6
    маҳз ҳамин коидаро (≤4 аломат -> ҳеҷ рақам намебарояд) аллакай дорад.
    Нусхаи дуюм ногузир аз аслаш ҷудо мешуд ва он гоҳ ду ҷои система ду
    дараҷаи гуногуни махфият медоштанд.
    """
    return mask_account(value)


def _audit(
    action: str,
    instance: Any,
    *,
    entity_type: str = ENTITY_TYPE,
    actor=None,
    membership=None,
    old: dict[str, Any] | None = None,
    new: dict[str, Any] | None = None,
    reason: str = "",
    severity: str = "notice",
    request=None,
) -> None:
    audit.record(
        f"{entity_type}.{action}",
        company=instance.company,
        actor=actor,
        membership=membership,
        entity_type=entity_type,
        entity_id=instance.pk,
        entity_label=str(instance)[:255],
        old_values=old,
        new_values=new,
        reason=reason,
        severity=severity,
        request=request,
    )


def _load(company, model, value: Any):
    """FK-ро дар доираи ҳамон ширкат бор мекунад; вагарна 404-и молия."""
    if value is None:
        return None
    if isinstance(value, model):
        if value.company_id != company.id:
            raise err.FinanceWrongTenant()
        return value
    found = model.objects.for_company(company).filter(pk=value).first()
    if found is None:
        raise err.FinanceWrongTenant()
    return found


def load_payment(company, value: Any) -> PaymentRecord:
    payment = _load(company, PaymentRecord, value)
    if payment is None:
        raise err.NotFound("Пардохт ёфт нашуд.")
    return payment


def locked_payment(payment: PaymentRecord, *, expected_version: int) -> PaymentRecord:
    """Пардохтро қулф мекунад ва version-ро дар ҳамон транзаксия месанҷад."""
    return lock_and_check(
        PaymentRecord,
        pk=payment.pk,
        company=payment.company,
        expected_version=expected_version,
        entity_type=ENTITY_TYPE,
    )


def _lock_invoices(company, invoice_ids) -> dict[Any, VendorInvoice]:
    """Ҳисобномаҳоро дар тартиби ДЕТЕРМИНИСТӢ (сорт аз рӯи pk) қулф мекунад.

    Ниг. docstring-и модул: ҳамин тартиб ягона ҳимоя аз deadlock-и ду
    пардохти ҳамзамон аст. ``order_by()``-и холӣ дарси Phase 5 аст —
    ``Meta.ordering`` зери ``FOR UPDATE`` метавонад JOIN-и нолозим орад.
    """
    locked: dict[Any, VendorInvoice] = {}
    for pk in sorted({str(value) for value in invoice_ids}):
        row = (
            VendorInvoice.objects.for_company(company)
            .order_by()
            .select_for_update()
            .filter(pk=pk)
            .first()
        )
        if row is None:
            raise err.InvoiceNotFound(details={"invoice_id": pk})
        locked[str(row.pk)] = row
    return locked


# =============================================================================
# Кэши қарзи ҳисобнома
# =============================================================================
def recalc_paid_amount(invoice: VendorInvoice, *, actor=None) -> VendorInvoice:
    """``paid_amount`` ва ҳолати ҳисобномаро АЗ НАВ мебарорад.

    Манбаи ҳақиқат — ҷамъи ``PaymentAllocation``-ҳои пардохтҳои ПОСТШУДА.
    Ниг. docstring-и модул барои сабаби «аз нав, на +=».
    """
    paid = (
        PaymentAllocation.objects.for_company_id(invoice.company_id)
        .filter(invoice=invoice, payment__status=_STATUS.POSTED)
        .aggregate(total=Sum("amount"))["total"]
        or _ZERO
    )
    paid = to_money(paid)
    if paid > invoice.total_amount:
        # Ба ин ҷо расидан маънои хатои мантиқист — санҷиши
        # `PaymentExceedsOutstanding` пеш аз навишт меистад. Беҳтар аст 422-и
        # фаҳмо диҳем, на `ck_vendor_invoice_paid_lte_total`-и 500.
        raise err.PaymentExceedsOutstanding(
            details={
                "invoice_id": str(invoice.pk),
                "paid_amount": str(paid),
                "total_amount": str(invoice.total_amount),
            }
        )

    fields = ["paid_amount", "updated_at"]
    invoice.paid_amount = paid
    if invoice.status in _DERIVED_INVOICE_STATUSES:
        if paid <= _ZERO:
            new_status = _INVOICE_STATUS.APPROVED
        elif paid < invoice.total_amount:
            new_status = _INVOICE_STATUS.PARTIALLY_PAID
        else:
            new_status = _INVOICE_STATUS.PAID
        if new_status != invoice.status:
            invoice.status = new_status
            fields.append("status")
    if actor is not None:
        invoice.updated_by = actor
        fields.append("updated_by")
    invoice.bump_version()
    fields.append("row_version")
    invoice.save(update_fields=fields)
    return invoice


def _sync_invoices(company, invoice_ids, *, actor=None) -> list[VendorInvoice]:
    """``recalc_paid_amount`` барои ҳамаи ҳисобномаҳои даст расида."""
    return [
        recalc_paid_amount(invoice, actor=actor)
        for invoice in _lock_invoices(company, invoice_ids).values()
    ]


# =============================================================================
# Сохтан ва тақсим
# =============================================================================
def _normalise_allocations(
    company, payment_amount: Decimal, rows: list[dict[str, Any]] | None, *, currency: str
) -> list[tuple[VendorInvoice, Decimal]]:
    """Сатрҳои тақсимро валид мекунад: tenant, АСЪОР, такрор, ҷамъ.

    ҚОИДА: агар тақсим ҲАСТ, ҷамъи он МАҲЗ ба маблағи пардохт баробар аст.
    Тақсими холӣ иҷозат аст — ин пардохти АВАНСӢ мебошад (ниг. docstring-и
    ``PaymentRecord``). Тақсими НИМА (ҷамъ < маблағ) манъ аст: он маънои «як
    қисми пул ба ҷои номаълум рафт» медод.

    ***ЧАРО АСЪОР ИН ҶО САНҶИДА МЕШАВАД***

    То ин ислоҳ асъор ҲЕҶ ҶО санҷида намешуд ва пардохти 180 000 **USD**
    ҳисобномаи 180 000 **TJS**-ро пурра мепӯшонид: ``paid_amount`` баробар
    мешуд, ҳолат ба ``paid`` мегузашт ва қарзи воқеии таъминкунанда бе ҳеҷ
    нишона нест мешуд. Муқоисаи маблағ БЕ асъор муқоисаи ду рақами бемаъност.
    Табдили курс дар доираи ин ислоҳ НЕСТ — ҳамон асъор талаб карда мешавад.
    """
    if not rows:
        return []
    resolved: list[tuple[VendorInvoice, Decimal]] = []
    seen: set[str] = set()
    total = _ZERO
    for row in rows:
        invoice = _load(company, VendorInvoice, row.get("invoice"))
        if invoice is None:
            raise err.InvoiceNotFound()
        key = str(invoice.pk)
        if key in seen:
            raise err.PaymentInvalid(
                "Ҳамон ҳисобнома дар тақсим ду маротиба омадааст.",
                details={"invoice_id": key},
            )
        seen.add(key)
        if invoice.currency != currency:
            # ЯГОНА қарори асъор — ниг. ``services_cost.reject_multi_currency``.
            # Асъори ҳисобнома аз рӯи инварианти ``create_invoice`` маҳз асъори
            # ЛОИҲА аст, пас ин ҷо ҳамон дарвозаи якасъораи v1 кор мекунад.
            services_cost.reject_multi_currency(
                requested=currency,
                ledger_currency=invoice.currency,
                check="payment_allocation_currency_mismatch",
                invoice_id=key,
            )
        amount = to_money(row["amount"])
        if amount <= _ZERO:
            raise err.PaymentInvalid(
                "Маблағи тақсим бояд аз сифр зиёд бошад.",
                details={"invoice_id": key, "amount": str(amount)},
            )
        total += amount
        resolved.append((invoice, amount))

    if to_money(total) != to_money(payment_amount):
        raise err.PaymentInvalid(
            "Ҷамъи тақсим ба маблағи пардохт баробар нест.",
            details={
                "allocations_total": str(to_money(total)),
                "payment_amount": str(to_money(payment_amount)),
            },
        )
    return resolved


def _write_allocations(
    payment: PaymentRecord, rows: list[tuple[VendorInvoice, Decimal]], *, actor
) -> list[PaymentAllocation]:
    PaymentAllocation.objects.for_company_id(payment.company_id).filter(payment=payment).update(
        deleted_at=timezone.now(), deleted_by=actor
    )
    return [
        PaymentAllocation.objects.create(
            company=payment.company,
            payment=payment,
            invoice=invoice,
            amount=amount,
            created_by=actor,
            updated_by=actor,
        )
        for invoice, amount in rows
    ]


def create_payment(
    company,
    *,
    actor,
    membership=None,
    allocations: list[dict[str, Any]] | None = None,
    request=None,
    **fields: Any,
) -> PaymentRecord:
    """Пардохти нав дар ҳолати ``draft`` бо рақами дохилии ``PAY-…``.

    Draft ба ҳеҷ ҳисобнома даст намерасонад: он ҳанӯз ҳуҷҷати омодашаванда
    аст. Таъсир танҳо ҳангоми ``post_payment`` меояд.
    """
    payment_date = fields["payment_date"]
    services_periods.ensure_open(company, payment_date)

    project = _load(company, Project, fields.get("project"))
    if project is None:
        raise err.ValidationError("Лоиҳа ҳатмист.", details={"field": "project"})

    # *** ТАРТИБИ САНҶИШҲО ***
    # Аввал АРИФМЕТИКАи ҳуҷҷат (маблағ ва тақсим), баъд ТАРАФИ МУҚОБИЛ.
    # Сабаб: «ҷамъи тақсим ба маблағ нест» хатои сохти ҳуҷҷат аст ва бояд
    # новобаста аз он, ки корбар тарафро номбар кардааст ё не, гирифта шавад —
    # вагарна муҳосиб аввал хатои камаҳамияттарро мегирифт ва хатои воқеиро
    # танҳо дар кӯшиши дуюм медид.
    invoice = _load(company, VendorInvoice, fields.get("invoice"))
    # Асъор пеш аз ҳама: ҳам дастгирӣ (``SUPPORTED_CURRENCIES``), ҳам мувофиқат
    # бо асъори ЛОИҲА — ledger-и хароҷот ҳамон инвариантро талаб мекунад ва
    # пардохте, ки то ``cash_from_payment`` мерасид ва он ҷо рад мешуд,
    # ҳуҷҷати нимкораро мемонд.
    currency = services_cost.ensure_ledger_currency(project, fields.get("currency") or "TJS")
    amount = to_money(fields["amount"])
    if amount <= _ZERO:
        raise err.PaymentInvalid(
            "Маблағи пардохт бояд аз сифр зиёд бошад.",
            details={"field": "amount", "amount": str(amount)},
        )
    if invoice is not None and invoice.project_id != project.pk:
        raise err.PaymentInvalid(
            "Ҳисобнома ба лоиҳаи пардохт тааллуқ надорад.",
            details={"field": "invoice"},
        )

    rows = allocations
    if rows is None and invoice is not None:
        # Пардохти як-ҳисобномавӣ: тақсимро сервер месозад, то ҳатто ин
        # ҳолати оддӣ ҳам аз ҳамон як роҳ (allocation) гузарад.
        rows = [{"invoice": invoice, "amount": amount}]
    resolved = _normalise_allocations(company, amount, rows, currency=currency)

    supplier = _load(company, Supplier, fields.get("supplier"))
    counterparty_name = (fields.get("counterparty_name") or "").strip()
    if supplier is None and not counterparty_name:
        if invoice is not None:
            # Тарафи муқобилро аз худи ҳисобнома мегирем: такрори дастии он
            # ду ҳақиқат медод ва пардохт метавонист «ба каси дигар» сабт шавад.
            supplier = invoice.supplier
            counterparty_name = invoice.counterparty_name
        if supplier is None and not counterparty_name:
            # Пардохти бисёрҳисобномавӣ тарафро ошкоро металабад: ҳисобномаҳо
            # метавонанд аз таъминкунандагони ГУНОГУН бошанд ва «аз аввалинаш
            # мегирем» ҳуҷҷатро ба каси нодуруст менавишт.
            raise err.ValidationError(
                "Тарафи муқобил ҳатмист: ё таъминкунанда, ё номи он.",
                details={"fields": ["supplier", "counterparty_name"]},
            )
    if supplier is not None and counterparty_name:
        raise err.ValidationError(
            "Ҳамзамон таъминкунанда ва номи матнӣ дода намешавад.",
            details={"fields": ["supplier", "counterparty_name"]},
        )

    reference = (fields.get("payment_reference") or "").strip()
    number = services_sequences.allocate_number(company, DocumentType.PAYMENT)
    try:
        with transaction.atomic():
            payment = PaymentRecord.objects.create(
                company=company,
                project=project,
                supplier=supplier,
                counterparty_name=counterparty_name,
                invoice=invoice,
                number=number,
                payment_reference=reference,
                payment_date=payment_date,
                currency=currency,
                amount=amount,
                method=fields.get("method") or PaymentRecord.Method.BANK_TRANSFER,
                status=_STATUS.DRAFT,
                notes=fields.get("notes", ""),
                created_by=actor,
                updated_by=actor,
            )
            _write_allocations(payment, resolved, actor=actor)
    except IntegrityError as exc:
        raise err.Conflict(
            "Пардохт бо ин реквизит аллакай сабт шудааст.",
            details={"payment_reference": mask_reference(reference)},
        ) from exc

    _audit(
        "created",
        payment,
        actor=actor,
        membership=membership,
        new={
            "number": payment.number,
            "amount": str(payment.amount),
            "currency": payment.currency,
            # МАСКШУДА — ниг. блоки «МАХФИЯТ»-и docstring-и модул.
            "payment_reference": mask_reference(payment.payment_reference),
        },
        request=request,
    )
    return payment


def allocate(
    payment: PaymentRecord,
    rows: list[dict[str, Any]],
    *,
    actor,
    membership=None,
    request=None,
) -> list[PaymentAllocation]:
    """Тақсими пардохти ``draft``-ро аз нав менависад; ҷамъ = маблағи пардохт.

    Пас аз пост тақсим ТАҒЙИРНОПАЗИР аст: он аллакай ба ``paid_amount``-и
    ҳисобномаҳо рафтааст ва тағйири он таърихи қарзро бе ҳеҷ нишона иваз
    мекард. Роҳи дуруст — сторно ва пардохти нав.
    """
    if payment.status != _STATUS.DRAFT:
        raise err.PaymentInvalid(
            "Тақсим танҳо дар пардохти draft тағйир меёбад.",
            details={"payment_id": str(payment.pk), "status": payment.status},
        )
    resolved = _normalise_allocations(
        payment.company, payment.amount, rows, currency=payment.currency
    )
    created = _write_allocations(payment, resolved, actor=actor)
    _audit(
        "allocated",
        payment,
        actor=actor,
        membership=membership,
        new={
            "allocations": [
                {"invoice": str(invoice.pk), "amount": str(amount)} for invoice, amount in resolved
            ]
        },
        severity="info",
        request=request,
    )
    return created


# =============================================================================
# Пост ва сторно
# =============================================================================
def _ensure_payable(invoice: VendorInvoice, amount: Decimal, *, currency: str) -> None:
    """Ҳисобнома пардохтшаванда аст, АСЪОР якхела ва маблағ аз қарз зиёд нест.

    「ЧАРО ``paid`` АВВАЛ САНҶИДА МЕШАВАД」 ҳисобномаи пурра пардохтшуда низ
    берун аз ``PAYABLE_INVOICE_STATUSES`` аст, вале барои корбар ин ду ҳолати
    тамоман гуногун аст: «ҳанӯз тасдиқ нашуд» ислоҳи раванд металабад, «аллакай
    пардохт шуд» — санҷиши пардохти пешина. Коди ягонаи ``payment_invalid``
    ҳардуро ба як паём меовард.
    """
    # Асъор ПЕШ аз ҳама: муқоисаи ``amount > outstanding`` байни ду асъори
    # гуногун натиҷаи бемаъно медиҳад ва маҳз ҳамин ҷо 180 000 USD ҳисобномаи
    # 180 000 TJS-ро мепӯшонид. Ҳимояи дуюм болои ``_normalise_allocations``:
    # тақсим дар ``draft`` навишта мешавад ва пост баъдтар меояд.
    if invoice.currency != currency:
        # ҲАМОН қарор, ҳамон код — ниг. ``services_cost.reject_multi_currency``.
        services_cost.reject_multi_currency(
            requested=currency,
            ledger_currency=invoice.currency,
            check="payment_post_currency_mismatch",
            invoice_id=str(invoice.pk),
        )
    if invoice.status == _INVOICE_STATUS.PAID:
        raise err.InvoiceAlreadyPaid(
            details={"invoice_id": str(invoice.pk), "total_amount": str(invoice.total_amount)}
        )
    if invoice.status not in PAYABLE_INVOICE_STATUSES:
        raise err.PaymentInvalid(
            "Ба ҳисобнома дар ин ҳолат пардохт баста намешавад.",
            details={
                "invoice_id": str(invoice.pk),
                "status": invoice.status,
                "allowed": list(PAYABLE_INVOICE_STATUSES),
            },
        )
    outstanding = invoice.outstanding_amount
    if outstanding <= _ZERO:
        raise err.InvoiceAlreadyPaid(
            details={"invoice_id": str(invoice.pk), "total_amount": str(invoice.total_amount)}
        )
    if amount > outstanding:
        raise err.PaymentExceedsOutstanding(
            details={
                "invoice_id": str(invoice.pk),
                "amount": str(amount),
                "outstanding_amount": str(outstanding),
            }
        )


def cash_cost_code(payment: PaymentRecord):
    """Коди хароҷот барои сатри ``cash``-и ledger — ё ``None``.

    ***ЧАРО АЗ ҲИСОБНОМА, НА АЗ ХУДИ ПАРДОХТ***

    ``PaymentRecord`` майдони ``cost_code`` НАДОРАД ва набояд дошта бошад:
    пардохт намегӯяд «пул ба чӣ рафт», онро ҳисобнома мегӯяд. Бинобар ин код
    аз ҳисобномае гирифта мешавад, ки ҲИССАИ КАЛОНТАРИНи ин пардохт ба он
    рафтааст — ҳамон қоидаи ``services_invoice.actual_cost_code``, танҳо як
    зина болотар.

    ***ЧАРО ПАРДОХТИ АВАНСӢ ``None`` МЕДИҲАД***

    Пешпардохти бе ҳисобнома ҳеҷ гуна мансубияти хароҷот НАДОРАД — ҳанӯз ҳеҷ
    кас намедонад он ба кадом кор меравад. Сатри ``cash`` бо коди тахминӣ аз
    набудани сатр бадтар аст: он ҳисоботи «пул аз рӯи кодҳо»-ро бо рақами
    сохта пур мекунад. Вақте ҳисобнома омад ва пардохт ба он баста шуд,
    ``actual`` мансубиятро мегирад.
    """
    rows = (
        PaymentAllocation.objects.for_company_id(payment.company_id)
        .filter(payment=payment)
        .values_list("invoice_id", "amount")
    )
    best_id, best_amount = None, _ZERO
    for invoice_id, amount in rows:
        value = to_money(amount)
        if value > best_amount:
            best_id, best_amount = invoice_id, value
    if best_id is None:
        return None
    invoice = VendorInvoice.objects.for_company_id(payment.company_id).filter(pk=best_id).first()
    if invoice is None:  # pragma: no cover — FK-и PROTECT инро номумкин мекунад
        return None
    return services_invoice.actual_cost_code(invoice)


def post_payment(
    payment: PaymentRecord, *, membership, reason: str = "", request=None
) -> PaymentRecord:
    """``draft -> posted``: пул расман рафт ва ба ҳисобномаҳо баста мешавад.

    Ҳама чиз дар ЯК транзаксия зери қулфи ДЕТЕРМИНИСТИИ ҳисобномаҳо: агар
    навишти пардохт ва навсозии ``paid_amount`` ҷудо мебуданд, лаҳзае пайдо
    мешуд, ки пул аллакай сабт аст, вале ҳисобнома ҳанӯз «пардохтнашуда»
    менамояд — ва маҳз он лаҳза пардохти дуюм мегузашт.
    """
    if payment.status == _STATUS.POSTED:
        # Идемпотент: такрори ҳамон дархост версияро беҳуда намебардорад.
        return payment
    if payment.status != _STATUS.DRAFT:
        raise err.InvalidStatusTransition(
            details={
                "entity": ENTITY_TYPE,
                "from": payment.status,
                "to": _STATUS.POSTED,
                "allowed": [_STATUS.POSTED] if payment.status == _STATUS.DRAFT else [],
            }
        )
    services_periods.ensure_open(payment.company, payment.payment_date)

    rows = list(
        PaymentAllocation.objects.for_company_id(payment.company_id)
        .filter(payment=payment)
        .values_list("invoice_id", "amount")
    )
    locked = _lock_invoices(payment.company, [invoice_id for invoice_id, _ in rows])
    for invoice_id, amount in rows:
        _ensure_payable(locked[str(invoice_id)], to_money(amount), currency=payment.currency)

    payment.status = _STATUS.POSTED
    payment.updated_by = membership.user
    payment.bump_version()
    payment.save(update_fields=["status", "updated_by", "row_version", "updated_at"])

    for invoice in locked.values():
        recalc_paid_amount(invoice, actor=membership.user)

    # *** ВАСЛ БА ДАФТАРИ ХАРОҶОТ — ченаки ``cash`` ***
    #
    # Бе ин даъват ҷараёни НАҚДИНАи лоиҳа дар ҳар tenant-и воқеӣ абадан сифр
    # мемонад: ``paid_amount``-и ҳисобнома нав мешуд, вале ledger «кай ва чӣ
    # қадар пул аз ҳисоб баромад»-ро ҳеҷ гоҳ намедид.
    #
    # ``cash`` ба ``actual`` ҲЕҶ ГОҲ ҷамъ намешавад — ниг. ``models_cost``.
    # Дар ҳамон транзаксия ва идемпотентӣ дар ledger
    # (``uq_cost_txn_company_source_basis``): пости такрорӣ сатри дуюм
    # намесозад.
    code = cash_cost_code(payment)
    if code is not None:
        services_cost.cash_from_payment(
            payment,
            cost_code=code,
            actor=membership.user,
            membership=membership,
            request=request,
        )

    _audit(
        "posted",
        payment,
        actor=membership.user,
        membership=membership,
        old={"status": _STATUS.DRAFT},
        new={
            "status": _STATUS.POSTED,
            "amount": str(payment.amount),
            "invoices": sorted(str(invoice_id) for invoice_id, _ in rows),
        },
        reason=reason,
        request=request,
    )
    return payment


def record_payment(
    company,
    *,
    actor,
    membership,
    allocations: list[dict[str, Any]] | None = None,
    request=None,
    **fields: Any,
) -> PaymentRecord:
    """Сохтан + пост дар ЯК амал — роҳи асосии сабти пардохт.

    **Идемпотентӣ бо ``payment_reference``.** Рақами супоришномаи бонкӣ дар
    доираи ширкат ягона аст (``uq_payment_record_company_reference``). Агар
    ҳамон реквизит аллакай сабт бошад, сатри МАВҶУДА бармегардад ва пардохти
    дуюм САБТ НАМЕШАВАД: retry-и шабака ё ду фишори тугма набояд ба
    таъминкунанда ду маротиба пул фиристад. Пардохти нақдии бе реквизит ин
    ҳимояро надорад — барои он худи ``Idempotency-Key``-и HTTP кор мекунад.
    """
    reference = (fields.get("payment_reference") or "").strip()
    if reference:
        existing = (
            PaymentRecord.objects.for_company(company).filter(payment_reference=reference).first()
        )
        if existing is not None:
            # 【ЧАРО САТРИ СТОРНОШУДА БАРНАМЕГАРДАД】 идемпотентӣ маънои
            # «ҳамон дархост -> ҳамон натиҷа» дорад, на «ҳар дархост -> 201».
            # Пардохти ``reversed``/``cancelled`` пул НЕСТ: баргардонидани он
            # бо коди 201 ба муҳосиб мегуфт «сабт шуд», дар ҳоле ки
            # ``paid_amount``-и ҳисобнома чун пештар мемонд ва қарз пӯшида
            # намешуд. Реквизити бонкӣ пас аз сторно дигар кор намекунад —
            # супоришномаи НАВ рақами НАВ дорад.
            if existing.status in _DEAD_PAYMENT_STATUSES:
                raise err.Conflict(
                    "Бо ин реквизит пардохти сторно/бекоршуда ҳаст — реквизити нав лозим.",
                    details={
                        "reason": "payment_reference_not_reusable",
                        "payment_id": str(existing.pk),
                        "status": existing.status,
                        "payment_reference": mask_reference(reference),
                    },
                )
            return existing

    with transaction.atomic():
        payment = create_payment(
            company,
            actor=actor,
            membership=membership,
            allocations=allocations,
            request=request,
            **fields,
        )
        posted = post_payment(payment, membership=membership, request=request)
        # 7.9: даъват дар дохили ``atomic`` бехатар аст — худи фиристодан ба
        # ``transaction.on_commit`` мегузарад ва rollback онро бекор мекунад.
        finance_notifications.emit_payment(
            posted, finance_events.PAYMENT_RECORDED, actor=membership.user
        )
        return posted


def reverse_payment(
    payment: PaymentRecord, *, membership, reason: str, request=None
) -> PaymentRecord:
    """Сторнои пардохти постшуда — ҳуҷҷати НАВ, на тоза кардани сатри кӯҳна.

    Сабти постшуда ТАҒЙИРНОПАЗИР аст (қарордоди Phase 1–6), бинобар ин сторно
    сатри алоҳидаи ``PAY-…`` месозад ва пардохти аслӣ ба он тавассути
    ``reversed_by`` ишора мекунад. Пас аз он ``paid_amount``-и ҳамаи
    ҳисобномаҳои даст расида АЗ НАВ ҳисоб мешавад — пардохти ``reversed``
    дигар ``posted`` нест ва худ аз худ аз ҷамъ мебарояд.

    Такрори сторно -> ``PaymentAlreadyReversed`` (422).
    """
    value = (reason or "").strip()
    if not value:
        raise err.ValidationError("Барои сторно сабаб ҳатмист.", details={"field": "reason"})
    if payment.status == _STATUS.REVERSED:
        raise err.PaymentAlreadyReversed(
            details={
                "payment_id": str(payment.pk),
                "reversal_id": str(payment.reversed_by_id) if payment.reversed_by_id else None,
            }
        )
    if payment.status != _STATUS.POSTED:
        raise err.PaymentInvalid(
            "Сторно танҳо барои пардохти постшуда аст.",
            details={"payment_id": str(payment.pk), "status": payment.status},
        )

    today = timezone.localdate()
    services_periods.ensure_open(payment.company, today)

    invoice_ids = list(
        PaymentAllocation.objects.for_company_id(payment.company_id)
        .filter(payment=payment)
        .values_list("invoice_id", flat=True)
    )
    number = services_sequences.allocate_number(payment.company, DocumentType.PAYMENT)
    with transaction.atomic():
        mirror = PaymentRecord.objects.create(
            company=payment.company,
            project=payment.project,
            supplier=payment.supplier,
            counterparty_name=payment.counterparty_name,
            invoice=payment.invoice,
            number=number,
            # Реквизит қасдан ХОЛӢ мемонад: он дар пардохти аслӣ мемонад ва
            # `uq_payment_record_company_reference` нусхаи дуюмро намегузошт.
            payment_reference="",
            payment_date=today,
            currency=payment.currency,
            amount=payment.amount,
            method=payment.method,
            status=_STATUS.REVERSED,
            notes=value,
            created_by=membership.user,
            updated_by=membership.user,
        )
        payment.status = _STATUS.REVERSED
        payment.reversed_by = mirror
        payment.updated_by = membership.user
        payment.bump_version()
        payment.save(
            update_fields=["status", "reversed_by", "updated_by", "row_version", "updated_at"]
        )
        _sync_invoices(payment.company, invoice_ids, actor=membership.user)
        # СТОРНОИ ҲАТМӢ: пардохти баргардонидашуда набояд дар ҷараёни нақдина
        # монад. ``paid_amount`` худ аз худ рост мешавад (``recalc_paid_amount``
        # танҳо ``posted``-ро мешуморад), вале сатри ``cash`` чунин худкорӣ
        # надорад — онро бояд ошкоро баргардонд.
        services_cost.release_cash_for_payment(
            payment,
            reason=f"payment_reversed:{payment.number}:{value}"[:512],
            actor=membership.user,
            membership=membership,
            request=request,
        )

    _audit(
        "reversed",
        payment,
        actor=membership.user,
        membership=membership,
        old={"status": _STATUS.POSTED},
        new={"status": _STATUS.REVERSED, "reversal_number": mirror.number},
        reason=value,
        severity="warning",
        request=request,
    )
    return payment


def cancel_payment(
    payment: PaymentRecord, *, membership, reason: str, request=None
) -> PaymentRecord:
    """``draft -> cancelled``. Пардохти постшуда бо ``reverse`` бекор мешавад."""
    value = (reason or "").strip()
    if not value:
        raise err.ValidationError("Барои бекоркунӣ сабаб ҳатмист.", details={"field": "reason"})
    if payment.status != _STATUS.DRAFT:
        raise err.InvalidStatusTransition(
            details={
                "entity": ENTITY_TYPE,
                "from": payment.status,
                "to": _STATUS.CANCELLED,
                "hint": "posted_payment_requires_reverse",
            }
        )
    payment.status = _STATUS.CANCELLED
    payment.updated_by = membership.user
    payment.bump_version()
    payment.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
    _audit(
        "cancelled",
        payment,
        actor=membership.user,
        membership=membership,
        old={"status": _STATUS.DRAFT},
        new={"status": _STATUS.CANCELLED},
        reason=value,
        severity="warning",
        request=request,
    )
    return payment


def payment_summary(payment: PaymentRecord) -> dict[str, Any]:
    """Ҷамъбасти пардохт — бе ҳеҷ маълумоти махфӣ."""
    rows = list(
        PaymentAllocation.objects.for_company_id(payment.company_id)
        .filter(payment=payment)
        .values_list("invoice_id", "amount")
    )
    allocated = to_money(sum((amount for _, amount in rows), _ZERO))
    return {
        "amount": str(payment.amount),
        "allocated_amount": str(allocated),
        "unallocated_amount": str(to_money(payment.amount - allocated)),
        "invoice_count": len(rows),
        "status": payment.status,
        "generated_at": timezone.now().isoformat(),
    }
