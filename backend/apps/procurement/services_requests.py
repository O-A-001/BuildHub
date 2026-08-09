"""Қабати service-и PR/RFQ/Quotation (Phase 6.5 — Agent P).

*** СЕ ҚОИДАИ ИН МОДУЛ ***

1. **Матритсаи гузариш дар ЯК ҷо.** submit/approve/reject/cancel/close ҳама
   аз ``_pr_transition`` мегузаранд — ҳамон дарси ``services_suppliers``:
   агар ҳар action қоидаи худро дошта бошад, яке ногузир ҳолати манъшударо
   мегузаронад.
2. **Ҷамъҳо танҳо server.** ``recalc_request_total`` ва ``recalc_quotation``
   ягона ҷоест, ки ``total_estimated``/``line_total``/``total`` менависад.
3. **Award concurrency-safe аст.** Даъваткунанда RFQ-ро зери қулф медорад
   (``locked_instance`` дар view); ин ҷо ҷамъи awarded дар ҳамон transaction
   санҷида мешавад ва CheckConstraint-и ``ck_rfq_line_awarded_within_qty``
   ҳимояи охирин дар сатҳи база аст.
"""

from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal
from functools import partial
from typing import Any

from django.db import transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err

from . import events, notifications, services_approvals, services_sequences, services_suppliers
from .models_foundation import ApprovalDocumentType, DocumentType
from .models_requests import (
    PurchaseRequest,
    PurchaseRequestLine,
    RequestForQuotation,
    RFQLine,
    RFQSupplier,
    SupplierQuotation,
    SupplierQuotationLine,
)

#: Slug-ҳои audit.
PR_ENTITY = "purchase_request"
RFQ_ENTITY = "rfq"
QUOTATION_ENTITY = "supplier_quotation"

_MONEY = Decimal("0.01")
_HUNDRED = Decimal("100")

#: Вазнҳои score-и муқоиса — ШАФФОФ: айнан ҳамин қиматҳо ба ҷавоби
#: comparison-endpoint дохил мешаванд, то интихоб ҳеҷ гоҳ «қуттии сиёҳ» набошад.
COMPARISON_WEIGHTS: dict[str, Decimal] = {
    "price": Decimal("0.5"),
    "delivery": Decimal("0.3"),
    "rating": Decimal("0.2"),
}
COMPARISON_FORMULA = (
    "score = 0.5*(min_total/total) + 0.3*(min_delivery_days/delivery_days) + 0.2*(rating/5)"
)


def _money(value: Decimal) -> Decimal:
    return value.quantize(_MONEY, rounding=ROUND_HALF_UP)


# =============================================================================
# PurchaseRequest: ҷамъ ва матритсаи гузариш
# =============================================================================
PR_TRANSITIONS: dict[str, set[str]] = {
    PurchaseRequest.Status.DRAFT: {
        PurchaseRequest.Status.SUBMITTED,
        PurchaseRequest.Status.IN_REVIEW,
        PurchaseRequest.Status.CANCELLED,
    },
    PurchaseRequest.Status.SUBMITTED: {
        PurchaseRequest.Status.APPROVED,
        PurchaseRequest.Status.REJECTED,
        PurchaseRequest.Status.CANCELLED,
    },
    PurchaseRequest.Status.IN_REVIEW: {
        PurchaseRequest.Status.APPROVED,
        PurchaseRequest.Status.REJECTED,
        PurchaseRequest.Status.CANCELLED,
    },
    PurchaseRequest.Status.APPROVED: {
        PurchaseRequest.Status.DRAFT,  # таҳрири сатр approval-ро бекор мекунад
        PurchaseRequest.Status.PARTIALLY_SOURCED,
        PurchaseRequest.Status.FULLY_SOURCED,
        PurchaseRequest.Status.CLOSED,
        PurchaseRequest.Status.CANCELLED,
    },
    PurchaseRequest.Status.PARTIALLY_SOURCED: {
        PurchaseRequest.Status.FULLY_SOURCED,
        PurchaseRequest.Status.CLOSED,
    },
    PurchaseRequest.Status.FULLY_SOURCED: {PurchaseRequest.Status.CLOSED},
    PurchaseRequest.Status.REJECTED: {
        PurchaseRequest.Status.DRAFT,
        PurchaseRequest.Status.CANCELLED,
    },
    PurchaseRequest.Status.CANCELLED: set(),
    PurchaseRequest.Status.CLOSED: set(),
}

#: Ҳолатҳое, ки дар онҳо таҳрири сатр ИҶОЗАТ аст. Барои submitted/in_review/
#: approved/rejected таҳрир ҳуҷҷатро ба draft бармегардонад (approval
#: invalidated — ошкоро, бо audit); барои ҳолатҳои дигар таҳрир манъ аст.
PR_LINE_EDITABLE: set[str] = {
    PurchaseRequest.Status.DRAFT,
    PurchaseRequest.Status.SUBMITTED,
    PurchaseRequest.Status.IN_REVIEW,
    PurchaseRequest.Status.APPROVED,
    PurchaseRequest.Status.REJECTED,
}


def recalc_request_total(request_doc: PurchaseRequest) -> Decimal:
    """``total_estimated`` = Σ quantity × estimated_price (сатрҳои бе нарх = 0)."""
    total = Decimal("0")
    for line in request_doc.lines.all():
        if line.estimated_price is not None:
            total += line.quantity * line.estimated_price
    request_doc.total_estimated = _money(total)
    request_doc.save(update_fields=["total_estimated", "updated_at"])
    return request_doc.total_estimated


def _pr_transition(request_doc: PurchaseRequest, new_status: str) -> str:
    old_status = request_doc.status
    allowed = PR_TRANSITIONS.get(old_status, set())
    if new_status not in allowed:
        raise err.PurchaseRequestTransitionInvalid(
            details={
                "entity": PR_ENTITY,
                "from": old_status,
                "to": new_status,
                "allowed": sorted(allowed),
            }
        )
    return old_status


def _pr_save_status(
    request_doc: PurchaseRequest,
    old_status: str,
    new_status: str,
    *,
    membership,
    reason: str = "",
    action: str | None = None,
    request: Any = None,
    extra_fields: list[str] | None = None,
) -> PurchaseRequest:
    request_doc.status = new_status
    request_doc.updated_by = membership.user
    request_doc.bump_version()
    fields = ["status", "updated_by", "row_version", "updated_at", *(extra_fields or [])]
    request_doc.save(update_fields=fields)
    audit.record(
        action or f"{PR_ENTITY}.{new_status}",
        company=request_doc.company,
        actor=membership.user,
        membership=membership,
        entity_type=PR_ENTITY,
        entity_id=request_doc.pk,
        entity_label=str(request_doc)[:255],
        old_values={"status": old_status},
        new_values={"status": new_status},
        reason=reason,
        severity="notice",
        request=request,
    )
    return request_doc


def create_purchase_request(
    company,
    *,
    actor,
    lines: list[dict[str, Any]],
    request: Any = None,
    **data: Any,
) -> PurchaseRequest:
    """PR-и нав бо рақами PR-YYYY-NNNNNN ва сатрҳо; ҷамъ server-ҳисоб."""
    number = services_sequences.allocate_number(company, DocumentType.PURCHASE_REQUEST)
    request_doc = PurchaseRequest.objects.create(
        company=company,
        number=number,
        created_by=actor,
        updated_by=actor,
        **data,
    )
    for line in lines:
        PurchaseRequestLine.objects.create(
            company=company,
            request=request_doc,
            created_by=actor,
            updated_by=actor,
            **line,
        )
    recalc_request_total(request_doc)
    audit.record(
        f"{PR_ENTITY}.created",
        company=company,
        actor=actor,
        entity_type=PR_ENTITY,
        entity_id=request_doc.pk,
        entity_label=number,
        new_values={"number": number, "lines": len(lines)},
        severity="notice",
        request=request,
    )
    return request_doc


def submit_request(
    request_doc: PurchaseRequest, *, membership, request: Any = None
) -> PurchaseRequest:
    """draft -> submitted (бе policy) ё in_review (бо policy аз рӯи ҷамъ).

    Ҷамъ ПЕШ аз интихоби сиёсат аз нав ҳисоб мешавад — сиёсати amount-based
    бояд маҳз ҳамон рақамеро бинад, ки тасдиқкунанда мебинад.
    """
    if not request_doc.lines.exists():
        raise err.PurchaseRequestTransitionInvalid(
            "Дархости бе сатр пешниҳод намешавад.",
            details={"request_id": str(request_doc.pk), "reason": "no_lines"},
        )
    total = recalc_request_total(request_doc)
    policy = services_approvals.resolve_policy(
        request_doc.company, ApprovalDocumentType.PURCHASE_REQUEST, total
    )
    new_status = PurchaseRequest.Status.IN_REVIEW if policy else PurchaseRequest.Status.SUBMITTED
    old_status = _pr_transition(request_doc, new_status)
    # Ҳар submit ДАВРИ НАВИ тасдиқ аст: қарорҳои даври пешина (аз ҷумла
    # rejected) soft-delete мешаванд, то занҷир аз сифр ҳисоб шавад.
    services_approvals.reset_chain(
        request_doc,
        document_type=ApprovalDocumentType.PURCHASE_REQUEST,
        actor=membership.user,
    )
    saved = _pr_save_status(
        request_doc,
        old_status,
        new_status,
        membership=membership,
        action=f"{PR_ENTITY}.submitted",
        request=request,
    )
    actor = membership.user
    # Рӯйдод танҳо ПАС АЗ commit — то ҳангоми rollback хабари дурӯғ наравад
    # (ҳамон қарордоди Phase 5; ҳарду қабат best-effort).
    transaction.on_commit(
        lambda: notifications.emit_purchase_request(saved, events.PR_SUBMITTED, actor=actor)
    )
    if new_status == PurchaseRequest.Status.IN_REVIEW:
        # Занҷири тасдиқ фаъол шуд — экран инро ҳамчун ҳодисаи ҷудогона мебинад.
        transaction.on_commit(
            lambda: notifications.emit_purchase_request(
                saved, events.PR_APPROVAL_REQUIRED, actor=actor
            )
        )
    return saved


def approve_request(
    request_doc: PurchaseRequest, *, membership, reason: str = "", request: Any = None
) -> PurchaseRequest:
    """submitted/in_review -> approved; бо policy аз занҷири қадамҳо мегузарад.

    Бо policy ҳар имзо тавассути ``advance_chain`` меравад: тасдиқкунанда
    бояд ба қадами навбатии кушода мувофиқ ояд ва ҳуҷҷат танҳо пас аз имзои
    ҲАМАИ қадамҳо approved мешавад (имзои мобайнӣ ҳолатро тағйир намедиҳад).
    Бе policy тасдиқи мустақим аст (иҷозати ``procurement.approve``-ро view
    кафолат медиҳад), вале guard-ҳои худ-тасдиқ/tenant ҲАМЕША иҷро мешаванд.
    """
    old_status = _pr_transition(request_doc, PurchaseRequest.Status.APPROVED)
    policy = services_approvals.resolve_policy(
        request_doc.company, ApprovalDocumentType.PURCHASE_REQUEST, request_doc.total_estimated
    )
    if policy is not None:
        _decision, chain_complete = services_approvals.advance_chain(
            request_doc,
            document_type=ApprovalDocumentType.PURCHASE_REQUEST,
            policy=policy,
            approver_membership=membership,
            decision="approved",
            reason=reason,
            request=request,
        )
        if not chain_complete:
            # Имзои қадам сабт шуд (audit дар decide); ҳуҷҷат то имзои
            # қадами охирин дар ҳамон ҳолат мемонад.
            return request_doc
    else:
        services_approvals.ensure_decision_guards(request_doc, membership)
    saved = _pr_save_status(
        request_doc,
        old_status,
        PurchaseRequest.Status.APPROVED,
        membership=membership,
        reason=reason,
        request=request,
    )
    actor = membership.user
    transaction.on_commit(
        lambda: notifications.emit_purchase_request(saved, events.PR_APPROVED, actor=actor)
    )
    return saved


def reject_request(
    request_doc: PurchaseRequest, *, membership, reason: str, request: Any = None
) -> PurchaseRequest:
    """submitted/in_review -> rejected; сабаб ҳатмист."""
    if not reason.strip():
        raise err.ValidationError(
            "Барои рад кардани дархост сабаб ҳатмист.",
            details={"field": "reason"},
        )
    old_status = _pr_transition(request_doc, PurchaseRequest.Status.REJECTED)
    policy = services_approvals.resolve_policy(
        request_doc.company, ApprovalDocumentType.PURCHASE_REQUEST, request_doc.total_estimated
    )
    if policy is not None:
        services_approvals.advance_chain(
            request_doc,
            document_type=ApprovalDocumentType.PURCHASE_REQUEST,
            policy=policy,
            approver_membership=membership,
            decision="rejected",
            reason=reason,
            request=request,
        )
    saved = _pr_save_status(
        request_doc,
        old_status,
        PurchaseRequest.Status.REJECTED,
        membership=membership,
        reason=reason,
        request=request,
    )
    actor = membership.user
    transaction.on_commit(
        lambda: notifications.emit_purchase_request(saved, events.PR_REJECTED, actor=actor)
    )
    return saved


def cancel_request(
    request_doc: PurchaseRequest, *, membership, reason: str, request: Any = None
) -> PurchaseRequest:
    """Бекоркунӣ бо сабаби ҳатмӣ; аз ҳолатҳои sourced дигар имкон надорад."""
    if not reason.strip():
        raise err.ValidationError(
            "Барои бекор кардани дархост сабаб ҳатмист.",
            details={"field": "reason"},
        )
    old_status = _pr_transition(request_doc, PurchaseRequest.Status.CANCELLED)
    request_doc.cancel_reason = reason
    return _pr_save_status(
        request_doc,
        old_status,
        PurchaseRequest.Status.CANCELLED,
        membership=membership,
        reason=reason,
        request=request,
        extra_fields=["cancel_reason"],
    )


def close_request(
    request_doc: PurchaseRequest, *, membership, reason: str = "", request: Any = None
) -> PurchaseRequest:
    old_status = _pr_transition(request_doc, PurchaseRequest.Status.CLOSED)
    return _pr_save_status(
        request_doc,
        old_status,
        PurchaseRequest.Status.CLOSED,
        membership=membership,
        reason=reason,
        request=request,
    )


def ensure_lines_editable(request_doc: PurchaseRequest) -> None:
    """Оё сатрҳои PR ҳоло таҳриршавандаанд? Вагарна 422."""
    if request_doc.status not in PR_LINE_EDITABLE:
        raise err.PurchaseRequestTransitionInvalid(
            "Сатрҳои дархост дар ин ҳолат таҳрир намешаванд.",
            details={"request_id": str(request_doc.pk), "status": request_doc.status},
        )


def apply_line_change(
    request_doc: PurchaseRequest, *, membership, request: Any = None
) -> PurchaseRequest:
    """Пас аз ҳар mutation-и сатр: ҷамъ аз нав + бозгашти ошкоро ба draft.

    Таҳрири сатр пас аз submit/approve маънои онро дорад, ки тасдиқи пешина
    дигар ба ҳуҷҷати ҷорӣ дахл надорад — ҳуҷҷат ба draft бармегардад ва ин
    дар audit бо ``approval_invalidated`` сабт мешавад (на хомӯшона).
    """
    recalc_request_total(request_doc)
    if request_doc.status == PurchaseRequest.Status.DRAFT:
        return request_doc
    old_status = request_doc.status
    return _pr_save_status(
        request_doc,
        old_status,
        PurchaseRequest.Status.DRAFT,
        membership=membership,
        action=f"{PR_ENTITY}.approval_invalidated",
        reason="line_changed",
        request=request,
    )


# =============================================================================
# RFQ
# =============================================================================
RFQ_AWARDABLE: set[str] = {
    RequestForQuotation.Status.RESPONSES_RECEIVED,
    RequestForQuotation.Status.EVALUATING,
}


def _rfq_invalid(rfq: RequestForQuotation, to_status: str, **details: Any) -> err.AppError:
    return err.RfqTransitionInvalid(
        details={"rfq_id": str(rfq.pk), "from": rfq.status, "to": to_status, **details}
    )


def _rfq_audit(
    rfq: RequestForQuotation,
    action: str,
    *,
    membership,
    old_status: str,
    reason: str = "",
    request: Any = None,
    new_values: dict | None = None,
) -> None:
    audit.record(
        f"{RFQ_ENTITY}.{action}",
        company=rfq.company,
        actor=membership.user,
        membership=membership,
        entity_type=RFQ_ENTITY,
        entity_id=rfq.pk,
        entity_label=str(rfq)[:255],
        old_values={"status": old_status},
        new_values=new_values or {"status": rfq.status},
        reason=reason,
        severity="notice",
        request=request,
    )


def create_rfq(
    company,
    *,
    actor,
    lines: list[dict[str, Any]],
    suppliers: list,
    request: Any = None,
    **data: Any,
) -> RequestForQuotation:
    """RFQ-и нав: рақам, сатрҳо ва даъвати таъминкунандагони УSABLE.

    Ҳар таъминкунанда аз дарвозаи ``ensure_supplier_usable`` мегузарад —
    блокшуда 422 медиҳад ва ҲЕҶ сатре сохта намешавад (transaction-и view).
    """
    for supplier in suppliers:
        services_suppliers.ensure_supplier_usable(supplier)
    number = services_sequences.allocate_number(company, DocumentType.RFQ)
    rfq = RequestForQuotation.objects.create(
        company=company,
        number=number,
        created_by=actor,
        updated_by=actor,
        **data,
    )
    for line in lines:
        RFQLine.objects.create(company=company, rfq=rfq, created_by=actor, updated_by=actor, **line)
    for supplier in suppliers:
        RFQSupplier.objects.create(
            company=company, rfq=rfq, supplier=supplier, created_by=actor, updated_by=actor
        )
    audit.record(
        f"{RFQ_ENTITY}.created",
        company=company,
        actor=actor,
        entity_type=RFQ_ENTITY,
        entity_id=rfq.pk,
        entity_label=number,
        new_values={"number": number, "lines": len(lines), "suppliers": len(suppliers)},
        severity="notice",
        request=request,
    )
    return rfq


def issue_rfq(rfq: RequestForQuotation, *, membership, request: Any = None) -> RequestForQuotation:
    """draft -> issued: санаи барориш сабт мешавад; сатр ва даъват ҳатмист."""
    if rfq.status != RequestForQuotation.Status.DRAFT:
        raise _rfq_invalid(rfq, RequestForQuotation.Status.ISSUED)
    if not rfq.lines.exists() or not rfq.suppliers.exists():
        raise _rfq_invalid(
            rfq, RequestForQuotation.Status.ISSUED, reason="lines_and_suppliers_required"
        )
    old_status = rfq.status
    rfq.status = RequestForQuotation.Status.ISSUED
    rfq.issue_date = timezone.localdate()
    rfq.updated_by = membership.user
    rfq.bump_version()
    rfq.save(update_fields=["status", "issue_date", "updated_by", "row_version", "updated_at"])
    _rfq_audit(rfq, "issued", membership=membership, old_status=old_status, request=request)
    actor = membership.user
    transaction.on_commit(lambda: notifications.emit_rfq(rfq, events.RFQ_ISSUED, actor=actor))
    return rfq


def record_response(
    rfq: RequestForQuotation,
    *,
    membership,
    supplier,
    quotation: SupplierQuotation | None = None,
    request: Any = None,
) -> RequestForQuotation:
    """Ҷавоби таъминкунанда: invited -> responded (+ нархнома submitted).

    Ҳолати RFQ: то ҷавоби ҳама — ``responses_pending``, пас аз ҷавоби охирин —
    ``responses_received``.
    """
    if rfq.status not in {
        RequestForQuotation.Status.ISSUED,
        RequestForQuotation.Status.RESPONSES_PENDING,
    }:
        raise _rfq_invalid(rfq, RequestForQuotation.Status.RESPONSES_RECEIVED)
    invitation = (
        RFQSupplier.objects.for_company(rfq.company).filter(rfq=rfq, supplier=supplier).first()
    )
    if invitation is None:
        raise err.ValidationError(
            "Таъминкунанда ба ин RFQ даъват нашудааст.",
            details={"supplier_id": str(supplier.pk), "rfq_id": str(rfq.pk)},
        )
    if quotation is not None:
        if quotation.rfq_id != rfq.pk or quotation.supplier_id != supplier.pk:
            raise err.QuotationInvalid(
                details={"quotation_id": str(quotation.pk), "rfq_id": str(rfq.pk)}
            )
        recalc_quotation(quotation)
        if quotation.status == SupplierQuotation.Status.DRAFT:
            quotation.status = SupplierQuotation.Status.SUBMITTED
            quotation.bump_version()
            quotation.save(update_fields=["status", "row_version", "updated_at"])
    if not invitation.responded:
        invitation.responded = True
        invitation.bump_version()
        invitation.save(update_fields=["responded", "row_version", "updated_at"])

    old_status = rfq.status
    pending = RFQSupplier.objects.for_company(rfq.company).filter(rfq=rfq, responded=False)
    rfq.status = (
        RequestForQuotation.Status.RESPONSES_RECEIVED
        if not pending.exists()
        else RequestForQuotation.Status.RESPONSES_PENDING
    )
    rfq.updated_by = membership.user
    rfq.bump_version()
    rfq.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
    _rfq_audit(
        rfq,
        "response_recorded",
        membership=membership,
        old_status=old_status,
        request=request,
        new_values={"status": rfq.status, "supplier_id": str(supplier.pk)},
    )
    if quotation is not None:
        actor = membership.user
        received = quotation
        transaction.on_commit(
            lambda: notifications.emit_quotation(received, events.QUOTATION_RECEIVED, actor=actor)
        )
    return rfq


def recalc_quotation(quotation: SupplierQuotation) -> Decimal:
    """``line_total`` = qty × price × (1 − тахфиф); ``total`` = Σ + андоз."""
    subtotal = Decimal("0")
    for line in quotation.lines.all():
        line_total = _money(
            line.quantity * line.unit_price * (Decimal("1") - line.discount_percent / _HUNDRED)
        )
        if line.line_total != line_total:
            line.line_total = line_total
            line.save(update_fields=["line_total", "updated_at"])
        subtotal += line_total
    total = _money(subtotal * (Decimal("1") + quotation.tax_percent / _HUNDRED))
    if quotation.total != total:
        quotation.total = total
        quotation.save(update_fields=["total", "updated_at"])
    return total


# =============================================================================
# Award: quotation(ҳо) -> PO draft
# =============================================================================
def award_rfq(
    rfq: RequestForQuotation,
    *,
    membership,
    selections: list[dict[str, Any]],
    warehouse,
    request: Any = None,
) -> list:
    """Award-и RFQ: интихоби сатрҳои нархнома, ҳимояи over-award, PO-и draft.

    ``rfq`` бояд аллакай зери қулф бошад (``locked_instance`` дар view) —
    ҳамин RFQ нуқтаи ягонаи серияикунонии award аст: ду award-и ҳамзамон
    паси ҳам мегузаранд ва дуюмӣ ҷамъи awarded-и наверо мебинад.

    Auto-award ҲЕҶ ГОҲ: ин функсия танҳо он чиро мегирад, ки одам интихоб
    кардааст (``selections``); endpoint-и comparison танҳо маълумот медиҳад.
    """
    if rfq.status not in RFQ_AWARDABLE:
        raise _rfq_invalid(rfq, RequestForQuotation.Status.AWARDED)
    if not selections:
        raise err.QuotationAwardInvalid(
            "Барои award ақаллан як сатри нархнома лозим аст.",
            details={"rfq_id": str(rfq.pk)},
        )

    quotation_lines: list[tuple[SupplierQuotationLine, Decimal]] = []
    award_per_rfq_line: dict[Any, Decimal] = {}
    # 【ЧАРО】кэши instance аз рӯи pk: ду selection ба ҲАМОН сатри нархнома
    # бояд як instance-ро бинанд, вагарна ``awarded_quantity +=`` ҳамдигарро
    # мепӯшонд (6 + 4 -> 4) ва ҳимояи over-award-и нархнома сӯрох мешуд.
    fetched_lines: dict[Any, SupplierQuotationLine] = {}
    award_per_quotation_line: dict[Any, Decimal] = {}
    for selection in selections:
        line = fetched_lines.get(selection["quotation_line"])
        if line is None:
            line = (
                SupplierQuotationLine.objects.for_company(rfq.company)
                .select_related("quotation__supplier", "rfq_line")
                .filter(pk=selection["quotation_line"], quotation__rfq=rfq)
                .first()
            )
        if line is None:
            raise err.QuotationAwardInvalid(
                "Сатри нархнома ба ин RFQ тааллуқ надорад.",
                details={"quotation_line": str(selection["quotation_line"])},
            )
        fetched_lines[selection["quotation_line"]] = line
        if line.quotation.status not in {
            SupplierQuotation.Status.SUBMITTED,
            SupplierQuotation.Status.SELECTED,
        }:
            raise err.QuotationAwardInvalid(
                "Танҳо нархномаи пешниҳодшуда award мешавад.",
                details={
                    "quotation_id": str(line.quotation_id),
                    "status": line.quotation.status,
                },
            )
        quantity = Decimal(str(selection.get("quantity") or line.quantity))
        if quantity <= 0:
            raise err.QuotationAwardInvalid(
                "Миқдори award бояд мусбат бошад.",
                details={"quotation_line": str(line.pk), "quantity": str(quantity)},
            )
        quotation_lines.append((line, quantity))
        key = line.rfq_line_id
        award_per_rfq_line[key] = award_per_rfq_line.get(key, Decimal("0")) + quantity
        award_per_quotation_line[line.pk] = (
            award_per_quotation_line.get(line.pk, Decimal("0")) + quantity
        )

    # Ҳимояи миқдори нархнома: award наметавонад аз миқдоре, ки таъминкунанда
    # ВОҚЕАН пешниҳод кардааст, зиёд бошад — вагарна PO бо нархи лоти хурд
    # барои ҳаҷми калон сохта мешуд.
    for line in fetched_lines.values():
        requested = award_per_quotation_line[line.pk]
        if line.awarded_quantity + requested > line.quantity:
            raise err.QuotationAwardInvalid(
                "Ҷамъи award аз миқдори пешниҳодшудаи нархнома мегузарад.",
                details={
                    "quotation_line": str(line.pk),
                    "offered_quantity": str(line.quantity),
                    "already_awarded": str(line.awarded_quantity),
                    "requested": str(requested),
                },
            )

    # Ҳимояи over-award: ҷамъи бурдҳои мавҷуда + нав <= миқдори сатри RFQ.
    for rfq_line_id, new_quantity in award_per_rfq_line.items():
        rfq_line = RFQLine.objects.for_company(rfq.company).get(pk=rfq_line_id)
        if rfq_line.awarded_quantity + new_quantity > rfq_line.quantity:
            raise err.QuotationAwardInvalid(
                "Ҷамъи award аз миқдори сатри RFQ мегузарад.",
                details={
                    "rfq_line": str(rfq_line_id),
                    "line_quantity": str(rfq_line.quantity),
                    "already_awarded": str(rfq_line.awarded_quantity),
                    "requested": str(new_quantity),
                },
            )

    # Ҳамааш дуруст — акнун навиштан (даъваткунанда transaction медорад).
    from . import services_orders  # import-и деринавақт: orders -> requests яктарафа

    orders = []
    by_supplier: dict[Any, list[tuple[SupplierQuotationLine, Decimal]]] = {}
    for line, quantity in quotation_lines:
        by_supplier.setdefault(line.quotation.supplier_id, []).append((line, quantity))

    for _supplier_id, picked in by_supplier.items():
        quotation = picked[0][0].quotation
        supplier = quotation.supplier
        services_suppliers.ensure_supplier_usable(supplier)
        order_lines = []
        for line, quantity in picked:
            rfq_line = line.rfq_line
            order_lines.append(
                {
                    "material": rfq_line.material,
                    "quantity": quantity,
                    "unit": rfq_line.unit,
                    "unit_price": line.unit_price,
                    "discount_percent": line.discount_percent,
                    "source_quotation_line": line,
                }
            )
        order = services_orders.create_purchase_order(
            rfq.company,
            actor=membership.user,
            lines=order_lines,
            supplier=supplier,
            warehouse=warehouse,
            currency=quotation.currency,
            tax_percent=quotation.tax_percent,
            payment_terms=quotation.payment_terms,
            source_rfq=rfq,
            request=request,
        )
        orders.append(order)

    for line, quantity in quotation_lines:
        line.awarded_quantity += quantity
        line.save(update_fields=["awarded_quantity", "updated_at"])
        if line.quotation.status != SupplierQuotation.Status.SELECTED:
            line.quotation.status = SupplierQuotation.Status.SELECTED
            line.quotation.bump_version()
            line.quotation.save(update_fields=["status", "row_version", "updated_at"])

    # 【ЧАРО】навсозии RFQLine аз рӯи ҷамъи АГРЕГАТШУДА ва бо хониши тоза:
    # ду selection метавонад ба ҲАМОН сатри RFQ равад, ва instance-ҳои
    # ҷудогонаи хотира ҳамдигарро мепӯшонданд (6 + 4 -> 4, на 10).
    for rfq_line_id, new_quantity in award_per_rfq_line.items():
        rfq_line = RFQLine.objects.for_company(rfq.company).get(pk=rfq_line_id)
        rfq_line.awarded_quantity += new_quantity
        rfq_line.save(update_fields=["awarded_quantity", "updated_at"])
        _apply_sourcing(rfq_line, new_quantity, membership=membership, request=request)

    # Нархномаҳои интихобнашудаи submitted ошкоро rejected мешаванд.
    SupplierQuotation.objects.for_company(rfq.company).filter(
        rfq=rfq, status=SupplierQuotation.Status.SUBMITTED
    ).update(status=SupplierQuotation.Status.REJECTED)

    old_status = rfq.status
    rfq.status = RequestForQuotation.Status.AWARDED
    rfq.updated_by = membership.user
    rfq.bump_version()
    rfq.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
    _rfq_audit(
        rfq,
        "awarded",
        membership=membership,
        old_status=old_status,
        request=request,
        new_values={"status": rfq.status, "orders": [str(order.pk) for order in orders]},
    )
    actor = membership.user
    # Ҳар нархномаи бурднок ЯК рӯйдод мегирад (на ҳар сатр): frontend аз рӯи
    # quotation_id сатрро нав мекунад ва такрор танҳо садо мебуд.
    awarded = {line.quotation.pk: line.quotation for line, _quantity in quotation_lines}
    for quotation in awarded.values():
        # ``partial`` ба ҷои lambda: қимат дар лаҳзаи САБТ баста мешавад, на
        # дар лаҳзаи иҷро — вагарна ҳамаи callback-ҳо нархномаи охиринро медиданд.
        transaction.on_commit(
            partial(notifications.emit_quotation, quotation, events.QUOTATION_AWARDED, actor=actor)
        )
    return orders


def _apply_sourcing(
    rfq_line: RFQLine, quantity: Decimal, *, membership, request: Any = None
) -> None:
    """Sourcing-и PR-и сарчашма: sourced_quantity + ҳолати partially/fully."""
    source_line = rfq_line.source_request_line
    if source_line is None:
        return
    source_line.sourced_quantity += quantity
    source_line.save(update_fields=["sourced_quantity", "updated_at"])
    request_doc = source_line.request
    if request_doc.status not in {
        PurchaseRequest.Status.APPROVED,
        PurchaseRequest.Status.PARTIALLY_SOURCED,
    }:
        return
    lines = list(request_doc.lines.all())
    fully = all(line.sourced_quantity >= line.quantity for line in lines)
    new_status = (
        PurchaseRequest.Status.FULLY_SOURCED if fully else PurchaseRequest.Status.PARTIALLY_SOURCED
    )
    if new_status == request_doc.status:
        return
    old_status = _pr_transition(request_doc, new_status)
    _pr_save_status(
        request_doc,
        old_status,
        new_status,
        membership=membership,
        action=f"{PR_ENTITY}.sourced",
        request=request,
    )


# =============================================================================
# Comparison — танҳо маълумот, ҳеҷ гоҳ auto-award
# =============================================================================
def build_comparison(rfq: RequestForQuotation) -> dict[str, Any]:
    """Ҷадвали муқоисаи нархномаҳо бо score-и ШАФФОФ.

    Формула ва вазнҳо ба ҷавоб дохил мешаванд, то қарор ҳамеша аз они одам
    бошад: endpoint ҳеҷ ҳолатеро тағйир намедиҳад.
    """
    quotations = list(
        SupplierQuotation.objects.for_company(rfq.company)
        .filter(
            rfq=rfq,
            status__in=[
                SupplierQuotation.Status.SUBMITTED,
                SupplierQuotation.Status.SELECTED,
            ],
        )
        .select_related("supplier")
        .prefetch_related("lines__rfq_line")
    )
    totals = [q.total for q in quotations if q.total > 0]
    delivery_days = [q.delivery_days for q in quotations if q.delivery_days]
    min_total = min(totals) if totals else None
    min_days = min(delivery_days) if delivery_days else None

    rows: list[dict[str, Any]] = []
    for quotation in quotations:
        price_score = (
            (min_total / quotation.total) if min_total and quotation.total > 0 else Decimal("0")
        )
        delivery_score = (
            (Decimal(min_days) / Decimal(quotation.delivery_days))
            if min_days and quotation.delivery_days
            else Decimal("0")
        )
        rating = quotation.supplier.rating
        rating_score = (rating / Decimal("5")) if rating is not None else Decimal("0")
        score = (
            COMPARISON_WEIGHTS["price"] * price_score
            + COMPARISON_WEIGHTS["delivery"] * delivery_score
            + COMPARISON_WEIGHTS["rating"] * rating_score
        )
        rows.append(
            {
                "quotation_id": str(quotation.pk),
                "supplier_id": str(quotation.supplier_id),
                "supplier_name": str(quotation.supplier),
                "status": quotation.status,
                "currency": quotation.currency,
                "total": str(quotation.total),
                "delivery_days": quotation.delivery_days,
                "payment_terms": quotation.payment_terms,
                "supplier_rating": str(rating) if rating is not None else None,
                "scores": {
                    "price": str(price_score.quantize(Decimal("0.0001"))),
                    "delivery": str(delivery_score.quantize(Decimal("0.0001"))),
                    "rating": str(rating_score.quantize(Decimal("0.0001"))),
                },
                "score": str(score.quantize(Decimal("0.0001"))),
                "lines": [
                    {
                        "rfq_line": str(line.rfq_line_id),
                        "quantity": str(line.quantity),
                        "unit_price": str(line.unit_price),
                        "discount_percent": str(line.discount_percent),
                        "line_total": str(line.line_total),
                    }
                    for line in quotation.lines.all()
                ],
            }
        )
    rows.sort(key=lambda row: Decimal(row["score"]), reverse=True)
    return {
        "rfq_id": str(rfq.pk),
        "rfq_number": rfq.number,
        "status": rfq.status,
        "formula": COMPARISON_FORMULA,
        "weights": {key: str(value) for key, value in COMPARISON_WEIGHTS.items()},
        "auto_award": False,
        "rows": rows,
    }
