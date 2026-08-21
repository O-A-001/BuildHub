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

from apps.common.serializers import ProjectScopedPrimaryKeyRelatedField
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
    """Сохтани draft; қоидаҳои амиқ (воҳид, ҷойгир, партия) дар service.

    ``warehouse`` ба ДОИРАи лоиҳа баста аст — ҳамон сабаби ``TransferSerializer``:
    ``StockMovementViewSet.get_queryset`` доира дорад, вале ``create`` аз
    queryset намегузарад. Бе ин сатр корбари ба як лоиҳа маҳдуд метавонист
    ``adjustment_out``-и анбори БЕГОНАРО созад — ҳамон дуздӣ, танҳо бе ҷуфти
    интиқол.
    """

    movement_type = serializers.ChoiceField(choices=API_CREATABLE_MOVEMENT_TYPES)
    warehouse = ProjectScopedPrimaryKeyRelatedField(
        Warehouse, project_field="project_id", nullable=True
    )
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
    """``POST /warehouse/transfers/`` — ҲАРДУ анбор бояд дар ДОИРА бошанд.

    *** ДУЗДИИ МОЛИ ВОҚЕӢ, КИ ИН СЕ САТР МЕБАНДАД ***

    ``TransferViewSet`` ``ViewSet``-и оддист: он queryset надорад, бинобар ин
    на ``TenantScopedViewSetMixin`` дорад ва на ``ProjectScopedViewSetMixin``.
    ЯГОНА дарвозаи он ҳамин serializer аст. То ин тағйир ҳарду майдон
    ``PrimaryKeyRelatedField(queryset=Warehouse.objects.all())`` буданд ва
    танҳо ``_check_tenant`` доштанд — яъне доираи ЛОИҲА умуман санҷида
    намешуд.

    Дар стеки зинда бо корбари ба ЯК лоиҳа маҳдуд чунин чен шуд::

        GET  /warehouse/warehouses/<анбори лоиҳаи бегона>/   -> 404
        POST /warehouse/transfers/ {"source_warehouse": "<ҳамон>",
                                    "destination_warehouse": "<анбори худаш>",
                                    "lines": [… 30 кг …]}    -> 201
        # дар база: анбори бегона 175 -> 145, анбори худаш 463 -> 493

    Яъне анборе, ки корбар ДИДА наметавонист, молашро аз даст дод. Ҳамлакунанда
    ҳатто ба хондани баланс ниёз надошт — ID-и анбор кофӣ буд.

    *** ЧАРО МАҲЗ ``nullable=True`` ***

    ``Warehouse.project`` FK-и ИХТИЁРист ва анбори БЕ лоиҳа МАРКАЗист — ҳамон
    қароре, ки ``WarehouseViewSet.project_scope_nullable`` дорад. Бе ин парчам
    интиқол ба/аз анбори марказӣ барои ҳар касе ғайр аз соҳиб мемурд.

    *** ЧАРО ``_check_tenant`` МОНД ***

    ``ProjectScopedPrimaryKeyRelatedField`` ҳангоми набудани ``request.company``
    ба ``manager.all()`` бармегардад (қарордоди ҳамон синф). Он шоха дар роҳи
    HTTP ғайриимкон аст, вале санҷиши ошкори tenant арзон аст ва ҳимояи дуюмро
    нигоҳ медорад.
    """

    #: Доираи лоиҳа дар САТҲИ МАЙДОН — ID-и берун аз доира ба queryset умуман
    #: намеафтад ва DRF онро ``400`` мекунад, БЕ фош кардани мавҷудият.
    source_warehouse = ProjectScopedPrimaryKeyRelatedField(
        Warehouse, project_field="project_id", nullable=True
    )
    destination_warehouse = ProjectScopedPrimaryKeyRelatedField(
        Warehouse, project_field="project_id", nullable=True
    )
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
    """Банди захира — ҳар се FK-и ба лоиҳа алоқаманд дар ДОИРА месанҷад.

    ``StockReservationViewSet`` аллакай ``ProjectScopedViewSetMixin`` дорад,
    вале он танҳо ХОНИШро мебандад. ``create`` FK-ҳоро аз payload мегирад,
    бинобар ин доира маҳз ин ҷо гузошта мешавад.

    ``material``/``batch`` берун мемонанд ва ин ошкор аст: феҳристи мавод ва
    партия УМУМИШИРКАТианд — на ``Material``, на ``StockBatch`` майдони лоиҳа
    надоранд (партия ба мавод баста аст, на ба анбор).
    """

    warehouse = ProjectScopedPrimaryKeyRelatedField(
        Warehouse, project_field="project_id", nullable=True
    )
    material = serializers.PrimaryKeyRelatedField(queryset=Material.objects.all())
    batch = serializers.PrimaryKeyRelatedField(
        queryset=StockBatch.objects.all(), required=False, allow_null=True
    )
    quantity = serializers.DecimalField(max_digits=16, decimal_places=3, min_value=Decimal("0.001"))
    #: Роҳи лоиҳа дар ҷадвали ХУДИ лоиҳа калиди ибтидоист — ҳамон қарори
    #: ``ProjectViewSet.project_scope_field = "id"``. ``nullable`` ГУЗОШТА
    #: НАМЕШАВАД: «лоиҳаи бе лоиҳа» вуҷуд надорад; худи FK ихтиёрист ва
    #: ``required=False`` маҳз инро ифода мекунад.
    project = ProjectScopedPrimaryKeyRelatedField(
        Project, project_field="id", required=False, allow_null=True
    )
    task = ProjectScopedPrimaryKeyRelatedField(
        ConstructionTask, project_field="project_id", required=False, allow_null=True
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
    """Барӯйхатгирӣ дар анбори БЕРУН аз доира сохта намешавад.

    Постшавии барӯйхатгирӣ ҳаракати ислоҳ (``adjustment_in``/``adjustment_out``)
    месозад, яъне ин роҳ низ баланси анбори бегонаро тағйир дода метавонист —
    ҳамон синфи камбудии ``TransferSerializer``.
    """

    warehouse = ProjectScopedPrimaryKeyRelatedField(
        Warehouse, project_field="project_id", nullable=True
    )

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
