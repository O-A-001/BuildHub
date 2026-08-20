"""Phase 7.8 — фармоиши тағйирот: ҳисоби сервер, татбиқи ЯКБОРА ва атомият.

*** ЧАРО ИН ҶО ``pytest.mark.urls`` НЕСТ (дарси Phase 4.5/5) ***

Тестҳо маҳз ``ROOT_URLCONF``-и ВОҚЕИРО мезананд: router-и молия дар
``apps/finance/urls.py`` сабт шудааст ва ``apps/common/api/urls_v1.py`` онро бо
префикси ``finance/`` васл мекунад. URLconf-и «шахсӣ» маҳз ҳамон wiring-ро
намесанҷид, ки корбар мебинад.

*** ТЕСТИ МАРКАЗӢ ***

``test_apply_runs_exactly_once_and_repeat_is_conflict`` — тамоми маънои ин
зерфаза дар он аст, ки пул ЯК бор ҳаракат мекунад. Ҳамаи тестҳои дигар ин
инвариантро аз паҳлӯҳои гуногун иҳота мекунанд.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal

import pytest

from apps.audit.models import AuditEvent
from apps.common import exceptions as err
from apps.construction.models import WorkBreakdownNode
from apps.finance import services_budget, services_contract, services_periods
from apps.finance.models_budget import ProjectBudget
from apps.finance.models_change_order import ChangeOrder, ChangeOrderImpact, ChangeOrderLine
from apps.finance.models_contract import Commitment, ContractRevision
from apps.finance.models_foundation import CostCode
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project

pytestmark = [pytest.mark.django_db]

CHANGE_ORDERS_URL = "/api/v1/finance/change-orders/"
CO_LINES_URL = "/api/v1/finance/change-order-lines/"
CO_IMPACTS_URL = "/api/v1/finance/change-order-impacts/"
BUDGETS_URL = "/api/v1/finance/budgets/"

TODAY = dt.date(2026, 3, 1)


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


def _cost_code(company, code="01", name="Корҳои хокӣ") -> CostCode:
    return CostCode.objects.create(company=company, code=code, name=name)


def _approved_budget(
    company,
    project,
    *,
    author_membership,
    approver_membership,
    amount: str = "100000.00",
) -> ProjectBudget:
    """Буҷети ``approved``-и фаъоли лоиҳа — пешшарти ҳар фармоиши тағйирот."""
    budget = services_budget.create_budget(
        company,
        project=project,
        name="Буҷети асосӣ",
        actor=author_membership.user,
        lines=[{"cost_code": _cost_code(company, "BUD", "Асос"), "amount": Decimal(amount)}],
    )
    services_budget.submit(budget, membership=author_membership)
    services_budget.approve(budget, membership=approver_membership)
    budget.refresh_from_db()
    return budget


def _contract(
    company,
    project,
    *,
    author_membership,
    approver_membership=None,
    original_value: str = "80000.00",
    number: str = "SUB-2026-01",
):
    """Шартномаи лоиҳа; бе ``approver_membership`` дар ҳолати ``draft`` мемонад."""
    contract = services_contract.create_contract(
        company,
        actor=author_membership.user,
        membership=author_membership,
        project=project,
        counterparty_name="Пудратчии Сохтмон",
        contract_number=number,
        title="Корҳои бетонӣ",
        start_date=TODAY,
        original_value=Decimal(original_value),
    )
    if approver_membership is not None:
        services_contract.submit_contract(contract, membership=author_membership)
        services_contract.approve_contract(contract, membership=approver_membership)
        contract.refresh_from_db()
    return contract


def _payload(project, **overrides):
    payload = {
        "project": str(project.pk),
        "title": "Иловаи ҳаҷми бетон",
        "change_type": "quantity_change",
        "reason": "Заминаи сустро мустаҳкам кардан лозим шуд.",
    }
    payload.update(overrides)
    return payload


def _line(cost_code, quantity="10.000", unit_rate="2500.0000", **extra):
    line = {"cost_code": str(cost_code.pk), "quantity": quantity, "unit_rate": unit_rate}
    line.update(extra)
    return line


def _create(client, project, **overrides):
    response = client.post(CHANGE_ORDERS_URL, _payload(project, **overrides), format="json")
    assert response.status_code == 201, response.data
    return response.data


def _run(client, change_order_id, action, version, **body):
    return client.post(
        f"{CHANGE_ORDERS_URL}{change_order_id}/{action}/",
        {"expected_version": version, **body},
        format="json",
    )


def _approved_co(manager_client, director_client, project, **overrides):
    """CO-и то ҳолати ``approved`` расонидашуда."""
    created = _create(manager_client, project, **overrides)
    submitted = _run(manager_client, created["id"], "submit", created["row_version"])
    assert submitted.status_code == 200, submitted.data
    approved = _run(director_client, created["id"], "approve", submitted.data["row_version"])
    assert approved.status_code == 200, approved.data
    return approved.data


def _stage(make_company, make_user, auth_client, *, budget_amount="100000.00"):
    """Саҳнаи муштарак: ширкат, ду нақш, лоиҳа ва буҷети тасдиқшуда."""
    company, _owner, owner_membership = make_company()
    manager, director = make_user(), make_user()
    manager_membership = _member(company, manager)
    director_membership = _member(company, director, role="director")
    project = _project(company)
    budget = _approved_budget(
        company,
        project,
        author_membership=owner_membership,
        approver_membership=director_membership,
        amount=budget_amount,
    )
    return {
        "company": company,
        "project": project,
        "budget": budget,
        "manager_membership": manager_membership,
        "director_membership": director_membership,
        "manager_client": auth_client(manager, company),
        "director_client": auth_client(director, company),
    }


def _assign_to_project(company, user, project, role="engineer"):
    """Таъиноти лоиҳа — БЕ он корбари лоиҳавӣ ҳеҷ сатрро НАМЕБИНАД.

    Пас аз ``ProjectScopedViewSetMixin`` (ниг.
    ``tests/test_finance_project_scope.py``) хониши молия ду қабат дорад:
    ширкат ВА лоиҳа. Муҳандиси бе ``ConstructionRoleAssignment`` дар доираи
    худ СИФР лоиҳа дорад ва 404 мегирад — ин рафтори ДУРУСТ аст. Ин тест
    матритсаи ИҶОЗАТ-ро месанҷад, на доираро, бинобар ин актёр бояд ба
    лоиҳаи саҳна воқеан таъин шуда бошад.
    """
    from apps.construction.models import ConstructionRoleAssignment

    return ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=user, role=role
    )


# =============================================================================
# Сохтан ва ҳисоби СЕРВЕР
# =============================================================================
def test_change_order_create_allocates_number_and_starts_at_zero(
    make_company, make_user, auth_client
):
    stage = _stage(make_company, make_user, auth_client)

    body = _create(stage["manager_client"], stage["project"])

    assert body["number"].startswith("CO-")
    assert body["status"] == "draft"
    # Бе сатр таъсири молиявӣ сифр аст — тағйироти танҳо-ҷадвалӣ қонунист.
    assert body["cost_impact"] == "0.00"
    assert body["applied_at"] is None
    assert body["is_applied"] is False


def test_cost_impact_is_summed_from_lines_by_server(make_company, make_user, auth_client):
    stage = _stage(make_company, make_user, auth_client)
    code = _cost_code(stage["company"], "02", "Бетон")

    body = _create(
        stage["manager_client"],
        stage["project"],
        lines=[
            _line(code, quantity="10.000", unit_rate="2000.0000"),
            # Сатри ЯКЛУХТ: миқдор нест -> нархи воҳид худи маблағ аст.
            _line(code, quantity=None, unit_rate="5000.0000", description="Яклухт"),
        ],
    )

    assert sorted(line["amount"] for line in body["lines"]) == ["20000.00", "5000.00"]
    assert body["cost_impact"] == "25000.00"


def test_client_supplied_cost_impact_never_reaches_the_document(
    make_company, make_user, auth_client
):
    """Қимати клиент майдон надорад — сервер онро аз сатрҳо мебарорад."""
    stage = _stage(make_company, make_user, auth_client)
    code = _cost_code(stage["company"], "02")

    body = _create(
        stage["manager_client"],
        stage["project"],
        cost_impact="999999.00",
        lines=[_line(code, quantity="1.000", unit_rate="1000.0000")],
    )

    assert body["cost_impact"] == "1000.00"
    assert ChangeOrder.objects.get(pk=body["id"]).cost_impact == Decimal("1000.00")


def test_negative_unit_rate_yields_negative_cost_impact(make_company, make_user, auth_client):
    stage = _stage(make_company, make_user, auth_client)
    code = _cost_code(stage["company"], "02")

    body = _create(
        stage["manager_client"],
        stage["project"],
        lines=[_line(code, quantity="4.000", unit_rate="-2500.0000")],
    )

    assert body["cost_impact"] == "-10000.00"


def test_change_order_requires_reason(make_company, make_user, auth_client):
    stage = _stage(make_company, make_user, auth_client)

    response = stage["manager_client"].post(
        CHANGE_ORDERS_URL, _payload(stage["project"], reason=""), format="json"
    )
    assert response.status_code == 400, response.data


def test_change_order_rejects_contract_of_another_project(make_company, make_user, auth_client):
    stage = _stage(make_company, make_user, auth_client)
    other_project = _project(stage["company"], code="PRJ2", name="Лоиҳаи дуюм")
    foreign = _contract(
        stage["company"], other_project, author_membership=stage["manager_membership"]
    )

    response = stage["manager_client"].post(
        CHANGE_ORDERS_URL,
        _payload(stage["project"], contract=str(foreign.pk)),
        format="json",
    )
    assert response.status_code == 400, response.data
    assert response.json()["error"]["details"]["reason"] == "cross_project"


def test_change_order_line_rejects_wbs_node_of_another_project(
    make_company, make_user, auth_client
):
    stage = _stage(make_company, make_user, auth_client)
    other_project = _project(stage["company"], code="PRJ2", name="Лоиҳаи дуюм")
    node = WorkBreakdownNode.objects.create(
        company=stage["company"], project=other_project, code="WBS-1", name="Гиреҳи бегона"
    )
    code = _cost_code(stage["company"], "02")
    created = _create(stage["manager_client"], stage["project"])

    response = stage["manager_client"].post(
        CO_LINES_URL,
        {
            "change_order": created["id"],
            "cost_code": str(code.pk),
            "unit_rate": "1000.0000",
            "wbs_node": str(node.pk),
        },
        format="json",
    )
    assert response.status_code == 400, response.data
    assert response.json()["error"]["details"]["field"] == "wbs_node"


def test_change_order_cross_tenant_project_is_not_found(make_company, make_user, auth_client):
    stage = _stage(make_company, make_user, auth_client)
    other, _other_owner, _ = make_company(name="Дигар ҶДММ", slug="digar-co")
    foreign_project = _project(other, code="OTH")

    response = stage["manager_client"].post(
        CHANGE_ORDERS_URL, _payload(foreign_project), format="json"
    )
    assert response.status_code == 404, response.data


def test_lines_cannot_be_added_after_submit(make_company, make_user, auth_client):
    stage = _stage(make_company, make_user, auth_client)
    code = _cost_code(stage["company"], "02")
    created = _create(stage["manager_client"], stage["project"])
    submitted = _run(stage["manager_client"], created["id"], "submit", created["row_version"])
    assert submitted.status_code == 200, submitted.data

    response = stage["manager_client"].post(
        CO_LINES_URL,
        {"change_order": created["id"], "cost_code": str(code.pk), "unit_rate": "500.0000"},
        format="json",
    )
    assert response.status_code == 422, response.data
    assert response.json()["error"]["details"]["reason"] == "change_order_not_editable"


# =============================================================================
# Буҷети тасдиқшуда — пешшарти ҳатмӣ
# =============================================================================
def test_submit_without_approved_budget_requires_budget_approval(
    make_company, make_user, auth_client
):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)  # буҷети тасдиқшуда НЕСТ
    client = auth_client(manager, company)
    created = _create(client, project)

    response = _run(client, created["id"], "submit", created["row_version"])
    assert response.status_code == 422, response.data
    assert response.json()["error"]["code"] == "budget_approval_required"
    assert response.json()["error"]["details"]["reason"] == "no_approved_budget"


# =============================================================================
# Lifecycle
# =============================================================================
def test_full_lifecycle_from_draft_to_implemented(make_company, make_user, auth_client):
    stage = _stage(make_company, make_user, auth_client)
    code = _cost_code(stage["company"], "02")
    approved = _approved_co(
        stage["manager_client"],
        stage["director_client"],
        stage["project"],
        lines=[_line(code, quantity="10.000", unit_rate="2500.0000")],
    )
    assert approved["status"] == "approved"
    assert approved["approved_by"] is not None

    applied = _run(stage["director_client"], approved["id"], "apply", approved["row_version"])
    assert applied.status_code == 200, applied.data
    assert applied.data["status"] == "implemented"
    assert applied.data["applied_at"] is not None
    assert applied.data["is_applied"] is True


def test_apply_runs_exactly_once_and_repeat_is_conflict(make_company, make_user, auth_client):
    """*** ТЕСТИ МАРКАЗИИ 7.8 *** — пул ЯК бор ҳаракат мекунад."""
    stage = _stage(make_company, make_user, auth_client)
    code = _cost_code(stage["company"], "02")
    approved = _approved_co(
        stage["manager_client"],
        stage["director_client"],
        stage["project"],
        lines=[_line(code, quantity="10.000", unit_rate="2500.0000")],
    )

    first = _run(stage["director_client"], approved["id"], "apply", approved["row_version"])
    assert first.status_code == 200, first.data

    repeat = _run(stage["director_client"], approved["id"], "apply", first.data["row_version"])
    assert repeat.status_code == 409, repeat.data
    assert repeat.json()["error"]["code"] == "change_order_already_applied"

    budget = ProjectBudget.objects.get(pk=stage["budget"].pk)
    # Ҳатто пас аз даъвати дуюм — маҳз ЯК маротиба.
    assert budget.approved_changes_total == Decimal("25000.00")
    assert (
        ChangeOrderImpact.objects.filter(
            change_order_id=approved["id"], target_type="budget"
        ).count()
        == 1
    )


def test_apply_keeps_original_budget_and_exposes_current_total(
    make_company, make_user, auth_client
):
    stage = _stage(make_company, make_user, auth_client)
    code = _cost_code(stage["company"], "02")
    approved = _approved_co(
        stage["manager_client"],
        stage["director_client"],
        stage["project"],
        lines=[_line(code, quantity="10.000", unit_rate="2500.0000")],
    )
    applied = _run(stage["director_client"], approved["id"], "apply", approved["row_version"])
    assert applied.status_code == 200, applied.data

    shown = stage["manager_client"].get(f"{BUDGETS_URL}{stage['budget'].pk}/")
    assert shown.status_code == 200, shown.data
    # Буҷети АСЛӢ даст нахӯрдааст…
    assert shown.data["total_budget"] == "100000.00"
    assert shown.data["original_total"] == "100000.00"
    # …ва буҷети ҶОРӢ = аслӣ + тағйирот.
    assert shown.data["approved_changes_total"] == "25000.00"
    assert shown.data["current_total"] == "125000.00"


def test_apply_records_budget_impact_with_before_and_after(make_company, make_user, auth_client):
    stage = _stage(make_company, make_user, auth_client)
    code = _cost_code(stage["company"], "02")
    approved = _approved_co(
        stage["manager_client"],
        stage["director_client"],
        stage["project"],
        lines=[_line(code, quantity="10.000", unit_rate="2500.0000")],
    )
    _run(stage["director_client"], approved["id"], "apply", approved["row_version"])

    impact = ChangeOrderImpact.objects.get(change_order_id=approved["id"], target_type="budget")
    assert impact.target_id == stage["budget"].pk
    assert impact.amount_before == Decimal("100000.00")
    assert impact.amount_after == Decimal("125000.00")
    assert impact.delta == Decimal("25000.00")


def test_negative_change_order_reduces_current_budget(make_company, make_user, auth_client):
    stage = _stage(make_company, make_user, auth_client)
    code = _cost_code(stage["company"], "02")
    approved = _approved_co(
        stage["manager_client"],
        stage["director_client"],
        stage["project"],
        lines=[_line(code, quantity="4.000", unit_rate="-2500.0000")],
        reason="Як боби корҳо аз ҳаҷм бароварда шуд.",
    )
    applied = _run(stage["director_client"], approved["id"], "apply", approved["row_version"])
    assert applied.status_code == 200, applied.data

    budget = ProjectBudget.objects.get(pk=stage["budget"].pk)
    assert budget.approved_changes_total == Decimal("-10000.00")
    assert budget.original_total == Decimal("100000.00")
    assert budget.current_total == Decimal("90000.00")


def test_apply_is_blocked_when_current_budget_would_go_negative(
    make_company, make_user, auth_client
):
    stage = _stage(make_company, make_user, auth_client, budget_amount="10000.00")
    code = _cost_code(stage["company"], "02")
    approved = _approved_co(
        stage["manager_client"],
        stage["director_client"],
        stage["project"],
        lines=[_line(code, quantity="1.000", unit_rate="-50000.0000")],
        reason="Камкунии аз ҳад зиёд.",
    )

    response = _run(stage["director_client"], approved["id"], "apply", approved["row_version"])
    assert response.status_code == 422, response.data
    assert response.json()["error"]["code"] == "budget_total_invalid"
    assert ProjectBudget.objects.get(pk=stage["budget"].pk).approved_changes_total == Decimal(
        "0.00"
    )


# =============================================================================
# Шартнома ва ӯҳдадорӣ
# =============================================================================
def test_apply_creates_contract_revision_and_updates_value(make_company, make_user, auth_client):
    stage = _stage(make_company, make_user, auth_client)
    contract = _contract(
        stage["company"],
        stage["project"],
        author_membership=stage["manager_membership"],
        approver_membership=stage["director_membership"],
    )
    code = _cost_code(stage["company"], "02")
    approved = _approved_co(
        stage["manager_client"],
        stage["director_client"],
        stage["project"],
        contract=str(contract.pk),
        lines=[_line(code, quantity="10.000", unit_rate="2500.0000")],
    )
    applied = _run(stage["director_client"], approved["id"], "apply", approved["row_version"])
    assert applied.status_code == 200, applied.data

    contract.refresh_from_db()
    assert contract.current_value == Decimal("105000.00")
    revision = ContractRevision.objects.get(contract=contract)
    assert revision.value_delta == Decimal("25000.00")
    assert revision.applied is True
    assert approved["number"] in revision.reason


def test_apply_adjusts_the_contract_commitment(make_company, make_user, auth_client):
    stage = _stage(make_company, make_user, auth_client)
    contract = _contract(
        stage["company"],
        stage["project"],
        author_membership=stage["manager_membership"],
        approver_membership=stage["director_membership"],
    )
    code = _cost_code(stage["company"], "02")
    approved = _approved_co(
        stage["manager_client"],
        stage["director_client"],
        stage["project"],
        contract=str(contract.pk),
        lines=[_line(code, quantity="10.000", unit_rate="2500.0000")],
    )
    _run(stage["director_client"], approved["id"], "apply", approved["row_version"])

    commitment = Commitment.objects.get(source_id=contract.pk)
    assert commitment.current_amount == Decimal("105000.00")
    # Манбаъ ҳамон сатр мемонад — ислоҳ, на ӯҳдадории дуюм.
    assert Commitment.objects.filter(source_id=contract.pk).count() == 1


def test_apply_records_one_impact_per_target(make_company, make_user, auth_client):
    stage = _stage(make_company, make_user, auth_client)
    contract = _contract(
        stage["company"],
        stage["project"],
        author_membership=stage["manager_membership"],
        approver_membership=stage["director_membership"],
    )
    code = _cost_code(stage["company"], "02")
    approved = _approved_co(
        stage["manager_client"],
        stage["director_client"],
        stage["project"],
        contract=str(contract.pk),
        lines=[_line(code, quantity="10.000", unit_rate="2500.0000")],
    )
    _run(stage["director_client"], approved["id"], "apply", approved["row_version"])

    impacts = {
        row.target_type: row
        for row in ChangeOrderImpact.objects.filter(change_order_id=approved["id"])
    }
    assert set(impacts) == {"budget", "contract", "commitment"}
    assert impacts["contract"].amount_before == Decimal("80000.00")
    assert impacts["contract"].amount_after == Decimal("105000.00")
    assert impacts["commitment"].amount_before == Decimal("80000.00")
    assert impacts["commitment"].amount_after == Decimal("105000.00")


def test_apply_is_atomic_when_the_contract_step_fails(make_company, make_user, auth_client):
    """Шартномаи ``draft`` revision қабул намекунад — буҷет ҳам нахоҳад тағйир ёфт."""
    stage = _stage(make_company, make_user, auth_client)
    draft_contract = _contract(
        stage["company"],
        stage["project"],
        author_membership=stage["manager_membership"],
    )
    code = _cost_code(stage["company"], "02")
    approved = _approved_co(
        stage["manager_client"],
        stage["director_client"],
        stage["project"],
        contract=str(draft_contract.pk),
        lines=[_line(code, quantity="10.000", unit_rate="2500.0000")],
    )

    response = _run(stage["director_client"], approved["id"], "apply", approved["row_version"])
    assert response.status_code == 422, response.data

    budget = ProjectBudget.objects.get(pk=stage["budget"].pk)
    assert budget.approved_changes_total == Decimal("0.00")
    assert budget.current_total == Decimal("100000.00")
    change_order = ChangeOrder.objects.get(pk=approved["id"])
    assert change_order.status == "approved"
    assert change_order.applied_at is None
    assert ChangeOrderImpact.objects.filter(change_order=change_order).count() == 0
    assert ContractRevision.objects.filter(contract=draft_contract).count() == 0


def test_schedule_only_change_order_leaves_contract_untouched(make_company, make_user, auth_client):
    stage = _stage(make_company, make_user, auth_client)
    contract = _contract(
        stage["company"],
        stage["project"],
        author_membership=stage["manager_membership"],
        approver_membership=stage["director_membership"],
    )
    approved = _approved_co(
        stage["manager_client"],
        stage["director_client"],
        stage["project"],
        contract=str(contract.pk),
        schedule_impact_days=14,
        reason="Тӯли боришот кор 14 рӯз дароз мешавад — пул тағйир намеёбад.",
    )
    applied = _run(stage["director_client"], approved["id"], "apply", approved["row_version"])
    assert applied.status_code == 200, applied.data
    assert applied.data["schedule_impact_days"] == 14

    contract.refresh_from_db()
    assert contract.current_value == Decimal("80000.00")
    assert ContractRevision.objects.filter(contract=contract).count() == 0
    # Танҳо ҳадафи буҷет сабт мешавад — ва он ҳам бе тағйири рақам.
    impacts = list(ChangeOrderImpact.objects.filter(change_order_id=approved["id"]))
    assert [row.target_type for row in impacts] == ["budget"]
    assert impacts[0].amount_before == impacts[0].amount_after


# =============================================================================
# Дарвозаҳои ҳолат ва давра
# =============================================================================
def test_apply_of_draft_change_order_is_rejected(make_company, make_user, auth_client):
    stage = _stage(make_company, make_user, auth_client)
    created = _create(stage["manager_client"], stage["project"])

    response = _run(stage["director_client"], created["id"], "apply", created["row_version"])
    assert response.status_code == 409, response.data
    assert response.json()["error"]["code"] == "invalid_status_transition"
    assert response.json()["error"]["details"]["from"] == "draft"


def test_apply_is_blocked_in_a_locked_financial_period(make_company, make_user, auth_client):
    stage = _stage(make_company, make_user, auth_client)
    code = _cost_code(stage["company"], "02")
    approved = _approved_co(
        stage["manager_client"],
        stage["director_client"],
        stage["project"],
        effective_date=TODAY.isoformat(),
        lines=[_line(code, quantity="1.000", unit_rate="1000.0000")],
    )
    period = services_periods.get_or_create_period(
        stage["company"], year=TODAY.year, month=TODAY.month
    )
    services_periods.lock_period(
        period,
        expected_version=period.row_version,
        actor=stage["director_membership"].user,
    )

    response = _run(stage["director_client"], approved["id"], "apply", approved["row_version"])
    assert response.status_code == 422, response.data
    assert response.json()["error"]["code"] == "finance_period_locked"
    assert ProjectBudget.objects.get(pk=stage["budget"].pk).approved_changes_total == Decimal(
        "0.00"
    )


def test_reject_requires_reason_and_allows_reopen(make_company, make_user, auth_client):
    stage = _stage(make_company, make_user, auth_client)
    created = _create(stage["manager_client"], stage["project"])
    submitted = _run(stage["manager_client"], created["id"], "submit", created["row_version"])

    without_reason = _run(
        stage["director_client"], created["id"], "reject", submitted.data["row_version"]
    )
    assert without_reason.status_code == 400, without_reason.data

    rejected = _run(
        stage["director_client"],
        created["id"],
        "reject",
        submitted.data["row_version"],
        reason="Ҳисоби нархҳо асоснок нест.",
    )
    assert rejected.status_code == 200, rejected.data
    assert rejected.data["status"] == "rejected"

    reopened = _run(stage["manager_client"], created["id"], "reopen", rejected.data["row_version"])
    assert reopened.status_code == 200, reopened.data
    assert reopened.data["status"] == "draft"


def test_cancel_requires_reason_and_implemented_cannot_be_cancelled(
    make_company, make_user, auth_client
):
    stage = _stage(make_company, make_user, auth_client)
    code = _cost_code(stage["company"], "02")
    created = _create(stage["manager_client"], stage["project"])

    without_reason = _run(stage["manager_client"], created["id"], "cancel", created["row_version"])
    assert without_reason.status_code == 400, without_reason.data

    cancelled = _run(
        stage["manager_client"],
        created["id"],
        "cancel",
        created["row_version"],
        reason="Фармоишгар даст кашид.",
    )
    assert cancelled.status_code == 200, cancelled.data
    assert cancelled.data["status"] == "cancelled"

    approved = _approved_co(
        stage["manager_client"],
        stage["director_client"],
        stage["project"],
        lines=[_line(code, quantity="1.000", unit_rate="1000.0000")],
    )
    applied = _run(stage["director_client"], approved["id"], "apply", approved["row_version"])
    assert applied.status_code == 200, applied.data

    late = _run(
        stage["manager_client"],
        approved["id"],
        "cancel",
        applied.data["row_version"],
        reason="Дер шуд",
    )
    assert late.status_code == 409, late.data
    assert late.json()["error"]["details"]["allowed"] == []


def test_self_approval_is_blocked(make_company, make_user, auth_client):
    """Директор ҳуҷҷати ХУДРО тасдиқ карда наметавонад (танзимоти пешфарз)."""
    company, _owner, owner_membership = make_company()
    director = make_user()
    director_membership = _member(company, director, role="director")
    project = _project(company)
    _approved_budget(
        company,
        project,
        author_membership=owner_membership,
        approver_membership=director_membership,
    )
    client = auth_client(director, company)
    created = _create(client, project)
    submitted = _run(client, created["id"], "submit", created["row_version"])

    response = _run(client, created["id"], "approve", submitted.data["row_version"])
    assert response.status_code == 422, response.data
    assert response.json()["error"]["details"]["reason"] == "self_approval_forbidden"


# =============================================================================
# Иҷозат, tenant, version ва audit
# =============================================================================
def test_change_order_permission_matrix(make_company, make_user, auth_client):
    stage = _stage(make_company, make_user, auth_client)
    engineer = make_user()
    _member(stage["company"], engineer, role="engineer")
    _assign_to_project(stage["company"], engineer, stage["project"])
    engineer_client = auth_client(engineer, stage["company"])

    denied = engineer_client.post(CHANGE_ORDERS_URL, _payload(stage["project"]), format="json")
    assert denied.status_code == 403, denied.data

    created = _create(stage["manager_client"], stage["project"])
    assert engineer_client.get(f"{CHANGE_ORDERS_URL}{created['id']}/").status_code == 200

    submitted = _run(stage["manager_client"], created["id"], "submit", created["row_version"])
    # Муҳосиб ҳуҷҷат месозад, вале ТАСДИҚ намекунад.
    approve_denied = _run(
        stage["manager_client"], created["id"], "approve", submitted.data["row_version"]
    )
    assert approve_denied.status_code == 403, approve_denied.data

    approved = _run(
        stage["director_client"], created["id"], "approve", submitted.data["row_version"]
    )
    assert approved.status_code == 200, approved.data

    # ТАТБИҚ пулро ҳаракат медиҳад — ваколати тасдиқ мехоҳад, на manage.
    apply_denied = _run(
        stage["manager_client"], created["id"], "apply", approved.data["row_version"]
    )
    assert apply_denied.status_code == 403, apply_denied.data

    applied = _run(stage["director_client"], created["id"], "apply", approved.data["row_version"])
    assert applied.status_code == 200, applied.data


def test_change_order_is_isolated_between_tenants(make_company, make_user, auth_client):
    stage = _stage(make_company, make_user, auth_client)
    other, _other_owner, _ = make_company(name="Дигар ҶДММ", slug="digar-co-2")
    outsider = make_user()
    _member(other, outsider)
    created = _create(stage["manager_client"], stage["project"])

    outsider_client = auth_client(outsider, other)
    assert outsider_client.get(f"{CHANGE_ORDERS_URL}{created['id']}/").status_code == 404
    assert outsider_client.get(CHANGE_ORDERS_URL).data["count"] == 0
    stolen = _run(outsider_client, created["id"], "submit", created["row_version"])
    assert stolen.status_code == 404, stolen.data


def test_change_order_stale_version_is_conflict(make_company, make_user, auth_client):
    stage = _stage(make_company, make_user, auth_client)
    created = _create(stage["manager_client"], stage["project"])

    first = stage["manager_client"].patch(
        f"{CHANGE_ORDERS_URL}{created['id']}/",
        {"title": "Номи нав", "expected_version": created["row_version"]},
        format="json",
    )
    assert first.status_code == 200, first.data

    stale = stage["manager_client"].patch(
        f"{CHANGE_ORDERS_URL}{created['id']}/",
        {"title": "Номи кӯҳна", "expected_version": created["row_version"]},
        format="json",
    )
    assert stale.status_code == 409
    assert stale.json()["error"]["code"] == "stale_version"


def test_change_order_destroy_only_in_draft(make_company, make_user, auth_client):
    stage = _stage(make_company, make_user, auth_client)
    code = _cost_code(stage["company"], "02")
    approved = _approved_co(
        stage["manager_client"],
        stage["director_client"],
        stage["project"],
        lines=[_line(code, quantity="1.000", unit_rate="1000.0000")],
    )

    denied = stage["manager_client"].delete(
        f"{CHANGE_ORDERS_URL}{approved['id']}/",
        {"expected_version": approved["row_version"]},
        format="json",
    )
    assert denied.status_code == 422, denied.data

    draft = _create(stage["manager_client"], stage["project"])
    removed = stage["manager_client"].delete(
        f"{CHANGE_ORDERS_URL}{draft['id']}/",
        {"expected_version": draft["row_version"]},
        format="json",
    )
    assert removed.status_code == 204
    assert ChangeOrder.objects.filter(pk=draft["id"]).count() == 0


def test_impact_registry_is_read_only(make_company, make_user, auth_client):
    stage = _stage(make_company, make_user, auth_client)
    code = _cost_code(stage["company"], "02")
    approved = _approved_co(
        stage["manager_client"],
        stage["director_client"],
        stage["project"],
        lines=[_line(code, quantity="1.000", unit_rate="1000.0000")],
    )
    _run(stage["director_client"], approved["id"], "apply", approved["row_version"])

    listed = stage["manager_client"].get(f"{CO_IMPACTS_URL}?change_order={approved['id']}")
    assert listed.status_code == 200, listed.data
    assert listed.data["count"] == 1

    forged = stage["director_client"].post(
        CO_IMPACTS_URL,
        {
            "change_order": approved["id"],
            "target_type": "budget",
            "target_id": str(stage["budget"].pk),
            "amount_before": "0.00",
            "amount_after": "999999.00",
        },
        format="json",
    )
    # POST handler нест ва action ба калиди ``default``-и «ҳеҷ кас надорад»
    # меафтад — санҷиши иҷозат пеш аз routing-и метод меравад, пас 403.
    assert forged.status_code == 403, forged.data
    assert ChangeOrderImpact.objects.filter(change_order_id=approved["id"]).count() == 1


def test_impact_row_refuses_content_update(make_company, make_user, auth_client):
    stage = _stage(make_company, make_user, auth_client)
    code = _cost_code(stage["company"], "02")
    approved = _approved_co(
        stage["manager_client"],
        stage["director_client"],
        stage["project"],
        lines=[_line(code, quantity="1.000", unit_rate="1000.0000")],
    )
    _run(stage["director_client"], approved["id"], "apply", approved["row_version"])

    impact = ChangeOrderImpact.objects.get(change_order_id=approved["id"], target_type="budget")
    impact.amount_after = Decimal("999999.00")
    with pytest.raises(err.BusinessRuleViolation) as caught:
        impact.save(update_fields=["amount_after"])
    assert caught.value.details["reason"] == "impact_immutable"


def test_every_step_of_the_change_order_is_audited(make_company, make_user, auth_client):
    stage = _stage(make_company, make_user, auth_client)
    contract = _contract(
        stage["company"],
        stage["project"],
        author_membership=stage["manager_membership"],
        approver_membership=stage["director_membership"],
    )
    code = _cost_code(stage["company"], "02")
    approved = _approved_co(
        stage["manager_client"],
        stage["director_client"],
        stage["project"],
        contract=str(contract.pk),
        lines=[_line(code, quantity="10.000", unit_rate="2500.0000")],
    )
    _run(stage["director_client"], approved["id"], "apply", approved["row_version"])

    actions = set(
        AuditEvent.objects.filter(company=stage["company"], entity_id=approved["id"]).values_list(
            "action", flat=True
        )
    )
    assert "finance_change_order.created" in actions
    assert "finance_change_order.status_changed" in actions
    assert "finance_change_order.applied" in actions
    # Занҷири поёнӣ низ сабти худро мемонад.
    contract_actions = set(
        AuditEvent.objects.filter(
            company=stage["company"], entity_type="finance_project_contract"
        ).values_list("action", flat=True)
    )
    assert "finance_project_contract.revised" in contract_actions


def test_summary_reports_server_totals(make_company, make_user, auth_client):
    stage = _stage(make_company, make_user, auth_client)
    code = _cost_code(stage["company"], "02")
    approved = _approved_co(
        stage["manager_client"],
        stage["director_client"],
        stage["project"],
        schedule_impact_days=7,
        lines=[_line(code, quantity="10.000", unit_rate="2500.0000")],
    )
    _run(stage["director_client"], approved["id"], "apply", approved["row_version"])

    summary = stage["manager_client"].get(f"{CHANGE_ORDERS_URL}{approved['id']}/summary/")
    assert summary.status_code == 200, summary.data
    assert summary.data["lines_total"] == "25000.00"
    assert summary.data["cost_impact"] == "25000.00"
    assert summary.data["schedule_impact_days"] == 7
    assert summary.data["applied"] is True
    assert summary.data["budget_original_total"] == "100000.00"
    assert summary.data["budget_current_total"] == "125000.00"


def test_line_update_recomputes_cost_impact(make_company, make_user, auth_client):
    stage = _stage(make_company, make_user, auth_client)
    code = _cost_code(stage["company"], "02")
    created = _create(
        stage["manager_client"],
        stage["project"],
        lines=[_line(code, quantity="10.000", unit_rate="2500.0000")],
    )
    line = created["lines"][0]

    patched = stage["manager_client"].patch(
        f"{CO_LINES_URL}{line['id']}/",
        {"quantity": "4.000", "expected_version": line["row_version"]},
        format="json",
    )
    assert patched.status_code == 200, patched.data
    assert patched.data["amount"] == "10000.00"
    assert ChangeOrder.objects.get(pk=created["id"]).cost_impact == Decimal("10000.00")

    removed = stage["manager_client"].delete(
        f"{CO_LINES_URL}{line['id']}/",
        {"expected_version": patched.data["row_version"]},
        format="json",
    )
    assert removed.status_code == 204
    assert ChangeOrder.objects.get(pk=created["id"]).cost_impact == Decimal("0.00")
    assert ChangeOrderLine.objects.filter(change_order_id=created["id"]).count() == 0


def test_two_change_orders_accumulate_on_the_same_budget(make_company, make_user, auth_client):
    stage = _stage(make_company, make_user, auth_client)
    code = _cost_code(stage["company"], "02")

    first = _approved_co(
        stage["manager_client"],
        stage["director_client"],
        stage["project"],
        lines=[_line(code, quantity="10.000", unit_rate="2500.0000")],
    )
    _run(stage["director_client"], first["id"], "apply", first["row_version"])

    second = _approved_co(
        stage["manager_client"],
        stage["director_client"],
        stage["project"],
        title="Тағйироти дуюм",
        lines=[_line(code, quantity="2.000", unit_rate="-5000.0000")],
    )
    _run(stage["director_client"], second["id"], "apply", second["row_version"])

    budget = ProjectBudget.objects.get(pk=stage["budget"].pk)
    assert budget.original_total == Decimal("100000.00")
    assert budget.approved_changes_total == Decimal("15000.00")
    assert budget.current_total == Decimal("115000.00")
    assert ChangeOrderImpact.objects.filter(target_id=budget.pk).count() == 2
