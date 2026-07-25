from __future__ import annotations

from rest_framework import serializers

from .models import Branch, Company


class CompanySerializer(serializers.ModelSerializer):
    class Meta:
        model = Company
        fields = [
            "id",
            "name",
            "legal_name",
            "slug",
            "status",
            "default_language",
            "timezone",
            "base_currency",
            "registration_number",
            "tax_number",
            "phone",
            "email",
            "website",
            "created_at",
        ]
        read_only_fields = ["id", "slug", "status", "created_at"]


class CompanyUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Company
        fields = [
            "name",
            "legal_name",
            "default_language",
            "timezone",
            "base_currency",
            "registration_number",
            "tax_number",
            "phone",
            "email",
            "website",
        ]


class BranchSerializer(serializers.ModelSerializer):
    class Meta:
        model = Branch
        fields = [
            "id",
            "name",
            "code",
            "address",
            "phone",
            "email",
            "timezone",
            "is_head_office",
            "status",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]
