"""Request/response serializers for auth endpoints (mostly input validation)."""

from __future__ import annotations

from rest_framework import serializers


class LoginSerializer(serializers.Serializer):
    identifier = serializers.CharField(help_text="email ё телефон")
    password = serializers.CharField(style={"input_type": "password"}, trim_whitespace=False)
    totp_code = serializers.CharField(required=False, allow_blank=True)


class RefreshSerializer(serializers.Serializer):
    refresh = serializers.CharField()


class SelectCompanySerializer(serializers.Serializer):
    company_id = serializers.UUIDField()


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(trim_whitespace=False)
    new_password = serializers.CharField(trim_whitespace=False)


class TOTPConfirmSerializer(serializers.Serializer):
    code = serializers.CharField()


class TOTPDisableSerializer(serializers.Serializer):
    password = serializers.CharField(trim_whitespace=False)


class OTPRequestSerializer(serializers.Serializer):
    purpose = serializers.ChoiceField(
        choices=["login", "phone_verification", "password_reset", "invitation"]
    )
    channel = serializers.ChoiceField(choices=["sms", "email"], default="sms")
    target = serializers.CharField()


class OTPVerifySerializer(OTPRequestSerializer):
    code = serializers.CharField()
