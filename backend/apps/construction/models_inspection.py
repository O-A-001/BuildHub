"""Моделҳои санҷиш ва назорати сифат (Phase 5.6).

*** ЧАРО SNAPSHOT, НА ИСТИНОДИ ЗИНДА БА ШАБЛОН ***

Санҷиш ҳуҷҷати ҳуқуқист: он тасдиқ мекунад, ки дар фалон рӯз фалон бандҳо
санҷида шудаанд. Агар натиҷа ба ``InspectionTemplateItem``-и ЗИНДА истинод
кунад, кофист, ки касе пас аз як сол банди «сипари барқ» -ро аз шаблон
хориҷ кунад — ва санҷиши гузашта ба таври ретроактивӣ маънои дигар мегирад.
Бинобар ин ``Inspection.template_snapshot`` нусхаи ПУРРАи шаблон дар лаҳзаи
сохтан аст ва ҳар ``InspectionItemResult`` майдонҳои муҳимро (``title``,
``is_critical``, ``requires_evidence``) низ денормализатсия карда нигоҳ
медорад. Шаблон озодона таҳрир мешавад — таърих даст намехӯрад.

*** ЧАРО НУҚС (ConstructionDefect) ИН ҶО НЕСТ ***

Модели нуқс ба домени 5.7 тааллуқ дорад. Ин ҷо танҳо НИЯТ сабт мешавад:
``InspectionItemResult.corrective_action_required``. Домени 5.7 аз ин парчам
нуқс месозад ва FK-и худро ба ``InspectionItemResult`` илова мекунад — ду
модели «нуқс» дар ду ҷо сохтан маҳз ҳамон хатоест, ки Phase 4-ро гарон кард.

*** ЧАРО СЕРТИФИКАТ ФАЙЛИ ВОҚЕӢ ТАЛАБ МЕКУНАД ***

``QualityCertificate`` ҳуҷҷат намесозад — он ҳуҷҷати БЕРУНАи воқеиро (аз
лаборатория, нозирот, ташкилоти оташнишонӣ) сабт мекунад. Бинобар ин гузариш
ба ``issued`` бе файли ``ready`` манъ аст (қоида дар қабати service): сертификати
рақамдори бе ҳуҷҷат ҳамон ҷаълкорист, танҳо дар шакли базавӣ.
"""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.common.domain import InventoryModel

from .models import ConstructionLocation

#: Ҳадди бандҳои як шаблон. Маҳдудият қасдан аст: ``template_snapshot`` ба ҳар
#: санҷиш нусхабардорӣ мешавад ва шаблони 500-бандӣ ҳар сатри санҷишро ба
#: сад килобайт JSON табдил медод.
MAX_TEMPLATE_ITEMS = 200


class InspectionType(models.TextChoices):
    """Навъи санҷиш — тартиби ҷамъбаст ва масъулро муайян мекунад."""

    STRUCTURAL = "structural", "Structural"
    ELECTRICAL = "electrical", "Electrical"
    PLUMBING = "plumbing", "Plumbing"
    FINISHING = "finishing", "Finishing"
    FIRE_SAFETY = "fire_safety", "Fire safety"
    WATERPROOFING = "waterproofing", "Waterproofing"
    CONCRETE = "concrete", "Concrete"
    HANDOVER = "handover", "Handover"
    CUSTOM = "custom", "Custom"


class InspectionStatus(models.TextChoices):
    """Ҳолати санҷиш.

    ``conditional`` ҳолати мустақил аст, на «passed бо эзоҳ»: он маънои
    «қабул шуд, вале бандҳои афтода бояд то мӯҳлат ислоҳ шаванд»-ро дорад ва
    дар ҳисобот бояд аз ``passed`` фарқ кунад.
    """

    DRAFT = "draft", "Draft"
    SCHEDULED = "scheduled", "Scheduled"
    IN_PROGRESS = "in_progress", "In progress"
    PASSED = "passed", "Passed"
    FAILED = "failed", "Failed"
    CONDITIONAL = "conditional", "Conditional"
    CANCELLED = "cancelled", "Cancelled"


#: Ҳолатҳое, ки санҷишро анҷомёфта мешуморанд — сатр аз ин ҷо танҳо бо
#: ``reopen``-и ошкоро тағйир меёбад.
FINAL_STATUSES = frozenset(
    {
        InspectionStatus.PASSED,
        InspectionStatus.FAILED,
        InspectionStatus.CONDITIONAL,
        InspectionStatus.CANCELLED,
    }
)


class ItemResult(models.TextChoices):
    """Ҷавоби банд.

    ``NOT_CHECKED`` қимати пешфарз аст ва маҳз «ҷавоб дода нашуд»-ро мефаҳмонад
    — бинобар ин submit-и санҷиш бо ҳатто як банди ``not_checked`` рад мешавад.
    ``NOT_APPLICABLE`` баръакс ҷавоби ПУРРА аст: банд ба ин объект дахл надорад.
    """

    PASS = "pass", "Pass"
    FAIL = "fail", "Fail"
    NOT_APPLICABLE = "not_applicable", "Not applicable"
    NOT_CHECKED = "not_checked", "Not checked"


class ItemSeverity(models.TextChoices):
    """Вазнинии банди афтода — асоси авлавияти нуқси домени 5.7."""

    MINOR = "minor", "Minor"
    MAJOR = "major", "Major"
    CRITICAL = "critical", "Critical"


class ApprovalDecision(models.TextChoices):
    """Қарори тасдиқкунанда."""

    APPROVED = "approved", "Approved"
    REJECTED = "rejected", "Rejected"


class CertificateType(models.TextChoices):
    """Навъи ҳуҷҷати сифат — аз рӯи он ки КӢ онро додааст."""

    MATERIAL = "material", "Material certificate"
    WORK_ACCEPTANCE = "work_acceptance", "Work acceptance act"
    COMMISSIONING = "commissioning", "Commissioning certificate"
    FIRE_SAFETY = "fire_safety", "Fire safety certificate"
    ELECTRICAL = "electrical", "Electrical safety certificate"
    LAB_TEST = "lab_test", "Laboratory test report"
    OTHER = "other", "Other"


class CertificateStatus(models.TextChoices):
    """Ҳолати сертификат.

    Ҳолати ҷудогонаи ``expired`` қасдан ВУҶУД НАДОРАД. Мӯҳлат аз ``expires_at``
    ҲИСОБ мешавад (``QualityCertificate.is_expired``): ҳолати сабтшуда ва
    санаи мӯҳлат ду манбаи ҳақиқат месохтанд ва аввалин рӯзи бе кор кардани
    вазифаи фонӣ ҳисоботро дурӯғ мекард.
    """

    DRAFT = "draft", "Draft"
    ISSUED = "issued", "Issued"
    REVOKED = "revoked", "Revoked"


class InspectionTemplate(InventoryModel):
    """Шаблони санҷиш — рӯйхати бандҳое, ки инспектор мегузарад.

    ``version`` ҳангоми ҳар тағйири таркиби бандҳо як воҳид зиёд мешавад ва ба
    ``Inspection.template_version`` нусхабардорӣ мешавад: ин ягона роҳи ҷавоб
    ба саволи «ин санҷиш аз кадом таҳрири шаблон гузашт» аст.
    """

    code = models.CharField(max_length=64)
    name = models.CharField(max_length=255)
    inspection_type = models.CharField(
        max_length=20, choices=InspectionType.choices, default=InspectionType.CUSTOM
    )
    description = models.TextField(blank=True, default="")
    #: Таҳрири таркиби бандҳо — ниг. docstring-и синф.
    version = models.PositiveIntegerField(default=1)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "construction_inspection_template"
        ordering = ["inspection_type", "name"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_inspection_template_code",
            ),
            models.CheckConstraint(
                condition=models.Q(version__gte=1),
                name="ck_inspection_template_version_positive",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "inspection_type", "is_active"]),
        ]

    def __str__(self) -> str:
        return f"{self.code} — {self.name} (v{self.version})"


class InspectionTemplateItem(InventoryModel):
    """Банди шаблон.

    ``is_critical`` майдони асосии домен аст: банди критикии афтода «гузашт»-и
    санҷишро ТАМОМАН манъ мекунад (``InspectionCriticalFailure``). Бинобар ин он
    ба ``template_snapshot`` ва ба ҳар ``InspectionItemResult`` нусха мешавад —
    хомӯшона критикӣ будани бандро баъд аз санҷиш иваз кардан имконнопазир аст.
    """

    template = models.ForeignKey(InspectionTemplate, on_delete=models.CASCADE, related_name="items")
    code = models.CharField(max_length=64)
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    #: Чӣ гуна «гузашт» ҳисоб мешавад — матни меъёр, то инспектор тахмин назанад.
    acceptance_criteria = models.TextField(blank=True, default="")
    is_critical = models.BooleanField(default=False)
    #: Банде, ки бе далели визуалӣ қабул намешавад (масалан гидроизолятсия).
    requires_evidence = models.BooleanField(default=False)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "construction_inspection_template_item"
        ordering = ["template", "sort_order", "code"]
        constraints = [
            models.UniqueConstraint(
                fields=["template", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_inspection_template_item_code",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "template", "sort_order"]),
        ]

    def __str__(self) -> str:
        return f"{self.code} — {self.title}"


class Inspection(InventoryModel):
    """Санҷиши воқеӣ дар объект.

    Ҷойгиршавӣ ихтиёрист (санҷиши сатҳи лоиҳа вуҷуд дорад), вале агар дода
    шавад, ҳатман ба ҲАМОН лоиҳа тааллуқ дорад — санҷиш дар
    ``services_inspection`` аст, на дар serializer.
    """

    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="inspections"
    )
    location = models.ForeignKey(
        ConstructionLocation,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="inspections",
    )
    #: Шаблон метавонад баъдтар ҳазф шавад — таърих аз ``template_snapshot``
    #: мехонад, бинобар ин ин ҷо ``SET_NULL`` бехатар аст.
    template = models.ForeignKey(
        InspectionTemplate,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="inspections",
    )
    #: Таҳрири шаблон дар лаҳзаи сохтан — ниг. docstring-и модул.
    template_version = models.PositiveIntegerField(default=0)
    template_snapshot = models.JSONField(default=dict, blank=True)

    title = models.CharField(max_length=255)
    inspection_type = models.CharField(max_length=20, choices=InspectionType.choices)
    status = models.CharField(
        max_length=20, choices=InspectionStatus.choices, default=InspectionStatus.DRAFT
    )
    inspector = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="construction_inspections",
    )

    scheduled_at = models.DateTimeField(null=True, blank=True)
    started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    #: Мӯҳлати ислоҳи бандҳо барои натиҷаи ``conditional``.
    conditions_due_at = models.DateTimeField(null=True, blank=True)

    notes = models.TextField(blank=True, default="")
    #: Ҷамъбасти ададии натиҷа (pass/fail/n-a/критикӣ) — то ҳисобот барои ҳар
    #: сатр даҳҳо банди фарзандро аз нав нашуморад.
    result_summary = models.JSONField(default=dict, blank=True)
    reopened_count = models.PositiveSmallIntegerField(default=0)

    approved_at = models.DateTimeField(null=True, blank=True)
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "construction_inspection"
        ordering = ["-scheduled_at", "-created_at"]
        constraints = [
            # Санҷиш пеш аз оғоз анҷом шуда наметавонад. Дар база гузошта
            # мешавад, на танҳо дар service: сатрҳои воридотӣ ва скриптҳои
            # маъмурӣ ҳам аз ҳамин дарвоза мегузаранд.
            models.CheckConstraint(
                condition=(
                    models.Q(started_at__isnull=True)
                    | models.Q(completed_at__isnull=True)
                    | models.Q(completed_at__gte=models.F("started_at"))
                ),
                name="ck_inspection_completed_after_start",
            ),
            models.CheckConstraint(
                condition=models.Q(reopened_count__gte=0),
                name="ck_inspection_reopened_nonnegative",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project", "status"]),
            models.Index(fields=["company", "status", "scheduled_at"]),
            models.Index(fields=["project", "inspection_type"]),
            models.Index(fields=["inspector", "status"]),
        ]

    def __str__(self) -> str:
        return f"{self.inspection_type}:{self.title}"

    @property
    def is_final(self) -> bool:
        """Санҷиш анҷом ёфтааст — тағйири мустақим манъ, танҳо ``reopen``."""
        return self.status in FINAL_STATUSES

    @property
    def snapshot_items(self) -> list[dict]:
        """Бандҳои шаблон дар лаҳзаи сохтан (рӯйхати холӣ, агар набошад)."""
        items = (self.template_snapshot or {}).get("items")
        return list(items) if isinstance(items, list) else []


class InspectionItemResult(InventoryModel):
    """Ҷавоби як банди санҷиш.

    ``title``/``is_critical``/``requires_evidence`` нусхаи snapshot мебошанд, на
    истиноди зинда — сабаб дар docstring-и модул.
    """

    inspection = models.ForeignKey(
        Inspection, on_delete=models.CASCADE, related_name="item_results"
    )
    #: Коди банд аз snapshot — калиди мувофиқати натиҷа ва банди шаблон.
    item_key = models.CharField(max_length=64)
    title = models.CharField(max_length=255)
    is_critical = models.BooleanField(default=False)
    requires_evidence = models.BooleanField(default=False)
    sort_order = models.PositiveIntegerField(default=0)

    result = models.CharField(
        max_length=20, choices=ItemResult.choices, default=ItemResult.NOT_CHECKED
    )
    comment = models.TextField(blank=True, default="")
    severity = models.CharField(max_length=10, choices=ItemSeverity.choices, blank=True, default="")
    corrective_action_required = models.BooleanField(default=False)
    checked_at = models.DateTimeField(null=True, blank=True)
    checked_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "construction_inspection_item_result"
        ordering = ["inspection", "sort_order", "item_key"]
        constraints = [
            models.UniqueConstraint(
                fields=["inspection", "item_key"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_inspection_item_result_key",
            ),
            # Вазнинӣ маънои худро танҳо ҳамроҳи ``fail`` дорад. Ду ҷиҳати
            # ҳамон қоида ҷудо гузошта шудаанд, то паёми базавӣ нишон диҳад,
            # КИ кадом тараф вайрон шуд.
            models.CheckConstraint(
                condition=~models.Q(result="fail") | ~models.Q(severity=""),
                name="ck_inspection_item_severity_required_on_fail",
            ),
            models.CheckConstraint(
                condition=models.Q(result="fail") | models.Q(severity=""),
                name="ck_inspection_item_severity_only_on_fail",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "inspection", "result"]),
            models.Index(fields=["inspection", "is_critical", "result"]),
        ]

    def __str__(self) -> str:
        return f"{self.item_key}={self.result}"

    @property
    def is_critical_failure(self) -> bool:
        """Банди критикии афтода — сабаби ягонаи манъи ``passed``."""
        return self.is_critical and self.result == ItemResult.FAIL


class InspectionEvidence(InventoryModel):
    """Далели визуалии банд (акс/ҳуҷҷат) — ҳамеша файли ПРИВАТ.

    Файл ба ``files.FileObject`` тааллуқ дорад ва танҳо тавассути
    ``files.services.download_url`` дастрас мешавад; роҳи хоми storage ба ҳеҷ
    ҷавоб намебарояд (ҳамон қарордоди ``crm.services_attachments``).
    """

    inspection = models.ForeignKey(Inspection, on_delete=models.CASCADE, related_name="evidence")
    #: Далел метавонад ба тамоми санҷиш тааллуқ дошта бошад (акси умумии объект),
    #: бинобар ин пайванд ба банд ихтиёрист.
    item_result = models.ForeignKey(
        InspectionItemResult,
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="evidence",
    )
    file = models.ForeignKey("files.FileObject", on_delete=models.PROTECT, related_name="+")
    caption = models.CharField(max_length=255, blank=True, default="")
    captured_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "construction_inspection_evidence"
        ordering = ["inspection", "created_at"]
        indexes = [
            models.Index(fields=["company", "inspection"]),
            models.Index(fields=["item_result"]),
        ]

    def __str__(self) -> str:
        return f"evidence:{self.inspection_id}:{self.file_id}"


class InspectionApproval(InventoryModel):
    """Қарори тасдиқи санҷиш — сабти ҷудогона, на майдон дар ``Inspection``.

    Ҷадвали ҷудогона лозим аст, зеро санҷиш метавонад рад шавад, аз нав кушода
    шавад ва дубора ба тасдиқ равад: таърихи «кӣ, кай ва чаро қабул/рад кард»
    бояд пурра бимонад, на танҳо қарори охирин.
    """

    inspection = models.ForeignKey(Inspection, on_delete=models.CASCADE, related_name="approvals")
    decision = models.CharField(max_length=20, choices=ApprovalDecision.choices)
    approver = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    decided_at = models.DateTimeField()
    comment = models.TextField(blank=True, default="")
    #: Ҳолати санҷиш дар лаҳзаи қарор — то ҳисобот «чиро тасдиқ карданд»-ро
    #: аз ҳолати ҶОРИИ санҷиш ҷудо карда тавонад.
    status_at_decision = models.CharField(max_length=20, choices=InspectionStatus.choices)

    class Meta:
        db_table = "construction_inspection_approval"
        ordering = ["-decided_at"]
        indexes = [
            models.Index(fields=["company", "inspection", "-decided_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.inspection_id}:{self.decision}"


class QualityCertificate(InventoryModel):
    """Сертификати сифат — сабти ҳуҷҷати БЕРУНАи воқеӣ.

    Ниг. docstring-и модул: ин ҷо ҳуҷҷат сохта намешавад. Рақам, сана, додашуда
    ва файли ``ready`` — маҳз ҳамин чор чиз ҳуҷҷатро воқеӣ мекунад.
    """

    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="quality_certificates"
    )
    #: Сертификат метавонад натиҷаи санҷиш бошад (акти қабул), вале ҳатман не —
    #: сертификати масолеҳ пеш аз ҳар санҷиш меояд.
    inspection = models.ForeignKey(
        Inspection,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="certificates",
    )
    number = models.CharField(max_length=128)
    certificate_type = models.CharField(
        max_length=20, choices=CertificateType.choices, default=CertificateType.OTHER
    )
    #: Ташкилоти додаистода — матн, зеро он одатан берун аз система аст.
    issuer = models.CharField(max_length=255)
    issue_date = models.DateField()
    expires_at = models.DateField(null=True, blank=True)
    file = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    status = models.CharField(
        max_length=20, choices=CertificateStatus.choices, default=CertificateStatus.DRAFT
    )
    notes = models.TextField(blank=True, default="")
    revoked_at = models.DateTimeField(null=True, blank=True)
    revoked_reason = models.TextField(blank=True, default="")

    class Meta:
        db_table = "construction_quality_certificate"
        ordering = ["-issue_date", "number"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "number"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_quality_certificate_number",
            ),
            # Мӯҳлат пеш аз санаи додан маъно надорад — ин ҷо, на дар service,
            # зеро ҳар воридоти оммавӣ низ бояд аз ҳамин дарвоза гузарад.
            models.CheckConstraint(
                condition=(
                    models.Q(expires_at__isnull=True)
                    | models.Q(expires_at__gt=models.F("issue_date"))
                ),
                name="ck_quality_certificate_expiry_after_issue",
            ),
            models.CheckConstraint(
                condition=(~models.Q(status="revoked") | models.Q(revoked_at__isnull=False)),
                name="ck_quality_certificate_revoked_has_time",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project", "status"]),
            models.Index(fields=["company", "expires_at"]),
            models.Index(fields=["certificate_type", "status"]),
        ]

    def __str__(self) -> str:
        return f"{self.number} ({self.certificate_type})"

    def is_expired(self, *, on_date=None) -> bool:
        """Мӯҳлат гузаштааст?

        Аз ``status`` вобаста НЕСТ: ҳисобот набояд интизори вазифаи фонӣ шавад,
        ки сатрро ба ``expired`` мегузаронад.
        """
        if self.expires_at is None:
            return False
        from django.utils import timezone

        reference = on_date or timezone.localdate()
        return self.expires_at < reference
