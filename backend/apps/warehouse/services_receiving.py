"""Қабати service-и қабули мол (Phase 6.6 — GRN, Agent G).

*** OVER-RECEIPT: ҶАМЪИ ТАМОМИ GRN-ҲО, НА ТАНҲО ҶОРӢ ***

Таъминкунанда метавонад як фармоишро бо чанд борхалта орад. Барои ҳамин
ҳадди `ordered * (1 + tolerance/100)` бар ҶАМЪи қабулҳои ҳамон сатри PO
(ҳамаи GRN-ҳои қаблии ғайри-reversed + ҳуҷҷати ҷорӣ) санҷида мешавад —
вагарна ду GRN-и 100% ҳар кадом «дар ҳудуд» мебуданд.

*** ПОСТ: ТАНҲО ACCEPTED, БАЛАНС ТАНҲО АЗ ЛEDGER ***

`post_receipt` танҳо миқдори қабулшударо ҳамчун ҳаракати `receipt` пост
мекунад (`services_stock.post_movement` — дари ягонаи баланс). Миқдори
рад/вайроншуда ба захира ТАМОМАН намедарояд: он ё quarantine-партия дорад
(пайгирӣ) ва интизори баргардонӣ ба таъминкунанда аст, ё бо худи борхалта
меравад. Ҳамин тавр «ба available намедарояд» на бо флаг, балки бо
набудани сабти ledger кафолат мешавад.

*** ЧАРО СТАТУСИ PO ЗЕРИ ҚУЛФ ҲИСОБ МЕШАВАД ***

`received_quantity` ва статуси PO аз якчанд GRN-и ҳамзамон навсозӣ шуда
метавонанд; сатри PO бо `select_for_update` қулф мешавад (тартиби ягона:
аввал PO, баъд сатрҳояш) ва статус аз ҷамъҳои воқеӣ ҳисоб мешавад, на аз
фарзияи даъваткунанда.
"""

from __future__ import annotations

import logging
from collections.abc import Iterable, Mapping
from decimal import Decimal
from typing import Any

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.versioning import lock_and_check
from apps.finance import services_cost as finance_cost
from apps.procurement.models_foundation import DocumentType
from apps.procurement.models_orders import PurchaseOrder, PurchaseOrderLine
from apps.procurement.services_approvals import get_settings
from apps.procurement.services_orders import DELIVERY_ALLOWED_STATUSES
from apps.procurement.services_sequences import allocate_number

from . import events, notifications, services_stock, services_units
from .models_receiving import (
    GoodsReceipt,
    GoodsReceiptLine,
    ReceivingInspection,
    ReceivingInspectionLine,
    SupplierReturn,
    SupplierReturnLine,
)
from .models_stock import StockBatch, StockMovement, Warehouse

log = logging.getLogger("buildhub.warehouse")

AUDIT_ENTITY_RECEIPT = "goods_receipt"
AUDIT_ENTITY_INSPECTION = "receiving_inspection"
AUDIT_ENTITY_SUPPLIER_RETURN = "supplier_return"

ReceiptStatus = GoodsReceipt.Status
ReturnStatus = SupplierReturn.Status

#: GRN-ҳое, ки ба ҷамъи over-receipt ҳисоб мешаванд (reversed — не).
_COUNTED_RECEIPT_STATUSES = [
    ReceiptStatus.DRAFT,
    ReceiptStatus.RECEIVED,
    ReceiptStatus.INSPECTION_PENDING,
    ReceiptStatus.ACCEPTED,
    ReceiptStatus.PARTIALLY_ACCEPTED,
    ReceiptStatus.REJECTED,
    ReceiptStatus.POSTED,
]

_HUNDRED = Decimal("100")


def _tolerance_percent(company) -> Decimal:
    settings_row = get_settings(company)
    if settings_row is None:
        return Decimal("0")
    return settings_row.over_receipt_tolerance_percent


def _quantity_positive(value: Any, *, field: str) -> Decimal:
    quantity = Decimal(str(value))
    if quantity <= 0:
        raise err.ValidationError(
            "Миқдор бояд аз сифр зиёд бошад.", details={"field": field, "value": str(value)}
        )
    return quantity


def _ordered_in_base_units(order_line: PurchaseOrderLine) -> Decimal:
    """Миқдори фармоиш дар воҳиди асосии мавод (GRN бо ҳамин воҳид кор мекунад)."""
    return services_units.convert(
        order_line.quantity, order_line.unit, order_line.material.base_unit
    )


def _received_so_far(order_line: PurchaseOrderLine, *, exclude_receipt=None) -> Decimal:
    queryset = GoodsReceiptLine.objects.for_company(order_line.company).filter(
        order_line=order_line, receipt__status__in=_COUNTED_RECEIPT_STATUSES
    )
    if exclude_receipt is not None:
        queryset = queryset.exclude(receipt=exclude_receipt)
    return queryset.aggregate(total=Sum("quantity_received"))["total"] or Decimal("0")


def _check_over_receipt(company, order_line: PurchaseOrderLine, incoming: Decimal) -> None:
    tolerance = _tolerance_percent(company)
    ordered = _ordered_in_base_units(order_line)
    limit = ordered * (Decimal("1") + tolerance / _HUNDRED)
    total = _received_so_far(order_line) + incoming
    if total > limit:
        raise err.GoodsReceiptOverReceipt(
            details={
                "order_line": str(order_line.pk),
                "ordered": str(ordered),
                "tolerance_percent": str(tolerance),
                "limit": str(limit),
                "total_received": str(total),
            }
        )


def _resolve_batch(company, *, actor, material, spec: Mapping[str, Any]) -> StockBatch | None:
    """Партияи сатр: FK-и додашуда, ё аз `batch_number` меёбад/месозад."""
    batch = spec.get("batch")
    if batch is not None:
        if batch.company_id != company.id or batch.material_id != material.pk:
            raise err.ValidationError(
                "Партия ба ин мавод тааллуқ надорад.", details={"batch": str(batch.pk)}
            )
        return batch
    batch_number = (spec.get("batch_number") or "").strip()
    if not batch_number:
        return None
    existing = (
        StockBatch.objects.for_company(company)
        .filter(material=material, batch_number=batch_number)
        .first()
    )
    if existing is not None:
        return existing
    return StockBatch.objects.create(
        company=company,
        material=material,
        batch_number=batch_number,
        expiry_date=spec.get("expiry_date"),
        created_by=actor,
        updated_by=actor,
    )


# =============================================================================
# Сохтан
# =============================================================================
def create_receipt(
    company,
    *,
    actor,
    warehouse: Warehouse,
    lines: Iterable[Mapping[str, Any]],
    order: PurchaseOrder | None = None,
    supplier=None,
    delivery=None,
) -> GoodsReceipt:
    """GRN-и draft: бо PO (over-receipt санҷида мешавад) ё ад-hoc (бе PO)."""
    if warehouse.company_id != company.id:
        raise err.WarehouseWrongTenant()
    if order is not None:
        if order.company_id != company.id:
            raise err.ProcurementWrongTenant()
        if order.status not in DELIVERY_ALLOWED_STATUSES:
            raise err.BusinessRuleViolation(
                "Қабул танҳо барои фармоиши issued/partially_delivered аст.",
                details={"order": str(order.pk), "status": order.status},
            )
        if supplier is None:
            supplier = order.supplier
    if supplier is not None and supplier.company_id != company.id:
        raise err.ProcurementWrongTenant()
    if delivery is not None:
        if delivery.company_id != company.id:
            raise err.ProcurementWrongTenant()
        if order is not None and delivery.order_id != order.pk:
            raise err.ValidationError(
                "Интиқол ба ин фармоиш тааллуқ надорад.", details={"delivery": str(delivery.pk)}
            )

    line_specs = list(lines)
    if not line_specs:
        raise err.ValidationError("Қабули бе сатр сохта намешавад.", details={"lines": "empty"})

    with transaction.atomic():
        number = allocate_number(company, DocumentType.GOODS_RECEIPT)
        receipt = GoodsReceipt.objects.create(
            company=company,
            number=number,
            order=order,
            supplier=supplier,
            warehouse=warehouse,
            delivery=delivery,
            status=ReceiptStatus.DRAFT,
            created_by=actor,
            updated_by=actor,
        )
        for spec in line_specs:
            material = spec["material"]
            if material.company_id != company.id:
                raise err.WarehouseWrongTenant()
            quantity = _quantity_positive(spec["quantity_received"], field="quantity_received")
            order_line = spec.get("order_line")
            if order_line is not None:
                if order is None or order_line.order_id != order.pk:
                    raise err.ValidationError(
                        "Сатри фармоиш ба ин GRN тааллуқ надорад.",
                        details={"order_line": str(order_line.pk)},
                    )
                if order_line.material_id != material.pk:
                    raise err.ValidationError(
                        "Маводи сатр бо сатри фармоиш намехонад.",
                        details={"order_line": str(order_line.pk), "material": str(material.pk)},
                    )
                _check_over_receipt(company, order_line, quantity)
            location = spec.get("location")
            if location is not None and location.warehouse_id != warehouse.pk:
                raise err.WarehouseLocationInvalid(details={"location": str(location.pk)})
            GoodsReceiptLine.objects.create(
                company=company,
                receipt=receipt,
                order_line=order_line,
                material=material,
                quantity_received=quantity,
                batch=_resolve_batch(company, actor=actor, material=material, spec=spec),
                expiry_date=spec.get("expiry_date"),
                location=location,
                note=spec.get("note", ""),
                created_by=actor,
                updated_by=actor,
            )
        return receipt


# =============================================================================
# Флоу: receive -> (inspect) -> post -> reverse
# =============================================================================
def _locked_receipt(receipt: GoodsReceipt, expected_version: int) -> GoodsReceipt:
    return lock_and_check(
        GoodsReceipt,
        pk=receipt.pk,
        company=receipt.company,
        expected_version=expected_version,
        entity_type=AUDIT_ENTITY_RECEIPT,
    )


def _save_status(receipt: GoodsReceipt, *, actor, extra_fields: list[str] | None = None) -> None:
    receipt.updated_by = actor
    receipt.bump_version()
    receipt.save(
        update_fields=["status", "updated_by", "row_version", "updated_at", *(extra_fields or [])]
    )


def receive_receipt(
    receipt: GoodsReceipt,
    *,
    actor,
    expected_version: int,
    require_inspection: bool = False,
) -> GoodsReceipt:
    """draft -> received | inspection_pending.

    Бе inspection қабул пешфарз пурра ҳисобида мешавад
    (`accepted = received`); бо inspection тақсимро худи санҷиш мегузорад
    ва то он пост баста аст.
    """
    with transaction.atomic():
        locked = _locked_receipt(receipt, expected_version)
        if locked.status != ReceiptStatus.DRAFT:
            raise err.InvalidStatusTransition(
                details={"status": locked.status, "target": ReceiptStatus.RECEIVED.value}
            )
        if not require_inspection:
            for line in locked.lines.order_by("created_at", "pk"):
                line.quantity_accepted = line.quantity_received
                line.updated_by = actor
                line.bump_version()
                line.save(
                    update_fields=["quantity_accepted", "updated_by", "row_version", "updated_at"]
                )
        locked.status = (
            ReceiptStatus.INSPECTION_PENDING if require_inspection else ReceiptStatus.RECEIVED
        )
        locked.received_at = timezone.now()
        _save_status(locked, actor=actor, extra_fields=["received_at"])
        if locked.status == ReceiptStatus.INSPECTION_PENDING:
            # Рӯйдод пас аз commit — то rollback хабари дурӯғ надиҳад (Phase 5).
            transaction.on_commit(
                lambda: notifications.emit_goods_receipt(
                    locked, events.GOODS_RECEIPT_INSPECTION_REQUIRED, actor=actor
                )
            )
        return locked


def inspect_receipt(
    receipt: GoodsReceipt,
    *,
    actor,
    expected_version: int,
    lines: Iterable[Mapping[str, Any]],
    notes: str = "",
) -> ReceivingInspection:
    """Санҷиши сифат: тақсими accepted/rejected/damaged-ро аз нав мегузорад.

    Сатрҳои failed бо `quarantine=True` партияи ҶУДОГОНАи quarantine
    мегиранд (пайгирии физикӣ); миқдори онҳо ҳеҷ гоҳ пост намешавад, пас
    ба available намедарояд — на бо флаг, балки бо набудани сабти ledger.
    """
    entries = list(lines)
    if not entries:
        raise err.ValidationError("Санҷиши бе сатр маъно надорад.", details={"lines": "empty"})

    with transaction.atomic():
        locked = _locked_receipt(receipt, expected_version)
        if locked.status not in {ReceiptStatus.RECEIVED, ReceiptStatus.INSPECTION_PENDING}:
            raise err.InvalidStatusTransition(
                details={"status": locked.status, "target": "inspected"}
            )
        receipt_lines = {str(line.pk): line for line in locked.lines.all()}
        inspection = ReceivingInspection.objects.create(
            company=locked.company,
            receipt=locked,
            inspector=actor,
            status=ReceivingInspection.Status.PENDING,
            notes=notes,
            created_by=actor,
            updated_by=actor,
        )
        total_received = Decimal("0")
        total_passed = Decimal("0")
        quarantine_seq = 0
        for entry in entries:
            line = receipt_lines.get(str(entry["receipt_line_id"]))
            if line is None:
                raise err.ValidationError(
                    "Сатри қабул ёфт нашуд.",
                    details={"receipt_line_id": str(entry["receipt_line_id"])},
                )
            passed = Decimal(str(entry.get("quantity_passed", "0")))
            failed = Decimal(str(entry.get("quantity_failed", "0")))
            damaged = Decimal(str(entry.get("quantity_damaged", "0")))
            if passed < 0 or failed < 0 or damaged < 0:
                raise err.ValidationError(
                    "Миқдорҳои санҷиш манфӣ буда наметавонанд.",
                    details={"receipt_line_id": str(line.pk)},
                )
            if passed + failed + damaged > line.quantity_received:
                raise err.ValidationError(
                    "Тақсими санҷиш аз миқдори омада зиёд аст.",
                    details={
                        "receipt_line_id": str(line.pk),
                        "received": str(line.quantity_received),
                        "split": str(passed + failed + damaged),
                    },
                )
            quarantine = bool(entry.get("quarantine", failed > 0))
            ReceivingInspectionLine.objects.create(
                company=locked.company,
                inspection=inspection,
                receipt_line=line,
                quantity_passed=passed,
                quantity_failed=failed,
                reason=entry.get("reason", ""),
                quarantine=quarantine,
                created_by=actor,
                updated_by=actor,
            )
            line.quantity_accepted = passed
            line.quantity_rejected = failed
            line.quantity_damaged = damaged
            line.updated_by = actor
            line.bump_version()
            line.save(
                update_fields=[
                    "quantity_accepted",
                    "quantity_rejected",
                    "quantity_damaged",
                    "updated_by",
                    "row_version",
                    "updated_at",
                ]
            )
            if (failed > 0 or damaged > 0) and quarantine:
                quarantine_seq += 1
                _quarantine_batch(locked, line, quarantine_seq, actor=actor)
            total_received += line.quantity_received
            total_passed += passed

        if total_passed == 0:
            inspection.status = ReceivingInspection.Status.FAILED
            locked.status = ReceiptStatus.REJECTED
        elif total_passed == total_received:
            inspection.status = ReceivingInspection.Status.PASSED
            locked.status = ReceiptStatus.ACCEPTED
        else:
            inspection.status = ReceivingInspection.Status.PARTIAL
            locked.status = ReceiptStatus.PARTIALLY_ACCEPTED
        inspection.updated_by = actor
        inspection.bump_version()
        inspection.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
        _save_status(locked, actor=actor)
        if locked.status == ReceiptStatus.REJECTED:
            transaction.on_commit(
                lambda: notifications.emit_goods_receipt(
                    locked, events.GOODS_RECEIPT_REJECTED, actor=actor
                )
            )
        return inspection


def _quarantine_batch(
    receipt: GoodsReceipt, line: GoodsReceiptLine, sequence: int, *, actor
) -> StockBatch:
    """Партияи quarantine барои миқдори афтода — ҷудо аз партияи қабулшуда.

    Партияи ҶУДОГОНА, на флаг бар партияи мавҷуда: як партия метавонад
    қисман гузарад — quarantine кардани ҳамааш миқдори солимро ҳам аз
    гардиш мебаровард.
    """
    return StockBatch.objects.create(
        company=receipt.company,
        material=line.material,
        batch_number=f"{receipt.number}-QRN{sequence}",
        expiry_date=line.expiry_date,
        quality_status=StockBatch.QualityStatus.QUARANTINE,
        created_by=actor,
        updated_by=actor,
    )


_POSTABLE_STATUSES = {
    ReceiptStatus.RECEIVED,
    ReceiptStatus.ACCEPTED,
    ReceiptStatus.PARTIALLY_ACCEPTED,
}

#: Сабаби ЯГОНАИ хатои accrual, ки пости анборро БОЗ НАМЕДОРАД — ниг.
#: `_accrue_receipt_cost`. Ҳар сабаби дигар воқеан хатост ва боло мебарояд.
_ACCRUAL_NO_COST_CODE = "cost_code_required_for_accrual"


def _accrue_receipt_cost(receipt: GoodsReceipt, *, actor) -> None:
    """GRN-и постшуда -> хароҷоти ЭҲТИМОЛИИ лоиҳа (`accrual`).

    *** ЧАРО ИН ҶО ВА ЧАРО ДАР ҲАМОН ТРАНЗАКСИЯ ***

    Ин айнан ҳамон нақшаест, ки PO -> ӯҳдадорӣ дорад
    (`services_orders.approve_order` -> `sync_purchase_order_commitment`):
    ҳуҷҷат ва натиҷаи молиявии он ё ҲАРДУ ҳастанд, ё ҲЕҶ КАДОМ.
    `transaction.on_commit` тирезае мемонд, ки дар он GRN аллакай постшуда аст,
    вале буҷети лоиҳа моли қабулшударо намебинад — ва агар процесс маҳз дар
    ҳамон лаҳза афтад, он тиреза абадӣ мешуд. Вазифаи async нест, пас ҳеҷ
    сабаби `on_commit` ҳам нест.

    *** ЧАРО ҲИСОБИ ДУКАРАТА НАМЕШАВАД ***

    `commitment` ва `accrual` ду ЧЕНАКИ ҶУДОянд ва дар ҳеҷ ҷо ҷамъ намешаванд
    (`services_cost.project_cost_summary` ҳар чорро алоҳида бармегардонад).
    Ӯҳдадорӣ «ваъда додем» аст, accrual «мол расид, ҳисобнома ҳанӯз нест».
    Такрори худи accrual-ро `accrue_from_goods_receipt` мебандад: он барои
    ҳамон `(source_type, source_id, basis)` ҳамон сатрро бармегардонад — ҳатто
    сатри аллакай сторношударо, то тасдиқи ҳисобнома онро «зинда» накунад.

    *** ЧАРО НАБУДАНИ КОДИ ХАРОҶОТ ПОСТРО БОЗ НАМЕДОРАД ***

    Роҳи МАЪМУЛӢ акнун код ДОРАД: он дар `PurchaseOrderLine.cost_code` навишта
    мешавад ва ҳангоми сохтани ӯҳдадорӣ ҳамчун snapshot ба
    `Commitment.cost_code` мекӯчад, ки `_receipt_cost_code` маҳз онро мехонад.
    Яъне ин шоха дигар ҳолати муқаррарӣ НЕСТ — он танҳо барои фармоиши КӮҲНА
    (то ҷорӣ шудани майдон) ва фармоише мемонад, ки касе кодашро холӣ
    гузоштааст.

    Вале он БОҚӢ мемонад: агар мо хаторо боло мебаровардем, чунин қабул 422
    мегирифт ва мол ба ledger-и захира НАМЕДАРОМАД — яъне барои камбудии
    феҳристи молия кори ҷисмонии анбор боздошта мешуд. Ба ҷои ин: қабул пост
    мешавад, набудани accrual ошкоро дар audit ва log сабт мешавад, ва пас аз
    пур кардани коди сатри PO `accrue_from_goods_receipt`-и идемпотентӣ онро
    ҳар вақт сохта метавонад.
    """
    try:
        finance_cost.accrue_from_goods_receipt(receipt, actor=actor)
    except err.BusinessRuleViolation as exc:
        details = exc.details if isinstance(exc.details, dict) else {}
        if details.get("reason") != _ACCRUAL_NO_COST_CODE:
            raise
        log.warning(
            "GRN %s постшуд, вале accrual сохта нашуд: коди хароҷот муайян нест.",
            receipt.number,
        )
        audit.record(
            f"{AUDIT_ENTITY_RECEIPT}.accrual_skipped",
            company=receipt.company,
            actor=actor,
            entity_type=AUDIT_ENTITY_RECEIPT,
            entity_id=receipt.pk,
            entity_label=receipt.number,
            reason=_ACCRUAL_NO_COST_CODE,
            severity="warning",
        )


def post_receipt(receipt: GoodsReceipt, *, actor, expected_version: int) -> GoodsReceipt:
    """Пост: ТАНҲО accepted ҳамчун ҳаракати receipt; PO зери қулф навсозӣ.

    Double-post 409 (`goods_receipt_already_posted`) — клиенте, ки version-и
    дурустро дорад ва бори дуюм пост мефиристад, эҳтимолан ҳуҷҷати
    нодурустро пост карданист (ҳамон мантиқи `post_movement`).
    """
    with transaction.atomic():
        locked = _locked_receipt(receipt, expected_version)
        if locked.status == ReceiptStatus.POSTED:
            raise err.GoodsReceiptAlreadyPosted(details={"receipt": str(locked.pk)})
        if locked.status not in _POSTABLE_STATUSES:
            raise err.InvalidStatusTransition(
                details={"status": locked.status, "target": ReceiptStatus.POSTED.value}
            )
        lines = list(
            locked.lines.select_related("material__base_unit", "order_line__unit").order_by(
                "created_at", "pk"
            )
        )
        specs = [
            {
                "material": line.material,
                "quantity": line.quantity_accepted,
                "unit": line.material.base_unit,
                "batch": line.batch,
                "to_location": line.location,
            }
            for line in lines
            if line.quantity_accepted > 0
        ]
        if not specs:
            raise err.ValidationError(
                "Дар қабул миқдори қабулшуда нест — пост маъно надорад.",
                details={"receipt": str(locked.pk)},
            )
        movement = services_stock.create_movement(
            locked.company,
            actor=actor,
            movement_type=StockMovement.MovementType.RECEIPT,
            warehouse=locked.warehouse,
            lines=specs,
            reference_type=AUDIT_ENTITY_RECEIPT,
            reference_id=str(locked.pk),
            reason=f"Қабули {locked.number}",
        )
        movement = services_stock.post_movement(
            movement, actor=actor, expected_version=movement.row_version
        )

        if locked.order_id is not None:
            _apply_order_progress(locked, lines, direction=Decimal("1"), actor=actor)

        locked.status = ReceiptStatus.POSTED
        locked.posted_at = timezone.now()
        locked.movement = movement
        _save_status(locked, actor=actor, extra_fields=["posted_at", "movement"])
        # Мол расид -> лоиҳа қарзи эҳтимолӣ гирифт. Дар ҲАМОН транзаксия ва
        # ҳатман ПАС аз `posted`: `accrue_from_goods_receipt` статуси
        # `posted`-ро талаб мекунад.
        _accrue_receipt_cost(locked, actor=actor)
        transaction.on_commit(
            lambda: notifications.emit_goods_receipt(
                locked, events.GOODS_RECEIPT_POSTED, actor=actor
            )
        )
        return locked


def reverse_receipt(
    receipt: GoodsReceipt, *, actor, reason: str, expected_version: int
) -> GoodsReceipt:
    """posted -> reversed: reversal-и ҳаракат + бозгашти received_quantity.

    Агар бар ҳамин қабул баргардонии ғайри-cancelled ба таъминкунанда мавҷуд
    бошад, reversal манъ аст: return-и dispatched аллакай як қисми ҳамин
    молро аз ledger баровардааст ва reversal-и пурра ҳамон молро ДУБОРА тарҳ
    мекард (ё захираи бегонаи slot-ро мехӯрд).
    """
    if not reason.strip():
        raise err.ValidationError("Барои reversal сабаб ҳатмист.", details={"field": "reason"})
    with transaction.atomic():
        locked = _locked_receipt(receipt, expected_version)
        if locked.status != ReceiptStatus.POSTED or locked.movement_id is None:
            raise err.InvalidStatusTransition(
                details={"status": locked.status, "target": ReceiptStatus.REVERSED.value}
            )
        blocking_returns = list(
            SupplierReturn.objects.for_company(locked.company)
            .filter(receipt=locked)
            .exclude(status=ReturnStatus.CANCELLED)
            .values("number", "status")
        )
        if blocking_returns:
            raise err.BusinessRuleViolation(
                "Қабул баргардонии фаъол ба таъминкунанда дорад — аввал онро "
                "бекор кунед ё reversal номумкин аст.",
                details={
                    "receipt": str(locked.pk),
                    "supplier_returns": [
                        {"number": row["number"], "status": row["status"]}
                        for row in blocking_returns
                    ],
                },
            )
        movement = StockMovement.objects.for_company(locked.company).get(pk=locked.movement_id)
        services_stock.reverse_movement(
            movement,
            actor=actor,
            reason=reason,
            expected_version=movement.row_version,
            # Reversal-и ҳуҷҷатист: маҳз ҳамин қабат GRN ва ledger-ро якҷоя
            # ҳамоҳанг мекунад (reversal-и мустақими ҳаракат 422 аст).
            via_document=True,
        )
        lines = list(locked.lines.select_related("material__base_unit", "order_line__unit"))
        if locked.order_id is not None:
            _apply_order_progress(locked, lines, direction=Decimal("-1"), actor=actor)
        # Ledger-и захира тоза шуд — ledger-и молия низ бояд. Бе ин моли
        # БАРГАРДОНИДАШУДА дар хароҷоти лоиҳа абадӣ мемонд ва план-факт бе
        # ҳеҷ нишона каҷ мешуд. `release_accrual` идемпотентист: агар accrual
        # набошад ё аллакай сторно шуда бошад (ҳисобнома онро гирифт), `None`
        # бармегардад, на хато.
        finance_cost.release_accrual(
            locked.pk,
            locked.company,
            reason=f"goods_receipt_reversed:{locked.number}: {reason}",
            actor=actor,
        )
        locked.status = ReceiptStatus.REVERSED
        _save_status(locked, actor=actor)
        return locked


def _apply_order_progress(
    receipt: GoodsReceipt, lines: list[GoodsReceiptLine], *, direction: Decimal, actor
) -> None:
    """`received_quantity`-и сатрҳои PO ва статуси PO — ҳама зери қулфи PO."""
    order = (
        PurchaseOrder.objects.for_company(receipt.company)
        .order_by()
        .select_for_update()
        .get(pk=receipt.order_id)
    )
    for line in lines:
        if line.order_line_id is None or line.quantity_accepted <= 0:
            continue
        order_line = (
            PurchaseOrderLine.objects.for_company(receipt.company)
            .order_by()
            .select_for_update()
            .get(pk=line.order_line_id)
        )
        delta = services_units.convert(
            line.quantity_accepted, line.material.base_unit, order_line.unit
        )
        order_line.received_quantity = max(
            Decimal("0"), order_line.received_quantity + direction * delta
        )
        order_line.updated_by = actor
        order_line.bump_version()
        order_line.save(
            update_fields=["received_quantity", "updated_by", "row_version", "updated_at"]
        )
    _recalc_order_status(order, actor=actor)


def _recalc_order_status(order: PurchaseOrder, *, actor) -> None:
    """issued <-> partially_delivered <-> delivered аз ҷамъҳои воқеӣ.

    Танҳо дар ҳамин се ҳолат даст мезанад: closed/cancelled-ро GRN идора
    намекунад. Reversal метавонад статусро ПАС гардонад — ин қасдан аст:
    статуси «расид» бояд ҳамеша бо ledger хонад.
    """
    recalc_statuses = {
        PurchaseOrder.Status.ISSUED,
        PurchaseOrder.Status.PARTIALLY_DELIVERED,
        PurchaseOrder.Status.DELIVERED,
    }
    if order.status not in recalc_statuses:
        return
    order_lines = list(order.lines.all())
    if not order_lines:
        return
    any_received = any(line.received_quantity > 0 for line in order_lines)
    all_delivered = all(line.received_quantity >= line.quantity for line in order_lines)
    if all_delivered:
        new_status = PurchaseOrder.Status.DELIVERED
    elif any_received:
        new_status = PurchaseOrder.Status.PARTIALLY_DELIVERED
    else:
        new_status = PurchaseOrder.Status.ISSUED
    if new_status == order.status:
        return
    order.status = new_status
    order.updated_by = actor
    order.bump_version()
    order.save(update_fields=["status", "updated_by", "row_version", "updated_at"])


# =============================================================================
# Баргардонӣ ба таъминкунанда
# =============================================================================
def _returned_so_far(receipt_line: GoodsReceiptLine) -> Decimal:
    return SupplierReturnLine.objects.for_company(receipt_line.company).filter(
        receipt_line=receipt_line,
        supplier_return__status__in=[
            ReturnStatus.DRAFT,
            ReturnStatus.APPROVED,
            ReturnStatus.DISPATCHED,
            ReturnStatus.CLOSED,
        ],
    ).aggregate(total=Sum("quantity"))["total"] or Decimal("0")


def create_supplier_return(
    receipt: GoodsReceipt,
    *,
    actor,
    reason: str,
    lines: Iterable[Mapping[str, Any]],
) -> SupplierReturn:
    """Баргардонӣ: танҳо аз GRN-и posted, quantity <= accepted - баргашта.

    Рақам аз қатори ISS меояд: ҳуҷҷати содиротист ва навъи ҷудогонаи
    рақамгузорӣ надорад (ҳамон қарори `MOVEMENT_DOCUMENT_TYPES`).
    """
    if not reason.strip():
        raise err.ValidationError("Барои баргардонӣ сабаб ҳатмист.", details={"field": "reason"})
    if receipt.status != ReceiptStatus.POSTED:
        raise err.BusinessRuleViolation(
            "Баргардонӣ танҳо аз қабули posted мешавад.",
            details={"receipt": str(receipt.pk), "status": receipt.status},
        )
    if receipt.supplier_id is None:
        raise err.ValidationError(
            "Қабул таъминкунанда надорад — баргардонӣ номумкин.",
            details={"receipt": str(receipt.pk)},
        )
    line_specs = list(lines)
    if not line_specs:
        raise err.ValidationError(
            "Баргардонии бе сатр сохта намешавад.", details={"lines": "empty"}
        )

    company = receipt.company
    with transaction.atomic():
        number = allocate_number(company, DocumentType.MATERIAL_ISSUE)
        supplier_return = SupplierReturn.objects.create(
            company=company,
            number=number,
            receipt=receipt,
            supplier_id=receipt.supplier_id,
            status=ReturnStatus.DRAFT,
            reason=reason,
            created_by=actor,
            updated_by=actor,
        )
        for spec in line_specs:
            receipt_line = spec["receipt_line"]
            if receipt_line.receipt_id != receipt.pk:
                raise err.ValidationError(
                    "Сатр ба ин қабул тааллуқ надорад.",
                    details={"receipt_line": str(receipt_line.pk)},
                )
            quantity = _quantity_positive(spec["quantity"], field="quantity")
            remaining = receipt_line.quantity_accepted - _returned_so_far(receipt_line)
            if quantity > remaining:
                raise err.BusinessRuleViolation(
                    "Баргардонӣ аз миқдори қабулшуда зиёд аст.",
                    details={
                        "receipt_line": str(receipt_line.pk),
                        "accepted": str(receipt_line.quantity_accepted),
                        "remaining": str(remaining),
                        "requested": str(quantity),
                    },
                )
            SupplierReturnLine.objects.create(
                company=company,
                supplier_return=supplier_return,
                receipt_line=receipt_line,
                quantity=quantity,
                created_by=actor,
                updated_by=actor,
            )
        return supplier_return


def _locked_supplier_return(supplier_return: SupplierReturn, expected_version: int):
    return lock_and_check(
        SupplierReturn,
        pk=supplier_return.pk,
        company=supplier_return.company,
        expected_version=expected_version,
        entity_type=AUDIT_ENTITY_SUPPLIER_RETURN,
    )


def approve_supplier_return(
    supplier_return: SupplierReturn, *, actor, expected_version: int
) -> SupplierReturn:
    with transaction.atomic():
        locked = _locked_supplier_return(supplier_return, expected_version)
        if locked.status != ReturnStatus.DRAFT:
            raise err.InvalidStatusTransition(
                details={"status": locked.status, "target": ReturnStatus.APPROVED.value}
            )
        locked.status = ReturnStatus.APPROVED
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
        return locked


def dispatch_supplier_return(
    supplier_return: SupplierReturn, *, actor, expected_version: int
) -> SupplierReturn:
    """approved -> dispatched: ҳаракати return_to_supplier пост мешавад."""
    with transaction.atomic():
        locked = _locked_supplier_return(supplier_return, expected_version)
        if locked.status != ReturnStatus.APPROVED:
            raise err.InvalidStatusTransition(
                details={"status": locked.status, "target": ReturnStatus.DISPATCHED.value}
            )
        receipt = locked.receipt
        specs = [
            {
                "material": line.receipt_line.material,
                "quantity": line.quantity,
                "unit": line.receipt_line.material.base_unit,
                "batch": line.receipt_line.batch,
                "from_location": line.receipt_line.location,
            }
            for line in locked.lines.select_related(
                "receipt_line__material__base_unit", "receipt_line__batch"
            ).order_by("created_at", "pk")
        ]
        movement = services_stock.create_movement(
            locked.company,
            actor=actor,
            movement_type=StockMovement.MovementType.RETURN_TO_SUPPLIER,
            warehouse=receipt.warehouse,
            lines=specs,
            reference_type=AUDIT_ENTITY_SUPPLIER_RETURN,
            reference_id=str(locked.pk),
            reason=locked.reason,
        )
        movement = services_stock.post_movement(
            movement, actor=actor, expected_version=movement.row_version
        )
        locked.status = ReturnStatus.DISPATCHED
        locked.movement = movement
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=["status", "movement", "updated_by", "row_version", "updated_at"])
        return locked
