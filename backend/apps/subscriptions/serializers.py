from __future__ import annotations

from rest_framework import serializers

from .models import Subscription


class SubscriptionSerializer(serializers.ModelSerializer):
    is_active = serializers.BooleanField(read_only=True)

    class Meta:
        model = Subscription
        fields = [
            "id",
            "plan_code",
            "status",
            "starts_at",
            "ends_at",
            "trial_ends_at",
            "entitlements",
            "limits",
            "is_active",
            "created_at",
        ]
        read_only_fields = fields
