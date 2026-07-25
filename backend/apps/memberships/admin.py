from django.contrib import admin

from .models import Invitation, Membership


@admin.register(Membership)
class MembershipAdmin(admin.ModelAdmin):
    list_display = ["user", "company", "status", "job_title", "joined_at"]
    list_filter = ["status"]
    search_fields = ["user__email", "job_title"]
    raw_id_fields = ["user", "company", "branch", "invited_by"]
    readonly_fields = ["id", "created_at", "updated_at"]


@admin.register(Invitation)
class InvitationAdmin(admin.ModelAdmin):
    list_display = ["target_normalized", "company", "channel", "status", "expires_at"]
    list_filter = ["channel"]
    search_fields = ["target_normalized", "email", "phone"]
    raw_id_fields = ["company", "invited_by"]
    # token_hash is a secret-derived value; never expose the raw token.
    readonly_fields = ["id", "token_hash", "created_at", "updated_at", "accepted_at", "revoked_at"]
    exclude = []
