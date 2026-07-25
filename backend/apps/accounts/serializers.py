"""Serializers for the User (safe output; no PII beyond what the owner sees)."""

from __future__ import annotations

from rest_framework import serializers

from .models import User


class UserSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "phone",
            "first_name",
            "last_name",
            "full_name",
            "preferred_language",
            "timezone",
            "is_active",
            "email_verified_at",
            "phone_verified_at",
            "last_login",
            "created_at",
        ]
        read_only_fields = fields
