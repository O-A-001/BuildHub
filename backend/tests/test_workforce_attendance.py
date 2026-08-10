"""Phase 8.5 — бастҳо, ҳозирӣ ва ҳузур: check-in/out, grace, басти шабона,
correction, presence, муқоиса бо ҳисоботи рӯзона, изолятсияи tenant,
иҷозатҳо, optimistic locking.

*** ЧАРО ИН ҶО ``pytest.mark.urls`` НЕСТ (дарси Phase 4.5/5) ***

Тестҳо маҳз ``ROOT_URLCONF``-и ВОҚЕИРО мезананд: router-и workforce дар
``apps/workforce/urls.py`` сабт шудааст ва ``apps/common/api/urls_v1.py`` онро
бо префикси ``workforce/`` васл мекунад.

*** ВАҚТ ***

Ҳамаи лаҳзаҳо datetime-ҳои aware дар минтақаи ҷорӣ (Asia/Dushanbe) ҳастанд
ва ба service тавассути ``moment``/``at`` дода мешаванд — марзи нимашаб бе
monkeypatch симулятсия мешавад (дарси Phase 5).
"""

from __future__ import annotations

import datetime as dt

import pytest
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.common import exceptions as err
from apps.construction.models_daily import DailyReportWorkerEntry, DailySiteReport
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.workforce import (
    services_assignment,
    services_attendance,
    services_org,
    services_worker,
)
from apps.workforce.models_assignment import AssignmentStatus
from apps.workforce.models_attendance import (
    AttendanceCorrection,
    AttendanceRecord,
    AttendanceStatus,
    ShiftTemplate,
    WorkShift,
    WorkShiftStatus,
)
from apps.workforce.models_org import WorkTeam
from apps.workforce.models_worker import WorkerProfile

pytestmark = [pytest.mark.django_db]

TEMPLATES_URL = "/api/v1/workforce/shift-templates/"
SHIFTS_URL = "/api/v1/workforce/shifts/"
RECORDS_URL = "/api/v1/workforce/attendance-records/"
CHECK_IN_URL = "/api/v1/workforce/attendance/check-in/"
CHECK_OUT_URL = "/api/v1/workforce/attendance/check-out/"
TODAY_URL = "/api/v1/workforce/attendance/today/"
PRESENCE_URL = "/api/v1/workforce/attendance/presence/"
COMPARISON_URL = "/api/v1/workforce/attendance/daily-report-comparison/"

DAY = dt.date(2026, 8, 10)


def _at(hour: int, minute: int = 0, *, day: dt.date = DAY) -> dt.datetime:
    return timezone.make_aware(dt.datetime.combine(day, dt.time(hour, minute)))


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role="hr_manager"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


_seq = {"n": 0}


def _tag(prefix: str) -> str:
    _seq["n"] += 1
    return f"{prefix}-{_seq['n']:03d}"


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


def _project(company, **extra) -> Project:
    tag = _tag("P")
    return Project.objects.create(company=company, name=tag, code=tag, **extra)


def _team(company, **extra) -> WorkTeam:
    tag = _tag("TM")
    return WorkTeam.objects.create(company=company, name=tag, code=tag, **extra)


def _template(
    company,
    *,
    start=dt.time(8, 0),
    end=dt.time(17, 0),
    break_minutes=60,
    grace_minutes=15,
    crosses_midnight=False,
) -> ShiftTemplate:
    return ShiftTemplate.objects.create(
        company=company,
        name=_tag("SHT"),
        start_time=start,
        end_time=end,
        break_minutes=break_minutes,
        grace_minutes=grace_minutes,
        crosses_midnight=crosses_midnight,
    )


def _assigned_worker(company, membership, project, **extra) -> WorkerProfile:
    """Worker-и фаъол бо таъиноти ФАЪОЛ дар лоиҳа — шарти check-in."""
    worker = _worker(company, **extra)
    assignment = services_assignment.create_worker_assignment(
        company, membership=membership, worker=worker, project=project, start_date=DAY
    )
    services_assignment.worker_assignment_transition(
        assignment, AssignmentStatus.ACTIVE, membership=membership
    )
    return worker


def _shift(company, membership, *, worker=None, team=None, project, template, day=DAY) -> WorkShift:
    return services_attendance.schedule_shift(
        company,
        membership=membership,
        worker=worker,
        team=team,
        project=project,
        template=template,
        date=day,
    )


def _check_in(worker, project, shift=None, *, membership, moment) -> AttendanceRecord:
    return services_attendance.check_in(
        worker, project, shift, source="web", membership=membership, moment=moment
    )


def _check_out(worker, project, *, membership, moment) -> AttendanceRecord:
    return services_attendance.check_out(worker, project, membership=membership, moment=moment)


# =============================================================================
# Қолиби баст ва баст
# =============================================================================
def test_create_shift_template_api(make_company, auth_client):
    company, owner, _ = make_company()
    resp = auth_client(owner, company).post(
        TEMPLATES_URL,
        {
            "name": "Рӯзона",
            "start_time": "08:00",
            "end_time": "17:00",
            "break_minutes": 60,
            "grace_minutes": 15,
        },
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    assert resp.json()["crosses_midnight"] is False


def test_template_end_before_start_rejected_400(make_company, auth_client):
    company, owner, _ = make_company()
    resp = auth_client(owner, company).post(
        TEMPLATES_URL,
        {"name": "Хато", "start_time": "17:00", "end_time": "08:00"},
        format="json",
    )
    assert resp.status_code == 400


def test_template_crosses_midnight_requires_wrap_400(make_company, auth_client):
    company, owner, _ = make_company()
    resp = auth_client(owner, company).post(
        TEMPLATES_URL,
        {
            "name": "Хато",
            "start_time": "08:00",
            "end_time": "17:00",
            "crosses_midnight": True,
        },
        format="json",
    )
    assert resp.status_code == 400


def test_schedule_shift_computes_planned_window(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    template = _template(company)
    worker = _worker(company)
    resp = auth_client(owner, company).post(
        SHIFTS_URL,
        {
            "worker": str(worker.id),
            "project": str(project.id),
            "template": str(template.id),
            "date": DAY.isoformat(),
        },
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    shift = WorkShift.objects.get(pk=resp.json()["id"])
    assert shift.planned_start == _at(8)
    assert shift.planned_end == _at(17)
    assert shift.status == WorkShiftStatus.SCHEDULED


def test_night_shift_planned_end_next_day(make_company):
    company, _, membership = make_company()
    template = _template(company, start=dt.time(20, 0), end=dt.time(5, 0), crosses_midnight=True)
    shift = _shift(
        company, membership, worker=_worker(company), project=_project(company), template=template
    )
    assert shift.planned_start == _at(20)
    assert shift.planned_end == _at(5, day=DAY + dt.timedelta(days=1))


def test_duplicate_shift_409_shift_overlap(make_company, auth_client):
    company, owner, membership = make_company()
    project = _project(company)
    template = _template(company)
    worker = _worker(company)
    _shift(company, membership, worker=worker, project=project, template=template)
    resp = auth_client(owner, company).post(
        SHIFTS_URL,
        {
            "worker": str(worker.id),
            "project": str(project.id),
            "template": str(template.id),
            "date": DAY.isoformat(),
        },
        format="json",
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "shift_overlap"


def test_shift_requires_worker_xor_team(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    template = _template(company)
    worker = _worker(company)
    team = _team(company)
    client = auth_client(owner, company)
    both = client.post(
        SHIFTS_URL,
        {
            "worker": str(worker.id),
            "team": str(team.id),
            "project": str(project.id),
            "template": str(template.id),
            "date": DAY.isoformat(),
        },
        format="json",
    )
    assert both.status_code == 400
    neither = client.post(
        SHIFTS_URL,
        {"project": str(project.id), "template": str(template.id), "date": DAY.isoformat()},
        format="json",
    )
    assert neither.status_code == 400


def test_bulk_schedule_creates_for_active_members_skips_inactive(make_company, auth_client):
    company, owner, membership = make_company()
    team = _team(company)
    healthy, suspended = _worker(company), _worker(company)
    services_org.add_member(team, healthy, membership=membership)
    services_org.add_member(team, suspended, membership=membership)
    suspended.status = WorkerProfile.Status.SUSPENDED
    suspended.save(update_fields=["status", "updated_at"])
    project = _project(company)
    template = _template(company)
    days = [DAY, DAY + dt.timedelta(days=1)]
    resp = auth_client(owner, company).post(
        f"{SHIFTS_URL}bulk-schedule/",
        {
            "team": str(team.id),
            "project": str(project.id),
            "template": str(template.id),
            "dates": [d.isoformat() for d in days],
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert len(body["created"]) == 2  # танҳо worker-и фаъол, ду рӯз
    assert WorkShift.objects.filter(worker=healthy).count() == 2
    assert not WorkShift.objects.filter(worker=suspended).exists()
    assert any(row.get("reason") == "worker_not_active" for row in body["skipped"])


def test_bulk_schedule_is_idempotent_for_busy_slot(make_company, auth_client):
    company, owner, membership = make_company()
    team = _team(company)
    worker = _worker(company)
    services_org.add_member(team, worker, membership=membership)
    project = _project(company)
    template = _template(company)
    _shift(company, membership, worker=worker, project=project, template=template)
    resp = auth_client(owner, company).post(
        f"{SHIFTS_URL}bulk-schedule/",
        {
            "team": str(team.id),
            "project": str(project.id),
            "template": str(template.id),
            "dates": [DAY.isoformat()],
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["created"] == []
    assert any(row.get("reason") == "busy" for row in body["skipped"])
    assert WorkShift.objects.filter(worker=worker, date=DAY).count() == 1


def test_shift_patch_stale_version_409(make_company, auth_client):
    company, owner, membership = make_company()
    shift = _shift(
        company,
        membership,
        worker=_worker(company),
        project=_project(company),
        template=_template(company),
    )
    resp = auth_client(owner, company).patch(
        f"{SHIFTS_URL}{shift.id}/",
        {"date": (DAY + dt.timedelta(days=1)).isoformat(), "expected_version": 99},
        format="json",
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "stale_version"


def test_shift_patch_recomputes_planned_window(make_company, auth_client):
    company, owner, membership = make_company()
    shift = _shift(
        company,
        membership,
        worker=_worker(company),
        project=_project(company),
        template=_template(company),
    )
    new_day = DAY + dt.timedelta(days=3)
    resp = auth_client(owner, company).patch(
        f"{SHIFTS_URL}{shift.id}/",
        {"date": new_day.isoformat(), "expected_version": shift.row_version},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    shift.refresh_from_db()
    assert shift.planned_start == _at(8, day=new_day)
    assert shift.planned_end == _at(17, day=new_day)


# =============================================================================
# Check-in
# =============================================================================
def test_check_in_over_api_creates_present_record(make_company, auth_client):
    company, owner, membership = make_company()
    project = _project(company)
    worker = _assigned_worker(company, membership, project)
    resp = auth_client(owner, company).post(
        CHECK_IN_URL,
        {"worker": str(worker.id), "project": str(project.id), "at": _at(8).isoformat()},
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    body = resp.json()
    assert body["status"] == "present"
    assert body["date"] == DAY.isoformat()
    assert body["late_minutes"] == 0


def test_check_in_duplicate_409(make_company, auth_client):
    company, owner, membership = make_company()
    project = _project(company)
    worker = _assigned_worker(company, membership, project)
    _check_in(worker, project, membership=membership, moment=_at(8))
    resp = auth_client(owner, company).post(
        CHECK_IN_URL,
        {"worker": str(worker.id), "project": str(project.id), "at": _at(9).isoformat()},
        format="json",
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "attendance_already_checked_in"


def test_check_in_inactive_worker_422(make_company, auth_client):
    company, owner, membership = make_company()
    project = _project(company)
    worker = _assigned_worker(company, membership, project)
    worker.status = WorkerProfile.Status.SUSPENDED
    worker.save(update_fields=["status", "updated_at"])
    resp = auth_client(owner, company).post(
        CHECK_IN_URL,
        {"worker": str(worker.id), "project": str(project.id), "at": _at(8).isoformat()},
        format="json",
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "worker_not_active"


def test_check_in_requires_active_assignment_422(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    worker = _worker(company)  # бе таъинот — қарори ҳуҷҷатишудаи 8.5
    resp = auth_client(owner, company).post(
        CHECK_IN_URL,
        {"worker": str(worker.id), "project": str(project.id), "at": _at(8).isoformat()},
        format="json",
    )
    assert resp.status_code == 422
    body = resp.json()["error"]
    assert body["code"] == "assignment_invalid"
    assert body["details"]["reason"] == "no_active_assignment"


def test_check_in_within_grace_is_present(make_company):
    company, _, membership = make_company()
    project = _project(company)
    worker = _assigned_worker(company, membership, project)
    template = _template(company, grace_minutes=15)
    shift = _shift(company, membership, worker=worker, project=project, template=template)
    record = _check_in(worker, project, shift, membership=membership, moment=_at(8, 10))
    assert record.status == AttendanceStatus.PRESENT
    assert record.late_minutes == 0


def test_check_in_beyond_grace_is_late(make_company):
    company, _, membership = make_company()
    project = _project(company)
    worker = _assigned_worker(company, membership, project)
    template = _template(company, grace_minutes=15)
    shift = _shift(company, membership, worker=worker, project=project, template=template)
    record = _check_in(worker, project, shift, membership=membership, moment=_at(8, 30))
    assert record.status == AttendanceStatus.LATE
    assert record.late_minutes == 15  # 30 дақиқа дер - 15 grace


def test_check_in_marks_shift_in_progress(make_company):
    company, _, membership = make_company()
    project = _project(company)
    worker = _assigned_worker(company, membership, project)
    shift = _shift(company, membership, worker=worker, project=project, template=_template(company))
    _check_in(worker, project, shift, membership=membership, moment=_at(8))
    shift.refresh_from_db()
    assert shift.status == WorkShiftStatus.IN_PROGRESS


# =============================================================================
# Check-out
# =============================================================================
def test_check_out_computes_worked_minus_break(make_company):
    company, _, membership = make_company()
    project = _project(company)
    worker = _assigned_worker(company, membership, project)
    shift = _shift(company, membership, worker=worker, project=project, template=_template(company))
    _check_in(worker, project, shift, membership=membership, moment=_at(8))
    record = _check_out(worker, project, membership=membership, moment=_at(17))
    assert record.worked_minutes == 480  # 540 - 60 танаффус
    assert record.overtime_minutes == 0
    assert record.early_leave_minutes == 0
    assert record.status == AttendanceStatus.PRESENT
    shift.refresh_from_db()
    assert shift.status == WorkShiftStatus.COMPLETED


def test_check_out_overtime_after_planned_end(make_company):
    company, _, membership = make_company()
    project = _project(company)
    worker = _assigned_worker(company, membership, project)
    shift = _shift(company, membership, worker=worker, project=project, template=_template(company))
    _check_in(worker, project, shift, membership=membership, moment=_at(8))
    record = _check_out(worker, project, membership=membership, moment=_at(19))
    assert record.overtime_minutes == 120
    assert record.worked_minutes == 600  # 660 - 60


def test_check_out_early_leave_marks_partial(make_company):
    company, _, membership = make_company()
    project = _project(company)
    worker = _assigned_worker(company, membership, project)
    shift = _shift(company, membership, worker=worker, project=project, template=_template(company))
    _check_in(worker, project, shift, membership=membership, moment=_at(8))
    record = _check_out(worker, project, membership=membership, moment=_at(15))
    assert record.early_leave_minutes == 120
    assert record.status == AttendanceStatus.PARTIAL
    assert record.worked_minutes == 360  # 420 - 60


def test_check_out_before_check_in_422(make_company, auth_client):
    company, owner, membership = make_company()
    project = _project(company)
    worker = _assigned_worker(company, membership, project)
    _check_in(worker, project, membership=membership, moment=_at(8))
    resp = auth_client(owner, company).post(
        CHECK_OUT_URL,
        {"worker": str(worker.id), "project": str(project.id), "at": _at(7).isoformat()},
        format="json",
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "attendance_time_invalid"


def test_check_out_without_check_in_422(make_company, auth_client):
    company, owner, membership = make_company()
    project = _project(company)
    worker = _assigned_worker(company, membership, project)
    resp = auth_client(owner, company).post(
        CHECK_OUT_URL,
        {"worker": str(worker.id), "project": str(project.id), "at": _at(17).isoformat()},
        format="json",
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "attendance_not_checked_in"


def test_double_check_out_409(make_company, auth_client):
    company, owner, membership = make_company()
    project = _project(company)
    worker = _assigned_worker(company, membership, project)
    _check_in(worker, project, membership=membership, moment=_at(8))
    _check_out(worker, project, membership=membership, moment=_at(17))
    resp = auth_client(owner, company).post(
        CHECK_OUT_URL,
        {"worker": str(worker.id), "project": str(project.id), "at": _at(18).isoformat()},
        format="json",
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "attendance_already_checked_out"


# =============================================================================
# БАСТИ ШАБОНА — марзи нимашаб
# =============================================================================
def test_night_shift_midnight_boundary_worked_minutes(make_company):
    """20:00 -> 05:00-и фардо: worked дуруст, сана — санаи ОҒОЗи баст."""
    company, _, membership = make_company()
    project = _project(company)
    worker = _assigned_worker(company, membership, project)
    template = _template(
        company,
        start=dt.time(20, 0),
        end=dt.time(5, 0),
        break_minutes=30,
        grace_minutes=0,
        crosses_midnight=True,
    )
    shift = _shift(company, membership, worker=worker, project=project, template=template)
    record = _check_in(worker, project, shift, membership=membership, moment=_at(20))
    assert record.date == DAY  # санаи оғоз, на санаи check-out
    next_day = DAY + dt.timedelta(days=1)
    record = _check_out(worker, project, membership=membership, moment=_at(5, day=next_day))
    assert record.worked_minutes == 510  # 540 - 30 танаффус
    assert record.overtime_minutes == 0
    assert record.early_leave_minutes == 0
    assert record.date == DAY


def test_night_shift_overtime_past_planned_end(make_company):
    company, _, membership = make_company()
    project = _project(company)
    worker = _assigned_worker(company, membership, project)
    template = _template(
        company,
        start=dt.time(20, 0),
        end=dt.time(5, 0),
        break_minutes=0,
        grace_minutes=0,
        crosses_midnight=True,
    )
    shift = _shift(company, membership, worker=worker, project=project, template=template)
    _check_in(worker, project, shift, membership=membership, moment=_at(20))
    record = _check_out(
        worker, project, membership=membership, moment=_at(5, 45, day=DAY + dt.timedelta(days=1))
    )
    assert record.overtime_minutes == 45
    assert record.worked_minutes == 585


# =============================================================================
# Ислоҳ (correction)
# =============================================================================
def test_correction_updates_value_and_creates_row(make_company, auth_client):
    company, owner, membership = make_company()
    project = _project(company)
    worker = _assigned_worker(company, membership, project)
    _check_in(worker, project, membership=membership, moment=_at(8))
    record = _check_out(worker, project, membership=membership, moment=_at(17))
    resp = auth_client(owner, company).post(
        f"{RECORDS_URL}{record.id}/correct/",
        {
            "expected_version": record.row_version,
            "field": "check_out",
            "new_value": _at(18).isoformat(),
            "reason": "Супервайзер вақти воқеиро тасдиқ кард",
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    record.refresh_from_db()
    assert record.check_out == _at(18)
    assert record.worked_minutes == 600  # аз нав ҳисобшуда
    correction = AttendanceCorrection.objects.get(record=record)
    assert correction.field == "check_out"
    assert correction.new_value == _at(18).isoformat()
    assert correction.reason


def test_correction_requires_reason(make_company, auth_client):
    company, owner, membership = make_company()
    project = _project(company)
    worker = _assigned_worker(company, membership, project)
    record = _check_in(worker, project, membership=membership, moment=_at(8))
    resp = auth_client(owner, company).post(
        f"{RECORDS_URL}{record.id}/correct/",
        {
            "expected_version": record.row_version,
            "field": "status",
            "new_value": "excused",
            "reason": "",
        },
        format="json",
    )
    assert resp.status_code == 400
    assert not AttendanceCorrection.objects.filter(record=record).exists()


def test_correction_invalid_field_rejected(make_company, auth_client):
    company, owner, membership = make_company()
    project = _project(company)
    worker = _assigned_worker(company, membership, project)
    record = _check_in(worker, project, membership=membership, moment=_at(8))
    resp = auth_client(owner, company).post(
        f"{RECORDS_URL}{record.id}/correct/",
        {
            "expected_version": record.row_version,
            "field": "worker",
            "new_value": "x",
            "reason": "нодуруст",
        },
        format="json",
    )
    assert resp.status_code == 400


def test_correction_stale_version_409(make_company, auth_client):
    company, owner, membership = make_company()
    project = _project(company)
    worker = _assigned_worker(company, membership, project)
    record = _check_in(worker, project, membership=membership, moment=_at(8))
    resp = auth_client(owner, company).post(
        f"{RECORDS_URL}{record.id}/correct/",
        {
            "expected_version": record.row_version + 7,
            "field": "status",
            "new_value": "excused",
            "reason": "сабаб",
        },
        format="json",
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "stale_version"


def test_correction_time_order_still_enforced(make_company):
    """Ислоҳе, ки check_out-ро пеш аз check_in мебарад -> 422, ҳеҷ чиз намемонад."""
    company, _, membership = make_company()
    project = _project(company)
    worker = _assigned_worker(company, membership, project)
    _check_in(worker, project, membership=membership, moment=_at(8))
    record = _check_out(worker, project, membership=membership, moment=_at(17))
    with pytest.raises(err.AttendanceTimeInvalid), transaction.atomic():
        services_attendance.correct_attendance(
            record,
            field="check_out",
            new_value=_at(7).isoformat(),
            reason="хато",
            membership=membership,
        )
    record.refresh_from_db()
    assert record.check_out == _at(17)
    assert not AttendanceCorrection.objects.filter(record=record).exists()


# =============================================================================
# Presence ва муқоиса бо ҳисоботи рӯзона
# =============================================================================
def test_presence_lists_open_records_only(make_company, auth_client):
    company, owner, membership = make_company()
    project = _project(company)
    inside = _assigned_worker(company, membership, project)
    gone = _assigned_worker(company, membership, project)
    _check_in(inside, project, membership=membership, moment=_at(8))
    _check_in(gone, project, membership=membership, moment=_at(8))
    _check_out(gone, project, membership=membership, moment=_at(12))
    resp = auth_client(owner, company).get(f"{PRESENCE_URL}?project={project.id}")
    assert resp.status_code == 200, resp.json()
    rows = resp.json()["results"]
    assert [row["worker_id"] for row in rows] == [str(inside.id)]


def test_presence_foreign_project_404(make_company, auth_client):
    company_a, _, _ = make_company(name="Alpha LLC", slug="alpha-att")
    company_b, owner_b, _ = make_company(name="Beta LLC", slug="beta-att")
    foreign_project = _project(company_a)
    resp = auth_client(owner_b, company_b).get(f"{PRESENCE_URL}?project={foreign_project.id}")
    assert resp.status_code == 404


def test_daily_report_comparison_difference(make_company, auth_client):
    """Ҳозирӣ 2 vs 15 нафари ҳисобот -> difference = -13, танҳо огоҳӣ."""
    company, owner, membership = make_company()
    project = _project(company)
    for _ in range(2):
        worker = _assigned_worker(company, membership, project)
        _check_in(worker, project, membership=membership, moment=_at(8))
    report = DailySiteReport.objects.create(company=company, project=project, report_date=DAY)
    DailyReportWorkerEntry.objects.create(company=company, report=report, trade="бетончӣ", count=10)
    DailyReportWorkerEntry.objects.create(
        company=company, report=report, trade="арматурбанд", count=5
    )
    resp = auth_client(owner, company).get(
        f"{COMPARISON_URL}?project={project.id}&date={DAY.isoformat()}"
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["attendance"] == 2
    assert body["reported"] == 15
    assert body["difference"] == -13
    assert body["has_report"] is True
    # Ҳеҷ чиз навишта нашуд — на ҳисобот, на сабтҳо.
    report.refresh_from_db()
    assert report.worker_count == 0


def test_daily_report_comparison_without_report(make_company, auth_client):
    company, owner, membership = make_company()
    project = _project(company)
    worker = _assigned_worker(company, membership, project)
    _check_in(worker, project, membership=membership, moment=_at(8))
    resp = auth_client(owner, company).get(
        f"{COMPARISON_URL}?project={project.id}&date={DAY.isoformat()}"
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["attendance"] == 1
    assert body["reported"] == 0
    assert body["has_report"] is False


def test_today_endpoint_returns_current_day_records(make_company, auth_client):
    company, owner, membership = make_company()
    project = _project(company)
    worker = _assigned_worker(company, membership, project)
    now = timezone.now()
    _check_in(worker, project, membership=membership, moment=now)
    resp = auth_client(owner, company).get(TODAY_URL)
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["date"] == timezone.localdate().isoformat()
    assert [row["worker"] for row in body["results"]] == [str(worker.id)]


# =============================================================================
# Ягонагӣ, изолятсияи tenant, иҷозатҳо
# =============================================================================
def test_attendance_unique_per_worker_day_shift(make_company):
    company, _, membership = make_company()
    project = _project(company)
    worker = _assigned_worker(company, membership, project)
    shift = _shift(company, membership, worker=worker, project=project, template=_template(company))
    _check_in(worker, project, shift, membership=membership, moment=_at(8))
    with pytest.raises(IntegrityError), transaction.atomic():
        AttendanceRecord.objects.create(
            company=company, worker=worker, project=project, shift=shift, date=DAY
        )


def test_attendance_tenant_isolation(make_company, auth_client):
    company_a, _, membership_a = make_company(name="Alpha LLC", slug="alpha-att2")
    company_b, owner_b, _ = make_company(name="Beta LLC", slug="beta-att2")
    project = _project(company_a)
    worker = _assigned_worker(company_a, membership_a, project)
    foreign = _check_in(worker, project, membership=membership_a, moment=_at(8))
    client = auth_client(owner_b, company_b)
    assert client.get(f"{RECORDS_URL}{foreign.id}/").status_code == 404
    assert client.get(RECORDS_URL).json()["results"] == []


def test_check_in_requires_manage_permission(make_company, make_user, auth_client):
    company, _, membership = make_company()
    project = _project(company)
    worker = _assigned_worker(company, membership, project)
    viewer = make_user()
    _member(company, viewer, role="accountant")  # view_attendance, БЕ manage
    client = auth_client(viewer, company)
    assert client.get(RECORDS_URL).status_code == 200
    resp = client.post(
        CHECK_IN_URL,
        {"worker": str(worker.id), "project": str(project.id), "at": _at(8).isoformat()},
        format="json",
    )
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "workforce.manage_attendance"


def test_correct_requires_correct_permission(make_company, make_user, auth_client):
    company, _, membership = make_company()
    project = _project(company)
    worker = _assigned_worker(company, membership, project)
    record = _check_in(worker, project, membership=membership, moment=_at(8))
    operator = make_user()
    _member(company, operator, role="foreman")  # manage_attendance, БЕ correct
    resp = auth_client(operator, company).post(
        f"{RECORDS_URL}{record.id}/correct/",
        {
            "expected_version": record.row_version,
            "field": "status",
            "new_value": "excused",
            "reason": "сабаб",
        },
        format="json",
    )
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "workforce.correct_attendance"
