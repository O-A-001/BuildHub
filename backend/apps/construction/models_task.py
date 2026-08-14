"""Модели вазифаҳои сохтмон ва рӯйхати санҷиш (Phase 5.3).

*** ЧАРО ИН ФАЙЛ АЗ ``models.py`` ЧИЗЕ IMPORT НАМЕКУНАД ***

``models.py`` барои ин модул barrel аст — оркестратор дар он сатри
``from .models_task import ...`` илова мекунад. Агар ин ҷо ``from .models import
WorkBreakdownNode`` мебуд, ҳалқаи import ҳосил мешуд ва app умуман бор
намешуд. Барои ҳамин ҳамаи истинодҳо ҳамчун САТР (``"construction.X"``)
навишта шудаанд — Django онҳоро дертар, вақти пур шудани реестр ҳал мекунад.

*** ЧАРО ``responsible_user`` ВА ``ConstructionTaskAssignee`` ҲАР ДУ ҲАСТАНД ***

Инҳо ду чизи гуногунанд ва якҷоя кардани онҳо ҳамеша яке аз дуро мекушад:

* ``responsible_user`` — ЯГОНА шахси ҷавобгар. Саволи «кӣ ҷавоб медиҳад» бояд
  ҳамеша ЯК ном дошта бошад, вагарна ҳангоми таъхир ҳама ба ҳам ишора мекунанд;
* ``ConstructionTaskAssignee`` — бригадае, ки воқеан кор мекунад (метавонад
  панҷ нафар бошад).

Агар танҳо FK мебуд, бригада ба як нафар маҳдуд мешуд; агар танҳо M2M мебуд,
ҷавобгарӣ гум мешуд.

*** ЧАРО ``blocked_reason`` ВА ``cancel_reason`` ДУ СУТУНИ ҶУДОГОНАНД ***

Вазифа метавонад баста шавад, боз кушода шавад ва баъд бекор шавад. Бо ЯК
сутуни ``reason`` сабаби бастан ҳангоми бекоркунӣ рӯйпӯш мешуд ва таҳлили
«чаро корҳо меистанд» маълумоти худро гум мекард. Матни пурраи ҳар гузариш
дар ``ConstructionStatusHistory`` мемонад; ин ду сутун ҳолати ҶОРИРО барои
рӯйхат ва филтр нигоҳ медоранд, то ҷадвал барои ҳар сатр ба таърих нагардад.
"""

from __future__ import annotations

from decimal import Decimal

from django.conf import settings
from django.db import models

from apps.common.domain import InventoryModel
from apps.common.models import TenantOwnedModel

__all__ = [
    "ConstructionTask",
    "ConstructionTaskAssignee",
    "ConstructionTaskAttachment",
    "ConstructionTaskChecklistItem",
    "ConstructionTaskComment",
    "TaskFollower",
]

#: Дарозии ҳадди аксари матни шарҳ. Маҳдудият дар МОДЕЛ нест (``TextField``),
#: балки дар қабати service — то паёми хатои фаҳмо диҳад, на буриши хомӯш.
MAX_COMMENT_LENGTH = 4000


class ConstructionTask(InventoryModel):
    """Воҳиди кории сохтмон — чизе, ки ба одам таъин мешавад ва ҳолат дорад.

    Вазифа ҳамеша ба лоиҳа тааллуқ дорад; гиреҳи WBS ва ҷойгиршавӣ ИХТИЁРӢ
    мемонанд, зеро дар оғози лоиҳа кор аксаран пеш аз тайёр шудани дарахти
    пурра сабт мешавад — талаби ҳатмии WBS одамонро маҷбур мекард гиреҳи
    «дигар»-и қалбакӣ созанд.
    """

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PLANNED = "planned", "Planned"
        READY = "ready", "Ready"
        IN_PROGRESS = "in_progress", "In progress"
        BLOCKED = "blocked", "Blocked"
        ON_HOLD = "on_hold", "On hold"
        COMPLETED = "completed", "Completed"
        VERIFIED = "verified", "Verified"
        CANCELLED = "cancelled", "Cancelled"

    class Priority(models.TextChoices):
        LOW = "low", "Low"
        NORMAL = "normal", "Normal"
        HIGH = "high", "High"
        URGENT = "urgent", "Urgent"

    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="construction_tasks"
    )
    # ``PROTECT``: гиреҳи WBS-и дорои вазифа набояд хомӯшона нест шавад —
    # вагарна кори сабтшуда бе контексти сохтори лоиҳа мемонад.
    wbs_node = models.ForeignKey(
        "construction.WorkBreakdownNode",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="tasks",
    )
    location = models.ForeignKey(
        "construction.ConstructionLocation",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="tasks",
    )

    title = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)
    priority = models.CharField(max_length=10, choices=Priority.choices, default=Priority.NORMAL)

    planned_start_date = models.DateField(null=True, blank=True)
    planned_end_date = models.DateField(null=True, blank=True)
    actual_start_date = models.DateField(null=True, blank=True)
    actual_end_date = models.DateField(null=True, blank=True)

    #: Фоиз ҳамеша ``Decimal`` аст, на ``float``: ҷамъбасти пешрафти лоиҳа аз
    #: ҳамин қиматҳо ҳисоб мешавад ва хатои дуӣ дар ҳисобот ғайри қобили
    #: шарҳ мебуд.
    progress_percent = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("0.00"))
    responsible_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    estimated_hours = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True)

    blocked_reason = models.TextField(blank=True, default="")
    cancel_reason = models.TextField(blank=True, default="")

    #: Вобастагии кор: ин вазифа то анҷоми ҳамаи ``predecessors`` оғоз намешавад.
    #: ``symmetrical=False`` ҳатмист — «A пеш аз B» маънои «B пеш аз A»-ро
    #: надорад.
    #:
    #: *** ЧАРО НОМИ ҶАДВАЛ `construction_task_dependency` НЕСТ ***
    #: `models_schedule.TaskDependency` (5.2) маҳз ҳамон номро мегирад ва
    #: он модели КАНОНИКИИ вобастагист: он навъ (`finish_to_start` ва ғайра),
    #: `lag_days` ва санҷиши давраи сатҳи лоиҳа дорад. Ин ҷо вобастагии
    #: СОДДАИ вазифа ба вазифа аст, бинобар ин ҷадвали ҷудогона мегирад.
    #: Бе ин фарқият Django бо `fields.E340` меафтод.
    predecessors = models.ManyToManyField(
        "self",
        symmetrical=False,
        blank=True,
        related_name="successors",
        db_table="construction_task_predecessor",
    )

    #: Вақти ВОҚЕИИ оғоз/анҷом бо минтақаи вақт — сана танҳо барои ҳисобот аст,
    #: вале «кай маҳз» барои таҳқиқи ҳодиса лозим мешавад.
    started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    completed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    verified_at = models.DateTimeField(null=True, blank=True)
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "construction_task"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(progress_percent__gte=0) & models.Q(progress_percent__lte=100),
                name="ck_task_progress_range",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(planned_start_date__isnull=True)
                    | models.Q(planned_end_date__isnull=True)
                    | models.Q(planned_end_date__gte=models.F("planned_start_date"))
                ),
                name="ck_task_planned_date_order",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(actual_start_date__isnull=True)
                    | models.Q(actual_end_date__isnull=True)
                    | models.Q(actual_end_date__gte=models.F("actual_start_date"))
                ),
                name="ck_task_actual_date_order",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(estimated_hours__isnull=True) | models.Q(estimated_hours__gte=0)
                ),
                name="ck_task_estimated_hours_non_negative",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project", "status"]),
            models.Index(fields=["company", "responsible_user", "status"]),
            models.Index(fields=["project", "wbs_node"]),
            # Пурсиши гармтарини ҷадвали кор: «чӣ дер мемонад» — филтр аз рӯи
            # ҳолат + мӯҳлат, бинобар ин индекси таркибӣ, на ду индекси алоҳида.
            models.Index(fields=["company", "status", "planned_end_date"]),
            # Синхронизатсияи инкременталии ``/api/ext/v1/construction/tasks/``:
            # ``?updated_since=`` + тартиби курсорӣ ``(-updated_at, -id)``.
            models.Index(fields=["company", "updated_at"], name="idx_task_company_updated"),
        ]

    def __str__(self) -> str:
        return f"{self.title} [{self.status}]"

    @property
    def is_terminal(self) -> bool:
        """Ҳолати хотимавӣ — танҳо бозкушоии ошкоро аз он мебарояд."""
        return self.status in (self.Status.VERIFIED, self.Status.CANCELLED)


class ConstructionTaskAssignee(TenantOwnedModel):
    """Иҷрокунандаи вазифа — сатри пайванд байни вазифа ва корбар.

    Сатр soft-delete мешавад (на ҳазфи ҷисмонӣ), бинобар ин «кӣ кай дар
    бригада буд» баъд аз азнавтаъинкунӣ ҳам барқароршаванда мемонад, ва
    маҳдудияти ягонагӣ (танҳо сатрҳои зинда) такроран таъин карданро иҷозат
    медиҳад.
    """

    task = models.ForeignKey(
        ConstructionTask, on_delete=models.CASCADE, related_name="task_assignees"
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="construction_task_roles"
    )
    assigned_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    assigned_at = models.DateTimeField(auto_now_add=True)
    note = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "construction_task_assignee"
        ordering = ["assigned_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["task", "user"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_construction_task_assignee",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "user"]),
        ]

    def __str__(self) -> str:
        return f"assignee:{self.task_id}:{self.user_id}"


class ConstructionTaskChecklistItem(TenantOwnedModel):
    """Банди рӯйхати санҷиш — дарвозаи хотимаи вазифа.

    ``is_required`` маънои дарвозаро дорад: вазифа то пур шудани ҳамаи бандҳои
    ҳатмӣ ба ``completed`` намегузарад. Бандҳои ғайриҳатмӣ хотимаро НАМЕбанданд
    — маҳз барои ҳамин ду навъ ҷудо шудаанд, вагарна прораб банди ёддоштиро
    барои гузаштани дарвоза «пур» мекард ва рӯйхат маънои худро гум мекард.
    """

    task = models.ForeignKey(
        ConstructionTask, on_delete=models.CASCADE, related_name="checklist_items"
    )
    #: Тартиб бе маҳдудияти ягонагӣ: азнавҷобаҷокунии рӯйхат бо сутуни ягона
    #: ду марҳила (қиматҳои муваққатӣ) талаб мекард, вале фоидаи амалӣ намедод.
    position = models.PositiveIntegerField(default=0)
    text = models.CharField(max_length=500)
    is_required = models.BooleanField(default=False)
    is_completed = models.BooleanField(default=False)
    completed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    completed_at = models.DateTimeField(null=True, blank=True)
    #: Далели иҷро (сурат/ҳуҷҷат). Ҳамаи файлҳои Phase 5 private мебошанд.
    evidence = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    note = models.CharField(max_length=500, blank=True, default="")

    class Meta:
        db_table = "construction_task_checklist_item"
        ordering = ["position", "created_at"]
        constraints = [
            # «Пуршуда, вале бе вақт» ҳолати номумкин аст: ҳисоботи «кай пур
            # шуд» бе ин маҳдудият сатрҳои холӣ мегирифт.
            models.CheckConstraint(
                condition=models.Q(is_completed=False) | models.Q(completed_at__isnull=False),
                name="ck_task_checklist_completed_has_time",
            ),
        ]
        indexes = [
            models.Index(fields=["task", "position"]),
            models.Index(fields=["company", "task", "is_required"]),
        ]

    def __str__(self) -> str:
        return f"checklist:{self.task_id}:{self.position}"


class ConstructionTaskComment(TenantOwnedModel):
    """Шарҳи вазифа — МАТНИ СОФ, бе HTML-и озод.

    Матн дар қабати service тоза мешавад (тегҳо бароварда мешаванд, аломатҳои
    хатарнок рад мешаванд), бинобар ин ҳеҷ истеъмолкунанда — на веб, на PDF ва
    на огоҳинома — набояд боз як бор escape кунад. Тозакунӣ дар ҶОИ НАВИШТ аст,
    зеро ҷои хониш даҳҳо аст ва фаромӯш кардани яктои он кофист.
    """

    task = models.ForeignKey(ConstructionTask, on_delete=models.CASCADE, related_name="comments")
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    body = models.TextField()
    is_edited = models.BooleanField(default=False)
    edited_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "construction_task_comment"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["company", "task", "-created_at"]),
        ]

    def __str__(self) -> str:
        return f"comment:{self.task_id}:{self.pk}"


class ConstructionTaskAttachment(TenantOwnedModel):
    """Замимаи вазифа — метаданныеи файли PRIVATE.

    ``PROTECT`` дар ``file``: сатри замима набояд ба файли нестшуда ишора
    кунад. Худи binary дар object storage аст ва ҳеҷ гоҳ ин ҷо намеояд.
    """

    class Kind(models.TextChoices):
        PHOTO = "photo", "Photo"
        DOCUMENT = "document", "Document"
        DRAWING = "drawing", "Drawing"
        OTHER = "other", "Other"

    task = models.ForeignKey(ConstructionTask, on_delete=models.CASCADE, related_name="attachments")
    file = models.ForeignKey("files.FileObject", on_delete=models.PROTECT, related_name="+")
    kind = models.CharField(max_length=20, choices=Kind.choices, default=Kind.PHOTO)
    caption = models.CharField(max_length=300, blank=True, default="")
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "construction_task_attachment"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["company", "task"]),
        ]

    def __str__(self) -> str:
        return f"attachment:{self.task_id}:{self.kind}"


class TaskFollower(TenantOwnedModel):
    """Нозири вазифа — огоҳинома мегирад, вале ӯҳдадорӣ надорад.

    Ҷудо аз ``ConstructionTaskAssignee`` қасдан: сардори объект мехоҳад
    даҳҳо вазифаро пайгирӣ кунад, вале ҳеҷ яке аз онҳо набояд дар рӯйхати
    «кори ман» пайдо шавад. Якҷоя кардани ин ду ҳамеша яке аз ду рӯйхатро
    бемаъно мекард.
    """

    task = models.ForeignKey(ConstructionTask, on_delete=models.CASCADE, related_name="followers")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="construction_task_follows"
    )
    added_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "construction_task_follower"
        ordering = ["created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["task", "user"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_construction_task_follower",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "user"]),
        ]

    def __str__(self) -> str:
        return f"follower:{self.task_id}:{self.user_id}"
