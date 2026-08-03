"""Phase 5.2 — ҷадвал, marra, вобастагӣ, baseline, тақвим ва critical path.

*** ЧАРО ИН ФАЙЛ `urlpatterns`-и ХУДРО ДОРАД ***

`apps/construction/urls.py` ба оркестратор тааллуқ дорад ва то сабти
`SCHEDULE_URLPATTERNS` роҳҳо дар ROOT_URLCONF нестанд. `pytest.mark.urls`
ҳамон роҳҳоро БО ҲАМОН префикс васл мекунад ва боқимондаи ROOT_URLCONF-и
воқеиро нигоҳ медорад. Пас аз сабти оркестратор ин ҷо чизе тағйир намеёбад —
роҳ ҳамон роҳ мемонад ва тест ҳамон чизро месанҷад.
"""

from __future__ import annotations

from datetime import UTC, date, datetime
from unittest import mock
from uuid import uuid4
from zoneinfo import ZoneInfo

import pytest
from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.urls import include, path

from apps.common import exceptions as err
from apps.construction import services_calendar as cal
from apps.construction import services_schedule as svc
from apps.construction.models import ConstructionStatusHistory, WorkBreakdownNode
from apps.construction.models_schedule import (
    ConstructionMilestone,
    ConstructionSchedule,
    NonWorkingDay,
    ScheduleBaseline,
    ScheduleBaselineEntry,
    ScheduleEntry,
    TaskDependency,
    WorkingCalendar,
)
from apps.construction.views_schedule import SCHEDULE_URLPATTERNS
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from config.urls import urlpatterns as _root_urlpatterns

urlpatterns = [
    path("api/v1/construction/", include(SCHEDULE_URLPATTERNS)),
    *_root_urlpatterns,
]

pytestmark = [
    pytest.mark.django_db,
    pytest.mark.urls("tests.test_construction_schedule"),
]

# --- санаҳои собит (ҳама дар гузашта, то қоидаи «санаи воқеӣ дар оянда» халал
# нарасонад). 2026-03-02 душанбе, 03-06 ҷумъа, 03-07 шанбе, 03-09 душанбе.
MON = date(2026, 3, 2)
WED = date(2026, 3, 4)
FRI = date(2026, 3, 6)
SAT = date(2026, 3, 7)
NEXT_MON = date(2026, 3, 9)
NEXT_TUE = date(2026, 3, 10)
NEXT_WED = date(2026, 3, 11)


# =============================================================================
# Ёрирасонҳо
# =============================================================================
def _member(company, user, role="employee"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _node(company, project, code, name=None, **kwargs):
    return WorkBreakdownNode.objects.create(
        company=company, project=project, code=code, name=name or f"Кор {code}", **kwargs
    )


def _sched_url(project_id) -> str:
    return f"/api/v1/construction/projects/{project_id}/schedule/"


def _entries_url(project_id) -> str:
    return f"{_sched_url(project_id)}entries/"


def _deps_url(project_id) -> str:
    return f"/api/v1/construction/projects/{project_id}/dependencies/"


def _milestones_url(project_id) -> str:
    return f"/api/v1/construction/projects/{project_id}/milestones/"


def _baselines_url(project_id) -> str:
    return f"/api/v1/construction/projects/{project_id}/baselines/"


def _version(client, project_id) -> int:
    return client.get(_sched_url(project_id)).json()["row_version"]


def _code(response) -> str:
    return response.json()["error"]["code"]


@pytest.fixture
def world(make_company, auth_client):
    """Ширкат + лоиҳа + ҷадвал + се гиреҳи WBS."""
    company, owner, _membership = make_company("Sohtmon", slug="sohtmon")
    project = Project.objects.create(company=company, name="Almos", code="ALM")
    client = auth_client(owner, company)
    created = client.post(_sched_url(project.id), {"name": "Ҷадвали Almos"}, format="json")
    assert created.status_code == 201, created.json()
    return {
        "company": company,
        "owner": owner,
        "project": project,
        "client": client,
        "nodes": {code: _node(company, project, code) for code in ("A-010", "B-020", "C-030")},
    }


def _add_entry(world, code, **dates):
    payload = {"node": str(world["nodes"][code].id)}
    payload.update({key: value.isoformat() for key, value in dates.items()})
    return world["client"].post(_entries_url(world["project"].id), payload, format="json")


# =============================================================================
# 1. Тақвим — ҳисоби рӯзҳои корӣ
# =============================================================================
def test_default_spec_is_monday_to_friday():
    spec = cal.default_spec()
    assert spec.working_weekdays == frozenset({0, 1, 2, 3, 4})


def test_weekend_is_not_a_working_day():
    spec = cal.default_spec()
    assert cal.is_working_day(spec, FRI) is True
    assert cal.is_working_day(spec, SAT) is False


def test_holiday_turns_working_day_into_day_off():
    spec = cal.CalendarSpec(
        working_weekdays=frozenset({0, 1, 2, 3, 4}),
        holidays=frozenset({WED}),
        extra_working=frozenset(),
        timezone_name="UTC",
    )
    assert cal.is_working_day(spec, WED) is False


def test_extra_working_day_beats_the_weekend_mask():
    spec = cal.CalendarSpec(
        working_weekdays=frozenset({0, 1, 2, 3, 4}),
        holidays=frozenset(),
        extra_working=frozenset({SAT}),
        timezone_name="UTC",
    )
    assert cal.is_working_day(spec, SAT) is True


def test_add_working_days_skips_the_weekend():
    spec = cal.default_spec()
    # ҷумъа + 1 рӯзи корӣ = душанбеи оянда
    assert cal.add_working_days(spec, FRI, 1) == NEXT_MON


def test_add_working_days_zero_returns_the_same_day():
    spec = cal.default_spec()
    assert cal.add_working_days(spec, SAT, 0) == SAT


def test_add_working_days_goes_backwards():
    spec = cal.default_spec()
    assert cal.add_working_days(spec, NEXT_MON, -1) == FRI


def test_add_working_days_skips_a_holiday():
    spec = cal.CalendarSpec(
        working_weekdays=frozenset({0, 1, 2, 3, 4}),
        holidays=frozenset({WED}),
        extra_working=frozenset(),
        timezone_name="UTC",
    )
    # душанбе + 2 рӯзи корӣ: сешанбе, чоршанбе ид -> панҷшанбе
    assert cal.add_working_days(spec, MON, 2) == date(2026, 3, 5)


def test_working_days_between_is_inclusive():
    spec = cal.default_spec()
    assert cal.working_days_between(spec, MON, FRI) == 5
    assert cal.working_days_between(spec, MON, MON) == 1


def test_working_days_between_counts_across_a_weekend():
    spec = cal.default_spec()
    assert cal.working_days_between(spec, MON, NEXT_MON) == 6


def test_working_days_between_returns_zero_when_reversed():
    spec = cal.default_spec()
    assert cal.working_days_between(spec, FRI, MON) == 0


def test_add_and_between_are_mutually_consistent():
    """`end = add(start, d - 1)` ва `d = between(start, end)` бояд ҷуфт бошанд."""
    spec = cal.default_spec()
    for duration in range(1, 25):
        end = cal.add_working_days(spec, MON, duration - 1)
        assert cal.working_days_between(spec, MON, end) == duration


def test_signed_working_days_is_symmetric():
    spec = cal.default_spec()
    assert cal.signed_working_days(spec, MON, FRI) == 4
    assert cal.signed_working_days(spec, FRI, MON) == -4
    assert cal.signed_working_days(spec, MON, MON) == 0


def test_normalize_working_days_rejects_out_of_range():
    with pytest.raises(err.ScheduleDateInvalid):
        cal.normalize_working_days([0, 7])


def test_normalize_working_days_rejects_empty_list():
    with pytest.raises(err.ScheduleDateInvalid):
        cal.normalize_working_days([])


def test_calendar_with_no_working_day_raises_instead_of_looping():
    spec = cal.CalendarSpec(
        working_weekdays=frozenset({5}),
        holidays=frozenset({SAT, date(2026, 3, 14)}),
        extra_working=frozenset(),
        timezone_name="UTC",
    )
    # Аз 2026-03-02 то ҳудуди сканкунӣ шанбеи корӣ ҳаст, вале ду шанбеи наздик
    # ид аст — ҳисоб бояд ҷавоб диҳад, на осмондарё шавад.
    assert cal.add_working_days(spec, MON, 1) == date(2026, 3, 21)


def test_today_uses_the_calendar_timezone():
    """Сервер дар UTC аст; дар Душанбе соати 20:00-и UTC аллакай рӯзи оянда."""
    frozen = datetime(2026, 3, 2, 20, 0, tzinfo=UTC)
    with mock.patch("apps.construction.services_calendar.timezone.now", return_value=frozen):
        assert cal.today(cal.default_spec(tz_name="UTC")) == date(2026, 3, 2)
        assert cal.today(cal.default_spec(tz_name="Asia/Dushanbe")) == date(2026, 3, 3)


def test_unknown_timezone_falls_back_to_project_default():
    spec = cal.default_spec(tz_name="Mars/Olympus")
    assert spec.tzinfo == ZoneInfo(settings.TIME_ZONE)


def test_project_calendar_overrides_the_company_default(world):
    company, project = world["company"], world["project"]
    WorkingCalendar.objects.create(
        company=company, code="CO", name="Ширкат", working_days=[0, 1, 2, 3, 4], is_default=True
    )
    WorkingCalendar.objects.create(
        company=company,
        project=project,
        code="PRJ",
        name="Лоиҳа",
        working_days=[0, 1, 2, 3, 4, 5],
    )
    spec = cal.resolve_calendar(company, project)
    assert 5 in spec.working_weekdays


def test_company_default_is_used_without_a_project_override(world):
    company = world["company"]
    WorkingCalendar.objects.create(
        company=company, code="CO", name="Ширкат", working_days=[0, 1, 2], is_default=True
    )
    spec = cal.resolve_calendar(company, world["project"])
    assert spec.working_weekdays == frozenset({0, 1, 2})


# =============================================================================
# 2. Ҷадвал ва санаҳои сатр
# =============================================================================
def test_schedule_is_created_once_and_reused(world):
    client, project = world["client"], world["project"]
    again = client.post(_sched_url(project.id), {}, format="json")
    assert again.status_code == 200
    assert ConstructionSchedule.objects.filter(project=project).count() == 1


def test_schedule_creation_writes_status_history(world):
    rows = ConstructionStatusHistory.objects.filter(
        project=world["project"], entity_type="construction_schedule"
    )
    assert rows.count() == 1
    assert rows.first().to_status == ConstructionSchedule.Status.DRAFT


def test_entry_duration_is_calendar_aware(world):
    resp = _add_entry(world, "A-010", planned_start=MON, planned_end=FRI)
    assert resp.status_code == 201, resp.json()
    assert resp.json()["duration_days"] == 5


def test_entry_duration_skips_the_weekend(world):
    resp = _add_entry(world, "A-010", planned_start=MON, planned_end=NEXT_MON)
    assert resp.json()["duration_days"] == 6


def test_entry_duration_drops_a_project_holiday(world):
    calendar = WorkingCalendar.objects.create(
        company=world["company"],
        project=world["project"],
        code="PRJ",
        name="Лоиҳа",
        working_days=[0, 1, 2, 3, 4],
    )
    NonWorkingDay.objects.create(company=world["company"], calendar=calendar, day=WED, name="Ид")
    resp = _add_entry(world, "A-010", planned_start=MON, planned_end=FRI)
    assert resp.json()["duration_days"] == 4


def test_entry_duration_counts_an_extra_working_saturday(world):
    calendar = WorkingCalendar.objects.create(
        company=world["company"],
        project=world["project"],
        code="PRJ",
        name="Лоиҳа",
        working_days=[0, 1, 2, 3, 4],
    )
    NonWorkingDay.objects.create(
        company=world["company"],
        calendar=calendar,
        day=SAT,
        name="Шанбеи корӣ",
        kind=NonWorkingDay.Kind.COMPANY,
        is_working=True,
    )
    resp = _add_entry(world, "A-010", planned_start=MON, planned_end=SAT)
    assert resp.json()["duration_days"] == 6


def test_planned_end_before_start_is_rejected(world):
    resp = _add_entry(world, "A-010", planned_start=FRI, planned_end=MON)
    assert resp.status_code == 422
    assert _code(resp) == "schedule_date_invalid"


def test_actual_end_without_actual_start_is_rejected(world):
    resp = _add_entry(world, "A-010", actual_end=FRI)
    assert resp.status_code == 422
    assert resp.json()["error"]["details"]["field"] == "actual_start"


def test_deadline_before_planned_start_is_rejected(world):
    resp = _add_entry(world, "A-010", planned_start=NEXT_MON, deadline=MON)
    assert resp.status_code == 422
    assert resp.json()["error"]["details"]["field"] == "deadline"


def test_future_actual_start_is_rejected(world):
    future = date(2099, 1, 4)
    resp = _add_entry(world, "A-010", actual_start=future)
    assert resp.status_code == 422
    assert resp.json()["error"]["details"]["field"] == "actual_start"


def test_duplicate_entry_for_the_same_node_conflicts(world):
    assert _add_entry(world, "A-010", planned_start=MON, planned_end=FRI).status_code == 201
    duplicate = _add_entry(world, "A-010", planned_start=MON, planned_end=FRI)
    assert duplicate.status_code == 409
    assert _code(duplicate) == "conflict"


def test_entry_update_requires_the_current_version(world):
    entry_id = _add_entry(world, "A-010", planned_start=MON, planned_end=FRI).json()["id"]
    url = f"{_entries_url(world['project'].id)}{entry_id}/"
    stale = world["client"].patch(
        url, {"planned_end": NEXT_MON.isoformat(), "expected_version": 99}, format="json"
    )
    assert stale.status_code == 409
    assert _code(stale) == "stale_version"
    ok = world["client"].patch(
        url, {"planned_end": NEXT_MON.isoformat(), "expected_version": 1}, format="json"
    )
    assert ok.status_code == 200
    assert ok.json()["duration_days"] == 6


def test_entry_update_revalidates_against_stored_dates(world):
    """PATCH-и як майдон бояд бо санаҳои МАВҶУДА якҷоя санҷида шавад."""
    entry_id = _add_entry(world, "A-010", planned_start=NEXT_MON, planned_end=NEXT_WED).json()["id"]
    url = f"{_entries_url(world['project'].id)}{entry_id}/"
    resp = world["client"].patch(
        url, {"planned_end": MON.isoformat(), "expected_version": 1}, format="json"
    )
    assert resp.status_code == 422
    assert _code(resp) == "schedule_date_invalid"


def test_schedule_status_matrix_blocks_illegal_jump(world):
    client, project = world["client"], world["project"]
    url = f"{_sched_url(project.id)}change-status/"
    bad = client.post(url, {"to_status": "locked", "expected_version": 1}, format="json")
    # `invalid_status_transition` коди умумии мавҷуд аст ва 409 медиҳад (marra
    # коди худро дорад — `milestone_transition_invalid`, 422).
    assert bad.status_code == 409
    assert _code(bad) == "invalid_status_transition"
    assert bad.json()["error"]["details"]["allowed"] == ["active", "archived"]


def test_schedule_status_change_writes_history(world):
    client, project = world["client"], world["project"]
    url = f"{_sched_url(project.id)}change-status/"
    ok = client.post(url, {"to_status": "active", "expected_version": 1}, format="json")
    assert ok.status_code == 200, ok.json()
    assert ConstructionStatusHistory.objects.filter(
        project=project, entity_type="construction_schedule", to_status="active"
    ).exists()


def test_schedule_archive_requires_a_reason(world):
    client, project = world["client"], world["project"]
    url = f"{_sched_url(project.id)}change-status/"
    resp = client.post(url, {"to_status": "archived", "expected_version": 1}, format="json")
    assert resp.status_code == 400
    assert _code(resp) == "validation_error"


# =============================================================================
# 3. Вобастагиҳо
# =============================================================================
def _add_dep(world, predecessor, successor, version, **kwargs):
    payload = {
        "predecessor": str(world["nodes"][predecessor].id),
        "successor": str(world["nodes"][successor].id),
        "expected_version": version,
    }
    payload.update(kwargs)
    return world["client"].post(_deps_url(world["project"].id), payload, format="json")


def test_dependency_is_created_and_bumps_the_graph_version(world):
    resp = _add_dep(world, "A-010", "B-020", 1)
    assert resp.status_code == 201, resp.json()
    assert resp.json()["dependency_type"] == "finish_to_start"
    assert _version(world["client"], world["project"].id) == 2


def test_self_dependency_is_rejected(world):
    node = str(world["nodes"]["A-010"].id)
    resp = world["client"].post(
        _deps_url(world["project"].id),
        {"predecessor": node, "successor": node, "expected_version": 1},
        format="json",
    )
    assert resp.status_code == 422
    assert _code(resp) == "dependency_cycle_detected"
    assert resp.json()["error"]["details"]["reason"] == "self_dependency"


def test_dependency_cycle_is_rejected(world):
    assert _add_dep(world, "A-010", "B-020", 1).status_code == 201
    assert _add_dep(world, "B-020", "C-030", 2).status_code == 201
    closing = _add_dep(world, "C-030", "A-010", 3)
    assert closing.status_code == 422
    assert _code(closing) == "dependency_cycle_detected"
    assert TaskDependency.objects.filter(project=world["project"]).count() == 2


def test_cross_project_dependency_is_rejected(world):
    other = Project.objects.create(company=world["company"], name="Beta", code="BET")
    foreign = _node(world["company"], other, "X-999")
    resp = world["client"].post(
        _deps_url(world["project"].id),
        {
            "predecessor": str(world["nodes"]["A-010"].id),
            "successor": str(foreign.id),
            "expected_version": 1,
        },
        format="json",
    )
    assert resp.status_code == 422
    assert _code(resp) == "dependency_cross_project"


def test_archived_node_cannot_take_a_dependency(world):
    node = world["nodes"]["B-020"]
    node.status = WorkBreakdownNode.Status.ARCHIVED
    node.save(update_fields=["status"])
    resp = _add_dep(world, "A-010", "B-020", 1)
    assert resp.status_code == 422
    assert _code(resp) == "wbs_move_invalid"


def test_duplicate_dependency_conflicts(world):
    assert _add_dep(world, "A-010", "B-020", 1).status_code == 201
    duplicate = _add_dep(world, "A-010", "B-020", 2)
    assert duplicate.status_code == 409
    assert _code(duplicate) == "conflict"


def test_dependency_creation_needs_the_current_graph_version(world):
    stale = _add_dep(world, "A-010", "B-020", 99)
    assert stale.status_code == 409
    assert _code(stale) == "stale_version"


def test_dependency_lag_outside_the_allowed_range_is_rejected(world):
    resp = _add_dep(world, "A-010", "B-020", 1, lag_days=5000)
    assert resp.status_code == 400
    assert _code(resp) == "validation_error"


def test_dependency_delete_is_soft_and_bumps_the_version(world):
    dependency_id = _add_dep(world, "A-010", "B-020", 1).json()["id"]
    resp = world["client"].delete(
        f"{_deps_url(world['project'].id)}{dependency_id}/",
        {"expected_version": 2},
        format="json",
    )
    assert resp.status_code == 204
    assert TaskDependency.objects.filter(pk=dependency_id).count() == 0
    assert TaskDependency.all_objects.filter(pk=dependency_id).count() == 1


def test_find_path_is_deterministic():
    """Ҳамон граф бояд ҳамеша ҲАМОН роҳро диҳад."""
    a, b, c, d = (uuid4() for _ in range(4))
    graph = {a: sorted([b, c], key=str), b: [d], c: [d]}
    first = svc.find_path(graph, a, d)
    for _ in range(5):
        assert svc.find_path(graph, a, d) == first


# =============================================================================
# 4. Marraҳо
# =============================================================================
def _add_milestone(world, name="Супоридани блок", planned=FRI, **kwargs):
    payload = {"name": name, "planned_date": planned.isoformat()}
    payload.update(kwargs)
    return world["client"].post(_milestones_url(world["project"].id), payload, format="json")


def _change_milestone(world, milestone_id, **payload):
    url = f"{_milestones_url(world['project'].id)}{milestone_id}/change-status/"
    return world["client"].post(url, payload, format="json")


def test_milestone_is_created_and_listed(world):
    created = _add_milestone(world)
    assert created.status_code == 201, created.json()
    listed = world["client"].get(_milestones_url(world["project"].id))
    assert listed.status_code == 200
    assert [row["name"] for row in listed.json()["results"]] == ["Супоридани блок"]


def test_milestone_exposes_its_allowed_transitions(world):
    milestone_id = _add_milestone(world).json()["id"]
    detail = world["client"].get(f"{_milestones_url(world['project'].id)}{milestone_id}/")
    assert set(detail.json()["allowed_transitions"]) == {
        "at_risk",
        "achieved",
        "missed",
        "cancelled",
    }


def test_milestone_achieved_requires_an_actual_date(world):
    milestone_id = _add_milestone(world).json()["id"]
    resp = _change_milestone(world, milestone_id, to_status="achieved", expected_version=1)
    assert resp.status_code == 422
    assert _code(resp) == "milestone_transition_invalid"


def test_milestone_reaches_achieved_with_an_actual_date(world):
    milestone_id = _add_milestone(world).json()["id"]
    resp = _change_milestone(
        world,
        milestone_id,
        to_status="achieved",
        expected_version=1,
        actual_date=FRI.isoformat(),
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == "achieved"
    assert resp.json()["allowed_transitions"] == []


def test_achieved_milestone_cannot_be_reopened(world):
    milestone_id = _add_milestone(world).json()["id"]
    _change_milestone(
        world,
        milestone_id,
        to_status="achieved",
        expected_version=1,
        actual_date=FRI.isoformat(),
    )
    reopened = _change_milestone(world, milestone_id, to_status="planned", expected_version=2)
    assert reopened.status_code == 422
    assert _code(reopened) == "milestone_transition_invalid"


def test_milestone_missed_requires_a_reason(world):
    milestone_id = _add_milestone(world).json()["id"]
    resp = _change_milestone(world, milestone_id, to_status="missed", expected_version=1)
    assert resp.status_code == 400
    assert _code(resp) == "validation_error"


def test_milestone_missed_with_reason_writes_history(world):
    milestone_id = _add_milestone(world).json()["id"]
    resp = _change_milestone(
        world, milestone_id, to_status="missed", expected_version=1, reason="Маводд нарасид"
    )
    assert resp.status_code == 200, resp.json()
    row = ConstructionStatusHistory.objects.get(
        entity_type="construction_milestone", entity_id=milestone_id
    )
    assert (row.from_status, row.to_status, row.reason) == ("planned", "missed", "Маводд нарасид")


def test_milestone_future_achievement_date_is_rejected(world):
    milestone_id = _add_milestone(world).json()["id"]
    resp = _change_milestone(
        world,
        milestone_id,
        to_status="achieved",
        expected_version=1,
        actual_date="2099-01-04",
    )
    assert resp.status_code == 422
    assert _code(resp) == "schedule_date_invalid"


def test_milestone_status_change_needs_the_current_version(world):
    milestone_id = _add_milestone(world).json()["id"]
    resp = _change_milestone(world, milestone_id, to_status="at_risk", expected_version=42)
    assert resp.status_code == 409
    assert _code(resp) == "stale_version"


def test_milestone_status_cannot_be_patched_directly(world):
    milestone_id = _add_milestone(world).json()["id"]
    resp = world["client"].patch(
        f"{_milestones_url(world['project'].id)}{milestone_id}/",
        {"status": "achieved", "expected_version": 1},
        format="json",
    )
    assert resp.status_code == 200
    # `status` дар serializer-и навишт нест — бинобар ин нодида гирифта мешавад.
    assert resp.json()["status"] == "planned"


def test_milestone_rejects_a_node_from_another_project(world):
    other = Project.objects.create(company=world["company"], name="Beta", code="BET")
    foreign = _node(world["company"], other, "X-999")
    resp = _add_milestone(world, node=str(foreign.id))
    assert resp.status_code == 400
    assert _code(resp) == "validation_error"


# =============================================================================
# 5. Baseline
# =============================================================================
def _fill_schedule(world):
    _add_entry(world, "A-010", planned_start=MON, planned_end=FRI)
    _add_entry(world, "B-020", planned_start=NEXT_MON, planned_end=NEXT_WED)
    _add_entry(world, "C-030", planned_start=NEXT_MON, planned_end=NEXT_TUE)


def _capture(world, version, **kwargs):
    payload = {"reason": "Нақшаи тасдиқшуда", "expected_version": version}
    payload.update(kwargs)
    return world["client"].post(_baselines_url(world["project"].id), payload, format="json")


def test_baseline_captures_every_entry(world):
    _fill_schedule(world)
    resp = _capture(world, 1)
    assert resp.status_code == 201, resp.json()
    assert resp.json()["entry_count"] == 3
    assert ScheduleBaselineEntry.objects.count() == 3


def test_baseline_requires_a_reason(world):
    _fill_schedule(world)
    resp = _capture(world, 1, reason="   ")
    assert resp.status_code == 400
    assert _code(resp) == "validation_error"


def test_empty_schedule_cannot_be_baselined(world):
    resp = _capture(world, 1)
    assert resp.status_code == 400
    assert resp.json()["error"]["details"]["reason"] == "empty_schedule"


def test_second_baseline_needs_an_explicit_supersede(world):
    _fill_schedule(world)
    assert _capture(world, 1).status_code == 201
    second = _capture(world, _version(world["client"], world["project"].id))
    assert second.status_code == 409
    assert second.json()["error"]["details"]["reason"] == "active_baseline_exists"


def test_supersede_deactivates_the_previous_baseline(world):
    _fill_schedule(world)
    first_id = _capture(world, 1).json()["id"]
    second = _capture(
        world, _version(world["client"], world["project"].id), supersede=True, reason="Ревизия 2"
    )
    assert second.status_code == 201, second.json()
    assert ScheduleBaseline.objects.get(pk=first_id).is_active is False
    assert ScheduleBaseline.objects.filter(is_active=True).count() == 1


def test_baseline_snapshot_row_is_immutable(world):
    _fill_schedule(world)
    baseline = ScheduleBaseline.objects.get(pk=_capture(world, 1).json()["id"])
    baseline.name = "Номи дигар"
    with pytest.raises(DjangoValidationError):
        baseline.save()


def test_baseline_activity_flag_stays_mutable(world):
    _fill_schedule(world)
    baseline = ScheduleBaseline.objects.get(pk=_capture(world, 1).json()["id"])
    baseline.is_active = False
    baseline.save(update_fields=["is_active"])
    assert ScheduleBaseline.objects.get(pk=baseline.pk).is_active is False


def test_baseline_entries_are_append_only(world):
    _fill_schedule(world)
    _capture(world, 1)
    entry = ScheduleBaselineEntry.objects.first()
    entry.planned_end = NEXT_WED
    with pytest.raises(DjangoValidationError):
        entry.save()
    with pytest.raises(DjangoValidationError):
        entry.delete()


def test_baseline_keeps_the_node_name_of_its_own_moment(world):
    _fill_schedule(world)
    _capture(world, 1)
    node = world["nodes"]["A-010"]
    node.name = "Номи нав"
    node.save(update_fields=["name"])
    snapshot = ScheduleBaselineEntry.objects.get(node_code="A-010")
    assert snapshot.node_name == "Кор A-010"


def test_baseline_compare_reports_the_slip_in_working_days(world):
    _fill_schedule(world)
    baseline_id = _capture(world, 1).json()["id"]
    entry = ScheduleEntry.objects.get(node__code="A-010")
    world["client"].patch(
        f"{_entries_url(world['project'].id)}{entry.id}/",
        {"planned_end": NEXT_WED.isoformat(), "expected_version": 1},
        format="json",
    )
    resp = world["client"].post(
        f"{_baselines_url(world['project'].id)}{baseline_id}/compare/", {}, format="json"
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    row = next(item for item in body["rows"] if item["node_code"] == "A-010")
    # 03-06 ҷумъа -> 03-11 чоршанбе = се рӯзи КОРӢ лағжиш (истироҳат ҳисоб нест).
    assert row["finish_variance_days"] == 3
    assert row["status"] == "delayed"
    assert body["summary"]["delayed"] == 1
    assert body["summary"]["max_finish_slip_days"] == 3


def test_baseline_compare_marks_a_node_added_after_the_snapshot(world):
    _add_entry(world, "A-010", planned_start=MON, planned_end=FRI)
    baseline_id = _capture(world, 1).json()["id"]
    _add_entry(world, "B-020", planned_start=NEXT_MON, planned_end=NEXT_WED)
    body = (
        world["client"]
        .post(f"{_baselines_url(world['project'].id)}{baseline_id}/compare/", {}, format="json")
        .json()
    )
    assert body["summary"]["added"] == 1
    assert {row["node_code"] for row in body["rows"]} == {"A-010", "B-020"}


# =============================================================================
# 6. Critical path
# =============================================================================
def _critical(world):
    return world["client"].get(f"{_sched_url(world['project'].id)}critical-path/")


def _by_code(payload):
    return {node["code"]: node for node in payload["nodes"]}


def _chain(world):
    """A(5) -> B(3) ва A(5) -> C(2); B аз C дарозтар аст."""
    _fill_schedule(world)
    assert _add_dep(world, "A-010", "B-020", 1).status_code == 201
    assert _add_dep(world, "A-010", "C-030", 2).status_code == 201


def test_critical_path_computes_project_bounds(world):
    _chain(world)
    body = _critical(world).json()
    assert body["project_start"] == MON.isoformat()
    assert body["project_finish"] == NEXT_WED.isoformat()


def test_critical_path_marks_the_longest_chain(world):
    _chain(world)
    body = _critical(world).json()
    nodes = _by_code(body)
    assert nodes["A-010"]["is_critical"] is True
    assert nodes["B-020"]["is_critical"] is True
    assert nodes["C-030"]["is_critical"] is False


def test_critical_path_reports_float_for_the_shorter_branch(world):
    _chain(world)
    nodes = _by_code(_critical(world).json())
    assert nodes["C-030"]["total_float_days"] == 1
    assert nodes["C-030"]["is_near_critical"] is True


def test_critical_path_orders_the_chain_by_early_start(world):
    _chain(world)
    body = _critical(world).json()
    nodes = _by_code(body)
    assert body["critical_path"] == [nodes["A-010"]["node_id"], nodes["B-020"]["node_id"]]


def test_critical_path_derives_early_dates_from_the_calendar(world):
    _chain(world)
    nodes = _by_code(_critical(world).json())
    assert nodes["A-010"]["early_finish"] == FRI.isoformat()
    # FS бе lag: ворис душанбеи оянда сар мешавад, на шанбе.
    assert nodes["B-020"]["early_start"] == NEXT_MON.isoformat()


def test_critical_path_flags_blocked_successors(world):
    _chain(world)
    nodes = _by_code(_critical(world).json())
    assert nodes["A-010"]["is_blocked"] is False
    assert nodes["B-020"]["is_blocked"] is True
    assert nodes["B-020"]["blocked_by"] == [str(world["nodes"]["A-010"].id)]


def test_finished_predecessor_unblocks_its_successor(world):
    _chain(world)
    entry = ScheduleEntry.objects.get(node__code="A-010")
    resp = world["client"].patch(
        f"{_entries_url(world['project'].id)}{entry.id}/",
        {
            "actual_start": MON.isoformat(),
            "actual_end": FRI.isoformat(),
            "expected_version": 1,
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    nodes = _by_code(_critical(world).json())
    assert nodes["B-020"]["is_blocked"] is False


def test_critical_path_reports_a_missed_deadline(world):
    _chain(world)
    entry = ScheduleEntry.objects.get(node__code="C-030")
    world["client"].patch(
        f"{_entries_url(world['project'].id)}{entry.id}/",
        {"deadline": NEXT_MON.isoformat(), "expected_version": 1},
        format="json",
    )
    nodes = _by_code(_critical(world).json())
    assert nodes["C-030"]["is_late"] is True
    assert nodes["C-030"]["days_late"] == 1
    # Мӯҳлати гузашта захираи вақтро манфӣ мекунад -> гиреҳ критикӣ мешавад.
    assert nodes["C-030"]["total_float_days"] == -1
    assert nodes["C-030"]["is_critical"] is True


def test_start_to_start_dependency_shifts_the_successor(world):
    _fill_schedule(world)
    assert (
        _add_dep(
            world, "A-010", "B-020", 1, dependency_type="start_to_start", lag_days=2
        ).status_code
        == 201
    )
    nodes = _by_code(_critical(world).json())
    # SS бо lag 2: B аз ES-и A ду рӯзи корӣ дертар — вале нақшаи худи B дертар аст.
    assert nodes["B-020"]["early_start"] == NEXT_MON.isoformat()


def test_critical_path_is_deterministic_across_runs(world):
    _chain(world)
    first = _critical(world).json()
    for _ in range(3):
        assert _critical(world).json() == first


def test_critical_path_detects_a_cycle_written_behind_the_service(world):
    """Агар сатрҳо аз паси service ворид шаванд, ҳисоб бояд давраро бинад."""
    _fill_schedule(world)
    company, project = world["company"], world["project"]
    pairs = [("A-010", "B-020"), ("B-020", "C-030"), ("C-030", "A-010")]
    for predecessor, successor in pairs:
        TaskDependency.objects.create(
            company=company,
            project=project,
            predecessor=world["nodes"][predecessor],
            successor=world["nodes"][successor],
        )
    resp = _critical(world)
    assert resp.status_code == 422
    assert _code(resp) == "dependency_cycle_detected"


def test_critical_path_of_an_empty_schedule_is_empty(world):
    body = _critical(world).json()
    assert body["nodes"] == []
    assert body["project_finish"] is None


def test_archived_node_leaves_the_critical_path(world):
    _fill_schedule(world)
    node = world["nodes"]["C-030"]
    node.status = WorkBreakdownNode.Status.ARCHIVED
    node.save(update_fields=["status"])
    assert "C-030" not in _by_code(_critical(world).json())


# =============================================================================
# 7. Изолятсияи tenant, иҷозат ва тақвим тавассути API
# =============================================================================
def test_cross_tenant_project_schedule_is_not_found(world, make_company, auth_client):
    _other_company, other_owner, _m = make_company("Beta", slug="beta")
    intruder = auth_client(other_owner, _other_company)
    resp = intruder.get(_sched_url(world["project"].id))
    assert resp.status_code == 404
    assert _code(resp) == "construction_project_not_found"


def test_cross_tenant_entry_is_not_found(world, make_company, auth_client):
    entry_id = _add_entry(world, "A-010", planned_start=MON, planned_end=FRI).json()["id"]
    other_company, other_owner, _m = make_company("Beta", slug="beta")
    other_project = Project.objects.create(company=other_company, name="B", code="B1")
    intruder = auth_client(other_owner, other_company)
    resp = intruder.get(f"{_entries_url(other_project.id)}{entry_id}/")
    assert resp.status_code == 404


def test_cross_tenant_calendar_is_not_found(world, make_company, auth_client):
    calendar = WorkingCalendar.objects.create(
        company=world["company"], code="CO", name="Ширкат", working_days=[0, 1, 2, 3, 4]
    )
    _other_company, other_owner, _m = make_company("Beta", slug="beta")
    intruder = auth_client(other_owner, _other_company)
    resp = intruder.get(f"/api/v1/construction/calendars/{calendar.id}/")
    assert resp.status_code == 404


def test_engineer_cannot_change_the_plan(world, make_user, auth_client):
    engineer = make_user("engineer@example.com")
    _member(world["company"], engineer, "engineer")
    client = auth_client(engineer, world["company"])
    resp = client.post(
        _entries_url(world["project"].id),
        {"node": str(world["nodes"]["A-010"].id)},
        format="json",
    )
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "construction.plan"


def test_engineer_can_read_the_schedule(world, make_user, auth_client):
    engineer = make_user("engineer2@example.com")
    _member(world["company"], engineer, "engineer")
    client = auth_client(engineer, world["company"])
    assert client.get(_sched_url(world["project"].id)).status_code == 200


def test_contractor_cannot_move_a_milestone(world, make_user, auth_client):
    milestone_id = _add_milestone(world).json()["id"]
    contractor = make_user("contractor@example.com")
    _member(world["company"], contractor, "contractor")
    client = auth_client(contractor, world["company"])
    resp = client.post(
        f"{_milestones_url(world['project'].id)}{milestone_id}/change-status/",
        {"to_status": "at_risk", "expected_version": 1},
        format="json",
    )
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "construction.manage"


def test_calendar_crud_and_exception_days(world):
    client = world["client"]
    created = client.post(
        "/api/v1/construction/calendars/",
        {"code": "CO", "name": "Тақвими ширкат", "working_days": [0, 1, 2, 3, 4]},
        format="json",
    )
    assert created.status_code == 201, created.json()
    calendar_id = created.json()["id"]
    added = client.post(
        f"/api/v1/construction/calendars/{calendar_id}/non-working-days/",
        {"day": WED.isoformat(), "name": "Наврӯз"},
        format="json",
    )
    assert added.status_code == 201, added.json()
    duplicate = client.post(
        f"/api/v1/construction/calendars/{calendar_id}/non-working-days/",
        {"day": WED.isoformat(), "name": "Такрор"},
        format="json",
    )
    assert duplicate.status_code == 409
    listed = client.get(f"/api/v1/construction/calendars/{calendar_id}/non-working-days/")
    assert [row["day"] for row in listed.json()] == [WED.isoformat()]
    removed = client.delete(
        f"/api/v1/construction/calendars/{calendar_id}/non-working-days/{added.json()['id']}/"
    )
    assert removed.status_code == 204
    assert NonWorkingDay.objects.count() == 0


def test_calendar_rejects_an_invalid_weekday_mask(world):
    resp = world["client"].post(
        "/api/v1/construction/calendars/",
        {"code": "BAD", "name": "Хато", "working_days": [0, 9]},
        format="json",
    )
    assert resp.status_code == 422
    assert _code(resp) == "schedule_date_invalid"


def test_calendar_rejects_an_unknown_timezone(world):
    resp = world["client"].post(
        "/api/v1/construction/calendars/",
        {
            "code": "TZ",
            "name": "Хато",
            "working_days": [0, 1, 2, 3, 4],
            "timezone": "Mars/Olympus",
        },
        format="json",
    )
    assert resp.status_code == 400
    assert _code(resp) == "validation_error"


def test_calendar_preview_resolves_the_exception_days(world):
    calendar = WorkingCalendar.objects.create(
        company=world["company"], code="CO", name="Ширкат", working_days=[0, 1, 2, 3, 4]
    )
    NonWorkingDay.objects.create(company=world["company"], calendar=calendar, day=WED, name="Ид")
    body = world["client"].get(f"/api/v1/construction/calendars/{calendar.id}/preview/").json()
    assert body["holidays"] == [WED.isoformat()]
    assert body["working_days"] == [0, 1, 2, 3, 4]


def test_milestone_soft_delete_needs_the_current_version(world):
    milestone_id = _add_milestone(world).json()["id"]
    url = f"{_milestones_url(world['project'].id)}{milestone_id}/"
    stale = world["client"].delete(url, {"expected_version": 9}, format="json")
    assert stale.status_code == 409
    ok = world["client"].delete(url, {"expected_version": 1}, format="json")
    assert ok.status_code == 204
    assert ConstructionMilestone.objects.filter(pk=milestone_id).count() == 0
