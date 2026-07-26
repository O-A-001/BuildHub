from django.contrib import admin

from .models import ConstructionStage, Project


@admin.register(Project)
class ProjectAdmin(admin.ModelAdmin):
    list_display = ["name", "code", "company", "status", "project_type", "city", "created_at"]
    list_filter = ["status", "project_type"]
    search_fields = ["name", "code", "city"]
    raw_id_fields = ["company", "cover_image", "created_by", "updated_by"]
    readonly_fields = ["id", "row_version", "created_at", "updated_at", "archived_at"]


@admin.register(ConstructionStage)
class ConstructionStageAdmin(admin.ModelAdmin):
    list_display = ["project", "sequence", "name", "status", "progress_percent"]
    list_filter = ["status"]
    search_fields = ["name", "code"]
    raw_id_fields = ["company", "project", "responsible_user"]
    readonly_fields = ["id", "row_version", "created_at", "updated_at"]
