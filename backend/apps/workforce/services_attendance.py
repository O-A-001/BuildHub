"""Қабати service-и 8.5: бастҳо, check-in/out, ислоҳ, ҳузур, муқоиса.

*** ҲАМАИ ҲИСОБҲОИ ВАҚТ АЗ ``moment``-ПАРАМЕТР ***

Дарси Phase 5: ``timezone.now()`` танҳо ЯК маротиба дар аввали амал гирифта
мешавад (ё аз даъваткунанда меояд) ва тамоми ҳисобҳо аз ҳамон нуқта мераванд.
Тестҳо лаҳзаи дилхоҳ — аз ҷумла марзи нимашабро — бе monkeypatch симулятсия
мекунанд.

*** МАРЗИ НИМАШАБ ***

Басти ``crosses_midnight`` санаи ОҒОЗро асос мегирад: ``AttendanceRecord.date``
= ``shift.date``. Check-out-и рӯзи дигар табиатан қабул мешавад, зеро сабти
кушода (check_in ҳаст, check_out нест) новобаста аз санаи ҷорӣ ёфта мешавад —
на аз рӯи ``localdate(moment)``.

*** ҚАРОРИ ҲУҶҶАТИШУДА: ТАЪИНОТИ ФАЪОЛ ҲАТМИСТ ***

``check_in`` таъиноти фаъоли worker дар ҳамон лоиҳаро ТАЛАБ мекунад (422
``assignment_invalid``, reason=``no_active_assignment``), на танҳо огоҳӣ:
Phase 8.4 таъинотро манбаи ҳақиқати «кӣ дар кадом объект кор мекунад» кард
ва ҳозирии бе таъинот ҳамон ҳақиқатро мешикаст. Роҳи ҳал барои истиснои
воқеӣ — аввал таъинот, баъд check-in.
"""

from __future__ import annotations

import datetime as dt
from typing import Any

from django.db import IntegrityError, models, transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.permissions.services import authz

from .models_assignment import AssignmentStatus, WorkerAssignment
from .models_attendance import (
    AttendanceCorrection,
    AttendanceRecord,
    AttendanceSource,
    AttendanceStatus,
    ShiftTemplate,
    WorkShift,
    WorkShiftStatus,
)
from .models_org import WorkTeamMember
from .models_worker import WorkerProfile

#: Slug-ҳои audit.
SHIFT_TEMPLATE_ENTITY = "shift_template"
WORK_SHIFT_ENTITY = "work_shift"
ATTENDANCE_ENTITY = "attendance_record"

#: Майдонҳое, ки correction иваз карда метавонад — рӯйхати пӯшида.
CORRECTABLE_FIELDS = {
    "check_in",
    "check_out",
    "status",
    "source",
    "worked_minutes",
    "break_minutes",
    "late_minutes",
    "early_leave_minutes",
    "overtime_minutes",
}
_DATETIME_FIELDS = {"check_in", "check_out"}
_MINUTE_FIELDS = {
    "worked_minutes",
    "break_minutes",
    "late_minutes",
    "early_leave_minutes",
    "overtime_minutes",
}


def _minutes_between(start: dt.datetime, end: dt.datetime) -> int:
    return int((end - start).total_seconds() // 60)


# =============================================================================
# Равзанаи нақшавии баст
# =============================================================================
def planned_window(template: ShiftTemplate, day: dt.date) -> tuple[dt.datetime, dt.datetime]:
    """(planned_start, planned_end) барои template+date — ЯГОНА ҷои ин ҳисоб.

    ``crosses_midnight`` -> end рӯзи дигар. Datetime-ҳо aware дар минтақаи
    ҷории лоиҳа (Asia/Dushanbe) месозем, то муқоиса бо ``timezone.now()``
    ҳамеша дуруст бошад.
    """
    start = timezone.make_aware(dt.datetime.combine(day, template.start_time))
    end_day = day + dt.timedelta(days=1) if template.crosses_midnight else day
    end = timezone.make_aware(dt.datetime.combine(end_day, template.end_time))
    return start, end


def _ensure_shift_slot_free(company, *, worker, day, template, exclude_pk=None) -> None:
    """Дубликати (worker, date, template) -> 409. Дар дохили atomic даъват шавад."""
    if worker is None:
        return
    rows = (
        WorkShift.objects.for_company(company)
        .filter(worker=worker, date=day, template=template)
        .order_by("pk")
    )
    if exclude_pk is not None:
        rows = rows.exclude(pk=exclude_pk)
    # Қулфи детерминистӣ (сорт pk): ду нақшаи ҳамзамон якдигарро мебинанд.
    if list(rows.select_for_update()):
        raise err.ShiftOverlap(
            details={
                "worker_id": str(worker.pk),
                "date": day.isoformat(),
                "template_id": str(template.pk),
            }
        )


def schedule_shift(
    company,
    *,
    membership,
    request: Any = None,
    **data: Any,
) -> WorkShift:
    """Басти нав: маҳз яке аз worker/team; planned_* аз template+date."""
    worker = data.get("worker")
    team = data.get("team")
    if (worker is None) == (team is None):
        raise err.ValidationError(
            "Маҳз яке аз worker ё team лозим аст.",
            details={"fields": ["worker", "team"]},
        )
    project = data["project"]
    template = data["template"]
    day = data["date"]
    owner = worker if worker is not None else team
    assert owner is not None  # XOR дар боло санҷида шуд
    if owner.company_id != company.pk or project.company_id != company.pk:
        raise err.CrossTenantReference(details={"project_id": str(project.pk)})
    if template.company_id != company.pk:
        raise err.CrossTenantReference(details={"template_id": str(template.pk)})

    start, end = planned_window(template, day)
    with transaction.atomic():
        _ensure_shift_slot_free(company, worker=worker, day=day, template=template)
        try:
            shift = WorkShift.objects.create(
                company=company,
                worker=worker,
                team=team,
                project=project,
                template=template,
                date=day,
                planned_start=start,
                planned_end=end,
                status=WorkShiftStatus.SCHEDULED,
                created_by=membership.user,
                updated_by=membership.user,
            )
        except IntegrityError:
            # Race-и ду нақшаи ҳамзамон, ки ҳарду «холӣ»-ро диданд — constraint
            # -и база охирин дарвоза аст ва мо онро ба 409-и фаҳмо табдил медиҳем.
            raise err.ShiftOverlap(
                details={"worker_id": str(worker.pk) if worker else None, "date": day.isoformat()}
            ) from None
    audit.record(
        f"{WORK_SHIFT_ENTITY}.scheduled",
        company=company,
        actor=membership.user,
        membership=membership,
        entity_type=WORK_SHIFT_ENTITY,
        entity_id=shift.pk,
        entity_label=str(shift)[:255],
        new_values={
            "worker": str(worker.pk) if worker else None,
            "team": str(team.pk) if team else None,
            "project": str(project.pk),
            "template": str(template.pk),
            "date": day.isoformat(),
        },
        severity="notice",
        request=request,
    )
    return shift


def revalidate_shift_update(shift: WorkShift) -> None:
    """Пас аз PATCH: XOR worker/team, дубликат ва planned_*-и нав (сатр зери қулф).

    Тағйири template/date равзанаи нақшавиро аз нав ҳисоб мекунад — сабти
    кӯҳна намемонад.
    """
    if (shift.worker_id is None) == (shift.team_id is None):
        raise err.ValidationError(
            "Маҳз яке аз worker ё team лозим аст.",
            details={"fields": ["worker", "team"]},
        )
    _ensure_shift_slot_free(
        shift.company,
        worker=shift.worker,
        day=shift.date,
        template=shift.template,
        exclude_pk=shift.pk,
    )
    shift.planned_start, shift.planned_end = planned_window(shift.template, shift.date)
    shift.save(update_fields=["planned_start", "planned_end", "updated_at"])


def _skipped_row(worker, *, reason: str, day: dt.date | None = None) -> dict[str, str]:
    """Сатри «гузаронидашуд» бо НОМи корманд, на танҳо UUID.

    UUID нигоҳ дошта мешавад (клиент метавонад ба корманд гузарад), вале рӯйхат
    ба ЧАШМИ корбар нишон дода мешавад — бе ном он рӯйхати UUID-и хонданашаванда
    буд. Ин ҳеҷ дархости иловагӣ намеорад: даъваткунанда аллакай
    ``select_related("worker")`` дорад.
    """
    row = {
        "worker": str(worker.pk),
        "worker_display": worker.display_name,
        "worker_number": worker.worker_number,
        "reason": reason,
    }
    if day is not None:
        row["date"] = day.isoformat()
    return row


def bulk_schedule_team(
    company,
    *,
    membership,
    team,
    project,
    template,
    dates: list[dt.date],
    request: Any = None,
) -> dict[str, Any]:
    """Барои ҳар узви фаъоли даста ва ҳар сана басти ИНФИРОДӢ месозад.

    Идемпотентӣ: слоти банд (worker, date, template) хомӯшона гузаронда
    мешавад — bulk амали даставӣ аст ва набояд аз як такрор биафтад; рӯйхати
    гузаронидашуда дар натиҷа ва audit сабт мешавад. Узви worker-аш
    ғайрифаъол низ гузаронда мешавад (ҳамон қоидаи 8.4).

    *** ЧАРО ДОИРА МАҲЗ ИН ҶО САНҶИДА МЕШАВАД ***

    Функсия ``membership``-ро аллакай мегирифт (барои ``created_by`` ва
    audit), вале барои ДОИРА истифода намебурд. Дар аудит чунин чен шуд::

        GET  /workforce/teams/<дастаи лоиҳаи бегона>/ -> 404
        POST /workforce/shifts/bulk-schedule/ {"team": <ҳамон>, …} -> 200 (2 баст)

    Сериализатор ҳоло ҳам ``team``, ҳам ``project``-ро ба доира маҳдуд
    мекунад, вале ин ҷо санҷиши ДУЮМ мемонад: сервис аз ``management
    command``, Celery ва ҳар view-и нав низ даъват шуда метавонад, ва он
    даъватгарҳо сериализатор надоранд. 404, на 403 — ҳамон қарордоди
    ``workforce.scope.require_project_in_scope``.
    """
    if not authz.project_in_scope(membership, project.pk):
        raise err.NotFound("Лоиҳа ёфт нашуд.", details={"project_id": str(project.pk)})
    if team.project_id is not None and not authz.project_in_scope(membership, team.project_id):
        raise err.NotFound("Даста ёфт нашуд.", details={"team_id": str(team.pk)})

    members = (
        WorkTeamMember.objects.for_company(company)
        .filter(team=team, left_at__isnull=True)
        .select_related("worker")
        .order_by("pk")
    )
    created: list[str] = []
    skipped: list[dict[str, str]] = []
    with transaction.atomic():
        for member in members:
            worker = member.worker
            if worker.status != WorkerProfile.Status.ACTIVE:
                skipped.append(_skipped_row(worker, reason="worker_not_active"))
                continue
            for day in dates:
                start, end = planned_window(template, day)
                exists = (
                    WorkShift.objects.for_company(company)
                    .filter(worker=worker, date=day, template=template)
                    .exists()
                )
                if exists:
                    skipped.append(_skipped_row(worker, reason="busy", day=day))
                    continue
                shift = WorkShift.objects.create(
                    company=company,
                    worker=worker,
                    team=None,
                    project=project,
                    template=template,
                    date=day,
                    planned_start=start,
                    planned_end=end,
                    status=WorkShiftStatus.SCHEDULED,
                    created_by=membership.user,
                    updated_by=membership.user,
                )
                created.append(str(shift.pk))
    audit.record(
        f"{WORK_SHIFT_ENTITY}.bulk_scheduled",
        company=company,
        actor=membership.user,
        membership=membership,
        entity_type=WORK_SHIFT_ENTITY,
        entity_id=team.pk,
        entity_label=f"bulk:{team.pk}"[:255],
        new_values={
            "team": str(team.pk),
            "project": str(project.pk),
            "template": str(template.pk),
            "dates": [day.isoformat() for day in dates],
            "created": created,
            "skipped": skipped,
        },
        severity="notice",
        request=request,
    )
    return {"created": created, "skipped": skipped}


# =============================================================================
# Check-in / Check-out
# =============================================================================
def _ensure_active_assignment(worker: WorkerProfile, project) -> None:
    """Қарори ҳуҷҷатишуда (ниг. шарҳи модул): таъиноти фаъол ҳатмист -> 422."""
    has_assignment = (
        WorkerAssignment.objects.for_company(worker.company)
        .filter(worker=worker, project=project, status=AssignmentStatus.ACTIVE)
        .exists()
    )
    if not has_assignment:
        raise err.AssignmentInvalid(
            "Worker дар ин лоиҳа таъиноти фаъол надорад.",
            details={
                "reason": "no_active_assignment",
                "worker_id": str(worker.pk),
                "project_id": str(project.pk),
            },
        )


def _lock_worker_for_attendance(worker: WorkerProfile) -> None:
    """Сатри worker-ро қулф мекунад — дарвозаи ЯГОНАи check-in-и ҲАМЗАМОН.

    Чаро ``select_for_update``-и сатрҳои ҳозирӣ дар поён кифоя НЕСТ: он сатри
    ҳанӯз НАБУДАРО қулф карда наметавонад. Ду дархости ҳамзамони телефон
    (дар шабакаи объект такрори дархост муқаррарист) ҳарду рӯйхати холиро
    медиданд ва ҳарду сатр месохтанд — ду check-in барои як рӯз.

    Индекси ягона низ ин ҷо дарвозаи охирин шуда наметавонад:
    ``uq_wf_attendance_worker_date_shift`` ``shift``-ро дар бар мегирад ва дар
    PostgreSQL ду ``NULL`` фарқкунандаанд — маҳз check-in-и БЕ баст (роҳи
    асосии PWA-и саҳроӣ) тамоман бе ҳимоя мемонд.

    Қулфи сатри волидайн ҳамон намунаи мавҷудаи лоиҳа аст
    (``_lock_project_numbering``-и ``apps/construction/services_document.py``):
    дархостҳо пай дар пай мешаванд ва дуюмаш сатри аввалро МЕБИНАД. Дар SQLite
    ``select_for_update`` no-op аст (қарордоди ``apps/common/versioning.py``),
    дар PostgreSQL қулфи воқеии сатр.
    """
    WorkerProfile.objects.select_for_update().filter(pk=worker.pk).first()


def _duplicate_check_in(company, *, worker, day, shift) -> err.AttendanceAlreadyCheckedIn:
    """Хатои ЯГОНАи такрори check-in — ҳам аз пеш-санҷиш, ҳам аз ``IntegrityError``.

    Ҳарду роҳ бояд АЙНАН ҳамон бадана диҳанд (ҳамон қоидаи
    ``_duplicate_document_number``): вагарна клиент вобаста ба он ки рақобат
    буд ё не, ду ҷавоби гуногун мегирифт ва retry-и шабакавӣ ба хатои
    тасодуфӣ мубаддал мешуд.
    """
    winner = (
        AttendanceRecord.objects.for_company(company)
        .filter(worker=worker, date=day, shift=shift)
        .order_by("pk")
        .first()
    )
    return err.AttendanceAlreadyCheckedIn(
        details={
            "record_id": str(winner.pk) if winner is not None else None,
            "date": day.isoformat(),
        }
    )


def check_in(
    worker: WorkerProfile,
    project,
    shift: WorkShift | None = None,
    *,
    source: str,
    membership,
    request: Any = None,
    moment: dt.datetime | None = None,
) -> AttendanceRecord:
    """Оғози ҳозирӣ; duplicate -> 409; late бо grace ҳисоб мешавад.

    Сана: аз ``shift.date`` (агар баст дода шуда бошад — басти шабона санаи
    оғозро асос мегирад), вагарна ``localdate(moment)``.
    """
    moment = moment or timezone.now()
    company = worker.company
    if project.company_id != company.pk or (shift is not None and shift.company_id != company.pk):
        raise err.CrossTenantReference(
            details={"worker_id": str(worker.pk), "project_id": str(project.pk)}
        )
    if shift is not None and shift.project_id != project.pk:
        raise err.ValidationError(
            "Баст ба лоиҳаи дигар тааллуқ дорад.",
            details={"field": "shift", "reason": "cross_project"},
        )
    if worker.status != WorkerProfile.Status.ACTIVE:
        raise err.WorkerNotActive(details={"worker_id": str(worker.pk), "status": worker.status})

    day = shift.date if shift is not None else timezone.localdate(moment)
    with transaction.atomic():
        # ЯКУМ қулфи сатри worker — ниг. ``_lock_worker_for_attendance``: бе он
        # ду дархости ҳамзамони БЕ ``Idempotency-Key`` ду сатр месохтанд.
        _lock_worker_for_attendance(worker)
        _ensure_active_assignment(worker, project)
        # Қулфи детерминистӣ (сорт pk) — ду check-in-и ҳамзамон якдигарро мебинанд.
        existing = list(
            AttendanceRecord.objects.for_company(company)
            .filter(worker=worker, date=day, shift=shift)
            .order_by("pk")
            .select_for_update()
        )
        record = existing[0] if existing else None
        if record is not None and record.check_in is not None:
            raise _duplicate_check_in(company, worker=worker, day=day, shift=shift)

        late = 0
        break_minutes = 0
        if shift is not None:
            grace = shift.template.grace_minutes
            late = max(0, _minutes_between(shift.planned_start, moment) - grace)
            break_minutes = shift.template.break_minutes
        status = AttendanceStatus.LATE if late > 0 else AttendanceStatus.PRESENT

        if record is None:
            try:
                # ``atomic``-и дохилӣ = savepoint: ҳангоми бархӯрд бо индекси
                # ягона танҳо ҳамин INSERT бекор мешавад ва transaction-и
                # берунӣ кор мекунад — бинобар ин ғолибро ёфта ҲАМОН 409-ро
                # дода метавонем, на 500-и ``IntegrityError``.
                with transaction.atomic():
                    record = AttendanceRecord.objects.create(
                        company=company,
                        worker=worker,
                        project=project,
                        shift=shift,
                        date=day,
                        check_in=moment,
                        late_minutes=late,
                        break_minutes=break_minutes,
                        status=status,
                        source=source,
                        created_by=membership.user,
                        updated_by=membership.user,
                    )
            except IntegrityError:
                raise _duplicate_check_in(company, worker=worker, day=day, shift=shift) from None
        else:
            record.check_in = moment
            record.late_minutes = late
            record.break_minutes = break_minutes
            record.status = status
            record.source = source
            record.updated_by = membership.user
            record.bump_version()
            record.save(
                update_fields=[
                    "check_in",
                    "late_minutes",
                    "break_minutes",
                    "status",
                    "source",
                    "updated_by",
                    "row_version",
                    "updated_at",
                ]
            )
        if shift is not None and shift.status == WorkShiftStatus.SCHEDULED:
            shift.status = WorkShiftStatus.IN_PROGRESS
            shift.bump_version()
            shift.save(update_fields=["status", "row_version", "updated_at"])
    audit.record(
        f"{ATTENDANCE_ENTITY}.checked_in",
        company=company,
        actor=membership.user,
        membership=membership,
        entity_type=ATTENDANCE_ENTITY,
        entity_id=record.pk,
        entity_label=str(record)[:255],
        new_values={
            "worker": str(worker.pk),
            "project": str(project.pk),
            "shift": str(shift.pk) if shift else None,
            "date": day.isoformat(),
            "check_in": moment.isoformat(),
            "late_minutes": late,
            "source": source,
        },
        severity="notice",
        request=request,
    )
    return record


def check_out(
    worker: WorkerProfile,
    project,
    *,
    membership,
    request: Any = None,
    moment: dt.datetime | None = None,
) -> AttendanceRecord:
    """Анҷоми ҳозирӣ: worked/overtime/early_leave-ро СЕРВЕР ҳисоб мекунад.

    Сабти кушода новобаста аз санаи ҷорӣ ёфта мешавад — маҳз ҳамин басти
    шабонаро дуруст мебандад (check-in дирӯз, check-out имрӯз). ``moment``
    пеш аз ``check_in`` -> 422 ``attendance_time_invalid``.
    """
    moment = moment or timezone.now()
    company = worker.company
    with transaction.atomic():
        open_rows = list(
            AttendanceRecord.objects.for_company(company)
            .filter(worker=worker, project=project, check_in__isnull=False, check_out__isnull=True)
            .order_by("pk")
            .select_for_update()
        )
        if not open_rows:
            today = timezone.localdate(moment)
            closed = (
                AttendanceRecord.objects.for_company(company)
                .filter(
                    worker=worker,
                    project=project,
                    check_out__isnull=False,
                    date__in=[today, today - dt.timedelta(days=1)],
                )
                .order_by("-date", "pk")
                .first()
            )
            if closed is not None:
                raise err.AttendanceAlreadyCheckedOut(details={"record_id": str(closed.pk)})
            raise err.AttendanceNotCheckedIn(
                details={"worker_id": str(worker.pk), "project_id": str(project.pk)}
            )
        # Агар якчанд сабти кушода бошад (ғайриоддӣ) — охиринашро мебандем.
        record = max(open_rows, key=lambda row: (row.check_in, row.pk))
        if moment < record.check_in:
            raise err.AttendanceTimeInvalid(
                details={
                    "record_id": str(record.pk),
                    "check_in": record.check_in.isoformat(),
                    "check_out": moment.isoformat(),
                }
            )
        total = _minutes_between(record.check_in, moment)
        record.check_out = moment
        record.worked_minutes = max(0, total - record.break_minutes)
        if record.shift_id is not None:
            planned_end = record.shift.planned_end
            record.overtime_minutes = max(0, _minutes_between(planned_end, moment))
            record.early_leave_minutes = max(0, _minutes_between(moment, planned_end))
        if record.early_leave_minutes > 0:
            record.status = AttendanceStatus.PARTIAL
        record.updated_by = membership.user
        record.bump_version()
        record.save(
            update_fields=[
                "check_out",
                "worked_minutes",
                "overtime_minutes",
                "early_leave_minutes",
                "status",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )
        if record.shift_id is not None and record.shift.status in (
            WorkShiftStatus.SCHEDULED,
            WorkShiftStatus.IN_PROGRESS,
        ):
            shift = record.shift
            shift.status = WorkShiftStatus.COMPLETED
            shift.bump_version()
            shift.save(update_fields=["status", "row_version", "updated_at"])
    audit.record(
        f"{ATTENDANCE_ENTITY}.checked_out",
        company=company,
        actor=membership.user,
        membership=membership,
        entity_type=ATTENDANCE_ENTITY,
        entity_id=record.pk,
        entity_label=str(record)[:255],
        new_values={
            "worker": str(worker.pk),
            "check_out": moment.isoformat(),
            "worked_minutes": record.worked_minutes,
            "overtime_minutes": record.overtime_minutes,
            "early_leave_minutes": record.early_leave_minutes,
            "status": record.status,
        },
        severity="notice",
        request=request,
    )
    return record


# =============================================================================
# Ислоҳ (correction)
# =============================================================================
def _coerce_correction_value(field: str, new_value: Any) -> Any:
    """Қимати воридаро ба навъи майдон табдил медиҳад -> 400 агар нодуруст."""
    if field in _DATETIME_FIELDS:
        parsed: dt.datetime | None
        if isinstance(new_value, dt.datetime):
            parsed = new_value
        else:
            parsed = parse_datetime(str(new_value)) if new_value not in (None, "") else None
            if parsed is None and new_value not in (None, ""):
                raise err.ValidationError(
                    "Қимати datetime нодуруст аст.",
                    details={"field": field, "received": str(new_value)},
                )
        if parsed is not None and timezone.is_naive(parsed):
            parsed = timezone.make_aware(parsed)
        return parsed
    if field in _MINUTE_FIELDS:
        try:
            value = int(new_value)
        except (TypeError, ValueError):
            raise err.ValidationError(
                "Қимати дақиқа бояд адади бутун бошад.",
                details={"field": field, "received": str(new_value)},
            ) from None
        if value < 0:
            raise err.ValidationError(
                "Қимати дақиқа манфӣ буда наметавонад.",
                details={"field": field, "received": value},
            )
        return value
    if field == "status":
        if new_value not in AttendanceStatus.values:
            raise err.ValidationError(
                "Ҳолати ҳозирии номаълум.", details={"field": field, "received": str(new_value)}
            )
        return new_value
    if field == "source":
        if new_value not in AttendanceSource.values:
            raise err.ValidationError(
                "Манбаи номаълум.", details={"field": field, "received": str(new_value)}
            )
        return new_value
    raise err.ValidationError(  # pragma: no cover - дарвозаи охирин
        "Ин майдон ислоҳшаванда нест.", details={"field": field}
    )


def _recompute_after_time_correction(record: AttendanceRecord) -> None:
    """Пас аз ислоҳи check_in/check_out ҳосилаҳо аз нав ҳисоб мешаванд."""
    if record.check_in is None or record.check_out is None:
        return
    if record.check_out < record.check_in:
        raise err.AttendanceTimeInvalid(
            details={
                "record_id": str(record.pk),
                "check_in": record.check_in.isoformat(),
                "check_out": record.check_out.isoformat(),
            }
        )
    total = _minutes_between(record.check_in, record.check_out)
    record.worked_minutes = max(0, total - record.break_minutes)
    shift = record.shift
    if shift is not None:
        grace = shift.template.grace_minutes
        record.late_minutes = max(0, _minutes_between(shift.planned_start, record.check_in) - grace)
        record.overtime_minutes = max(0, _minutes_between(shift.planned_end, record.check_out))
        record.early_leave_minutes = max(0, _minutes_between(record.check_out, shift.planned_end))


def correct_attendance(
    record: AttendanceRecord,
    *,
    field: str,
    new_value: Any,
    reason: str,
    membership,
    request: Any = None,
) -> AttendanceRecord:
    """Ислоҳи атомӣ: қиматро иваз мекунад ВА сатри correction месозад.

    ``record`` бояд аллакай зери қулф бошад (``locked_instance`` дар view).
    Сабти аслӣ ҲЕҶ ГОҲ бе correction таҳрир намешавад — ин ягона дарвоза аст.
    """
    if field not in CORRECTABLE_FIELDS:
        raise err.ValidationError(
            "Ин майдон ислоҳшаванда нест.",
            details={"field": field, "allowed": sorted(CORRECTABLE_FIELDS)},
        )
    if not (reason or "").strip():
        raise err.ValidationError("Сабаби ислоҳ ҳатмист.", details={"field": "reason"})

    value = _coerce_correction_value(field, new_value)
    old = getattr(record, field)
    old_str = old.isoformat() if isinstance(old, dt.datetime) else "" if old is None else str(old)
    new_str = (
        value.isoformat() if isinstance(value, dt.datetime) else "" if value is None else str(value)
    )

    setattr(record, field, value)
    if field in _DATETIME_FIELDS:
        _recompute_after_time_correction(record)
    AttendanceCorrection.objects.create(
        company=record.company,
        record=record,
        field=field,
        old_value=old_str,
        new_value=new_str,
        reason=reason,
        corrected_by=membership.user,
        created_by=membership.user,
        updated_by=membership.user,
    )
    record.updated_by = membership.user
    record.bump_version()
    record.save()
    audit.record(
        f"{ATTENDANCE_ENTITY}.corrected",
        company=record.company,
        actor=membership.user,
        membership=membership,
        entity_type=ATTENDANCE_ENTITY,
        entity_id=record.pk,
        entity_label=str(record)[:255],
        old_values={field: old_str},
        new_values={field: new_str},
        reason=reason,
        severity="notice",
        request=request,
    )
    return record


# =============================================================================
# Ҳузур ва муқоиса бо ҳисоботи рӯзона
# =============================================================================
def site_presence(project, moment: dt.datetime | None = None) -> list[dict[str, Any]]:
    """Рӯйхати checked-in-and-not-out дар лоиҳа (ҳозир дар объект).

    ``moment`` барои имзои устувор нигоҳ дошта мешавад (ва ояндаи филтри
    «дар ҳамон лаҳза») — ҳоло сабти кушода худи таърифи «ҳозир» аст.
    """
    del moment  # ниг. docstring
    rows = (
        AttendanceRecord.objects.for_company(project.company)
        .filter(project=project, check_in__isnull=False, check_out__isnull=True)
        .select_related("worker")
        .order_by("worker__worker_number", "pk")
    )
    return [
        {
            "record_id": str(row.pk),
            "worker_id": str(row.worker_id),
            "worker_number": row.worker.worker_number,
            "worker_display": row.worker.display_name,
            "date": row.date.isoformat(),
            "check_in": row.check_in.isoformat(),
            "shift_id": str(row.shift_id) if row.shift_id else None,
            "status": row.status,
        }
        for row in rows
    ]


def daily_report_comparison(project, day: dt.date) -> dict[str, Any]:
    """Ҳозирии воқеӣ vs DailySiteReport.worker_entries — ТАНҲО огоҳӣ.

    Ҳеҷ чиз навишта намешавад: рақамҳо ҳамеша каме фарқ мекунанд (пудратчии
    сабтнашуда, worker-и бе телефон) ва «ислоҳ»-и худкор далели дурӯғ месохт.
    ``difference = attendance - reported``.
    """
    # Lazy import — workforce набояд ҳангоми бор шудани модул ба construction
    # часпад (ҳамон услуби services_assignment).
    from apps.construction.models_daily import DailyReportWorkerEntry, DailySiteReport

    attendance = (
        AttendanceRecord.objects.for_company(project.company)
        .filter(project=project, date=day, check_in__isnull=False)
        .count()
    )
    reports = DailySiteReport.objects.for_company(project.company).filter(
        project=project, report_date=day
    )
    has_report = reports.exists()
    reported = 0
    if has_report:
        reported = (
            DailyReportWorkerEntry.objects.for_company(project.company)
            .filter(report__in=reports)
            .aggregate(total=models.Sum("count"))["total"]
            or 0
        )
    return {
        "project_id": str(project.pk),
        "date": day.isoformat(),
        "attendance": attendance,
        "reported": reported,
        "difference": attendance - reported,
        "has_report": has_report,
    }
