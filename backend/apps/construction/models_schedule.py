"""Ҷадвал, marra, вобастагӣ, baseline ва тақвими корӣ (Phase 5.2).

*** ЧАРО САНАҲО ДАР `WorkBreakdownNode` НЕСТАНД ***

Гиреҳи WBS сохтори КОР аст, ҷадвал бошад ҳолати ВАҚТ аст. Онҳо ду сикли
тамоман гуногуни ҳаёт доранд: сохтор як маротиба сохта мешавад ва кам тағйир
меёбад, санаҳо бошад ҳар ҳафта аз нав ҳисоб мешаванд ва baseline мегиранд.
Агар санаҳо дар худи гиреҳ мебуданд, ҳар ҳисоби critical path сатрҳои
сохториро қулф мекард ва snapshot-и baseline маънои «нусхаи тамоми WBS»-ро
мегирифт. Бинобар ин ҷадвал ҷадвали ҷудогонаи `ScheduleEntry` аст: як сатр
барои ҳар гиреҳ, ки воқеан ба нақша дохил шудааст.

*** ЧАРО ТАҚВИМ МОДЕЛ АСТ, НА ТАНЗИМОТИ JSON ***

`ConstructionProjectSettings.working_days` танҳо ниқоби рӯзҳои ҳафта аст. Вале
ҳисоби давомнокӣ бе рӯзҳои идона ғалат мешавад: «панҷ рӯзи корӣ аз 18-уми
март» дар Тоҷикистон ба Наврӯз бархӯрд мекунад ва натиҷа як ҳафта мелағжад.
Рӯзҳои истиснои сатрҳои воқеӣ мехоҳанд (сана, ном, сабаб), бинобар ин
`WorkingCalendar` + `NonWorkingDay` модел аст, на JSON.
"""

from __future__ import annotations

from typing import Any

from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import models
from django.utils import timezone

from apps.common.domain import InventoryModel
from apps.common.models import TenantOwnedModel

#: Ниқоби пешфарзи рӯзҳои корӣ: душанбе–ҷумъа (0=душанбе … 6=якшанбе).
DEFAULT_WORKING_DAYS: tuple[int, ...] = (0, 1, 2, 3, 4)

#: Ҳудуди `lag_days`. Маҳдудият қасдан аст: lag-и се сол на «вобастагӣ», балки
#: хатои воридкунӣ аст ва ҳисоби critical path-ро ба даҳҳо ҳазор итератсия
#: мебарад.
MAX_LAG_DAYS = 365


class WorkingCalendar(InventoryModel):
    """Тақвими корӣ — ширкатӣ (project=NULL) ё override-и як лоиҳа.

    Ду сатҳ будани он қасдан аст: аксари ширкатҳо як тақвим доранд, вале
    лоиҳаи шабона ё лоиҳаи бо пудратчии хориҷӣ реҷаи дигар дорад. Бе override
    ҳар чунин лоиҳа тақвими ширкатро вайрон мекард.
    """

    project = models.ForeignKey(
        "projects.Project",
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="construction_calendars",
    )
    code = models.CharField(max_length=64)
    name = models.CharField(max_length=255)
    #: Холӣ = `settings.TIME_ZONE`. Минтақаи вақт маҳз ин ҷо лозим аст: «имрӯз»
    #: барои объекти сохтмон бояд имрӯзи ОБЪЕКТ бошад, на имрӯзи сервер.
    timezone = models.CharField(max_length=64, blank=True, default="")
    #: Рӯзҳои корӣ ҳамчун рӯйхати рақамҳо: 0=душанбе … 6=якшанбе.
    working_days = models.JSONField(default=list, blank=True)
    is_default = models.BooleanField(default=False)
    description = models.TextField(blank=True, default="")

    class Meta:
        db_table = "construction_working_calendar"
        ordering = ["company", "project", "code"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_working_calendar_code",
            ),
            # Дар ширкат маҳз ЯК тақвими пешфарз. Бе ин маҳдудият интихоби
            # тақвим ба тартиби сатрҳо вобаста мешуд — яъне ғайридетерминистӣ.
            models.UniqueConstraint(
                fields=["company"],
                condition=models.Q(is_default=True, project__isnull=True, deleted_at__isnull=True),
                name="uq_working_calendar_company_default",
            ),
            # Ҳар лоиҳа маҳз ЯК override дорад — вагарна «кадомаш?» боз савол.
            models.UniqueConstraint(
                fields=["company", "project"],
                condition=models.Q(project__isnull=False, deleted_at__isnull=True),
                name="uq_working_calendar_project_override",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "is_default"]),
        ]

    def __str__(self) -> str:
        return f"{self.code} — {self.name}"


class NonWorkingDay(TenantOwnedModel):
    """Рӯзи истиснои тақвим — ҳам ид ва ҳам «шанбеи корӣ».

    Ду самт доштани истисно муҳим аст: дар сохтмон рӯзи идона кӯчонида
    мешавад (истироҳат аз душанбе ба шанбе). Агар танҳо «рӯзи ғайрикорӣ»
    мебуд, чунин кӯчониш дар модел ифода намешуд ва ҳисоби давомнокӣ дар
    ҳафтаи иди ҳамеша як рӯз хато медод.
    """

    class Kind(models.TextChoices):
        HOLIDAY = "holiday", "Public holiday"
        COMPANY = "company", "Company day off"
        WEATHER = "weather", "Weather stoppage"
        MAINTENANCE = "maintenance", "Maintenance"
        OTHER = "other", "Other"

    calendar = models.ForeignKey(
        WorkingCalendar, on_delete=models.CASCADE, related_name="exception_days"
    )
    day = models.DateField()
    name = models.CharField(max_length=255)
    kind = models.CharField(max_length=20, choices=Kind.choices, default=Kind.HOLIDAY)
    #: `True` = ин сана КОРӢ аст, ҳатто агар рӯзи ҳафта ғайрикорӣ бошад.
    is_working = models.BooleanField(default=False)
    note = models.TextField(blank=True, default="")

    class Meta:
        db_table = "construction_non_working_day"
        ordering = ["calendar", "day"]
        constraints = [
            models.UniqueConstraint(
                fields=["calendar", "day"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_non_working_day_unique",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "day"]),
        ]

    def __str__(self) -> str:
        return f"{self.day}: {self.name}"


class ConstructionSchedule(InventoryModel):
    """Ҷадвали як лоиҳа — контейнери сатрҳо, baseline ва тақвим.

    `OneToOne` аст, на `ForeignKey`: «кадом ҷадвали лоиҳа фаъол аст» саволе
    буд, ки ду ҷадвали баробар дар як лоиҳа фавран ба вуҷуд меовард. Варианти
    алтернативӣ — baseline, ки маҳз барои ҳамин ҳаст.
    """

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        ACTIVE = "active", "Active"
        #: Нақша қулф шуд — танҳо санаҳои воқеӣ навсозӣ мешаванд.
        LOCKED = "locked", "Locked"
        ARCHIVED = "archived", "Archived"

    project = models.OneToOneField(
        "projects.Project", on_delete=models.CASCADE, related_name="construction_schedule"
    )
    name = models.CharField(max_length=255, blank=True, default="")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)
    calendar = models.ForeignKey(
        WorkingCalendar,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="schedules",
    )
    #: Санаи ҳисоботӣ (data date) — то ин сана маълумот «воқеӣ», пас аз он
    #: «пешбинӣ» ҳисоб мешавад.
    data_date = models.DateField(null=True, blank=True)
    notes = models.TextField(blank=True, default="")

    class Meta:
        db_table = "construction_schedule"
        ordering = ["project"]
        indexes = [
            models.Index(fields=["company", "status"]),
        ]

    def __str__(self) -> str:
        return self.name or f"schedule:{self.project_id}"


class ScheduleEntry(InventoryModel):
    """Санаҳои як гиреҳи WBS дар ҷадвал.

    `duration_days` ҳамеша дар рӯзҳои КОРӢ аст ва аз тақвим ҳисоб мешавад, на
    аз тарҳи оддии санаҳо. Ҳамин фарқ сабаби асосии лағжиши ҷадвал дар
    ҳисобҳои дастӣ буд.
    """

    schedule = models.ForeignKey(
        ConstructionSchedule, on_delete=models.CASCADE, related_name="entries"
    )
    node = models.ForeignKey(
        "construction.WorkBreakdownNode", on_delete=models.CASCADE, related_name="schedule_entries"
    )

    planned_start = models.DateField(null=True, blank=True)
    planned_end = models.DateField(null=True, blank=True)
    actual_start = models.DateField(null=True, blank=True)
    actual_end = models.DateField(null=True, blank=True)
    #: Санаи пешбинишудаи анҷом — аз нақша фарқ мекунад ва ҳангоми лағжиш
    #: маҳз ҳамин майдон навсозӣ мешавад, то нақшаи аслӣ дастнахӯрда монад.
    forecast_end = models.DateField(null=True, blank=True)
    #: Мӯҳлати шартномавӣ/маъмурӣ. Гузаштани он ҳатто бе критикӣ будани гиреҳ
    #: хатар аст, бинобар ин ҷудо аз `planned_end` нигоҳ дошта мешавад.
    deadline = models.DateField(null=True, blank=True)
    duration_days = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "construction_schedule_entry"
        ordering = ["schedule", "planned_start", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["schedule", "node"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_schedule_entry_node",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(planned_start__isnull=True)
                    | models.Q(planned_end__isnull=True)
                    | models.Q(planned_end__gte=models.F("planned_start"))
                ),
                name="ck_schedule_entry_planned_order",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(actual_start__isnull=True)
                    | models.Q(actual_end__isnull=True)
                    | models.Q(actual_end__gte=models.F("actual_start"))
                ),
                name="ck_schedule_entry_actual_order",
            ),
            # «Тамом шуд, вале сар нашуд» ҳолати номумкин аст; агар онро база
            # иҷозат медод, ҳисоби давомнокии воқеӣ маънои худро гум мекард.
            models.CheckConstraint(
                condition=models.Q(actual_end__isnull=True) | models.Q(actual_start__isnull=False),
                name="ck_schedule_entry_actual_end_needs_start",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "schedule"]),
            models.Index(fields=["schedule", "planned_end"]),
            models.Index(fields=["node"]),
        ]

    def __str__(self) -> str:
        return f"entry:{self.node_id}"


class ConstructionMilestone(InventoryModel):
    """Marraи лоиҳа — санаи назоратии беруна (шартнома, тасдиқ, супоридан)."""

    class Status(models.TextChoices):
        PLANNED = "planned", "Planned"
        AT_RISK = "at_risk", "At risk"
        ACHIEVED = "achieved", "Achieved"
        MISSED = "missed", "Missed"
        CANCELLED = "cancelled", "Cancelled"

    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="construction_milestones"
    )
    schedule = models.ForeignKey(
        ConstructionSchedule,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="milestones",
    )
    #: Гиреҳи WBS, ки расидани marra-ро тасдиқ мекунад (ихтиёрӣ).
    node = models.ForeignKey(
        "construction.WorkBreakdownNode",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="milestones",
    )
    code = models.CharField(max_length=64, blank=True, default="")
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    planned_date = models.DateField()
    actual_date = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PLANNED)
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    is_critical = models.BooleanField(default=False)
    #: Далели расидан (акт, сурат, протокол). Ҳамеша PRIVATE — ниг.
    #: `apps.files.services`.
    evidence = models.ForeignKey(
        "files.FileObject",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )

    class Meta:
        db_table = "construction_milestone"
        ordering = ["project", "planned_date", "name"]
        constraints = [
            models.UniqueConstraint(
                fields=["project", "code"],
                condition=models.Q(deleted_at__isnull=True) & ~models.Q(code=""),
                name="uq_construction_milestone_code",
            ),
            # «Расид» бе санаи воқеӣ ҳисобот ва KPI-ро вайрон мекунад: марраи
            # расида, ки КАЙ расиданаш номаълум аст, ҳеҷ саволро ҷавоб намедиҳад.
            models.CheckConstraint(
                condition=~models.Q(status="achieved") | models.Q(actual_date__isnull=False),
                name="ck_milestone_achieved_needs_date",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project", "status"]),
            models.Index(fields=["project", "planned_date"]),
        ]

    def __str__(self) -> str:
        return f"{self.code or self.name} ({self.status})"


class TaskDependency(InventoryModel):
    """Вобастагии ду гиреҳи WBS дар як лоиҳа.

    `project` қасдан денормализатсия шудааст: ҳисоби давра ва critical path
    ҳамаи қаторҳои лоиҳаро ЯК запрос мехонанд. Бе ин майдон ҳар бор `JOIN` ба
    ду тарафи вобастагӣ лозим мешуд ва санҷиши cross-project гарон мегардид.
    """

    class DependencyType(models.TextChoices):
        FINISH_TO_START = "finish_to_start", "Finish to start"
        START_TO_START = "start_to_start", "Start to start"
        FINISH_TO_FINISH = "finish_to_finish", "Finish to finish"
        START_TO_FINISH = "start_to_finish", "Start to finish"

    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="construction_dependencies"
    )
    predecessor = models.ForeignKey(
        "construction.WorkBreakdownNode", on_delete=models.CASCADE, related_name="successor_links"
    )
    successor = models.ForeignKey(
        "construction.WorkBreakdownNode", on_delete=models.CASCADE, related_name="predecessor_links"
    )
    dependency_type = models.CharField(
        max_length=20,
        choices=DependencyType.choices,
        default=DependencyType.FINISH_TO_START,
    )
    #: Танаффус (мусбат) ё пешакӣ сар кардан (манфӣ) дар рӯзҳои КОРӢ.
    lag_days = models.IntegerField(default=0)
    notes = models.TextField(blank=True, default="")

    class Meta:
        db_table = "construction_task_dependency"
        ordering = ["project", "predecessor", "successor"]
        constraints = [
            # Ду вобастагии ҳамзамон байни ҳамон ҷуфт (масалан FS ва SS) нақшаро
            # номуайян мекунад — кадомаш ҳукмфармост? Бинобар ин ҷуфт ягона аст.
            models.UniqueConstraint(
                fields=["predecessor", "successor"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_task_dependency_pair",
            ),
            models.CheckConstraint(
                condition=~models.Q(predecessor=models.F("successor")),
                name="ck_task_dependency_not_self",
            ),
            models.CheckConstraint(
                condition=models.Q(lag_days__gte=-MAX_LAG_DAYS, lag_days__lte=MAX_LAG_DAYS),
                name="ck_task_dependency_lag_bounded",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project"]),
            models.Index(fields=["successor"]),
        ]

    def __str__(self) -> str:
        return f"{self.predecessor_id} -{self.dependency_type}-> {self.successor_id}"


class ScheduleBaseline(InventoryModel):
    """Snapshot-и тағйирнопазири нақша бо сабаби ҲАТМӢ.

    Baseline бе сабаб маънои назоратро гум мекунад: пас аз се моҳ ҳеҷ кас ба
    ёд намеорад, ки чаро нақша аз нав гирифта шуд ва лағжиш «нопадид» мешавад.
    Бинобар ин `reason` ҳам дар қабати база ва ҳам дар service ҳатмист.

    Танҳо майдонҳои ҳолати фаъолият тағйирёбандаанд (ниг. `_MUTABLE_FIELDS`);
    санаҳо ва сабаб пас аз сохтан қулф мешаванд.
    """

    #: Майдонҳое, ки пас аз сохтан иваз шуда метавонанд. Ҳамааш ба «фаъол ё не»
    #: ва ба хизматрасонии сатр тааллуқ доранд, на ба худи snapshot.
    _MUTABLE_FIELDS = frozenset(
        {
            "is_active",
            "superseded_at",
            "row_version",
            "updated_at",
            "updated_by",
            "deleted_at",
            "deleted_by",
        }
    )

    schedule = models.ForeignKey(
        ConstructionSchedule, on_delete=models.CASCADE, related_name="baselines"
    )
    name = models.CharField(max_length=255)
    reason = models.TextField()
    is_active = models.BooleanField(default=True)
    captured_at = models.DateTimeField(default=timezone.now)
    captured_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    entry_count = models.PositiveIntegerField(default=0)
    superseded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "construction_schedule_baseline"
        ordering = ["-captured_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["schedule"],
                condition=models.Q(is_active=True, deleted_at__isnull=True),
                name="uq_schedule_baseline_active",
            ),
            models.CheckConstraint(
                condition=~models.Q(reason=""),
                name="ck_schedule_baseline_reason_required",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "schedule", "-captured_at"]),
        ]

    def save(self, *args: Any, **kwargs: Any) -> None:
        if not self._state.adding:
            fields = kwargs.get("update_fields")
            # `update_fields=None` маънои «ҳамаи майдонҳоро нав кун»-ро дорад —
            # маҳз ҳамон роҳест, ки snapshot-ро хомӯшона аз нав менавишт.
            if fields is None or not set(fields).issubset(self._MUTABLE_FIELDS):
                raise DjangoValidationError(
                    "ScheduleBaseline snapshot-и тағйирнопазир аст — танҳо ҳолати "
                    "фаъолият иваз мешавад."
                )
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.name} ({self.captured_at:%Y-%m-%d})"


class ScheduleBaselineEntry(TenantOwnedModel):
    """Сатри snapshot — append-only, бо номи гиреҳ дар лаҳзаи гирифтан.

    `node_code`/`node_name` қасдан нусхабардорӣ мешаванд: агар гиреҳ баъд номашро
    иваз кунад ё нест шавад, гузориши муқоиса бояд ҳамон чизеро нишон диҳад, ки
    дар лаҳзаи baseline буд — вагарна таърих аз рӯи ҳозира аз нав навишта мешуд.
    """

    baseline = models.ForeignKey(ScheduleBaseline, on_delete=models.CASCADE, related_name="entries")
    node = models.ForeignKey(
        "construction.WorkBreakdownNode",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    node_code = models.CharField(max_length=64)
    node_name = models.CharField(max_length=255)
    planned_start = models.DateField(null=True, blank=True)
    planned_end = models.DateField(null=True, blank=True)
    deadline = models.DateField(null=True, blank=True)
    duration_days = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "construction_schedule_baseline_entry"
        ordering = ["baseline", "node_code"]
        constraints = [
            models.UniqueConstraint(
                fields=["baseline", "node_code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_schedule_baseline_entry_node",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "baseline"]),
        ]

    def save(self, *args: Any, **kwargs: Any) -> None:
        if not self._state.adding:
            raise DjangoValidationError("ScheduleBaselineEntry append-only аст — update манъ.")
        super().save(*args, **kwargs)

    def delete(self, *args: Any, **kwargs: Any) -> Any:
        raise DjangoValidationError("ScheduleBaselineEntry append-only аст — delete манъ.")

    def __str__(self) -> str:
        return f"{self.node_code}@{self.baseline_id}"
