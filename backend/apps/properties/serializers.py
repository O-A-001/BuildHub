from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal
from typing import cast

from django.db.models import Q
from rest_framework import serializers

from apps.common.serializers import (
    ProjectScopedPrimaryKeyRelatedField,
    TenantPrimaryKeyRelatedField,
)
from apps.files.models import FileObject
from apps.files.storage import get_storage
from apps.projects.models import Project

from . import services
from .models import (
    Block,
    Building,
    DiscountType,
    Entrance,
    Floor,
    ImportJob,
    PricingAreaType,
    Unit,
    UnitDocument,
    UnitMedia,
    UnitPriceHistory,
    UnitStatusHistory,
    UnitType,
)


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
    #: Матритсаи гузариш ҳамеша аз сервер меояд — UI онро худаш ҳисоб намекунад.
    allowed_transitions = serializers.SerializerMethodField()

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
            "allowed_transitions",
        ]
        read_only_fields = [
            "id",
            "status",
            "allowed_transitions",
            "archived_at",
            "created_by",
            "updated_by",
            "created_at",
            "updated_at",
            "row_version",
        ]

    def get_allowed_transitions(self, obj: Building) -> list[dict]:
        return services.building_allowed_transitions_detail(obj.status)


class BuildingWriteSerializer(serializers.ModelSerializer):
    project = ProjectScopedPrimaryKeyRelatedField(model=Project, project_field="id")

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
        # `status` ин ҷо НЕСТ ва пеш аз ин хомӯшона партофта мешуд — 200-и
        # дурӯғин. Ҳоло дархост ошкоро рад мешавад ва роҳи дурустро мегӯяд.
        services.assert_status_not_in_payload(
            getattr(self, "initial_data", None), action_url="change-status/"
        )
        company = _company(self.context)
        instance = cast("Building | None", self.instance)
        project = attrs.get("project") or getattr(instance, "project", None)
        if company and project:
            services.validate_building_parent(company, project=project)
        code = attrs.get("code") or getattr(instance, "code", None)
        if project and code:
            qs = Building.objects.for_company(company).filter(project=project, code=code)
            if instance is not None:
                qs = qs.exclude(pk=instance.pk)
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
    building = ProjectScopedPrimaryKeyRelatedField(model=Building, project_field="project_id")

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
    building = ProjectScopedPrimaryKeyRelatedField(model=Building, project_field="project_id")
    block = ProjectScopedPrimaryKeyRelatedField(
        model=Block, project_field="building__project_id", required=False, allow_null=True
    )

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
    building = ProjectScopedPrimaryKeyRelatedField(model=Building, project_field="project_id")
    block = ProjectScopedPrimaryKeyRelatedField(
        model=Block, project_field="building__project_id", required=False, allow_null=True
    )
    entrance = ProjectScopedPrimaryKeyRelatedField(
        model=Entrance, project_field="building__project_id", required=False, allow_null=True
    )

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
        instance = cast("Floor | None", self.instance)
        building = attrs.get("building") or getattr(instance, "building", None)
        block = attrs.get("block", getattr(instance, "block", None))
        entrance = attrs.get("entrance", getattr(instance, "entrance", None))
        number = attrs.get("number", getattr(instance, "number", None))
        if company and building:
            services.validate_floor_parents(
                company, building=building, block=block, entrance=entrance
            )
            services.assert_floor_number_unique(
                company,
                building=building,
                entrance=entrance,
                number=number,
                exclude_pk=instance.pk if instance else None,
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


# --- Unit -------------------------------------------------------------------
# Ҳар майдони модели `Unit` дар яке аз ин рӯйхатҳо қарори ошкоро дорад —
# матритсаи пурра дар `PHASE_1_2_UNIT_API_COMPLETION_TJ.md`.

#: Майдонҳое, ки танҳо аз action-и махсус тағйир меёбанд (`change_status`,
#: `change_price`, `archive`/`restore`). Дар `PATCH`-и оддӣ read-only мемонанд.
_UNIT_ACTION_ONLY = [
    "status",
    "blocked_reason",
    "price_locked_until",
    "archived_at",
]

#: Майдонҳои аз ҷониби server ҳисобшаванда. Frontend ҳеҷ гоҳ манбаи ҳақиқат нест.
_UNIT_COMPUTED = [
    "discount_amount",
    "final_price",
    "current_price",
]

#: Metadata-и танҳохондашаванда.
_UNIT_AUDIT = [
    "id",
    "created_by",
    "updated_by",
    "created_at",
    "updated_at",
    "row_version",
]

_UNIT_READ_ONLY = [*_UNIT_AUDIT, *_UNIT_ACTION_ONLY, *_UNIT_COMPUTED]

# Майдонҳои нарх ҳангоми сохтан гузошта мешаванд, вале ҳангоми навсозӣ қулф
# мешаванд — тағйири онҳо танҳо аз `unit.change_price` мегузарад (Phase 2C).
_UNIT_PRICE_FIELDS = [
    "currency",
    "price_per_m2",
    "base_price",
    "discount_type",
    "discount_value",
    "discount_percent",
]


class UnitListSerializer(serializers.ModelSerializer):
    """Намуди сабуки объект барои ҷадвал ва филтр.

    Қасдан матни дароз (`sales_note`, `price_note`, `cadastral_number`) ва
    майдонҳои камистифодаи геометрӣ дохил карда намешаванд — рӯйхат бояд сабук
    бошад ва N+1 эҷод накунад.
    """

    class Meta:
        model = Unit
        fields = [
            "id",
            "project",
            "building",
            "block",
            "entrance",
            "floor",
            "unit_type",
            "number",
            "label",
            "internal_code",
            "status",
            "rooms",
            "bedrooms",
            "floor_number",
            "total_area",
            "finishing_type",
            "view_type",
            "currency",
            "price_per_m2",
            "base_price",
            "discount_amount",
            "final_price",
            "current_price",
            "is_featured",
            "is_public",
            "availability_date",
            "reservation_expires_at",
            "is_active",
            "archived_at",
            "position",
            "sort_order",
            "row_version",
        ]
        read_only_fields = fields


class UnitSerializer(serializers.ModelSerializer):
    """Маълумоти пурраи объектро барои саҳифаи detail бармегардонад.

    Ҳамаи майдонҳои домении модел дохил мешаванд. Иерархия ҳамчун ID боқӣ
    мемонад (номҳо аз endpoint-ҳои худи Project/Building гирифта мешаванд), то
    ин serializer N+1 эҷод накунад.
    """

    class Meta:
        model = Unit
        fields = [
            # Шиносоӣ
            "id",
            "number",
            "code",
            "label",
            "internal_code",
            "cadastral_number",
            "external_reference",
            # Иерархия
            "project",
            "building",
            "block",
            "entrance",
            "floor",
            "unit_type",
            "floor_number",
            # Ҳолат
            "status",
            "blocked_reason",
            # Ҳуҷраҳо
            "rooms",
            "bedrooms",
            "bathrooms",
            "balconies_count",
            # Масоҳат
            "total_area",
            "living_area",
            "kitchen_area",
            "balcony_area",
            "terrace_area",
            "commercial_area",
            "weighted_area",
            "land_area",
            "ceiling_height",
            # Хусусиятҳо
            "orientation",
            "view",
            "finishing_type",
            "condition",
            "view_type",
            "is_furnished",
            "is_corner",
            "is_duplex",
            "is_accessible",
            "is_featured",
            "is_public",
            # Фурӯш ва дастрасӣ
            "availability_date",
            "reservation_expires_at",
            "sales_note",
            # Нархгузорӣ
            "currency",
            "pricing_area_type",
            "price_per_m2",
            "base_price",
            "discount_type",
            "discount_value",
            "discount_percent",
            "discount_amount",
            "final_price",
            "current_price",
            "price_locked_until",
            "price_note",
            # Медиа ва тартиб
            "cover_image",
            "position",
            "sort_order",
            # Metadata
            "is_active",
            "archived_at",
            "created_by",
            "updated_by",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = [*_UNIT_READ_ONLY, "cover_image"]


class UnitWriteSerializer(serializers.ModelSerializer):
    project = ProjectScopedPrimaryKeyRelatedField(model=Project, project_field="id")
    building = ProjectScopedPrimaryKeyRelatedField(model=Building, project_field="project_id")
    block = ProjectScopedPrimaryKeyRelatedField(
        model=Block, project_field="building__project_id", required=False, allow_null=True
    )
    entrance = ProjectScopedPrimaryKeyRelatedField(
        model=Entrance, project_field="building__project_id", required=False, allow_null=True
    )
    floor = ProjectScopedPrimaryKeyRelatedField(
        model=Floor, project_field="building__project_id", required=False, allow_null=True
    )
    unit_type = serializers.PrimaryKeyRelatedField(
        queryset=UnitType.objects.all(), required=False, allow_null=True
    )

    class Meta:
        model = Unit
        fields = [
            # Иерархия
            "project",
            "building",
            "block",
            "entrance",
            "floor",
            "unit_type",
            "floor_number",
            # Шиносоӣ
            "number",
            "code",
            "label",
            "internal_code",
            "cadastral_number",
            "external_reference",
            # Ҳуҷраҳо
            "rooms",
            "bedrooms",
            "bathrooms",
            "balconies_count",
            # Масоҳат
            "total_area",
            "living_area",
            "kitchen_area",
            "balcony_area",
            "terrace_area",
            "commercial_area",
            "weighted_area",
            "land_area",
            "ceiling_height",
            # Хусусиятҳо
            "orientation",
            "view",
            "finishing_type",
            "condition",
            "view_type",
            "is_furnished",
            "is_corner",
            "is_duplex",
            "is_accessible",
            "is_featured",
            "is_public",
            # Фурӯш ва дастрасӣ
            "availability_date",
            "reservation_expires_at",
            "sales_note",
            "price_note",
            "pricing_area_type",
            # Нарх (танҳо ҳангоми сохтан)
            *_UNIT_PRICE_FIELDS,
            # Тартиб
            "position",
            "sort_order",
            "is_active",
        ]
        # Unit-number uniqueness is enforced in the service layer (domain 409).
        validators: list = []

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        # Scope unit_type to global + this company.
        company = _company(self.context)
        unit_type_field = self.fields["unit_type"]
        # `queryset` танҳо дар relational field вуҷуд дорад — эълони base-и DRF
        # онро намедонад, бинобар ин ин ҷо ошкоро санҷида мешавад.
        if isinstance(unit_type_field, serializers.RelatedField):
            unit_type_field.queryset = UnitType.objects.filter(
                Q(company__isnull=True) | Q(company=company)
            )
        # On update, price fields are frozen (see unit.change_price, Phase 2C).
        if self.instance is not None:
            for name in _UNIT_PRICE_FIELDS:
                self.fields[name].read_only = True

    def validate(self, attrs):
        company = _company(self.context)
        inst = cast("Unit | None", self.instance)

        def pick(field):
            return attrs.get(field, getattr(inst, field, None))

        project = pick("project")
        building = pick("building")
        block = pick("block")
        entrance = pick("entrance")
        floor = pick("floor")
        if company and project and building:
            services.validate_unit_parents(
                company,
                project=project,
                building=building,
                block=block,
                entrance=entrance,
                floor=floor,
            )
        number = pick("number")
        if company and building and number is not None:
            services.assert_unit_number_unique(
                company,
                building=building,
                number=number,
                exclude_pk=inst.pk if inst else None,
            )
        services.validate_unit_identifiers(
            company,
            internal_code=attrs.get("internal_code"),
            cadastral_number=attrs.get("cadastral_number"),
            exclude_pk=inst.pk if inst else None,
        )
        # Money/discount bounds are enforced here too — the dedicated
        # change-price endpoint is not the only way a price enters the system.
        for field in ("base_price", "price_per_m2"):
            value = attrs.get(field)
            if value is not None and value < 0:
                raise serializers.ValidationError({field: "Нарх наметавонад манфӣ бошад."})
        discount = attrs.get("discount_percent")
        if discount is not None and (discount < 0 or discount > 100):
            raise serializers.ValidationError(
                {"discount_percent": "Тахфиф бояд дар ҳудуди 0..100 бошад."}
            )
        if attrs.get("discount_type") == DiscountType.PERCENT:
            value = attrs.get("discount_value")
            if value is not None and (value < 0 or value > 100):
                raise serializers.ValidationError(
                    {"discount_value": "Тахфифи фоизӣ бояд дар ҳудуди 0..100 бошад."}
                )
        elif attrs.get("discount_value") is not None and attrs["discount_value"] < 0:
            raise serializers.ValidationError({"discount_value": "Тахфиф наметавонад манфӣ бошад."})
        self._validate_areas(attrs, pick)
        self._validate_rooms(attrs, pick)
        self._validate_reservation(attrs)
        return attrs

    def _validate_areas(self, attrs, pick):
        """Масоҳатҳо манфӣ набошанд ва ҷамъи қисмҳо аз масоҳати умумӣ зиёд нашавад."""
        area_fields = (
            "total_area",
            "living_area",
            "kitchen_area",
            "balcony_area",
            "terrace_area",
            "commercial_area",
            "weighted_area",
            "land_area",
            "ceiling_height",
        )
        for field in area_fields:
            value = attrs.get(field)
            if value is not None and value < 0:
                raise serializers.ValidationError({field: "Қимат наметавонад манфӣ бошад."})

        total = pick("total_area")
        if total is None:
            return
        # Масоҳати зист ва ошхона ҷузъи масоҳати умуманд — балкон ва терраса
        # аксаран берун ҳисоб мешаванд, бинобар ин онҳо ин ҷо санҷида намешаванд.
        for field in ("living_area", "kitchen_area"):
            value = attrs.get(field)
            if value is not None and value > total:
                raise serializers.ValidationError(
                    {field: "Аз масоҳати умумӣ зиёд буда наметавонад."}
                )
        living = pick("living_area")
        kitchen = pick("kitchen_area")
        if living is not None and kitchen is not None and living + kitchen > total:
            raise serializers.ValidationError(
                {"living_area": "Ҷамъи масоҳати зист ва ошхона аз масоҳати умумӣ зиёд аст."}
            )

    def _validate_rooms(self, attrs, pick):
        """Хобгоҳ аз шумораи умумии ҳуҷраҳо зиёд буда наметавонад."""
        rooms = pick("rooms")
        bedrooms = attrs.get("bedrooms", pick("bedrooms"))
        if rooms is not None and bedrooms is not None and bedrooms > rooms:
            raise serializers.ValidationError(
                {"bedrooms": "Шумораи хобгоҳ аз шумораи умумии ҳуҷраҳо зиёд аст."}
            )

    def _validate_reservation(self, attrs):
        """Санаи анҷоми бронь дар гузашта буда наметавонад."""
        expires_at = attrs.get("reservation_expires_at")
        if expires_at is None:
            return
        from django.utils import timezone

        if expires_at <= timezone.now():
            raise serializers.ValidationError(
                {"reservation_expires_at": "Санаи анҷоми бронь бояд дар оянда бошад."}
            )

    @staticmethod
    def _normalize_discount(validated_data) -> None:
        """Тахфифро ба як шакли ягона меорад ва инвариантро нигоҳ медорад.

        `discount_percent` майдони таърихист. Агар танҳо он дода шавад, ба
        `discount_type=percent` + `discount_value` табдил меёбад — вагарна
        объект бо `discount_type="none"`, вале бо маблағи тахфифи ғайрисифр
        сабт мешуд ва тағйири навбатии нарх тахфифро хомӯшона мебурд.

        Баръакс, агар навъи тахфиф `percent` бошад, `discount_percent` баробари
        `discount_value` нигоҳ дошта мешавад — маҳз ҳамин инвариантро
        `services.change_unit_price` низ таъмин мекунад.
        """
        legacy_percent = validated_data.get("discount_percent")
        if (
            legacy_percent
            and validated_data.get("discount_type") is None
            and validated_data.get("discount_value") is None
        ):
            validated_data["discount_type"] = DiscountType.PERCENT
            validated_data["discount_value"] = legacy_percent

        discount_type = validated_data.get("discount_type")
        if discount_type == DiscountType.PERCENT:
            validated_data["discount_percent"] = validated_data.get("discount_value") or Decimal(0)
        elif discount_type is not None:
            validated_data["discount_percent"] = Decimal(0)

    @staticmethod
    def _resolve_base_price(validated_data) -> None:
        """Агар нархи асосӣ дода нашавад, онро аз нархи як метр ҳисоб мекунад.

        Ҳамон қоидаи `services.change_unit_price` — вагарна объекти навсохта бо
        `price_per_m2` умуман бе нархи ниҳоӣ мемонд ва ба филтри нарх намеафтод.
        """
        if validated_data.get("base_price") is not None:
            return
        price_per_m2 = validated_data.get("price_per_m2")
        if price_per_m2 is None:
            return
        area = services.resolve_pricing_area_values(
            pricing_area_type=validated_data.get("pricing_area_type"),
            total_area=validated_data.get("total_area"),
            living_area=validated_data.get("living_area"),
            weighted_area=validated_data.get("weighted_area"),
        )
        if area is None:
            return
        validated_data["base_price"] = (Decimal(price_per_m2) * Decimal(area)).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )

    def create(self, validated_data):
        self._normalize_discount(validated_data)
        self._resolve_base_price(validated_data)
        # `is not None` (not truthiness): a base_price of 0 is a real price and
        # must still produce a current_price.
        base_price = validated_data.get("base_price")
        if base_price is not None:
            discount_type = validated_data.get("discount_type") or DiscountType.NONE
            discount_value = validated_data.get("discount_value")
            # Майдонҳои ҳисобшаванда ҳамеша дар server ҳисоб мешаванд —
            # ҳатто ҳангоми сохтан.
            validated_data["discount_amount"] = services.compute_discount_amount(
                base_price, discount_type, discount_value
            )
            validated_data["final_price"] = services.compute_final_price(
                base_price, discount_type, discount_value
            )
            validated_data["current_price"] = validated_data["final_price"]
        return super().create(validated_data)


# --- Unit status / price change (Phase 2C) ----------------------------------
class ChangeStatusSerializer(serializers.Serializer):
    """Дархости тағйири ҳолат. `expected_version` ҳатмист (optimistic locking)."""

    to_status = serializers.ChoiceField(choices=Unit.Status.choices)
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField()


class BuildingChangeStatusSerializer(serializers.Serializer):
    """Дархости гузариши ҳолати бино. `expected_version` ҳатмист."""

    to_status = serializers.ChoiceField(choices=Building.Status.choices)
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField()


class ArchiveSerializer(serializers.Serializer):
    """Дархости бойгонӣ — сабаб тавсия дода мешавад, version ҳатмист."""

    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField()


class RestoreSerializer(serializers.Serializer):
    """Дархости барқарорсозӣ аз бойгонӣ."""

    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField()


class ReverseSaleSerializer(serializers.Serializer):
    """Дархости бекор кардани фурӯш — сабаб ҳатмист."""

    reason = serializers.CharField(max_length=255)
    contract_id = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    cancellation_reference = serializers.CharField(
        max_length=128, required=False, allow_blank=True, default=""
    )
    approved_by = serializers.CharField(
        max_length=128, required=False, allow_blank=True, default=""
    )
    expected_version = serializers.IntegerField()


class ChangePriceSerializer(serializers.Serializer):
    """Дархости тағйири нарх. Тахфиф метавонад фоизӣ ё маблағи собит бошад."""

    base_price = serializers.DecimalField(
        max_digits=16, decimal_places=2, required=False, allow_null=True
    )
    price_per_m2 = serializers.DecimalField(
        max_digits=14, decimal_places=2, required=False, allow_null=True
    )
    discount_type = serializers.ChoiceField(
        choices=DiscountType.choices, required=False, allow_null=True
    )
    discount_value = serializers.DecimalField(
        max_digits=14, decimal_places=2, required=False, allow_null=True
    )
    #: Майдони таърихӣ — баробари discount_type=percent.
    discount_percent = serializers.DecimalField(
        max_digits=5, decimal_places=2, required=False, allow_null=True
    )
    pricing_area_type = serializers.ChoiceField(
        choices=PricingAreaType.choices, required=False, allow_null=True
    )
    #: Танҳо бо иҷозати `unit.lock_price` қабул мешавад — санҷиш дар service.
    price_locked_until = serializers.DateTimeField(required=False, allow_null=True)
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField()

    def validate(self, attrs):
        fields = (
            "base_price",
            "price_per_m2",
            "discount_type",
            "discount_value",
            "discount_percent",
            "pricing_area_type",
            "price_locked_until",
        )
        if all(attrs.get(f) is None for f in fields):
            raise serializers.ValidationError(
                "Ҳадди ақал як майдони нарх лозим аст (base_price, price_per_m2 ё тахфиф)."
            )
        # ЭЗОҲ: нархи манфӣ ин ҷо санҷида НАМЕШАВАД. Онро `services.change_unit_price`
        # ҳамчун хатои домении `InvalidPrice` (422) бо тафсилот бармегардонад —
        # такрори он ин ҷо ҷавобро ба 400-и камтар маълумотнок табдил медиҳад.
        return attrs


class BulkCreateSerializer(serializers.Serializer):
    mode = serializers.ChoiceField(choices=["preview", "commit"], default="preview")
    building = serializers.UUIDField(required=False, allow_null=True)
    defaults = serializers.DictField(required=False, default=dict)
    items = serializers.ListField(child=serializers.DictField(), allow_empty=False)


class BulkUpdateSerializer(serializers.Serializer):
    mode = serializers.ChoiceField(choices=["preview", "commit"], default="preview")
    unit_ids = serializers.ListField(child=serializers.UUIDField(), required=False, default=list)
    filters = serializers.DictField(required=False, default=dict)
    changes = serializers.DictField()

    def validate(self, attrs):
        if not attrs.get("unit_ids") and not attrs.get("filters"):
            raise serializers.ValidationError("unit_ids ё filters лозим аст.")
        if not attrs.get("changes"):
            raise serializers.ValidationError({"changes": "Ягон майдони тағйир нест."})
        return attrs


class UnitStatusHistorySerializer(serializers.ModelSerializer):
    """Сатри таърихи ҳолат бо контексти пурраи аудит."""

    class Meta:
        model = UnitStatusHistory
        fields = [
            "id",
            "unit",
            "from_status",
            "to_status",
            "reason",
            "source",
            "metadata",
            "actor_role",
            "version_before",
            "version_after",
            "changed_by",
            "created_at",
        ]
        read_only_fields = fields


class UnitPriceHistorySerializer(serializers.ModelSerializer):
    """Сатри таърихи нарх бо ҳамаи ҷуфтҳои old/new.

    UI-и таърих бе ин ҷуфтҳо наметавонад нишон диҳад, ки маҳз чӣ тағйир ёфт —
    бинобар ин ҳамаашон бароварда мешаванд.
    """

    class Meta:
        model = UnitPriceHistory
        fields = [
            "id",
            "unit",
            "currency",
            "old_price_per_m2",
            "new_price_per_m2",
            "old_base_price",
            "new_base_price",
            "old_discount_type",
            "new_discount_type",
            "old_discount_value",
            "new_discount_value",
            "old_discount_amount",
            "new_discount_amount",
            "old_final_price",
            "new_final_price",
            "old_current_price",
            "new_current_price",
            "price_per_m2",
            "discount_percent",
            "reason",
            "source",
            "metadata",
            "actor_role",
            "version_before",
            "version_after",
            "changed_by",
            "created_at",
        ]
        read_only_fields = fields


# --- Import jobs (Phase 2F) --------------------------------------------------
_IMPORT_LIST_FIELDS = [
    "id",
    "kind",
    "project",
    "building",
    "original_filename",
    "status",
    "total_rows",
    "valid_rows",
    "error_rows",
    "created_rows",
    "created_by",
    "created_at",
    "started_at",
    "finished_at",
]


class ImportJobListSerializer(serializers.ModelSerializer):
    class Meta:
        model = ImportJob
        fields = _IMPORT_LIST_FIELDS
        read_only_fields = fields


class ImportJobSerializer(serializers.ModelSerializer):
    class Meta:
        model = ImportJob
        fields = [*_IMPORT_LIST_FIELDS, "content_type", "header_errors", "row_results"]
        read_only_fields = fields


class ImportUploadSerializer(serializers.Serializer):
    file = serializers.FileField()
    building = serializers.UUIDField()
    project = serializers.UUIDField(required=False, allow_null=True)


# --- Unit media & documents (Phase 2G) --------------------------------------
def _presigned_url(file_object) -> str | None:
    if file_object is None:
        return None
    if file_object.status not in (FileObject.Status.READY, FileObject.Status.UPLOADED):
        return None
    return get_storage().presign_download(file_object.object_key)


def _validate_ready_file(file_object):
    if file_object.status not in (FileObject.Status.READY, FileObject.Status.UPLOADED):
        raise serializers.ValidationError({"file": "Файл ҳанӯз омода нест."})
    return file_object


class UnitMediaSerializer(serializers.ModelSerializer):
    original_filename = serializers.CharField(source="file.original_filename", read_only=True)
    content_type = serializers.CharField(source="file.content_type", read_only=True)
    size = serializers.IntegerField(source="file.size", read_only=True)
    url = serializers.SerializerMethodField()

    class Meta:
        model = UnitMedia
        fields = [
            "id",
            "unit",
            "file",
            "kind",
            "title",
            "caption",
            "is_cover",
            "sort_order",
            "original_filename",
            "content_type",
            "size",
            "url",
            "uploaded_by",
            "created_at",
        ]
        read_only_fields = fields

    def get_url(self, obj) -> str | None:
        return _presigned_url(obj.file)


class UnitMediaWriteSerializer(serializers.ModelSerializer):
    unit = ProjectScopedPrimaryKeyRelatedField(model=Unit, project_field="building__project_id")
    file = TenantPrimaryKeyRelatedField(model=FileObject)

    class Meta:
        model = UnitMedia
        fields = ["unit", "file", "kind", "title", "caption", "is_cover", "sort_order"]

    def validate_file(self, value):
        return _validate_ready_file(value)


class UnitDocumentSerializer(serializers.ModelSerializer):
    original_filename = serializers.CharField(source="file.original_filename", read_only=True)
    content_type = serializers.CharField(source="file.content_type", read_only=True)
    size = serializers.IntegerField(source="file.size", read_only=True)

    class Meta:
        model = UnitDocument
        fields = [
            "id",
            "unit",
            "file",
            "doc_type",
            "title",
            "is_confidential",
            "original_filename",
            "content_type",
            "size",
            "uploaded_by",
            "created_at",
        ]
        read_only_fields = fields


class UnitDocumentWriteSerializer(serializers.ModelSerializer):
    unit = ProjectScopedPrimaryKeyRelatedField(model=Unit, project_field="building__project_id")
    file = TenantPrimaryKeyRelatedField(model=FileObject)

    class Meta:
        model = UnitDocument
        fields = ["unit", "file", "doc_type", "title", "is_confidential"]

    def validate_file(self, value):
        return _validate_ready_file(value)


# --- Phase 4.5: танзимоти оммавии квартира (manage API) ----------------------
#
# Ин serializer-ҳо ТАНҲО шакли вурудро (schema) месанҷанд. Ҳеҷ қоидаи корӣ —
# нашр, волидайн, нарх, tenant-scope — ин ҷо НЕСТ: ҳамааш дар
# ``public_services``/``public_bulk`` аст. Ҷавоб низ аз ``dict``-и service
# сохта мешавад, на аз модел, то ягон майдони дохилӣ тасодуфан набарояд.

_PUBLIC_LOCALES = ("tg", "ru", "en")


class UnitPublicTranslationInputSerializer(serializers.Serializer):
    locale = serializers.ChoiceField(choices=_PUBLIC_LOCALES)
    public_title = serializers.CharField(max_length=255)
    short_description = serializers.CharField(max_length=500, allow_blank=True, required=False)


class UnitPublicProfileUpdateSerializer(serializers.Serializer):
    expected_version = serializers.IntegerField(min_value=0)
    public_slug = serializers.SlugField(max_length=120, required=False)
    public_title = serializers.CharField(max_length=255, allow_blank=True, required=False)
    is_featured = serializers.BooleanField(required=False)
    display_order = serializers.IntegerField(min_value=0, max_value=100000, required=False)
    cover_image = serializers.UUIDField(allow_null=True, required=False)
    floor_plan_image = serializers.UUIDField(allow_null=True, required=False)
    show_unit_number = serializers.BooleanField(required=False)
    show_price = serializers.BooleanField(required=False)
    show_price_per_m2 = serializers.BooleanField(required=False)
    show_status = serializers.BooleanField(required=False)
    show_area = serializers.BooleanField(required=False)
    show_floor = serializers.BooleanField(required=False)
    show_project = serializers.BooleanField(required=False)
    show_building = serializers.BooleanField(required=False)
    show_features = serializers.BooleanField(required=False)
    translations = serializers.ListField(
        child=UnitPublicTranslationInputSerializer(),
        max_length=len(_PUBLIC_LOCALES),
        required=False,
    )


class UnitPublicProfileSerializer(serializers.Serializer):
    """Намоиши профил барои dashboard — рӯйхати ошкорои майдонҳо."""

    id = serializers.UUIDField()
    unit = serializers.UUIDField()
    building = serializers.UUIDField()
    project = serializers.UUIDField()
    floor = serializers.UUIDField(allow_null=True)
    public_id = serializers.UUIDField()
    public_slug = serializers.CharField()
    publication_status = serializers.CharField()
    is_public = serializers.BooleanField()
    is_featured = serializers.BooleanField()
    display_order = serializers.IntegerField()
    public_title = serializers.CharField(allow_blank=True)
    cover_image = serializers.UUIDField(allow_null=True)
    floor_plan_image = serializers.UUIDField(allow_null=True)
    show_unit_number = serializers.BooleanField()
    show_price = serializers.BooleanField()
    show_price_per_m2 = serializers.BooleanField()
    show_status = serializers.BooleanField()
    show_area = serializers.BooleanField()
    show_floor = serializers.BooleanField()
    show_project = serializers.BooleanField()
    show_building = serializers.BooleanField()
    show_features = serializers.BooleanField()
    published_at = serializers.DateTimeField(allow_null=True)
    published_by = serializers.UUIDField(allow_null=True)
    row_version = serializers.IntegerField()
    public_status = serializers.CharField()
    translations = serializers.ListField(child=serializers.DictField())


class UnitPublicBulkSerializer(serializers.Serializer):
    """Вуруди ``POST /api/v1/units/public/bulk/``.

    ``unit_ids`` то 500 сатр (ҳадди қарордоди §7) — ҳадди сахтро худи service
    низ бо ``BulkLimitExceeded`` месанҷад, вале ин ҷо буриш пеш аз ҳар кор бо
    базаи додаҳо рӯй медиҳад.
    """

    action = serializers.ChoiceField(
        choices=("publish", "unpublish", "set_visibility", "set_features", "clear_featured")
    )
    mode = serializers.ChoiceField(choices=("preview", "commit"), default="preview")
    unit_ids = serializers.ListField(
        child=serializers.UUIDField(),
        max_length=500,
        required=False,
    )
    visibility = serializers.DictField(child=serializers.BooleanField(), required=False)
    is_featured = serializers.BooleanField(required=False)
    display_order = serializers.IntegerField(min_value=0, max_value=100000, required=False)


class UnitPublicBulkItemSerializer(serializers.Serializer):
    unit = serializers.UUIDField()
    #: Дар ``preview`` объекте, ки ҳанӯз профили оммавӣ надорад, ``null``
    #: мегирад — сатр ҳанӯз вуҷуд надорад ва UUID-и хаёлӣ дода намешавад.
    public_id = serializers.UUIDField(allow_null=True)
    publication_status = serializers.CharField()
    is_featured = serializers.BooleanField()
    changed = serializers.BooleanField()
    valid = serializers.BooleanField()


class UnitPublicBulkResultSerializer(serializers.Serializer):
    mode = serializers.CharField()
    action = serializers.CharField()
    requested = serializers.IntegerField()
    matched = serializers.IntegerField()
    valid = serializers.BooleanField()
    changed = serializers.IntegerField()
    unchanged = serializers.IntegerField()
    # ``errors`` дар ``Serializer`` property-и тайёр дорад, вале metaclass-и DRF
    # майдонҳои эълоншударо аз синф МЕБАРОРАД, бинобар ин ихтилофи runtime нест
    # — танҳо type checker онро намебинад (ҳамон намунаи
    # ``PublicFloorSummarySerializer.label``).
    errors = serializers.ListField(child=serializers.DictField())  # type: ignore[assignment]
    items = UnitPublicBulkItemSerializer(many=True)
