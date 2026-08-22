"""Serializer-ҳои буҷети лоиҳа (Phase 7.2).

Ҳамон қарордоди Phase 5/6/7.1: serializer танҳо ШАКЛро месанҷад; ҳар қоидае,
ки ба ҳолати база вобаста аст (версия, тасдиқ, cross-project), дар қабати
service бо транзаксия ва қулф иҷро мешавад.

*** ЧАРО ҶАМЪҲО ДАР ``read_only_fields`` НЕСТАНД, БАЛКИ РАД МЕШАВАНД ***

``read_only`` қимати клиентро ХОМӮШОНА мепартояд. Дар молия ин хатарнок аст:
корбар «ҷамъи худро» мефиристад, 200 мегирад ва боварӣ мекунад, ки он қабул
шуд. ``services_budget.reject_client_totals`` онро ошкоро бо 422
``budget_total_invalid`` рад мекунад.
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

from .models_budget import BudgetLine, BudgetLineSource, BudgetSnapshot, ProjectBudget
from .models_foundation import CostCategory, CostCode

_AUDIT_FIELDS = ["created_by", "updated_by", "created_at", "updated_at", "row_version"]

_QUANTITY_KWARGS: dict[str, Any] = {
    "max_digits": 16,
    "decimal_places": 3,
    "min_value": Decimal("0"),
}
_RATE_KWARGS: dict[str, Any] = {
    "max_digits": 16,
    "decimal_places": 4,
    "min_value": Decimal("0"),
}
_MONEY_KWARGS: dict[str, Any] = {
    "max_digits": 16,
    "decimal_places": 2,
    "min_value": Decimal("0"),
}


class BudgetLineSerializer(serializers.ModelSerializer):
    """Намоиши сатр — ``amount`` ҳисоби СЕРВЕР аст."""

    class Meta:
        model = BudgetLine
        fields = [
            "id",
            "budget",
            "cost_code",
            "category",
            "building",
            "wbs_node",
            "description",
            "quantity",
            "unit",
            "unit_rate",
            "amount",
            "contingency",
            "notes",
            "source",
            "sort_order",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class BudgetLineWriteSerializer(serializers.Serializer):
    """Воридоти сатр. ``amount`` ихтиёрист — ниг. ``services_budget.line_amount``."""

    budget = ProjectScopedPrimaryKeyRelatedField(ProjectBudget, project_field="project_id")
    cost_code = TenantPrimaryKeyRelatedField(CostCode)
    category = TenantPrimaryKeyRelatedField(CostCategory, required=False, allow_null=True)
    building = ProjectScopedPrimaryKeyRelatedField(
        Building, project_field="project_id", required=False, allow_null=True
    )
    wbs_node = ProjectScopedPrimaryKeyRelatedField(
        WorkBreakdownNode, project_field="project_id", required=False, allow_null=True
    )
    description = serializers.CharField(
        max_length=500, required=False, allow_blank=True, default=""
    )
    quantity = serializers.DecimalField(required=False, allow_null=True, **_QUANTITY_KWARGS)
    unit = serializers.CharField(max_length=32, required=False, allow_blank=True, default="")
    unit_rate = serializers.DecimalField(required=False, allow_null=True, **_RATE_KWARGS)
    amount = serializers.DecimalField(required=False, allow_null=True, **_MONEY_KWARGS)
    contingency = serializers.DecimalField(required=False, default=Decimal("0.00"), **_MONEY_KWARGS)
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    # `Field.source` майдони худи DRF аст — ҳамон қарордоди `parent` дар
    # `serializers_foundation`: ном барои API муҳимтар аст.
    source = serializers.ChoiceField(  # type: ignore[assignment]
        choices=BudgetLineSource.choices, required=False, default=BudgetLineSource.MANUAL
    )
    sort_order = serializers.IntegerField(required=False, min_value=0, default=0)


class BudgetLineUpdateSerializer(serializers.Serializer):
    """Навсозии қисмии сатр — ``budget`` иваз намешавад (кӯчонидан манъ)."""

    cost_code = TenantPrimaryKeyRelatedField(CostCode, required=False)
    category = TenantPrimaryKeyRelatedField(CostCategory, required=False, allow_null=True)
    building = ProjectScopedPrimaryKeyRelatedField(
        Building, project_field="project_id", required=False, allow_null=True
    )
    wbs_node = ProjectScopedPrimaryKeyRelatedField(
        WorkBreakdownNode, project_field="project_id", required=False, allow_null=True
    )
    description = serializers.CharField(max_length=500, required=False, allow_blank=True)
    quantity = serializers.DecimalField(required=False, allow_null=True, **_QUANTITY_KWARGS)
    unit = serializers.CharField(max_length=32, required=False, allow_blank=True)
    unit_rate = serializers.DecimalField(required=False, allow_null=True, **_RATE_KWARGS)
    amount = serializers.DecimalField(required=False, allow_null=True, **_MONEY_KWARGS)
    contingency = serializers.DecimalField(required=False, **_MONEY_KWARGS)
    notes = serializers.CharField(required=False, allow_blank=True)
    source = serializers.ChoiceField(  # type: ignore[assignment]
        choices=BudgetLineSource.choices, required=False
    )
    sort_order = serializers.IntegerField(required=False, min_value=0)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if not attrs:
            raise serializers.ValidationError("Ҳеҷ майдоне барои навсозӣ дода нашуд.")
        return attrs


class BudgetLineNestedSerializer(serializers.Serializer):
    """Сатр дар дохили ``POST budgets/`` — бе майдони ``budget``."""

    cost_code = TenantPrimaryKeyRelatedField(CostCode)
    category = TenantPrimaryKeyRelatedField(CostCategory, required=False, allow_null=True)
    building = ProjectScopedPrimaryKeyRelatedField(
        Building, project_field="project_id", required=False, allow_null=True
    )
    wbs_node = ProjectScopedPrimaryKeyRelatedField(
        WorkBreakdownNode, project_field="project_id", required=False, allow_null=True
    )
    description = serializers.CharField(
        max_length=500, required=False, allow_blank=True, default=""
    )
    quantity = serializers.DecimalField(required=False, allow_null=True, **_QUANTITY_KWARGS)
    unit = serializers.CharField(max_length=32, required=False, allow_blank=True, default="")
    unit_rate = serializers.DecimalField(required=False, allow_null=True, **_RATE_KWARGS)
    amount = serializers.DecimalField(required=False, allow_null=True, **_MONEY_KWARGS)
    contingency = serializers.DecimalField(required=False, default=Decimal("0.00"), **_MONEY_KWARGS)
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    source = serializers.ChoiceField(  # type: ignore[assignment]
        choices=BudgetLineSource.choices, required=False, default=BudgetLineSource.MANUAL
    )
    sort_order = serializers.IntegerField(required=False, min_value=0, default=0)


class ProjectBudgetSerializer(serializers.ModelSerializer):
    """Намоиши буҷет.

    *** ЧАРО СЕ РАҚАМИ «ҶАМЪ» (Phase 7.8) ***

    ``total_budget`` плани АСЛӢ аст (ҷамъи сатрҳо) ва фармоиши тағйирот ба он
    ҳеҷ гоҳ даст намезанад; ``approved_changes_total`` ҷамъи CO-ҳои
    ТАТБИҚШУДА; ``current_total`` = аслӣ + тағйирот. Ҳар се ошкоро дида
    мешаванд — вагарна корбар як рақамро мебинад ва намедонад, ки он «план»
    аст ё «план + тағйирот».
    """

    lines = BudgetLineSerializer(many=True, read_only=True)
    grand_total = serializers.DecimalField(
        max_digits=16, decimal_places=2, read_only=True, coerce_to_string=True
    )
    original_total = serializers.DecimalField(
        max_digits=16, decimal_places=2, read_only=True, coerce_to_string=True
    )
    current_total = serializers.DecimalField(
        max_digits=16, decimal_places=2, read_only=True, coerce_to_string=True
    )

    class Meta:
        model = ProjectBudget
        fields = [
            "id",
            "project",
            "number",
            "name",
            "currency",
            "status",
            "version",
            "total_budget",
            "contingency",
            "grand_total",
            "approved_changes_total",
            "original_total",
            "current_total",
            "approved_at",
            "approved_by",
            "superseded_by",
            "source_estimate",
            "notes",
            "lines",
            "archived_at",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class ProjectBudgetCreateSerializer(serializers.Serializer):
    """Сохтани буҷет. ``status``/``version``/``number`` дода намешаванд."""

    project = ProjectScopedPrimaryKeyRelatedField(Project, project_field="id")
    name = serializers.CharField(max_length=255)
    currency = serializers.RegexField(
        regex=r"^[A-Z]{3}$",
        required=False,
        allow_blank=True,
        default="",
        error_messages={"invalid": "Асъор бояд коди се-ҳарфаи ISO 4217 бошад (масалан TJS)."},
    )
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    lines = BudgetLineNestedSerializer(many=True, required=False, default=list)


class ProjectBudgetUpdateSerializer(serializers.Serializer):
    """Навсозии сарлавҳа — танҳо майдонҳои тавсифӣ."""

    name = serializers.CharField(max_length=255, required=False)
    currency = serializers.RegexField(regex=r"^[A-Z]{3}$", required=False)
    notes = serializers.CharField(required=False, allow_blank=True)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if not attrs:
            raise serializers.ValidationError("Ҳеҷ майдоне барои навсозӣ дода нашуд.")
        return attrs


class BudgetTransitionSerializer(serializers.Serializer):
    """Гузариши lifecycle: ``expected_version`` ҳатмӣ, сабаб ихтиёрӣ."""

    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(required=False, allow_blank=True, default="")


class BudgetRejectSerializer(serializers.Serializer):
    """Рад — сабаб ҲАТМӢ: «рад бе сабаб» ба муаллиф ҳеҷ чиз намегӯяд."""

    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(allow_blank=False)


class BudgetImportSerializer(serializers.Serializer):
    """Воридоти ``import-preview``/``import-commit``.

    ``rows`` қасдан ``DictField``-и озод аст, на serializer-и сахти сатр:
    санҷиши шакл дар сатҳи DRF тамоми дархостро бо 400 мепартофт ва корбар
    намедонист, ки КАДОМ сатр хато дорад. Ин ҷо ҳар сатр дар
    ``services_budget.import_lines`` алоҳида таҳлил мешавад ва хатои сатр бо
    рақами он ба ҳисобот меравад.

    Сутунҳои шинохта: ``cost_code`` (ҳатмӣ), ``category``, ``description``,
    ``quantity``, ``unit``, ``unit_rate``, ``amount``, ``contingency``,
    ``notes``. Сутуни ношинос хатои ҳамон сатр аст.
    """

    expected_version = serializers.IntegerField(min_value=0)
    rows = serializers.ListField(child=serializers.DictField(), allow_empty=False)


class BudgetSnapshotSerializer(serializers.ModelSerializer):
    class Meta:
        model = BudgetSnapshot
        fields = ["id", "budget", "taken_at", "payload", "created_at", "row_version"]
        read_only_fields = fields
