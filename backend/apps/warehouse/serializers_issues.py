"""Serializer-ҳои додан/истеъмол/баргардонӣ/партов (Phase 6.7, Agent G).

Ҳамон тақсими масъулият: шакл + tenant дар serializer, инвариантҳои
миқдорӣ (issued/consumed/returned) дар `services_issues` зери қулф.
"""

from __future__ import annotations

from decimal import Decimal

from rest_framework import serializers

from apps.common.serializers import ProjectScopedPrimaryKeyRelatedField
from apps.construction.models import WorkBreakdownNode
from apps.construction.models_task import ConstructionTask
from apps.projects.models import Project

from .models_catalog import Material, UnitOfMeasure
from .models_issues import (
    MaterialConsumption,
    MaterialConsumptionLine,
    MaterialIssue,
    MaterialIssueLine,
    MaterialReturn,
    MaterialReturnLine,
    MaterialWaste,
)
from .models_stock import StockBatch, StockReservation, Warehouse
from .serializers_catalog import _check_tenant
from .serializers_receiving import _ReadSerializer
from .serializers_stock import MovementActionSerializer

__all__ = [
    "MaterialConsumptionCreateSerializer",
    "MaterialConsumptionSerializer",
    "MaterialIssueCreateSerializer",
    "MaterialIssueSerializer",
    "MaterialReturnCreateSerializer",
    "MaterialReturnSerializer",
    "MaterialWasteCreateSerializer",
    "MaterialWasteSerializer",
]


# =============================================================================
# Хониш
# =============================================================================
class MaterialIssueLineSerializer(_ReadSerializer):
    class Meta:
        model = MaterialIssueLine
        fields = [
            "id",
            "material",
            "quantity",
            "unit",
            "batch",
            "issued_quantity",
            "returned_quantity",
            "row_version",
        ]
        read_only_fields = fields


class MaterialIssueSerializer(_ReadSerializer):
    lines = MaterialIssueLineSerializer(many=True, read_only=True)

    class Meta:
        model = MaterialIssue
        fields = [
            "id",
            "number",
            "warehouse",
            "project",
            "task",
            "wbs_node",
            "requested_by",
            "status",
            "movement",
            "reservation",
            "lines",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class MaterialConsumptionLineSerializer(_ReadSerializer):
    class Meta:
        model = MaterialConsumptionLine
        fields = ["id", "issue_line", "quantity", "row_version"]
        read_only_fields = fields


class MaterialConsumptionSerializer(_ReadSerializer):
    lines = MaterialConsumptionLineSerializer(many=True, read_only=True)

    class Meta:
        model = MaterialConsumption
        fields = [
            "id",
            "issue",
            "project",
            "task",
            "consumed_at",
            "reported_by",
            "approved_by",
            "status",
            "movement",
            "lines",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class MaterialReturnLineSerializer(_ReadSerializer):
    class Meta:
        model = MaterialReturnLine
        fields = ["id", "issue_line", "quantity", "row_version"]
        read_only_fields = fields


class MaterialReturnSerializer(_ReadSerializer):
    lines = MaterialReturnLineSerializer(many=True, read_only=True)

    class Meta:
        model = MaterialReturn
        fields = [
            "id",
            "issue",
            "warehouse",
            "status",
            "condition",
            "movement",
            "lines",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class MaterialWasteSerializer(_ReadSerializer):
    class Meta:
        model = MaterialWaste
        fields = [
            "id",
            "warehouse",
            "project",
            "material",
            "quantity",
            "reason",
            "status",
            "movement",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


# =============================================================================
# Навиштан
# =============================================================================
class MaterialIssueLineWriteSerializer(serializers.Serializer):
    material = serializers.PrimaryKeyRelatedField(queryset=Material.objects.all())
    quantity = serializers.DecimalField(max_digits=16, decimal_places=3, min_value=Decimal("0.001"))
    unit = serializers.PrimaryKeyRelatedField(queryset=UnitOfMeasure.objects.all())
    batch = serializers.PrimaryKeyRelatedField(
        queryset=StockBatch.objects.all(), required=False, allow_null=True
    )

    def validate(self, attrs: dict) -> dict:
        for field in ("material", "unit", "batch"):
            _check_tenant(self, field, attrs.get(field))
        return attrs



# *** ЧАРО FK-ҲОИ ЗЕР ДОИРАИ ЛОИҲА МЕГИРАНД ***
#
# Viewset-ҳои волид (`views_issues.py`, `views_receiving.py`) доираи ХОНИШро
# доранд, вале сериализатори НАВИШТ `PrimaryKeyRelatedField`-и хом истифода
# мебурд ва танҳо `_check_tenant` мезад. Ҳамон намунаи «хониш баста, навиштан
# кушода», ки аудити мустақил онро дар анбор ва банд бо далели зинда исбот
# кард: корбар анбореро, ки НАМЕБИНАД (404), ҳамчун сарчашма нишон медод ва
# мол воқеан мекӯчид.
#
# `nullable=True` барои анбор ҲАТМӢ аст: анбори МАРКАЗӢ лоиҳа надорад ва бояд
# ба ҳама дастрас монад.
class MaterialIssueCreateSerializer(serializers.Serializer):
    warehouse = ProjectScopedPrimaryKeyRelatedField(
        Warehouse, project_field="project_id", nullable=True
    )
    project = ProjectScopedPrimaryKeyRelatedField(Project, project_field="id")
    task = serializers.PrimaryKeyRelatedField(
        queryset=ConstructionTask.objects.all(), required=False, allow_null=True
    )
    wbs_node = serializers.PrimaryKeyRelatedField(
        queryset=WorkBreakdownNode.objects.all(), required=False, allow_null=True
    )
    reservation = serializers.PrimaryKeyRelatedField(
        queryset=StockReservation.objects.all(), required=False, allow_null=True
    )
    lines = MaterialIssueLineWriteSerializer(many=True, allow_empty=False)

    def validate(self, attrs: dict) -> dict:
        for field in ("warehouse", "project", "task", "wbs_node", "reservation"):
            _check_tenant(self, field, attrs.get(field))
        return attrs


class MaterialConsumptionLineWriteSerializer(serializers.Serializer):
    issue_line = serializers.PrimaryKeyRelatedField(queryset=MaterialIssueLine.objects.all())
    quantity = serializers.DecimalField(max_digits=16, decimal_places=3, min_value=Decimal("0.001"))

    def validate(self, attrs: dict) -> dict:
        _check_tenant(self, "issue_line", attrs.get("issue_line"))
        return attrs


class MaterialConsumptionCreateSerializer(serializers.Serializer):
    issue = serializers.PrimaryKeyRelatedField(queryset=MaterialIssue.objects.all())
    task = serializers.PrimaryKeyRelatedField(
        queryset=ConstructionTask.objects.all(), required=False, allow_null=True
    )
    consumed_at = serializers.DateTimeField(required=False, allow_null=True)
    lines = MaterialConsumptionLineWriteSerializer(many=True, allow_empty=False)

    def validate(self, attrs: dict) -> dict:
        for field in ("issue", "task"):
            _check_tenant(self, field, attrs.get(field))
        return attrs


class MaterialReturnLineWriteSerializer(serializers.Serializer):
    issue_line = serializers.PrimaryKeyRelatedField(queryset=MaterialIssueLine.objects.all())
    quantity = serializers.DecimalField(max_digits=16, decimal_places=3, min_value=Decimal("0.001"))

    def validate(self, attrs: dict) -> dict:
        _check_tenant(self, "issue_line", attrs.get("issue_line"))
        return attrs


class MaterialReturnCreateSerializer(serializers.Serializer):
    issue = ProjectScopedPrimaryKeyRelatedField(MaterialIssue, project_field="project_id")
    warehouse = ProjectScopedPrimaryKeyRelatedField(
        Warehouse, project_field="project_id", nullable=True
    )
    condition = serializers.ChoiceField(
        choices=MaterialReturn.Condition.choices, default=MaterialReturn.Condition.OK
    )
    lines = MaterialReturnLineWriteSerializer(many=True, allow_empty=False)

    def validate(self, attrs: dict) -> dict:
        for field in ("issue", "warehouse"):
            _check_tenant(self, field, attrs.get(field))
        return attrs


class MaterialWasteCreateSerializer(serializers.Serializer):
    warehouse = ProjectScopedPrimaryKeyRelatedField(
        Warehouse, project_field="project_id", nullable=True
    )
    material = serializers.PrimaryKeyRelatedField(queryset=Material.objects.all())
    quantity = serializers.DecimalField(max_digits=16, decimal_places=3, min_value=Decimal("0.001"))
    reason = serializers.CharField()
    project = serializers.PrimaryKeyRelatedField(
        queryset=Project.objects.all(), required=False, allow_null=True
    )

    def validate(self, attrs: dict) -> dict:
        for field in ("warehouse", "material", "project"):
            _check_tenant(self, field, attrs.get(field))
        return attrs


#: Амалҳои бе payload-и иловагӣ (submit/approve/issue/close/receive/post).
IssueActionSerializer = MovementActionSerializer
