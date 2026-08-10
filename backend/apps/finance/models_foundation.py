"""Пойдевори модули молия (Phase 7.1): танзимот, кодҳои хароҷот ва давраҳо.

*** ЧАРО ЧОР ДОМЕН ДАР ЯК ФАЙЛ ***

Ҳамаашон «инфраструктураи» молияанд, на ҳуҷҷатҳои он: танзимоти ширкат,
таснифоти хароҷот (`CostCategory`/`CostCode`), маркази хароҷот ва тақвими
молиявӣ. Ҳуҷҷатҳои воқеӣ (буҷет, смета, шартнома, ҳисобнома, пардохт) дар
мавҷҳои баъдӣ меоянд ва ҲАМААШОН маҳз ба ҳамин чор механизм такя мекунанд —
бинобар ин пойдевор дар як ҷо, то вобастагӣ яктарафа монад:
ҳуҷҷат -> пойдевор, ҳеҷ гоҳ баръакс.

*** ЧАРО ҲАМАИ МОДЕЛҲО АЗ ``InventoryModel`` МЕРОС МЕГИРАНД ***

Ҳар сатри молиявӣ tenant, `row_version` (қулфи оптимистӣ), soft-delete ва
`created_by`/`updated_by` мехоҳад. Ин қарордоди Phase 1–6 аст ва такрори он
дар молия ба ду хели «сатри версиядор» мубаддал мешуд.

*** ПУЛ ***

Ҳар маблағ ``DecimalField(16, 2)`` + ``currency`` аст, ҳар миқдор
``DecimalField(16, 3)``. ``float`` дар модули молия ҲЕҶ ҶО нест: ҷамъи
ҳазор сатр дар ду мошин ду натиҷа медод.
"""

from __future__ import annotations

from decimal import Decimal

from django.db import models

from apps.common.domain import InventoryModel

__all__ = [
    "MAX_COST_CODE_DEPTH",
    "CostCategory",
    "CostCenter",
    "CostCode",
    "FinanceSettings",
    "FinancialPeriod",
]

#: Умқи ҳадди аксари дарахти кодҳои хароҷот (реша = 0).
#:
#: 【ЧАРО МАҲДУДИЯТ】 план-факти хароҷот дар ҳар сатҳ ҷамъбаст мешавад; дарахти
#: беохир ҳам ҷамъбастро ба рекурсияи бе интиҳо мубаддал мекунад, ҳам ҳисоботро
#: барои одам нахонданӣ. Панҷ сатҳ (боб → зербоб → гурӯҳ → код → зеркод) барои
#: сохтмон кофист.
MAX_COST_CODE_DEPTH = 5


class FinanceSettings(InventoryModel):
    """Танзимоти молиявии ширкат — singleton дар доираи tenant.

    【ЧАРО ``OneToOneField``】 ҳамон сабабе, ки дар ``ProcurementSettings``:
    singleton будан дар сатҳи БАЗА кафолат мешавад. Ду сатри танзимот маънои
    ду ҳақиқати гуногуни tolerance ва «буҷетро баста нигоҳ дор»-ро медод, ва
    кадомашон амал мекунад аз тартиби тасодуфии `first()` вобаста мешуд.
    """

    company = models.OneToOneField(
        "companies.Company",
        on_delete=models.CASCADE,
        related_name="finance_settings",
    )
    #: Асъори пешфарзи ҳуҷҷатҳои нави молиявӣ. ISO 4217, се ҳарфи калон.
    default_currency = models.CharField(max_length=3, default="TJS")
    #: Фарқи иҷозатшуда байни ҳисобнома ва фармоиш/қабул (мутобиқати сеҷониба).
    #: 0 маънои «ҳар тафовут рад мешавад» дорад.
    invoice_tolerance_percent = models.DecimalField(
        max_digits=5, decimal_places=2, default=Decimal("0.00")
    )
    #: Оё муаллифи ҳуҷҷат худаш онро тасдиқ карда метавонад. Пешфарз НЕ.
    self_approval_allowed = models.BooleanField(default=False)
    #: Оё ҳисобнома бе фармоиши харид қабул мешавад.
    require_po_for_invoice = models.BooleanField(default=False)
    #: Агар True — ӯҳдадории аз буҷет зиёд РАД мешавад (на танҳо огоҳӣ).
    budget_overrun_block = models.BooleanField(default=False)

    class Meta:
        db_table = "finance_settings"
        verbose_name = "Finance settings"
        verbose_name_plural = "Finance settings"
        constraints = [
            models.CheckConstraint(
                condition=models.Q(
                    invoice_tolerance_percent__gte=0,
                    invoice_tolerance_percent__lte=100,
                ),
                name="ck_finance_settings_tolerance_pct",
            ),
        ]

    def __str__(self) -> str:
        return f"FinanceSettings({self.company_id})"


class CostCategory(InventoryModel):
    """Таснифи ИҚТИСОДИИ хароҷот: мавод, музд, техника, зерпудрат…

    【ЧАРО МОДЕЛ, НА ``TextChoices``】 категория ба ҳисоботи идоракунӣ ва ба
    хариташ бо нақшаи ҳисобҳои бухгалтерӣ меравад ва аз ширкат ба ширкат фарқ
    мекунад. Enum-и сахткодшуда ҳар тағйирро ба migration мубаддал мекард ва
    ширкатро маҷбур месохт таснифи худро ба рӯйхати мо ғунҷонад. ``kind`` вале
    enum МЕМОНАД: ҳисоботи типӣ («ҳиссаи музд дар хароҷот») ба маҷмӯи ПӮШИДАИ
    навъҳо такя мекунад.
    """

    class Kind(models.TextChoices):
        MATERIAL = "material", "Material"
        LABOR = "labor", "Labor"
        EQUIPMENT = "equipment", "Equipment"
        SUBCONTRACT = "subcontract", "Subcontract"
        PROFESSIONAL_SERVICE = "professional_service", "Professional service"
        PERMIT = "permit", "Permit"
        OVERHEAD = "overhead", "Overhead"
        OTHER = "other", "Other"

    code = models.CharField(max_length=32)
    name = models.CharField(max_length=255)
    kind = models.CharField(max_length=32, choices=Kind.choices, default=Kind.OTHER)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "finance_cost_category"
        ordering = ["code"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_finance_cost_category_company_code",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "kind"]),
            models.Index(fields=["company", "is_active"]),
        ]

    def __str__(self) -> str:
        return f"{self.code} — {self.name}"


class CostCode(InventoryModel):
    """Коди хароҷот — дарахти self-referencing бо умқи ≤ ``MAX_COST_CODE_DEPTH``.

    Ин сутуни фақории ҳамаи ҳисобҳои план-факт аст: буҷет, смета, ӯҳдадорӣ,
    ҳисобнома ва хароҷоти воқеӣ ҳамаашон ба ҳамин код часпида, дар ҳамин
    дарахт ҷамъбаст мешаванд.

    【ЧАРО ``path``/``depth`` КЭШ МЕШАВАНД】 бар хилофи ``MaterialCategory``
    (даҳҳо сатр) дарахти кодҳои хароҷот дар ширкати воқеӣ садҳо-ҳазорҳо сатр
    мешавад ва «ҳамаи наслони ин боб» пурсиши ҲАРРӮЗАи ҳисобот аст. Бо
    ``path`` он ЯК ``LIKE 'prefix%'`` мешавад, бе он — рекурсия бо як SELECT
    дар ҳар зина. ``path`` занҷири UUID-и волидайн бо `/` аст, ҳар сегмент
    маҳз 36 аломат, бинобар ин ҷустуҷӯи префиксӣ ҳеҷ гоҳ коди бегонаро
    намегирад.

    【ЧАРО ``parent`` бо ``PROTECT``】 ҳазфи ҷисмонии волидайн зердарахтро
    ятим мекард; роҳи ягонаи «хориҷ кардани» код бойгонист.
    """

    parent = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.PROTECT, related_name="children"
    )
    code = models.CharField(max_length=64)
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    #: Таснифи иқтисодӣ ИХТИЁРӢ аст: бобҳои болоии дарахт аксаран гурӯҳбандии
    #: сохториянд ва навъи иқтисодӣ танҳо дар баргҳо маъно пайдо мекунад.
    category = models.ForeignKey(
        CostCategory,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="cost_codes",
    )
    is_active = models.BooleanField(default=True)
    display_order = models.PositiveIntegerField(default=0)
    #: Кэши денормализатсия — ниг. docstring-и синф. Танҳо
    #: ``services_costcodes`` онҳоро менависад.
    depth = models.PositiveSmallIntegerField(default=0)
    path = models.CharField(max_length=512, blank=True, default="", db_index=True)

    class Meta:
        db_table = "finance_cost_code"
        ordering = ["path", "display_order", "code"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_finance_cost_code_company_code",
            ),
            # Ҳимояи охирини умқ дар сатҳи БАЗА: қабати service онро пеш аз
            # навишт месанҷад, вале импорт ё migration-и оянда метавонад
            # санҷишро гузарад — маҳдудият ба ҳар сатр амал мекунад.
            models.CheckConstraint(
                condition=models.Q(depth__lte=MAX_COST_CODE_DEPTH),
                name="ck_finance_cost_code_depth_bounded",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "parent"]),
            models.Index(fields=["company", "is_active"]),
        ]

    def __str__(self) -> str:
        return f"{self.code} — {self.name}"


class CostCenter(InventoryModel):
    """Маркази хароҷот — «КУҶО»-и хароҷот (код «БАРОИ ЧӢ»-ро мегӯяд).

    Ҳадаф метавонад лоиҳа, бино, блок, ошёна, гиреҳи WBS, вазифа, анбор ё
    шӯъбаи маъмурӣ бошад. Ин модел ЯГОНА ҷоест, ки ин ҳафт роҳро ба як
    ишораи ягона табдил медиҳад — ҳамон нақше, ки ``ConstructionLocation``
    дар Phase 5 бозид. Бе он ҳар ҳуҷҷати молиявӣ ҳафт FK-и nullable-и худро
    мегирифт ва «ин хароҷот ба кадом бино рафт» дар ҳар ҷадвал аз нав ҳал
    мешуд.

    【ДУ ИНВАРИАНТ】
    1. Маҳз ЯК ҳадаф пур мешавад (``ck_cost_center_kind_target``) — сатре, ки
       ҳам бино ҳам анбор дорад, ҷамъбастро дукарата мекард.
    2. Ҳадаф ва ``project`` ба ҲАМОН лоиҳа тааллуқ доранд — санҷиши
       cross-project дар ``services_costcenters`` аст (база гузаштани FK-ро
       ба лоиҳаи бегона намебинад).
    """

    class Kind(models.TextChoices):
        PROJECT = "project", "Project"
        BUILDING = "building", "Building"
        BLOCK = "block", "Block"
        FLOOR = "floor", "Floor"
        WBS = "wbs", "WBS node"
        TASK = "task", "Task"
        WAREHOUSE = "warehouse", "Warehouse"
        DEPARTMENT = "department", "Department"

    kind = models.CharField(max_length=16, choices=Kind.choices)

    #: Доираи лоиҳа. Барои ҳадафҳои лоиҳавӣ ҲАТМӢ (маркази хароҷоти бе лоиҳа
    #: ба ҳисоботи лоиҳа намеравад), барои анбори марказӣ ва шӯъба ИХТИЁРӢ.
    project = models.ForeignKey(
        "projects.Project", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    #: 【ЧАРО ``block``/``floor`` ҲАСТАНД】 ``Kind`` онҳоро эълон мекунад;
    #: бе сутуни мувофиқ ин ду навъ ҳеҷ гоҳ ҳадафи қобили санҷиш намедоштанд
    #: ва ``ck_cost_center_kind_target`` барояшон холӣ мемонд.
    building = models.ForeignKey(
        "properties.Building", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    block = models.ForeignKey(
        "properties.Block", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    floor = models.ForeignKey(
        "properties.Floor", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    wbs_node = models.ForeignKey(
        "construction.WorkBreakdownNode",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="+",
    )
    task = models.ForeignKey(
        "construction.ConstructionTask",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="+",
    )
    warehouse = models.ForeignKey(
        "warehouse.Warehouse", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    #: Шӯъбаи маъмурӣ — сатри озод: сохтори маъмурӣ дар BuildHub модел надорад
    #: ва сохтани реестри нав барои як ҳисоботи overhead арзиш надошт.
    department = models.CharField(max_length=128, blank=True, default="")

    #: Нишонаи хондашаванда барои UI/ҳисобот — дар қабати service сохта
    #: мешавад, то ҳар истеъмолкунанда онро аз нав насозад.
    label = models.CharField(max_length=255, blank=True, default="")
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "finance_cost_center"
        ordering = ["kind", "label"]
        constraints = [
            # Ҳар навъ МАҲЗ як ҳадафи мувофиқ ва ҳеҷ ҳадафи иловагӣ. Рӯйхати
            # пурраи «дигарҳо холианд» дар ҳар шоха қасдан такрор мешавад:
            # шакли кӯтоҳтар (танҳо «ҳадафи худам пур») сатри дуҳадафаро
            # мегузаронд ва маҳз ҳамон сатр ҷамъбастро дукарата мекард.
            models.CheckConstraint(
                condition=(
                    models.Q(
                        kind="project",
                        project__isnull=False,
                        building__isnull=True,
                        block__isnull=True,
                        floor__isnull=True,
                        wbs_node__isnull=True,
                        task__isnull=True,
                        warehouse__isnull=True,
                        department="",
                    )
                    | models.Q(
                        kind="building",
                        building__isnull=False,
                        block__isnull=True,
                        floor__isnull=True,
                        wbs_node__isnull=True,
                        task__isnull=True,
                        warehouse__isnull=True,
                        department="",
                    )
                    | models.Q(
                        kind="block",
                        block__isnull=False,
                        building__isnull=True,
                        floor__isnull=True,
                        wbs_node__isnull=True,
                        task__isnull=True,
                        warehouse__isnull=True,
                        department="",
                    )
                    | models.Q(
                        kind="floor",
                        floor__isnull=False,
                        building__isnull=True,
                        block__isnull=True,
                        wbs_node__isnull=True,
                        task__isnull=True,
                        warehouse__isnull=True,
                        department="",
                    )
                    | models.Q(
                        kind="wbs",
                        wbs_node__isnull=False,
                        building__isnull=True,
                        block__isnull=True,
                        floor__isnull=True,
                        task__isnull=True,
                        warehouse__isnull=True,
                        department="",
                    )
                    | models.Q(
                        kind="task",
                        task__isnull=False,
                        building__isnull=True,
                        block__isnull=True,
                        floor__isnull=True,
                        wbs_node__isnull=True,
                        warehouse__isnull=True,
                        department="",
                    )
                    | models.Q(
                        kind="warehouse",
                        warehouse__isnull=False,
                        building__isnull=True,
                        block__isnull=True,
                        floor__isnull=True,
                        wbs_node__isnull=True,
                        task__isnull=True,
                        department="",
                    )
                    | (
                        models.Q(
                            kind="department",
                            building__isnull=True,
                            block__isnull=True,
                            floor__isnull=True,
                            wbs_node__isnull=True,
                            task__isnull=True,
                            warehouse__isnull=True,
                        )
                        # `department != ""` алоҳида аст: `Q(department="")`-и
                        # инкоршуда дар як kwargs бо дигарҳо ҷой намешавад.
                        & ~models.Q(department="")
                    )
                ),
                name="ck_cost_center_kind_target",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "kind"]),
            models.Index(fields=["company", "project"]),
        ]

    def __str__(self) -> str:
        return self.label or f"{self.kind}:{self.pk}"


class FinancialPeriod(InventoryModel):
    """Давраи молиявӣ (сол + моҳ) — дарвозаи ягонаи «ин сана ҳанӯз кушода аст?».

    【ЧАРО СЕ ҲОЛАТ】 ``closed`` бастани КОРӢ аст: ҳисоботи моҳ ҷамъбаст шуд,
    вале хатои ёфтшуда бо ``reopen`` ислоҳ мешавад. ``locked`` бастани
    НИҲОӢ аст (ҳисоботи берунӣ, аудит) ва бозгашт надорад — сабти нав танҳо
    дар давраи оянда ҳамчун сторно/ислоҳ меравад. Бе ҳолати миёна ҳар бастан
    ё пеш аз вақт ниҳоӣ мешуд, ё ҳеҷ гоҳ ба амал намеомад.

    Набудани сатри давра маънои «давра идора намешавад» дорад — яъне кушода.
    Вагарна ҳар ширкат маҷбур мешуд пеш аз аввалин ҳуҷҷат тақвими пурраи
    солро дастӣ созад.
    """

    class Status(models.TextChoices):
        OPEN = "open", "Open"
        CLOSED = "closed", "Closed"
        LOCKED = "locked", "Locked"

    year = models.PositiveSmallIntegerField()
    month = models.PositiveSmallIntegerField()
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.OPEN)
    closed_at = models.DateTimeField(null=True, blank=True)
    locked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "finance_period"
        ordering = ["-year", "-month"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "year", "month"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_finance_period_company_year_month",
            ),
            models.CheckConstraint(
                condition=models.Q(month__gte=1, month__lte=12),
                name="ck_finance_period_month_range",
            ),
            models.CheckConstraint(
                condition=models.Q(year__gte=2000, year__lte=2200),
                name="ck_finance_period_year_sane",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status"]),
        ]

    def __str__(self) -> str:
        return f"{self.year}-{self.month:02d} [{self.status}]"
