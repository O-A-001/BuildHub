"""Phase 5.2 — ҷадвал, marra, вобастагӣ, baseline, тақвим ва critical path.

*** ЧАРО ИН ФАЙЛ URLconf-и ХУДРО НАДОРАД ***

Пештар ин ҷо блоки `urlpatterns`-и маҳаллӣ ва маркери URLconf-иваз-кунандаи
pytest буд. Он роҳҳоро худаш васл мекард, бинобар ин тестҳо routing-и ВОҚЕИИ
production-ро намесанҷиданд: ҳамаи тестҳо сабз буданд, дар ҳоле ки endpoint-и
воқеӣ метавонист `AttributeError` диҳад (маҳз ҳамин дар домени WBS рӯй дод).

Ҳоло ҳар URL аз `django.urls.reverse` бо номи роҳи ВОҚЕИИ
`apps/construction/urls.py` гирифта мешавад. Агар роҳ ё action иваз шавад,
`reverse` фавран `NoReverseMatch` медиҳад ва тест сурх мешавад — на он ки
хомӯшона роҳи кӯҳнаро санҷад.
"""

from __future__ import annotations

from datetime import UTC, date, datetime
from unittest import mock
from uuid import uuid4
from zoneinfo import ZoneInfo

import pytest
from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.urls import reverse

from apps.audit.models import AuditEvent
from apps.common import exceptions as err
from apps.construction import services_calendar as cal
from apps.construction import services_schedule as svc
from apps.construction.models import (
    ConstructionRoleAssignment,
    ConstructionStatusHistory,
    WorkBreakdownNode,
)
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
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project

pytestmark = [pytest.mark.django_db]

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


# --- Роҳҳо: ҳамаашон аз номи роҳи ВОҚЕӢ (`apps/construction/urls.py`) --------
def _sched_url(project_id) -> str:
    return reverse("construction-schedule-detail", kwargs={"project_id": project_id})


def _sched_status_url(project_id) -> str:
    return reverse("construction-schedule-change-status", kwargs={"project_id": project_id})


def _critical_path_url(project_id) -> str:
    return reverse("construction-schedule-critical-path", kwargs={"project_id": project_id})


def _entries_url(project_id) -> str:
    return reverse("construction-schedule-entry-list", kwargs={"project_id": project_id})


def _entry_url(project_id, entry_id) -> str:
    return reverse(
        "construction-schedule-entry-detail",
        kwargs={"project_id": project_id, "pk": entry_id},
    )


def _deps_url(project_id) -> str:
    return reverse("construction-dependency-list", kwargs={"project_id": project_id})


def _dep_url(project_id, dependency_id) -> str:
    return reverse(
        "construction-dependency-detail",
        kwargs={"project_id": project_id, "pk": dependency_id},
    )


def _milestones_url(project_id) -> str:
    return reverse("construction-milestone-list", kwargs={"project_id": project_id})


def _milestone_url(project_id, milestone_id) -> str:
    return reverse(
        "construction-milestone-detail",
        kwargs={"project_id": project_id, "pk": milestone_id},
    )


def _milestone_status_url(project_id, milestone_id) -> str:
    return reverse(
        "construction-milestone-change-status",
        kwargs={"project_id": project_id, "pk": milestone_id},
    )


def _baselines_url(project_id) -> str:
    return reverse("construction-baseline-list", kwargs={"project_id": project_id})


def _baseline_compare_url(project_id, baseline_id) -> str:
    return reverse(
        "construction-baseline-compare",
        kwargs={"project_id": project_id, "pk": baseline_id},
    )


def _calendars_url() -> str:
    return reverse("construction-calendar-list")


def _calendar_url(calendar_id) -> str:
    return reverse("construction-calendar-detail", kwargs={"pk": calendar_id})


def _calendar_preview_url(calendar_id) -> str:
    return reverse("construction-calendar-preview", kwargs={"pk": calendar_id})


def _exceptions_url(calendar_id) -> str:
    return reverse("construction-calendar-exceptions", kwargs={"pk": calendar_id})


def _exception_url(calendar_id, day_id) -> str:
    return reverse(
        "construction-calendar-exception-detail",
        kwargs={"pk": calendar_id, "day_id": day_id},
    )


def _version(client, project_id) -> int:
    return client.get(_sched_url(project_id)).json()["row_version"]


def _code(response) -> str:
    return response.json()["error"]["code"]


def _details(response) -> dict:
    return response.json()["error"]["details"]


# =============================================================================
# 0. Қарордоди роҳ — URL-и ВОҚЕӢ, на URL-и хаёлии тест
# =============================================================================
def test_reversed_paths_match_the_published_contract():
    """`reverse` бояд АЙНАН ҳамон роҳеро диҳад, ки frontend ба он муроҷиат мекунад.

    `reverse` худ аз худ танҳо мегӯяд «ин ном ҳал шуд». Агар касе роҳро аз
    `schedule/` ба `plan/` иваз кунад, ҳамаи тестҳои поён боз сабз мемонанд,
    вале браузер 404 мегирад. Ин ҷо шакли ошкорои роҳ мехкӯб карда мешавад.
    """
    project_id = "11111111-1111-1111-1111-111111111111"
    row_id = "22222222-2222-2222-2222-222222222222"
    base = f"/api/v1/construction/projects/{project_id}/"
    assert _sched_url(project_id) == f"{base}schedule/"
    assert _sched_status_url(project_id) == f"{base}schedule/change-status/"
    assert _critical_path_url(project_id) == f"{base}schedule/critical-path/"
    assert _entries_url(project_id) == f"{base}schedule/entries/"
    assert _entry_url(project_id, row_id) == f"{base}schedule/entries/{row_id}/"
    assert _deps_url(project_id) == f"{base}dependencies/"
    assert _dep_url(project_id, row_id) == f"{base}dependencies/{row_id}/"
    assert _milestones_url(project_id) == f"{base}milestones/"
    assert _milestone_url(project_id, row_id) == f"{base}milestones/{row_id}/"
    assert _milestone_status_url(project_id, row_id) == f"{base}milestones/{row_id}/change-status/"
    assert _baselines_url(project_id) == f"{base}baselines/"
    assert _baseline_compare_url(project_id, row_id) == f"{base}baselines/{row_id}/compare/"
    calendars = "/api/v1/construction/calendars/"
    assert _calendars_url() == calendars
    assert _calendar_url(row_id) == f"{calendars}{row_id}/"
    assert _calendar_preview_url(row_id) == f"{calendars}{row_id}/preview/"
    assert _exceptions_url(row_id) == f"{calendars}{row_id}/non-working-days/"
    assert _exception_url(row_id, project_id) == (
        f"{calendars}{row_id}/non-working-days/{project_id}/"
    )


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
    url = _entry_url(world["project"].id, entry_id)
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
    url = _entry_url(world["project"].id, entry_id)
    resp = world["client"].patch(
        url, {"planned_end": MON.isoformat(), "expected_version": 1}, format="json"
    )
    assert resp.status_code == 422
    assert _code(resp) == "schedule_date_invalid"


def test_schedule_status_matrix_blocks_illegal_jump(world):
    client, project = world["client"], world["project"]
    url = _sched_status_url(project.id)
    bad = client.post(url, {"to_status": "locked", "expected_version": 1}, format="json")
    # `invalid_status_transition` коди умумии мавҷуд аст ва 409 медиҳад (marra
    # коди худро дорад — `milestone_transition_invalid`, 422).
    assert bad.status_code == 409
    assert _code(bad) == "invalid_status_transition"
    assert bad.json()["error"]["details"]["allowed"] == ["active", "archived"]


def test_schedule_status_change_writes_history(world):
    client, project = world["client"], world["project"]
    url = _sched_status_url(project.id)
    ok = client.post(url, {"to_status": "active", "expected_version": 1}, format="json")
    assert ok.status_code == 200, ok.json()
    assert ConstructionStatusHistory.objects.filter(
        project=project, entity_type="construction_schedule", to_status="active"
    ).exists()


def test_schedule_archive_requires_a_reason(world):
    client, project = world["client"], world["project"]
    url = _sched_status_url(project.id)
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
        _dep_url(world["project"].id, dependency_id),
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
    url = _milestone_status_url(world["project"].id, milestone_id)
    return world["client"].post(url, payload, format="json")


def test_milestone_is_created_and_listed(world):
    created = _add_milestone(world)
    assert created.status_code == 201, created.json()
    listed = world["client"].get(_milestones_url(world["project"].id))
    assert listed.status_code == 200
    assert [row["name"] for row in listed.json()["results"]] == ["Супоридани блок"]


def test_milestone_exposes_its_allowed_transitions(world):
    milestone_id = _add_milestone(world).json()["id"]
    detail = world["client"].get(_milestone_url(world["project"].id, milestone_id))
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
        _milestone_url(world["project"].id, milestone_id),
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
        _entry_url(world["project"].id, entry.id),
        {"planned_end": NEXT_WED.isoformat(), "expected_version": 1},
        format="json",
    )
    resp = world["client"].post(
        _baseline_compare_url(world["project"].id, baseline_id), {}, format="json"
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
        .post(_baseline_compare_url(world["project"].id, baseline_id), {}, format="json")
        .json()
    )
    assert body["summary"]["added"] == 1
    assert {row["node_code"] for row in body["rows"]} == {"A-010", "B-020"}


# =============================================================================
# 6. Critical path
# =============================================================================
def _critical(world):
    return world["client"].get(_critical_path_url(world["project"].id))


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
        _entry_url(world["project"].id, entry.id),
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
        _entry_url(world["project"].id, entry.id),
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
    resp = intruder.get(_entry_url(other_project.id, entry_id))
    assert resp.status_code == 404


def test_cross_tenant_calendar_is_not_found(world, make_company, auth_client):
    calendar = WorkingCalendar.objects.create(
        company=world["company"], code="CO", name="Ширкат", working_days=[0, 1, 2, 3, 4]
    )
    _other_company, other_owner, _m = make_company("Beta", slug="beta")
    intruder = auth_client(other_owner, _other_company)
    resp = intruder.get(_calendar_url(calendar.id))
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
    # ``engineer`` ``project.view_all`` надорад — бе таъиноти лоиҳа доираи ӯ
    # ``()`` мешавад ва ҷадвал 404 медиҳад. Ин тест саволи ИҶОЗАТро мепурсад
    # («оё муҳандис ҷадвалро хонда метавонад?»), бинобар ин таъинот дода
    # мешавад ва доира ҷавобро иваз намекунад.
    ConstructionRoleAssignment.objects.create(
        company=world["company"],
        project=world["project"],
        user=engineer,
        role=ConstructionRoleAssignment.Role.ENGINEER,
    )
    client = auth_client(engineer, world["company"])
    assert client.get(_sched_url(world["project"].id)).status_code == 200


def test_contractor_cannot_move_a_milestone(world, make_user, auth_client):
    milestone_id = _add_milestone(world).json()["id"]
    contractor = make_user("contractor@example.com")
    _member(world["company"], contractor, "contractor")
    client = auth_client(contractor, world["company"])
    resp = client.post(
        _milestone_status_url(world["project"].id, milestone_id),
        {"to_status": "at_risk", "expected_version": 1},
        format="json",
    )
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "construction.manage"


def test_calendar_crud_and_exception_days(world):
    client = world["client"]
    created = client.post(
        _calendars_url(),
        {"code": "CO", "name": "Тақвими ширкат", "working_days": [0, 1, 2, 3, 4]},
        format="json",
    )
    assert created.status_code == 201, created.json()
    calendar_id = created.json()["id"]
    added = client.post(
        _exceptions_url(calendar_id),
        {"day": WED.isoformat(), "name": "Наврӯз", "expected_version": 1},
        format="json",
    )
    assert added.status_code == 201, added.json()
    duplicate = client.post(
        _exceptions_url(calendar_id),
        {"day": WED.isoformat(), "name": "Такрор", "expected_version": 2},
        format="json",
    )
    assert duplicate.status_code == 409
    listed = client.get(_exceptions_url(calendar_id))
    assert [row["day"] for row in listed.json()] == [WED.isoformat()]
    removed = client.delete(
        _exception_url(calendar_id, added.json()["id"]),
        {"expected_version": 2},
        format="json",
    )
    assert removed.status_code == 204
    assert NonWorkingDay.objects.count() == 0


def test_calendar_rejects_an_invalid_weekday_mask(world):
    resp = world["client"].post(
        _calendars_url(),
        {"code": "BAD", "name": "Хато", "working_days": [0, 9]},
        format="json",
    )
    assert resp.status_code == 422
    assert _code(resp) == "schedule_date_invalid"


def test_calendar_rejects_an_unknown_timezone(world):
    resp = world["client"].post(
        _calendars_url(),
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
    body = world["client"].get(_calendar_preview_url(calendar.id)).json()
    assert body["holidays"] == [WED.isoformat()]
    assert body["working_days"] == [0, 1, 2, 3, 4]


def test_milestone_soft_delete_needs_the_current_version(world):
    milestone_id = _add_milestone(world).json()["id"]
    url = _milestone_url(world["project"].id, milestone_id)
    stale = world["client"].delete(url, {"expected_version": 9}, format="json")
    assert stale.status_code == 409
    ok = world["client"].delete(url, {"expected_version": 1}, format="json")
    assert ok.status_code == 204
    assert ConstructionMilestone.objects.filter(pk=milestone_id).count() == 0


# =============================================================================
# 8. Соҳиби marra — истиноди cross-tenant
# =============================================================================
def test_milestone_owner_from_the_same_company_is_accepted(world, make_user):
    mate = make_user("planner@example.com")
    _member(world["company"], mate)
    resp = _add_milestone(world, owner=str(mate.id))
    assert resp.status_code == 201, resp.json()
    assert resp.json()["owner"] == str(mate.id)


def test_milestone_owner_from_another_company_is_rejected(world, make_company):
    """UUID-и корбари ширкати бегона набояд ба сатри tenant-и мо ворид шавад."""
    _other_company, other_owner, _m = make_company("Beta", slug="beta")
    resp = _add_milestone(world, owner=str(other_owner.id))
    assert resp.status_code == 400, resp.json()
    assert _code(resp) == "cross_tenant_reference"
    assert _details(resp)["field"] == "owner"
    assert ConstructionMilestone.objects.filter(project=world["project"]).count() == 0


def test_milestone_owner_patch_cannot_cross_the_tenant_border(world, make_company):
    milestone_id = _add_milestone(world).json()["id"]
    _other_company, other_owner, _m = make_company("Beta", slug="beta")
    resp = world["client"].patch(
        _milestone_url(world["project"].id, milestone_id),
        {"owner": str(other_owner.id), "expected_version": 1},
        format="json",
    )
    assert resp.status_code == 400, resp.json()
    assert _code(resp) == "cross_tenant_reference"
    assert ConstructionMilestone.objects.get(pk=milestone_id).owner_id is None


def test_milestone_owner_response_never_leaks_a_foreign_user(world, make_company):
    """Ҳатто агар сатр аз паси API сохта шавад, API набояд онро қабул кунад."""
    _other_company, other_owner, _m = make_company("Beta", slug="beta")
    created = _add_milestone(world, owner=str(other_owner.id))
    assert created.status_code == 400
    listed = world["client"].get(_milestones_url(world["project"].id))
    assert listed.json()["results"] == []


def test_milestone_owner_must_be_an_active_member(world, make_user):
    """Аъзои ғайрифаъол имзои масъулро бе маъно мекунад."""
    former = make_user("former@example.com")
    membership = _member(world["company"], former)
    membership.status = Membership.Status.SUSPENDED
    membership.save(update_fields=["status"])
    resp = _add_milestone(world, owner=str(former.id))
    assert resp.status_code == 400
    assert _code(resp) == "cross_tenant_reference"


# =============================================================================
# 9. Нақшаи қулфшуда ва ҷадвали бойгонӣ
# =============================================================================
def _set_status(world, to_status, version, reason="Қарори нақшавӣ"):
    return world["client"].post(
        _sched_status_url(world["project"].id),
        {"to_status": to_status, "expected_version": version, "reason": reason},
        format="json",
    )


def _lock_plan(world):
    """draft -> active -> locked; версияи ҷории ҷадвалро бармегардонад."""
    version = _version(world["client"], world["project"].id)
    active = _set_status(world, "active", version)
    assert active.status_code == 200, active.json()
    locked = _set_status(world, "locked", active.json()["row_version"])
    assert locked.status_code == 200, locked.json()
    return locked.json()["row_version"]


def _archive_plan(world):
    version = _version(world["client"], world["project"].id)
    archived = _set_status(world, "archived", version, reason="Лоиҳа баста шуд")
    assert archived.status_code == 200, archived.json()
    return archived.json()["row_version"]


def _patch_entry(world, entry_id, version, **fields):
    payload = {"expected_version": version}
    payload.update(fields)
    return world["client"].patch(_entry_url(world["project"].id, entry_id), payload, format="json")


def test_locked_plan_refuses_a_planned_date_change(world):
    entry_id = _add_entry(world, "A-010", planned_start=MON, planned_end=FRI).json()["id"]
    _lock_plan(world)
    resp = _patch_entry(world, entry_id, 1, planned_end=NEXT_WED.isoformat())
    assert resp.status_code == 409, resp.json()
    assert _code(resp) == "conflict"
    assert _details(resp)["reason"] == "schedule_locked"
    assert _details(resp)["fields"] == ["planned_end"]
    stored = ScheduleEntry.objects.get(pk=entry_id)
    assert (stored.planned_end, stored.duration_days) == (FRI, 5)


def test_locked_plan_refuses_a_deadline_change(world):
    entry_id = _add_entry(world, "A-010", planned_start=MON, planned_end=FRI).json()["id"]
    _lock_plan(world)
    resp = _patch_entry(world, entry_id, 1, deadline=NEXT_WED.isoformat())
    assert resp.status_code == 409
    assert _details(resp)["reason"] == "schedule_locked"


def test_locked_plan_still_accepts_the_actual_dates(world):
    """Маҳз ҳамин ваъдаи `locked` аст: санаҳои ВОҚЕӢ навсозӣ мешаванд."""
    entry_id = _add_entry(world, "A-010", planned_start=MON, planned_end=FRI).json()["id"]
    _lock_plan(world)
    resp = _patch_entry(
        world, entry_id, 1, actual_start=MON.isoformat(), actual_end=FRI.isoformat()
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["actual_end"] == FRI.isoformat()


def test_locked_plan_still_accepts_a_forecast(world):
    entry_id = _add_entry(world, "A-010", planned_start=MON, planned_end=FRI).json()["id"]
    _lock_plan(world)
    resp = _patch_entry(world, entry_id, 1, forecast_end=NEXT_WED.isoformat())
    assert resp.status_code == 200, resp.json()
    assert resp.json()["forecast_end"] == NEXT_WED.isoformat()


def test_locked_plan_refuses_a_new_entry(world):
    _add_entry(world, "A-010", planned_start=MON, planned_end=FRI)
    _lock_plan(world)
    resp = _add_entry(world, "B-020", planned_start=MON, planned_end=FRI)
    assert resp.status_code == 409, resp.json()
    assert _details(resp)["reason"] == "schedule_locked"
    assert ScheduleEntry.objects.count() == 1


def test_locked_plan_refuses_an_entry_delete(world):
    entry_id = _add_entry(world, "A-010", planned_start=MON, planned_end=FRI).json()["id"]
    _lock_plan(world)
    resp = world["client"].delete(
        _entry_url(world["project"].id, entry_id), {"expected_version": 1}, format="json"
    )
    assert resp.status_code == 409, resp.json()
    assert ScheduleEntry.objects.filter(pk=entry_id).count() == 1


def test_locked_plan_refuses_a_new_dependency(world):
    version = _lock_plan(world)
    resp = _add_dep(world, "A-010", "B-020", version)
    assert resp.status_code == 409, resp.json()
    assert _details(resp)["reason"] == "schedule_locked"
    assert TaskDependency.objects.count() == 0


def test_locked_plan_refuses_a_dependency_delete(world):
    dependency_id = _add_dep(world, "A-010", "B-020", 1).json()["id"]
    version = _lock_plan(world)
    resp = world["client"].delete(
        _dep_url(world["project"].id, dependency_id),
        {"expected_version": version},
        format="json",
    )
    assert resp.status_code == 409, resp.json()
    assert TaskDependency.objects.filter(pk=dependency_id).count() == 1


def test_locked_plan_refuses_a_calendar_swap(world):
    """Иваз кардани тақвим ҳар давомнокиро аз нав ҳисоб мекунад — яъне нақша."""
    calendar = WorkingCalendar.objects.create(
        company=world["company"], code="CO", name="Ширкат", working_days=[0, 1, 2, 3, 4, 5]
    )
    version = _lock_plan(world)
    resp = world["client"].patch(
        _sched_url(world["project"].id),
        {"calendar": str(calendar.id), "expected_version": version},
        format="json",
    )
    assert resp.status_code == 409, resp.json()
    assert _details(resp)["reason"] == "schedule_locked"


def test_locked_plan_can_still_be_baselined(world):
    """Baseline snapshot аст, на тағйири нақша — қулф онро манъ намекунад."""
    _fill_schedule(world)
    version = _lock_plan(world)
    resp = _capture(world, version)
    assert resp.status_code == 201, resp.json()


def test_archived_schedule_refuses_a_new_entry(world):
    _archive_plan(world)
    resp = _add_entry(world, "A-010", planned_start=MON, planned_end=FRI)
    assert resp.status_code == 409, resp.json()
    assert _details(resp)["reason"] == "schedule_archived"
    assert ScheduleEntry.objects.count() == 0


def test_archived_schedule_refuses_a_new_dependency(world):
    version = _archive_plan(world)
    resp = _add_dep(world, "A-010", "B-020", version)
    assert resp.status_code == 409, resp.json()
    assert _details(resp)["reason"] == "schedule_archived"


def test_archived_schedule_refuses_even_an_actual_date(world):
    entry_id = _add_entry(world, "A-010", planned_start=MON, planned_end=FRI).json()["id"]
    _archive_plan(world)
    resp = _patch_entry(world, entry_id, 1, actual_start=MON.isoformat())
    assert resp.status_code == 409, resp.json()
    assert _details(resp)["reason"] == "schedule_archived"


def test_archived_schedule_refuses_a_baseline(world):
    _fill_schedule(world)
    version = _archive_plan(world)
    resp = _capture(world, version)
    assert resp.status_code == 409, resp.json()
    assert _details(resp)["reason"] == "schedule_archived"


def test_archived_schedule_refuses_a_settings_change(world):
    version = _archive_plan(world)
    resp = world["client"].patch(
        _sched_url(world["project"].id),
        {"notes": "Аз нав кушода шуд", "expected_version": version},
        format="json",
    )
    assert resp.status_code == 409, resp.json()
    assert _details(resp)["reason"] == "schedule_archived"


def test_unlocking_gives_the_plan_back(world):
    """Қулф ҳолати бебозгашт нест: `locked -> active` нақшаро озод мекунад."""
    entry_id = _add_entry(world, "A-010", planned_start=MON, planned_end=FRI).json()["id"]
    version = _lock_plan(world)
    assert _set_status(world, "active", version).status_code == 200
    resp = _patch_entry(world, entry_id, 1, planned_end=NEXT_WED.isoformat())
    assert resp.status_code == 200, resp.json()


# =============================================================================
# 10. Ягонагии тақвим — 409, на 500
# =============================================================================
def _add_calendar(world, **fields):
    payload = {"code": "CO", "name": "Тақвим", "working_days": [0, 1, 2, 3, 4]}
    payload.update(fields)
    return world["client"].post(_calendars_url(), payload, format="json")


def test_duplicate_calendar_code_is_a_conflict(world):
    assert _add_calendar(world).status_code == 201
    second = _add_calendar(world, name="Такрор")
    assert second.status_code == 409, second.json()
    assert _code(second) == "conflict"
    assert _details(second)["field"] == "code"
    assert WorkingCalendar.objects.count() == 1


def test_second_default_calendar_is_a_conflict(world):
    assert _add_calendar(world, is_default=True).status_code == 201
    second = _add_calendar(world, code="CO2", name="Дуюм", is_default=True)
    assert second.status_code == 409, second.json()
    assert _details(second)["field"] == "is_default"


def test_second_project_override_is_a_conflict(world):
    project_id = str(world["project"].id)
    assert _add_calendar(world, code="PRJ", project=project_id).status_code == 201
    second = _add_calendar(world, code="PRJ2", project=project_id)
    assert second.status_code == 409, second.json()
    assert _details(second)["field"] == "project"


def test_calendar_patch_into_a_taken_code_is_a_conflict(world):
    assert _add_calendar(world).status_code == 201
    other_id = _add_calendar(world, code="CO2", name="Дуюм").json()["id"]
    resp = world["client"].patch(
        _calendar_url(other_id), {"code": "CO", "expected_version": 1}, format="json"
    )
    assert resp.status_code == 409, resp.json()
    assert _details(resp)["field"] == "code"


def test_calendar_race_hits_the_constraint_and_still_answers_409(world):
    """Пешсанҷиш race-ро намепӯшад — маҳдудияти база бояд 409 диҳад, на 500."""
    assert _add_calendar(world).status_code == 201
    with mock.patch.object(svc, "assert_calendar_unique", return_value=None):
        resp = _add_calendar(world, name="Такрор")
    assert resp.status_code == 409, resp.json()
    assert _code(resp) == "conflict"
    assert _details(resp)["constraint"] == "uq_working_calendar_code"


def test_calendar_integrity_mapper_covers_every_declared_constraint():
    """Ҳар се маҳдудият бояд номи худро дошта бошад — на танҳо якумаш."""
    names = [
        "uq_working_calendar_code",
        "uq_working_calendar_company_default",
        "uq_working_calendar_project_override",
    ]
    for name in names:
        mapped = svc.map_calendar_integrity_error(Exception(f'duplicate key value "{name}"'))
        assert isinstance(mapped, err.Conflict), name
        assert mapped.details["constraint"] == name
    assert svc.map_calendar_integrity_error(Exception("NOT NULL constraint failed")) is None


def test_calendar_integrity_mapper_reads_the_sqlite_column_list():
    """SQLite номи constraint-ро намедиҳад — танҳо сутунҳоро."""
    table = "construction_working_calendar"
    cases = {
        f"UNIQUE constraint failed: {table}.company_id, {table}.code": "uq_working_calendar_code",
        f"UNIQUE constraint failed: {table}.company_id": "uq_working_calendar_company_default",
        (
            f"UNIQUE constraint failed: {table}.company_id, {table}.project_id"
        ): "uq_working_calendar_project_override",
    }
    for text, expected in cases.items():
        mapped = svc.map_calendar_integrity_error(Exception(text))
        assert mapped is not None, text
        assert mapped.details["constraint"] == expected


# =============================================================================
# 11. Истиснои тақвим — версия ва иҷозат
# =============================================================================
def test_calendar_exception_requires_the_calendar_version(world):
    calendar_id = _add_calendar(world).json()["id"]
    missing = world["client"].post(
        _exceptions_url(calendar_id), {"day": WED.isoformat(), "name": "Ид"}, format="json"
    )
    assert missing.status_code == 400
    assert _code(missing) == "expected_version_required"
    stale = world["client"].post(
        _exceptions_url(calendar_id),
        {"day": WED.isoformat(), "name": "Ид", "expected_version": 99},
        format="json",
    )
    assert stale.status_code == 409
    assert _code(stale) == "stale_version"
    assert NonWorkingDay.objects.count() == 0


def test_calendar_exception_bumps_the_calendar_version(world):
    """Рӯзи идона маънои тақвимро иваз мекунад — версия бояд ҳаракат кунад."""
    calendar_id = _add_calendar(world).json()["id"]
    added = world["client"].post(
        _exceptions_url(calendar_id),
        {"day": WED.isoformat(), "name": "Наврӯз", "expected_version": 1},
        format="json",
    )
    assert added.status_code == 201, added.json()
    assert WorkingCalendar.objects.get(pk=calendar_id).row_version == 2
    removed = world["client"].delete(
        _exception_url(calendar_id, added.json()["id"]),
        {"expected_version": 2},
        format="json",
    )
    assert removed.status_code == 204, removed.content
    assert WorkingCalendar.objects.get(pk=calendar_id).row_version == 3


def test_calendar_exception_delete_requires_the_current_version(world):
    calendar_id = _add_calendar(world).json()["id"]
    day_id = (
        world["client"]
        .post(
            _exceptions_url(calendar_id),
            {"day": WED.isoformat(), "name": "Наврӯз", "expected_version": 1},
            format="json",
        )
        .json()["id"]
    )
    url = _exception_url(calendar_id, day_id)
    missing = world["client"].delete(url)
    assert missing.status_code == 400
    assert _code(missing) == "expected_version_required"
    stale = world["client"].delete(url, {"expected_version": 1}, format="json")
    assert stale.status_code == 409
    assert _code(stale) == "stale_version"
    assert NonWorkingDay.objects.count() == 1


def test_reading_the_exception_days_needs_no_version(world):
    calendar_id = _add_calendar(world).json()["id"]
    assert world["client"].get(_exceptions_url(calendar_id)).status_code == 200


def test_contractor_cannot_delete_a_calendar_exception(world, make_user, auth_client):
    """Роҳи иловагӣ набояд дарвозаи иҷозатро давр занад."""
    calendar_id = _add_calendar(world).json()["id"]
    day_id = (
        world["client"]
        .post(
            _exceptions_url(calendar_id),
            {"day": WED.isoformat(), "name": "Наврӯз", "expected_version": 1},
            format="json",
        )
        .json()["id"]
    )
    contractor = make_user("contractor-cal@example.com")
    _member(world["company"], contractor, "contractor")
    client = auth_client(contractor, world["company"])
    resp = client.delete(
        _exception_url(calendar_id, day_id), {"expected_version": 2}, format="json"
    )
    assert resp.status_code == 403
    assert _details(resp)["required_permission"] == "construction.plan"


# =============================================================================
# 12. Audit-и худи ҷадвал
# =============================================================================
def _audit_actions(project_id) -> list[str]:
    return list(
        AuditEvent.objects.filter(
            entity_type="construction_schedule", action__startswith="construction_schedule."
        ).values_list("action", flat=True)
    )


def test_schedule_creation_is_audited(world):
    assert "construction_schedule.created" in _audit_actions(world["project"].id)


def test_schedule_settings_update_is_audited(world):
    """Иваз кардани `data_date` қарори нақшавист — бе сабт он ноаён мемонад."""
    resp = world["client"].patch(
        _sched_url(world["project"].id),
        {"data_date": FRI.isoformat(), "notes": "Санаи ҳисоботӣ", "expected_version": 1},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    event = AuditEvent.objects.get(action="construction_schedule.updated")
    assert event.new_values["data_date"] == FRI.isoformat()
    assert event.old_values["data_date"] is None


def test_schedule_settings_update_bumps_the_version(world):
    resp = world["client"].patch(
        _sched_url(world["project"].id),
        {"notes": "Эзоҳ", "expected_version": 1},
        format="json",
    )
    assert resp.json()["row_version"] == 2


# =============================================================================
# 13. Матритсаи гузариш — литерали МУСТАҚИЛ
# =============================================================================
# Ин ду луғат ДАСТӢ навишта шудаанд ва аз `services_schedule` ворид НАМЕШАВАНД.
# Сабаб: тесте, ки матритсаро аз ҳамон модул мехонад, ҳар матритсаро — ҳатто
# матритсаи тамоман нодурустро — «дуруст» меҳисобад. Ҳар ҷуфти БЕРУН аз ин
# литерал ҳамчун МАНЪ санҷида мешавад.
EXPECTED_SCHEDULE_TRANSITIONS: dict[str, set[str]] = {
    "draft": {"active", "archived"},
    "active": {"locked", "archived"},
    "locked": {"active", "archived"},
    "archived": {"draft"},
}
ALL_SCHEDULE_STATUSES = ("draft", "active", "locked", "archived")

EXPECTED_MILESTONE_TRANSITIONS: dict[str, set[str]] = {
    "planned": {"at_risk", "achieved", "missed", "cancelled"},
    "at_risk": {"planned", "achieved", "missed", "cancelled"},
    "achieved": set(),
    "missed": {"achieved", "cancelled"},
    "cancelled": {"planned"},
}
ALL_MILESTONE_STATUSES = ("planned", "at_risk", "achieved", "missed", "cancelled")

#: Роҳи расидан ба ҳар ҳолати ибтидоӣ — танҳо аз қадамҳои ИҶОЗАТДОДАШУДА.
_SCHEDULE_ROUTES: dict[str, tuple[str, ...]] = {
    "draft": (),
    "active": ("active",),
    "locked": ("active", "locked"),
    "archived": ("archived",),
}
_MILESTONE_ROUTES: dict[str, tuple[str, ...]] = {
    "planned": (),
    "at_risk": ("at_risk",),
    "achieved": ("achieved",),
    "missed": ("missed",),
    "cancelled": ("cancelled",),
}


def _pairs(matrix: dict[str, set[str]], statuses: tuple[str, ...], *, allowed: bool):
    return [
        (from_status, to_status)
        for from_status in statuses
        for to_status in statuses
        if (to_status in matrix[from_status]) is allowed
    ]


def test_schedule_statuses_match_the_independent_matrix():
    """Ҳолати НАВ бе гузариш намемонад — вагарна матритса ноаён васеъ мешавад."""
    assert [value for value, _ in ConstructionSchedule.Status.choices] == list(
        ALL_SCHEDULE_STATUSES
    )
    assert set(EXPECTED_SCHEDULE_TRANSITIONS) == set(ALL_SCHEDULE_STATUSES)


def test_milestone_statuses_match_the_independent_matrix():
    assert [value for value, _ in ConstructionMilestone.Status.choices] == list(
        ALL_MILESTONE_STATUSES
    )
    assert set(EXPECTED_MILESTONE_TRANSITIONS) == set(ALL_MILESTONE_STATUSES)


def _drive_schedule(world, target: str) -> int:
    version = _version(world["client"], world["project"].id)
    for step in _SCHEDULE_ROUTES[target]:
        resp = _set_status(world, step, version, reason="Омодагии санҷиш")
        assert resp.status_code == 200, (step, resp.json())
        version = resp.json()["row_version"]
    return version


@pytest.mark.parametrize(
    ("from_status", "to_status"),
    _pairs(EXPECTED_SCHEDULE_TRANSITIONS, ALL_SCHEDULE_STATUSES, allowed=False),
)
def test_schedule_transition_outside_the_matrix_is_blocked(world, from_status, to_status):
    version = _drive_schedule(world, from_status)
    resp = _set_status(world, to_status, version, reason="Санҷиши матритса")
    assert resp.status_code == 409, (from_status, to_status, resp.json())
    assert _code(resp) == "invalid_status_transition"
    assert ConstructionSchedule.objects.get(project=world["project"]).status == from_status


@pytest.mark.parametrize(
    ("from_status", "to_status"),
    _pairs(EXPECTED_SCHEDULE_TRANSITIONS, ALL_SCHEDULE_STATUSES, allowed=True),
)
def test_schedule_transition_inside_the_matrix_is_allowed(world, from_status, to_status):
    version = _drive_schedule(world, from_status)
    resp = _set_status(world, to_status, version, reason="Санҷиши матритса")
    assert resp.status_code == 200, (from_status, to_status, resp.json())
    assert resp.json()["status"] == to_status


def _drive_milestone(world, target: str) -> tuple[str, int]:
    milestone_id = _add_milestone(world).json()["id"]
    version = 1
    for step in _MILESTONE_ROUTES[target]:
        resp = _change_milestone(
            world,
            milestone_id,
            to_status=step,
            expected_version=version,
            reason="Омодагии санҷиш",
            actual_date=FRI.isoformat(),
        )
        assert resp.status_code == 200, (step, resp.json())
        version = resp.json()["row_version"]
    return milestone_id, version


@pytest.mark.parametrize(
    ("from_status", "to_status"),
    _pairs(EXPECTED_MILESTONE_TRANSITIONS, ALL_MILESTONE_STATUSES, allowed=False),
)
def test_milestone_transition_outside_the_matrix_is_blocked(world, from_status, to_status):
    # Сабаб ва санаи воқеӣ ҳамеша фиристода мешаванд, то ЯГОНА сабаби рад
    # худи матритса бошад, на қоидаи ёрирасон.
    milestone_id, version = _drive_milestone(world, from_status)
    resp = _change_milestone(
        world,
        milestone_id,
        to_status=to_status,
        expected_version=version,
        reason="Санҷиши матритса",
        actual_date=FRI.isoformat(),
    )
    assert resp.status_code == 422, (from_status, to_status, resp.json())
    assert _code(resp) == "milestone_transition_invalid"
    assert ConstructionMilestone.objects.get(pk=milestone_id).status == from_status


@pytest.mark.parametrize(
    ("from_status", "to_status"),
    _pairs(EXPECTED_MILESTONE_TRANSITIONS, ALL_MILESTONE_STATUSES, allowed=True),
)
def test_milestone_transition_inside_the_matrix_is_allowed(world, from_status, to_status):
    milestone_id, version = _drive_milestone(world, from_status)
    resp = _change_milestone(
        world,
        milestone_id,
        to_status=to_status,
        expected_version=version,
        reason="Санҷиши матритса",
        actual_date=FRI.isoformat(),
    )
    assert resp.status_code == 200, (from_status, to_status, resp.json())
    assert resp.json()["status"] == to_status


def test_every_schedule_transition_writes_a_history_row(world):
    """Ҳар гузариши иҷозатдодашуда бояд сатри таърих гузорад."""
    version = _drive_schedule(world, "locked")
    assert _set_status(world, "archived", version, reason="Баста шуд").status_code == 200
    rows = list(
        ConstructionStatusHistory.objects.filter(
            project=world["project"], entity_type="construction_schedule"
        ).order_by("occurred_at")
    )
    assert [(row.from_status, row.to_status) for row in rows] == [
        ("", "draft"),
        ("draft", "active"),
        ("active", "locked"),
        ("locked", "archived"),
    ]
