"""Phase 6.4 — ядрои ledger-и захира: ҳаракатҳо, банд, барӯйхатгирӣ ва API.

*** ЧАРО ИН ҶО ``pytest.mark.urls`` НЕСТ (дарси Phase 4.5/5) ***

Тестҳо маҳз ``ROOT_URLCONF``-и воқеиро мезананд: router-ҳо дар
``apps/warehouse/urls.py`` сабт шудаанд ва агар касе сабтро вайрон кунад,
ҳамин тестҳо сурх мешаванд — на танҳо гейти routing.
"""

from __future__ import annotations

from decimal import Decimal

import pytest

from apps.common import exceptions as err
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.warehouse import services_stock
from apps.warehouse.models_catalog import Material, UnitConversion, UnitOfMeasure
from apps.warehouse.models_stock import (
    StockItem,
    StockMovement,
    StockReservation,
    Warehouse,
)

pytestmark = [pytest.mark.django_db]

WAREHOUSES_URL = "/api/v1/warehouse/warehouses/"
LOCATIONS_URL = "/api/v1/warehouse/locations/"
STOCK_ITEMS_URL = "/api/v1/warehouse/stock-items/"
MOVEMENTS_URL = "/api/v1/warehouse/movements/"
TRANSFERS_URL = "/api/v1/warehouse/transfers/"
RESERVATIONS_URL = "/api/v1/warehouse/reservations/"
COUNTS_URL = "/api/v1/warehouse/stock-counts/"


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role="warehouse_manager", *, status=Membership.Status.ACTIVE):
    membership = Membership.objects.create(company=company, user=user, status=status)
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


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


def _draft(company, actor, warehouse, material, quantity, movement_type="receipt", unit=None):
    return services_stock.create_movement(
        company,
        actor=actor,
        movement_type=movement_type,
        warehouse=warehouse,
        lines=[
            {
                "material": material,
                "quantity": Decimal(str(quantity)),
                "unit": unit or material.base_unit,
            }
        ],
    )


def _stock(company, actor, warehouse, material, quantity):
    """Захираи ибтидоӣ тавассути receipt-и воқеӣ — на таҳрири мустақим."""
    movement = _draft(company, actor, warehouse, material, quantity)
    return services_stock.post_movement(
        movement, actor=actor, expected_version=movement.row_version
    )


def _item(warehouse, material) -> StockItem:
    return StockItem.objects.get(warehouse=warehouse, material=material)


@pytest.fixture
def stock_env(make_company):
    company, owner, _ = make_company()
    unit = _unit(company)
    material = _material(company, unit)
    warehouse = _warehouse(company)
    return company, owner, unit, material, warehouse


# =============================================================================
# Пост: receipt / issue
# =============================================================================
def test_post_receipt_increases_on_hand(stock_env):
    company, owner, _, material, warehouse = stock_env
    movement = _draft(company, owner, warehouse, material, "100")
    assert movement.status == "draft"
    assert movement.number.startswith("GRN-")

    posted = services_stock.post_movement(movement, actor=owner, expected_version=1)
    assert posted.status == "posted"
    assert posted.posted_at is not None
    assert posted.posted_by == owner
    assert _item(warehouse, material).quantity_on_hand == Decimal("100.000")


def test_post_is_incremental_not_replacing(stock_env):
    company, owner, _, material, warehouse = stock_env
    _stock(company, owner, warehouse, material, "100")
    _stock(company, owner, warehouse, material, "50.5")
    assert _item(warehouse, material).quantity_on_hand == Decimal("150.500")


def test_double_post_conflicts(stock_env):
    company, owner, _, material, warehouse = stock_env
    movement = _draft(company, owner, warehouse, material, "10")
    services_stock.post_movement(movement, actor=owner, expected_version=1)
    movement.refresh_from_db()
    with pytest.raises(err.StockMovementAlreadyPosted):
        services_stock.post_movement(movement, actor=owner, expected_version=movement.row_version)
    # Баланс дубора наафзуд.
    assert _item(warehouse, material).quantity_on_hand == Decimal("10.000")


def test_issue_decreases_on_hand(stock_env):
    company, owner, _, material, warehouse = stock_env
    _stock(company, owner, warehouse, material, "100")
    issue = _draft(company, owner, warehouse, material, "40", movement_type="issue")
    assert issue.number.startswith("ISS-")
    services_stock.post_movement(issue, actor=owner, expected_version=1)
    assert _item(warehouse, material).quantity_on_hand == Decimal("60.000")


def test_issue_more_than_available_fails_and_balance_intact(stock_env):
    company, owner, _, material, warehouse = stock_env
    _stock(company, owner, warehouse, material, "30")
    issue = _draft(company, owner, warehouse, material, "31", movement_type="issue")
    with pytest.raises(err.StockInsufficient):
        services_stock.post_movement(issue, actor=owner, expected_version=1)
    item = _item(warehouse, material)
    assert item.quantity_on_hand == Decimal("30.000")
    assert item.quantity_on_hand >= 0
    issue.refresh_from_db()
    assert issue.status == "draft"  # transaction пурра баргашт


def test_issue_from_empty_warehouse_fails(stock_env):
    company, owner, _, material, warehouse = stock_env
    issue = _draft(company, owner, warehouse, material, "1", movement_type="issue")
    with pytest.raises(err.StockInsufficient):
        services_stock.post_movement(issue, actor=owner, expected_version=1)


def test_post_with_stale_version_conflicts(stock_env):
    company, owner, _, material, warehouse = stock_env
    movement = _draft(company, owner, warehouse, material, "10")
    with pytest.raises(err.StaleVersion):
        services_stock.post_movement(movement, actor=owner, expected_version=7)
    movement.refresh_from_db()
    assert movement.status == "draft"


def test_movement_line_unit_converted_to_base(stock_env):
    """Халтаи 50-кг: 2 халта -> 100 кг дар баланс."""
    company, owner, unit, material, warehouse = stock_env
    bag = _unit(company, code="bag")
    UnitConversion.objects.create(
        company=company, from_unit=bag, to_unit=unit, factor=Decimal("50")
    )
    movement = _draft(company, owner, warehouse, material, "2", unit=bag)
    services_stock.post_movement(movement, actor=owner, expected_version=1)
    assert _item(warehouse, material).quantity_on_hand == Decimal("100.000")


def test_movement_line_incompatible_unit_rejected(stock_env):
    company, owner, _, material, warehouse = stock_env
    metre = _unit(company, code="m", category=UnitOfMeasure.Category.LENGTH)
    with pytest.raises(err.MaterialUnitInvalid):
        _draft(company, owner, warehouse, material, "5", unit=metre)


def test_create_movement_requires_lines(stock_env):
    company, owner, _, _, warehouse = stock_env
    with pytest.raises(err.ValidationError):
        services_stock.create_movement(
            company, actor=owner, movement_type="receipt", warehouse=warehouse, lines=[]
        )


# =============================================================================
# Reversal — append-only
# =============================================================================
def test_reversal_restores_balance_and_keeps_original_lines(stock_env):
    company, owner, _, material, warehouse = stock_env
    _stock(company, owner, warehouse, material, "100")
    issue = _draft(company, owner, warehouse, material, "40", movement_type="issue")
    services_stock.post_movement(issue, actor=owner, expected_version=1)
    issue.refresh_from_db()
    original_lines = list(issue.lines.values("id", "quantity", "material_id"))

    reversal = services_stock.reverse_movement(
        issue, actor=owner, reason="хатои оператор", expected_version=issue.row_version
    )
    assert reversal.movement_type == "reversal"
    assert reversal.status == "posted"
    assert reversal.reversed_movement_id == issue.pk
    # Баланс баргашт.
    assert _item(warehouse, material).quantity_on_hand == Decimal("100.000")
    # Сатрҳои асл дахл нашудаанд (append-only).
    issue.refresh_from_db()
    assert issue.status == "reversed"
    assert list(issue.lines.values("id", "quantity", "material_id")) == original_lines
    assert reversal.lines.count() == len(original_lines)


def test_double_reversal_rejected(stock_env):
    company, owner, _, material, warehouse = stock_env
    receipt = _draft(company, owner, warehouse, material, "10")
    services_stock.post_movement(receipt, actor=owner, expected_version=1)
    receipt.refresh_from_db()
    services_stock.reverse_movement(
        receipt, actor=owner, reason="сабаб", expected_version=receipt.row_version
    )
    receipt.refresh_from_db()
    with pytest.raises(err.StockMovementReversalInvalid):
        services_stock.reverse_movement(
            receipt, actor=owner, reason="боз", expected_version=receipt.row_version
        )


def test_reversal_of_draft_rejected(stock_env):
    company, owner, _, material, warehouse = stock_env
    draft = _draft(company, owner, warehouse, material, "10")
    with pytest.raises(err.StockMovementReversalInvalid):
        services_stock.reverse_movement(draft, actor=owner, reason="сабаб", expected_version=1)


def test_cancel_only_from_draft(stock_env):
    company, owner, _, material, warehouse = stock_env
    movement = _draft(company, owner, warehouse, material, "10")
    cancelled = services_stock.cancel_movement(movement, actor=owner, expected_version=1)
    assert cancelled.status == "cancelled"

    posted = _stock(company, owner, warehouse, material, "5")
    with pytest.raises(err.StockMovementAlreadyPosted):
        services_stock.cancel_movement(posted, actor=owner, expected_version=posted.row_version)


# =============================================================================
# Банд: reserve / release / consume
# =============================================================================
def test_reserve_and_available(stock_env):
    company, owner, _, material, warehouse = stock_env
    _stock(company, owner, warehouse, material, "100")
    reservation = services_stock.reserve(warehouse, material, Decimal("60"), actor=owner)
    assert reservation.status == "active"
    item = _item(warehouse, material)
    assert item.quantity_reserved == Decimal("60.000")
    assert item.quantity_available == Decimal("40.000")


def test_reserve_more_than_available_fails(stock_env):
    company, owner, _, material, warehouse = stock_env
    _stock(company, owner, warehouse, material, "100")
    services_stock.reserve(warehouse, material, Decimal("80"), actor=owner)
    with pytest.raises(err.StockInsufficient):
        services_stock.reserve(warehouse, material, Decimal("21"), actor=owner)
    assert _item(warehouse, material).quantity_reserved == Decimal("80.000")


def test_issue_cannot_touch_reserved_stock(stock_env):
    company, owner, _, material, warehouse = stock_env
    _stock(company, owner, warehouse, material, "100")
    services_stock.reserve(warehouse, material, Decimal("70"), actor=owner)
    issue = _draft(company, owner, warehouse, material, "40", movement_type="issue")
    with pytest.raises(err.StockInsufficient):
        services_stock.post_movement(issue, actor=owner, expected_version=1)
    item = _item(warehouse, material)
    assert item.quantity_on_hand == Decimal("100.000")
    assert item.quantity_reserved == Decimal("70.000")


def test_release_reservation_returns_to_available(stock_env):
    company, owner, _, material, warehouse = stock_env
    _stock(company, owner, warehouse, material, "100")
    reservation = services_stock.reserve(warehouse, material, Decimal("60"), actor=owner)
    released = services_stock.release_reservation(reservation, actor=owner)
    assert released.status == "released"
    item = _item(warehouse, material)
    assert item.quantity_reserved == Decimal("0.000")
    assert item.quantity_available == Decimal("100.000")
    # Такрори release — ҳолати нодуруст.
    with pytest.raises(err.InvalidStatusTransition):
        services_stock.release_reservation(released, actor=owner)


def test_consume_reservation_creates_consumption_movement(stock_env):
    company, owner, _, material, warehouse = stock_env
    _stock(company, owner, warehouse, material, "100")
    reservation = services_stock.reserve(warehouse, material, Decimal("30"), actor=owner)
    movement = services_stock.consume_reservation(reservation, actor=owner)
    assert movement.movement_type == "consumption"
    assert movement.status == "posted"
    assert movement.reference_id == str(reservation.pk)
    item = _item(warehouse, material)
    assert item.quantity_on_hand == Decimal("70.000")
    assert item.quantity_reserved == Decimal("0.000")
    reservation.refresh_from_db()
    assert reservation.status == "consumed"


# =============================================================================
# Интиқол — ҷуфти атомӣ
# =============================================================================
def test_transfer_moves_stock_atomically(stock_env):
    company, owner, _, material, source = stock_env
    destination = _warehouse(company, code="WH2")
    _stock(company, owner, source, material, "100")

    out_movement, in_movement = services_stock.transfer(
        source,
        destination,
        [{"material": material, "quantity": Decimal("40"), "unit": material.base_unit}],
        actor=owner,
    )
    assert out_movement.movement_type == "transfer_out"
    assert in_movement.movement_type == "transfer_in"
    assert out_movement.status == "posted"
    assert in_movement.status == "posted"
    assert out_movement.destination_warehouse == destination
    assert _item(source, material).quantity_on_hand == Decimal("60.000")
    assert _item(destination, material).quantity_on_hand == Decimal("40.000")


def test_transfer_insufficient_rolls_back_both(stock_env):
    company, owner, _, material, source = stock_env
    destination = _warehouse(company, code="WH2")
    _stock(company, owner, source, material, "10")
    movements_before = StockMovement.objects.count()

    with pytest.raises(err.StockInsufficient):
        services_stock.transfer(
            source,
            destination,
            [{"material": material, "quantity": Decimal("11"), "unit": material.base_unit}],
            actor=owner,
        )
    # Ҳеҷ кадоме аз ҷуфт сохта нашуд — ё ҳарду, ё ҳеҷ кадом.
    assert StockMovement.objects.count() == movements_before
    assert _item(source, material).quantity_on_hand == Decimal("10.000")
    assert not StockItem.objects.filter(warehouse=destination).exists()


def test_self_transfer_rejected(stock_env):
    company, owner, _, material, warehouse = stock_env
    with pytest.raises(err.StockTransferInvalid):
        services_stock.transfer(
            warehouse,
            warehouse,
            [{"material": material, "quantity": Decimal("1"), "unit": material.base_unit}],
            actor=owner,
        )


# =============================================================================
# Барӯйхатгирӣ
# =============================================================================
def test_stock_count_freeze_variance_and_post(stock_env):
    company, owner, _, material, warehouse = stock_env
    _stock(company, owner, warehouse, material, "100")

    count = services_stock.create_count(warehouse, actor=owner)
    assert count.status == "draft"
    count = services_stock.start_count(count, actor=owner, expected_version=1)
    assert count.status == "in_progress"
    assert count.snapshot_taken_at is not None
    line = count.lines.get()
    assert line.snapshot_quantity == Decimal("100.000")
    assert line.variance is None

    # Пас аз freeze ҳаракати нав snapshot-ро дигар намекунад.
    _stock(company, owner, warehouse, material, "5")
    line.refresh_from_db()
    assert line.snapshot_quantity == Decimal("100.000")

    count = services_stock.submit_count(
        count,
        actor=owner,
        expected_version=count.row_version,
        counted_lines=[{"line_id": line.pk, "counted_quantity": Decimal("90")}],
    )
    line.refresh_from_db()
    assert line.variance == Decimal("-10.000")

    count = services_stock.approve_count(count, actor=owner, expected_version=count.row_version)
    movements = services_stock.post_count(count, actor=owner, expected_version=count.row_version)
    # Фарқият ҳамчун adjustment пост шуд: 105 (100 + 5) - 10 = 95.
    assert [m.movement_type for m in movements] == ["adjustment_out"]
    assert movements[0].reference_id == str(count.pk)
    assert _item(warehouse, material).quantity_on_hand == Decimal("95.000")


def test_stock_count_double_post_conflicts(stock_env):
    company, owner, _, material, warehouse = stock_env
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
    services_stock.post_count(count, actor=owner, expected_version=count.row_version)
    count.refresh_from_db()
    assert count.status == "posted"
    assert _item(warehouse, material).quantity_on_hand == Decimal("60.000")

    with pytest.raises(err.StockCountAlreadyPosted):
        services_stock.post_count(count, actor=owner, expected_version=count.row_version)
    # Пости такрорӣ балансро дигар накард.
    assert _item(warehouse, material).quantity_on_hand == Decimal("60.000")


def test_stock_count_post_requires_approval(stock_env):
    company, owner, _, material, warehouse = stock_env
    _stock(company, owner, warehouse, material, "50")
    count = services_stock.create_count(warehouse, actor=owner)
    count = services_stock.start_count(count, actor=owner, expected_version=1)
    with pytest.raises(err.InvalidStatusTransition):
        services_stock.post_count(count, actor=owner, expected_version=count.row_version)


# =============================================================================
# API: ҳаракатҳо
# =============================================================================
def test_api_movement_create_post_flow(stock_env, make_user, auth_client):
    company, owner, _, material, warehouse = stock_env
    keeper = make_user()
    _member(company, keeper)
    client = auth_client(keeper, company)

    created = client.post(
        MOVEMENTS_URL,
        {
            "movement_type": "receipt",
            "warehouse": str(warehouse.pk),
            "lines": [
                {
                    "material": str(material.pk),
                    "quantity": "25.000",
                    "unit": str(material.base_unit_id),
                }
            ],
        },
        format="json",
    )
    assert created.status_code == 201
    body = created.data
    assert body["status"] == "draft"
    assert body["number"].startswith("GRN-")
    assert len(body["lines"]) == 1

    posted = client.post(
        f"{MOVEMENTS_URL}{body['id']}/post/",
        {"expected_version": body["row_version"]},
        format="json",
    )
    assert posted.status_code == 200
    assert posted.data["status"] == "posted"
    assert _item(warehouse, material).quantity_on_hand == Decimal("25.000")


def test_api_double_post_returns_409(stock_env, make_user, auth_client):
    company, owner, _, material, warehouse = stock_env
    keeper = make_user()
    _member(company, keeper)
    client = auth_client(keeper, company)
    movement = _stock(company, owner, warehouse, material, "10")

    response = client.post(
        f"{MOVEMENTS_URL}{movement.pk}/post/",
        {"expected_version": movement.row_version},
        format="json",
    )
    assert response.status_code == 409
    assert response.data["error"]["code"] == "stock_movement_already_posted"


def test_api_issue_insufficient_returns_422(stock_env, make_user, auth_client):
    company, owner, _, material, warehouse = stock_env
    keeper = make_user()
    _member(company, keeper)
    client = auth_client(keeper, company)
    _stock(company, owner, warehouse, material, "10")
    issue = _draft(company, owner, warehouse, material, "50", movement_type="issue")

    response = client.post(
        f"{MOVEMENTS_URL}{issue.pk}/post/", {"expected_version": 1}, format="json"
    )
    assert response.status_code == 422
    assert response.data["error"]["code"] == "stock_insufficient"
    issue.refresh_from_db()
    assert issue.status == "draft"


def test_api_reverse_and_double_reverse(stock_env, make_user, auth_client):
    company, owner, _, material, warehouse = stock_env
    keeper = make_user()
    _member(company, keeper)
    client = auth_client(keeper, company)
    movement = _stock(company, owner, warehouse, material, "40")

    response = client.post(
        f"{MOVEMENTS_URL}{movement.pk}/reverse/",
        {"expected_version": movement.row_version, "reason": "ҳуҷҷати нодуруст"},
        format="json",
    )
    assert response.status_code == 200
    assert response.data["movement_type"] == "reversal"
    assert _item(warehouse, material).quantity_on_hand == Decimal("0.000")

    movement.refresh_from_db()
    second = client.post(
        f"{MOVEMENTS_URL}{movement.pk}/reverse/",
        {"expected_version": movement.row_version, "reason": "боз як бор"},
        format="json",
    )
    assert second.status_code == 422
    assert second.data["error"]["code"] == "stock_movement_reversal_invalid"


def test_api_self_transfer_returns_422(stock_env, make_user, auth_client):
    company, owner, _, material, warehouse = stock_env
    keeper = make_user()
    _member(company, keeper)
    client = auth_client(keeper, company)
    _stock(company, owner, warehouse, material, "10")

    response = client.post(
        TRANSFERS_URL,
        {
            "source_warehouse": str(warehouse.pk),
            "destination_warehouse": str(warehouse.pk),
            "lines": [
                {
                    "material": str(material.pk),
                    "quantity": "1.000",
                    "unit": str(material.base_unit_id),
                }
            ],
        },
        format="json",
    )
    assert response.status_code == 422
    assert response.data["error"]["code"] == "stock_transfer_invalid"


def test_api_transfer_creates_posted_pair(stock_env, make_user, auth_client):
    company, owner, _, material, source = stock_env
    destination = _warehouse(company, code="WH2")
    keeper = make_user()
    _member(company, keeper)
    client = auth_client(keeper, company)
    _stock(company, owner, source, material, "100")

    response = client.post(
        TRANSFERS_URL,
        {
            "source_warehouse": str(source.pk),
            "destination_warehouse": str(destination.pk),
            "lines": [
                {
                    "material": str(material.pk),
                    "quantity": "30.000",
                    "unit": str(material.base_unit_id),
                }
            ],
        },
        format="json",
    )
    assert response.status_code == 201
    assert [m["movement_type"] for m in response.data] == ["transfer_out", "transfer_in"]
    assert all(m["status"] == "posted" for m in response.data)
    assert _item(source, material).quantity_on_hand == Decimal("70.000")
    assert _item(destination, material).quantity_on_hand == Decimal("30.000")


# =============================================================================
# API: StockItem — танҳо хониш
# =============================================================================
def test_api_stock_item_read_only(stock_env, make_user, auth_client):
    company, owner, _, material, warehouse = stock_env
    keeper = make_user()
    _member(company, keeper)
    client = auth_client(keeper, company)
    _stock(company, owner, warehouse, material, "10")
    item = _item(warehouse, material)

    listed = client.get(STOCK_ITEMS_URL)
    assert listed.status_code == 200
    assert listed.data["count"] == 1
    assert Decimal(listed.data["results"][0]["quantity_available"]) == Decimal("10.000")

    detail_url = f"{STOCK_ITEMS_URL}{item.pk}/"
    assert client.get(detail_url).status_code == 200
    # Балансро танҳо ҳаракат тағйир медиҳад — ҳеҷ роҳи навиштан нест.
    assert client.put(detail_url, {"quantity_on_hand": "999"}, format="json").status_code == 405
    assert client.patch(detail_url, {"quantity_on_hand": "999"}, format="json").status_code == 405
    assert client.delete(detail_url).status_code == 405
    assert client.post(STOCK_ITEMS_URL, {}, format="json").status_code == 405
    item.refresh_from_db()
    assert item.quantity_on_hand == Decimal("10.000")


# =============================================================================
# API: банд ва барӯйхатгирӣ
# =============================================================================
def test_api_reservation_create_release(stock_env, make_user, auth_client):
    company, owner, _, material, warehouse = stock_env
    keeper = make_user()
    _member(company, keeper)
    client = auth_client(keeper, company)
    _stock(company, owner, warehouse, material, "100")

    created = client.post(
        RESERVATIONS_URL,
        {
            "warehouse": str(warehouse.pk),
            "material": str(material.pk),
            "quantity": "45.000",
        },
        format="json",
    )
    assert created.status_code == 201
    assert created.data["status"] == "active"
    assert _item(warehouse, material).quantity_reserved == Decimal("45.000")

    released = client.post(f"{RESERVATIONS_URL}{created.data['id']}/release/", {}, format="json")
    assert released.status_code == 200
    assert released.data["status"] == "released"
    assert _item(warehouse, material).quantity_reserved == Decimal("0.000")


def test_api_reservation_insufficient_returns_422(stock_env, make_user, auth_client):
    company, owner, _, material, warehouse = stock_env
    keeper = make_user()
    _member(company, keeper)
    client = auth_client(keeper, company)
    _stock(company, owner, warehouse, material, "10")

    response = client.post(
        RESERVATIONS_URL,
        {
            "warehouse": str(warehouse.pk),
            "material": str(material.pk),
            "quantity": "11.000",
        },
        format="json",
    )
    assert response.status_code == 422
    assert response.data["error"]["code"] == "stock_insufficient"


def test_api_stock_count_full_flow(stock_env, make_user, auth_client):
    company, owner, _, material, warehouse = stock_env
    keeper = make_user()
    _member(company, keeper)
    client = auth_client(keeper, company)
    _stock(company, owner, warehouse, material, "80")

    created = client.post(COUNTS_URL, {"warehouse": str(warehouse.pk)}, format="json")
    assert created.status_code == 201
    count_id = created.data["id"]

    started = client.post(
        f"{COUNTS_URL}{count_id}/start/",
        {"expected_version": created.data["row_version"]},
        format="json",
    )
    assert started.status_code == 200
    assert started.data["status"] == "in_progress"
    line = started.data["lines"][0]
    assert Decimal(line["snapshot_quantity"]) == Decimal("80.000")

    submitted = client.post(
        f"{COUNTS_URL}{count_id}/submit/",
        {
            "expected_version": started.data["row_version"],
            "lines": [{"line_id": line["id"], "counted_quantity": "85.000"}],
        },
        format="json",
    )
    assert submitted.status_code == 200
    assert Decimal(submitted.data["lines"][0]["variance"]) == Decimal("5.000")

    approved = client.post(
        f"{COUNTS_URL}{count_id}/approve/",
        {"expected_version": submitted.data["row_version"]},
        format="json",
    )
    assert approved.status_code == 200

    posted = client.post(
        f"{COUNTS_URL}{count_id}/post/",
        {"expected_version": approved.data["row_version"]},
        format="json",
    )
    assert posted.status_code == 200
    assert posted.data["status"] == "posted"
    assert _item(warehouse, material).quantity_on_hand == Decimal("85.000")

    again = client.post(
        f"{COUNTS_URL}{count_id}/post/",
        {"expected_version": posted.data["row_version"]},
        format="json",
    )
    assert again.status_code == 409
    assert again.data["error"]["code"] == "stock_count_already_posted"


# =============================================================================
# API: анбор ва ҷойгирҳо
# =============================================================================
def test_api_warehouse_crud_and_duplicate_code(stock_env, make_user, auth_client):
    company, _, _, _, _ = stock_env
    keeper = make_user()
    _member(company, keeper)
    client = auth_client(keeper, company)

    created = client.post(
        WAREHOUSES_URL,
        {"code": "WH-NEW", "name": "Анбори нав", "warehouse_type": "site"},
        format="json",
    )
    assert created.status_code == 201
    assert created.data["status"] == "active"

    duplicate = client.post(WAREHOUSES_URL, {"code": "WH-NEW", "name": "Такрор"}, format="json")
    assert duplicate.status_code == 409

    patched = client.patch(
        f"{WAREHOUSES_URL}{created.data['id']}/",
        {"expected_version": created.data["row_version"], "name": "Номи нав"},
        format="json",
    )
    assert patched.status_code == 200
    assert patched.data["name"] == "Номи нав"


def test_api_location_rules(stock_env, make_user, auth_client):
    company, _, _, _, warehouse = stock_env
    other_warehouse = _warehouse(company, code="WH2")
    keeper = make_user()
    _member(company, keeper)
    client = auth_client(keeper, company)

    zone = client.post(
        LOCATIONS_URL,
        {"warehouse": str(warehouse.pk), "kind": "zone", "code": "Z1"},
        format="json",
    )
    assert zone.status_code == 201

    # Волидайн аз анбори дигар — 400.
    foreign_parent = client.post(
        LOCATIONS_URL,
        {
            "warehouse": str(other_warehouse.pk),
            "kind": "rack",
            "code": "R1",
            "parent": zone.data["id"],
        },
        format="json",
    )
    assert foreign_parent.status_code == 400

    # Умқ > 5 манъ.
    parent_id = zone.data["id"]
    for index, kind in enumerate(["aisle", "rack", "shelf", "bin"], start=2):
        response = client.post(
            LOCATIONS_URL,
            {
                "warehouse": str(warehouse.pk),
                "kind": kind,
                "code": f"L{index}",
                "parent": parent_id,
            },
            format="json",
        )
        assert response.status_code == 201
        parent_id = response.data["id"]
    too_deep = client.post(
        LOCATIONS_URL,
        {"warehouse": str(warehouse.pk), "kind": "bin", "code": "L6", "parent": parent_id},
        format="json",
    )
    assert too_deep.status_code == 400


# =============================================================================
# Tenant isolation ва иҷозатҳо
# =============================================================================
def test_cross_tenant_movement_returns_404(stock_env, make_company, make_user, auth_client):
    company_a, owner_a, _, material, warehouse = stock_env
    company_b, _, _ = make_company(name="Beta LLC", slug="beta-stock")
    movement = _stock(company_a, owner_a, warehouse, material, "10")

    outsider = make_user()
    _member(company_b, outsider)
    client = auth_client(outsider, company_b)

    assert client.get(f"{MOVEMENTS_URL}{movement.pk}/").status_code == 404
    response = client.post(
        f"{MOVEMENTS_URL}{movement.pk}/post/", {"expected_version": 1}, format="json"
    )
    assert response.status_code == 404
    # IDOR: ҳолати ҳуҷҷат ва баланс дахл нашуд.
    movement.refresh_from_db()
    assert movement.status == "posted"


def test_cross_tenant_warehouse_in_payload_rejected(
    stock_env, make_company, make_user, auth_client
):
    company_a, _, _, material_a, warehouse_a = stock_env
    company_b, _, _ = make_company(name="Beta LLC", slug="beta-stock2")
    outsider = make_user()
    _member(company_b, outsider)
    client = auth_client(outsider, company_b)

    response = client.post(
        MOVEMENTS_URL,
        {
            "movement_type": "receipt",
            "warehouse": str(warehouse_a.pk),
            "lines": [
                {
                    "material": str(material_a.pk),
                    "quantity": "5.000",
                    "unit": str(material_a.base_unit_id),
                }
            ],
        },
        format="json",
    )
    assert response.status_code == 400
    assert StockMovement.objects.for_company(company_a).count() == 0


def test_cross_tenant_stock_items_not_listed(stock_env, make_company, make_user, auth_client):
    company_a, owner_a, _, material, warehouse = stock_env
    _stock(company_a, owner_a, warehouse, material, "10")
    company_b, _, _ = make_company(name="Beta LLC", slug="beta-stock3")
    outsider = make_user()
    _member(company_b, outsider)
    client = auth_client(outsider, company_b)

    listed = client.get(STOCK_ITEMS_URL)
    assert listed.status_code == 200
    assert listed.data["count"] == 0


def test_issue_without_permission_returns_403(stock_env, make_user, auth_client):
    company, owner, _, material, warehouse = stock_env
    _stock(company, owner, warehouse, material, "100")
    viewer = make_user()
    _member(company, viewer, role="accountant")  # warehouse.view дорад, issue не
    client = auth_client(viewer, company)

    response = client.post(
        MOVEMENTS_URL,
        {
            "movement_type": "issue",
            "warehouse": str(warehouse.pk),
            "lines": [
                {
                    "material": str(material.pk),
                    "quantity": "5.000",
                    "unit": str(material.base_unit_id),
                }
            ],
        },
        format="json",
    )
    assert response.status_code == 403
    assert response.data["error"]["code"] == "permission_denied"
    # Хондан бошад иҷозат аст.
    assert client.get(MOVEMENTS_URL).status_code == 200


def test_post_without_type_permission_returns_403(stock_env, make_user, auth_client):
    company, owner, _, material, warehouse = stock_env
    issue = _draft(company, owner, warehouse, material, "5", movement_type="issue")
    viewer = make_user()
    _member(company, viewer, role="accountant")
    client = auth_client(viewer, company)

    response = client.post(
        f"{MOVEMENTS_URL}{issue.pk}/post/", {"expected_version": 1}, format="json"
    )
    assert response.status_code == 403
    issue.refresh_from_db()
    assert issue.status == "draft"


def test_reservation_status_recorded(stock_env):
    company, owner, _, material, warehouse = stock_env
    _stock(company, owner, warehouse, material, "20")
    reservation = services_stock.reserve(warehouse, material, Decimal("5"), actor=owner)
    assert StockReservation.objects.for_company(company).get(pk=reservation.pk).quantity == Decimal(
        "5.000"
    )
