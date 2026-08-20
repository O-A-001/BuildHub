"""Қабати service-и ҳисобномаи таъминкунанда (Phase 7.5).

*** ЧОР ИНВАРИАНТИ КАЛИДӢ ***

1. **Ҷамъҳо ҲЕҶ ГОҲ аз клиент қабул намешаванд.** ``subtotal``/``tax_amount``/
   ``total_amount`` танҳо аз сатрҳо ҳисоб мешаванд. Клиент метавонад
   ``total_amount``-и ХУДРО ҳамчун ДАЪВО фиристад — сервер онро месанҷад ва
   ҳангоми номувофиқат ``InvoiceTotalInvalid`` медиҳад. Ин қасдан аст: ҳисоби
   хомӯшонаи «дурусткардашуда» маънои он мебуд, ки коғази таъминкунанда 10 500
   мегӯяд, система 10 000 менависад ва ҳеҷ кас фарқро намебинад.
2. **Ҳисобномаи тасдиқшуда ТАҒЙИРНОПАЗИР аст.** Таҳрир танҳо дар ``draft``;
   пас аз тасдиқ — сторнои пардохт, баҳс (``dispute``) ё бекоркунӣ.
3. **Ҳар сабт аз ``services_periods.ensure_open`` мегузарад.** Ҳисобномаи
   санааш ба моҳи басташуда мансуб ҳисоботи аллакай додашударо хомӯшона
   вайрон мекард.
4. **Мутобиқати сеҷониба ҳангоми ``approve`` ҲАТМАН давонда мешавад.** Натиҷа
   дар худи ҳуҷҷат сабт мешавад (``match_status``/``match_flags``), то сабаби
   тасдиқи дирӯза пас аз як сол ҳам исбот шавад.

*** ЧАРО МУҲАРРИКИ ТАСДИҚ АЗ PHASE 6 ГИРИФТА МЕШАВАД ***

``apps.procurement.services_approvals`` аллакай сиёсат аз рӯи маблағ, занҷири
қадамҳо, guard-и худ-тасдиқ ва идемпотентии қарорро дорад. Муҳаррики дуюм дар
молия маънои ду ҳақиқати «кӣ имзо кард» медод ва ҳадди сиёсатро давр задан
кофӣ буд, ки ҳуҷҷатро аз навъи дигар эълон кунӣ.
"""

from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from django.db import IntegrityError, transaction
from django.db.models import Sum
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.utils.money import to_money
from apps.common.versioning import lock_and_check
from apps.construction.models import WorkBreakdownNode
from apps.files.models import FileObject
from apps.procurement import services_approvals, services_sequences
from apps.procurement.models_foundation import ApprovalDocumentType, DocumentType
from apps.procurement.models_orders import PurchaseOrder, PurchaseOrderLine
from apps.procurement.models_suppliers import Supplier
from apps.projects.models import Project
from apps.warehouse.models_receiving import GoodsReceiptLine

from . import events as finance_events
from . import notifications as finance_notifications
from . import services_commitment, services_cost, services_costcodes, services_periods
from .models_contract import ProjectContract, ProjectContractLine
from .models_foundation import CostCode, FinanceSettings
from .models_invoice import (
    APPROVED_INVOICE_STATUSES,
    InvoiceAttachment,
    VendorInvoice,
    VendorInvoiceLine,
)

__all__ = [
    "ATTACHMENT_ENTITY",
    "ENTITY_TYPE",
    "INVOICE_TRANSITIONS",
    "LINE_ENTITY",
    "actual_cost_code",
    "add_attachment",
    "add_line",
    "approve_invoice",
    "cancel_invoice",
    "create_invoice",
    "dispute_invoice",
    "ensure_invoice_editable",
    "finance_settings",
    "invoice_summary",
    "load_invoice",
    "locked_invoice",
    "match",
    "recalc_line_amount",
    "recalc_totals",
    "reject_invoice",
    "remove_attachment",
    "remove_line",
    "reopen_invoice",
    "submit_invoice",
    "to_quantity",
    "update_invoice",
    "update_line",
]

#: Slug-ҳои ягона барои audit.
ENTITY_TYPE = "finance_vendor_invoice"
LINE_ENTITY = "finance_vendor_invoice_line"
ATTACHMENT_ENTITY = "finance_invoice_attachment"

_STATUS = VendorInvoice.Status
_MATCH = VendorInvoice.MatchStatus
_ZERO = Decimal("0.00")
_HUNDRED = Decimal("100")
#: Миқдор — 16.3, ҳамон қарордоди модел.
#:
#: 【ЧАРО КВАНТИЗАТСИЯ ДАР НАТИҶАИ МУТОБИҚАТ】 ``Sum()``-и Django миқёси
#: манбаъро нигоҳ намедорад ва ``Decimal("12")`` бармегардонад, дар ҳоле ки
#: майдони сатр ``12.000`` мебошад. Ба ҷавоби API ду шакли гуногуни ҳамон як
#: рақам мерафт ва муқоисаи клиент («оё ин ҳамон миқдор аст?») ноустувор мешуд.
_QTY_QUANTUM = Decimal("0.001")


def to_quantity(value: Decimal | int | str) -> Decimal:
    """Миқдорро ба 3 рақами баъди вергул меорад — ниг. ``_QTY_QUANTUM``."""
    return Decimal(str(value)).quantize(_QTY_QUANTUM, rounding=ROUND_HALF_UP)


#: Матритсаи гузариш.
#:
#: 【ЧАРО ``rejected -> draft`` ҲАСТ, ВАЛЕ ``cancelled`` БЕ БАРОМАДГОҲ】 радшуда
#: маънои «ҳуҷҷат ислоҳ талаб мекунад» дорад — муҳосиб рақамро дуруст мекунад
#: ва аз нав месупорад. Бекоршуда бошад маънои «ин ҳуҷҷат умуман набуд» дорад:
#: «зинда кардани» он занҷири аудитро мешикаст, барои ҳуҷҷати нав ҳисобномаи
#: нав ворид мешавад.
#:
#: 【ЧАРО ``paid -> disputed`` ИҶОЗАТ АСТ】 баҳс пас аз пардохт амалияи
#: муқаррарист (мол баргардонида шуд, кор қабул нашуд). Бастани ин роҳ
#: муҳосибро маҷбур мекард баҳсро берун аз система пеш барад.
INVOICE_TRANSITIONS: dict[str, set[str]] = {
    _STATUS.DRAFT: {_STATUS.SUBMITTED, _STATUS.CANCELLED},
    _STATUS.SUBMITTED: {
        _STATUS.UNDER_REVIEW,
        _STATUS.APPROVED,
        _STATUS.REJECTED,
        _STATUS.DRAFT,
        _STATUS.CANCELLED,
    },
    _STATUS.UNDER_REVIEW: {
        _STATUS.APPROVED,
        _STATUS.REJECTED,
        _STATUS.DISPUTED,
        _STATUS.CANCELLED,
    },
    _STATUS.APPROVED: {
        _STATUS.PARTIALLY_PAID,
        _STATUS.PAID,
        _STATUS.DISPUTED,
        _STATUS.CANCELLED,
    },
    _STATUS.PARTIALLY_PAID: {_STATUS.PAID, _STATUS.DISPUTED},
    _STATUS.PAID: {_STATUS.DISPUTED},
    _STATUS.DISPUTED: {_STATUS.APPROVED, _STATUS.REJECTED, _STATUS.CANCELLED},
    _STATUS.REJECTED: {_STATUS.DRAFT, _STATUS.CANCELLED},
    _STATUS.CANCELLED: set(),
}

#: Таҳрири МУСТАҚИМ танҳо дар ``draft`` — ниг. инварианти №2.
EDITABLE_STATUSES: frozenset[str] = frozenset({_STATUS.DRAFT})

#: Ҳолатҳое, ки ба ҳисобнома дигар ҳеҷ пардохт/тағйир намеояд.
CLOSING_STATUSES: frozenset[str] = frozenset({_STATUS.CANCELLED, _STATUS.REJECTED})


# =============================================================================
# Ёридиҳандаҳо
# =============================================================================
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
    """FK-ро дар доираи ҳамон ширкат бор мекунад; вагарна 404-и молия.

    Ҳамон намунаи ``services_contract._load``: cross-tenant ҳамчун «ёфт нашуд»
    баргардонида мешавад, то мавҷудияти сатри ширкати бегона фош нашавад.
    """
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


def load_invoice(company, value: Any) -> VendorInvoice:
    """Ҳисобномаро дар доираи tenant бор мекунад; cross-tenant -> 404."""
    invoice = _load(company, VendorInvoice, value)
    if invoice is None:
        raise err.InvoiceNotFound()
    return invoice


def locked_invoice(invoice: VendorInvoice, *, expected_version: int) -> VendorInvoice:
    """Ҳисобномаро қулф мекунад ва version-ро дар ҳамон транзаксия месанҷад."""
    return lock_and_check(
        VendorInvoice,
        pk=invoice.pk,
        company=invoice.company,
        expected_version=expected_version,
        entity_type=ENTITY_TYPE,
    )


def finance_settings(company) -> FinanceSettings | None:
    """Танзимоти молиявӣ; ``None`` = пешфарзҳои сахтгирона (tolerance 0)."""
    return FinanceSettings.objects.for_company(company).first()


def ensure_invoice_editable(invoice: VendorInvoice) -> None:
    """Таҳрири мустақим танҳо дар ``draft`` — ниг. инварианти №2-и модул."""
    if invoice.status in EDITABLE_STATUSES:
        return
    raise err.BusinessRuleViolation(
        "Ҳисобномаи тасдиқшуда/супоридашуда таҳрир намешавад.",
        details={
            "invoice_id": str(invoice.pk),
            "status": invoice.status,
            "reason": "invoice_not_editable",
        },
    )


def _transition(invoice: VendorInvoice, new_status: str) -> str:
    old_status = invoice.status
    allowed = INVOICE_TRANSITIONS.get(old_status, set())
    if new_status not in allowed:
        raise err.InvalidStatusTransition(
            details={
                "entity": ENTITY_TYPE,
                "from": old_status,
                "to": new_status,
                "allowed": sorted(allowed),
            }
        )
    return old_status


def _save_status(
    invoice: VendorInvoice,
    old_status: str,
    new_status: str,
    *,
    membership,
    reason: str = "",
    request=None,
    extra_fields: list[str] | None = None,
) -> VendorInvoice:
    invoice.status = new_status
    invoice.updated_by = membership.user
    invoice.bump_version()
    invoice.save(
        update_fields=["status", "updated_by", "row_version", "updated_at", *(extra_fields or [])]
    )
    _audit(
        "status_changed",
        invoice,
        actor=membership.user,
        membership=membership,
        old={"status": old_status},
        new={"status": new_status},
        reason=reason,
        severity="warning" if new_status in CLOSING_STATUSES else "notice",
        request=request,
    )
    return invoice


def _require_reason(reason: str, action: str) -> str:
    value = (reason or "").strip()
    if not value:
        raise err.ValidationError(
            f"Барои амали «{action}» сабаб ҳатмист.", details={"field": "reason"}
        )
    return value


def _resolve_counterparty(company, *, supplier, counterparty_name: str):
    """Маҳз ЯК тарафи муқобил — ҳамон қоидаи ``ProjectContract``.

    Ду манбаи ном ду ҷавоб ба «ҳисобнома аз кӣ» дар ҳисобот медод ва
    маҳдудияти зидди такрор (ки маҳз ба тарафи муқобил такя мекунад) корношоям
    мешуд.
    """
    row = _load(company, Supplier, supplier)
    name = (counterparty_name or "").strip()
    if row is None and not name:
        raise err.ValidationError(
            "Тарафи муқобил ҳатмист: ё таъминкунанда, ё номи он.",
            details={"fields": ["supplier", "counterparty_name"]},
        )
    if row is not None and name:
        raise err.ValidationError(
            "Ҳамзамон таъминкунанда ва номи матнӣ дода намешавад.",
            details={"fields": ["supplier", "counterparty_name"]},
        )
    return row, name


# =============================================================================
# Ҳисобҳои СЕРВЕР
# =============================================================================
def recalc_line_amount(line: VendorInvoiceLine) -> Decimal:
    """``amount = quantize(quantity × unit_rate)`` — ниг. docstring-и модел."""
    line.amount = to_money(line.quantity * line.unit_rate)
    return line.amount


def recalc_totals(
    invoice: VendorInvoice,
    *,
    save: bool = True,
    claimed_total: Decimal | None = None,
) -> VendorInvoice:
    """Ҷамъҳоро АЗ САТРҲО мебарорад ва даъвои клиентро месанҷад.

    ``tax_amount`` аз рӯи ҲАР САТР ҳисоб мешавад (``amount × tax_percent``),
    на аз ҷамъи умумӣ: дар як ҳисобнома сатрҳои андози гуногун (мавод 18%,
    хизмат 0%) муқаррарист ва фоизи «миёна» ҳамеша аз рақами ҳуҷҷат фарқ
    мекард.

    ``claimed_total`` — рақами КОҒАЗ, ки клиент даъво мекунад. Мувофиқат
    накунад -> ``InvoiceTotalInvalid`` (ниг. инварианти №1).
    """
    lines = list(
        VendorInvoiceLine.objects.for_company_id(invoice.company_id).filter(invoice=invoice)
    )
    subtotal = _ZERO
    tax_total = _ZERO
    for line in lines:
        amount = to_money(line.quantity * line.unit_rate)
        subtotal += amount
        tax_total += to_money(amount * line.tax_percent / _HUNDRED)

    subtotal = to_money(subtotal)
    tax_total = to_money(tax_total)
    discount = to_money(invoice.discount_amount or _ZERO)
    if discount < _ZERO:
        raise err.InvoiceTotalInvalid(
            "Тахфиф манфӣ буда наметавонад.",
            details={"field": "discount_amount", "value": str(discount)},
        )
    if discount > subtotal + tax_total:
        raise err.InvoiceTotalInvalid(
            "Тахфиф аз ҷамъи ҳисобнома зиёд аст.",
            details={"discount_amount": str(discount), "subtotal": str(subtotal)},
        )
    total = to_money(subtotal + tax_total - discount)

    if claimed_total is not None and to_money(claimed_total) != total:
        raise err.InvoiceTotalInvalid(
            details={
                "reason": "client_total_mismatch",
                "claimed_total": str(to_money(claimed_total)),
                "server_total": str(total),
                "subtotal": str(subtotal),
                "tax_amount": str(tax_total),
                "discount_amount": str(discount),
            }
        )
    if total < invoice.paid_amount:
        # `ck_vendor_invoice_paid_lte_total` вагарна хатои 500-и база медод.
        raise err.InvoiceTotalInvalid(
            "Ҷамъи нав аз маблағи аллакай пардохтшуда камтар аст.",
            details={"server_total": str(total), "paid_amount": str(invoice.paid_amount)},
        )

    invoice.subtotal = subtotal
    invoice.tax_amount = tax_total
    invoice.discount_amount = discount
    invoice.total_amount = total
    if save:
        invoice.save(
            update_fields=[
                "subtotal",
                "tax_amount",
                "discount_amount",
                "total_amount",
                "updated_at",
            ]
        )
    return invoice


# =============================================================================
# МУТОБИҚАТИ СЕҶОНИБА (three-way match)
# =============================================================================
def _tolerance(company) -> Decimal:
    settings_row = finance_settings(company)
    if settings_row is None:
        return _ZERO
    return Decimal(settings_row.invoice_tolerance_percent or _ZERO)


def _exceeds(value: Decimal, reference: Decimal, tolerance: Decimal) -> bool:
    """Оё ``value`` аз ``reference`` берун аз tolerance зиёд аст.

    Tolerance ҲАМЕША нисбат ба рақами МАРҶАЪ (фармоиш/қабул) ҳисоб мешавад, на
    нисбат ба худи ҳисобнома: вагарна ҳисобномаи дукарата «10% аз ХУДАШ»-ро
    мегирифт ва аз ҳар дарвоза мегузашт.
    """
    if reference <= _ZERO:
        return value > _ZERO
    limit = reference + (reference * tolerance / _HUNDRED)
    return value > limit


def _differs(value: Decimal, reference: Decimal, tolerance: Decimal) -> bool:
    """Тафовути ДУТАРАФА (кам ё зиёд) берун аз tolerance."""
    if reference <= _ZERO:
        return value != _ZERO
    allowed = reference * tolerance / _HUNDRED
    return abs(value - reference) > allowed


def _invoiced_quantity(invoice: VendorInvoice, po_line_id) -> Decimal:
    """Ҷамъи миқдори ҳисобномашуда барои як сатри фармоиш.

    Ҳисобномаҳои ТАСДИҚШУДАи дигар + сатрҳои ҲАМИН ҳисобнома. Ҳисобномаҳои
    draft-и дигар қасдан ҳисоб НАМЕШАВАНД: ҳуҷҷати нотамоми ҳамкор набояд
    тасдиқи ин ҳуҷҷатро блок кунад.
    """
    other = VendorInvoiceLine.objects.for_company_id(invoice.company_id).filter(
        po_line_id=po_line_id, invoice__status__in=APPROVED_INVOICE_STATUSES
    ).exclude(invoice_id=invoice.pk).aggregate(total=Sum("quantity"))["total"] or Decimal("0")
    mine = VendorInvoiceLine.objects.for_company_id(invoice.company_id).filter(
        invoice=invoice, po_line_id=po_line_id
    ).aggregate(total=Sum("quantity"))["total"] or Decimal("0")
    return to_quantity(other + mine)


def _has_duplicate_twin(invoice: VendorInvoice) -> bool:
    """Ҷустуҷӯи «ҳамон коғаз бо рақами дигар».

    【ЧАРО ИН FLAG ЛОЗИМ АСТ】 маҳдудияти базавӣ такрори РАҚАМро мебандад, вале
    дар амалия ҳамон ҳисобнома аксаран бо рақами каме дигар (пробел, ҳарфи
    калон, «/1» дар охир) дуюмбора ворид мешавад. Аломати классикии AP-и
    дукарата ҳамон ТАРАФИ МУҚОБИЛ + ҳамон САНА + ҳамон ҶАМЪ аст — маҳз ҳаминро
    месанҷем ва танҳо FLAG мегузорем: рад кардан хатои мусбати бардурӯғ медод
    (ду хизмати якхелаи як рӯз воқеан вуҷуд дорад).
    """
    if invoice.total_amount <= _ZERO:
        return False
    twins = (
        VendorInvoice.objects.for_company_id(invoice.company_id)
        .filter(
            invoice_date=invoice.invoice_date,
            total_amount=invoice.total_amount,
        )
        .exclude(pk=invoice.pk)
        .exclude(status__in=[_STATUS.CANCELLED, _STATUS.REJECTED])
    )
    if invoice.supplier_id is not None:
        twins = twins.filter(supplier_id=invoice.supplier_id)
    else:
        twins = twins.filter(supplier__isnull=True, counterparty_name=invoice.counterparty_name)
    return twins.exists()


def match(invoice: VendorInvoice, *, save: bool = True) -> dict[str, Any]:
    """Мутобиқати сеҷониба: фармоиш ↔ қабул ↔ ҳисобнома.

    Барои ҳар сатре, ки ``po_line`` дорад, чор рақам муқоиса мешавад:
    ``ordered`` (миқдори фармоишшуда), ``received``
    (``po_line.received_quantity``), ``invoiced`` (ҷамъи ҳисобномаҳои
    тасдиқшуда + ҳамин ҳуҷҷат) ва нархи воҳид.

    Натиҷа ``match_status`` + ``match_flags`` аст ва ҲАМЕША дар ҳуҷҷат сабт
    мешавад (``save=False`` танҳо барои пешнамоиши бе навишт).

    ``tolerance`` аз ``FinanceSettings.invoice_tolerance_percent``: 0 маънои
    «ҳар тафовут flag мегирад» дорад.
    """
    company = invoice.company
    settings_row = finance_settings(company)
    tolerance = Decimal(settings_row.invoice_tolerance_percent if settings_row else _ZERO)
    require_po = bool(settings_row and settings_row.require_po_for_invoice)

    lines = list(
        VendorInvoiceLine.objects.for_company_id(invoice.company_id)
        .filter(invoice=invoice)
        .select_related("po_line")
    )
    matched_lines = [line for line in lines if line.po_line_id is not None]

    flags: list[str] = []
    details: list[dict[str, Any]] = []

    def _flag(name: str) -> None:
        if name not in flags:
            flags.append(name)

    for line in matched_lines:
        po_line = line.po_line
        ordered = to_quantity(po_line.quantity)
        received = to_quantity(po_line.received_quantity)
        invoiced = _invoiced_quantity(invoice, po_line.pk)
        po_price = Decimal(po_line.unit_price)
        invoice_price = Decimal(line.unit_rate)

        line_flags: list[str] = []
        if received <= Decimal("0"):
            # Ҳисобнома ҳаст, қабул нест — классикӣ: ё мол наомадааст, ё
            # анбор GRN-ро сабт накардааст. Ҳарду ҳолат пеш аз пардохт
            # ҷавоб металабанд.
            line_flags.append("missing_receipt")
        elif _differs(invoiced, received, tolerance):
            line_flags.append("quantity_variance")

        if _exceeds(invoiced, received, tolerance) or _exceeds(invoiced, ordered, tolerance):
            line_flags.append("over_invoice")

        if _differs(invoice_price, po_price, tolerance):
            line_flags.append("price_variance")

        for name in line_flags:
            _flag(name)
        if line_flags:
            details.append(
                {
                    "line_id": str(line.pk),
                    "po_line_id": str(po_line.pk),
                    "ordered": str(ordered),
                    "received": str(received),
                    "invoiced": str(invoiced),
                    "po_price": str(po_price),
                    "invoice_price": str(invoice_price),
                    "flags": line_flags,
                }
            )

    if _has_duplicate_twin(invoice):
        _flag("duplicate_invoice")

    if not matched_lines and invoice.purchase_order_id is None and require_po:
        # Ширкат ошкоро эълон кардааст: ҳисобномаи бе фармоиш қабул намешавад.
        _flag("missing_po")
        status = _MATCH.FAILED
    elif not matched_lines and invoice.purchase_order_id is None:
        status = _MATCH.VARIANCE if flags else _MATCH.NOT_REQUIRED
    elif flags:
        status = _MATCH.VARIANCE
    else:
        status = _MATCH.MATCHED

    result = {
        "match_status": status,
        "match_flags": flags,
        "tolerance_percent": str(tolerance),
        "lines": details,
        "checked_at": timezone.now().isoformat(),
    }
    if save:
        invoice.match_status = status
        invoice.match_flags = flags
        invoice.save(update_fields=["match_status", "match_flags", "updated_at"])
    return result


# =============================================================================
# Сохтан ва таҳрир
# =============================================================================
def _resolve_line_fields(company, invoice: VendorInvoice, data: dict[str, Any]) -> dict[str, Any]:
    """FK-ҳои сатрро валид мекунад (tenant + мансубият) ва dict месозад."""
    cost_code = _load(company, CostCode, data.get("cost_code"))
    if cost_code is None:
        raise err.CostCodeNotFound()

    wbs_node = _load(company, WorkBreakdownNode, data.get("wbs_node"))
    if wbs_node is not None and wbs_node.project_id != invoice.project_id:
        # FK мавҷудияти сатрро месанҷад, вале тааллуқи лоиҳаро НЕ — ва
        # ҳисоботи ду лоиҳа хомӯшона нодуруст мешуд (дарси Phase 7.4).
        raise err.ValidationError(
            "Гиреҳи WBS ба лоиҳаи ин ҳисобнома тааллуқ надорад.",
            details={
                "field": "wbs_node",
                "invoice_project": str(invoice.project_id),
                "wbs_project": str(wbs_node.project_id),
            },
        )

    po_line = _load(company, PurchaseOrderLine, data.get("po_line"))
    if (
        po_line is not None
        and invoice.purchase_order_id is not None
        and po_line.order_id != invoice.purchase_order_id
    ):
        # Сатри фармоиши БЕГОНА дар ҳисобномаи ин фармоиш: мутобиқати сеҷониба
        # ду ҳуҷҷати гуногунро муқоиса мекард ва натиҷа бемаъно мешуд.
        raise err.ValidationError(
            "Сатри фармоиш ба фармоиши ин ҳисобнома тааллуқ надорад.",
            details={
                "field": "po_line",
                "invoice_order": str(invoice.purchase_order_id),
                "line_order": str(po_line.order_id),
            },
        )

    contract_line = _load(company, ProjectContractLine, data.get("contract_line"))
    if (
        contract_line is not None
        and invoice.contract_id is not None
        and contract_line.contract_id != invoice.contract_id
    ):
        raise err.ValidationError(
            "Банди шартнома ба шартномаи ин ҳисобнома тааллуқ надорад.",
            details={"field": "contract_line"},
        )

    grn_line = _load(company, GoodsReceiptLine, data.get("goods_receipt_line"))

    return {
        "cost_code": cost_code,
        "wbs_node": wbs_node,
        "po_line": po_line,
        "contract_line": contract_line,
        "goods_receipt_line": grn_line,
        "description": (data.get("description") or "")[:255],
        "quantity": data["quantity"],
        "unit_rate": data["unit_rate"],
        "tax_percent": data.get("tax_percent") or _ZERO,
    }


def _duplicate_guard(company, *, supplier, counterparty_name: str, invoice_number: str) -> None:
    """Пеш аз навишт такрорро ошкоро месанҷад — паёми фаҳмо ба ҷои 500.

    Маҳдудияти база ҳимояи ниҳоӣ мемонад (race-и ду дархости ҳамзамон); ин
    санҷиш танҳо барои паёми хуб аст.
    """
    query = VendorInvoice.objects.for_company(company).filter(invoice_number=invoice_number)
    if supplier is not None:
        query = query.filter(supplier=supplier)
    else:
        query = query.filter(supplier__isnull=True, counterparty_name=counterparty_name)
    existing = query.first()
    if existing is not None:
        raise err.InvoiceDuplicate(
            details={
                "invoice_number": invoice_number,
                "existing_invoice": str(existing.pk),
                "existing_number": existing.number,
            }
        )


def create_invoice(
    company,
    *,
    actor,
    membership=None,
    lines: list[dict[str, Any]] | None = None,
    claimed_total: Decimal | None = None,
    request=None,
    **fields: Any,
) -> VendorInvoice:
    """Ҳисобномаи нав дар ҳолати ``draft`` бо рақами дохилии ``INV-…``.

    Тартиби санҷишҳо қасдан ҳамин аст: давра -> tenant/мансубият -> такрор ->
    рақам -> навишт. Рақами ҳуҷҷат ОХИРИН гирифта мешавад, то дархости
    радшуда сӯрохи рақамӣ насозад.
    """
    invoice_date = fields["invoice_date"]
    services_periods.ensure_open(company, invoice_date)

    project = _load(company, Project, fields.get("project"))
    if project is None:
        raise err.ValidationError("Лоиҳа ҳатмист.", details={"field": "project"})
    supplier, name = _resolve_counterparty(
        company,
        supplier=fields.get("supplier"),
        counterparty_name=fields.get("counterparty_name", ""),
    )
    contract = _load(company, ProjectContract, fields.get("contract"))
    if contract is not None and contract.project_id != project.pk:
        raise err.ValidationError(
            "Шартнома ба лоиҳаи ҳисобнома тааллуқ надорад.",
            details={"field": "contract"},
        )
    order = _load(company, PurchaseOrder, fields.get("purchase_order"))

    invoice_number = (fields["invoice_number"] or "").strip()
    if not invoice_number:
        raise err.ValidationError(
            "Рақами ҳисобномаи таъминкунанда ҳатмист.", details={"field": "invoice_number"}
        )
    due_date = fields.get("due_date")
    if due_date is not None and due_date < invoice_date:
        raise err.ValidationError(
            "Санаи мӯҳлат пеш аз санаи ҳисобнома буда наметавонад.",
            details={"field": "due_date"},
        )
    _duplicate_guard(
        company, supplier=supplier, counterparty_name=name, invoice_number=invoice_number
    )
    # Асъор ҲАМИН ҶО баста мешавад, на ҳангоми тасдиқ: ҳисобномаи асъори бегона
    # то тасдиқ таҳрир мешавад, вале пас аз он ledger онро қабул намекунад ва
    # муҳосиб дар назди ҳуҷҷати ба ҳеҷ куҷо нарафта мемонад.
    currency = services_cost.ensure_ledger_currency(project, fields.get("currency") or "TJS")

    number = services_sequences.allocate_number(company, DocumentType.VENDOR_INVOICE)
    try:
        with transaction.atomic():
            invoice = VendorInvoice.objects.create(
                company=company,
                project=project,
                supplier=supplier,
                counterparty_name=name,
                contract=contract,
                purchase_order=order,
                number=number,
                invoice_number=invoice_number,
                invoice_date=invoice_date,
                due_date=due_date,
                currency=currency,
                discount_amount=to_money(fields.get("discount_amount") or _ZERO),
                status=_STATUS.DRAFT,
                notes=fields.get("notes", ""),
                created_by=actor,
                updated_by=actor,
            )
            for raw in lines or []:
                add_line(invoice, actor=actor, membership=membership, audit_line=False, **raw)
            recalc_totals(invoice, claimed_total=claimed_total)
    except IntegrityError as exc:
        # Race бо дархости ҳамзамон: маҳдудияти базавӣ ғолибро интихоб кард.
        raise err.InvoiceDuplicate(details={"invoice_number": invoice_number}) from exc

    _audit(
        "created",
        invoice,
        actor=actor,
        membership=membership,
        new={
            "number": invoice.number,
            "invoice_number": invoice.invoice_number,
            "total_amount": str(invoice.total_amount),
            "currency": invoice.currency,
        },
        request=request,
    )
    return invoice


def add_line(
    invoice: VendorInvoice,
    *,
    actor,
    membership=None,
    audit_line: bool = True,
    recalc: bool = False,
    request=None,
    **data: Any,
) -> VendorInvoiceLine:
    """Сатри нав; ``amount`` СЕРВЕР-ҳисоб. Танҳо дар ``draft``."""
    ensure_invoice_editable(invoice)
    resolved = _resolve_line_fields(invoice.company, invoice, data)
    line = VendorInvoiceLine(
        company=invoice.company,
        invoice=invoice,
        created_by=actor,
        updated_by=actor,
        **resolved,
    )
    recalc_line_amount(line)
    line.save()
    if recalc:
        recalc_totals(invoice)
    if audit_line:
        _audit(
            "line_added",
            line,
            entity_type=LINE_ENTITY,
            actor=actor,
            membership=membership,
            new={"amount": str(line.amount), "cost_code": str(line.cost_code_id)},
            request=request,
        )
    return line


#: Майдонҳои header, ки PATCH-и мустақим (танҳо дар ``draft``) иваз мекунад.
#: ``number``, ҷамъҳо ва ``status`` қасдан НЕСТанд — ниг. инвариантҳои №1/№2.
UPDATABLE_HEADER_FIELDS: tuple[str, ...] = (
    "invoice_number",
    "invoice_date",
    "due_date",
    "notes",
)


def update_invoice(
    invoice: VendorInvoice,
    *,
    actor,
    membership=None,
    claimed_total: Decimal | None = None,
    request=None,
    **data: Any,
) -> VendorInvoice:
    """Таҳрири header-и ҳисобномаи ``draft`` + recalc-и ҳатмии ҷамъҳо."""
    ensure_invoice_editable(invoice)
    before = {
        "invoice_number": invoice.invoice_number,
        "invoice_date": str(invoice.invoice_date),
        "total_amount": str(invoice.total_amount),
    }
    touched: list[str] = []
    for field in UPDATABLE_HEADER_FIELDS:
        if field in data:
            setattr(invoice, field, data[field])
            touched.append(field)

    if "invoice_date" in data:
        # Санаи нав метавонад ба моҳи басташуда афтад — ҳамон дарвоза.
        services_periods.ensure_open(invoice.company, invoice.invoice_date)

    if "supplier" in data or "counterparty_name" in data:
        supplier, name = _resolve_counterparty(
            invoice.company,
            supplier=data.get("supplier", invoice.supplier),
            counterparty_name=data.get("counterparty_name", invoice.counterparty_name),
        )
        invoice.supplier = supplier
        invoice.counterparty_name = name
        touched += ["supplier", "counterparty_name"]

    if "contract" in data:
        contract = _load(invoice.company, ProjectContract, data["contract"])
        if contract is not None and contract.project_id != invoice.project_id:
            raise err.ValidationError(
                "Шартнома ба лоиҳаи ҳисобнома тааллуқ надорад.", details={"field": "contract"}
            )
        invoice.contract = contract
        touched.append("contract")
    if "purchase_order" in data:
        invoice.purchase_order = _load(invoice.company, PurchaseOrder, data["purchase_order"])
        touched.append("purchase_order")
    if "discount_amount" in data:
        invoice.discount_amount = to_money(data["discount_amount"])
        touched.append("discount_amount")

    if "invoice_number" in data or "supplier" in data or "counterparty_name" in data:
        query = VendorInvoice.objects.for_company_id(invoice.company_id).filter(
            invoice_number=invoice.invoice_number
        )
        if invoice.supplier_id is not None:
            query = query.filter(supplier_id=invoice.supplier_id)
        else:
            query = query.filter(supplier__isnull=True, counterparty_name=invoice.counterparty_name)
        if query.exclude(pk=invoice.pk).exists():
            raise err.InvoiceDuplicate(details={"invoice_number": invoice.invoice_number})

    if invoice.due_date is not None and invoice.due_date < invoice.invoice_date:
        raise err.ValidationError(
            "Санаи мӯҳлат пеш аз санаи ҳисобнома буда наметавонад.",
            details={"field": "due_date"},
        )

    recalc_totals(invoice, save=False, claimed_total=claimed_total)
    invoice.updated_by = actor
    invoice.bump_version()
    invoice.save(
        update_fields=[
            *dict.fromkeys(touched),
            "subtotal",
            "tax_amount",
            "discount_amount",
            "total_amount",
            "updated_by",
            "row_version",
            "updated_at",
        ]
    )
    _audit(
        "updated",
        invoice,
        actor=actor,
        membership=membership,
        old=before,
        new={
            "invoice_number": invoice.invoice_number,
            "invoice_date": str(invoice.invoice_date),
            "total_amount": str(invoice.total_amount),
        },
        severity="info",
        request=request,
    )
    return invoice


def update_line(
    line: VendorInvoiceLine,
    *,
    actor,
    membership=None,
    request=None,
    **data: Any,
) -> VendorInvoiceLine:
    """Навсозии сатр бо recalc-и ҳатмии ``amount`` ва ҷамъҳо. Танҳо ``draft``."""
    invoice = line.invoice
    ensure_invoice_editable(invoice)
    before = {"amount": str(line.amount), "quantity": str(line.quantity)}
    merged = {
        "cost_code": data.get("cost_code", line.cost_code_id),
        "wbs_node": data.get("wbs_node", line.wbs_node_id),
        "po_line": data.get("po_line", line.po_line_id),
        "contract_line": data.get("contract_line", line.contract_line_id),
        "goods_receipt_line": data.get("goods_receipt_line", line.goods_receipt_line_id),
        "description": data.get("description", line.description),
        "quantity": data.get("quantity", line.quantity),
        "unit_rate": data.get("unit_rate", line.unit_rate),
        "tax_percent": data.get("tax_percent", line.tax_percent),
    }
    resolved = _resolve_line_fields(invoice.company, invoice, merged)
    for field, value in resolved.items():
        setattr(line, field, value)
    recalc_line_amount(line)
    line.updated_by = actor
    line.bump_version()
    line.save()
    recalc_totals(invoice)
    _audit(
        "line_updated",
        line,
        entity_type=LINE_ENTITY,
        actor=actor,
        membership=membership,
        old=before,
        new={"amount": str(line.amount)},
        severity="info",
        request=request,
    )
    return line


def remove_line(line: VendorInvoiceLine, *, actor, membership=None, request=None) -> None:
    """Soft-delete-и сатр + recalc — танҳо дар ``draft``."""
    invoice = line.invoice
    ensure_invoice_editable(invoice)
    line.soft_delete(by=actor)
    recalc_totals(invoice)
    _audit(
        "line_deleted",
        line,
        entity_type=LINE_ENTITY,
        actor=actor,
        membership=membership,
        old={"amount": str(line.amount)},
        request=request,
    )


# =============================================================================
# Замимаҳо
# =============================================================================
def add_attachment(
    invoice: VendorInvoice, *, file, title: str = "", actor=None, membership=None, request=None
) -> InvoiceAttachment:
    """Скани ҳуҷҷат ба ҳисобнома. Ба ҳуҷҷати бекоршуда илова намешавад."""
    if invoice.status in CLOSING_STATUSES:
        raise err.BusinessRuleViolation(
            "Ба ҳисобномаи бекоршуда/радшуда замима илова намешавад.",
            details={"invoice_id": str(invoice.pk), "status": invoice.status},
        )
    file_object = _load(invoice.company, FileObject, file)
    if file_object is None:
        raise err.ValidationError("Файл ҳатмист.", details={"field": "file"})
    existing = (
        InvoiceAttachment.objects.for_company_id(invoice.company_id)
        .filter(invoice=invoice, file=file_object)
        .first()
    )
    if existing is not None:
        # Такрори дархост — на хато: ҳамон замимаро бармегардонем.
        return existing
    attachment = InvoiceAttachment.objects.create(
        company=invoice.company,
        invoice=invoice,
        file=file_object,
        title=(title or "")[:255],
        created_by=actor,
        updated_by=actor,
    )
    _audit(
        "created",
        attachment,
        entity_type=ATTACHMENT_ENTITY,
        actor=actor,
        membership=membership,
        new={"file": str(file_object.pk), "title": attachment.title},
        request=request,
    )
    return attachment


def remove_attachment(
    attachment: InvoiceAttachment, *, actor=None, membership=None, request=None
) -> None:
    attachment.soft_delete(by=actor)
    _audit(
        "deleted",
        attachment,
        entity_type=ATTACHMENT_ENTITY,
        actor=actor,
        membership=membership,
        old={"file": str(attachment.file_id)},
        request=request,
    )


# =============================================================================
# Гузаришҳо
# =============================================================================
def actual_cost_code(invoice: VendorInvoice) -> CostCode | None:
    """Коди хароҷоти САРЛАВҲА барои сатри ``actual``-и ledger.

    ***ЧАРО ЯК КОД, НА ҲАР САТР***

    ``ProjectCostTransaction`` барои ҳар манбаъ (``vendor_invoice``, ``pk``)
    ТАНҲО ЯК сатр дорад — маҳдудияти ``uq_cost_txn_company_source_basis`` маҳз
    ҳамин аст ва маҳз он ҳисоби дукаратаро мебандад. Тақсими нозук байни
    кодҳо кори ``CostAllocation`` аст, на кори сатри ledger.

    ***ЧАРО КОДИ БУЗУРГТАРИН САТР***

    Қоида дар ``services_costcodes.dominant_cost_code`` аст ва ЯГОНА нусха
    дорад: ҳамон қоида snapshot-и коди ӯҳдадории PO-ро низ месозад
    (``services_commitment.purchase_order_cost_code``). Кӯтоҳ: код бо ҶАМЪИ
    бузургтарини сатрҳо ғолиб мешавад, ҳангоми баробарӣ — коди алифбоӣ
    хурдтар.
    """
    return services_costcodes.dominant_cost_code(
        (line.cost_code, line.amount)
        for line in (
            VendorInvoiceLine.objects.for_company_id(invoice.company_id)
            .filter(invoice=invoice)
            .select_related("cost_code")
        )
    )


def _consume_commitment(invoice: VendorInvoice, *, membership, request=None) -> Decimal:
    """Ҳисобномаи ТАСДИҚШУДА ӯҳдадории манбаъро мисраф мекунад.

    *** ЧАРО ИН ҶО — ҶОНИ ЗИДДИ ҲИСОБИ ДУКАРАТА ***

    ``committed`` («ваъда додаем») ва ``actual`` («харҷ кардем») ду ченаки
    ҷудоянд, вале онҳо як ҳаётро тақсим мекунанд: то омадани ҳисобнома пул дар
    ваъда аст, пас аз он — дар хароҷот. То ин ислоҳ ваъда ТАНҲО ҳангоми
    бекоркунии PO кушода мешуд, яъне фармоиши муқаррарии пурра ҳисобномашуда
    ӯҳдадории худро абадӣ кушода нигоҳ медошт ва ҳар ҳисоботе, ки «ваъда +
    харҷ»-ро мебинад, ҳамон як пулро ДУ БОР мешумурд.

    *** СЕ ҚОИДАИ МАБЛАҒ ***

    1. **Ҳадди боло — ӯҳдадории КУШОДА** (``current − released``). Ҳисобномаи
       ЗИЁДАТӢ (аз фармоиш калонтар) набояд ӯҳдадориро ба МАНФӢ барад: он гоҳ
       буҷет пули аз ҳеҷ пайдошударо ҳамчун захира нишон медод.
    2. **Асъор бояд ЯКХЕЛА бошад.** Буридани 500 USD аз ӯҳдадории 500 TJS
       муқоисаи ду рақами бемаъност — ниг. ``services_cost``, блоки «ЧАРО ЯК
       АСЪОР ДАР v1».
    3. **Қисман иҷозат аст.** Ду ҳисобномаи нисфӣ дар маҷмӯъ маҳз ҳамон қадар
       озод мекунанд, ки як ҳисобномаи пурра — ҳеҷ гирдкунӣ ва ҳеҷ «боқимондаи
       овезон».

    Идемпотентӣ дар ``invoice.commitment_released_amount``: сатри ғайрисифр
    маънои «аллакай мисраф шуд» ва даъвати такрорӣ no-op мешавад.
    """
    if to_money(invoice.commitment_released_amount) > _ZERO:
        return _ZERO
    commitment = services_commitment.commitment_for_invoice(invoice)
    if commitment is None or commitment.currency != invoice.currency:
        return _ZERO
    if commitment.status == commitment.Status.CANCELLED:
        return _ZERO
    amount = min(to_money(invoice.total_amount), to_money(commitment.open_amount))
    if amount <= _ZERO:
        return _ZERO
    services_commitment.release(
        commitment,
        amount,
        f"vendor_invoice_approved:{invoice.number}",
        actor=membership.user,
        membership=membership,
        request=request,
    )
    invoice.commitment_released_amount = amount
    invoice.save(update_fields=["commitment_released_amount", "updated_at"])
    return amount


def _restore_commitment(
    invoice: VendorInvoice, *, membership, reason: str, request=None
) -> Decimal:
    """ҶУФТИ ҲАТМИИ ``_consume_commitment`` — сторнои ҳисобнома ваъдаро БОЗ мекунад.

    Бе ин, бекоркунии ҳисобнома пулро аз буҷет БЕРУН мебаровард: ``actual``
    сторно мешуд (``release_actual_for_invoice``), вале ӯҳдадорӣ пӯшида мемонд
    — яъне мол ҳанӯз лозим аст, пулаш ваъда шуда буд, ва акнун лоиҳа онро дар
    ҳеҷ як ченак намебинад.

    Маблағ МАҲЗ ҳамонест, ки сабт шуда буд (``commitment_released_amount``), на
    ҷамъи ҳисобнома: ҳисобномаи буришшуда камтар озод карда буд ва
    баргардонидани ҷамъи пурра ба ӯҳдадорӣ пули аз ҳеҷ пайдошуда медод.
    """
    amount = to_money(invoice.commitment_released_amount)
    if amount <= _ZERO:
        return _ZERO
    commitment = services_commitment.commitment_for_invoice(invoice)
    if commitment is None or commitment.status == commitment.Status.CANCELLED:
        # Ӯҳдадорӣ дигар нест (PO бекор шуд ва ҳама чиз аллакай кушода аст) —
        # сабтро тоза мекунем, то он абадан «қарзи барқарорнашуда» намонад.
        invoice.commitment_released_amount = _ZERO
        invoice.save(update_fields=["commitment_released_amount", "updated_at"])
        return _ZERO
    services_commitment.restore(
        commitment,
        min(amount, to_money(commitment.released_amount)),
        reason,
        actor=membership.user,
        membership=membership,
        request=request,
    )
    invoice.commitment_released_amount = _ZERO
    invoice.save(update_fields=["commitment_released_amount", "updated_at"])
    return amount


def submit_invoice(
    invoice: VendorInvoice, *, membership, reason: str = "", request=None
) -> VendorInvoice:
    """``draft -> submitted``; ҳар submit ДАВРИ НАВИ тасдиқ аст.

    Мутобиқат ҳамин ҷо ҲАМ давонда мешавад (бе блок): тасдиқкунанда бояд
    flag-ҳоро ПЕШ аз имзо бубинад, на пас аз он.
    """
    services_periods.ensure_open(invoice.company, invoice.invoice_date)
    old_status = _transition(invoice, _STATUS.SUBMITTED)
    recalc_totals(invoice)
    if invoice.total_amount <= _ZERO:
        raise err.InvoiceTotalInvalid(
            "Ҳисобномаи бе сатр (ҷамъи сифр) супорида намешавад.",
            details={"total_amount": str(invoice.total_amount)},
        )
    match(invoice)
    # Даври нави тасдиқ: қарорҳои даври пешина ҳамчун имзо ҳисоб намешаванд.
    services_approvals.reset_chain(
        invoice, document_type=ApprovalDocumentType.VENDOR_INVOICE, actor=membership.user
    )
    saved = _save_status(
        invoice,
        old_status,
        _STATUS.SUBMITTED,
        membership=membership,
        reason=reason,
        request=request,
    )
    # 7.9: огоҳинома ПАС аз commit — ниг. ``notifications.notify_after_commit``.
    finance_notifications.emit_invoice(
        saved, finance_events.INVOICE_APPROVAL_REQUIRED, actor=membership.user
    )
    return saved


def approve_invoice(
    invoice: VendorInvoice, *, membership, reason: str = "", request=None
) -> VendorInvoice:
    """``submitted/under_review/disputed -> approved`` бо мутобиқати ҲАТМӢ.

    Тартиб: давра -> ҷамъҳо -> мутобиқат -> блокҳо -> муҳаррики тасдиқ ->
    навишт. Блокҳо ПЕШ аз муҳаррик меистанд: имзои қадам ба ҳуҷҷате, ки барои
    over-invoice рад мешавад, набояд умуман сабт шавад.

    Занҷири бисёрқадама: агар ҳанӯз ҳамаи имзоҳо набошанд, ҳуҷҷат ба
    ``under_review`` мегузарад — ҳолати «дар кор аст» аз «нав супорида шуд»
    фарқ мекунад ва навбати тасдиқкунандаи дуюм аз рӯи он сохта мешавад.
    """
    services_periods.ensure_open(invoice.company, invoice.invoice_date)
    if invoice.status not in {_STATUS.SUBMITTED, _STATUS.UNDER_REVIEW, _STATUS.DISPUTED}:
        raise err.InvalidStatusTransition(
            details={
                "entity": ENTITY_TYPE,
                "from": invoice.status,
                "to": _STATUS.APPROVED,
                "allowed": sorted(INVOICE_TRANSITIONS.get(invoice.status, set())),
            }
        )
    recalc_totals(invoice)
    result = match(invoice)
    flags = result["match_flags"]

    if "missing_po" in flags:
        raise err.InvoiceMatchFailed(
            "Танзимот фармоиши хариди ҳатмиро талаб мекунад.",
            details={"reason": "require_po_for_invoice", "match_flags": flags},
        )
    if "over_invoice" in flags:
        raise err.InvoiceOverPo(
            details={
                "reason": "over_invoice",
                "match_flags": flags,
                "lines": result["lines"],
                "tolerance_percent": result["tolerance_percent"],
            }
        )

    policy = services_approvals.resolve_policy(
        invoice.company, ApprovalDocumentType.VENDOR_INVOICE, invoice.total_amount
    )
    if policy is not None:
        _decision, chain_complete = services_approvals.advance_chain(
            invoice,
            document_type=ApprovalDocumentType.VENDOR_INVOICE,
            policy=policy,
            approver_membership=membership,
            decision="approved",
            reason=reason,
            request=request,
        )
        if not chain_complete:
            if invoice.status == _STATUS.SUBMITTED:
                return _save_status(
                    invoice,
                    _STATUS.SUBMITTED,
                    _STATUS.UNDER_REVIEW,
                    membership=membership,
                    reason=reason,
                    request=request,
                )
            return invoice
    else:
        services_approvals.ensure_decision_guards(
            invoice,
            membership,
            settings_row=finance_settings(invoice.company),
        )

    old_status = _transition(invoice, _STATUS.APPROVED)
    saved = _save_status(
        invoice,
        old_status,
        _STATUS.APPROVED,
        membership=membership,
        reason=reason,
        request=request,
    )
    # *** ВАСЛ БА ДАФТАРИ ХАРОҶОТ — ниг. ``services_cost.actual_from_invoice`` ***
    #
    # Маҳз ин ду сатр «хароҷоти воқеӣ»-и лоиҳаро вуҷуд медиҳанд. Бе онҳо
    # ``actual``, EAC, VAC ва ҳамаи KPI-и роҳбарият дар ҳар tenant-и воқеӣ
    # АБАДАН сифр мемонанд: ledger-и хароҷот ба ҳеҷ ҳодиса васл набуд ва танҳо
    # аз seed ва тестҳо пур мешуд.
    #
    # Дар ҲАМОН транзаксия, на ``on_commit``: агар ҳисобнома тасдиқ шавад ва
    # процесс пеш аз сохтани сатри ledger биафтад, ҳуҷҷат «тасдиқшуда» мемонад,
    # вале буҷет пулро ҳеҷ гоҳ намебинад — ва ҳеҷ чиз ин ҳолатро ислоҳ
    # намекунад. ``actual_from_invoice`` ҳамзамон accrual-и GRN-ҳои ҳамин
    # ҳисобномаро сторно мекунад (ҳимоя аз ҳисоби дукарата).
    #
    # Идемпотентӣ дар ЛЕДЖЕР аст (``uq_cost_txn_company_source_basis`` +
    # ``for_source``): тасдиқи такрорӣ сатри дуюм намесозад.
    services_cost.actual_from_invoice(
        saved,
        cost_code=actual_cost_code(saved),
        actor=membership.user,
        membership=membership,
        request=request,
    )
    # *** ВА ҲАМОН ЛАҲЗА ВАЪДА МИСРАФ МЕШАВАД — ниг. ``_consume_commitment`` ***
    #
    # ``actual`` бе озодкунии ӯҳдадорӣ маънои он дошт, ки ҳамон як пул ҳам дар
    # «ваъда додаем» ҳам дар «харҷ кардем» мемонад. Дар ҲАМОН транзаксия ва
    # маҳз ПАС аз сатри ledger: тартиб муҳим аст, зеро озодкунӣ бе сатри
    # хароҷот пулро аз буҷет тамоман нест мекард.
    _consume_commitment(saved, membership=membership, request=request)
    # 7.9: маҳз ин ҷо, на дар шохаи «занҷир ҳанӯз тамом нашуд» — ҳуҷҷат он ҷо
    # ҳанӯз тасдиқ НАШУДААСТ.
    finance_notifications.emit_invoice(
        saved, finance_events.INVOICE_APPROVED, actor=membership.user
    )
    return saved


def reject_invoice(
    invoice: VendorInvoice, *, membership, reason: str, request=None
) -> VendorInvoice:
    """Рад бо сабаби ҲАТМӢ — вагарна муҳосиб намедонад чиро ислоҳ кунад."""
    value = _require_reason(reason, "reject")
    old_status = _transition(invoice, _STATUS.REJECTED)
    services_approvals.decide(
        invoice,
        document_type=ApprovalDocumentType.VENDOR_INVOICE,
        approver_membership=membership,
        decision="rejected",
        reason=value,
        request=request,
    )
    saved = _save_status(
        invoice, old_status, _STATUS.REJECTED, membership=membership, reason=value, request=request
    )
    # 7.9: сабаби рад дар audit мемонад ва ба payload намеравад (матни озод).
    finance_notifications.emit_invoice(
        saved, finance_events.INVOICE_REJECTED, actor=membership.user
    )
    return saved


def dispute_invoice(
    invoice: VendorInvoice, *, membership, reason: str, request=None
) -> VendorInvoice:
    """Баҳс бо сабаби ҲАТМӢ. Пардохт то ҳалли баҳс баста мешавад."""
    value = _require_reason(reason, "dispute")
    old_status = _transition(invoice, _STATUS.DISPUTED)
    return _save_status(
        invoice, old_status, _STATUS.DISPUTED, membership=membership, reason=value, request=request
    )


def cancel_invoice(
    invoice: VendorInvoice, *, membership, reason: str, request=None
) -> VendorInvoice:
    """Бекоркунӣ бо сабаби ҲАТМӢ; ҳисобномаи пардохтшуда бекор НАМЕШАВАД.

    Бекор кардани ҳуҷҷате, ки пул аз рӯи он рафтааст, пардохтро бе асос
    мемонд. Роҳи дуруст: сторнои пардохт -> баъд бекоркунӣ.
    """
    value = _require_reason(reason, "cancel")
    if invoice.paid_amount > _ZERO:
        raise err.BusinessRuleViolation(
            "Ҳисобномаи пардохтшуда бекор намешавад — аввал пардохтро сторно кунед.",
            details={
                "invoice_id": str(invoice.pk),
                "paid_amount": str(invoice.paid_amount),
                "reason": "invoice_has_payments",
            },
        )
    old_status = _transition(invoice, _STATUS.CANCELLED)
    saved = _save_status(
        invoice,
        old_status,
        _STATUS.CANCELLED,
        membership=membership,
        reason=value,
        request=request,
    )
    # СТОРНОИ ҲАТМӢ: ҳисобномаи бекоршуда набояд дар буҷет хароҷот монад.
    # Идемпотентӣ дар ``release_actual_for_invoice`` аст — ҳисобномаи
    # тасдиқнашуда ҳеҷ сатри ledger надорад ва даъват no-op мешавад.
    services_cost.release_actual_for_invoice(
        saved,
        reason=f"invoice_cancelled:{saved.number}:{value}"[:512],
        actor=membership.user,
        membership=membership,
        request=request,
    )
    # ВА ваъдаро БОЗ мекунад: сторнои хароҷот бе баргардонидани ӯҳдадорӣ пулро
    # аз ҳарду ченак нест мекард — ниг. ``_restore_commitment``.
    _restore_commitment(
        saved,
        membership=membership,
        reason=f"invoice_cancelled:{saved.number}:{value}"[:512],
        request=request,
    )
    return saved


def reopen_invoice(
    invoice: VendorInvoice, *, membership, reason: str = "", request=None
) -> VendorInvoice:
    """``submitted/rejected -> draft`` — барои ислоҳи ҳуҷҷат."""
    old_status = _transition(invoice, _STATUS.DRAFT)
    services_approvals.reset_chain(
        invoice, document_type=ApprovalDocumentType.VENDOR_INVOICE, actor=membership.user
    )
    return _save_status(
        invoice, old_status, _STATUS.DRAFT, membership=membership, reason=reason, request=request
    )


# =============================================================================
# Ҷамъбаст
# =============================================================================
def invoice_summary(invoice: VendorInvoice) -> dict[str, Any]:
    """Ҷамъбасти хондашаванда барои API — ҳамаи рақамҳо аз СЕРВЕР."""
    lines_total = (
        VendorInvoiceLine.objects.for_company_id(invoice.company_id)
        .filter(invoice=invoice)
        .aggregate(total=Sum("amount"))["total"]
        or _ZERO
    )
    return {
        "lines_total": str(to_money(lines_total)),
        "subtotal": str(invoice.subtotal),
        "tax_amount": str(invoice.tax_amount),
        "discount_amount": str(invoice.discount_amount),
        "total_amount": str(invoice.total_amount),
        "paid_amount": str(invoice.paid_amount),
        "outstanding_amount": str(invoice.outstanding_amount),
        "match_status": invoice.match_status,
        "match_flags": list(invoice.match_flags or []),
        "generated_at": timezone.now().isoformat(),
    }
