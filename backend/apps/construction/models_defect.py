"""Нуқсҳои сохтмон (snag list) — Phase 5.7.

*** ЧАРО НУҚС ҶАДВАЛИ ҶУДОГОНА ДОРАД, НА «ВАЗИФАИ БО ТЕГИ bug» ***

Нуқс ва вазифа lifecycle-и БУТУНЛАЙ дигар доранд: вазифа «иҷро шуд» мешавад ва
тамом, нуқс бошад бояд аз ҷониби шахси ДИГАР қабул карда шавад ва то он вақт
баста намешавад. Агар нуқс ҳамчун вазифаи бо тег сохта мешуд, ҳамон як
матритсаи гузариш ду сиёсати ба ҳам зидро (худқабулкунӣ мумкин / мумкин нест)
дар як ҷадвал нигоҳ медошт ва «кӣ қабул кард» ҳамчун майдони ихтиёрӣ мемонд —
маҳз он чизе, ки дар таҳвили объект ба харидор баҳс меорад.

*** ЧАРО ``short_code`` ***

Дар майдони сохтмон ба девор коғаз мечаспонанд ва дар акти таҳвил рамз навишта
мешавад. UUID-и 36-ҳарфа барои даст навиштан ва бо радио гуфтан корношоям аст.
Бинобар ин ҳар нуқс рамзи КӮТОҲИ ЧОПШАВАНДА мегирад. Ду талаботи амниятӣ:

1. рамз ҳеҷ маълумоти ҳассос дар худ надорад (на коди лоиҳа, на рақами
   хона, на ҳисобкунаки пайдарпай) — вагарна коғази ба девор часпида ба
   рақибон сохтори лоиҳа ва суръати кори ширкатро мегуфт;
2. кушодани рамз ҳатман auth талаб мекунад — рамз «калид» нест, балки танҳо
   индекси хондашаванда дар доираи ҳамон ширкат.

*** ЧАРО ТАЪРИХИ ҶУДОГОНА СОХТА НАМЕШАВАД ***

``ConstructionStatusHistory`` (``models.py``) қарордоди МУШТАРАКи тамоми модул
аст. Ҷадвали ҳафтуми таърих маънои онро дошт, ки timeline-и ягонаи объект
``UNION``-и ҳафт ҷадвал мешуд. Ин ҷо ``entity_type="construction_defect"``
истифода мешавад.
"""

from __future__ import annotations

from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.common.domain import InventoryModel

#: Дарозии қисми тасодуфии ``short_code``. 8 аломат аз алифбои 32-ҳарфа
#: ≈ 1.1e12 варианти имконпазир медиҳад — барои як ширкат бархӯрд амалан
#: имконнопазир аст ва ҳалқаи такрор дар service қариб ҳеҷ гоҳ намедавад.
SHORT_CODE_RANDOM_LENGTH = 8

#: Префикси рамз — то дар акт ва дар чат фавран фаҳмо шавад, ки ин нуқс аст.
SHORT_CODE_PREFIX = "D-"


class DefectStatus(models.TextChoices):
    """Ҳолатҳои нуқс. Матритсаи гузариш дар ``services_defect`` аст."""

    OPEN = "open", "Open"
    ASSIGNED = "assigned", "Assigned"
    IN_PROGRESS = "in_progress", "In progress"
    READY_FOR_REVIEW = "ready_for_review", "Ready for review"
    RESOLVED = "resolved", "Resolved"
    VERIFIED = "verified", "Verified"
    REOPENED = "reopened", "Reopened"
    REJECTED = "rejected", "Rejected"
    CANCELLED = "cancelled", "Cancelled"


class DefectSeverity(models.TextChoices):
    """Шиддат — «чӣ қадар бад аст», на «чӣ қадар зуд лозим аст»."""

    LOW = "low", "Low"
    MEDIUM = "medium", "Medium"
    HIGH = "high", "High"
    CRITICAL = "critical", "Critical"


class DefectPriority(models.TextChoices):
    """Афзалият — «чӣ қадар зуд». Аз шиддат ҶУДО нигоҳ дошта мешавад.

    Нуқси шиддаташ паст метавонад афзалияти баланд гирад (масалан дар
    квартирае, ки пагоҳ таҳвил мешавад) ва баръакс. Як майдони омехта ин ду
    саволро якҷоя мекард ва филтри «имрӯз чӣ кор кунем» бемаъно мешуд.
    """

    LOW = "low", "Low"
    NORMAL = "normal", "Normal"
    HIGH = "high", "High"
    URGENT = "urgent", "Urgent"


class DefectCategory(models.TextChoices):
    """Гурӯҳи техникии нуқс — барои ҳисоботи «кадом кор бештар нуқс медиҳад»."""

    STRUCTURAL = "structural", "Structural"
    FINISHING = "finishing", "Finishing"
    ELECTRICAL = "electrical", "Electrical"
    PLUMBING = "plumbing", "Plumbing"
    HVAC = "hvac", "HVAC"
    WATERPROOFING = "waterproofing", "Waterproofing"
    FACADE = "facade", "Facade"
    JOINERY = "joinery", "Joinery (doors/windows)"
    SAFETY = "safety", "Safety"
    CLEANLINESS = "cleanliness", "Cleanliness"
    OTHER = "other", "Other"


class ResponsiblePartyKind(models.TextChoices):
    """Кӣ бояд ислоҳ кунад — бригадаи худӣ ё тарафи сеюм.

    Матни озоди ``responsible_party`` ном мегӯяд, ин майдон бошад НАВЪро
    мегӯяд: ҳисоботи «чанд фоизи нуқс аз пудратчиён аст» бе он ғайриимкон
    буд, зеро номҳо дар матн ҳар бор дигар хел навишта мешаванд.
    """

    OWN_CREW = "own_crew", "Own crew"
    SUBCONTRACTOR = "subcontractor", "Subcontractor"
    SUPPLIER = "supplier", "Supplier"
    DESIGNER = "designer", "Designer"
    CLIENT = "client", "Client"
    UNKNOWN = "unknown", "Unknown"


class ConstructionDefect(InventoryModel):
    """Як нуқси ошкоршуда дар лоиҳа.

    Ҳамаи майдонҳои ҳолат (``status``, ``resolved_*``, ``verified_*``) танҳо аз
    қабати service тағйир меёбанд — serializer-и навишт онҳоро умуман надорад.
    """

    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="construction_defects"
    )
    #: Ҷойгиршавӣ ҲАТМист ва PROTECT аст: нуқси бе ҷой дар акти таҳвил
    #: бефоида аст, ва нест кардани ҷой дар ҳолати мавҷуд будани нуқс маънои
    #: гум кардани далели баҳсро дошт.
    location = models.ForeignKey(
        "construction.ConstructionLocation",
        on_delete=models.PROTECT,
        related_name="defects",
    )
    #: Манбаи пайдоиш — санҷиш ё вазифа. Ҳарду ИХТИЁРӢ: нуқсро метавон ҳангоми
    #: гаштугузори оддии сайт ҳам сабт кард. ``SET_NULL`` аст, то нест шудани
    #: манбаъ худи нуқсро набарад.
    source_inspection = models.ForeignKey(
        "construction.Inspection",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="defects",
    )
    source_task = models.ForeignKey(
        "construction.ConstructionTask",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="defects",
    )

    #: Рамзи кӯтоҳи чопшаванда — ниг. docstring-и модул.
    short_code = models.CharField(max_length=16, db_index=True)

    title = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    category = models.CharField(
        max_length=20, choices=DefectCategory.choices, default=DefectCategory.OTHER
    )
    severity = models.CharField(
        max_length=10, choices=DefectSeverity.choices, default=DefectSeverity.MEDIUM
    )
    priority = models.CharField(
        max_length=10, choices=DefectPriority.choices, default=DefectPriority.NORMAL
    )
    status = models.CharField(
        max_length=20, choices=DefectStatus.choices, default=DefectStatus.OPEN, db_index=True
    )

    assigned_to = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="construction_defects",
    )
    responsible_party = models.CharField(max_length=255, blank=True, default="")
    responsible_party_kind = models.CharField(
        max_length=20, choices=ResponsiblePartyKind.choices, default=ResponsiblePartyKind.UNKNOWN
    )

    due_date = models.DateField(null=True, blank=True)
    #: Вақти ошкоршавӣ — метавонад аз вақти сабт фарқ кунад (прораб дар сайт
    #: дид, шом дар офис ворид кард), бинобар ин майдони алоҳида дорад.
    detected_at = models.DateTimeField(default=timezone.now, db_index=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    verified_at = models.DateTimeField(null=True, blank=True)

    #: Ҳалкунанда ва тасдиқкунанда ҶУДО нигоҳ дошта мешаванд — маҳз ҳамин ду
    #: майдон қоидаи «худам ислоҳ кардам, худам қабул кардам»-ро иҷро мекунанд.
    resolved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    resolution_note = models.TextField(blank=True, default="")
    #: Чанд бор бозкушода шуд — нишондиҳандаи сифати воқеии кор.
    reopened_count = models.PositiveSmallIntegerField(default=0)

    class Meta:
        db_table = "construction_defect"
        ordering = ["-detected_at", "-created_at"]
        constraints = [
            # Рамз дар доираи ШИРКАТ ягона аст (на дар доираи лоиҳа): дар акти
            # таҳвил рамз бе номи лоиҳа гуфта мешавад ва ду нуқси ҳамрамз дар
            # ду лоиҳаи як ширкат маънои баҳси ҳалнашаванда дошт.
            models.UniqueConstraint(
                fields=["company", "short_code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_defect_company_short_code",
            ),
            models.CheckConstraint(
                condition=~models.Q(short_code=""),
                name="ck_defect_short_code_present",
            ),
            # Ҳолати ``verified`` бе вақти тасдиқ маънои «баста, вале маълум
            # нест кай ва аз ҷониби кӣ»-ро дошт — маҳз ҳамин холигӣ дар акти
            # таҳвил ба баҳс мебарад.
            models.CheckConstraint(
                condition=~models.Q(status=DefectStatus.VERIFIED)
                | models.Q(verified_at__isnull=False),
                name="ck_defect_verified_has_timestamp",
            ),
            models.CheckConstraint(
                condition=~models.Q(status__in=[DefectStatus.RESOLVED, DefectStatus.VERIFIED])
                | models.Q(resolved_at__isnull=False),
                name="ck_defect_resolved_has_timestamp",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project", "status"]),
            models.Index(fields=["company", "severity", "status"]),
            models.Index(fields=["company", "due_date"]),
            models.Index(fields=["company", "assigned_to", "status"]),
            models.Index(fields=["location", "status"]),
        ]

    def __str__(self) -> str:
        return f"{self.short_code} — {self.title}"

    @property
    def is_closed(self) -> bool:
        """Нуқс баста аст — дигар кор талаб намекунад."""
        return self.status in (
            DefectStatus.VERIFIED,
            DefectStatus.REJECTED,
            DefectStatus.CANCELLED,
        )


class DefectAssignment(InventoryModel):
    """Сабти ҳар таъинот — «кӣ, кай ва аз ҷониби кӣ» масъул шуд.

    Танҳо ``ConstructionDefect.assigned_to`` кофӣ набуд: он ҳолати ҶОРИРО
    мегӯяд ва пас аз азнавтаъинкунӣ таъиноти пешина нопадид мешуд. Дар баҳси
    «чаро ин нуқс се ҳафта дар дасти касе монд» маҳз ҳамин таърих лозим аст.
    """

    defect = models.ForeignKey(
        ConstructionDefect, on_delete=models.CASCADE, related_name="assignments"
    )
    assigned_to = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="defect_assignments"
    )
    assigned_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    note = models.TextField(blank=True, default="")
    due_date = models.DateField(null=True, blank=True)
    assigned_at = models.DateTimeField(default=timezone.now)
    released_at = models.DateTimeField(null=True, blank=True)
    #: Кэши «ин таъиноти ҷорист». Бе он ҳар пурсиш бояд аз рӯи ``assigned_at``
    #: тартиб медод ва constraint-и «як масъули ҷорӣ» умуман имконнопазир буд.
    is_current = models.BooleanField(default=True)

    class Meta:
        db_table = "construction_defect_assignment"
        ordering = ["-assigned_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["defect"],
                condition=models.Q(is_current=True, deleted_at__isnull=True),
                name="uq_defect_current_assignment",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "assigned_to", "is_current"]),
        ]

    def __str__(self) -> str:
        return f"defect-assignment:{self.pk}"


class DefectComment(InventoryModel):
    """Шарҳи нуқс. Барои сиёсати ``resolved`` низ ҳамчун далел ҳисоб мешавад."""

    defect = models.ForeignKey(
        ConstructionDefect, on_delete=models.CASCADE, related_name="comments"
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    body = models.TextField()
    #: Шарҳи дохилӣ ба акти таҳвил ва ба экспорт барои муштарӣ намеравад.
    is_internal = models.BooleanField(default=False)

    class Meta:
        db_table = "construction_defect_comment"
        ordering = ["created_at"]
        indexes = [
            models.Index(fields=["company", "defect", "created_at"]),
        ]

    def __str__(self) -> str:
        return f"defect-comment:{self.pk}"


class DefectEvidence(InventoryModel):
    """Далели аксӣ/ҳуҷҷатӣ: «то ислоҳ» ва «баъди ислоҳ».

    Файл ҳамеша аз қубури ягонаи ``apps.files.services`` мегузарад ва ҳамеша
    PRIVATE аст: сурати нуқс метавонад дохили квартираи фурӯхташуда, чеҳраи
    коргар ё ҳуҷҷати шартномаро дар бар гирад.
    """

    class Kind(models.TextChoices):
        BEFORE = "before", "Before"
        AFTER = "after", "After"

    defect = models.ForeignKey(
        ConstructionDefect, on_delete=models.CASCADE, related_name="evidence"
    )
    kind = models.CharField(max_length=10, choices=Kind.choices)
    #: ``PROTECT`` аст: файл манбаи ҳақиқати далел мебошад ва набояд ба таври
    #: тасодуфӣ аз тарафи модули файлҳо нест шавад.
    file = models.ForeignKey("files.FileObject", on_delete=models.PROTECT, related_name="+")
    caption = models.CharField(max_length=255, blank=True, default="")
    taken_at = models.DateTimeField(null=True, blank=True)
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "construction_defect_evidence"
        ordering = ["kind", "created_at"]
        constraints = [
            # Як файл ду маротиба ҳамчун далели ҳамон нуқс сабт намешавад.
            models.UniqueConstraint(
                fields=["defect", "file"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_defect_evidence_file",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "defect", "kind"]),
        ]

    def __str__(self) -> str:
        return f"defect-evidence:{self.kind}:{self.pk}"


class DefectVerification(InventoryModel):
    """Санади қабул — «шахси ДИГАР ислоҳро дид ва қабул/рад кард».

    Сатр барои ҳар кӯшиши қабул сохта мешавад, ҳатто барои кӯшиши НОМУВАФФАҚ
    (``passed=False``). Танҳо сабти қабулҳои муваффақ маънои онро дошт, ки
    «ду бор рад шуд, бори сеюм қабул» дар ҳисобот ҳамчун «якбора қабул»
    менамуд.
    """

    defect = models.ForeignKey(
        ConstructionDefect, on_delete=models.CASCADE, related_name="verifications"
    )
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    #: Кӣ ислоҳро эълон карда буд — дар лаҳзаи қабул сабт мешавад, зеро
    #: ``ConstructionDefect.resolved_by`` ҳангоми бозкушоӣ тоза мешавад.
    resolved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    passed = models.BooleanField()
    note = models.TextField(blank=True, default="")
    verified_at = models.DateTimeField(default=timezone.now)
    #: Кӯшиши чандум (1, 2, 3…) — бевосита сифати ислоҳро нишон медиҳад.
    attempt = models.PositiveSmallIntegerField(default=1)

    class Meta:
        db_table = "construction_defect_verification"
        ordering = ["-verified_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["defect", "attempt"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_defect_verification_attempt",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "defect", "-verified_at"]),
        ]

    def __str__(self) -> str:
        return f"defect-verification:{self.attempt}:{self.pk}"
