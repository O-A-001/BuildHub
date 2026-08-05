"""Phase 6.9 (Agent AN) — realtime-и таъминот/анбор/таҷҳизот.

Ҳамон қарордоди ``test_construction_realtime``:

* рӯйхати рӯйдодҳо ДАСТӢ навишта шудааст (§18.7) — нусхаи мустақил, то
  тасодуфан нест кардани як рӯйдод дида шавад;
* қарордоди транспорт: навъи лифофа -> номи методи consumer;
* филтри payload: матни дохилӣ ҲЕҶ ГОҲ ба гурӯҳи ширкат намеравад;
* васли service -> broadcast бо ``django_capture_on_commit_callbacks``
  ва НАЗОРАТИ МУСБАТ: бе иҷрои callback-ҳои on_commit ҳеҷ паём намеравад —
  исбот, ки пахш воқеан ба commit баста аст, на ба худи даъват.
"""

from __future__ import annotations

import asyncio
import datetime as dt
from decimal import Decimal

import pytest
from asgiref.sync import async_to_sync
from channels.consumer import get_handler_name
from channels.layers import get_channel_layer
from django.utils import timezone

from apps.equipment import events as equipment_events
from apps.equipment import notifications as equipment_notifications
from apps.equipment import services_equipment
from apps.equipment.models_equipment import Equipment
from apps.memberships.models import Membership
from apps.notifications.consumers import NotificationConsumer
from apps.notifications.models import Notification
from apps.permissions.services import assign_role, create_default_scope
from apps.procurement import events as procurement_events
from apps.procurement import notifications as procurement_notifications
from apps.procurement import services_orders, services_requests
from apps.procurement.models_orders import PurchaseOrder, PurchaseOrderLine
from apps.procurement.models_requests import PurchaseRequest, PurchaseRequestLine
from apps.procurement.models_suppliers import Supplier
from apps.projects.models import Project
from apps.warehouse import events as warehouse_events
from apps.warehouse import notifications as warehouse_notifications
from apps.warehouse import services_issues, services_receiving, services_stock
from apps.warehouse.models_catalog import Material, UnitOfMeasure
from apps.warehouse.models_stock import Warehouse

pytestmark = [pytest.mark.django_db]

# =============================================================================
# Рӯйхати ДАСТИИ §18.7 — манбаи мустақили муқоиса
# =============================================================================
DOCUMENTED_PROCUREMENT_EVENTS = (
    "procurement.purchase_request.submitted",
    "procurement.purchase_request.approval_required",
    "procurement.purchase_request.approved",
    "procurement.purchase_request.rejected",
    "procurement.rfq.issued",
    "procurement.quotation.received",
    "procurement.quotation.awarded",
    "procurement.purchase_order.approval_required",
    "procurement.purchase_order.approved",
    "procurement.purchase_order.issued",
    "procurement.purchase_order.overdue",
    "procurement.delivery.expected",
    "procurement.delivery.delayed",
)
DOCUMENTED_WAREHOUSE_EVENTS = (
    "warehouse.goods_receipt.inspection_required",
    "warehouse.goods_receipt.rejected",
    "warehouse.goods_receipt.posted",
    "warehouse.stock.low",
    "warehouse.stock.out",
    "warehouse.stock.expiry_near",
    "warehouse.stock.negative_attempt",
    "warehouse.stock_count.variance",
    "warehouse.material_issue.approval_required",
    "warehouse.material_issue.issued",
    "warehouse.material_transfer.dispatched",
    "warehouse.material_transfer.received",
)
DOCUMENTED_EQUIPMENT_EVENTS = (
    "equipment.maintenance_due",
    "equipment.maintenance_overdue",
    "equipment.assignment_overdue",
    "equipment.downtime_started",
    # Иловаи ошкорои 6.9 — васли assign (ниг. docstring-и apps/equipment/events.py).
    "equipment.assigned",
)

SECRET = "МАТНИ-ДОХИЛИИ-МАХФӢ"

_SEQ = {"n": 0}


def _tag() -> str:
    _SEQ["n"] += 1
    return f"R{_SEQ['n']:04d}"


# =============================================================================
# Ёридиҳандаҳо
# =============================================================================
def _member(company, user, role="procurement_manager") -> Membership:
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _subscribe(company_id, channel: str = "test.phase6"):
    layer = get_channel_layer()
    async_to_sync(layer.group_add)(f"company.{company_id}", channel)
    return layer, channel


def _receive(layer, channel, *, timeout=2):
    async def _recv():
        return await asyncio.wait_for(layer.receive(channel), timeout=timeout)

    return async_to_sync(_recv)()


def _await_event(layer, channel, event, *, timeout=2):
    """То РӮЙДОДи дилхоҳ мехонад (паёмҳои дигарро мегузаронад)."""

    async def _recv():
        while True:
            message = await asyncio.wait_for(layer.receive(channel), timeout=timeout)
            if message.get("payload", {}).get("event") == event:
                return message

    return async_to_sync(_recv)()


def _assert_queue_empty(layer, channel):
    async def _recv():
        try:
            return await asyncio.wait_for(layer.receive(channel), timeout=0.2)
        except TimeoutError:
            return None

    assert async_to_sync(_recv)() is None


def _supplier(company) -> Supplier:
    return Supplier.objects.create(
        company=company,
        supplier_code=f"SUP-{_tag()}",
        legal_name="Таъминкунанда",
        status=Supplier.Status.APPROVED,
    )


def _warehouse(company) -> Warehouse:
    return Warehouse.objects.create(company=company, code=f"WH-{_tag()}", name="Анбор")


def _catalog(company, **material_overrides):
    unit = UnitOfMeasure.objects.create(company=company, code=f"kg{_tag()}", name="кг")
    data = {
        "company": company,
        "sku": f"M-{_tag()}",
        "name": "Мавод",
        "base_unit": unit,
        "status": Material.Status.ACTIVE,
    }
    data.update(material_overrides)
    return unit, Material.objects.create(**data)


def _project(company) -> Project:
    tag = _tag()
    return Project.objects.create(
        company=company, name=tag, code=tag, slug=f"{tag.lower()}-{company.slug}"
    )


def _pr_with_line(company, actor) -> PurchaseRequest:
    unit, material = _catalog(company)
    request_doc = PurchaseRequest.objects.create(
        company=company,
        number=f"PR-{_tag()}",
        required_date=timezone.localdate(),
        created_by=actor,
        updated_by=actor,
    )
    PurchaseRequestLine.objects.create(
        company=company,
        request=request_doc,
        material=material,
        quantity=Decimal("5"),
        unit=unit,
        estimated_price=Decimal("10"),
    )
    return request_doc


def _po_with_line(company, actor) -> PurchaseOrder:
    unit, material = _catalog(company)
    order = PurchaseOrder.objects.create(
        company=company,
        number=f"PO-{_tag()}",
        supplier=_supplier(company),
        warehouse=_warehouse(company),
        created_by=actor,
        updated_by=actor,
    )
    PurchaseOrderLine.objects.create(
        company=company,
        order=order,
        material=material,
        quantity=Decimal("5"),
        unit=unit,
        unit_price=Decimal("10"),
    )
    return order


def _stock(company, actor, warehouse, material, quantity):
    """Захираи ибтидоӣ тавассути receipt-и воқеӣ — на таҳрири мустақим."""
    movement = services_stock.create_movement(
        company,
        actor=actor,
        movement_type="receipt",
        warehouse=warehouse,
        lines=[
            {"material": material, "quantity": Decimal(str(quantity)), "unit": material.base_unit}
        ],
    )
    return services_stock.post_movement(
        movement, actor=actor, expected_version=movement.row_version
    )


# =============================================================================
# 1. Луғати рӯйдодҳо
# =============================================================================
def test_event_catalogues_match_the_documented_lists():
    assert frozenset(DOCUMENTED_PROCUREMENT_EVENTS) == procurement_events.EVENTS
    assert frozenset(DOCUMENTED_WAREHOUSE_EVENTS) == warehouse_events.EVENTS
    assert frozenset(DOCUMENTED_EQUIPMENT_EVENTS) == equipment_events.EVENTS


def test_every_event_is_namespaced_under_its_app():
    assert all(name.startswith("procurement.") for name in procurement_events.EVENTS)
    assert all(name.startswith("warehouse.") for name in warehouse_events.EVENTS)
    assert all(name.startswith("equipment.") for name in equipment_events.EVENTS)


def test_every_event_has_a_notification_label():
    assert set(procurement_notifications.EVENT_LABELS) == set(procurement_events.EVENTS)
    assert set(warehouse_notifications.EVENT_LABELS) == set(warehouse_events.EVENTS)
    assert set(equipment_notifications.EVENT_LABELS) == set(equipment_events.EVENTS)


# =============================================================================
# 2. Қарордоди транспорт: лифофа -> методи consumer
# =============================================================================
@pytest.mark.parametrize(
    ("events_module", "handler"),
    [
        (procurement_events, "procurement_event"),
        (warehouse_events, "warehouse_event"),
        (equipment_events, "equipment_event"),
    ],
)
def test_consumer_handler_name_matches_envelope_type(events_module, handler):
    assert get_handler_name({"type": events_module.EVENT_TYPE}) == events_module.CONSUMER_HANDLER
    assert handler == events_module.CONSUMER_HANDLER
    # Методи ВОҚЕӢ дар consumer мавҷуд аст — вагарна dispatch пайвастагиро мекушт.
    assert callable(getattr(NotificationConsumer, handler))


@pytest.mark.parametrize(
    "events_module", [procurement_events, warehouse_events, equipment_events]
)
def test_group_name_matches_the_consumer_group(events_module):
    assert events_module.group_for("X") == "company.X"


# =============================================================================
# 3. Филтри payload
# =============================================================================
@pytest.mark.parametrize(
    "events_module", [procurement_events, warehouse_events, equipment_events]
)
@pytest.mark.parametrize(
    "key",
    ["reason", "cancel_reason", "notes", "payment_terms", "driver_name", "specification"],
)
def test_internal_text_keys_never_reach_the_payload(events_module, key):
    assert events_module.scrub_payload({key: SECRET}) == {}


def test_identifiers_statuses_and_decimals_are_kept():
    payload = procurement_events.scrub_payload(
        {"purchase_order_id": "1", "status": "issued", "total_amount": Decimal("10.50")}
    )
    assert payload == {
        "purchase_order_id": "1",
        "status": "issued",
        "total_amount": "10.50",
    }


def test_payload_cannot_overwrite_the_event_name(make_company):
    company, _owner, _ = make_company("Acme", slug=f"ac-{_tag().lower()}")
    layer, channel = _subscribe(company.id)

    warehouse_events.broadcast_warehouse(
        company.id,
        warehouse_events.STOCK_LOW,
        {"event": "warehouse.stock.out", "material_id": "m1"},
    )

    assert _receive(layer, channel)["payload"]["event"] == warehouse_events.STOCK_LOW


def test_broadcast_never_raises_when_channel_layer_fails(monkeypatch):
    def boom():
        raise RuntimeError("channel layer down")

    monkeypatch.setattr("channels.layers.get_channel_layer", boom)
    procurement_events.broadcast_procurement("c1", procurement_events.PR_SUBMITTED, {})
    warehouse_events.broadcast_warehouse("c1", warehouse_events.STOCK_LOW, {})
    equipment_events.broadcast_equipment("c1", equipment_events.DOWNTIME_STARTED, {})


# =============================================================================
# 4. Васли service -> пахш (transaction.on_commit)
# =============================================================================
def test_submit_purchase_request_broadcasts_after_commit(
    make_company, make_user, django_capture_on_commit_callbacks
):
    company, _owner, _ = make_company("Acme", slug=f"pr-{_tag().lower()}")
    manager = make_user()
    membership = _member(company, manager)
    request_doc = _pr_with_line(company, manager)
    layer, channel = _subscribe(company.id)

    with django_capture_on_commit_callbacks(execute=True):
        services_requests.submit_request(request_doc, membership=membership)

    payload = _await_event(layer, channel, procurement_events.PR_SUBMITTED)["payload"]
    assert payload["purchase_request_id"] == str(request_doc.pk)
    assert payload["status"] == PurchaseRequest.Status.SUBMITTED


def test_submit_request_without_commit_sends_nothing(make_company, make_user):
    """НАЗОРАТИ МУСБАТ: пахш ба commit баста аст, на ба худи даъват.

    Дар тести ``django_db`` transaction ҳеҷ гоҳ commit намешавад, бинобар ин
    callback-ҳои ``on_commit`` бе ``django_capture_on_commit_callbacks``
    НАМЕДАВАНД — навбати гурӯҳ бояд холӣ монад. Агар wiring пахшро мустақим
    (бе on_commit) мекард, ин тест меафтод.
    """
    company, _owner, _ = make_company("Acme", slug=f"nc-{_tag().lower()}")
    manager = make_user()
    membership = _member(company, manager)
    request_doc = _pr_with_line(company, manager)
    layer, channel = _subscribe(company.id)

    services_requests.submit_request(request_doc, membership=membership)

    _assert_queue_empty(layer, channel)


def test_submit_purchase_order_broadcasts_approval_required(
    make_company, make_user, django_capture_on_commit_callbacks
):
    company, _owner, _ = make_company("Acme", slug=f"po-{_tag().lower()}")
    manager = make_user()
    membership = _member(company, manager)
    order = _po_with_line(company, manager)
    layer, channel = _subscribe(company.id)

    with django_capture_on_commit_callbacks(execute=True):
        services_orders.submit_order(order, membership=membership)

    payload = _await_event(layer, channel, procurement_events.PO_APPROVAL_REQUIRED)["payload"]
    assert payload["purchase_order_id"] == str(order.pk)
    assert payload["status"] == PurchaseOrder.Status.SUBMITTED


def test_post_goods_receipt_broadcasts(
    make_company, make_user, django_capture_on_commit_callbacks
):
    company, _owner, _ = make_company("Acme", slug=f"gr-{_tag().lower()}")
    keeper = make_user()
    _member(company, keeper, role="warehouse_manager")
    warehouse = _warehouse(company)
    _unit, material = _catalog(company)
    layer, channel = _subscribe(company.id)

    with django_capture_on_commit_callbacks(execute=True):
        receipt = services_receiving.create_receipt(
            company,
            actor=keeper,
            warehouse=warehouse,
            supplier=_supplier(company),
            lines=[{"material": material, "quantity_received": Decimal("10")}],
        )
        receipt = services_receiving.receive_receipt(
            receipt, actor=keeper, expected_version=receipt.row_version
        )
        receipt = services_receiving.post_receipt(
            receipt, actor=keeper, expected_version=receipt.row_version
        )

    payload = _await_event(layer, channel, warehouse_events.GOODS_RECEIPT_POSTED)["payload"]
    assert payload["goods_receipt_id"] == str(receipt.pk)
    assert payload["status"] == "posted"


def test_issue_materials_broadcasts_issued_and_stock_low(
    make_company, make_user, django_capture_on_commit_callbacks
):
    """Пас аз issue ҳам рӯйдоди issued меравад, ҳам stock.low (on_hand < reorder)."""
    company, _owner, _ = make_company("Acme", slug=f"is-{_tag().lower()}")
    keeper = make_user()
    _member(company, keeper, role="warehouse_manager")
    warehouse = _warehouse(company)
    _unit, material = _catalog(company, reorder_level=Decimal("10"))
    _stock(company, keeper, warehouse, material, "12")
    project = _project(company)
    layer, channel = _subscribe(company.id)

    with django_capture_on_commit_callbacks(execute=True):
        issue = services_issues.create_issue(
            company,
            actor=keeper,
            warehouse=warehouse,
            project=project,
            lines=[
                {"material": material, "quantity": Decimal("5"), "unit": material.base_unit}
            ],
        )
        issue = services_issues.submit_issue(
            issue, actor=keeper, expected_version=issue.row_version
        )
        issue = services_issues.approve_issue(
            issue, actor=keeper, expected_version=issue.row_version
        )
        issue = services_issues.issue_materials(
            issue, actor=keeper, expected_version=issue.row_version
        )

    issued = _await_event(layer, channel, warehouse_events.MATERIAL_ISSUE_ISSUED)["payload"]
    assert issued["material_issue_id"] == str(issue.pk)
    low = _await_event(layer, channel, warehouse_events.STOCK_LOW)["payload"]
    assert low["material_id"] == str(material.pk)
    assert Decimal(low["on_hand"]) == Decimal("7")


def test_transfer_broadcasts_dispatched_and_received(
    make_company, make_user, django_capture_on_commit_callbacks
):
    company, _owner, _ = make_company("Acme", slug=f"tr-{_tag().lower()}")
    keeper = make_user()
    _member(company, keeper, role="warehouse_manager")
    source = _warehouse(company)
    destination = _warehouse(company)
    _unit, material = _catalog(company)
    _stock(company, keeper, source, material, "20")
    layer, channel = _subscribe(company.id)

    with django_capture_on_commit_callbacks(execute=True):
        out_movement, in_movement = services_stock.transfer(
            source,
            destination,
            [{"material": material, "quantity": Decimal("5"), "unit": material.base_unit}],
            actor=keeper,
        )

    dispatched = _await_event(layer, channel, warehouse_events.MATERIAL_TRANSFER_DISPATCHED)
    assert dispatched["payload"]["movement_id"] == str(out_movement.pk)
    received = _await_event(layer, channel, warehouse_events.MATERIAL_TRANSFER_RECEIVED)
    assert received["payload"]["movement_id"] == str(in_movement.pk)


def test_equipment_assign_and_downtime_broadcast(
    make_company, make_user, django_capture_on_commit_callbacks
):
    company, _owner, _ = make_company("Acme", slug=f"eq-{_tag().lower()}")
    operator = make_user()
    _member(company, operator, role="warehouse_manager")
    equipment = Equipment.objects.create(company=company, code=f"EQ-{_tag()}", name="Кран")
    project = _project(company)
    layer, channel = _subscribe(company.id)

    with django_capture_on_commit_callbacks(execute=True):
        assignment = services_equipment.assign(
            equipment,
            actor=operator,
            expected_version=equipment.row_version,
            project=project,
            responsible=operator,
            expected_return_at=timezone.now() + dt.timedelta(days=7),
        )

    assigned = _await_event(layer, channel, equipment_events.ASSIGNED)["payload"]
    assert assigned["assignment_id"] == str(assignment.pk)
    assert assigned["equipment_id"] == str(equipment.pk)

    with django_capture_on_commit_callbacks(execute=True):
        equipment.refresh_from_db()
        downtime = services_equipment.open_downtime(
            equipment,
            actor=operator,
            reason="Мотор шикаст",
            severity="high",
        )

    started = _await_event(layer, channel, equipment_events.DOWNTIME_STARTED)["payload"]
    assert started["downtime_id"] == str(downtime.pk)
    # Матни сабаб ҲЕҶ ГОҲ ба гурӯҳи ширкат намеравад.
    assert "reason" not in started


# =============================================================================
# 5. Огоҳиномаи устувор — идемпотентӣ ва дарвозаи tenant
# =============================================================================
def test_notify_is_idempotent_per_marker(make_company, make_user):
    company, _owner, _ = make_company("Acme", slug=f"ni-{_tag().lower()}")
    manager = make_user()
    author = make_user()
    _member(company, manager)
    _member(company, author)
    request_doc = _pr_with_line(company, author)

    for _ in range(2):
        procurement_notifications.notify_procurement(
            company=company,
            event=procurement_events.PR_APPROVED,
            entity_id=request_doc.pk,
            recipients=[author],
            subject=request_doc.number,
            marker="approved",
            data=procurement_events.purchase_request_payload(request_doc),
            actor=manager,
        )

    notes = Notification.objects.filter(
        company=company, type=procurement_events.PR_APPROVED, recipient=author
    )
    assert notes.count() == 1
    note = notes.get()
    assert note.body == ""  # матни дохилӣ ҳеҷ гоҳ
    assert note.data["dedupe_key"].startswith(procurement_events.PR_APPROVED)


def test_actor_never_notifies_himself(make_company, make_user):
    company, _owner, _ = make_company("Acme", slug=f"na-{_tag().lower()}")
    author = make_user()
    _member(company, author)
    request_doc = _pr_with_line(company, author)

    created = procurement_notifications.notify_procurement(
        company=company,
        event=procurement_events.PR_SUBMITTED,
        entity_id=request_doc.pk,
        recipients=[author],
        subject=request_doc.number,
        actor=author,
    )
    assert created == []


def test_recipient_outside_the_company_is_dropped(make_company, make_user):
    """Дарвозаи tenant: корбари ширкати бегона ҳеҷ гоҳ огоҳинома намегирад."""
    company_a, _o1, _ = make_company("Alpha", slug=f"ta-{_tag().lower()}")
    company_b, _o2, _ = make_company("Beta", slug=f"tb-{_tag().lower()}")
    stranger = make_user()
    _member(company_b, stranger)  # узви ширкати ДИГАР

    assert procurement_notifications.resolve_users(company_a, [stranger.pk]) == []
