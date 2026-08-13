"""Бастҳо, ҳозирӣ ва ҳузур дар объект (Phase 8.5 — Shifts & Attendance).

*** МАРЗИ НИМАШАБ (дарси Phase 5) ***

Басти шабона (``crosses_midnight``) САНАИ ОҒОЗро асос мегирад: ``WorkShift.date``
ва ``AttendanceRecord.date`` ҳарду рӯзи оғози бастанд, ҳатто агар check-out
фардо соати 05:00 бошад. ``planned_end`` datetime-и рӯзи дигар аст — ҳисоби
«check_out >= check_in» бе ягон истиснои махсус дуруст мемонад.

*** ЧАРО ДАҚИҚАҲОРО СЕРВЕР ҲИСОБ МЕКУНАД ***

``worked/late/early_leave/overtime`` ҳосили check_in/check_out ва равзанаи
нақшавии баст аст. Агар клиент онҳоро мефиристод, як хатои rounding дар
телефон рақами музди меҳнатро тағйир медод. Онҳо ТАНҲО дар
``services_attendance`` ҳисоб мешаванд; API онҳоро read-only медиҳад.

*** ЧАРО САБТИ АСЛӢ ТАҲРИР НАМЕШАВАД ***

``AttendanceRecord`` далели пардохт аст. Ҳар ислоҳ ТАНҲО тавассути
``AttendanceCorrection`` меравад (қиматро иваз мекунад ВА сатри correction
месозад, атомӣ) — «кӣ, кай, чиро, бо кадом сабаб» ҳамеша ҷавоб дорад.

*** UNIQUE-ҳо ВА NULL ***

``uq_wf_shift_worker_date_template`` — соддакардашуда: як worker як басти
ҳамон template дар рӯз. ``worker`` дар сатрҳои дастаӣ NULL аст ва Postgres
NULL-ҳоро фарқкунанда мешуморад — бастҳои дастаӣ маҳдуд намешаванд.
Ҳамин тавр ``uq_wf_attendance_worker_date_shift``: сабтҳои бе баст
(``shift IS NULL``) дар база такрорпазиранд; дарвозаи ягона қабати service
аст (duplicate -> 409), на база.
"""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.common.domain import InventoryModel

from .models_org import WorkTeam
from .models_worker import WorkerProfile

__all__ = [
    "AttendanceCorrection",
    "AttendanceRecord",
    "AttendanceSource",
    "AttendanceStatus",
    "ShiftTemplate",
    "WorkShift",
    "WorkShiftStatus",
]


class WorkShiftStatus(models.TextChoices):
    SCHEDULED = "scheduled", "Scheduled"
    IN_PROGRESS = "in_progress", "In progress"
    COMPLETED = "completed", "Completed"
    CANCELLED = "cancelled", "Cancelled"


class AttendanceStatus(models.TextChoices):
    SCHEDULED = "scheduled", "Scheduled"
    PRESENT = "present", "Present"
    LATE = "late", "Late"
    ABSENT = "absent", "Absent"
    PARTIAL = "partial", "Partial"
    ON_LEAVE = "on_leave", "On leave"
    SICK = "sick", "Sick"
    EXCUSED = "excused", "Excused"
    MISSING_CHECKOUT = "missing_checkout", "Missing checkout"
    CANCELLED = "cancelled", "Cancelled"


class AttendanceSource(models.TextChoices):
    MANUAL = "manual", "Manual"
    SUPERVISOR = "supervisor", "Supervisor"
    WEB = "web", "Web"
    IMPORT = "import", "Import"
    SYSTEM = "system", "System"


class ShiftTemplate(InventoryModel):
    """Қолиби баст: соатҳо + танаффус + афви дермонӣ.

    ``crosses_midnight`` эълони ошкоро аст, на ҳосили ``end < start`` — қолиб
    ҳуҷҷати меъёрист ва тахмини хомӯшона дар он ҷои худро надорад
    (валидатсияи мувофиқат дар serializer).
    """

    name = models.CharField(max_length=255)
    start_time = models.TimeField()
    end_time = models.TimeField()
    break_minutes = models.PositiveIntegerField(default=0)
    crosses_midnight = models.BooleanField(default=False)
    #: Дермонӣ то ин дақиқа афв мешавад (late_minutes = 0).
    grace_minutes = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "workforce_shift_template"
        ordering = ["name", "created_at"]
        indexes = [models.Index(fields=["company", "name"])]

    def __str__(self) -> str:
        return f"{self.name} {self.start_time:%H:%M}-{self.end_time:%H:%M}"


class WorkShift(InventoryModel):
    """Басти нақшавӣ: маҳз яке аз worker/team (CheckConstraint).

    ``planned_start``/``planned_end`` аз template+date дар қабати service
    ҳисоб мешаванд (``crosses_midnight`` -> end рӯзи дигар) ва дар сатр сабт
    мемонанд: тағйири минбаъдаи template бастҳои аллакай нақшашударо
    намеҷунбонад.
    """

    Status = WorkShiftStatus

    worker = models.ForeignKey(
        WorkerProfile, null=True, blank=True, on_delete=models.CASCADE, related_name="shifts"
    )
    team = models.ForeignKey(
        WorkTeam, null=True, blank=True, on_delete=models.CASCADE, related_name="shifts"
    )
    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="work_shifts"
    )
    template = models.ForeignKey(ShiftTemplate, on_delete=models.PROTECT, related_name="shifts")
    date = models.DateField(db_index=True)
    planned_start = models.DateTimeField()
    planned_end = models.DateTimeField()
    status = models.CharField(
        max_length=16, choices=WorkShiftStatus.choices, default=WorkShiftStatus.SCHEDULED
    )

    class Meta:
        db_table = "workforce_work_shift"
        ordering = ["-date", "-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=(
                    models.Q(worker__isnull=False, team__isnull=True)
                    | models.Q(worker__isnull=True, team__isnull=False)
                ),
                name="ck_wf_shift_worker_xor_team",
            ),
            models.CheckConstraint(
                condition=models.Q(planned_end__gt=models.F("planned_start")),
                name="ck_wf_shift_planned_order",
            ),
            models.UniqueConstraint(
                fields=["worker", "date", "template"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_wf_shift_worker_date_template",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project", "date"]),
            models.Index(fields=["company", "worker", "date"]),
        ]

    def __str__(self) -> str:
        # Бе PII — танҳо ID-ҳо ва сана (ба entity_label-и audit меравад).
        who = f"w:{self.worker_id}" if self.worker_id else f"t:{self.team_id}"
        return f"shift:{who}:{self.date} [{self.status}]"


class AttendanceRecord(InventoryModel):
    """Далели ҳозирии як worker дар як рӯз (ихтиёран дар як баст).

    Ҳамаи майдонҳои дақиқа ҳосиланд ва танҳо аз ``services_attendance``
    навишта мешаванд — ниг. шарҳи модул.
    """

    Status = AttendanceStatus
    Source = AttendanceSource

    worker = models.ForeignKey(
        WorkerProfile, on_delete=models.CASCADE, related_name="attendance_records"
    )
    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="attendance_records"
    )
    shift = models.ForeignKey(
        WorkShift,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="attendance_records",
    )
    #: Барои басти шабона — санаи ОҒОЗи баст, на санаи check-out.
    date = models.DateField(db_index=True)
    check_in = models.DateTimeField(null=True, blank=True)
    check_out = models.DateTimeField(null=True, blank=True)
    worked_minutes = models.IntegerField(default=0)
    break_minutes = models.IntegerField(default=0)
    late_minutes = models.IntegerField(default=0)
    early_leave_minutes = models.IntegerField(default=0)
    overtime_minutes = models.IntegerField(default=0)
    status = models.CharField(
        max_length=20, choices=AttendanceStatus.choices, default=AttendanceStatus.SCHEDULED
    )
    source = models.CharField(
        max_length=16, choices=AttendanceSource.choices, default=AttendanceSource.WEB
    )

    class Meta:
        db_table = "workforce_attendance_record"
        ordering = ["-date", "-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["worker", "date", "shift"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_wf_attendance_worker_date_shift",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(check_in__isnull=True)
                    | models.Q(check_out__isnull=True)
                    | models.Q(check_out__gte=models.F("check_in"))
                ),
                name="ck_wf_attendance_time_order",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project", "date"]),
            models.Index(fields=["company", "worker", "date"]),
            models.Index(fields=["company", "project", "check_out"]),
            # Синхронизатсияи инкременталии ``/api/ext/v1/workforce/attendance/``:
            # ``?updated_since=`` + тартиби курсорӣ ``(-updated_at, -id)``.
            # Индексҳои ``date``-и боло кор намекунанд: ислоҳи ҳозирии ДИРӮЗА
            # ``date``-ро тағйир намедиҳад, вале системаи муздгирӣ бояд онро бинад.
            models.Index(fields=["company", "updated_at"], name="idx_attend_company_updated"),
        ]

    def __str__(self) -> str:
        return f"attendance:{self.worker_id}:{self.date} [{self.status}]"


class AttendanceCorrection(InventoryModel):
    """Ислоҳи сабти ҳозирӣ — ягона роҳи тағйири сабти аслӣ.

    ``old_value``/``new_value`` ҳамчун матн сабт мешаванд (isoformat барои
    datetime): ҷадвал далели муқоисаи «пеш/баъд» аст, на манбаи ҳисоб.
    """

    record = models.ForeignKey(
        AttendanceRecord, on_delete=models.CASCADE, related_name="corrections"
    )
    field = models.CharField(max_length=32)
    old_value = models.TextField(blank=True, default="")
    new_value = models.TextField(blank=True, default="")
    #: Сабаб ҲАТМӢ — ҳам дар service, ҳам дар база.
    reason = models.TextField()
    corrected_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "workforce_attendance_correction"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=~models.Q(reason=""),
                name="ck_wf_attendance_correction_reason_required",
            ),
        ]
        indexes = [models.Index(fields=["company", "record"])]

    def __str__(self) -> str:
        return f"correction:{self.record_id}:{self.field}"
