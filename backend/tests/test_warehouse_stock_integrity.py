"""Аудити мухолифатии Phase 6 — cluster A: яклухтии ledger-и захира.

Regression-тестҳо барои бозёфтҳои тасдиқшуда:

1. CRITICAL — reversal-и нисфи ҷуфти transfer захираи фантомӣ месохт:
   акнун ҷуфт пайванд аст ва reversal ҳарду тарафро атомӣ бармегардонад.
2. HIGH — StockCountLine serial надошт: variance-и slot-и serial-дор ба
   slot-и оддӣ пост мешуд.
3. HIGH — reversal бо default location-ҳои ҶОРИИ анбор slot-и дигарро
   мезад: акнун ҷойгири ҲАЛШУДА дар лаҳзаи пост сабт ва истифода мешавад.
4. HIGH — reversal-и мустақими ҳаракати ҳуҷҷатдор (GRN/...) ҳуҷҷат ва
   ledger-ро абадан ҷудо мекард: акнун 422 бо ишора ба амали ҳуҷҷат.
5. HIGH — consumption/return бе қулф: акнун сатрҳои issue қулф мешаванд
   ва receive_material_return зери қулф аз нав месанҷад.
6. MEDIUM — таҳрири factor-и UnitConversion пас аз пост: reversal акнун
   делтаи воқеан татбиқшударо (воҳиди асосӣ) бармегардонад.
7. MEDIUM — reverse_receipt баргардониҳои фаъоли таъминкунандаро
   ба ҳисоб намегирифт: акнун 422.
8. LOW — expires_at-и банд мурда буд: lazy expiry дар post/reserve.
"""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from apps.common import exceptions as err
from apps.procurement import services_suppliers
from apps.projects.models import Project
from apps.warehouse import services_issues, services_receiving, services_stock
from apps.warehouse.models_catalog import Material, UnitConversion, UnitOfMeasure
from apps.warehouse.models_issues import MaterialConsumption, MaterialConsumptionLine
from apps.warehouse.models_stock import (
    StockItem,
    StockMovement,
    StockSerial,
    Warehouse,
    WarehouseLocation,
)

pytestmark = [pytest.mark.django_db]


# --- ёридиҳандаҳо ------------------------------------------------------------
def _unit(company, code="kg", category=UnitOfMeasure.Category.MASS):
    return UnitOfMeasure.objects.create(company=company, code=code, name=code, category=category)


def _material(company, unit, sku="M-001"):
    return Material.objects.create(
        company=company,
        sku=sku,
        name=f"Мавод {sku}",
        base_unit=unit,
        status=Material.Status.ACTIVE,
    )


def _warehouse(company, code="WH1"):
    return Warehouse.objects.create(company=company, code=code, name=f"Анбор {code}")


def _movement(company, actor, warehouse, material, quantity, movement_type="receipt", **line_extra):
    return services_stock.create_movement(
        company,
        actor=actor,
        movement_type=movement_type,
        warehouse=warehouse,
        lines=[
            {
                "material": material,
                "quantity": Decimal(str(quantity)),
                "unit": line_extra.pop("unit", None) or material.base_unit,
                **line_extra,
            }
        ],
    )


def _post(movement, actor):
    return services_stock.post_movement(
        movement, actor=actor, expected_version=movement.row_version
    )


def _stock(company, actor, warehouse, material, quantity, **line_extra):
    return _post(_movement(company, actor, warehouse, material, quantity, **line_extra), actor)


def _on_hand(warehouse, material) -> Decimal:
    return sum(
        (
            item.quantity_on_hand
            for item in StockItem.objects.filter(warehouse=warehouse, material=material)
        ),
        Decimal("0"),
    )


def _transfer(company, actor, source, destination, material, quantity):
    return services_stock.transfer(
        source,
        destination,
        [{"material": material, "quantity": Decimal(str(quantity)), "unit": material.base_unit}],
        actor=actor,
    )


@pytest.fixture
def env(make_company):
    company, owner, _ = make_company()
    unit = _unit(company)
    material = _material(company, unit)
    warehouse = _warehouse(company)
    return company, owner, unit, material, warehouse


# =============================================================================
# 1. Ҷуфти transfer: пайванд + reversal-и атомии ҳарду тараф
# =============================================================================
def test_transfer_pair_is_linked_both_ways(env):
    company, owner, _, material, source = env
    destination = _warehouse(company, code="WH2")
    _stock(company, owner, source, material, "100")
    out_movement, in_movement = _transfer(company, owner, source, destination, material, "40")
    assert out_movement.transfer_pair_id == in_movement.pk
    assert in_movement.transfer_pair_id == out_movement.pk


def test_reversing_transfer_out_reverses_both_sides(env):
    """Reversal-и як нисф дигар захираи фантомӣ намесозад — ҳарду тараф."""
    company, owner, _, material, source = env
    destination = _warehouse(company, code="WH2")
    _stock(company, owner, source, material, "100")
    out_movement, in_movement = _transfer(company, owner, source, destination, material, "40")

    services_stock.reverse_movement(
        out_movement,
        actor=owner,
        reason="хатои интиқол",
        expected_version=out_movement.row_version,
    )
    out_movement.refresh_from_db()
    in_movement.refresh_from_db()
    assert out_movement.status == "reversed"
    assert in_movement.status == "reversed"
    # Балансҳо пурра баргаштанд: на фантом, на камбуд.
    assert _on_hand(source, material) == Decimal("100.000")
    assert _on_hand(destination, material) == Decimal("0.000")
    # Ҳар тараф reversal-и posted-и худро дорад.
    assert (
        StockMovement.objects.filter(
            reversed_movement__in=[out_movement, in_movement], status="posted"
        ).count()
        == 2
    )


def test_reversing_transfer_in_reverses_both_sides(env):
    company, owner, _, material, source = env
    destination = _warehouse(company, code="WH2")
    _stock(company, owner, source, material, "100")
    out_movement, in_movement = _transfer(company, owner, source, destination, material, "25")

    services_stock.reverse_movement(
        in_movement, actor=owner, reason="хато", expected_version=in_movement.row_version
    )
    out_movement.refresh_from_db()
    assert out_movement.status == "reversed"
    assert _on_hand(source, material) == Decimal("100.000")
    assert _on_hand(destination, material) == Decimal("0.000")


def test_transfer_reversal_rolls_back_when_destination_consumed(env):
    """Агар анбори қабул аллакай холӣ бошад — ҳеҷ тараф reversal намешавад."""
    company, owner, _, material, source = env
    destination = _warehouse(company, code="WH2")
    _stock(company, owner, source, material, "100")
    out_movement, in_movement = _transfer(company, owner, source, destination, material, "40")
    issue = _movement(company, owner, destination, material, "40", movement_type="issue")
    _post(issue, owner)

    with pytest.raises(err.StockInsufficient):
        services_stock.reverse_movement(
            out_movement,
            actor=owner,
            reason="хато",
            expected_version=out_movement.row_version,
        )
    out_movement.refresh_from_db()
    in_movement.refresh_from_db()
    assert out_movement.status == "posted"
    assert in_movement.status == "posted"
    assert _on_hand(source, material) == Decimal("60.000")


def test_unpaired_transfer_movement_cannot_be_created(env):
    """Нисфи танҳои transfer аз берун сохта намешавад — фантом аз аввал банд."""
    company, owner, _, material, warehouse = env
    with pytest.raises(err.StockTransferInvalid):
        _movement(company, owner, warehouse, material, "5", movement_type="transfer_out")
    with pytest.raises(err.StockTransferInvalid):
        _movement(company, owner, warehouse, material, "5", movement_type="transfer_in")


def test_legacy_unpaired_transfer_reversal_rejected(env):
    """Transfer-и бепайванд (маълумоти кӯҳна) бо хатои возеҳ рад мешавад."""
    company, owner, _, material, source = env
    destination = _warehouse(company, code="WH2")
    _stock(company, owner, source, material, "100")
    out_movement, _in = _transfer(company, owner, source, destination, material, "10")
    StockMovement.objects.filter(pk=out_movement.pk).update(transfer_pair=None)
    out_movement.refresh_from_db()

    with pytest.raises(err.StockMovementReversalInvalid) as exc_info:
        services_stock.reverse_movement(
            out_movement,
            actor=owner,
            reason="хато",
            expected_version=out_movement.row_version,
        )
    assert exc_info.value.details["reason"] == "transfer_pair_missing"


# =============================================================================
# 2. StockCountLine.serial: variance ба slot-и ДУРУСТ пост мешавад
# =============================================================================
def test_stock_count_tracks_serial_slots(env):
    company, owner, _, material, warehouse = env
    serial = StockSerial.objects.create(company=company, material=material, serial_number="SN-1")
    _stock(company, owner, warehouse, material, "1", serial=serial)
    _stock(company, owner, warehouse, material, "100")

    count = services_stock.create_count(warehouse, actor=owner)
    count = services_stock.start_count(count, actor=owner, expected_version=count.row_version)
    lines = list(count.lines.all())
    serial_line = next(line for line in lines if line.serial_id == serial.pk)
    plain_line = next(line for line in lines if line.serial_id is None)

    # Воҳиди serial-дор гум шудааст; slot-и оддӣ дуруст аст.
    count = services_stock.submit_count(
        count,
        actor=owner,
        expected_version=count.row_version,
        counted_lines=[
            {"line_id": serial_line.pk, "counted_quantity": Decimal("0")},
            {"line_id": plain_line.pk, "counted_quantity": Decimal("100")},
        ],
    )
    count = services_stock.approve_count(count, actor=owner, expected_version=count.row_version)
    services_stock.post_count(count, actor=owner, expected_version=count.row_version)

    serial_item = StockItem.objects.get(warehouse=warehouse, material=material, serial=serial)
    plain_item = StockItem.objects.get(warehouse=warehouse, material=material, serial__isnull=True)
    # Пештар: slot-и serial 1.000 мемонд ва slot-и оддӣ ба 99.000 мефаромад.
    assert serial_item.quantity_on_hand == Decimal("0.000")
    assert plain_item.quantity_on_hand == Decimal("100.000")


# =============================================================================
# 3. Reversal бо ҷойгирҳои ҲАЛШУДА, на пешфарзҳои ҷории анбор
# =============================================================================
def test_reversal_targets_resolved_default_location(env):
    company, owner, _, material, warehouse = env
    receiving = WarehouseLocation.objects.create(
        company=company, warehouse=warehouse, code="RCV", kind="zone"
    )
    issue_loc = WarehouseLocation.objects.create(
        company=company, warehouse=warehouse, code="ISS", kind="zone"
    )
    warehouse.default_receiving_location = receiving
    warehouse.default_issue_location = issue_loc
    warehouse.save(update_fields=["default_receiving_location", "default_issue_location"])

    movement = _stock(company, owner, warehouse, material, "50")
    rcv_item = StockItem.objects.get(warehouse=warehouse, material=material, location=receiving)
    assert rcv_item.quantity_on_hand == Decimal("50.000")

    # Пештар: reversal аз default_issue (ISS, холӣ) мебаромад -> 422 ва slot-и
    # RCV бо 50.000 «яхкарда» мемонд. Акнун маҳз RCV холӣ мешавад.
    services_stock.reverse_movement(
        movement, actor=owner, reason="хато", expected_version=movement.row_version
    )
    rcv_item.refresh_from_db()
    assert rcv_item.quantity_on_hand == Decimal("0.000")
    assert not StockItem.objects.filter(
        warehouse=warehouse, material=material, location=issue_loc
    ).exists()


# =============================================================================
# 6. Reversal делтаи воқеан татбиқшударо бармегардонад (factor тағйир ёбад ҳам)
# =============================================================================
def test_reversal_immune_to_conversion_factor_edit(env):
    company, owner, unit, material, warehouse = env
    bag = _unit(company, code="bag")
    conversion = UnitConversion.objects.create(
        company=company, from_unit=bag, to_unit=unit, factor=Decimal("5")
    )
    movement = _stock(company, owner, warehouse, material, "10", unit=bag)  # +50 кг
    assert _on_hand(warehouse, material) == Decimal("50.000")

    conversion.factor = Decimal("6")
    conversion.save(update_fields=["factor", "updated_at"])

    # Пештар: reversal 10 халтаро бо factor-и НАВ табдил мекард (-60) -> 422.
    services_stock.reverse_movement(
        movement, actor=owner, reason="хато", expected_version=movement.row_version
    )
    assert _on_hand(warehouse, material) == Decimal("0.000")


# =============================================================================
# 4. Ҳаракати ҳуҷҷатдор мустақим reversal намешавад (422 + ишора)
# =============================================================================
def _adhoc_posted_receipt(company, actor, warehouse, material, quantity, supplier=None):
    receipt = services_receiving.create_receipt(
        company,
        actor=actor,
        warehouse=warehouse,
        supplier=supplier,
        lines=[{"material": material, "quantity_received": Decimal(str(quantity))}],
    )
    receipt = services_receiving.receive_receipt(
        receipt, actor=actor, expected_version=receipt.row_version
    )
    return services_receiving.post_receipt(
        receipt, actor=actor, expected_version=receipt.row_version
    )


def test_direct_reversal_of_documented_movement_rejected(env):
    company, owner, _, material, warehouse = env
    receipt = _adhoc_posted_receipt(company, owner, warehouse, material, "30")
    movement = StockMovement.objects.get(pk=receipt.movement_id)

    with pytest.raises(err.StockMovementReversalInvalid) as exc_info:
        services_stock.reverse_movement(
            movement, actor=owner, reason="хато", expected_version=movement.row_version
        )
    details = exc_info.value.details
    assert details["reason"] == "documented_movement"
    assert details["reference_type"] == "goods_receipt"
    assert "reverse_receipt" in details["use_instead"]
    # Ҳуҷҷат ва ledger ҳамоҳанг монданд.
    receipt.refresh_from_db()
    movement.refresh_from_db()
    assert receipt.status == "posted"
    assert movement.status == "posted"
    assert _on_hand(warehouse, material) == Decimal("30.000")


def test_reverse_receipt_still_works_via_document_path(env):
    company, owner, _, material, warehouse = env
    receipt = _adhoc_posted_receipt(company, owner, warehouse, material, "30")
    services_receiving.reverse_receipt(
        receipt, actor=owner, reason="хато", expected_version=receipt.row_version
    )
    receipt.refresh_from_db()
    assert receipt.status == "reversed"
    assert _on_hand(warehouse, material) == Decimal("0.000")


# =============================================================================
# 7. reverse_receipt бо баргардонии фаъоли таъминкунанда манъ аст
# =============================================================================
def test_reverse_receipt_blocked_by_active_supplier_return(env):
    company, owner, _, material, warehouse = env
    supplier = services_suppliers.create_supplier(
        company, actor=owner, legal_name="Таъминкунанда ҶДММ", tax_id=""
    )
    receipt = _adhoc_posted_receipt(company, owner, warehouse, material, "100", supplier=supplier)
    supplier_return = services_receiving.create_supplier_return(
        receipt,
        actor=owner,
        reason="нуқсон",
        lines=[{"receipt_line": receipt.lines.get(), "quantity": Decimal("30")}],
    )

    with pytest.raises(err.BusinessRuleViolation) as exc_info:
        services_receiving.reverse_receipt(
            receipt, actor=owner, reason="хато", expected_version=receipt.row_version
        )
    assert exc_info.value.details["supplier_returns"][0]["number"] == supplier_return.number
    receipt.refresh_from_db()
    assert receipt.status == "posted"
    assert _on_hand(warehouse, material) == Decimal("100.000")


# =============================================================================
# 5. Consumption/return: қулф + санҷиши такрорӣ дар receive
# =============================================================================
@pytest.fixture
def issued_env(env):
    company, owner, unit, material, warehouse = env
    project = Project.objects.create(
        company=company,
        name="Лоиҳа A",
        code="PRJ-A",
        slug=f"prj-a-{company.slug}",
        status=Project.Status.ACTIVE,
    )
    _stock(company, owner, warehouse, material, "100")
    issue = services_issues.create_issue(
        company,
        actor=owner,
        warehouse=warehouse,
        project=project,
        lines=[{"material": material, "quantity": Decimal("50"), "unit": material.base_unit}],
    )
    issue = services_issues.submit_issue(issue, actor=owner, expected_version=issue.row_version)
    issue = services_issues.approve_issue(issue, actor=owner, expected_version=issue.row_version)
    issue = services_issues.issue_materials(issue, actor=owner, expected_version=issue.row_version)
    return company, owner, material, warehouse, project, issue


def test_receive_material_return_rechecks_totals_under_lock(issued_env):
    """Истеъмоле, ки байни create ва receive даромадааст, receive-ро мебандад."""
    company, owner, material, warehouse, project, issue = issued_env
    issue_line = issue.lines.get()
    material_return = services_issues.create_material_return(
        issue,
        actor=owner,
        warehouse=warehouse,
        lines=[{"issue_line": issue_line, "quantity": Decimal("50")}],
    )
    material_return = services_issues.approve_material_return(
        material_return, actor=owner, expected_version=material_return.row_version
    )
    # Симулятсияи race: ҳарифи параллел (пеш аз қулфи ин ислоҳ) истеъмолеро
    # сабт кардааст, ки ҷамъро аз issued мегузаронад — бевосита дар ORM, зеро
    # худи service акнун инро бо қулф рад мекунад.
    consumption = MaterialConsumption.objects.create(
        company=company,
        issue=issue,
        project=project,
        consumed_at=timezone.now(),
        reported_by=owner,
        status=MaterialConsumption.Status.DRAFT,
    )
    MaterialConsumptionLine.objects.create(
        company=company,
        consumption=consumption,
        issue_line=issue_line,
        quantity=Decimal("50"),
    )

    with pytest.raises(err.MaterialReturnInvalid) as exc_info:
        services_issues.receive_material_return(
            material_return, actor=owner, expected_version=material_return.row_version
        )
    assert exc_info.value.details["reason"] == "over_return_detected"
    # Воридоти фантомӣ нашуд: 100 - 50 (додашуда) = 50 дар анбор.
    assert _on_hand(warehouse, material) == Decimal("50.000")


def test_consumption_plus_return_cannot_exceed_issued(issued_env):
    company, owner, material, warehouse, project, issue = issued_env
    issue_line = issue.lines.get()
    services_issues.create_material_return(
        issue,
        actor=owner,
        warehouse=warehouse,
        lines=[{"issue_line": issue_line, "quantity": Decimal("30")}],
    )
    with pytest.raises(err.MaterialConsumptionExceedsIssued):
        services_issues.create_consumption(
            issue,
            actor=owner,
            lines=[{"issue_line": issue_line, "quantity": Decimal("21")}],
        )


# =============================================================================
# 8. Lazy expiry: банди муҳлатгузашта захираро абадан ях намекунад
# =============================================================================
def test_post_releases_expired_reservation(env):
    company, owner, _, material, warehouse = env
    _stock(company, owner, warehouse, material, "100")
    reservation = services_stock.reserve(
        warehouse,
        material,
        Decimal("100"),
        expires_at=timezone.now() - timedelta(hours=1),
        actor=owner,
    )
    issue = _movement(company, owner, warehouse, material, "50", movement_type="issue")
    # Пештар: 422 reserved_stock_protected — абадан, то дасти одам.
    _post(issue, owner)

    reservation.refresh_from_db()
    assert reservation.status == "expired"
    item = StockItem.objects.get(warehouse=warehouse, material=material)
    assert item.quantity_reserved == Decimal("0.000")
    assert item.quantity_on_hand == Decimal("50.000")


def test_reserve_releases_expired_reservation_first(env):
    company, owner, _, material, warehouse = env
    _stock(company, owner, warehouse, material, "100")
    stale = services_stock.reserve(
        warehouse,
        material,
        Decimal("100"),
        expires_at=timezone.now() - timedelta(minutes=5),
        actor=owner,
    )
    fresh = services_stock.reserve(warehouse, material, Decimal("60"), actor=owner)
    stale.refresh_from_db()
    assert stale.status == "expired"
    assert fresh.status == "active"
    item = StockItem.objects.get(warehouse=warehouse, material=material)
    assert item.quantity_reserved == Decimal("60.000")


def test_active_unexpired_reservation_still_protected(env):
    company, owner, _, material, warehouse = env
    _stock(company, owner, warehouse, material, "100")
    services_stock.reserve(
        warehouse,
        material,
        Decimal("100"),
        expires_at=timezone.now() + timedelta(days=1),
        actor=owner,
    )
    issue = _movement(company, owner, warehouse, material, "50", movement_type="issue")
    with pytest.raises(err.StockInsufficient):
        _post(issue, owner)
