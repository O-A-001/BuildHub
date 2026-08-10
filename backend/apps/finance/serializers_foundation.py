"""Serializer-ҳои пойдевори молия (Phase 7.1).

Ҳамон қарордоди Phase 5/6: serializer танҳо ШАКЛро месанҷад (навъ, ҳудуд,
ҳатмӣ будан); ҳар қоидае, ки ба ҳолати база вобаста аст (давра, дарахт,
ҳадафи маркази хароҷот), дар қабати service бо транзаксия ва қулф иҷро
мешавад. ``expected_version`` дар mutation-ҳо ҲАТМист — онро
``InventoryViewSetMixin`` аз payload мехонад, бинобар ин ин ҷо майдони
алоҳида надорад.

*** ЧАРО ҶАМЪҲО ВА ``path``/``depth`` ТАНҲО ХОНДАНИАНД ***

Қимати аз клиент омада барои майдони ҳисобшаванда рад мешавад: сервер
ҳақиқати ягона аст. Агар ``depth`` навишташаванда мебуд, клиент метавонист
дарахти дурӯғин созад, ки ҳамаи ҳисоботи ҷамъбастиро вайрон мекунад.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from rest_framework import serializers

from .models_foundation import (
    CostCategory,
    CostCenter,
    CostCode,
    FinanceSettings,
    FinancialPeriod,
)


class FinanceSettingsSerializer(serializers.ModelSerializer):
    """Танзимоти молиявии ширкат — singleton; ``company`` танҳо хонданист."""

    default_currency = serializers.RegexField(
        # ISO 4217: маҳз се ҳарфи калон. `CharField(3)`-и модел дарозиро
        # маҳдуд мекунад, вале "tjs" ё "12x"-ро мегузаронд.
        regex=r"^[A-Z]{3}$",
        required=False,
        error_messages={"invalid": "Асъор бояд коди се-ҳарфаи ISO 4217 бошад (масалан TJS)."},
    )
    invoice_tolerance_percent = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        min_value=Decimal("0"),
        max_value=Decimal("100"),
        required=False,
    )

    class Meta:
        model = FinanceSettings
        fields = [
            "id",
            "company",
            "default_currency",
            "invoice_tolerance_percent",
            "self_approval_allowed",
            "require_po_for_invoice",
            "budget_overrun_block",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = ["id", "company", "created_at", "updated_at", "row_version"]


class CostCategorySerializer(serializers.ModelSerializer):
    code = serializers.CharField(max_length=32)
    name = serializers.CharField(max_length=255)

    class Meta:
        model = CostCategory
        fields = [
            "id",
            "code",
            "name",
            "kind",
            "is_active",
            "archived_at",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = ["id", "archived_at", "created_at", "updated_at", "row_version"]


class CostCodeSerializer(serializers.ModelSerializer):
    """Намоиши коди хароҷот — ``path``/``depth`` ҳисоби СЕРВЕРанд."""

    class Meta:
        model = CostCode
        fields = [
            "id",
            "parent",
            "code",
            "name",
            "description",
            "category",
            "is_active",
            "display_order",
            "depth",
            "path",
            "archived_at",
            "created_by",
            "updated_by",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class CostCodeWriteSerializer(serializers.Serializer):
    """Воридоти сохтан/навсозӣ. Навишт ба service меравад, на ба ORM.

    ``parent`` танҳо ҳангоми САХТАН қабул мешавад: кӯчонидан инварианти
    дарахтро мешиканад ва амали ҷудогонаи худро (``move/``) дорад, ки
    зердарахтро низ навсозӣ мекунад.
    """

    # `Field.parent` майдони худи DRF аст — ҳамон қарордоди
    # `construction/serializers_wbs.py`: ном барои API муҳимтар аст.
    parent = serializers.UUIDField(required=False, allow_null=True)  # type: ignore[assignment]
    code = serializers.CharField(max_length=64)
    name = serializers.CharField(max_length=255)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    category = serializers.UUIDField(required=False, allow_null=True)
    is_active = serializers.BooleanField(required=False, default=True)
    display_order = serializers.IntegerField(required=False, min_value=0, allow_null=True)


class CostCodeUpdateSerializer(serializers.Serializer):
    """Навсозии қисмӣ — ҳар майдон ихтиёрӣ, вале маҷмӯи холӣ рад мешавад."""

    code = serializers.CharField(max_length=64, required=False)
    name = serializers.CharField(max_length=255, required=False)
    description = serializers.CharField(required=False, allow_blank=True)
    category = serializers.UUIDField(required=False, allow_null=True)
    is_active = serializers.BooleanField(required=False)
    display_order = serializers.IntegerField(required=False, min_value=0)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if not attrs:
            raise serializers.ValidationError("Ҳеҷ майдоне барои навсозӣ дода нашуд.")
        return attrs


class CostCodeMoveSerializer(serializers.Serializer):
    """Кӯчонидан: волидайни нав (``null`` = ба реша)."""

    parent = serializers.UUIDField(  # type: ignore[assignment]
        required=False, allow_null=True, default=None
    )
    reason = serializers.CharField(required=False, allow_blank=True, default="")


class CostCodeArchiveSerializer(serializers.Serializer):
    reason = serializers.CharField(required=False, allow_blank=True, default="")


class CostCodeTreeNodeSerializer(serializers.Serializer):
    """Гиреҳи дарахт — рекурсия бо ``SerializerMethodField``.

    DRF синфи худро дар лаҳзаи эълон надорад, бинобар ин фарзандон дар метод
    сериализатсия мешаванд, на бо `CostCodeTreeNodeSerializer(many=True)`-и
    сатҳи синф.
    """

    id = serializers.UUIDField()
    code = serializers.CharField()
    name = serializers.CharField()
    parent = serializers.UUIDField(allow_null=True)  # type: ignore[assignment]
    category = serializers.UUIDField(allow_null=True)
    depth = serializers.IntegerField()
    display_order = serializers.IntegerField()
    is_active = serializers.BooleanField()
    archived_at = serializers.DateTimeField(allow_null=True)
    row_version = serializers.IntegerField()
    children = serializers.SerializerMethodField()

    def get_children(self, obj: dict[str, Any]) -> list[dict[str, Any]]:
        return list(CostCodeTreeNodeSerializer(obj.get("children", []), many=True).data)


class CostCenterSerializer(serializers.ModelSerializer):
    class Meta:
        model = CostCenter
        fields = [
            "id",
            "kind",
            "project",
            "building",
            "block",
            "floor",
            "wbs_node",
            "task",
            "warehouse",
            "department",
            "label",
            "is_active",
            "archived_at",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class CostCenterWriteSerializer(serializers.Serializer):
    """Воридоти сохтани маркази хароҷот — ҳалли ҳадаф дар service аст."""

    kind = serializers.ChoiceField(choices=CostCenter.Kind.choices)
    project = serializers.UUIDField(required=False, allow_null=True)
    building = serializers.UUIDField(required=False, allow_null=True)
    block = serializers.UUIDField(required=False, allow_null=True)
    floor = serializers.UUIDField(required=False, allow_null=True)
    wbs_node = serializers.UUIDField(required=False, allow_null=True)
    task = serializers.UUIDField(required=False, allow_null=True)
    warehouse = serializers.UUIDField(required=False, allow_null=True)
    department = serializers.CharField(max_length=128, required=False, allow_blank=True, default="")
    label = serializers.CharField(  # type: ignore[assignment]
        max_length=255, required=False, allow_blank=True, default=""
    )
    is_active = serializers.BooleanField(required=False, default=True)


class CostCenterUpdateSerializer(serializers.Serializer):
    """Танҳо ``label``/``is_active`` — ҳадаф тағйирнопазир аст (ниг. service)."""

    label = serializers.CharField(max_length=255, required=False)  # type: ignore[assignment]
    is_active = serializers.BooleanField(required=False)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if not attrs:
            raise serializers.ValidationError("Ҳеҷ майдоне барои навсозӣ дода нашуд.")
        return attrs


class FinancialPeriodSerializer(serializers.ModelSerializer):
    class Meta:
        model = FinancialPeriod
        fields = [
            "id",
            "year",
            "month",
            "status",
            "closed_at",
            "locked_at",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = [
            "id",
            "status",
            "closed_at",
            "locked_at",
            "created_at",
            "updated_at",
            "row_version",
        ]


class FinancialPeriodWriteSerializer(serializers.Serializer):
    """Сохтани давра. ``status`` дода намешавад — давраи нав ҳамеша кушода аст."""

    year = serializers.IntegerField(min_value=2000, max_value=2200)
    month = serializers.IntegerField(min_value=1, max_value=12)


class FinancialPeriodActionSerializer(serializers.Serializer):
    reason = serializers.CharField(required=False, allow_blank=True, default="")
