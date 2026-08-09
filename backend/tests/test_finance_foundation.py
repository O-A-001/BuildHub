"""Phase 7.1 — пойдевори молия: танзимот, кодҳо, марказҳо ва давраҳо.

*** ЧАРО ИН ҶО ``pytest.mark.urls`` НЕСТ (дарси Phase 4.5/5) ***

Тестҳо маҳз ``ROOT_URLCONF``-и ВОҚЕИРО мезананд: router-и молия дар
``apps/finance/urls.py`` сабт шудааст ва ``apps/common/api/urls_v1.py`` онро
бо префикси ``finance/`` васл мекунад. URLconf-и «шахсӣ» маҳз ҳамон wiring-ро
намесанҷид, ки корбар мебинад — ва хатои сабтро то браузер мебурд.
"""

from __future__ import annotations

import datetime as dt

import pytest

from apps.audit.models import AuditEvent
from apps.common import exceptions as err
from apps.finance import services_costcenters, services_costcodes, services_periods
from apps.finance.models_foundation import (
    MAX_COST_CODE_DEPTH,
    CostCategory,
    CostCenter,
    CostCode,
    FinanceSettings,
    FinancialPeriod,
)
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.properties.models import Block, Building, Floor

pytestmark = [pytest.mark.django_db]

SETTINGS_URL = "/api/v1/finance/settings/"
CATEGORIES_URL = "/api/v1/finance/cost-categories/"
CODES_URL = "/api/v1/finance/cost-codes/"
CENTERS_URL = "/api/v1/finance/cost-centers/"
PERIODS_URL = "/api/v1/finance/periods/"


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


def _code(company, code, *, parent=None, **extra) -> CostCode:
    return services_costcodes.create_cost_code(
        company, code=code, name=extra.pop("name", f"Хароҷоти {code}"), parent=parent, **extra
    )


def _chain(company, prefix: str, levels: int) -> list[CostCode]:
    """Занҷири ``levels + 1`` код: умқҳои 0..levels."""
    parent = None
    nodes: list[CostCode] = []
    for index in range(levels + 1):
        parent = _code(company, f"{prefix}-{index}", parent=parent)
        nodes.append(parent)
    return nodes


# =============================================================================
# FinanceSettings — singleton
# =============================================================================
def test_settings_are_created_lazily_on_first_read(make_company, auth_client):
    company, owner, _ = make_company()
    client = auth_client(owner, company)
    resp = client.get(SETTINGS_URL)
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["default_currency"] == "TJS"
    assert body["invoice_tolerance_percent"] == "0.00"
    assert body["budget_overrun_block"] is False
    assert FinanceSettings.objects.filter(company=company).count() == 1


def test_settings_patch_requires_expected_version(make_company, auth_client):
    company, owner, _ = make_company()
    client = auth_client(owner, company)
    created = client.get(SETTINGS_URL).json()
    detail = f"{SETTINGS_URL}{created['id']}/"

    without_version = client.patch(detail, {"budget_overrun_block": True}, format="json")
    assert without_version.status_code == 400
    assert without_version.json()["error"]["code"] == "expected_version_required"

    ok = client.patch(
        detail,
        {
            "budget_overrun_block": True,
            "invoice_tolerance_percent": "2.50",
            "expected_version": created["row_version"],
        },
        format="json",
    )
    assert ok.status_code == 200, ok.json()
    assert ok.json()["budget_overrun_block"] is True
    assert ok.json()["invoice_tolerance_percent"] == "2.50"

    stale = client.patch(
        detail,
        {"budget_overrun_block": False, "expected_version": created["row_version"]},
        format="json",
    )
    assert stale.status_code == 409
    assert stale.json()["error"]["code"] == "stale_version"


# =============================================================================
# CostCode — дарахт
# =============================================================================
def test_cost_code_root_has_empty_path_and_zero_depth(make_company):
    company, _, _ = make_company()
    root = _code(company, "01")
    assert root.path == ""
    assert root.depth == 0


def test_cost_code_child_inherits_path_and_depth(make_company):
    company, _, _ = make_company()
    root = _code(company, "01")
    child = _code(company, "01.1", parent=root)
    grandchild = _code(company, "01.1.1", parent=child)
    assert child.path == f"/{root.id}"
    assert child.depth == 1
    assert grandchild.path == f"/{root.id}/{child.id}"
    assert grandchild.depth == 2


def test_cost_code_depth_limit_is_enforced(make_company):
    company, _, _ = make_company()
    chain = _chain(company, "D", MAX_COST_CODE_DEPTH)
    assert chain[-1].depth == MAX_COST_CODE_DEPTH
    with pytest.raises(err.BusinessRuleViolation) as caught:
        _code(company, "D-too-deep", parent=chain[-1])
    assert caught.value.details["reason"] == "max_depth"
    assert caught.value.http_status == 422


def test_cost_code_duplicate_code_returns_409(make_company, auth_client):
    company, owner, _ = make_company()
    _code(company, "01")
    client = auth_client(owner, company)
    resp = client.post(CODES_URL, {"code": "01", "name": "Такрор"}, format="json")
    assert resp.status_code == 409
    assert resp.json()["error"]["details"]["code"] == "01"


def test_cost_code_move_to_self_is_a_cycle(make_company):
    company, _, _ = make_company()
    root = _code(company, "01")
    with pytest.raises(err.CostCodeCycle) as caught:
        services_costcodes.move_cost_code(root, root, expected_version=root.row_version)
    assert caught.value.details["reason"] == "self"
    assert caught.value.http_status == 422


def test_cost_code_move_into_descendant_returns_422(make_company, auth_client):
    company, owner, _ = make_company()
    root = _code(company, "01")
    child = _code(company, "01.1", parent=root)
    client = auth_client(owner, company)
    resp = client.post(
        f"{CODES_URL}{root.id}/move/",
        {"parent": str(child.id), "expected_version": root.row_version},
        format="json",
    )
    assert resp.status_code == 422
    body = resp.json()["error"]
    assert body["code"] == "cost_code_cycle"
    assert body["details"]["reason"] == "descendant"


def test_cost_code_move_rewrites_descendant_paths(make_company):
    company, _, _ = make_company()
    left = _code(company, "01")
    right = _code(company, "02")
    child = _code(company, "01.1", parent=left)
    grandchild = _code(company, "01.1.1", parent=child)

    services_costcodes.move_cost_code(child, right, expected_version=child.row_version)

    child.refresh_from_db()
    grandchild.refresh_from_db()
    assert child.parent_id == right.id
    assert child.path == f"/{right.id}"
    assert grandchild.path == f"/{right.id}/{child.id}"
    assert grandchild.depth == 2


def test_cost_code_move_respects_depth_limit(make_company):
    company, _, _ = make_company()
    # Зердарахти дусатҳа + шохаи то ҳадди аксар: кӯчонидан бояд рад шавад.
    chain = _chain(company, "D", MAX_COST_CODE_DEPTH)
    movable = _code(company, "M")
    _code(company, "M.1", parent=movable)
    with pytest.raises(err.BusinessRuleViolation) as caught:
        services_costcodes.move_cost_code(movable, chain[-1], expected_version=movable.row_version)
    assert caught.value.details["reason"] == "max_depth"


def test_cost_code_move_is_idempotent(make_company):
    company, _, _ = make_company()
    root = _code(company, "01")
    child = _code(company, "01.1", parent=root)
    same = services_costcodes.move_cost_code(child, root, expected_version=child.row_version)
    assert same.row_version == child.row_version


# =============================================================================
# CostCode — бойгонӣ ва ҳазф
# =============================================================================
def test_cost_code_archive_requires_matching_version(make_company, auth_client):
    company, owner, _ = make_company()
    node = _code(company, "01")
    client = auth_client(owner, company)
    stale = client.post(
        f"{CODES_URL}{node.id}/archive/",
        {"expected_version": node.row_version + 5},
        format="json",
    )
    assert stale.status_code == 409
    assert stale.json()["error"]["code"] == "stale_version"

    ok = client.post(
        f"{CODES_URL}{node.id}/archive/",
        {"expected_version": node.row_version, "reason": "боби кӯҳна"},
        format="json",
    )
    assert ok.status_code == 200, ok.json()
    node.refresh_from_db()
    assert node.archived_at is not None
    assert node.is_active is False


def test_cost_code_archive_hides_row_from_default_list(make_company, auth_client):
    company, owner, _ = make_company()
    kept = _code(company, "01")
    gone = _code(company, "02")
    services_costcodes.archive_cost_code(gone, expected_version=gone.row_version)

    client = auth_client(owner, company)
    default = client.get(CODES_URL).json()["results"]
    assert [row["code"] for row in default] == [kept.code]
    with_archived = client.get(f"{CODES_URL}?include_archived=true").json()["results"]
    assert {row["code"] for row in with_archived} == {"01", "02"}


def test_cost_code_archive_twice_is_idempotent(make_company):
    company, _, _ = make_company()
    node = _code(company, "01")
    first = services_costcodes.archive_cost_code(node, expected_version=node.row_version)
    second = services_costcodes.archive_cost_code(first, expected_version=first.row_version)
    assert second.row_version == first.row_version


def test_cost_code_in_use_cannot_be_deleted(make_company, auth_client):
    company, owner, _ = make_company()
    root = _code(company, "01")
    _code(company, "01.1", parent=root)
    client = auth_client(owner, company)
    resp = client.delete(
        f"{CODES_URL}{root.id}/", {"expected_version": root.row_version}, format="json"
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["details"]["usage"] == {"finance.costcode": 1}
    root.refresh_from_db()
    assert root.deleted_at is None


def test_cost_code_unused_can_be_deleted(make_company, auth_client):
    company, owner, _ = make_company()
    node = _code(company, "01")
    client = auth_client(owner, company)
    resp = client.delete(
        f"{CODES_URL}{node.id}/", {"expected_version": node.row_version}, format="json"
    )
    assert resp.status_code == 204
    assert CostCode.objects.filter(pk=node.pk).count() == 0
    assert CostCode.all_objects.filter(pk=node.pk).count() == 1


def test_cost_code_restore_blocked_while_parent_archived(make_company):
    company, _, _ = make_company()
    root = _code(company, "01")
    child = _code(company, "01.1", parent=root)
    services_costcodes.archive_cost_code(root, expected_version=root.row_version)
    services_costcodes.archive_cost_code(child, expected_version=child.row_version)
    child.refresh_from_db()
    with pytest.raises(err.BusinessRuleViolation) as caught:
        services_costcodes.restore_cost_code(child, expected_version=child.row_version)
    assert caught.value.details["reason"] == "parent_archived"


# =============================================================================
# CostCode — дарахт ва audit
# =============================================================================
def test_cost_code_tree_endpoint_returns_nested_structure(make_company, auth_client):
    company, owner, _ = make_company()
    root = _code(company, "01")
    child = _code(company, "01.1", parent=root)
    _code(company, "01.1.1", parent=child)
    _code(company, "02")

    client = auth_client(owner, company)
    resp = client.get(f"{CODES_URL}tree/")
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert [node["code"] for node in body] == ["01", "02"]
    assert [node["code"] for node in body[0]["children"]] == ["01.1"]
    assert [node["code"] for node in body[0]["children"][0]["children"]] == ["01.1.1"]
    assert body[1]["children"] == []


def test_cost_code_mutations_are_audited(make_company):
    company, owner, _ = make_company()
    node = _code(company, "01", actor=owner)
    services_costcodes.archive_cost_code(node, expected_version=node.row_version, actor=owner)
    actions = set(
        AuditEvent.objects.filter(company=company, entity_id=str(node.pk)).values_list(
            "action", flat=True
        )
    )
    assert {"finance_cost_code.created", "finance_cost_code.archived"} <= actions


# =============================================================================
# CostCode — изолятсияи tenant ва иҷозатҳо
# =============================================================================
def test_cost_code_of_another_tenant_returns_404(make_company, auth_client):
    company_a, _, _ = make_company(name="Alpha LLC", slug="alpha")
    company_b, owner_b, _ = make_company(name="Beta LLC", slug="beta")
    foreign = _code(company_a, "01")

    client = auth_client(owner_b, company_b)
    assert client.get(f"{CODES_URL}{foreign.id}/").status_code == 404
    assert client.get(CODES_URL).json()["results"] == []


def test_cost_code_parent_from_another_tenant_returns_404(make_company):
    company_a, _, _ = make_company(name="Alpha LLC", slug="alpha")
    company_b, _, _ = make_company(name="Beta LLC", slug="beta")
    foreign = _code(company_a, "01")
    with pytest.raises(err.CostCodeNotFound):
        _code(company_b, "01", parent=foreign)


def test_cost_code_read_requires_finance_view(make_company, make_user, auth_client):
    company, _, _ = make_company()
    outsider = make_user()
    _member(company, outsider, role="employee")
    client = auth_client(outsider, company)
    resp = client.get(CODES_URL)
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "finance.view"


def test_cost_code_write_requires_manage_budget(make_company, make_user, auth_client):
    company, _, _ = make_company()
    viewer = make_user()
    _member(company, viewer, role="engineer")  # finance.view, вале НЕ manage_budget
    client = auth_client(viewer, company)
    assert client.get(CODES_URL).status_code == 200
    resp = client.post(CODES_URL, {"code": "01", "name": "Мавод"}, format="json")
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "finance.manage_budget"


# =============================================================================
# CostCategory
# =============================================================================
def test_cost_category_in_use_cannot_be_deleted(make_company, auth_client):
    company, owner, _ = make_company()
    category = CostCategory.objects.create(
        company=company, code="MAT", name="Мавод", kind=CostCategory.Kind.MATERIAL
    )
    _code(company, "01", category=category)
    client = auth_client(owner, company)
    resp = client.delete(
        f"{CATEGORIES_URL}{category.id}/",
        {"expected_version": category.row_version},
        format="json",
    )
    assert resp.status_code == 409


# =============================================================================
# CostCenter — маҳз як ҳадаф ва як лоиҳа
# =============================================================================
def test_cost_center_building_target_derives_project(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    building = _building(company, project)
    client = auth_client(owner, company)
    resp = client.post(
        CENTERS_URL, {"kind": "building", "building": str(building.id)}, format="json"
    )
    assert resp.status_code == 201, resp.json()
    body = resp.json()
    assert body["project"] == str(project.id)
    assert body["warehouse"] is None
    assert body["label"]


def test_cost_center_rejects_two_targets(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    building = _building(company, project)
    block = Block.objects.create(company=company, building=building, name="A", code="A")
    client = auth_client(owner, company)
    resp = client.post(
        CENTERS_URL,
        {"kind": "building", "building": str(building.id), "block": str(block.id)},
        format="json",
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["details"]["reason"] == "extra_target"


def test_cost_center_rejects_cross_project_target(make_company, auth_client):
    company, owner, _ = make_company()
    project_a = _project(company, code="PRJ-A")
    project_b = _project(company, code="PRJ-B")
    building = _building(company, project_a)
    client = auth_client(owner, company)
    resp = client.post(
        CENTERS_URL,
        {"kind": "building", "building": str(building.id), "project": str(project_b.id)},
        format="json",
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["details"]["reason"] == "cross_project"


def test_cost_center_floor_target_walks_up_to_project(make_company):
    company, _, _ = make_company()
    project = _project(company)
    building = _building(company, project)
    floor = Floor.objects.create(company=company, building=building, number=3)
    center = services_costcenters.create_cost_center(company, kind="floor", floor=floor)
    assert center.project_id == project.id
    assert center.building_id is None
    assert CostCenter.objects.filter(pk=center.pk, floor=floor).exists()


def test_cost_center_department_requires_a_name(make_company):
    company, _, _ = make_company()
    with pytest.raises(err.BusinessRuleViolation) as caught:
        services_costcenters.create_cost_center(company, kind="department", department="  ")
    assert caught.value.details["reason"] == "department_required"


def test_cost_center_target_from_another_tenant_returns_404(make_company):
    company_a, _, _ = make_company(name="Alpha LLC", slug="alpha")
    company_b, _, _ = make_company(name="Beta LLC", slug="beta")
    foreign_building = _building(company_a, _project(company_a))
    with pytest.raises(err.FinanceWrongTenant):
        services_costcenters.create_cost_center(
            company_b, kind="building", building=foreign_building
        )


# =============================================================================
# FinancialPeriod
# =============================================================================
def test_ensure_open_passes_when_period_is_not_declared(make_company):
    company, _, _ = make_company()
    assert services_periods.ensure_open(company, dt.date(2026, 8, 9)) is None


def test_ensure_open_raises_for_locked_period(make_company):
    company, _, _ = make_company()
    period = services_periods.get_or_create_period(company, year=2026, month=8)
    services_periods.lock_period(period, expected_version=period.row_version)
    with pytest.raises(err.FinancePeriodLocked) as caught:
        services_periods.ensure_open(company, dt.date(2026, 8, 31))
    assert caught.value.details["reason"] == "period_locked"
    assert caught.value.http_status == 422


def test_ensure_open_raises_for_closed_period_unless_allowed(make_company):
    company, _, _ = make_company()
    period = services_periods.get_or_create_period(company, year=2026, month=7)
    services_periods.close_period(period, expected_version=period.row_version)
    with pytest.raises(err.FinancePeriodLocked):
        services_periods.ensure_open(company, dt.date(2026, 7, 15))
    allowed = services_periods.ensure_open(company, dt.date(2026, 7, 15), allow_closed=True)
    assert allowed is not None
    assert allowed.status == FinancialPeriod.Status.CLOSED


def test_ensure_open_is_tenant_scoped(make_company):
    company_a, _, _ = make_company(name="Alpha LLC", slug="alpha")
    company_b, _, _ = make_company(name="Beta LLC", slug="beta")
    period = services_periods.get_or_create_period(company_a, year=2026, month=8)
    services_periods.lock_period(period, expected_version=period.row_version)
    # Давраи ширкати A ба ширкати B ҳеҷ таъсире надорад.
    assert services_periods.ensure_open(company_b, dt.date(2026, 8, 9)) is None


def test_locked_period_cannot_be_reopened(make_company):
    company, _, _ = make_company()
    period = services_periods.get_or_create_period(company, year=2026, month=8)
    locked = services_periods.lock_period(period, expected_version=period.row_version)
    with pytest.raises(err.InvalidStatusTransition) as caught:
        services_periods.reopen_period(locked, expected_version=locked.row_version)
    assert caught.value.details["allowed"] == []


def test_period_close_and_reopen_over_api(make_company, auth_client):
    company, owner, _ = make_company()
    client = auth_client(owner, company)
    created = client.post(PERIODS_URL, {"year": 2026, "month": 8}, format="json")
    assert created.status_code == 201, created.json()
    period_id = created.json()["id"]
    version = created.json()["row_version"]

    closed = client.post(
        f"{PERIODS_URL}{period_id}/close/", {"expected_version": version}, format="json"
    )
    assert closed.status_code == 200, closed.json()
    assert closed.json()["status"] == "closed"
    assert closed.json()["closed_at"] is not None

    stale = client.post(
        f"{PERIODS_URL}{period_id}/reopen/", {"expected_version": version}, format="json"
    )
    assert stale.status_code == 409
    assert stale.json()["error"]["code"] == "stale_version"

    reopened = client.post(
        f"{PERIODS_URL}{period_id}/reopen/",
        {"expected_version": closed.json()["row_version"]},
        format="json",
    )
    assert reopened.status_code == 200, reopened.json()
    assert reopened.json()["status"] == "open"
    assert reopened.json()["closed_at"] is None


def test_period_create_is_idempotent(make_company, auth_client):
    company, owner, _ = make_company()
    client = auth_client(owner, company)
    first = client.post(PERIODS_URL, {"year": 2026, "month": 8}, format="json")
    second = client.post(PERIODS_URL, {"year": 2026, "month": 8}, format="json")
    assert first.json()["id"] == second.json()["id"]
    assert FinancialPeriod.objects.for_company(company).count() == 1


def test_period_transition_requires_manage_budget(make_company, make_user, auth_client):
    company, _, _ = make_company()
    period = services_periods.get_or_create_period(company, year=2026, month=8)
    viewer = make_user()
    _member(company, viewer, role="engineer")
    client = auth_client(viewer, company)
    resp = client.post(
        f"{PERIODS_URL}{period.id}/lock/",
        {"expected_version": period.row_version},
        format="json",
    )
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "finance.manage_budget"
