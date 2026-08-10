"""Ҳуҷҷатҳо, бехатарӣ ва дастрасӣ ба объект (Phase 8.8 — Documents, Safety & Site Access).

*** ДУ ҚАБАТИ СТАТУСИ ҲУҶҶАТ ***

``WorkerDocument.status`` сутуни ТАЪИНШАВАНДА аст (pending/valid/rejected/
revoked — онро танҳо action-ҳои verify/reject/revoke иваз мекунанд), вале
«мӯҳлаташ гузашт» ҳодисаи вақт аст, на амали корбар — ҳамон дарси
``models_qualification``: агар expired сутун мебуд, ҳар шаб job лозим мешуд.
Бинобар ин статуси НИҲОӢ (``derived_status``) ҳисобшаванда аст: property
барои як объект ва ``annotate`` (ниг. ``services_safety``) барои филтр.
Ду татбиқ бояд ҳамеша ҳаммаъно бошанд — тағйир додӣ, ҳардуро тағйир деҳ.

*** PII ***

``document_number`` PII-и сабук аст: бе ``workforce.view_sensitive`` дар
serializer ҳамчун ``****XXXX`` маск мешавад ва ба audit/log ҲЕҶ ГОҲ намеравад
(танҳо номи майдонҳо). ``__str__``-и ҳеҷ модел рақами ҳуҷҷат надорад. Файли
ҳуҷҷат private аст ва танҳо бо ``view_sensitive`` ё ``verify_documents``
кушода мешавад (ниг. ``views_safety``).

*** PPE — НУҚТАИ ВАСЕЪШАВӢ ***

``PPERequirement`` ҚАСДАН танҳо рӯйхати талабот аст («дар ин лоиҳа кулоҳ
ҳатмист»), на гардиши додан/гирифтан. Интегратсия бо material issue-и
Phase 6 (воқеан ба корманд додани СИЗ аз анбор) мавҷи оянда аст — ин ҷо
танҳо лангари маълумотӣ месозем, то он мавҷ схемаро дигар накунад.
"""

from __future__ import annotations

import datetime as dt

from django.db import models
from django.utils import timezone

from apps.common.domain import InventoryModel

from .models_qualification import EXPIRING_SOON_DAYS, CertificationType
from .models_worker import WorkerProfile

__all__ = [
    "PPEItem",
    "PPERequirement",
    "SafetyInduction",
    "SiteAccessRule",
    "WorkerDocument",
    "WorkerDocumentStatus",
    "WorkerDocumentType",
]


class WorkerDocumentStatus(models.TextChoices):
    """Статуси НИҲОИИ ҳуҷҷат — ду аввалаш деривативӣ, боқимонда таъиншаванда."""

    EXPIRED = "expired", "Expired"  # деривативӣ — аз expiry_date
    EXPIRING_SOON = "expiring_soon", "Expiring soon"  # деривативӣ — аз expiry_date
    PENDING = "pending", "Pending"
    VALID = "valid", "Valid"
    REJECTED = "rejected", "Rejected"
    REVOKED = "revoked", "Revoked"


#: Статусҳое, ки дар сутуни база таъин мешаванд (subset-и WorkerDocumentStatus).
ASSIGNABLE_DOCUMENT_STATUSES: tuple[str, ...] = (
    WorkerDocumentStatus.PENDING,
    WorkerDocumentStatus.VALID,
    WorkerDocumentStatus.REJECTED,
    WorkerDocumentStatus.REVOKED,
)


class WorkerDocumentType(InventoryModel):
    """Навъи ҳуҷҷати корманд (мас. шиноснома, иҷозати кор) — луғати tenant."""

    code = models.CharField(max_length=64)
    name = models.CharField(max_length=255)
    #: Агар True — ҳуҷҷат ҳатман expiry_date дорад (serializer месанҷад).
    requires_expiry = models.BooleanField(default=False)
    #: Агар True — ин навъ дар ҲАМАИ объектҳо талаб мешавад (иловаи қоидаи
    #: лоиҳавӣ SiteAccessRule.required_document_types, на ба ҷои он).
    required_for_site_access = models.BooleanField(default=False)

    class Meta:
        db_table = "workforce_worker_document_type"
        ordering = ["code"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_wf_document_type_company_code",
            ),
        ]
        indexes = [models.Index(fields=["company", "code"])]

    def __str__(self) -> str:
        return f"{self.code} {self.name}"


class WorkerDocument(InventoryModel):
    """Ҳуҷҷати корманд; статуси ниҳоӣ деривативӣ, ниг. шарҳи модул."""

    worker = models.ForeignKey(WorkerProfile, on_delete=models.CASCADE, related_name="documents")
    document_type = models.ForeignKey(
        WorkerDocumentType, on_delete=models.CASCADE, related_name="documents"
    )
    document_number = models.CharField(max_length=128, blank=True, default="")  # PII-и сабук
    issued_date = models.DateField()
    expiry_date = models.DateField(null=True, blank=True)
    #: Скани ҳуҷҷат — private; PROTECT: файле, ки ҳуҷҷати зинда дорад, ҳазф
    #: намешавад (ҳамон услуби SupplierDocument).
    file = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    status = models.CharField(
        max_length=20,
        choices=[(s, s) for s in ASSIGNABLE_DOCUMENT_STATUSES],
        default=WorkerDocumentStatus.PENDING,
    )
    #: Сабаби reject/revoke — барои audit; verify сабаб талаб намекунад.
    status_reason = models.TextField(blank=True, default="")
    verified_by = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    verified_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "workforce_worker_document"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(expiry_date__isnull=True)
                | models.Q(expiry_date__gte=models.F("issued_date")),
                name="ck_wf_document_expiry_gte_issued",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "worker"]),
            models.Index(fields=["company", "document_type"]),
            models.Index(fields=["company", "expiry_date"]),
        ]

    def __str__(self) -> str:
        # Бе PII: рақами ҳуҷҷат ҚАСДАН нест (ба entity_label-и audit меравад).
        return f"worker-document:{self.pk}"

    @property
    def derived_status(self) -> str:
        """Статуси ниҳоӣ — ҲАМЕША бо ``annotate_document_status`` ҳаммаъно бошад.

        Тартиби афзалият: revoked > rejected > expired > pending >
        expiring_soon > valid. Марз (ҳамон қарордоди сертификатҳо):
        ``expiry_date == имрӯз`` ҳанӯз expired НЕСТ (рӯзи охирини амал),
        ``имрӯз + 30`` ҳанӯз expiring_soon аст.
        """
        today = timezone.localdate()
        if self.status in (WorkerDocumentStatus.REVOKED, WorkerDocumentStatus.REJECTED):
            return self.status
        if self.expiry_date is not None and self.expiry_date < today:
            return WorkerDocumentStatus.EXPIRED
        if self.status == WorkerDocumentStatus.PENDING:
            return WorkerDocumentStatus.PENDING
        if self.expiry_date is not None and self.expiry_date <= today + dt.timedelta(
            days=EXPIRING_SOON_DAYS
        ):
            return WorkerDocumentStatus.EXPIRING_SOON
        return WorkerDocumentStatus.VALID

    @property
    def is_active(self) -> bool:
        """Амалкунанда = на revoked/rejected ва на expired (барои дастрасӣ).

        Pending ҲАМ амалкунанда ҳисоб мешавад — ҳамон мантиқи сертификатҳо:
        ҳуҷҷати ҳанӯз тасдиқнашуда роҳро намебандад, танҳо огоҳӣ медиҳад.
        """
        return self.derived_status not in {
            WorkerDocumentStatus.REVOKED,
            WorkerDocumentStatus.REJECTED,
            WorkerDocumentStatus.EXPIRED,
        }


class SafetyInduction(InventoryModel):
    """Омодагии бехатарӣ (инструктаж) барои корманд дар лоиҳа."""

    class InductionType(models.TextChoices):
        SITE_INDUCTION = "site_induction", "Site induction"
        TOOLBOX_TALK = "toolbox_talk", "Toolbox talk"
        HEIGHT_WORK = "height_work", "Height work"
        CONFINED_SPACE = "confined_space", "Confined space"
        OTHER = "other", "Other"

    worker = models.ForeignKey(
        WorkerProfile, on_delete=models.CASCADE, related_name="safety_inductions"
    )
    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="safety_inductions"
    )
    induction_type = models.CharField(
        max_length=30, choices=InductionType.choices, default=InductionType.SITE_INDUCTION
    )
    completed_at = models.DateTimeField()
    expires_at = models.DateTimeField(null=True, blank=True)
    trainer = models.CharField(max_length=255, blank=True, default="")
    evidence = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "workforce_safety_induction"
        ordering = ["-completed_at", "-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(expires_at__isnull=True)
                | models.Q(expires_at__gte=models.F("completed_at")),
                name="ck_wf_induction_expires_gte_completed",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "worker"]),
            models.Index(fields=["company", "project"]),
        ]

    def __str__(self) -> str:
        return f"safety-induction:{self.pk} ({self.induction_type})"

    def status_at(self, moment: dt.datetime | None = None) -> str:
        """valid/expired дар лаҳзаи дода — ҳисоб аз MOMENT, на аз санаи маҳаллӣ.

        ``expires_at == moment`` ҳанӯз valid аст (лаҳзаи охирини амал) — ҳамон
        қарордоди марз, ки барои санаҳо истифода мешавад.
        """
        moment = moment or timezone.now()
        if self.expires_at is not None and self.expires_at < moment:
            return "expired"
        return "valid"

    @property
    def status(self) -> str:
        """Статуси деривативӣ дар лаҳзаи ҳозира."""
        return self.status_at()


class PPEItem(models.TextChoices):
    """Воситаҳои муҳофизати фардӣ (СИЗ)."""

    HELMET = "helmet", "Helmet"
    VEST = "vest", "Vest"
    SAFETY_SHOES = "safety_shoes", "Safety shoes"
    GLOVES = "gloves", "Gloves"
    HARNESS = "harness", "Harness"
    EYE_PROTECTION = "eye_protection", "Eye protection"
    HEARING_PROTECTION = "hearing_protection", "Hearing protection"


class PPERequirement(InventoryModel):
    """Талаботи СИЗ барои лоиҳа — танҳо РӮЙХАТ, ниг. шарҳи модул (extension
    point барои material issue-и Phase 6; интегратсия ин ҷо сохта НАМЕШАВАД)."""

    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="ppe_requirements"
    )
    item = models.CharField(max_length=30, choices=PPEItem.choices)
    is_mandatory = models.BooleanField(default=True)

    class Meta:
        db_table = "workforce_ppe_requirement"
        ordering = ["item"]
        constraints = [
            models.UniqueConstraint(
                fields=["project", "item"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_wf_ppe_project_item",
            ),
        ]
        indexes = [models.Index(fields=["company", "project"])]

    def __str__(self) -> str:
        return f"ppe:{self.project_id}:{self.item}"


class SiteAccessRule(InventoryModel):
    """Қоидаи дастрасӣ ба объект — як қоидаи ЗИНДА ба ҳар лоиҳа.

    Агар лоиҳа қоида НАДОШТА бошад, ``evaluate_site_access`` қоидаи пешфарзро
    татбиқ мекунад (таъиноти фаъол + инструктаж ҳатмӣ, бе талаботи иловагӣ) —
    маҳз ҳамон қиматҳои default-и майдонҳо, то ду манбаи ҳақиқат пайдо нашавад.
    """

    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="site_access_rules"
    )
    require_active_assignment = models.BooleanField(default=True)
    require_safety_induction = models.BooleanField(default=True)
    required_certification_types = models.ManyToManyField(
        CertificationType, blank=True, related_name="site_access_rules"
    )
    required_document_types = models.ManyToManyField(
        WorkerDocumentType, blank=True, related_name="site_access_rules"
    )

    class Meta:
        db_table = "workforce_site_access_rule"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["project"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_wf_site_access_rule_project",
            ),
        ]
        indexes = [models.Index(fields=["company", "project"])]

    def __str__(self) -> str:
        return f"site-access-rule:{self.project_id}"
