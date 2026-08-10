"""Корвақт, изофакорӣ ва рухсатӣ (Phase 8.6–8.7 — Timesheets & Leave).

*** ЧАРО ҶАМЪҲО (regular/overtime_minutes) ДАР TIMESHEET НИГОҲ ДОШТА МЕШАВАНД ***

Ҷамъи дақиқаҳо ҲАМЕША аз тарафи СЕРВЕР аз сатрҳо ҳисоб мешавад
(``services_time.recompute_timesheet_totals``) — клиент онҳоро навишта
наметавонад (write serializer ин майдонҳоро надорад). Дар база нигоҳ доштани
ҷамъ list-и varaqaҳоро бе N+1 ва бе aggregate-и гарон мекунад; манбаи ҳақиқат
сатрҳо мемонанд, ҷамъ — кэши деривативии серверӣ.

*** МАРЗИ НИМАШАБ (дарси Phase 5) ***

TIME_ZONE=Asia/Dushanbe; ҳамаи ҳисобҳои «имрӯз» аз ``timezone.localdate()``.
Сатри корвақт ба ЯК сана баста аст: басти шабонаи crosses_midnight дар 8.5
санаи ОҒОЗро асос мегирад — ҳамон қоида ин ҷо ҳам amal мекунад (сатре, ки аз
attendance тавлид мешавад, санаи худи AttendanceRecord-ро мегирад).

*** ЧАРО UNIQUE-И ДАВРА ШАРТИ deleted ДОРАД, ВАЛЕ OVERLAP ДАР SERVICE АСТ ***

Дубликати айнан ҳамон давра (worker, period_start, period_end) constraint-и
база мебандад; давраҳои ҲАМДИГАРАФТОДАи ғайриайнан (мас. 1–15 ва 10–20) бо
SQL-и оддии UNIQUE ифода намешаванд — онҳоро ``services_time`` зери қулфи
детерministӣ месанҷад (409 ``timesheet_overlap``).

*** LOCKED ***

``locked`` ҳолати ниҳоии varaqa аст: ҲАР мутатсия (сатр илова/тағйир/нест
кардан, PATCH, DELETE, гузариш) 422 ``timesheet_already_locked`` мегирад —
дарвозаи ягона ``services_time.ensure_timesheet_mutable``.
"""

from __future__ import annotations

from django.db import models

from apps.common.domain import InventoryModel

from .models_worker import WorkerProfile

__all__ = [
    "LeaveKind",
    "LeaveRequest",
    "LeaveStatus",
    "LeaveType",
    "OvertimeRequest",
    "OvertimeStatus",
    "Timesheet",
    "TimesheetEntry",
    "TimesheetEntrySource",
    "TimesheetStatus",
]

#: Ҳадди sanity: дар як рӯз аз 24 соат зиёд кор буда наметавонад.
MAX_DAY_MINUTES = 24 * 60


class TimesheetStatus(models.TextChoices):
    """Ҳолати varaqa — матритсаи гузариш дар ``services_time``."""

    DRAFT = "draft", "Draft"
    SUBMITTED = "submitted", "Submitted"
    APPROVED = "approved", "Approved"
    REJECTED = "rejected", "Rejected"
    REOPENED = "reopened", "Reopened"
    LOCKED = "locked", "Locked"


class TimesheetEntrySource(models.TextChoices):
    """Манбаи сатр — фарқи «дастӣ» аз «тавлиди системавӣ» барои audit/UI."""

    ATTENDANCE = "attendance", "Attendance"
    MANUAL = "manual", "Manual"
    TASK = "task", "Task"
    DAILY_REPORT = "daily_report", "Daily report"


class Timesheet(InventoryModel):
    """Varaqaи корвақти корманд барои давра (одатан ним моҳ ё моҳ)."""

    worker = models.ForeignKey(WorkerProfile, on_delete=models.CASCADE, related_name="timesheets")
    period_start = models.DateField()
    period_end = models.DateField()
    status = models.CharField(
        max_length=16, choices=TimesheetStatus.choices, default=TimesheetStatus.DRAFT
    )
    #: Кэши деривативии СЕРВЕРӢ — ниг. шарҳи модул.
    regular_minutes = models.PositiveIntegerField(default=0)
    overtime_minutes = models.PositiveIntegerField(default=0)
    approved_by = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "workforce_timesheet"
        ordering = ["-period_start", "-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(period_end__gte=models.F("period_start")),
                name="ck_wf_timesheet_period_order",
            ),
            # Дубликати айнан ҳамон давра; overlap-и ғайриайнан — дар service.
            models.UniqueConstraint(
                fields=["company", "worker", "period_start", "period_end"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_wf_timesheet_worker_period_alive",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "worker", "status"]),
            models.Index(fields=["company", "status"]),
            models.Index(fields=["company", "period_start"]),
        ]

    def __str__(self) -> str:
        # Бе PII — танҳо ID/давра/ҳолат (ба entity_label-и audit меравад).
        return f"timesheet:{self.worker_id}:{self.period_start}..{self.period_end} [{self.status}]"


class TimesheetEntry(InventoryModel):
    """Сатри varaqa: як рӯз × лоиҳа (ва ихтиёран вазифа).

    Қоидаҳои «сана дар дохили давра», «ҷамъи рӯз <= 1440» ва «дубликати
    рӯз+лоиҳа+манбаъ» дар ``services_time.validate_entry_rules`` зиндагӣ
    мекунанд — база танҳо sanity-и як сатрро месанҷад.
    """

    timesheet = models.ForeignKey(Timesheet, on_delete=models.CASCADE, related_name="entries")
    date = models.DateField()
    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="timesheet_entries"
    )
    task = models.ForeignKey(
        "construction.ConstructionTask",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="timesheet_entries",
    )
    regular_minutes = models.PositiveIntegerField(default=0)
    overtime_minutes = models.PositiveIntegerField(default=0)
    notes = models.TextField(blank=True, default="")
    source = models.CharField(
        max_length=16, choices=TimesheetEntrySource.choices, default=TimesheetEntrySource.MANUAL
    )

    class Meta:
        db_table = "workforce_timesheet_entry"
        ordering = ["date", "created_at"]
        verbose_name_plural = "Timesheet entries"
        constraints = [
            # Sanity-и як сатр; ҷамъи ТАМОМИ сатрҳои рӯз — дар service.
            models.CheckConstraint(
                condition=models.Q(regular_minutes__lte=MAX_DAY_MINUTES)
                & models.Q(overtime_minutes__lte=MAX_DAY_MINUTES),
                name="ck_wf_ts_entry_minutes_sane",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "timesheet", "date"]),
            models.Index(fields=["company", "project", "date"]),
        ]

    def __str__(self) -> str:
        return f"timesheet-entry:{self.pk}"


class OvertimeStatus(models.TextChoices):
    DRAFT = "draft", "Draft"
    SUBMITTED = "submitted", "Submitted"
    APPROVED = "approved", "Approved"
    REJECTED = "rejected", "Rejected"
    CANCELLED = "cancelled", "Cancelled"


class OvertimeRequest(InventoryModel):
    """Дархости изофакорӣ — тасдиқи он сабаби расмии overtime_minutes аст."""

    worker = models.ForeignKey(
        WorkerProfile, on_delete=models.CASCADE, related_name="overtime_requests"
    )
    date = models.DateField()
    minutes = models.PositiveIntegerField()
    reason = models.TextField(blank=True, default="")
    status = models.CharField(
        max_length=16, choices=OvertimeStatus.choices, default=OvertimeStatus.DRAFT
    )
    approver = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "workforce_overtime_request"
        ordering = ["-date", "-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(minutes__gte=1),
                name="ck_wf_overtime_minutes_positive",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "worker", "status"]),
            models.Index(fields=["company", "date"]),
        ]

    def __str__(self) -> str:
        return f"overtime:{self.worker_id}:{self.date} [{self.status}]"


class LeaveKind(models.TextChoices):
    ANNUAL = "annual", "Annual"
    SICK = "sick", "Sick"
    UNPAID = "unpaid", "Unpaid"
    EMERGENCY = "emergency", "Emergency"
    TRAINING = "training", "Training"
    OTHER = "other", "Other"


class LeaveType(InventoryModel):
    """Навъи рухсатӣ — луғати tenant; ``quota_days`` ТАНҲО маълумотист.

    Ҳисоби баланси рухсатӣ ҚАСДАН аз доираи Phase 8 берун аст (ниг. roadmap)
    — quota танҳо барои UI/ҳисобот, ҳеҷ қоидае онро маҷбур намекунад.
    """

    code = models.CharField(max_length=64)
    name = models.CharField(max_length=255)
    kind = models.CharField(max_length=16, choices=LeaveKind.choices, default=LeaveKind.OTHER)
    quota_days = models.PositiveSmallIntegerField(null=True, blank=True)

    class Meta:
        db_table = "workforce_leave_type"
        ordering = ["code"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_wf_leave_type_company_code",
            ),
        ]
        indexes = [models.Index(fields=["company", "code"])]

    def __str__(self) -> str:
        return f"{self.code} {self.name}"


class LeaveStatus(models.TextChoices):
    DRAFT = "draft", "Draft"
    SUBMITTED = "submitted", "Submitted"
    APPROVED = "approved", "Approved"
    REJECTED = "rejected", "Rejected"
    CANCELLED = "cancelled", "Cancelled"


class LeaveRequest(InventoryModel):
    """Дархости рухсатӣ; overlap-и ТАСДИҚШУДА дар service (409) месанҷад.

    Танҳо рухсатиҳои APPROVED бо ҳам ихтилоф мекунанд — ду дархости draft
    метавонанд як давраро фаро гиранд (корманд вариантҳо месанҷад).
    """

    worker = models.ForeignKey(
        WorkerProfile, on_delete=models.CASCADE, related_name="leave_requests"
    )
    leave_type = models.ForeignKey(
        LeaveType, on_delete=models.CASCADE, related_name="leave_requests"
    )
    start_date = models.DateField()
    end_date = models.DateField()
    #: Рухсатии нисфирӯза — барои ҳисобот; ба overlap таъсир намекунад.
    partial_day = models.BooleanField(default=False)
    reason = models.TextField(blank=True, default="")
    status = models.CharField(max_length=16, choices=LeaveStatus.choices, default=LeaveStatus.DRAFT)
    approved_by = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "workforce_leave_request"
        ordering = ["-start_date", "-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(end_date__gte=models.F("start_date")),
                name="ck_wf_leave_date_order",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "worker", "status"]),
            models.Index(fields=["company", "status", "start_date"]),
        ]

    def __str__(self) -> str:
        return f"leave:{self.worker_id}:{self.start_date}..{self.end_date} [{self.status}]"
