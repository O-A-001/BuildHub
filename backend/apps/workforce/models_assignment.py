"""Таъиноти корманд ва даста ба лоиҳа/объект (Phase 8.4 — Assignments).

*** МАНБАИ ҲАҚИҚАТ ВА ҲАМГИРОӢ БО CONSTRUCTION ***

Барои модули WORKFORCE манбаи ҳақиқат — ``WorkerAssignment``. UI-и
construction бошад ҳамон ``ConstructionTaskAssignee``-и мавҷудаи Phase 5-ро
мехонад. Пул байни ин ду ҳамгироии яктарафа аст (ниг.
``services_assignment``): таъиноти дорои ``task`` барои worker-и user-дор
ҳангоми ФАЪОЛСОЗӢ сатри ``ConstructionTaskAssignee``-ро месозад (агар набошад)
ва ҳангоми completed/cancelled онро soft-delete мекунад. Worker-и БЕ user
танҳо дар workforce мемонад — construction UI танҳо бо user кор мекунад.

*** ЧАРО ``allocation_percent`` NULL-и БОМАЪНО ДОРАД ***

``NULL`` = таъиноти соатбайъ: дар ҳисоби иқтидор (қоидаи «ҷамъ <= 100»)
умуман иштирок намекунад. Сифр гузоштан ба ҷои NULL нодуруст мебуд — 0%
«таъиноти холӣ» аст, на «бе ҳисоб», ва CheckConstraint онро манъ мекунад
(1..100).

*** ЧАРО ``members_snapshot`` JSON АСТ ***

Ҳайати даста бо мурури вақт тағйир меёбад (``WorkTeamMember.left_at``).
Snapshot рӯйхати ``worker_id``-ҳоро дар ЛАҲЗАИ фаъолсозӣ сабт мекунад, то
саволи таърихии «ин даста он вақт бо кӣ ба объект баромада буд» баъди
тағйири ҳайат ҳам ҷавоби дақиқ дошта бошад.
"""

from __future__ import annotations

from django.db import models

from apps.common.domain import InventoryModel

from .models_org import WorkTeam
from .models_worker import WorkerProfile

__all__ = [
    "AssignmentStatus",
    "TeamAssignment",
    "WorkerAssignment",
]


class AssignmentStatus(models.TextChoices):
    """Ҳолати таъинот — матритсаи гузариш дар ``services_assignment``."""

    PLANNED = "planned", "Planned"
    ACTIVE = "active", "Active"
    PAUSED = "paused", "Paused"
    COMPLETED = "completed", "Completed"
    CANCELLED = "cancelled", "Cancelled"


class WorkerAssignment(InventoryModel):
    """Таъиноти корманд ба лоиҳа (ва ихтиёран ба бино/WBS/вазифа/ҷойгиршавӣ).

    Ҳамаи ҳадафҳои ихтиёрӣ бояд ба ҲАМОН лоиҳа тааллуқ дошта бошанд — инро
    қабати service месанҷад (``assignment_invalid``), на база: FK-и таркибӣ
    аз болои чор ҷадвал дар Django имконнопазир аст.
    """

    worker = models.ForeignKey(WorkerProfile, on_delete=models.CASCADE, related_name="assignments")
    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="worker_assignments"
    )
    building = models.ForeignKey(
        "properties.Building",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="worker_assignments",
    )
    wbs_node = models.ForeignKey(
        "construction.WorkBreakdownNode",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="worker_assignments",
    )
    task = models.ForeignKey(
        "construction.ConstructionTask",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="worker_assignments",
    )
    location = models.ForeignKey(
        "construction.ConstructionLocation",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="worker_assignments",
    )
    trade = models.ForeignKey(
        "workforce.Trade",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="assignments",
    )
    start_date = models.DateField()
    end_date = models.DateField(null=True, blank=True)
    supervisor = models.ForeignKey(
        WorkerProfile,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="supervised_assignments",
    )
    status = models.CharField(
        max_length=16, choices=AssignmentStatus.choices, default=AssignmentStatus.PLANNED
    )
    #: NULL = соатбайъ (дар ҳисоби иқтидор намеояд) — ниг. шарҳи модул.
    allocation_percent = models.PositiveSmallIntegerField(null=True, blank=True)

    class Meta:
        db_table = "workforce_worker_assignment"
        ordering = ["-start_date", "-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(allocation_percent__isnull=True)
                | (models.Q(allocation_percent__gte=1) & models.Q(allocation_percent__lte=100)),
                name="ck_wf_assignment_allocation_range",
            ),
            models.CheckConstraint(
                condition=models.Q(end_date__isnull=True)
                | models.Q(end_date__gte=models.F("start_date")),
                name="ck_wf_assignment_date_order",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "worker", "status"]),
            models.Index(fields=["company", "project", "status"]),
            models.Index(fields=["company", "task"]),
        ]

    def __str__(self) -> str:
        # Бе PII — танҳо ID-ҳо ва ҳолат (ба entity_label-и audit меравад).
        return f"assignment:{self.worker_id}:{self.project_id} [{self.status}]"


class TeamAssignment(InventoryModel):
    """Таъиноти даста; фаъолсозӣ барои ҳар узви фаъол WorkerAssignment месозад."""

    team = models.ForeignKey(WorkTeam, on_delete=models.CASCADE, related_name="assignments")
    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="team_assignments"
    )
    building = models.ForeignKey(
        "properties.Building",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="team_assignments",
    )
    wbs_node = models.ForeignKey(
        "construction.WorkBreakdownNode",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="team_assignments",
    )
    task = models.ForeignKey(
        "construction.ConstructionTask",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="team_assignments",
    )
    start_date = models.DateField()
    end_date = models.DateField(null=True, blank=True)
    status = models.CharField(
        max_length=16, choices=AssignmentStatus.choices, default=AssignmentStatus.PLANNED
    )
    #: Рӯйхати worker_id-ҳо дар лаҳзаи фаъолсозӣ — ниг. шарҳи модул.
    members_snapshot = models.JSONField(default=list, blank=True)

    class Meta:
        db_table = "workforce_team_assignment"
        ordering = ["-start_date", "-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(end_date__isnull=True)
                | models.Q(end_date__gte=models.F("start_date")),
                name="ck_wf_team_assignment_date_order",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "team", "status"]),
            models.Index(fields=["company", "project", "status"]),
        ]

    def __str__(self) -> str:
        return f"team-assignment:{self.team_id}:{self.project_id} [{self.status}]"
