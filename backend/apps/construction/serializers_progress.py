"""Serializer-ҳои пешрафт, ченкунӣ ва далел (Phase 5.5).

Serializer МАҲЗ шакли payload-ро месанҷад: навъ, ҳудуди рақам ва tenant-и
истиноди FK. Ҳар қоидае, ки ба ҳолати база вобаста аст — матритсаи гузариш,
ҷамъи леджер, сиёсати аз нақша гузаштан — дар ``services_progress`` мемонад.
Ин ҷудоӣ қасдан аст: дар Phase 4 як қоидаи домен ҳам дар serializer ва ҳам дар
service буд ва ду нусха бо ҳам ихтилоф карданд.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from rest_framework import serializers

from apps.common.serializers import (
    ProjectScopedPrimaryKeyRelatedField,
    UserNameField,
)

from . import services_progress as services
from .models import ConstructionLocation, WorkBreakdownNode
from .models_progress import (
    MeasurementUnit,
    ProgressApproval,
    ProgressEvidence,
    ProgressMeasurement,
    ProgressMethod,
    ProgressSnapshot,
    ProgressUpdate,
)


class ExpectedVersionSerializer(serializers.Serializer):
    """Version-и ҳатмӣ барои ҳар mutation."""

    expected_version = serializers.IntegerField(min_value=0)


# --- Эълони пешрафт ----------------------------------------------------------
class ProgressUpdateSerializer(serializers.ModelSerializer):
    """Намоиши пурраи эълон бо амалҳои дастрас."""

    reported_by_name = UserNameField(source="reported_by")
    wbs_node_code = serializers.CharField(source="wbs_node.code", read_only=True)
    allowed_transitions = serializers.SerializerMethodField()
    evidence_count = serializers.SerializerMethodField()

    class Meta:
        model = ProgressUpdate
        fields = [
            "id",
            "project",
            "wbs_node",
            "wbs_node_code",
            "task_id",
            "location",
            "method",
            "percent",
            "previous_percent",
            "delta_percent",
            "note",
            "status",
            "reported_by",
            "reported_by_name",
            "reported_at",
            "approved_at",
            "reversal_of",
            "evidence_count",
            "allowed_transitions",
            "archived_at",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields

    def get_allowed_transitions(self, obj: ProgressUpdate) -> list[dict[str, Any]]:
        return services.allowed_transitions_detail(obj.status)

    def get_evidence_count(self, obj: ProgressUpdate) -> int:
        # ``prefetch_related``-и viewset шуморандаро бе пурсиши иловагӣ медиҳад.
        return len(obj.evidence.all())


class ProgressUpdateCreateSerializer(serializers.Serializer):
    """Вуруди сохтани эълон."""

    wbs_node = ProjectScopedPrimaryKeyRelatedField(WorkBreakdownNode, project_field="project_id")
    location = ProjectScopedPrimaryKeyRelatedField(
        ConstructionLocation, project_field="project_id", required=False, allow_null=True
    )
    task_id = serializers.UUIDField(required=False, allow_null=True)
    method = serializers.ChoiceField(choices=ProgressMethod.choices, default=ProgressMethod.PERCENT)
    percent = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        min_value=Decimal("0"),
        max_value=Decimal("100"),
        required=False,
        default=Decimal("0.00"),
    )
    note = serializers.CharField(required=False, allow_blank=True, default="", max_length=4000)
    reported_at = serializers.DateTimeField(required=False, allow_null=True)


class ProgressUpdateEditSerializer(ExpectedVersionSerializer):
    """Таҳрири эълони ҳанӯз тасдиқнашуда."""

    percent = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        min_value=Decimal("0"),
        max_value=Decimal("100"),
        required=False,
    )
    note = serializers.CharField(required=False, allow_blank=True, max_length=4000)


# --- Ченкунӣ -----------------------------------------------------------------
class ProgressMeasurementSerializer(serializers.ModelSerializer):
    """Намоиши сатри леджер."""

    measured_by_name = UserNameField(source="measured_by")
    wbs_node_code = serializers.CharField(source="wbs_node.code", read_only=True)
    allowed_transitions = serializers.SerializerMethodField()
    is_reversal = serializers.SerializerMethodField()

    class Meta:
        model = ProgressMeasurement
        fields = [
            "id",
            "project",
            "wbs_node",
            "wbs_node_code",
            "task_id",
            "location",
            "progress_update",
            "unit",
            "planned_quantity",
            "completed_quantity",
            "previous_quantity",
            "increment",
            "cumulative",
            "note",
            "status",
            "measured_by",
            "measured_by_name",
            "measured_at",
            "approved_at",
            "reversal_of",
            "is_reversal",
            "idempotency_key",
            "allowed_transitions",
            "archived_at",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields

    def get_allowed_transitions(self, obj: ProgressMeasurement) -> list[dict[str, Any]]:
        return services.allowed_transitions_detail(obj.status)

    def get_is_reversal(self, obj: ProgressMeasurement) -> bool:
        # ``reversal_of_id`` хонда мешавад, на ``reversal_of``: сатри аслӣ ин
        # ҷо лозим нест ва хондани он барои ҲАР сатри рӯйхат як пурсиши иловагӣ
        # медод.
        return obj.reversal_of_id is not None


class ProgressMeasurementCreateSerializer(serializers.Serializer):
    """Вуруди сабти ченкунӣ.

    ``completed_quantity`` танҳо МУСБАТ қабул мешавад — ислоҳ роҳи худро дорад
    (``reverse``), на рақами манфӣ дар вуруди муқаррарӣ.
    """

    wbs_node = ProjectScopedPrimaryKeyRelatedField(WorkBreakdownNode, project_field="project_id")
    location = ProjectScopedPrimaryKeyRelatedField(
        ConstructionLocation, project_field="project_id", required=False, allow_null=True
    )
    task_id = serializers.UUIDField(required=False, allow_null=True)
    unit = serializers.ChoiceField(choices=MeasurementUnit.choices)
    planned_quantity = serializers.DecimalField(max_digits=16, decimal_places=4)
    completed_quantity = serializers.DecimalField(max_digits=16, decimal_places=4)
    note = serializers.CharField(required=False, allow_blank=True, default="", max_length=4000)
    measured_at = serializers.DateTimeField(required=False, allow_null=True)
    idempotency_key = serializers.CharField(
        required=False, allow_blank=True, default="", max_length=128
    )
    #: Иҷозати ошкорои аз нақша гузаштан — иҷозати ``construction.approve``
    #: мехоҳад (санҷиш дар service).
    allow_over_plan = serializers.BooleanField(required=False, default=False)


# --- Гузариш ва бозгардонӣ ---------------------------------------------------
#
# ``to_status`` дар ҳеҷ як аз ин serializer-ҳо НЕСТ ва ин қасдан аст: ҳар
# гузариш endpoint-и худро дорад (``submit``/``approve``/``reject``/``reverse``)
# ва иҷозати худро. Serializer-и умумии «ҳадафро худат нависӣ» боре вуҷуд дошт
# ва view ҳамон майдонро мепартофт — натиҷа payload-и ҳуҷҷатнокшуда 400 мегирифт.
class ProgressApproveSerializer(ExpectedVersionSerializer):
    """Тасдиқ — ҳадаф ҳамеша ``approved``, бинобар ин танҳо эзоҳ мемонад."""

    reason = serializers.CharField(required=False, allow_blank=True, default="", max_length=1000)


class ProgressRejectSerializer(ExpectedVersionSerializer):
    """Рад — ҳадаф ҳамеша ``rejected``.

    ҲАТМӢ будани сабаб ин ҷо санҷида НАМЕШАВАД: он аз ҷуфти (from → to) вобаста
    аст, яъне қоидаи домен аст ва дар ``services_progress._REASON_REQUIRED``
    мемонад — вагарна ду нусхаи ҳамон қоида пайдо мешуд.
    """

    reason = serializers.CharField(required=False, allow_blank=True, default="", max_length=1000)


class ProgressReverseSerializer(ExpectedVersionSerializer):
    """Бозгардонӣ — сабаб ҲАТМӢ."""

    reason = serializers.CharField(max_length=1000)

    def validate_reason(self, value: str) -> str:
        if not value.strip():
            raise serializers.ValidationError("Сабаб холӣ буда наметавонад.")
        return value


# --- Далел -------------------------------------------------------------------
class ProgressEvidenceSerializer(serializers.ModelSerializer):
    """Далел БЕ роҳи хоми storage — танҳо метамаълумоти бехатар."""

    file_name = serializers.CharField(source="file.original_filename", read_only=True)
    file_status = serializers.CharField(source="file.status", read_only=True)
    file_size = serializers.IntegerField(source="file.size", read_only=True)
    content_type = serializers.CharField(source="file.content_type", read_only=True)
    is_private = serializers.BooleanField(source="file.is_private", read_only=True)

    class Meta:
        model = ProgressEvidence
        fields = [
            "id",
            "project",
            "progress_update",
            "measurement",
            "file",
            "file_name",
            "file_status",
            "file_size",
            "content_type",
            "is_private",
            "kind",
            "caption",
            "captured_at",
            "location",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class ProgressEvidenceUploadSerializer(serializers.Serializer):
    """Дархости боркунии далел (маҳз ЯК пайванд)."""

    progress_update = ProjectScopedPrimaryKeyRelatedField(
        ProgressUpdate, project_field="project_id", required=False, allow_null=True
    )
    measurement = ProjectScopedPrimaryKeyRelatedField(
        ProgressMeasurement, project_field="project_id", required=False, allow_null=True
    )
    location = ProjectScopedPrimaryKeyRelatedField(
        ConstructionLocation, project_field="project_id", required=False, allow_null=True
    )
    kind = serializers.ChoiceField(
        choices=ProgressEvidence.Kind.choices, default=ProgressEvidence.Kind.PHOTO
    )
    filename = serializers.CharField(max_length=255)
    content_type = serializers.CharField(max_length=128)
    size = serializers.IntegerField(min_value=1)
    caption = serializers.CharField(required=False, allow_blank=True, default="", max_length=255)
    captured_at = serializers.DateTimeField(required=False, allow_null=True)


class ProgressEvidenceCompleteSerializer(ExpectedVersionSerializer):
    """Анҷоми боркунӣ — checksum ихтиёрӣ, вале формати он санҷида мешавад."""

    checksum = serializers.CharField(required=False, allow_blank=True, default="", max_length=128)


class ProgressEvidenceUploadResponseSerializer(serializers.Serializer):
    """Ҷавоби боркунӣ: сатри далел + маълумоти presigned PUT."""

    evidence = ProgressEvidenceSerializer()
    upload = serializers.DictField()


class ProgressDownloadResponseSerializer(serializers.Serializer):
    """URL-и кӯтоҳумри боркашӣ."""

    url = serializers.CharField()
    expires_in = serializers.IntegerField()


# --- Ҳисоботи ҷамъбаст -------------------------------------------------------
class ProgressNodeReportSerializer(serializers.Serializer):
    """Як гиреҳи дарахт дар ҳисоботи пешрафт."""

    id = serializers.CharField()
    parent_id = serializers.CharField(allow_null=True)
    code = serializers.CharField()
    name = serializers.CharField()
    node_type = serializers.CharField()
    depth = serializers.IntegerField()
    weight = serializers.DecimalField(max_digits=10, decimal_places=4)
    percent = serializers.DecimalField(max_digits=5, decimal_places=2)
    own_percent = serializers.DecimalField(max_digits=5, decimal_places=2)
    planned_quantity = serializers.DecimalField(max_digits=16, decimal_places=4)
    completed_quantity = serializers.DecimalField(max_digits=16, decimal_places=4)
    unit = serializers.CharField(allow_blank=True)
    is_leaf = serializers.BooleanField()
    has_own_progress = serializers.BooleanField()
    last_progress_at = serializers.DateTimeField(allow_null=True)


class ProgressBuildingReportSerializer(serializers.Serializer):
    """Ҷамъбаст аз рӯи бино."""

    building_id = serializers.CharField()
    percent = serializers.DecimalField(max_digits=5, decimal_places=2)
    node_count = serializers.IntegerField()


class ProjectProgressReportSerializer(serializers.Serializer):
    """Ҷавоби ``GET /construction/projects/{id}/progress/``."""

    project_id = serializers.CharField()
    as_of = serializers.DateField()
    method = serializers.CharField()
    percent = serializers.DecimalField(max_digits=5, decimal_places=2)
    planned_progress = serializers.DecimalField(max_digits=5, decimal_places=2, allow_null=True)
    actual_progress = serializers.DecimalField(max_digits=5, decimal_places=2)
    variance = serializers.DecimalField(max_digits=6, decimal_places=2, allow_null=True)
    schedule_delay_days = serializers.IntegerField()
    forecast_completion = serializers.DateField(allow_null=True)
    at_risk = serializers.BooleanField()
    is_stale = serializers.BooleanField()
    last_progress_at = serializers.DateTimeField(allow_null=True)
    planned_start = serializers.DateField(allow_null=True)
    planned_end = serializers.DateField(allow_null=True)
    nodes = ProgressNodeReportSerializer(many=True)
    buildings = ProgressBuildingReportSerializer(many=True)


class ProgressSnapshotSerializer(serializers.ModelSerializer):
    """Сурати таърихии ҷамъбаст."""

    class Meta:
        model = ProgressSnapshot
        fields = [
            "id",
            "project",
            "wbs_node",
            "snapshot_date",
            "method",
            "planned_progress",
            "actual_progress",
            "variance",
            "schedule_delay_days",
            "forecast_completion",
            "at_risk",
            "is_stale",
            "last_progress_at",
            "created_at",
            "row_version",
        ]
        read_only_fields = fields


class ProgressApprovalSerializer(serializers.ModelSerializer):
    """Санади тасдиқ/рад (append-only)."""

    decided_by_name = UserNameField(source="decided_by")

    class Meta:
        model = ProgressApproval
        fields = [
            "id",
            "project",
            "progress_update",
            "measurement",
            "decision",
            "note",
            "approved_percent",
            "approved_quantity",
            "decided_by",
            "decided_by_name",
            "decided_at",
        ]
        read_only_fields = fields
