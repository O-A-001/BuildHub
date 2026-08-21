"""Serializer-ҳои 8.5 (бастҳо ва ҳозирӣ).

*** МАЙДОНҲОИ ҲОСИЛӢ НАВИШТА НАМЕШАВАНД ***

``planned_start/planned_end`` (баст) ва ҲАМАИ дақиқаҳои ҳозирӣ
(worked/late/early_leave/overtime) танҳо-хонданӣ ҳастанд — онҳоро СЕРВЕР
дар ``services_attendance`` ҳисоб мекунад. Ҳолати ҳозирӣ низ навишта
намешавад: он аз check-in/out ва correction меояд.

*** ``at`` ДАР CHECK-IN/OUT ***

Лаҳзаи амал ихтиёран аз клиент қабул мешавад (``at``): супервайзер ҳозирии
дастаро баъд аз факт ворид мекунад ва тестҳо марзи нимашабро симулятсия
мекунанд. Ҳарду endpoint аллакай ``manage_attendance`` талаб мекунанд, пас
ин на роҳи гардиш, балки воситаи ҳамон нақш аст.
"""

from __future__ import annotations

from rest_framework import serializers

from apps.common.serializers import (
    ProjectScopedPrimaryKeyRelatedField,
    TenantPrimaryKeyRelatedField,
)
from apps.projects.models import Project

from .models_attendance import (
    AttendanceCorrection,
    AttendanceRecord,
    AttendanceSource,
    ShiftTemplate,
    WorkShift,
)
from .models_org import WorkTeam
from .models_worker import WorkerProfile
from .services_attendance import CORRECTABLE_FIELDS

_AUDIT_FIELDS = ["archived_at", "created_at", "updated_at", "row_version"]


# =============================================================================
# Қолиби баст
# =============================================================================
class ShiftTemplateSerializer(serializers.ModelSerializer):
    class Meta:
        model = ShiftTemplate
        fields = [
            "id",
            "name",
            "start_time",
            "end_time",
            "break_minutes",
            "crosses_midnight",
            "grace_minutes",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = ["id", "created_by", "updated_by", *_AUDIT_FIELDS]

    def validate(self, attrs):
        """Мувофиқати соатҳо бо ``crosses_midnight`` — тахмини хомӯшона нест."""
        start = attrs.get("start_time", getattr(self.instance, "start_time", None))
        end = attrs.get("end_time", getattr(self.instance, "end_time", None))
        crosses = attrs.get("crosses_midnight", getattr(self.instance, "crosses_midnight", False))
        if start is not None and end is not None:
            if not crosses and end <= start:
                raise serializers.ValidationError(
                    {"end_time": "Барои басти рӯзона end_time бояд аз start_time дертар бошад."}
                )
            if crosses and end > start:
                raise serializers.ValidationError(
                    {
                        "crosses_midnight": (
                            "Басти шабона бояд аз нимашаб гузарад (end_time <= start_time)."
                        )
                    }
                )
        return attrs


# =============================================================================
# Баст
# =============================================================================
class WorkShiftSerializer(serializers.ModelSerializer):
    worker_number = serializers.SerializerMethodField()
    # Баст ё ба worker, ё ба team вобаста аст (XOR-и база) — ҳарду FK nullable,
    # пас ҳамон намунаи nullable-и `worker_number`, на `CharField(source=...)`:
    # вагарна сатри NULL `AttributeError` медиҳад. Бе дархости иловагӣ:
    # viewset `select_related("worker", "team", "project", "template")` дорад.
    worker_display = serializers.SerializerMethodField()
    team_code = serializers.SerializerMethodField()
    team_name = serializers.SerializerMethodField()
    template_name = serializers.CharField(source="template.name", read_only=True)

    class Meta:
        model = WorkShift
        fields = [
            "id",
            "worker",
            "worker_number",
            "worker_display",
            "team",
            "team_code",
            "team_name",
            "project",
            "template",
            "template_name",
            "date",
            "planned_start",
            "planned_end",
            "status",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields

    def get_worker_number(self, obj: WorkShift) -> str | None:
        return obj.worker.worker_number if obj.worker_id and obj.worker else None

    def get_worker_display(self, obj: WorkShift) -> str | None:
        return obj.worker.display_name if obj.worker_id and obj.worker else None

    def get_team_code(self, obj: WorkShift) -> str | None:
        return obj.team.code if obj.team_id and obj.team else None

    def get_team_name(self, obj: WorkShift) -> str | None:
        return obj.team.name if obj.team_id and obj.team else None


class WorkShiftWriteSerializer(serializers.ModelSerializer):
    """``planned_*``/``status`` ҚАСДАН нестанд — service ҳисоб мекунад."""

    worker = TenantPrimaryKeyRelatedField(WorkerProfile, required=False, allow_null=True)
    team = ProjectScopedPrimaryKeyRelatedField(
        WorkTeam, project_field="project_id", nullable=True, required=False, allow_null=True
    )
    project = ProjectScopedPrimaryKeyRelatedField(Project, project_field="id")
    template = TenantPrimaryKeyRelatedField(ShiftTemplate)

    class Meta:
        model = WorkShift
        fields = ["worker", "team", "project", "template", "date"]
        #: DRF аз UniqueConstraint-и модел validator месозад ва дубликатро 400
        #: мекард; дарвозаи ҳақиқӣ қабати service аст (shift_overlap -> 409).
        validators: list = []


class ShiftBulkScheduleSerializer(serializers.Serializer):
    """Payload-и bulk-schedule: даста + template + рӯйхати санаҳо."""

    team = ProjectScopedPrimaryKeyRelatedField(WorkTeam, project_field="project_id", nullable=True)
    project = ProjectScopedPrimaryKeyRelatedField(Project, project_field="id")
    template = TenantPrimaryKeyRelatedField(ShiftTemplate)
    dates = serializers.ListField(child=serializers.DateField(), allow_empty=False, max_length=62)


# =============================================================================
# Ҳозирӣ
# =============================================================================
class AttendanceRecordSerializer(serializers.ModelSerializer):
    worker_number = serializers.CharField(source="worker.worker_number", read_only=True)
    worker_display = serializers.CharField(source="worker.display_name", read_only=True)
    #: 【ЧАРО ИЛОВА ШУД】`shift` калиди бегона аст ва ин сериализатор ҳеҷ майдони
    #: НАМОИШӢ барои он надошт — баръакси `worker_display`, ки ҳамин ҷост. Дар
    #: натиҷа PWA-и саҳроӣ ба коргар UUID-и хом чоп мекард:
    #:
    #:     Смена: ead5e969-e528-4403-a277-6b3f54b8e009
    #:
    #: Мизоҷ маҷбур мешуд `workforce/shifts/`-и алоҳидаро кашад ва харитаи
    #: `id → template_name` созад — дархости иловагӣ барои маълумоте, ки сервер
    #: аллакай дар даст дошт. `WorkShiftSerializer.template_name` ҳамин намунаро
    #: аллакай дорад; ин ҷо танҳо ҳамон ном як зина болотар бароварда мешавад.
    #:
    #: `SerializerMethodField`, на `CharField(source=…)`: `shift` nullable аст ва
    #: сатри NULL `AttributeError` медод.
    shift_name = serializers.SerializerMethodField()

    class Meta:
        model = AttendanceRecord
        fields = [
            "id",
            "worker",
            "worker_number",
            "worker_display",
            "project",
            "shift",
            "shift_name",
            "date",
            "check_in",
            "check_out",
            "worked_minutes",
            "break_minutes",
            "late_minutes",
            "early_leave_minutes",
            "overtime_minutes",
            "status",
            "source",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields

    def get_shift_name(self, obj: AttendanceRecord) -> str | None:
        shift = obj.shift if obj.shift_id else None
        template = getattr(shift, "template", None) if shift else None
        return template.name if template else None


class AttendanceCorrectionSerializer(serializers.ModelSerializer):
    class Meta:
        model = AttendanceCorrection
        fields = [
            "id",
            "record",
            "field",
            "old_value",
            "new_value",
            "reason",
            "corrected_by",
            "created_at",
        ]
        read_only_fields = fields


class AttendanceCheckInSerializer(serializers.Serializer):
    """Payload-и POST /attendance/check-in/."""

    worker = TenantPrimaryKeyRelatedField(WorkerProfile)
    project = ProjectScopedPrimaryKeyRelatedField(Project, project_field="id")
    shift = ProjectScopedPrimaryKeyRelatedField(
        WorkShift, project_field="project_id", required=False, allow_null=True
    )
    # Номи майдон бо атрибути дохилии Field.source мувофиқ меояд — барои DRF
    # ин муқаррарист (declared field), танҳо stub-и mypy шикоят мекунад.
    source = serializers.ChoiceField(  # type: ignore[assignment]
        choices=AttendanceSource.choices, required=False, default=AttendanceSource.WEB
    )
    #: Лаҳзаи амал — ниг. шарҳи модул.
    at = serializers.DateTimeField(required=False, allow_null=True, default=None)


class AttendanceCheckOutSerializer(serializers.Serializer):
    """Payload-и POST /attendance/check-out/."""

    worker = TenantPrimaryKeyRelatedField(WorkerProfile)
    project = ProjectScopedPrimaryKeyRelatedField(Project, project_field="id")
    at = serializers.DateTimeField(required=False, allow_null=True, default=None)


class AttendanceCorrectionRequestSerializer(serializers.Serializer):
    """Payload-и action-и correct: version ҳатмӣ + сабаб ҳатмӣ."""

    expected_version = serializers.IntegerField(min_value=0)
    field = serializers.ChoiceField(choices=sorted(CORRECTABLE_FIELDS))
    #: JSONField, то ҳам ISO-datetime (str), ҳам int-и дақиқа қабул шавад;
    #: табдили ниҳоӣ ва валидатсия дар service аст.
    new_value = serializers.JSONField(allow_null=True)
    reason = serializers.CharField()
