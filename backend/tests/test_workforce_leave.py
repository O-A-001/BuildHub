"""Phase 8.7 — рухсатӣ, ошкорсозии ғоибӣ ва дастрасӣ: overlap-и тасдиқшуда,
таъсир ба ҳолати worker ва attendance, cancel, detect_absences, шаш ҳолати
availability, изолятсияи tenant, иҷозатҳо.

*** ЧАРО ИН ҶО ``pytest.mark.urls`` НЕСТ (дарси Phase 4.5/5) ***

Тестҳо маҳз ``ROOT_URLCONF``-и ВОҚЕИРО мезананд: router-и workforce дар
``apps/workforce/urls.py`` сабт шудааст ва ``apps/common/api/urls_v1.py`` онро
бо префикси ``workforce/`` васл мекунад.

*** ВАҚТ ***

«Имрӯз» = ``timezone.localdate()`` (Asia/Dushanbe) — рухсатии фарогирандаи
имрӯз worker-ро фавран ба on_leave мегузаронад, рухсатии оянда не (қарори
ҳуҷҷатишудаи services_time).
"""

from __future__ import annotations

import datetime as dt

import pytest
from django.utils import timezone

from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.workforce import services_time, services_worker
from apps.workforce.models_assignment import AssignmentStatus, WorkerAssignment
from apps.workforce.models_attendance import (
    AttendanceRecord,
    AttendanceSource,
    AttendanceStatus,
    ShiftTemplate,
    WorkShift,
)
from apps.workforce.models_qualification import (
    CertificationType,
    Trade,
    WorkerCertification,
    WorkforceQualificationRequirement,
)
from apps.workforce.models_time import LeaveRequest, LeaveStatus, LeaveType
from apps.workforce.models_worker import WorkerProfile

pytestmark = [pytest.mark.django_db]

LEAVE_TYPES_URL = "/api/v1/workforce/leave-types/"
LEAVE_URL = "/api/v1/workforce/leave-requests/"
AVAILABILITY_URL = "/api/v1/workforce/availability/"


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


def _leave_type(company, **extra) -> LeaveType:
    return LeaveType.objects.create(
        company=company, code=_tag("LT"), name="Рухсатии меҳнатӣ", **extra
    )


def _leave(company, membership, worker, *, start, end, **extra) -> LeaveRequest:
    extra.setdefault("leave_type", _leave_type(company))
    return services_time.create_leave_request(
        company, membership=membership, worker=worker, start_date=start, end_date=end, **extra
    )


def _submitted_leave(company, membership, worker, *, start, end, **extra) -> LeaveRequest:
    leave = _leave(company, membership, worker, start=start, end=end, **extra)
    return services_time.leave_transition(leave, LeaveStatus.SUBMITTED, membership=membership)


def _shift(company, worker, project, *, day) -> WorkShift:
    template = ShiftTemplate.objects.create(
        company=company,
        name=_tag("SHT"),
        start_time=dt.time(8, 0),
        end_time=dt.time(17, 0),
        break_minutes=60,
    )
    start = timezone.make_aware(dt.datetime.combine(day, dt.time(8, 0)))
    return WorkShift.objects.create(
        company=company,
        worker=worker,
        project=project,
        template=template,
        date=day,
        planned_start=start,
        planned_end=start + dt.timedelta(hours=9),
    )


def _transition(client, obj_id, action, version, **extra):
    return client.post(
        f"{LEAVE_URL}{obj_id}/{action}/",
        {"expected_version": version, **extra},
        format="json",
    )


TODAY = timezone.localdate()
TOMORROW = TODAY + dt.timedelta(days=1)
NEXT_WEEK = TODAY + dt.timedelta(days=7)


# =============================================================================
# Луғат ва сохтани дархост
# =============================================================================
def test_create_leave_type_api(make_company, auth_client):
    company, owner, _ = make_company()
    resp = auth_client(owner, company).post(
        LEAVE_TYPES_URL,
        {"code": "ANNUAL", "name": "Рухсатии солона", "kind": "annual", "quota_days": 24},
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    assert resp.json()["kind"] == "annual"


def test_create_leave_request_draft(make_company, auth_client):
    company, owner, _ = make_company()
    worker = _worker(company)
    resp = auth_client(owner, company).post(
        LEAVE_URL,
        {
            "worker": str(worker.id),
            "leave_type": str(_leave_type(company).id),
            "start_date": TOMORROW.isoformat(),
            "end_date": NEXT_WEEK.isoformat(),
            "reason": "Сафар",
        },
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    assert resp.json()["status"] == "draft"


def test_leave_end_before_start_400(make_company, auth_client):
    company, owner, _ = make_company()
    resp = auth_client(owner, company).post(
        LEAVE_URL,
        {
            "worker": str(_worker(company).id),
            "leave_type": str(_leave_type(company).id),
            "start_date": NEXT_WEEK.isoformat(),
            "end_date": TOMORROW.isoformat(),
        },
        format="json",
    )
    assert resp.status_code == 400, resp.json()


# =============================================================================
# Гузаришҳо ва overlap
# =============================================================================
def test_submit_approve_flow_sets_approved_by(make_company, make_user, auth_client):
    company, owner, membership = make_company()
    hr = make_user()
    _member(company, hr)
    worker = _worker(company)
    leave = _leave(company, membership, worker, start=TOMORROW, end=NEXT_WEEK)
    hr_client = auth_client(hr, company)
    submitted = _transition(hr_client, leave.id, "submit", leave.row_version)
    assert submitted.status_code == 200, submitted.json()
    approved = _transition(hr_client, leave.id, "approve", submitted.json()["row_version"])
    assert approved.status_code == 200, approved.json()
    assert approved.json()["status"] == "approved"
    assert approved.json()["approved_by"] == str(hr.id)


def test_approved_overlap_second_approve_409(make_company, make_user, auth_client):
    company, owner, membership = make_company()
    hr = make_user()
    hr_membership = _member(company, hr)
    worker = _worker(company)
    first = _submitted_leave(company, membership, worker, start=TOMORROW, end=NEXT_WEEK)
    services_time.approve_leave(first, membership=hr_membership)
    second = _submitted_leave(
        company,
        membership,
        worker,
        start=TOMORROW + dt.timedelta(days=2),
        end=NEXT_WEEK + dt.timedelta(days=2),
    )
    resp = _transition(auth_client(hr, company), second.id, "approve", second.row_version)
    assert resp.status_code == 409, resp.json()
    assert resp.json()["error"]["code"] == "leave_overlap"


def test_non_overlapping_leaves_both_approve(make_company, make_user):
    company, _, membership = make_company()
    hr_membership = _member(company, make_user())
    worker = _worker(company)
    first = _submitted_leave(company, membership, worker, start=TOMORROW, end=NEXT_WEEK)
    services_time.approve_leave(first, membership=hr_membership)
    second = _submitted_leave(
        company,
        membership,
        worker,
        start=NEXT_WEEK + dt.timedelta(days=1),
        end=NEXT_WEEK + dt.timedelta(days=5),
    )
    approved = services_time.approve_leave(second, membership=hr_membership)
    assert approved.status == LeaveStatus.APPROVED


def test_invalid_transition_draft_to_approved_422(make_company, make_user, auth_client):
    company, _, membership = make_company()
    hr = make_user()
    _member(company, hr)
    leave = _leave(company, membership, _worker(company), start=TOMORROW, end=NEXT_WEEK)
    resp = _transition(auth_client(hr, company), leave.id, "approve", leave.row_version)
    assert resp.status_code == 422, resp.json()
    assert resp.json()["error"]["code"] == "leave_transition_invalid"


def test_rejected_leave_is_terminal(make_company, make_user, auth_client):
    company, _, membership = make_company()
    hr = make_user()
    hr_membership = _member(company, hr)
    leave = _submitted_leave(company, membership, _worker(company), start=TOMORROW, end=NEXT_WEEK)
    services_time.leave_transition(leave, LeaveStatus.REJECTED, membership=hr_membership)
    resp = _transition(auth_client(hr, company), leave.id, "cancel", leave.row_version)
    assert resp.status_code == 422, resp.json()
    assert resp.json()["error"]["code"] == "leave_transition_invalid"


def test_non_draft_leave_not_editable_422(make_company, auth_client):
    company, owner, membership = make_company()
    leave = _submitted_leave(company, membership, _worker(company), start=TOMORROW, end=NEXT_WEEK)
    resp = auth_client(owner, company).patch(
        f"{LEAVE_URL}{leave.id}/",
        {"expected_version": leave.row_version, "reason": "нав"},
        format="json",
    )
    assert resp.status_code == 422, resp.json()
    assert resp.json()["error"]["code"] == "leave_transition_invalid"


# =============================================================================
# Таъсир ба worker ва attendance
# =============================================================================
def test_approve_current_leave_marks_worker_and_attendance(make_company, make_user):
    company, _, membership = make_company()
    hr_membership = _member(company, make_user())
    worker = _worker(company)
    record = AttendanceRecord.objects.create(
        company=company,
        worker=worker,
        project=_project(company),
        date=TODAY,
        status=AttendanceStatus.SCHEDULED,
        source=AttendanceSource.SYSTEM,
    )
    leave = _submitted_leave(company, membership, worker, start=TODAY, end=NEXT_WEEK)
    services_time.approve_leave(leave, membership=hr_membership)
    worker.refresh_from_db()
    record.refresh_from_db()
    assert worker.status == WorkerProfile.Status.ON_LEAVE
    assert record.status == AttendanceStatus.ON_LEAVE


def test_approve_future_leave_keeps_worker_active(make_company, make_user):
    company, _, membership = make_company()
    hr_membership = _member(company, make_user())
    worker = _worker(company)
    leave = _submitted_leave(company, membership, worker, start=TOMORROW, end=NEXT_WEEK)
    services_time.approve_leave(leave, membership=hr_membership)
    worker.refresh_from_db()
    # Қарори ҳуҷҷатишуда: гузариши on_leave дар санаи оғоз кори task-и оянда.
    assert worker.status == WorkerProfile.Status.ACTIVE


def test_cancel_approved_leave_restores_worker(make_company, make_user, auth_client):
    company, _, membership = make_company()
    hr = make_user()
    hr_membership = _member(company, hr)
    worker = _worker(company)
    leave = _submitted_leave(company, membership, worker, start=TODAY, end=NEXT_WEEK)
    services_time.approve_leave(leave, membership=hr_membership)
    worker.refresh_from_db()
    assert worker.status == WorkerProfile.Status.ON_LEAVE
    resp = _transition(auth_client(hr, company), leave.id, "cancel", leave.row_version)
    assert resp.status_code == 200, resp.json()
    worker.refresh_from_db()
    assert worker.status == WorkerProfile.Status.ACTIVE


def test_cancel_keeps_on_leave_when_other_active_leave_exists(make_company, make_user):
    company, _, membership = make_company()
    hr_membership = _member(company, make_user())
    worker = _worker(company)
    first = _submitted_leave(company, membership, worker, start=TODAY, end=TOMORROW)
    services_time.approve_leave(first, membership=hr_membership)
    # Рухсатии дигари тасдиқшудаи фарогирандаи имрӯз — мустақиман дар ORM:
    # сенарияи каму беш аномалӣ, вале cancel набояд worker-ро барвақт озод кунад.
    LeaveRequest.objects.create(
        company=company,
        worker=worker,
        leave_type=_leave_type(company),
        start_date=TODAY,
        end_date=NEXT_WEEK,
        status=LeaveStatus.APPROVED,
    )
    services_time.cancel_leave(first, membership=hr_membership)
    worker.refresh_from_db()
    assert worker.status == WorkerProfile.Status.ON_LEAVE


# =============================================================================
# Ошкорсозии ғоибӣ
# =============================================================================
def test_detect_absences_flags_scheduled_without_attendance(make_company):
    company, _, membership = make_company()
    worker = _worker(company)
    _shift(company, worker, _project(company), day=TODAY)
    created = services_time.detect_absences(company, TODAY)
    assert len(created) == 1
    flag = created[0]
    assert flag.status == AttendanceStatus.ABSENT
    assert flag.source == AttendanceSource.SYSTEM
    assert flag.worker_id == worker.pk


def test_detect_absences_is_idempotent(make_company):
    company, _, _ = make_company()
    worker = _worker(company)
    _shift(company, worker, _project(company), day=TODAY)
    first = services_time.detect_absences(company, TODAY)
    second = services_time.detect_absences(company, TODAY)
    assert len(first) == 1
    assert second == []


def test_detect_absences_skips_worker_with_attendance(make_company):
    company, _, _ = make_company()
    worker = _worker(company)
    project = _project(company)
    _shift(company, worker, project, day=TODAY)
    AttendanceRecord.objects.create(
        company=company,
        worker=worker,
        project=project,
        date=TODAY,
        status=AttendanceStatus.PRESENT,
        worked_minutes=480,
        source=AttendanceSource.WEB,
    )
    assert services_time.detect_absences(company, TODAY) == []


def test_detect_absences_skips_worker_on_approved_leave(make_company, make_user):
    company, _, membership = make_company()
    hr_membership = _member(company, make_user())
    worker = _worker(company)
    _shift(company, worker, _project(company), day=TODAY)
    leave = _submitted_leave(company, membership, worker, start=TODAY, end=NEXT_WEEK)
    services_time.approve_leave(leave, membership=hr_membership)
    assert services_time.detect_absences(company, TODAY) == []


# =============================================================================
# Дастрасӣ (availability)
# =============================================================================
def test_availability_six_states(make_company, make_user, auth_client):
    company, owner, membership = make_company()
    hr_membership = _member(company, make_user())
    project = _project(company)

    available = _worker(company)
    suspended = _worker(company, status="suspended")
    unavailable = _worker(company, status="inactive")

    assigned = _worker(company)
    WorkerAssignment.objects.create(
        company=company,
        worker=assigned,
        project=project,
        start_date=TODAY - dt.timedelta(days=3),
        status=AssignmentStatus.ACTIVE,
    )

    on_leave = _worker(company)
    leave = _submitted_leave(company, membership, on_leave, start=TODAY, end=NEXT_WEEK)
    services_time.approve_leave(leave, membership=hr_membership)

    blocked = _worker(company)
    trade = Trade.objects.create(company=company, code=_tag("TRD"), name="Барқчӣ")
    blocked.primary_trade = trade
    blocked.save(update_fields=["primary_trade", "updated_at"])
    cert_type = CertificationType.objects.create(
        company=company, code=_tag("CT"), name="Кор дар баландӣ"
    )
    WorkforceQualificationRequirement.objects.create(
        company=company,
        scope=WorkforceQualificationRequirement.Scope.TRADE,
        trade=trade,
        required_certification_type=cert_type,
    )
    WorkerCertification.objects.create(
        company=company,
        worker=blocked,
        certification_type=cert_type,
        issued_date=TODAY - dt.timedelta(days=400),
        expiry_date=TODAY - dt.timedelta(days=10),  # мӯҳлатгузашта
        verified_at=timezone.now(),
    )

    resp = auth_client(owner, company).get(AVAILABILITY_URL, {"date": TODAY.isoformat()})
    assert resp.status_code == 200, resp.json()
    by_id = {row["worker_id"]: row["status"] for row in resp.json()["results"]}
    assert by_id[str(available.pk)] == "available"
    assert by_id[str(suspended.pk)] == "suspended"
    assert by_id[str(unavailable.pk)] == "unavailable"
    assert by_id[str(assigned.pk)] == "assigned"
    assert by_id[str(on_leave.pk)] == "on_leave"
    assert by_id[str(blocked.pk)] == "certification_block"


def test_availability_future_leave_visible_on_that_date(make_company, make_user, auth_client):
    company, owner, membership = make_company()
    hr_membership = _member(company, make_user())
    worker = _worker(company)
    leave = _submitted_leave(company, membership, worker, start=TOMORROW, end=NEXT_WEEK)
    services_time.approve_leave(leave, membership=hr_membership)
    client = auth_client(owner, company)
    today_row = client.get(
        AVAILABILITY_URL, {"date": TODAY.isoformat(), "worker": str(worker.pk)}
    ).json()["results"][0]
    future_row = client.get(
        AVAILABILITY_URL, {"date": TOMORROW.isoformat(), "worker": str(worker.pk)}
    ).json()["results"][0]
    assert today_row["status"] == "available"
    assert future_row["status"] == "on_leave"


def test_availability_bad_date_400(make_company, auth_client):
    company, owner, _ = make_company()
    resp = auth_client(owner, company).get(AVAILABILITY_URL, {"date": "08-2026-99"})
    assert resp.status_code == 400, resp.json()


def test_availability_foreign_worker_404(make_company, auth_client):
    company_a, owner_a, _ = make_company()
    company_b, _, _ = make_company(name="Delta LLC", slug="delta-llc")
    foreign = _worker(company_b)
    resp = auth_client(owner_a, company_a).get(AVAILABILITY_URL, {"worker": str(foreign.pk)})
    assert resp.status_code == 404, resp.json()


# =============================================================================
# Иҷозатҳо ва изолятсияи tenant
# =============================================================================
def test_engineer_cannot_approve_leave_403(make_company, make_user, auth_client):
    company, _, membership = make_company()
    engineer = make_user()
    _member(company, engineer, role="engineer")
    leave = _submitted_leave(company, membership, _worker(company), start=TOMORROW, end=NEXT_WEEK)
    resp = _transition(auth_client(engineer, company), leave.id, "approve", leave.row_version)
    assert resp.status_code == 403, resp.json()


def test_leave_tenant_isolation_404(make_company, auth_client):
    company_a, _, membership_a = make_company()
    company_b, owner_b, _ = make_company(name="Epsilon LLC", slug="epsilon-llc")
    leave = _leave(company_a, membership_a, _worker(company_a), start=TOMORROW, end=NEXT_WEEK)
    resp = auth_client(owner_b, company_b).get(f"{LEAVE_URL}{leave.id}/")
    assert resp.status_code == 404, resp.status_code
