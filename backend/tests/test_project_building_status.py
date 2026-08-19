"""Гузариши ҳолати лоиҳа ва бино — `change-status` ва рад кардани `PATCH status`.

Пеш аз ин ислоҳ `status` дар `ProjectWriteSerializer`/`BuildingWriteSerializer`
набуд, вале `PATCH {"status": ...}` бо **200** бармегашт: DRF майдони номаълумро
хомӯшона мепартояд. Корбар «муваффақият» мебинад ва ҳолат ҳамон `draft` мемонад.
Ин ҷо ду қоида баста мешавад: (1) `PATCH status` хатои ошкор медиҳад,
(2) гузариш танҳо аз `change-status`-и матритсадор мегузарад.
"""

from __future__ import annotations

import pytest

from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.properties.models import Building

pytestmark = [pytest.mark.django_db]

PROJECTS = "/api/v1/projects/"
BUILDINGS = "/api/v1/buildings/"


def _member(company, user, role="employee"):
    m = Membership.objects.create(company=company, user=user, status=Membership.Status.ACTIVE)
    assign_role(m, role)
    create_default_scope(m, "company")
    return m


def _project(company, **kwargs):
    kwargs.setdefault("name", "Almos Residence")
    kwargs.setdefault("code", "PRJ1")
    return Project.objects.create(company=company, **kwargs)


def _building(company, project, **kwargs):
    kwargs.setdefault("name", "Bino A")
    kwargs.setdefault("code", "B1")
    return Building.objects.create(company=company, project=project, **kwargs)


# --- PATCH status: хатои ошкор, на 200-и дурӯғин --------------------------------
def test_project_patch_status_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    before = project.row_version
    client = auth_client(owner, company)
    resp = client.patch(
        f"{PROJECTS}{project.id}/",
        {"status": "active", "expected_version": before},
        format="json",
    )
    assert resp.status_code == 400, resp.json()
    assert resp.json()["error"]["code"] == "validation_error"
    project.refresh_from_db()
    assert project.status == Project.Status.DRAFT
    # Дархости радшуда набояд version-ро бардорад.
    assert project.row_version == before


def test_building_patch_status_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company, _project(company))
    before = building.row_version
    client = auth_client(owner, company)
    resp = client.patch(
        f"{BUILDINGS}{building.id}/",
        {"status": "under_construction", "expected_version": before},
        format="json",
    )
    assert resp.status_code == 400, resp.json()
    assert resp.json()["error"]["code"] == "validation_error"
    building.refresh_from_db()
    assert building.status == Building.Status.DRAFT
    assert building.row_version == before


def test_project_patch_without_status_still_works(make_company, auth_client):
    """Гвардия набояд навсозии оддиро вайрон кунад."""
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    client = auth_client(owner, company)
    resp = client.patch(
        f"{PROJECTS}{project.id}/",
        {"city": "Khujand", "expected_version": project.row_version},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["city"] == "Khujand"


# --- change-status: лоиҳа --------------------------------------------------------
def test_project_change_status_draft_to_active(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    before = project.row_version
    client = auth_client(owner, company)
    resp = client.post(
        f"{PROJECTS}{project.id}/change-status/",
        {"to_status": "active", "expected_version": before},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == "active"
    project.refresh_from_db()
    assert project.status == Project.Status.ACTIVE
    # Гузариш маҳз ЯК version сарф мекунад — на бештар, на камтар.
    assert project.row_version == before + 1


def test_project_change_status_rejects_bad_transition(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    client = auth_client(owner, company)
    # draft -> completed мамнӯъ аст
    resp = client.post(
        f"{PROJECTS}{project.id}/change-status/",
        {"to_status": "completed", "expected_version": project.row_version},
        format="json",
    )
    assert resp.status_code == 409, resp.json()
    assert resp.json()["error"]["code"] == "invalid_status_transition"


def test_project_change_status_to_archived_blocked(make_company, auth_client):
    """`archived` танҳо аз `archive/` — вагарна `archived_at` холӣ мемонад."""
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    client = auth_client(owner, company)
    resp = client.post(
        f"{PROJECTS}{project.id}/change-status/",
        {"to_status": "archived", "expected_version": project.row_version},
        format="json",
    )
    assert resp.status_code == 409, resp.json()
    project.refresh_from_db()
    assert project.archived_at is None


def test_project_cancel_requires_reason(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    client = auth_client(owner, company)
    resp = client.post(
        f"{PROJECTS}{project.id}/change-status/",
        {"to_status": "cancelled", "expected_version": project.row_version},
        format="json",
    )
    assert resp.status_code == 400, resp.json()
    assert resp.json()["error"]["code"] == "validation_error"
    ok = client.post(
        f"{PROJECTS}{project.id}/change-status/",
        {
            "to_status": "cancelled",
            "reason": "Маблағгузор баромад",
            "expected_version": project.row_version,
        },
        format="json",
    )
    assert ok.status_code == 200, ok.json()
    assert ok.json()["status"] == "cancelled"


def test_project_change_status_stale_version(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    client = auth_client(owner, company)
    resp = client.post(
        f"{PROJECTS}{project.id}/change-status/",
        {"to_status": "active", "expected_version": project.row_version + 5},
        format="json",
    )
    assert resp.status_code == 409, resp.json()
    assert resp.json()["error"]["code"] == "stale_version"


def test_project_change_status_requires_permission(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    emp = make_user("emp-status@example.com")
    _member(company, emp, "employee")  # project.view танҳо
    client = auth_client(emp, company)
    resp = client.post(
        f"{PROJECTS}{project.id}/change-status/",
        {"to_status": "active", "expected_version": project.row_version},
        format="json",
    )
    assert resp.status_code == 403


def test_project_allowed_transitions_exposed(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    client = auth_client(owner, company)
    body = client.get(f"{PROJECTS}{project.id}/").json()
    targets = {row["to_status"] for row in body["allowed_transitions"]}
    assert targets == {"planned", "active", "cancelled"}
    assert "archived" not in targets


# --- change-status: бино ----------------------------------------------------------
def test_building_change_status_draft_to_planned(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company, _project(company))
    client = auth_client(owner, company)
    resp = client.post(
        f"{BUILDINGS}{building.id}/change-status/",
        {"to_status": "planned", "expected_version": building.row_version},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == "planned"
    building.refresh_from_db()
    assert building.status == Building.Status.PLANNED


def test_building_change_status_rejects_bad_transition(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company, _project(company))
    client = auth_client(owner, company)
    resp = client.post(
        f"{BUILDINGS}{building.id}/change-status/",
        {"to_status": "commissioned", "expected_version": building.row_version},
        format="json",
    )
    assert resp.status_code == 409, resp.json()
    assert resp.json()["error"]["code"] == "invalid_status_transition"


def test_building_full_lifecycle(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company, _project(company))
    client = auth_client(owner, company)
    chain = ["planned", "under_construction", "completed", "commissioned"]
    version = building.row_version
    for target in chain:
        resp = client.post(
            f"{BUILDINGS}{building.id}/change-status/",
            {"to_status": target, "expected_version": version},
            format="json",
        )
        assert resp.status_code == 200, (target, resp.json())
        version = resp.json()["row_version"]
    building.refresh_from_db()
    assert building.status == Building.Status.COMMISSIONED


def test_building_change_status_cross_tenant_404(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    foreign = _building(company_b, _project(company_b))
    client = auth_client(owner_a, company_a)
    resp = client.post(
        f"{BUILDINGS}{foreign.id}/change-status/",
        {"to_status": "planned", "expected_version": foreign.row_version},
        format="json",
    )
    assert resp.status_code == 404
