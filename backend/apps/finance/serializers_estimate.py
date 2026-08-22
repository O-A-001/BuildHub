"""Serializer-ҳои смета/BOQ (Phase 7.3).

Ҳамон қоидаҳои ``serializers_budget``: шакл ин ҷо, қоидаи домен дар service,
ҷамъ ТАНҲО сервер. ``amount``-и сатр ва ``total``-и сарлавҳа воридот НЕСТАНД
— қимати мухолифи клиент 422 ``budget_total_invalid`` мегирад (коди ягонаи
«ҷамъи клиент рад шуд» дар модули молия).
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from rest_framework import serializers

from apps.common.serializers import (
    ProjectScopedPrimaryKeyRelatedField,
    TenantPrimaryKeyRelatedField,
)
from apps.construction.models import WorkBreakdownNode
from apps.projects.models import Project
from apps.properties.models import Building

from .models_estimate import Estimate, EstimateItem, EstimateSection
from .models_foundation import CostCode

_AUDIT_FIELDS = ["created_by", "updated_by", "created_at", "updated_at", "row_version"]

_QUANTITY_KWARGS: dict[str, Any] = {
    "max_digits": 16,
    "decimal_places": 3,
    "min_value": Decimal("0.001"),
}
_RATE_KWARGS: dict[str, Any] = {
    "max_digits": 16,
    "decimal_places": 4,
    "min_value": Decimal("0"),
}
_WASTE_KWARGS: dict[str, Any] = {
    "max_digits": 5,
    "decimal_places": 2,
    "min_value": Decimal("0"),
    "max_value": Decimal("100"),
}


class EstimateSectionSerializer(serializers.ModelSerializer):
    """Бахш — ягона serializer-и модел бо навишти мустақим дар ин файл.

    ``estimate`` ҳатман ``TenantPrimaryKeyRelatedField`` аст: ``ModelSerializer``
    пешфарз queryset-и ПУРРАи модел месозад ва ID-и сметаи ширкати бегона
    валид мешуд.
    """

    estimate = ProjectScopedPrimaryKeyRelatedField(Estimate, project_field="project_id")

    class Meta:
        model = EstimateSection
        fields = ["id", "estimate", "code", "name", "sort_order", *_AUDIT_FIELDS]
        read_only_fields = ["id", *_AUDIT_FIELDS]


class EstimateItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = EstimateItem
        fields = [
            "id",
            "estimate",
            "section",
            "cost_code",
            "description",
            "quantity",
            "uom",
            "unit_rate",
            "waste_percentage",
            "amount",
            "building",
            "wbs_node",
            "sort_order",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class EstimateItemWriteSerializer(serializers.Serializer):
    """Воридоти сатри смета. ``amount`` танҳо барои САНҶИШ қабул мешавад."""

    estimate = ProjectScopedPrimaryKeyRelatedField(Estimate, project_field="project_id")
    section = ProjectScopedPrimaryKeyRelatedField(
        EstimateSection, project_field="estimate__project_id", required=False, allow_null=True
    )
    cost_code = TenantPrimaryKeyRelatedField(CostCode)
    description = serializers.CharField(
        max_length=500, required=False, allow_blank=True, default=""
    )
    quantity = serializers.DecimalField(**_QUANTITY_KWARGS)
    uom = serializers.CharField(max_length=32, required=False, allow_blank=True, default="")
    unit_rate = serializers.DecimalField(**_RATE_KWARGS)
    waste_percentage = serializers.DecimalField(
        required=False, default=Decimal("0.00"), **_WASTE_KWARGS
    )
    amount = serializers.DecimalField(
        max_digits=16, decimal_places=2, min_value=Decimal("0"), required=False, allow_null=True
    )
    building = ProjectScopedPrimaryKeyRelatedField(
        Building, project_field="project_id", required=False, allow_null=True
    )
    wbs_node = ProjectScopedPrimaryKeyRelatedField(
        WorkBreakdownNode, project_field="project_id", required=False, allow_null=True
    )
    sort_order = serializers.IntegerField(required=False, min_value=0, default=0)


class EstimateItemUpdateSerializer(serializers.Serializer):
    """Навсозии қисмӣ — ``estimate`` иваз намешавад."""

    section = ProjectScopedPrimaryKeyRelatedField(
        EstimateSection, project_field="estimate__project_id", required=False, allow_null=True
    )
    cost_code = TenantPrimaryKeyRelatedField(CostCode, required=False)
    description = serializers.CharField(max_length=500, required=False, allow_blank=True)
    quantity = serializers.DecimalField(required=False, **_QUANTITY_KWARGS)
    uom = serializers.CharField(max_length=32, required=False, allow_blank=True)
    unit_rate = serializers.DecimalField(required=False, **_RATE_KWARGS)
    waste_percentage = serializers.DecimalField(required=False, **_WASTE_KWARGS)
    amount = serializers.DecimalField(
        max_digits=16, decimal_places=2, min_value=Decimal("0"), required=False, allow_null=True
    )
    building = ProjectScopedPrimaryKeyRelatedField(
        Building, project_field="project_id", required=False, allow_null=True
    )
    wbs_node = ProjectScopedPrimaryKeyRelatedField(
        WorkBreakdownNode, project_field="project_id", required=False, allow_null=True
    )
    sort_order = serializers.IntegerField(required=False, min_value=0)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if not attrs:
            raise serializers.ValidationError("Ҳеҷ майдоне барои навсозӣ дода нашуд.")
        return attrs


class EstimateItemNestedSerializer(serializers.Serializer):
    """Сатр дар дохили ``POST estimates/`` — бе майдони ``estimate``."""

    cost_code = TenantPrimaryKeyRelatedField(CostCode)
    description = serializers.CharField(
        max_length=500, required=False, allow_blank=True, default=""
    )
    quantity = serializers.DecimalField(**_QUANTITY_KWARGS)
    uom = serializers.CharField(max_length=32, required=False, allow_blank=True, default="")
    unit_rate = serializers.DecimalField(**_RATE_KWARGS)
    waste_percentage = serializers.DecimalField(
        required=False, default=Decimal("0.00"), **_WASTE_KWARGS
    )
    amount = serializers.DecimalField(
        max_digits=16, decimal_places=2, min_value=Decimal("0"), required=False, allow_null=True
    )
    building = ProjectScopedPrimaryKeyRelatedField(
        Building, project_field="project_id", required=False, allow_null=True
    )
    wbs_node = ProjectScopedPrimaryKeyRelatedField(
        WorkBreakdownNode, project_field="project_id", required=False, allow_null=True
    )
    sort_order = serializers.IntegerField(required=False, min_value=0, default=0)


class EstimateSerializer(serializers.ModelSerializer):
    items = EstimateItemSerializer(many=True, read_only=True)
    sections = EstimateSectionSerializer(many=True, read_only=True)

    class Meta:
        model = Estimate
        fields = [
            "id",
            "project",
            "number",
            "name",
            "kind",
            "currency",
            "status",
            "version",
            "total",
            "prepared_by",
            "reviewed_by",
            "approved_by",
            "approved_at",
            "superseded_by",
            "notes",
            "sections",
            "items",
            "archived_at",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class EstimateCreateSerializer(serializers.Serializer):
    project = ProjectScopedPrimaryKeyRelatedField(Project, project_field="id")
    name = serializers.CharField(max_length=255)
    kind = serializers.ChoiceField(
        choices=Estimate.Kind.choices, required=False, default=Estimate.Kind.ESTIMATE
    )
    currency = serializers.RegexField(
        regex=r"^[A-Z]{3}$",
        required=False,
        allow_blank=True,
        default="",
        error_messages={"invalid": "Асъор бояд коди се-ҳарфаи ISO 4217 бошад (масалан TJS)."},
    )
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    items = EstimateItemNestedSerializer(many=True, required=False, default=list)


class EstimateUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=255, required=False)
    currency = serializers.RegexField(regex=r"^[A-Z]{3}$", required=False)
    notes = serializers.CharField(required=False, allow_blank=True)
    reviewed_by = serializers.UUIDField(required=False, allow_null=True)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if not attrs:
            raise serializers.ValidationError("Ҳеҷ майдоне барои навсозӣ дода нашуд.")
        return attrs


class EstimateTransitionSerializer(serializers.Serializer):
    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(required=False, allow_blank=True, default="")


class EstimateRejectSerializer(serializers.Serializer):
    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(allow_blank=False)


class EstimateCompareSerializer(serializers.Serializer):
    """``?other=<uuid>`` барои муқоисаи ду версия."""

    other = serializers.UUIDField()


class EstimateBudgetDraftSerializer(serializers.Serializer):
    """Аз смета буҷети draft — ном ихтиёрӣ."""

    expected_version = serializers.IntegerField(min_value=0)
    name = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
