"""Phase 6.5 — талабот, дархости харид, RFQ ва нархномаҳо (Agent P).

Ҳамон қарордоди ``test_procurement_suppliers``: тестҳо ROOT_URLCONF-и
ВОҚЕИРО мезананд (бе ``pytest.mark.urls``) — вайрон шудани сабти router маҳз
ҳамин ҷо сурх мешавад.
"""

from __future__ import annotations

from decimal import Decimal

import pytest

from apps.audit.models import AuditEvent
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.procurement import services_suppliers
from apps.procurement.models_foundation import ApprovalDecision, ApprovalPolicy
from apps.procurement.models_orders import PurchaseOrder
from apps.procurement.models_requests import (
    PurchaseRequest,
    PurchaseRequestLine,
    RequestForQuotation,
    RFQLine,
    SupplierQuotation,
)
from apps.procurement.models_suppliers import Supplier
from apps.warehouse.models import Material, UnitOfMeasure, Warehouse

pytestmark = [pytest.mark.django_db]

REQUIREMENTS_URL = "/api/v1/procurement/material-requirements/"
REQUESTS_URL = "/api/v1/procurement/purchase-requests/"
REQUEST_LINES_URL = "/api/v1/procurement/purchase-request-lines/"
RFQS_URL = "/api/v1/procurement/rfqs/"
QUOTATIONS_URL = "/api/v1/procurement/supplier-quotations/"


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role="procurement_manager", *, status=Membership.Status.ACTIVE):
    membership = Membership.objects.create(company=company, user=user, status=status)
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _catalog(company, *, sku="CEM-001"):
    unit = UnitOfMeasure.objects.filter(company=company, code="kg").first()
    if unit is None:
        unit = UnitOfMeasure.objects.create(company=company, code="kg", name="Килограмм")
    material = Material.objects.create(
        company=company, sku=sku, name=f"Мавод {sku}", base_unit=unit
    )
    return unit, material


def _warehouse(company) -> Warehouse:
    return Warehouse.objects.create(company=company, code="WH-MAIN", name="Анбори марказӣ")


def _supplier(company, actor, **overrides) -> Supplier:
    data = {"legal_name": "Сомон Сохтмон ҶДММ", "tax_id": ""}
    data.update(overrides)
    return services_suppliers.create_supplier(company, actor=actor, **data)


def _pr_payload(material, unit, *, quantity="10", price="100"):
    return {
        "required_date": "2026-09-01",
        "priority": "high",
        "lines": [
            {
                "material": str(material.pk),
                "quantity": quantity,
                "unit": str(unit.pk),
                "estimated_price": price,
            }
        ],
    }


def _create_pr(client, material, unit, **overrides):
    payload = _pr_payload(material, unit)
    payload.update(overrides)
    response = client.post(REQUESTS_URL, payload, format="json")
    assert response.status_code == 201, response.data
    return response.data


def _submit(client, pr):
    url = f"{REQUESTS_URL}{pr['id']}/submit/"
    response = client.post(url, {"expected_version": pr["row_version"]}, format="json")
    assert response.status_code == 200, response.data
    return response.data


def _rfq_flow(company, manager_client, material, unit, owner, *, suppliers=None, pr_line=None):
    """RFQ-и тайёр то ҳолати issued бо як сатр (10 дона) ва даъватҳо."""
    suppliers = suppliers or [_supplier(company, owner)]
    line = {"material": str(material.pk), "quantity": "10", "unit": str(unit.pk)}
    if pr_line is not None:
        line["source_request_line"] = str(pr_line)
    rfq = manager_client.post(
        RFQS_URL,
        {"lines": [line], "suppliers": [str(s.pk) for s in suppliers]},
        format="json",
    )
    assert rfq.status_code == 201, rfq.data
    issued = manager_client.post(
        f"{RFQS_URL}{rfq.data['id']}/issue/",
        {"expected_version": rfq.data["row_version"]},
        format="json",
    )
    assert issued.status_code == 200, issued.data
    return issued.data, suppliers


def _quote(manager_client, rfq_data, supplier, *, price="100", quantity="10", **overrides):
    body = {
        "rfq": rfq_data["id"],
        "supplier": str(supplier.pk),
        "quotation_number": f"Q-{supplier.supplier_code}",
        "quote_date": "2026-08-05",
        "lines": [
            {
                "rfq_line": rfq_data["lines"][0]["id"],
                "unit_price": price,
                "quantity": quantity,
            }
        ],
    }
    body.update(overrides)
    response = manager_client.post(QUOTATIONS_URL, body, format="json")
    assert response.status_code == 201, response.data
    return response.data


def _record_response(manager_client, rfq_id, supplier, quotation_id):
    rfq = RequestForQuotation.objects.get(pk=rfq_id)
    response = manager_client.post(
        f"{RFQS_URL}{rfq_id}/record-response/",
        {
            "expected_version": rfq.row_version,
            "supplier": str(supplier.pk),
            "quotation": quotation_id,
        },
        format="json",
    )
    assert response.status_code == 200, response.data
    return response.data


# =============================================================================
# MaterialRequirement
# =============================================================================
def test_requirement_create_defaults_open_manual(make_company, make_user, auth_client):
    company, _, _ = make_company()
    manager = make_user()
    _member(company, manager)
    unit, material = _catalog(company)
    client = auth_client(manager, company)

    response = client.post(
        REQUIREMENTS_URL,
        {
            "material": str(material.pk),
            "quantity": "25.500",
            "unit": str(unit.pk),
            "required_date": "2026-09-15",
        },
        format="json",
    )
    assert response.status_code == 201
    assert response.data["status"] == "open"
    assert response.data["source"] == "manual"
    assert Decimal(response.data["quantity"]) == Decimal("25.500")


def test_requirement_quantity_must_be_positive(make_company, make_user, auth_client):
    company, _, _ = make_company()
    manager = make_user()
    _member(company, manager)
    unit, material = _catalog(company)
    client = auth_client(manager, company)

    response = client.post(
        REQUIREMENTS_URL,
        {
            "material": str(material.pk),
            "quantity": "0",
            "unit": str(unit.pk),
            "required_date": "2026-09-15",
        },
        format="json",
    )
    assert response.status_code == 400


def test_requirement_create_forbidden_for_viewer(make_company, make_user, auth_client):
    company, _, _ = make_company()
    viewer = make_user()
    _member(company, viewer, role="accountant")  # танҳо procurement.view
    unit, material = _catalog(company)
    client = auth_client(viewer, company)

    response = client.post(
        REQUIREMENTS_URL,
        {
            "material": str(material.pk),
            "quantity": "1",
            "unit": str(unit.pk),
            "required_date": "2026-09-15",
        },
        format="json",
    )
    assert response.status_code == 403
    assert response.data["error"]["code"] == "permission_denied"


# =============================================================================
# PurchaseRequest: create ва ҷамъи server
# =============================================================================
def test_pr_create_allocates_number_and_computes_total(make_company, make_user, auth_client):
    company, _, _ = make_company()
    manager = make_user()
    _member(company, manager)
    unit, material = _catalog(company)
    client = auth_client(manager, company)

    created = _create_pr(client, material, unit)
    assert created["number"] == "PR-2026-000001"
    assert created["status"] == "draft"
    # 10 × 100 = 1000.00 — ҷамъ ТАНҲО server ҳисоб мекунад.
    assert Decimal(created["total_estimated"]) == Decimal("1000.00")
    assert len(created["lines"]) == 1
    assert Decimal(created["lines"][0]["sourced_quantity"]) == Decimal("0.000")

    second = _create_pr(client, material, unit)
    assert second["number"] == "PR-2026-000002"


def test_pr_number_is_tenant_isolated(make_company, make_user, auth_client):
    company_a, _, _ = make_company(name="Alpha LLC", slug="pr-alpha")
    company_b, _, _ = make_company(name="Beta LLC", slug="pr-beta")
    manager_a, manager_b = make_user(), make_user()
    _member(company_a, manager_a)
    _member(company_b, manager_b)
    unit_a, material_a = _catalog(company_a)
    unit_b, material_b = _catalog(company_b)

    created_a = _create_pr(auth_client(manager_a, company_a), material_a, unit_a)
    created_b = _create_pr(auth_client(manager_b, company_b), material_b, unit_b)
    assert created_a["number"] == "PR-2026-000001"
    # Ширкати дигар ҳисобкунаки ҶУДО дорад.
    assert created_b["number"] == "PR-2026-000001"


def test_pr_client_cannot_set_total_estimated(make_company, make_user, auth_client):
    company, _, _ = make_company()
    manager = make_user()
    _member(company, manager)
    unit, material = _catalog(company)
    client = auth_client(manager, company)

    payload = _pr_payload(material, unit)
    payload["total_estimated"] = "9.99"  # бегона — сервер эътибор намедиҳад
    response = client.post(REQUESTS_URL, payload, format="json")
    assert response.status_code == 201
    assert Decimal(response.data["total_estimated"]) == Decimal("1000.00")


# =============================================================================
# PR lifecycle
# =============================================================================
def test_pr_submit_without_lines_rejected(make_company, make_user, auth_client):
    company, _, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)

    created = client.post(
        REQUESTS_URL, {"required_date": "2026-09-01", "lines": []}, format="json"
    ).data
    response = client.post(
        f"{REQUESTS_URL}{created['id']}/submit/",
        {"expected_version": created["row_version"]},
        format="json",
    )
    assert response.status_code == 422
    assert response.data["error"]["code"] == "purchase_request_transition_invalid"


def test_pr_submit_without_policy_then_direct_approve(make_company, make_user, auth_client):
    company, _, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    unit, material = _catalog(company)
    manager_client = auth_client(manager, company)

    created = _create_pr(manager_client, material, unit)
    submitted = _submit(manager_client, created)
    # Бе policy: submitted (на in_review).
    assert submitted["status"] == "submitted"

    approved = auth_client(director, company).post(
        f"{REQUESTS_URL}{created['id']}/approve/",
        {"expected_version": submitted["row_version"]},
        format="json",
    )
    assert approved.status_code == 200
    assert approved.data["status"] == "approved"
    # Бе policy қарори занҷир сабт намешавад.
    assert not ApprovalDecision.objects.filter(company=company, document_type="PR").exists()


def test_pr_submit_with_policy_goes_in_review_and_records_decision(
    make_company, make_user, auth_client
):
    company, _, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    ApprovalPolicy.objects.create(company=company, document_type="PR", min_amount=Decimal("0.00"))
    unit, material = _catalog(company)
    manager_client = auth_client(manager, company)

    created = _create_pr(manager_client, material, unit)
    submitted = _submit(manager_client, created)
    assert submitted["status"] == "in_review"

    approved = auth_client(director, company).post(
        f"{REQUESTS_URL}{created['id']}/approve/",
        {"expected_version": submitted["row_version"], "reason": "Буҷет ҳаст"},
        format="json",
    )
    assert approved.status_code == 200
    decision = ApprovalDecision.objects.get(
        company=company, document_type="PR", document_id=created["id"]
    )
    assert decision.decision == "approved"
    assert decision.approver == director


def test_pr_amount_based_policy_only_matches_large_totals(make_company, make_user, auth_client):
    """Policy аз 5000: дархости хурд рост ба submitted, калон ба in_review."""
    company, _, _ = make_company()
    manager = make_user()
    _member(company, manager)
    ApprovalPolicy.objects.create(
        company=company, document_type="PR", min_amount=Decimal("5000.00")
    )
    unit, material = _catalog(company)
    client = auth_client(manager, company)

    small = _create_pr(client, material, unit)  # 1000.00 < 5000
    assert _submit(client, small)["status"] == "submitted"

    payload = _pr_payload(material, unit, quantity="100")  # 10000.00 >= 5000
    big = client.post(REQUESTS_URL, payload, format="json").data
    assert _submit(client, big)["status"] == "in_review"


def test_pr_self_approval_forbidden_with_policy(make_company, make_user, auth_client):
    company, _, _ = make_company()
    creator = make_user()
    _member(company, creator, role="director")  # approve дорад, вале муаллиф аст
    ApprovalPolicy.objects.create(company=company, document_type="PR", min_amount=Decimal("0.00"))
    unit, material = _catalog(company)
    client = auth_client(creator, company)

    created = _create_pr(client, material, unit)
    submitted = _submit(client, created)
    response = client.post(
        f"{REQUESTS_URL}{created['id']}/approve/",
        {"expected_version": submitted["row_version"]},
        format="json",
    )
    assert response.status_code == 422
    assert response.data["error"]["code"] == "business_rule_violation"
    assert PurchaseRequest.objects.get(pk=created["id"]).status == "in_review"


def test_pr_approve_requires_approve_permission(make_company, make_user, auth_client):
    company, _, _ = make_company()
    manager = make_user()
    _member(company, manager)  # manage ҳаст, approve нест
    unit, material = _catalog(company)
    client = auth_client(manager, company)

    created = _create_pr(client, material, unit)
    submitted = _submit(client, created)
    response = client.post(
        f"{REQUESTS_URL}{created['id']}/approve/",
        {"expected_version": submitted["row_version"]},
        format="json",
    )
    assert response.status_code == 403
    assert response.data["error"]["code"] == "permission_denied"


def test_pr_reject_requires_reason(make_company, make_user, auth_client):
    company, _, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    unit, material = _catalog(company)
    manager_client = auth_client(manager, company)
    director_client = auth_client(director, company)

    created = _create_pr(manager_client, material, unit)
    submitted = _submit(manager_client, created)
    url = f"{REQUESTS_URL}{created['id']}/reject/"

    no_reason = director_client.post(
        url, {"expected_version": submitted["row_version"]}, format="json"
    )
    assert no_reason.status_code == 400

    rejected = director_client.post(
        url,
        {"expected_version": submitted["row_version"], "reason": "Буҷет нест"},
        format="json",
    )
    assert rejected.status_code == 200
    assert rejected.data["status"] == "rejected"


def test_pr_cancel_requires_reason_and_stores_it(make_company, make_user, auth_client):
    company, _, _ = make_company()
    manager = make_user()
    _member(company, manager)
    unit, material = _catalog(company)
    client = auth_client(manager, company)

    created = _create_pr(client, material, unit)
    url = f"{REQUESTS_URL}{created['id']}/cancel/"
    no_reason = client.post(url, {"expected_version": created["row_version"]}, format="json")
    assert no_reason.status_code == 400

    cancelled = client.post(
        url,
        {"expected_version": created["row_version"], "reason": "Лоиҳа бекор шуд"},
        format="json",
    )
    assert cancelled.status_code == 200
    assert cancelled.data["status"] == "cancelled"
    assert cancelled.data["cancel_reason"] == "Лоиҳа бекор шуд"


def test_pr_invalid_transition_rejected(make_company, make_user, auth_client):
    company, _, _ = make_company()
    director = make_user()
    _member(company, director, role="director")
    unit, material = _catalog(company)
    client = auth_client(director, company)

    created = _create_pr(client, material, unit)
    # draft -> approved: бе пешниҳод тасдиқ нест.
    response = client.post(
        f"{REQUESTS_URL}{created['id']}/approve/",
        {"expected_version": created["row_version"]},
        format="json",
    )
    assert response.status_code == 422
    assert response.data["error"]["code"] == "purchase_request_transition_invalid"
    assert response.data["error"]["details"]["from"] == "draft"


# =============================================================================
# Таҳрири сатр пас аз approve -> draft (approval invalidated)
# =============================================================================
def test_pr_line_edit_after_approve_returns_to_draft(make_company, make_user, auth_client):
    company, _, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    unit, material = _catalog(company)
    manager_client = auth_client(manager, company)

    created = _create_pr(manager_client, material, unit)
    submitted = _submit(manager_client, created)
    approved = (
        auth_client(director, company)
        .post(
            f"{REQUESTS_URL}{created['id']}/approve/",
            {"expected_version": submitted["row_version"]},
            format="json",
        )
        .data
    )
    assert approved["status"] == "approved"

    line = approved["lines"][0]
    edited = manager_client.patch(
        f"{REQUEST_LINES_URL}{line['id']}/",
        {"expected_version": line["row_version"], "quantity": "20"},
        format="json",
    )
    assert edited.status_code == 200

    request_doc = PurchaseRequest.objects.get(pk=created["id"])
    assert request_doc.status == PurchaseRequest.Status.DRAFT
    # Ҷамъ аз нав ҳисоб шуд: 20 × 100 = 2000.00.
    assert request_doc.total_estimated == Decimal("2000.00")
    # Бекоркунии тасдиқ ошкоро дар audit сабт мешавад.
    assert AuditEvent.objects.filter(
        company=company,
        action="purchase_request.approval_invalidated",
        entity_id=created["id"],
    ).exists()


def test_pr_line_edit_blocked_after_cancel(make_company, make_user, auth_client):
    company, _, _ = make_company()
    manager = make_user()
    _member(company, manager)
    unit, material = _catalog(company)
    client = auth_client(manager, company)

    created = _create_pr(client, material, unit)
    client.post(
        f"{REQUESTS_URL}{created['id']}/cancel/",
        {"expected_version": created["row_version"], "reason": "дигар лозим нест"},
        format="json",
    )
    line = created["lines"][0]
    response = client.patch(
        f"{REQUEST_LINES_URL}{line['id']}/",
        {"expected_version": line["row_version"], "quantity": "20"},
        format="json",
    )
    assert response.status_code == 422
    assert response.data["error"]["code"] == "purchase_request_transition_invalid"


# =============================================================================
# RFQ: create, блокшуда, issue, record-response
# =============================================================================
def test_rfq_blocked_supplier_rejected_422(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    unit, material = _catalog(company)
    blocked = _supplier(company, owner)
    blocked.status = Supplier.Status.BLOCKED
    blocked.save(update_fields=["status", "updated_at"])
    client = auth_client(manager, company)

    response = client.post(
        RFQS_URL,
        {
            "lines": [{"material": str(material.pk), "quantity": "10", "unit": str(unit.pk)}],
            "suppliers": [str(blocked.pk)],
        },
        format="json",
    )
    assert response.status_code == 422
    assert response.data["error"]["code"] == "supplier_blocked"
    assert RequestForQuotation.objects.count() == 0


def test_rfq_issue_and_invalid_reissue(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    unit, material = _catalog(company)
    client = auth_client(manager, company)

    rfq_data, _suppliers = _rfq_flow(company, client, material, unit, owner)
    assert rfq_data["number"] == "RFQ-2026-000001"
    assert rfq_data["status"] == "issued"
    assert rfq_data["issue_date"] is not None

    again = client.post(
        f"{RFQS_URL}{rfq_data['id']}/issue/",
        {"expected_version": rfq_data["row_version"]},
        format="json",
    )
    assert again.status_code == 422
    assert again.data["error"]["code"] == "rfq_transition_invalid"


def test_rfq_record_responses_until_received(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    unit, material = _catalog(company)
    client = auth_client(manager, company)
    s1 = _supplier(company, owner)
    s2 = _supplier(company, owner, legal_name="Дуюм ҶДММ")

    rfq_data, _ = _rfq_flow(company, client, material, unit, owner, suppliers=[s1, s2])
    q1 = _quote(client, rfq_data, s1, price="100")
    # Нархнома то record-response draft аст ва ҷамъаш server-ҳисоб.
    assert q1["status"] == "draft"
    assert Decimal(q1["total"]) == Decimal("1000.00")

    first = _record_response(client, rfq_data["id"], s1, q1["id"])
    assert first["status"] == "responses_pending"

    q2 = _quote(client, rfq_data, s2, price="90", tax_percent="10")
    second = _record_response(client, rfq_data["id"], s2, q2["id"])
    assert second["status"] == "responses_received"
    # 10×90 = 900 + 10% андоз = 990.00.
    assert Decimal(SupplierQuotation.objects.get(pk=q2["id"]).total) == Decimal("990.00")
    assert SupplierQuotation.objects.get(pk=q1["id"]).status == "submitted"


def test_quotation_line_must_belong_to_rfq(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    unit, material = _catalog(company)
    client = auth_client(manager, company)
    s1 = _supplier(company, owner)

    rfq_a, _ = _rfq_flow(company, client, material, unit, owner, suppliers=[s1])
    rfq_b, _ = _rfq_flow(company, client, material, unit, owner, suppliers=[s1])

    response = client.post(
        QUOTATIONS_URL,
        {
            "rfq": rfq_a["id"],
            "supplier": str(s1.pk),
            "quotation_number": "Q-X",
            "quote_date": "2026-08-05",
            "lines": [
                {
                    "rfq_line": rfq_b["lines"][0]["id"],  # сатри RFQ-и дигар
                    "unit_price": "100",
                    "quantity": "10",
                }
            ],
        },
        format="json",
    )
    assert response.status_code == 400


# =============================================================================
# Award
# =============================================================================
def _awardable_rfq(company, client, material, unit, owner, *, pr_line=None):
    s1 = _supplier(company, owner)
    s2 = _supplier(company, owner, legal_name="Дуюм ҶДММ")
    rfq_data, _ = _rfq_flow(
        company, client, material, unit, owner, suppliers=[s1, s2], pr_line=pr_line
    )
    q1 = _quote(client, rfq_data, s1, price="100")
    q2 = _quote(client, rfq_data, s2, price="90", delivery_days=5)
    _record_response(client, rfq_data["id"], s1, q1["id"])
    _record_response(client, rfq_data["id"], s2, q2["id"])
    return rfq_data, (s1, q1), (s2, q2)


def test_award_creates_draft_po_and_updates_sourcing(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    unit, material = _catalog(company)
    warehouse = _warehouse(company)
    manager_client = auth_client(manager, company)

    # PR-и approved, ки сатри RFQ ба сатри он ишора мекунад.
    created = _create_pr(manager_client, material, unit)
    submitted = _submit(manager_client, created)
    auth_client(director, company).post(
        f"{REQUESTS_URL}{created['id']}/approve/",
        {"expected_version": submitted["row_version"]},
        format="json",
    )
    pr_line_id = created["lines"][0]["id"]

    rfq_data, (_s1, _q1), (s2, q2) = _awardable_rfq(
        company, manager_client, material, unit, owner, pr_line=pr_line_id
    )
    rfq_row = RequestForQuotation.objects.get(pk=rfq_data["id"])
    awarded = manager_client.post(
        f"{RFQS_URL}{rfq_data['id']}/award/",
        {
            "expected_version": rfq_row.row_version,
            "warehouse": str(warehouse.pk),
            "selections": [{"quotation_line": q2["lines"][0]["id"], "quantity": "10"}],
        },
        format="json",
    )
    assert awarded.status_code == 200, awarded.data
    assert awarded.data["rfq"]["status"] == "awarded"
    assert len(awarded.data["orders"]) == 1

    order = PurchaseOrder.objects.get(pk=awarded.data["orders"][0]["id"])
    assert order.status == PurchaseOrder.Status.DRAFT
    assert order.supplier_id == s2.pk
    assert order.number.startswith("PO-2026-")
    assert order.total_amount == Decimal("900.00")  # 10 × 90 — server-ҳисоб
    assert order.lines.get().source_quotation_line_id is not None

    # Нархномаи ғолиб selected, боқимонда rejected.
    assert SupplierQuotation.objects.get(pk=q2["id"]).status == "selected"
    assert (
        SupplierQuotation.objects.exclude(pk=q2["id"]).filter(rfq_id=rfq_data["id"]).get().status
        == "rejected"
    )

    # Sourcing-и PR: сатр пурра пӯшида шуд -> fully_sourced.
    line = PurchaseRequestLine.objects.get(pk=pr_line_id)
    assert line.sourced_quantity == Decimal("10.000")
    assert PurchaseRequest.objects.get(pk=created["id"]).status == "fully_sourced"


def test_award_over_award_rejected(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    unit, material = _catalog(company)
    warehouse = _warehouse(company)
    client = auth_client(manager, company)

    rfq_data, (_s1, q1), _ = _awardable_rfq(company, client, material, unit, owner)
    rfq_row = RequestForQuotation.objects.get(pk=rfq_data["id"])
    response = client.post(
        f"{RFQS_URL}{rfq_data['id']}/award/",
        {
            "expected_version": rfq_row.row_version,
            "warehouse": str(warehouse.pk),
            # 15 > 10 — over-award; сатри RFQ ҳамагӣ 10 дорад.
            "selections": [{"quotation_line": q1["lines"][0]["id"], "quantity": "15"}],
        },
        format="json",
    )
    assert response.status_code == 422
    assert response.data["error"]["code"] == "quotation_award_invalid"
    # Ҳеҷ чиз тағйир наёфт: RFQ дар ҷояш, PO нест, awarded_quantity 0.
    rfq_row.refresh_from_db()
    assert rfq_row.status == RequestForQuotation.Status.RESPONSES_RECEIVED
    assert PurchaseOrder.objects.count() == 0
    assert RFQLine.objects.get(pk=rfq_data["lines"][0]["id"]).awarded_quantity == Decimal("0")


def test_award_split_between_suppliers_within_quantity(make_company, make_user, auth_client):
    """Тақсими award: 6 + 4 = 10 — ду PO, ҳар кадом ба таъминкунандаи худ."""
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    unit, material = _catalog(company)
    warehouse = _warehouse(company)
    client = auth_client(manager, company)

    rfq_data, (_s1, q1), (_s2, q2) = _awardable_rfq(company, client, material, unit, owner)
    rfq_row = RequestForQuotation.objects.get(pk=rfq_data["id"])
    response = client.post(
        f"{RFQS_URL}{rfq_data['id']}/award/",
        {
            "expected_version": rfq_row.row_version,
            "warehouse": str(warehouse.pk),
            "selections": [
                {"quotation_line": q1["lines"][0]["id"], "quantity": "6"},
                {"quotation_line": q2["lines"][0]["id"], "quantity": "4"},
            ],
        },
        format="json",
    )
    assert response.status_code == 200, response.data
    assert len(response.data["orders"]) == 2
    assert RFQLine.objects.get(pk=rfq_data["lines"][0]["id"]).awarded_quantity == Decimal("10.000")


def test_award_from_wrong_status_rejected(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    unit, material = _catalog(company)
    warehouse = _warehouse(company)
    client = auth_client(manager, company)

    rfq_data, _ = _rfq_flow(company, client, material, unit, owner)  # issued, бе ҷавоб
    rfq_row = RequestForQuotation.objects.get(pk=rfq_data["id"])
    response = client.post(
        f"{RFQS_URL}{rfq_data['id']}/award/",
        {
            "expected_version": rfq_row.row_version,
            "warehouse": str(warehouse.pk),
            "selections": [{"quotation_line": str(rfq_data["lines"][0]["id"])}],
        },
        format="json",
    )
    assert response.status_code == 422
    assert response.data["error"]["code"] == "rfq_transition_invalid"


# =============================================================================
# Comparison — маълумот, на auto-award
# =============================================================================
def test_comparison_transparent_scores_no_state_change(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    unit, material = _catalog(company)
    client = auth_client(manager, company)

    rfq_data, (s1, _q1), (s2, _q2) = _awardable_rfq(company, client, material, unit, owner)
    s1.rating = Decimal("4.50")
    s1.save(update_fields=["rating", "updated_at"])

    response = client.get(f"{RFQS_URL}{rfq_data['id']}/comparison/")
    assert response.status_code == 200
    body = response.data
    # Формула ва вазнҳо ШАФФОФ дар ҷавобанд.
    assert body["formula"].startswith("score =")
    assert body["weights"] == {"price": "0.5", "delivery": "0.3", "rating": "0.2"}
    assert body["auto_award"] is False
    assert len(body["rows"]) == 2
    # s2 арзонтар аст (90 < 100) ва мӯҳлат дорад — score-и аввал бояд аз они ӯ бошад.
    assert body["rows"][0]["supplier_id"] == str(s2.pk)
    scores = body["rows"][0]["scores"]
    assert set(scores) == {"price", "delivery", "rating"}
    # ГЕТ ҳолатро тағйир намедиҳад — auto-award вуҷуд надорад.
    rfq_row = RequestForQuotation.objects.get(pk=rfq_data["id"])
    assert rfq_row.status == RequestForQuotation.Status.RESPONSES_RECEIVED
    assert PurchaseOrder.objects.count() == 0


# =============================================================================
# Idempotency ва tenant isolation
# =============================================================================
def test_pr_submit_idempotent_replay(make_company, make_user, auth_client):
    company, _, _ = make_company()
    manager = make_user()
    _member(company, manager)
    unit, material = _catalog(company)
    client = auth_client(manager, company)

    created = _create_pr(client, material, unit)
    url = f"{REQUESTS_URL}{created['id']}/submit/"
    body = {"expected_version": created["row_version"]}
    key = "pr-submit-key-1"

    first = client.post(url, body, format="json", HTTP_IDEMPOTENCY_KEY=key)
    assert first.status_code == 200
    replay = client.post(url, body, format="json", HTTP_IDEMPOTENCY_KEY=key)
    assert replay.status_code == 200
    assert replay.data == first.data
    assert (
        AuditEvent.objects.filter(
            company=company, action="purchase_request.submitted", entity_id=created["id"]
        ).count()
        == 1
    )

    conflict = client.post(url, {"expected_version": 99}, format="json", HTTP_IDEMPOTENCY_KEY=key)
    assert conflict.status_code == 409
    assert conflict.data["error"]["code"] == "idempotency_key_conflict"


def test_pr_cross_tenant_isolation(make_company, make_user, auth_client):
    company_a, _, _ = make_company(name="Alpha LLC", slug="pr-iso-a")
    company_b, _, _ = make_company(name="Beta LLC", slug="pr-iso-b")
    manager_a, outsider = make_user(), make_user()
    _member(company_a, manager_a)
    _member(company_b, outsider)
    unit_a, material_a = _catalog(company_a)

    created = _create_pr(auth_client(manager_a, company_a), material_a, unit_a)
    client_b = auth_client(outsider, company_b)

    assert client_b.get(f"{REQUESTS_URL}{created['id']}/").status_code == 404
    assert client_b.get(REQUESTS_URL).data["count"] == 0
    hijack = client_b.post(
        f"{REQUESTS_URL}{created['id']}/cancel/",
        {"expected_version": 1, "reason": "кӯшиши бегона"},
        format="json",
    )
    assert hijack.status_code == 404
    assert PurchaseRequest.objects.get(pk=created["id"]).status == "draft"


def test_rfq_create_forbidden_for_requester_role(make_company, make_user, auth_client):
    """Engineer дархост карда метавонад, вале RFQ бурдан кори manage аст."""
    company, owner, _ = make_company()
    engineer = make_user()
    _member(company, engineer, role="engineer")
    unit, material = _catalog(company)
    supplier = _supplier(company, owner)
    client = auth_client(engineer, company)

    pr = client.post(REQUESTS_URL, _pr_payload(material, unit), format="json")
    assert pr.status_code == 201  # procurement.request дорад

    rfq = client.post(
        RFQS_URL,
        {
            "lines": [{"material": str(material.pk), "quantity": "5", "unit": str(unit.pk)}],
            "suppliers": [str(supplier.pk)],
        },
        format="json",
    )
    assert rfq.status_code == 403
    assert rfq.data["error"]["code"] == "permission_denied"


def test_rfq_cannot_be_created_empty(make_company, make_user, auth_client):
    """RFQ-и бе сатр ва бе таъминкунанда сохта НАШАВАД.

    【КАМБУДИИ ВОҚЕИИ ЗИНДА, КИ ИН ТЕСТ МЕБАНДАД】
    `POST /api/v1/procurement/rfqs/ {}` HTTP 201 медод. Натиҷа объекти МУРДА
    буд: `RFQViewSet.http_method_names` `patch` надорад ва ҳеҷ сарҳади «сатр
    илова кун» вуҷуд надорад, пас сохтан ЯГОНА лаҳзаи додани сатр аст. Чунин
    RFQ ҳеҷ гоҳ issue намешуд (`lines_and_suppliers_required`) ва роҳи пур
    кардан надошт — танҳо ҳазф ва аз нав сохтан.

    Ҳамон намунаи «объекти сохташаванда, вале истифоданашаванда», ки дар
    санҷиши сифат низ ёфт шуд.
    """
    company, _owner, _ = make_company(name="RFQ холӣ", slug="rfq-empty")
    manager = make_user()
    _member(company, manager, role="procurement_manager")
    client = auth_client(manager, company)

    response = client.post(RFQS_URL, {}, format="json")

    assert response.status_code == 400, response.data
    fields = {item["field"] for item in response.json()["error"]["details"]}
    assert {"lines", "suppliers"} <= fields, response.data
    assert RequestForQuotation.objects.count() == 0
