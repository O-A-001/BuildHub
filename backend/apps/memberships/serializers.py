from __future__ import annotations

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from .models import Invitation, Membership


class MembershipUserSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    email = serializers.EmailField()
    full_name = serializers.CharField()


class MembershipSerializer(serializers.ModelSerializer):
    user = serializers.SerializerMethodField()
    roles = serializers.SerializerMethodField()

    class Meta:
        model = Membership
        fields = [
            "id",
            "user",
            "branch",
            "status",
            "job_title",
            "roles",
            "joined_at",
            "suspended_at",
            "created_at",
        ]
        read_only_fields = fields

    # Шакли воқеии баргардонидашаванда бо ``MembershipUserSerializer`` мутобиқ
    # аст (id/email/full_name), бинобар ин ҳамон компонент эълон мешавад.
    @extend_schema_field(MembershipUserSerializer)
    def get_user(self, obj):
        return {"id": str(obj.user_id), "email": obj.user.email, "full_name": obj.user.full_name}

    # ``values_list("role__code", flat=True)`` рӯйхати кодҳои сатрӣ медиҳад.
    @extend_schema_field(serializers.ListField(child=serializers.CharField()))
    def get_roles(self, obj):
        return list(obj.membership_roles.values_list("role__code", flat=True))


class InvitationSerializer(serializers.ModelSerializer):
    status = serializers.CharField(read_only=True)

    class Meta:
        model = Invitation
        fields = [
            "id",
            "channel",
            "email",
            "phone",
            "status",
            "intended_roles",
            "expires_at",
            "accepted_at",
            "created_at",
        ]
        read_only_fields = fields


class InvitationCreateSerializer(serializers.Serializer):
    channel = serializers.ChoiceField(choices=["email", "phone"], default="email")
    email = serializers.EmailField(required=False, allow_blank=True)
    phone = serializers.CharField(required=False, allow_blank=True)
    roles = serializers.ListField(child=serializers.CharField(), required=False, default=list)
    ttl_hours = serializers.IntegerField(required=False, min_value=1, max_value=720, default=72)


class InvitationAcceptSerializer(serializers.Serializer):
    token = serializers.CharField()
    first_name = serializers.CharField(required=False, allow_blank=True, default="")
    last_name = serializers.CharField(required=False, allow_blank=True, default="")
    password = serializers.CharField(required=False, allow_blank=True, trim_whitespace=False)


class AssignRolesSerializer(serializers.Serializer):
    roles = serializers.ListField(child=serializers.CharField(), allow_empty=False)
