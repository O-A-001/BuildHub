"""Phase 6.7 (Agent G) — додан, истеъмол, баргардонӣ ва партов.

Ҳамон қарордоди ``test_warehouse_receiving``: ROOT_URLCONF-и воқеӣ, бе
``pytest.mark.urls``. Тамаркуз: FEFO, инвариантҳои миқдорӣ, quarantine,
double-issue ва матритсаи иҷозатҳо.
"""

from __future__ import annotations

from datetime import date
from decimal import Decimal

import pytest

from apps.common import exceptions as err
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.warehouse import services_issues, services_stock
from apps.warehouse.models_catalog import Material, UnitOfMeasure
from apps.warehouse.models_issues import (
    MaterialConsumption,
    MaterialIssue,
    MaterialReturn,
    MaterialWaste,
)
from apps.warehouse.models_stock import (
    StockBatch,
    StockItem,
    StockMovement,
    StockReservation,
    Warehouse,
)

pytestmark = [pytest.mark.django_db]

ISSUES_URL = "/api/v1/warehouse/material-issues/"
CONSUMPTIONS_URL = "/api/v1/warehouse/material-consumptions/"
RETURNS_URL = "/api/v1/warehouse/material-returns/"
WASTES_URL = "/api/v1/warehouse/material-wastes/"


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


def _project(company, code="PRJ-1"):
    return Project.objects.create(
        company=company,
        name=f"Лоиҳа {code}",
        code=code,
        slug=f"{code.lower()}-{company.slug}",
        status=Project.Status.ACTIVE,
    )


def _stock(company, actor, warehouse, material, quantity, *, batch=None):
    """Захираи ибтидоӣ тавассути receipt-и воқеӣ — на таҳрири мустақим."""
    movement = services_stock.create_movement(
        company,
        actor=actor,
        movement_type="receipt",
        warehouse=warehouse,
        lines=[
            {
                "material": material,
                "quantity": Decimal(str(quantity)),
                "unit": material.base_unit,
                "batch": batch,
            }
        ],
    )
    return services_stock.post_movement(
        movement, actor=actor, expected_version=movement.row_version
    )


def _issue(company, actor, warehouse, project, material, quantity, **kwargs):
    return services_issues.create_issue(
        company,
        actor=actor,
        warehouse=warehouse,
        project=project,
        lines=[
            {"material": material, "quantity": Decimal(str(quantity)), "unit": material.base_unit}
        ],
        **kwargs,
    )


def _issued(company, actor, warehouse, project, material, quantity, **kwargs) -> MaterialIssue:
    issue = _issue(company, actor, warehouse, project, material, quantity, **kwargs)
    issue = services_issues.submit_issue(issue, actor=actor, expected_version=issue.row_version)
    issue = services_issues.approve_issue(issue, actor=actor, expected_version=issue.row_version)
    return services_issues.issue_materials(issue, actor=actor, expected_version=issue.row_version)


def _on_hand(warehouse, material) -> Decimal:
    return sum(
        (
            item.quantity_on_hand
            for item in StockItem.objects.filter(warehouse=warehouse, material=material)
        ),
        Decimal("0"),
    )


@pytest.fixture
def issue_env(make_company):
    company, owner, _ = make_company()
    material = _material(company, _unit(company))
    warehouse = _warehouse(company)
    project = _project(company)
    _stock(company, owner, warehouse, material, "100")
    return company, owner, material, warehouse, project


# =============================================================================
# Флоу: сохтан -> submit -> approve -> issue
# =============================================================================
def test_create_issue_allocates_iss_number(issue_env):
    company, owner, material, warehouse, project = issue_env
    issue = _issue(company, owner, warehouse, project, material, "30")
    assert issue.number.startswith("ISS-")
    assert issue.status == MaterialIssue.Status.DRAFT
    assert issue.lines.get().issued_quantity == Decimal("0")


def test_issue_flow_reduces_stock_and_marks_issued(issue_env):
    company, owner, material, warehouse, project = issue_env
    issue = _issued(company, owner, warehouse, project, material, "30")
    assert issue.status == MaterialIssue.Status.ISSUED
    assert issue.movement.movement_type == StockMovement.MovementType.ISSUE
    assert issue.movement.status == StockMovement.Status.POSTED
    assert issue.lines.get().issued_quantity == Decimal("30")
    assert _on_hand(warehouse, material) == Decimal("70.000")


def test_issue_insufficient_stock_raises_domain_error(issue_env):
    company, owner, material, warehouse, project = issue_env
    issue = _issue(company, owner, warehouse, project, material, "150")
    issue = services_issues.submit_issue(issue, actor=owner, expected_version=issue.row_version)
    issue = services_issues.approve_issue(issue, actor=owner, expected_version=issue.row_version)
    with pytest.raises(err.MaterialIssueInsufficientStock) as excinfo:
        services_issues.issue_materials(issue, actor=owner, expected_version=issue.row_version)
    assert excinfo.value.details["available"] == "100.000"
    # Ҳеҷ чиз дода нашуд — баланс дар ҷояш.
    assert _on_hand(warehouse, material) == Decimal("100.000")
    issue.refresh_from_db()
    assert issue.status == MaterialIssue.Status.APPROVED


def test_double_issue_conflicts(issue_env):
    company, owner, material, warehouse, project = issue_env
    issue = _issued(company, owner, warehouse, project, material, "30")
    with pytest.raises(err.InvalidStatusTransition):
        services_issues.issue_materials(issue, actor=owner, expected_version=issue.row_version)
    assert _on_hand(warehouse, material) == Decimal("70.000")


def test_issue_only_from_approved(issue_env):
    company, owner, material, warehouse, project = issue_env
    issue = _issue(company, owner, warehouse, project, material, "10")
    with pytest.raises(err.InvalidStatusTransition):
        services_issues.issue_materials(issue, actor=owner, expected_version=issue.row_version)


# =============================================================================
# FEFO
# =============================================================================
def test_fefo_picks_nearest_expiry_first(make_company):
    company, owner, _ = make_company()
    material = _material(company, _unit(company), batch_tracked=True)
    warehouse = _warehouse(company)
    project = _project(company)
    late = StockBatch.objects.create(
        company=company, material=material, batch_number="LATE", expiry_date=date(2027, 6, 1)
    )
    soon = StockBatch.objects.create(
        company=company, material=material, batch_number="SOON", expiry_date=date(2026, 9, 1)
    )
    _stock(company, owner, warehouse, material, "5", batch=late)
    _stock(company, owner, warehouse, material, "5", batch=soon)

    _issued(company, owner, warehouse, project, material, "6")
    # Аввал SOON пурра холӣ мешавад, баъд LATE.
    assert StockItem.objects.get(warehouse=warehouse, batch=soon).quantity_on_hand == Decimal("0")
    assert StockItem.objects.get(warehouse=warehouse, batch=late).quantity_on_hand == Decimal("4")


def test_fefo_skips_quarantine_batches(make_company):
    company, owner, _ = make_company()
    material = _material(company, _unit(company), batch_tracked=True)
    warehouse = _warehouse(company)
    project = _project(company)
    quarantined = StockBatch.objects.create(
        company=company,
        material=material,
        batch_number="QRN",
        expiry_date=date(2026, 9, 1),
        quality_status=StockBatch.QualityStatus.QUARANTINE,
    )
    ok_batch = StockBatch.objects.create(
        company=company, material=material, batch_number="OK", expiry_date=date(2027, 1, 1)
    )
    _stock(company, owner, warehouse, material, "10", batch=quarantined)
    _stock(company, owner, warehouse, material, "5", batch=ok_batch)

    # 5-и ok мерасад; quarantine ҳатто бо expiry-и наздиктар дода намешавад.
    _issued(company, owner, warehouse, project, material, "5")
    assert StockItem.objects.get(warehouse=warehouse, batch=quarantined).quantity_on_hand == (
        Decimal("10")
    )
    # Танҳо quarantine монд — дархости нав норасоӣ мегирад.
    issue = _issue(company, owner, warehouse, project, material, "1")
    issue = services_issues.submit_issue(issue, actor=owner, expected_version=issue.row_version)
    issue = services_issues.approve_issue(issue, actor=owner, expected_version=issue.row_version)
    with pytest.raises(err.MaterialIssueInsufficientStock):
        services_issues.issue_materials(issue, actor=owner, expected_version=issue.row_version)


def test_issue_with_reservation_uses_reserved_stock(issue_env):
    company, owner, material, warehouse, project = issue_env
    reservation = services_stock.reserve(
        warehouse, material, Decimal("30"), project=project, actor=owner
    )
    # Бе банд танҳо 70 дастрас аст.
    other = _issue(company, owner, warehouse, project, material, "80")
    other = services_issues.submit_issue(other, actor=owner, expected_version=other.row_version)
    other = services_issues.approve_issue(other, actor=owner, expected_version=other.row_version)
    with pytest.raises(err.MaterialIssueInsufficientStock):
        services_issues.issue_materials(other, actor=owner, expected_version=other.row_version)

    # Бо банд — 30-и бандшуда маҳз ба ҳамин ҳуҷҷат меравад.
    issued = _issued(company, owner, warehouse, project, material, "30", reservation=reservation)
    assert issued.status == MaterialIssue.Status.ISSUED
    reservation.refresh_from_db()
    assert reservation.status == StockReservation.Status.RELEASED
    assert _on_hand(warehouse, material) == Decimal("70.000")


# =============================================================================
# Истеъмол
# =============================================================================
def test_consumption_within_issued_and_exceeds_rejected(issue_env):
    company, owner, material, warehouse, project = issue_env
    issue = _issued(company, owner, warehouse, project, material, "30")
    line = issue.lines.get()
    consumption = services_issues.create_consumption(
        issue, actor=owner, lines=[{"issue_line": line, "quantity": Decimal("20")}]
    )
    assert consumption.status == MaterialConsumption.Status.DRAFT
    # 20 + 15 > 30 — ҳатто истеъмоли draft ҳисоб мешавад.
    with pytest.raises(err.MaterialConsumptionExceedsIssued) as excinfo:
        services_issues.create_consumption(
            issue, actor=owner, lines=[{"issue_line": line, "quantity": Decimal("15")}]
        )
    assert Decimal(excinfo.value.details["remaining"]) == Decimal("10")


def test_consumption_submit_approve_flow_and_immutability(issue_env):
    company, owner, material, warehouse, project = issue_env
    issue = _issued(company, owner, warehouse, project, material, "30")
    consumption = services_issues.create_consumption(
        issue, actor=owner, lines=[{"issue_line": issue.lines.get(), "quantity": Decimal("10")}]
    )
    submitted = services_issues.submit_consumption(
        consumption, actor=owner, expected_version=consumption.row_version
    )
    approved = services_issues.approve_consumption(
        submitted, actor=owner, expected_version=submitted.row_version
    )
    assert approved.status == MaterialConsumption.Status.APPROVED
    assert approved.approved_by == owner
    # approved ҳолати ниҳоист — дубора approve/submit намешавад.
    with pytest.raises(err.InvalidStatusTransition):
        services_issues.approve_consumption(
            approved, actor=owner, expected_version=approved.row_version
        )
    with pytest.raises(err.InvalidStatusTransition):
        services_issues.submit_consumption(
            approved, actor=owner, expected_version=approved.row_version
        )


def test_consumption_requires_issued_document(issue_env):
    company, owner, material, warehouse, project = issue_env
    issue = _issue(company, owner, warehouse, project, material, "10")
    with pytest.raises(err.BusinessRuleViolation):
        services_issues.create_consumption(
            issue, actor=owner, lines=[{"issue_line": issue.lines.get(), "quantity": Decimal("1")}]
        )


# =============================================================================
# Баргардонӣ ба анбор
# =============================================================================
def test_return_capped_by_remaining(issue_env):
    company, owner, material, warehouse, project = issue_env
    issue = _issued(company, owner, warehouse, project, material, "30")
    line = issue.lines.get()
    services_issues.create_consumption(
        issue, actor=owner, lines=[{"issue_line": line, "quantity": Decimal("20")}]
    )
    with pytest.raises(err.MaterialReturnInvalid) as excinfo:
        services_issues.create_material_return(
            issue,
            actor=owner,
            warehouse=warehouse,
            lines=[{"issue_line": line, "quantity": Decimal("11")}],
        )
    assert Decimal(excinfo.value.details["remaining"]) == Decimal("10")


def test_return_receive_restores_stock(issue_env):
    company, owner, material, warehouse, project = issue_env
    issue = _issued(company, owner, warehouse, project, material, "30")
    line = issue.lines.get()
    material_return = services_issues.create_material_return(
        issue,
        actor=owner,
        warehouse=warehouse,
        lines=[{"issue_line": line, "quantity": Decimal("10")}],
    )
    approved = services_issues.approve_material_return(
        material_return, actor=owner, expected_version=material_return.row_version
    )
    received = services_issues.receive_material_return(
        approved, actor=owner, expected_version=approved.row_version
    )
    assert received.status == MaterialReturn.Status.RECEIVED
    assert received.movement.movement_type == StockMovement.MovementType.RETURN_TO_WAREHOUSE
    assert _on_hand(warehouse, material) == Decimal("80.000")
    line.refresh_from_db()
    assert line.returned_quantity == Decimal("10")
    issue.refresh_from_db()
    assert issue.status == MaterialIssue.Status.PARTIALLY_RETURNED


def test_damaged_return_goes_to_quarantine(issue_env):
    company, owner, material, warehouse, project = issue_env
    issue = _issued(company, owner, warehouse, project, material, "30")
    line = issue.lines.get()
    material_return = services_issues.create_material_return(
        issue,
        actor=owner,
        warehouse=warehouse,
        condition=MaterialReturn.Condition.DAMAGED,
        lines=[{"issue_line": line, "quantity": Decimal("5")}],
    )
    approved = services_issues.approve_material_return(
        material_return, actor=owner, expected_version=material_return.row_version
    )
    services_issues.receive_material_return(
        approved, actor=owner, expected_version=approved.row_version
    )
    quarantine = StockBatch.objects.get(
        company=company, material=material, quality_status=StockBatch.QualityStatus.QUARANTINE
    )
    item = StockItem.objects.get(warehouse=warehouse, material=material, batch=quarantine)
    assert item.quantity_on_hand == Decimal("5.000")
    # Маводи вайроншуда дар FEFO иштирок намекунад: 70 холис + 5 quarantine,
    # дархости 71 норасоӣ мегирад.
    fresh = _issue(company, owner, warehouse, project, material, "71")
    fresh = services_issues.submit_issue(fresh, actor=owner, expected_version=fresh.row_version)
    fresh = services_issues.approve_issue(fresh, actor=owner, expected_version=fresh.row_version)
    with pytest.raises(err.MaterialIssueInsufficientStock):
        services_issues.issue_materials(fresh, actor=owner, expected_version=fresh.row_version)


def test_return_and_consumption_share_the_same_budget(issue_env):
    company, owner, material, warehouse, project = issue_env
    issue = _issued(company, owner, warehouse, project, material, "30")
    line = issue.lines.get()
    services_issues.create_material_return(
        issue,
        actor=owner,
        warehouse=warehouse,
        lines=[{"issue_line": line, "quantity": Decimal("10")}],
    )
    # Баргардонии ваъдашуда (ҳатто draft) буҷети истеъмолро кам мекунад.
    with pytest.raises(err.MaterialConsumptionExceedsIssued):
        services_issues.create_consumption(
            issue, actor=owner, lines=[{"issue_line": line, "quantity": Decimal("25")}]
        )


# =============================================================================
# Партов
# =============================================================================
def test_waste_requires_reason(issue_env):
    company, owner, material, warehouse, _ = issue_env
    with pytest.raises(err.ValidationError):
        services_issues.create_waste(
            company,
            actor=owner,
            warehouse=warehouse,
            material=material,
            quantity="5",
            reason="   ",
        )


def test_waste_flow_posts_adjustment_out(issue_env):
    company, owner, material, warehouse, _ = issue_env
    waste = services_issues.create_waste(
        company,
        actor=owner,
        warehouse=warehouse,
        material=material,
        quantity="5",
        reason="Ҳангоми боркунӣ шикаст",
    )
    approved = services_issues.approve_waste(waste, actor=owner, expected_version=waste.row_version)
    posted = services_issues.post_waste(
        approved, actor=owner, expected_version=approved.row_version
    )
    assert posted.status == MaterialWaste.Status.POSTED
    assert posted.movement.movement_type == StockMovement.MovementType.ADJUSTMENT_OUT
    assert posted.movement.reason == "Ҳангоми боркунӣ шикаст"
    assert _on_hand(warehouse, material) == Decimal("95.000")


def test_waste_post_insufficient_stock(issue_env):
    company, owner, material, warehouse, _ = issue_env
    waste = services_issues.create_waste(
        company,
        actor=owner,
        warehouse=warehouse,
        material=material,
        quantity="500",
        reason="Аз захира зиёд",
    )
    approved = services_issues.approve_waste(waste, actor=owner, expected_version=waste.row_version)
    with pytest.raises(err.MaterialIssueInsufficientStock):
        services_issues.post_waste(approved, actor=owner, expected_version=approved.row_version)
    assert _on_hand(warehouse, material) == Decimal("100.000")


# =============================================================================
# API: флоу, иҷозат, tenant, idempotency
# =============================================================================
def test_api_issue_full_flow(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    material = _material(company, _unit(company))
    warehouse = _warehouse(company)
    project = _project(company)
    _stock(company, owner, warehouse, material, "100")
    manager = make_user()
    _member(company, manager)  # warehouse_manager: issue + manage дорад
    client = auth_client(manager, company)

    created = client.post(
        ISSUES_URL,
        {
            "warehouse": str(warehouse.pk),
            "project": str(project.pk),
            "lines": [
                {
                    "material": str(material.pk),
                    "quantity": "30",
                    "unit": str(material.base_unit_id),
                }
            ],
        },
        format="json",
    )
    assert created.status_code == 201, created.data
    assert created.data["number"].startswith("ISS-")
    url = f"{ISSUES_URL}{created.data['id']}/"

    submitted = client.post(
        f"{url}submit/", {"expected_version": created.data["row_version"]}, format="json"
    )
    assert submitted.status_code == 200, submitted.data
    approved = client.post(
        f"{url}approve/", {"expected_version": submitted.data["row_version"]}, format="json"
    )
    assert approved.status_code == 200, approved.data
    issued = client.post(
        f"{url}issue/", {"expected_version": approved.data["row_version"]}, format="json"
    )
    assert issued.status_code == 200, issued.data
    assert issued.data["status"] == "issued"
    assert _on_hand(warehouse, material) == Decimal("70.000")

    closed = client.post(
        f"{url}close/", {"expected_version": issued.data["row_version"]}, format="json"
    )
    assert closed.status_code == 200
    assert closed.data["status"] == "closed"


def test_api_issue_insufficient_stock_422(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    material = _material(company, _unit(company))
    warehouse = _warehouse(company)
    project = _project(company)
    _stock(company, owner, warehouse, material, "10")
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)

    issue = _issue(company, owner, warehouse, project, material, "50")
    issue = services_issues.submit_issue(issue, actor=owner, expected_version=issue.row_version)
    issue = services_issues.approve_issue(issue, actor=owner, expected_version=issue.row_version)
    response = client.post(
        f"{ISSUES_URL}{issue.pk}/issue/", {"expected_version": issue.row_version}, format="json"
    )
    assert response.status_code == 422
    assert response.data["error"]["code"] == "material_issue_insufficient_stock"


def test_api_permission_matrix(make_company, make_user, auth_client):
    """accountant: танҳо view — на create, на approve; engineer низ view."""
    company, owner, _ = make_company()
    material = _material(company, _unit(company))
    warehouse = _warehouse(company)
    project = _project(company)
    _stock(company, owner, warehouse, material, "100")
    viewer = make_user()
    _member(company, viewer, role="accountant")
    viewer_client = auth_client(viewer, company)

    body = {
        "warehouse": str(warehouse.pk),
        "project": str(project.pk),
        "lines": [
            {"material": str(material.pk), "quantity": "5", "unit": str(material.base_unit_id)}
        ],
    }
    forbidden = viewer_client.post(ISSUES_URL, body, format="json")
    assert forbidden.status_code == 403
    assert forbidden.data["error"]["code"] == "permission_denied"
    # Дидан озод аст.
    assert viewer_client.get(ISSUES_URL).status_code == 200

    # Партов adjust мехоҳад — accountant надорад.
    waste_forbidden = viewer_client.post(
        WASTES_URL,
        {
            "warehouse": str(warehouse.pk),
            "material": str(material.pk),
            "quantity": "1",
            "reason": "тест",
        },
        format="json",
    )
    assert waste_forbidden.status_code == 403


def test_api_consumption_approve_requires_manage(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    material = _material(company, _unit(company))
    warehouse = _warehouse(company)
    project = _project(company)
    _stock(company, owner, warehouse, material, "100")
    issue = _issued(company, owner, warehouse, project, material, "30")
    consumption = services_issues.create_consumption(
        issue, actor=owner, lines=[{"issue_line": issue.lines.get(), "quantity": Decimal("10")}]
    )
    consumption = services_issues.submit_consumption(
        consumption, actor=owner, expected_version=consumption.row_version
    )

    # procurement_manager: warehouse.view дорад, warehouse.manage не.
    procurement = make_user()
    _member(company, procurement, role="procurement_manager")
    denied = auth_client(procurement, company).post(
        f"{CONSUMPTIONS_URL}{consumption.pk}/approve/",
        {"expected_version": consumption.row_version},
        format="json",
    )
    assert denied.status_code == 403

    manager = make_user()
    _member(company, manager, role="warehouse_manager")
    approved = auth_client(manager, company).post(
        f"{CONSUMPTIONS_URL}{consumption.pk}/approve/",
        {"expected_version": consumption.row_version},
        format="json",
    )
    assert approved.status_code == 200, approved.data
    assert approved.data["status"] == "approved"


def test_api_issue_tenant_isolation_404(make_company, make_user, auth_client):
    company_a, owner_a, _ = make_company(name="Alpha LLC", slug="iss-alpha")
    company_b, _, _ = make_company(name="Beta LLC", slug="iss-beta")
    material = _material(company_a, _unit(company_a))
    warehouse = _warehouse(company_a)
    project = _project(company_a)
    _stock(company_a, owner_a, warehouse, material, "100")
    issue = _issue(company_a, owner_a, warehouse, project, material, "10")
    outsider = make_user()
    _member(company_b, outsider)
    client = auth_client(outsider, company_b)

    assert client.get(f"{ISSUES_URL}{issue.pk}/").status_code == 404
    blocked = client.post(f"{ISSUES_URL}{issue.pk}/submit/", {"expected_version": 1}, format="json")
    assert blocked.status_code == 404
    issue.refresh_from_db()
    assert issue.status == MaterialIssue.Status.DRAFT
    assert client.get(ISSUES_URL).data["count"] == 0


def test_api_issue_action_idempotent_replay(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    material = _material(company, _unit(company))
    warehouse = _warehouse(company)
    project = _project(company)
    _stock(company, owner, warehouse, material, "100")
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)

    issue = _issue(company, owner, warehouse, project, material, "30")
    issue = services_issues.submit_issue(issue, actor=owner, expected_version=issue.row_version)
    issue = services_issues.approve_issue(issue, actor=owner, expected_version=issue.row_version)
    url = f"{ISSUES_URL}{issue.pk}/issue/"
    body = {"expected_version": issue.row_version}
    key = "issue-key-1"

    first = client.post(url, body, format="json", HTTP_IDEMPOTENCY_KEY=key)
    assert first.status_code == 200, first.data
    replay = client.post(url, body, format="json", HTTP_IDEMPOTENCY_KEY=key)
    assert replay.status_code == 200
    assert replay.data == first.data
    # Ҳаракати issue якто монд — double-issue нашуд.
    assert (
        StockMovement.objects.filter(
            company=company, reference_type="material_issue", reference_id=str(issue.pk)
        ).count()
        == 1
    )
    assert _on_hand(warehouse, material) == Decimal("70.000")


def test_api_stale_version_conflict(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    material = _material(company, _unit(company))
    warehouse = _warehouse(company)
    project = _project(company)
    _stock(company, owner, warehouse, material, "100")
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)
    issue = _issue(company, owner, warehouse, project, material, "10")

    response = client.post(
        f"{ISSUES_URL}{issue.pk}/submit/",
        {"expected_version": issue.row_version + 5},
        format="json",
    )
    assert response.status_code == 409
    assert response.data["error"]["code"] == "stale_version"
