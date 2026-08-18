from django.contrib import admin

from .models import OTPChallenge, TOTPDevice, UserSession


@admin.register(UserSession)
class UserSessionAdmin(admin.ModelAdmin):
    list_display = ["user", "family_id", "is_active", "last_used_at", "revoked_at"]
    list_filter = ["revoke_reason"]
    search_fields = ["user__email"]
    raw_id_fields = ["user", "selected_company"]
    # current_jti is sensitive; keep read-only.
    readonly_fields = [
        "id",
        "family_id",
        "current_jti",
        "user_agent_hash",
        "created_at",
        "updated_at",
    ]


@admin.register(OTPChallenge)
class OTPChallengeAdmin(admin.ModelAdmin):
    list_display = ["target_normalized", "purpose", "channel", "attempt_count", "consumed_at"]
    list_filter = ["purpose", "channel"]
    # code_hash is secret-derived; never expose.
    readonly_fields = ["id", "code_hash", "created_at", "updated_at"]


@admin.register(TOTPDevice)
class TOTPDeviceAdmin(admin.ModelAdmin):
    list_display = ["user", "confirmed", "confirmed_at", "last_used_at"]
    search_fields = ["user__email"]
    raw_id_fields = ["user"]
    # Never expose the encrypted secret or recovery hashes.
    readonly_fields = [
        "id",
        "secret_encrypted",
        "pending_secret_encrypted",
        "recovery_code_hashes",
        "created_at",
        "updated_at",
    ]
