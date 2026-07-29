"""Танзими панели админ барои луғатҳо ва субъектҳои асосии CRM.

Панел танҳо барои дастгирии дохилист — ҷараёни кории воқеӣ аз API мегузарад,
то иҷозатҳо ва таърих сабт шаванд.
"""

from django.contrib import admin

from .models import (
    ActivityType,
    ContactEmail,
    ContactPhone,
    CRMActivity,
    CRMContact,
    CRMNote,
    DealStage,
    Lead,
    LeadSource,
    LeadStatusHistory,
    LostReason,
    Opportunity,
    OpportunityStageHistory,
    PropertyShowing,
    SalesTeam,
    UnitInterest,
)


@admin.register(LeadSource)
class LeadSourceAdmin(admin.ModelAdmin):
    list_display = ["code", "name", "source_type", "company", "is_active", "sort_order"]
    list_filter = ["source_type", "is_active"]
    search_fields = ["code", "name"]


@admin.register(LostReason)
class LostReasonAdmin(admin.ModelAdmin):
    list_display = ["code", "name", "company", "is_active", "sort_order"]
    list_filter = ["is_active"]
    search_fields = ["code", "name"]


@admin.register(ActivityType)
class ActivityTypeAdmin(admin.ModelAdmin):
    list_display = ["code", "name", "company", "is_active", "sort_order"]
    list_filter = ["code", "is_active"]


@admin.register(DealStage)
class DealStageAdmin(admin.ModelAdmin):
    list_display = ["code", "name", "company", "is_system", "is_closed", "is_active", "sort_order"]
    list_filter = ["is_system", "is_closed", "is_active"]


@admin.register(SalesTeam)
class SalesTeamAdmin(admin.ModelAdmin):
    list_display = ["name", "code", "company", "manager", "is_active"]
    list_filter = ["is_active"]
    search_fields = ["name", "code"]


@admin.register(CRMContact)
class CRMContactAdmin(admin.ModelAdmin):
    list_display = ["display_name", "contact_type", "primary_phone", "email", "company", "is_vip"]
    list_filter = ["contact_type", "is_vip", "is_blacklisted", "is_active"]
    search_fields = ["display_name", "primary_phone", "email", "organization_name"]


@admin.register(ContactPhone)
class ContactPhoneAdmin(admin.ModelAdmin):
    list_display = ["phone_normalized", "phone_type", "contact", "is_primary", "is_verified"]


@admin.register(ContactEmail)
class ContactEmailAdmin(admin.ModelAdmin):
    list_display = ["email_normalized", "email_type", "contact", "is_primary", "is_verified"]


@admin.register(Lead)
class LeadAdmin(admin.ModelAdmin):
    list_display = ["title", "contact", "status", "temperature", "priority", "score", "company"]
    list_filter = ["status", "temperature", "priority"]
    search_fields = ["title"]


@admin.register(Opportunity)
class OpportunityAdmin(admin.ModelAdmin):
    list_display = ["title", "contact", "stage", "status", "estimated_value", "company"]
    list_filter = ["status", "priority"]
    search_fields = ["title", "external_reference"]


@admin.register(UnitInterest)
class UnitInterestAdmin(admin.ModelAdmin):
    list_display = ["unit", "contact", "interest_level", "is_primary", "is_active", "company"]
    list_filter = ["interest_level", "is_primary", "is_active"]


@admin.register(CRMActivity)
class CRMActivityAdmin(admin.ModelAdmin):
    list_display = ["subject", "activity_type", "status", "assigned_to", "scheduled_start"]
    list_filter = ["status", "priority", "is_private"]
    search_fields = ["subject"]


@admin.register(CRMNote)
class CRMNoteAdmin(admin.ModelAdmin):
    list_display = ["id", "contact", "lead", "opportunity", "is_private", "created_at"]
    list_filter = ["is_private"]


@admin.register(PropertyShowing)
class PropertyShowingAdmin(admin.ModelAdmin):
    list_display = ["unit", "contact", "status", "scheduled_start", "assigned_agent"]
    list_filter = ["status"]


@admin.register(LeadStatusHistory)
class LeadStatusHistoryAdmin(admin.ModelAdmin):
    list_display = ["lead", "from_status", "to_status", "source", "changed_by", "created_at"]
    list_filter = ["source"]


@admin.register(OpportunityStageHistory)
class OpportunityStageHistoryAdmin(admin.ModelAdmin):
    list_display = ["opportunity", "from_stage", "to_stage", "source", "changed_by", "created_at"]
    list_filter = ["source"]
