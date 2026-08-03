from django.contrib import admin

from .models import (
    Block,
    Building,
    Entrance,
    Floor,
    ImportJob,
    Unit,
    UnitDocument,
    UnitMedia,
    UnitPriceHistory,
    UnitPublicProfile,
    UnitPublicTranslation,
    UnitStatusHistory,
    UnitType,
)


@admin.register(Building)
class BuildingAdmin(admin.ModelAdmin):
    list_display = ["name", "code", "project", "status", "is_active", "sort_order"]
    list_filter = ["status", "construction_type", "is_active"]
    search_fields = ["name", "code", "building_number"]
    raw_id_fields = ["company", "project", "cover_image", "created_by", "updated_by"]
    readonly_fields = ["id", "row_version", "created_at", "updated_at", "archived_at"]


@admin.register(Block)
class BlockAdmin(admin.ModelAdmin):
    list_display = ["name", "code", "building", "is_active"]
    search_fields = ["name", "code"]
    raw_id_fields = ["company", "building", "created_by", "updated_by"]
    readonly_fields = ["id", "row_version", "created_at", "updated_at"]


@admin.register(Entrance)
class EntranceAdmin(admin.ModelAdmin):
    list_display = ["code", "building", "block", "is_active"]
    search_fields = ["code", "name"]
    raw_id_fields = ["company", "building", "block", "created_by", "updated_by"]
    readonly_fields = ["id", "row_version", "created_at", "updated_at"]


@admin.register(Floor)
class FloorAdmin(admin.ModelAdmin):
    list_display = ["number", "building", "entrance", "floor_type", "is_active"]
    list_filter = ["floor_type", "is_active"]
    raw_id_fields = ["company", "building", "block", "entrance"]
    readonly_fields = ["id", "row_version", "created_at", "updated_at"]


@admin.register(Unit)
class UnitAdmin(admin.ModelAdmin):
    list_display = ["number", "building", "floor_number", "status", "current_price", "is_active"]
    list_filter = ["status", "rooms", "is_active"]
    search_fields = ["number", "code", "label"]
    raw_id_fields = [
        "company",
        "project",
        "building",
        "block",
        "entrance",
        "floor",
        "unit_type",
        "cover_image",
        "created_by",
        "updated_by",
    ]
    readonly_fields = ["id", "row_version", "created_at", "updated_at", "archived_at"]


@admin.register(UnitStatusHistory)
class UnitStatusHistoryAdmin(admin.ModelAdmin):
    list_display = ["unit", "from_status", "to_status", "changed_by", "created_at"]
    list_filter = ["to_status"]
    raw_id_fields = ["company", "unit", "changed_by"]
    readonly_fields = ["id", "created_at", "updated_at"]


@admin.register(UnitPriceHistory)
class UnitPriceHistoryAdmin(admin.ModelAdmin):
    list_display = ["unit", "old_current_price", "new_current_price", "changed_by", "created_at"]
    raw_id_fields = ["company", "unit", "changed_by"]
    readonly_fields = ["id", "created_at", "updated_at"]


@admin.register(ImportJob)
class ImportJobAdmin(admin.ModelAdmin):
    list_display = ["id", "kind", "status", "building", "total_rows", "created_rows", "created_at"]
    list_filter = ["status", "kind"]
    raw_id_fields = ["company", "project", "building", "created_by"]
    readonly_fields = [
        "id",
        "row_results",
        "header_errors",
        "created_at",
        "updated_at",
        "started_at",
        "finished_at",
    ]


@admin.register(UnitMedia)
class UnitMediaAdmin(admin.ModelAdmin):
    list_display = ["id", "unit", "kind", "is_cover", "sort_order", "created_at"]
    list_filter = ["kind", "is_cover"]
    raw_id_fields = ["company", "unit", "file", "uploaded_by"]
    readonly_fields = ["id", "created_at", "updated_at"]


@admin.register(UnitDocument)
class UnitDocumentAdmin(admin.ModelAdmin):
    list_display = ["id", "unit", "doc_type", "is_confidential", "created_at"]
    list_filter = ["doc_type", "is_confidential"]
    raw_id_fields = ["company", "unit", "file", "uploaded_by"]
    readonly_fields = ["id", "created_at", "updated_at"]


@admin.register(UnitType)
class UnitTypeAdmin(admin.ModelAdmin):
    list_display = ["code", "name", "category", "company", "is_active", "sort_order"]
    list_filter = ["category", "is_active"]
    search_fields = ["code", "name"]
    raw_id_fields = ["company"]


@admin.register(UnitPublicProfile)
class UnitPublicProfileAdmin(admin.ModelAdmin):
    list_display = [
        "public_slug",
        "unit",
        "publication_status",
        "is_public",
        "is_featured",
        "display_order",
        "published_at",
    ]
    list_filter = ["publication_status", "is_public", "is_featured"]
    search_fields = ["public_slug", "public_title"]
    raw_id_fields = ["company", "unit", "cover_image", "floor_plan_image", "published_by"]
    # ``published_snapshot`` танҳо аз ``publish_unit`` навишта мешавад — дасти
    # админ набояд онро тағйир диҳад, вагарна снапшот ба воқеият мувофиқ намеояд.
    readonly_fields = [
        "id",
        "public_id",
        "row_version",
        "published_snapshot",
        "published_at",
        "created_at",
        "updated_at",
    ]


@admin.register(UnitPublicTranslation)
class UnitPublicTranslationAdmin(admin.ModelAdmin):
    list_display = ["profile", "locale", "public_title"]
    list_filter = ["locale"]
    search_fields = ["public_title", "short_description"]
    raw_id_fields = ["profile"]
    readonly_fields = ["id", "created_at", "updated_at"]
