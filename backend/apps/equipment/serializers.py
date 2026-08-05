"""Serializer-ҳои модули таҷҳизот (Phase 6.8).

Ҳамон тақсими масъулияти `warehouse.serializers_*`: serializer ШАКЛ ва
истинодҳои tenant-ро месанҷад; қоидаҳои вобаста ба ҳолати база (таъини
фаъол, монотонии ҳисобкунак, матритсаи гузариш) дар `services_equipment`
зери қулф мераванд ва ҳимояи ниҳоӣ constraint-ҳои база мебошанд.

`status` ва `meter_value`-и Equipment ҚАСДАН read-only ҳастанд: гузаришҳо
танҳо аз action-ҳо (assign/return/start-maintenance) ва ҳисобкунак танҳо аз
`log_usage` мегузаранд — вагарна ду роҳи ҳақиқат пайдо мешуд.
"""

from __future__ import annotations

from typing import Any

from rest_framework import serializers

from apps.accounts.models import User
from apps.common import exceptions as err
from apps.construction.models_task import ConstructionTask
from apps.files.models import FileObject
from apps.projects.models import Project

from .models_equipment import (
    Equipment,
    EquipmentAssignment,
    EquipmentCategory,
    EquipmentDocument,
    EquipmentDowntime,
    EquipmentMaintenancePlan,
    EquipmentMaintenanceRecord,
    EquipmentUsageLog,
    MaintenanceKind,
)


# --- ёридиҳандаҳои муштарак (ҳамон услуби serializers_catalog-и warehouse) ---
def _company_of(serializer: serializers.Serializer) -> Any:
    return serializer.context.get("company")


def _field_value(serializer: serializers.Serializer, attrs: dict, key: str) -> Any:
    """Қимати майдон аз payload, вагарна аз instance (барои PATCH-и қисмӣ)."""
    if attrs.get(key) is not None:
        return attrs[key]
    return getattr(serializer.instance, key, None)


def _check_tenant(serializer: serializers.Serializer, field: str, obj: Any) -> None:
    """Истиноди ширкати дигар ҳамон хатои «ёфт нашуд»-ро мегирад."""
    company = _company_of(serializer)
    if obj is None or company is None:
        return
    if obj.company_id != company.id:
        raise serializers.ValidationError({field: "Ёфт нашуд."})


def _check_unique(
    serializer: serializers.Serializer, *, model: type, field: str, value: Any, message: str
) -> None:
    """Дубликат дар доираи ширкат -> 409 бо коди устувор."""
    company = _company_of(serializer)
    if value in (None, "") or company is None:
        return
    queryset = model.objects.for_company(company).filter(**{field: value})  # type: ignore[attr-defined]
    if serializer.instance is not None:
        queryset = queryset.exclude(pk=serializer.instance.pk)
    if queryset.exists():
        raise err.Conflict(message, details={"field": field, "value": str(value)})


# =============================================================================
# Категория ва таҷҳизот
# =============================================================================
class EquipmentCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = EquipmentCategory
        fields = ["id", "name", "code", "archived_at", "created_at", "updated_at", "row_version"]
        read_only_fields = ["id", "archived_at", "created_at", "updated_at", "row_version"]

    def validate(self, attrs: dict) -> dict:
        code = _field_value(self, attrs, "code")
        _check_unique(
            self,
            model=EquipmentCategory,
            field="code",
            value=code,
            message="Категорияи таҷҳизот бо ин код аллакай мавҷуд аст.",
        )
        return attrs


class EquipmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Equipment
        fields = [
            "id",
            "code",
            "name",
            "category",
            "manufacturer",
            "model_name",
            "serial_number",
            "year",
            "ownership",
            "status",
            "warehouse",
            "current_project",
            "meter_type",
            "meter_value",
            "maintenance_interval_value",
            "maintenance_interval_days",
            "last_maintenance_at",
            "notes",
            "archived_at",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = [
            "id",
            "status",
            "current_project",
            "meter_value",
            "last_maintenance_at",
            "archived_at",
            "created_at",
            "updated_at",
            "row_version",
        ]

    def validate(self, attrs: dict) -> dict:
        _check_tenant(self, "category", attrs.get("category"))
        _check_tenant(self, "warehouse", attrs.get("warehouse"))
        code = _field_value(self, attrs, "code")
        _check_unique(
            self,
            model=Equipment,
            field="code",
            value=code,
            message="Таҷҳизот бо ин код аллакай мавҷуд аст.",
        )
        return attrs


# =============================================================================
# Таъин
# =============================================================================
class EquipmentAssignmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = EquipmentAssignment
        fields = [
            "id",
            "equipment",
            "project",
            "task",
            "responsible",
            "started_at",
            "expected_return_at",
            "returned_at",
            "condition_out",
            "condition_in",
            "status",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class ActionSerializer(serializers.Serializer):
    """Payload-и амалҳои versioned — танҳо version-и ҳатмӣ."""

    expected_version = serializers.IntegerField(min_value=0)


class EquipmentAssignSerializer(ActionSerializer):
    project = serializers.PrimaryKeyRelatedField(queryset=Project.objects.all())
    task = serializers.PrimaryKeyRelatedField(
        queryset=ConstructionTask.objects.all(), required=False, allow_null=True
    )
    responsible = serializers.PrimaryKeyRelatedField(queryset=User.objects.all())
    started_at = serializers.DateTimeField(required=False, allow_null=True)
    expected_return_at = serializers.DateTimeField(required=False, allow_null=True)
    condition_out = serializers.CharField(required=False, allow_blank=True, default="")

    def validate(self, attrs: dict) -> dict:
        _check_tenant(self, "project", attrs.get("project"))
        _check_tenant(self, "task", attrs.get("task"))
        return attrs


class EquipmentReturnSerializer(ActionSerializer):
    condition_in = serializers.CharField(required=False, allow_blank=True, default="")
    returned_at = serializers.DateTimeField(required=False, allow_null=True)


class EquipmentStartMaintenanceSerializer(ActionSerializer):
    kind = serializers.ChoiceField(choices=MaintenanceKind.choices)
    plan = serializers.PrimaryKeyRelatedField(
        queryset=EquipmentMaintenancePlan.objects.all(), required=False, allow_null=True
    )
    notes = serializers.CharField(required=False, allow_blank=True, default="")

    def validate(self, attrs: dict) -> dict:
        _check_tenant(self, "plan", attrs.get("plan"))
        return attrs


# =============================================================================
# Истифода
# =============================================================================
class EquipmentUsageLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = EquipmentUsageLog
        fields = [
            "id",
            "equipment",
            "date",
            "hours",
            "meter_reading",
            "operator_label",
            "project",
            "task",
            "notes",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = ["id", "created_at", "updated_at", "row_version"]

    def validate(self, attrs: dict) -> dict:
        for field in ("equipment", "project", "task"):
            _check_tenant(self, field, attrs.get(field))
        if attrs.get("hours") is None and attrs.get("meter_reading") is None:
            raise serializers.ValidationError("Ақаллан яке аз hours ё meter_reading ҳатмист.")
        return attrs


# =============================================================================
# Хизматрасонӣ
# =============================================================================
class EquipmentMaintenancePlanSerializer(serializers.ModelSerializer):
    class Meta:
        model = EquipmentMaintenancePlan
        fields = [
            "id",
            "equipment",
            "kind",
            "interval_days",
            "interval_meter",
            "next_due_at",
            "next_due_meter",
            "is_active",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = ["id", "created_at", "updated_at", "row_version"]

    def validate(self, attrs: dict) -> dict:
        _check_tenant(self, "equipment", attrs.get("equipment"))
        interval_days = _field_value(self, attrs, "interval_days")
        interval_meter = _field_value(self, attrs, "interval_meter")
        if interval_days is None and interval_meter is None:
            raise serializers.ValidationError(
                "Ақаллан яке аз interval_days ё interval_meter ҳатмист."
            )
        return attrs


class EquipmentMaintenanceRecordSerializer(serializers.ModelSerializer):
    class Meta:
        model = EquipmentMaintenanceRecord
        fields = [
            "id",
            "equipment",
            "plan",
            "kind",
            "status",
            "scheduled_at",
            "started_at",
            "completed_at",
            "cost",
            "notes",
            "performed_by",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = [
            "id",
            "status",
            "started_at",
            "completed_at",
            "created_at",
            "updated_at",
            "row_version",
        ]

    def validate(self, attrs: dict) -> dict:
        _check_tenant(self, "equipment", attrs.get("equipment"))
        plan = attrs.get("plan")
        _check_tenant(self, "plan", plan)
        equipment = _field_value(self, attrs, "equipment")
        if plan is not None and equipment is not None and plan.equipment_id != equipment.pk:
            raise serializers.ValidationError({"plan": "Нақша ба ин таҷҳизот тааллуқ надорад."})
        return attrs


class MaintenanceScheduleSerializer(ActionSerializer):
    scheduled_at = serializers.DateTimeField()


class MaintenanceCompleteSerializer(ActionSerializer):
    cost = serializers.DecimalField(
        max_digits=14, decimal_places=2, required=False, allow_null=True
    )
    performed_by = serializers.CharField(required=False, allow_blank=True, default="")
    notes = serializers.CharField(required=False, allow_blank=True, default="")


# =============================================================================
# Корношоямӣ
# =============================================================================
class EquipmentDowntimeSerializer(serializers.ModelSerializer):
    class Meta:
        model = EquipmentDowntime
        fields = [
            "id",
            "equipment",
            "started_at",
            "ended_at",
            "reason",
            "severity",
            "maintenance",
            "status",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = ["id", "ended_at", "status", "created_at", "updated_at", "row_version"]

    def validate(self, attrs: dict) -> dict:
        _check_tenant(self, "equipment", attrs.get("equipment"))
        maintenance = attrs.get("maintenance")
        _check_tenant(self, "maintenance", maintenance)
        equipment = _field_value(self, attrs, "equipment")
        if (
            maintenance is not None
            and equipment is not None
            and maintenance.equipment_id != equipment.pk
        ):
            raise serializers.ValidationError(
                {"maintenance": "Сабти хизматрасонӣ ба ин таҷҳизот тааллуқ надорад."}
            )
        return attrs


class DowntimeResolveSerializer(ActionSerializer):
    ended_at = serializers.DateTimeField(required=False, allow_null=True)


# =============================================================================
# Ҳуҷҷатҳо
# =============================================================================
class EquipmentDocumentSerializer(serializers.ModelSerializer):
    class Meta:
        model = EquipmentDocument
        fields = [
            "id",
            "equipment",
            "kind",
            "file",
            "title",
            "expires_at",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = ["id", "created_at", "updated_at", "row_version"]

    def validate(self, attrs: dict) -> dict:
        _check_tenant(self, "equipment", attrs.get("equipment"))
        # Файли ширкати дигар ҳамон «ёфт нашуд» — мавҷудияташ ифшо намешавад.
        _check_tenant(self, "file", attrs.get("file"))
        file = attrs.get("file")
        if file is not None and file.status not in {
            FileObject.Status.READY,
            FileObject.Status.UPLOADED,
        }:
            raise serializers.ValidationError({"file": "Файл ҳанӯз омода нест."})
        return attrs
