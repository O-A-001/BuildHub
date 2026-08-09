"""Қабати service-и додан/истеъмол/баргардонӣ/партов (Phase 6.7, Agent G).

*** FEFO: НАЗДИКТАРИН EXPIRY АВВАЛ, ТАНҲО ПАРТИЯИ OK ***

Агар мавод batch-tracked бошаду сатр партия наоварда бошад, интихоб FEFO
аст: партияҳо аз рӯи `expiry_date` (наздиктарин аввал, бе мӯҳлат — охир)
ва танҳо бо `quality_status=ok`. Quarantine/rejected ҳеҷ гоҳ дода
намешаванд — маҳз барои ҳамин санҷиши сифат партияи ҷудогона месозад.

*** ЧАРО ИНТИХОБИ SLOT ПЕШ АЗ ПОСТ МЕРАВАД ***

`post_movement` танҳо slot-и (location, batch)-и МУШАХХАСро месанҷад.
Норасоии воқеӣ бояд 422-и доменӣ (`material_issue_insufficient_stock`)
диҳад, на `stock_insufficient`-и умумӣ — бинобар ин мо аввал slot-ҳоро бо
`available` интихоб мекунем ва сатрҳои ҳаракатро маҳз бо ҳамон location ва
партияҳо месозем. Race бо пости ҳамзамон имконпазир аст; онро санҷиши
такрории `post_movement` зери қулф мегирад (StockInsufficient — низ 422).

*** ИНВАРИАНТҲОИ МИҚДОРӢ ***

- consumption: ҷамъи ҳамаи сатрҳои истеъмоли як issue_line (ҳар статус)
  + нав <= issued - returned. Ҳатто draft ҳисоб мешавад — ду ҳисоботи
  ҳамзамони прораб набояд якҷоя аз ҳад гузарад.
- return: ҷамъи ҳамаи сатрҳои баргардонии ғайри-cancelled + нав <=
  issued - consumed. `returned_quantity`-и сатр танҳо кэши қабулшудаҳост.
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from datetime import date
from decimal import Decimal
from typing import Any

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from apps.common import exceptions as err
from apps.common.versioning import lock_and_check
from apps.procurement.models_foundation import DocumentType
from apps.procurement.services_sequences import allocate_number

from . import events, notifications, services_stock, services_units
from .models_issues import (
    MaterialConsumption,
    MaterialConsumptionLine,
    MaterialIssue,
    MaterialIssueLine,
    MaterialReturn,
    MaterialReturnLine,
    MaterialWaste,
)
from .models_stock import StockBatch, StockItem, StockMovement, StockReservation, Warehouse

AUDIT_ENTITY_ISSUE = "material_issue"
AUDIT_ENTITY_CONSUMPTION = "material_consumption"
AUDIT_ENTITY_RETURN = "material_return"
AUDIT_ENTITY_WASTE = "material_waste"

IssueStatus = MaterialIssue.Status
ConsumptionStatus = MaterialConsumption.Status
ReturnStatus = MaterialReturn.Status
WasteStatus = MaterialWaste.Status


def _quantity_positive(value: Any, *, field: str) -> Decimal:
    quantity = Decimal(str(value))
    if quantity <= 0:
        raise err.ValidationError(
            "Миқдор бояд аз сифр зиёд бошад.", details={"field": field, "value": str(value)}
        )
    return quantity


# =============================================================================
# Интихоби slot (FEFO)
# =============================================================================
def _select_slots(
    company,
    warehouse: Warehouse,
    material,
    quantity: Decimal,
    *,
    batch: StockBatch | None = None,
    ok_quality_only: bool = True,
    any_slot: bool = False,
) -> list[tuple[StockItem, Decimal]]:
    """Slot-ҳоро бо available > 0 интихоб мекунад (FEFO барои batch-tracked).

    `any_slot=True` (партов): филтри партия тамоман нест — маводи вайрони
    quarantine-партиядор ҳам утилизатсия мешавад, ҳатто агар худи мавод
    batch-tracked набошад. Норасоӣ -> `MaterialIssueInsufficientStock` (422).
    """
    items = (
        StockItem.objects.for_company(company)
        .filter(warehouse=warehouse, material=material)
        .select_related("batch")
    )
    if batch is not None:
        items = items.filter(batch=batch)
    elif any_slot:
        pass
    elif material.batch_tracked:
        items = items.filter(batch__isnull=False)
    else:
        items = items.filter(batch__isnull=True)

    candidates: list[StockItem] = []
    for item in items:
        if item.quantity_available <= 0:
            continue
        if (
            ok_quality_only
            and item.batch is not None
            and item.batch.quality_status != StockBatch.QualityStatus.OK
        ):
            continue
        candidates.append(item)

    def _fefo_key(item: StockItem) -> tuple:
        expiry = item.batch.expiry_date if item.batch is not None else None
        return (expiry is None, expiry or date.max, str(item.pk))

    candidates.sort(key=_fefo_key)

    takes: list[tuple[StockItem, Decimal]] = []
    remaining = quantity
    for item in candidates:
        if remaining <= 0:
            break
        take = min(item.quantity_available, remaining)
        takes.append((item, take))
        remaining -= take
    if remaining > 0:
        raise err.MaterialIssueInsufficientStock(
            details={
                "material": str(material.pk),
                "warehouse": str(warehouse.pk),
                "requested": str(quantity),
                "available": str(quantity - remaining),
            }
        )
    return takes


# =============================================================================
# MaterialIssue: сохтан ва флоу
# =============================================================================
def create_issue(
    company,
    *,
    actor,
    warehouse: Warehouse,
    project,
    lines: Iterable[Mapping[str, Any]],
    task=None,
    wbs_node=None,
    reservation: StockReservation | None = None,
) -> MaterialIssue:
    if warehouse.company_id != company.id:
        raise err.WarehouseWrongTenant()
    for related in (project, task, wbs_node, reservation):
        if related is not None and related.company_id != company.id:
            raise err.WarehouseWrongTenant()

    line_specs = list(lines)
    if not line_specs:
        raise err.ValidationError("Ҳуҷҷати бе сатр сохта намешавад.", details={"lines": "empty"})

    with transaction.atomic():
        number = allocate_number(company, DocumentType.MATERIAL_ISSUE)
        issue = MaterialIssue.objects.create(
            company=company,
            number=number,
            warehouse=warehouse,
            project=project,
            task=task,
            wbs_node=wbs_node,
            requested_by=actor,
            reservation=reservation,
            status=IssueStatus.DRAFT,
            created_by=actor,
            updated_by=actor,
        )
        for spec in line_specs:
            material = spec["material"]
            unit = spec["unit"]
            if material.company_id != company.id or unit.company_id != company.id:
                raise err.WarehouseWrongTenant()
            if unit.pk != material.base_unit_id:
                try:
                    services_units.convert(Decimal("1"), unit, material.base_unit)
                except err.UnitConversionInvalid as exc:
                    raise err.MaterialUnitInvalid(
                        details={"material": str(material.pk), "unit": str(unit.pk)}
                    ) from exc
            batch = spec.get("batch")
            if batch is not None and (
                batch.company_id != company.id or batch.material_id != material.pk
            ):
                raise err.ValidationError(
                    "Партия ба ин мавод тааллуқ надорад.", details={"batch": str(batch.pk)}
                )
            MaterialIssueLine.objects.create(
                company=company,
                issue=issue,
                material=material,
                quantity=_quantity_positive(spec["quantity"], field="quantity"),
                unit=unit,
                batch=batch,
                created_by=actor,
                updated_by=actor,
            )
        return issue


def _locked_issue(issue: MaterialIssue, expected_version: int) -> MaterialIssue:
    return lock_and_check(
        MaterialIssue,
        pk=issue.pk,
        company=issue.company,
        expected_version=expected_version,
        entity_type=AUDIT_ENTITY_ISSUE,
    )


def _issue_transition(
    issue: MaterialIssue,
    *,
    actor,
    expected_version: int,
    allowed_from: set[str],
    target: str,
) -> MaterialIssue:
    with transaction.atomic():
        locked = _locked_issue(issue, expected_version)
        if locked.status not in allowed_from:
            raise err.InvalidStatusTransition(details={"status": locked.status, "target": target})
        locked.status = target
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
        return locked


def submit_issue(issue: MaterialIssue, *, actor, expected_version: int) -> MaterialIssue:
    locked = _issue_transition(
        issue,
        actor=actor,
        expected_version=expected_version,
        allowed_from={IssueStatus.DRAFT},
        target=IssueStatus.REQUESTED,
    )
    # requested = «тасдиқ лозим аст» — рӯйдоди §18.7; пас аз commit (Phase 5).
    transaction.on_commit(
        lambda: notifications.emit_material_issue(
            locked, events.MATERIAL_ISSUE_APPROVAL_REQUIRED, actor=actor
        )
    )
    return locked


def approve_issue(issue: MaterialIssue, *, actor, expected_version: int) -> MaterialIssue:
    return _issue_transition(
        issue,
        actor=actor,
        expected_version=expected_version,
        allowed_from={IssueStatus.REQUESTED},
        target=IssueStatus.APPROVED,
    )


def close_issue(issue: MaterialIssue, *, actor, expected_version: int) -> MaterialIssue:
    return _issue_transition(
        issue,
        actor=actor,
        expected_version=expected_version,
        allowed_from={IssueStatus.ISSUED, IssueStatus.PARTIALLY_RETURNED},
        target=IssueStatus.CLOSED,
    )


def cancel_issue(issue: MaterialIssue, *, actor, expected_version: int) -> MaterialIssue:
    return _issue_transition(
        issue,
        actor=actor,
        expected_version=expected_version,
        allowed_from={IssueStatus.DRAFT, IssueStatus.REQUESTED, IssueStatus.APPROVED},
        target=IssueStatus.CANCELLED,
    )


def issue_materials(issue: MaterialIssue, *, actor, expected_version: int) -> MaterialIssue:
    """approved -> issued: интихоби slot/FEFO -> ҳаракати issue -> пост.

    Double-issue-ро ду қабат мебандад: гузариши ҳолат (issued дубора
    issued намешавад — 409) ва `@idempotent` дар қабати view барои
    такрори ҳамон дархост.
    """
    with transaction.atomic():
        locked = _locked_issue(issue, expected_version)
        if locked.status != IssueStatus.APPROVED:
            raise err.InvalidStatusTransition(
                details={
                    "status": locked.status,
                    "target": IssueStatus.ISSUED.value,
                    "reason": "double_issue" if locked.status == IssueStatus.ISSUED else "",
                }
            )
        # Банди пешакӣ: аввал озод, баъд ҳамон миқдор дода мешавад — то
        # available барои ХУДИ ҳамин ҳуҷҷат кушода шавад, на ба каси дигар.
        reservation = locked.reservation
        if reservation is not None and reservation.status == StockReservation.Status.ACTIVE:
            services_stock.release_reservation(reservation, actor=actor)

        specs: list[dict[str, Any]] = []
        lines = list(
            locked.lines.select_related("material__base_unit", "unit", "batch").order_by(
                "created_at", "pk"
            )
        )
        for line in lines:
            quantity = services_units.convert(line.quantity, line.unit, line.material.base_unit)
            if line.batch is not None and (
                line.batch.quality_status != StockBatch.QualityStatus.OK
            ):
                raise err.MaterialIssueInsufficientStock(
                    details={
                        "material": str(line.material_id),
                        "batch": str(line.batch_id),
                        "reason": "batch_not_ok_quality",
                    }
                )
            takes = _select_slots(
                locked.company, locked.warehouse, line.material, quantity, batch=line.batch
            )
            for item, take in takes:
                specs.append(
                    {
                        "material": line.material,
                        "quantity": take,
                        "unit": line.material.base_unit,
                        "batch": item.batch,
                        "from_location": item.location,
                    }
                )
        movement = services_stock.create_movement(
            locked.company,
            actor=actor,
            movement_type=StockMovement.MovementType.ISSUE,
            warehouse=locked.warehouse,
            lines=specs,
            reference_type=AUDIT_ENTITY_ISSUE,
            reference_id=str(locked.pk),
            reason=f"Додани {locked.number}",
        )
        movement = services_stock.post_movement(
            movement, actor=actor, expected_version=movement.row_version
        )

        for line in lines:
            line.issued_quantity = line.quantity
            line.updated_by = actor
            line.bump_version()
            line.save(update_fields=["issued_quantity", "updated_by", "row_version", "updated_at"])
        locked.status = IssueStatus.ISSUED
        locked.movement = movement
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=["status", "movement", "updated_by", "row_version", "updated_at"])
        # Пас аз commit: рӯйдоди issued + санҷиши сатҳи захира (stock.low/out)
        # барои маводҳое, ки ҳамин ҳуҷҷат кам кард.
        material_ids = [line.material_id for line in lines]
        company_id = locked.company_id
        transaction.on_commit(
            lambda: notifications.emit_material_issue(
                locked, events.MATERIAL_ISSUE_ISSUED, actor=actor
            )
        )
        transaction.on_commit(
            lambda: notifications.broadcast_stock_levels(company_id, material_ids)
        )
        return locked


# =============================================================================
# Истеъмол
# =============================================================================
def _consumed_so_far(issue_line: MaterialIssueLine) -> Decimal:
    """Ҷамъи ҲАМАИ сатрҳои истеъмол (ҳар статус) — ниг. docstring-и модул."""
    return MaterialConsumptionLine.objects.for_company(issue_line.company).filter(
        issue_line=issue_line
    ).aggregate(total=Sum("quantity"))["total"] or Decimal("0")


def _returned_committed(issue_line: MaterialIssueLine) -> Decimal:
    """Ҷамъи сатрҳои баргардонии ғайри-cancelled (аз ҷумла интизорӣ)."""
    return MaterialReturnLine.objects.for_company(issue_line.company).filter(
        issue_line=issue_line,
        material_return__status__in=[
            ReturnStatus.DRAFT,
            ReturnStatus.APPROVED,
            ReturnStatus.RECEIVED,
        ],
    ).aggregate(total=Sum("quantity"))["total"] or Decimal("0")


def _locked_issue_lines(company, line_specs) -> dict:
    """Сатрҳои issue-и дахлдор бо тартиби pk зери `select_for_update`.

    Санҷиши «quantity <= remaining» бе қулф бемаъно буд: ду дархости
    ҳамзамон (consumption + return ё ду return) ҳарду ҷамъҳои кӯҳнаро
    медиданд ва якҷоя аз issued мегузаштанд — воридоти фантомии
    return_to_warehouse. Қулфи сатри issue дархостҳоро пайдарпай мекунад.
    """
    pks = {spec["issue_line"].pk for spec in line_specs if spec.get("issue_line") is not None}
    return {
        line.pk: line
        for line in MaterialIssueLine.objects.for_company(company)
        .filter(pk__in=pks)
        .order_by("pk")
        .select_for_update()
    }


def create_consumption(
    issue: MaterialIssue,
    *,
    actor,
    lines: Iterable[Mapping[str, Any]],
    task=None,
    consumed_at=None,
) -> MaterialConsumption:
    if issue.status not in {IssueStatus.ISSUED, IssueStatus.PARTIALLY_RETURNED}:
        raise err.BusinessRuleViolation(
            "Истеъмол танҳо барои ҳуҷҷати додашуда сабт мешавад.",
            details={"issue": str(issue.pk), "status": issue.status},
        )
    line_specs = list(lines)
    if not line_specs:
        raise err.ValidationError("Истеъмоли бе сатр маъно надорад.", details={"lines": "empty"})

    company = issue.company
    with transaction.atomic():
        locked_lines = _locked_issue_lines(company, line_specs)
        consumption = MaterialConsumption.objects.create(
            company=company,
            issue=issue,
            project=issue.project,
            task=task or issue.task,
            consumed_at=consumed_at or timezone.now(),
            reported_by=actor,
            status=ConsumptionStatus.DRAFT,
            created_by=actor,
            updated_by=actor,
        )
        for spec in line_specs:
            issue_line = locked_lines.get(spec["issue_line"].pk)
            if issue_line is None or issue_line.issue_id != issue.pk:
                raise err.ValidationError(
                    "Сатр ба ин ҳуҷҷат тааллуқ надорад.",
                    details={"issue_line": str(spec["issue_line"].pk)},
                )
            quantity = _quantity_positive(spec["quantity"], field="quantity")
            available = (
                issue_line.issued_quantity
                - _returned_committed(issue_line)
                - _consumed_so_far(issue_line)
            )
            if quantity > available:
                raise err.MaterialConsumptionExceedsIssued(
                    details={
                        "issue_line": str(issue_line.pk),
                        "issued": str(issue_line.issued_quantity),
                        "remaining": str(available),
                        "requested": str(quantity),
                    }
                )
            MaterialConsumptionLine.objects.create(
                company=company,
                consumption=consumption,
                issue_line=issue_line,
                quantity=quantity,
                created_by=actor,
                updated_by=actor,
            )
        return consumption


def _locked_consumption(
    consumption: MaterialConsumption, expected_version: int
) -> MaterialConsumption:
    return lock_and_check(
        MaterialConsumption,
        pk=consumption.pk,
        company=consumption.company,
        expected_version=expected_version,
        entity_type=AUDIT_ENTITY_CONSUMPTION,
    )


def submit_consumption(
    consumption: MaterialConsumption, *, actor, expected_version: int
) -> MaterialConsumption:
    with transaction.atomic():
        locked = _locked_consumption(consumption, expected_version)
        if locked.status != ConsumptionStatus.DRAFT:
            raise err.InvalidStatusTransition(
                details={"status": locked.status, "target": ConsumptionStatus.SUBMITTED.value}
            )
        locked.status = ConsumptionStatus.SUBMITTED
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
        return locked


def approve_consumption(
    consumption: MaterialConsumption, *, actor, expected_version: int
) -> MaterialConsumption:
    """submitted -> approved; approved тағйирнопазир аст (ҳолати ниҳоӣ)."""
    with transaction.atomic():
        locked = _locked_consumption(consumption, expected_version)
        if locked.status != ConsumptionStatus.SUBMITTED:
            raise err.InvalidStatusTransition(
                details={"status": locked.status, "target": ConsumptionStatus.APPROVED.value}
            )
        locked.status = ConsumptionStatus.APPROVED
        locked.approved_by = actor
        locked.updated_by = actor
        locked.bump_version()
        locked.save(
            update_fields=["status", "approved_by", "updated_by", "row_version", "updated_at"]
        )
        return locked


# =============================================================================
# Баргардонӣ ба анбор
# =============================================================================
def create_material_return(
    issue: MaterialIssue,
    *,
    actor,
    warehouse: Warehouse,
    lines: Iterable[Mapping[str, Any]],
    condition: str = MaterialReturn.Condition.OK,
) -> MaterialReturn:
    if issue.status not in {IssueStatus.ISSUED, IssueStatus.PARTIALLY_RETURNED}:
        raise err.MaterialReturnInvalid(
            details={"issue": str(issue.pk), "status": issue.status, "reason": "not_issued"}
        )
    if warehouse.company_id != issue.company_id:
        raise err.WarehouseWrongTenant()
    line_specs = list(lines)
    if not line_specs:
        raise err.ValidationError(
            "Баргардонии бе сатр сохта намешавад.", details={"lines": "empty"}
        )

    company = issue.company
    with transaction.atomic():
        locked_lines = _locked_issue_lines(company, line_specs)
        material_return = MaterialReturn.objects.create(
            company=company,
            issue=issue,
            warehouse=warehouse,
            status=ReturnStatus.DRAFT,
            condition=condition,
            created_by=actor,
            updated_by=actor,
        )
        for spec in line_specs:
            issue_line = locked_lines.get(spec["issue_line"].pk)
            if issue_line is None or issue_line.issue_id != issue.pk:
                raise err.ValidationError(
                    "Сатр ба ин ҳуҷҷат тааллуқ надорад.",
                    details={"issue_line": str(spec["issue_line"].pk)},
                )
            quantity = _quantity_positive(spec["quantity"], field="quantity")
            remaining = (
                issue_line.issued_quantity
                - _consumed_so_far(issue_line)
                - _returned_committed(issue_line)
            )
            if quantity > remaining:
                raise err.MaterialReturnInvalid(
                    details={
                        "issue_line": str(issue_line.pk),
                        "issued": str(issue_line.issued_quantity),
                        "remaining": str(remaining),
                        "requested": str(quantity),
                    }
                )
            MaterialReturnLine.objects.create(
                company=company,
                material_return=material_return,
                issue_line=issue_line,
                quantity=quantity,
                created_by=actor,
                updated_by=actor,
            )
        return material_return


def _locked_return(material_return: MaterialReturn, expected_version: int) -> MaterialReturn:
    return lock_and_check(
        MaterialReturn,
        pk=material_return.pk,
        company=material_return.company,
        expected_version=expected_version,
        entity_type=AUDIT_ENTITY_RETURN,
    )


def approve_material_return(
    material_return: MaterialReturn, *, actor, expected_version: int
) -> MaterialReturn:
    with transaction.atomic():
        locked = _locked_return(material_return, expected_version)
        if locked.status != ReturnStatus.DRAFT:
            raise err.InvalidStatusTransition(
                details={"status": locked.status, "target": ReturnStatus.APPROVED.value}
            )
        locked.status = ReturnStatus.APPROVED
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
        return locked


def receive_material_return(
    material_return: MaterialReturn, *, actor, expected_version: int
) -> MaterialReturn:
    """approved -> received: ҳаракати return_to_warehouse пост мешавад.

    Damaged -> партияи quarantine: маводи вайрон ба захираи дастрас
    намедарояд (FEFO танҳо ok мегирад), вале дар ledger ҳисоб мешавад —
    гум намешавад ва барои waste/утилизатсия дастрас аст.
    """
    with transaction.atomic():
        locked = _locked_return(material_return, expected_version)
        if locked.status != ReturnStatus.APPROVED:
            raise err.InvalidStatusTransition(
                details={"status": locked.status, "target": ReturnStatus.RECEIVED.value}
            )
        issue = locked.issue
        damaged = locked.condition == MaterialReturn.Condition.DAMAGED
        specs: list[dict[str, Any]] = []
        return_lines = list(
            locked.lines.select_related(
                "issue_line__material__base_unit", "issue_line__unit", "issue_line__batch"
            ).order_by("created_at", "pk")
        )
        # Санҷиши такрорӣ зери қулф (defense-in-depth): байни create ва
        # receive метавонист истеъмол/баргардонии дигар ҷамъро аз issued
        # гузаронда бошад — воридоти фантомӣ маҳз ҳамин ҷо банд мешавад.
        locked_issue_lines = _locked_issue_lines(
            locked.company, [{"issue_line": line.issue_line} for line in return_lines]
        )
        for line in return_lines:
            issue_line = locked_issue_lines[line.issue_line_id]
            committed = _consumed_so_far(issue_line) + _returned_committed(issue_line)
            if committed > issue_line.issued_quantity:
                raise err.MaterialReturnInvalid(
                    details={
                        "reason": "over_return_detected",
                        "issue_line": str(issue_line.pk),
                        "issued": str(issue_line.issued_quantity),
                        "committed": str(committed),
                    }
                )
        for index, line in enumerate(return_lines, start=1):
            issue_line = line.issue_line
            batch = issue_line.batch
            if damaged:
                batch = StockBatch.objects.create(
                    company=locked.company,
                    material=issue_line.material,
                    batch_number=f"RET-{issue.number}-{index}",
                    quality_status=StockBatch.QualityStatus.QUARANTINE,
                    created_by=actor,
                    updated_by=actor,
                )
            specs.append(
                {
                    "material": issue_line.material,
                    # Миқдори сатр дар воҳиди issue_line аст — ба воҳиди асосӣ.
                    "quantity": services_units.convert(
                        line.quantity, issue_line.unit, issue_line.material.base_unit
                    ),
                    "unit": issue_line.material.base_unit,
                    "batch": batch,
                }
            )
        movement = services_stock.create_movement(
            locked.company,
            actor=actor,
            movement_type=StockMovement.MovementType.RETURN_TO_WAREHOUSE,
            warehouse=locked.warehouse,
            lines=specs,
            reference_type=AUDIT_ENTITY_RETURN,
            reference_id=str(locked.pk),
            reason=f"Баргардонии {issue.number}",
        )
        movement = services_stock.post_movement(
            movement, actor=actor, expected_version=movement.row_version
        )

        for line in return_lines:
            issue_line = line.issue_line
            issue_line.returned_quantity += line.quantity
            issue_line.updated_by = actor
            issue_line.bump_version()
            issue_line.save(
                update_fields=["returned_quantity", "updated_by", "row_version", "updated_at"]
            )
        if issue.status == IssueStatus.ISSUED:
            issue.status = IssueStatus.PARTIALLY_RETURNED
            issue.updated_by = actor
            issue.bump_version()
            issue.save(update_fields=["status", "updated_by", "row_version", "updated_at"])

        locked.status = ReturnStatus.RECEIVED
        locked.movement = movement
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=["status", "movement", "updated_by", "row_version", "updated_at"])
        return locked


# =============================================================================
# Партов (waste)
# =============================================================================
def create_waste(
    company,
    *,
    actor,
    warehouse: Warehouse,
    material,
    quantity: Any,
    reason: str,
    project=None,
) -> MaterialWaste:
    if not reason.strip():
        raise err.ValidationError("Барои партов сабаб ҳатмист.", details={"field": "reason"})
    if warehouse.company_id != company.id or material.company_id != company.id:
        raise err.WarehouseWrongTenant()
    if project is not None and project.company_id != company.id:
        raise err.WarehouseWrongTenant()
    return MaterialWaste.objects.create(
        company=company,
        warehouse=warehouse,
        project=project,
        material=material,
        quantity=_quantity_positive(quantity, field="quantity"),
        reason=reason,
        status=WasteStatus.DRAFT,
        created_by=actor,
        updated_by=actor,
    )


def _locked_waste(waste: MaterialWaste, expected_version: int) -> MaterialWaste:
    return lock_and_check(
        MaterialWaste,
        pk=waste.pk,
        company=waste.company,
        expected_version=expected_version,
        entity_type=AUDIT_ENTITY_WASTE,
    )


def approve_waste(waste: MaterialWaste, *, actor, expected_version: int) -> MaterialWaste:
    with transaction.atomic():
        locked = _locked_waste(waste, expected_version)
        if locked.status != WasteStatus.DRAFT:
            raise err.InvalidStatusTransition(
                details={"status": locked.status, "target": WasteStatus.APPROVED.value}
            )
        locked.status = WasteStatus.APPROVED
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
        return locked


def post_waste(waste: MaterialWaste, *, actor, expected_version: int) -> MaterialWaste:
    """approved -> posted: adjustment_out бо сабаб — камбуд бе асос намемонад.

    Партов метавонад аз партияи quarantine ҳам равад (утилизатсияи маводи
    вайрон) — бинобар ин интихоби slot сифатро маҳдуд намекунад.
    """
    with transaction.atomic():
        locked = _locked_waste(waste, expected_version)
        if locked.status != WasteStatus.APPROVED:
            raise err.InvalidStatusTransition(
                details={"status": locked.status, "target": WasteStatus.POSTED.value}
            )
        takes = _select_slots(
            locked.company,
            locked.warehouse,
            locked.material,
            locked.quantity,
            ok_quality_only=False,
            any_slot=True,
        )
        specs = [
            {
                "material": locked.material,
                "quantity": take,
                "unit": locked.material.base_unit,
                "batch": item.batch,
                "from_location": item.location,
            }
            for item, take in takes
        ]
        movement = services_stock.create_movement(
            locked.company,
            actor=actor,
            movement_type=StockMovement.MovementType.ADJUSTMENT_OUT,
            warehouse=locked.warehouse,
            lines=specs,
            reference_type=AUDIT_ENTITY_WASTE,
            reference_id=str(locked.pk),
            reason=locked.reason,
        )
        movement = services_stock.post_movement(
            movement, actor=actor, expected_version=movement.row_version
        )
        locked.status = WasteStatus.POSTED
        locked.movement = movement
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=["status", "movement", "updated_by", "row_version", "updated_at"])
        return locked
