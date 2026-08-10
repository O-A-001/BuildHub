"""Phase 7.2 — буҷети лоиҳа: ҳисоби сервер, версия, snapshot ва импорт.

*** ЧАРО ИН ҶО ``pytest.mark.urls`` НЕСТ (дарси Phase 4.5/5) ***

Тестҳо маҳз ``ROOT_URLCONF``-и ВОҚЕИРО мезананд: router-и молия дар
``apps/finance/urls.py`` сабт шудааст ва ``apps/common/api/urls_v1.py`` онро
бо префикси ``finance/`` васл мекунад. URLconf-и «шахсӣ» маҳз ҳамон wiring-ро
намесанҷид, ки корбар мебинад.
"""

from __future__ import annotations

from decimal import Decimal

import pytest

from apps.common import exceptions as err
from apps.finance import services_budget
from apps.finance.models_budget import BudgetLine, BudgetLineSource, BudgetSnapshot, ProjectBudget
from apps.finance.models_foundation import CostCategory, CostCode
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.properties.models import Building

pytestmark = [pytest.mark.django_db]

BUDGETS_URL = "/api/v1/finance/budgets/"
LINES_URL = "/api/v1/finance/budget-lines/"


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


def _budget(company, project, *, actor=None, lines=None, name="Буҷети асосӣ") -> ProjectBudget:
    return services_budget.create_budget(
        company, project=project, name=name, actor=actor, lines=lines or []
    )


def _line_payload(cost_code, **extra):
    payload = {
        "cost_code": cost_code,
        "quantity": Decimal("10.000"),
        "unit": "м3",
        "unit_rate": Decimal("125.5000"),
    }
    payload.update(extra)
    return payload


def _approver(company, make_user):
    """Тасдиқкунандаи ҷудо: худ-тасдиқ бо танзимоти пешфарз МАНЪ аст."""
    user = make_user()
    return _member(company, user, role="director")


# =============================================================================
# Ҳисоби сервер
# =============================================================================
def test_line_amount_is_computed_by_server_and_quantized(make_company):
    company, owner, _ = make_company()
    project = _project(company)
    code = _cost_code(company)
    budget = _budget(
        company,
        project,
        actor=owner,
        lines=[_line_payload(code, quantity=Decimal("3.333"), unit_rate=Decimal("7.7777"))],
    )
    line = budget.lines.get()
    # 3.333 × 7.7777 = 25.92296... -> 25.92
    assert line.amount == Decimal("25.92")
    assert budget.total_budget == Decimal("25.92")


def test_total_and_contingency_are_summed_from_lines(make_company):
    company, owner, _ = make_company()
    project = _project(company)
    first = _cost_code(company, "01")
    second = _cost_code(company, "02", "Бетон")
    budget = _budget(
        company,
        project,
        actor=owner,
        lines=[
            _line_payload(first, contingency=Decimal("100.00")),
            _line_payload(second, quantity=Decimal("2.000"), unit_rate=Decimal("50.0000")),
        ],
    )
    assert budget.total_budget == Decimal("1355.00")  # 1255.00 + 100.00
    assert budget.contingency == Decimal("100.00")
    assert budget.grand_total == Decimal("1455.00")


def test_lump_sum_line_takes_client_amount(make_company):
    company, owner, _ = make_company()
    project = _project(company)
    code = _cost_code(company)
    budget = _budget(
        company,
        project,
        actor=owner,
        lines=[{"cost_code": code, "description": "Иҷозатнома", "amount": Decimal("4200.00")}],
    )
    line = budget.lines.get()
    assert line.quantity is None
    assert line.amount == Decimal("4200.00")


def test_lump_sum_line_without_amount_is_rejected(make_company):
    company, owner, _ = make_company()
    project = _project(company)
    code = _cost_code(company)
    with pytest.raises(err.ValidationError) as caught:
        _budget(company, project, actor=owner, lines=[{"cost_code": code}])
    assert caught.value.details["reason"] == "lump_sum_requires_amount"


def test_client_line_amount_that_disagrees_is_rejected(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    code = _cost_code(company)
    client = auth_client(owner, company)
    resp = client.post(
        BUDGETS_URL,
        {
            "project": str(project.id),
            "name": "Буҷет",
            "lines": [
                {
                    "cost_code": str(code.id),
                    "quantity": "10.000",
                    "unit_rate": "100.0000",
                    "amount": "1.00",
                }
            ],
        },
        format="json",
    )
    assert resp.status_code == 422, resp.json()
    body = resp.json()["error"]
    assert body["code"] == "budget_total_invalid"
    assert body["details"]["server"] == "1000.00"
    assert not ProjectBudget.objects.filter(company=company).exists()


def test_client_header_total_is_rejected(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    client = auth_client(owner, company)
    resp = client.post(
        BUDGETS_URL,
        {"project": str(project.id), "name": "Буҷет", "total_budget": "999.00"},
        format="json",
    )
    assert resp.status_code == 422, resp.json()
    body = resp.json()["error"]
    assert body["code"] == "budget_total_invalid"
    assert body["details"]["fields"] == ["total_budget"]


def test_budget_number_uses_bud_sequence(make_company):
    company, owner, _ = make_company()
    project = _project(company)
    budget = _budget(company, project, actor=owner)
    assert budget.number.startswith("BUD-")
    assert budget.version == 1


# =============================================================================
# Lifecycle
# =============================================================================
def test_submit_requires_at_least_one_line(make_company):
    company, owner, membership = make_company()
    project = _project(company)
    budget = _budget(company, project, actor=owner)
    with pytest.raises(err.ValidationError) as caught:
        services_budget.submit(budget, membership=membership)
    assert caught.value.details["reason"] == "no_lines"


def test_submit_moves_draft_to_submitted(make_company):
    company, owner, membership = make_company()
    project = _project(company)
    budget = _budget(company, project, actor=owner, lines=[_line_payload(_cost_code(company))])
    services_budget.submit(budget, membership=membership)
    budget.refresh_from_db()
    assert budget.status == ProjectBudget.Status.SUBMITTED


def test_approve_sets_fields_and_writes_snapshot(make_company, make_user):
    company, owner, membership = make_company()
    approver = _approver(company, make_user)
    project = _project(company)
    budget = _budget(company, project, actor=owner, lines=[_line_payload(_cost_code(company))])
    services_budget.submit(budget, membership=membership)
    services_budget.approve(budget, membership=approver)

    budget.refresh_from_db()
    assert budget.status == ProjectBudget.Status.APPROVED
    assert budget.approved_at is not None
    assert budget.approved_by_id == approver.user_id

    snapshot = BudgetSnapshot.objects.for_company(company).get(budget=budget)
    assert snapshot.payload["total_budget"] == str(budget.total_budget)
    assert len(snapshot.payload["lines"]) == 1


def test_self_approval_is_forbidden_by_default(make_company):
    company, owner, membership = make_company()
    project = _project(company)
    budget = _budget(company, project, actor=owner, lines=[_line_payload(_cost_code(company))])
    services_budget.submit(budget, membership=membership)
    with pytest.raises(err.BusinessRuleViolation) as caught:
        services_budget.approve(budget, membership=membership)
    assert caught.value.details["reason"] == "self_approval_forbidden"


def test_reject_returns_budget_to_draft_and_requires_reason(make_company, make_user):
    company, owner, membership = make_company()
    approver = _approver(company, make_user)
    project = _project(company)
    budget = _budget(company, project, actor=owner, lines=[_line_payload(_cost_code(company))])
    services_budget.submit(budget, membership=membership)

    with pytest.raises(err.ValidationError):
        services_budget.reject(budget, membership=approver, reason="  ")

    services_budget.reject(budget, membership=approver, reason="Нархҳо кӯҳнаанд")
    budget.refresh_from_db()
    assert budget.status == ProjectBudget.Status.DRAFT


# =============================================================================
# Версия ва ревизия
# =============================================================================
def _approved_budget(company, project, owner, membership, approver, **kwargs) -> ProjectBudget:
    budget = _budget(
        company, project, actor=owner, lines=[_line_payload(_cost_code(company, **kwargs))]
    )
    services_budget.submit(budget, membership=membership)
    services_budget.approve(budget, membership=approver)
    budget.refresh_from_db()
    return budget


def test_create_revision_makes_v2_draft_with_copied_lines(make_company, make_user):
    company, owner, membership = make_company()
    approver = _approver(company, make_user)
    project = _project(company)
    first = _approved_budget(company, project, owner, membership, approver)

    revision = services_budget.create_revision(first, membership=membership)
    assert revision.version == first.version + 1
    assert revision.status == ProjectBudget.Status.DRAFT
    assert revision.lines.count() == first.lines.count()
    assert revision.total_budget == first.total_budget
    # Версияи қаблӣ то тасдиқи нав «плани ҷорӣ» мемонад.
    first.refresh_from_db()
    assert first.status == ProjectBudget.Status.APPROVED


def test_approving_revision_supersedes_previous_version(make_company, make_user):
    company, owner, membership = make_company()
    approver = _approver(company, make_user)
    project = _project(company)
    first = _approved_budget(company, project, owner, membership, approver)

    revision = services_budget.create_revision(first, membership=membership)
    services_budget.submit(revision, membership=membership)
    services_budget.approve(revision, membership=approver)

    first.refresh_from_db()
    revision.refresh_from_db()
    assert first.status == ProjectBudget.Status.SUPERSEDED
    assert first.superseded_by_id == revision.pk
    assert revision.status == ProjectBudget.Status.APPROVED
    approved = ProjectBudget.objects.for_company(company).filter(
        project=project, status=ProjectBudget.Status.APPROVED
    )
    assert approved.count() == 1


def test_second_approved_budget_without_supersede_is_a_version_conflict(
    make_company, make_user, monkeypatch
):
    """Ду тасдиқи ҳамзамон: constraint бозандаро ба 409 табдил медиҳад.

    ``_supersede_previous`` қасдан хомӯш карда мешавад — маҳз ҳамин ҳолати
    race-ро тақлид мекунад, ки дар он ҳарду транзаксия «ҷои холӣ» диданд.
    """
    company, owner, membership = make_company()
    approver = _approver(company, make_user)
    project = _project(company)
    first = _approved_budget(company, project, owner, membership, approver)

    revision = services_budget.create_revision(first, membership=membership)
    services_budget.submit(revision, membership=membership)
    monkeypatch.setattr(services_budget, "_supersede_previous", lambda *a, **kw: None)

    with pytest.raises(err.BudgetVersionConflict) as caught:
        services_budget.approve(revision, membership=approver)
    assert caught.value.http_status == 409
    assert caught.value.details["reason"] == "another_approved_budget"


def test_revision_conflicts_when_an_open_version_already_exists(make_company, make_user):
    company, owner, membership = make_company()
    approver = _approver(company, make_user)
    project = _project(company)
    first = _approved_budget(company, project, owner, membership, approver)
    services_budget.create_revision(first, membership=membership)

    with pytest.raises(err.BudgetVersionConflict) as caught:
        services_budget.create_revision(first, membership=membership)
    assert caught.value.details["reason"] == "open_version_exists"


# =============================================================================
# Тағйирнопазирии тасдиқшуда
# =============================================================================
def test_line_edit_on_approved_budget_returns_422(make_company, make_user, auth_client):
    company, owner, membership = make_company()
    approver = _approver(company, make_user)
    project = _project(company)
    budget = _approved_budget(company, project, owner, membership, approver)
    line = budget.lines.get()

    client = auth_client(owner, company)
    resp = client.patch(
        f"{LINES_URL}{line.id}/",
        {"quantity": "20.000", "expected_version": line.row_version},
        format="json",
    )
    assert resp.status_code == 422, resp.json()
    body = resp.json()["error"]
    assert body["code"] == "budget_already_approved"
    assert body["details"]["resolution"] == "create_revision"


def test_header_edit_on_approved_budget_returns_422(make_company, make_user, auth_client):
    company, owner, membership = make_company()
    approver = _approver(company, make_user)
    project = _project(company)
    budget = _approved_budget(company, project, owner, membership, approver)

    client = auth_client(owner, company)
    resp = client.patch(
        f"{BUDGETS_URL}{budget.id}/",
        {"name": "Номи нав", "expected_version": budget.row_version},
        format="json",
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "budget_already_approved"


def test_snapshot_payload_survives_later_revision_edits(make_company, make_user):
    company, owner, membership = make_company()
    approver = _approver(company, make_user)
    project = _project(company)
    budget = _approved_budget(company, project, owner, membership, approver)
    snapshot = BudgetSnapshot.objects.for_company(company).get(budget=budget)
    captured = snapshot.payload["lines"][0]["amount"]

    revision = services_budget.create_revision(budget, membership=membership)
    line = revision.lines.first()
    services_budget.update_line(line, revision, actor=owner, quantity=Decimal("999.000"))
    services_budget.recalc_totals(revision)

    snapshot.refresh_from_db()
    assert snapshot.payload["lines"][0]["amount"] == captured


def test_snapshot_row_refuses_content_update(make_company, make_user):
    company, owner, membership = make_company()
    approver = _approver(company, make_user)
    project = _project(company)
    budget = _approved_budget(company, project, owner, membership, approver)
    snapshot = BudgetSnapshot.objects.for_company(company).get(budget=budget)

    snapshot.payload = {"tampered": True}
    with pytest.raises(err.BusinessRuleViolation) as caught:
        snapshot.save(update_fields=["payload"])
    assert caught.value.details["reason"] == "snapshot_immutable"


# =============================================================================
# Импорт
# =============================================================================
def _import_rows():
    return [
        {"cost_code": "01", "description": "Хок", "quantity": "10", "unit_rate": "12.5"},
        {"cost_code": "02", "description": "=cmd|'/c calc'!A1", "amount": "500"},
    ]


def test_import_preview_writes_nothing_and_reports_invalid_rows(make_company):
    company, owner, _ = make_company()
    project = _project(company)
    _cost_code(company, "01")
    budget = _budget(company, project, actor=owner)

    rows = [
        {"cost_code": "01", "quantity": "5", "unit_rate": "10"},
        {"cost_code": "НЕСТ", "amount": "10"},
        {"cost_code": "01", "quantity": "боғ", "unit_rate": "10"},
        {"cost_code": "01", "quantity": "1", "unit_rate": "10", "колонка": "х"},
    ]
    report = services_budget.import_lines(budget, rows, commit=False, actor=owner)

    assert report["committed"] is False
    assert report["total_rows"] == 4
    assert report["valid_rows"] == 1
    assert report["invalid_rows"] == 3
    assert {item["field"] for item in report["errors"]} == {"cost_code", "quantity", "columns"}
    assert budget.lines.count() == 0


def test_import_commit_neutralizes_formula_injection(make_company):
    company, owner, _ = make_company()
    project = _project(company)
    _cost_code(company, "01")
    _cost_code(company, "02", "Мавод")
    budget = _budget(company, project, actor=owner)

    report = services_budget.import_lines(budget, _import_rows(), commit=True, actor=owner)
    assert report["committed"] is True
    assert report["created"] == 2

    dangerous = BudgetLine.objects.for_company(company).get(cost_code__code="02")
    assert dangerous.description.startswith("'=")
    assert dangerous.source == BudgetLineSource.IMPORT
    budget.refresh_from_db()
    assert budget.total_budget == Decimal("625.00")  # 125.00 + 500.00


def test_import_commit_refuses_when_any_row_is_invalid(make_company):
    company, owner, _ = make_company()
    project = _project(company)
    _cost_code(company, "01")
    budget = _budget(company, project, actor=owner)

    with pytest.raises(err.ValidationError) as caught:
        services_budget.import_lines(
            budget,
            [{"cost_code": "01", "quantity": "1", "unit_rate": "1"}, {"cost_code": "НЕСТ"}],
            commit=True,
            actor=owner,
        )
    assert caught.value.details["invalid_rows"] == 1
    assert budget.lines.count() == 0


def test_import_rejects_oversized_batch(make_company, monkeypatch):
    company, owner, _ = make_company()
    project = _project(company)
    budget = _budget(company, project, actor=owner)
    monkeypatch.setattr(services_budget, "MAX_IMPORT_ROWS", 2)
    with pytest.raises(err.ValidationError) as caught:
        services_budget.import_lines(budget, [{}, {}, {}], commit=False, actor=owner)
    assert caught.value.details["limit"] == 2


def test_import_on_approved_budget_returns_422(make_company, make_user):
    company, owner, membership = make_company()
    approver = _approver(company, make_user)
    project = _project(company)
    budget = _approved_budget(company, project, owner, membership, approver)
    with pytest.raises(err.BudgetAlreadyApproved):
        services_budget.import_lines(budget, [{"cost_code": "01"}], commit=False, actor=owner)


def test_repeated_import_commit_with_the_same_version_is_409(make_company, auth_client):
    """Такрори тасодуфии ҳамон дархост набояд сатрҳоро ду бор созад."""
    company, owner, _ = make_company()
    project = _project(company)
    _cost_code(company, "01")
    budget = _budget(company, project, actor=owner)
    client = auth_client(owner, company)
    payload = {
        "expected_version": budget.row_version,
        "rows": [{"cost_code": "01", "quantity": "1", "unit_rate": "10"}],
    }

    first = client.post(f"{BUDGETS_URL}{budget.id}/import-commit/", payload, format="json")
    assert first.status_code == 201, first.json()
    assert first.json()["created"] == 1

    repeat = client.post(f"{BUDGETS_URL}{budget.id}/import-commit/", payload, format="json")
    assert repeat.status_code == 409
    assert repeat.json()["error"]["code"] == "stale_version"
    assert budget.lines.count() == 1


def test_import_preview_endpoint_reports_without_writing(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    _cost_code(company, "01")
    budget = _budget(company, project, actor=owner)
    client = auth_client(owner, company)

    resp = client.post(
        f"{BUDGETS_URL}{budget.id}/import-preview/",
        {
            "expected_version": budget.row_version,
            "rows": [
                {"cost_code": "01", "quantity": "1", "unit_rate": "10"},
                {"cost_code": "НЕСТ"},
            ],
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["committed"] is False
    assert body["valid_rows"] == 1
    assert body["invalid_rows"] == 1
    assert budget.lines.count() == 0


# =============================================================================
# API: қулф, tenant ва иҷозат
# =============================================================================
def test_stale_expected_version_returns_409(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    budget = _budget(company, project, actor=owner)
    client = auth_client(owner, company)
    detail = f"{BUDGETS_URL}{budget.id}/"

    ok = client.patch(
        detail, {"name": "Нав", "expected_version": budget.row_version}, format="json"
    )
    assert ok.status_code == 200, ok.json()

    stale = client.patch(
        detail, {"name": "Кӯҳна", "expected_version": budget.row_version}, format="json"
    )
    assert stale.status_code == 409
    assert stale.json()["error"]["code"] == "stale_version"


def test_expected_version_is_mandatory_for_mutation(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    budget = _budget(company, project, actor=owner)
    client = auth_client(owner, company)
    resp = client.patch(f"{BUDGETS_URL}{budget.id}/", {"name": "Нав"}, format="json")
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "expected_version_required"


def test_budget_of_another_tenant_is_404(make_company, auth_client):
    company_a, owner_a, _ = make_company(name="Alpha", slug="alpha")
    company_b, owner_b, _ = make_company(name="Beta", slug="beta")
    budget = _budget(company_a, _project(company_a), actor=owner_a)

    client = auth_client(owner_b, company_b)
    assert client.get(f"{BUDGETS_URL}{budget.id}/").status_code == 404
    assert client.get(BUDGETS_URL).json()["count"] == 0


def test_cross_project_building_on_a_line_is_rejected(make_company):
    company, owner, _ = make_company()
    first = _project(company, code="P1")
    second = _project(company, code="P2", name="Лоиҳаи дуюм")
    foreign_building = _building(company, second)
    budget = _budget(company, first, actor=owner)

    with pytest.raises(err.ValidationError) as caught:
        services_budget.add_line(
            budget,
            actor=owner,
            cost_code=_cost_code(company),
            amount=Decimal("10.00"),
            building=foreign_building,
        )
    assert caught.value.details["reason"] == "cross_project"


def test_cross_tenant_cost_category_on_a_line_is_404(make_company):
    company_a, owner_a, _ = make_company(name="Alpha", slug="alpha-2")
    company_b, _, _ = make_company(name="Beta", slug="beta-2")
    foreign_category = CostCategory.objects.create(company=company_b, code="M", name="Мавод")
    budget = _budget(company_a, _project(company_a), actor=owner_a)

    with pytest.raises(err.FinanceWrongTenant):
        services_budget.add_line(
            budget,
            actor=owner_a,
            cost_code=_cost_code(company_a),
            amount=Decimal("1.00"),
            category=foreign_category,
        )


@pytest.mark.parametrize(
    ("role", "expected"),
    [("engineer", 403), ("accountant", 201), ("director", 201)],
)
def test_permission_matrix_for_creating_a_budget(
    make_company, make_user, auth_client, role, expected
):
    company, _, _ = make_company()
    project = _project(company)
    user = make_user()
    _member(company, user, role=role)
    client = auth_client(user, company)
    resp = client.post(BUDGETS_URL, {"project": str(project.id), "name": "Буҷет"}, format="json")
    assert resp.status_code == expected, resp.json()


def test_accountant_cannot_approve_a_budget(make_company, make_user, auth_client):
    company, owner, membership = make_company()
    project = _project(company)
    budget = _budget(company, project, actor=owner, lines=[_line_payload(_cost_code(company))])
    services_budget.submit(budget, membership=membership)

    accountant = make_user()
    _member(company, accountant, role="accountant")
    client = auth_client(accountant, company)
    resp = client.post(
        f"{BUDGETS_URL}{budget.id}/approve/",
        {"expected_version": budget.row_version},
        format="json",
    )
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "finance.approve_budget"


def test_snapshot_endpoint_lists_frozen_copies(make_company, make_user, auth_client):
    company, owner, membership = make_company()
    approver = _approver(company, make_user)
    project = _project(company)
    budget = _approved_budget(company, project, owner, membership, approver)

    client = auth_client(owner, company)
    resp = client.get(f"{BUDGETS_URL}{budget.id}/snapshot/")
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert len(body) == 1
    assert body[0]["payload"]["number"] == budget.number
