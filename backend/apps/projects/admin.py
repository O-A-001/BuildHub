from django.contrib import admin

from .models import (
    ConstructionStage,
    Project,
    ProjectAmenity,
    ProjectPublicDocument,
    ProjectPublicGalleryItem,
    ProjectPublicProfile,
    ProjectPublicTranslation,
)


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


class ProjectPublicTranslationInline(admin.TabularInline):
    model = ProjectPublicTranslation
    extra = 0


@admin.register(ProjectPublicProfile)
class ProjectPublicProfileAdmin(admin.ModelAdmin):
    list_display = [
        "project",
        "public_slug",
        "publication_status",
        "is_featured",
        "published_at",
    ]
    list_filter = ["publication_status", "is_public", "is_featured"]
    search_fields = ["public_slug", "project__name", "project__code"]
    raw_id_fields = [
        "company",
        "project",
        "cover_image",
        "hero_image",
        "og_image",
        "published_by",
    ]
    readonly_fields = ["id", "public_id", "row_version", "created_at", "updated_at"]
    inlines = [ProjectPublicTranslationInline]


admin.site.register(ProjectPublicGalleryItem)
admin.site.register(ProjectAmenity)
admin.site.register(ProjectPublicDocument)
