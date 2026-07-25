from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as DjangoUserAdmin

from .models import User


@admin.register(User)
class UserAdmin(DjangoUserAdmin):
    ordering = ["email"]
    list_display = ["email", "full_name", "is_active", "is_staff", "last_login"]
    list_filter = ["is_active", "is_staff", "is_superuser", "preferred_language"]
    search_fields = ["email", "phone_normalized", "first_name", "last_name"]
    readonly_fields = ["last_login", "created_at", "updated_at", "phone_normalized"]
    fieldsets = (
        (None, {"fields": ("email", "password")}),
        (
            "Personal",
            {
                "fields": (
                    "first_name",
                    "last_name",
                    "phone",
                    "phone_normalized",
                    "preferred_language",
                    "timezone",
                )
            },
        ),
        ("Verification", {"fields": ("email_verified_at", "phone_verified_at")}),
        (
            "Permissions",
            {"fields": ("is_active", "is_staff", "is_superuser", "groups", "user_permissions")},
        ),
        ("Dates", {"fields": ("last_login", "created_at", "updated_at")}),
    )
    add_fieldsets = (
        (
            None,
            {
                "classes": ("wide",),
                "fields": ("email", "password1", "password2", "is_staff", "is_superuser"),
            },
        ),
    )
