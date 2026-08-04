"""Ҳисоботи рӯзонаи объект (Phase 5.4).

*** ЧАРО ҲИСОБОТ ҲУҶҶАТ АСТ, НА ҶАДВАЛИ САТРҲО ***

Ҳисоботи рӯзона як ҳуҷҷати ҳуқуқӣ аст: пас аз ``submitted`` он далели он
мешавад, ки дар фалон рӯз дар объект чӣ шуд. Бинобар ин сарлавҳа ва сатрҳои он
ЯК воҳиди тағйирёбанда мебошанд — сатр бе сарлавҳаи худ маъно надорад ва баъди
қулфшавӣ ҳеҷ яке аз онҳо таҳрир намешавад. Ҳамаи сатрҳо ``CASCADE`` доранд:
ҳисобот бе сатрҳояш нусхаи нопурра мебуд.

*** ЧАРО ОБУ ҲАВО ДАСТӢ ВОРИД МЕШАВАД ***

Fetch-и худкор аз хидмати беруна ду хатар дорад: (1) обу ҳавои соати 03:00
ҳолати объектро дар соати кории 14:00 инъикос намекунад ва (2) хидмати
дастнорас ҳисоботро блок мекунад. Бинобар ин майдонҳо дастӣ пур мешаванд ва
``weather_source`` танҳо НУҚТАИ ВАСЛ аст: агар баъдтар provider васл шавад,
сатрҳои кӯҳна ҳамчун ``manual`` фарқ карда мешаванд. Дар ин фаза ҳеҷ коди
fetch вуҷуд надорад — қасдан.

*** ЧАРО ҚАЙДИ МАВОД ҲАРАКАТИ АНБОР НАМЕСОЗАД ***

``DailyReportMaterialNote`` МУШОҲИДАи прораб аст («семент омад», «арматура кам
аст»), на ҳуҷҷати анбор. Агар он ҳаракати анбор месохт, ҳар ислоҳи ҳисобот
бақияи анборро тағйир медод ва ду манбаи ҳақиқат ба вуҷуд меомад. Анбор
ҳуҷҷати худро дорад; ин ҷо танҳо матн ва рақами мушоҳидашуда.

ЭЗОҲ: барои он ки Django ин моделҳоро бинад, модул бояд ҳангоми боркунии app
импорт шавад — сатри ``from .models_daily import *  # noqa: F403`` дар охири
``apps/construction/models.py`` (ҳамон ҳиллаи ``apps/crm/attachment_models.py``).
Он файл ба оркестратор тааллуқ дорад — ниг. ``needs_from_orchestrator``.
"""

from __future__ import annotations

from decimal import Decimal

from django.conf import settings
from django.db import models

from apps.common.domain import InventoryModel

__all__ = [
    "MAX_HOURS_PER_DAY",
    "MAX_TEMPERATURE_C",
    "MIN_TEMPERATURE_C",
    "DailyReportAttachment",
    "DailyReportEquipmentEntry",
    "DailyReportIssue",
    "DailyReportMaterialNote",
    "DailyReportShift",
    "DailyReportStatus",
    "DailyReportWorkEntry",
    "DailyReportWorkerEntry",
    "DailySiteReport",
    "WeatherCondition",
    "WeatherSource",
]

#: Ҳудуди воқеии ҳарорати ҳаво. Маҳдудият барои хатои чопӣ аст (``250`` ба ҷои
#: ``25``), на барои физика — сатри бо ҳарорати бемаънӣ ҳисоботро беэътибор
#: мекунад, вале ҳеҷ гоҳ худ аз худ ошкор намешавад.
MIN_TEMPERATURE_C = Decimal("-90.00")
MAX_TEMPERATURE_C = Decimal("60.00")

#: Ҳадди соат дар як шабонарӯз — барои ҳар сатри қувваи корӣ ва техника.
MAX_HOURS_PER_DAY = Decimal("24.00")


class DailyReportStatus(models.TextChoices):
    """Ҳолати ҳисобот. Матритсаи гузариш дар ``services_daily`` аст."""

    DRAFT = "draft", "Draft"
    SUBMITTED = "submitted", "Submitted"
    APPROVED = "approved", "Approved"
    REJECTED = "rejected", "Rejected"
    REOPENED = "reopened", "Reopened"


class DailyReportShift(models.TextChoices):
    """Басти корӣ — қисми калиди ягонагӣ (як объект ду баст дошта метавонад)."""

    DAY = "day", "Day shift"
    NIGHT = "night", "Night shift"
    FULL = "full", "Full day"


class WeatherCondition(models.TextChoices):
    """Ҳолати обу ҳаво — рӯйхати маҳдуд, то ҳисобот ҷамъбастшаванда бошад.

    Матни озод («абрнок буд, баъд борон») барои таҳлил корношоям аст: ҳисоби
    «чанд рӯз бинобар борон бекор монд» бо матни озод имконнопазир мешавад.
    Тафсилот ба ``site_conditions`` меравад.
    """

    CLEAR = "clear", "Clear"
    CLOUDY = "cloudy", "Cloudy"
    OVERCAST = "overcast", "Overcast"
    RAIN = "rain", "Rain"
    HEAVY_RAIN = "heavy_rain", "Heavy rain"
    SNOW = "snow", "Snow"
    WIND = "wind", "Strong wind"
    FOG = "fog", "Fog"
    STORM = "storm", "Storm"
    UNKNOWN = "unknown", "Not recorded"


class WeatherSource(models.TextChoices):
    """Манбаи маълумоти обу ҳаво — нуқтаи васл барои provider-и оянда."""

    MANUAL = "manual", "Manual entry"
    PROVIDER = "provider", "External provider"


class DailySiteReport(InventoryModel):
    """Сарлавҳаи ҳисоботи рӯзона: як лоиҳа + як сана + як баст.

    Ягонагӣ ҳам дар қабати service (``DailyReportAlreadyExists``) ва ҳам дар
    база (``uq_daily_report_project_date_shift``) баста шудааст. Танҳо санҷиши
    Python кофӣ намебуд: ду дархости ҳамзамон ҳарду «мавҷуд нест»-ро дида,
    ҳарду сатр месохтанд ва рӯзи корӣ ду ҳисоботи ихтилофнок мегирифт.
    """

    Status = DailyReportStatus
    Shift = DailyReportShift
    Weather = WeatherCondition
    Source = WeatherSource

    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="daily_site_reports"
    )
    report_date = models.DateField(db_index=True)
    shift = models.CharField(
        max_length=10, choices=DailyReportShift.choices, default=DailyReportShift.DAY
    )

    #: Кӣ ҳисоботро навишт. ``SET_NULL`` аст, зеро ҳуҷҷат аз корбар дарозумртар
    #: аст — хориҷшавии корманд набояд ҳисоботи солҳои пешро нест кунад.
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    #: Кӣ тасдиқ кард (ҳангоми ``approve`` пур мешавад). Ҷудоии вазифа дар
    #: қабати service санҷида мешавад: ``author`` ва ``supervisor`` як шахс
    #: буда наметавонанд.
    supervisor = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    status = models.CharField(
        max_length=16, choices=DailyReportStatus.choices, default=DailyReportStatus.DRAFT
    )

    weather = models.CharField(
        max_length=16, choices=WeatherCondition.choices, default=WeatherCondition.UNKNOWN
    )
    weather_source = models.CharField(
        max_length=16, choices=WeatherSource.choices, default=WeatherSource.MANUAL
    )
    #: ``Decimal``, на ``float``: ҳарорат ба ҳисоботи расмӣ меравад ва хатои
    #: думдори binary float дар он ҷо ҷои худро надорад.
    temperature_c = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    site_conditions = models.TextField(blank=True, default="")
    #: Ҷамъи умумии коргарон — сарлавҳа. Ҷамъи сатрҳои ``worker_entries``
    #: метавонад аз он фарқ кунад (як қисми бригада қайд нашуда бошад),
    #: бинобар ин ин майдон мустақил аст, на ҳосили ҷамъ.
    worker_count = models.PositiveIntegerField(default=0)

    submitted_at = models.DateTimeField(null=True, blank=True)
    approved_at = models.DateTimeField(null=True, blank=True)
    #: Сабаби рад — барои ``rejected`` ҲАТМӢ (constraint-и база ҳам).
    reject_reason = models.TextField(blank=True, default="")

    class Meta:
        db_table = "construction_daily_report"
        ordering = ["-report_date", "project", "shift"]
        constraints = [
            models.UniqueConstraint(
                fields=["project", "report_date", "shift"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_daily_report_project_date_shift",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(temperature_c__isnull=True)
                    | models.Q(
                        temperature_c__gte=MIN_TEMPERATURE_C,
                        temperature_c__lte=MAX_TEMPERATURE_C,
                    )
                ),
                name="ck_daily_report_temperature_range",
            ),
            # Рад бе сабаб маънои надоштани далел аст — муаллиф намедонад чиро
            # ислоҳ кунад. Дар қабати service ҳам, дар база ҳам баста шудааст.
            models.CheckConstraint(
                condition=~models.Q(status=DailyReportStatus.REJECTED)
                | ~models.Q(reject_reason=""),
                name="ck_daily_report_reject_reason_required",
            ),
            # ``approved_at`` бе ҳолати ``approved`` сатри дурӯғин месохт:
            # ҳисобот «тасдиқнашуда» менамуд, вале мӯҳри тасдиқ дошт.
            models.CheckConstraint(
                condition=(
                    models.Q(approved_at__isnull=True)
                    | models.Q(status__in=[DailyReportStatus.APPROVED, DailyReportStatus.REOPENED])
                ),
                name="ck_daily_report_approved_at_consistent",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project", "-report_date"]),
            models.Index(fields=["company", "status", "-report_date"]),
        ]

    def __str__(self) -> str:
        return f"{self.report_date} {self.shift} — {self.project_id}"

    @property
    def is_editable(self) -> bool:
        """Оё сатрҳо ва сарлавҳа ҳоло таҳрир мешаванд.

        Ҳақиқати ягона дар ``services_daily.EDITABLE_STATUSES`` аст; ин ҷо
        танҳо барои serializer ва UI такрор мешавад.
        """
        return self.status in (
            DailyReportStatus.DRAFT,
            DailyReportStatus.REJECTED,
            DailyReportStatus.REOPENED,
        )


class DailyReportWorkEntry(InventoryModel):
    """Кори иҷрошуда: КУҶО (WBS ва/ё ҷойгиршавӣ) ва ЧӢ қадар.

    Ҳадди ақал як нишондиҳандаи ҷой ҳатмист. Сатри бе WBS ва бе ҷойгиршавӣ ба
    ҳеҷ ҳисоботи пешрафт намепайвандад — он танҳо матни озод мебуд, ки дар
    ``site_conditions`` ҷои худро дорад.
    """

    report = models.ForeignKey(
        DailySiteReport, on_delete=models.CASCADE, related_name="work_entries"
    )
    wbs_node = models.ForeignKey(
        "construction.WorkBreakdownNode",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    location = models.ForeignKey(
        "construction.ConstructionLocation",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    description = models.TextField()
    #: Миқдори ЧЕНКАРДАШУДА, на ҳисобшуда. ``Decimal`` — ҳамон қоидаи пул.
    quantity = models.DecimalField(max_digits=14, decimal_places=3, null=True, blank=True)
    unit_of_measure = models.CharField(max_length=32, blank=True, default="")
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "construction_daily_report_work_entry"
        ordering = ["report", "sort_order", "created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(wbs_node__isnull=False) | models.Q(location__isnull=False),
                name="ck_daily_work_entry_has_target",
            ),
            models.CheckConstraint(
                condition=~models.Q(description=""),
                name="ck_daily_work_entry_description_required",
            ),
            models.CheckConstraint(
                condition=models.Q(quantity__isnull=True) | models.Q(quantity__gte=0),
                name="ck_daily_work_entry_quantity_non_negative",
            ),
            # Рақам бе воҳид ченкунӣ нест — «120» метавонад м², м³ ё дона бошад.
            models.CheckConstraint(
                condition=models.Q(quantity__isnull=True) | ~models.Q(unit_of_measure=""),
                name="ck_daily_work_entry_unit_required",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "report"]),
            models.Index(fields=["wbs_node"]),
        ]

    def __str__(self) -> str:
        return f"work:{self.report_id}:{self.pk}"


class DailyReportWorkerEntry(InventoryModel):
    """Қувваи корӣ: чанд нафар аз кадом ихтисос ва чанд соат кор карданд.

    ``hours`` соати кории ЯК нафар аст, на ҷамъи бригада — вагарна ҳисоби
    соат-одам (``count * hours``) ду маротиба ҳисоб мешуд. Ин қарор бо
    constraint-и 0..24 мустаҳкам шудааст.
    """

    report = models.ForeignKey(
        DailySiteReport, on_delete=models.CASCADE, related_name="worker_entries"
    )
    trade = models.CharField(max_length=64)
    #: Номи пудратчӣ; холӣ = бригадаи худӣ. Матн аст, на FK: дар ҳисоботи
    #: рӯзона пудратчиёни хурд аксар вақт дар феҳристи ширкат нестанд ва
    #: маҷбур кардани сабти онҳо ҳисоботро дар соати 18:00 боздошта мемонад.
    contractor_label = models.CharField(max_length=255, blank=True, default="")
    count = models.PositiveIntegerField()
    hours = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("0.00"))
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "construction_daily_report_worker_entry"
        ordering = ["report", "sort_order", "trade"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(count__gt=0),
                name="ck_daily_worker_entry_count_positive",
            ),
            models.CheckConstraint(
                condition=models.Q(hours__gte=0, hours__lte=MAX_HOURS_PER_DAY),
                name="ck_daily_worker_entry_hours_bounded",
            ),
            models.CheckConstraint(
                condition=~models.Q(trade=""),
                name="ck_daily_worker_entry_trade_required",
            ),
        ]
        indexes = [models.Index(fields=["company", "report"])]

    def __str__(self) -> str:
        return f"{self.trade}×{self.count}"

    @property
    def man_hours(self) -> Decimal:
        """Соат-одам — ягона ҷои ҳисоби ин ҳосил."""
        return Decimal(self.count) * self.hours


class DailyReportEquipmentEntry(InventoryModel):
    """Техника: чанд соат кор кард ва чанд соат бекор истод.

    ``downtime_hours`` майдони алоҳида аст, зеро маҳз он сабаби асосии
    гаронии сохтмон аст — кран, ки нисфи рӯз интизори бетон меистад, дар
    ҷамъи «соати корӣ» ноаён мемонад.
    """

    report = models.ForeignKey(
        DailySiteReport, on_delete=models.CASCADE, related_name="equipment_entries"
    )
    label = models.CharField(max_length=255)
    hours_used = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("0.00"))
    downtime_hours = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("0.00"))
    notes = models.TextField(blank=True, default="")
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "construction_daily_report_equipment_entry"
        ordering = ["report", "sort_order", "label"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(hours_used__gte=0, downtime_hours__gte=0),
                name="ck_daily_equipment_hours_non_negative",
            ),
            # Ҷамъи кор ва бекористӣ аз шабонарӯз гузашта наметавонад.
            models.CheckConstraint(
                condition=models.Q(
                    hours_used__lte=MAX_HOURS_PER_DAY - models.F("downtime_hours"),
                ),
                name="ck_daily_equipment_hours_bounded",
            ),
            models.CheckConstraint(
                condition=~models.Q(label=""),
                name="ck_daily_equipment_label_required",
            ),
        ]
        indexes = [models.Index(fields=["company", "report"])]

    def __str__(self) -> str:
        return f"{self.label}:{self.hours_used}h"


class DailyReportMaterialNote(InventoryModel):
    """Мушоҳидаи мавод — ҲАРАКАТИ АНБОР НАМЕСОЗАД (ниг. docstring-и модул)."""

    class Kind(models.TextChoices):
        DELIVERED = "delivered", "Delivered on site"
        CONSUMED = "consumed", "Consumed"
        SHORTAGE = "shortage", "Shortage"
        REMARK = "remark", "Remark"

    report = models.ForeignKey(
        DailySiteReport, on_delete=models.CASCADE, related_name="material_notes"
    )
    kind = models.CharField(max_length=16, choices=Kind.choices, default=Kind.REMARK)
    material_label = models.CharField(max_length=255)
    quantity = models.DecimalField(max_digits=14, decimal_places=3, null=True, blank=True)
    unit_of_measure = models.CharField(max_length=32, blank=True, default="")
    note = models.TextField(blank=True, default="")
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "construction_daily_report_material_note"
        ordering = ["report", "sort_order", "material_label"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(quantity__isnull=True) | models.Q(quantity__gte=0),
                name="ck_daily_material_quantity_non_negative",
            ),
            models.CheckConstraint(
                condition=models.Q(quantity__isnull=True) | ~models.Q(unit_of_measure=""),
                name="ck_daily_material_unit_required",
            ),
            models.CheckConstraint(
                condition=~models.Q(material_label=""),
                name="ck_daily_material_label_required",
            ),
        ]
        indexes = [models.Index(fields=["company", "report"])]

    def __str__(self) -> str:
        return f"{self.kind}:{self.material_label}"


class DailyReportIssue(InventoryModel):
    """Монеа ё ҳодисаи рӯз: чӣ халал расонд ва оё ҳал шуд.

    Ин ҷо НУҚС (defect) сабт намешавад — нуқс объекти мустақили lifecycle-и
    худро дорад (домени 5.7). Ин ҷо танҳо қайди рӯз аст: «бетон нарасид»,
    «барқ набуд». Агар қайд ба нуқси расмӣ табдил ёбад, он бо ID-и ҳамин сатр
    дар домени нуқс кушода мешавад.
    """

    class Severity(models.TextChoices):
        LOW = "low", "Low"
        MEDIUM = "medium", "Medium"
        HIGH = "high", "High"
        CRITICAL = "critical", "Critical"

    report = models.ForeignKey(DailySiteReport, on_delete=models.CASCADE, related_name="issues")
    severity = models.CharField(max_length=16, choices=Severity.choices, default=Severity.MEDIUM)
    description = models.TextField()
    resolved = models.BooleanField(default=False)
    #: Вақти ҳал — timezone-aware. Дар қабати service гузошта мешавад, то
    #: «ҳалшуда бе вақт» ғайриимкон бошад (constraint-и поён).
    resolved_at = models.DateTimeField(null=True, blank=True)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "construction_daily_report_issue"
        # Аз рӯи ``severity`` тартиб дода намешавад: тартиби алифбоии он
        # (critical < high < low < medium) ба вазнинии воқеӣ рабте надорад ва
        # хонандаро гумроҳ мекунад. Вазниниро UI бо ранг нишон медиҳад.
        ordering = ["report", "sort_order", "created_at"]
        constraints = [
            models.CheckConstraint(
                condition=~models.Q(description=""),
                name="ck_daily_issue_description_required",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(resolved=False, resolved_at__isnull=True)
                    | models.Q(resolved=True, resolved_at__isnull=False)
                ),
                name="ck_daily_issue_resolved_at_consistent",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "report"]),
            models.Index(fields=["company", "severity", "resolved"]),
        ]

    def __str__(self) -> str:
        return f"{self.severity}:{self.report_id}"


class DailyReportAttachment(InventoryModel):
    """Замимаи ҳисобот — файл дар ``files.FileObject``, ин ҷо танҳо пайванд.

    Ҳамон қоидаҳои ``crm.CRMAttachment``: ``PROTECT`` барои файл (файли
    истифодашаванда тасодуфан нест намешавад) ва ҳеҷ ``object_key``/``bucket``
    ба ҷавоби API намебарояд. Ҳамаи файлҳои Phase 5 ``is_private=True``
    мебошанд — боркашӣ танҳо бо URL-и имзошудаи кӯтоҳумр.
    """

    class Kind(models.TextChoices):
        PHOTO = "photo", "Site photo"
        DOCUMENT = "document", "Document"
        OTHER = "other", "Other"

    report = models.ForeignKey(
        DailySiteReport, on_delete=models.CASCADE, related_name="attachments"
    )
    #: Пайванди ИХТИЁРӢ ба қайди рӯз — сурати монеа бо худи монеа мемонад.
    issue = models.ForeignKey(
        DailyReportIssue, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    file = models.ForeignKey("files.FileObject", on_delete=models.PROTECT, related_name="+")
    kind = models.CharField(max_length=16, choices=Kind.choices, default=Kind.PHOTO)
    caption = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "construction_daily_report_attachment"
        ordering = ["report", "created_at"]
        constraints = [
            # Ҳамон файл ду маротиба — хатои такрори дархост аст, на ният.
            models.UniqueConstraint(
                fields=["report", "file"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_daily_attachment_report_file",
            ),
        ]
        indexes = [models.Index(fields=["company", "report"])]

    def __str__(self) -> str:
        return f"attachment:{self.report_id}:{self.pk}"
