"""Phase 8.6 — varaqaи корвақт ва изофакорӣ: тавлид аз attendance, ҷамъҳои
серверӣ, қоидаҳои сатр, гузаришҳо, locked, худ-тасдиқ, изолятсияи tenant,
иҷозатҳо, optimistic locking.

*** ЧАРО ИН ҶО ``pytest.mark.urls`` НЕСТ (дарси Phase 4.5/5) ***

Тестҳо маҳз ``ROOT_URLCONF``-и ВОҚЕИРО мезананд: router-и workforce дар
``apps/workforce/urls.py`` сабт шудааст ва ``apps/common/api/urls_v1.py`` онро
бо префикси ``workforce/`` васл мекунад.
"""

from __future__ import annotations

import datetime as dt

import pytest

from apps.construction.models import ConstructionRoleAssignment
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.workforce import services_time, services_worker
from apps.workforce.models_attendance import (
    AttendanceRecord,
    AttendanceSource,
    AttendanceStatus,
)
from apps.workforce.models_time import (
    OvertimeRequest,
    OvertimeStatus,
    Timesheet,
    TimesheetEntry,
)
from apps.workforce.models_worker import WorkerProfile

pytestmark = [pytest.mark.django_db]

TIMESHEETS_URL = "/api/v1/workforce/timesheets/"
ENTRIES_URL = "/api/v1/workforce/timesheet-entries/"
OVERTIME_URL = "/api/v1/workforce/overtime-requests/"

PERIOD_START = dt.date(2026, 8, 1)
PERIOD_END = dt.date(2026, 8, 15)
DAY = dt.date(2026, 8, 3)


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
    """Лоиҳа + таъиноти ҳамаи узвҳои МАВҶУДА.

    *** ЧАРО ***
    ``TimesheetViewSet`` доираи лоиҳаро аз САТРҲОи табел мегирад
    (``entries__project_id``). Табели БЕ сатр умумиширкатӣ мемонад
    (``project_scope_nullable``), вале ҳамин ки сатри лоиҳавӣ пайдо шуд,
    корбари бе ``project.view_all`` ва бе ``ConstructionRoleAssignment``
    404 мегирад. Тестҳои ин файл гузаришҳои ҲОЛАТи табелро месанҷанд, на
    доираро — бинобар ин ҳар узв ба лоиҳаи нав таъин мешавад.
    """
    tag = _tag("P")
    project = Project.objects.create(company=company, name=tag, code=tag, **extra)
    for membership in Membership.objects.filter(company=company):
        ConstructionRoleAssignment.objects.get_or_create(
            company=company,
            project=project,
            user=membership.user,
            role=ConstructionRoleAssignment.Role.ENGINEER,
        )
    return project


def _timesheet(company, membership, worker, **extra) -> Timesheet:
    extra.setdefault("period_start", PERIOD_START)
    extra.setdefault("period_end", PERIOD_END)
    return services_time.create_timesheet(company, membership=membership, worker=worker, **extra)


def _entry(company, timesheet, project, **extra) -> TimesheetEntry:
    extra.setdefault("date", DAY)
    extra.setdefault("regular_minutes", 480)
    return TimesheetEntry.objects.create(
        company=company, timesheet=timesheet, project=project, **extra
    )


def _attendance(company, worker, project, *, day=DAY, worked=480, overtime=0) -> AttendanceRecord:
    return AttendanceRecord.objects.create(
        company=company,
        worker=worker,
        project=project,
        date=day,
        worked_minutes=worked,
        overtime_minutes=overtime,
        status=AttendanceStatus.PRESENT,
        source=AttendanceSource.WEB,
    )


def _payload(worker, **extra) -> dict:
    payload = {
        "worker": str(worker.id),
        "period_start": PERIOD_START.isoformat(),
        "period_end": PERIOD_END.isoformat(),
    }
    payload.update(extra)
    return payload


def _transition(client, url_base, obj_id, action, version, **extra):
    return client.post(
        f"{url_base}{obj_id}/{action}/",
        {"expected_version": version, **extra},
        format="json",
    )


# =============================================================================
# Сохтан ва давраҳо
# =============================================================================
def test_create_timesheet_returns_draft(make_company, auth_client):
    company, owner, _ = make_company()
    worker = _worker(company)
    resp = auth_client(owner, company).post(TIMESHEETS_URL, _payload(worker), format="json")
    assert resp.status_code == 201, resp.json()
    body = resp.json()
    assert body["status"] == "draft"
    assert body["regular_minutes"] == 0
    assert body["worker_number"].startswith("WRK-")


def test_period_end_before_start_400(make_company, auth_client):
    company, owner, _ = make_company()
    worker = _worker(company)
    resp = auth_client(owner, company).post(
        TIMESHEETS_URL,
        _payload(worker, period_end=dt.date(2026, 7, 1).isoformat()),
        format="json",
    )
    assert resp.status_code == 400, resp.json()


def test_overlapping_period_same_worker_409(make_company, auth_client):
    company, owner, membership = make_company()
    worker = _worker(company)
    _timesheet(company, membership, worker)
    resp = auth_client(owner, company).post(
        TIMESHEETS_URL,
        _payload(
            worker,
            period_start=dt.date(2026, 8, 10).isoformat(),
            period_end=dt.date(2026, 8, 20).isoformat(),
        ),
        format="json",
    )
    assert resp.status_code == 409, resp.json()
    assert resp.json()["error"]["code"] == "timesheet_overlap"


def test_adjacent_period_is_allowed(make_company, auth_client):
    company, owner, membership = make_company()
    worker = _worker(company)
    _timesheet(company, membership, worker)
    resp = auth_client(owner, company).post(
        TIMESHEETS_URL,
        _payload(
            worker,
            period_start=dt.date(2026, 8, 16).isoformat(),
            period_end=dt.date(2026, 8, 31).isoformat(),
        ),
        format="json",
    )
    assert resp.status_code == 201, resp.json()


def test_same_period_other_worker_is_allowed(make_company, auth_client):
    company, owner, membership = make_company()
    _timesheet(company, membership, _worker(company))
    resp = auth_client(owner, company).post(
        TIMESHEETS_URL, _payload(_worker(company)), format="json"
    )
    assert resp.status_code == 201, resp.json()


# =============================================================================
# Сатрҳо: қоидаҳо ва ҷамъҳои серверӣ
# =============================================================================
def test_entry_outside_period_400(make_company, auth_client):
    company, owner, membership = make_company()
    timesheet = _timesheet(company, membership, _worker(company))
    resp = auth_client(owner, company).post(
        ENTRIES_URL,
        {
            "timesheet": str(timesheet.id),
            "date": dt.date(2026, 9, 1).isoformat(),
            "project": str(_project(company).id),
            "regular_minutes": 480,
        },
        format="json",
    )
    assert resp.status_code == 400, resp.json()
    assert resp.json()["error"]["code"] == "validation_error"


def test_day_total_over_1440_422(make_company, auth_client):
    company, owner, membership = make_company()
    timesheet = _timesheet(company, membership, _worker(company))
    _entry(company, timesheet, _project(company), regular_minutes=800)
    resp = auth_client(owner, company).post(
        ENTRIES_URL,
        {
            "timesheet": str(timesheet.id),
            "date": DAY.isoformat(),
            "project": str(_project(company).id),
            "regular_minutes": 700,
        },
        format="json",
    )
    assert resp.status_code == 422, resp.json()
    body = resp.json()["error"]
    assert body["code"] == "business_rule_violation"
    assert body["details"]["reason"] == "day_minutes_exceeded"


def test_duplicate_day_project_source_409(make_company, auth_client):
    company, owner, membership = make_company()
    timesheet = _timesheet(company, membership, _worker(company))
    project = _project(company)
    _entry(company, timesheet, project)
    resp = auth_client(owner, company).post(
        ENTRIES_URL,
        {
            "timesheet": str(timesheet.id),
            "date": DAY.isoformat(),
            "project": str(project.id),
            "regular_minutes": 60,
        },
        format="json",
    )
    assert resp.status_code == 409, resp.json()
    assert resp.json()["error"]["code"] == "timesheet_overlap"
    assert resp.json()["error"]["details"]["reason"] == "duplicate_entry"


def test_server_recomputes_totals_from_entries(make_company, auth_client):
    company, owner, membership = make_company()
    timesheet = _timesheet(company, membership, _worker(company))
    client = auth_client(owner, company)
    for day, regular, overtime in ((dt.date(2026, 8, 4), 480, 30), (dt.date(2026, 8, 5), 400, 0)):
        resp = client.post(
            ENTRIES_URL,
            {
                "timesheet": str(timesheet.id),
                "date": day.isoformat(),
                "project": str(_project(company).id),
                "regular_minutes": regular,
                "overtime_minutes": overtime,
            },
            format="json",
        )
        assert resp.status_code == 201, resp.json()
    body = client.get(f"{TIMESHEETS_URL}{timesheet.id}/").json()
    assert body["regular_minutes"] == 880
    assert body["overtime_minutes"] == 30


def test_entry_delete_recomputes_totals(make_company, auth_client):
    company, owner, membership = make_company()
    timesheet = _timesheet(company, membership, _worker(company))
    entry = _entry(company, timesheet, _project(company))
    services_time.recompute_timesheet_totals(timesheet)
    resp = auth_client(owner, company).delete(
        f"{ENTRIES_URL}{entry.id}/", {"expected_version": entry.row_version}, format="json"
    )
    assert resp.status_code == 204, resp.content
    timesheet.refresh_from_db()
    assert timesheet.regular_minutes == 0


# =============================================================================
# Тавлид аз attendance
# =============================================================================
def test_generate_from_attendance_creates_entries(make_company, auth_client):
    company, owner, membership = make_company()
    worker = _worker(company)
    project = _project(company)
    _attendance(company, worker, project, day=dt.date(2026, 8, 3), worked=480, overtime=30)
    _attendance(company, worker, project, day=dt.date(2026, 8, 4), worked=400)
    timesheet = _timesheet(company, membership, worker)
    resp = _transition(
        auth_client(owner, company),
        TIMESHEETS_URL,
        timesheet.id,
        "generate-from-attendance",
        timesheet.row_version,
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["regular_minutes"] == 880
    assert body["overtime_minutes"] == 30
    entries = TimesheetEntry.objects.filter(timesheet=timesheet)
    assert entries.count() == 2
    assert {e.source for e in entries} == {"attendance"}


def test_generate_from_attendance_is_idempotent(make_company, auth_client):
    company, owner, membership = make_company()
    worker = _worker(company)
    project = _project(company)
    _attendance(company, worker, project, day=dt.date(2026, 8, 3), worked=480)
    timesheet = _timesheet(company, membership, worker)
    client = auth_client(owner, company)
    first = _transition(
        client, TIMESHEETS_URL, timesheet.id, "generate-from-attendance", timesheet.row_version
    )
    assert first.status_code == 200, first.json()
    second = _transition(
        client,
        TIMESHEETS_URL,
        timesheet.id,
        "generate-from-attendance",
        first.json()["row_version"],
    )
    assert second.status_code == 200, second.json()
    assert TimesheetEntry.objects.filter(timesheet=timesheet).count() == 1
    assert second.json()["regular_minutes"] == 480


def test_generate_skips_non_work_and_absent_records(make_company, make_user):
    company, owner, membership = make_company()
    worker = _worker(company)
    project = _project(company)
    AttendanceRecord.objects.create(
        company=company,
        worker=worker,
        project=project,
        date=dt.date(2026, 8, 5),
        status=AttendanceStatus.ABSENT,
        source=AttendanceSource.SYSTEM,
    )
    _attendance(company, worker, project, day=dt.date(2026, 8, 6), worked=0)  # бе вақти корӣ
    timesheet = _timesheet(company, membership, worker)
    result = services_time.generate_from_attendance(timesheet, membership=membership)
    assert result["created"] == 0
    assert TimesheetEntry.objects.filter(timesheet=timesheet).count() == 0


# =============================================================================
# Гузаришҳо ва locked
# =============================================================================
def test_submit_approve_flow_sets_approved_by(make_company, make_user, auth_client):
    company, owner, membership = make_company()
    hr = make_user()
    hr_membership = _member(company, hr)
    worker = _worker(company)
    timesheet = _timesheet(company, hr_membership, worker)
    hr_client = auth_client(hr, company)
    submitted = _transition(
        hr_client, TIMESHEETS_URL, timesheet.id, "submit", timesheet.row_version
    )
    assert submitted.status_code == 200, submitted.json()
    assert submitted.json()["status"] == "submitted"
    approved = _transition(
        auth_client(owner, company),
        TIMESHEETS_URL,
        timesheet.id,
        "approve",
        submitted.json()["row_version"],
    )
    assert approved.status_code == 200, approved.json()
    assert approved.json()["status"] == "approved"
    assert approved.json()["approved_by"] == str(owner.id)


def test_self_approval_forbidden_403(make_company, auth_client):
    company, owner, membership = make_company()
    timesheet = _timesheet(company, membership, _worker(company))
    client = auth_client(owner, company)
    submitted = _transition(client, TIMESHEETS_URL, timesheet.id, "submit", timesheet.row_version)
    resp = _transition(
        client, TIMESHEETS_URL, timesheet.id, "approve", submitted.json()["row_version"]
    )
    assert resp.status_code == 403, resp.json()
    assert resp.json()["error"]["details"]["reason"] == "self_approval"


def test_reject_reopen_resubmit_flow(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    hr = make_user()
    hr_membership = _member(company, hr)
    timesheet = _timesheet(company, hr_membership, _worker(company))
    hr_client = auth_client(hr, company)
    owner_client = auth_client(owner, company)
    version = _transition(
        hr_client, TIMESHEETS_URL, timesheet.id, "submit", timesheet.row_version
    ).json()["row_version"]
    rejected = _transition(owner_client, TIMESHEETS_URL, timesheet.id, "reject", version)
    assert rejected.json()["status"] == "rejected"
    reopened = _transition(
        hr_client, TIMESHEETS_URL, timesheet.id, "reopen", rejected.json()["row_version"]
    )
    assert reopened.json()["status"] == "reopened"
    resubmitted = _transition(
        hr_client, TIMESHEETS_URL, timesheet.id, "submit", reopened.json()["row_version"]
    )
    assert resubmitted.status_code == 200
    assert resubmitted.json()["status"] == "submitted"


def test_invalid_transition_draft_to_approved_409(make_company, make_user, auth_client):
    company, owner, membership = make_company()
    hr = make_user()
    hr_membership = _member(company, hr)
    timesheet = _timesheet(company, hr_membership, _worker(company))
    resp = _transition(
        auth_client(owner, company), TIMESHEETS_URL, timesheet.id, "approve", timesheet.row_version
    )
    assert resp.status_code == 409, resp.json()
    assert resp.json()["error"]["code"] == "invalid_status_transition"


def test_locked_timesheet_rejects_every_mutation(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    hr = make_user()
    hr_membership = _member(company, hr)
    worker = _worker(company)
    project = _project(company)
    timesheet = _timesheet(company, hr_membership, worker)
    entry = _entry(company, timesheet, project)
    hr_client = auth_client(hr, company)
    owner_client = auth_client(owner, company)
    version = _transition(
        hr_client, TIMESHEETS_URL, timesheet.id, "submit", timesheet.row_version
    ).json()["row_version"]
    version = _transition(owner_client, TIMESHEETS_URL, timesheet.id, "approve", version).json()[
        "row_version"
    ]
    locked = _transition(owner_client, TIMESHEETS_URL, timesheet.id, "lock", version)
    assert locked.status_code == 200, locked.json()
    assert locked.json()["status"] == "locked"
    version = locked.json()["row_version"]

    # 1) сатри нав
    add_entry = owner_client.post(
        ENTRIES_URL,
        {
            "timesheet": str(timesheet.id),
            "date": dt.date(2026, 8, 7).isoformat(),
            "project": str(project.id),
            "regular_minutes": 60,
        },
        format="json",
    )
    # 2) тағйири сатри мавҷуда
    patch_entry = owner_client.patch(
        f"{ENTRIES_URL}{entry.id}/",
        {"expected_version": entry.row_version, "regular_minutes": 100},
        format="json",
    )
    # 3) нест кардани сатр
    delete_entry = owner_client.delete(
        f"{ENTRIES_URL}{entry.id}/", {"expected_version": entry.row_version}, format="json"
    )
    # 4) PATCH-и varaqa
    patch_ts = owner_client.patch(
        f"{TIMESHEETS_URL}{timesheet.id}/",
        {"expected_version": version, "period_end": dt.date(2026, 8, 20).isoformat()},
        format="json",
    )
    # 5) DELETE-и varaqa
    delete_ts = owner_client.delete(
        f"{TIMESHEETS_URL}{timesheet.id}/", {"expected_version": version}, format="json"
    )
    # 6) гузариши минбаъда
    resubmit = _transition(owner_client, TIMESHEETS_URL, timesheet.id, "submit", version)
    # 7) generate
    regen = _transition(
        owner_client, TIMESHEETS_URL, timesheet.id, "generate-from-attendance", version
    )
    for resp in (add_entry, patch_entry, delete_entry, patch_ts, delete_ts, resubmit, regen):
        assert resp.status_code == 422, resp.json()
        assert resp.json()["error"]["code"] == "timesheet_already_locked"


def test_stale_version_on_submit_409(make_company, auth_client):
    company, owner, membership = make_company()
    timesheet = _timesheet(company, membership, _worker(company))
    resp = _transition(
        auth_client(owner, company),
        TIMESHEETS_URL,
        timesheet.id,
        "submit",
        timesheet.row_version + 5,
    )
    assert resp.status_code == 409, resp.json()
    assert resp.json()["error"]["code"] == "stale_version"


# =============================================================================
# Изофакорӣ
# =============================================================================
def test_overtime_lifecycle_submit_approve(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    hr = make_user()
    _member(company, hr)
    worker = _worker(company)
    hr_client = auth_client(hr, company)
    created = hr_client.post(
        OVERTIME_URL,
        {"worker": str(worker.id), "date": DAY.isoformat(), "minutes": 120, "reason": "Сафед"},
        format="json",
    )
    assert created.status_code == 201, created.json()
    body = created.json()
    assert body["status"] == "draft"
    submitted = _transition(hr_client, OVERTIME_URL, body["id"], "submit", body["row_version"])
    assert submitted.status_code == 200, submitted.json()
    approved = _transition(
        auth_client(owner, company),
        OVERTIME_URL,
        body["id"],
        "approve",
        submitted.json()["row_version"],
    )
    assert approved.status_code == 200, approved.json()
    assert approved.json()["status"] == "approved"
    assert approved.json()["approver"] == str(owner.id)


def test_overtime_zero_minutes_400(make_company, auth_client):
    company, owner, _ = make_company()
    resp = auth_client(owner, company).post(
        OVERTIME_URL,
        {"worker": str(_worker(company).id), "date": DAY.isoformat(), "minutes": 0},
        format="json",
    )
    assert resp.status_code == 400, resp.json()


def test_overtime_invalid_transition_422(make_company, auth_client):
    company, owner, membership = make_company()
    worker = _worker(company)
    overtime = OvertimeRequest.objects.create(company=company, worker=worker, date=DAY, minutes=60)
    # draft -> approved мустақиман манъ аст
    resp = _transition(
        auth_client(owner, company), OVERTIME_URL, overtime.id, "approve", overtime.row_version
    )
    assert resp.status_code == 422, resp.json()
    assert resp.json()["error"]["code"] == "overtime_invalid"


def test_overtime_approved_cannot_cancel(make_company, make_user, auth_client):
    company, owner, membership = make_company()
    overtime = OvertimeRequest.objects.create(
        company=company,
        worker=_worker(company),
        date=DAY,
        minutes=60,
        status=OvertimeStatus.APPROVED,
    )
    resp = _transition(
        auth_client(owner, company), OVERTIME_URL, overtime.id, "cancel", overtime.row_version
    )
    assert resp.status_code == 422, resp.json()
    assert resp.json()["error"]["code"] == "overtime_invalid"


def test_overtime_submitted_not_editable_422(make_company, auth_client):
    company, owner, _ = make_company()
    overtime = OvertimeRequest.objects.create(
        company=company,
        worker=_worker(company),
        date=DAY,
        minutes=60,
        status=OvertimeStatus.SUBMITTED,
    )
    resp = auth_client(owner, company).patch(
        f"{OVERTIME_URL}{overtime.id}/",
        {"expected_version": overtime.row_version, "minutes": 90},
        format="json",
    )
    assert resp.status_code == 422, resp.json()
    assert resp.json()["error"]["code"] == "overtime_invalid"


# =============================================================================
# Иҷозатҳо ва изолятсияи tenant
# =============================================================================
def test_hr_manager_cannot_approve_timesheet_403(make_company, make_user, auth_client):
    company, owner, membership = make_company()
    hr = make_user()
    _member(company, hr)
    timesheet = _timesheet(company, membership, _worker(company))
    owner_client = auth_client(owner, company)
    submitted = _transition(
        owner_client, TIMESHEETS_URL, timesheet.id, "submit", timesheet.row_version
    )
    resp = _transition(
        auth_client(hr, company),
        TIMESHEETS_URL,
        timesheet.id,
        "approve",
        submitted.json()["row_version"],
    )
    assert resp.status_code == 403, resp.json()


def test_timesheet_tenant_isolation_404(make_company, make_user, auth_client):
    company_a, owner_a, membership_a = make_company()
    company_b, owner_b, _ = make_company(name="Beta LLC", slug="beta-llc")
    timesheet = _timesheet(company_a, membership_a, _worker(company_a))
    resp = auth_client(owner_b, company_b).get(f"{TIMESHEETS_URL}{timesheet.id}/")
    assert resp.status_code == 404, resp.status_code
    listing = auth_client(owner_b, company_b).get(TIMESHEETS_URL).json()
    assert listing["count"] == 0


def test_foreign_worker_in_payload_400(make_company, auth_client):
    company_a, owner_a, _ = make_company()
    company_b, _, _ = make_company(name="Gamma LLC", slug="gamma-llc")
    foreign_worker = _worker(company_b)
    resp = auth_client(owner_a, company_a).post(
        TIMESHEETS_URL, _payload(foreign_worker), format="json"
    )
    assert resp.status_code == 400, resp.json()


# =============================================================================
# Майдонҳои НОМ дар реестри сатрҳо (P1-1)
# =============================================================================
# Ҷадвали сатрҳои varaqa сутуни «лоиҳа» дорад — бе `project_name` он UUID-и
# хом мемонад. 3 сатр лозим аст: бо 1 сатр N+1 пинҳон мемонад.
def test_timesheet_entry_list_carries_project_name(make_company, auth_client):
    company, owner, membership = make_company()
    project = _project(company)
    timesheet = _timesheet(company, membership, _worker(company))
    _entry(company, timesheet, project)

    row = auth_client(owner, company).get(ENTRIES_URL).json()["results"][0]

    assert row["project_name"] == project.name


def test_timesheet_entry_project_name_does_not_add_queries(make_company, django_assert_num_queries):
    from apps.workforce.serializers_time import TimesheetEntrySerializer
    from apps.workforce.views_time import TimesheetEntryViewSet

    company, _owner, membership = make_company()
    timesheet = _timesheet(company, membership, _worker(company))
    for index in range(3):
        _entry(company, timesheet, _project(company), date=DAY + dt.timedelta(days=index))

    queryset = TimesheetEntryViewSet.queryset.filter(company=company)
    with django_assert_num_queries(1):
        rows = TimesheetEntrySerializer(queryset, many=True).data
    assert len(rows) == 3
    assert all(row["project_name"] for row in rows)
