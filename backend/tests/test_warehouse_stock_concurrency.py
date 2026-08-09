"""Phase 6.4 — санҷишҳои ҳамзамонии ledger-и захира.

Ҳамон услуби ``test_procurement_foundation``: дар PostgreSQL worker-ҳо дар
thread-ҳои ҳақиқӣ мераванд (қулфҳои воқеии сатр), дар SQLite бошад ҳамон
ҳаҷми кор ПАЙ ДАР ПАЙ иҷро мешавад — ``select_for_update`` дар SQLite no-op
аст ва thread-ҳо танҳо «database is locked» медоданд. Тест дар ҳарду муҳит
маънидор аст ва ҳеҷ гоҳ skip намешавад.
"""

from __future__ import annotations

import threading
from decimal import Decimal

import pytest
from django.db import connection, connections

from apps.common import exceptions as err
from apps.warehouse import services_stock
from apps.warehouse.models_catalog import Material, UnitOfMeasure
from apps.warehouse.models_stock import StockItem, StockMovement, Warehouse

pytestmark = [pytest.mark.django_db(transaction=True)]


def _env(make_company):
    company, owner, _ = make_company()
    unit = UnitOfMeasure.objects.create(
        company=company, code="kg", name="kg", category=UnitOfMeasure.Category.MASS
    )
    material = Material.objects.create(
        company=company,
        sku="M-CC",
        name="Семент",
        base_unit=unit,
        status=Material.Status.ACTIVE,
    )
    warehouse = Warehouse.objects.create(company=company, code="WH1", name="Анбор 1")
    return company, owner, material, warehouse


def _stock(company, actor, warehouse, material, quantity):
    movement = services_stock.create_movement(
        company,
        actor=actor,
        movement_type="receipt",
        warehouse=warehouse,
        lines=[
            {"material": material, "quantity": Decimal(str(quantity)), "unit": material.base_unit}
        ],
    )
    services_stock.post_movement(movement, actor=actor, expected_version=1)
    return movement


def _run_workers(workers) -> list[Exception]:
    """Дар PostgreSQL — thread-ҳо; дар SQLite — пай дар пай (ниг. docstring)."""
    errors: list[Exception] = []
    guard = threading.Lock()

    def wrap(func):
        def runner():
            try:
                func()
            except Exception as exc:
                with guard:
                    errors.append(exc)
            finally:
                connections.close_all()

        return runner

    if connection.vendor == "postgresql":
        threads = [threading.Thread(target=wrap(func)) for func in workers]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()
    else:
        for func in workers:
            wrap(func)()
    return errors


def _item(warehouse, material) -> StockItem:
    return StockItem.objects.get(warehouse=warehouse, material=material)


def test_concurrent_double_post_only_one_succeeds(make_company):
    company, owner, material, warehouse = _env(make_company)
    movement = services_stock.create_movement(
        company,
        actor=owner,
        movement_type="receipt",
        warehouse=warehouse,
        lines=[{"material": material, "quantity": Decimal("10"), "unit": material.base_unit}],
    )

    def worker():
        fresh = StockMovement.objects.get(pk=movement.pk)
        services_stock.post_movement(fresh, actor=owner, expected_version=1)

    errors = _run_workers([worker, worker])

    # Танҳо яке муваффақ: дигаре ё version-и кӯҳна дид, ё ҳуҷҷати аллакай пост.
    assert len(errors) == 1
    assert isinstance(errors[0], (err.StaleVersion, err.StockMovementAlreadyPosted))
    movement.refresh_from_db()
    assert movement.status == "posted"
    # Баланс МАҲЗ як бор афзуд.
    assert _item(warehouse, material).quantity_on_hand == Decimal("10.000")


def test_concurrent_issues_never_oversell(make_company):
    company, owner, material, warehouse = _env(make_company)
    _stock(company, owner, warehouse, material, "100")

    drafts = [
        services_stock.create_movement(
            company,
            actor=owner,
            movement_type="issue",
            warehouse=warehouse,
            lines=[{"material": material, "quantity": Decimal("70"), "unit": material.base_unit}],
        )
        for _ in range(2)
    ]

    def make_worker(draft):
        def worker():
            services_stock.post_movement(draft, actor=owner, expected_version=1)

        return worker

    errors = _run_workers([make_worker(d) for d in drafts])

    # 70 + 70 > 100 — танҳо яке пост шуда метавонад.
    assert len(errors) == 1
    assert isinstance(errors[0], err.StockInsufficient)
    item = _item(warehouse, material)
    assert item.quantity_on_hand == Decimal("30.000")
    assert item.quantity_on_hand >= 0


def test_concurrent_reserves_never_overbook(make_company):
    company, owner, material, warehouse = _env(make_company)
    _stock(company, owner, warehouse, material, "100")

    def worker():
        services_stock.reserve(warehouse, material, Decimal("60"), actor=owner)

    errors = _run_workers([worker, worker])

    assert len(errors) == 1
    assert isinstance(errors[0], err.StockInsufficient)
    item = _item(warehouse, material)
    assert item.quantity_reserved == Decimal("60.000")
    assert item.quantity_reserved <= item.quantity_on_hand


def test_concurrent_transfers_conserve_total(make_company):
    company, owner, material, source = _env(make_company)
    destination = Warehouse.objects.create(company=company, code="WH2", name="Анбор 2")
    _stock(company, owner, source, material, "50")

    def worker():
        services_stock.transfer(
            source,
            destination,
            [{"material": material, "quantity": Decimal("40"), "unit": material.base_unit}],
            actor=owner,
        )

    errors = _run_workers([worker, worker])

    # 40 + 40 > 50 — танҳо як интиқол мегузарад; ҷамъи ду анбор тағйир намеёбад.
    assert len(errors) == 1
    assert isinstance(errors[0], err.StockInsufficient)
    source_qty = _item(source, material).quantity_on_hand
    dest_qty = _item(destination, material).quantity_on_hand
    assert source_qty == Decimal("10.000")
    assert dest_qty == Decimal("40.000")
    assert source_qty + dest_qty == Decimal("50.000")


def test_concurrent_count_post_only_once(make_company):
    company, owner, material, warehouse = _env(make_company)
    _stock(company, owner, warehouse, material, "50")

    count = services_stock.create_count(warehouse, actor=owner)
    count = services_stock.start_count(count, actor=owner, expected_version=1)
    line = count.lines.get()
    count = services_stock.submit_count(
        count,
        actor=owner,
        expected_version=count.row_version,
        counted_lines=[{"line_id": line.pk, "counted_quantity": Decimal("60")}],
    )
    count = services_stock.approve_count(count, actor=owner, expected_version=count.row_version)
    approved_version = count.row_version

    def worker():
        from apps.warehouse.models_stock import StockCount

        fresh = StockCount.objects.get(pk=count.pk)
        services_stock.post_count(fresh, actor=owner, expected_version=approved_version)

    errors = _run_workers([worker, worker])

    assert len(errors) == 1
    assert isinstance(errors[0], (err.StaleVersion, err.StockCountAlreadyPosted))
    # Фарқият МАҲЗ як бор татбиқ шуд: 50 -> 60, на 70.
    assert _item(warehouse, material).quantity_on_hand == Decimal("60.000")
