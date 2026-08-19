"""Қабати service-и 8.6–8.7: корвақт, изофакорӣ, рухсатӣ, ғоибӣ, дастрасӣ.

*** ҲАМГИРОӢ БО 8.5 (ATTENDANCE) ***

Манбаи сатрҳои тавлидшаванда — ``AttendanceRecord``-и 8.5: дақиқаҳои
``worked_minutes``/``overtime_minutes`` он ҷо аз тарафи СЕРВЕР ҳисоб шудаанд
(check-in/out + равзанаи баст), ин ҷо танҳо нусхабардорӣ ба сатри varaqa
мешаванд — ҳисоби дубора хатои дубора меовард. Ошкорсозии ғоибӣ ҳам ба
``WorkShift``-и нақшавии 8.5 такя мекунад.

*** LOCKED — ДАРВОЗАИ ЯГОНА ***

``ensure_timesheet_mutable``: varaqaи ``locked`` аз ҲАР роҳ (сатр, PATCH,
DELETE, гузариш) 422 ``timesheet_already_locked`` мегирад.

*** ХУД-ТАСДИҚ МАНЪ ***

Тасдиқи varaqa танҳо аз тарафи шахси ДИГАР: муаллиф (created_by) худашро
тасдиқ карда наметавонад — 403. Иҷозати ``approve_timesheets`` танҳо
«кӣ метавонад», ин қоида «кӣ наметавонад»-ро месанҷад.

*** РУХСАТӢ ВА ҲОЛАТИ КОРМАНД ***

approve рухсатие, ки ИМРӮЗро дар бар мегирад, worker-ро фавран ба
``on_leave`` мегузаронад. Рухсатии ОЯНДА ҳолатро ҲОЗИР тағйир намедиҳад —
гузариш дар санаи оғоз кори task-и даврии оянда аст (ҚАСДАН дар ин мавҷ
татбиқ нашудааст; ҳуҷҷатӣ: UI то он вақт ба worker_availability такя кунад,
ки рухсатии тасдиқшударо мустақиман мехонад).
"""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from django.db import models, transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err

from . import services_worker
from .models_assignment import AssignmentStatus, WorkerAssignment
from .models_attendance import (
    AttendanceRecord,
    AttendanceSource,
    AttendanceStatus,
    WorkShift,
    WorkShiftStatus,
)
from .models_qualification import WorkforceQualificationRequirement
from .models_time import (
    MAX_DAY_MINUTES,
    LeaveRequest,
    LeaveStatus,
    OvertimeRequest,
    OvertimeStatus,
    Timesheet,
    TimesheetEntry,
    TimesheetEntrySource,
    TimesheetStatus,
)
from .models_worker import WorkerProfile
from .services_qualification import evaluate_worker_qualifications

if TYPE_CHECKING:
    import datetime as dt

#: Slug-ҳои audit.
TIMESHEET_ENTITY = "timesheet"
TIMESHEET_ENTRY_ENTITY = "timesheet_entry"
OVERTIME_ENTITY = "overtime_request"
LEAVE_TYPE_ENTITY = "leave_type"
LEAVE_ENTITY = "leave_request"

#: Матритсаи гузариши varaqa — нуқтаи ЯГОНАи ҳақиқат.
TIMESHEET_TRANSITIONS: dict[str, set[str]] = {
    TimesheetStatus.DRAFT: {TimesheetStatus.SUBMITTED},
    TimesheetStatus.SUBMITTED: {TimesheetStatus.APPROVED, TimesheetStatus.REJECTED},
    TimesheetStatus.REJECTED: {TimesheetStatus.REOPENED},
    TimesheetStatus.REOPENED: {TimesheetStatus.SUBMITTED},
    TimesheetStatus.APPROVED: {TimesheetStatus.LOCKED},
    TimesheetStatus.LOCKED: set(),
}

#: Матритсаи изофакорӣ — cancel то тасдиқ имконпазир аст.
OVERTIME_TRANSITIONS: dict[str, set[str]] = {
    OvertimeStatus.DRAFT: {OvertimeStatus.SUBMITTED, OvertimeStatus.CANCELLED},
    OvertimeStatus.SUBMITTED: {
        OvertimeStatus.APPROVED,
        OvertimeStatus.REJECTED,
        OvertimeStatus.CANCELLED,
    },
    OvertimeStatus.APPROVED: set(),
    OvertimeStatus.REJECTED: set(),
    OvertimeStatus.CANCELLED: set(),
}

#: Матритсаи рухсатӣ — рухсатии ТАСДИҚШУДА бекоршаванда мемонад (нақша тағйир
#: меёбад), вале rejected/cancelled ниҳоӣ ҳастанд.
LEAVE_TRANSITIONS: dict[str, set[str]] = {
    LeaveStatus.DRAFT: {LeaveStatus.SUBMITTED, LeaveStatus.CANCELLED},
    LeaveStatus.SUBMITTED: {LeaveStatus.APPROVED, LeaveStatus.REJECTED, LeaveStatus.CANCELLED},
    LeaveStatus.APPROVED: {LeaveStatus.CANCELLED},
    LeaveStatus.REJECTED: set(),
    LeaveStatus.CANCELLED: set(),
}

#: Ҳолатҳои attendance, ки вақти корӣ надоранд — сатр аз онҳо тавлид намешавад.
_NON_WORK_ATTENDANCE_STATUSES = (
    AttendanceStatus.SCHEDULED,
    AttendanceStatus.ABSENT,
    AttendanceStatus.ON_LEAVE,
    AttendanceStatus.CANCELLED,
)


# =============================================================================
# Timesheet: қоидаҳои атомӣ
# =============================================================================
def ensure_timesheet_mutable(timesheet: Timesheet) -> None:
    """LOCKED тағйирнопазир аст — ҲАР мутатсия 422 (ниг. шарҳи модул)."""
    if timesheet.status == TimesheetStatus.LOCKED:
        raise err.TimesheetAlreadyLocked(details={"timesheet_id": str(timesheet.pk)})


def ensure_period_valid(period_start: dt.date, period_end: dt.date) -> None:
    if period_end < period_start:
        raise err.ValidationError(
            "Анҷоми давра аз оғозаш пештар буда наметавонад.",
            details={"field": "period_end"},
        )


def _lock_worker_for_time(company, worker_id) -> None:
    """Сатри worker-ро қулф мекунад — дарвозаи ЯГОНАи табел ва рухсатӣ.

    Чаро қулфи сатрҳои ҲОЗИРА кифоя нест: ``SELECT ... FOR UPDATE`` сатри ҳанӯз
    НАБУДАРО қулф карда наметавонад. Ҳам ``check_timesheet_overlap`` ва ҳам
    ``check_leave_overlap`` маҳз холӣ буданро месанҷанд — яъне маҳз он ҳолате,
    ки дар он қулф ба ҳеҷ чиз намеафтад. Ду дархости ҳамзамон ҳарду рӯйхати
    холиро медиданд.

    Ҳамон намунаи ``_lock_worker_for_attendance``-и ``services_attendance.py``
    ва ``_lock_worker_for_capacity``-и ``services_assignment.py``: сатри
    ВОЛИДАЙН қулф мешавад, дархостҳо пай дар пай мешаванд ва дуюмаш кори
    якумро МЕБИНАД. Баъд аз ин дарвоза хониши ОДДӢ басанда аст — snapshot-и
    ``READ COMMITTED`` пас аз гирифтани қулф гирифта мешавад.

    ``_locked_worker`` (поён) ҳамон сатрро қулф мекунад, вале ТАНҲО вақте
    рухсатӣ ИМРӮЗро дар бар мегирад — барои рухсатии ОЯНДА дарвоза набуд.
    """
    WorkerProfile.objects.for_company(company).select_for_update().filter(pk=worker_id).first()


def check_timesheet_overlap(
    company,
    worker: WorkerProfile,
    *,
    period_start: dt.date,
    period_end: dt.date,
    exclude_pk=None,
) -> None:
    """Давраҳои ҳамдигарафтодаи ҳамон worker -> 409 ``timesheet_overlap``.

    Дарвоза — сатри ВОЛИДАЙНи ``WorkerProfile`` (ниг. ``_lock_worker_for_time``).
    Қулфи сатрҳои табели ҲОЗИРА кифоя набуд: барои корманди БЕ табел он ба ҳеҷ
    сатр намеафтод ва ду сохтани ҳамзамон ҳарду мегузаштанд. Дар амал онҳоро
    танҳо индекси ягонаи ``uq_wf_timesheet_worker_period_alive`` мегирифт —
    вале ҳамчун ``IntegrityError``-и хом (500), на 409-и домен. Дар дохили
    ``transaction.atomic()`` даъват шавад.
    """
    _lock_worker_for_time(company, worker.pk)
    overlapping = Timesheet.objects.for_company(company).filter(
        worker=worker, period_start__lte=period_end, period_end__gte=period_start
    )
    if exclude_pk is not None:
        overlapping = overlapping.exclude(pk=exclude_pk)
    # Хониши оддӣ басанда аст — ниг. шарҳи ``_lock_worker_for_time``.
    rows = list(overlapping.order_by("pk"))
    if rows:
        raise err.TimesheetOverlap(
            details={
                "worker_id": str(worker.pk),
                "conflicting": [str(row.pk) for row in rows],
            }
        )


def create_timesheet(
    company,
    *,
    membership,
    request: Any = None,
    **data: Any,
) -> Timesheet:
    """Varaqaи нав (draft): давра дуруст + overlap зери қулф."""
    worker = data["worker"]
    if worker.company_id != company.pk:
        raise err.CrossTenantReference(details={"worker_id": str(worker.pk)})
    ensure_period_valid(data["period_start"], data["period_end"])
    with transaction.atomic():
        check_timesheet_overlap(
            company,
            worker,
            period_start=data["period_start"],
            period_end=data["period_end"],
        )
        timesheet = Timesheet.objects.create(
            company=company,
            status=TimesheetStatus.DRAFT,
            created_by=membership.user,
            updated_by=membership.user,
            **data,
        )
    audit.record(
        f"{TIMESHEET_ENTITY}.created",
        company=company,
        actor=membership.user,
        membership=membership,
        entity_type=TIMESHEET_ENTITY,
        entity_id=timesheet.pk,
        entity_label=str(timesheet)[:255],
        new_values={
            "worker": str(worker.pk),
            "period_start": timesheet.period_start.isoformat(),
            "period_end": timesheet.period_end.isoformat(),
        },
        severity="notice",
        request=request,
    )
    return timesheet


def validate_entry_rules(
    timesheet: Timesheet,
    *,
    date: dt.date,
    regular_minutes: int,
    overtime_minutes: int,
    project,
    source: str,
    exclude_pk=None,
) -> None:
    """Қоидаҳои сатр: давра, дубликат, ҷамъи рӯз <= 1440.

    Дар дохили transaction бо varaqaи қулфшуда даъват шавад — ҷамъи рӯз аз
    болои сатрҳои мавҷуда ҳисоб мешавад ва набояд бо навиштани параллел
    мусобиқа кунад (қулфи varaqa ҳамаи сатрҳояшро serialize мекунад).
    """
    ensure_timesheet_mutable(timesheet)
    if not (timesheet.period_start <= date <= timesheet.period_end):
        raise err.ValidationError(
            "Санаи сатр берун аз давраи varaqa аст.",
            details={
                "field": "date",
                "period_start": timesheet.period_start.isoformat(),
                "period_end": timesheet.period_end.isoformat(),
            },
        )
    siblings = TimesheetEntry.objects.for_company(timesheet.company).filter(timesheet=timesheet)
    if exclude_pk is not None:
        siblings = siblings.exclude(pk=exclude_pk)
    duplicate = siblings.filter(date=date, project=project, source=source).first()
    if duplicate is not None:
        raise err.TimesheetOverlap(
            "Сатри ҳамон рӯз, лоиҳа ва манбаъ аллакай ҳаст.",
            details={"reason": "duplicate_entry", "entry_id": str(duplicate.pk)},
        )
    day_totals = siblings.filter(date=date).aggregate(
        regular=models.Sum("regular_minutes"), overtime=models.Sum("overtime_minutes")
    )
    day_sum = (
        (day_totals["regular"] or 0)
        + (day_totals["overtime"] or 0)
        + regular_minutes
        + overtime_minutes
    )
    if day_sum > MAX_DAY_MINUTES:
        raise err.BusinessRuleViolation(
            "Ҷамъи дақиқаҳои як рӯз аз 1440 гузашт.",
            details={
                "reason": "day_minutes_exceeded",
                "date": date.isoformat(),
                "total": day_sum,
                "limit": MAX_DAY_MINUTES,
            },
        )


def recompute_timesheet_totals(timesheet: Timesheet) -> Timesheet:
    """Ҷамъҳои серверӣ аз сатрҳо; version bump — клиент тағйирро мебинад."""
    totals = (
        TimesheetEntry.objects.for_company(timesheet.company)
        .filter(timesheet=timesheet)
        .aggregate(regular=models.Sum("regular_minutes"), overtime=models.Sum("overtime_minutes"))
    )
    timesheet.regular_minutes = totals["regular"] or 0
    timesheet.overtime_minutes = totals["overtime"] or 0
    timesheet.bump_version()
    timesheet.save(
        update_fields=["regular_minutes", "overtime_minutes", "row_version", "updated_at"]
    )
    return timesheet


def generate_from_attendance(
    timesheet: Timesheet,
    *,
    membership,
    request: Any = None,
) -> dict[str, Any]:
    """Аз AttendanceRecord-ҳои давра сатрҳо месозад — ИДЕМПОТЕНТӢ.

    Калиди идемпотентӣ: (varaqa, сана, лоиҳа, source=attendance) — даъвати
    такрорӣ дубл намесозад, танҳо сатрҳои нав илова мекунад. Дақиқаҳо аз
    ``worked_minutes``/``overtime_minutes``-и 8.5 нусха мешаванд (он ҷо
    серверӣ ҳисоб шудаанд); сабти бе вақти корӣ гузаронда мешавад (рӯйхаташ
    дар audit). Якчанд сабти ҳамон рӯз+лоиҳа (ду баст) ба ЯК сатр ҷамъ
    мешаванд — қоидаи дубликати validate_entry_rules сатри дуюмро намебандад.
    ``timesheet`` бояд зери қулф бошад (view).
    """
    ensure_timesheet_mutable(timesheet)
    records = (
        AttendanceRecord.objects.for_company(timesheet.company)
        .filter(
            worker_id=timesheet.worker_id,
            date__gte=timesheet.period_start,
            date__lte=timesheet.period_end,
        )
        .exclude(status__in=_NON_WORK_ATTENDANCE_STATUSES)
        .select_related("project")
        .order_by("date", "pk")
    )
    existing = {
        (entry.date, entry.project_id)
        for entry in TimesheetEntry.objects.for_company(timesheet.company).filter(
            timesheet=timesheet, source=TimesheetEntrySource.ATTENDANCE
        )
    }
    # Ҷамъи рӯз+лоиҳа: ду басти ҳамон рӯз як сатр мешаванд (ниг. docstring).
    grouped: dict[tuple, list] = {}
    skipped: list[str] = []
    for record in records:
        regular = max(0, record.worked_minutes or 0)
        overtime = max(0, record.overtime_minutes or 0)
        if regular <= 0 and overtime <= 0:
            skipped.append(str(record.pk))
            continue
        grouped.setdefault((record.date, record.project_id), []).append(record)
    created_ids: list[str] = []
    for (entry_date, project_id), day_records in grouped.items():
        if (entry_date, project_id) in existing:
            continue  # идемпотентӣ — сатри мавҷуда такрор намешавад
        regular = sum(max(0, row.worked_minutes or 0) for row in day_records)
        overtime = sum(max(0, row.overtime_minutes or 0) for row in day_records)
        validate_entry_rules(
            timesheet,
            date=entry_date,
            regular_minutes=regular,
            overtime_minutes=overtime,
            project=day_records[0].project,
            source=TimesheetEntrySource.ATTENDANCE,
        )
        entry = TimesheetEntry.objects.create(
            company=timesheet.company,
            timesheet=timesheet,
            date=entry_date,
            project=day_records[0].project,
            regular_minutes=regular,
            overtime_minutes=overtime,
            source=TimesheetEntrySource.ATTENDANCE,
            created_by=membership.user,
            updated_by=membership.user,
        )
        existing.add((entry_date, project_id))
        created_ids.append(str(entry.pk))
    recompute_timesheet_totals(timesheet)
    audit.record(
        f"{TIMESHEET_ENTITY}.generated_from_attendance",
        company=timesheet.company,
        actor=membership.user,
        membership=membership,
        entity_type=TIMESHEET_ENTITY,
        entity_id=timesheet.pk,
        entity_label=str(timesheet)[:255],
        new_values={"created_entries": created_ids, "skipped_records": skipped},
        severity="notice",
        request=request,
    )
    return {"created": len(created_ids), "skipped": len(skipped)}


def timesheet_transition(
    timesheet: Timesheet,
    new_status: str,
    *,
    membership,
    reason: str = "",
    request: Any = None,
) -> Timesheet:
    """Гузариши ягона: locked-дарвоза + матритса + худ-тасдиқ манъ.

    ``timesheet`` бояд зери қулф бошад (``locked_instance`` дар view).
    """
    old_status = timesheet.status
    ensure_timesheet_mutable(timesheet)
    allowed = TIMESHEET_TRANSITIONS.get(old_status, set())
    if new_status not in allowed:
        raise err.InvalidStatusTransition(
            details={
                "entity": TIMESHEET_ENTITY,
                "from": old_status,
                "to": new_status,
                "allowed": sorted(allowed),
            }
        )
    update_fields = ["status", "updated_by", "row_version", "updated_at"]
    if new_status == TimesheetStatus.APPROVED:
        # Худ-тасдиқ манъ: муаллиф != тасдиқкунанда (ниг. шарҳи модул).
        if timesheet.created_by_id == membership.user.pk:
            raise err.PermissionDenied(
                "Муаллифи varaqa худашро тасдиқ карда наметавонад.",
                details={"reason": "self_approval", "timesheet_id": str(timesheet.pk)},
            )
        timesheet.approved_by = membership.user
        update_fields.append("approved_by")
    timesheet.status = new_status
    timesheet.updated_by = membership.user
    timesheet.bump_version()
    timesheet.save(update_fields=update_fields)
    # Realtime + огоҳинома — пас аз commit (ниг. notifications.py). Пешниҳод
    # ду рӯйдод дорад: пахши submitted + огоҳиномаи approval_required ба
    # тасдиқкунандагон (муаллиф-иҷрокунанда аз рӯйхат худкор мебарояд).
    from . import events as wf_events
    from . import notifications as wf_notifications

    if new_status == TimesheetStatus.SUBMITTED:
        wf_notifications.emit_timesheet(
            timesheet, wf_events.TIMESHEET_SUBMITTED, actor=membership.user
        )
        wf_notifications.emit_timesheet(
            timesheet, wf_events.TIMESHEET_APPROVAL_REQUIRED, actor=membership.user
        )
    elif new_status == TimesheetStatus.REJECTED:
        wf_notifications.emit_timesheet(
            timesheet, wf_events.TIMESHEET_REJECTED, actor=membership.user
        )
    audit.record(
        f"{TIMESHEET_ENTITY}.{new_status}",
        company=timesheet.company,
        actor=membership.user,
        membership=membership,
        entity_type=TIMESHEET_ENTITY,
        entity_id=timesheet.pk,
        entity_label=str(timesheet)[:255],
        old_values={"status": old_status},
        new_values={"status": new_status},
        reason=reason,
        severity="notice",
        request=request,
    )
    return timesheet


# =============================================================================
# Изофакорӣ
# =============================================================================
def overtime_transition(
    overtime: OvertimeRequest,
    new_status: str,
    *,
    membership,
    reason: str = "",
    request: Any = None,
) -> OvertimeRequest:
    """Гузариши дархости изофакорӣ — хатои матритса 422 ``overtime_invalid``."""
    old_status = overtime.status
    allowed = OVERTIME_TRANSITIONS.get(old_status, set())
    if new_status not in allowed:
        raise err.OvertimeInvalid(
            details={
                "entity": OVERTIME_ENTITY,
                "from": old_status,
                "to": new_status,
                "allowed": sorted(allowed),
            }
        )
    update_fields = ["status", "updated_by", "row_version", "updated_at"]
    if new_status == OvertimeStatus.APPROVED:
        overtime.approver = membership.user
        update_fields.append("approver")
    overtime.status = new_status
    overtime.updated_by = membership.user
    overtime.bump_version()
    overtime.save(update_fields=update_fields)
    if new_status == OvertimeStatus.SUBMITTED:
        from . import events as wf_events
        from . import notifications as wf_notifications

        wf_notifications.emit_overtime(
            overtime, wf_events.OVERTIME_APPROVAL_REQUIRED, actor=membership.user
        )
    audit.record(
        f"{OVERTIME_ENTITY}.{new_status}",
        company=overtime.company,
        actor=membership.user,
        membership=membership,
        entity_type=OVERTIME_ENTITY,
        entity_id=overtime.pk,
        entity_label=str(overtime)[:255],
        old_values={"status": old_status},
        new_values={"status": new_status},
        reason=reason,
        severity="notice",
        request=request,
    )
    return overtime


def ensure_overtime_editable(overtime: OvertimeRequest) -> None:
    """Танҳо draft таҳриршаванда аст — боқӣ 422 ``overtime_invalid``."""
    if overtime.status != OvertimeStatus.DRAFT:
        raise err.OvertimeInvalid(
            "Танҳо дархости draft таҳрир мешавад.",
            details={"reason": "not_editable", "status": overtime.status},
        )


# =============================================================================
# Рухсатӣ
# =============================================================================
def ensure_leave_editable(leave: LeaveRequest) -> None:
    """Танҳо draft таҳриршаванда аст — боқӣ 422 ``leave_transition_invalid``."""
    if leave.status != LeaveStatus.DRAFT:
        raise err.LeaveTransitionInvalid(
            "Танҳо дархости draft таҳрир мешавад.",
            details={"reason": "not_editable", "status": leave.status},
        )


def _leave_transition_guard(leave: LeaveRequest, new_status: str) -> None:
    allowed = LEAVE_TRANSITIONS.get(leave.status, set())
    if new_status not in allowed:
        raise err.LeaveTransitionInvalid(
            details={
                "entity": LEAVE_ENTITY,
                "from": leave.status,
                "to": new_status,
                "allowed": sorted(allowed),
            }
        )


def check_leave_overlap(leave: LeaveRequest) -> None:
    """Рухсатии ТАСДИҚШУДАи ҳамдигарафтода -> 409 ``leave_overlap``.

    Дарвоза — сатри ВОЛИДАЙНи ``WorkerProfile``. БЕ он ду тасдиқи ҳамзамони
    рухсатии ОЯНДА ҳарду мегузаштанд ва корманд ДУ рухсатии тасдиқшудаи
    ҳамдигарафтода мегирифт: ин ҷо ҳатто индекси ягона нест, ки бигирад.
    Дар transaction даъват шавад.
    """
    _lock_worker_for_time(leave.company, leave.worker_id)
    overlapping = (
        LeaveRequest.objects.for_company(leave.company)
        .filter(
            worker_id=leave.worker_id,
            status=LeaveStatus.APPROVED,
            start_date__lte=leave.end_date,
            end_date__gte=leave.start_date,
        )
        .exclude(pk=leave.pk)
    )
    # Хониши оддӣ басанда аст — ниг. шарҳи ``_lock_worker_for_time``.
    rows = list(overlapping.order_by("pk"))
    if rows:
        raise err.LeaveOverlap(
            details={
                "worker_id": str(leave.worker_id),
                "conflicting": [str(row.pk) for row in rows],
            }
        )


def _locked_worker(leave: LeaveRequest) -> WorkerProfile:
    """Worker-и рухсатӣ зери қулф — гузариши ҳолат бе мусобиқа."""
    return (
        WorkerProfile.objects.for_company(leave.company).select_for_update().get(pk=leave.worker_id)
    )


def _mark_attendance_on_leave(leave: LeaveRequest, *, membership) -> list[str]:
    """AttendanceRecord-ҳои давраи рухсатӣ -> status=on_leave.

    Қасдан БЕ AttendanceCorrection: ин на ислоҳи далел, балки оқибати
    расмии тасдиқи рухсатист — audit-и leave худи рӯйхати сатрҳои
    тағйирёфтаро сабт мекунад. Сатрҳо бо тартиби pk қулф мешаванд.
    """
    rows = list(
        AttendanceRecord.objects.for_company(leave.company)
        .filter(
            worker_id=leave.worker_id,
            date__gte=leave.start_date,
            date__lte=leave.end_date,
        )
        .exclude(status=AttendanceStatus.ON_LEAVE)
        .order_by("pk")
        .select_for_update()
    )
    changed: list[str] = []
    for row in rows:
        row.status = AttendanceStatus.ON_LEAVE
        row.updated_by = membership.user
        row.bump_version()
        row.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
        changed.append(str(row.pk))
    return changed


def create_leave_request(
    company,
    *,
    membership,
    request: Any = None,
    **data: Any,
) -> LeaveRequest:
    """Дархости нав (draft) — санаҳо дуруст, FK-ҳо ҳамон tenant."""
    worker = data["worker"]
    leave_type = data["leave_type"]
    if worker.company_id != company.pk or leave_type.company_id != company.pk:
        raise err.CrossTenantReference(
            details={"worker_id": str(worker.pk), "leave_type_id": str(leave_type.pk)}
        )
    if data["end_date"] < data["start_date"]:
        raise err.ValidationError(
            "Анҷоми рухсатӣ аз оғозаш пештар буда наметавонад.",
            details={"field": "end_date"},
        )
    leave = LeaveRequest.objects.create(
        company=company,
        status=LeaveStatus.DRAFT,
        created_by=membership.user,
        updated_by=membership.user,
        **data,
    )
    audit.record(
        f"{LEAVE_ENTITY}.created",
        company=company,
        actor=membership.user,
        membership=membership,
        entity_type=LEAVE_ENTITY,
        entity_id=leave.pk,
        entity_label=str(leave)[:255],
        new_values={
            "worker": str(worker.pk),
            "leave_type": leave_type.code,
            "start_date": leave.start_date.isoformat(),
            "end_date": leave.end_date.isoformat(),
        },
        severity="notice",
        request=request,
    )
    return leave


def approve_leave(
    leave: LeaveRequest,
    *,
    membership,
    request: Any = None,
) -> LeaveRequest:
    """Тасдиқ: overlap зери қулф + таъсир ба worker/attendance.

    Рухсатие, ки ИМРӮЗро дар бар мегирад, worker-ро фавран ба ``on_leave``
    мегузаронад; рухсатии оянда — не (ниг. шарҳи модул). ``leave`` бояд зери
    қулф бошад (view).
    """
    _leave_transition_guard(leave, LeaveStatus.APPROVED)
    check_leave_overlap(leave)
    old_status = leave.status
    leave.status = LeaveStatus.APPROVED
    leave.approved_by = membership.user
    leave.updated_by = membership.user
    leave.bump_version()
    leave.save(update_fields=["status", "approved_by", "updated_by", "row_version", "updated_at"])

    today = timezone.localdate()
    worker_changed = False
    if leave.start_date <= today <= leave.end_date:
        worker = _locked_worker(leave)
        if worker.status == WorkerProfile.Status.ACTIVE:
            services_worker.transition(
                worker,
                WorkerProfile.Status.ON_LEAVE,
                membership=membership,
                reason=f"leave_request:{leave.pk}",
                request=request,
            )
            worker_changed = True
    attendance_changed = _mark_attendance_on_leave(leave, membership=membership)

    from . import events as wf_events
    from . import notifications as wf_notifications

    wf_notifications.emit_leave(leave, wf_events.LEAVE_APPROVED, actor=membership.user)

    audit.record(
        f"{LEAVE_ENTITY}.approved",
        company=leave.company,
        actor=membership.user,
        membership=membership,
        entity_type=LEAVE_ENTITY,
        entity_id=leave.pk,
        entity_label=str(leave)[:255],
        old_values={"status": old_status},
        new_values={
            "status": leave.status,
            "worker_on_leave": worker_changed,
            "attendance_marked": attendance_changed,
        },
        severity="notice",
        request=request,
    )
    return leave


def cancel_leave(
    leave: LeaveRequest,
    *,
    membership,
    reason: str = "",
    request: Any = None,
) -> LeaveRequest:
    """Бекоркунӣ; рухсатии ТАСДИҚШУДА worker-ро бармегардонад.

    Worker ба ``active`` танҳо вақте бармегардад, ки рухсатии дигари
    тасдиқшудаи имрӯзро фарогиранда намонда бошад.
    """
    _leave_transition_guard(leave, LeaveStatus.CANCELLED)
    was_approved = leave.status == LeaveStatus.APPROVED
    old_status = leave.status
    leave.status = LeaveStatus.CANCELLED
    leave.updated_by = membership.user
    leave.bump_version()
    leave.save(update_fields=["status", "updated_by", "row_version", "updated_at"])

    worker_restored = False
    if was_approved:
        today = timezone.localdate()
        worker = _locked_worker(leave)
        if worker.status == WorkerProfile.Status.ON_LEAVE:
            still_on_leave = (
                LeaveRequest.objects.for_company(leave.company)
                .filter(
                    worker_id=leave.worker_id,
                    status=LeaveStatus.APPROVED,
                    start_date__lte=today,
                    end_date__gte=today,
                )
                .exclude(pk=leave.pk)
                .exists()
            )
            if not still_on_leave:
                services_worker.transition(
                    worker,
                    WorkerProfile.Status.ACTIVE,
                    membership=membership,
                    reason=f"leave_cancelled:{leave.pk}",
                    request=request,
                )
                worker_restored = True

    audit.record(
        f"{LEAVE_ENTITY}.cancelled",
        company=leave.company,
        actor=membership.user,
        membership=membership,
        entity_type=LEAVE_ENTITY,
        entity_id=leave.pk,
        entity_label=str(leave)[:255],
        old_values={"status": old_status},
        new_values={"status": leave.status, "worker_restored": worker_restored},
        reason=reason,
        severity="notice",
        request=request,
    )
    return leave


def leave_transition(
    leave: LeaveRequest,
    new_status: str,
    *,
    membership,
    reason: str = "",
    request: Any = None,
) -> LeaveRequest:
    """Гузаришҳои оддӣ (submit/reject) — approve/cancel функсияҳои худро доранд."""
    _leave_transition_guard(leave, new_status)
    old_status = leave.status
    leave.status = new_status
    leave.updated_by = membership.user
    leave.bump_version()
    leave.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
    from . import events as wf_events
    from . import notifications as wf_notifications

    if new_status == LeaveStatus.SUBMITTED:
        wf_notifications.emit_leave(leave, wf_events.LEAVE_SUBMITTED, actor=membership.user)
    elif new_status == LeaveStatus.REJECTED:
        wf_notifications.emit_leave(leave, wf_events.LEAVE_REJECTED, actor=membership.user)
    audit.record(
        f"{LEAVE_ENTITY}.{new_status}",
        company=leave.company,
        actor=membership.user,
        membership=membership,
        entity_type=LEAVE_ENTITY,
        entity_id=leave.pk,
        entity_label=str(leave)[:255],
        old_values={"status": old_status},
        new_values={"status": new_status},
        reason=reason,
        severity="notice",
        request=request,
    )
    return leave


def _approved_leave_exists(company, worker_id, on_date: dt.date) -> bool:
    return (
        LeaveRequest.objects.for_company(company)
        .filter(
            worker_id=worker_id,
            status=LeaveStatus.APPROVED,
            start_date__lte=on_date,
            end_date__gte=on_date,
        )
        .exists()
    )


# =============================================================================
# Ошкорсозии ғоибӣ (absence detection)
# =============================================================================
def detect_absences(company, on_date: dt.date, *, actor=None) -> list[AttendanceRecord]:
    """Басти scheduled + на attendance + на рухсатии тасдиқшуда -> flag.

    ТАНҲО flag: AttendanceRecord бо ``status=absent, source=system`` сохта
    мешавад — ҳеҷ ҷазо, supervisor баъдан бо correction-и 8.5 статусро ба
    excused (ё ҳолати дурусти дигар) иваз мекунад. «Attendance ҳаст» = ҲАР
    сабти зиндаи ҳамон рӯз (сабтҳо танҳо аз check-in/system пайдо мешаванд,
    пас мавҷудият худи далел аст) — ҳамин идемпотентиро ҳам медиҳад: flag-и
    пешина flag-и навро мебандад. Гранулярӣ: як flag ба ҳар worker-рӯз, на
    ба ҳар баст.
    """
    shift_rows = (
        WorkShift.objects.for_company(company)
        .filter(
            date=on_date,
            worker__isnull=False,
            status__in=[WorkShiftStatus.SCHEDULED, WorkShiftStatus.IN_PROGRESS],
        )
        .select_related("worker", "project")
        .order_by("pk")
    )
    shifts_by_worker: dict[Any, WorkShift] = {}
    for shift in shift_rows:
        shifts_by_worker.setdefault(shift.worker_id, shift)
    if not shifts_by_worker:
        return []
    # Ҳар сабти мавҷудаи рӯз флагро мебандад: ё ҳозирӣ/узр аст, ё flag-и пешина.
    covered_ids = set(
        AttendanceRecord.objects.for_company(company)
        .filter(date=on_date, worker_id__in=shifts_by_worker.keys())
        .values_list("worker_id", flat=True)
    )
    created: list[AttendanceRecord] = []
    for worker_id in sorted(shifts_by_worker.keys(), key=str):
        if worker_id in covered_ids:
            continue
        if _approved_leave_exists(company, worker_id, on_date):
            continue
        shift = shifts_by_worker[worker_id]
        record = AttendanceRecord.objects.create(
            company=company,
            worker_id=worker_id,
            project_id=shift.project_id,
            shift=shift,
            date=on_date,
            status=AttendanceStatus.ABSENT,
            source=AttendanceSource.SYSTEM,
            created_by=actor,
            updated_by=actor,
        )
        created.append(record)
        audit.record(
            "attendance_record.potential_absence",
            company=company,
            actor=actor,
            entity_type="attendance_record",
            entity_id=record.pk,
            entity_label=str(record)[:255],
            new_values={
                "worker": str(worker_id),
                "shift": str(shift.pk),
                "date": on_date.isoformat(),
            },
            severity="notice",
        )
    return created


# =============================================================================
# Дастрасии корманд (availability)
# =============================================================================
AVAILABILITY_AVAILABLE = "available"
AVAILABILITY_ASSIGNED = "assigned"
AVAILABILITY_ON_LEAVE = "on_leave"
AVAILABILITY_UNAVAILABLE = "unavailable"
AVAILABILITY_CERT_BLOCK = "certification_block"
AVAILABILITY_SUSPENDED = "suspended"

#: Ҳолатҳои worker, ки дастрасиро пурра мебанданд.
_UNAVAILABLE_WORKER_STATUSES = {
    WorkerProfile.Status.DRAFT,
    WorkerProfile.Status.INACTIVE,
    WorkerProfile.Status.TERMINATED,
    WorkerProfile.Status.ARCHIVED,
}


def _certification_block(worker: WorkerProfile) -> list[dict]:
    """Норасоии сертификатҳои REQUIRED-и касби асосӣ (муҳлатгузашта/нест).

    «Required» = талаботи scope=TRADE барои ``primary_trade``-и worker бо
    ``required_certification_type``. Малака/касб дастрасиро намебанданд —
    онҳо ҳангоми таъинот месанҷанд (8.4); ин ҷо танҳо сертификат, чунки
    сертификати мӯҳлатгузашта кор дар объектро ғайриқонунӣ мекунад.
    """
    if worker.primary_trade_id is None:
        return []
    requirements = list(
        WorkforceQualificationRequirement.objects.for_company(worker.company)
        .filter(
            scope=WorkforceQualificationRequirement.Scope.TRADE,
            trade_id=worker.primary_trade_id,
            required_certification_type__isnull=False,
        )
        .select_related("required_trade", "required_certification_type", "required_skill")
        .order_by("pk")
    )
    if not requirements:
        return []
    result = evaluate_worker_qualifications(worker, requirements)
    return [row for row in result["missing"] if row.get("kind") == "certification"]


def worker_availability(worker: WorkerProfile, on_date: dt.date) -> dict[str, Any]:
    """Ҳисоби серверии дастрасӣ барои сана — шаш ҳолати имконпазир.

    Афзалият: suspended > unavailable > on_leave > certification_block >
    assigned > available. On_leave ҳам аз ҳолати worker ва ҳам аз рухсатии
    ТАСДИҚШУДАи фарогиранда меояд — рухсатии оянда ҳолати worker-ро ҳоло
    тағйир намедиҳад (ниг. шарҳи модул), вале дастрасӣ инро мебинад.
    """
    payload: dict[str, Any] = {
        "worker_id": str(worker.pk),
        "worker_number": worker.worker_number,
        "date": on_date.isoformat(),
        "details": {},
    }
    if worker.status == WorkerProfile.Status.SUSPENDED:
        payload["status"] = AVAILABILITY_SUSPENDED
        return payload
    if worker.status in _UNAVAILABLE_WORKER_STATUSES:
        payload["status"] = AVAILABILITY_UNAVAILABLE
        payload["details"] = {"worker_status": worker.status}
        return payload
    if worker.status == WorkerProfile.Status.ON_LEAVE or _approved_leave_exists(
        worker.company, worker.pk, on_date
    ):
        payload["status"] = AVAILABILITY_ON_LEAVE
        return payload
    missing = _certification_block(worker)
    if missing:
        payload["status"] = AVAILABILITY_CERT_BLOCK
        payload["details"] = {"missing": missing}
        return payload
    assignments = list(
        WorkerAssignment.objects.for_company(worker.company)
        .filter(worker=worker, status=AssignmentStatus.ACTIVE, start_date__lte=on_date)
        .filter(models.Q(end_date__isnull=True) | models.Q(end_date__gte=on_date))
        .order_by("pk")
        .values_list("pk", flat=True)
    )
    if assignments:
        payload["status"] = AVAILABILITY_ASSIGNED
        payload["details"] = {"assignments": [str(pk) for pk in assignments]}
        return payload
    payload["status"] = AVAILABILITY_AVAILABLE
    return payload
