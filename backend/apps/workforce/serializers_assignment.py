"""Serializer-ҳои 8.4 (таъиноти корманд ва даста).

*** СТATUS НАВИШТА НАМЕШАВАД ***

Ҳолати таъинот танҳо аз action-ҳо (activate/pause/resume/complete/cancel)
тағйир меёбад — write serializer-ҳо майдони ``status`` надоранд, то PATCH-и
одӣ матритсаи гузаришро давр назанад.

*** ЧАРО ВАЛИДАТСИЯИ БИЗНЕС ИН ҶО НЕСТ ***

Қоидаҳои «ҳадафҳо ҳамон лоиҳа», иқтидор ва тахассус дар
``services_assignment`` зиндагӣ мекунанд — serializer танҳо шакли маълумот
ва tenant-scoping-и FK-ро месанҷад (``TenantPrimaryKeyRelatedField``:
ID-и бегона 400 мегирад, на leak).
"""

from __future__ import annotations

from rest_framework import serializers

from apps.common.serializers import (
    ProjectScopedPrimaryKeyRelatedField,
    TenantPrimaryKeyRelatedField,
)
from apps.construction.models import ConstructionLocation, WorkBreakdownNode
from apps.construction.models_task import ConstructionTask
from apps.projects.models import Project
from apps.properties.models import Building

from .models_assignment import TeamAssignment, WorkerAssignment
from .models_org import WorkTeam
from .models_qualification import Trade
from .models_worker import WorkerProfile

_AUDIT_FIELDS = ["archived_at", "created_at", "updated_at", "row_version"]


# =============================================================================
# Таъиноти корманд
# =============================================================================
class WorkerAssignmentSerializer(serializers.ModelSerializer):
    worker_display = serializers.CharField(source="worker.display_name", read_only=True)
    worker_number = serializers.CharField(source="worker.worker_number", read_only=True)
    # `project` ҳатмист (бе null) — ҷадвали таъинот номи лоиҳаро нишон медиҳад,
    # на UUID. `select_related("project")`-и viewset N+1-ро мебандад.
    project_name = serializers.CharField(source="project.name", read_only=True)
    trade_code = serializers.SerializerMethodField()

    class Meta:
        model = WorkerAssignment
        fields = [
            "id",
            "worker",
            "worker_display",
            "worker_number",
            "project",
            "project_name",
            "building",
            "wbs_node",
            "task",
            "location",
            "trade",
            "trade_code",
            "start_date",
            "end_date",
            "supervisor",
            "status",
            "allocation_percent",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields

    def get_trade_code(self, obj: WorkerAssignment) -> str | None:
        return obj.trade.code if obj.trade_id and obj.trade else None


class WorkerAssignmentWriteSerializer(serializers.ModelSerializer):
    """Сохтан/навсозӣ: ``status`` ҚАСДАН нест — танҳо action-ҳои гузариш."""

    worker = TenantPrimaryKeyRelatedField(WorkerProfile)
    project = ProjectScopedPrimaryKeyRelatedField(Project, project_field="id")
    building = ProjectScopedPrimaryKeyRelatedField(
        Building, project_field="project_id", required=False, allow_null=True
    )
    wbs_node = ProjectScopedPrimaryKeyRelatedField(
        WorkBreakdownNode, project_field="project_id", required=False, allow_null=True
    )
    task = ProjectScopedPrimaryKeyRelatedField(
        ConstructionTask, project_field="project_id", required=False, allow_null=True
    )
    location = ProjectScopedPrimaryKeyRelatedField(
        ConstructionLocation, project_field="project_id", required=False, allow_null=True
    )
    trade = TenantPrimaryKeyRelatedField(Trade, required=False, allow_null=True)
    supervisor = TenantPrimaryKeyRelatedField(WorkerProfile, required=False, allow_null=True)
    allocation_percent = serializers.IntegerField(
        min_value=1, max_value=100, required=False, allow_null=True, default=None
    )

    class Meta:
        model = WorkerAssignment
        fields = [
            "worker",
            "project",
            "building",
            "wbs_node",
            "task",
            "location",
            "trade",
            "start_date",
            "end_date",
            "supervisor",
            "allocation_percent",
        ]


class AssignmentTransitionSerializer(serializers.Serializer):
    """Payload-и action-ҳои гузариш: version ҳатмӣ, reason ихтиёрӣ (audit)."""

    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(required=False, allow_blank=True, default="")


# =============================================================================
# Таъиноти даста
# =============================================================================
class TeamAssignmentSerializer(serializers.ModelSerializer):
    team_code = serializers.CharField(source="team.code", read_only=True)
    team_name = serializers.CharField(source="team.name", read_only=True)
    # `project` ҳатмист (бе null) — ҳамон намунаи `WorkerAssignmentSerializer`.
    # `select_related("project")`-и viewset N+1-ро мебандад.
    project_name = serializers.CharField(source="project.name", read_only=True)

    class Meta:
        model = TeamAssignment
        fields = [
            "id",
            "team",
            "team_code",
            "team_name",
            "project",
            "project_name",
            "building",
            "wbs_node",
            "task",
            "start_date",
            "end_date",
            "status",
            "members_snapshot",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class TeamAssignmentWriteSerializer(serializers.ModelSerializer):
    """Сохтан/навсозӣ: ``status``/``members_snapshot`` танҳо аз action-ҳо."""

    team = ProjectScopedPrimaryKeyRelatedField(WorkTeam, project_field="project_id", nullable=True)
    project = ProjectScopedPrimaryKeyRelatedField(Project, project_field="id")
    building = ProjectScopedPrimaryKeyRelatedField(
        Building, project_field="project_id", required=False, allow_null=True
    )
    wbs_node = ProjectScopedPrimaryKeyRelatedField(
        WorkBreakdownNode, project_field="project_id", required=False, allow_null=True
    )
    task = ProjectScopedPrimaryKeyRelatedField(
        ConstructionTask, project_field="project_id", required=False, allow_null=True
    )

    class Meta:
        model = TeamAssignment
        fields = [
            "team",
            "project",
            "building",
            "wbs_node",
            "task",
            "start_date",
            "end_date",
        ]
