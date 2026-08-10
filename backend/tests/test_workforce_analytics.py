"""Phase 8.9 — analytics ва ҳисоботҳои содиротии workforce.

*** ЧАРО ИН ҶО ``pytest.mark.urls`` НЕСТ (дарси Phase 4.5/5/6/7) ***

Тестҳо маҳз ``ROOT_URLCONF``-и ВОҚЕИРО мезананд: роҳҳои ``analytics/…`` ва
``reports/…`` дар ``apps/workforce/urls.py`` ПЕШ аз ``router.urls`` сабт
шудаанд ва ``apps/common/api/urls_v1.py`` онҳоро бо префикси ``workforce/``
васл мекунад.

*** РАҚАМҲО ДАСТӢ ҲИСОБ ШУДААНД ***

Ҳар тест қимати интизориро ҳамчун адад/сатри аниқ менависад, на бо такрори
формулаи худи service — вагарна тест ва код якҷоя хато мешуданд.
"""

from __future__ import annotations

import csv
import datetime as dt
import io
import uuid

import pytest
from django.core.cache import cache
from django.utils import timezone

from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.workforce import services_worker
from apps.workforce.models_assignment import AssignmentStatus, WorkerAssignment
from apps.workforce.models_attendance import (
    AttendanceRecord,
    AttendanceSource,
    AttendanceStatus,
    ShiftTemplate,
    WorkShift,
    WorkShiftStatus,
)
from apps.workforce.models_org import (
    ContractorWorkerLink,
    WorkforceContractor,
    WorkTeam,
)
from apps.workforce.models_qualification import (
    CertificationType,
    Trade,
    WorkerCertification,
)
from apps.workforce.models_time import (
    LeaveRequest,
    LeaveStatus,
    LeaveType,
    Timesheet,
    TimesheetEntry,
    TimesheetStatus,
)
from apps.workforce.models_worker import WorkerProfile

pytestmark = [pytest.mark.django_db]

SUMMARY_URL = "/api/v1/workforce/analytics/summary/"
ATTENDANCE_URL = "/api/v1/workforce/analytics/attendance/"
HOURS_URL = "/api/v1/workforce/analytics/hours/"
PROJECTS_URL = "/api/v1/workforce/analytics/projects/"
TRADES_URL = "/api/v1/workforce/analytics/trades/"
CONTRACTORS_URL = "/api/v1/workforce/analytics/contractors/"
COMPLIANCE_URL = "/api/v1/workforce/analytics/compliance/"
PRODUCTIVITY_URL = "/api/v1/workforce/analytics/productivity/"
LEAVE_URL = "/api/v1/workforce/analytics/leave/"
REPORTS_URL = "/api/v1/workforce/reports/"

_SEQ = {"n": 0}


def _tag() -> str:
    _SEQ["n"] += 1
    return f"W9{_SEQ['n']:05d}"


@pytest.fixture(autouse=True)
def _clean_cache():
    """Кэши summary дар байни тестҳо набояд «сироят» кунад."""
    cache.clear()
    yield
    cache.clear()


# =============================================================================
# Ёридиҳандаҳо — seed-и мустақими ORM (analytics ТАНҲО мехонад)
# =============================================================================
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


def _project(company) -> Project:
    tag = _tag()
    return Project.objects.create(company=company, name=tag, code=tag, status=Project.Status.ACTIVE)


def _attendance(company, worker, project, *, day=None, **extra) -> AttendanceRecord:
    return AttendanceRecord.objects.create(
        company=company,
        worker=worker,
        project=project,
        date=day or timezone.localdate(),
        status=extra.pop("status", AttendanceStatus.PRESENT),
        source=AttendanceSource.WEB,
        **extra,
    )


def _shift(company, worker, project, *, day, status=WorkShiftStatus.SCHEDULED) -> WorkShift:
    template = ShiftTemplate.objects.create(
        company=company, name=_tag(), start_time=dt.time(8, 0), end_time=dt.time(17, 0)
    )
    start = timezone.make_aware(dt.datetime.combine(day, template.start_time))
    end = timezone.make_aware(dt.datetime.combine(day, template.end_time))
    return WorkShift.objects.create(
        company=company,
        worker=worker,
        project=project,
        template=template,
        date=day,
        planned_start=start,
        planned_end=end,
        status=status,
    )


# =============================================================================
# Summary
# =============================================================================
def test_summary_counts(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    _worker(company, employment_type=WorkerProfile.EmploymentType.EMPLOYEE)
    active = _worker(company, employment_type=WorkerProfile.EmploymentType.SUBCONTRACTOR_WORKER)
    _worker(company, status="draft")
    WorkTeam.objects.create(company=company, name="Бригада", code=_tag())
    WorkforceContractor.objects.create(
        company=company, name="Пудратчӣ", code=_tag(), status=WorkforceContractor.Status.ACTIVE
    )
    # Сабти кушода = ҳозир дар объект.
    _attendance(company, active, project, check_in=timezone.now())

    resp = auth_client(owner, company).get(SUMMARY_URL)
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["active_workers"] == 2
    assert body["workers_by_status"]["draft"] == 1
    types = {row["employment_type"]: row["count"] for row in body["workers_by_employment_type"]}
    assert types == {"employee": 1, "subcontractor_worker": 1}
    assert body["active_teams"] == 1
    assert body["active_contractors"] == 1
    assert body["on_site_now"] == 1
    assert body["cached"] is False


def test_summary_second_call_is_cached(make_company, auth_client):
    company, owner, _ = make_company()
    client = auth_client(owner, company)
    assert client.get(SUMMARY_URL).json()["cached"] is False
    assert client.get(SUMMARY_URL).json()["cached"] is True


def test_summary_tenant_isolation(make_company, auth_client):
    company_a, owner_a, _ = make_company(slug=f"a-{_tag()}".lower())
    company_b, _owner_b, _ = make_company(slug=f"b-{_tag()}".lower())
    _worker(company_b)  # дигар ширкат
    body = auth_client(owner_a, company_a).get(SUMMARY_URL).json()
    assert body["active_workers"] == 0


def test_analytics_requires_permission(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    outsider = make_user()
    _member(company, outsider, role="employee")  # бе workforce.view_analytics
    resp = auth_client(outsider, company).get(SUMMARY_URL)
    assert resp.status_code == 403


# =============================================================================
# Attendance
# =============================================================================
def test_attendance_summary_counts(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    day = dt.date(2026, 8, 3)
    workers = [_worker(company) for _ in range(5)]
    for worker in workers[:2]:
        _shift(company, worker, project, day=day)
    _attendance(company, workers[0], project, day=day, status=AttendanceStatus.PRESENT)
    _attendance(company, workers[1], project, day=day, status=AttendanceStatus.LATE)
    _attendance(company, workers[2], project, day=day, status=AttendanceStatus.ABSENT)
    _attendance(company, workers[3], project, day=day, status=AttendanceStatus.ON_LEAVE)
    _attendance(company, workers[4], project, day=day, status=AttendanceStatus.MISSING_CHECKOUT)

    body = auth_client(owner, company).get(ATTENDANCE_URL, {"date": day.isoformat()}).json()
    assert body["date"] == day.isoformat()
    assert body["scheduled"] == 2
    assert body["present"] == 3  # present + late + missing_checkout
    assert body["late"] == 1
    assert body["absent"] == 1
    assert body["on_leave"] == 1
    assert body["missing_checkout"] == 1


# =============================================================================
# Hours
# =============================================================================
def test_hours_split_attendance_and_official_timesheets(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    worker = _worker(company)
    today = timezone.localdate()
    _attendance(company, worker, project, day=today, worked_minutes=480, overtime_minutes=60)
    _attendance(
        company,
        worker,
        project,
        day=today - dt.timedelta(days=1),
        worked_minutes=240,
        overtime_minutes=0,
    )
    approved = Timesheet.objects.create(
        company=company,
        worker=worker,
        period_start=today - dt.timedelta(days=10),
        period_end=today,
        status=TimesheetStatus.APPROVED,
    )
    TimesheetEntry.objects.create(
        company=company,
        timesheet=approved,
        project=project,
        date=today,
        regular_minutes=300,
        overtime_minutes=30,
    )
    draft = Timesheet.objects.create(
        company=company,
        worker=worker,
        period_start=today + dt.timedelta(days=1),
        period_end=today + dt.timedelta(days=5),
        status=TimesheetStatus.DRAFT,
    )
    TimesheetEntry.objects.create(
        company=company,
        timesheet=draft,
        project=project,
        date=today + dt.timedelta(days=1),
        regular_minutes=999,
    )

    body = auth_client(owner, company).get(HOURS_URL).json()
    assert body["attendance"]["worked_minutes"] == 720
    assert body["attendance"]["overtime_minutes"] == 60
    # Varaqaи draft расмӣ нест — 999 дохил намешавад.
    assert body["timesheets"]["regular_minutes"] == 300
    assert body["timesheets"]["overtime_minutes"] == 30
    row = body["attendance"]["by_project"][0]
    assert row["project_id"] == str(project.pk)
    assert row["worked_minutes"] == 720


# =============================================================================
# Projects / Trades / Contractors
# =============================================================================
def test_projects_analytics_roster_and_presence(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    worker = _worker(company)
    other = _worker(company)
    today = timezone.localdate()
    WorkerAssignment.objects.create(
        company=company,
        worker=worker,
        project=project,
        start_date=today,
        status=AssignmentStatus.ACTIVE,
    )
    WorkerAssignment.objects.create(
        company=company,
        worker=other,
        project=project,
        start_date=today,
        status=AssignmentStatus.PLANNED,  # ба roster дохил намешавад
    )
    _attendance(company, worker, project, day=today, worked_minutes=100)

    body = auth_client(owner, company).get(PROJECTS_URL).json()
    row = next(r for r in body["projects"] if r["project_id"] == str(project.pk))
    assert row["roster"] == 1
    assert row["present_today"] == 1
    assert row["worked_minutes"] == 100


def test_trades_analytics_breakdown(make_company, auth_client):
    company, owner, _ = make_company()
    trade = Trade.objects.create(company=company, code=_tag(), name="Барқчӣ")
    worker = _worker(company)
    worker.primary_trade = trade
    worker.save(update_fields=["primary_trade", "updated_at"])
    _worker(company)  # бе касб

    body = auth_client(owner, company).get(TRADES_URL).json()
    by_id = {row["trade_id"]: row for row in body["trades"]}
    assert by_id[str(trade.pk)]["active_workers"] == 1
    assert by_id[str(trade.pk)]["code"] == trade.code
    assert by_id[None]["active_workers"] == 1


def test_contractors_analytics(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    contractor = WorkforceContractor.objects.create(
        company=company, name="Сомон", code=_tag(), status=WorkforceContractor.Status.ACTIVE
    )
    worker = _worker(company)
    ContractorWorkerLink.objects.create(
        company=company, contractor=contractor, worker=worker, started_at=dt.date(2026, 1, 1)
    )
    _attendance(company, worker, project, day=timezone.localdate())

    body = auth_client(owner, company).get(CONTRACTORS_URL).json()
    row = next(r for r in body["contractors"] if r["contractor_id"] == str(contractor.pk))
    assert row["workers"] == 1
    assert row["present_today"] == 1


# =============================================================================
# Compliance / Productivity / Leave
# =============================================================================
def test_compliance_certification_statuses(make_company, auth_client):
    company, owner, _ = make_company()
    worker = _worker(company)
    cert_type = CertificationType.objects.create(company=company, code=_tag(), name="Баландӣ")
    today = timezone.localdate()

    def _cert(expiry, verified=True):
        return WorkerCertification.objects.create(
            company=company,
            worker=worker,
            certification_type=cert_type,
            issued_date=today - dt.timedelta(days=400),
            expiry_date=expiry,
            verified_at=timezone.now() if verified else None,
        )

    _cert(today - dt.timedelta(days=1))  # expired
    _cert(today + dt.timedelta(days=10))  # expiring_soon
    _cert(today + dt.timedelta(days=100))  # valid

    body = auth_client(owner, company).get(COMPLIANCE_URL).json()
    by_status = body["certifications"]["by_status"]
    assert by_status["expired"] == 1
    assert by_status["expiring_soon"] == 1
    assert by_status["valid"] == 1
    assert body["certifications"]["total"] == 3
    assert "documents_available" in body


def test_productivity_labor_minutes_per_unit(make_company, auth_client):
    from apps.construction.models import WorkBreakdownNode
    from apps.construction.models_progress import ProgressMeasurement

    company, owner, _ = make_company()
    project = _project(company)
    worker = _worker(company)
    today = timezone.localdate()
    _attendance(company, worker, project, day=today, worked_minutes=480, overtime_minutes=0)
    node = WorkBreakdownNode.objects.create(
        company=company, project=project, code=_tag(), name="Девор"
    )
    ProgressMeasurement.objects.create(
        company=company,
        project=project,
        wbs_node=node,
        unit="m2",
        planned_quantity=100,
        completed_quantity=12,
        increment=12,
        cumulative=12,
        measured_at=timezone.now(),
    )

    body = auth_client(owner, company).get(PRODUCTIVITY_URL).json()
    row = next(r for r in body["projects"] if r["project_id"] == str(project.pk))
    assert row["worked_minutes"] == 480
    assert row["unit"] == "m2"
    # 480 дақиқа / 12 m2 = 40 дақиқа ба воҳид.
    assert row["labor_minutes_per_unit"] == "40.0000"
    # ҲЕҶ рейтинги фардӣ дар ҷавоб нест.
    assert "workers" not in row


def test_leave_analytics_counts(make_company, auth_client):
    company, owner, _ = make_company()
    worker = _worker(company)
    leave_type = LeaveType.objects.create(company=company, code=_tag(), name="Меҳнатӣ")
    today = timezone.localdate()

    def _leave(start, end, status):
        return LeaveRequest.objects.create(
            company=company,
            worker=worker,
            leave_type=leave_type,
            start_date=start,
            end_date=end,
            status=status,
        )

    _leave(today - dt.timedelta(days=1), today + dt.timedelta(days=2), LeaveStatus.APPROVED)
    _leave(today + dt.timedelta(days=10), today + dt.timedelta(days=12), LeaveStatus.APPROVED)
    _leave(today + dt.timedelta(days=20), today + dt.timedelta(days=21), LeaveStatus.SUBMITTED)

    body = auth_client(owner, company).get(LEAVE_URL).json()
    assert body["active"] == 1
    assert body["upcoming"] == 1
    assert body["pending"] == 1
    assert body["by_kind"] == [{"kind": "other", "count": 2}]


def test_project_filter_foreign_id_404(make_company, auth_client):
    company, owner, _ = make_company()
    resp = auth_client(owner, company).get(SUMMARY_URL, {"project": str(uuid.uuid4())})
    assert resp.status_code == 404


# =============================================================================
# Ҳисоботҳо
# =============================================================================
def _csv_rows(resp) -> list[list[str]]:
    text = resp.content.decode("utf-8-sig")
    return list(csv.reader(io.StringIO(text)))


def test_reports_catalog_lists_ten(make_company, auth_client):
    company, owner, _ = make_company()
    body = auth_client(owner, company).get(REPORTS_URL).json()
    slugs = [row["slug"] for row in body["reports"]]
    assert slugs == [
        "workers",
        "project_roster",
        "contractor_roster",
        "attendance",
        "timesheets",
        "overtime",
        "leave",
        "certification_expiry",
        "document_expiry",
        "project_labor_hours",
    ]
    assert body["formats"] == ["csv", "xlsx"]


def test_workers_report_masks_pii_without_view_sensitive(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    _worker(company, personal_phone="+992901234567", personal_email="secret@mail.tj")
    accountant = make_user()
    _member(company, accountant, role="accountant")  # export ҳаст, view_sensitive нест

    resp = auth_client(accountant, company).get(f"{REPORTS_URL}workers/")
    assert resp.status_code == 200
    rows = _csv_rows(resp)
    header, row = rows[0], rows[1]
    phone = row[header.index("personal_phone")]
    email = row[header.index("personal_email")]
    assert phone == "****4567"
    assert email.startswith("****")
    assert "+992901234567" not in resp.content.decode("utf-8-sig")


def test_workers_report_shows_pii_with_view_sensitive(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    _worker(company, personal_phone="+992901234567")
    hr_user = make_user()
    _member(company, hr_user, role="hr_manager")  # view_sensitive ҳаст

    resp = auth_client(hr_user, company).get(f"{REPORTS_URL}workers/")
    rows = _csv_rows(resp)
    header, row = rows[0], rows[1]
    # «+» пешванди хатарноки Excel аст — sanitizer апостроф мегузорад, вале
    # худи рақам ПУРРА мемонад (фарқ аз маскинг).
    assert row[header.index("personal_phone")].lstrip("'") == "+992901234567"


def test_report_formula_injection_is_neutralised(make_company, auth_client):
    company, owner, _ = make_company()
    _worker(company, first_name="=SUM(A1:B1)", last_name="Инъексия")

    resp = auth_client(owner, company).get(f"{REPORTS_URL}workers/")
    rows = _csv_rows(resp)
    header, row = rows[0], rows[1]
    cell = row[header.index("display_name")]
    assert cell.startswith("'=")  # апостроф-пешванд — Excel формула намехонад


def test_reports_require_export_permission(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    outsider = make_user()
    _member(company, outsider, role="employee")
    assert auth_client(outsider, company).get(REPORTS_URL).status_code == 403
    assert auth_client(outsider, company).get(f"{REPORTS_URL}workers/").status_code == 403


def test_report_unknown_slug_404(make_company, auth_client):
    company, owner, _ = make_company()
    assert auth_client(owner, company).get(f"{REPORTS_URL}nonsense/").status_code == 404


def test_attendance_report_rows(make_company, auth_client):
    company, owner, _ = make_company()
    project = _project(company)
    worker = _worker(company)
    _attendance(
        company,
        worker,
        project,
        day=dt.date(2026, 8, 3),
        worked_minutes=480,
        status=AttendanceStatus.PRESENT,
    )
    resp = auth_client(owner, company).get(
        f"{REPORTS_URL}attendance/", {"date_from": "2026-08-01", "date_to": "2026-08-31"}
    )
    rows = _csv_rows(resp)
    assert resp["X-Report-Rows"] == "1"
    header, row = rows[0], rows[1]
    assert row[header.index("worker_number")] == worker.worker_number
    assert row[header.index("worked_minutes")] == "480"
