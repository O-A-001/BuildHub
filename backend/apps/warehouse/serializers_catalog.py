"""Serializer-ҳои феҳристи мавод (Phase 6.3).

*** ТАҚСИМИ МАСЪУЛИЯТ (ҳамон қоидаи `construction.serializers_wbs`) ***

Serializer ШАКЛ ва истинодҳои tenant-ро месанҷад; қоидаҳои вобаста ба ҳолати
база, ки метавонанд то навишт кӯҳна шаванд (дубликат, мутақобилияти ҷуфт),
низ ин ҷо оғоз мешаванд, вале ҳимояи ниҳоӣ constraint-ҳои worden base мебошанд
— serializer танҳо хатои хушсифат (409/422 бо код) медиҳад, то клиент ба ҷои
IntegrityError-и 500 ҷавоби фаҳмо гирад.

*** ЧАРО САНҶИШИ TENANT ДАР `validate()` АСТ ***

`PrimaryKeyRelatedField`-и ModelSerializer бо `objects.all()` кор мекунад —
бе ин санҷиш корбар метавонист FK-и ширкати дигарро гузорад. Паём барои
истиноди бегона МАҲЗ ҳамон паёми «ёфт нашуд»-и истиноди носуҳестагӣ аст, то
ҷавоб мавҷудияти ресурси tenant-и дигарро ошкор накунад.
"""

from __future__ import annotations

from typing import Any, cast

from rest_framework import serializers

from apps.common import exceptions as err

from . import services_units
from .models_catalog import (
    MAX_CATEGORY_DEPTH,
    Material,
    MaterialBarcode,
    MaterialCategory,
    UnitConversion,
    UnitOfMeasure,
    category_depth,
)

#: Маҳдудиятҳои сохтори `specifications` — ниг. `_validate_specifications`.
_SPEC_MAX_KEYS = 100
_SPEC_MAX_KEY_LENGTH = 100
_SPEC_MAX_STR_LENGTH = 1000
_SPEC_MAX_LIST_ITEMS = 50
_SCALAR_TYPES = (str, int, float, bool)


def _company_of(serializer: serializers.Serializer) -> Any:
    return serializer.context.get("company")


def _field_value(serializer: serializers.Serializer, attrs: dict, key: str) -> Any:
    """Қимати майдон аз payload, вагарна аз instance (барои PATCH-и қисмӣ).

    Ҳамеша `Any` бармегардонад: stub-ҳои DRF `serializer.instance`-ро ҳамчун
    `Sequence` ҳам медонанд (many=True), вале ин serializer-ҳо ҳамеша бо як
    объект кор мекунанд.
    """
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
    serializer: serializers.Serializer,
    *,
    model: type,
    field: str,
    value: Any,
    message: str,
) -> None:
    """Дубликат дар доираи ширкат → 409 бо кодди устувор.

    DRF UniqueValidator 400 медод; қарордоди лоиҳа барои бархӯрди захира
    409 аст (ҳамон услуби `supplier_duplicate`).
    """
    company = _company_of(serializer)
    if value in (None, "") or company is None:
        return
    queryset = model.objects.for_company(company).filter(**{field: value})  # type: ignore[attr-defined]
    if serializer.instance is not None:
        queryset = queryset.exclude(pk=serializer.instance.pk)
    if queryset.exists():
        raise err.Conflict(message, details={"field": field, "value": str(value)})


def _validate_specifications(value: Any) -> dict:
    """Танҳо сохтори key -> scalar | рӯйхати scalar-ҳо иҷозат аст.

    Ҳеҷ объекти лонагӣ, ҳеҷ калиди ғайрисатрӣ, ҳеҷ сатри беохир — маълумот
    ҳамчун МАЪЛУМОТ нигоҳ дошта мешавад ва ҳеҷ гоҳ иҷро/eval намешавад.
    """
    if not isinstance(value, dict):
        raise serializers.ValidationError("specifications бояд объекти key->value бошад.")
    if len(value) > _SPEC_MAX_KEYS:
        raise serializers.ValidationError(
            f"specifications зиёда аз {_SPEC_MAX_KEYS} калид дошта наметавонад."
        )

    def _scalar_ok(item: Any) -> bool:
        if item is None:
            return True
        if isinstance(item, str):
            return len(item) <= _SPEC_MAX_STR_LENGTH
        return isinstance(item, _SCALAR_TYPES)

    for key, item in value.items():
        if not isinstance(key, str) or not key.strip() or len(key) > _SPEC_MAX_KEY_LENGTH:
            raise serializers.ValidationError("Калиди specifications бояд сатри кӯтоҳ бошад.")
        if _scalar_ok(item):
            continue
        if isinstance(item, list):
            if len(item) > _SPEC_MAX_LIST_ITEMS:
                raise serializers.ValidationError(
                    f"Рӯйхати '{key}' зиёда аз {_SPEC_MAX_LIST_ITEMS} унсур дошта наметавонад."
                )
            if all(_scalar_ok(x) for x in item):
                continue
            raise serializers.ValidationError(
                f"Рӯйхати '{key}' танҳо қиматҳои оддӣ дошта метавонад."
            )
        raise serializers.ValidationError(
            f"Қимати '{key}' бояд оддӣ (сатр/рақам/bool/null) ё рӯйхати оддӣ бошад."
        )
    return value


class UnitOfMeasureSerializer(serializers.ModelSerializer):
    class Meta:
        model = UnitOfMeasure
        fields = [
            "id",
            "code",
            "name",
            "category",
            "is_active",
            "archived_at",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = ["id", "archived_at", "created_at", "updated_at", "row_version"]

    def validate(self, attrs: dict) -> dict:
        code = _field_value(self, attrs, "code")
        _check_unique(
            self,
            model=UnitOfMeasure,
            field="code",
            value=code,
            message="Воҳид бо ин код аллакай мавҷуд аст.",
        )
        return attrs


class UnitConversionSerializer(serializers.ModelSerializer):
    class Meta:
        model = UnitConversion
        fields = [
            "id",
            "from_unit",
            "to_unit",
            "factor",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = ["id", "created_at", "updated_at", "row_version"]

    def validate(self, attrs: dict) -> dict:
        from_unit = _field_value(self, attrs, "from_unit")
        to_unit = _field_value(self, attrs, "to_unit")
        factor = _field_value(self, attrs, "factor")
        _check_tenant(self, "from_unit", from_unit)
        _check_tenant(self, "to_unit", to_unit)
        services_units.validate_conversion(
            company=_company_of(self),
            from_unit=from_unit,
            to_unit=to_unit,
            factor=factor,
            instance=cast("UnitConversion | None", self.instance),
        )
        return attrs


class MaterialCategorySerializer(serializers.ModelSerializer):
    depth = serializers.SerializerMethodField()

    class Meta:
        model = MaterialCategory
        fields = [
            "id",
            "parent",
            "code",
            "name",
            "sort_order",
            "depth",
            "archived_at",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = ["id", "depth", "archived_at", "created_at", "updated_at", "row_version"]

    def get_depth(self, obj: MaterialCategory) -> int:
        return category_depth(obj)

    def validate(self, attrs: dict) -> dict:
        instance = cast("MaterialCategory | None", self.instance)
        parent = (
            attrs.get("parent") if "parent" in attrs else (instance.parent if instance else None)
        )
        _check_tenant(self, "parent", parent)

        # Давра: категорияро зери худи вай ё зери насли вай гузоштан манъ.
        if instance is not None and parent is not None:
            node: MaterialCategory | None = parent
            steps = 0
            while node is not None and steps <= MAX_CATEGORY_DEPTH:
                if node.pk == instance.pk:
                    raise serializers.ValidationError(
                        {"parent": "Категория зери насли худ гузошта намешавад."}
                    )
                node = node.parent
                steps += 1

        if category_depth(parent) + 1 > MAX_CATEGORY_DEPTH:
            raise serializers.ValidationError(
                {
                    "parent": f"Умқи дарахти категорияҳо аз {MAX_CATEGORY_DEPTH} зиёд буда наметавонад."
                }
            )

        code = _field_value(self, attrs, "code")
        _check_unique(
            self,
            model=MaterialCategory,
            field="code",
            value=code,
            message="Категория бо ин код аллакай мавҷуд аст.",
        )
        return attrs


class MaterialSerializer(serializers.ModelSerializer):
    class Meta:
        model = Material
        fields = [
            "id",
            "sku",
            "code",
            "name",
            "category",
            "base_unit",
            "material_type",
            "description",
            "brand",
            "manufacturer",
            "specifications",
            "dimensions",
            "weight_kg",
            "volume_m3",
            "reorder_level",
            "safety_stock",
            "lead_time_days",
            "shelf_life_days",
            "batch_tracked",
            "serial_tracked",
            "expiry_tracked",
            "status",
            "archived_at",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = ["id", "archived_at", "created_at", "updated_at", "row_version"]

    def validate_specifications(self, value: Any) -> dict:
        return _validate_specifications(value)

    def validate_status(self, value: str) -> str:
        # Бойгонӣ амали алоҳида бо expected_version аст (`POST .../archive/`),
        # то PATCH-и одӣ архивро «пинҳонӣ» иҷро карда натавонад.
        if value == Material.Status.ARCHIVED:
            raise serializers.ValidationError("Барои бойгонӣ амали archive-ро истифода баред.")
        return value

    def validate(self, attrs: dict) -> dict:
        _check_tenant(self, "category", attrs.get("category"))
        _check_tenant(self, "base_unit", attrs.get("base_unit"))
        sku = _field_value(self, attrs, "sku")
        _check_unique(
            self,
            model=Material,
            field="sku",
            value=sku,
            message="Мавод бо ин SKU аллакай мавҷуд аст.",
        )
        return attrs


class MaterialBarcodeSerializer(serializers.ModelSerializer):
    class Meta:
        model = MaterialBarcode
        fields = [
            "id",
            "material",
            "value",
            "barcode_type",
            "is_generated",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = ["id", "created_at", "updated_at", "row_version"]

    def validate(self, attrs: dict) -> dict:
        _check_tenant(self, "material", attrs.get("material"))
        value = _field_value(self, attrs, "value")
        _check_unique(
            self,
            model=MaterialBarcode,
            field="value",
            value=value,
            message="Штрих-код бо ин қимат аллакай мавҷуд аст.",
        )
        return attrs


class MaterialArchiveSerializer(serializers.Serializer):
    """Payload-и амали archive — танҳо expected_version (ҳатмӣ)."""

    expected_version = serializers.IntegerField(min_value=0)
