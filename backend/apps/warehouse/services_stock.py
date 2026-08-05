"""Қабати service-и ledger-и захира (Phase 6.4) — ҲАМА дар transaction.atomic.

*** ЧАРО ҚУЛФ БО ТАРТИБИ ДЕТЕРМИНИСТӢ (СОРТ АЗ РӮИ PK) ***

Пости ҳаракат метавонад якбора чанд StockItem-ро дахл кунад. Агар ду
transaction ҳамон ду сатрро бо тартиби ГУНОГУН қулф кунанд (A: 1→2, B: 2→1),
PostgreSQL deadlock медиҳад. Ҳамаи қулфҳои ин модул аз рӯи `pk`-и
мураттабшуда гирифта мешаванд — тартиби глобалии ягона, deadlock номумкин.

*** ЧАРО САНҶИШИ БАЛАНС ДАР ДОХИЛИ ҚУЛФ АСТ ***

`available >= q`-ро берун аз қулф санҷидан бефоида аст: байни санҷиш ва
навиштан ҳарифи дигар баланси ҳамон сатрро кам карда метавонад. Ҳамаи
санҷишҳо пас аз `SELECT ... FOR UPDATE` мераванд (дар SQLite no-op — тестҳои
маҳаллӣ; дар PostgreSQL қулфи воқеӣ). Ҳимояи охирин CheckConstraint-ҳои
`StockItem` мебошанд.

*** ЧАРО `allow_negative_stock` ҲОЗИР ТАНҲО ХАТОРО ИНТИХОБ МЕКУНАД ***

Сиёсати «захираи манфӣ иҷозат» бо CheckConstraint-и `on_hand >= 0` дар як
база зиндагӣ карда наметавонад — фаъол кардани он мигратсияи ҷудогонаи
constraint-ро металабад (мавҷи оянда). То он вақт хомӯш будани флаг
`StockInsufficient` медиҳад; фаъол буданаш бошад дар қабати service роҳ
медиҳад ва constraint-и база ҳимояи охирин мемонад.
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from decimal import Decimal
from typing import Any

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.common import exceptions as err
from apps.common.versioning import lock_and_check
from apps.procurement.models_foundation import DocumentType
from apps.procurement.services_approvals import get_settings
from apps.procurement.services_sequences import allocate_number

from . import events, notifications, services_units
from .models_stock import (
    StockCount,
    StockCountLine,
    StockItem,
    StockMovement,
    StockMovementLine,
    StockReservation,
    Warehouse,
)

MovementType = StockMovement.MovementType
MovementStatus = StockMovement.Status

#: Навъҳое, ки балансро ЗИЁД мекунанд.
INBOUND_TYPES = frozenset(
    {
        MovementType.RECEIPT,
        MovementType.ADJUSTMENT_IN,
        MovementType.RETURN_TO_WAREHOUSE,
        MovementType.TRANSFER_IN,
    }
)
#: Навъҳое, ки балансро КАМ мекунанд.
OUTBOUND_TYPES = frozenset(
    {
        MovementType.ISSUE,
        MovementType.CONSUMPTION,
        MovementType.ADJUSTMENT_OUT,
        MovementType.RETURN_TO_SUPPLIER,
        MovementType.TRANSFER_OUT,
    }
)

#: Навъи ҳаракат -> навъи ҳуҷҷат барои рақамгузорӣ (`allocate_number`).
MOVEMENT_DOCUMENT_TYPES: dict[str, str] = {
    MovementType.RECEIPT: DocumentType.GOODS_RECEIPT,
    MovementType.RETURN_TO_WAREHOUSE: DocumentType.GOODS_RECEIPT,
    MovementType.ISSUE: DocumentType.MATERIAL_ISSUE,
    MovementType.CONSUMPTION: DocumentType.MATERIAL_ISSUE,
    MovementType.RETURN_TO_SUPPLIER: DocumentType.MATERIAL_ISSUE,
    MovementType.TRANSFER_OUT: DocumentType.STOCK_TRANSFER,
    MovementType.TRANSFER_IN: DocumentType.STOCK_TRANSFER,
    MovementType.ADJUSTMENT_IN: DocumentType.STOCK_ADJUSTMENT,
    MovementType.ADJUSTMENT_OUT: DocumentType.STOCK_ADJUSTMENT,
    # Reversal ҳуҷҷати ислоҳист — рақами ADJ мегирад, новобаста аз навъи асл.
    MovementType.REVERSAL: DocumentType.STOCK_ADJUSTMENT,
}

AUDIT_ENTITY_MOVEMENT = "stock_movement"
AUDIT_ENTITY_RESERVATION = "stock_reservation"
AUDIT_ENTITY_COUNT = "stock_count"


def _allow_negative(company) -> bool:
    settings_row = get_settings(company)
    return bool(settings_row and settings_row.allow_negative_stock)


def _quantity_positive(quantity: Decimal) -> Decimal:
    quantity = Decimal(str(quantity))
    if quantity <= 0:
        raise err.ValidationError(
            "Миқдор бояд аз сифр зиёд бошад.", details={"quantity": str(quantity)}
        )
    return quantity


# =============================================================================
# Сохтани ҳаракат (draft)
# =============================================================================
def create_movement(
    company,
    *,
    actor,
    movement_type: str,
    warehouse: Warehouse,
    lines: Iterable[Mapping[str, Any]],
    destination_warehouse: Warehouse | None = None,
    reference_type: str = "",
    reference_id: str = "",
    reason: str = "",
    _internal_transfer: bool = False,
) -> StockMovement:
    """Ҳаракати draft месозад; рақам фавран бахшида мешавад.

    Ҳар сатр: `material`, `quantity`, `unit` (ҳатмӣ) + `batch`/`serial`/
    `from_location`/`to_location` (ихтиёрӣ). Мувофиқати воҳид ҳамин ҷо
    санҷида мешавад, то ҳуҷҷати draft-и аз аввал вайрон сохта нашавад.
    """
    if movement_type not in INBOUND_TYPES and movement_type not in OUTBOUND_TYPES:
        raise err.ValidationError(
            "Навъи ҳаракат барои сохтан нодуруст аст.",
            details={"movement_type": movement_type},
        )
    if (
        movement_type in {MovementType.TRANSFER_OUT, MovementType.TRANSFER_IN}
        and not _internal_transfer
    ):
        # Transfer ҳамеша ҷуфти атомист (transfer()); нисфи танҳо аз аввал
        # захираи фантомӣ месохт — сохтани якканисфа аз берун манъ.
        raise err.StockTransferInvalid(
            details={"reason": "unpaired_transfer_movement", "movement_type": movement_type}
        )
    if warehouse.company_id != company.id:
        raise err.WarehouseWrongTenant()
    if destination_warehouse is not None and destination_warehouse.company_id != company.id:
        raise err.WarehouseWrongTenant()

    line_specs = list(lines)
    if not line_specs:
        raise err.ValidationError("Ҳаракат бе сатр сохта намешавад.", details={"lines": "empty"})

    for spec in line_specs:
        _validate_line_spec(company, warehouse, destination_warehouse, spec)

    with transaction.atomic():
        number = allocate_number(company, MOVEMENT_DOCUMENT_TYPES[movement_type])
        movement = StockMovement.objects.create(
            company=company,
            number=number,
            movement_type=movement_type,
            status=MovementStatus.DRAFT,
            warehouse=warehouse,
            destination_warehouse=destination_warehouse,
            reference_type=reference_type,
            reference_id=reference_id,
            reason=reason,
            created_by=actor,
            updated_by=actor,
        )
        for spec in line_specs:
            StockMovementLine.objects.create(
                company=company,
                movement=movement,
                material=spec["material"],
                batch=spec.get("batch"),
                serial=spec.get("serial"),
                from_location=spec.get("from_location"),
                to_location=spec.get("to_location"),
                quantity=_quantity_positive(spec["quantity"]),
                unit=spec["unit"],
                created_by=actor,
                updated_by=actor,
            )
    return movement


def _validate_line_spec(company, warehouse, destination_warehouse, spec: Mapping[str, Any]) -> None:
    material = spec["material"]
    unit = spec["unit"]
    if material.company_id != company.id or unit.company_id != company.id:
        raise err.WarehouseWrongTenant()
    _quantity_positive(spec["quantity"])

    # Воҳид бояд бо воҳиди асосии мавод мувофиқ ё табдилшаванда бошад.
    if unit.pk != material.base_unit_id:
        try:
            services_units.convert(Decimal("1"), unit, material.base_unit)
        except err.UnitConversionInvalid as exc:
            raise err.MaterialUnitInvalid(
                details={
                    "material": str(material.pk),
                    "unit": str(unit.pk),
                    "base_unit": str(material.base_unit_id),
                }
            ) from exc

    batch = spec.get("batch")
    if batch is not None and (batch.company_id != company.id or batch.material_id != material.pk):
        raise err.ValidationError(
            "Партия ба ин мавод тааллуқ надорад.", details={"batch": str(batch.pk)}
        )
    serial = spec.get("serial")
    if serial is not None and (
        serial.company_id != company.id or serial.material_id != material.pk
    ):
        raise err.ValidationError(
            "Рақами силсилавӣ ба ин мавод тааллуқ надорад.", details={"serial": str(serial.pk)}
        )

    allowed_wh_ids = {warehouse.pk}
    if destination_warehouse is not None:
        allowed_wh_ids.add(destination_warehouse.pk)
    for key in ("from_location", "to_location"):
        location = spec.get(key)
        if location is not None and location.warehouse_id not in allowed_wh_ids:
            raise err.WarehouseLocationInvalid(details={"field": key, "location": str(location.pk)})


# =============================================================================
# Пост
# =============================================================================
def post_movement(movement: StockMovement, *, actor, expected_version: int) -> StockMovement:
    """Танҳо draft -> posted; балансҳо зери қулф, бо тартиби детерминистӣ.

    Пости такрорӣ `StockMovementAlreadyPosted` (409) медиҳад — на «хомӯшона
    ҳамон натиҷа», зеро клиенте, ки version-и дурустро дорад ва пости дуюм
    мефиристад, эҳтимолан ҳуҷҷати нодурустро пост карданист.

    Пеш аз пост бандҳои МУҲЛАТГУЗАШТА озод мешаванд (lazy expiry): вагарна
    захираи «яхкарда»-и банди фаромӯшшуда ҳар содиротро абадан 422 мекард.
    """
    expire_due_reservations(
        movement.company,
        warehouse_id=movement.warehouse_id,
        material_ids=list(movement.lines.values_list("material_id", flat=True)),
        actor=actor,
    )
    with transaction.atomic():
        locked = lock_and_check(
            StockMovement,
            pk=movement.pk,
            company=movement.company,
            expected_version=expected_version,
            entity_type=AUDIT_ENTITY_MOVEMENT,
        )
        _apply_post(locked, actor=actor)
        return locked


def _apply_post(movement: StockMovement, *, actor) -> None:
    """Пости воқеӣ — movement аллакай қулфшуда ва дар transaction аст."""
    if movement.status == MovementStatus.POSTED:
        raise err.StockMovementAlreadyPosted(details={"movement": str(movement.pk)})
    if movement.status != MovementStatus.DRAFT:
        raise err.InvalidStatusTransition(
            details={"status": movement.status, "target": MovementStatus.POSTED.value}
        )

    lines = list(
        movement.lines.select_related("material__base_unit", "unit").order_by("created_at", "pk")
    )
    if not lines:
        raise err.ValidationError(
            "Ҳаракати бе сатр пост намешавад.", details={"movement": str(movement.pk)}
        )

    direction = _movement_direction(movement)
    allow_negative = _allow_negative(movement.company)

    # Ҳар сатр -> калиди slot ва фарқияти миқдор (дар воҳиди асосии мавод).
    deltas: dict[tuple, Decimal] = {}
    for line in lines:
        quantity = services_units.convert(line.quantity, line.unit, line.material.base_unit)
        location = _slot_location(movement, line, direction)
        # Ҷойгири ҲАЛШУДА ва делтаи асосӣ дар сатр сабт мешаванд: reversal
        # маҳз ҳаминҳоро мегирад, на пешфарзи/factor-и лаҳзаи reversal.
        line.posted_base_quantity = quantity
        if direction > 0:
            line.resolved_to_location = location
        else:
            line.resolved_from_location = location
        line.save(
            update_fields=[
                "posted_base_quantity",
                "resolved_from_location",
                "resolved_to_location",
                "updated_at",
            ]
        )
        key = (
            movement.warehouse_id,
            location.pk if location is not None else None,
            line.material_id,
            line.batch_id,
            line.serial_id,
        )
        deltas[key] = deltas.get(key, Decimal("0")) + direction * quantity

    items = _locked_items(movement.company, deltas.keys())
    for key, delta in deltas.items():
        item = items[key]
        new_on_hand = item.quantity_on_hand + delta
        if new_on_hand < 0 and not allow_negative:
            raise err.StockInsufficient(
                details={
                    "material": str(key[2]),
                    "warehouse": str(key[0]),
                    "requested": str(-delta),
                    "on_hand": str(item.quantity_on_hand),
                }
            )
        if new_on_hand < item.quantity_reserved:
            # Инварианти reserved <= on_hand — миқдори бандшуда дахлнопазир аст.
            raise err.StockInsufficient(
                details={
                    "reason": "reserved_stock_protected",
                    "material": str(key[2]),
                    "on_hand": str(item.quantity_on_hand),
                    "reserved": str(item.quantity_reserved),
                }
            )
        item.quantity_on_hand = new_on_hand
        item.updated_by = actor
        item.bump_version()
        item.save(update_fields=["quantity_on_hand", "updated_by", "row_version", "updated_at"])

    movement.status = MovementStatus.POSTED
    movement.posted_at = timezone.now()
    movement.posted_by = actor
    movement.updated_by = actor
    movement.bump_version()
    movement.save(
        update_fields=[
            "status",
            "posted_at",
            "posted_by",
            "updated_by",
            "row_version",
            "updated_at",
        ]
    )


def _movement_direction(movement: StockMovement) -> int:
    """+1 воридот, -1 содирот; reversal самти аслро БАРЪАКС мекунад."""
    movement_type = movement.movement_type
    if movement_type == MovementType.REVERSAL:
        original = movement.reversed_movement
        if original is None:
            raise err.StockMovementReversalInvalid(
                details={"reason": "reversal_without_original", "movement": str(movement.pk)}
            )
        return -_direction_of_type(original.movement_type)
    return _direction_of_type(movement_type)


def _direction_of_type(movement_type: str) -> int:
    if movement_type in INBOUND_TYPES:
        return 1
    if movement_type in OUTBOUND_TYPES:
        return -1
    # reservation/reservation_release ҳаракати баланс нестанд — пост манъ.
    raise err.ValidationError(
        "Ин навъи ҳаракат пост намешавад.", details={"movement_type": movement_type}
    )


def _slot_location(movement: StockMovement, line: StockMovementLine, direction: int):
    """Ҷойгири slot: воридот -> to_location, содирот -> from_location.

    Агар сатр ҷойгир надошта бошад, ҷойгири пешфарзи анбор меравад (агар
    таъин шуда бошад) — «анбори бе ҷойгир» ҳам кор мекунад (location NULL).

    REVERSAL истисност: сатрҳояш аз ҷойгирҳои ҲАЛШУДАИ ҳаракати асл нусха
    шудаанд ва бояд АЙНАН ҳамон slot-ро зананд — пешфарзи анбор ин ҷо
    ҳаргиз татбиқ намешавад (вагарна reversal ба slot-и дигар мерафт).
    """
    if movement.movement_type == MovementType.REVERSAL:
        return line.to_location if direction > 0 else line.from_location
    if direction > 0:
        return line.to_location or movement.warehouse.default_receiving_location
    return line.from_location or movement.warehouse.default_issue_location


def _locked_items(company, keys) -> dict[tuple, StockItem]:
    """Slot-ҳоро меёбад/месозад ва бо тартиби pk қулф мекунад.

    Сохтан пеш аз қулф аст: сатри нав бо 0 безарар аст, вале қулфи ниҳоӣ
    ҳатман тавассути ЯК query-и мураттабшуда меравад — тартиби детерминистӣ.
    Сохтани ҳамзамон бо savepoint + бозхонӣ пӯшида мешавад (ҳамон намунаи
    `services_sequences._locked_sequence`).
    """
    key_list = list(keys)
    pk_by_key: dict[tuple, Any] = {}
    for key in key_list:
        warehouse_id, location_id, material_id, batch_id, serial_id = key
        lookup = {
            "company": company,
            "warehouse_id": warehouse_id,
            "location_id": location_id,
            "material_id": material_id,
            "batch_id": batch_id,
            "serial_id": serial_id,
        }
        row = StockItem.objects.filter(**lookup).order_by().values_list("pk", flat=True).first()
        if row is None:
            try:
                with transaction.atomic():
                    row = StockItem.objects.create(**lookup).pk
            except IntegrityError:
                row = (
                    StockItem.objects.filter(**lookup)
                    .order_by()
                    .values_list("pk", flat=True)
                    .first()
                )
        if row is None:  # pragma: no cover — танҳо дар race-и аз даст рафта
            raise err.Conflict("Slot-и захира дастрас нест — такрор кунед.")
        pk_by_key[key] = row

    locked = {
        item.pk: item
        for item in StockItem.objects.filter(pk__in=pk_by_key.values())
        .order_by("pk")
        .select_for_update()
    }
    return {key: locked[pk] for key, pk in pk_by_key.items()}


# =============================================================================
# Reversal (append-only)
# =============================================================================
#: reference_type -> амали ҳуҷҷатӣ, ки ба ҷои reversal-и мустақим меравад.
#: Ҳаракати ҳуҷҷатдорро мустақим reversal кардан ҳуҷҷат ва ledger-ро абадан
#: ҷудо мекард (масалан GRN posted мемонд, вале захира сифр мешуд).
_DOCUMENT_REVERSE_ACTIONS: dict[str, str] = {
    "goods_receipt": "goods_receipt.reverse (reverse_receipt)",
    "material_issue": "material_issue flow",
    "material_return": "material_return flow",
    "supplier_return": "supplier_return flow",
    "material_waste": "material_waste flow",
    AUDIT_ENTITY_COUNT: "stock_count (барӯйхатгирии нав)",
    AUDIT_ENTITY_RESERVATION: "stock_reservation flow",
}

_TRANSFER_TYPES = frozenset({MovementType.TRANSFER_OUT, MovementType.TRANSFER_IN})


def reverse_movement(
    movement: StockMovement,
    *,
    actor,
    reason: str,
    expected_version: int,
    via_document: bool = False,
) -> StockMovement:
    """Ҳаракати НАВИ reversal месозад ва фавран пост мекунад.

    Сатрҳои асл ДАХЛ намешаванд (append-only): reversal нусхаи сатрҳо бо
    ҷойгирҳои ҲАЛШУДАИ баръакс ва делтаи воқеан татбиқшуда (воҳиди асосӣ)
    аст. Ҳаракати асл ҳолати `reversed` мегирад, то reversal-и такрорӣ ҳам
    дар service, ҳам дар constraint-и база банд шавад.

    Қоидаҳои иловагӣ:
    - Ҳаракати ҳуҷҷатдор (reference_type пур) мустақим reversal намешавад —
      422 бо ишора ба амали ҳуҷҷат; қабатҳои ҳуҷҷатӣ `via_document=True`
      медиҳанд (масалан `services_receiving.reverse_receipt`).
    - Нисфи ҷуфти transfer танҳо ЯКҶОЯ бо нисфи дигараш reversal мешавад —
      ҳарду тараф дар як transaction, вагарна захираи фантомӣ пайдо мешуд.
    """
    with transaction.atomic():
        original = lock_and_check(
            StockMovement,
            pk=movement.pk,
            company=movement.company,
            expected_version=expected_version,
            entity_type=AUDIT_ENTITY_MOVEMENT,
        )
        if original.status != MovementStatus.POSTED:
            raise err.StockMovementReversalInvalid(
                details={"status": original.status, "movement": str(original.pk)}
            )
        if not via_document and original.reference_type:
            raise err.StockMovementReversalInvalid(
                details={
                    "reason": "documented_movement",
                    "movement": str(original.pk),
                    "reference_type": original.reference_type,
                    "reference_id": original.reference_id,
                    "use_instead": _DOCUMENT_REVERSE_ACTIONS.get(
                        original.reference_type, "амали ҳуҷҷати манбаъ"
                    ),
                }
            )

        if original.movement_type in _TRANSFER_TYPES:
            return _reverse_transfer_pair(original, actor=actor, reason=reason)

        return _create_posted_reversal(original, actor=actor, reason=reason)


def _reverse_transfer_pair(original: StockMovement, *, actor, reason: str) -> StockMovement:
    """Ҳарду нисфи ҷуфти transfer-ро дар ҲАМИН transaction бармегардонад.

    Ҷуфти бепайванд (маълумоти пеш аз мигратсия) бо хатои возеҳ манъ аст —
    reversal-и як тараф захираи фантомӣ месохт.
    """
    if original.transfer_pair_id is None:
        raise err.StockMovementReversalInvalid(
            details={
                "reason": "transfer_pair_missing",
                "movement": str(original.pk),
                "movement_type": original.movement_type,
            }
        )
    pair = (
        StockMovement.objects.for_company(original.company)
        .order_by()
        .select_for_update()
        .get(pk=original.transfer_pair_id)
    )
    if pair.status != MovementStatus.POSTED:
        raise err.StockMovementReversalInvalid(
            details={
                "reason": "transfer_pair_not_posted",
                "movement": str(original.pk),
                "pair": str(pair.pk),
                "pair_status": pair.status,
            }
        )
    # Аввал тарафи IN (аз анбори қабул мебарояд — санҷиши available), баъд
    # тарафи OUT (ба анбори манбаъ бармегардад). Ҳарду дар як transaction:
    # ё ҳарду, ё ҳеҷ кадом.
    ordered = sorted(
        (original, pair),
        key=lambda m: 0 if m.movement_type == MovementType.TRANSFER_IN else 1,
    )
    reversals: dict[Any, StockMovement] = {}
    for half in ordered:
        reversals[half.pk] = _create_posted_reversal(half, actor=actor, reason=reason)
    return reversals[original.pk]


def _create_posted_reversal(original: StockMovement, *, actor, reason: str) -> StockMovement:
    """Reversal-и як ҳаракати қулфшудаи POSTED: сохтан + пост + reversed."""
    if (
        StockMovement.objects.for_company(original.company)
        .filter(reversed_movement=original, status=MovementStatus.POSTED)
        .exists()
    ):
        raise err.StockMovementReversalInvalid(
            details={"reason": "already_reversed", "movement": str(original.pk)}
        )

    number = allocate_number(original.company, MOVEMENT_DOCUMENT_TYPES[MovementType.REVERSAL])
    reversal = StockMovement.objects.create(
        company=original.company,
        number=number,
        movement_type=MovementType.REVERSAL,
        status=MovementStatus.DRAFT,
        warehouse=original.warehouse,
        destination_warehouse=original.destination_warehouse,
        reference_type=AUDIT_ENTITY_MOVEMENT,
        reference_id=str(original.pk),
        reason=reason,
        reversed_movement=original,
        created_by=actor,
        updated_by=actor,
    )
    for line in original.lines.select_related("material__base_unit").order_by("created_at", "pk"):
        # Делтаи воқеан татбиқшуда (воҳиди асосӣ, лаҳзаи пост) — на табдили
        # нав бо factor-и эҳтимолан таҳриршуда. Fallback барои сатрҳои кӯҳна.
        if line.posted_base_quantity is not None:
            quantity = line.posted_base_quantity
            unit = line.material.base_unit
        else:  # pragma: no cover — танҳо маълумоти пеш аз мигратсия
            quantity = line.quantity
            unit = line.unit
        StockMovementLine.objects.create(
            company=original.company,
            movement=reversal,
            material=line.material,
            batch=line.batch,
            serial=line.serial,
            # Ҷойгирҳои ҲАЛШУДА баръакс: аз кадом slot воқеан даромада буд,
            # аз ҳамон мебарояд (на аз пешфарзи имрӯзаи анбор).
            from_location=line.resolved_to_location or line.to_location,
            to_location=line.resolved_from_location or line.from_location,
            quantity=quantity,
            unit=unit,
            created_by=actor,
            updated_by=actor,
        )
    _apply_post(reversal, actor=actor)

    original.status = MovementStatus.REVERSED
    original.updated_by = actor
    original.bump_version()
    original.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
    return reversal


def cancel_movement(movement: StockMovement, *, actor, expected_version: int) -> StockMovement:
    """Танҳо draft -> cancelled; ҳуҷҷати пости шуда танҳо reversal мешавад."""
    with transaction.atomic():
        locked = lock_and_check(
            StockMovement,
            pk=movement.pk,
            company=movement.company,
            expected_version=expected_version,
            entity_type=AUDIT_ENTITY_MOVEMENT,
        )
        if locked.status == MovementStatus.POSTED:
            raise err.StockMovementAlreadyPosted(details={"movement": str(locked.pk)})
        if locked.status != MovementStatus.DRAFT:
            raise err.InvalidStatusTransition(
                details={"status": locked.status, "target": MovementStatus.CANCELLED.value}
            )
        locked.status = MovementStatus.CANCELLED
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
        return locked


# =============================================================================
# Интиқол — ҷуфти атомӣ
# =============================================================================
def transfer(
    source_warehouse: Warehouse,
    destination_warehouse: Warehouse,
    lines: Iterable[Mapping[str, Any]],
    *,
    actor,
) -> tuple[StockMovement, StockMovement]:
    """Ду ҳаракати ҷуфт (transfer_out + transfer_in) дар ЯК transaction.

    Ё ҳарду пост мешаванд, ё ҳеҷ кадом — нокомии дуюм тамоми transaction-ро
    бармегардонад ва ҳатто ҳаракати аввал ҳам сохта намешавад.
    """
    if source_warehouse.pk == destination_warehouse.pk:
        raise err.StockTransferInvalid(details={"reason": "self_transfer"})
    if source_warehouse.company_id != destination_warehouse.company_id:
        raise err.StockTransferInvalid(details={"reason": "cross_tenant"})

    company = source_warehouse.company
    line_specs = list(lines)

    # Содирот аз анбори манбаъ — бандҳои муҳлатгузашта аввал озод мешаванд.
    expire_due_reservations(
        company,
        warehouse_id=source_warehouse.pk,
        material_ids=[spec["material"].pk for spec in line_specs],
        actor=actor,
    )
    with transaction.atomic():
        out_movement = create_movement(
            company,
            actor=actor,
            movement_type=MovementType.TRANSFER_OUT,
            warehouse=source_warehouse,
            destination_warehouse=destination_warehouse,
            lines=[
                {**spec, "to_location": None}  # содирот танҳо from_location дорад
                for spec in line_specs
            ],
            _internal_transfer=True,
        )
        in_movement = create_movement(
            company,
            actor=actor,
            movement_type=MovementType.TRANSFER_IN,
            warehouse=destination_warehouse,
            destination_warehouse=source_warehouse,
            lines=[
                {**spec, "from_location": None}  # воридот танҳо to_location дорад
                for spec in line_specs
            ],
            _internal_transfer=True,
        )
        # Пайванди дуҷонибаи ҷуфт: reversal ҳарду тарафро атомӣ мегардонад
        # (ниг. `_reverse_transfer_pair`); нисфи танҳо дигар reversal намешавад.
        out_movement.transfer_pair = in_movement
        out_movement.save(update_fields=["transfer_pair", "updated_at"])
        in_movement.transfer_pair = out_movement
        in_movement.save(update_fields=["transfer_pair", "updated_at"])
        _apply_post_locked(out_movement, actor=actor)
        _apply_post_locked(in_movement, actor=actor)
        # Пас аз commit: dispatched/received + сатҳи захираи анбори манбаъ
        # (интиқол метавонад маводро аз reorder_level поин барад).
        material_ids = [spec["material"].pk for spec in line_specs]
        company_id = company.pk
        transaction.on_commit(
            lambda: notifications.emit_transfer(
                out_movement, events.MATERIAL_TRANSFER_DISPATCHED, actor=actor
            )
        )
        transaction.on_commit(
            lambda: notifications.emit_transfer(
                in_movement, events.MATERIAL_TRANSFER_RECEIVED, actor=actor
            )
        )
        transaction.on_commit(
            lambda: notifications.broadcast_stock_levels(company_id, material_ids)
        )
        return out_movement, in_movement


def _apply_post_locked(movement: StockMovement, *, actor) -> None:
    """Пости ҳаракати навсохта дар ҳамон transaction (бе version-и беруна)."""
    locked = (
        StockMovement.objects.for_company(movement.company)
        .order_by()
        .select_for_update()
        .get(pk=movement.pk)
    )
    _apply_post(locked, actor=actor)
    movement.refresh_from_db()


# =============================================================================
# Банд (reservation)
# =============================================================================
def expire_due_reservations(
    company,
    *,
    warehouse_id=None,
    material_ids=None,
    now=None,
    actor=None,
) -> int:
    """Бандҳои ACTIVE-и муҳлатгузаштаро (`expires_at <= now`) озод мекунад.

    Тартиби қулф ҲАМОН тартиби `release_reservation` аст (аввал банд, баъд
    slot-ҳо) — бо озодкунии дастӣ рақобат карда deadlock намеорад. Ҳар банд
    дар transaction-и хурди худ: нокомии яке дигаронро намебандад.
    Даъватҳо: пеш аз ҳар пост (`post_movement`/`transfer`) ва пеш аз банди
    нав (`reserve`) — «lazy expiry», то захира бе вазифаи фонӣ ҳам ях накунад.
    """
    now = now or timezone.now()
    queryset = StockReservation.objects.for_company(company).filter(
        status=StockReservation.Status.ACTIVE,
        expires_at__isnull=False,
        expires_at__lte=now,
    )
    if warehouse_id is not None:
        queryset = queryset.filter(warehouse_id=warehouse_id)
    if material_ids is not None:
        queryset = queryset.filter(material_id__in=list(material_ids))

    expired = 0
    for pk in list(queryset.order_by("pk").values_list("pk", flat=True)):
        with transaction.atomic():
            locked = (
                StockReservation.objects.for_company(company)
                .order_by()
                .select_for_update()
                .filter(
                    pk=pk,
                    status=StockReservation.Status.ACTIVE,
                    expires_at__lte=now,
                )
                .first()
            )
            if locked is None:  # ҳарифи параллел аллакай озод/истеъмол кард
                continue
            items = _locked_slot_items(company, locked.warehouse, locked.material, locked.batch)
            _spread(items, locked.quantity, take_reserved=True, actor=actor)
            locked.status = StockReservation.Status.EXPIRED
            locked.updated_by = actor
            locked.bump_version()
            locked.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
            expired += 1
    return expired


def reserve(
    warehouse: Warehouse,
    material,
    quantity: Decimal,
    *,
    batch=None,
    project=None,
    task=None,
    expires_at=None,
    actor=None,
) -> StockReservation:
    """Банд: available >= q зери қулф, баъд reserved += q + сатри банд."""
    quantity = _quantity_positive(quantity)
    company = warehouse.company
    if material.company_id != company.id:
        raise err.WarehouseWrongTenant()

    # Бандҳои муҳлатгузаштаи ҳамин slot аввал озод мешаванд (lazy expiry).
    expire_due_reservations(
        company, warehouse_id=warehouse.pk, material_ids=[material.pk], actor=actor
    )
    with transaction.atomic():
        items = _locked_slot_items(company, warehouse, material, batch)
        available = sum((item.quantity_available for item in items), Decimal("0"))
        if quantity > available:
            raise err.StockInsufficient(
                details={
                    "material": str(material.pk),
                    "warehouse": str(warehouse.pk),
                    "requested": str(quantity),
                    "available": str(available),
                }
            )
        _spread(items, quantity, take_reserved=False, actor=actor)
        return StockReservation.objects.create(
            company=company,
            warehouse=warehouse,
            material=material,
            batch=batch,
            quantity=quantity,
            project=project,
            task=task,
            expires_at=expires_at,
            status=StockReservation.Status.ACTIVE,
            created_by=actor,
            updated_by=actor,
        )


def release_reservation(reservation: StockReservation, *, actor) -> StockReservation:
    """active -> released; миқдори бандшуда ба «дастрас» бармегардад."""
    with transaction.atomic():
        locked = _locked_reservation(reservation)
        if locked.status != StockReservation.Status.ACTIVE:
            raise err.InvalidStatusTransition(
                details={"status": locked.status, "target": StockReservation.Status.RELEASED.value}
            )
        items = _locked_slot_items(locked.company, locked.warehouse, locked.material, locked.batch)
        _spread(items, locked.quantity, take_reserved=True, actor=actor)
        locked.status = StockReservation.Status.RELEASED
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
        return locked


def consume_reservation(reservation: StockReservation, *, actor) -> StockMovement:
    """active -> consumed; ҳаракати consumption сабти ledger мешавад.

    Reserved ва on_hand дар ҲАМОН slot-ҳо баробар кам мешаванд — аввал
    reserved (то инварианти reserved <= on_hand ҳеҷ гоҳ нашиканад), баъд
    on_hand, ва ҳаракати posted бо сатрҳо аз рӯи slot-ҳо сохта мешавад.
    """
    with transaction.atomic():
        locked = _locked_reservation(reservation)
        if locked.status != StockReservation.Status.ACTIVE:
            raise err.InvalidStatusTransition(
                details={"status": locked.status, "target": StockReservation.Status.CONSUMED.value}
            )
        company = locked.company
        items = _locked_slot_items(company, locked.warehouse, locked.material, locked.batch)
        takes = _spread(items, locked.quantity, take_reserved=True, actor=actor)

        number = allocate_number(company, MOVEMENT_DOCUMENT_TYPES[MovementType.CONSUMPTION])
        movement = StockMovement.objects.create(
            company=company,
            number=number,
            movement_type=MovementType.CONSUMPTION,
            status=MovementStatus.POSTED,
            warehouse=locked.warehouse,
            reference_type=AUDIT_ENTITY_RESERVATION,
            reference_id=str(locked.pk),
            posted_at=timezone.now(),
            posted_by=actor,
            created_by=actor,
            updated_by=actor,
        )
        for item, take in takes:
            new_on_hand = item.quantity_on_hand - take
            if new_on_hand < 0:  # pragma: no cover — reserved <= on_hand инро мебандад
                raise err.StockInsufficient(details={"material": str(locked.material_id)})
            item.quantity_on_hand = new_on_hand
            item.updated_by = actor
            item.bump_version()
            item.save(update_fields=["quantity_on_hand", "updated_by", "row_version", "updated_at"])
            StockMovementLine.objects.create(
                company=company,
                movement=movement,
                material=locked.material,
                batch=item.batch,
                serial=item.serial,
                from_location=item.location,
                resolved_from_location=item.location,
                posted_base_quantity=take,
                quantity=take,
                unit=locked.material.base_unit,
                created_by=actor,
                updated_by=actor,
            )

        locked.status = StockReservation.Status.CONSUMED
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
        return movement


def _locked_reservation(reservation: StockReservation) -> StockReservation:
    locked = (
        StockReservation.objects.for_company(reservation.company)
        .order_by()
        .select_for_update()
        .filter(pk=reservation.pk)
        .first()
    )
    if locked is None:
        raise err.NotFound()
    return locked


def _locked_slot_items(company, warehouse, material, batch) -> list[StockItem]:
    """Slot-ҳои мувофиқ бо тартиби pk қулфшуда (batch=None -> танҳо бе партия)."""
    queryset = StockItem.objects.for_company(company).filter(warehouse=warehouse, material=material)
    queryset = (
        queryset.filter(batch=batch) if batch is not None else queryset.filter(batch__isnull=True)
    )
    return list(queryset.order_by("pk").select_for_update())


def _spread(
    items: list[StockItem], quantity: Decimal, *, take_reserved: bool, actor
) -> list[tuple[StockItem, Decimal]]:
    """Миқдорро аз рӯи slot-ҳо тақсим мекунад (greedy, тартиби pk).

    `take_reserved=False`: банд кардан — reserved += take (то available).
    `take_reserved=True`: озод/истеъмол — reserved -= take (то reserved).
    """
    remaining = quantity
    takes: list[tuple[StockItem, Decimal]] = []
    for item in items:
        if remaining <= 0:
            break
        capacity = item.quantity_reserved if take_reserved else item.quantity_available
        take = min(capacity, remaining)
        if take <= 0:
            continue
        item.quantity_reserved += -take if take_reserved else take
        item.updated_by = actor
        item.bump_version()
        item.save(update_fields=["quantity_reserved", "updated_by", "row_version", "updated_at"])
        takes.append((item, take))
        remaining -= take
    if remaining > 0:
        # Барои reserve инро санҷиши available аллакай мебандад; барои release
        # ин маънои маълумоти номувозинро дорад — беҳтараш ошкоро шикастан.
        raise err.StockInsufficient(details={"reason": "slots_exhausted", "short": str(remaining)})
    return takes


# =============================================================================
# Барӯйхатгирӣ (stock count)
# =============================================================================
def create_count(warehouse: Warehouse, *, actor) -> StockCount:
    """Ҳуҷҷати барӯйхатгирии draft; рақам аз қатори ADJ."""
    with transaction.atomic():
        number = allocate_number(warehouse.company, DocumentType.STOCK_ADJUSTMENT)
        return StockCount.objects.create(
            company=warehouse.company,
            number=number,
            warehouse=warehouse,
            status=StockCount.Status.DRAFT,
            created_by=actor,
            updated_by=actor,
        )


def start_count(count: StockCount, *, actor, expected_version: int) -> StockCount:
    """draft -> in_progress: freeze — нусхаи балансҳои ҷорӣ ба сатрҳо.

    Slot-ҳо зери қулф хонда мешаванд, то snapshot дар лаҳзаи ягона бошад —
    пости ҳамзамони ҳаракат ё пеш аз freeze меафтад, ё пас аз он.
    """
    with transaction.atomic():
        locked = _locked_count(count, expected_version)
        if locked.status != StockCount.Status.DRAFT:
            raise err.InvalidStatusTransition(
                details={"status": locked.status, "target": StockCount.Status.IN_PROGRESS.value}
            )
        items = (
            StockItem.objects.for_company(locked.company)
            .filter(warehouse=locked.warehouse)
            .order_by("pk")
            .select_for_update()
        )
        for item in items:
            StockCountLine.objects.create(
                company=locked.company,
                count=locked,
                material=item.material,
                batch=item.batch,
                # Бе serial сатр slot-и serial-дорро аз slot-и оддӣ фарқ карда
                # наметавонист ва variance ба slot-и НОДУРУСТ пост мешуд.
                serial=item.serial,
                location=item.location,
                snapshot_quantity=item.quantity_on_hand,
                created_by=actor,
                updated_by=actor,
            )
        locked.status = StockCount.Status.IN_PROGRESS
        locked.snapshot_taken_at = timezone.now()
        locked.updated_by = actor
        locked.bump_version()
        locked.save(
            update_fields=["status", "snapshot_taken_at", "updated_by", "row_version", "updated_at"]
        )
        return locked


def submit_count(
    count: StockCount,
    *,
    actor,
    expected_version: int,
    counted_lines: Iterable[Mapping[str, Any]],
) -> StockCount:
    """in_progress -> submitted; шумориши воқеӣ ба сатрҳо навишта мешавад.

    `counted_lines`: [{"line_id": ..., "counted_quantity": ...}]. Сатри
    шумориданашуда `counted_quantity=None` мемонад ва дар пост эътибор надорад.
    """
    with transaction.atomic():
        locked = _locked_count(count, expected_version)
        if locked.status != StockCount.Status.IN_PROGRESS:
            raise err.InvalidStatusTransition(
                details={"status": locked.status, "target": StockCount.Status.SUBMITTED.value}
            )
        lines_by_pk = {str(line.pk): line for line in locked.lines.all()}
        for entry in counted_lines:
            line = lines_by_pk.get(str(entry["line_id"]))
            if line is None:
                raise err.ValidationError(
                    "Сатри барӯйхатгирӣ ёфт нашуд.", details={"line_id": str(entry["line_id"])}
                )
            counted = Decimal(str(entry["counted_quantity"]))
            if counted < 0:
                raise err.ValidationError(
                    "Шумориш манфӣ буда наметавонад.", details={"line_id": str(line.pk)}
                )
            line.counted_quantity = counted
            line.updated_by = actor
            line.bump_version()
            line.save(update_fields=["counted_quantity", "updated_by", "row_version", "updated_at"])
        locked.status = StockCount.Status.SUBMITTED
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
        # Фарқият дорад? Рӯйдоди stock_count.variance пас аз commit (§18.7).
        has_variance = any(
            line.counted_quantity is not None and line.counted_quantity != line.snapshot_quantity
            for line in lines_by_pk.values()
        )
        if has_variance:
            transaction.on_commit(
                lambda: notifications.emit_stock_count(
                    locked, events.STOCK_COUNT_VARIANCE, actor=actor
                )
            )
        return locked


def approve_count(count: StockCount, *, actor, expected_version: int) -> StockCount:
    with transaction.atomic():
        locked = _locked_count(count, expected_version)
        if locked.status != StockCount.Status.SUBMITTED:
            raise err.InvalidStatusTransition(
                details={"status": locked.status, "target": StockCount.Status.APPROVED.value}
            )
        locked.status = StockCount.Status.APPROVED
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
        return locked


def post_count(count: StockCount, *, actor, expected_version: int) -> list[StockMovement]:
    """approved -> posted: фарқиятҳо ҳамчун ҳаракатҳои adjustment пост мешаванд.

    Таҳрири мустақими баланс ҲЕҶ ҶО нест — ҳатто барӯйхатгирӣ аз ҳамон дари
    ягонаи ҳаракатҳо мегузарад. Пости такрорӣ 409 (`StockCountAlreadyPosted`).
    """
    with transaction.atomic():
        locked = _locked_count(count, expected_version)
        if locked.status == StockCount.Status.POSTED:
            raise err.StockCountAlreadyPosted(details={"count": str(locked.pk)})
        if locked.status != StockCount.Status.APPROVED:
            raise err.InvalidStatusTransition(
                details={"status": locked.status, "target": StockCount.Status.POSTED.value}
            )

        positive: list[dict] = []
        negative: list[dict] = []
        for line in locked.lines.select_related("material__base_unit", "serial").order_by(
            "created_at", "pk"
        ):
            variance = line.variance
            if variance is None or variance == 0:
                continue
            spec = {
                "material": line.material,
                "batch": line.batch,
                "serial": line.serial,
                "quantity": abs(variance),
                "unit": line.material.base_unit,
            }
            if variance > 0:
                positive.append({**spec, "to_location": line.location})
            else:
                negative.append({**spec, "from_location": line.location})

        movements: list[StockMovement] = []
        for movement_type, specs in (
            (MovementType.ADJUSTMENT_IN, positive),
            (MovementType.ADJUSTMENT_OUT, negative),
        ):
            if not specs:
                continue
            movement = create_movement(
                locked.company,
                actor=actor,
                movement_type=movement_type,
                warehouse=locked.warehouse,
                lines=specs,
                reference_type=AUDIT_ENTITY_COUNT,
                reference_id=str(locked.pk),
                reason=f"Барӯйхатгирии {locked.number}",
            )
            _apply_post_locked(movement, actor=actor)
            movements.append(movement)

        locked.status = StockCount.Status.POSTED
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
        return movements


def cancel_count(count: StockCount, *, actor, expected_version: int) -> StockCount:
    with transaction.atomic():
        locked = _locked_count(count, expected_version)
        if locked.status == StockCount.Status.POSTED:
            raise err.StockCountAlreadyPosted(details={"count": str(locked.pk)})
        if locked.status == StockCount.Status.CANCELLED:
            raise err.InvalidStatusTransition(
                details={"status": locked.status, "target": StockCount.Status.CANCELLED.value}
            )
        locked.status = StockCount.Status.CANCELLED
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
        return locked


def _locked_count(count: StockCount, expected_version: int) -> StockCount:
    return lock_and_check(
        StockCount,
        pk=count.pk,
        company=count.company,
        expected_version=expected_version,
        entity_type=AUDIT_ENTITY_COUNT,
    )
