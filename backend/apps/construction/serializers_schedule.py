"""Serializer-ҳои ҷадвал, marra, вобастагӣ ва baseline (Phase 5.2).

*** ЧАРО ҚОИДАҲО ИН ҶО НЕСТАНД ***

Serializer танҳо ШАКЛи маълумотро месанҷад (навъ, ҳудуд, тааллуқи tenant).
Матритсаи гузариш, санҷиши давра ва ҳисоби давомнокӣ дар `services_schedule`
мемонанд, зеро воридкунӣ ва ҳисоби critical path ҳамон қоидаҳоро бе ягон
serializer истифода мебаранд.
"""

from __future__ import annotations

from typing import Any

from rest_framework import serializers

from apps.common.serializers import (
    ProjectScopedPrimaryKeyRelatedField,
    TenantPrimaryKeyRelatedField,
    UserNameField,
)
from apps.files.models import FileObject
from apps.projects.models import Project

from . import services_calendar as cal
from .models import WorkBreakdownNode
from .models_schedule import (
    ConstructionMilestone,
    ConstructionSchedule,
    NonWorkingDay,
    ScheduleBaseline,
    ScheduleBaselineEntry,
    ScheduleEntry,
    TaskDependency,
    WorkingCalendar,
)


class ExpectedVersionMixin(serializers.Serializer):
    """`expected_version`-и ҳатмӣ барои ҳар mutation-и муҳим."""

    expected_version = serializers.IntegerField(min_value=0)


# =============================================================================
# Тақвим
# =============================================================================
class WorkingCalendarSerializer(serializers.ModelSerializer):
    class Meta:
        model = WorkingCalendar
        fields = [
            "id",
            "project",
            "code",
            "name",
            "timezone",
            "working_days",
            "is_default",
            "description",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class WorkingCalendarWriteSerializer(serializers.ModelSerializer):
    project = ProjectScopedPrimaryKeyRelatedField(
        model=Project, project_field="id", required=False, allow_null=True
    )

    class Meta:
        model = WorkingCalendar
        fields = [
            "project",
            "code",
            "name",
            "timezone",
            "working_days",
            "is_default",
            "description",
        ]

    def validate_working_days(self, value: Any) -> list[int]:
        # Ҳамон санҷише, ки ҳисобкунак истифода мебарад — ду таърифи «рӯзи корӣ»
        # набояд вуҷуд дошта бошад.
        return sorted(cal.normalize_working_days(value))

    def validate_timezone(self, value: str) -> str:
        if not value:
            return ""
        from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

        try:
            ZoneInfo(value)
        except (ZoneInfoNotFoundError, ValueError) as exc:
            raise serializers.ValidationError("Минтақаи вақт номаълум аст.") from exc
        return value


class NonWorkingDaySerializer(serializers.ModelSerializer):
    class Meta:
        model = NonWorkingDay
        fields = [
            "id",
            "calendar",
            "day",
            "name",
            "kind",
            "is_working",
            "note",
            "created_at",
        ]
        read_only_fields = ["id", "calendar", "created_at"]


class NonWorkingDayWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = NonWorkingDay
        fields = ["day", "name", "kind", "is_working", "note"]


class WorkingCalendarPreviewSerializer(serializers.Serializer):
    """Тақвими ҲАЛШУДА — маҳз он чизе, ки ҳисобкунак мебинад.

    Танзимот ва натиҷаи он ду чизи гуногунанд: `working_days`-и дуруст бо як
    рӯзи идона ҳамон ҳафтаро тамоман дигар мекунад. Ин ҷавоб ба нақшакаш
    имкон медиҳад пеш аз нақшакашӣ натиҷаро бубинад.
    """

    calendar_id = serializers.UUIDField()
    timezone = serializers.CharField()
    today = serializers.DateField()
    working_days = serializers.ListField(child=serializers.IntegerField())
    holidays = serializers.ListField(child=serializers.DateField())
    extra_working = serializers.ListField(child=serializers.DateField())


# =============================================================================
# Ҷадвал
# =============================================================================
class ConstructionScheduleSerializer(serializers.ModelSerializer):
    #: Ду рақами ҳамеша даркорӣ дар як ҷавоб — вагарна UI фавран ду дархости
    #: иловагӣ мефиристад.
    entry_count = serializers.SerializerMethodField()
    active_baseline_id = serializers.SerializerMethodField()

    def get_entry_count(self, obj: ConstructionSchedule) -> int:
        return obj.entries.count()

    def get_active_baseline_id(self, obj: ConstructionSchedule) -> str | None:
        row = obj.baselines.filter(is_active=True).values_list("id", flat=True).first()
        return str(row) if row else None

    class Meta:
        model = ConstructionSchedule
        fields = [
            "id",
            "project",
            "name",
            "status",
            "calendar",
            "data_date",
            "notes",
            "entry_count",
            "active_baseline_id",
            "archived_at",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class ConstructionScheduleWriteSerializer(serializers.ModelSerializer):
    calendar = ProjectScopedPrimaryKeyRelatedField(
        model=WorkingCalendar,
        project_field="project_id",
        nullable=True,
        required=False,
        allow_null=True,
    )

    class Meta:
        model = ConstructionSchedule
        fields = ["name", "calendar", "data_date", "notes"]


class ScheduleStatusChangeSerializer(ExpectedVersionMixin):
    to_status = serializers.ChoiceField(choices=ConstructionSchedule.Status.choices)
    reason = serializers.CharField(required=False, allow_blank=True, default="")


# =============================================================================
# Сатрҳои ҷадвал
# =============================================================================
class ScheduleEntrySerializer(serializers.ModelSerializer):
    node_code = serializers.CharField(source="node.code", read_only=True)
    node_name = serializers.CharField(source="node.name", read_only=True)

    class Meta:
        model = ScheduleEntry
        fields = [
            "id",
            "schedule",
            "node",
            "node_code",
            "node_name",
            "planned_start",
            "planned_end",
            "actual_start",
            "actual_end",
            "forecast_end",
            "deadline",
            "duration_days",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class ScheduleEntryCreateSerializer(serializers.Serializer):
    node = ProjectScopedPrimaryKeyRelatedField(model=WorkBreakdownNode, project_field="project_id")
    planned_start = serializers.DateField(required=False, allow_null=True)
    planned_end = serializers.DateField(required=False, allow_null=True)
    actual_start = serializers.DateField(required=False, allow_null=True)
    actual_end = serializers.DateField(required=False, allow_null=True)
    forecast_end = serializers.DateField(required=False, allow_null=True)
    deadline = serializers.DateField(required=False, allow_null=True)


class ScheduleEntryUpdateSerializer(ExpectedVersionMixin):
    planned_start = serializers.DateField(required=False, allow_null=True)
    planned_end = serializers.DateField(required=False, allow_null=True)
    actual_start = serializers.DateField(required=False, allow_null=True)
    actual_end = serializers.DateField(required=False, allow_null=True)
    forecast_end = serializers.DateField(required=False, allow_null=True)
    deadline = serializers.DateField(required=False, allow_null=True)


# =============================================================================
# Marra
# =============================================================================
class ConstructionMilestoneSerializer(serializers.ModelSerializer):
    owner_name = UserNameField(source="owner")
    #: Матритсаи гузариш дар service зиндагӣ мекунад; ин ҷо танҳо нишон дода
    #: мешавад, то UI тугмаҳои имконнопазирро нанамояд.
    allowed_transitions = serializers.SerializerMethodField()

    def get_allowed_transitions(self, obj: ConstructionMilestone) -> list[str]:
        from .services_schedule import allowed_milestone_targets

        return allowed_milestone_targets(obj.status)

    class Meta:
        model = ConstructionMilestone
        fields = [
            "id",
            "project",
            "schedule",
            "node",
            "code",
            "name",
            "description",
            "planned_date",
            "actual_date",
            "status",
            "owner",
            "owner_name",
            "is_critical",
            "evidence",
            "allowed_transitions",
            "archived_at",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class ConstructionMilestoneWriteSerializer(serializers.ModelSerializer):
    node = ProjectScopedPrimaryKeyRelatedField(
        model=WorkBreakdownNode, project_field="project_id", required=False, allow_null=True
    )
    evidence = TenantPrimaryKeyRelatedField(model=FileObject, required=False, allow_null=True)

    class Meta:
        model = ConstructionMilestone
        # `status` қасдан нест: ҳолат ТАНҲО тавассути `change-status` иваз
        # мешавад, вагарна матритсаи гузариш давр зада мешуд.
        fields = [
            "node",
            "code",
            "name",
            "description",
            "planned_date",
            "owner",
            "is_critical",
            "evidence",
        ]

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        project = self.context.get("project")
        node = attrs.get("node")
        if project is not None and node is not None and node.project_id != project.id:
            raise serializers.ValidationError({"node": "Гиреҳ ба ин лоиҳа тааллуқ надорад."})
        evidence = attrs.get("evidence")
        if evidence is not None and not evidence.is_private:
            # Далели marra ҳуҷҷати дохилист — файли оммавӣ дар ин ҷо хатои
            # танзим аст, на интихоби корбар.
            raise serializers.ValidationError({"evidence": "Файли далел бояд хусусӣ бошад."})
        return attrs


class MilestoneStatusChangeSerializer(ExpectedVersionMixin):
    to_status = serializers.ChoiceField(choices=ConstructionMilestone.Status.choices)
    reason = serializers.CharField(required=False, allow_blank=True, default="")
    actual_date = serializers.DateField(required=False, allow_null=True)


# =============================================================================
# Вобастагӣ
# =============================================================================
class TaskDependencySerializer(serializers.ModelSerializer):
    predecessor_code = serializers.CharField(source="predecessor.code", read_only=True)
    successor_code = serializers.CharField(source="successor.code", read_only=True)

    class Meta:
        model = TaskDependency
        fields = [
            "id",
            "project",
            "predecessor",
            "predecessor_code",
            "successor",
            "successor_code",
            "dependency_type",
            "lag_days",
            "notes",
            "created_at",
            "row_version",
        ]
        read_only_fields = fields


class TaskDependencyCreateSerializer(ExpectedVersionMixin):
    """`expected_version` ин ҷо версияи ГРАФ (сатри ҷадвал) аст, на вобастагӣ."""

    predecessor = ProjectScopedPrimaryKeyRelatedField(
        model=WorkBreakdownNode, project_field="project_id"
    )
    successor = ProjectScopedPrimaryKeyRelatedField(
        model=WorkBreakdownNode, project_field="project_id"
    )
    dependency_type = serializers.ChoiceField(
        choices=TaskDependency.DependencyType.choices,
        default=TaskDependency.DependencyType.FINISH_TO_START,
    )
    lag_days = serializers.IntegerField(default=0, min_value=-365, max_value=365)
    notes = serializers.CharField(required=False, allow_blank=True, default="")


class ScheduleGraphVersionSerializer(ExpectedVersionMixin):
    """Танҳо версияи граф — барои DELETE-и вобастагӣ."""


# =============================================================================
# Baseline
# =============================================================================
class ScheduleBaselineEntrySerializer(serializers.ModelSerializer):
    class Meta:
        model = ScheduleBaselineEntry
        fields = [
            "id",
            "node",
            "node_code",
            "node_name",
            "planned_start",
            "planned_end",
            "deadline",
            "duration_days",
        ]
        read_only_fields = fields


class ScheduleBaselineSerializer(serializers.ModelSerializer):
    captured_by_name = UserNameField(source="captured_by")

    class Meta:
        model = ScheduleBaseline
        fields = [
            "id",
            "schedule",
            "name",
            "reason",
            "is_active",
            "captured_at",
            "captured_by",
            "captured_by_name",
            "entry_count",
            "superseded_at",
            "created_at",
            "row_version",
        ]
        read_only_fields = fields


class ScheduleBaselineDetailSerializer(ScheduleBaselineSerializer):
    entries = ScheduleBaselineEntrySerializer(many=True, read_only=True)

    class Meta(ScheduleBaselineSerializer.Meta):
        fields = [*ScheduleBaselineSerializer.Meta.fields, "entries"]
        read_only_fields = fields


class ScheduleBaselineCaptureSerializer(ExpectedVersionMixin):
    name = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    reason = serializers.CharField()
    #: Бе ин парчам baseline-и фаъол ХОМӮШОНА иваз намешавад — 409 мебарояд.
    supersede = serializers.BooleanField(default=False)


class BaselineCompareRowSerializer(serializers.Serializer):
    node_id = serializers.UUIDField(allow_null=True)
    node_code = serializers.CharField()
    node_name = serializers.CharField()
    baseline_start = serializers.DateField(allow_null=True)
    baseline_end = serializers.DateField(allow_null=True)
    current_start = serializers.DateField(allow_null=True)
    current_end = serializers.DateField(allow_null=True)
    start_variance_days = serializers.IntegerField()
    finish_variance_days = serializers.IntegerField()
    status = serializers.CharField()


class BaselineCompareSummarySerializer(serializers.Serializer):
    total = serializers.IntegerField()
    on_track = serializers.IntegerField()
    delayed = serializers.IntegerField()
    ahead = serializers.IntegerField()
    removed = serializers.IntegerField()
    added = serializers.IntegerField()
    max_finish_slip_days = serializers.IntegerField()


class BaselineCompareResponseSerializer(serializers.Serializer):
    baseline_id = serializers.UUIDField()
    baseline_name = serializers.CharField()
    captured_at = serializers.DateTimeField()
    is_active = serializers.BooleanField()
    summary = BaselineCompareSummarySerializer()
    rows = BaselineCompareRowSerializer(many=True)


# =============================================================================
# Critical path
# =============================================================================
class CriticalPathNodeSerializer(serializers.Serializer):
    node_id = serializers.UUIDField()
    code = serializers.CharField()
    name = serializers.CharField()
    duration_days = serializers.IntegerField()
    early_start = serializers.DateField()
    early_finish = serializers.DateField()
    late_start = serializers.DateField()
    late_finish = serializers.DateField()
    total_float_days = serializers.IntegerField()
    is_critical = serializers.BooleanField()
    is_near_critical = serializers.BooleanField()
    is_blocked = serializers.BooleanField()
    blocked_by = serializers.ListField(child=serializers.UUIDField())
    deadline = serializers.DateField(allow_null=True)
    is_late = serializers.BooleanField()
    days_late = serializers.IntegerField()


class CriticalPathResponseSerializer(serializers.Serializer):
    project_start = serializers.DateField(allow_null=True)
    project_finish = serializers.DateField(allow_null=True)
    critical_path = serializers.ListField(child=serializers.UUIDField())
    nodes = CriticalPathNodeSerializer(many=True)
