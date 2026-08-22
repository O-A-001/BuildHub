"""Phase 5.1 — WBS, ҷойгиршавӣ ва шаблонҳо.

*** ЧАРО ИН ҶО `pytest.mark.urls` НЕСТ ***

Қаблан ин модул URLconf-и ХУСУСИ худро эълон мекард ва viewset-ҳоро ба
`DefaultRouter` месабт. Он «ҳамон чизро» месанҷид, вале НЕ ҳамон чизеро, ки
корбар мегирад: `apps/construction/urls.py` `ConstructionProjectWbsViewSet`-ро
на бо router, балки бо
`path("projects/<uuid:project_id>/wbs/", …as_view({"get": "list", …}))`
васл мекунад. Router action-и `wbs`-ро месохт, production бошад `list`-ро
талаб мекард — ва endpoint-и воқеӣ бо `AttributeError` 500 медод, дар ҳоле ки
ҳамаи тестҳо сабз буданд. Ҳамон синфи камбудӣ, ки дар Phase 4.5 каталогро то
браузер бурда буд.

Барои ҳамин ин ҷо ROOT_URLCONF-и ВОҚЕӢ истифода мешавад. Ҳар тағйири
`urls.py`, ки номи action ё калиди URL-ро иваз кунад, фавран дар ҳамин файл
сурх мешавад.
"""

from __future__ import annotations

from decimal import Decimal
from unittest import mock

import pytest
from django.db import IntegrityError
from django.urls import reverse

from apps.audit.models import AuditEvent
from apps.common import exceptions as err
from apps.construction import services_location, services_wbs
from apps.construction.models import (
    MAX_WBS_DEPTH,
    ConstructionLocation,
    ConstructionRoleAssignment,
    ConstructionStatusHistory,
    WorkBreakdownNode,
)
from apps.construction.models_template import (
    WbsTemplate,
    WbsTemplateApplication,
    WbsTemplateNode,
)
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.properties.models import Block, Building, Entrance, Floor, Unit

pytestmark = [pytest.mark.django_db]

WBS_URL = "/api/v1/construction/wbs/"
LOCATIONS_URL = "/api/v1/construction/locations/"
TEMPLATES_URL = "/api/v1/construction/templates/"


def _project_wbs_url(project_id) -> str:
    return f"/api/v1/construction/projects/{project_id}/wbs/"


#: *** МАТРИТСАИ ГУЗАРИШ — ЛИТЕРАЛИ МУСТАҚИЛ ***
#:
#: Ин dict ДАСТӢ навишта шудааст ва аз `services_wbs.STATUS_TRANSITIONS`
#: import НАМЕШАВАД. Тесте, ки матритсаро аз ҳамон коде мегирад, ки месанҷад,
#: ҳеҷ чизро исбот намекунад: ҳар вайронкунии матритса ҳамзамон «интизорӣ»-ро
#: низ иваз мекард ва тест ҳамеша сабз мемонд.
_ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    "draft": {"active", "archived"},
    "active": {"draft", "completed", "archived"},
    "completed": {"active", "archived"},
    "archived": {"draft"},
}
_ALL_STATUSES: tuple[str, ...] = ("draft", "active", "completed", "archived")

#: Роҳи расидан ба ҳар ҳолат аз `draft`-и ибтидоӣ (танҳо гузаришҳои иҷозатдода).
_ROUTE_TO_STATUS: dict[str, tuple[str, ...]] = {
    "draft": (),
    "active": ("active",),
    "completed": ("active", "completed"),
    "archived": ("archived",),
}


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role="employee"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _project(company, code="PRJ1", name="Осмон Резиденс") -> Project:
    return Project.objects.create(company=company, name=name, code=code)


def _node(project, code, *, parent=None, **extra) -> WorkBreakdownNode:
    return services_wbs.create_node(
        project, code=code, name=extra.pop("name", f"Кори {code}"), parent=parent, **extra
    )


def _chain(project, prefix: str, levels: int) -> list[WorkBreakdownNode]:
    """Занҷири `levels + 1` гиреҳ: умқҳои 0..levels."""
    parent = None
    nodes: list[WorkBreakdownNode] = []
    for index in range(levels + 1):
        parent = _node(project, f"{prefix}{index}", parent=parent)
        nodes.append(parent)
    return nodes


def _template(company, *, code="TPL-1", spec=(("1", None), ("1.1", "1"), ("1.2", "1"))):
    template = WbsTemplate.objects.create(
        company=company, code=code, name=f"Шаблони {code}", version=1
    )
    created: dict[str, WbsTemplateNode] = {}
    for order, (node_code, parent_code) in enumerate(spec):
        parent = created.get(parent_code) if parent_code else None
        created[node_code] = WbsTemplateNode.objects.create(
            company=company,
            template=template,
            parent=parent,
            path="" if parent is None else f"{parent.path}/{parent.id}",
            depth=0 if parent is None else parent.depth + 1,
            code=node_code,
            name=f"Банди {node_code}",
            sort_order=order,
        )
    return template, created


def _building(company, project, code="B1") -> Building:
    return Building.objects.create(
        company=company, project=project, name=f"Бинои {code}", code=code
    )


def _unit(company, project, building, *, floor=None, number="12") -> Unit:
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        floor=floor,
        number=number,
        status=Unit.Status.AVAILABLE,
        base_price=Decimal("100000.00"),
        final_price=Decimal("100000.00"),
        current_price=Decimal("100000.00"),
    )


def _error(response) -> dict:
    return response.json()["error"]


def _drive_to_status(node: WorkBreakdownNode, status: str) -> WorkBreakdownNode:
    """Гиреҳро аз `draft` то ҳолати додашуда мебарад — танҳо бо роҳи иҷозатдода."""
    for step in _ROUTE_TO_STATUS[status]:
        node, _history = services_wbs.change_status(
            node, to_status=step, expected_version=node.row_version
        )
    assert node.status == status
    return node


# =============================================================================
# Васли URL-и ВОҚЕӢ (регрессия: action-и viewset ба `urls.py` мувофиқ аст)
# =============================================================================
def test_project_wbs_routes_resolve_in_production_urlconf(make_company, auth_client):
    """`projects/{id}/wbs/` бояд аз ROOT_URLCONF кор кунад, на аз router-и тестӣ.

    Ин тест ҳамон роҳеро мезанад, ки браузер мезанад. Бе он номи action дар
    `views_wbs` ва номи action дар `urls.py` метавонанд аз ҳам ҷудо шаванд ва
    endpoint дар production 500 диҳад, дар ҳоле ки тестҳо сабзанд.
    """
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    assert reverse("construction-project-wbs", kwargs={"project_id": project.id}) == (
        _project_wbs_url(project.id)
    )
    assert reverse("construction-project-wbs-reorder", kwargs={"project_id": project.id}) == (
        f"{_project_wbs_url(project.id)}reorder/"
    )

    client = auth_client(owner, company)
    listed = client.get(_project_wbs_url(project.id))
    assert listed.status_code == 200, listed.content
    assert listed.json()["results"] == []

    created = client.post(
        _project_wbs_url(project.id), {"code": "01", "name": "Тайёрӣ"}, format="json"
    )
    assert created.status_code == 201, created.content

    second = client.post(
        _project_wbs_url(project.id), {"code": "02", "name": "Кофтуков"}, format="json"
    )
    assert second.status_code == 201, second.content

    reordered = client.post(
        f"{_project_wbs_url(project.id)}reorder/",
        {"parent": None, "ordered_ids": [second.json()["id"], created.json()["id"]]},
        format="json",
    )
    assert reordered.status_code == 200, reordered.content
    assert [row["id"] for row in reordered.json()] == [second.json()["id"], created.json()["id"]]


def test_project_wbs_list_requires_view_permission(make_company, make_user, auth_client):
    """Роҳи ВОҚЕӢ иҷозатро талаб мекунад — на fail-open.

    `HasPermission` қимати холиро ҳамчун ИҶОЗАТ мешуморад, бинобар ин харитаи
    action бояд маҳз номҳои `urls.py`-ро дошта бошад. Агар харита ба номи
    кӯҳна (`wbs`) нигоҳ мекард, ин ҷо 200 меомад.
    """
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    employee = make_user("nobody@example.com")
    _member(company, employee, "employee")
    client = auth_client(employee, company)
    denied = client.get(_project_wbs_url(project.id))
    assert denied.status_code == 403
    assert _error(denied)["details"]["required_permission"] == "construction.view"


def test_project_wbs_create_and_reorder_require_plan_permission(
    make_company, make_user, auth_client
):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    node = _node(project, "01")
    contractor = make_user("sub2@example.com")
    _member(company, contractor, "contractor")
    client = auth_client(contractor, company)

    denied_create = client.post(
        _project_wbs_url(project.id), {"code": "02", "name": "Ду"}, format="json"
    )
    assert denied_create.status_code == 403
    assert _error(denied_create)["details"]["required_permission"] == "construction.plan"

    denied_reorder = client.post(
        f"{_project_wbs_url(project.id)}reorder/",
        {"parent": None, "ordered_ids": [str(node.id)]},
        format="json",
    )
    assert denied_reorder.status_code == 403
    assert _error(denied_reorder)["details"]["required_permission"] == "construction.plan"


def test_project_wbs_permission_map_covers_every_wired_action():
    """Ҳар action-и `urls.py` бояд дар харитаи иҷозат бошад, вагарна БАСТА.

    Пешфарзи `get_required_permission` набояд `None` бошад: `None` дар
    `HasPermission` маънои ИҶОЗАТ дорад ва ҳар action-и оянда бе санҷиш
    кушода мемонад.
    """
    from apps.construction import urls as construction_urls
    from apps.construction.views_wbs import ConstructionProjectWbsViewSet

    wired: set[str] = set()
    for route in construction_urls.urlpatterns:
        callback = getattr(route, "callback", None)
        initkwargs = getattr(callback, "initkwargs", None)
        cls = getattr(callback, "cls", None)
        if cls is not ConstructionProjectWbsViewSet:
            continue
        assert initkwargs is not None
        wired |= set((getattr(callback, "actions", None) or {}).values())
    assert wired, "ҳеҷ роҳи `ConstructionProjectWbsViewSet` дар `urls.py` ёфт нашуд"

    view = ConstructionProjectWbsViewSet()
    for action_name in wired:
        assert hasattr(view, action_name), f"метод `{action_name}` дар viewset нест"
        view.action = action_name
        request = mock.Mock(method="POST")
        code = view.get_required_permission(request)
        assert code, f"action `{action_name}` бе иҷозат мондааст"
        assert code.startswith("construction."), code

    # action-и номаълум БАСТА мемонад.
    view.action = "some_future_action"
    assert view.get_required_permission(mock.Mock(method="POST")) == (
        "construction.__unmapped_action__"
    )


# =============================================================================
# Дарахт: сохтан
# =============================================================================
def test_create_root_node_sets_empty_path_and_zero_depth(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    client = auth_client(owner, company)
    resp = client.post(
        _project_wbs_url(project.id), {"code": "01", "name": "Тайёрӣ"}, format="json"
    )
    assert resp.status_code == 201, resp.json()
    body = resp.json()
    assert body["path"] == ""
    assert body["depth"] == 0
    assert body["parent"] is None
    assert body["status"] == WorkBreakdownNode.Status.DRAFT
    assert body["ancestor_ids"] == []


def test_create_child_node_inherits_parent_path(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    client = auth_client(owner, company)
    root = client.post(
        _project_wbs_url(project.id), {"code": "01", "name": "Тайёрӣ"}, format="json"
    ).json()
    child = client.post(
        _project_wbs_url(project.id),
        {"code": "01.1", "name": "Кофтуков", "parent": root["id"]},
        format="json",
    )
    assert child.status_code == 201, child.json()
    body = child.json()
    assert body["path"] == f"/{root['id']}"
    assert body["depth"] == 1
    assert body["ancestor_ids"] == [root["id"]]


def test_create_node_rejects_duplicate_code_in_project(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    client = auth_client(owner, company)
    assert (
        client.post(
            _project_wbs_url(project.id), {"code": "01", "name": "Як"}, format="json"
        ).status_code
        == 201
    )
    dup = client.post(_project_wbs_url(project.id), {"code": "01", "name": "Ду"}, format="json")
    assert dup.status_code == 400
    assert _error(dup)["code"] == "validation_error"


def test_same_code_allowed_in_different_projects(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    first = _project(company, code="P1")
    second = _project(company, code="P2", name="Дуюм")
    client = auth_client(owner, company)
    assert (
        client.post(
            _project_wbs_url(first.id), {"code": "01", "name": "Як"}, format="json"
        ).status_code
        == 201
    )
    assert (
        client.post(
            _project_wbs_url(second.id), {"code": "01", "name": "Як"}, format="json"
        ).status_code
        == 201
    )


def test_create_node_with_unknown_parent_returns_404(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    client = auth_client(owner, company)
    resp = client.post(
        _project_wbs_url(project.id),
        {"code": "01", "name": "Як", "parent": "00000000-0000-4000-8000-000000000000"},
        format="json",
    )
    assert resp.status_code == 404
    assert _error(resp)["code"] == "wbs_node_not_found"


def test_create_node_with_parent_from_other_project_rejected(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    first = _project(company, code="P1")
    second = _project(company, code="P2", name="Дуюм")
    foreign_parent = _node(first, "01")
    client = auth_client(owner, company)
    resp = client.post(
        _project_wbs_url(second.id),
        {"code": "01", "name": "Як", "parent": str(foreign_parent.id)},
        format="json",
    )
    assert resp.status_code == 422
    assert _error(resp)["code"] == "wbs_move_invalid"
    assert _error(resp)["details"]["reason"] == "parent_other_project"


def test_create_node_beyond_max_depth_rejected(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    deepest = _chain(project, "A", MAX_WBS_DEPTH)[-1]
    assert deepest.depth == MAX_WBS_DEPTH
    with pytest.raises(err.WbsMoveInvalid) as excinfo:
        _node(project, "TOO-DEEP", parent=deepest)
    assert excinfo.value.details["reason"] == "max_depth"
    assert excinfo.value.details["max_depth"] == MAX_WBS_DEPTH


def test_create_node_appends_to_end_of_siblings(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    root = _node(project, "01")
    first = _node(project, "01.1", parent=root)
    second = _node(project, "01.2", parent=root)
    third = _node(project, "01.3", parent=root)
    assert [first.sort_order, second.sort_order, third.sort_order] == [0, 1, 2]


def test_create_node_rejects_non_positive_weight(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    client = auth_client(owner, company)
    resp = client.post(
        _project_wbs_url(project.id),
        {"code": "01", "name": "Як", "weight": "0"},
        format="json",
    )
    assert resp.status_code == 400
    assert _error(resp)["details"]["field"] == "weight"


def test_create_node_weight_is_decimal(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    node = _node(project, "01", weight="2.5")
    node.refresh_from_db()
    assert isinstance(node.weight, Decimal)
    assert node.weight == Decimal("2.5000")


def test_create_node_rejects_parent_that_is_archived(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    root = _node(project, "01")
    archived, _history = services_wbs.archive_node(root, expected_version=root.row_version)
    with pytest.raises(err.WbsMoveInvalid) as excinfo:
        _node(project, "01.1", parent=archived)
    assert excinfo.value.details["reason"] == "parent_archived"


def test_create_node_rejects_stage_from_other_project(make_company):
    from apps.projects.models import ConstructionStage

    company, owner, _ = make_company("Алфа", slug="alfa")
    first = _project(company, code="P1")
    second = _project(company, code="P2", name="Дуюм")
    stage = ConstructionStage.objects.create(company=company, project=first, name="Таҳкурсӣ")
    with pytest.raises(err.ValidationError) as excinfo:
        _node(second, "01", stage=stage)
    assert excinfo.value.details["field"] == "stage"


# =============================================================================
# Дарахт: кӯчонидан
# =============================================================================
def test_move_node_rewrites_descendant_paths(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    left = _node(project, "L")
    right = _node(project, "R")
    middle = _node(project, "M", parent=left)
    leaf = _node(project, "LEAF", parent=middle)

    services_wbs.move_node(middle, right, expected_version=middle.row_version)

    middle.refresh_from_db()
    leaf.refresh_from_db()
    assert middle.parent_id == right.id
    assert middle.path == f"/{right.id}"
    assert middle.depth == 1
    assert leaf.path == f"/{right.id}/{middle.id}"
    assert leaf.depth == 2


def test_move_node_bumps_descendant_row_version(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    left = _node(project, "L")
    right = _node(project, "R")
    middle = _node(project, "M", parent=left)
    leaf = _node(project, "LEAF", parent=middle)
    before = leaf.row_version

    services_wbs.move_node(middle, right, expected_version=middle.row_version)

    leaf.refresh_from_db()
    assert leaf.row_version == before + 1


def test_move_node_into_own_descendant_is_cycle(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    root = _node(project, "01")
    child = _node(project, "01.1", parent=root)
    client = auth_client(owner, company)
    resp = client.post(
        f"{WBS_URL}{root.id}/move/",
        {"new_parent": str(child.id), "expected_version": root.row_version},
        format="json",
    )
    assert resp.status_code == 422
    assert _error(resp)["code"] == "wbs_cycle_detected"
    assert _error(resp)["details"]["reason"] == "descendant"


def test_move_node_into_deep_descendant_is_cycle(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    nodes = _chain(project, "A", 3)
    with pytest.raises(err.WbsCycleDetected):
        services_wbs.move_node(nodes[0], nodes[3], expected_version=nodes[0].row_version)


def test_move_node_into_itself_is_cycle(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    root = _node(project, "01")
    with pytest.raises(err.WbsCycleDetected) as excinfo:
        services_wbs.move_node(root, root, expected_version=root.row_version)
    assert excinfo.value.details["reason"] == "self"


def test_move_node_to_root(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    root = _node(project, "01")
    child = _node(project, "01.1", parent=root)
    client = auth_client(owner, company)
    resp = client.post(
        f"{WBS_URL}{child.id}/move/",
        {"new_parent": None, "expected_version": child.row_version},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["parent"] is None
    assert resp.json()["path"] == ""
    assert resp.json()["depth"] == 0


def test_move_node_to_other_project_rejected(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    first = _project(company, code="P1")
    second = _project(company, code="P2", name="Дуюм")
    node = _node(first, "01")
    foreign = _node(second, "01")
    with pytest.raises(err.WbsMoveInvalid) as excinfo:
        services_wbs.move_node(node, foreign, expected_version=node.row_version)
    assert excinfo.value.details["reason"] == "parent_other_project"


def test_move_rejects_subtree_that_would_exceed_max_depth(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    subtree = _chain(project, "S", 2)  # баландии 2
    host = _chain(project, "H", MAX_WBS_DEPTH - 1)
    with pytest.raises(err.WbsMoveInvalid) as excinfo:
        services_wbs.move_node(subtree[0], host[-1], expected_version=subtree[0].row_version)
    assert excinfo.value.details["reason"] == "max_depth"
    assert excinfo.value.details["subtree_height"] == 2


def test_move_allows_subtree_that_exactly_fits(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    subtree = _chain(project, "S", 2)
    host = _chain(project, "H", MAX_WBS_DEPTH - 3)
    moved = services_wbs.move_node(subtree[0], host[-1], expected_version=subtree[0].row_version)
    assert moved.depth == MAX_WBS_DEPTH - 2
    subtree[2].refresh_from_db()
    assert subtree[2].depth == MAX_WBS_DEPTH


def test_move_with_stale_version_returns_409(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    root = _node(project, "01")
    other = _node(project, "02")
    client = auth_client(owner, company)
    resp = client.post(
        f"{WBS_URL}{other.id}/move/",
        {"new_parent": str(root.id), "expected_version": 99},
        format="json",
    )
    assert resp.status_code == 409
    assert _error(resp)["code"] == "stale_version"


def test_move_to_same_parent_is_idempotent(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    root = _node(project, "01")
    child = _node(project, "01.1", parent=root)
    before = child.row_version
    again = services_wbs.move_node(child, root, expected_version=before)
    assert again.row_version == before


# =============================================================================
# Ҳолат ва бойгонӣ
# =============================================================================
def test_archive_with_active_child_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    root = _node(project, "01")
    child = _node(project, "01.1", parent=root)
    client = auth_client(owner, company)
    resp = client.post(
        f"{WBS_URL}{root.id}/archive/", {"expected_version": root.row_version}, format="json"
    )
    assert resp.status_code == 422
    body = _error(resp)
    assert body["code"] == "wbs_move_invalid"
    assert str(child.id) in body["details"]["active_children"]


def test_archive_child_then_parent_succeeds(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    root = _node(project, "01")
    child = _node(project, "01.1", parent=root)
    client = auth_client(owner, company)
    assert (
        client.post(
            f"{WBS_URL}{child.id}/archive/",
            {"expected_version": child.row_version},
            format="json",
        ).status_code
        == 200
    )
    resp = client.post(
        f"{WBS_URL}{root.id}/archive/", {"expected_version": root.row_version}, format="json"
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == WorkBreakdownNode.Status.ARCHIVED
    assert resp.json()["archived_at"] is not None


def test_archive_keeps_the_row_and_never_deletes(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    node = _node(project, "01")
    services_wbs.archive_node(node, expected_version=node.row_version)
    assert WorkBreakdownNode.objects.filter(pk=node.pk).exists()
    node.refresh_from_db()
    assert node.deleted_at is None


def test_archived_node_hidden_from_list_unless_requested(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    visible = _node(project, "01")
    hidden = _node(project, "02")
    services_wbs.archive_node(hidden, expected_version=hidden.row_version)
    client = auth_client(owner, company)

    default_list = client.get(_project_wbs_url(project.id)).json()["results"]
    assert {row["id"] for row in default_list} == {str(visible.id)}

    with_archived = client.get(f"{_project_wbs_url(project.id)}?include_archived=true").json()[
        "results"
    ]
    assert {row["id"] for row in with_archived} == {str(visible.id), str(hidden.id)}


def test_status_matrix_literal_covers_every_declared_status():
    """Литерали тест бояд ҳамаи ҳолатҳои МОДЕЛро пӯшонад.

    Бе ин санҷиш илова шудани ҳолати нав ба модел ду тести матритсаро
    хомӯшона нопурра мекард — ҷуфтҳои нав тамоман санҷида намешуданд.
    """
    assert set(_ALL_STATUSES) == set(WorkBreakdownNode.Status.values)
    assert set(_ALLOWED_TRANSITIONS) == set(_ALL_STATUSES)
    assert set(_ROUTE_TO_STATUS) == set(_ALL_STATUSES)
    for source, targets in _ALLOWED_TRANSITIONS.items():
        assert targets <= set(_ALL_STATUSES), source
        assert source not in targets, source


@pytest.mark.parametrize(
    ("source", "target"),
    sorted(
        (source, target) for source, targets in _ALLOWED_TRANSITIONS.items() for target in targets
    ),
)
def test_status_matrix_allows_every_declared_transition(make_company, source, target):
    """Ҳар ҷуфти литерали МУСТАҚИЛ бояд гузарад ва сатри таърих нависад."""
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    node = _drive_to_status(_node(project, "01"), source)

    updated, history = services_wbs.change_status(
        node, to_status=target, expected_version=node.row_version, reason="матритса"
    )

    assert updated.status == target
    assert (history.from_status, history.to_status) == (source, target)
    assert (updated.archived_at is not None) is (target == "archived")


@pytest.mark.parametrize(
    ("source", "target"),
    sorted(
        (source, target)
        for source in _ALL_STATUSES
        for target in _ALL_STATUSES
        if target not in _ALLOWED_TRANSITIONS[source]
    ),
)
def test_status_matrix_blocks_every_undeclared_transition(make_company, source, target):
    """Ҳар ҷуфти БЕРУН аз литерал бояд манъ шавад — ҳолат ва таърих нашикананд."""
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    node = _drive_to_status(_node(project, "01"), source)
    history_before = ConstructionStatusHistory.objects.filter(
        entity_type=services_wbs.ENTITY_TYPE, entity_id=node.pk
    ).count()

    with pytest.raises(err.InvalidStatusTransition):
        services_wbs.change_status(node, to_status=target, expected_version=node.row_version)

    node.refresh_from_db()
    assert node.status == source
    assert (
        ConstructionStatusHistory.objects.filter(
            entity_type=services_wbs.ENTITY_TYPE, entity_id=node.pk
        ).count()
        == history_before
    )


def test_status_matrix_blocks_draft_to_completed(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    node = _node(project, "01")
    client = auth_client(owner, company)
    resp = client.post(
        f"{WBS_URL}{node.id}/status/",
        {"to_status": "completed", "expected_version": node.row_version},
        format="json",
    )
    assert resp.status_code == 409
    body = _error(resp)
    assert body["code"] == "invalid_status_transition"
    assert body["details"]["from"] == "draft"
    assert body["details"]["allowed"] == ["active", "archived"]


def test_status_matrix_allows_draft_active_completed(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    node = _node(project, "01")
    client = auth_client(owner, company)
    first = client.post(
        f"{WBS_URL}{node.id}/status/",
        {"to_status": "active", "expected_version": node.row_version},
        format="json",
    )
    assert first.status_code == 200, first.json()
    second = client.post(
        f"{WBS_URL}{node.id}/status/",
        {"to_status": "completed", "expected_version": first.json()["row_version"]},
        format="json",
    )
    assert second.status_code == 200, second.json()
    assert second.json()["status"] == "completed"


def test_every_status_change_writes_history(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    node = _node(project, "01")
    node, _history = services_wbs.change_status(
        node, to_status="active", expected_version=node.row_version, reason="оғози кор"
    )
    services_wbs.archive_node(node, expected_version=node.row_version, reason="лағв шуд")
    rows = list(
        ConstructionStatusHistory.objects.filter(
            entity_type=services_wbs.ENTITY_TYPE, entity_id=node.pk
        ).order_by("occurred_at")
    )
    assert [(row.from_status, row.to_status) for row in rows] == [
        ("draft", "active"),
        ("active", "archived"),
    ]
    assert rows[0].reason == "оғози кор"
    assert rows[1].project_id == project.id


def test_status_history_is_append_only(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    node = _node(project, "01")
    _node_after, history = services_wbs.change_status(
        node, to_status="active", expected_version=node.row_version
    )
    history.to_status = "completed"
    with pytest.raises(ValueError):
        history.save()


def test_same_status_transition_is_rejected(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    node = _node(project, "01")
    with pytest.raises(err.InvalidStatusTransition) as excinfo:
        services_wbs.change_status(node, to_status="draft", expected_version=node.row_version)
    assert excinfo.value.details["reason"] == "same_status"


def test_restore_under_archived_parent_is_rejected(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    root = _node(project, "01")
    child = _node(project, "01.1", parent=root)
    child, _h = services_wbs.archive_node(child, expected_version=child.row_version)
    root, _h2 = services_wbs.archive_node(root, expected_version=root.row_version)
    with pytest.raises(err.WbsMoveInvalid) as excinfo:
        services_wbs.change_status(child, to_status="draft", expected_version=child.row_version)
    assert excinfo.value.details["reason"] == "parent_archived"


def test_archive_writes_audit_event(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    node = _node(project, "01")
    client = auth_client(owner, company)
    client.post(
        f"{WBS_URL}{node.id}/archive/", {"expected_version": node.row_version}, format="json"
    )
    assert AuditEvent.objects.filter(
        company=company,
        action=f"{services_wbs.ENTITY_TYPE}.status_changed",
        entity_id=str(node.pk),
    ).exists()


# =============================================================================
# PATCH ва optimistic locking
# =============================================================================
def test_patch_updates_attributes_and_bumps_version(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    node = _node(project, "01")
    client = auth_client(owner, company)
    resp = client.patch(
        f"{WBS_URL}{node.id}/",
        {"name": "Номи нав", "weight": "3.5", "expected_version": node.row_version},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["name"] == "Номи нав"
    assert resp.json()["row_version"] == node.row_version + 1
    node.refresh_from_db()
    assert node.weight == Decimal("3.5000")


def test_patch_without_expected_version_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    node = _node(project, "01")
    client = auth_client(owner, company)
    resp = client.patch(f"{WBS_URL}{node.id}/", {"name": "Номи нав"}, format="json")
    assert resp.status_code == 400
    assert _error(resp)["code"] == "validation_error"


def test_patch_with_stale_version_returns_409(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    node = _node(project, "01")
    client = auth_client(owner, company)
    resp = client.patch(
        f"{WBS_URL}{node.id}/", {"name": "X", "expected_version": 99}, format="json"
    )
    assert resp.status_code == 409
    assert _error(resp)["code"] == "stale_version"
    assert _error(resp)["details"]["current_version"] == node.row_version
    assert _error(resp)["details"]["entity_type"] == services_wbs.ENTITY_TYPE


def test_patch_cannot_change_parent_or_status(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    root = _node(project, "01")
    child = _node(project, "01.1", parent=root)
    client = auth_client(owner, company)
    resp = client.patch(
        f"{WBS_URL}{child.id}/",
        {"parent": None, "status": "completed", "expected_version": child.row_version},
        format="json",
    )
    # `parent`/`status` майдонҳои эътирофшуда нестанд, бинобар ин payload
    # чизе барои навсозӣ надорад.
    assert resp.status_code == 400
    child.refresh_from_db()
    assert child.parent_id == root.id
    assert child.status == WorkBreakdownNode.Status.DRAFT


def test_patch_duplicate_code_rejected(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    first = _node(project, "01")
    second = _node(project, "02")
    client = auth_client(owner, company)
    resp = client.patch(
        f"{WBS_URL}{second.id}/",
        {"code": "01", "expected_version": second.row_version},
        format="json",
    )
    assert resp.status_code == 400
    assert _error(resp)["details"]["field"] == "code"


def test_patch_responsible_user_from_other_company_rejected(make_company, make_user, auth_client):
    company_a, owner_a, _ = make_company("Алфа", slug="alfa")
    company_b, owner_b, _ = make_company("Бета", slug="beta")
    project = _project(company_a)
    node = _node(project, "01")
    client = auth_client(owner_a, company_a)
    resp = client.patch(
        f"{WBS_URL}{node.id}/",
        {"responsible_user": str(owner_b.id), "expected_version": node.row_version},
        format="json",
    )
    assert resp.status_code == 400
    assert _error(resp)["code"] == "cross_tenant_reference"


# =============================================================================
# Тартиб
# =============================================================================
def test_reorder_children_is_deterministic(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    root = _node(project, "01")
    first = _node(project, "01.1", parent=root)
    second = _node(project, "01.2", parent=root)
    third = _node(project, "01.3", parent=root)
    client = auth_client(owner, company)
    resp = client.post(
        f"{_project_wbs_url(project.id)}reorder/",
        {"parent": str(root.id), "ordered_ids": [str(third.id), str(first.id), str(second.id)]},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert [row["id"] for row in resp.json()] == [str(third.id), str(first.id), str(second.id)]
    for node, expected in ((third, 0), (first, 1), (second, 2)):
        node.refresh_from_db()
        assert node.sort_order == expected


def test_reorder_with_partial_set_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    root = _node(project, "01")
    first = _node(project, "01.1", parent=root)
    _node(project, "01.2", parent=root)
    client = auth_client(owner, company)
    resp = client.post(
        f"{_project_wbs_url(project.id)}reorder/",
        {"parent": str(root.id), "ordered_ids": [str(first.id)]},
        format="json",
    )
    assert resp.status_code == 422
    assert _error(resp)["details"]["reason"] == "sibling_set_mismatch"


def test_reorder_ignores_archived_siblings(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    root = _node(project, "01")
    first = _node(project, "01.1", parent=root)
    second = _node(project, "01.2", parent=root)
    gone = _node(project, "01.3", parent=root)
    services_wbs.archive_node(gone, expected_version=gone.row_version)
    client = auth_client(owner, company)
    resp = client.post(
        f"{_project_wbs_url(project.id)}reorder/",
        {"parent": str(root.id), "ordered_ids": [str(second.id), str(first.id)]},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert [row["id"] for row in resp.json()] == [str(second.id), str(first.id)]


def test_reorder_rejects_duplicate_ids(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    root = _node(project, "01")
    child = _node(project, "01.1", parent=root)
    with pytest.raises(err.ValidationError):
        services_wbs.reorder(root, [str(child.id), str(child.id)])


def test_reorder_root_level_requires_project(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    first = _node(project, "01")
    second = _node(project, "02")
    with pytest.raises(err.ValidationError):
        services_wbs.reorder(None, [str(second.id), str(first.id)])
    ordered = services_wbs.reorder(None, [str(second.id), str(first.id)], project=project)
    assert [row.id for row in ordered] == [second.id, first.id]


# =============================================================================
# Изолятсияи tenant ва иҷозатҳо
# =============================================================================
def test_cross_tenant_node_returns_404(make_company, auth_client):
    company_a, owner_a, _ = make_company("Алфа", slug="alfa")
    company_b, owner_b, _ = make_company("Бета", slug="beta")
    foreign = _node(_project(company_b), "01")
    client = auth_client(owner_a, company_a)
    assert client.get(f"{WBS_URL}{foreign.id}/").status_code == 404
    assert (
        client.patch(
            f"{WBS_URL}{foreign.id}/", {"name": "X", "expected_version": 1}, format="json"
        ).status_code
        == 404
    )
    assert (
        client.post(
            f"{WBS_URL}{foreign.id}/archive/", {"expected_version": 1}, format="json"
        ).status_code
        == 404
    )


def test_cross_tenant_project_wbs_returns_404(make_company, auth_client):
    company_a, owner_a, _ = make_company("Алфа", slug="alfa")
    company_b, owner_b, _ = make_company("Бета", slug="beta")
    foreign_project = _project(company_b)
    client = auth_client(owner_a, company_a)
    assert client.get(_project_wbs_url(foreign_project.id)).status_code == 404


def test_cross_tenant_node_not_in_list(make_company, auth_client):
    company_a, owner_a, _ = make_company("Алфа", slug="alfa")
    company_b, owner_b, _ = make_company("Бета", slug="beta")
    mine = _node(_project(company_a), "01")
    foreign = _node(_project(company_b), "01")
    client = auth_client(owner_a, company_a)
    ids = {row["id"] for row in client.get(WBS_URL).json()["results"]}
    assert str(mine.id) in ids
    assert str(foreign.id) not in ids


def _assign(company, user, project, role) -> ConstructionRoleAssignment:
    """Таъиноти лоиҳа — БЕ он доираи корбари бе ``project.view_all`` ``()`` аст.

    Тестҳои поён саволи ИҶОЗАТ мепурсанд («кӣ метавонад нақша кашад?»), на
    саволи доира. Таъинот ба ЯГОНА лоиҳаи тест доираро бетаъсир мекунад ва
    ҷавоби 403/201-и интизорӣ бетағйир мемонад.
    """
    return ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=user, role=role
    )


def test_engineer_can_view_but_cannot_plan(make_company, make_user, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    _node(project, "01")
    engineer = make_user("engineer@example.com")
    _member(company, engineer, "engineer")
    _assign(company, engineer, project, ConstructionRoleAssignment.Role.ENGINEER)
    client = auth_client(engineer, company)
    assert client.get(_project_wbs_url(project.id)).status_code == 200
    denied = client.post(_project_wbs_url(project.id), {"code": "02", "name": "Ду"}, format="json")
    assert denied.status_code == 403
    assert _error(denied)["details"]["required_permission"] == "construction.plan"


def test_project_manager_cannot_archive(make_company, make_user, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    node = _node(project, "01")
    manager = make_user("pm@example.com")
    _member(company, manager, "project_manager")
    _assign(company, manager, project, ConstructionRoleAssignment.Role.PROJECT_MANAGER)
    client = auth_client(manager, company)
    assert (
        client.post(
            _project_wbs_url(project.id), {"code": "02", "name": "Ду"}, format="json"
        ).status_code
        == 201
    )
    denied = client.post(
        f"{WBS_URL}{node.id}/archive/", {"expected_version": node.row_version}, format="json"
    )
    assert denied.status_code == 403
    assert _error(denied)["details"]["required_permission"] == "construction.archive"


def test_employee_without_construction_view_is_denied(make_company, make_user, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    employee = make_user("emp@example.com")
    _member(company, employee, "employee")
    client = auth_client(employee, company)
    denied = client.get(_project_wbs_url(project.id))
    assert denied.status_code == 403
    assert _error(denied)["details"]["required_permission"] == "construction.view"


def test_contractor_can_read_only(make_company, make_user, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    node = _node(project, "01")
    contractor = make_user("sub@example.com")
    _member(company, contractor, "contractor")
    _assign(company, contractor, project, ConstructionRoleAssignment.Role.CONTRACTOR)
    client = auth_client(contractor, company)
    assert client.get(f"{WBS_URL}{node.id}/").status_code == 200
    assert (
        client.post(
            f"{WBS_URL}{node.id}/move/",
            {"new_parent": None, "expected_version": node.row_version},
            format="json",
        ).status_code
        == 403
    )


# =============================================================================
# Ҷойгиршавӣ
# =============================================================================
def test_location_resolves_floor_chain_and_builds_label(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    building = _building(company, project)
    block = Block.objects.create(company=company, building=building, name="A", code="A")
    floor = Floor.objects.create(company=company, building=building, block=block, number=3)
    client = auth_client(owner, company)
    resp = client.post(
        LOCATIONS_URL,
        {"project": str(project.id), "kind": "floor", "floor": str(floor.id)},
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    body = resp.json()
    assert body["building"] == str(building.id)
    assert body["block"] == str(block.id)
    assert "блоки A" in body["label"]
    assert "ошёнаи 3" in body["label"]


def test_location_creation_is_idempotent(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    building = _building(company, project)
    floor = Floor.objects.create(company=company, building=building, number=2)
    client = auth_client(owner, company)
    payload = {"project": str(project.id), "kind": "floor", "floor": str(floor.id)}
    first = client.post(LOCATIONS_URL, payload, format="json")
    second = client.post(LOCATIONS_URL, payload, format="json")
    assert first.status_code == 201
    assert second.status_code == 200
    assert first.json()["id"] == second.json()["id"]
    assert ConstructionLocation.objects.filter(project=project).count() == 1


def test_location_ignores_redundant_parent_reference(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    building = _building(company, project)
    floor = Floor.objects.create(company=company, building=building, number=2)
    only_floor, created_first = services_location.get_or_create_location(
        project, "floor", floor=floor
    )
    with_building, created_second = services_location.get_or_create_location(
        project, "floor", floor=floor, building=building
    )
    assert created_first is True
    assert created_second is False
    assert only_floor.id == with_building.id


def test_location_rejects_floor_from_other_project(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    first = _project(company, code="P1")
    second = _project(company, code="P2", name="Дуюм")
    building = _building(company, second, code="B2")
    floor = Floor.objects.create(company=company, building=building, number=1)
    client = auth_client(owner, company)
    resp = client.post(
        LOCATIONS_URL,
        {"project": str(first.id), "kind": "floor", "floor": str(floor.id)},
        format="json",
    )
    assert resp.status_code == 422
    assert _error(resp)["code"] == "construction_location_invalid"
    assert _error(resp)["details"]["reason"] == "other_project"


def test_location_rejects_chain_mismatch(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    building = _building(company, project)
    floor_one = Floor.objects.create(company=company, building=building, number=1)
    floor_two = Floor.objects.create(company=company, building=building, number=2)
    unit = _unit(company, project, building, floor=floor_one)
    with pytest.raises(err.ConstructionLocationInvalid) as excinfo:
        services_location.resolve_location(project, "unit", unit=unit, floor=floor_two)
    assert excinfo.value.details["reason"] == "chain_mismatch"


def test_location_project_kind_rejects_refs(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    building = _building(company, project)
    with pytest.raises(err.ConstructionLocationInvalid) as excinfo:
        services_location.resolve_location(project, "project", building=building)
    assert excinfo.value.details["reason"] == "refs_not_allowed"


def test_location_zone_kind_requires_zone_value(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    client = auth_client(owner, company)
    resp = client.post(LOCATIONS_URL, {"project": str(project.id), "kind": "zone"}, format="json")
    assert resp.status_code == 422
    assert _error(resp)["details"]["reason"] == "zone_required"


def test_location_zone_label_is_translated(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    building = _building(company, project)
    location, _created = services_location.get_or_create_location(
        project, "zone", zone="roof", building=building
    )
    assert location.label.endswith("бом")


def test_location_cross_tenant_reference_is_hidden(make_company):
    company_a, owner_a, _ = make_company("Алфа", slug="alfa")
    company_b, owner_b, _ = make_company("Бета", slug="beta")
    project_a = _project(company_a)
    foreign_building = _building(company_b, _project(company_b, code="PB"))
    with pytest.raises(err.ConstructionLocationInvalid) as excinfo:
        services_location.resolve_location(project_a, "building", building=foreign_building.id)
    # Ҳамон сабаб, ки барои сатри НАБУДА — мавҷудият ошкор намешавад.
    assert excinfo.value.details["reason"] == "not_found"


def test_location_unit_kind_fills_full_chain(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    building = _building(company, project)
    block = Block.objects.create(company=company, building=building, name="A", code="A")
    entrance = Entrance.objects.create(company=company, building=building, block=block, code="1")
    floor = Floor.objects.create(
        company=company, building=building, block=block, entrance=entrance, number=5
    )
    unit = _unit(company, project, building, floor=floor, number="55")
    resolved = services_location.resolve_location(project, "unit", unit=unit)
    assert resolved.building.id == building.id
    assert resolved.block.id == block.id
    assert resolved.entrance.id == entrance.id
    assert resolved.floor.id == floor.id
    assert "хонаи 55" in resolved.label


def test_location_unknown_kind_rejected(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    with pytest.raises(err.ConstructionLocationInvalid) as excinfo:
        services_location.resolve_location(project, "galaxy")
    assert excinfo.value.details["reason"] == "unknown_kind"


def test_location_requires_ref_for_kind(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    with pytest.raises(err.ConstructionLocationInvalid) as excinfo:
        services_location.resolve_location(project, "building")
    assert excinfo.value.details == {"reason": "ref_required", "field": "building"}


def test_location_cross_tenant_project_returns_404(make_company, auth_client):
    company_a, owner_a, _ = make_company("Алфа", slug="alfa")
    company_b, owner_b, _ = make_company("Бета", slug="beta")
    foreign_project = _project(company_b)
    client = auth_client(owner_a, company_a)
    resp = client.post(
        LOCATIONS_URL, {"project": str(foreign_project.id), "kind": "project"}, format="json"
    )
    assert resp.status_code == 404
    assert _error(resp)["code"] == "construction_project_not_found"


# =============================================================================
# Шаблонҳо
# =============================================================================
def test_template_list_is_tenant_scoped(make_company, auth_client):
    company_a, owner_a, _ = make_company("Алфа", slug="alfa")
    company_b, owner_b, _ = make_company("Бета", slug="beta")
    mine, _nodes = _template(company_a, code="MINE")
    foreign, _foreign_nodes = _template(company_b, code="FOREIGN")
    client = auth_client(owner_a, company_a)
    codes = {row["code"] for row in client.get(TEMPLATES_URL).json()["results"]}
    assert codes == {"MINE"}
    assert client.get(f"{TEMPLATES_URL}{foreign.id}/").status_code == 404


def test_template_dry_run_creates_nothing(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    template, _nodes = _template(company)
    client = auth_client(owner, company)
    resp = client.post(
        f"{TEMPLATES_URL}{template.id}/apply/",
        {"project": str(project.id), "dry_run": True},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["dry_run"] is True
    assert body["created_count"] == 3
    assert len(body["items"]) == 3
    assert WorkBreakdownNode.objects.filter(project=project).count() == 0
    assert WbsTemplateApplication.objects.filter(project=project).count() == 0


def test_template_apply_creates_the_tree(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    template, _nodes = _template(company)
    client = auth_client(owner, company)
    resp = client.post(
        f"{TEMPLATES_URL}{template.id}/apply/",
        {"project": str(project.id), "dry_run": False},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["already_applied"] is False
    created = {row.code: row for row in WorkBreakdownNode.objects.filter(project=project)}
    assert set(created) == {"1", "1.1", "1.2"}
    assert created["1"].depth == 0
    assert created["1.1"].parent_id == created["1"].id
    assert created["1.1"].path == f"/{created['1'].id}"
    assert created["1.1"].depth == 1


def test_template_apply_under_parent_offsets_depth(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    template, _nodes = _template(company)
    anchor = _node(project, "ROOT")
    services_wbs.apply_template(template, project, dry_run=False, parent=anchor)
    child = WorkBreakdownNode.objects.get(project=project, code="1.1")
    assert child.depth == 2
    assert child.path.startswith(f"/{anchor.id}/")


def test_template_apply_under_parent_appends_after_existing_children(make_company):
    """Решаҳои шаблон ба ОХИРИ фарзандони мавҷуда мераванд, на дар БАЙНИ онҳо.

    `create_node` қоидаи ошкор дорад: гиреҳи нав ба охири ҳамсоягон меравад.
    Татбиқи шаблон бояд ҳамон қоидаро эҳтиром кунад — вагарна `sort_order`
    такрорӣ мешавад ва бо `Meta.ordering` дарахти шаблон бо фарзандони мавҷуда
    печида менамояд.
    """
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    template, _nodes = _template(company, code="TWO", spec=(("A", None), ("B", None)))
    anchor = _node(project, "01")
    _node(project, "01.1", parent=anchor)
    _node(project, "01.2", parent=anchor)

    services_wbs.apply_template(template, project, dry_run=False, parent=anchor)

    children = list(
        WorkBreakdownNode.objects.filter(project=project, parent=anchor).order_by(
            "sort_order", "code"
        )
    )
    codes = [row.code for row in children]
    orders = [row.sort_order for row in children]
    assert codes == ["01.1", "01.2", "A", "B"], codes
    assert len(set(orders)) == len(orders), f"sort_order такрорӣ: {list(zip(codes, orders))}"


def test_template_apply_at_root_appends_after_existing_roots(make_company):
    """Ҳамон қоида дар сатҳи реша — назорати мусбати тести боло."""
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    template, _nodes = _template(company, code="TWO", spec=(("A", None), ("B", None)))
    _node(project, "01")
    _node(project, "02")

    services_wbs.apply_template(template, project, dry_run=False)

    roots = list(
        WorkBreakdownNode.objects.filter(project=project, parent__isnull=True).order_by(
            "sort_order", "code"
        )
    )
    codes = [row.code for row in roots]
    orders = [row.sort_order for row in roots]
    assert codes == ["01", "02", "A", "B"], codes
    assert len(set(orders)) == len(orders), f"sort_order такрорӣ: {list(zip(codes, orders))}"


def test_template_apply_suffixes_duplicate_codes(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    template, _nodes = _template(company)
    _node(project, "1")
    result = services_wbs.apply_template(template, project, dry_run=False, idempotency_key="first")
    assert result["renamed_codes"] == {"1": "1-2"}
    assert WorkBreakdownNode.objects.filter(project=project, code="1-2").exists()
    assert WorkBreakdownNode.objects.filter(project=project, code="1.1").exists()


def test_template_dry_run_predicts_the_same_codes(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    template, _nodes = _template(company)
    _node(project, "1")
    preview = services_wbs.apply_template(template, project, dry_run=True)
    applied = services_wbs.apply_template(template, project, dry_run=False)
    assert preview["renamed_codes"] == applied["renamed_codes"]
    assert [item["code"] for item in preview["items"]] == sorted(
        item["code"] for item in applied["items"]
    )


def test_template_apply_is_idempotent_for_repeated_key(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    template, _nodes = _template(company)
    client = auth_client(owner, company)
    payload = {"project": str(project.id), "dry_run": False, "idempotency_key": "retry-1"}
    first = client.post(f"{TEMPLATES_URL}{template.id}/apply/", payload, format="json")
    second = client.post(f"{TEMPLATES_URL}{template.id}/apply/", payload, format="json")
    assert first.status_code == 200 and second.status_code == 200
    assert first.json()["already_applied"] is False
    assert second.json()["already_applied"] is True
    assert WorkBreakdownNode.objects.filter(project=project).count() == 3
    assert WbsTemplateApplication.objects.filter(project=project).count() == 1


def test_template_apply_default_key_blocks_accidental_double_apply(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    template, _nodes = _template(company)
    services_wbs.apply_template(template, project, dry_run=False)
    again = services_wbs.apply_template(template, project, dry_run=False)
    assert again["already_applied"] is True
    assert WorkBreakdownNode.objects.filter(project=project).count() == 3


def test_template_apply_cross_tenant_is_hidden_as_404(make_company):
    company_a, owner_a, _ = make_company("Алфа", slug="alfa")
    company_b, owner_b, _ = make_company("Бета", slug="beta")
    project = _project(company_a)
    foreign_template, _nodes = _template(company_b, code="FOREIGN")
    with pytest.raises(err.ConstructionWrongTenant):
        services_wbs.apply_template(foreign_template, project, dry_run=True)


def test_template_apply_respects_max_depth(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    spec = [("1", None), ("1.1", "1"), ("1.1.1", "1.1")]
    template, _nodes = _template(company, code="DEEP", spec=spec)
    anchor = _chain(project, "H", MAX_WBS_DEPTH - 1)[-1]
    with pytest.raises(err.WbsMoveInvalid) as excinfo:
        services_wbs.apply_template(template, project, dry_run=True, parent=anchor)
    assert excinfo.value.details["reason"] == "max_depth"
    assert excinfo.value.details["template_height"] == 2


def test_template_apply_requires_template_manage_permission(make_company, make_user, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    template, _nodes = _template(company)
    manager = make_user("pm2@example.com")
    _member(company, manager, "project_manager")
    client = auth_client(manager, company)
    denied = client.post(
        f"{TEMPLATES_URL}{template.id}/apply/",
        {"project": str(project.id), "dry_run": True},
        format="json",
    )
    assert denied.status_code == 403
    assert _error(denied)["details"]["required_permission"] == "construction.template_manage"


def test_template_apply_rejects_inactive_template(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    template, _nodes = _template(company)
    template.is_active = False
    template.save(update_fields=["is_active"])
    with pytest.raises(err.ValidationError):
        services_wbs.apply_template(template, project, dry_run=True)


def test_template_apply_rejects_empty_template(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    template = WbsTemplate.objects.create(company=company, code="EMPTY", name="Холӣ")
    with pytest.raises(err.ValidationError):
        services_wbs.apply_template(template, project, dry_run=True)


# =============================================================================
# Race-и коди ягона: `IntegrityError` ҳеҷ гоҳ ба корбар 500 намедиҳад
# =============================================================================
def test_create_node_code_race_becomes_domain_error(make_company):
    """Санҷиши код берун аз қулф аст — санҷиши охирин index-и база мемонад.

    Ду дархости ҳамзамон бо ҳамон код ҳарду аз `_assert_code_free` мегузаранд.
    `mock` маҳз ҳамон тирезаро моделсозӣ мекунад.
    """
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    _node(project, "01")

    with (
        mock.patch.object(services_wbs, "_assert_code_free", return_value=None),
        pytest.raises(err.ValidationError) as excinfo,
    ):
        _node(project, "01", name="Такрор")

    assert excinfo.value.http_status == 400
    assert excinfo.value.details["field"] == "code"
    assert not isinstance(excinfo.value, IntegrityError)
    assert WorkBreakdownNode.objects.filter(project=project, code="01").count() == 1


def test_update_node_code_race_becomes_domain_error(make_company):
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    _node(project, "01")
    second = _node(project, "02")

    with (
        mock.patch.object(services_wbs, "_assert_code_free", return_value=None),
        pytest.raises(err.ValidationError) as excinfo,
    ):
        services_wbs.update_node(second, expected_version=second.row_version, code="01")

    assert excinfo.value.http_status == 400
    second.refresh_from_db()
    assert second.code == "02"


def test_template_apply_code_race_becomes_domain_error(make_company):
    """Нақшаи кодҳо берун аз қулф ҳисоб мешавад — `bulk_create` бояд 500 надиҳад."""
    company, owner, _ = make_company("Алфа", slug="alfa")
    project = _project(company)
    template, _nodes = _template(company)
    _node(project, "1")
    real_plan = services_wbs._template_plan

    def _stale_plan(tpl, prj, parent_node):
        nodes, code_map, base_depth = real_plan(tpl, prj, parent_node)
        # Рақиб коди «1»-ро пас аз ҳисоби нақша сохт: харитаи кӯҳна боқӣ монд.
        return nodes, dict.fromkeys(code_map, "1"), base_depth

    with (
        mock.patch.object(services_wbs, "_template_plan", _stale_plan),
        pytest.raises(err.ValidationError) as excinfo,
    ):
        services_wbs.apply_template(template, project, dry_run=False, idempotency_key="race-1")

    assert excinfo.value.http_status == 400
    assert excinfo.value.details["field"] == "code"
    assert WorkBreakdownNode.objects.filter(project=project).count() == 1
    assert not WbsTemplateApplication.objects.filter(project=project).exists()


def test_template_detail_exposes_nodes(make_company, auth_client):
    company, owner, _ = make_company("Алфа", slug="alfa")
    template, _nodes = _template(company)
    client = auth_client(owner, company)
    resp = client.get(f"{TEMPLATES_URL}{template.id}/")
    assert resp.status_code == 200, resp.json()
    assert {row["code"] for row in resp.json()["nodes"]} == {"1", "1.1", "1.2"}
    assert resp.json()["node_count"] == 3
