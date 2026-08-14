"""Ҳуҷҷатҳо ва нақшаҳои сохтмон (Phase 5.8) — моделҳо.

*** ЧАРО РЕВИЗИЯ МОДЕЛИ ҶУДОГОНА АСТ, НА МАЙДОНИ ФАЙЛ ДАР ҲУҶҶАТ ***

Дар назорати ҳуҷҷатҳои сохтмон худи ҳуҷҷат объекти УСТУВОР аст (рақам, унвон,
масъул), вале мазмуни он бо ҳар ревизия иваз мешавад. Агар файл майдони худи
ҳуҷҷат мебуд, ҳар боркунии нав нусхаи қаблиро несту нобуд мекард — ва маҳз
ҳамон нусха ҳуҷҷати ҲУҚУҚӢ аст, ки бо он дар майдон кор кардаанд. Бинобар ин:

    ConstructionDocument (рақам, ҳолат, масъулон)
      └── ConstructionDocumentRevision (файл + checksum, ISSUED = тағйирнопазир)
            └── ConstructionDocumentDistribution (кӣ гирифт, кай тасдиқ кард)

*** ЧАРО ТАҚСИМОТ ҲАМЕША ТАВАССУТИ TRANSMITTAL МЕГУЗАРАД ***

`ConstructionDocumentDistribution.transmittal` nullable НЕСТ. Ду роҳи
мустақили «фиристодани ҳуҷҷат» (мустақим ва бо transmittal) маънои ду манбаи
ҳақиқат барои саволи «ин нақша расман кай ва ба кӣ дода шуд» мебуд — маҳз
ҳамон саволе, ки ҳангоми баҳси шартномавӣ ҷавоби ЯГОНА талаб мекунад.

*** ЧАРО ЯГОН МАЙДОНИ ҲОЛАТ ДАР ҚАБАТИ МОДЕЛ САНҶИДА НАМЕШАВАД ***

Матритсаи гузариш дар `services_document.py` аст (қарордоди Phase 5). Ин ҷо
танҳо он маҳдудиятҳо мемонанд, ки БАЗА кафолат дода метавонад: ягонагии рақам,
мусбат будани андоза ва мавҷудияти checksum.
"""

from __future__ import annotations

from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import models

from apps.common.domain import InventoryModel


class DocumentStatus(models.TextChoices):
    """Ҳолатҳои ҳуҷҷат — матритсаи гузариш дар `services_document.py`."""

    DRAFT = "draft", "Draft"
    UNDER_REVIEW = "under_review", "Under review"
    APPROVED = "approved", "Approved"
    REJECTED = "rejected", "Rejected"
    ISSUED = "issued", "Issued"
    SUPERSEDED = "superseded", "Superseded"
    ARCHIVED = "archived", "Archived"


class DocumentType(models.TextChoices):
    DRAWING = "drawing", "Drawing"
    SPECIFICATION = "specification", "Specification"
    METHOD_STATEMENT = "method_statement", "Method statement"
    CALCULATION = "calculation", "Calculation"
    PERMIT = "permit", "Permit"
    CONTRACT = "contract", "Contract"
    REPORT = "report", "Report"
    CERTIFICATE = "certificate", "Certificate"
    PHOTO_LOG = "photo_log", "Photo log"
    OTHER = "other", "Other"


class DocumentDiscipline(models.TextChoices):
    GENERAL = "general", "General"
    ARCHITECTURAL = "architectural", "Architectural"
    STRUCTURAL = "structural", "Structural"
    ELECTRICAL = "electrical", "Electrical"
    MECHANICAL = "mechanical", "Mechanical"
    PLUMBING = "plumbing", "Plumbing"
    HVAC = "hvac", "HVAC"
    CIVIL = "civil", "Civil"
    GEOTECHNICAL = "geotechnical", "Geotechnical"
    FIRE_SAFETY = "fire_safety", "Fire safety"
    LANDSCAPE = "landscape", "Landscape"


class DocumentConfidentiality(models.TextChoices):
    """Сатҳи махфият — ҳар сатҳ ба иҷозати МАВҶУДА баста мешавад.

    Коди иҷозати нав сохта НАМЕШАВАД (қарордоди Phase 5): харитаи сатҳ →
    иҷозат дар `services_document.CONFIDENTIALITY_PERMISSION` аст.
    """

    INTERNAL = "internal", "Internal"
    RESTRICTED = "restricted", "Restricted"
    CONFIDENTIAL = "confidential", "Confidential"


class DistributionPurpose(models.TextChoices):
    """Барои ЧӢ ҳуҷҷат фиристода шуд — қисми қарордоди transmittal."""

    FOR_INFORMATION = "for_information", "For information"
    FOR_REVIEW = "for_review", "For review"
    FOR_APPROVAL = "for_approval", "For approval"
    FOR_CONSTRUCTION = "for_construction", "For construction"
    FOR_RECORD = "for_record", "For record"


class DocumentApprovalDecision(models.TextChoices):
    PENDING = "pending", "Pending"
    APPROVED = "approved", "Approved"
    APPROVED_WITH_COMMENTS = "approved_with_comments", "Approved with comments"
    REJECTED = "rejected", "Rejected"


class TransmittalStatus(models.TextChoices):
    DRAFT = "draft", "Draft"
    ISSUED = "issued", "Issued"
    ACKNOWLEDGED = "acknowledged", "Acknowledged"
    CANCELLED = "cancelled", "Cancelled"


class ConstructionDocument(InventoryModel):
    """Ҳуҷҷати сохтмон — воҳиди УСТУВОР, ки ревизияҳояш иваз мешаванд."""

    Status = DocumentStatus
    Type = DocumentType
    Discipline = DocumentDiscipline
    Confidentiality = DocumentConfidentiality

    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="construction_documents"
    )
    #: Пайванди ихтиёрӣ ба қисми лоиҳа (блок, ошёна, воҳид) — ЯГОНА роҳи
    #: пайвасткунӣ дар модули сохтмон (ниг. `ConstructionLocation`).
    location = models.ForeignKey(
        "construction.ConstructionLocation",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    document_number = models.CharField(max_length=64)
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    doc_type = models.CharField(
        max_length=24, choices=DocumentType.choices, default=DocumentType.DRAWING
    )
    discipline = models.CharField(
        max_length=24, choices=DocumentDiscipline.choices, default=DocumentDiscipline.GENERAL
    )
    status = models.CharField(
        max_length=20, choices=DocumentStatus.choices, default=DocumentStatus.DRAFT
    )
    confidentiality = models.CharField(
        max_length=16,
        choices=DocumentConfidentiality.choices,
        default=DocumentConfidentiality.INTERNAL,
    )
    #: Ревизияи ҶОРӢ = охирин ревизияи файлаш боркунишуда. Ҳатман ба ревизияи
    #: ҲАМИН ҳуҷҷат ишора мекунад; санҷиш дар `services_document` аст, зеро
    #: муқоисаи байнисатрӣ дар CHECK constraint имконнопазир аст.
    current_revision = models.ForeignKey(
        "construction.ConstructionDocumentRevision",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    reviewer = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    approver = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    #: Санаи эътибор — ҳангоми `issue` гузошта мешавад.
    effective_date = models.DateField(null=True, blank=True)
    #: Санаи бекоршавӣ — ҳангоми `supersede` гузошта мешавад.
    superseded_date = models.DateField(null=True, blank=True)
    #: Кадом ҳуҷҷат ин ҳуҷҷатро иваз кард. Бе ин майдон занҷири ивазшавӣ танҳо
    #: дар матни сабаб мемонд ва мошинхонда намебуд.
    superseded_by = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "construction_document"
        ordering = ["project", "document_number"]
        constraints = [
            models.UniqueConstraint(
                fields=["project", "document_number"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_condoc_project_number",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project", "status"]),
            models.Index(fields=["company", "doc_type", "discipline"]),
            models.Index(fields=["project", "confidentiality"]),
        ]

    def __str__(self) -> str:
        return f"{self.document_number} — {self.title}"


class ConstructionDocumentRevision(InventoryModel):
    """Ревизияи ҳуҷҷат — файли мушаххас бо checksum.

    *** ЧАРО `is_immutable` ҲАМ ДАР МОДЕЛ САНҶИДА МЕШАВАД ***

    Ревизияи ISSUED далели ҳуқуқист: маҳз бо ҳамин нусха дар майдон кор
    кардаанд. Қабати service онро бо `ImmutableRecord` (409) муҳофизат мекунад,
    вале худи модел қабати ОХИРИН аст — скрипти маъмурӣ ё коди ояндаи домен низ
    набояд онро хомӯшона иваз кунад. Гузариши ЯГОНАИ иҷозатдодашуда
    `False → True` аст (лаҳзаи `issue`); пас аз он ҳар `save()` — аз ҷумла
    `soft_delete()` ва зиёдкунии `row_version` — рад мешавад.
    """

    document = models.ForeignKey(
        ConstructionDocument, on_delete=models.CASCADE, related_name="revisions"
    )
    revision_code = models.CharField(max_length=32)
    #: Файли PRIVATE. `PROTECT`: метаданнаи файл набояд аз таҳти ревизияи
    #: тағйирнопазир нест шавад.
    file = models.ForeignKey("files.FileObject", on_delete=models.PROTECT, related_name="+")
    #: Checksum ҲАТМӢ (hex 32..128). Бе он «оё файли гирифташуда ҳамон файл
    #: аст» ҷавоб надорад — ва маҳз ҳамин савол дар назорати ҳуҷҷат асосист.
    checksum = models.CharField(max_length=128)
    file_size = models.PositiveBigIntegerField()
    content_type = models.CharField(max_length=120)
    notes = models.TextField(blank=True, default="")
    #: Кай ин ревизия расман бароварда шуд (ҳамзамон бо `is_immutable=True`).
    issued_at = models.DateTimeField(null=True, blank=True)
    is_immutable = models.BooleanField(default=False)

    #: Қимати аз база хондашуда — барои санҷиши тағйирнопазирӣ. Майдони база
    #: НЕСТ, танҳо ҳолати объект (ҳамон намунаи `_loaded_company_id`).
    #:
    #: `None` маънои «ҳанӯз НОМАЪЛУМ» дорад: сатр бо `.only(...)` бор шуд ва
    #: `is_immutable` deferred монд. Ин ҳолат аз ҳолати `False` («хондем ва
    #: тағйирпазир аст») ҷудо нигоҳ дошта мешавад — вагарна `save()`-и сатри
    #: deferred муҳофизатро хомӯшона гум мекард.
    _loaded_is_immutable: bool | None = False

    class Meta:
        db_table = "construction_document_revision"
        ordering = ["document", "-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["document", "revision_code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_condoc_revision_code",
            ),
            models.CheckConstraint(
                condition=models.Q(file_size__gt=0),
                name="ck_condoc_revision_size_positive",
            ),
            models.CheckConstraint(
                condition=~models.Q(checksum=""),
                name="ck_condoc_revision_checksum_required",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "document", "is_immutable"]),
        ]

    @classmethod
    def from_db(cls, db, field_names, values):  # type: ignore[no-untyped-def]
        """Қимати аз база омадаро нигоҳ медорад — ТАНҲО агар он воқеан омада бошад.

        *** НУҚСИ ВОҚЕӢ: `RecursionError` ҲАНГОМИ ҲАЗФИ ҲУҶҶАТ ***

        Пеш ин ҷо `instance.is_immutable` БЕЧУНУЧАРО хонда мешуд. Collector-и
        ҳазфи Django зерсатрҳоро бо `.only(<майдонҳои ишорашуда>)` бор мекунад,
        яъне ҳам `is_immutable` ва ҳам `company_id` DEFERRED меоянд. Аз ин ҷо
        ду `from_db`-и ҳамсоя ба ҳам ТӮБ мезананд:

            from_db(id)              -> `is_immutable` deferred -> refresh
            from_db(id, is_immutable)-> `company_id`  deferred -> refresh
                                        (`TenantOwnedModel.from_db`)
            from_db(id, company_id)  -> `is_immutable` deferred -> refresh
            …                           ва ҳамин тавр то `RecursionError`

        Яъне сабаб на дар як override, балки дар ҶУФТи онҳо буд — ҳар яке
        майдоне мехонд, ки боркунии дигар онро deferred мемонд. Натиҷа:
        `ConstructionDocument.delete()` бо `RecursionError` меафтод (нуқси то
        Phase 13 мавҷуд, ниг. `HARD_DELETE_UNSUPPORTED` дар
        `tests/test_documents_index_wiring.py`).

        Ҳалл: майдон танҳо вақте хонда мешавад, ки он дар `field_names` бошад.
        Ҳалқа маҳз дар ҳамин ҷо канда мешавад — ин `from_db` дигар ҳеҷ гоҳ
        боркунии иловагӣ ба вуҷуд намеорад ва занҷир дар қадами дуюм ба итмом
        мерасад. `TenantOwnedModel.from_db` даст нахӯрд: бе ҷуфти худ он
        безарар аст ва тағйири он тамоми доменҳоро ба хатар мемонд.

        Рафтори тағйирнопазирӣ ЯК ЗАРРА ҳам суст нашуд: дар роҳи ОДДИИ боркунӣ
        (ҳар `get()`/`filter()`-и муқаррарӣ) майдон ҳамеша ҳаст, ва ҳолати
        deferred `None` мегирад, ки `save()` онро аз база мепурсад.
        """
        instance = super().from_db(db, field_names, values)
        instance._loaded_is_immutable = (
            bool(instance.is_immutable) if "is_immutable" in field_names else None
        )
        return instance

    def save(self, *args, **kwargs) -> None:  # type: ignore[override]
        if not self._state.adding:
            loaded = self._loaded_is_immutable
            if loaded is None:
                # Сатр deferred бор шуда буд. Акнун як пурсиши АНИҚ бехатар
                # аст (`from_db` дигар ҳалқа намесозад) ва муҳофизат ҳамон
                # қувваи худро дорад.
                loaded = bool(
                    type(self)
                    ._base_manager.filter(pk=self.pk)
                    .values_list("is_immutable", flat=True)
                    .first()
                )
            if loaded:
                raise DjangoValidationError(
                    {"is_immutable": "Ревизияи бароваршуда тағйирнопазир аст."}
                )
        super().save(*args, **kwargs)
        self._loaded_is_immutable = bool(self.is_immutable)

    def __str__(self) -> str:
        return f"{self.document_id}:{self.revision_code}"


class DocumentTransmittal(InventoryModel):
    """Мактуби ҳамроҳӣ — ЯГОНА далели расмии «ҳуҷҷат кай ва ба кӣ дода шуд»."""

    Status = TransmittalStatus
    Purpose = DistributionPurpose

    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="construction_transmittals"
    )
    transmittal_number = models.CharField(max_length=64)
    subject = models.CharField(max_length=255)
    note = models.TextField(blank=True, default="")
    purpose = models.CharField(
        max_length=20,
        choices=DistributionPurpose.choices,
        default=DistributionPurpose.FOR_INFORMATION,
    )
    status = models.CharField(
        max_length=16, choices=TransmittalStatus.choices, default=TransmittalStatus.DRAFT
    )
    #: Санаи интизории ҷавоб (барои `for_review`/`for_approval`).
    due_date = models.DateField(null=True, blank=True)
    issued_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    issued_at = models.DateTimeField(null=True, blank=True)
    #: Кай ҳамаи гирандагон тасдиқ карданд.
    acknowledged_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "construction_transmittal"
        ordering = ["project", "-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["project", "transmittal_number"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_contransmittal_project_number",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project", "status"]),
        ]

    def __str__(self) -> str:
        return f"{self.transmittal_number} — {self.subject}"


class ConstructionDocumentDistribution(InventoryModel):
    """Сатри «ин ревизия ба ин корбар дода шуд» — ва оё ӯ онро тасдиқ кард."""

    transmittal = models.ForeignKey(
        DocumentTransmittal, on_delete=models.CASCADE, related_name="distributions"
    )
    document = models.ForeignKey(
        ConstructionDocument, on_delete=models.CASCADE, related_name="distributions"
    )
    #: Маҳз КАДОМ ревизия дода шуд. Бе ин майдон баъди ревизияи нав маълум
    #: намешуд, ки гиранда кадом нусхаро дидааст.
    revision = models.ForeignKey(
        ConstructionDocumentRevision, on_delete=models.PROTECT, related_name="distributions"
    )
    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+"
    )
    #: То лаҳзаи `issue`-и transmittal холист — сатр ҳаст, вале ҳанӯз дода
    #: нашудааст.
    issued_at = models.DateTimeField(null=True, blank=True)
    acknowledged_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "construction_document_distribution"
        ordering = ["transmittal", "document"]
        constraints = [
            models.UniqueConstraint(
                fields=["transmittal", "document", "recipient"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_condoc_distribution_recipient",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "recipient", "acknowledged_at"]),
            models.Index(fields=["document", "revision"]),
        ]

    def __str__(self) -> str:
        return f"{self.document_id}→{self.recipient_id}"


class ConstructionDocumentApproval(InventoryModel):
    """Қарори як тасдиқкунанда оид ба як ревизия.

    Ҳуҷҷат танҳо он вақт `approved` мешавад, ки ҲАМАИ сатрҳои ин ҷадвал барои
    ревизияи ҷорӣ қарор гирифта бошанд ва ҳеҷ яке рад накарда бошад — қоида дар
    `services_document.py`.
    """

    Decision = DocumentApprovalDecision

    document = models.ForeignKey(
        ConstructionDocument, on_delete=models.CASCADE, related_name="approvals"
    )
    revision = models.ForeignKey(
        ConstructionDocumentRevision, on_delete=models.CASCADE, related_name="approvals"
    )
    approver = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+"
    )
    #: Тартиби навбат (қадами 1, 2, ...) — барои намоиш ва ҳисоботи ҷараён.
    sequence = models.PositiveSmallIntegerField(default=1)
    decision = models.CharField(
        max_length=24,
        choices=DocumentApprovalDecision.choices,
        default=DocumentApprovalDecision.PENDING,
    )
    comment = models.TextField(blank=True, default="")
    decided_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "construction_document_approval"
        ordering = ["document", "sequence"]
        constraints = [
            models.UniqueConstraint(
                fields=["revision", "approver"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_condoc_approval_approver",
            ),
            models.CheckConstraint(
                condition=models.Q(sequence__gte=1),
                name="ck_condoc_approval_sequence_positive",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "document", "decision"]),
        ]

    def __str__(self) -> str:
        return f"{self.revision_id}:{self.approver_id}:{self.decision}"
