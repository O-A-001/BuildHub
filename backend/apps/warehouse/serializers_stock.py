"""Serializer-ҳои ядрои захира (Phase 6.4).

Ҳамон тақсими масъулияти `serializers_catalog`: serializer ШАКЛ ва истинодҳои
tenant-ро месанҷад; қоидаҳои вобаста ба ҳолати база (баланс, ҳолати ҳуҷҷат)
дар `services_stock` зери қулф мераванд ва ҳимояи ниҳоӣ constraint-ҳои база
мебошанд. Балансро ҲЕҶ serializer-и навиштан надорад — StockItem танҳо хониш.
"""

from __future__ import annotations

from decimal import Decimal
from typing import cast

from rest_framework import serializers

from apps.construction.models_task import ConstructionTask
from apps.projects.models import Project

from .models_catalog import Material, UnitOfMeasure
from .models_stock import (
    MAX_LOCATION_DEPTH,
    StockBatch,
    StockCount,
    StockCountLine,
    StockItem,
    StockMovement,
    StockMovementLine,
    StockReservation,
    StockSerial,
    Warehouse,
    WarehouseLocation,
    location_depth,
)
from .serializers_catalog import _check_tenant, _check_unique, _field_value

#: Навъҳои ҳаракат, ки клиент мустақим сохта метавонад. Transfer танҳо
#: тавассути ҷуфти атомии `/transfers/` меравад; reversal танҳо аз амали
#: `reverse`; reservation ҳаракат нест (ниг. models_stock docstring).
API_CREATABLE_MOVEMENT_TYPES = [
    StockMovement.MovementType.RECEIPT,
    StockMovement.MovementType.ISSUE,
    StockMovement.MovementType.RETURN_TO_WAREHOUSE,
    StockMovement.MovementType.RETURN_TO_SUPPLIER,
    StockMovement.MovementType.ADJUSTMENT_IN,
    StockMovement.MovementType.ADJUSTMENT_OUT,
    StockMovement.MovementType.CONSUMPTION,
]


# =============================================================================
# Анбор ва ҷойгирҳо
# =============================================================================
class WarehouseSerializer(serializers.ModelSerializer):
    class Meta:
        model = Warehouse
        fields = [
            "id",
            "branch",
            "project",
            "code",
            "name",
            "warehouse_type",
            "address",
            "manager",
            "status",
            "default_receiving_location",
            "default_issue_location",
            "archived_at",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = ["id", "archived_at", "created_at", "updated_at", "row_version"]

    def validate(self, attrs: dict) -> dict:
        _check_tenant(self, "branch", attrs.get("branch"))
        _check_tenant(self, "project", attrs.get("project"))
        code = _field_value(self, attrs, "code")
        _check_unique(
            self,
            model=Warehouse,
            field="code",
            value=code,
            message="Анбор бо ин код аллакай мавҷуд аст.",
        )
        # Ҷойгирҳои пешфарз бояд ба ХУДИ ҳамин анбор тааллуқ дошта бошанд —
        # онҳо танҳо пас аз сохтани ҷойгирҳо (PATCH) таъин мешаванд.
        instance = cast("Warehouse | None", self.instance)
        for field in ("default_receiving_location", "default_issue_location"):
            location = attrs.get(field)
            if location is None:
                continue
            _check_tenant(self, field, location)
            if instance is None or location.warehouse_id != instance.pk:
                raise serializers.ValidationError(
                    {field: "Ҷойгир бояд ба худи ҳамин анбор тааллуқ дошта бошад."}
                )
        return attrs


class WarehouseLocationSerializer(serializers.ModelSerializer):
    depth = serializers.SerializerMethodField()

    class Meta:
        model = WarehouseLocation
        fields = [
            "id",
            "warehouse",
            "parent",
            "kind",
            "code",
            "is_active",
            "depth",
            "archived_at",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = ["id", "depth", "archived_at", "created_at", "updated_at", "row_version"]

    def get_depth(self, obj: WarehouseLocation) -> int:
        return location_depth(obj)

    def validate(self, attrs: dict) -> dict:
        instance = cast("WarehouseLocation | None", self.instance)
        warehouse = _field_value(self, attrs, "warehouse")
        _check_tenant(self, "warehouse", warehouse)
        if (
            instance is not None
            and "warehouse" in attrs
            and attrs["warehouse"].pk != instance.warehouse_id
        ):
            raise serializers.ValidationError({"warehouse": "Ҷойгир ба анбори дигар намекӯчад."})

        parent = (
            attrs.get("parent") if "parent" in attrs else (instance.parent if instance else None)
        )
        if parent is not None:
            _check_tenant(self, "parent", parent)
            if warehouse is not None and parent.warehouse_id != warehouse.pk:
                raise serializers.ValidationError(
                    {"parent": "Волидайн бояд аз худи ҳамин анбор бошад."}
                )
            # Давра: ҷойгирро зери худи вай ё насли вай гузоштан манъ.
            if instance is not None:
                node: WarehouseLocation | None = parent
                steps = 0
                while node is not None and steps <= MAX_LOCATION_DEPTH:
                    if node.pk == instance.pk:
                        raise serializers.ValidationError(
                            {"parent": "Ҷойгир зери насли худ гузошта намешавад."}
                        )
                    node = node.parent
                    steps += 1
            if location_depth(parent) + 1 > MAX_LOCATION_DEPTH:
                raise serializers.ValidationError(
                    {
                        "parent": f"Умқи дарахти ҷойгирҳо аз {MAX_LOCATION_DEPTH} зиёд буда наметавонад."
                    }
                )

        code = _field_value(self, attrs, "code")
        if code and warehouse is not None:
            duplicates = WarehouseLocation.objects.filter(warehouse=warehouse, code=code)
            if instance is not None:
                duplicates = duplicates.exclude(pk=instance.pk)
            if duplicates.exists():
                raise serializers.ValidationError(
                    {"code": "Ҷойгир бо ин код дар ҳамин анбор аллакай мавҷуд аст."}
                )
        return attrs


# =============================================================================
# StockItem — танҳо хониш
# =============================================================================
class StockItemSerializer(serializers.ModelSerializer):
    quantity_available = serializers.DecimalField(max_digits=17, decimal_places=3, read_only=True)

    class Meta:
        model = StockItem
        fields = [
            "id",
            "warehouse",
            "location",
            "material",
            "batch",
            "serial",
            "quantity_on_hand",
            "quantity_reserved",
            "quantity_in_transit",
            "quantity_available",
            "average_cost",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


# =============================================================================
# Ҳаракатҳо
# =============================================================================
class StockMovementLineSerializer(serializers.ModelSerializer):
    class Meta:
        model = StockMovementLine
        fields = [
            "id",
            "material",
            "batch",
            "serial",
            "from_location",
            "to_location",
            "quantity",
            "unit",
        ]
        read_only_fields = fields


class StockMovementSerializer(serializers.ModelSerializer):
    lines = StockMovementLineSerializer(many=True, read_only=True)

    class Meta:
        model = StockMovement
        fields = [
            "id",
            "number",
            "movement_type",
            "status",
            "warehouse",
            "destination_warehouse",
            "reference_type",
            "reference_id",
            "reason",
            "posted_at",
            "posted_by",
            "reversed_movement",
            "transfer_pair",
            "lines",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class StockMovementLineWriteSerializer(serializers.Serializer):
    material = serializers.PrimaryKeyRelatedField(queryset=Material.objects.all())
    batch = serializers.PrimaryKeyRelatedField(
        queryset=StockBatch.objects.all(), required=False, allow_null=True
    )
    serial = serializers.PrimaryKeyRelatedField(
        queryset=StockSerial.objects.all(), required=False, allow_null=True
    )
    from_location = serializers.PrimaryKeyRelatedField(
        queryset=WarehouseLocation.objects.all(), required=False, allow_null=True
    )
    to_location = serializers.PrimaryKeyRelatedField(
        queryset=WarehouseLocation.objects.all(), required=False, allow_null=True
    )
    quantity = serializers.DecimalField(max_digits=16, decimal_places=3, min_value=Decimal("0.001"))
    unit = serializers.PrimaryKeyRelatedField(queryset=UnitOfMeasure.objects.all())

    def validate(self, attrs: dict) -> dict:
        for field in ("material", "batch", "serial", "from_location", "to_location", "unit"):
            _check_tenant(self, field, attrs.get(field))
        return attrs


class StockMovementCreateSerializer(serializers.Serializer):
    """Сохтани draft; қоидаҳои амиқ (воҳид, ҷойгир, партия) дар service."""

    movement_type = serializers.ChoiceField(choices=API_CREATABLE_MOVEMENT_TYPES)
    warehouse = serializers.PrimaryKeyRelatedField(queryset=Warehouse.objects.all())
    reference_type = serializers.CharField(
        max_length=64, required=False, allow_blank=True, default=""
    )
    reference_id = serializers.CharField(
        max_length=64, required=False, allow_blank=True, default=""
    )
    reason = serializers.CharField(required=False, allow_blank=True, default="")
    lines = StockMovementLineWriteSerializer(many=True, allow_empty=False)

    def validate(self, attrs: dict) -> dict:
        _check_tenant(self, "warehouse", attrs.get("warehouse"))
        return attrs


class MovementActionSerializer(serializers.Serializer):
    """Payload-и амалҳои post/cancel — танҳо version-и ҳатмӣ."""

    expected_version = serializers.IntegerField(min_value=0)


class MovementReverseSerializer(MovementActionSerializer):
    """Reversal ҳатман сабаб дорад — ҳуҷҷати ислоҳ бе асос маъно надорад."""

    reason = serializers.CharField()


# =============================================================================
# Интиқол
# =============================================================================
class TransferSerializer(serializers.Serializer):
    source_warehouse = serializers.PrimaryKeyRelatedField(queryset=Warehouse.objects.all())
    destination_warehouse = serializers.PrimaryKeyRelatedField(queryset=Warehouse.objects.all())
    lines = StockMovementLineWriteSerializer(many=True, allow_empty=False)

    def validate(self, attrs: dict) -> dict:
        _check_tenant(self, "source_warehouse", attrs.get("source_warehouse"))
        _check_tenant(self, "destination_warehouse", attrs.get("destination_warehouse"))
        return attrs


# =============================================================================
# Банд
# =============================================================================
class StockReservationSerializer(serializers.ModelSerializer):
    class Meta:
        model = StockReservation
        fields = [
            "id",
            "warehouse",
            "material",
            "batch",
            "quantity",
            "project",
            "task",
            "status",
            "expires_at",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class StockReservationCreateSerializer(serializers.Serializer):
    warehouse = serializers.PrimaryKeyRelatedField(queryset=Warehouse.objects.all())
    material = serializers.PrimaryKeyRelatedField(queryset=Material.objects.all())
    batch = serializers.PrimaryKeyRelatedField(
        queryset=StockBatch.objects.all(), required=False, allow_null=True
    )
    quantity = serializers.DecimalField(max_digits=16, decimal_places=3, min_value=Decimal("0.001"))
    project = serializers.PrimaryKeyRelatedField(
        queryset=Project.objects.all(), required=False, allow_null=True
    )
    task = serializers.PrimaryKeyRelatedField(
        queryset=ConstructionTask.objects.all(), required=False, allow_null=True
    )
    expires_at = serializers.DateTimeField(required=False, allow_null=True)

    def validate(self, attrs: dict) -> dict:
        for field in ("warehouse", "material", "batch", "project", "task"):
            _check_tenant(self, field, attrs.get(field))
        return attrs


# =============================================================================
# Барӯйхатгирӣ
# =============================================================================
class StockCountLineSerializer(serializers.ModelSerializer):
    variance = serializers.DecimalField(max_digits=17, decimal_places=3, read_only=True)

    class Meta:
        model = StockCountLine
        fields = [
            "id",
            "material",
            "batch",
            "serial",
            "location",
            "snapshot_quantity",
            "counted_quantity",
            "variance",
            "row_version",
        ]
        read_only_fields = fields


class StockCountSerializer(serializers.ModelSerializer):
    lines = StockCountLineSerializer(many=True, read_only=True)

    class Meta:
        model = StockCount
        fields = [
            "id",
            "number",
            "warehouse",
            "status",
            "snapshot_taken_at",
            "lines",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class StockCountCreateSerializer(serializers.Serializer):
    warehouse = serializers.PrimaryKeyRelatedField(queryset=Warehouse.objects.all())

    def validate(self, attrs: dict) -> dict:
        _check_tenant(self, "warehouse", attrs.get("warehouse"))
        return attrs


class StockCountLineSubmitSerializer(serializers.Serializer):
    line_id = serializers.UUIDField()
    # Сифр иҷозат аст: «шумурдем — воқеан 0» ҳолати муқаррарии барӯйхатгирист.
    counted_quantity = serializers.DecimalField(
        max_digits=16, decimal_places=3, min_value=Decimal("0")
    )


class StockCountSubmitSerializer(MovementActionSerializer):
    lines = StockCountLineSubmitSerializer(many=True, allow_empty=False)
