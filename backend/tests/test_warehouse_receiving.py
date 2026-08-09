"""Phase 6.6 (GRN, Agent G) — қабули мол: over-receipt, санҷиш, пост, reversal.

Ҳамон қарордоди ``test_warehouse_stock``: тестҳо ROOT_URLCONF-и ВОҚЕИРО
мезананд (бе ``pytest.mark.urls``) — вайрон шудани сабти router маҳз ҳамин
ҷо сурх мешавад.
"""

from __future__ import annotations

from datetime import date
from decimal import Decimal

import pytest

from apps.common import exceptions as err
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.procurement import services_orders, services_suppliers
from apps.procurement.models_foundation import ProcurementSettings
from apps.procurement.models_orders import PurchaseOrder
from apps.warehouse import services_receiving
from apps.warehouse.models_catalog import Material, UnitOfMeasure
from apps.warehouse.models_receiving import (
    GoodsReceipt,
    ReceivingInspection,
    SupplierReturn,
)
from apps.warehouse.models_stock import StockBatch, StockItem, StockMovement, Warehouse

pytestmark = [pytest.mark.django_db]

RECEIPTS_URL = "/api/v1/warehouse/goods-receipts/"
INSPECTIONS_URL = "/api/v1/warehouse/receiving-inspections/"
SUPPLIER_RETURNS_URL = "/api/v1/warehouse/supplier-returns/"


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role="warehouse_manager", *, status=Membership.Status.ACTIVE):
    membership = Membership.objects.create(company=company, user=user, status=status)
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _unit(company, code="kg"):
    return UnitOfMeasure.objects.create(
        company=company, code=code, name=code, category=UnitOfMeasure.Category.MASS
    )


def _material(company, unit, sku="CEM-001", **overrides):
    data = {
        "company": company,
        "sku": sku,
        "name": f"Мавод {sku}",
        "base_unit": unit,
        "status": Material.Status.ACTIVE,
    }
    data.update(overrides)
    return Material.objects.create(**data)


def _warehouse(company, code="WH1"):
    return Warehouse.objects.create(company=company, code=code, name=f"Анбор {code}")


def _settings(company, tolerance="0.00"):
    return ProcurementSettings.objects.create(
        company=company, over_receipt_tolerance_percent=Decimal(tolerance)
    )


def _supplier(company, actor):
    return services_suppliers.create_supplier(
        company, actor=actor, legal_name="Металл Сервис ҶДММ", tax_id=""
    )


def _issued_po(company, actor, supplier, warehouse, material, quantity="10"):
    """PO-и issued — саҳна мустақим гузошта мешавад (на флоу, ҳамон услуби
    ``_set_status``-и тестҳои suppliers)."""
    order = services_orders.create_purchase_order(
        company,
        actor=actor,
        supplier=supplier,
        warehouse=warehouse,
        lines=[
            {
                "material": material,
                "quantity": Decimal(quantity),
                "unit": material.base_unit,
                "unit_price": Decimal("100.0000"),
            }
        ],
    )
    order.status = PurchaseOrder.Status.ISSUED
    order.save(update_fields=["status", "updated_at"])
    return order


def _receipt(company, actor, warehouse, *, order=None, lines):
    return services_receiving.create_receipt(
        company, actor=actor, warehouse=warehouse, order=order, lines=lines
    )


def _received_posted(company, actor, warehouse, *, order=None, lines) -> GoodsReceipt:
    receipt = _receipt(company, actor, warehouse, order=order, lines=lines)
    receipt = services_receiving.receive_receipt(
        receipt, actor=actor, expected_version=receipt.row_version
    )
    return services_receiving.post_receipt(
        receipt, actor=actor, expected_version=receipt.row_version
    )


def _line(order, material, quantity):
    return {
        "material": material,
        "quantity_received": Decimal(str(quantity)),
        "order_line": order.lines.get() if order is not None else None,
    }


@pytest.fixture
def receiving_env(make_company):
    company, owner, _ = make_company()
    _settings(company)
    unit = _unit(company)
    material = _material(company, unit)
    warehouse = _warehouse(company)
    supplier = _supplier(company, owner)
    order = _issued_po(company, owner, supplier, warehouse, material)
    return company, owner, unit, material, warehouse, supplier, order


# =============================================================================
# Сохтан ва рақамгузорӣ
# =============================================================================
def test_create_receipt_allocates_grn_number(receiving_env):
    company, owner, _, material, warehouse, _, order = receiving_env
    receipt = _receipt(company, owner, warehouse, order=order, lines=[_line(order, material, "10")])
    assert receipt.number == "GRN-2026-000001"
    assert receipt.status == GoodsReceipt.Status.DRAFT
    assert receipt.supplier == order.supplier  # аз PO мерос мегирад
    line = receipt.lines.get()
    assert line.quantity_received == Decimal("10")
    assert line.quantity_accepted == Decimal("0")


def test_create_receipt_without_lines_rejected(receiving_env):
    company, owner, _, _, warehouse, _, order = receiving_env
    with pytest.raises(err.ValidationError):
        _receipt(company, owner, warehouse, order=order, lines=[])


def test_ad_hoc_receipt_without_order_posts_stock(receiving_env):
    company, owner, _, material, warehouse, _, _ = receiving_env
    receipt = _received_posted(
        company,
        owner,
        warehouse,
        lines=[{"material": material, "quantity_received": Decimal("7")}],
    )
    assert receipt.order is None
    assert receipt.status == GoodsReceipt.Status.POSTED
    item = StockItem.objects.get(warehouse=warehouse, material=material)
    assert item.quantity_on_hand == Decimal("7.000")


def test_receipt_line_batch_number_creates_batch(receiving_env):
    company, owner, _, material, warehouse, _, order = receiving_env
    receipt = _received_posted(
        company,
        owner,
        warehouse,
        order=order,
        lines=[
            {
                **_line(order, material, "10"),
                "batch_number": "LOT-77",
                "expiry_date": date(2027, 1, 1),
            }
        ],
    )
    batch = StockBatch.objects.get(company=company, material=material, batch_number="LOT-77")
    assert batch.quality_status == StockBatch.QualityStatus.OK
    assert batch.expiry_date == date(2027, 1, 1)
    item = StockItem.objects.get(warehouse=warehouse, material=material, batch=batch)
    assert item.quantity_on_hand == Decimal("10.000")
    assert receipt.movement is not None


# =============================================================================
# Over-receipt бо tolerance
# =============================================================================
@pytest.mark.parametrize(
    ("tolerance", "quantity", "allowed"),
    [
        ("0.00", "10", True),
        ("0.00", "10.001", False),
        ("10.00", "11", True),
        ("10.00", "11.001", False),
    ],
)
def test_over_receipt_tolerance_matrix(make_company, tolerance, quantity, allowed):
    company, owner, _ = make_company()
    _settings(company, tolerance)
    material = _material(company, _unit(company))
    warehouse = _warehouse(company)
    order = _issued_po(company, owner, _supplier(company, owner), warehouse, material, "10")

    if allowed:
        receipt = _receipt(
            company, owner, warehouse, order=order, lines=[_line(order, material, quantity)]
        )
        assert receipt.lines.get().quantity_received == Decimal(quantity)
    else:
        with pytest.raises(err.GoodsReceiptOverReceipt):
            _receipt(
                company, owner, warehouse, order=order, lines=[_line(order, material, quantity)]
            )
        assert GoodsReceipt.objects.count() == 0


def test_over_receipt_sums_previous_receipts(receiving_env):
    company, owner, _, material, warehouse, _, order = receiving_env
    _receipt(company, owner, warehouse, order=order, lines=[_line(order, material, "8")])
    # 8 + 3 > 10 (tolerance 0) — ҳатто GRN-и draft ҳисоб мешавад.
    with pytest.raises(err.GoodsReceiptOverReceipt) as excinfo:
        _receipt(company, owner, warehouse, order=order, lines=[_line(order, material, "3")])
    # Муқоисаи Decimal, на сатрӣ: PostgreSQL ҷамъро '11.000' форматбандӣ
    # мекунад, SQLite '11' — ин фарқи форматии backend аст, на рафтор.
    assert Decimal(excinfo.value.details["total_received"]) == Decimal("11")


def test_reversed_receipt_not_counted_for_over_receipt(receiving_env):
    company, owner, _, material, warehouse, _, order = receiving_env
    posted = _received_posted(
        company, owner, warehouse, order=order, lines=[_line(order, material, "10")]
    )
    services_receiving.reverse_receipt(
        posted, actor=owner, reason="Санҷиши хато", expected_version=posted.row_version
    )
    # Пас аз reversal ҳамон 10 дубора қабулшаванда аст.
    again = _receipt(company, owner, warehouse, order=order, lines=[_line(order, material, "10")])
    assert again.lines.get().quantity_received == Decimal("10")


# =============================================================================
# Receive ва inspection
# =============================================================================
def test_receive_defaults_to_full_acceptance(receiving_env):
    company, owner, _, material, warehouse, _, order = receiving_env
    receipt = _receipt(company, owner, warehouse, order=order, lines=[_line(order, material, "10")])
    received = services_receiving.receive_receipt(
        receipt, actor=owner, expected_version=receipt.row_version
    )
    assert received.status == GoodsReceipt.Status.RECEIVED
    assert received.received_at is not None
    assert received.lines.get().quantity_accepted == Decimal("10")


def test_receive_with_inspection_blocks_post_until_inspected(receiving_env):
    company, owner, _, material, warehouse, _, order = receiving_env
    receipt = _receipt(company, owner, warehouse, order=order, lines=[_line(order, material, "10")])
    pending = services_receiving.receive_receipt(
        receipt, actor=owner, expected_version=receipt.row_version, require_inspection=True
    )
    assert pending.status == GoodsReceipt.Status.INSPECTION_PENDING
    assert pending.lines.get().quantity_accepted == Decimal("0")
    with pytest.raises(err.InvalidStatusTransition):
        services_receiving.post_receipt(pending, actor=owner, expected_version=pending.row_version)


def test_inspection_failed_lines_get_quarantine_batch_not_available(receiving_env):
    company, owner, _, material, warehouse, _, order = receiving_env
    receipt = _receipt(company, owner, warehouse, order=order, lines=[_line(order, material, "10")])
    receipt = services_receiving.receive_receipt(
        receipt, actor=owner, expected_version=receipt.row_version, require_inspection=True
    )
    line = receipt.lines.get()
    inspection = services_receiving.inspect_receipt(
        receipt,
        actor=owner,
        expected_version=receipt.row_version,
        lines=[
            {
                "receipt_line_id": line.pk,
                "quantity_passed": "6",
                "quantity_failed": "4",
                "reason": "Дарзҳо кафида",
                "quarantine": True,
            }
        ],
    )
    assert inspection.status == ReceivingInspection.Status.PARTIAL
    receipt.refresh_from_db()
    assert receipt.status == GoodsReceipt.Status.PARTIALLY_ACCEPTED
    quarantine = StockBatch.objects.get(
        company=company, material=material, quality_status=StockBatch.QualityStatus.QUARANTINE
    )
    assert quarantine.batch_number.startswith(receipt.number)

    posted = services_receiving.post_receipt(
        receipt, actor=owner, expected_version=receipt.row_version
    )
    # Танҳо 6-и қабулшуда пост шуд; миқдори афтода дар ҲЕҶ slot нест.
    total_on_hand = sum(
        item.quantity_on_hand
        for item in StockItem.objects.filter(warehouse=warehouse, material=material)
    )
    assert total_on_hand == Decimal("6.000")
    assert not StockItem.objects.filter(batch=quarantine, quantity_on_hand__gt=0).exists()
    assert posted.movement.lines.get().quantity == Decimal("6.000")


def test_inspection_all_failed_rejects_receipt(receiving_env):
    company, owner, _, material, warehouse, _, order = receiving_env
    receipt = _receipt(company, owner, warehouse, order=order, lines=[_line(order, material, "10")])
    receipt = services_receiving.receive_receipt(
        receipt, actor=owner, expected_version=receipt.row_version, require_inspection=True
    )
    line = receipt.lines.get()
    services_receiving.inspect_receipt(
        receipt,
        actor=owner,
        expected_version=receipt.row_version,
        lines=[{"receipt_line_id": line.pk, "quantity_failed": "10", "reason": "Тамоман вайрон"}],
    )
    receipt.refresh_from_db()
    assert receipt.status == GoodsReceipt.Status.REJECTED
    with pytest.raises(err.InvalidStatusTransition):
        services_receiving.post_receipt(receipt, actor=owner, expected_version=receipt.row_version)


def test_inspection_split_exceeding_received_rejected(receiving_env):
    company, owner, _, material, warehouse, _, order = receiving_env
    receipt = _receipt(company, owner, warehouse, order=order, lines=[_line(order, material, "10")])
    receipt = services_receiving.receive_receipt(
        receipt, actor=owner, expected_version=receipt.row_version
    )
    line = receipt.lines.get()
    with pytest.raises(err.ValidationError):
        services_receiving.inspect_receipt(
            receipt,
            actor=owner,
            expected_version=receipt.row_version,
            lines=[{"receipt_line_id": line.pk, "quantity_passed": "8", "quantity_failed": "3"}],
        )


# =============================================================================
# Пост: PO status ва double-post
# =============================================================================
def test_post_updates_po_received_quantity_and_status_partial(receiving_env):
    company, owner, _, material, warehouse, _, order = receiving_env
    _received_posted(company, owner, warehouse, order=order, lines=[_line(order, material, "4")])
    order.refresh_from_db()
    order_line = order.lines.get()
    assert order_line.received_quantity == Decimal("4.000")
    assert order.status == PurchaseOrder.Status.PARTIALLY_DELIVERED

    _received_posted(company, owner, warehouse, order=order, lines=[_line(order, material, "6")])
    order.refresh_from_db()
    order_line.refresh_from_db()
    assert order_line.received_quantity == Decimal("10.000")
    assert order.status == PurchaseOrder.Status.DELIVERED


def test_double_post_conflicts(receiving_env):
    company, owner, _, material, warehouse, _, order = receiving_env
    posted = _received_posted(
        company, owner, warehouse, order=order, lines=[_line(order, material, "10")]
    )
    with pytest.raises(err.GoodsReceiptAlreadyPosted):
        services_receiving.post_receipt(posted, actor=owner, expected_version=posted.row_version)
    # Ҳаракат якто монд.
    assert (
        StockMovement.objects.filter(
            company=company, reference_type="goods_receipt", reference_id=str(posted.pk)
        ).count()
        == 1
    )


def test_reverse_receipt_restores_stock_and_po(receiving_env):
    company, owner, _, material, warehouse, _, order = receiving_env
    posted = _received_posted(
        company, owner, warehouse, order=order, lines=[_line(order, material, "10")]
    )
    order.refresh_from_db()
    assert order.status == PurchaseOrder.Status.DELIVERED

    reversed_receipt = services_receiving.reverse_receipt(
        posted, actor=owner, reason="Ҳуҷҷати нодуруст", expected_version=posted.row_version
    )
    assert reversed_receipt.status == GoodsReceipt.Status.REVERSED
    item = StockItem.objects.get(warehouse=warehouse, material=material)
    assert item.quantity_on_hand == Decimal("0.000")
    order.refresh_from_db()
    assert order.lines.get().received_quantity == Decimal("0.000")
    assert order.status == PurchaseOrder.Status.ISSUED


def test_reverse_requires_reason(receiving_env):
    company, owner, _, material, warehouse, _, order = receiving_env
    posted = _received_posted(
        company, owner, warehouse, order=order, lines=[_line(order, material, "10")]
    )
    with pytest.raises(err.ValidationError):
        services_receiving.reverse_receipt(
            posted, actor=owner, reason="  ", expected_version=posted.row_version
        )


# =============================================================================
# Баргардонӣ ба таъминкунанда
# =============================================================================
def test_supplier_return_only_from_posted_receipt(receiving_env):
    company, owner, _, material, warehouse, _, order = receiving_env
    draft = _receipt(company, owner, warehouse, order=order, lines=[_line(order, material, "10")])
    with pytest.raises(err.BusinessRuleViolation):
        services_receiving.create_supplier_return(
            draft,
            actor=owner,
            reason="Сифати паст",
            lines=[{"receipt_line": draft.lines.get(), "quantity": Decimal("1")}],
        )


def test_supplier_return_reason_required(receiving_env):
    company, owner, _, material, warehouse, _, order = receiving_env
    posted = _received_posted(
        company, owner, warehouse, order=order, lines=[_line(order, material, "10")]
    )
    with pytest.raises(err.ValidationError):
        services_receiving.create_supplier_return(
            posted,
            actor=owner,
            reason="   ",
            lines=[{"receipt_line": posted.lines.get(), "quantity": Decimal("1")}],
        )


def test_supplier_return_capped_by_accepted(receiving_env):
    company, owner, _, material, warehouse, _, order = receiving_env
    posted = _received_posted(
        company, owner, warehouse, order=order, lines=[_line(order, material, "10")]
    )
    receipt_line = posted.lines.get()
    with pytest.raises(err.BusinessRuleViolation):
        services_receiving.create_supplier_return(
            posted,
            actor=owner,
            reason="Аз ҳад зиёд",
            lines=[{"receipt_line": receipt_line, "quantity": Decimal("11")}],
        )
    # 6 + 5 > 10 — ҷамъи ду баргардонӣ ҳам маҳдуд аст.
    services_receiving.create_supplier_return(
        posted,
        actor=owner,
        reason="Қисми якум",
        lines=[{"receipt_line": receipt_line, "quantity": Decimal("6")}],
    )
    with pytest.raises(err.BusinessRuleViolation):
        services_receiving.create_supplier_return(
            posted,
            actor=owner,
            reason="Қисми дуюм",
            lines=[{"receipt_line": receipt_line, "quantity": Decimal("5")}],
        )


def test_supplier_return_dispatch_creates_outbound_movement(receiving_env):
    company, owner, _, material, warehouse, _, order = receiving_env
    posted = _received_posted(
        company, owner, warehouse, order=order, lines=[_line(order, material, "10")]
    )
    supplier_return = services_receiving.create_supplier_return(
        posted,
        actor=owner,
        reason="Сифати паст",
        lines=[{"receipt_line": posted.lines.get(), "quantity": Decimal("4")}],
    )
    assert supplier_return.status == SupplierReturn.Status.DRAFT
    approved = services_receiving.approve_supplier_return(
        supplier_return, actor=owner, expected_version=supplier_return.row_version
    )
    dispatched = services_receiving.dispatch_supplier_return(
        approved, actor=owner, expected_version=approved.row_version
    )
    assert dispatched.status == SupplierReturn.Status.DISPATCHED
    assert dispatched.movement.movement_type == StockMovement.MovementType.RETURN_TO_SUPPLIER
    assert dispatched.movement.status == StockMovement.Status.POSTED
    item = StockItem.objects.get(warehouse=warehouse, material=material)
    assert item.quantity_on_hand == Decimal("6.000")


def test_supplier_return_dispatch_only_from_approved(receiving_env):
    company, owner, _, material, warehouse, _, order = receiving_env
    posted = _received_posted(
        company, owner, warehouse, order=order, lines=[_line(order, material, "10")]
    )
    supplier_return = services_receiving.create_supplier_return(
        posted,
        actor=owner,
        reason="Бе тасдиқ",
        lines=[{"receipt_line": posted.lines.get(), "quantity": Decimal("1")}],
    )
    with pytest.raises(err.InvalidStatusTransition):
        services_receiving.dispatch_supplier_return(
            supplier_return, actor=owner, expected_version=supplier_return.row_version
        )


# =============================================================================
# API: флоу, иҷозат, tenant, idempotency
# =============================================================================
def test_api_receipt_full_flow(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    _settings(company)
    material = _material(company, _unit(company))
    warehouse = _warehouse(company)
    order = _issued_po(company, owner, _supplier(company, owner), warehouse, material, "10")
    manager = make_user()
    _member(company, manager)  # warehouse_manager — receive дорад
    client = auth_client(manager, company)

    created = client.post(
        RECEIPTS_URL,
        {
            "warehouse": str(warehouse.pk),
            "order": str(order.pk),
            "lines": [
                {
                    "material": str(material.pk),
                    "quantity_received": "10",
                    "order_line": str(order.lines.get().pk),
                }
            ],
        },
        format="json",
    )
    assert created.status_code == 201, created.data
    assert created.data["number"].startswith("GRN-")
    url = f"{RECEIPTS_URL}{created.data['id']}/"

    received = client.post(
        f"{url}receive/", {"expected_version": created.data["row_version"]}, format="json"
    )
    assert received.status_code == 200, received.data
    assert received.data["status"] == "received"

    posted = client.post(
        f"{url}post/", {"expected_version": received.data["row_version"]}, format="json"
    )
    assert posted.status_code == 200, posted.data
    assert posted.data["status"] == "posted"
    assert posted.data["movement"] is not None

    double = client.post(
        f"{url}post/", {"expected_version": posted.data["row_version"]}, format="json"
    )
    assert double.status_code == 409
    assert double.data["error"]["code"] == "goods_receipt_already_posted"

    listing = client.get(INSPECTIONS_URL)
    assert listing.status_code == 200


def test_api_receipt_create_forbidden_without_receive_permission(
    make_company, make_user, auth_client
):
    company, owner, _ = make_company()
    material = _material(company, _unit(company))
    warehouse = _warehouse(company)
    viewer = make_user()
    _member(company, viewer, role="accountant")  # танҳо warehouse.view
    client = auth_client(viewer, company)
    response = client.post(
        RECEIPTS_URL,
        {
            "warehouse": str(warehouse.pk),
            "lines": [{"material": str(material.pk), "quantity_received": "5"}],
        },
        format="json",
    )
    assert response.status_code == 403
    assert response.data["error"]["code"] == "permission_denied"


def test_api_receipt_tenant_isolation_404(make_company, make_user, auth_client):
    company_a, owner_a, _ = make_company(name="Alpha LLC", slug="grn-alpha")
    company_b, _, _ = make_company(name="Beta LLC", slug="grn-beta")
    _settings(company_a)
    material = _material(company_a, _unit(company_a))
    warehouse = _warehouse(company_a)
    receipt = _receipt(
        company_a,
        owner_a,
        warehouse,
        lines=[{"material": material, "quantity_received": Decimal("5")}],
    )
    outsider = make_user()
    _member(company_b, outsider)
    client = auth_client(outsider, company_b)

    assert client.get(f"{RECEIPTS_URL}{receipt.pk}/").status_code == 404
    blocked = client.post(
        f"{RECEIPTS_URL}{receipt.pk}/receive/", {"expected_version": 1}, format="json"
    )
    assert blocked.status_code == 404
    receipt.refresh_from_db()
    assert receipt.status == GoodsReceipt.Status.DRAFT
    assert client.get(RECEIPTS_URL).data["count"] == 0


def test_api_post_idempotent_replay(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    _settings(company)
    material = _material(company, _unit(company))
    warehouse = _warehouse(company)
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)

    receipt = _receipt(
        company,
        owner,
        warehouse,
        lines=[{"material": material, "quantity_received": Decimal("5")}],
    )
    receipt = services_receiving.receive_receipt(
        receipt, actor=owner, expected_version=receipt.row_version
    )
    url = f"{RECEIPTS_URL}{receipt.pk}/post/"
    body = {"expected_version": receipt.row_version}
    key = "grn-post-key-1"

    first = client.post(url, body, format="json", HTTP_IDEMPOTENCY_KEY=key)
    assert first.status_code == 200, first.data
    replay = client.post(url, body, format="json", HTTP_IDEMPOTENCY_KEY=key)
    assert replay.status_code == 200
    assert replay.data == first.data
    # Пости дуюм нашуд — ҳаракат якто, баланс 5.
    assert (
        StockMovement.objects.filter(
            company=company, reference_type="goods_receipt", reference_id=str(receipt.pk)
        ).count()
        == 1
    )
    item = StockItem.objects.get(warehouse=warehouse, material=material)
    assert item.quantity_on_hand == Decimal("5.000")
