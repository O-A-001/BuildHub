"""Django admin-и public_site — танҳо барои қабати дохилӣ/дастгирӣ.

``verification_token`` ин ҷо readonly дида мешавад: маҳз ҳамин роҳи расмии
supportи platform аст, ки token-ро ба соҳиби домейн медиҳад (API онро ҳеҷ гоҳ
намебарорад).
"""

from django.contrib import admin

from .models import CompanyDomain, PublicNavigationItem, PublicSiteSettings


@admin.register(PublicSiteSettings)
class PublicSiteSettingsAdmin(admin.ModelAdmin):
    list_display = ["company", "site_name", "status", "is_enabled", "subdomain", "published_at"]
    list_filter = ["status", "is_enabled"]
    search_fields = ["site_name", "subdomain", "path_slug", "company__name"]
    raw_id_fields = ["company", "logo", "logo_dark", "favicon", "og_image"]
    readonly_fields = ["id", "row_version", "published_at", "created_at", "updated_at"]


@admin.register(CompanyDomain)
class CompanyDomainAdmin(admin.ModelAdmin):
    list_display = ["domain", "company", "domain_type", "status", "is_primary", "verified_at"]
    list_filter = ["domain_type", "status", "is_primary"]
    search_fields = ["domain", "company__name"]
    raw_id_fields = ["company", "deleted_by"]
    readonly_fields = ["id", "verification_token", "verified_at", "created_at", "updated_at"]


@admin.register(PublicNavigationItem)
class PublicNavigationItemAdmin(admin.ModelAdmin):
    list_display = ["__str__", "company", "destination_type", "route", "order", "is_visible"]
    list_filter = ["destination_type", "is_visible"]
    search_fields = ["label_tg", "label_ru", "label_en", "route", "external_url"]
    raw_id_fields = ["company", "settings", "parent", "deleted_by"]
    readonly_fields = ["id", "created_at", "updated_at"]
