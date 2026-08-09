"""Phase 6.6 (қисми PO) — фармоиши харид, amendment ва интиқолҳо (Agent P).

Ҳамон қарордоди ``test_procurement_suppliers``: ROOT_URLCONF-и воқеӣ, бе
``pytest.mark.urls``. Тамаркуз: ҷамъҳои server-ҳисоб, гузаришҳо, amendment-и
issued, интиқол бе тағйири ``received_quantity`` ва idempotency.
"""

from __future__ import annotations

from decimal import Decimal

import pytest

from apps.audit.models import AuditEvent
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.procurement import services_suppliers
from apps.procurement.models_foundation import ApprovalDecision, ApprovalPolicy
from apps.procurement.models_orders import (
    PurchaseOrder,
    PurchaseOrderAmendment,
    PurchaseOrderLine,
    SupplierDelivery,
)
from apps.procurement.models_suppliers import Supplier
from apps.warehouse.models import Material, UnitOfMeasure, Warehouse

pytestmark = [pytest.mark.django_db]

ORDERS_URL = "/api/v1/procurement/purchase-orders/"
ORDER_LINES_URL = "/api/v1/procurement/purchase-order-lines/"
DELIVERIES_URL = "/api/v1/procurement/supplier-deliveries/"
SCHEDULES_URL = "/api/v1/procurement/delivery-schedules/"


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role="procurement_manager", *, status=Membership.Status.ACTIVE):
    membership = Membership.objects.create(company=company, user=user, status=status)
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _catalog(company):
    unit = UnitOfMeasure.objects.filter(company=company, code="kg").first()
    if unit is None:
        unit = UnitOfMeasure.objects.create(company=company, code="kg", name="Килограмм")
    material = Material.objects.create(
        company=company, sku="STL-001", name="Арматура 12мм", base_unit=unit
    )
    return unit, material


def _warehouse(company) -> Warehouse:
    return Warehouse.objects.create(company=company, code="WH-MAIN", name="Анбори марказӣ")


def _supplier(company, actor, **overrides) -> Supplier:
    data = {"legal_name": "Металл Сервис ҶДММ", "tax_id": ""}
    data.update(overrides)
    return services_suppliers.create_supplier(company, actor=actor, **data)


def _po_payload(supplier, warehouse, material, unit, **overrides):
    payload = {
        "supplier": str(supplier.pk),
        "warehouse": str(warehouse.pk),
        "tax_percent": "18.00",
        "lines": [
            {
                "material": str(material.pk),
                "quantity": "10",
                "unit": str(unit.pk),
                "unit_price": "100.0000",
                "discount_percent": "10.00",
            }
        ],
    }
    payload.update(overrides)
    return payload


def _create_po(client, supplier, warehouse, material, unit, **overrides):
    response = client.post(
        ORDERS_URL, _po_payload(supplier, warehouse, material, unit, **overrides), format="json"
    )
    assert response.status_code == 201, response.data
    return response.data


def _run(client, order_id, action, version, **body):
    payload = {"expected_version": version, **body}
    return client.post(f"{ORDERS_URL}{order_id}/{action}/", payload, format="json")


def _issued_po(company, owner, manager_client, director_client):
    """PO-и тайёр то ҳолати issued; объектҳои ёрирасонро ҳам бармегардонад."""
    unit, material = _catalog(company)
    warehouse = _warehouse(company)
    supplier = _supplier(company, owner)
    created = _create_po(manager_client, supplier, warehouse, material, unit)
    submitted = _run(manager_client, created["id"], "submit", created["row_version"])
    assert submitted.status_code == 200, submitted.data
    approved = _run(director_client, created["id"], "approve", submitted.data["row_version"])
    assert approved.status_code == 200, approved.data
    issued = _run(manager_client, created["id"], "issue", approved.data["row_version"])
    assert issued.status_code == 200, issued.data
    return issued.data, supplier, warehouse, material, unit


# =============================================================================
# Create: рақам ва ҷамъҳои server
# =============================================================================
def test_po_create_allocates_number_and_computes_totals(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    unit, material = _catalog(company)
    warehouse = _warehouse(company)
    supplier = _supplier(company, owner)
    client = auth_client(manager, company)

    created = _create_po(client, supplier, warehouse, material, unit)
    assert created["number"] == "PO-2026-000001"
    assert created["status"] == "draft"
    # 10 × 100 = 1000; тахфиф 10% = 100; андоз 18% аз 900 = 162; ҷамъ 1062.
    assert Decimal(created["subtotal"]) == Decimal("1000.00")
    assert Decimal(created["discount_amount"]) == Decimal("100.00")
    assert Decimal(created["tax_amount"]) == Decimal("162.00")
    assert Decimal(created["total_amount"]) == Decimal("1062.00")
    assert Decimal(created["lines"][0]["line_total"]) == Decimal("900.00")
    assert Decimal(created["lines"][0]["received_quantity"]) == Decimal("0.000")


def test_po_client_total_mismatch_rejected(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    unit, material = _catalog(company)
    warehouse = _warehouse(company)
    supplier = _supplier(company, owner)
    client = auth_client(manager, company)

    payload = _po_payload(supplier, warehouse, material, unit)
    payload["total_amount"] = "999.99"  # бо ҳисоби сервер namexonad
    response = client.post(ORDERS_URL, payload, format="json")
    assert response.status_code == 422
    assert response.data["error"]["code"] == "purchase_order_total_mismatch"
    # Transaction rollback — фармоиш сохта нашуд.
    assert PurchaseOrder.objects.count() == 0


def test_po_client_total_matching_is_ignored_not_stored(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    unit, material = _catalog(company)
    warehouse = _warehouse(company)
    supplier = _supplier(company, owner)
    client = auth_client(manager, company)

    payload = _po_payload(supplier, warehouse, material, unit)
    payload["total_amount"] = "1062.00"  # мувофиқ — қабул, вале сарчашма сервер аст
    response = client.post(ORDERS_URL, payload, format="json")
    assert response.status_code == 201
    assert Decimal(response.data["total_amount"]) == Decimal("1062.00")


def test_po_line_validation_quantity_and_discount(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    unit, material = _catalog(company)
    warehouse = _warehouse(company)
    supplier = _supplier(company, owner)
    client = auth_client(manager, company)

    bad_qty = _po_payload(supplier, warehouse, material, unit)
    bad_qty["lines"][0]["quantity"] = "0"
    assert client.post(ORDERS_URL, bad_qty, format="json").status_code == 400

    bad_discount = _po_payload(supplier, warehouse, material, unit)
    bad_discount["lines"][0]["discount_percent"] = "101"
    assert client.post(ORDERS_URL, bad_discount, format="json").status_code == 400


# =============================================================================
# Lifecycle: submit -> approve -> issue; cancel
# =============================================================================
def test_po_full_lifecycle_to_issued(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")

    issued, _supplier_row, _wh, _m, _u = _issued_po(
        company, owner, auth_client(manager, company), auth_client(director, company)
    )
    assert issued["status"] == "issued"
    assert issued["issued_at"] is not None


def test_po_submit_with_blocked_supplier_rejected(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    unit, material = _catalog(company)
    warehouse = _warehouse(company)
    supplier = _supplier(company, owner)
    client = auth_client(manager, company)

    created = _create_po(client, supplier, warehouse, material, unit)
    supplier.status = Supplier.Status.BLOCKED
    supplier.save(update_fields=["status", "updated_at"])

    response = _run(client, created["id"], "submit", created["row_version"])
    assert response.status_code == 422
    assert response.data["error"]["code"] == "supplier_blocked"
    assert PurchaseOrder.objects.get(pk=created["id"]).status == "draft"


def test_po_issue_with_blocked_supplier_rejected(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    unit, material = _catalog(company)
    warehouse = _warehouse(company)
    supplier = _supplier(company, owner)
    client = auth_client(manager, company)

    created = _create_po(client, supplier, warehouse, material, unit)
    submitted = _run(client, created["id"], "submit", created["row_version"])
    approved = _run(
        auth_client(director, company), created["id"], "approve", submitted.data["row_version"]
    )
    # Пас аз тасдиқ таъминкунанда блок шуд — issue дигар мумкин нест.
    supplier.status = Supplier.Status.BLOCKED
    supplier.save(update_fields=["status", "updated_at"])

    response = _run(client, created["id"], "issue", approved.data["row_version"])
    assert response.status_code == 422
    assert response.data["error"]["code"] == "supplier_blocked"


def test_po_invalid_transition_rejected(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    unit, material = _catalog(company)
    warehouse = _warehouse(company)
    supplier = _supplier(company, owner)
    client = auth_client(manager, company)

    created = _create_po(client, supplier, warehouse, material, unit)
    # draft -> issued: бе submit/approve мумкин нест.
    response = _run(client, created["id"], "issue", created["row_version"])
    assert response.status_code == 422
    assert response.data["error"]["code"] == "purchase_order_transition_invalid"
    assert response.data["error"]["details"]["from"] == "draft"


def test_po_submit_without_lines_rejected(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    unit, material = _catalog(company)
    warehouse = _warehouse(company)
    supplier = _supplier(company, owner)
    client = auth_client(manager, company)

    created = _create_po(client, supplier, warehouse, material, unit, lines=[])
    response = _run(client, created["id"], "submit", created["row_version"])
    assert response.status_code == 422
    assert response.data["error"]["code"] == "purchase_order_transition_invalid"


def test_po_approve_with_amount_based_policy(make_company, make_user, auth_client):
    """Policy аз 500: total 1062 ба policy меафтад ва қарор сабт мешавад."""
    company, owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    ApprovalPolicy.objects.create(company=company, document_type="PO", min_amount=Decimal("500"))
    unit, material = _catalog(company)
    warehouse = _warehouse(company)
    supplier = _supplier(company, owner)
    client = auth_client(manager, company)

    created = _create_po(client, supplier, warehouse, material, unit)
    submitted = _run(client, created["id"], "submit", created["row_version"])
    approved = _run(
        auth_client(director, company),
        created["id"],
        "approve",
        submitted.data["row_version"],
        reason="Шартнома ҳаст",
    )
    assert approved.status_code == 200
    decision = ApprovalDecision.objects.get(
        company=company, document_type="PO", document_id=created["id"]
    )
    assert decision.decision == "approved"
    # Snapshot маҳз ҳамон ҷамъи серверро дид.
    assert decision.snapshot["total_amount"] == "1062.00"


def test_po_small_total_skips_amount_policy(make_company, make_user, auth_client):
    """Policy аз 5000: total 1062 ба policy НАМЕАФТАД — қарори занҷир нест."""
    company, owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    ApprovalPolicy.objects.create(company=company, document_type="PO", min_amount=Decimal("5000"))
    unit, material = _catalog(company)
    warehouse = _warehouse(company)
    supplier = _supplier(company, owner)
    client = auth_client(manager, company)

    created = _create_po(client, supplier, warehouse, material, unit)
    submitted = _run(client, created["id"], "submit", created["row_version"])
    approved = _run(
        auth_client(director, company), created["id"], "approve", submitted.data["row_version"]
    )
    assert approved.status_code == 200
    assert not ApprovalDecision.objects.filter(company=company, document_type="PO").exists()


def test_po_self_approval_forbidden_with_policy(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    creator = make_user()
    _member(company, creator, role="director")
    ApprovalPolicy.objects.create(company=company, document_type="PO", min_amount=Decimal("0"))
    unit, material = _catalog(company)
    warehouse = _warehouse(company)
    supplier = _supplier(company, owner)
    client = auth_client(creator, company)

    created = _create_po(client, supplier, warehouse, material, unit)
    submitted = _run(client, created["id"], "submit", created["row_version"])
    response = _run(client, created["id"], "approve", submitted.data["row_version"])
    assert response.status_code == 422
    assert response.data["error"]["code"] == "business_rule_violation"
    assert PurchaseOrder.objects.get(pk=created["id"]).status == "submitted"


def test_po_approve_requires_approve_permission(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)  # manage ҳаст, approve нест
    unit, material = _catalog(company)
    warehouse = _warehouse(company)
    supplier = _supplier(company, owner)
    client = auth_client(manager, company)

    created = _create_po(client, supplier, warehouse, material, unit)
    submitted = _run(client, created["id"], "submit", created["row_version"])
    response = _run(client, created["id"], "approve", submitted.data["row_version"])
    assert response.status_code == 403
    assert response.data["error"]["code"] == "permission_denied"


def test_po_cancel_requires_reason(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")

    issued, _s, _w, _m, _u = _issued_po(
        company, owner, auth_client(manager, company), auth_client(director, company)
    )
    client = auth_client(manager, company)
    no_reason = _run(client, issued["id"], "cancel", issued["row_version"])
    assert no_reason.status_code == 400

    cancelled = _run(
        client, issued["id"], "cancel", issued["row_version"], reason="Таъминкунанда рад кард"
    )
    assert cancelled.status_code == 200
    assert cancelled.data["status"] == "cancelled"
    assert cancelled.data["cancel_reason"] == "Таъминкунанда рад кард"


# =============================================================================
# Issued тағйирнопазир аст — танҳо amendment
# =============================================================================
def test_po_issued_direct_edit_rejected(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    client = auth_client(manager, company)

    issued, _s, _w, _m, _u = _issued_po(company, owner, client, auth_client(director, company))
    # Header-и мустақим — 422.
    header = client.patch(
        f"{ORDERS_URL}{issued['id']}/",
        {"expected_version": issued["row_version"], "payment_terms": "нав"},
        format="json",
    )
    assert header.status_code == 422
    assert header.data["error"]["code"] == "business_rule_violation"

    # Сатри мустақим — низ 422.
    line = issued["lines"][0]
    line_edit = client.patch(
        f"{ORDER_LINES_URL}{line['id']}/",
        {"expected_version": line["row_version"], "quantity": "99"},
        format="json",
    )
    assert line_edit.status_code == 422
    assert (
        line_edit.data["error"]["details"]["reason"] == "purchase_order_issued_requires_amendment"
    )


def test_po_amendment_flow_with_snapshot(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    client = auth_client(manager, company)

    issued, _s, _w, _m, _u = _issued_po(company, owner, client, auth_client(director, company))
    line = issued["lines"][0]

    # Сабаб ҳатмист.
    no_reason = client.post(
        f"{ORDERS_URL}{issued['id']}/amend/",
        {"expected_version": issued["row_version"], "reason": ""},
        format="json",
    )
    assert no_reason.status_code == 400

    response = client.post(
        f"{ORDERS_URL}{issued['id']}/amend/",
        {
            "expected_version": issued["row_version"],
            "reason": "Таъминкунанда нархро нав кард",
            "header": {"payment_terms": "50% пешпардохт"},
            "lines": [{"id": line["id"], "quantity": "12"}],
        },
        format="json",
    )
    assert response.status_code == 201, response.data
    amendment = response.data["amendment"]
    assert amendment["sequence"] == 1
    assert amendment["reason"] == "Таъминкунанда нархро нав кард"
    changes = amendment["changes"]
    # Snapshot-и пеш/баъд аз ҷониби СЕРВЕР сохта шудааст.
    assert changes["before"]["total_amount"] == "1062.00"
    assert Decimal(changes["before"]["lines"][0]["quantity"]) == Decimal("10")
    # DRF DecimalField қиматро ба 3 хона quantize мекунад ("12" -> "12.000") —
    # муқоисаи Decimal, на сатрӣ.
    assert Decimal(changes["after"]["lines"][0]["quantity"]) == Decimal("12")
    # 12 × 100 − 10% = 1080; андоз 18% = 194.40; ҷамъ 1274.40 — recalc шуд.
    assert changes["after"]["total_amount"] == "1274.40"
    assert Decimal(response.data["order"]["total_amount"]) == Decimal("1274.40")

    row = PurchaseOrderAmendment.objects.get(pk=amendment["id"])
    assert row.sequence == 1
    assert AuditEvent.objects.filter(
        company=company, action="purchase_order.amended", entity_id=issued["id"]
    ).exists()


def test_po_amend_only_for_issued(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    unit, material = _catalog(company)
    warehouse = _warehouse(company)
    supplier = _supplier(company, owner)
    client = auth_client(manager, company)

    created = _create_po(client, supplier, warehouse, material, unit)
    response = client.post(
        f"{ORDERS_URL}{created['id']}/amend/",
        {
            "expected_version": created["row_version"],
            "reason": "барвақт аст",
            "header": {"payment_terms": "нав"},
        },
        format="json",
    )
    assert response.status_code == 422
    assert response.data["error"]["code"] == "business_rule_violation"


# =============================================================================
# Сатрҳои draft: CRUD + recalc
# =============================================================================
def test_po_draft_line_crud_recalculates_totals(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    unit, material = _catalog(company)
    warehouse = _warehouse(company)
    supplier = _supplier(company, owner)
    client = auth_client(manager, company)

    created = _create_po(client, supplier, warehouse, material, unit)
    added = client.post(
        ORDER_LINES_URL,
        {
            "order": created["id"],
            "material": str(material.pk),
            "quantity": "5",
            "unit": str(unit.pk),
            "unit_price": "200.0000",
        },
        format="json",
    )
    assert added.status_code == 201
    order = PurchaseOrder.objects.get(pk=created["id"])
    # 900 (аввала) + 1000 (нав) = net 1900; андоз 18% = 342; ҷамъ 2242.
    assert order.total_amount == Decimal("2242.00")

    removed = client.delete(
        f"{ORDER_LINES_URL}{added.data['id']}/",
        {"expected_version": added.data["row_version"]},
        format="json",
    )
    assert removed.status_code == 204
    order.refresh_from_db()
    assert order.total_amount == Decimal("1062.00")


# =============================================================================
# Интиқолҳо: received_quantity ҳоло 0
# =============================================================================
def test_delivery_recorded_received_quantity_stays_zero(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    client = auth_client(manager, company)

    issued, _s, _w, _m, _u = _issued_po(company, owner, client, auth_client(director, company))
    line = issued["lines"][0]
    response = client.post(
        DELIVERIES_URL,
        {
            "order": issued["id"],
            "delivery_reference": "TTN-0424",
            "driver_name": "Раҳимов Р.",
            "lines": [{"order_line": line["id"], "quantity_delivered": "6"}],
        },
        format="json",
    )
    assert response.status_code == 201, response.data
    assert len(response.data["lines"]) == 1

    # Қабули анборӣ кори W3b аст: интиқол received_quantity-ро ТАҒЙИР намедиҳад.
    po_line = PurchaseOrderLine.objects.get(pk=line["id"])
    assert po_line.received_quantity == Decimal("0")

    # PII: номи ронанда ба audit намеравад.
    for event in AuditEvent.objects.filter(company=company, action="supplier_delivery.created"):
        assert "Раҳимов" not in str(event.new_values)


def test_delivery_rejected_for_draft_order_and_foreign_line(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    client = auth_client(manager, company)

    issued, supplier, warehouse, material, unit = _issued_po(
        company, owner, client, auth_client(director, company)
    )
    draft = _create_po(client, supplier, warehouse, material, unit)

    # Фармоиши draft интиқол қабул намекунад.
    to_draft = client.post(
        DELIVERIES_URL,
        {"order": draft["id"], "delivery_reference": "TTN-1"},
        format="json",
    )
    assert to_draft.status_code == 422

    # Сатри фармоиши ДИГАР — 400.
    foreign_line = client.post(
        DELIVERIES_URL,
        {
            "order": issued["id"],
            "delivery_reference": "TTN-2",
            "lines": [{"order_line": draft["lines"][0]["id"], "quantity_delivered": "1"}],
        },
        format="json",
    )
    assert foreign_line.status_code == 400
    assert SupplierDelivery.objects.count() == 0


# =============================================================================
# Idempotency, tenant isolation, permission matrix
# =============================================================================
def test_po_submit_idempotent_replay(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    unit, material = _catalog(company)
    warehouse = _warehouse(company)
    supplier = _supplier(company, owner)
    client = auth_client(manager, company)

    created = _create_po(client, supplier, warehouse, material, unit)
    url = f"{ORDERS_URL}{created['id']}/submit/"
    body = {"expected_version": created["row_version"]}
    key = "po-submit-key-1"

    first = client.post(url, body, format="json", HTTP_IDEMPOTENCY_KEY=key)
    assert first.status_code == 200
    replay = client.post(url, body, format="json", HTTP_IDEMPOTENCY_KEY=key)
    assert replay.status_code == 200
    assert replay.data == first.data
    order = PurchaseOrder.objects.get(pk=created["id"])
    assert order.status == "submitted"
    assert order.row_version == first.data["row_version"]
    assert (
        AuditEvent.objects.filter(
            company=company, action="purchase_order.submitted", entity_id=created["id"]
        ).count()
        == 1
    )


def test_po_cross_tenant_isolation(make_company, make_user, auth_client):
    company_a, owner_a, _ = make_company(name="Alpha LLC", slug="po-iso-a")
    company_b, _, _ = make_company(name="Beta LLC", slug="po-iso-b")
    manager_a, outsider = make_user(), make_user()
    _member(company_a, manager_a)
    _member(company_b, outsider)
    unit, material = _catalog(company_a)
    warehouse = _warehouse(company_a)
    supplier = _supplier(company_a, owner_a)

    created = _create_po(auth_client(manager_a, company_a), supplier, warehouse, material, unit)
    client_b = auth_client(outsider, company_b)

    assert client_b.get(f"{ORDERS_URL}{created['id']}/").status_code == 404
    assert client_b.get(ORDERS_URL).data["count"] == 0
    hijack = _run(client_b, created["id"], "submit", created["row_version"])
    assert hijack.status_code == 404
    assert PurchaseOrder.objects.get(pk=created["id"]).status == "draft"


@pytest.mark.parametrize(
    ("role", "expected_status"),
    [
        ("accountant", 403),  # танҳо view
        ("engineer", 403),  # request ҳаст, manage нест
        ("procurement_manager", 201),
        ("director", 201),
    ],
)
def test_po_create_permission_matrix(make_company, make_user, auth_client, role, expected_status):
    company, owner, _ = make_company()
    user = make_user()
    _member(company, user, role=role)
    unit, material = _catalog(company)
    warehouse = _warehouse(company)
    supplier = _supplier(company, owner)
    client = auth_client(user, company)

    response = client.post(
        ORDERS_URL, _po_payload(supplier, warehouse, material, unit), format="json"
    )
    assert response.status_code == expected_status


def test_po_transition_stale_version_conflict(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    unit, material = _catalog(company)
    warehouse = _warehouse(company)
    supplier = _supplier(company, owner)
    client = auth_client(manager, company)

    created = _create_po(client, supplier, warehouse, material, unit)
    response = _run(client, created["id"], "submit", created["row_version"] + 5)
    assert response.status_code == 409
    assert response.data["error"]["code"] == "stale_version"


def test_delivery_schedule_crud(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    unit, material = _catalog(company)
    warehouse = _warehouse(company)
    supplier = _supplier(company, owner)
    client = auth_client(manager, company)

    created = _create_po(client, supplier, warehouse, material, unit)
    schedule = client.post(
        SCHEDULES_URL,
        {"order": created["id"], "expected_date": "2026-09-10", "note": "қисми аввал"},
        format="json",
    )
    assert schedule.status_code == 201
    listing = client.get(SCHEDULES_URL, {"order": created["id"]})
    assert listing.data["count"] == 1
