"""Phase 8.4 — таъиноти лоиҳа/объект: иқтидор, тахассус, sync-и construction,
таъиноти даста, roster, изолятсияи tenant, иҷозатҳо, optimistic locking.

*** ЧАРО ИН ҶО ``pytest.mark.urls`` НЕСТ (дарси Phase 4.5/5) ***

Тестҳо маҳз ``ROOT_URLCONF``-и ВОҚЕИРО мезананд: router-и workforce дар
``apps/workforce/urls.py`` сабт шудааст ва ``apps/common/api/urls_v1.py`` онро
бо префикси ``workforce/`` васл мекунад.
"""

from __future__ import annotations

import datetime as dt

import pytest
from django.utils import timezone

from apps.common import exceptions as err
from apps.construction.models_task import ConstructionTask, ConstructionTaskAssignee
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.properties.models import Building
from apps.workforce import services_assignment, services_org, services_worker
from apps.workforce.models_assignment import AssignmentStatus, WorkerAssignment
from apps.workforce.models_org import WorkforceContractor, WorkTeam
from apps.workforce.models_qualification import (
    CertificationType,
    Trade,
    WorkerCertification,
    WorkforceQualificationRequirement,
)
from apps.workforce.models_worker import WorkerProfile

pytestmark = [pytest.mark.django_db]

ASSIGNMENTS_URL = "/api/v1/workforce/worker-assignments/"
TEAM_ASSIGNMENTS_URL = "/api/v1/workforce/team-assignments/"

START = "2026-08-01"
START_DATE = dt.date(2026, 8, 1)


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role="hr_manager"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _worker(company, *, status="active", **extra) -> WorkerProfile:
    data = {
        "first_name": extra.pop("first_name", "Фаррух"),
        "last_name": extra.pop("last_name", "Раҳимов"),
        **extra,
    }
    worker = services_worker.create_worker(company, actor=None, **data)
    if status != worker.status:
        worker.status = status
        worker.save(update_fields=["status", "updated_at"])
    return worker


_seq = {"n": 0}


def _tag(prefix: str) -> str:
    _seq["n"] += 1
    return f"{prefix}-{_seq['n']:03d}"


def _project(company, **extra) -> Project:
    tag = _tag("P")
    return Project.objects.create(company=company, name=tag, code=tag, **extra)


def _building(company, project, **extra) -> Building:
    tag = _tag("B")
    return Building.objects.create(company=company, project=project, name=tag, code=tag, **extra)


def _task(company, project, **extra) -> ConstructionTask:
    return ConstructionTask.objects.create(
        company=company, project=project, title=extra.pop("title", _tag("T")), **extra
    )


def _team(company, **extra) -> WorkTeam:
    tag = _tag("TM")
    return WorkTeam.objects.create(company=company, name=tag, code=tag, **extra)


def _trade(company, code=None) -> Trade:
    return Trade.objects.create(company=company, code=code or _tag("TRD"), name="Барқчӣ")


def _cert_type(company, code=None) -> CertificationType:
    return CertificationType.objects.create(
        company=company, code=code or _tag("CT"), name="Кор дар баландӣ"
    )


def _valid_cert(company, worker, cert_type) -> WorkerCertification:
    return WorkerCertification.objects.create(
        company=company,
        worker=worker,
        certification_type=cert_type,
        issued_date=timezone.localdate() - dt.timedelta(days=30),
        expiry_date=None,
        verified_at=timezone.now(),
    )


def _assignment(company, membership, worker, project, **extra) -> WorkerAssignment:
    extra.setdefault("start_date", START_DATE)
    return services_assignment.create_worker_assignment(
        company, membership=membership, worker=worker, project=project, **extra
    )


def _activate(assignment, membership) -> WorkerAssignment:
    return services_assignment.worker_assignment_transition(
        assignment, AssignmentStatus.ACTIVE, membership=membership
    )


def _payload(worker, project, **extra) -> dict:
    payload = {"worker": str(worker.id), "project": str(project.id), "start_date": START}
    payload.update(extra)
    return payload


# =============================================================================
# Сохтан ва фаъолсозӣ
# =============================================================================
def test_create_assignment_returns_planned(make_company, auth_client):
    company, owner, _ = make_company()
    worker = _worker(company)
    project = _project(company)
    resp = auth_client(owner, company).post(
        ASSIGNMENTS_URL, _payload(worker, project, allocation_percent=50), format="json"
    )
    assert resp.status_code == 201, resp.json()
    body = resp.json()
    assert body["status"] == "planned"
    assert body["allocation_percent"] == 50
    assert body["worker_number"].startswith("WRK-")


def test_activate_assignment_over_api(make_company, auth_client):
    company, owner, membership = make_company()
    assignment = _assignment(company, membership, _worker(company), _project(company))
    resp = auth_client(owner, company).post(
        f"{ASSIGNMENTS_URL}{assignment.id}/activate/",
        {"expected_version": assignment.row_version},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == "active"


def test_pause_and_resume_flow(make_company, auth_client):
    company, owner, membership = make_company()
    assignment = _assignment(company, membership, _worker(company), _project(company))
    _activate(assignment, membership)
    client = auth_client(owner, company)
    paused = client.post(
        f"{ASSIGNMENTS_URL}{assignment.id}/pause/",
        {"expected_version": assignment.row_version},
        format="json",
    )
    assert paused.status_code == 200, paused.json()
    assert paused.json()["status"] == "paused"
    resumed = client.post(
        f"{ASSIGNMENTS_URL}{assignment.id}/resume/",
        {"expected_version": paused.json()["row_version"]},
        format="json",
    )
    assert resumed.status_code == 200, resumed.json()
    assert resumed.json()["status"] == "active"


def test_completed_assignment_cannot_reactivate(make_company):
    company, _, membership = make_company()
    assignment = _assignment(company, membership, _worker(company), _project(company))
    _activate(assignment, membership)
    services_assignment.worker_assignment_transition(
        assignment, AssignmentStatus.COMPLETED, membership=membership
    )
    with pytest.raises(err.InvalidStatusTransition) as caught:
        _activate(assignment, membership)
    assert caught.value.details["from"] == "completed"


# =============================================================================
# Иқтидор (capacity)
# =============================================================================
def test_capacity_two_halves_ok(make_company):
    company, _, membership = make_company()
    worker = _worker(company)
    for _ in range(2):
        assignment = _assignment(
            company, membership, worker, _project(company), allocation_percent=50
        )
        _activate(assignment, membership)
    active = WorkerAssignment.objects.filter(worker=worker, status="active").count()
    assert active == 2


def test_capacity_exceeded_on_create_returns_422(make_company, auth_client):
    company, owner, membership = make_company()
    worker = _worker(company)
    for _ in range(2):
        _activate(
            _assignment(company, membership, worker, _project(company), allocation_percent=50),
            membership,
        )
    resp = auth_client(owner, company).post(
        ASSIGNMENTS_URL,
        _payload(worker, _project(company), allocation_percent=60),
        format="json",
    )
    assert resp.status_code == 422, resp.json()
    body = resp.json()["error"]
    assert body["code"] == "assignment_capacity_exceeded"
    assert body["details"]["active_total"] == 100
    assert body["details"]["requested"] == 60


def test_capacity_exceeded_on_activate_returns_422(make_company, auth_client):
    company, owner, membership = make_company()
    worker = _worker(company)
    # Севумӣ то фаъол шудани дигарҳо сохта мешавад — create мегузарад.
    third = _assignment(company, membership, worker, _project(company), allocation_percent=60)
    for _ in range(2):
        _activate(
            _assignment(company, membership, worker, _project(company), allocation_percent=50),
            membership,
        )
    resp = auth_client(owner, company).post(
        f"{ASSIGNMENTS_URL}{third.id}/activate/",
        {"expected_version": third.row_version},
        format="json",
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "assignment_capacity_exceeded"
    third.refresh_from_db()
    assert third.status == "planned"


def test_capacity_ignores_null_allocation(make_company):
    company, _, membership = make_company()
    worker = _worker(company)
    _activate(
        _assignment(company, membership, worker, _project(company), allocation_percent=100),
        membership,
    )
    # Соатбайъ (allocation=NULL) дар ҳисоб намеояд — фаъолсозӣ мегузарад.
    hourly = _assignment(company, membership, worker, _project(company), allocation_percent=None)
    activated = _activate(hourly, membership)
    assert activated.status == "active"


def test_capacity_ignores_non_overlapping_periods(make_company):
    company, _, membership = make_company()
    worker = _worker(company)
    first = _assignment(
        company,
        membership,
        worker,
        _project(company),
        allocation_percent=100,
        start_date=dt.date(2026, 1, 1),
        end_date=dt.date(2026, 1, 31),
    )
    _activate(first, membership)
    second = _assignment(
        company,
        membership,
        worker,
        _project(company),
        allocation_percent=100,
        start_date=dt.date(2026, 2, 1),
    )
    assert _activate(second, membership).status == "active"


def test_capacity_ignores_terminal_assignments(make_company):
    company, _, membership = make_company()
    worker = _worker(company)
    done = _assignment(company, membership, worker, _project(company), allocation_percent=100)
    _activate(done, membership)
    services_assignment.worker_assignment_transition(
        done, AssignmentStatus.COMPLETED, membership=membership
    )
    fresh = _assignment(company, membership, worker, _project(company), allocation_percent=100)
    assert _activate(fresh, membership).status == "active"


# =============================================================================
# Дарвозаҳои worker ва пудратчӣ
# =============================================================================
@pytest.mark.parametrize("status", ["suspended", "on_leave", "draft", "terminated"])
def test_not_active_worker_rejected_422(make_company, auth_client, status):
    company, owner, _ = make_company()
    worker = _worker(company, status=status)
    resp = auth_client(owner, company).post(
        ASSIGNMENTS_URL, _payload(worker, _project(company)), format="json"
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "worker_not_active"


def test_blocked_contractor_worker_rejected_422(make_company, auth_client):
    company, owner, membership = make_company()
    worker = _worker(company)
    contractor = WorkforceContractor.objects.create(
        company=company, name="Бригада", code="CTR-B1", status="active"
    )
    services_org.link_worker(contractor, worker, membership=membership)
    contractor.status = WorkforceContractor.Status.BLOCKED
    contractor.save(update_fields=["status", "updated_at"])
    resp = auth_client(owner, company).post(
        ASSIGNMENTS_URL, _payload(worker, _project(company)), format="json"
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "contractor_blocked"


def test_ended_contractor_link_is_ignored(make_company, auth_client):
    company, owner, membership = make_company()
    worker = _worker(company)
    contractor = WorkforceContractor.objects.create(
        company=company, name="Бригада", code="CTR-B2", status="active"
    )
    link = services_org.link_worker(contractor, worker, membership=membership)
    services_org.end_link(link, membership=membership)
    contractor.status = WorkforceContractor.Status.BLOCKED
    contractor.save(update_fields=["status", "updated_at"])
    resp = auth_client(owner, company).post(
        ASSIGNMENTS_URL, _payload(worker, _project(company)), format="json"
    )
    assert resp.status_code == 201, resp.json()


# =============================================================================
# Ҳадафҳо ҳамон лоиҳа + санаҳо
# =============================================================================
def test_cross_project_building_rejected_422(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    foreign_building = _building(company, _project(company))
    resp = auth_client(owner, company).post(
        ASSIGNMENTS_URL,
        _payload(_worker(company), project, building=str(foreign_building.id)),
        format="json",
    )
    assert resp.status_code == 422
    body = resp.json()["error"]
    assert body["code"] == "assignment_invalid"
    assert body["details"]["fields"] == ["building"]


def test_cross_project_task_rejected_422(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    foreign_task = _task(company, _project(company))
    resp = auth_client(owner, company).post(
        ASSIGNMENTS_URL,
        _payload(_worker(company), project, task=str(foreign_task.id)),
        format="json",
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["details"]["fields"] == ["task"]


def test_end_before_start_rejected_400(make_company, auth_client):
    company, owner, _ = make_company()
    resp = auth_client(owner, company).post(
        ASSIGNMENTS_URL,
        _payload(_worker(company), _project(company), end_date="2026-07-01"),
        format="json",
    )
    assert resp.status_code == 400
    assert resp.json()["error"]["details"]["field"] == "end_date"


def test_update_active_allocation_revalidates_capacity(make_company, auth_client):
    company, owner, membership = make_company()
    worker = _worker(company)
    _activate(
        _assignment(company, membership, worker, _project(company), allocation_percent=50),
        membership,
    )
    second = _assignment(company, membership, worker, _project(company), allocation_percent=50)
    _activate(second, membership)
    resp = auth_client(owner, company).patch(
        f"{ASSIGNMENTS_URL}{second.id}/",
        {"allocation_percent": 90, "expected_version": second.row_version},
        format="json",
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "assignment_capacity_exceeded"
    second.refresh_from_db()
    assert second.allocation_percent == 50  # transaction пурра баргашт


# =============================================================================
# Тахассус
# =============================================================================
def test_task_scope_requirement_missing_certification_422(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    task = _task(company, project)
    cert_type = _cert_type(company)
    requirement = WorkforceQualificationRequirement.objects.create(
        company=company,
        scope=WorkforceQualificationRequirement.Scope.CONSTRUCTION_TASK,
        construction_task=task,
        required_certification_type=cert_type,
    )
    resp = auth_client(owner, company).post(
        ASSIGNMENTS_URL,
        _payload(_worker(company), project, task=str(task.id)),
        format="json",
    )
    assert resp.status_code == 422
    body = resp.json()["error"]
    assert body["code"] == "assignment_qualification_missing"
    missing = body["details"]["missing"]
    assert missing[0]["requirement_id"] == str(requirement.id)
    assert missing[0]["kind"] == "certification"


def test_task_scope_requirement_satisfied_passes(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    task = _task(company, project)
    cert_type = _cert_type(company)
    WorkforceQualificationRequirement.objects.create(
        company=company,
        scope=WorkforceQualificationRequirement.Scope.CONSTRUCTION_TASK,
        construction_task=task,
        required_certification_type=cert_type,
    )
    worker = _worker(company)
    _valid_cert(company, worker, cert_type)
    resp = auth_client(owner, company).post(
        ASSIGNMENTS_URL, _payload(worker, project, task=str(task.id)), format="json"
    )
    assert resp.status_code == 201, resp.json()


def test_project_scope_requirement_applies(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    trade = _trade(company)
    WorkforceQualificationRequirement.objects.create(
        company=company,
        scope=WorkforceQualificationRequirement.Scope.PROJECT,
        project=project,
        required_trade=trade,
    )
    client = auth_client(owner, company)
    outsider = _worker(company)
    rejected = client.post(ASSIGNMENTS_URL, _payload(outsider, project), format="json")
    assert rejected.status_code == 422
    assert rejected.json()["error"]["code"] == "assignment_qualification_missing"

    qualified = _worker(company, primary_trade=trade)
    accepted = client.post(ASSIGNMENTS_URL, _payload(qualified, project), format="json")
    assert accepted.status_code == 201, accepted.json()


def test_trade_scope_requirement_applies(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    trade = _trade(company)
    cert_type = _cert_type(company)
    WorkforceQualificationRequirement.objects.create(
        company=company,
        scope=WorkforceQualificationRequirement.Scope.TRADE,
        trade=trade,
        required_certification_type=cert_type,
    )
    client = auth_client(owner, company)
    worker = _worker(company)
    rejected = client.post(
        ASSIGNMENTS_URL, _payload(worker, project, trade=str(trade.id)), format="json"
    )
    assert rejected.status_code == 422

    # Ҳамон worker БЕ trade-и таъинот — талабот лангар надорад ва намеафтад.
    accepted = client.post(ASSIGNMENTS_URL, _payload(worker, project), format="json")
    assert accepted.status_code == 201, accepted.json()


# =============================================================================
# Sync бо ConstructionTaskAssignee
# =============================================================================
def test_activate_syncs_task_assignee(make_company, make_user):
    company, _, membership = make_company()
    user = make_user()
    project = _project(company)
    task = _task(company, project)
    worker = _worker(company, user=user)
    assignment = _assignment(company, membership, worker, project, task=task)
    assert not ConstructionTaskAssignee.objects.filter(task=task, user=user).exists()
    _activate(assignment, membership)
    assert ConstructionTaskAssignee.objects.filter(task=task, user=user).count() == 1


def test_activate_sync_is_idempotent_with_manual_assignee(make_company, make_user):
    company, _, membership = make_company()
    user = make_user()
    project = _project(company)
    task = _task(company, project)
    ConstructionTaskAssignee.objects.create(company=company, task=task, user=user)
    worker = _worker(company, user=user)
    assignment = _assignment(company, membership, worker, project, task=task)
    _activate(assignment, membership)
    assert ConstructionTaskAssignee.objects.filter(task=task, user=user).count() == 1


def test_worker_without_user_stays_workforce_only(make_company):
    company, _, membership = make_company()
    project = _project(company)
    task = _task(company, project)
    worker = _worker(company)  # бе user
    assignment = _assignment(company, membership, worker, project, task=task)
    _activate(assignment, membership)
    assert not ConstructionTaskAssignee.objects.filter(task=task).exists()


@pytest.mark.parametrize("terminal", ["completed", "cancelled"])
def test_terminal_transition_removes_task_assignee(make_company, make_user, terminal):
    company, _, membership = make_company()
    user = make_user()
    project = _project(company)
    task = _task(company, project)
    worker = _worker(company, user=user)
    assignment = _assignment(company, membership, worker, project, task=task)
    _activate(assignment, membership)
    services_assignment.worker_assignment_transition(assignment, terminal, membership=membership)
    assert not ConstructionTaskAssignee.objects.filter(task=task, user=user).exists()
    # Soft-delete, на ҳазфи ҷисмонӣ — таърих мемонад.
    assert ConstructionTaskAssignee.all_objects.filter(task=task, user=user).exists()


def test_assignee_kept_while_other_assignment_alive(make_company, make_user):
    company, _, membership = make_company()
    user = make_user()
    project = _project(company)
    task = _task(company, project)
    worker = _worker(company, user=user)
    first = _assignment(company, membership, worker, project, task=task)
    _activate(first, membership)
    second = _assignment(
        company, membership, worker, project, task=task, start_date=dt.date(2026, 9, 1)
    )
    _activate(second, membership)
    services_assignment.worker_assignment_transition(
        first, AssignmentStatus.COMPLETED, membership=membership
    )
    # Таъиноти дуюм ҳанӯз фаъол аст — сатри construction мемонад.
    assert ConstructionTaskAssignee.objects.filter(task=task, user=user).exists()


# =============================================================================
# Таъиноти даста
# =============================================================================
def test_team_activate_bulk_creates_assignments_and_snapshot(make_company, auth_client):
    company, owner, membership = make_company()
    team = _team(company)
    workers = [_worker(company) for _ in range(3)]
    for worker in workers:
        services_org.add_member(team, worker, membership=membership)
    project = _project(company)
    team_assignment = services_assignment.create_team_assignment(
        company, membership=membership, team=team, project=project, start_date=START_DATE
    )
    resp = auth_client(owner, company).post(
        f"{TEAM_ASSIGNMENTS_URL}{team_assignment.id}/activate/",
        {"expected_version": team_assignment.row_version},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["status"] == "active"
    assert set(body["members_snapshot"]) == {str(w.id) for w in workers}
    created = WorkerAssignment.objects.filter(project=project, status="active")
    assert created.count() == 3
    assert all(row.allocation_percent is None for row in created)


def test_team_activate_is_idempotent_for_assigned_member(make_company, auth_client):
    company, owner, membership = make_company()
    team = _team(company)
    worker_a, worker_b = _worker(company), _worker(company)
    services_org.add_member(team, worker_a, membership=membership)
    services_org.add_member(team, worker_b, membership=membership)
    project = _project(company)
    # worker_a аллакай бо ҳамон ҳадаф/сана таъин шудааст.
    existing = _assignment(company, membership, worker_a, project)
    team_assignment = services_assignment.create_team_assignment(
        company, membership=membership, team=team, project=project, start_date=START_DATE
    )
    resp = auth_client(owner, company).post(
        f"{TEAM_ASSIGNMENTS_URL}{team_assignment.id}/activate/",
        {"expected_version": team_assignment.row_version},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert WorkerAssignment.objects.filter(worker=worker_a, project=project).count() == 1
    assert WorkerAssignment.objects.filter(worker=worker_b, project=project).count() == 1
    existing.refresh_from_db()
    assert existing.status == "planned"  # сатри мавҷуда ламс нашуд


def test_team_activate_skips_inactive_member(make_company, auth_client):
    company, owner, membership = make_company()
    team = _team(company)
    healthy, suspended = _worker(company), _worker(company)
    services_org.add_member(team, healthy, membership=membership)
    services_org.add_member(team, suspended, membership=membership)
    suspended.status = WorkerProfile.Status.SUSPENDED
    suspended.save(update_fields=["status", "updated_at"])
    project = _project(company)
    team_assignment = services_assignment.create_team_assignment(
        company, membership=membership, team=team, project=project, start_date=START_DATE
    )
    resp = auth_client(owner, company).post(
        f"{TEAM_ASSIGNMENTS_URL}{team_assignment.id}/activate/",
        {"expected_version": team_assignment.row_version},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert WorkerAssignment.objects.filter(worker=healthy).count() == 1
    assert not WorkerAssignment.objects.filter(worker=suspended).exists()
    # Snapshot таърихи пурраи ҳайатро дорад — ҳатто узви гузаронидашуда.
    assert set(resp.json()["members_snapshot"]) == {str(healthy.id), str(suspended.id)}


def test_team_assignment_cross_project_task_rejected(make_company, auth_client):
    company, owner, membership = make_company()
    team = _team(company)
    project = _project(company)
    foreign_task = _task(company, _project(company))
    resp = auth_client(owner, company).post(
        TEAM_ASSIGNMENTS_URL,
        {
            "team": str(team.id),
            "project": str(project.id),
            "task": str(foreign_task.id),
            "start_date": START,
        },
        format="json",
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "assignment_invalid"


def test_team_assignment_complete_and_terminal_guard(make_company, auth_client):
    company, owner, membership = make_company()
    team = _team(company)
    worker = _worker(company)
    services_org.add_member(team, worker, membership=membership)
    team_assignment = services_assignment.create_team_assignment(
        company, membership=membership, team=team, project=_project(company), start_date=START_DATE
    )
    services_assignment.activate_team_assignment(team_assignment, membership=membership)
    client = auth_client(owner, company)
    completed = client.post(
        f"{TEAM_ASSIGNMENTS_URL}{team_assignment.id}/complete/",
        {"expected_version": team_assignment.row_version},
        format="json",
    )
    assert completed.status_code == 200, completed.json()
    assert completed.json()["status"] == "completed"
    with pytest.raises(err.InvalidStatusTransition):
        services_assignment.activate_team_assignment(team_assignment, membership=membership)


# =============================================================================
# Roster
# =============================================================================
def test_roster_returns_active_assignments_only(make_company, auth_client):
    company, owner, membership = make_company()
    project = _project(company)
    trade = _trade(company)
    active_worker = _worker(company)
    active = _assignment(
        company, membership, active_worker, project, trade=trade, allocation_percent=80
    )
    _activate(active, membership)
    _assignment(company, membership, _worker(company), project)  # planned — набояд ояд
    team = _team(company)
    services_org.add_member(team, active_worker, membership=membership)
    team_assignment = services_assignment.create_team_assignment(
        company, membership=membership, team=team, project=project, start_date=START_DATE
    )
    services_assignment.activate_team_assignment(team_assignment, membership=membership)

    resp = auth_client(owner, company).get(f"/api/v1/workforce/projects/{project.id}/roster/")
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["project_id"] == str(project.id)
    workers = body["workers"]
    assert {row["worker"] for row in workers} == {str(active_worker.id)}
    # Фаъолсозии даста таъиноти мавҷудаи ҳамон worker-ро такрор накард
    # (идемпотентӣ) — танҳо як сатр бо иқтидор ва касб.
    assert [row["allocation_percent"] for row in workers] == [80]
    assert workers[0]["trade_code"] == trade.code
    assert [row["team"] for row in body["teams"]] == [str(team.id)]


def test_roster_foreign_project_404(make_company, auth_client):
    company_a, _, _ = make_company(name="Alpha LLC", slug="alpha")
    company_b, owner_b, _ = make_company(name="Beta LLC", slug="beta")
    foreign_project = _project(company_a)
    resp = auth_client(owner_b, company_b).get(
        f"/api/v1/workforce/projects/{foreign_project.id}/roster/"
    )
    assert resp.status_code == 404


# =============================================================================
# Изолятсияи tenant, иҷозатҳо, locking
# =============================================================================
def test_assignment_tenant_isolation(make_company, auth_client):
    company_a, _, membership_a = make_company(name="Alpha LLC", slug="alpha2")
    company_b, owner_b, _ = make_company(name="Beta LLC", slug="beta2")
    foreign = _assignment(company_a, membership_a, _worker(company_a), _project(company_a))
    client = auth_client(owner_b, company_b)
    assert client.get(f"{ASSIGNMENTS_URL}{foreign.id}/").status_code == 404
    assert client.get(ASSIGNMENTS_URL).json()["results"] == []


def test_cross_tenant_worker_reference_rejected_400(make_company, auth_client):
    company_a, owner_a, _ = make_company(name="Alpha LLC", slug="alpha3")
    company_b, _, _ = make_company(name="Beta LLC", slug="beta3")
    foreign_worker = _worker(company_b)
    resp = auth_client(owner_a, company_a).post(
        ASSIGNMENTS_URL, _payload(foreign_worker, _project(company_a)), format="json"
    )
    # TenantPrimaryKeyRelatedField: ID-и бегона дар queryset нест -> 400.
    assert resp.status_code == 400


def test_create_requires_assign_permission(make_company, make_user, auth_client):
    company, _, _ = make_company()
    viewer = make_user()
    _member(company, viewer, role="accountant")  # workforce.view, БЕ assign
    client = auth_client(viewer, company)
    assert client.get(ASSIGNMENTS_URL).status_code == 200
    resp = client.post(
        ASSIGNMENTS_URL, _payload(_worker(company), _project(company)), format="json"
    )
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "workforce.assign"


def test_activate_rejects_stale_version_409(make_company, auth_client):
    company, owner, membership = make_company()
    assignment = _assignment(company, membership, _worker(company), _project(company))
    resp = auth_client(owner, company).post(
        f"{ASSIGNMENTS_URL}{assignment.id}/activate/",
        {"expected_version": assignment.row_version + 5},
        format="json",
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "stale_version"


def test_destroy_soft_deletes_and_unsyncs(make_company, make_user, auth_client):
    company, owner, membership = make_company()
    user = make_user()
    project = _project(company)
    task = _task(company, project)
    worker = _worker(company, user=user)
    assignment = _assignment(company, membership, worker, project, task=task)
    _activate(assignment, membership)
    assert ConstructionTaskAssignee.objects.filter(task=task, user=user).exists()
    resp = auth_client(owner, company).delete(
        f"{ASSIGNMENTS_URL}{assignment.id}/",
        {"expected_version": assignment.row_version},
        format="json",
    )
    assert resp.status_code == 204
    assert not WorkerAssignment.objects.filter(pk=assignment.pk).exists()
    assert WorkerAssignment.all_objects.filter(pk=assignment.pk).exists()
    assert not ConstructionTaskAssignee.objects.filter(task=task, user=user).exists()


# =============================================================================
# Номи лоиҳа дар ҷадвали таъинот (регрессия: UI UUID-и ХОМ чоп мекард)
# =============================================================================
def test_assignment_list_returns_project_name(make_company, auth_client):
    company, owner, membership = make_company()
    project = _project(company)
    # `_project` номро аз тег месозад — номи хондашаванда мегузорем.
    Project.objects.filter(pk=project.pk).update(name="Бинои Сомониён")
    _assignment(company, membership, _worker(company), project)
    rows = auth_client(owner, company).get(ASSIGNMENTS_URL).json()["results"]
    assert rows[0]["project_name"] == "Бинои Сомониён"
    assert rows[0]["project"] == str(project.id)


def test_assignment_project_name_has_no_n_plus_one(make_company, django_assert_num_queries):
    """Queryset-и ВОҚЕИИ viewset аллакай ``select_related("project")`` дорад."""
    from apps.workforce.serializers_assignment import WorkerAssignmentSerializer
    from apps.workforce.views_assignment import WorkerAssignmentViewSet

    company, _, membership = make_company()
    for _index in range(5):
        _assignment(company, membership, _worker(company), _project(company))

    queryset = WorkerAssignmentViewSet.queryset.filter(company=company)
    with django_assert_num_queries(1):
        rows = WorkerAssignmentSerializer(queryset, many=True).data
        assert len({row["project_name"] for row in rows}) == 5


# =============================================================================
# Майдонҳои НОМ дар реестри таъиноти даста (P1-1)
# =============================================================================
# Реестр аллакай `team_code`/`team_name` дорад, вале сутуни «лоиҳа» UUID-и
# хом мемонд. 3 сатр лозим аст: бо 1 сатр N+1 пинҳон мемонад.
def test_team_assignment_list_carries_project_name(make_company, auth_client):
    company, owner, membership = make_company()
    project = _project(company)
    services_assignment.create_team_assignment(
        company,
        membership=membership,
        team=_team(company),
        project=project,
        start_date=START_DATE,
    )

    row = auth_client(owner, company).get(TEAM_ASSIGNMENTS_URL).json()["results"][0]

    assert row["project_name"] == project.name


def test_team_assignment_project_name_does_not_add_queries(make_company, django_assert_num_queries):
    from apps.workforce.serializers_assignment import TeamAssignmentSerializer
    from apps.workforce.views_assignment import TeamAssignmentViewSet

    company, _owner, membership = make_company()
    for _index in range(3):
        services_assignment.create_team_assignment(
            company,
            membership=membership,
            team=_team(company),
            project=_project(company),
            start_date=START_DATE,
        )

    queryset = TeamAssignmentViewSet.queryset.filter(company=company)
    with django_assert_num_queries(1):
        rows = TeamAssignmentSerializer(queryset, many=True).data
    assert len(rows) == 3
    assert all(row["project_name"] for row in rows)
