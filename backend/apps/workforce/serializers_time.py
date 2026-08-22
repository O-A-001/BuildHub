"""Serializer-ҳои 8.6–8.7 (корвақт, изофакорӣ, рухсатӣ).

*** ҶАМЪҲО ВА STATUS НАВИШТА НАМЕШАВАНД ***

``regular_minutes``/``overtime_minutes``-и varaqa кэши серверист
(``services_time.recompute_timesheet_totals``) ва ``status`` танҳо аз
action-ҳо тағйир меёбад — write serializer-ҳо ин майдонҳоро надоранд, то
PATCH-и оддӣ матритсаи гузариш ё ҷамъи серверро давр назанад.

*** ЧАРО ВАЛИДАТСИЯИ БИЗНЕС ИН ҶО НЕСТ ***

Қоидаҳои давра/overlap/1440/дубликат дар ``services_time`` зиндагӣ мекунанд
— serializer танҳо шакли маълумот ва tenant-scoping-и FK-ро месанҷад
(``TenantPrimaryKeyRelatedField``: ID-и бегона 400 мегирад, на leak).
"""

from __future__ import annotations

from rest_framework import serializers

from apps.common.serializers import (
    ProjectScopedPrimaryKeyRelatedField,
    TenantPrimaryKeyRelatedField,
)
from apps.construction.models_task import ConstructionTask
from apps.projects.models import Project

from .models_time import (
    MAX_DAY_MINUTES,
    LeaveRequest,
    LeaveType,
    OvertimeRequest,
    Timesheet,
    TimesheetEntry,
)
from .models_worker import WorkerProfile

_AUDIT_FIELDS = ["archived_at", "created_at", "updated_at", "row_version"]


# =============================================================================
# Timesheet
# =============================================================================
class TimesheetSerializer(serializers.ModelSerializer):
    worker_display = serializers.CharField(source="worker.display_name", read_only=True)
    worker_number = serializers.CharField(source="worker.worker_number", read_only=True)

    class Meta:
        model = Timesheet
        fields = [
            "id",
            "worker",
            "worker_display",
            "worker_number",
            "period_start",
            "period_end",
            "status",
            "regular_minutes",
            "overtime_minutes",
            "approved_by",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class TimesheetWriteSerializer(serializers.ModelSerializer):
    """Сохтан/навсозӣ: ҷамъҳо ва ``status`` ҚАСДАН нестанд."""

    worker = TenantPrimaryKeyRelatedField(WorkerProfile)

    class Meta:
        model = Timesheet
        fields = ["worker", "period_start", "period_end"]


class TimesheetEntrySerializer(serializers.ModelSerializer):
    # `project` ҳатмист (бе null) — ҷадвали сатрҳо номи лоиҳаро нишон медиҳад,
    # на UUID. `select_related("project")`-и viewset N+1-ро мебандад.
    project_name = serializers.CharField(source="project.name", read_only=True)

    class Meta:
        model = TimesheetEntry
        fields = [
            "id",
            "timesheet",
            "date",
            "project",
            "project_name",
            "task",
            "regular_minutes",
            "overtime_minutes",
            "notes",
            "source",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class TimesheetEntryWriteSerializer(serializers.ModelSerializer):
    """Сатри дастӣ; ``source=attendance`` танҳо аз generate меояд."""

    #: 【ЧАРО ИН ЯГОНА FK-и БЕ ДОИРА ДАР ИН ФАЙЛ АСТ】
    #: Роҳи лоиҳаи ``Timesheet`` ЯК-БА-БИСЁР аст
    #: (``TimesheetViewSet.project_scope_field = "entries__project_id"``).
    #: ``PrimaryKeyRelatedField.to_internal_value`` ``.get()`` мезанад, ва
    #: JOIN-и такрорӣ онро ба ``MultipleObjectsReturned`` (500) мебурд —
    #: ``.distinct()`` дар ин майдон ҷой надорад. Доира дар ҳамин сатр аз
    #: майдони ҲАТМИИ ``project`` меояд (поён), ва
    #: ``TimesheetEntryViewSet`` худаш ``project_scope_field = "project_id"``
    #: дорад. Қарор дар ``tests/test_project_scope_write_contract.py``
    #: (``FK_SCOPE_EXEMPTIONS``) низ ошкоро сабт аст.
    timesheet = TenantPrimaryKeyRelatedField(Timesheet)
    project = ProjectScopedPrimaryKeyRelatedField(Project, project_field="id")
    task = ProjectScopedPrimaryKeyRelatedField(
        ConstructionTask, project_field="project_id", required=False, allow_null=True
    )
    regular_minutes = serializers.IntegerField(min_value=0, max_value=MAX_DAY_MINUTES, default=0)
    overtime_minutes = serializers.IntegerField(min_value=0, max_value=MAX_DAY_MINUTES, default=0)

    class Meta:
        model = TimesheetEntry
        fields = [
            "timesheet",
            "date",
            "project",
            "task",
            "regular_minutes",
            "overtime_minutes",
            "notes",
            "source",
        ]


class TimeTransitionSerializer(serializers.Serializer):
    """Payload-и action-ҳои гузариш: version ҳатмӣ, reason ихтиёрӣ (audit)."""

    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(required=False, allow_blank=True, default="")


# =============================================================================
# Изофакорӣ
# =============================================================================
class OvertimeRequestSerializer(serializers.ModelSerializer):
    worker_display = serializers.CharField(source="worker.display_name", read_only=True)
    worker_number = serializers.CharField(source="worker.worker_number", read_only=True)

    class Meta:
        model = OvertimeRequest
        fields = [
            "id",
            "worker",
            "worker_display",
            "worker_number",
            "date",
            "minutes",
            "reason",
            "status",
            "approver",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class OvertimeRequestWriteSerializer(serializers.ModelSerializer):
    worker = TenantPrimaryKeyRelatedField(WorkerProfile)
    minutes = serializers.IntegerField(min_value=1, max_value=MAX_DAY_MINUTES)

    class Meta:
        model = OvertimeRequest
        fields = ["worker", "date", "minutes", "reason"]


# =============================================================================
# Рухсатӣ
# =============================================================================
class LeaveTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = LeaveType
        fields = [
            "id",
            "code",
            "name",
            "kind",
            "quota_days",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = ["id", "created_by", "updated_by", *_AUDIT_FIELDS]


class LeaveRequestSerializer(serializers.ModelSerializer):
    worker_display = serializers.CharField(source="worker.display_name", read_only=True)
    worker_number = serializers.CharField(source="worker.worker_number", read_only=True)
    leave_type_code = serializers.CharField(source="leave_type.code", read_only=True)

    class Meta:
        model = LeaveRequest
        fields = [
            "id",
            "worker",
            "worker_display",
            "worker_number",
            "leave_type",
            "leave_type_code",
            "start_date",
            "end_date",
            "partial_day",
            "reason",
            "status",
            "approved_by",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class LeaveRequestWriteSerializer(serializers.ModelSerializer):
    """Сохтан/навсозии draft: ``status`` танҳо аз action-ҳо."""

    worker = TenantPrimaryKeyRelatedField(WorkerProfile)
    leave_type = TenantPrimaryKeyRelatedField(LeaveType)

    class Meta:
        model = LeaveRequest
        fields = ["worker", "leave_type", "start_date", "end_date", "partial_day", "reason"]
