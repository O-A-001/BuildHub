"""Қабати service-и фармоиши харид (Phase 6.6 — қисми PO, Agent P).

*** ҶАМЪҲО ФАҚАТ SERVER ***

``recalc_order_totals`` ягона ҷоест, ки ``subtotal``/``discount_amount``/
``tax_amount``/``total_amount``-ро менависад. Клиент total намефиристад —
serializer-ҳо ин майдонҳоро надоранд; агар клиент бо вуҷуди ин total-ро дар
payload гузорад ва он бо ҳисоби сервер нахонад — 422
``purchase_order_total_mismatch`` (``verify_client_totals``).

*** МАТРИТСАИ ГУЗАРИШ ДАР ЯК ҶО ***

Ҳамон дарси ``services_suppliers``/``services_requests``: submit/approve/
issue/cancel ҳама аз ``_po_transition`` мегузаранд; гузариши нодуруст 422
``purchase_order_transition_invalid`` медиҳад.

*** ISSUED ТАНҲО БО AMENDMENT ТАҒЙИР МЕЁБАД ***

``ensure_order_editable`` ҳар таҳрири мустақими PO-и ғайри-draft-ро мебандад;
барои issued паём ошкоро ба amendment ишора мекунад. ``amend_order`` snapshot-и
пеш/баъдро худи сервер месозад — клиент танҳо қиматҳои навро медиҳад.
"""

from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from django.db import transaction
from django.db.models import Max
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.finance import services_commitment as finance_commitment
from apps.permissions.services import authz

from . import events, notifications, services_approvals, services_sequences, services_suppliers
from .models_foundation import ApprovalDocumentType, DocumentType
from .models_orders import PurchaseOrder, PurchaseOrderAmendment, PurchaseOrderLine

#: Slug-и audit барои PO.
PO_ENTITY = "purchase_order"

#: Иҷозати тасдиқи молиявӣ — ҳамон коде, ки view барои action-и approve
#: талаб мекунад (такрори қасдан: service ба view вобаста намешавад).
APPROVE_PERMISSION = "procurement.approve"

_MONEY = Decimal("0.01")
_HUNDRED = Decimal("100")

#: Майдонҳои header, ки amendment иваз карда метавонад.
AMENDABLE_HEADER_FIELDS: set[str] = {"delivery_terms", "payment_terms"}
#: Майдонҳои сатр, ки amendment иваз карда метавонад.
AMENDABLE_LINE_FIELDS: set[str] = {"quantity", "unit_price", "discount_percent"}

#: Калидҳои ҷамъ, ки клиент фиристода метавонад (вале ҳеҷ гоҳ сарчашма нест).
_CLIENT_TOTAL_KEYS = ("subtotal", "discount_amount", "tax_amount", "total_amount")

PO_TRANSITIONS: dict[str, set[str]] = {
    PurchaseOrder.Status.DRAFT: {
        PurchaseOrder.Status.SUBMITTED,
        PurchaseOrder.Status.CANCELLED,
    },
    PurchaseOrder.Status.SUBMITTED: {
        PurchaseOrder.Status.APPROVED,
        PurchaseOrder.Status.DRAFT,
        PurchaseOrder.Status.CANCELLED,
    },
    PurchaseOrder.Status.APPROVED: {
        PurchaseOrder.Status.ISSUED,
        PurchaseOrder.Status.CANCELLED,
    },
    PurchaseOrder.Status.ISSUED: {
        PurchaseOrder.Status.PARTIALLY_DELIVERED,
        PurchaseOrder.Status.DELIVERED,
        PurchaseOrder.Status.CLOSED,
        PurchaseOrder.Status.CANCELLED,
    },
    PurchaseOrder.Status.PARTIALLY_DELIVERED: {
        PurchaseOrder.Status.DELIVERED,
        PurchaseOrder.Status.CLOSED,
    },
    PurchaseOrder.Status.DELIVERED: {PurchaseOrder.Status.CLOSED},
    PurchaseOrder.Status.CLOSED: set(),
    PurchaseOrder.Status.CANCELLED: set(),
}

#: Ҳолатҳое, ки интиқоли таъминкунанда қабул мешавад.
DELIVERY_ALLOWED_STATUSES: set[str] = {
    PurchaseOrder.Status.ISSUED,
    PurchaseOrder.Status.PARTIALLY_DELIVERED,
}


def _money(value: Decimal) -> Decimal:
    return value.quantize(_MONEY, rounding=ROUND_HALF_UP)


def _po_transition(order: PurchaseOrder, new_status: str) -> str:
    old_status = order.status
    allowed = PO_TRANSITIONS.get(old_status, set())
    if new_status not in allowed:
        raise err.PurchaseOrderTransitionInvalid(
            details={
                "entity": PO_ENTITY,
                "from": old_status,
                "to": new_status,
                "allowed": sorted(allowed),
            }
        )
    return old_status


def _po_save_status(
    order: PurchaseOrder,
    old_status: str,
    new_status: str,
    *,
    membership,
    reason: str = "",
    action: str | None = None,
    request: Any = None,
    extra_fields: list[str] | None = None,
) -> PurchaseOrder:
    order.status = new_status
    order.updated_by = membership.user
    order.bump_version()
    fields = ["status", "updated_by", "row_version", "updated_at", *(extra_fields or [])]
    order.save(update_fields=fields)
    audit.record(
        action or f"{PO_ENTITY}.{new_status}",
        company=order.company,
        actor=membership.user,
        membership=membership,
        entity_type=PO_ENTITY,
        entity_id=order.pk,
        entity_label=str(order)[:255],
        old_values={"status": old_status},
        new_values={"status": new_status},
        reason=reason,
        severity="notice",
        request=request,
    )
    return order


# =============================================================================
# Ҷамъҳо
# =============================================================================
def recalc_order_totals(order: PurchaseOrder) -> PurchaseOrder:
    """Ҷамъҳои PO аз сатрҳо: subtotal, тахфиф, андоз, ҷамъи умумӣ."""
    subtotal = Decimal("0")
    net = Decimal("0")
    for line in order.lines.all():
        gross = _money(line.quantity * line.unit_price)
        line_total = _money(
            line.quantity * line.unit_price * (Decimal("1") - line.discount_percent / _HUNDRED)
        )
        if line.line_total != line_total:
            line.line_total = line_total
            line.save(update_fields=["line_total", "updated_at"])
        subtotal += gross
        net += line_total
    order.subtotal = _money(subtotal)
    order.discount_amount = _money(subtotal - net)
    order.tax_amount = _money(net * order.tax_percent / _HUNDRED)
    order.total_amount = _money(net + order.tax_amount)
    order.save(
        update_fields=["subtotal", "discount_amount", "tax_amount", "total_amount", "updated_at"]
    )
    return order


def verify_client_totals(order: PurchaseOrder, raw_data: Any) -> None:
    """Клиент total фиристодааст? Бо ҳисоби сервер муқоиса — нохонӣ 422.

    Client total ҳеҷ гоҳ ҚАБУЛ намешавад (serializer майдонашро надорад);
    ин санҷиш танҳо номувофиқатии ошкороро барои клиент сурх мекунад, то
    фарқи ҳисоби ду тараф хомӯшона гум нашавад.
    """
    if not isinstance(raw_data, dict):
        return
    for key in _CLIENT_TOTAL_KEYS:
        if key not in raw_data or raw_data[key] in (None, ""):
            continue
        try:
            client_value = Decimal(str(raw_data[key]))
        except ArithmeticError:
            raise err.PurchaseOrderTotalMismatch(
                details={"field": key, "received": str(raw_data[key])}
            ) from None
        server_value = getattr(order, key)
        if client_value != server_value:
            raise err.PurchaseOrderTotalMismatch(
                details={
                    "field": key,
                    "client": str(client_value),
                    "server": str(server_value),
                }
            )


# =============================================================================
# Сохтан ва гузаришҳо
# =============================================================================
def create_purchase_order(
    company,
    *,
    actor,
    lines: list[dict[str, Any]],
    request: Any = None,
    **data: Any,
) -> PurchaseOrder:
    """PO-и нав бо рақами PO-YYYY-NNNNNN; ҷамъҳо фавран server-ҳисоб."""
    number = services_sequences.allocate_number(company, DocumentType.PURCHASE_ORDER)
    order = PurchaseOrder.objects.create(
        company=company,
        number=number,
        created_by=actor,
        updated_by=actor,
        **data,
    )
    for line in lines:
        PurchaseOrderLine.objects.create(
            company=company, order=order, created_by=actor, updated_by=actor, **line
        )
    recalc_order_totals(order)
    audit.record(
        f"{PO_ENTITY}.created",
        company=company,
        actor=actor,
        entity_type=PO_ENTITY,
        entity_id=order.pk,
        entity_label=number,
        new_values={"number": number, "lines": len(lines), "total": str(order.total_amount)},
        severity="notice",
        request=request,
    )
    return order


def submit_order(order: PurchaseOrder, *, membership, request: Any = None) -> PurchaseOrder:
    """draft -> submitted: сатр ҳатмист, таъминкунанда usable, ҷамъ нав."""
    if not order.lines.exists():
        raise err.PurchaseOrderTransitionInvalid(
            "Фармоиши бе сатр пешниҳод намешавад.",
            details={"order_id": str(order.pk), "reason": "no_lines"},
        )
    old_status = _po_transition(order, PurchaseOrder.Status.SUBMITTED)
    services_suppliers.ensure_supplier_usable(order.supplier)
    recalc_order_totals(order)
    # Ҳар submit ДАВРИ НАВИ тасдиқ аст — қарорҳои даври пешина soft-delete.
    services_approvals.reset_chain(
        order,
        document_type=ApprovalDocumentType.PURCHASE_ORDER,
        actor=membership.user,
    )
    saved = _po_save_status(
        order,
        old_status,
        PurchaseOrder.Status.SUBMITTED,
        membership=membership,
        request=request,
    )
    actor = membership.user
    # submitted = «тасдиқ лозим аст» — ҳамон рӯйдоди §18.7; пас аз commit.
    transaction.on_commit(
        lambda: notifications.emit_purchase_order(saved, events.PO_APPROVAL_REQUIRED, actor=actor)
    )
    return saved


def approve_order(
    order: PurchaseOrder, *, membership, reason: str = "", request: Any = None
) -> PurchaseOrder:
    """submitted -> approved; policy-и PO аз рӯи total_amount интихоб мешавад.

    Бо policy ҳар имзо тавассути ``advance_chain`` меравад: тасдиқкунанда
    бояд ба қадами навбатии кушода мувофиқ ояд; ҳуҷҷат танҳо пас аз имзои
    ҲАМАИ қадамҳо approved мешавад. Бе policy — тасдиқи мустақим (иҷозати
    ``procurement.approve``-ро view кафолат медиҳад), вале guard-ҳои
    худ-тасдиқ/tenant ҲАМЕША иҷро мешаванд.
    """
    old_status = _po_transition(order, PurchaseOrder.Status.APPROVED)
    policy = services_approvals.resolve_policy(
        order.company, ApprovalDocumentType.PURCHASE_ORDER, order.total_amount
    )
    if policy is not None:
        _decision, chain_complete = services_approvals.advance_chain(
            order,
            document_type=ApprovalDocumentType.PURCHASE_ORDER,
            policy=policy,
            approver_membership=membership,
            decision="approved",
            reason=reason,
            request=request,
        )
        if not chain_complete:
            # Имзои қадам сабт шуд (audit дар decide); PO то имзои қадами
            # охирин submitted мемонад.
            return order
    else:
        services_approvals.ensure_decision_guards(order, membership)
    saved = _po_save_status(
        order,
        old_status,
        PurchaseOrder.Status.APPROVED,
        membership=membership,
        reason=reason,
        request=request,
    )
    # PO-и тасдиқшуда ӯҳдадории лоиҳа месозад (Phase 7.4). Дар ҲАМОН
    # транзаксия, на `on_commit`: вагарна тирезае мемонд, ки дар он PO
    # тасдиқшуда аст, вале буҷет пули ваъдашударо намебинад.
    finance_commitment.sync_purchase_order_commitment(
        saved, actor=membership.user, membership=membership, request=request
    )
    actor = membership.user
    transaction.on_commit(
        lambda: notifications.emit_purchase_order(saved, events.PO_APPROVED, actor=actor)
    )
    return saved


def issue_order(order: PurchaseOrder, *, membership, request: Any = None) -> PurchaseOrder:
    """approved -> issued: аз ин лаҳза ҳуҷҷат берун рафт — тағйир танҳо amendment."""
    old_status = _po_transition(order, PurchaseOrder.Status.ISSUED)
    services_suppliers.ensure_supplier_usable(order.supplier)
    order.issued_at = timezone.now()
    saved = _po_save_status(
        order,
        old_status,
        PurchaseOrder.Status.ISSUED,
        membership=membership,
        request=request,
        extra_fields=["issued_at"],
    )
    # Идемпотентӣ: агар approve аллакай ӯҳдадорӣ сохта бошад, ҳамон сатр
    # бармегардад — ҳисоби дукарата номумкин аст (Phase 7.4).
    finance_commitment.sync_purchase_order_commitment(
        saved, actor=membership.user, membership=membership, request=request
    )
    actor = membership.user
    transaction.on_commit(
        lambda: notifications.emit_purchase_order(saved, events.PO_ISSUED, actor=actor)
    )
    return saved


def cancel_order(
    order: PurchaseOrder, *, membership, reason: str, request: Any = None
) -> PurchaseOrder:
    """Бекоркунӣ бо сабаби ҳатмӣ."""
    if not reason.strip():
        raise err.ValidationError(
            "Барои бекор кардани фармоиш сабаб ҳатмист.",
            details={"field": "reason"},
        )
    old_status = _po_transition(order, PurchaseOrder.Status.CANCELLED)
    order.cancel_reason = reason
    saved = _po_save_status(
        order,
        old_status,
        PurchaseOrder.Status.CANCELLED,
        membership=membership,
        reason=reason,
        request=request,
        extra_fields=["cancel_reason"],
    )
    # Бекоркунӣ ӯҳдадории лоиҳаро ПУРРА озод мекунад (Phase 7.4).
    finance_commitment.release_purchase_order_commitment(
        saved, reason=reason, actor=membership.user, membership=membership, request=request
    )
    return saved


# =============================================================================
# Таҳрир ва amendment
# =============================================================================
def ensure_order_editable(order: PurchaseOrder) -> None:
    """Таҳрири мустақим танҳо дар draft; issued ошкоро ба amendment мефиристад."""
    if order.status == PurchaseOrder.Status.DRAFT:
        return
    if order.status in {
        PurchaseOrder.Status.ISSUED,
        PurchaseOrder.Status.PARTIALLY_DELIVERED,
        PurchaseOrder.Status.DELIVERED,
    }:
        raise err.BusinessRuleViolation(
            "Фармоиши issued танҳо тавассути amendment тағйир меёбад.",
            details={
                "order_id": str(order.pk),
                "status": order.status,
                "reason": "purchase_order_issued_requires_amendment",
            },
        )
    raise err.BusinessRuleViolation(
        "Фармоиш дар ин ҳолат мустақим таҳрир намешавад.",
        details={
            "order_id": str(order.pk),
            "status": order.status,
            "reason": "purchase_order_not_editable",
        },
    )


#: Ҳудуди қиматҳои сатр барои amendment: (min, max_inclusive|None, decimal_places).
_AMEND_LINE_LIMITS: dict[str, tuple[Decimal, Decimal | None, int]] = {
    "quantity": (Decimal("0.001"), None, 3),
    "unit_price": (Decimal("0"), None, 4),
    "discount_percent": (Decimal("0"), Decimal("100"), 2),
}


def _amend_line_value(field: str, raw: Any) -> Decimal:
    """Қимати сатри amendment: Decimal-и дуруст, дар ҳудуд, бе аниқии зиёдатӣ.

    Пеш аз ин ислоҳ ``Decimal(str(raw))`` бе ҳимоя буд: матни вайрон 500
    медод, қимати манфӣ то IntegrityError-и constraint мерасид ва аниқии
    зиёдатӣ ҳангоми save хомӯшона бо rounding-и дигар мудаввар мешуд.
    """
    try:
        value = Decimal(str(raw))
    except ArithmeticError:
        raise err.ValidationError(
            "Қимати сатри amendment рақами дуруст нест.",
            details={"field": f"lines.{field}", "received": str(raw)},
        ) from None
    if not value.is_finite():
        raise err.ValidationError(
            "Қимати сатри amendment рақами дуруст нест.",
            details={"field": f"lines.{field}", "received": str(raw)},
        )
    minimum, maximum, places = _AMEND_LINE_LIMITS[field]
    exponent = value.as_tuple().exponent
    if isinstance(exponent, int) and -exponent > places:
        raise err.ValidationError(
            "Аниқии қимат аз ҳадди майдон зиёд аст.",
            details={"field": f"lines.{field}", "max_decimal_places": places},
        )
    if value < minimum or (maximum is not None and value > maximum):
        raise err.ValidationError(
            "Қимати сатри amendment берун аз ҳудуди иҷозатшуда аст.",
            details={
                "field": f"lines.{field}",
                "min": str(minimum),
                "max": str(maximum) if maximum is not None else None,
                "received": str(value),
            },
        )
    return value


def amend_order(
    order: PurchaseOrder,
    *,
    membership,
    reason: str,
    header_changes: dict[str, Any] | None = None,
    line_changes: list[dict[str, Any]] | None = None,
    request: Any = None,
) -> PurchaseOrderAmendment:
    """Тағйири расмии PO-и issued: сабаб + snapshot-и пеш/баъд + recalc.

    ``changes`` = ``{"before": {...}, "after": {...}}`` — ҳарду тарафро худи
    сервер аз ҳолати воқеӣ месозад, то snapshot ҳеҷ гоҳ бо гуфтаи клиент
    фарқ накунад.

    *** ДАРВОЗАИ RE-APPROVAL ***  Агар amendment ҷамъи фармоишро БОЛО барад
    ва ҷамъи нав зери сиёсати тасдиқи PO афтад, тағйир танҳо аз дасти
    соҳиби ``procurement.approve`` мегузарад ва ҳамчун қарори тасдиқ сабт
    мешавад (``approved_by`` + ApprovalDecision) — вагарна amendment роҳи
    гурез аз ҳадди сиёсат мебуд: тасдиқ дар 100, amendment то 999 000.
    """
    if order.status != PurchaseOrder.Status.ISSUED:
        raise err.BusinessRuleViolation(
            "Amendment танҳо барои фармоиши issued аст.",
            details={"order_id": str(order.pk), "status": order.status},
        )
    if not reason.strip():
        raise err.ValidationError(
            "Барои amendment сабаб ҳатмист.",
            details={"field": "reason"},
        )
    header_changes = header_changes or {}
    line_changes = line_changes or []
    unknown = set(header_changes) - AMENDABLE_HEADER_FIELDS
    if unknown:
        raise err.ValidationError(
            "Ин майдонҳои header тавассути amendment тағйир намеёбанд.",
            details={"fields": sorted(unknown), "allowed": sorted(AMENDABLE_HEADER_FIELDS)},
        )

    old_total = order.total_amount
    before: dict[str, Any] = {"total_amount": str(old_total)}
    after: dict[str, Any] = {}
    for field, value in header_changes.items():
        before[field] = getattr(order, field)
        setattr(order, field, value)
        after[field] = value

    before_lines: list[dict[str, Any]] = []
    after_lines: list[dict[str, Any]] = []
    for change in line_changes:
        line_id = change.get("id")
        if not line_id:
            # Бе ин санҷиш ``change["id"]`` KeyError -> 500 медод.
            raise err.ValidationError(
                "Сатри amendment калиди id надорад.",
                details={"field": "lines.id"},
            )
        unknown_line_fields = set(change) - AMENDABLE_LINE_FIELDS - {"id"}
        if unknown_line_fields:
            raise err.ValidationError(
                "Ин майдонҳои сатр тавассути amendment тағйир намеёбанд.",
                details={
                    "fields": sorted(unknown_line_fields),
                    "allowed": sorted(AMENDABLE_LINE_FIELDS),
                },
            )
        line = (
            PurchaseOrderLine.objects.for_company(order.company)
            .filter(pk=line_id, order=order)
            .first()
        )
        if line is None:
            raise err.ValidationError(
                "Сатр ба ин фармоиш тааллуқ надорад.",
                details={"line_id": str(line_id)},
            )
        snapshot_before = {"id": str(line.pk)}
        snapshot_after = {"id": str(line.pk)}
        touched = []
        for field in AMENDABLE_LINE_FIELDS:
            if field not in change or change[field] is None:
                continue
            new_value = _amend_line_value(field, change[field])
            snapshot_before[field] = str(getattr(line, field))
            snapshot_after[field] = str(new_value)
            setattr(line, field, new_value)
            touched.append(field)
        if touched:
            line.updated_by = membership.user
            line.bump_version()
            line.save(update_fields=[*touched, "updated_by", "row_version", "updated_at"])
            before_lines.append(snapshot_before)
            after_lines.append(snapshot_after)
    if before_lines:
        before["lines"] = before_lines
        after["lines"] = after_lines

    if header_changes:
        order.updated_by = membership.user
        order.bump_version()
        order.save(
            update_fields=[
                *header_changes.keys(),
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )
    recalc_order_totals(order)
    after["total_amount"] = str(order.total_amount)

    # Дарвозаи re-approval: болобарии маблағ, ки зери сиёсати тасдиқ меафтад,
    # танҳо аз дасти соҳиби procurement.approve мегузарад ва сабт мешавад.
    approved_by = None
    if order.total_amount > old_total:
        policy = services_approvals.resolve_policy(
            order.company, ApprovalDocumentType.PURCHASE_ORDER, order.total_amount
        )
        if policy is not None:
            if not authz.has_permission(membership, APPROVE_PERMISSION):
                raise err.PermissionDenied(
                    "Amendment-и болобарандаи маблағ тасдиқи такрорӣ мехоҳад "
                    f"({APPROVE_PERMISSION}).",
                    details={
                        "reason": "amendment_requires_reapproval",
                        "old_total": str(old_total),
                        "new_total": str(order.total_amount),
                        "required_permission": APPROVE_PERMISSION,
                    },
                )
            # decide guard-ҳои худ-тасдиқ/tenant-ро месанҷад ва қарорро дар
            # ledger-и тасдиқ сабт мекунад (idempotent барои ҳамон approver).
            services_approvals.decide(
                order,
                document_type=ApprovalDocumentType.PURCHASE_ORDER,
                approver_membership=membership,
                decision="approved",
                reason=f"amendment: {reason}",
                request=request,
            )
            approved_by = membership.user

    # Пас аз дарвозаи re-approval: ӯҳдадории лоиҳа ба маблағи нав ислоҳ
    # мешавад (adjustment, на сатри нав) — Phase 7.4.
    finance_commitment.sync_purchase_order_commitment(
        order, actor=membership.user, membership=membership, request=request
    )

    sequence = (
        PurchaseOrderAmendment.objects.for_company(order.company)
        .filter(order=order)
        .aggregate(Max("sequence"))["sequence__max"]
        or 0
    ) + 1
    amendment = PurchaseOrderAmendment.objects.create(
        company=order.company,
        order=order,
        sequence=sequence,
        reason=reason,
        changes={"before": before, "after": after},
        approved_by=approved_by,
        created_by=membership.user,
        updated_by=membership.user,
    )
    audit.record(
        f"{PO_ENTITY}.amended",
        company=order.company,
        actor=membership.user,
        membership=membership,
        entity_type=PO_ENTITY,
        entity_id=order.pk,
        entity_label=str(order)[:255],
        old_values=before,
        new_values=after,
        reason=reason,
        severity="notice",
        request=request,
    )
    return amendment


def ensure_delivery_allowed(order: PurchaseOrder) -> None:
    """Интиқол танҳо ба фармоиши issued/partially_delivered қабул мешавад."""
    if order.status not in DELIVERY_ALLOWED_STATUSES:
        raise err.BusinessRuleViolation(
            "Интиқол танҳо барои фармоиши issued қабул мешавад.",
            details={"order_id": str(order.pk), "status": order.status},
        )
