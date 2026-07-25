from __future__ import annotations

from rest_framework import serializers

from apps.common.serializers import TenantPrimaryKeyRelatedField
from apps.projects.models import Project

from . import services
from .models import Block, Building, Entrance, Floor, UnitType


def _company(context):
    request = context.get("request")
    return getattr(request, "company", None) if request else None


# --- Building ---------------------------------------------------------------
class BuildingListSerializer(serializers.ModelSerializer):
    class Meta:
        model = Building
        fields = [
            "id",
            "project",
            "name",
            "code",
            "building_number",
            "status",
            "construction_type",
            "floors_above_ground",
            "is_active",
            "archived_at",
            "sort_order",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class BuildingSerializer(serializers.ModelSerializer):
    class Meta:
        model = Building
        fields = [
            "id",
            "project",
            "name",
            "code",
            "building_number",
            "description",
            "status",
            "construction_type",
            "floors_above_ground",
            "floors_below_ground",
            "planned_completion_date",
            "actual_completion_date",
            "total_area",
            "saleable_area",
            "address",
            "latitude",
            "longitude",
            "cover_image",
            "sort_order",
            "is_active",
            "archived_at",
            "created_by",
            "updated_by",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = [
            "id",
            "status",
            "archived_at",
            "created_by",
            "updated_by",
            "created_at",
            "updated_at",
            "row_version",
        ]


class BuildingWriteSerializer(serializers.ModelSerializer):
    project = TenantPrimaryKeyRelatedField(model=Project)

    class Meta:
        model = Building
        fields = [
            "project",
            "name",
            "code",
            "building_number",
            "description",
            "construction_type",
            "floors_above_ground",
            "floors_below_ground",
            "planned_completion_date",
            "actual_completion_date",
            "total_area",
            "saleable_area",
            "address",
            "latitude",
            "longitude",
            "sort_order",
            "is_active",
        ]

    def validate(self, attrs):
        company = _company(self.context)
        project = attrs.get("project") or getattr(self.instance, "project", None)
        if company and project:
            services.validate_building_parent(company, project=project)
        code = attrs.get("code") or getattr(self.instance, "code", None)
        if project and code:
            qs = Building.objects.for_company(company).filter(project=project, code=code)
            if self.instance is not None:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError({"code": "Бино бо ин код аллакай вуҷуд дорад."})
        return attrs


# --- Block ------------------------------------------------------------------
class BlockSerializer(serializers.ModelSerializer):
    class Meta:
        model = Block
        fields = [
            "id",
            "building",
            "name",
            "code",
            "description",
            "sort_order",
            "is_active",
            "archived_at",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = ["id", "archived_at", "created_at", "updated_at", "row_version"]


class BlockWriteSerializer(serializers.ModelSerializer):
    building = TenantPrimaryKeyRelatedField(model=Building)

    class Meta:
        model = Block
        fields = ["building", "name", "code", "description", "sort_order", "is_active"]

    def validate(self, attrs):
        company = _company(self.context)
        building = attrs.get("building") or getattr(self.instance, "building", None)
        if company and building:
            services.validate_block_parent(company, building=building)
        return attrs


# --- Entrance ---------------------------------------------------------------
class EntranceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Entrance
        fields = [
            "id",
            "building",
            "block",
            "name",
            "code",
            "description",
            "min_floor",
            "max_floor",
            "sort_order",
            "is_active",
            "archived_at",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = ["id", "archived_at", "created_at", "updated_at", "row_version"]


class EntranceWriteSerializer(serializers.ModelSerializer):
    building = TenantPrimaryKeyRelatedField(model=Building)
    block = TenantPrimaryKeyRelatedField(model=Block, required=False, allow_null=True)

    class Meta:
        model = Entrance
        fields = [
            "building",
            "block",
            "name",
            "code",
            "description",
            "min_floor",
            "max_floor",
            "sort_order",
            "is_active",
        ]

    def validate(self, attrs):
        company = _company(self.context)
        building = attrs.get("building") or getattr(self.instance, "building", None)
        block = attrs.get("block", getattr(self.instance, "block", None))
        if company and building:
            services.validate_entrance_parents(company, building=building, block=block)
        return attrs


# --- Floor ------------------------------------------------------------------
class FloorSerializer(serializers.ModelSerializer):
    class Meta:
        model = Floor
        fields = [
            "id",
            "building",
            "block",
            "entrance",
            "number",
            "label",
            "floor_type",
            "sort_order",
            "is_active",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = ["id", "created_at", "updated_at", "row_version"]


class FloorWriteSerializer(serializers.ModelSerializer):
    building = TenantPrimaryKeyRelatedField(model=Building)
    block = TenantPrimaryKeyRelatedField(model=Block, required=False, allow_null=True)
    entrance = TenantPrimaryKeyRelatedField(model=Entrance, required=False, allow_null=True)

    class Meta:
        model = Floor
        fields = [
            "building",
            "block",
            "entrance",
            "number",
            "label",
            "floor_type",
            "sort_order",
            "is_active",
        ]
        # Disable DRF's auto UniqueTogetherValidator (400) — the service layer
        # owns floor uniqueness and returns a domain 409 that also covers the
        # null-entrance case.
        validators: list = []

    def validate(self, attrs):
        company = _company(self.context)
        building = attrs.get("building") or getattr(self.instance, "building", None)
        block = attrs.get("block", getattr(self.instance, "block", None))
        entrance = attrs.get("entrance", getattr(self.instance, "entrance", None))
        number = attrs.get("number", getattr(self.instance, "number", None))
        if company and building:
            services.validate_floor_parents(
                company, building=building, block=block, entrance=entrance
            )
            services.assert_floor_number_unique(
                company,
                building=building,
                entrance=entrance,
                number=number,
                exclude_pk=self.instance.pk if self.instance else None,
            )
        return attrs


# --- UnitType ---------------------------------------------------------------
class UnitTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = UnitType
        fields = [
            "id",
            "company",
            "code",
            "name",
            "category",
            "description",
            "icon",
            "is_active",
            "sort_order",
            "created_at",
        ]
        read_only_fields = ["id", "company", "created_at"]


class UnitTypeWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = UnitType
        fields = ["code", "name", "category", "description", "icon", "is_active", "sort_order"]
