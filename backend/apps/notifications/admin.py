from django.contrib import admin

from .models import DeliveryAttempt, Notification, NotificationPreference


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ["title", "recipient", "company", "type", "status", "created_at"]
    list_filter = ["status", "type"]
    search_fields = ["title", "recipient__email"]
    raw_id_fields = ["company", "recipient"]


@admin.register(NotificationPreference)
class NotificationPreferenceAdmin(admin.ModelAdmin):
    list_display = ["user", "company", "event_type", "in_app_enabled", "email_enabled"]
    raw_id_fields = ["user", "company"]


@admin.register(DeliveryAttempt)
class DeliveryAttemptAdmin(admin.ModelAdmin):
    list_display = ["notification", "channel", "status", "attempt", "sent_at"]
    list_filter = ["channel", "status"]
