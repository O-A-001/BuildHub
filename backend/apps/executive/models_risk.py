"""Феҳристи ХАТАР (Phase 10.5, §48, §53, §54, §56, §58, §108, §110).

*** ЧАРО ``exposure`` САРФИ НАЗАР АЗ КЛИЕНТ САБТ МЕШАВАД ***

``exposure = probability × impact`` формулаи ЯГОНАи ин домен аст. Он ҳамчун
СУТУН нигоҳ дошта мешавад, на ҳамчун ``@property``, зеро матритсаи 5×5 (§58),
саҳифабандӣ ва тартиб ҳамаашон дар SQL кор мекунанд ва ``property`` дар
``ORDER BY`` ҷой надорад. Вале ҳамин ки сутун пайдо шуд, хатари «сатри
носозгор» меояд: клиент метавонад ``exposure=1`` бо ``probability=5`` фиристад.

Бинобар ин ду қулф:

1. **Serializer** ``exposure``/``level``-ро умуман қабул НАМЕКУНАД (майдонҳо
   ``read_only`` мебошанд);
2. **База** — ``CheckConstraint``-и ``exposure = probability * impact``. Ҳар
   роҳи навиштан (ORM, migration, скрипти дастӣ) аз он мегузарад.

*** ЧАРО ``level`` ҲАМ САБТ МЕШАВАД, ГАРЧАНД АЗ ``exposure`` ҲОСИЛ АСТ ***

Он мисли ``exposure`` барои ФИЛТР лозим аст (``?level=critical``) ва аз рӯи
остонаҳои КОНСТАНТА ҳисоб мешавад (``RISK_LEVEL_THRESHOLDS``). Ҳисоби он
ҳамеша дар ``risk_level_for`` аст — ЯГОНА ҷои сиёсат.

*** ЧАРО ``category`` ``PROTECT`` АСТ ***

Луғати категория танзимшаванда аст ва корбар метавонад сатреро нест кунад.
``CASCADE`` тамоми хатарҳои ҳамон категорияро нест мекард — яъне ҳазфи як
сатри луғат таърихи хатари солҳоро мебурд. ``PROTECT`` корбарро маҷбур
мекунад, ки аввал хатарҳоро кӯчонад.

*** ИДЕМПОТЕНТИИ ХАТАРИ СИСТЕМАВӢ (§53, §54) ***

``rule_code`` калиди қоидаи муҳаррики автоматист (``schedule_delay``,
``cost_overrun`` ва ғ.). Барои ҷуфти (лоиҳа, қоида) танҳо ЯК хатари КУШОДА
буда метавонад — ``uq_executive_risk_system_rule``-и партиалӣ. Бе он ҳар
иҷрои муҳаррик нусхаи нав месохт ва феҳрист дар як ҳафта ба садҳо сатри
такрорӣ мубаддал мешуд. Хатари БАСТА (``closed``/``cancelled``) аз шарт берун
аст: агар шароит боз пайдо шавад, хатари НАВ сохта мешавад ва ин дуруст аст —
он ҳодисаи нав аст, на такрори кӯҳна.
"""

from __future__ import annotations

from typing import Any, Final

from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import models

from apps.common.domain import InventoryModel

__all__ = [
    "MITIGATION_OPEN_STATUSES",
    "OPEN_RISK_STATUSES",
    "RISK_LEVEL_THRESHOLDS",
    "SYSTEM_RISK_CATEGORY_CODES",
    "MitigationStatus",
    "ProjectRisk",
    "RiskAssessment",
    "RiskCategory",
    "RiskCategoryCode",
    "RiskLevel",
    "RiskMitigationAction",
    "RiskReview",
    "RiskSource",
    "RiskStatus",
    "RiskStatusHistory",
    "RiskVisibility",
    "risk_level_for",
]


# =============================================================================
# Луғатҳо
# =============================================================================
class RiskCategoryCode:
    """Кодҳои СИСТЕМАВИИ луғати категория (§48).

    ``TextChoices`` НЕСТ ва ин қасдан: ``RiskCategory.code`` майдони ОЗОД аст
    (луғат танзимшаванда мебошад) ва ``choices`` ба сутун гузоштан маънои
    онро дошт, ки ҳар категорияи худсохти корбар migration талаб мекунад.
    Ин рӯйхат танҳо барои ``ensure_system_categories`` истифода мешавад.
    """

    SCHEDULE: Final = "schedule"
    COST: Final = "cost"
    SALES: Final = "sales"
    FINANCE: Final = "finance"
    PROCUREMENT: Final = "procurement"
    QUALITY: Final = "quality"
    SAFETY: Final = "safety"
    WORKFORCE: Final = "workforce"
    CUSTOMER: Final = "customer"
    LEGAL: Final = "legal"
    TECHNICAL: Final = "technical"
    EXTERNAL: Final = "external"
    OTHER: Final = "other"


#: Тартиб МУҲИМ аст: ``sort_order`` аз индекси ҳамин рӯйхат сохта мешавад.
SYSTEM_RISK_CATEGORY_CODES: Final[tuple[str, ...]] = (
    RiskCategoryCode.SCHEDULE,
    RiskCategoryCode.COST,
    RiskCategoryCode.SALES,
    RiskCategoryCode.FINANCE,
    RiskCategoryCode.PROCUREMENT,
    RiskCategoryCode.QUALITY,
    RiskCategoryCode.SAFETY,
    RiskCategoryCode.WORKFORCE,
    RiskCategoryCode.CUSTOMER,
    RiskCategoryCode.LEGAL,
    RiskCategoryCode.TECHNICAL,
    RiskCategoryCode.EXTERNAL,
    RiskCategoryCode.OTHER,
)


class RiskLevel(models.TextChoices):
    """Сатҳи хатар — ҲОСИЛИ ``exposure``, на вуруди корбар."""

    LOW = "low", "Low"
    MEDIUM = "medium", "Medium"
    HIGH = "high", "High"
    CRITICAL = "critical", "Critical"


#: Остонаҳои сатҳ (§58). Ҷуфти ``(ҳадди БОЛОИИ ДОХИЛӢ, сатҳ)`` бо тартиби
#: афзоянда. ``exposure`` ҳамеша дар [1; 25] аст, бинобар ин банди охирин
#: ҳама чизи боқимондаро мегирад.
#:
#: ≤4 → low, ≤9 → medium, ≤15 → high, >15 → critical.
#:
#: Рақамҳо аз матритсаи классикии 5×5 меоянд: 4 = «2×2» (эҳтимоли паст ва
#: таъсири паст), 9 = «3×3» (миёна дар ҳар ду тир), 15 = «3×5» ё «5×3» —
#: яъне ҳар хатаре, ки дар ЯК тир максимум аст, аллакай ҳадди аққал ``high``
#: мешавад.
RISK_LEVEL_THRESHOLDS: Final[tuple[tuple[int, str], ...]] = (
    (4, RiskLevel.LOW),
    (9, RiskLevel.MEDIUM),
    (15, RiskLevel.HIGH),
)


def risk_level_for(exposure: int) -> str:
    """Сатҳи хатар аз рӯи ``exposure`` — ЯГОНА ҷои ин сиёсат."""
    for ceiling, level in RISK_LEVEL_THRESHOLDS:
        if exposure <= ceiling:
            return level
    return RiskLevel.CRITICAL


class RiskStatus(models.TextChoices):
    """Ҳолати хатар (§110).

    ``accepted`` аз ``closed`` ФАРҚ мекунад: «қабул кардем» маънои онро дорад,
    ки хатар ҳанӯз ҳаст ва мо бо он зиндагӣ мекунем — он дар ҳисобот мемонад.
    ``closed`` бошад «дигар нест» аст.
    """

    IDENTIFIED = "identified", "Identified"
    ASSESSING = "assessing", "Assessing"
    MITIGATING = "mitigating", "Mitigating"
    MONITORING = "monitoring", "Monitoring"
    ACCEPTED = "accepted", "Accepted"
    CLOSED = "closed", "Closed"
    CANCELLED = "cancelled", "Cancelled"


#: Хатари «зинда» — маҳз онҳо ба матритса, ба KPI ва ба constraint-и
#: идемпотентии қоидаи системавӣ мераванд.
OPEN_RISK_STATUSES: Final[tuple[str, ...]] = (
    RiskStatus.IDENTIFIED,
    RiskStatus.ASSESSING,
    RiskStatus.MITIGATING,
    RiskStatus.MONITORING,
    RiskStatus.ACCEPTED,
)


class RiskSource(models.TextChoices):
    """Хатар аз куҷо пайдо шуд.

    ``manual`` — одам сохт. Боқӣ — муҳаррики автоматии §53/§54; ``system_rule``
    барои қоидаи умумӣ, ки ба ягон домени мушаххас баста нест.
    """

    MANUAL = "manual", "Manual"
    SCHEDULE = "schedule", "Schedule"
    FINANCE = "finance", "Finance"
    QUALITY = "quality", "Quality"
    PROCUREMENT = "procurement", "Procurement"
    WORKFORCE = "workforce", "Workforce"
    CUSTOMER = "customer", "Customer"
    SYSTEM_RULE = "system_rule", "System rule"


class RiskVisibility(models.TextChoices):
    """Намоён будани хатар (§108).

    ``restricted`` танҳо ба соҳиби ``executive.view_sensitive`` намоён аст.
    Ин ҷо гап дар бораи маълумоти ҳуқуқӣ, кадрӣ ва музокироти шартномавист —
    матни он метавонад ба судӣ ё ба музокира зарар расонад.
    """

    NORMAL = "normal", "Normal"
    RESTRICTED = "restricted", "Restricted"


class MitigationStatus(models.TextChoices):
    PLANNED = "planned", "Planned"
    IN_PROGRESS = "in_progress", "In progress"
    COMPLETED = "completed", "Completed"
    CANCELLED = "cancelled", "Cancelled"


MITIGATION_OPEN_STATUSES: Final[tuple[str, ...]] = (
    MitigationStatus.PLANNED,
    MitigationStatus.IN_PROGRESS,
)


# =============================================================================
# Луғати категория
# =============================================================================
class RiskCategory(InventoryModel):
    """Луғати категорияи хатар — ТАНЗИМШАВАНДА, вале бо ҳастаи системавӣ.

    ``is_system`` сатрро аз ҳазф ҳимоя мекунад (қоидаи сервис), вале НОМи онро
    не: ширкат метавонад «Ҷадвал»-ро ба «График» иваз кунад ва ҳамаи ҳисоботҳо
    кор мекунанд, зеро ҳама ба ``code`` такя мекунанд.
    """

    code = models.CharField(max_length=32)
    name = models.CharField(max_length=255)
    sort_order = models.IntegerField(default=0)
    is_system = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "executive_risk_category"
        ordering = ["sort_order", "code"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_executive_risk_category_code",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "is_active"], name="ix_exec_risk_cat_active"),
        ]

    def __str__(self) -> str:
        return f"{self.code}:{self.name}"


# =============================================================================
# Хатар
# =============================================================================
class ProjectRisk(InventoryModel):
    """Як сатри феҳристи хатар.

    ``project`` ва ``portfolio`` ҲАРДУ ``null`` буда метавонанд: хатари сатҳи
    ШИРКАТ (масалан «тағйири қонунгузории андоз») ба ягон лоиҳа баста нест ва
    маҷбур кардани корбар ба интихоби лоиҳаи тасодуфӣ ҳисоботро вайрон мекард.

    ``rule_code`` ТАНҲО барои хатари системавӣ пур мешавад — ниг. docstring-и
    модул (идемпотентӣ).
    """

    project = models.ForeignKey(
        "projects.Project",
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="executive_risks",
    )
    portfolio = models.ForeignKey(
        "executive.ProjectPortfolio",
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="risks",
    )
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    category = models.ForeignKey(
        RiskCategory,
        on_delete=models.PROTECT,
        related_name="risks",
    )

    probability = models.PositiveSmallIntegerField()
    impact = models.PositiveSmallIntegerField()
    #: СЕРВЕРӢ. Клиент онро фиристода наметавонад (serializer ``read_only``)
    #: ва база носозгориро рад мекунад (``ck_executive_risk_exposure``).
    exposure = models.PositiveSmallIntegerField()
    level = models.CharField(max_length=16, choices=RiskLevel.choices, db_index=True)

    status = models.CharField(
        max_length=16,
        choices=RiskStatus.choices,
        default=RiskStatus.IDENTIFIED,
        db_index=True,
    )
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="executive_risks_owned",
    )

    identified_at = models.DateField(db_index=True)
    review_date = models.DateField(null=True, blank=True)
    due_date = models.DateField(null=True, blank=True)

    source = models.CharField(
        max_length=16,
        choices=RiskSource.choices,
        default=RiskSource.MANUAL,
        db_index=True,
    )
    #: Калиди қоидаи муҳаррики автоматӣ; барои хатари дастӣ ҳамеша холӣ.
    rule_code = models.CharField(max_length=64, blank=True, default="")
    visibility = models.CharField(
        max_length=16,
        choices=RiskVisibility.choices,
        default=RiskVisibility.NORMAL,
    )

    closed_at = models.DateTimeField(null=True, blank=True)
    close_reason = models.TextField(blank=True, default="")

    class Meta:
        db_table = "executive_project_risk"
        ordering = ["-exposure", "-identified_at", "pk"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(probability__gte=1, probability__lte=5),
                name="ck_executive_risk_probability",
            ),
            models.CheckConstraint(
                condition=models.Q(impact__gte=1, impact__lte=5),
                name="ck_executive_risk_impact",
            ),
            # Инварианти ҳастаӣ: сутуни ҳосилшуда ҳеҷ гоҳ бо ду тирааш
            # носозгор нашавад — ниг. docstring-и модул.
            models.CheckConstraint(
                condition=models.Q(exposure=models.F("probability") * models.F("impact")),
                name="ck_executive_risk_exposure",
            ),
            # ЯК хатари КУШОДА ба ҳар (лоиҳа, қоида) — идемпотентии §53/§54.
            models.UniqueConstraint(
                fields=["company", "project", "rule_code"],
                condition=models.Q(
                    deleted_at__isnull=True,
                    project__isnull=False,
                    status__in=OPEN_RISK_STATUSES,
                )
                & ~models.Q(rule_code=""),
                name="uq_executive_risk_system_rule",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status"], name="ix_exec_risk_status"),
            models.Index(fields=["company", "project"], name="ix_exec_risk_project"),
            models.Index(fields=["company", "visibility"], name="ix_exec_risk_visibility"),
        ]

    def __str__(self) -> str:
        return f"{self.title[:60]} [{self.level}]"

    # --- ёридиҳандаҳои домен --------------------------------------------------
    @property
    def is_open(self) -> bool:
        return self.status in OPEN_RISK_STATUSES

    def apply_scores(self, *, probability: int, impact: int) -> None:
        """``probability``/``impact``-ро мегузорад ва ҳосилаҳоро аз нав месозад.

        ЯГОНА роҳи иваз кардани ин ду майдон — ҳатто дар shell. Бе он касе
        ``risk.probability = 5; risk.save()`` менавишт ва сатр аз constraint
        меафтод (ё бадтар: ``level``-и кӯҳна дар филтр мемонд).
        """
        self.probability = int(probability)
        self.impact = int(impact)
        self.exposure = self.probability * self.impact
        self.level = risk_level_for(self.exposure)


# =============================================================================
# Баҳогузорӣ, чора, бознигарӣ, таърих
# =============================================================================
class _AppendOnly(InventoryModel):
    """Сатри ТАҒЙИРНОПАЗИР — ҳамон қарордоди ``portal.CustomerRequestStatusHistory``.

    Ҳимоя дар Python аст, на танҳо дар review: таърихи «ислоҳшуда» аслан
    таърих нест ва як сатри тағйирёфта тамоми занҷири далелро бемаъно мекунад.
    """

    class Meta:
        abstract = True

    def save(self, *args: Any, **kwargs: Any) -> None:
        if not self._state.adding:
            raise DjangoValidationError("Сатри таърихи хатар тағйирнопазир аст.")
        super().save(*args, **kwargs)

    def delete(self, *args: Any, **kwargs: Any):  # pragma: no cover — роҳи муҳофизатшуда
        raise DjangoValidationError("Сатри таърихи хатар нест карда намешавад.")


class RiskAssessment(_AppendOnly):
    """Як баҳогузорӣ — «дар фалон рӯз хатар чунин баҳо гирифт».

    Сатри ҷорӣ дар ``ProjectRisk`` мемонад; ин ҷадвал ТАЪРИХ аст ва графики
    «хатар чӣ тавр ҳаракат кард»-ро таъмин мекунад.
    """

    risk = models.ForeignKey(ProjectRisk, on_delete=models.CASCADE, related_name="assessments")
    probability = models.PositiveSmallIntegerField()
    impact = models.PositiveSmallIntegerField()
    exposure = models.PositiveSmallIntegerField()
    comment = models.TextField(blank=True, default="")
    assessed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    assessed_at = models.DateTimeField(db_index=True)

    class Meta:
        db_table = "executive_risk_assessment"
        ordering = ["-assessed_at", "-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(probability__gte=1, probability__lte=5),
                name="ck_executive_risk_assess_probability",
            ),
            models.CheckConstraint(
                condition=models.Q(impact__gte=1, impact__lte=5),
                name="ck_executive_risk_assess_impact",
            ),
            models.CheckConstraint(
                condition=models.Q(exposure=models.F("probability") * models.F("impact")),
                name="ck_executive_risk_assess_exposure",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "risk"], name="ix_exec_risk_assess"),
        ]

    def __str__(self) -> str:
        return f"assess:{self.risk_id}:{self.exposure}"


class RiskMitigationAction(InventoryModel):
    """Чораи коҳиш — ЯГОНА ҷадвале, ки таҳрир мешавад.

    Бар хилофи баҳогузорӣ ва бознигарӣ, чора ПЛАН аст: он мӯҳлат мегирад,
    фоиз ҷамъ мекунад ва бо ҳолат ҳаракат мекунад.
    """

    risk = models.ForeignKey(ProjectRisk, on_delete=models.CASCADE, related_name="mitigations")
    action = models.TextField()
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    due_date = models.DateField(null=True, blank=True, db_index=True)
    status = models.CharField(
        max_length=16,
        choices=MitigationStatus.choices,
        default=MitigationStatus.PLANNED,
        db_index=True,
    )
    progress_percent = models.PositiveSmallIntegerField(default=0)
    completed_at = models.DateTimeField(null=True, blank=True)
    note = models.TextField(blank=True, default="")

    class Meta:
        db_table = "executive_risk_mitigation"
        ordering = ["due_date", "created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(progress_percent__gte=0, progress_percent__lte=100),
                name="ck_executive_risk_mitigation_progress",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "risk"], name="ix_exec_risk_mitigation"),
        ]

    def __str__(self) -> str:
        return f"mitigation:{self.risk_id}:{self.status}"


class RiskReview(_AppendOnly):
    """Бознигарии даврӣ (§56) — «кӣ, кай ва чиро тағйир дод».

    Аз ``RiskAssessment`` бо он фарқ мекунад, ки ҲАРДУ ҳолат (кӯҳна ва нав)-ро
    нигоҳ медорад: ҳисоботи «хатарҳо дар ин семоҳа чӣ тавр ҳаракат карданд» аз
    ҳамин ҷадвал сохта мешавад ва он ба ду сатри пайдарпайи баҳогузорӣ такя
    намекунад.
    """

    risk = models.ForeignKey(ProjectRisk, on_delete=models.CASCADE, related_name="reviews")
    old_probability = models.PositiveSmallIntegerField()
    new_probability = models.PositiveSmallIntegerField()
    old_impact = models.PositiveSmallIntegerField()
    new_impact = models.PositiveSmallIntegerField()
    comment = models.TextField(blank=True, default="")
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    reviewed_at = models.DateTimeField(db_index=True)

    class Meta:
        db_table = "executive_risk_review"
        ordering = ["-reviewed_at", "-created_at"]
        indexes = [
            models.Index(fields=["company", "risk"], name="ix_exec_risk_review"),
        ]

    def __str__(self) -> str:
        return f"review:{self.risk_id}"


class RiskStatusHistory(_AppendOnly):
    """Таърихи гузариши ҳолат — APPEND-ONLY."""

    risk = models.ForeignKey(ProjectRisk, on_delete=models.CASCADE, related_name="status_history")
    from_status = models.CharField(max_length=16, blank=True, default="")
    to_status = models.CharField(max_length=16, choices=RiskStatus.choices)
    reason = models.CharField(max_length=255, blank=True, default="")
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )

    class Meta:
        db_table = "executive_risk_status_history"
        ordering = ["risk", "created_at"]
        indexes = [
            models.Index(fields=["company", "risk"], name="ix_exec_risk_history"),
        ]

    def __str__(self) -> str:
        return f"risk-status:{self.risk_id}:{self.to_status}"
