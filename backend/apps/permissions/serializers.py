from __future__ import annotations

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from .models import Permission, Role


class PermissionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Permission
        fields = ["code", "module", "action", "description", "risk_level"]
        read_only_fields = fields


class RoleSerializer(serializers.ModelSerializer):
    permissions = serializers.SerializerMethodField()

    class Meta:
        model = Role
        fields = [
            "id",
            "code",
            "name",
            "description",
            "is_system",
            "is_custom",
            "is_active",
            "company",
            "permissions",
            "created_at",
        ]
        read_only_fields = ["id", "is_system", "company", "created_at"]

    #: Рӯйхати кодҳои иҷозати нақш — ду роҳ, вобаста ба он ки prefetch ҳаст ё не.
    #:
    #: 【ЧАРО ДУ РОҲ ВА НА ЯКТО】Ин serializer дар ДУ контексти гуногун кор
    #: мекунад ва барои онҳо ду чизи МУХОЛИФ арзон аст:
    #:
    #: * ``list`` — ``RoleViewSet.get_queryset`` ``prefetch_related(
    #:   "role_permissions__permission")`` дорад. Пештар ин ҷо
    #:   ``values_list("permission__code")`` буд, ки аз менеджери алоқа
    #:   queryset-и НАВ месозад ва ``_prefetched_objects_cache``-ро тамоман
    #:   надида мегузарад — яъне prefetch як query-и беҳуда мешуд ва ҳар
    #:   нақши саҳифа боз як query мегирифт (N+1);
    #: * ``create``/``partial_update`` — ``RoleSerializer(role)`` объекти
    #:   ЯККАи бе prefetch мегирад. Он ҷо ``.all()`` бадтар аст: як query
    #:   барои пайвандҳо ва боз якто ба ҲАР иҷозат (нақш метавонад даҳҳо
    #:   иҷозат дошта бошад), дар ҳоле ки ``values_list`` як ``JOIN``-и ягона
    #:   аст.
    #:
    #: Бинобар ин мавҷудияти кэш ОШКОРО санҷида мешавад. Интихоби як роҳ
    #: барои ҳар ду яке аз ин ду сарҳадро суст мекард.
    @extend_schema_field(serializers.ListField(child=serializers.CharField()))
    def get_permissions(self, obj):
        prefetched = getattr(obj, "_prefetched_objects_cache", None) or {}
        if "role_permissions" in prefetched:
            return [link.permission.code for link in obj.role_permissions.all()]
        return list(obj.role_permissions.values_list("permission__code", flat=True))


class RoleCreateSerializer(serializers.Serializer):
    code = serializers.SlugField(max_length=50)
    name = serializers.CharField(max_length=100)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    permissions = serializers.ListField(child=serializers.CharField(), required=False, default=list)


class RoleUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100, required=False)
    description = serializers.CharField(required=False, allow_blank=True)
    is_active = serializers.BooleanField(required=False)
    permissions = serializers.ListField(child=serializers.CharField(), required=False)
