"""Пудратчиён, дастаҳо ва бригадаҳо (Phase 8.3 — Contractors, Teams & Brigades).

*** ЧАРО ``WorkforceContractor.supplier`` FK-и NULL аст ***

Агар пудратчӣ ҳамон ширкате бошад, ки дар procurement ҳамчун Supplier сабт
шудааст, сатри бизнесро ДУБЛИКАТ намекунем — танҳо link мегузорем. Пудратчии
«танҳо-workforce» (бригадаи мавсимӣ бе ягон хариди мол) supplier надорад.

*** PII ***

``contact_phone`` PII-и сабук аст: бе ``workforce.view_sensitive`` маск
мешавад (ниг. ``serializers_org``), ба audit/log ҳеҷ гоҳ намеравад ва дар
``__str__``-и ҳеҷ модел нест.

*** ТАЪРИХИ УЗВИЯТ ***

``ContractorWorkerLink`` ва ``WorkTeamMember`` сатри таърихианд: хуруҷ аз
даста/пудратчӣ ``ended_at``/``left_at`` мегузорад, на delete. Constraint-ҳои
шартӣ танҳо сатри ФАЪОЛРО (ended/left NULL, deleted NULL) ягона мекунанд —
корманд метавонад баъди рафтан дубора баргардад (сатри нав).
"""

from __future__ import annotations

from django.db import models

from apps.common.domain import InventoryModel

from .models_worker import WorkerProfile

__all__ = [
    "ContractorWorkerLink",
    "WorkTeam",
    "WorkTeamMember",
    "WorkforceContractor",
]


class WorkforceContractor(InventoryModel):
    """Пудратчии workforce — решаи агрегати 8.3."""

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        APPROVED = "approved", "Approved"
        ACTIVE = "active", "Active"
        SUSPENDED = "suspended", "Suspended"
        BLOCKED = "blocked", "Blocked"
        ARCHIVED = "archived", "Archived"

    #: Агар ҳамон ширкат дар procurement бошад — link, на дубликат.
    supplier = models.ForeignKey(
        "procurement.Supplier",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="workforce_contractors",
    )
    name = models.CharField(max_length=255)
    code = models.CharField(max_length=64)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.DRAFT)
    specialization = models.CharField(max_length=255, blank=True, default="")
    contact_name = models.CharField(max_length=255, blank=True, default="")
    contact_phone = models.CharField(max_length=32, blank=True, default="")  # PII-и сабук
    insurance_expiry = models.DateField(null=True, blank=True)
    notes = models.TextField(blank=True, default="")

    class Meta:
        db_table = "workforce_contractor"
        ordering = ["code"]
        constraints = [
            # Код дар доираи ширкат ягона аст; сатри soft-delete-шуда кодро
            # озод мекунад (код ба ҳуҷҷатҳои беруна намеравад — фарқ аз
            # supplier_code).
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_wf_contractor_company_code",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status"]),
        ]

    def __str__(self) -> str:
        # Бе PII: код + ном (ба entity_label-и audit меравад).
        return f"{self.code} {self.name}"


class ContractorWorkerLink(InventoryModel):
    """Пайванди корманд ба пудратчӣ; таърих бо ``ended_at`` нигоҳ дошта мешавад."""

    contractor = models.ForeignKey(
        WorkforceContractor, on_delete=models.CASCADE, related_name="worker_links"
    )
    worker = models.ForeignKey(
        WorkerProfile, on_delete=models.CASCADE, related_name="contractor_links"
    )
    started_at = models.DateField()
    ended_at = models.DateField(null=True, blank=True)

    class Meta:
        db_table = "workforce_contractor_worker_link"
        ordering = ["-started_at", "-created_at"]
        constraints = [
            # Танҳо ЯК пайванди фаъол барои ҷуфти (contractor, worker); сатри
            # анҷомёфта ё ҳазфшуда монеа нест — таърих такрор шуда метавонад.
            models.UniqueConstraint(
                fields=["contractor", "worker"],
                condition=models.Q(ended_at__isnull=True, deleted_at__isnull=True),
                name="uq_wf_contractor_worker_active",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "contractor"]),
            models.Index(fields=["company", "worker"]),
        ]

    def __str__(self) -> str:
        return f"link:{self.contractor_id}:{self.worker_id}"


class WorkTeam(InventoryModel):
    """Даста/бригада; метавонад ба лоиҳа баста шавад ё умумӣ бошад."""

    class TeamType(models.TextChoices):
        BRIGADE = "brigade", "Brigade"
        CREW = "crew", "Crew"
        ENGINEERING_TEAM = "engineering_team", "Engineering team"
        INSPECTION_TEAM = "inspection_team", "Inspection team"
        MAINTENANCE_TEAM = "maintenance_team", "Maintenance team"
        OTHER = "other", "Other"

    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        INACTIVE = "inactive", "Inactive"
        ARCHIVED = "archived", "Archived"

    project = models.ForeignKey(
        "projects.Project",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="work_teams",
    )
    name = models.CharField(max_length=255)
    code = models.CharField(max_length=64)
    team_type = models.CharField(max_length=30, choices=TeamType.choices, default=TeamType.BRIGADE)
    #: Танҳо аз action-и set-leader таъин мешавад — service месанҷад, ки
    #: leader узви ФАЪОЛИ даста бошад.
    leader = models.ForeignKey(
        WorkerProfile, null=True, blank=True, on_delete=models.SET_NULL, related_name="led_teams"
    )
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.ACTIVE)

    class Meta:
        db_table = "workforce_team"
        ordering = ["code"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_wf_team_company_code",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status"]),
            models.Index(fields=["company", "team_type"]),
        ]

    def __str__(self) -> str:
        return f"{self.code} {self.name}"


class WorkTeamMember(InventoryModel):
    """Узвияти даста; хуруҷ = ``left_at``, на delete — таърих нигоҳ дошта мешавад."""

    class Role(models.TextChoices):
        MEMBER = "member", "Member"
        LEADER = "leader", "Leader"
        DEPUTY = "deputy", "Deputy"

    team = models.ForeignKey(WorkTeam, on_delete=models.CASCADE, related_name="members")
    worker = models.ForeignKey(
        WorkerProfile, on_delete=models.CASCADE, related_name="team_memberships"
    )
    role = models.CharField(max_length=16, choices=Role.choices, default=Role.MEMBER)
    joined_at = models.DateField()
    left_at = models.DateField(null=True, blank=True)
    is_primary = models.BooleanField(default=False)

    class Meta:
        db_table = "workforce_team_member"
        ordering = ["-joined_at", "-created_at"]
        constraints = [
            # Узвияти фаъоли такрорӣ манъ (409 team_member_duplicate); сатри
            # бо left_at анҷомёфта монеа нест — бозгашт сатри НАВ месозад.
            models.UniqueConstraint(
                fields=["team", "worker"],
                condition=models.Q(left_at__isnull=True, deleted_at__isnull=True),
                name="uq_wf_team_member_active",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "team"]),
            models.Index(fields=["company", "worker"]),
        ]

    def __str__(self) -> str:
        return f"member:{self.team_id}:{self.worker_id}"
