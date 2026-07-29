from __future__ import annotations

from rest_framework import serializers

from .models import Notification, NotificationPreference


class NotificationSerializer(serializers.ModelSerializer):
    is_read = serializers.BooleanField(read_only=True)

    class Meta:
        model = Notification
        fields = [
            "id",
            "type",
            "title",
            "body",
            "data",
            "status",
            "is_read",
            "read_at",
            "created_at",
        ]
        read_only_fields = fields


class NotificationPreferenceSerializer(serializers.ModelSerializer):
    class Meta:
        model = NotificationPreference
        fields = [
            "id",
            "event_type",
            "in_app_enabled",
            "email_enabled",
            "sms_enabled",
        ]
        read_only_fields = ["id"]


class PreferenceUpsertSerializer(serializers.Serializer):
    event_type = serializers.CharField(max_length=80)
    in_app_enabled = serializers.BooleanField(required=False, default=True)
    email_enabled = serializers.BooleanField(required=False, default=True)
    sms_enabled = serializers.BooleanField(required=False, default=False)


class WsTicketSerializer(serializers.Serializer):
    """Ҷавоби ``POST /notifications/ws-ticket/`` — ticket-и якдафъаинаи WS."""

    ticket = serializers.CharField(read_only=True)
    expires_in = serializers.IntegerField(read_only=True)
