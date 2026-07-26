from __future__ import annotations

from typing import cast

from rest_framework import serializers

from .models import ConstructionStage, Project


class ProjectListSerializer(serializers.ModelSerializer):
    buildings_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Project
        fields = [
            "id",
            "name",
            "code",
            "status",
            "project_type",
            "city",
            "currency",
            "is_active",
            "archived_at",
            "buildings_count",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class ProjectSerializer(serializers.ModelSerializer):
    buildings_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Project
        fields = [
            "id",
            "name",
            "code",
            "slug",
            "description",
            "status",
            "project_type",
            "country",
            "region",
            "city",
            "district",
            "address",
            "latitude",
            "longitude",
            "planned_start_date",
            "actual_start_date",
            "planned_completion_date",
            "actual_completion_date",
            "total_land_area",
            "total_building_area",
            "currency",
            "default_price_per_m2",
            "cover_image",
            "is_active",
            "archived_at",
            "buildings_count",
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
            "buildings_count",
            "created_by",
            "updated_by",
            "created_at",
            "updated_at",
            "row_version",
        ]


class ProjectWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Project
        fields = [
            "name",
            "code",
            "slug",
            "description",
            "project_type",
            "country",
            "region",
            "city",
            "district",
            "address",
            "latitude",
            "longitude",
            "planned_start_date",
            "actual_start_date",
            "planned_completion_date",
            "actual_completion_date",
            "total_land_area",
            "total_building_area",
            "currency",
            "default_price_per_m2",
            "is_active",
        ]

    def validate(self, attrs):
        request = self.context.get("request")
        company = getattr(request, "company", None) if request else None
        instance = cast("Project | None", self.instance)
        code = attrs.get("code") or getattr(instance, "code", None)
        if company and code:
            qs = Project.objects.for_company(company).filter(code=code)
            if instance is not None:
                qs = qs.exclude(pk=instance.pk)
            if qs.exists():
                raise serializers.ValidationError({"code": "Лоиҳа бо ин код аллакай вуҷуд дорад."})
        return attrs


class ConstructionStageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ConstructionStage
        fields = [
            "id",
            "project",
            "name",
            "code",
            "description",
            "sequence",
            "planned_start_date",
            "planned_end_date",
            "actual_start_date",
            "actual_end_date",
            "progress_percent",
            "status",
            "responsible_user",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = ["id", "created_at", "updated_at", "row_version"]
