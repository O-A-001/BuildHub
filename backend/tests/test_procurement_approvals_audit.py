"""Regression-тестҳои аудити мухолифатӣ — Cluster B: approvals + money.

Ҳар тест маҳз сенарияи repro-и як бозёфти тасдиқшударо месанҷад:

1. CRITICAL — занҷири ApprovalStep иҷро мешавад: имзои ғайри-қадам 422,
   имзои мобайнӣ ҳолатро намебандад, танҳо имзои ҳамаи қадамҳо approve мекунад.
2. HIGH — сатри REJECTED ҳамчун «имзои тасдиқ» дубора истифода намешавад;
   даври нави submit қарорҳои кӯҳнаро soft-delete мекунад.
3. HIGH — худ-тасдиқ ҳатто ЗЕРИ ҳадди сиёсат манъ аст (PR ва PO).
4. CRITICAL — amendment-и болобарандаи маблағ, ки зери сиёсати PO меафтад,
   бе ``procurement.approve`` намегузарад ва бо он ҳамчун қарор сабт мешавад.
5. HIGH — payload-и amendment валидатсия мешавад (id ҳатмӣ, Decimal-и дуруст,
   ҳудуд ва аниқӣ) — на 500 ва на rounding-и хомӯш.
6. MEDIUM — award аз миқдори воқеан пешниҳодшудаи нархнома зиёд намешавад.
"""

from __future__ import annotations

from decimal import Decimal

import pytest

from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.procurement import services_suppliers
from apps.procurement.models_foundation import (
    ApprovalDecision,
    ApprovalPolicy,
    ApprovalStep,
)
from apps.procurement.models_orders import PurchaseOrder, PurchaseOrderAmendment
from apps.procurement.models_requests import PurchaseRequest, RequestForQuotation
from apps.warehouse.models import Material, UnitOfMeasure, Warehouse

pytestmark = [pytest.mark.django_db]

REQUESTS_URL = "/api/v1/procurement/purchase-requests/"
REQUEST_LINES_URL = "/api/v1/procurement/purchase-request-lines/"
ORDERS_URL = "/api/v1/procurement/purchase-orders/"
RFQS_URL = "/api/v1/procurement/rfqs/"
QUOTATIONS_URL = "/api/v1/procurement/supplier-quotations/"


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role="procurement_manager"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _catalog(company, *, sku="AUD-001"):
    unit = UnitOfMeasure.objects.filter(company=company, code="kg").first()
    if unit is None:
        unit = UnitOfMeasure.objects.create(company=company, code="kg", name="Килограмм")
    material = Material.objects.create(
        company=company, sku=sku, name=f"Мавод {sku}", base_unit=unit
    )
    return unit, material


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


def _act(client, base_url, doc_id, action, version, **body):
    payload = {"expected_version": version, **body}
    return client.post(f"{base_url}{doc_id}/{action}/", payload, format="json")


def _po_payload(supplier, warehouse, material, unit, **overrides):
    payload = {
        "supplier": str(supplier.pk),
        "warehouse": str(warehouse.pk),
        "tax_percent": "0.00",
        "lines": [
            {
                "material": str(material.pk),
                "quantity": "1",
                "unit": str(unit.pk),
                "unit_price": "100.0000",
                "discount_percent": "0.00",
            }
        ],
    }
    payload.update(overrides)
    return payload


def _issued_po(company, owner, manager_client, approver_client, *, total_line=None):
    """PO то ҳолати issued; total = 1 × 100.00 (пешфарз)."""
    unit, material = _catalog(company)
    warehouse = Warehouse.objects.create(company=company, code="WH-A", name="Анбор")
    supplier = services_suppliers.create_supplier(
        company, actor=owner, legal_name="ЛЛК Тест", tax_id=""
    )
    payload = _po_payload(supplier, warehouse, material, unit)
    if total_line:
        payload["lines"][0].update(total_line)
    created = manager_client.post(ORDERS_URL, payload, format="json")
    assert created.status_code == 201, created.data
    created = created.data
    submitted = _act(manager_client, ORDERS_URL, created["id"], "submit", created["row_version"])
    assert submitted.status_code == 200, submitted.data
    approved = _act(
        approver_client, ORDERS_URL, created["id"], "approve", submitted.data["row_version"]
    )
    assert approved.status_code == 200, approved.data
    issued = _act(manager_client, ORDERS_URL, created["id"], "issue", approved.data["row_version"])
    assert issued.status_code == 200, issued.data
    return issued.data


# =============================================================================
# 1. CRITICAL: занҷири ApprovalStep иҷро мешавад
# =============================================================================
def test_pr_chain_requires_each_step_in_order(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager, dir_a, dir_b, outsider = make_user(), make_user(), make_user(), make_user()
    _member(company, manager)
    _member(company, dir_a, role="director")
    _member(company, dir_b, role="director")
    _member(company, outsider, role="director")
    unit, material = _catalog(company)

    policy = ApprovalPolicy.objects.create(
        company=company, document_type="PR", min_amount=Decimal("0.00")
    )
    ApprovalStep.objects.create(company=company, policy=policy, sequence=1, approver_user=dir_a)
    ApprovalStep.objects.create(company=company, policy=policy, sequence=2, approver_user=dir_b)

    mc = auth_client(manager, company)
    pr = _create_pr(mc, material, unit)
    sub = _act(mc, REQUESTS_URL, pr["id"], "submit", pr["row_version"])
    assert sub.status_code == 200 and sub.data["status"] == "in_review"

    # Узви ширкат, вале НА тасдиқкунандаи қадам — 422, ҳолат дигар намешавад.
    hijack = _act(
        auth_client(outsider, company), REQUESTS_URL, pr["id"], "approve", sub.data["row_version"]
    )
    assert hijack.status_code == 422, hijack.data
    assert hijack.data["error"]["details"]["reason"] == "approval_step_mismatch"
    assert PurchaseRequest.objects.get(pk=pr["id"]).status == "in_review"

    # Қадами 2 пеш аз қадами 1 имзо карда наметавонад.
    early = _act(
        auth_client(dir_b, company), REQUESTS_URL, pr["id"], "approve", sub.data["row_version"]
    )
    assert early.status_code == 422
    assert early.data["error"]["details"]["reason"] == "approval_step_mismatch"

    # Имзои қадами 1 — ҳуҷҷат ҲАНӮЗ in_review (занҷир нопурра).
    first = _act(
        auth_client(dir_a, company), REQUESTS_URL, pr["id"], "approve", sub.data["row_version"]
    )
    assert first.status_code == 200, first.data
    assert first.data["status"] == "in_review"
    assert PurchaseRequest.objects.get(pk=pr["id"]).status == "in_review"

    # Имзои қадами 2 — акнун approved; ду қарор, ҳарду бо қадами худ.
    second = _act(
        auth_client(dir_b, company), REQUESTS_URL, pr["id"], "approve", sub.data["row_version"]
    )
    assert second.status_code == 200, second.data
    assert second.data["status"] == "approved"
    decisions = ApprovalDecision.objects.filter(company=company, document_id=pr["id"])
    assert decisions.count() == 2
    assert all(d.step_id is not None for d in decisions)
    assert {d.approver_id for d in decisions} == {dir_a.pk, dir_b.pk}


def test_pr_chain_role_step_and_parallel_group(make_company, make_user, auth_client):
    """Қадами нақшӣ (director) + қадами parallel: тартиб дар дохили гурӯҳ озод."""
    company, owner, _ = make_company()
    manager, dir_a, dir_b = make_user(), make_user(), make_user()
    _member(company, manager)
    _member(company, dir_a, role="director")
    _member(company, dir_b, role="director")
    unit, material = _catalog(company)

    policy = ApprovalPolicy.objects.create(
        company=company, document_type="PR", min_amount=Decimal("0.00")
    )
    ApprovalStep.objects.create(
        company=company, policy=policy, sequence=1, approver_role="director"
    )
    ApprovalStep.objects.create(
        company=company,
        policy=policy,
        sequence=2,
        approver_user=dir_b,
        is_parallel=True,
    )

    mc = auth_client(manager, company)
    pr = _create_pr(mc, material, unit)
    sub = _act(mc, REQUESTS_URL, pr["id"], "submit", pr["row_version"])

    # dir_b аввал қадами 2-и параллелиро имзо мекунад — иҷозат.
    first = _act(
        auth_client(dir_b, company), REQUESTS_URL, pr["id"], "approve", sub.data["row_version"]
    )
    assert first.status_code == 200 and first.data["status"] == "in_review"
    # dir_a қадами нақшии 1-ро мебандад — занҷир пурра.
    second = _act(
        auth_client(dir_a, company), REQUESTS_URL, pr["id"], "approve", sub.data["row_version"]
    )
    assert second.status_code == 200 and second.data["status"] == "approved"


# =============================================================================
# 2. HIGH: rejected ҳеҷ гоҳ «имзои тасдиқ» намешавад; даври нав — қарорҳои нав
# =============================================================================
def test_pr_rejected_decision_not_reused_after_resubmit(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    unit, material = _catalog(company)
    ApprovalPolicy.objects.create(company=company, document_type="PR", min_amount=Decimal("0.00"))

    mc, dc = auth_client(manager, company), auth_client(director, company)
    pr = _create_pr(mc, material, unit)
    sub = _act(mc, REQUESTS_URL, pr["id"], "submit", pr["row_version"])
    rej = _act(dc, REQUESTS_URL, pr["id"], "reject", sub.data["row_version"], reason="нарх баланд")
    assert rej.status_code == 200 and rej.data["status"] == "rejected"

    # Таҳрири сатр -> draft; submit-и нав ДАВРИ НАВ мекушояд.
    line = rej.data["lines"][0]
    edited = mc.patch(
        f"{REQUEST_LINES_URL}{line['id']}/",
        {"expected_version": line["row_version"], "quantity": "5"},
        format="json",
    )
    assert edited.status_code == 200, edited.data
    cur = mc.get(f"{REQUESTS_URL}{pr['id']}/").data
    assert cur["status"] == "draft"
    sub2 = _act(mc, REQUESTS_URL, pr["id"], "submit", cur["row_version"])
    assert sub2.status_code == 200

    # Ҳамон директор тасдиқ мекунад: сатри НАВИ approved, на дубораистифодаи
    # сатри rejected-и даври пешина.
    appr = _act(
        dc, REQUESTS_URL, pr["id"], "approve", sub2.data["row_version"], reason="мувофиқ шуд"
    )
    assert appr.status_code == 200, appr.data
    assert appr.data["status"] == "approved"
    alive = ApprovalDecision.objects.filter(company=company, document_id=pr["id"])
    assert [d.decision for d in alive] == ["approved"]
    # Қарори даври пешина нест нашудааст — soft-delete (таърих мемонад).
    assert ApprovalDecision.all_objects.filter(company=company, document_id=pr["id"]).count() == 2


# =============================================================================
# 3. HIGH: худ-тасдиқ зери ҳадди сиёсат ҳам манъ аст
# =============================================================================
def test_pr_self_approval_forbidden_below_policy_threshold(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    boss = make_user()
    _member(company, boss, role="director")  # request + approve
    unit, material = _catalog(company)
    # Сиёсат аз 5000; ҷамъи ҳуҷҷат 10 × 100 = 1000 — зери ҳад.
    ApprovalPolicy.objects.create(
        company=company, document_type="PR", min_amount=Decimal("5000.00")
    )

    bc = auth_client(boss, company)
    pr = _create_pr(bc, material, unit)
    sub = _act(bc, REQUESTS_URL, pr["id"], "submit", pr["row_version"])
    assert sub.data["status"] == "submitted"  # policy мувофиқ наомад

    response = _act(bc, REQUESTS_URL, pr["id"], "approve", sub.data["row_version"])
    assert response.status_code == 422, response.data
    assert response.data["error"]["details"]["reason"] == "self_approval_forbidden"
    assert PurchaseRequest.objects.get(pk=pr["id"]).status == "submitted"


def test_po_self_approval_forbidden_below_policy_threshold(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    boss = make_user()
    _member(company, boss, role="director")
    unit, material = _catalog(company)
    warehouse = Warehouse.objects.create(company=company, code="WH-S", name="Анбор")
    supplier = services_suppliers.create_supplier(
        company, actor=owner, legal_name="ЛЛК С", tax_id=""
    )
    ApprovalPolicy.objects.create(
        company=company, document_type="PO", min_amount=Decimal("5000.00")
    )

    bc = auth_client(boss, company)
    created = bc.post(
        ORDERS_URL, _po_payload(supplier, warehouse, material, unit), format="json"
    ).data
    sub = _act(bc, ORDERS_URL, created["id"], "submit", created["row_version"])
    response = _act(bc, ORDERS_URL, created["id"], "approve", sub.data["row_version"])
    assert response.status_code == 422, response.data
    assert response.data["error"]["details"]["reason"] == "self_approval_forbidden"
    assert PurchaseOrder.objects.get(pk=created["id"]).status == "submitted"


# =============================================================================
# 4. CRITICAL: amendment-и болобарандаи маблағ — дарвозаи re-approval
# =============================================================================
def test_po_amend_increase_above_policy_requires_approve_permission(
    make_company, make_user, auth_client
):
    company, owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)  # manage, БЕ approve
    _member(company, director, role="director")
    ApprovalPolicy.objects.create(
        company=company, document_type="PO", min_amount=Decimal("10000.00")
    )
    mc, dc = auth_client(manager, company), auth_client(director, company)
    issued = _issued_po(company, owner, mc, dc)  # total = 100.00, зери ҳад
    line = issued["lines"][0]

    # Manager (бе procurement.approve) маблағро то 999 000 боло мебарад — 403.
    blocked = mc.post(
        f"{ORDERS_URL}{issued['id']}/amend/",
        {
            "expected_version": issued["row_version"],
            "reason": "нархи нав",
            "lines": [{"id": line["id"], "quantity": "1000", "unit_price": "999.0000"}],
        },
        format="json",
    )
    assert blocked.status_code == 403, blocked.data
    assert blocked.data["error"]["details"]["reason"] == "amendment_requires_reapproval"
    order = PurchaseOrder.objects.get(pk=issued["id"])
    # Rollback-и transaction: на ҷамъ дигар шуд, на amendment сабт шуд.
    assert order.total_amount == Decimal("100.00")
    assert PurchaseOrderAmendment.objects.count() == 0

    # Director (approve дорад) ҳаминро мекунад — 201, қарор + approved_by.
    allowed = dc.post(
        f"{ORDERS_URL}{issued['id']}/amend/",
        {
            "expected_version": issued["row_version"],
            "reason": "нархи нав",
            "lines": [{"id": line["id"], "quantity": "1000", "unit_price": "999.0000"}],
        },
        format="json",
    )
    assert allowed.status_code == 201, allowed.data
    amendment = PurchaseOrderAmendment.objects.get()
    assert amendment.approved_by_id == director.pk
    assert ApprovalDecision.objects.filter(
        company=company, document_type="PO", document_id=issued["id"], decision="approved"
    ).exists()


def test_po_amend_without_total_increase_needs_no_reapproval(make_company, make_user, auth_client):
    """Тағйири header ё пасткунии маблағ — бе дарвоза (рафтори пешина)."""
    company, owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    ApprovalPolicy.objects.create(company=company, document_type="PO", min_amount=Decimal("0.00"))
    mc = auth_client(manager, company)
    issued = _issued_po(company, owner, mc, auth_client(director, company))
    line = issued["lines"][0]

    response = mc.post(
        f"{ORDERS_URL}{issued['id']}/amend/",
        {
            "expected_version": issued["row_version"],
            "reason": "камтар лозим шуд",
            "header": {"payment_terms": "нав"},
            "lines": [{"id": line["id"], "quantity": "0.500"}],
        },
        format="json",
    )
    assert response.status_code == 201, response.data
    assert PurchaseOrderAmendment.objects.get().approved_by_id is None


# =============================================================================
# 5. HIGH (money): валидатсияи payload-и amendment — на 500, на rounding-и хомӯш
# =============================================================================
@pytest.fixture
def issued_po_env(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    mc = auth_client(manager, company)
    issued = _issued_po(company, owner, mc, auth_client(director, company))
    return mc, issued


def _amend(client, issued, lines):
    return client.post(
        f"{ORDERS_URL}{issued['id']}/amend/",
        {"expected_version": issued["row_version"], "reason": "санҷиш", "lines": lines},
        format="json",
    )


def test_po_amend_line_without_id_is_400_not_500(issued_po_env):
    mc, issued = issued_po_env
    response = _amend(mc, issued, [{"quantity": "5"}])
    assert response.status_code == 400, response.data


def test_po_amend_invalid_and_out_of_range_values_are_400(issued_po_env):
    mc, issued = issued_po_env
    line_id = issued["lines"][0]["id"]
    # Матни ғайрирақамӣ — пештар decimal.InvalidOperation -> 500.
    assert _amend(mc, issued, [{"id": line_id, "quantity": "абракадабра"}]).status_code == 400
    # quantity <= 0 — пештар то IntegrityError-и ck_po_line_qty_gt0 мерасид.
    assert _amend(mc, issued, [{"id": line_id, "quantity": "0"}]).status_code == 400
    assert _amend(mc, issued, [{"id": line_id, "quantity": "-4"}]).status_code == 400
    # discount берун аз 0..100 — пештар то constraint мерасид.
    assert _amend(mc, issued, [{"id": line_id, "discount_percent": "101"}]).status_code == 400
    # Аниқии зиёдатӣ — пештар хомӯшона бо rounding-и дигар мудаввар мешуд.
    assert _amend(mc, issued, [{"id": line_id, "quantity": "1.0005"}]).status_code == 400
    # Майдони номаълуми сатр — 400 (на партофтани хомӯшона).
    assert _amend(mc, issued, [{"id": line_id, "material": "x"}]).status_code == 400
    # Ҳеҷ чиз тағйир наёфт.
    order = PurchaseOrder.objects.get(pk=issued["id"])
    assert order.total_amount == Decimal("100.00")
    assert PurchaseOrderAmendment.objects.count() == 0


# =============================================================================
# 6. MEDIUM: award аз миқдори пешниҳодшудаи нархнома зиёд намешавад
# =============================================================================
def test_award_cannot_exceed_quoted_quantity(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    unit, material = _catalog(company)
    warehouse = Warehouse.objects.create(company=company, code="WH-Q", name="Анбор")
    supplier = services_suppliers.create_supplier(
        company, actor=owner, legal_name="ЛЛК Кв", tax_id=""
    )
    mc = auth_client(manager, company)

    rfq = mc.post(
        RFQS_URL,
        {
            "lines": [{"material": str(material.pk), "quantity": "10", "unit": str(unit.pk)}],
            "suppliers": [str(supplier.pk)],
        },
        format="json",
    ).data
    issued = mc.post(
        f"{RFQS_URL}{rfq['id']}/issue/", {"expected_version": rfq["row_version"]}, format="json"
    ).data
    # Таъминкунанда танҳо 4 дона пешниҳод кард (лоти хурд бо нархи хурд).
    quotation = mc.post(
        QUOTATIONS_URL,
        {
            "rfq": rfq["id"],
            "supplier": str(supplier.pk),
            "quotation_number": "Q-SMALL",
            "quote_date": "2026-08-05",
            "lines": [{"rfq_line": issued["lines"][0]["id"], "unit_price": "50", "quantity": "4"}],
        },
        format="json",
    ).data
    recorded = mc.post(
        f"{RFQS_URL}{rfq['id']}/record-response/",
        {
            "expected_version": issued["row_version"],
            "supplier": str(supplier.pk),
            "quotation": quotation["id"],
        },
        format="json",
    ).data

    # Award-и 10 (сатри RFQ 10 дорад, вале нархнома танҳо 4) — 422.
    response = mc.post(
        f"{RFQS_URL}{rfq['id']}/award/",
        {
            "expected_version": recorded["row_version"],
            "warehouse": str(warehouse.pk),
            "selections": [{"quotation_line": quotation["lines"][0]["id"], "quantity": "10"}],
        },
        format="json",
    )
    assert response.status_code == 422, response.data
    assert response.data["error"]["code"] == "quotation_award_invalid"
    details = response.data["error"]["details"]
    assert Decimal(details["offered_quantity"]) == Decimal("4")
    assert Decimal(details["requested"]) == Decimal("10")
    assert PurchaseOrder.objects.count() == 0
    assert (
        RequestForQuotation.objects.get(pk=rfq["id"]).status
        == RequestForQuotation.Status.RESPONSES_RECEIVED
    )

    # Award-и 4 (дар ҳудуди пешниҳод) мегузарад.
    ok = mc.post(
        f"{RFQS_URL}{rfq['id']}/award/",
        {
            "expected_version": recorded["row_version"],
            "warehouse": str(warehouse.pk),
            "selections": [{"quotation_line": quotation["lines"][0]["id"], "quantity": "4"}],
        },
        format="json",
    )
    assert ok.status_code == 200, ok.data
    assert PurchaseOrder.objects.count() == 1
