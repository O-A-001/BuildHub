"""Phase 8.9 — вазифаҳои даврии workforce: идемпотентӣ ва марзи нимашаб.

*** МАРЗИ НИМАШАБ (дарси Phase 5) ***

TIME_ZONE = Asia/Dushanbe (UTC+5). Моменти 20:30 UTC = 01:30-и рӯзи дигари
маҳаллӣ. ``detect_worker_absences`` рӯзи ҳадафро аз ``localdate(moment) - 1``
мегирад: иҷрои 20:30 UTC-и рӯзи D бояд маҳз бастҳои рӯзи D-ро тафтиш кунад
(агар аз санаи UTC ҳисоб мешуд, D-1 мегирифт — рақами дурӯғ).

*** ИДЕМПОТЕНТӢ ***

Ҳар вазифа ду бор пай дар пай иҷро мешавад ва иҷрои дуюм на сатри нав
месозад, на огоҳиномаи нав.
"""

from __future__ import annotations

import datetime as dt

import pytest
from celery import current_app
from django.utils import timezone

from apps.notifications.models import Notification
from apps.workforce import events, services_worker, tasks_maintenance
from apps.workforce.models_attendance import (
    AttendanceRecord,
    AttendanceSource,
    AttendanceStatus,
    ShiftTemplate,
    WorkShift,
    WorkShiftStatus,
)
from apps.workforce.models_qualification import CertificationType, WorkerCertification
from apps.workforce.models_time import (
    LeaveRequest,
    LeaveStatus,
    LeaveType,
    Timesheet,
    TimesheetStatus,
)
from apps.workforce.models_worker import WorkerProfile

pytestmark = [pytest.mark.django_db]

#: Рӯзи бастҳо (D) ва лаҳзаи «01:30-и фардо»-и маҳаллӣ = 20:30 UTC-и ҳамон D.
SHIFT_DAY = dt.date(2026, 8, 5)
NIGHT_MOMENT = dt.datetime(2026, 8, 5, 20, 30, tzinfo=dt.UTC)

_SEQ = {"n": 0}


def _tag() -> str:
    _SEQ["n"] += 1
    return f"WC{_SEQ['n']:04d}"


def _worker(company, **extra) -> WorkerProfile:
    data = {"first_name": "Фаррух", "last_name": "Раҳимов", **extra}
    worker = services_worker.create_worker(company, actor=None, **data)
    worker.status = WorkerProfile.Status.ACTIVE
    worker.save(update_fields=["status", "updated_at"])
    return worker


def _project(company):
    from apps.projects.models import Project

    tag = _tag()
    return Project.objects.create(company=company, name=tag, code=tag, status=Project.Status.ACTIVE)


def _template(company, *, start=dt.time(8, 0), end=dt.time(17, 0)) -> ShiftTemplate:
    return ShiftTemplate.objects.create(
        company=company, name=_tag(), start_time=start, end_time=end
    )


def _shift(company, worker, project, *, day=SHIFT_DAY, template=None) -> WorkShift:
    template = template or _template(company)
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
        status=WorkShiftStatus.SCHEDULED,
    )


# =============================================================================
# Реестри Celery
# =============================================================================
def test_workforce_tasks_are_registered():
    """Номҳо ҳамон ``apps.workforce.tasks.<name>``-и ҷадвали beat мебошанд."""
    expected = {
        "apps.workforce.tasks.detect_worker_absences",
        "apps.workforce.tasks.detect_missing_checkouts",
        "apps.workforce.tasks.notify_expiring_certifications",
        "apps.workforce.tasks.notify_expiring_worker_documents",
        "apps.workforce.tasks.refresh_worker_availability",
        "apps.workforce.tasks.notify_pending_timesheet_approvals",
    }
    assert expected <= set(current_app.tasks.keys())
    for name in expected:
        assert current_app.tasks[name].queue == "maintenance"


# =============================================================================
# 1) detect_worker_absences
# =============================================================================
def test_detect_absences_flags_and_notifies_once(make_company):
    company, _owner, _ = make_company()
    project = _project(company)
    worker = _worker(company)
    _shift(company, worker, project)

    result = tasks_maintenance.detect_worker_absences(now=NIGHT_MOMENT)
    assert result["processed"] == 1
    record = AttendanceRecord.objects.get(company=company, worker=worker)
    assert record.status == AttendanceStatus.ABSENT
    assert record.source == AttendanceSource.SYSTEM
    notes = Notification.objects.filter(company=company, type=events.ATTENDANCE_ABSENCE_DETECTED)
    assert notes.count() >= 1
    first_count = notes.count()

    # Иҷрои дуюм — на сатри нав, на огоҳиномаи нав.
    tasks_maintenance.detect_worker_absences(now=NIGHT_MOMENT)
    assert AttendanceRecord.objects.filter(company=company, worker=worker).count() == 1
    assert (
        Notification.objects.filter(
            company=company, type=events.ATTENDANCE_ABSENCE_DETECTED
        ).count()
        == first_count
    )


def test_detect_absences_midnight_boundary_targets_local_previous_day(make_company):
    """20:30 UTC-и рӯзи D = 01:30-и D+1-и маҳаллӣ — ҳадаф РӮЗИ D аст."""
    company, _owner, _ = make_company()
    project = _project(company)
    worker = _worker(company)
    _shift(company, worker, project, day=SHIFT_DAY)

    tasks_maintenance.detect_worker_absences(now=NIGHT_MOMENT)
    record = AttendanceRecord.objects.get(company=company, worker=worker)
    # Санаи flag маҳз рӯзи басти маҳаллист, на санаи UTC-и лаҳза - 1.
    assert record.date == SHIFT_DAY


def test_detect_absences_skips_approved_leave(make_company):
    company, _owner, _ = make_company()
    project = _project(company)
    worker = _worker(company)
    _shift(company, worker, project)
    leave_type = LeaveType.objects.create(company=company, code=_tag(), name="Меҳнатӣ")
    LeaveRequest.objects.create(
        company=company,
        worker=worker,
        leave_type=leave_type,
        start_date=SHIFT_DAY - dt.timedelta(days=1),
        end_date=SHIFT_DAY + dt.timedelta(days=1),
        status=LeaveStatus.APPROVED,
    )
    tasks_maintenance.detect_worker_absences(now=NIGHT_MOMENT)
    assert not AttendanceRecord.objects.filter(company=company, worker=worker).exists()


# =============================================================================
# 2) detect_missing_checkouts
# =============================================================================
def test_missing_checkout_flags_open_record_after_shift_end(make_company):
    company, _owner, _ = make_company()
    project = _project(company)
    worker = _worker(company)
    shift = _shift(company, worker, project)
    check_in = shift.planned_start
    AttendanceRecord.objects.create(
        company=company,
        worker=worker,
        project=project,
        shift=shift,
        date=SHIFT_DAY,
        check_in=check_in,
        status=AttendanceStatus.PRESENT,
        source=AttendanceSource.WEB,
    )
    moment = shift.planned_end + dt.timedelta(hours=3)

    result = tasks_maintenance.detect_missing_checkouts(now=moment)
    assert result["processed"] == 1
    record = AttendanceRecord.objects.get(company=company, worker=worker)
    assert record.status == AttendanceStatus.MISSING_CHECKOUT
    assert record.check_out is None  # вақти рафтанро танҳо correction сабт мекунад
    first = Notification.objects.filter(
        company=company, type=events.ATTENDANCE_MISSING_CHECKOUT
    ).count()
    assert first >= 1

    # Идемпотентӣ: сатри flag-шуда дигар номзад нест.
    again = tasks_maintenance.detect_missing_checkouts(now=moment)
    assert again["processed"] == 0
    assert (
        Notification.objects.filter(
            company=company, type=events.ATTENDANCE_MISSING_CHECKOUT
        ).count()
        == first
    )


def test_missing_checkout_ignores_fresh_open_record(make_company):
    company, _owner, _ = make_company()
    project = _project(company)
    worker = _worker(company)
    shift = _shift(company, worker, project)
    AttendanceRecord.objects.create(
        company=company,
        worker=worker,
        project=project,
        shift=shift,
        date=SHIFT_DAY,
        check_in=shift.planned_start,
        status=AttendanceStatus.PRESENT,
        source=AttendanceSource.WEB,
    )
    # Ҳанӯз нисфирӯзӣ — баст давом дорад, flag намешавад.
    midday = shift.planned_start + dt.timedelta(hours=4)
    result = tasks_maintenance.detect_missing_checkouts(now=midday)
    assert result["processed"] == 0
    record = AttendanceRecord.objects.get(company=company, worker=worker)
    assert record.status == AttendanceStatus.PRESENT


# =============================================================================
# 3) notify_expiring_certifications
# =============================================================================
def test_expiring_and_expired_certifications_notified_idempotently(make_company):
    company, _owner, _ = make_company()
    worker = _worker(company)
    cert_type = CertificationType.objects.create(company=company, code=_tag(), name="Баландӣ")
    moment = timezone.now()
    today = timezone.localdate(moment)
    WorkerCertification.objects.create(
        company=company,
        worker=worker,
        certification_type=cert_type,
        issued_date=today - dt.timedelta(days=300),
        expiry_date=today + dt.timedelta(days=10),  # expiring
        verified_at=moment,
    )
    WorkerCertification.objects.create(
        company=company,
        worker=worker,
        certification_type=cert_type,
        issued_date=today - dt.timedelta(days=400),
        expiry_date=today - dt.timedelta(days=1),  # expired
        verified_at=moment,
    )

    result = tasks_maintenance.notify_expiring_certifications(now=moment)
    assert result["processed"] == 2
    expiring = Notification.objects.filter(company=company, type=events.CERTIFICATION_EXPIRING)
    expired = Notification.objects.filter(company=company, type=events.CERTIFICATION_EXPIRED)
    assert expiring.count() >= 1
    assert expired.count() >= 1
    # Рақами сертификат ба payload намеравад (PII).
    for note in [*expiring, *expired]:
        assert "certificate_number" not in note.data
    counts = (expiring.count(), expired.count())

    again = tasks_maintenance.notify_expiring_certifications(now=moment)
    assert again["notified"] == 0
    assert (
        Notification.objects.filter(company=company, type=events.CERTIFICATION_EXPIRING).count(),
        Notification.objects.filter(company=company, type=events.CERTIFICATION_EXPIRED).count(),
    ) == counts


# =============================================================================
# 4) notify_expiring_worker_documents (8.8 — try-import)
# =============================================================================
def test_expiring_worker_documents_notified_idempotently(make_company):
    result = tasks_maintenance.notify_expiring_worker_documents()
    assert isinstance(result, dict)
    if not result.get("available", False):
        # 8.8 ҳанӯз нарасидааст — вазифа бояд хомӯшона гузарад.
        return

    from apps.workforce.models_safety import WorkerDocument, WorkerDocumentType

    company, _owner, _ = make_company()
    worker = _worker(company)
    doc_type = WorkerDocumentType.objects.create(company=company, code=_tag(), name="Шиноснома")
    moment = timezone.now()
    today = timezone.localdate(moment)
    WorkerDocument.objects.create(
        company=company,
        worker=worker,
        document_type=doc_type,
        issued_date=today - dt.timedelta(days=300),
        expiry_date=today + dt.timedelta(days=5),
    )
    run = tasks_maintenance.notify_expiring_worker_documents(now=moment)
    assert run["processed"] == 1
    first = Notification.objects.filter(
        company=company, type=events.WORKER_DOCUMENT_EXPIRING
    ).count()
    assert first >= 1

    again = tasks_maintenance.notify_expiring_worker_documents(now=moment)
    assert again["notified"] == 0
    assert (
        Notification.objects.filter(company=company, type=events.WORKER_DOCUMENT_EXPIRING).count()
        == first
    )


# =============================================================================
# 5) refresh_worker_availability
# =============================================================================
def test_refresh_availability_moves_workers_both_directions(make_company):
    company, _owner, _ = make_company()
    leave_type = LeaveType.objects.create(company=company, code=_tag(), name="Меҳнатӣ")
    moment = timezone.now()
    today = timezone.localdate(moment)

    # ACTIVE + рухсатии фарогири имрӯз -> on_leave.
    going = _worker(company)
    LeaveRequest.objects.create(
        company=company,
        worker=going,
        leave_type=leave_type,
        start_date=today,
        end_date=today + dt.timedelta(days=2),
        status=LeaveStatus.APPROVED,
    )
    # ON_LEAVE + рухсатии тамомшуда -> active.
    returning = _worker(company)
    returning.status = WorkerProfile.Status.ON_LEAVE
    returning.save(update_fields=["status", "updated_at"])
    LeaveRequest.objects.create(
        company=company,
        worker=returning,
        leave_type=leave_type,
        start_date=today - dt.timedelta(days=10),
        end_date=today - dt.timedelta(days=1),
        status=LeaveStatus.APPROVED,
    )

    result = tasks_maintenance.refresh_worker_availability(now=moment)
    assert result["processed"] == 2
    going.refresh_from_db()
    returning.refresh_from_db()
    assert going.status == WorkerProfile.Status.ON_LEAVE
    assert returning.status == WorkerProfile.Status.ACTIVE

    # Идемпотентӣ: иҷрои дуюм ҳеҷ киро намеҷунбонад.
    again = tasks_maintenance.refresh_worker_availability(now=moment)
    assert again["processed"] == 0


# =============================================================================
# 6) notify_pending_timesheet_approvals
# =============================================================================
def test_pending_timesheet_approvals_daily_ledger(make_company):
    company, owner, _ = make_company()
    worker = _worker(company)
    Timesheet.objects.create(
        company=company,
        worker=worker,
        period_start=dt.date(2026, 8, 1),
        period_end=dt.date(2026, 8, 15),
        status=TimesheetStatus.SUBMITTED,
    )
    moment = timezone.now()

    result = tasks_maintenance.notify_pending_timesheet_approvals(now=moment)
    assert result["processed"] == 1
    notes = Notification.objects.filter(
        company=company, type=events.TIMESHEET_APPROVAL_REQUIRED, recipient=owner
    )
    assert notes.count() == 1

    # Ҳамон рӯз бори дуюм — калиди ҳаррӯза такрорро мебандад.
    again = tasks_maintenance.notify_pending_timesheet_approvals(now=moment)
    assert again["notified"] == 0
    assert (
        Notification.objects.filter(
            company=company, type=events.TIMESHEET_APPROVAL_REQUIRED, recipient=owner
        ).count()
        == 1
    )

    # Рӯзи дигар — ёдраси нав (то ҳал шудан ҳар рӯз як бор).
    tomorrow = moment + dt.timedelta(days=1)
    tasks_maintenance.notify_pending_timesheet_approvals(now=tomorrow)
    assert (
        Notification.objects.filter(
            company=company, type=events.TIMESHEET_APPROVAL_REQUIRED, recipient=owner
        ).count()
        == 2
    )
