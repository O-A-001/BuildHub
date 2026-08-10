"""Phase 7.3 — смета/BOQ: ҳадаррав, муқоиса ва табдил ба буҷети draft.

``pytest.mark.urls`` НЕСТ — ҳамон сабаби ``test_finance_budget``: тестҳо
ROOT_URLCONF-и воқеиро мезананд.
"""

from __future__ import annotations

from decimal import Decimal

import pytest

from apps.common import exceptions as err
from apps.finance import services_estimate
from apps.finance.models_budget import BudgetLineSource, ProjectBudget
from apps.finance.models_estimate import Estimate, EstimateSection
from apps.finance.models_foundation import CostCode
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.properties.models import Building

pytestmark = [pytest.mark.django_db]

ESTIMATES_URL = "/api/v1/finance/estimates/"
ITEMS_URL = "/api/v1/finance/estimate-items/"
SECTIONS_URL = "/api/v1/finance/estimate-sections/"


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role="accountant"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _project(company, code="PRJ1", name="Осмон Резиденс") -> Project:
    return Project.objects.create(company=company, name=name, code=code)


def _building(company, project, code="B1") -> Building:
    return Building.objects.create(
        company=company, project=project, name=f"Бинои {code}", code=code
    )


def _cost_code(company, code="01", name="Корҳои хокӣ") -> CostCode:
    return CostCode.objects.create(company=company, code=code, name=name)


def _approver(company, make_user):
    return _member(company, make_user(), role="director")


def _item(cost_code, **extra):
    payload = {
        "cost_code": cost_code,
        "quantity": Decimal("10.000"),
        "uom": "м3",
        "unit_rate": Decimal("100.0000"),
    }
    payload.update(extra)
    return payload


def _estimate(
    company, project, *, actor=None, items=None, kind=Estimate.Kind.ESTIMATE, name="Сметаи корӣ"
):
    return services_estimate.create_estimate(
        company,
        project=project,
        name=name,
        kind=kind,
        actor=actor,
        items=items or [],
    )


# =============================================================================
# Ҳисоби сервер
# =============================================================================
def test_item_amount_includes_waste_and_is_quantized(make_company):
    company, owner, _ = make_company()
    project = _project(company)
    estimate = _estimate(
        company,
        project,
        actor=owner,
        items=[
            _item(
                _cost_code(company),
                quantity=Decimal("3.333"),
                unit_rate=Decimal("7.7777"),
                waste_percentage=Decimal("5.00"),
            )
        ],
    )
    item = estimate.items.get()
    # 3.333 × 1.05 × 7.7777 = 27.219... -> 27.22
    assert item.amount == Decimal("27.22")
    assert estimate.total == Decimal("27.22")


def test_zero_waste_gives_plain_quantity_times_rate(make_company):
    company, owner, _ = make_company()
    project = _project(company)
    estimate = _estimate(company, project, actor=owner, items=[_item(_cost_code(company))])
    assert estimate.items.get().amount == Decimal("1000.00")


def test_total_is_the_server_sum_of_items(make_company):
    company, owner, _ = make_company()
    project = _project(company)
    estimate = _estimate(
        company,
        project,
        actor=owner,
        items=[
            _item(_cost_code(company, "01")),
            _item(_cost_code(company, "02", "Бетон"), quantity=Decimal("2.000")),
        ],
    )
    assert estimate.total == Decimal("1200.00")


def test_client_item_amount_that_disagrees_is_rejected(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    code = _cost_code(company)
    client = auth_client(owner, company)
    resp = client.post(
        ESTIMATES_URL,
        {
            "project": str(project.id),
            "name": "Смета",
            "items": [
                {
                    "cost_code": str(code.id),
                    "quantity": "2.000",
                    "unit_rate": "10.0000",
                    "amount": "1.00",
                }
            ],
        },
        format="json",
    )
    assert resp.status_code == 422, resp.json()
    body = resp.json()["error"]
    assert body["code"] == "budget_total_invalid"
    assert body["details"]["server"] == "20.00"
    assert not Estimate.objects.filter(company=company).exists()


def test_client_header_total_is_rejected(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    client = auth_client(owner, company)
    resp = client.post(
        ESTIMATES_URL,
        {"project": str(project.id), "name": "Смета", "total": "5000.00"},
        format="json",
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["details"]["fields"] == ["total"]


def test_estimate_and_boq_share_one_model(make_company):
    company, owner, _ = make_company()
    project = _project(company)
    estimate = _estimate(company, project, actor=owner, kind=Estimate.Kind.ESTIMATE)
    boq = _estimate(company, project, actor=owner, kind=Estimate.Kind.BOQ, name="BOQ")
    assert type(estimate) is type(boq)
    # Версия дар доираи ЛОИҲА+НАВЪ ҳисоб мешавад, бинобар ин ҳарду v1-анд.
    assert (estimate.version, boq.version) == (1, 1)
    assert estimate.number.startswith("EST-") and boq.number.startswith("EST-")


# =============================================================================
# Lifecycle
# =============================================================================
def test_submit_requires_items(make_company):
    company, owner, membership = make_company()
    estimate = _estimate(company, _project(company), actor=owner)
    with pytest.raises(err.ValidationError) as caught:
        services_estimate.submit(estimate, membership=membership)
    assert caught.value.details["reason"] == "no_items"


def _approved_estimate(company, project, owner, membership, approver, **kwargs) -> Estimate:
    estimate = _estimate(
        company, project, actor=owner, items=[_item(_cost_code(company))], **kwargs
    )
    services_estimate.submit(estimate, membership=membership)
    services_estimate.approve(estimate, membership=approver)
    estimate.refresh_from_db()
    return estimate


def test_approve_sets_approved_fields(make_company, make_user):
    company, owner, membership = make_company()
    approver = _approver(company, make_user)
    estimate = _approved_estimate(company, _project(company), owner, membership, approver)
    assert estimate.status == Estimate.Status.APPROVED
    assert estimate.approved_by_id == approver.user_id
    assert estimate.approved_at is not None


def test_approving_a_second_version_supersedes_the_first(make_company, make_user):
    company, owner, membership = make_company()
    approver = _approver(company, make_user)
    project = _project(company)
    first = _approved_estimate(company, project, owner, membership, approver)

    second = _estimate(
        company,
        project,
        actor=owner,
        items=[_item(_cost_code(company, "02", "Бетон"))],
        name="Сметаи v2",
    )
    assert second.version == 2
    services_estimate.submit(second, membership=membership)
    services_estimate.approve(second, membership=approver)

    first.refresh_from_db()
    second.refresh_from_db()
    assert first.status == Estimate.Status.SUPERSEDED
    assert first.superseded_by_id == second.pk
    assert second.status == Estimate.Status.APPROVED


def test_editing_an_item_of_an_approved_estimate_returns_422(make_company, make_user, auth_client):
    company, owner, membership = make_company()
    approver = _approver(company, make_user)
    estimate = _approved_estimate(company, _project(company), owner, membership, approver)
    item = estimate.items.get()

    client = auth_client(owner, company)
    resp = client.patch(
        f"{ITEMS_URL}{item.id}/",
        {"quantity": "20.000", "expected_version": item.row_version},
        format="json",
    )
    assert resp.status_code == 422, resp.json()
    body = resp.json()["error"]
    assert body["code"] == "estimate_version_invalid"
    assert body["details"]["resolution"] == "new_version"


def test_reject_returns_estimate_to_draft(make_company, make_user):
    company, owner, membership = make_company()
    approver = _approver(company, make_user)
    estimate = _estimate(
        company, _project(company), actor=owner, items=[_item(_cost_code(company))]
    )
    services_estimate.submit(estimate, membership=membership)
    services_estimate.reject(estimate, membership=approver, reason="Ҳаҷмҳо санҷида шаванд")
    estimate.refresh_from_db()
    assert estimate.status == Estimate.Status.DRAFT


# =============================================================================
# Муқоиса
# =============================================================================
def _two_versions(company, project, owner):
    shared = _cost_code(company, "01")
    only_first = _cost_code(company, "02", "Бетон")
    only_second = _cost_code(company, "03", "Оҳан")
    first = _estimate(
        company,
        project,
        actor=owner,
        items=[
            _item(shared, quantity=Decimal("10.000"), unit_rate=Decimal("100.0000")),
            _item(only_first, quantity=Decimal("1.000"), unit_rate=Decimal("50.0000")),
        ],
    )
    second = _estimate(
        company,
        project,
        actor=owner,
        name="Сметаи v2",
        items=[
            _item(shared, quantity=Decimal("12.000"), unit_rate=Decimal("110.0000")),
            _item(only_second, quantity=Decimal("2.000"), unit_rate=Decimal("25.0000")),
        ],
    )
    return first, second, shared, only_first, only_second


def test_compare_reports_quantity_price_and_amount_delta(make_company):
    company, owner, _ = make_company()
    first, second, shared, _, _ = _two_versions(company, _project(company), owner)

    result = services_estimate.compare(first, second)
    rows = {row["cost_code_id"]: row for row in result["rows"]}
    changed = rows[str(shared.id)]
    assert changed["status"] == "changed"
    assert changed["quantity"]["delta"] == "2.000"
    assert changed["unit_rate"]["delta"] == "10.0000"
    assert changed["amount"]["delta"] == "320.00"  # 1320.00 − 1000.00
    assert result["total_delta"] == "320.00"


def test_compare_marks_added_and_removed_rows(make_company):
    company, owner, _ = make_company()
    first, second, _, only_first, only_second = _two_versions(company, _project(company), owner)

    rows = {row["cost_code_id"]: row for row in services_estimate.compare(first, second)["rows"]}
    assert rows[str(only_first.id)]["status"] == "removed"
    assert rows[str(only_second.id)]["status"] == "added"


def test_compare_across_projects_is_rejected(make_company):
    company, owner, _ = make_company()
    first = _estimate(company, _project(company, code="P1"), actor=owner)
    second = _estimate(
        company, _project(company, code="P2", name="Дуюм"), actor=owner, name="Смета 2"
    )
    with pytest.raises(err.ValidationError) as caught:
        services_estimate.compare(first, second)
    assert caught.value.details["reason"] == "cross_project"


def test_compare_endpoint_requires_the_other_parameter(make_company, auth_client):
    company, owner, _ = make_company()
    estimate = _estimate(company, _project(company), actor=owner)
    client = auth_client(owner, company)
    resp = client.get(f"{ESTIMATES_URL}{estimate.id}/compare/")
    assert resp.status_code == 400
    assert resp.json()["error"]["details"]["field"] == "other"


def test_compare_endpoint_returns_rows(make_company, auth_client):
    company, owner, _ = make_company()
    first, second, _, _, _ = _two_versions(company, _project(company), owner)
    client = auth_client(owner, company)
    resp = client.get(f"{ESTIMATES_URL}{first.id}/compare/", {"other": str(second.id)})
    assert resp.status_code == 200, resp.json()
    assert resp.json()["total_delta"] == "320.00"


# =============================================================================
# Смета -> буҷети draft
# =============================================================================
def test_create_budget_draft_never_produces_an_approved_budget(make_company, make_user):
    company, owner, membership = make_company()
    approver = _approver(company, make_user)
    project = _project(company)
    estimate = _approved_estimate(company, project, owner, membership, approver)

    budget = services_estimate.create_budget_draft(estimate, membership=membership)
    assert budget.status == ProjectBudget.Status.DRAFT
    assert budget.approved_at is None
    assert budget.source_estimate_id == estimate.pk
    assert budget.total_budget == estimate.total
    line = budget.lines.get()
    assert line.source == BudgetLineSource.ESTIMATE
    assert line.quantity == estimate.items.get().quantity


def test_create_budget_draft_from_boq_marks_the_boq_source(make_company):
    company, owner, membership = make_company()
    project = _project(company)
    estimate = _estimate(
        company,
        project,
        actor=owner,
        kind=Estimate.Kind.BOQ,
        name="BOQ",
        items=[_item(_cost_code(company))],
    )
    budget = services_estimate.create_budget_draft(estimate, membership=membership)
    assert budget.lines.get().source == BudgetLineSource.BOQ


def test_create_budget_draft_folds_waste_into_the_quantity(make_company):
    company, owner, membership = make_company()
    project = _project(company)
    estimate = _estimate(
        company,
        project,
        actor=owner,
        items=[_item(_cost_code(company), waste_percentage=Decimal("10.00"))],
    )
    budget = services_estimate.create_budget_draft(estimate, membership=membership)
    line = budget.lines.get()
    assert line.quantity == Decimal("11.000")  # 10 × 1.10
    assert line.unit_rate == Decimal("100.0000")
    assert line.amount == estimate.total == Decimal("1100.00")


def test_create_budget_draft_requires_items(make_company):
    company, owner, membership = make_company()
    estimate = _estimate(company, _project(company), actor=owner)
    with pytest.raises(err.ValidationError) as caught:
        services_estimate.create_budget_draft(estimate, membership=membership)
    assert caught.value.details["reason"] == "no_items"


def test_create_budget_draft_endpoint_needs_manage_budget(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    estimate = _estimate(company, project, actor=owner, items=[_item(_cost_code(company))])
    engineer = make_user()
    _member(company, engineer, role="engineer")
    client = auth_client(engineer, company)
    resp = client.post(
        f"{ESTIMATES_URL}{estimate.id}/create-budget-draft/",
        {"expected_version": estimate.row_version},
        format="json",
    )
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "finance.manage_budget"


# =============================================================================
# API: сатрҳо, бахшҳо, қулф, tenant ва иҷозат
# =============================================================================
def test_item_crud_recalculates_the_estimate_total(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    estimate = _estimate(company, project, actor=owner)
    code = _cost_code(company)
    client = auth_client(owner, company)

    created = client.post(
        ITEMS_URL,
        {
            "estimate": str(estimate.id),
            "cost_code": str(code.id),
            "quantity": "4.000",
            "unit_rate": "25.0000",
        },
        format="json",
    )
    assert created.status_code == 201, created.json()
    assert created.json()["amount"] == "100.00"
    estimate.refresh_from_db()
    assert estimate.total == Decimal("100.00")

    item_id = created.json()["id"]
    patched = client.patch(
        f"{ITEMS_URL}{item_id}/",
        {"quantity": "8.000", "expected_version": created.json()["row_version"]},
        format="json",
    )
    assert patched.status_code == 200, patched.json()
    assert patched.json()["amount"] == "200.00"
    estimate.refresh_from_db()
    assert estimate.total == Decimal("200.00")

    deleted = client.delete(
        f"{ITEMS_URL}{item_id}/",
        {"expected_version": patched.json()["row_version"]},
        format="json",
    )
    assert deleted.status_code == 204
    estimate.refresh_from_db()
    assert estimate.total == Decimal("0.00")


def test_section_belongs_to_its_estimate(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    estimate = _estimate(company, project, actor=owner)
    client = auth_client(owner, company)
    resp = client.post(
        SECTIONS_URL,
        {"estimate": str(estimate.id), "code": "Б1", "name": "Корҳои сифрӣ", "sort_order": 1},
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    assert EstimateSection.objects.for_company(company).get().estimate_id == estimate.pk


def test_item_stale_version_returns_409(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    estimate = _estimate(company, project, actor=owner, items=[_item(_cost_code(company))])
    item = estimate.items.get()
    client = auth_client(owner, company)
    detail = f"{ITEMS_URL}{item.id}/"

    ok = client.patch(
        detail, {"quantity": "11.000", "expected_version": item.row_version}, format="json"
    )
    assert ok.status_code == 200, ok.json()
    stale = client.patch(
        detail, {"quantity": "12.000", "expected_version": item.row_version}, format="json"
    )
    assert stale.status_code == 409
    assert stale.json()["error"]["code"] == "stale_version"


def test_estimate_of_another_tenant_is_404(make_company, auth_client):
    company_a, owner_a, _ = make_company(name="Alpha", slug="alpha-est")
    company_b, owner_b, _ = make_company(name="Beta", slug="beta-est")
    estimate = _estimate(company_a, _project(company_a), actor=owner_a)

    client = auth_client(owner_b, company_b)
    assert client.get(f"{ESTIMATES_URL}{estimate.id}/").status_code == 404
    assert client.get(ESTIMATES_URL).json()["count"] == 0


def test_cross_project_wbs_or_building_on_an_item_is_rejected(make_company):
    company, owner, _ = make_company()
    first = _project(company, code="P1")
    second = _project(company, code="P2", name="Дуюм")
    estimate = _estimate(company, first, actor=owner)

    with pytest.raises(err.ValidationError) as caught:
        services_estimate.add_item(
            estimate,
            actor=owner,
            cost_code=_cost_code(company),
            quantity=Decimal("1.000"),
            unit_rate=Decimal("1.0000"),
            building=_building(company, second),
        )
    assert caught.value.details["reason"] == "cross_project"


@pytest.mark.parametrize(
    ("role", "expected"),
    [("engineer", 403), ("accountant", 201), ("director", 201)],
)
def test_permission_matrix_for_creating_an_estimate(
    make_company, make_user, auth_client, role, expected
):
    company, _, _ = make_company()
    project = _project(company)
    user = make_user()
    _member(company, user, role=role)
    client = auth_client(user, company)
    resp = client.post(ESTIMATES_URL, {"project": str(project.id), "name": "Смета"}, format="json")
    assert resp.status_code == expected, resp.json()


def test_accountant_cannot_approve_an_estimate(make_company, make_user, auth_client):
    company, owner, membership = make_company()
    estimate = _estimate(
        company, _project(company), actor=owner, items=[_item(_cost_code(company))]
    )
    services_estimate.submit(estimate, membership=membership)

    accountant = make_user()
    _member(company, accountant, role="accountant")
    client = auth_client(accountant, company)
    resp = client.post(
        f"{ESTIMATES_URL}{estimate.id}/approve/",
        {"expected_version": estimate.row_version},
        format="json",
    )
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "finance.approve_budget"
