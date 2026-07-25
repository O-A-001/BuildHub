from django.contrib import admin

from .models import Block, Building, Entrance, Floor, Unit, UnitType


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


@admin.register(UnitType)
class UnitTypeAdmin(admin.ModelAdmin):
    list_display = ["code", "name", "category", "company", "is_active", "sort_order"]
    list_filter = ["category", "is_active"]
    search_fields = ["code", "name"]
    raw_id_fields = ["company"]
