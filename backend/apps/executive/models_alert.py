"""Огоҳӣ ва қоидаҳои он (Phase 10.6, §60, §64, §65, §111, §132).

*** §111 — ҲЕҶ ``eval``, ҲЕҶ ИФОДАИ ХУДСОХТ ***

Роҳи «чандирӣ» ин мебуд, ки ``ExecutiveAlertRule`` майдони ``expression``
дошта бошад ва муҳаррик онро ҳисоб кунад. Он ОШКОРО рад шудааст: ҳар чунин
майдон дар амал забони ҳисобкунии корбарӣ дар дохили ERP месозад — инъексия,
ҳисоби бесарҳад ва натиҷаи такрорнашаванда.

Ба ҷои он қоида СЕ ҷузъи АТОМӢ дорад::

    metric (аз РӮЙХАТИ САФЕДи код) · operator (gt|gte|lt|lte|eq) · threshold

Реестри метрикаҳо дар ``alert_metrics.py`` аст ва он ҳамчун КОД зиндагӣ
мекунад. Метрикаи ношинос дар вақти валидатсия рад мешавад, на дар вақти
иҷрои қоида — вагарна қоидаи вайрон дар база менишаст ва ҳар соат хомӯшона
меафтод.

*** §64 — ДЕДУПЛИКАТСИЯ ***

``fingerprint = sha256(company | project | rule_code | source_key)``.

Агар огоҳии КУШОДА бо ҳамон нақши ангушт бошад, сатри НАВ сохта намешавад:
``last_seen_at``, ``occurrence_count`` ва ``metric_value`` навсозӣ мешаванд.
Ҳимояи охирин ``uq_executive_alert_open_fingerprint``-и партиалист — он
танҳо огоҳиҳои КУШОДА-ро мебандад, вагарна огоҳии ҳалшудаи моҳи гузашта
пайдоиши дубораи ҳамон мушкилро абадан манъ мекард.

*** §65 — ҲАЛЛИ ХУДКОР ВА ЧАРО ``ready_for_review`` МАЙДОНИ BOOL АСТ ***

Вақте шароит бартараф мешавад, ду роҳ буд: (а) ҳолати нави ``ready_for_review``
илова кунем, (б) майдони bool. Ҳолати нав РАД шуд — он матритсаи гузаришро
ду баробар мекард ва ҳар мизоҷ маҷбур мешуд ҳолати нави номаълумро коркард
кунад. Майдони bool ҳамон маълумотро медиҳад ва ба матритса даст намерасонад:

* ``rule.auto_resolve=True`` → огоҳӣ ``resolved`` мешавад бо
  ``resolved_reason="condition_cleared"``;
* ``rule.auto_resolve=False`` → огоҳӣ КУШОДА мемонад, вале
  ``ready_for_review=True`` мегирад — одам бояд онро бубинад ва бандад.

*** §132 — ОГОҲИИ «МУРДА» МАНЪ АСТ ***

``source_type``/``source_id`` ҳатмист барои ҳар огоҳии система: банди рӯйхат
бояд ба саҳифаи объекти ВОҚЕӢ бибарад. Огоҳие, ки ба ҳеҷ ҷо намебарад,
корбарро ба ҷустуҷӯи дастӣ маҷбур мекунад ва пас аз ду ҳафта ҳама онро
нодида мегиранд.

*** PII ***

``detail`` JSON аст ва танҳо РАҚАМ ва КОД мегирад (қимати метрика, остона,
коди лоиҳа). Ном, телефон ва матни озод ба он намераванд: огоҳӣ дар inbox-и
ҳар роҳбар пайдо мешавад ва ҳеҷ филтри иҷозат надорад.
"""

from __future__ import annotations

import hashlib
from typing import Any, Final

from django.conf import settings
from django.db import models

from apps.common.domain import InventoryModel

__all__ = [
    "OPEN_ALERT_STATUSES",
    "RESOLVED_REASON_CONDITION_CLEARED",
    "RESOLVED_REASON_MANUAL",
    "AlertCategory",
    "AlertOperator",
    "AlertSeverity",
    "AlertStatus",
    "ExecutiveAlert",
    "ExecutiveAlertAcknowledgement",
    "ExecutiveAlertAssignment",
    "ExecutiveAlertRule",
    "alert_fingerprint",
    "compare",
]


# =============================================================================
# Луғатҳо
# =============================================================================
class AlertCategory(models.TextChoices):
    """Домени огоҳӣ (§60) — 11 категория, на зиёд ва на кам."""

    SCHEDULE = "schedule", "Schedule"
    FINANCE = "finance", "Finance"
    SALES = "sales", "Sales"
    PROCUREMENT = "procurement", "Procurement"
    WAREHOUSE = "warehouse", "Warehouse"
    QUALITY = "quality", "Quality"
    WORKFORCE = "workforce", "Workforce"
    CUSTOMER = "customer", "Customer"
    HANDOVER = "handover", "Handover"
    COMPLIANCE = "compliance", "Compliance"
    SYSTEM = "system", "System"


class AlertOperator(models.TextChoices):
    """Муқоисаи қоида. ПАНҶ амал ва бас — ниг. docstring-и модул (§111)."""

    GT = "gt", "Greater than"
    GTE = "gte", "Greater than or equal"
    LT = "lt", "Less than"
    LTE = "lte", "Less than or equal"
    EQ = "eq", "Equal"


class AlertSeverity(models.TextChoices):
    INFO = "info", "Info"
    WARNING = "warning", "Warning"
    HIGH = "high", "High"
    CRITICAL = "critical", "Critical"


class AlertStatus(models.TextChoices):
    OPEN = "open", "Open"
    ACKNOWLEDGED = "acknowledged", "Acknowledged"
    IN_PROGRESS = "in_progress", "In progress"
    RESOLVED = "resolved", "Resolved"
    DISMISSED = "dismissed", "Dismissed"


#: Огоҳии «зинда» — маҳз онҳо дедупликатсия мешаванд ва дар inbox меоянд.
OPEN_ALERT_STATUSES: Final[tuple[str, ...]] = (
    AlertStatus.OPEN,
    AlertStatus.ACKNOWLEDGED,
    AlertStatus.IN_PROGRESS,
)

#: Сабабҳои ҳал — коди МОШИНӢ, на матни озод: UI онҳоро тарҷума мекунад.
RESOLVED_REASON_CONDITION_CLEARED: Final = "condition_cleared"
RESOLVED_REASON_MANUAL: Final = "manual"


def compare(value: Any, operator: str, threshold: Any) -> bool:
    """Муқоисаи қоида — ЯГОНА ҷои ин мантиқ (§111).

    ``value is None`` ҳамеша ``False`` медиҳад: «маълумот нест» шарти
    иҷрошуда НЕСТ. Агар мо онро ҳамчун сифр мешумурдем, ҳар лоиҳаи бе
    маълумот огоҳии «сифр аз остона поин аст» мегирифт.
    """
    if value is None:
        return False
    if operator == AlertOperator.GT:
        return value > threshold
    if operator == AlertOperator.GTE:
        return value >= threshold
    if operator == AlertOperator.LT:
        return value < threshold
    if operator == AlertOperator.LTE:
        return value <= threshold
    if operator == AlertOperator.EQ:
        return value == threshold
    return False


def alert_fingerprint(
    *, company_id: Any, project_id: Any, rule_code: str, source_key: str = ""
) -> str:
    """Нақши ангушти дедупликатсия (§64).

    ``sha256`` истифода мешавад, на ҷамъи сатрҳо: ҳар се ҷузъ метавонанд
    дарозии дилхоҳ дошта бошанд ва сутуни индексшуда бояд дарозии СОБИТ
    гирад. ``None``-и лоиҳа ба сатри ``"-"`` табдил мешавад — вагарна
    ``"None"``-и Python ба қарордоди оммавӣ ворид мешуд.
    """
    raw = "|".join(
        (
            str(company_id),
            "-" if project_id is None else str(project_id),
            rule_code,
            source_key or "-",
        )
    )
    return hashlib.sha256(raw.encode()).hexdigest()


# =============================================================================
# Қоида
# =============================================================================
class ExecutiveAlertRule(InventoryModel):
    """Қоидаи огоҳӣ: ``metric`` · ``operator`` · ``threshold``.

    ``code`` дар доираи ширкат ягона аст ва маҳз ӯ ба ``fingerprint`` меравад:
    номи қоида (``name``) метавонад иваз шавад ва набояд занҷири
    дедупликатсияро бишканад.

    ``cooldown_hours`` пас аз ҲАЛ кор мекунад: агар ҳамон шароит зудтар аз
    ин муддат такрор шавад, огоҳии НАВ сохта намешавад. Бе он як метрикаи
    марзӣ (масалан ``vac`` дар атрофи остона) ҳар соат огоҳии нав месохт.
    """

    code = models.CharField(max_length=64)
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    category = models.CharField(max_length=16, choices=AlertCategory.choices, db_index=True)
    #: ТАНҲО коди реестри ``alert_metrics.ALERT_METRICS``. Валидатсия дар
    #: serializer ва дар сервис; ``choices`` ин ҷо НЕСТ, зеро реестр дар код
    #: мерӯяд ва ҳар илова migration талаб мекард.
    metric = models.CharField(max_length=64)
    operator = models.CharField(max_length=8, choices=AlertOperator.choices)
    threshold = models.DecimalField(max_digits=18, decimal_places=4)
    severity = models.CharField(
        max_length=16,
        choices=AlertSeverity.choices,
        default=AlertSeverity.WARNING,
    )
    is_active = models.BooleanField(default=True)
    auto_resolve = models.BooleanField(default=True)
    cooldown_hours = models.PositiveSmallIntegerField(default=0)

    class Meta:
        db_table = "executive_alert_rule"
        ordering = ["category", "code"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_executive_alert_rule_code",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "is_active"], name="ix_exec_alert_rule_active"),
        ]

    def __str__(self) -> str:
        return f"{self.code}:{self.metric}{self.operator}{self.threshold}"


# =============================================================================
# Огоҳӣ
# =============================================================================
class ExecutiveAlert(InventoryModel):
    """Як огоҳии зинда ё бойгонишуда.

    ``rule`` ``SET_NULL`` аст ва ``rule_code`` НУСХАи матнии код: огоҳӣ пас аз
    ҳазфи қоида набояд «беном» шавад — таърих ва ``fingerprint`` бояд бидуни
    ҷадвали қоида хонда шаванд.

    ``project`` ``null`` мешавад барои огоҳии сатҳи ШИРКАТ (масалан
    «гардиши пул»). Scope-и лоиҳа дар қабати view татбиқ мешавад ва огоҳии
    бе лоиҳа ба ҳар соҳиби ``executive.view`` намоён аст.
    """

    rule = models.ForeignKey(
        ExecutiveAlertRule,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="alerts",
    )
    #: Нусхаи матнии ``rule.code``; барои огоҳии ДАСТӢ калиди дастӣ мемонад.
    rule_code = models.CharField(max_length=64, blank=True, default="")
    category = models.CharField(max_length=16, choices=AlertCategory.choices, db_index=True)
    severity = models.CharField(max_length=16, choices=AlertSeverity.choices, db_index=True)
    #: Калиди i18n, на матни тайёр — backend забони корбарро тахмин намезанад.
    title_key = models.CharField(max_length=128)
    #: Танҳо рақам ва код — ниг. docstring-и модул (PII).
    detail = models.JSONField(default=dict, blank=True)

    project = models.ForeignKey(
        "projects.Project",
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="executive_alerts",
    )
    fingerprint = models.CharField(max_length=64, db_index=True)

    status = models.CharField(
        max_length=16,
        choices=AlertStatus.choices,
        default=AlertStatus.OPEN,
        db_index=True,
    )
    metric_value = models.DecimalField(max_digits=18, decimal_places=4, null=True, blank=True)
    threshold_value = models.DecimalField(max_digits=18, decimal_places=4, null=True, blank=True)

    first_seen_at = models.DateTimeField(db_index=True)
    last_seen_at = models.DateTimeField(db_index=True)
    occurrence_count = models.PositiveIntegerField(default=1)

    acknowledged_at = models.DateTimeField(null=True, blank=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    resolved_reason = models.CharField(max_length=32, blank=True, default="")
    #: §65 — «шароит бартараф шуд, вале қоида ``auto_resolve`` надорад».
    ready_for_review = models.BooleanField(default=False)
    dismissed_reason = models.CharField(max_length=255, blank=True, default="")

    #: §132 — истиноди объекти манбаъ. Ҷуфти generic, на FK: манбаъ метавонад
    #: лоиҳа, PO, нақшаи қистӣ ё нуқс бошад ва FK-и мушаххас ин ҷадвалро ба
    #: ҳамаи доменҳо вобаста мекард.
    source_type = models.CharField(max_length=32, blank=True, default="")
    source_id = models.CharField(max_length=64, blank=True, default="")

    class Meta:
        db_table = "executive_alert"
        ordering = ["-last_seen_at", "-created_at"]
        constraints = [
            # §64 — як огоҳии КУШОДА ба ҳар нақши ангушт.
            models.UniqueConstraint(
                fields=["company", "fingerprint"],
                condition=models.Q(deleted_at__isnull=True, status__in=OPEN_ALERT_STATUSES),
                name="uq_executive_alert_open_fingerprint",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status"], name="ix_exec_alert_status"),
            models.Index(fields=["company", "severity"], name="ix_exec_alert_severity"),
            models.Index(fields=["company", "project"], name="ix_exec_alert_project"),
        ]

    def __str__(self) -> str:
        return f"{self.rule_code or self.title_key}:{self.status}"

    @property
    def is_open(self) -> bool:
        return self.status in OPEN_ALERT_STATUSES

    @property
    def source_link(self) -> dict[str, Any]:
        """§132 — навъ + id барои гузариш ба саҳифаи домен.

        Ҳамеша объект бармегардонад (ҳатто вақте манбаъ холист), то мизоҷ
        ду шакли гуногуни ҷавобро коркард накунад.
        """
        return {"type": self.source_type or "", "id": self.source_id or ""}


class _AlertUserEvent(InventoryModel):
    """Пойгоҳи муштараки «кӣ, кай ва бо кадом ёддошт» барои огоҳӣ."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    at = models.DateTimeField(db_index=True)
    note = models.TextField(blank=True, default="")

    class Meta:
        abstract = True


class ExecutiveAlertAcknowledgement(_AlertUserEvent):
    """«Ман инро дидам». Ҷадвали ҶУДО, на майдон дар огоҳӣ.

    Огоҳии як лоиҳа метавонад ба чанд роҳбар дахл дошта бошад ва ҳар кадом
    мустақилона онро эътироф мекунад — майдони ``acknowledged_by``-и якка
    охирин имзоро мегузошт ва боқиро мепӯшонид.
    """

    alert = models.ForeignKey(
        ExecutiveAlert, on_delete=models.CASCADE, related_name="acknowledgements"
    )

    class Meta:
        db_table = "executive_alert_acknowledgement"
        ordering = ["-at"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "alert", "user"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_executive_alert_ack_user",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "alert"], name="ix_exec_alert_ack"),
        ]

    def __str__(self) -> str:
        return f"ack:{self.alert_id}:{self.user_id}"


class ExecutiveAlertAssignment(_AlertUserEvent):
    """«Ин ба фалон кас супорида шуд» — манбаи бахши «интизори қарори ман»."""

    alert = models.ForeignKey(ExecutiveAlert, on_delete=models.CASCADE, related_name="assignments")

    class Meta:
        db_table = "executive_alert_assignment"
        ordering = ["-at"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "alert", "user"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_executive_alert_assignment_user",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "alert"], name="ix_exec_alert_assignment"),
            models.Index(fields=["company", "user"], name="ix_exec_alert_assignee"),
        ]

    def __str__(self) -> str:
        return f"assign:{self.alert_id}:{self.user_id}"
