"""Модели асосии идоракунии сохтмон (Phase 5.1).

*** ЧАРО МОДЕЛИ «PHASE»-И НАВ СОХТА НАМЕШАВАД ***

`apps.projects.models.ConstructionStage` АЛЛАКАЙ вуҷуд дорад ва lifecycle-и
сатҳи болои лоиҳаро идора мекунад (sequence, санаҳо, progress_percent, status,
responsible_user) бо views ва router-и худ. Такрори он ду манбаи ҳақиқат
месохт. Ба ҷои он `WorkBreakdownNode` ба он ҳамчун волидайни ИХТИЁРӢ истинод
мекунад:

    Project (мавҷуда)
      └── ConstructionStage (мавҷуда, ламс намешавад)
            └── WorkBreakdownNode (ин ҷо, дарахти self-referencing)
                  └── ConstructionTask (5.3)

*** ЧАРО ҶОЙГИРШАВӢ МОДЕЛИ ҶУДОГОНА АСТ ***

Кор метавонад ба лоиҳа, бино, блок, вуруд, ошёна, воҳид ё минтақаи озод
пайваст шавад. Гузоштани ҳафт FK-и nullable дар ҲАР модели домен маънои он
буд, ки қоидаи «ҳамаи инҳо ба ҲАМОН лоиҳа тааллуқ доранд» дар ҳафт ҷо аз нав
навишта мешавад — маҳз ҳамон камбудӣ, ки дар Phase 4 нархи пинҳонро ба шаш
ҷои мустақил бароварда буд. Ин ҷо валидатсия ЯК ҷо аст:
`ConstructionLocation.clean()`.
"""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.common.domain import InventoryModel
from apps.common.models import TenantOwnedModel, VersionedModel

#: Умқи ҳадди аксари дарахти WBS. Маҳдудият қасдан аст: рекурсияи беохир ҳам
#: пурсишро мекушад, ҳам UI-ро. Чор сатҳ (phase → category → work package →
#: sub-package) барои сохтмони манзил кофист.
MAX_WBS_DEPTH = 6


class WorkBreakdownNode(InventoryModel):
    """Гиреҳи дарахти WBS — сохтори кории лоиҳа.

    Дарахт self-referencing аст, вале `path` ва `depth` кэши денормализатсия
    доранд, то пурсиши «ҳамаи наслҳо» ЯК запрос бошад, на рекурсия. `path`
    рӯйхати UUID-ҳои волидайн бо `/` аст, масалан
    `"/a1b2.../c3d4..."` — префиксӣ ҷустуҷӯ индекс мегирад.
    """

    class NodeType(models.TextChoices):
        PHASE = "phase", "Phase"
        CATEGORY = "category", "Category"
        WORK_PACKAGE = "work_package", "Work package"
        MILESTONE_GROUP = "milestone_group", "Milestone group"

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        ACTIVE = "active", "Active"
        COMPLETED = "completed", "Completed"
        ARCHIVED = "archived", "Archived"

    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="wbs_nodes"
    )
    #: Пайванди ИХТИЁРӢ ба lifecycle-и мавҷудаи сатҳи боло. Ҳатман nullable:
    #: лоиҳа метавонад WBS дошта бошад, вале марҳилаҳои расмӣ надошта бошад.
    stage = models.ForeignKey(
        "projects.ConstructionStage",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="wbs_nodes",
    )
    parent = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.PROTECT, related_name="children"
    )
    #: Кэши денормализатсия — ниг. docstring-и синф.
    path = models.CharField(max_length=512, blank=True, default="", db_index=True)
    depth = models.PositiveSmallIntegerField(default=0)

    node_type = models.CharField(
        max_length=20, choices=NodeType.choices, default=NodeType.WORK_PACKAGE
    )
    code = models.CharField(max_length=64)
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    sort_order = models.PositiveIntegerField(default=0)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)

    #: Вазни гиреҳ дар ҷамъбасти пешрафти волидайн. Пешфарз 1 = ҳамаи
    #: фарзандон баробар. Decimal, на float — ҳисоби пешрафт бояд такроршаванда
    #: бошад.
    weight = models.DecimalField(max_digits=10, decimal_places=4, default=1)
    responsible_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "construction_wbs_node"
        ordering = ["project", "path", "sort_order", "code"]
        constraints = [
            # Коди гиреҳ дар доираи ЛОИҲА ягона аст (на дар доираи волидайн):
            # ҳангоми ҷойивазкунӣ код бетағйир мемонад ва истинодҳои беруна
            # (ҳисобот, ҳуҷҷат) нашикананд.
            models.UniqueConstraint(
                fields=["project", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_wbs_project_code",
            ),
            models.CheckConstraint(
                condition=models.Q(depth__lte=MAX_WBS_DEPTH),
                name="ck_wbs_depth_bounded",
            ),
            models.CheckConstraint(
                condition=models.Q(weight__gt=0),
                name="ck_wbs_weight_positive",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project", "status"]),
            models.Index(fields=["project", "parent", "sort_order"]),
        ]

    def __str__(self) -> str:
        return f"{self.code} — {self.name}"

    @property
    def ancestor_ids(self) -> list[str]:
        """UUID-ҳои волидайн аз реша то падари бевосита."""
        return [part for part in self.path.split("/") if part]


class ConstructionLocation(InventoryModel):
    """Ҷойгиршавии кор — ЯГОНА ҷои валидатсияи «ҳамаи инҳо як лоиҳа».

    Ҳар кор (вазифа, санҷиш, нуқс, ҳуҷҷат) ба ҳамин модел ишора мекунад, на ба
    ҳафт FK-и парокандаи худ.
    """

    class Kind(models.TextChoices):
        PROJECT = "project", "Project"
        BUILDING = "building", "Building"
        BLOCK = "block", "Block"
        ENTRANCE = "entrance", "Entrance"
        FLOOR = "floor", "Floor"
        UNIT = "unit", "Unit"
        ZONE = "zone", "Custom zone"

    class Zone(models.TextChoices):
        SITE = "site", "Site"
        FOUNDATION = "foundation", "Foundation"
        ROOF = "roof", "Roof"
        FACADE = "facade", "Facade"
        YARD = "yard", "Yard"
        PARKING = "parking", "Parking"
        TECHNICAL_ROOM = "technical_room", "Technical room"
        OTHER = "other", "Other"

    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="construction_locations"
    )
    kind = models.CharField(max_length=20, choices=Kind.choices)

    building = models.ForeignKey(
        "properties.Building", null=True, blank=True, on_delete=models.CASCADE, related_name="+"
    )
    block = models.ForeignKey(
        "properties.Block", null=True, blank=True, on_delete=models.CASCADE, related_name="+"
    )
    entrance = models.ForeignKey(
        "properties.Entrance", null=True, blank=True, on_delete=models.CASCADE, related_name="+"
    )
    floor = models.ForeignKey(
        "properties.Floor", null=True, blank=True, on_delete=models.CASCADE, related_name="+"
    )
    unit = models.ForeignKey(
        "properties.Unit", null=True, blank=True, on_delete=models.CASCADE, related_name="+"
    )
    zone = models.CharField(max_length=20, choices=Zone.choices, blank=True, default="")

    #: Нишонаи хондашаванда, ки дар UI ва ҳисобот меравад (масалан
    #: «Блоки A / ошёнаи 3»). Дар қабати service сохта мешавад, то ҳар
    #: истеъмолкунанда онро аз нав насозад.
    label = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "construction_location"
        ordering = ["project", "kind", "label"]
        constraints = [
            # Ҳар навъ маҳз ЯК истиноди мувофиқ талаб мекунад. Бе ин
            # маҳдудият сатре сохта мешуд, ки `kind="floor"` дорад, вале
            # `floor` холист — ва ҳар истеъмолкунанда бояд инро худаш санҷад.
            models.CheckConstraint(
                condition=(
                    models.Q(
                        kind="project", building__isnull=True, floor__isnull=True, unit__isnull=True
                    )
                    | models.Q(kind="building", building__isnull=False)
                    | models.Q(kind="block", block__isnull=False)
                    | models.Q(kind="entrance", entrance__isnull=False)
                    | models.Q(kind="floor", floor__isnull=False)
                    | models.Q(kind="unit", unit__isnull=False)
                    | models.Q(kind="zone")
                ),
                name="ck_location_kind_target",
            ),
            models.CheckConstraint(
                condition=~models.Q(kind="zone") | ~models.Q(zone=""),
                name="ck_location_zone_required",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project", "kind"]),
        ]

    def __str__(self) -> str:
        return self.label or f"{self.kind}:{self.pk}"


class ConstructionRoleAssignment(InventoryModel):
    """Кӣ дар ин лоиҳа кадом нақши сохтмонро дорад.

    Ин ҷои нақши ГЛОБАЛИИ корбарро намегирад (он дар `memberships` аст) —
    ин ҷо масъулияти лоиҳавӣ сабт мешавад, то «кӣ барои чӣ ҷавобгар аст»
    дар ҳисобот ҷавоб дошта бошад.
    """

    class Role(models.TextChoices):
        PROJECT_MANAGER = "project_manager", "Project manager"
        SITE_MANAGER = "site_manager", "Site manager"
        FOREMAN = "foreman", "Foreman"
        ENGINEER = "engineer", "Engineer"
        QUALITY_INSPECTOR = "quality_inspector", "Quality inspector"
        SAFETY_OFFICER = "safety_officer", "Safety officer"
        DOCUMENT_CONTROLLER = "document_controller", "Document controller"
        CONTRACTOR = "contractor", "Contractor"

    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="construction_roles"
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="construction_roles"
    )
    role = models.CharField(max_length=32, choices=Role.choices)
    #: Маҳдудкунии ихтиёрӣ ба як қисми лоиҳа (масалан прораби блоки A).
    location = models.ForeignKey(
        ConstructionLocation, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    is_primary = models.BooleanField(default=False)
    assigned_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "construction_role_assignment"
        ordering = ["project", "role", "-is_primary"]
        constraints = [
            models.UniqueConstraint(
                fields=["project", "user", "role"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_construction_role_unique",
            ),
            # Дар як лоиҳа барои ҳар нақш танҳо ЯК масъули асосӣ.
            models.UniqueConstraint(
                fields=["project", "role"],
                condition=models.Q(is_primary=True, deleted_at__isnull=True),
                name="uq_construction_role_primary",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.project_id}:{self.role}:{self.user_id}"


class ConstructionStatusHistory(TenantOwnedModel):
    """Таърихи append-only барои ҳар гузариши ҳолат дар модули сохтмон.

    Ҳамон намунаи `apps.properties.models._AppendOnlyModel`: сатр пас аз сохтан
    ҳеҷ гоҳ тағйир намеёбад ва нест карда намешавад. Ин ҷадвали ЯГОНА барои
    ҳамаи домен аст (вазифа, ҳисобот, санҷиш, нуқс, ҳуҷҷат), то пурсиши
    таърихи ягона (timeline) як `UNION` набошад.
    """

    entity_type = models.CharField(max_length=32)
    entity_id = models.UUIDField()
    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="construction_history"
    )
    from_status = models.CharField(max_length=32, blank=True, default="")
    to_status = models.CharField(max_length=32)
    reason = models.TextField(blank=True, default="")
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    occurred_at = models.DateTimeField(auto_now_add=True, db_index=True)
    metadata = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "construction_status_history"
        ordering = ["-occurred_at"]
        indexes = [
            models.Index(fields=["company", "entity_type", "entity_id"]),
            models.Index(fields=["project", "-occurred_at"]),
        ]

    def save(self, *args, **kwargs):  # type: ignore[no-untyped-def]
        if not self._state.adding:
            raise ValueError("ConstructionStatusHistory append-only аст — update манъ.")
        return super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):  # type: ignore[no-untyped-def]
        raise ValueError("ConstructionStatusHistory append-only аст — delete манъ.")

    def __str__(self) -> str:
        return f"{self.entity_type}:{self.entity_id} → {self.to_status}"


class ConstructionProjectSettings(TenantOwnedModel, VersionedModel):
    """Танзимоти модули сохтмон барои як лоиҳа.

    Ин ҷо на «танзимоти зебоӣ», балки қоидаҳое, ки рафтори service-ро иваз
    мекунанд: тақвими корӣ, сиёсати ҳисоботи рӯзона ва усули ҷамъи пешрафт.
    """

    class ProgressMethod(models.TextChoices):
        #: Ҳамаи фарзандон вазни баробар доранд.
        EQUAL = "equal", "Equal weight"
        #: Вазн аз `WorkBreakdownNode.weight` гирифта мешавад.
        WEIGHTED = "weighted", "Configured weight"
        #: Вазн аз миқдори нақшавии ченкунӣ.
        QUANTITY = "quantity", "Quantity weight"

    project = models.OneToOneField(
        "projects.Project", on_delete=models.CASCADE, related_name="construction_settings"
    )
    #: Рӯзҳои корӣ ҳамчун ниқоб: 0=душанбе … 6=якшанбе.
    working_days = models.JSONField(default=list, blank=True)
    timezone = models.CharField(max_length=64, blank=True, default="")
    daily_report_required = models.BooleanField(default=True)
    #: Ҳисоботи рӯзона барои санаи оянда манъ аст, магар ин ки ин ҷо иҷозат.
    allow_future_daily_report = models.BooleanField(default=False)
    progress_method = models.CharField(
        max_length=20, choices=ProgressMethod.choices, default=ProgressMethod.EQUAL
    )
    #: Пас аз ин шумораи рӯз бе навсозӣ пешрафт «кӯҳна» ҳисоб мешавад.
    stale_progress_days = models.PositiveSmallIntegerField(default=7)

    class Meta:
        db_table = "construction_project_settings"
        constraints = [
            models.CheckConstraint(
                condition=models.Q(stale_progress_days__gte=1),
                name="ck_construction_stale_days_positive",
            ),
        ]

    def __str__(self) -> str:
        return f"construction-settings:{self.project_id}"


# =============================================================================
# BARREL — моделҳои домен
#
# *** ЧАРО ИН СЕГМЕНТ ДАР ОХИРИ ФАЙЛ АСТ ***
#
# Django моделро танҳо вақте мебинад, ки модули он ҳангоми бор шудани app
# import шавад. Ҳар домени Phase 5 файли `models_<домен>.py`-и худро дорад
# (то ҳашт агент дар як файл бархӯрд накунанд), вале бе ин ҷамъбаст ҳеҷ
# кадоми онҳо ба реестр намеафтад: `manage.py check` сабз мемонад,
# `makemigrations` «No changes» мегӯяд ва ҳар тест дар сохтани базаи тест
# меафтад — хатои хомӯше, ки сабабашро дар қабати худи модел ҷустуҷӯ мекунӣ.
#
# Import дар ОХИР меистад, зеро модулҳои домен аз моделҳои болои ҳамин файл
# (`WorkBreakdownNode`, `ConstructionLocation`) мерос мегиранд.
# `ruff` барои `E402`/`F401` дар ин ҷо қасдан хомӯш карда мешавад.
# =============================================================================

from .models_daily import *  # noqa: E402,F403
from .models_defect import *  # noqa: E402,F403

# `DocumentApprovalDecision` қасдан бо ин ном аст: `models_inspection` низ
# enum-и `ApprovalDecision` дорад ва `import *` яке аз онҳоро хомӯшона мепӯшонд
# (mypy инро ҳамчун `Incompatible import` мегирифт). Ду домен ду қарори гуногун
# доранд, бинобар ин ду номи ошкоро.
from .models_document import *  # noqa: E402,F403
from .models_inspection import *  # noqa: E402,F403
from .models_progress import *  # noqa: E402,F403
from .models_schedule import *  # noqa: E402,F403
from .models_task import *  # noqa: E402,F403
from .models_template import *  # noqa: E402,F403
