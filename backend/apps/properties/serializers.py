from __future__ import annotations

from django.db.models import Q
from rest_framework import serializers

from apps.common.serializers import TenantPrimaryKeyRelatedField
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


# --- Unit -------------------------------------------------------------------
_UNIT_READ_ONLY = [
    "id",
    "status",
    "current_price",
    "archived_at",
    "created_by",
    "updated_by",
    "created_at",
    "updated_at",
    "row_version",
]

# Price fields are settable at creation but frozen on update — changing them
# requires the dedicated unit.change_price endpoint (Phase 2C).
_UNIT_PRICE_FIELDS = ["currency", "price_per_m2", "base_price", "discount_percent"]


class UnitListSerializer(serializers.ModelSerializer):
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
            "status",
            "rooms",
            "floor_number",
            "total_area",
            "currency",
            "base_price",
            "current_price",
            "is_active",
            "archived_at",
            "position",
            "sort_order",
            "row_version",
        ]
        read_only_fields = fields


class UnitSerializer(serializers.ModelSerializer):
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
            "code",
            "label",
            "status",
            "rooms",
            "bathrooms",
            "floor_number",
            "total_area",
            "living_area",
            "kitchen_area",
            "balcony_area",
            "ceiling_height",
            "orientation",
            "view",
            "currency",
            "price_per_m2",
            "base_price",
            "discount_percent",
            "current_price",
            "cover_image",
            "position",
            "sort_order",
            "is_active",
            "archived_at",
            "created_by",
            "updated_by",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = _UNIT_READ_ONLY


class UnitWriteSerializer(serializers.ModelSerializer):
    project = TenantPrimaryKeyRelatedField(model=Project)
    building = TenantPrimaryKeyRelatedField(model=Building)
    block = TenantPrimaryKeyRelatedField(model=Block, required=False, allow_null=True)
    entrance = TenantPrimaryKeyRelatedField(model=Entrance, required=False, allow_null=True)
    floor = TenantPrimaryKeyRelatedField(model=Floor, required=False, allow_null=True)
    unit_type = serializers.PrimaryKeyRelatedField(
        queryset=UnitType.objects.all(), required=False, allow_null=True
    )

    class Meta:
        model = Unit
        fields = [
            "project",
            "building",
            "block",
            "entrance",
            "floor",
            "unit_type",
            "number",
            "code",
            "label",
            "rooms",
            "bathrooms",
            "floor_number",
            "total_area",
            "living_area",
            "kitchen_area",
            "balcony_area",
            "ceiling_height",
            "orientation",
            "view",
            *_UNIT_PRICE_FIELDS,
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
        self.fields["unit_type"].queryset = UnitType.objects.filter(
            Q(company__isnull=True) | Q(company=company)
        )
        # On update, price fields are frozen (see unit.change_price, Phase 2C).
        if self.instance is not None:
            for name in _UNIT_PRICE_FIELDS:
                self.fields[name].read_only = True

    def validate(self, attrs):
        company = _company(self.context)
        inst = self.instance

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
        return attrs

    def create(self, validated_data):
        # `is not None` (not truthiness): a base_price of 0 is a real price and
        # must still produce a current_price.
        if (
            validated_data.get("current_price") is None
            and validated_data.get("base_price") is not None
        ):
            validated_data["current_price"] = services.effective_price(
                validated_data.get("base_price"), validated_data.get("discount_percent")
            )
        return super().create(validated_data)


# --- Unit status / price change (Phase 2C) ----------------------------------
class ChangeStatusSerializer(serializers.Serializer):
    """Дархости тағйири ҳолат. `expected_version` ҳатмист (optimistic locking)."""

    to_status = serializers.ChoiceField(choices=Unit.Status.choices)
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
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField()

    def validate(self, attrs):
        fields = (
            "base_price",
            "price_per_m2",
            "discount_type",
            "discount_value",
            "discount_percent",
        )
        if all(attrs.get(f) is None for f in fields):
            raise serializers.ValidationError(
                "Ҳадди ақал як майдони нарх лозим аст (base_price, price_per_m2 ё тахфиф)."
            )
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
    class Meta:
        model = UnitStatusHistory
        fields = [
            "id",
            "unit",
            "from_status",
            "to_status",
            "reason",
            "changed_by",
            "created_at",
        ]
        read_only_fields = fields


class UnitPriceHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = UnitPriceHistory
        fields = [
            "id",
            "unit",
            "currency",
            "old_base_price",
            "new_base_price",
            "old_current_price",
            "new_current_price",
            "price_per_m2",
            "discount_percent",
            "reason",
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
    unit = TenantPrimaryKeyRelatedField(model=Unit)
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
    unit = TenantPrimaryKeyRelatedField(model=Unit)
    file = TenantPrimaryKeyRelatedField(model=FileObject)

    class Meta:
        model = UnitDocument
        fields = ["unit", "file", "doc_type", "title", "is_confidential"]

    def validate_file(self, value):
        return _validate_ready_file(value)
