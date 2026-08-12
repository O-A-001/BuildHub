from django.contrib import admin

from .models import Branch, Company
from .models_onboarding import CompanyOnboarding


@admin.register(Company)
class CompanyAdmin(admin.ModelAdmin):
    list_display = ["name", "slug", "status", "base_currency", "created_at"]
    list_filter = ["status", "base_currency", "default_language"]
    search_fields = ["name", "slug", "legal_name", "tax_number"]
    readonly_fields = ["id", "created_at", "updated_at"]


@admin.register(Branch)
class BranchAdmin(admin.ModelAdmin):
    list_display = ["name", "code", "company", "is_head_office", "status"]
    list_filter = ["status", "is_head_office"]
    search_fields = ["name", "code"]
    raw_id_fields = ["company"]
    readonly_fields = ["id", "created_at", "updated_at"]


@admin.register(CompanyOnboarding)
class CompanyOnboardingAdmin(admin.ModelAdmin):
    list_display = ["company", "status", "current_step", "started_at", "completed_at"]
    list_filter = ["status"]
    raw_id_fields = ["company"]
    readonly_fields = ["id", "created_at", "updated_at"]
