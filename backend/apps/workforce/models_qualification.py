"""Касбу малака ва сертификатҳо (Phase 8.2 — Trades, Skills & Certifications).

*** ЧАРО СТАТУСИ СЕРТИФИКАТ ДАР БАЗА НИГОҲ ДОШТА НАМЕШАВАД ***

«Мӯҳлаташ гузашт» ҳодисаи вақт аст, на амали корбар: агар статус сутуни база
мебуд, ҳар шаб job-и «expire кун» лозим мешуд ва байни ду иҷрои job сатрҳои
дурӯғ-valid мемонданд. Бинобар ин статус ҲАМЕША ҳисобшаванда аст: property
барои як объект ва ``annotate`` (ниг. ``services_qualification``) барои
филтр/рӯйхат. Ду татбиқ бояд ҳамеша ҳаммаъно бошанд — тағйир додӣ, ҳардуро
тағйир деҳ.

*** PII ***

``certificate_number`` PII-и сабук аст: бе ``workforce.view_sensitive`` дар
serializer ҳамчун ``****XXXX`` маск мешавад ва ба audit/log ҲЕҶ ГОҲ намеравад
(танҳо номи майдонҳо). ``__str__``-и ҳеҷ модел рақами сертификат надорад.

*** ЛУҒАТҲО ***

``Trade``/``Skill``/``CertificationType`` луғатҳои tenant ҳастанд — рӯйхати
намунавии сохтмонӣ дар seed меояд, дар код hardcode НЕСТ.
"""

from __future__ import annotations

import datetime as dt

from django.db import models
from django.utils import timezone

from apps.common.domain import InventoryModel

__all__ = [
    "CertificationStatus",
    "CertificationType",
    "Skill",
    "SkillLevel",
    "Trade",
    "WorkerCertification",
    "WorkerSkill",
    "WorkforceQualificationRequirement",
]

#: Марзи «ба қарибӣ мегузарад» — рӯзҳо то expiry_date.
EXPIRING_SOON_DAYS = 30


class SkillLevel(models.TextChoices):
    """Сатҳи малака — тартиби муқоиса дар ``SKILL_LEVEL_ORDER``."""

    BEGINNER = "beginner", "Beginner"
    INTERMEDIATE = "intermediate", "Intermediate"
    ADVANCED = "advanced", "Advanced"
    EXPERT = "expert", "Expert"


#: Тартиби сатҳҳо барои муқоисаи «на пасттар аз min_level».
SKILL_LEVEL_ORDER: dict[str, int] = {
    SkillLevel.BEGINNER: 1,
    SkillLevel.INTERMEDIATE: 2,
    SkillLevel.ADVANCED: 3,
    SkillLevel.EXPERT: 4,
}


class CertificationStatus(models.TextChoices):
    """Статуси ДЕРИВАТИВИИ сертификат — дар база нигоҳ дошта НАМЕШАВАД."""

    VALID = "valid", "Valid"
    EXPIRING_SOON = "expiring_soon", "Expiring soon"
    EXPIRED = "expired", "Expired"
    REVOKED = "revoked", "Revoked"
    PENDING_VERIFICATION = "pending_verification", "Pending verification"


class Trade(InventoryModel):
    """Касби сохтмонӣ (мас. монтажчӣ, барқчӣ) — луғати tenant."""

    code = models.CharField(max_length=64)
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")

    class Meta:
        db_table = "workforce_trade"
        ordering = ["code"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_workforce_trade_company_code",
            ),
        ]
        indexes = [models.Index(fields=["company", "code"])]

    def __str__(self) -> str:
        return f"{self.code} {self.name}"


class Skill(InventoryModel):
    """Малакаи мушаххас; метавонад ба касб тааллуқ дошта бошад."""

    trade = models.ForeignKey(
        Trade, null=True, blank=True, on_delete=models.SET_NULL, related_name="skills"
    )
    code = models.CharField(max_length=64)
    name = models.CharField(max_length=255)

    class Meta:
        db_table = "workforce_skill"
        ordering = ["code"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_workforce_skill_company_code",
            ),
        ]
        indexes = [models.Index(fields=["company", "code"])]

    def __str__(self) -> str:
        return f"{self.code} {self.name}"


class WorkerSkill(InventoryModel):
    """Малакаи корманд бо сатҳ ва тасдиқи ихтиёрӣ."""

    worker = models.ForeignKey(
        "workforce.WorkerProfile", on_delete=models.CASCADE, related_name="skills"
    )
    skill = models.ForeignKey(Skill, on_delete=models.CASCADE, related_name="worker_skills")
    level = models.CharField(max_length=20, choices=SkillLevel.choices, default=SkillLevel.BEGINNER)
    verified = models.BooleanField(default=False)
    verified_by = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    verified_at = models.DateTimeField(null=True, blank=True)
    notes = models.TextField(blank=True, default="")

    class Meta:
        db_table = "workforce_worker_skill"
        ordering = ["-created_at"]
        constraints = [
            # Як малака барои як корманд танҳо як сатри ЗИНДА дорад; пас аз
            # soft-delete аз нав илова кардан мумкин аст.
            models.UniqueConstraint(
                fields=["worker", "skill"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_worker_skill_alive",
            ),
        ]
        indexes = [models.Index(fields=["company", "worker"])]

    def __str__(self) -> str:
        # Бе PII — танҳо ID-ҳо ва коди малака.
        return f"worker-skill:{self.pk}"


class CertificationType(InventoryModel):
    """Навъи сертификат (мас. кор дар баландӣ) — луғати tenant."""

    code = models.CharField(max_length=64)
    name = models.CharField(max_length=255)
    #: Агар True — сертификат ҳатман expiry_date дорад (serializer месанҷад).
    requires_expiry = models.BooleanField(default=False)
    #: Мӯҳлати амали одатӣ бо моҳ — барои pre-fill дар UI, на маҳдудият.
    validity_months = models.PositiveIntegerField(null=True, blank=True)

    class Meta:
        db_table = "workforce_certification_type"
        ordering = ["code"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_workforce_cert_type_company_code",
            ),
        ]
        indexes = [models.Index(fields=["company", "code"])]

    def __str__(self) -> str:
        return f"{self.code} {self.name}"


class WorkerCertification(InventoryModel):
    """Сертификати корманд; статус деривативӣ, ниг. шарҳи модул."""

    worker = models.ForeignKey(
        "workforce.WorkerProfile", on_delete=models.CASCADE, related_name="certifications"
    )
    certification_type = models.ForeignKey(
        CertificationType, on_delete=models.CASCADE, related_name="worker_certifications"
    )
    certificate_number = models.CharField(max_length=128, blank=True, default="")  # PII-сабук
    issued_by = models.CharField(max_length=255, blank=True, default="")
    issued_date = models.DateField()
    expiry_date = models.DateField(null=True, blank=True)
    revoked = models.BooleanField(default=False)
    revoked_reason = models.TextField(blank=True, default="")
    #: Скани сертификат — ҳуҷҷати private дар files.
    document = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    verified_by = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    verified_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "workforce_worker_certification"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(expiry_date__isnull=True)
                | models.Q(expiry_date__gte=models.F("issued_date")),
                name="ck_worker_certification_expiry_gte_issued",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "worker"]),
            models.Index(fields=["company", "expiry_date"]),
        ]

    def __str__(self) -> str:
        # Бе PII: рақами сертификат ҚАСДАН нест (ба audit/log меравад).
        return f"worker-certification:{self.pk}"

    @property
    def status(self) -> str:
        """Статуси деривативӣ — ҲАМЕША бо annotate-и service ҳаммаъно бошад.

        Тартиби афзалият: revoked > expired > pending_verification >
        expiring_soon > valid. Марз: ``expiry_date == имрӯз`` ҳанӯз expired
        НЕСТ (рӯзи охирини амал), ``имрӯз + 30`` ҳанӯз expiring_soon аст.
        """
        today = timezone.localdate()
        if self.revoked:
            return CertificationStatus.REVOKED
        if self.expiry_date is not None and self.expiry_date < today:
            return CertificationStatus.EXPIRED
        if self.verified_at is None:
            return CertificationStatus.PENDING_VERIFICATION
        if self.expiry_date is not None and self.expiry_date <= today + dt.timedelta(
            days=EXPIRING_SOON_DAYS
        ):
            return CertificationStatus.EXPIRING_SOON
        return CertificationStatus.VALID

    @property
    def is_active(self) -> bool:
        """Амалкунанда = на revoked ва на expired (барои талаботсанҷӣ)."""
        return self.status not in {CertificationStatus.REVOKED, CertificationStatus.EXPIRED}


class WorkforceQualificationRequirement(InventoryModel):
    """Талаботи тахассусӣ: «дар ин контекст чунин касб/сертификат/малака лозим».

    ``scope`` мегӯяд, ки талабот ба КУҶО баста аст (лангар); майдонҳои
    ``required_*`` мегӯянд, ки ЧӢ талаб мешавад. Барои scope-ҳои ``task_type``
    ва ``site`` лангари FK ҳоло нест — мавҷҳои оянда меоранд.
    """

    class Scope(models.TextChoices):
        TRADE = "trade", "Trade"
        TASK_TYPE = "task_type", "Task type"
        CONSTRUCTION_TASK = "construction_task", "Construction task"
        EQUIPMENT_TYPE = "equipment_type", "Equipment type"
        PROJECT = "project", "Project"
        SITE = "site", "Site"

    scope = models.CharField(max_length=30, choices=Scope.choices)
    # --- лангарҳо (кадомаш ба scope мувофиқ аст, serializer месанҷад) --------
    trade = models.ForeignKey(
        Trade, null=True, blank=True, on_delete=models.CASCADE, related_name="requirements"
    )
    construction_task = models.ForeignKey(
        "construction.ConstructionTask",
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="qualification_requirements",
    )
    project = models.ForeignKey(
        "projects.Project",
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="qualification_requirements",
    )
    equipment_category = models.ForeignKey(
        "equipment.EquipmentCategory",
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="qualification_requirements",
    )
    # --- талабот ---------------------------------------------------------------
    required_trade = models.ForeignKey(
        Trade, null=True, blank=True, on_delete=models.CASCADE, related_name="+"
    )
    required_certification_type = models.ForeignKey(
        CertificationType, null=True, blank=True, on_delete=models.CASCADE, related_name="+"
    )
    required_skill = models.ForeignKey(
        Skill, null=True, blank=True, on_delete=models.CASCADE, related_name="+"
    )
    #: Холӣ = ҳар сатҳ кофист (қоидаи лоиҳа: CharField бе null).
    min_level = models.CharField(max_length=20, choices=SkillLevel.choices, blank=True, default="")

    class Meta:
        db_table = "workforce_qualification_requirement"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["company", "scope"]),
            models.Index(fields=["company", "project"]),
        ]

    def __str__(self) -> str:
        return f"qualification-requirement:{self.pk} ({self.scope})"
