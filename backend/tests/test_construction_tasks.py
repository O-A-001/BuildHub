"""Phase 5.3 — вазифаҳои сохтмон: матритса, рӯйхати санҷиш, вобастагӣ, амният.

*** ЧАРО ИН ФАЙЛ URLconf-и ХУДРО ДОРАД ***

``apps/construction/urls.py`` дар ин фаза файли МУШТАРАК аст (ҳашт агент
ҳамзамон кор мекунанд) ва аз ҷониби ин агент таҳрир намешавад — сабти
router ба оркестратор тааллуқ дорад. То он васл, тестҳо ҳамин модулро ҳамчун
``ROOT_URLCONF`` истифода мебаранд ва роҳҳоро МАҲЗ дар ҳамон префикс
(``/api/v1/construction/``) mount мекунанд, ки ``apps/common/api/urls_v1.py``
истифода мебарад. Пас аз васл шудани router ҳеҷ URL ва ҳеҷ тест тағйир
намеёбад — тестҳо ҳозир ҳам ҳамон роҳҳои ВОҚЕИРО мезананд.

``config.urls`` низ дохил мешавад: гейти иҷозат аз ҳалли tenant, middleware ва
коркарди хато вобаста аст ва тести «нисфи стек» арзиш надошт.
"""

from __future__ import annotations

from decimal import Decimal

import pytest
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from apps.common import exceptions as err
from apps.construction import services_task
from apps.construction.models import ConstructionLocation, ConstructionStatusHistory
from apps.construction.models import WorkBreakdownNode as Node
from apps.construction.models_task import (
    ConstructionTask,
    ConstructionTaskAssignee,
    ConstructionTaskChecklistItem,
    ConstructionTaskComment,
    TaskFollower,
)
from apps.construction.views_task import ConstructionTaskViewSet
from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from config.urls import urlpatterns as project_urlpatterns

_router = DefaultRouter()
_router.register("tasks", ConstructionTaskViewSet, basename="construction-task")

urlpatterns = [
    path("api/v1/construction/", include(_router.urls)),
    *project_urlpatterns,
]

pytestmark = [pytest.mark.django_db, pytest.mark.urls("tests.test_construction_tasks")]

URL = "/api/v1/construction/tasks/"
S = ConstructionTask.Status


def _detail(task_id) -> str:
    return f"{URL}{task_id}/"


def _member(company, user, role="engineer"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _project(company, code="PRJ1", **kwargs) -> Project:
    return Project.objects.create(company=company, name="Almos Residence", code=code, **kwargs)


def _task(company, project, **kwargs) -> ConstructionTask:
    kwargs.setdefault("title", "Бетонрезии таҳкурсӣ")
    return ConstructionTask.objects.create(company=company, project=project, **kwargs)


def _force(task: ConstructionTask, status: str) -> ConstructionTask:
    """Ҳолатро БЕВОСИТА мегузорад — то setup ба матритсаи санҷидашаванда такя накунад."""
    ConstructionTask.objects.filter(pk=task.pk).update(status=status)
    task.refresh_from_db()
    return task


def _transition(client, task, to_status, *, version=None, **extra):
    payload = {
        "to_status": to_status,
        "expected_version": task.row_version if version is None else version,
        **extra,
    }
    return client.post(f"{_detail(task.pk)}transition/", payload, format="json")


def _error(response) -> str:
    return response.json()["error"]["code"]


@pytest.fixture
def work(make_company):
    """Ширкат + соҳиб + лоиҳа — пойгоҳи қариб ҳамаи тестҳо."""
    company, owner, _membership = make_company("Acme LLC", slug="acme")
    return company, owner, _project(company)


# =============================================================================
# 1. Матритсаи ПУРРАИ гузариш
# =============================================================================
ALL_STATUSES = list(S.values)
ALLOWED_PAIRS = sorted(
    (source, target) for source, targets in services_task.TRANSITIONS.items() for target in targets
)
FORBIDDEN_PAIRS = sorted(
    (source, target)
    for source in ALL_STATUSES
    for target in ALL_STATUSES
    if target not in services_task.TRANSITIONS.get(source, frozenset())
)


def test_matrix_covers_every_status():
    """Ҳар ҳолат бояд дар матритса калид дошта бошад — фаромӯшӣ = дари кушода."""
    assert set(services_task.TRANSITIONS) == set(ALL_STATUSES)
    assert len(ALLOWED_PAIRS) + len(FORBIDDEN_PAIRS) == len(ALL_STATUSES) ** 2


@pytest.mark.parametrize(("source", "target"), ALLOWED_PAIRS, ids=lambda v: str(v))
def test_allowed_transition(work, source, target):
    company, owner, project = work
    task = _force(_task(company, project), source)
    updated, history = services_task.transition_task(
        task=task,
        to_status=target,
        expected_version=task.row_version,
        actor=owner,
        reason="сабаби санҷишӣ",
        has_permission=lambda code: True,
    )
    assert updated.status == target
    assert history.from_status == source
    assert history.to_status == target


@pytest.mark.parametrize(("source", "target"), FORBIDDEN_PAIRS, ids=lambda v: str(v))
def test_forbidden_transition(work, source, target):
    company, owner, project = work
    task = _force(_task(company, project), source)
    with pytest.raises(err.TaskTransitionInvalid) as exc:
        services_task.transition_task(
            task=task,
            to_status=target,
            expected_version=task.row_version,
            actor=owner,
            reason="сабаби санҷишӣ",
            has_permission=lambda code: True,
        )
    assert exc.value.details["from"] == source
    assert exc.value.details["to"] == target
    task.refresh_from_db()
    assert task.status == source


def test_unknown_status_rejected(work):
    company, owner, project = work
    task = _task(company, project)
    with pytest.raises(err.ValidationError):
        services_task.transition_task(
            task=task,
            to_status="teleported",
            expected_version=task.row_version,
            actor=owner,
        )


# =============================================================================
# 2. Сабаб
# =============================================================================
@pytest.mark.parametrize("target", [S.BLOCKED, S.ON_HOLD, S.CANCELLED])
def test_reason_required_targets(work, target):
    company, owner, project = work
    task = _force(_task(company, project), S.READY)
    with pytest.raises(err.ValidationError) as exc:
        services_task.transition_task(
            task=task, to_status=target, expected_version=task.row_version, actor=owner
        )
    assert exc.value.details["field"] == "reason"


@pytest.mark.parametrize(
    ("source", "target"),
    [(S.COMPLETED, S.IN_PROGRESS), (S.VERIFIED, S.IN_PROGRESS), (S.CANCELLED, S.PLANNED)],
)
def test_reopen_requires_reason(work, source, target):
    company, owner, project = work
    task = _force(_task(company, project), source)
    with pytest.raises(err.ValidationError) as exc:
        services_task.transition_task(
            task=task, to_status=target, expected_version=task.row_version, actor=owner
        )
    assert exc.value.details["field"] == "reason"


def test_blocked_reason_stored_and_cleared_on_resume(work):
    company, owner, project = work
    task = _force(_task(company, project), S.IN_PROGRESS)
    task, _ = services_task.transition_task(
        task=task,
        to_status=S.BLOCKED,
        expected_version=task.row_version,
        actor=owner,
        reason="Бетон нарасид",
    )
    assert task.blocked_reason == "Бетон нарасид"
    task, _ = services_task.transition_task(
        task=task, to_status=S.IN_PROGRESS, expected_version=task.row_version, actor=owner
    )
    assert task.blocked_reason == ""


def test_reopen_clears_completion_marks(work):
    company, owner, project = work
    task = _force(_task(company, project), S.IN_PROGRESS)
    task, _ = services_task.transition_task(
        task=task, to_status=S.COMPLETED, expected_version=task.row_version, actor=owner
    )
    assert task.completed_at is not None and task.completed_by_id == owner.pk
    task, _ = services_task.transition_task(
        task=task,
        to_status=S.IN_PROGRESS,
        expected_version=task.row_version,
        actor=owner,
        reason="Сифат қабул нашуд",
    )
    assert task.completed_at is None
    assert task.completed_by_id is None
    assert task.actual_end_date is None


def test_cancel_reason_cleared_on_reopen(work):
    company, owner, project = work
    task = _force(_task(company, project), S.READY)
    task, _ = services_task.transition_task(
        task=task,
        to_status=S.CANCELLED,
        expected_version=task.row_version,
        actor=owner,
        reason="Фармоишгар рад кард",
    )
    assert task.cancel_reason == "Фармоишгар рад кард"
    task, _ = services_task.transition_task(
        task=task,
        to_status=S.PLANNED,
        expected_version=task.row_version,
        actor=owner,
        reason="Фармоишгар фикрашро иваз кард",
    )
    assert task.cancel_reason == ""


# =============================================================================
# 3. Рӯйхати санҷиш
# =============================================================================
def _checklist(task, *, text="Санҷиши арматура", required=True, completed=False):
    from django.utils import timezone

    return ConstructionTaskChecklistItem.objects.create(
        company=task.company,
        task=task,
        text=text,
        is_required=required,
        is_completed=completed,
        completed_at=timezone.now() if completed else None,
    )


def test_completed_blocked_by_pending_required_item(work):
    company, owner, project = work
    task = _force(_task(company, project), S.IN_PROGRESS)
    item = _checklist(task)
    with pytest.raises(err.TaskChecklistIncomplete) as exc:
        services_task.transition_task(
            task=task, to_status=S.COMPLETED, expected_version=task.row_version, actor=owner
        )
    assert str(item.pk) in exc.value.details["pending_item_ids"]
    task.refresh_from_db()
    assert task.status == S.IN_PROGRESS


def test_completed_allowed_when_only_optional_item_pending(work):
    company, owner, project = work
    task = _force(_task(company, project), S.IN_PROGRESS)
    _checklist(task, required=False)
    task, _ = services_task.transition_task(
        task=task, to_status=S.COMPLETED, expected_version=task.row_version, actor=owner
    )
    assert task.status == S.COMPLETED


def test_completed_allowed_after_required_item_completed(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    task = _force(_task(company, project), S.IN_PROGRESS)
    item = _checklist(task)
    client = auth_client(owner, company)
    done = client.post(
        f"{_detail(task.pk)}checklist/{item.pk}/complete/",
        {"expected_version": task.row_version},
        format="json",
    )
    assert done.status_code == 200, done.json()
    assert done.json()["is_completed"] is True
    task.refresh_from_db()
    resp = _transition(client, task, S.COMPLETED)
    assert resp.status_code == 200, resp.json()


def test_checklist_item_cannot_be_completed_twice(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    task = _force(_task(company, project), S.IN_PROGRESS)
    item = _checklist(task)
    client = auth_client(owner, company)
    first = client.post(
        f"{_detail(task.pk)}checklist/{item.pk}/complete/",
        {"expected_version": task.row_version},
        format="json",
    )
    assert first.status_code == 200
    task.refresh_from_db()
    second = client.post(
        f"{_detail(task.pk)}checklist/{item.pk}/complete/",
        {"expected_version": task.row_version},
        format="json",
    )
    assert second.status_code == 409
    assert second.json()["error"]["details"]["reason"] == "checklist_item_already_completed"


def test_checklist_item_of_another_task_is_not_found(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    task = _force(_task(company, project), S.IN_PROGRESS)
    other = _task(company, project, title="Кори дигар")
    stranger = _checklist(other)
    client = auth_client(owner, company)
    resp = client.post(
        f"{_detail(task.pk)}checklist/{stranger.pk}/complete/",
        {"expected_version": task.row_version},
        format="json",
    )
    assert resp.status_code == 404


def test_checklist_add_bumps_task_version(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    task = _task(company, project)
    client = auth_client(owner, company)
    resp = client.post(
        f"{_detail(task.pk)}checklist/",
        {"expected_version": task.row_version, "text": "Тозагии майдон", "is_required": True},
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    before = task.row_version
    task.refresh_from_db()
    assert task.row_version == before + 1


def test_checklist_item_rejected_on_completed_task(work):
    company, owner, project = work
    task = _force(_task(company, project), S.COMPLETED)
    with pytest.raises(err.Conflict) as exc:
        services_task.add_checklist_item(
            task=task, expected_version=task.row_version, actor=owner, text="Дер"
        )
    assert exc.value.details["reason"] == "task_already_completed"


def test_checklist_evidence_must_be_private(work):
    company, owner, project = work
    task = _force(_task(company, project), S.IN_PROGRESS)
    item = _checklist(task)
    public_file = FileObject.objects.create(
        company=company,
        original_filename="photo.jpg",
        object_key="companies/x/public/1",
        bucket="b",
        content_type="image/jpeg",
        is_private=False,
    )
    with pytest.raises(err.ValidationError) as exc:
        services_task.complete_checklist_item(
            task=task,
            item_id=item.pk,
            expected_version=task.row_version,
            actor=owner,
            evidence=public_file,
        )
    assert exc.value.details["reason"] == "file_must_be_private"


def test_checklist_evidence_from_other_company_rejected(make_company):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta")
    task = _force(_task(company_a, _project(company_a)), S.IN_PROGRESS)
    item = _checklist(task)
    foreign = FileObject.objects.create(
        company=company_b,
        original_filename="p.jpg",
        object_key="companies/y/private/1",
        bucket="b",
        content_type="image/jpeg",
    )
    with pytest.raises(err.ConstructionWrongTenant):
        services_task.complete_checklist_item(
            task=task,
            item_id=item.pk,
            expected_version=task.row_version,
            actor=owner_a,
            evidence=foreign,
        )


# =============================================================================
# 4. Пешрафт
# =============================================================================
def test_completion_forces_progress_to_100(work):
    company, owner, project = work
    task = _force(_task(company, project, progress_percent=Decimal("40.00")), S.IN_PROGRESS)
    task, _ = services_task.transition_task(
        task=task, to_status=S.COMPLETED, expected_version=task.row_version, actor=owner
    )
    assert task.progress_percent == Decimal("100.00")


def test_completion_rejects_progress_below_100(work):
    company, owner, project = work
    task = _force(_task(company, project), S.IN_PROGRESS)
    with pytest.raises(err.ValidationError) as exc:
        services_task.transition_task(
            task=task,
            to_status=S.COMPLETED,
            expected_version=task.row_version,
            actor=owner,
            progress_percent=Decimal("90.00"),
        )
    assert exc.value.details["reason"] == "must_be_100_on_completion"


def test_progress_out_of_range_rejected(work):
    company, owner, project = work
    task = _force(_task(company, project), S.IN_PROGRESS)
    with pytest.raises(err.ValidationError) as exc:
        services_task.update_task(
            task=task,
            expected_version=task.row_version,
            actor=owner,
            fields={"progress_percent": Decimal("140")},
        )
    assert exc.value.details["reason"] == "out_of_range"


def test_progress_is_decimal_not_float(work):
    company, owner, project = work
    task = _force(_task(company, project), S.IN_PROGRESS)
    task = services_task.update_task(
        task=task,
        expected_version=task.row_version,
        actor=owner,
        fields={"progress_percent": "33.335"},
    )
    assert isinstance(task.progress_percent, Decimal)
    assert task.progress_percent == Decimal("33.34")


def test_reopen_keeps_measured_progress(work):
    company, owner, project = work
    task = _force(_task(company, project), S.IN_PROGRESS)
    task, _ = services_task.transition_task(
        task=task, to_status=S.COMPLETED, expected_version=task.row_version, actor=owner
    )
    task, _ = services_task.transition_task(
        task=task,
        to_status=S.IN_PROGRESS,
        expected_version=task.row_version,
        actor=owner,
        reason="Бознигарӣ",
    )
    assert task.progress_percent == Decimal("100.00")


# =============================================================================
# 5. Вобастагӣ
# =============================================================================
def test_start_blocked_by_incomplete_predecessor(work):
    company, owner, project = work
    earlier = _force(_task(company, project, title="Кофтуков"), S.IN_PROGRESS)
    task = _force(_task(company, project), S.READY)
    task.predecessors.set([earlier])
    with pytest.raises(err.TaskBlockedByDependency) as exc:
        services_task.transition_task(
            task=task, to_status=S.IN_PROGRESS, expected_version=task.row_version, actor=owner
        )
    assert str(earlier.pk) in exc.value.details["blocking_task_ids"]


@pytest.mark.parametrize("satisfied", [S.COMPLETED, S.VERIFIED, S.CANCELLED])
def test_satisfied_predecessor_does_not_block(work, satisfied):
    company, owner, project = work
    earlier = _force(_task(company, project, title="Кофтуков"), satisfied)
    task = _force(_task(company, project), S.READY)
    task.predecessors.set([earlier])
    task, _ = services_task.transition_task(
        task=task, to_status=S.IN_PROGRESS, expected_version=task.row_version, actor=owner
    )
    assert task.status == S.IN_PROGRESS


def test_self_dependency_rejected(work):
    company, owner, project = work
    task = _task(company, project)
    with pytest.raises(err.DependencyCycleDetected) as exc:
        services_task.update_task(
            task=task,
            expected_version=task.row_version,
            actor=owner,
            fields={},
            predecessors=[task],
        )
    assert exc.value.details["reason"] == "self_dependency"


def test_dependency_cycle_rejected(work):
    company, owner, project = work
    first = _task(company, project, title="Як")
    second = _task(company, project, title="Ду")
    second.predecessors.set([first])
    with pytest.raises(err.DependencyCycleDetected):
        services_task.update_task(
            task=first,
            expected_version=first.row_version,
            actor=owner,
            fields={},
            predecessors=[second],
        )


def test_cross_project_dependency_rejected(work):
    company, owner, project = work
    other_project = _project(company, code="PRJ2")
    outsider = _task(company, other_project, title="Аз лоиҳаи дигар")
    task = _task(company, project)
    with pytest.raises(err.DependencyCrossProject):
        services_task.update_task(
            task=task,
            expected_version=task.row_version,
            actor=owner,
            fields={},
            predecessors=[outsider],
        )


def test_cross_tenant_dependency_rejected(make_company):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta")
    task = _task(company_a, _project(company_a))
    foreign = _task(company_b, _project(company_b), title="Бегона")
    with pytest.raises(err.ConstructionWrongTenant):
        services_task.update_task(
            task=task,
            expected_version=task.row_version,
            actor=owner_a,
            fields={},
            predecessors=[foreign],
        )


def test_reopen_is_not_blocked_by_dependency(work):
    """Бозкушоӣ роҳи ИСЛОҲ аст — бастани он маълумоти нодурустро абадӣ мекард."""
    company, owner, project = work
    earlier = _force(_task(company, project, title="Кофтуков"), S.IN_PROGRESS)
    task = _force(_task(company, project), S.COMPLETED)
    task.predecessors.set([earlier])
    task, _ = services_task.transition_task(
        task=task,
        to_status=S.IN_PROGRESS,
        expected_version=task.row_version,
        actor=owner,
        reason="Ислоҳи хатои сабт",
    )
    assert task.status == S.IN_PROGRESS


# =============================================================================
# 6. Ҷойгиршавӣ ва гиреҳи WBS
# =============================================================================
def _location(company, project, **kwargs) -> ConstructionLocation:
    kwargs.setdefault("kind", ConstructionLocation.Kind.ZONE)
    kwargs.setdefault("zone", ConstructionLocation.Zone.SITE)
    kwargs.setdefault("label", "Майдон")
    return ConstructionLocation.objects.create(company=company, project=project, **kwargs)


def test_location_from_other_project_rejected(work):
    company, owner, project = work
    other_project = _project(company, code="PRJ2")
    place = _location(company, other_project)
    with pytest.raises(err.ConstructionLocationInvalid) as exc:
        services_task.create_task(
            company=company, actor=owner, project=project, title="Кор", location=place
        )
    assert exc.value.details["reason"] == "location_not_in_project"


def test_location_from_other_company_rejected(make_company):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta")
    project_a = _project(company_a)
    foreign = _location(company_b, _project(company_b))
    with pytest.raises(err.ConstructionLocationInvalid):
        services_task.create_task(
            company=company_a, actor=owner_a, project=project_a, title="Кор", location=foreign
        )


def test_location_from_same_project_accepted(work):
    company, owner, project = work
    place = _location(company, project)
    task = services_task.create_task(
        company=company, actor=owner, project=project, title="Кор", location=place
    )
    assert task.location_id == place.pk


def test_wbs_node_from_other_project_rejected(work):
    company, owner, project = work
    other_project = _project(company, code="PRJ2")
    node = Node.objects.create(company=company, project=other_project, code="A1", name="Гиреҳ")
    with pytest.raises(err.HierarchyMismatch) as exc:
        services_task.create_task(
            company=company, actor=owner, project=project, title="Кор", wbs_node=node
        )
    assert exc.value.details["reason"] == "node_not_in_project"


# =============================================================================
# 7. Иҷрокунанда ва таъин
# =============================================================================
def test_assignee_must_be_active_member(work, make_user):
    company, owner, project = work
    outsider = make_user("outsider@example.com")
    task = _task(company, project)
    with pytest.raises(err.CrossTenantReference) as exc:
        services_task.assign_task(
            task=task, expected_version=task.row_version, actor=owner, assignees=[outsider]
        )
    assert exc.value.details["field"] == "assignees"


def test_suspended_member_cannot_be_assigned(work, make_user):
    company, owner, project = work
    user = make_user("susp@example.com")
    membership = _member(company, user)
    membership.status = Membership.Status.SUSPENDED
    membership.save(update_fields=["status"])
    task = _task(company, project)
    with pytest.raises(err.CrossTenantReference):
        services_task.assign_task(
            task=task, expected_version=task.row_version, actor=owner, assignees=[user]
        )


def test_assign_sets_responsible_and_crew(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    worker = make_user("worker@example.com")
    _member(company, worker)
    task = _task(company, project)
    client = auth_client(owner, company)
    resp = client.post(
        f"{_detail(task.pk)}assign/",
        {
            "expected_version": task.row_version,
            "responsible_user": str(worker.pk),
            "assignees": [str(worker.pk)],
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    task.refresh_from_db()
    assert task.responsible_user_id == worker.pk
    assert ConstructionTaskAssignee.objects.filter(task=task, user=worker).count() == 1


def test_assign_replaces_previous_crew(work, make_user):
    company, owner, project = work
    first = make_user("a@example.com")
    second = make_user("b@example.com")
    _member(company, first)
    _member(company, second)
    task = _task(company, project)
    task = services_task.assign_task(
        task=task, expected_version=task.row_version, actor=owner, assignees=[first]
    )
    task = services_task.assign_task(
        task=task, expected_version=task.row_version, actor=owner, assignees=[second]
    )
    live = set(task.task_assignees.values_list("user_id", flat=True))
    assert live == {second.pk}
    # Сатри кӯҳна soft-delete шудааст, на нест — таърихи бригада мемонад.
    assert ConstructionTaskAssignee.all_objects.filter(task=task, user=first).exists()


def test_assign_rejected_on_terminal_task(work, make_user):
    company, owner, project = work
    worker = make_user("w@example.com")
    _member(company, worker)
    task = _force(_task(company, project), S.CANCELLED)
    with pytest.raises(err.Conflict) as exc:
        services_task.assign_task(
            task=task, expected_version=task.row_version, actor=owner, assignees=[worker]
        )
    assert exc.value.details["reason"] == "terminal_status"


# =============================================================================
# 8. Иҷозатҳо
# =============================================================================
def test_verified_requires_approve_permission(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    engineer = make_user("eng@example.com")
    _member(company, engineer, "engineer")  # construction.manage, вале approve НЕ
    task = _force(_task(company, project), S.COMPLETED)
    client = auth_client(engineer, company)
    resp = _transition(client, task, S.VERIFIED)
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "construction.approve"


def test_owner_can_verify(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    task = _force(_task(company, project), S.COMPLETED)
    client = auth_client(owner, company)
    resp = _transition(client, task, S.VERIFIED)
    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == S.VERIFIED


def test_employee_without_construction_view_gets_403(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    user = make_user("emp@example.com")
    _member(company, user, "employee")
    client = auth_client(user, company)
    resp = client.get(URL)
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "construction.view"


def test_contractor_can_read_but_not_create(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    user = make_user("contractor@example.com")
    _member(company, user, "contractor")
    client = auth_client(user, company)
    assert client.get(URL).status_code == 200
    resp = client.post(URL, {"project": str(project.pk), "title": "Кор"}, format="json")
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "construction.manage"


def test_engineer_cannot_archive(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    engineer = make_user("eng2@example.com")
    _member(company, engineer, "engineer")
    task = _task(company, project)
    client = auth_client(engineer, company)
    resp = client.post(
        f"{_detail(task.pk)}archive/", {"expected_version": task.row_version}, format="json"
    )
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "construction.archive"


def test_contractor_cannot_assign(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    user = make_user("c2@example.com")
    _member(company, user, "contractor")
    task = _task(company, project)
    client = auth_client(user, company)
    resp = client.post(
        f"{_detail(task.pk)}assign/", {"expected_version": task.row_version}, format="json"
    )
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "construction.assign"


def test_every_viewset_action_has_permission_key():
    """Калиди набуда = action-и БЕ санҷиш. Ин тест ҳамон фаромӯширо мегирад."""
    view = ConstructionTaskViewSet
    dynamic = {
        name
        for name in dir(view)
        if getattr(getattr(view, name, None), "mapping", None) is not None
    }
    # Агар усули ошкоркунӣ шиканад, маҷмӯа холӣ мешавад ва тест ҳамеша сабз
    # мемонад — маҳз ҳамин «тести бемаънӣ» хатарноктар аз набудани тест аст.
    assert len(dynamic) >= 15
    covered = set(view.required_permissions) | {"checklist", "comments", "attachments", "followers"}
    missing = sorted(dynamic - covered)
    assert missing == []
    # Ва баръакс: калиди барзиёд маънои action-и нестшуда ва харитаи кӯҳнаро дорад.
    assert sorted(set(view.required_permissions) - dynamic) == [
        "create",
        "list",
        "partial_update",
        "retrieve",
    ]


# =============================================================================
# 9. Изолятсияи tenant
# =============================================================================
def test_cross_tenant_task_detail_returns_404(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta")
    foreign = _task(company_b, _project(company_b), title="Кори бегона")
    client = auth_client(owner_a, company_a)
    resp = client.get(_detail(foreign.pk))
    assert resp.status_code == 404
    assert _error(resp) == "not_found"


def test_cross_tenant_task_absent_from_list(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta")
    foreign = _task(company_b, _project(company_b), title="Кори бегона")
    client = auth_client(owner_a, company_a)
    ids = {row["id"] for row in client.get(URL).json()["results"]}
    assert str(foreign.pk) not in ids


def test_cross_tenant_transition_returns_404(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta")
    foreign = _force(_task(company_b, _project(company_b)), S.READY)
    client = auth_client(owner_a, company_a)
    resp = _transition(client, foreign, S.IN_PROGRESS)
    assert resp.status_code == 404


def test_unknown_uuid_returns_404(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    resp = client.get(_detail("11111111-1111-4111-8111-111111111111"))
    assert resp.status_code == 404


def test_cross_tenant_history_is_not_visible(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta")
    foreign = _task(company_b, _project(company_b))
    client = auth_client(owner_a, company_a)
    assert client.get(f"{_detail(foreign.pk)}history/").status_code == 404


# =============================================================================
# 10. Version ва қулф
# =============================================================================
def test_transition_requires_expected_version(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    task = _force(_task(company, _project(company)), S.READY)
    client = auth_client(owner, company)
    resp = client.post(
        f"{_detail(task.pk)}transition/", {"to_status": S.IN_PROGRESS}, format="json"
    )
    assert resp.status_code == 400
    assert _error(resp) == "expected_version_required"


def test_transition_with_stale_version_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    task = _force(_task(company, _project(company)), S.READY)
    client = auth_client(owner, company)
    resp = _transition(client, task, S.IN_PROGRESS, version=task.row_version - 1)
    assert resp.status_code == 409
    assert _error(resp) == "stale_version"
    assert resp.json()["error"]["details"]["current_version"] == task.row_version


def test_patch_with_stale_version_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    task = _task(company, _project(company))
    client = auth_client(owner, company)
    resp = client.patch(
        _detail(task.pk),
        {"expected_version": task.row_version + 5, "title": "Номи нав"},
        format="json",
    )
    assert resp.status_code == 409
    assert _error(resp) == "stale_version"


def test_invalid_expected_version_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    task = _task(company, _project(company))
    client = auth_client(owner, company)
    resp = client.patch(_detail(task.pk), {"expected_version": "ним", "title": "X"}, format="json")
    assert resp.status_code == 400
    assert _error(resp) == "invalid_expected_version"


def test_row_version_bumped_by_every_mutation(work):
    company, owner, project = work
    task = _force(_task(company, project), S.READY)
    start = task.row_version
    task, _ = services_task.transition_task(
        task=task, to_status=S.IN_PROGRESS, expected_version=task.row_version, actor=owner
    )
    assert task.row_version == start + 1
    task = services_task.update_task(
        task=task, expected_version=task.row_version, actor=owner, fields={"title": "Дигар"}
    )
    assert task.row_version == start + 2


def test_stale_in_memory_copy_cannot_win(work):
    """Ду нусхаи ҳамон сатр — дуюмаш бояд 409 гирад, на хомӯшона нависад."""
    company, owner, project = work
    task = _force(_task(company, project), S.READY)
    stale = ConstructionTask.objects.get(pk=task.pk)
    services_task.transition_task(
        task=task, to_status=S.IN_PROGRESS, expected_version=task.row_version, actor=owner
    )
    with pytest.raises(err.StaleVersion):
        services_task.transition_task(
            task=stale,
            to_status=S.BLOCKED,
            expected_version=stale.row_version,
            actor=owner,
            reason="сабаб",
        )


# =============================================================================
# 11. Бойгонии волидайн
# =============================================================================
def test_mutation_forbidden_when_project_archived(work):
    company, owner, project = work
    task = _force(_task(company, project), S.READY)
    Project.objects.filter(pk=project.pk).update(status=Project.Status.ARCHIVED)
    task.refresh_from_db()
    with pytest.raises(err.Conflict) as exc:
        services_task.transition_task(
            task=task, to_status=S.IN_PROGRESS, expected_version=task.row_version, actor=owner
        )
    assert exc.value.details["parent"] == "project"


def test_mutation_forbidden_when_wbs_node_archived(work):
    company, owner, project = work
    node = Node.objects.create(company=company, project=project, code="A1", name="Гиреҳ")
    task = _force(_task(company, project, wbs_node=node), S.READY)
    Node.objects.filter(pk=node.pk).update(status=Node.Status.ARCHIVED)
    task.refresh_from_db()
    with pytest.raises(err.Conflict) as exc:
        services_task.transition_task(
            task=task, to_status=S.IN_PROGRESS, expected_version=task.row_version, actor=owner
        )
    assert exc.value.details["parent"] == "wbs_node"


def test_mutation_forbidden_when_task_archived(work):
    company, owner, project = work
    task = _force(_task(company, project), S.READY)
    task = services_task.archive_task(
        task=task, expected_version=task.row_version, actor=owner, reason="Дигар лозим нест"
    )
    with pytest.raises(err.Conflict) as exc:
        services_task.transition_task(
            task=task, to_status=S.IN_PROGRESS, expected_version=task.row_version, actor=owner
        )
    assert exc.value.details["reason"] == "task_archived"


def test_task_creation_forbidden_under_archived_project(work):
    company, owner, project = work
    Project.objects.filter(pk=project.pk).update(status=Project.Status.ARCHIVED)
    project.refresh_from_db()
    with pytest.raises(err.Conflict) as exc:
        services_task.create_task(company=company, actor=owner, project=project, title="Кор")
    assert exc.value.details["parent"] == "project"


def test_archive_then_restore_roundtrip(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    task = _task(company, _project(company))
    client = auth_client(owner, company)
    archived = client.post(
        f"{_detail(task.pk)}archive/",
        {"expected_version": task.row_version, "reason": "Такрор"},
        format="json",
    )
    assert archived.status_code == 200, archived.json()
    assert archived.json()["archived_at"] is not None
    version = archived.json()["row_version"]
    restored = client.post(
        f"{_detail(task.pk)}restore/", {"expected_version": version}, format="json"
    )
    assert restored.status_code == 200
    assert restored.json()["archived_at"] is None


def test_archived_task_hidden_from_list_but_reachable_by_id(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    task = _task(company, _project(company))
    client = auth_client(owner, company)
    client.post(
        f"{_detail(task.pk)}archive/", {"expected_version": task.row_version}, format="json"
    )
    ids = {row["id"] for row in client.get(URL).json()["results"]}
    assert str(task.pk) not in ids
    assert client.get(_detail(task.pk)).status_code == 200
    with_archived = client.get(f"{URL}?include_archived=true").json()["results"]
    assert str(task.pk) in {row["id"] for row in with_archived}


# =============================================================================
# 12. Таърих
# =============================================================================
def test_creation_writes_initial_history_row(work):
    company, owner, project = work
    task = services_task.create_task(
        company=company, actor=owner, project=project, title="Кори нав"
    )
    rows = ConstructionStatusHistory.objects.filter(
        entity_type=services_task.ENTITY, entity_id=task.pk
    )
    assert rows.count() == 1
    assert rows.first().to_status == S.DRAFT


def test_every_transition_writes_history(work):
    company, owner, project = work
    task = _force(_task(company, project), S.DRAFT)
    for target, reason in ((S.PLANNED, ""), (S.READY, ""), (S.IN_PROGRESS, "")):
        task, _ = services_task.transition_task(
            task=task,
            to_status=target,
            expected_version=task.row_version,
            actor=owner,
            reason=reason,
        )
    rows = list(
        ConstructionStatusHistory.objects.filter(
            entity_type=services_task.ENTITY, entity_id=task.pk
        ).order_by("occurred_at")
    )
    assert [row.to_status for row in rows] == [S.PLANNED, S.READY, S.IN_PROGRESS]
    assert rows[0].from_status == S.DRAFT


def test_history_is_append_only(work):
    company, owner, project = work
    task = _force(_task(company, project), S.READY)
    _task_, history = services_task.transition_task(
        task=task, to_status=S.IN_PROGRESS, expected_version=task.row_version, actor=owner
    )
    history.reason = "таҳриф"
    with pytest.raises(ValueError):
        history.save(update_fields=["reason"])
    with pytest.raises(ValueError):
        history.delete()


def test_history_endpoint_returns_rows(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    task = _force(_task(company, _project(company)), S.READY)
    client = auth_client(owner, company)
    assert _transition(client, task, S.IN_PROGRESS).status_code == 200
    resp = client.get(f"{_detail(task.pk)}history/")
    assert resp.status_code == 200
    rows = resp.json()["results"] if isinstance(resp.json(), dict) else resp.json()
    assert any(row["to_status"] == S.IN_PROGRESS for row in rows)


def test_failed_transition_writes_no_history(work):
    company, owner, project = work
    task = _force(_task(company, project), S.DRAFT)
    with pytest.raises(err.TaskTransitionInvalid):
        services_task.transition_task(
            task=task, to_status=S.COMPLETED, expected_version=task.row_version, actor=owner
        )
    assert not ConstructionStatusHistory.objects.filter(
        entity_type=services_task.ENTITY, entity_id=task.pk
    ).exists()


# =============================================================================
# 13. Шарҳҳо ва тозакунии матн
# =============================================================================
def test_comment_with_script_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    task = _task(company, _project(company))
    client = auth_client(owner, company)
    resp = client.post(
        f"{_detail(task.pk)}comments/",
        {"body": "<script>alert(1)</script> салом"},
        format="json",
    )
    assert resp.status_code == 400
    assert resp.json()["error"]["details"]["reason"] == "unsafe_text"
    assert ConstructionTaskComment.objects.filter(task=task).count() == 0


def test_comment_with_spaced_handler_is_rejected(work):
    company, owner, project = work
    task = _task(company, project)
    with pytest.raises(err.ValidationError):
        services_task.add_comment(task=task, actor=owner, body='<img src=x on error = "x">')


def test_comment_strips_harmless_html(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    task = _task(company, _project(company))
    client = auth_client(owner, company)
    resp = client.post(
        f"{_detail(task.pk)}comments/", {"body": "<b>Бетон</b> тайёр"}, format="json"
    )
    assert resp.status_code == 201, resp.json()
    assert resp.json()["body"] == "Бетон тайёр"


def test_comment_listed_after_create(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    task = _task(company, _project(company))
    client = auth_client(owner, company)
    client.post(f"{_detail(task.pk)}comments/", {"body": "Аввалин шарҳ"}, format="json")
    listed = client.get(f"{_detail(task.pk)}comments/")
    assert listed.status_code == 200
    rows = listed.json()["results"] if isinstance(listed.json(), dict) else listed.json()
    assert [row["body"] for row in rows] == ["Аввалин шарҳ"]


def test_comment_rejected_on_archived_task(work):
    company, owner, project = work
    task = _task(company, project)
    task = services_task.archive_task(task=task, expected_version=task.row_version, actor=owner)
    with pytest.raises(err.Conflict):
        services_task.add_comment(task=task, actor=owner, body="Дер шуд")


def test_title_with_script_is_rejected(work):
    company, owner, project = work
    with pytest.raises(err.ValidationError) as exc:
        services_task.create_task(
            company=company, actor=owner, project=project, title="<script>x</script>"
        )
    assert exc.value.details["field"] == "title"


# =============================================================================
# 14. Нозирон
# =============================================================================
def test_follow_and_unfollow_are_idempotent(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    task = _task(company, _project(company))
    watcher = make_user("watch@example.com")
    _member(company, watcher)
    client = auth_client(owner, company)
    url = f"{_detail(task.pk)}followers/"
    assert client.post(url, {"user": str(watcher.pk)}, format="json").status_code == 201
    assert client.post(url, {"user": str(watcher.pk)}, format="json").status_code == 201
    assert TaskFollower.objects.filter(task=task, user=watcher).count() == 1
    off = f"{_detail(task.pk)}unfollow/"
    assert client.post(off, {"user": str(watcher.pk)}, format="json").status_code == 204
    assert client.post(off, {"user": str(watcher.pk)}, format="json").status_code == 204
    assert TaskFollower.objects.filter(task=task, user=watcher).count() == 0


def test_follower_must_be_active_member(work, make_user):
    company, owner, project = work
    outsider = make_user("out@example.com")
    task = _task(company, project)
    with pytest.raises(err.CrossTenantReference):
        services_task.follow_task(task=task, actor=owner, user=outsider)


# =============================================================================
# 15. Замимаҳо (ҳамаи файлҳо PRIVATE)
# =============================================================================
def test_attachment_upload_creates_private_file(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    task = _task(company, _project(company))
    client = auth_client(owner, company)
    resp = client.post(
        f"{_detail(task.pk)}attachments/",
        {"kind": "photo", "filename": "armatura.jpg", "content_type": "image/jpeg", "size": 2048},
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    file_id = resp.json()["attachment"]["file"]
    stored = FileObject.objects.get(pk=file_id)
    assert stored.is_private is True
    assert "armatura.jpg" not in stored.object_key
    attachment_id = resp.json()["attachment"]["id"]
    done = client.post(
        f"{_detail(task.pk)}attachments/{attachment_id}/complete/", {}, format="json"
    )
    assert done.status_code == 200
    assert done.json()["file_status"] == "ready"


def test_attachment_extension_must_match_mime(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    task = _task(company, _project(company))
    client = auth_client(owner, company)
    resp = client.post(
        f"{_detail(task.pk)}attachments/",
        {"kind": "photo", "filename": "shell.png", "content_type": "image/jpeg", "size": 10},
        format="json",
    )
    assert resp.status_code == 415
    assert _error(resp) == "file_extension_mismatch"


def test_attachment_kind_restricts_content_type(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    task = _task(company, _project(company))
    client = auth_client(owner, company)
    resp = client.post(
        f"{_detail(task.pk)}attachments/",
        {"kind": "photo", "filename": "plan.pdf", "content_type": "application/pdf", "size": 10},
        format="json",
    )
    assert resp.status_code == 415
    assert _error(resp) == "file_type_not_allowed"


def test_attachment_of_other_task_returns_404(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    task = _task(company, project)
    other = _task(company, project, title="Дигар")
    client = auth_client(owner, company)
    created = client.post(
        f"{_detail(other.pk)}attachments/",
        {"kind": "photo", "filename": "a.jpg", "content_type": "image/jpeg", "size": 5},
        format="json",
    ).json()["attachment"]["id"]
    resp = client.get(f"{_detail(task.pk)}attachments/{created}/download/")
    assert resp.status_code == 404


# =============================================================================
# 16. API — сохтан, филтр, гузаришҳои имконпазир
# =============================================================================
def test_create_task_starts_in_draft(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    client = auth_client(owner, company)
    resp = client.post(
        URL,
        {"project": str(project.pk), "title": "Гузоштани арматура", "priority": "high"},
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    assert resp.json()["status"] == S.DRAFT
    assert resp.json()["progress_percent"] == "0.00"


def test_status_cannot_be_set_through_patch(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    task = _task(company, _project(company))
    client = auth_client(owner, company)
    resp = client.patch(
        _detail(task.pk),
        {"expected_version": task.row_version, "status": S.COMPLETED},
        format="json",
    )
    # ``status`` дар serializer нест — он хомӯшона партофта мешавад, вале
    # ҳолати вазифа бетағйир мемонад.
    assert resp.status_code == 200, resp.json()
    task.refresh_from_db()
    assert task.status == S.DRAFT


def test_planned_dates_order_validated(work):
    company, owner, project = work
    task = _task(company, project)
    with pytest.raises(err.ScheduleDateInvalid) as exc:
        services_task.update_task(
            task=task,
            expected_version=task.row_version,
            actor=owner,
            fields={"planned_start_date": "2026-05-10", "planned_end_date": "2026-05-01"},
        )
    assert exc.value.details["reason"] == "end_before_start"


def test_patch_rejects_unknown_field(work):
    company, owner, project = work
    task = _task(company, project)
    with pytest.raises(err.ValidationError) as exc:
        services_task.update_task(
            task=task, expected_version=task.row_version, actor=owner, fields={"status": "done"}
        )
    assert exc.value.details["reason"] == "not_updatable"


def test_create_rejects_unknown_priority(work):
    """Serializer ``ChoiceField`` дорад, вале import/фармон аз он намегузарад."""
    company, owner, project = work
    with pytest.raises(err.ValidationError) as exc:
        services_task.create_task(
            company=company, actor=owner, project=project, title="Кор", priority="катастрофӣ"
        )
    assert exc.value.details["field"] == "priority"


def test_create_rejects_negative_estimated_hours(work):
    company, owner, project = work
    with pytest.raises(err.ValidationError) as exc:
        services_task.create_task(
            company=company,
            actor=owner,
            project=project,
            title="Кор",
            estimated_hours=Decimal("-4"),
        )
    assert exc.value.details["reason"] == "negative"


def test_create_rejects_reversed_planned_dates(work):
    from datetime import date

    company, owner, project = work
    with pytest.raises(err.ScheduleDateInvalid) as exc:
        services_task.create_task(
            company=company,
            actor=owner,
            project=project,
            title="Кор",
            planned_start_date=date(2026, 5, 10),
            planned_end_date=date(2026, 5, 1),
        )
    assert exc.value.details["field"] == "planned_end_date"


def test_estimated_hours_stored_as_decimal(work):
    company, owner, project = work
    task = services_task.create_task(
        company=company, actor=owner, project=project, title="Кор", estimated_hours="12.5"
    )
    assert isinstance(task.estimated_hours, Decimal)
    assert task.estimated_hours == Decimal("12.50")


def test_allowed_actions_match_service_matrix(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    task = _force(_task(company, _project(company)), S.IN_PROGRESS)
    client = auth_client(owner, company)
    resp = client.get(f"{_detail(task.pk)}allowed-actions/")
    assert resp.status_code == 200
    targets = {row["to_status"] for row in resp.json()}
    assert targets == set(services_task.TRANSITIONS[S.IN_PROGRESS])
    blocked_gate = next(row for row in resp.json() if row["to_status"] == S.BLOCKED)
    assert blocked_gate["requires_reason"] is True


def test_list_filters_by_status(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    _force(_task(company, project, title="Дар кор"), S.IN_PROGRESS)
    _task(company, project, title="Дар лоиҳа")
    client = auth_client(owner, company)
    rows = client.get(f"{URL}?status={S.IN_PROGRESS}").json()["results"]
    assert [row["title"] for row in rows] == ["Дар кор"]


def test_delete_method_is_not_allowed(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    task = _task(company, _project(company))
    client = auth_client(owner, company)
    assert client.delete(_detail(task.pk)).status_code == 405
