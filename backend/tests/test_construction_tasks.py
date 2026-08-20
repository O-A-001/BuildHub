"""Phase 5.3 — вазифаҳои сохтмон: матритса, рӯйхати санҷиш, вобастагӣ, амният.

*** ЧАРО ИН ФАЙЛ URLconf-и ХУДРО НАДОРАД ***

Пештар ин файл бо маркери бекоркунии URLconf router-и ХУДРО эълон мекард.
Натиҷа маълум буд: тестҳо роҳҳои сунъии ХУДРО месанҷиданд, на роҳҳои ВОҚЕИИ
production. Маҳз ҳамин сӯрохӣ дар домени WBS 72 тести сабзро паҳлӯи endpoint-и
500-диҳанда нигоҳ дошт ва дар Phase 4.5 камбудиро то браузер бурд.

Ҳоло ҳеҷ URLconf-и маҳаллӣ нест. Ҳамаи роҳҳо тавассути ``django.urls.reverse``
аз ``apps/construction/urls.py``-и ВОҚЕӢ (basename-и router:
``construction-task``) гирифта мешаванд. Агар касе роҳро иваз кунад ё
action-ро нест кунад, ``reverse`` ҳамон лаҳза ``NoReverseMatch`` медиҳад — на
ин ки тест хомӯшона сабз бимонад.
"""

from __future__ import annotations

import inspect
from datetime import date, timedelta
from decimal import Decimal

import pytest
from django.urls import reverse
from django.utils import timezone

from apps.common import exceptions as err
from apps.construction import services_task
from apps.construction.models import (
    ConstructionLocation,
    ConstructionRoleAssignment,
    ConstructionStatusHistory,
)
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

pytestmark = [pytest.mark.django_db]

#: Префикси router-и воқеӣ; ``reverse`` онро аз ``config.urls`` мегирад.
BASENAME = "construction-task"

S = ConstructionTask.Status


def _route(action: str, **kwargs) -> str:
    """Роҳи ВОҚЕИИ action-и viewset — сахтдастӣ навишта намешавад."""
    return reverse(f"{BASENAME}-{action}", kwargs=kwargs)


def _detail(task_id) -> str:
    return _route("detail", pk=str(task_id))


#: Роҳи рӯйхат. Дар вақти import ``reverse`` бехатар аст: pytest-django
#: танзимотро пеш аз ҷамъоварӣ бор мекунад.
URL = _route("list")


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
    return client.post(_route("transition", pk=str(task.pk)), payload, format="json")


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

#: *** МАТРИТСАИ МУСТАҚИЛ — ДАСТӢ НАВИШТАШУДА, БЕ IMPORT АЗ SERVICE ***
#:
#: Ин dict қасдан аз ``services_task.TRANSITIONS`` ҳосил НАМЕшавад. Агар
#: рӯйхатҳои «иҷозат» ва «манъ» аз худи реализатсия ҳосил мешуданд, санҷиш
#: тавтологӣ мебуд: кушодани як гузариши манъшуда ҳамзамон рӯйхати «манъ»-ро
#: кӯтоҳ мекард ва ҳамаи тестҳо сабз мемонданд. Маҳз ҳамин сӯрохӣ хатарнок
#: аст, зеро дарвозаи ``construction.approve`` танҳо ба ҷуфти
#: ``(completed, verified)`` баста аст — як калиди иловагӣ дар матритса
#: тасдиқро бе эълони иҷро имконпазир мекунад.
#:
#: Ҳар тағйири дидаву дониста дар домен бояд ИН ҶО низ дастӣ навишта шавад —
#: маҳз ҳамин ду навишти мустақил санҷишро воқеӣ мекунад.
EXPECTED_TRANSITIONS: dict[str, set[str]] = {
    "draft": {"planned", "cancelled"},
    "planned": {"draft", "ready", "on_hold", "cancelled"},
    "ready": {"planned", "in_progress", "blocked", "on_hold", "cancelled"},
    "in_progress": {"blocked", "on_hold", "completed", "cancelled"},
    "blocked": {"in_progress", "on_hold", "cancelled"},
    "on_hold": {"ready", "in_progress", "cancelled"},
    "completed": {"verified", "in_progress"},
    "verified": {"in_progress"},
    "cancelled": {"planned"},
}

#: Гузаришҳое, ки САБАБИ ҳатмӣ мехоҳанд — низ дастӣ.
EXPECTED_REASON_REQUIRED: set[tuple[str, str]] = {
    ("draft", "cancelled"),
    ("planned", "cancelled"),
    ("planned", "on_hold"),
    ("ready", "blocked"),
    ("ready", "on_hold"),
    ("ready", "cancelled"),
    ("in_progress", "blocked"),
    ("in_progress", "on_hold"),
    ("in_progress", "cancelled"),
    ("blocked", "on_hold"),
    ("blocked", "cancelled"),
    ("on_hold", "cancelled"),
    ("completed", "in_progress"),
    ("verified", "in_progress"),
    ("cancelled", "planned"),
}

#: ЯГОНА ҷуфте, ки иҷозати ИЛОВАГӢ мехоҳад. Ҳар ҷуфти дигар набояд дарвозаи
#: иловагӣ дошта бошад — вагарна «худам кардам, худам қабул кардам».
EXPECTED_EXTRA_PERMISSION: dict[tuple[str, str], str] = {
    ("completed", "verified"): "construction.approve",
}

ALLOWED_PAIRS = sorted(
    (source, target) for source, targets in EXPECTED_TRANSITIONS.items() for target in targets
)
FORBIDDEN_PAIRS = sorted(
    (source, target)
    for source in ALL_STATUSES
    for target in ALL_STATUSES
    if target not in EXPECTED_TRANSITIONS.get(source, set())
)


def test_matrix_literal_covers_every_status():
    """Литерали мустақил бояд ҲАР ҳолати домениро дар бар гирад.

    Рақамҳо ошкоро сабт мешаванд: агар матритса васеъ ё танг шавад ва касе
    литералро «мувофиқ» кунад, ҳамин ҷамъбаст фарқро нишон медиҳад.
    """
    assert set(EXPECTED_TRANSITIONS) == set(ALL_STATUSES)
    assert len(ALLOWED_PAIRS) + len(FORBIDDEN_PAIRS) == len(ALL_STATUSES) ** 2
    assert len(ALLOWED_PAIRS) == 25
    assert len(FORBIDDEN_PAIRS) == 56


@pytest.mark.parametrize("source", ALL_STATUSES)
def test_service_matrix_matches_independent_literal(source):
    """Матритсаи реализатсия бояд ба литерали дастӣ ДАҚИҚ баробар бошад.

    Ин тест базаро намезанад — вале маҳз он гузариши иловагии «хомӯшона
    иловашуда»-ро фавран сурх мекунад.
    """
    assert set(services_task.allowed_status_targets(source)) == EXPECTED_TRANSITIONS[source]


@pytest.mark.parametrize(("source", "target"), ALLOWED_PAIRS, ids=lambda v: str(v))
def test_extra_permission_gate_matches_independent_literal(source, target):
    """Дарвозаи иҷозати иловагӣ танҳо дар ҷуфти эълоншуда бошад."""
    expected = EXPECTED_EXTRA_PERMISSION.get((source, target))
    assert services_task.transition_extra_permission(source, target) == expected


@pytest.mark.parametrize(("source", "target"), ALLOWED_PAIRS, ids=lambda v: str(v))
def test_reason_requirement_matches_independent_literal(source, target):
    """Талаби сабаб низ бо литерали дастӣ муқоиса мешавад, на бо худи код."""
    assert services_task.transition_requires_reason(source, target) is (
        (source, target) in EXPECTED_REASON_REQUIRED
    )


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
        _route("complete-checklist-item", pk=str(task.pk), item_id=str(item.pk)),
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
        _route("complete-checklist-item", pk=str(task.pk), item_id=str(item.pk)),
        {"expected_version": task.row_version},
        format="json",
    )
    assert first.status_code == 200
    task.refresh_from_db()
    second = client.post(
        _route("complete-checklist-item", pk=str(task.pk), item_id=str(item.pk)),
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
        _route("complete-checklist-item", pk=str(task.pk), item_id=str(stranger.pk)),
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
        _route("checklist", pk=str(task.pk)),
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
        _route("assign", pk=str(task.pk)),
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
    # Иҷозати ``status`` ҳаст, бинобар ин дархост то ``get_object`` мерасад —
    # ва бе таъиноти лоиҳа он ҷо 404 мешуд. Тест дарвозаи ``approve``-ро
    # месанҷад, на доираро.
    ConstructionRoleAssignment.objects.create(
        company=company,
        project=project,
        user=engineer,
        role=ConstructionRoleAssignment.Role.ENGINEER,
    )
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


def test_verified_unreachable_without_completed_even_for_owner(make_company, auth_client):
    """Тасдиқ бе эълони иҷро — тавассути ROУТИ ВОҚЕИИ HTTP низ манъ.

    Соҳиб ``construction.approve`` дорад, бинобар ин дарвозаи иҷозат ӯро
    намеистонад — ягона монеа матритса аст. Агар касе ба ``in_progress``
    ҳадафи ``verified``-ро илова кунад, маҳз ҳамин тест сурх мешавад.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    task = _force(_task(company, _project(company)), S.IN_PROGRESS)
    client = auth_client(owner, company)
    resp = _transition(client, task, S.VERIFIED, reason="сабаб")
    assert resp.status_code == 422, resp.json()
    assert _error(resp) == "task_transition_invalid"
    task.refresh_from_db()
    assert task.status == S.IN_PROGRESS
    assert task.verified_at is None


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
        _route("archive", pk=str(task.pk)), {"expected_version": task.row_version}, format="json"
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
        _route("assign", pk=str(task.pk)), {"expected_version": task.row_version}, format="json"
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
    assert client.get(_route("history", pk=str(foreign.pk))).status_code == 404


# =============================================================================
# 10. Version ва қулф
# =============================================================================
def test_transition_requires_expected_version(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    task = _force(_task(company, _project(company)), S.READY)
    client = auth_client(owner, company)
    resp = client.post(
        _route("transition", pk=str(task.pk)), {"to_status": S.IN_PROGRESS}, format="json"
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


#: Ҳамаи функсияҳои хидматӣ, ки ``expected_version`` мегиранд. Литерали
#: ДАСТӢ: агар mutation-и нави версиядор пайдо шавад ва ин ҷо навишта нашавад,
#: ``test_versioned_mutation_inventory_is_complete`` фавран сурх мешавад.
VERSIONED_MUTATIONS: set[str] = {
    "add_checklist_item",
    "archive_task",
    "assign_task",
    "complete_checklist_item",
    "restore_task",
    "transition_task",
    "update_task",
}


def test_versioned_mutation_inventory_is_complete():
    """Рӯйхати mutation-ҳои версиядор бояд бо худи модул мувофиқ бошад.

    Бе ин санҷиш номи «ҳар mutation» дар тести поён ваъдаи холӣ мемонд:
    функсияи нав бидуни тест илова мешуд ва ҳеҷ чиз сурх намешуд.
    """
    found = {
        name
        for name, obj in vars(services_task).items()
        # ``__module__`` ҳатмист: ``lock_and_check`` низ ``expected_version``
        # мегирад, вале он ёрирасони муштарак аст, на mutation-и ин домен.
        if inspect.isfunction(obj)
        and obj.__module__ == services_task.__name__
        and not name.startswith("_")
        and "expected_version" in inspect.signature(obj).parameters
    }
    assert found == VERSIONED_MUTATIONS


def test_row_version_bumped_by_every_mutation(work, make_user):
    """ҲАР mutation-и версиядор бояд ``row_version``-ро маҳз як воҳид барад.

    Тартиб қасдан як занҷири ягона аст: агар яке аз mutation-ҳо version-ро
    набардорад, ҳамаи қадамҳои баъдӣ бо ``StaleVersion`` меафтанд — яъне
    камбудӣ пинҳон намемонад.
    """
    company, owner, project = work
    worker = make_user("versioned@example.com")
    _member(company, worker)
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
    task = services_task.assign_task(
        task=task, expected_version=task.row_version, actor=owner, assignees=[worker]
    )
    assert task.row_version == start + 3
    item = services_task.add_checklist_item(
        task=task, expected_version=task.row_version, actor=owner, text="Санҷиши арматура"
    )
    task.refresh_from_db()
    assert task.row_version == start + 4
    services_task.complete_checklist_item(
        task=task, item_id=item.pk, expected_version=task.row_version, actor=owner
    )
    task.refresh_from_db()
    assert task.row_version == start + 5
    task = services_task.archive_task(
        task=task, expected_version=task.row_version, actor=owner, reason="Санҷиш"
    )
    assert task.row_version == start + 6
    task = services_task.restore_task(
        task=task, expected_version=task.row_version, actor=owner, reason="Санҷиш"
    )
    assert task.row_version == start + 7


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
        _route("archive", pk=str(task.pk)),
        {"expected_version": task.row_version, "reason": "Такрор"},
        format="json",
    )
    assert archived.status_code == 200, archived.json()
    assert archived.json()["archived_at"] is not None
    version = archived.json()["row_version"]
    restored = client.post(
        _route("restore", pk=str(task.pk)), {"expected_version": version}, format="json"
    )
    assert restored.status_code == 200
    assert restored.json()["archived_at"] is None


def test_archived_task_hidden_from_list_but_reachable_by_id(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    task = _task(company, _project(company))
    client = auth_client(owner, company)
    client.post(
        _route("archive", pk=str(task.pk)), {"expected_version": task.row_version}, format="json"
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
    resp = client.get(_route("history", pk=str(task.pk)))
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
        _route("comments", pk=str(task.pk)),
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
        _route("comments", pk=str(task.pk)), {"body": "<b>Бетон</b> тайёр"}, format="json"
    )
    assert resp.status_code == 201, resp.json()
    assert resp.json()["body"] == "Бетон тайёр"


def test_comment_listed_after_create(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    task = _task(company, _project(company))
    client = auth_client(owner, company)
    client.post(_route("comments", pk=str(task.pk)), {"body": "Аввалин шарҳ"}, format="json")
    listed = client.get(_route("comments", pk=str(task.pk)))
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
    url = _route("followers", pk=str(task.pk))
    assert client.post(url, {"user": str(watcher.pk)}, format="json").status_code == 201
    assert client.post(url, {"user": str(watcher.pk)}, format="json").status_code == 201
    assert TaskFollower.objects.filter(task=task, user=watcher).count() == 1
    off = _route("unfollow", pk=str(task.pk))
    assert client.post(off, {"user": str(watcher.pk)}, format="json").status_code == 204
    assert client.post(off, {"user": str(watcher.pk)}, format="json").status_code == 204
    assert TaskFollower.objects.filter(task=task, user=watcher).count() == 0


def test_follower_must_be_active_member(work, make_user):
    company, owner, project = work
    outsider = make_user("out@example.com")
    task = _task(company, project)
    with pytest.raises(err.CrossTenantReference):
        services_task.follow_task(task=task, actor=owner, user=outsider)


def test_follow_rejected_on_archived_task(work, make_user):
    """Нозир ба вазифаи БОЙГОНИШУДА илова намешавад — ҳамон дарвозаи ``add_comment``."""
    company, owner, project = work
    watcher = make_user("w-arch@example.com")
    _member(company, watcher)
    task = _task(company, project)
    task = services_task.archive_task(task=task, expected_version=task.row_version, actor=owner)
    with pytest.raises(err.Conflict) as exc:
        services_task.follow_task(task=task, actor=owner, user=watcher)
    assert exc.value.details["reason"] == "task_archived"
    assert TaskFollower.objects.filter(task=task).count() == 0


def test_unfollow_rejected_on_archived_task(work, make_user):
    """Хориҷ кардани нозир низ mutation аст — дар бойгонӣ манъ."""
    company, owner, project = work
    watcher = make_user("w-arch2@example.com")
    _member(company, watcher)
    task = _task(company, project)
    services_task.follow_task(task=task, actor=owner, user=watcher)
    task = services_task.archive_task(task=task, expected_version=task.row_version, actor=owner)
    with pytest.raises(err.Conflict) as exc:
        services_task.unfollow_task(task=task, actor=owner, user=watcher)
    assert exc.value.details["reason"] == "task_archived"
    assert TaskFollower.objects.filter(task=task, user=watcher).count() == 1


def test_follow_rejected_when_project_archived(work, make_user):
    """Бойгонии ВОЛИДАЙН низ дарвозаро мебандад — на танҳо бойгонии худи вазифа."""
    company, owner, project = work
    watcher = make_user("w-arch3@example.com")
    _member(company, watcher)
    task = _task(company, project)
    Project.objects.filter(pk=project.pk).update(status=Project.Status.ARCHIVED)
    task.refresh_from_db()
    with pytest.raises(err.Conflict) as exc:
        services_task.follow_task(task=task, actor=owner, user=watcher)
    assert exc.value.details["parent"] == "project"


def test_follow_on_archived_task_returns_409_over_api(make_company, make_user, auth_client):
    """Ҳамон дарвоза дар роҳи ВОҚЕИИ HTTP — 409, на 201."""
    company, owner, _ = make_company("Acme", slug="acme")
    watcher = make_user("w-api@example.com")
    _member(company, watcher)
    task = _task(company, _project(company))
    client = auth_client(owner, company)
    archived = client.post(
        _route("archive", pk=str(task.pk)), {"expected_version": task.row_version}, format="json"
    )
    assert archived.status_code == 200, archived.json()
    resp = client.post(
        _route("followers", pk=str(task.pk)), {"user": str(watcher.pk)}, format="json"
    )
    assert resp.status_code == 409, resp.json()
    assert resp.json()["error"]["details"]["reason"] == "task_archived"


# =============================================================================
# 15. Замимаҳо (ҳамаи файлҳо PRIVATE)
# =============================================================================
def test_attachment_upload_creates_private_file(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    task = _task(company, _project(company))
    client = auth_client(owner, company)
    resp = client.post(
        _route("attachments", pk=str(task.pk)),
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
        _route("complete-attachment", pk=str(task.pk), attachment_id=str(attachment_id)),
        {},
        format="json",
    )
    assert done.status_code == 200
    assert done.json()["file_status"] == "ready"


def test_attachment_extension_must_match_mime(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    task = _task(company, _project(company))
    client = auth_client(owner, company)
    resp = client.post(
        _route("attachments", pk=str(task.pk)),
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
        _route("attachments", pk=str(task.pk)),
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
        _route("attachments", pk=str(other.pk)),
        {"kind": "photo", "filename": "a.jpg", "content_type": "image/jpeg", "size": 5},
        format="json",
    ).json()["attachment"]["id"]
    resp = client.get(_route("download-attachment", pk=str(task.pk), attachment_id=str(created)))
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
    resp = client.get(_route("allowed-actions", pk=str(task.pk)))
    assert resp.status_code == 200
    targets = {row["to_status"] for row in resp.json()}
    # Муқоиса бо литерали МУСТАҚИЛ, на бо ``services_task.TRANSITIONS``:
    # вагарна васеъшавии матритса ҳамзамон интизории тестро васеъ мекард.
    assert targets == EXPECTED_TRANSITIONS[S.IN_PROGRESS]
    blocked_gate = next(row for row in resp.json() if row["to_status"] == S.BLOCKED)
    assert blocked_gate["requires_reason"] is True
    assert S.VERIFIED not in targets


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


# =============================================================================
# 17. Санаҳои ВОҚЕӢ ҳангоми гузариш — ``IntegrityError`` набояд 500 диҳад
# =============================================================================
def test_completion_with_future_actual_start_is_domain_error(work):
    """Хотима санаи анҷомро ХУДАШ мегузорад — тартиб бояд ПЕШ аз навишт санҷида шавад.

    ``transition_task`` ба ``actual_end_date`` санаи имрӯзро мегузорад. Агар
    ``actual_start_date``-и ОЯНДА сабт шуда бошад, натиҷа маҳдудияти базавии
    ``ck_task_actual_date_order``-ро мешиканад ва корбар «server error»-и 500
    мегирад. Ин ҷо интизорӣ хатои ФАҲМОИ домен аст.
    """
    company, owner, project = work
    task = _force(_task(company, project), S.IN_PROGRESS)
    future = timezone.now().date() + timedelta(days=30)
    task = services_task.update_task(
        task=task,
        expected_version=task.row_version,
        actor=owner,
        fields={"actual_start_date": future},
    )
    with pytest.raises(err.ScheduleDateInvalid) as exc:
        services_task.transition_task(
            task=task, to_status=S.COMPLETED, expected_version=task.row_version, actor=owner
        )
    assert exc.value.details["field"] == "actual_end_date"
    task.refresh_from_db()
    assert task.status == S.IN_PROGRESS
    assert task.actual_end_date is None


def test_completion_with_future_actual_start_returns_422_not_500(make_company, auth_client):
    """Ҳамон роҳ тавассути HTTP: 422-и фаҳмо, на 500-и ``internal_error``."""
    company, owner, _ = make_company("Acme", slug="acme")
    task = _force(_task(company, _project(company)), S.IN_PROGRESS)
    client = auth_client(owner, company)
    future = (timezone.now().date() + timedelta(days=30)).isoformat()
    patched = client.patch(
        _detail(task.pk),
        {"expected_version": task.row_version, "actual_start_date": future},
        format="json",
    )
    assert patched.status_code == 200, patched.json()
    task.refresh_from_db()
    resp = _transition(client, task, S.COMPLETED)
    assert resp.status_code == 422, resp.json()
    assert _error(resp) == "schedule_date_invalid"
    task.refresh_from_db()
    assert task.status == S.IN_PROGRESS


def test_start_with_earlier_actual_end_is_domain_error(work):
    """Оғоз санаи оғозро мегузорад — он набояд аз санаи анҷоми сабтшуда дертар бошад."""
    company, owner, project = work
    task = _force(_task(company, project), S.READY)
    task = services_task.update_task(
        task=task,
        expected_version=task.row_version,
        actor=owner,
        fields={"actual_end_date": date(2020, 1, 1)},
    )
    with pytest.raises(err.ScheduleDateInvalid) as exc:
        services_task.transition_task(
            task=task, to_status=S.IN_PROGRESS, expected_version=task.row_version, actor=owner
        )
    assert exc.value.details["reason"] == "end_before_start"
    task.refresh_from_db()
    assert task.status == S.READY
    assert task.started_at is None


def test_normal_completion_still_sets_actual_end_date(work):
    """Назорати муқобил: дарвозаи нав роҳи МУҚАРРАРИИ хотимаро намебандад."""
    company, owner, project = work
    task = _force(_task(company, project), S.IN_PROGRESS)
    task = services_task.update_task(
        task=task,
        expected_version=task.row_version,
        actor=owner,
        fields={"actual_start_date": date(2026, 1, 10)},
    )
    task, _ = services_task.transition_task(
        task=task, to_status=S.COMPLETED, expected_version=task.row_version, actor=owner
    )
    assert task.status == S.COMPLETED
    assert task.actual_end_date == timezone.now().date()


# =============================================================================
# 18. ``predecessors`` — маҳдудияти tenant дар serializer ва дар санҷиши давра
# =============================================================================
def _create_payload(project, **extra) -> dict:
    return {"project": str(project.pk), "title": "Кори нав", **extra}


def test_foreign_predecessor_is_indistinguishable_from_missing_one(make_company, auth_client):
    """UUID-и ширкати дигар ва UUID-и НЕСТ бояд ЯК ҷавоб диҳанд.

    Фарқи коди хато («аз они шумо нест» ва «умуман нест») оракули мавҷудият
    месозад: дар як дархост тасдиқ мешавад, ки чунин сатр дар система ҳаст.
    """
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta")
    project = _project(company_a)
    foreign = _task(company_b, _project(company_b), title="Бегона")
    client = auth_client(owner_a, company_a)
    with_foreign = client.post(
        URL, _create_payload(project, predecessors=[str(foreign.pk)]), format="json"
    )
    with_ghost = client.post(
        URL,
        _create_payload(project, predecessors=["11111111-1111-4111-8111-111111111111"]),
        format="json",
    )
    assert with_foreign.status_code == with_ghost.status_code == 400
    assert _error(with_foreign) == _error(with_ghost) == "validation_error"
    assert ConstructionTask.objects.filter(company=company_a).count() == 0


def test_foreign_predecessor_on_patch_is_indistinguishable_from_missing_one(
    make_company, auth_client
):
    """Ҳамон қоида барои ``PATCH`` — ҳарду роҳи навишт як дарвоза доранд."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta")
    project = _project(company_a)
    task = _task(company_a, project)
    foreign = _task(company_b, _project(company_b), title="Бегона")
    client = auth_client(owner_a, company_a)
    with_foreign = client.patch(
        _detail(task.pk),
        {"expected_version": task.row_version, "predecessors": [str(foreign.pk)]},
        format="json",
    )
    with_ghost = client.patch(
        _detail(task.pk),
        {
            "expected_version": task.row_version,
            "predecessors": ["11111111-1111-4111-8111-111111111111"],
        },
        format="json",
    )
    assert with_foreign.status_code == with_ghost.status_code == 400
    assert _error(with_foreign) == _error(with_ghost) == "validation_error"
    assert task.predecessors.count() == 0


def test_same_company_predecessor_still_accepted_over_api(make_company, auth_client):
    """Назорати муқобил: пешгузаштаи ҲАМОН ширкат бояд корӣ бимонад."""
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    earlier = _task(company, project, title="Кофтуков")
    client = auth_client(owner, company)
    resp = client.post(URL, _create_payload(project, predecessors=[str(earlier.pk)]), format="json")
    assert resp.status_code == 201, resp.json()
    assert resp.json()["predecessor_ids"] == [str(earlier.pk)]


def test_dependency_cycle_scan_ignores_other_company_rows(make_company):
    """Санҷиши давра бояд ТАНҲО дар дохили ширкат гардад.

    Занҷир ин ҷо қасдан танҳо тавассути сатри ширкати ДИГАР баста мешавад.
    Бе ``for_company()`` пурсиши BFS онро мебинад ва ба ширкати Alpha хатои
    «давра» медиҳад — яъне маълумоти ширкати Beta ба ҷавоби Alpha таъсир
    мекунад.
    """
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta")
    project_a = _project(company_a)
    first = _task(company_a, project_a, title="Як")
    middle = _task(company_a, project_a, title="Ду")
    foreign = _task(company_b, _project(company_b), title="Бегона")
    # Пайванди дастӣ (аз API имконнопазир): first → foreign → middle.
    foreign.predecessors.set([first])
    middle.predecessors.set([foreign])
    updated = services_task.update_task(
        task=first,
        expected_version=first.row_version,
        actor=owner_a,
        fields={},
        predecessors=[middle],
    )
    assert [item.pk for item in updated.predecessors.all()] == [middle.pk]


def test_dependency_cycle_inside_company_still_detected(work):
    """Назорати муқобил: давраи ВОҚЕИИ дохилиширкатӣ бояд ёфта шавад."""
    company, owner, project = work
    first = _task(company, project, title="Як")
    middle = _task(company, project, title="Ду")
    last = _task(company, project, title="Се")
    middle.predecessors.set([first])
    last.predecessors.set([middle])
    with pytest.raises(err.DependencyCycleDetected) as exc:
        services_task.update_task(
            task=first,
            expected_version=first.row_version,
            actor=owner,
            fields={},
            predecessors=[last],
        )
    assert exc.value.details["reason"] == "cycle"
