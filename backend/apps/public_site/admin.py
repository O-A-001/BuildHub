"""Django admin-и public_site — танҳо барои қабати дохилӣ/дастгирӣ.

``verification_token`` ин ҷо readonly дида мешавад: маҳз ҳамин роҳи расмии
supportи platform аст, ки token-ро ба соҳиби домейн медиҳад (API онро ҳеҷ гоҳ
намебарорад).
"""

from django.contrib import admin

from .models import (
    CompanyDomain,
    LandingPage,
    LandingPageSection,
    LandingPageSectionTranslation,
    LandingPageTranslation,
    Partner,
    PublicNavigationItem,
    PublicSiteSettings,
    Testimonial,
)
from .models_inquiry import PublicInquiry, PublicReservationRequest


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


@admin.register(LandingPage)
class LandingPageAdmin(admin.ModelAdmin):
    list_display = ["company", "status", "row_version", "published_at"]
    list_filter = ["status"]
    search_fields = ["company__name", "title", "seo_title"]
    raw_id_fields = ["company", "site", "og_image", "published_by", "deleted_by"]
    readonly_fields = ["id", "published_snapshot", "created_at", "updated_at"]


@admin.register(LandingPageTranslation, LandingPageSectionTranslation)
class LandingTranslationAdmin(admin.ModelAdmin):
    list_display = ["__str__", "company", "locale", "row_version"]
    list_filter = ["locale"]
    raw_id_fields = ["company", "deleted_by"]
    readonly_fields = ["id", "created_at", "updated_at"]


@admin.register(LandingPageSection)
class LandingPageSectionAdmin(admin.ModelAdmin):
    list_display = [
        "section_type",
        "company",
        "position",
        "is_enabled",
        "status",
        "row_version",
    ]
    list_filter = ["section_type", "is_enabled", "status"]
    raw_id_fields = [
        "company",
        "landing_page",
        "image",
        "featured_projects",
        "featured_units",
        "testimonials",
        "partners",
        "deleted_by",
    ]
    readonly_fields = ["id", "published_at", "created_at", "updated_at"]


@admin.register(Testimonial)
class TestimonialAdmin(admin.ModelAdmin):
    list_display = ["author_name", "company", "locale", "status", "order"]
    list_filter = ["locale", "status"]
    search_fields = ["author_name", "author_role", "quote", "company__name"]
    raw_id_fields = ["company", "avatar", "deleted_by"]
    readonly_fields = ["id", "created_at", "updated_at"]


@admin.register(Partner)
class PartnerAdmin(admin.ModelAdmin):
    list_display = ["name", "company", "status", "order"]
    list_filter = ["status"]
    search_fields = ["name", "company__name"]
    raw_id_fields = ["company", "logo", "deleted_by"]
    readonly_fields = ["id", "created_at", "updated_at"]


# =============================================================================
# Дархостҳои оммавӣ (P0-4)
# =============================================================================
# *** ЧАРО ADMIN ИЛОВА БАР API ***
#
# API-и идора (``/api/v1/public-site/inquiries/``) роҳи АСОСӢ аст ва dashboard
# маҳз онро истифода мебарад. Вале ду ҷадвал то ин ҷо дар ҳеҷ ҷо дида
# намешуданд — на дар API ва на дар admin — ва дастгирии platform ҳатто
# «оё форма умуман кор мекунад?»-ро санҷида наметавонист. Admin ҳамон
# дарвозаи ОХИРИН аст, ки барои ҳар модели дигари ин апп низ мавҷуд аст.
#
# ҲАМА чиз ``readonly`` аст: дархости меҳмон ҳуҷҷати ВУРУДӢ мебошад ва
# таҳрири матни он аз панели admin маънои сохтакории далелро дошт. Гузариши
# ҳолат ТАНҲО аз ``services_inquiry`` мегузарад (матритса + audit), бинобар ин
# ``has_add_permission``/``has_change_permission`` ошкоро баста мешаванд.
class _PublicRequestAdmin(admin.ModelAdmin):
    list_filter = ["status", "preferred_language"]
    search_fields = ["reference", "full_name", "phone", "email", "company__name"]
    raw_id_fields = ["company", "contact", "lead", "unit_interest", "activity", "processed_by"]
    date_hierarchy = "created_at"
    ordering = ["-created_at"]

    def get_readonly_fields(self, request, obj=None):
        return [field.name for field in self.model._meta.fields]

    def has_add_permission(self, request) -> bool:
        return False

    def has_change_permission(self, request, obj=None) -> bool:
        return False


@admin.register(PublicInquiry)
class PublicInquiryAdmin(_PublicRequestAdmin):
    list_display = ["reference", "company", "status", "topic", "full_name", "created_at"]
    list_filter = [*_PublicRequestAdmin.list_filter, "topic"]


@admin.register(PublicReservationRequest)
class PublicReservationRequestAdmin(_PublicRequestAdmin):
    list_display = ["reference", "company", "status", "unit", "full_name", "created_at"]
    list_filter = [*_PublicRequestAdmin.list_filter, "financing_type"]
    raw_id_fields = [*_PublicRequestAdmin.raw_id_fields, "unit", "opportunity"]
