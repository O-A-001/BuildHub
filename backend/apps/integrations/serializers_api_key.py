"""Serializer-ҳои калиди API (Phase 12, §W0-A).

*** ДУ SERIALIZER-и ҶАВОБ, НА ЯК БО МАЙДОНИ ИХТИЁРӢ ***

``ApiKeySerializer`` майдони ``key`` УМУМАН надорад — на ҳамчун ``None``, на
ҳамчун сатри холӣ. Ин қасдан аст: майдоне, ки «баъзан пур мешавад», рӯзе бо як
``if`` -и хатогӣ дар ``list`` ҳам пур мешуд. ``ApiKeyCreatedSerializer``
(ворисӣ) ягона роҳи баровардани сатри хом аст ва он танҳо дар ду ҷавоб
истифода мешавад: ``POST /api-keys/`` ва ``POST /api-keys/{id}/rotate/``.
"""

from __future__ import annotations

from collections.abc import Collection

from rest_framework import serializers

from .models_api_key import ApiKey
from .scope_registry import API_SCOPE_CODES, API_SCOPES, missing_permissions_for

__all__ = [
    "ApiKeyCreateSerializer",
    "ApiKeyCreatedSerializer",
    "ApiKeySerializer",
    "ScopeDefinitionSerializer",
]


class ScopeDefinitionSerializer(serializers.Serializer):
    """Каталоги scope-ҳо барои UI-и сохтани калид.

    ``required_permissions`` ва ``grantable`` дар §W2-C илова шуданд. Онҳо
    ТАНҲО қулайии UI мебошанд: рӯйхат имкон медиҳад, ки саҳифа доираи
    додашаванда нашавандаро хокистарӣ кунад ва дар назди он бинависад, ки
    кадом иҷозат намерасад — ба ҷои он ки корбар тугмаро занад ва ``422``
    гирад. Дарвозаи ҲАҚИҚӢ ҳамоно дар backend аст
    (``services_api_key.guard_scope_privileges`` ва ``HasApiKeyScope``):
    мизоҷе, ки ин каталогро нодида мегирад, ҳеҷ чиз ба даст намеорад.

    ``grantable`` майдони ҲИСОБШАВАНДА аст ва ба КОРБАРИ ҶОРӢ вобаста —
    бинобар ин он аз ``scope_catalog`` меояд, на аз ``ScopeDefinition``-и
    собити реестр.
    """

    code = serializers.CharField()
    name_key = serializers.CharField()
    description_key = serializers.CharField()
    module = serializers.CharField()
    write = serializers.BooleanField()
    required_permissions = serializers.ListField(child=serializers.CharField())
    grantable = serializers.BooleanField()
    missing_permissions = serializers.ListField(child=serializers.CharField())


class ApiKeySerializer(serializers.ModelSerializer):
    """Ҷавоби ХОНИШ — сирр ин ҷо вуҷуд надорад ва ҳеҷ гоҳ нахоҳад дошт."""

    is_usable = serializers.BooleanField(read_only=True)
    membership_id = serializers.UUIDField(read_only=True)
    created_by_id = serializers.UUIDField(read_only=True)
    rotated_from_id = serializers.UUIDField(read_only=True)

    class Meta:
        model = ApiKey
        fields = [
            "id",
            "name",
            "prefix",
            "scopes",
            "status",
            "is_usable",
            "expires_at",
            "last_used_at",
            "last_used_ip",
            "membership_id",
            "created_by_id",
            "rotated_from_id",
            "revoked_at",
            "revoke_reason",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class ApiKeyCreatedSerializer(ApiKeySerializer):
    """Ҷавоби СОХТАН/РОТАТСИЯ — ягона ҷои баромадани сатри хом.

    ``key`` майдони ҳисобшаванда аст ва аз ``context["raw_key"]`` меояд, на аз
    модел: дар модел чунин майдон умуман вуҷуд надорад, бинобар ин ҳеҷ роҳи
    тасодуфан баровардани он аз ҷои дигар нест.
    """

    key = serializers.SerializerMethodField()

    class Meta(ApiKeySerializer.Meta):
        fields = [*ApiKeySerializer.Meta.fields, "key"]
        read_only_fields = fields

    def get_key(self, obj) -> str:
        return str(self.context.get("raw_key") or "")


class ApiKeyCreateSerializer(serializers.Serializer):
    """Бадани дархости сохтани калид.

    ``scopes`` бо ``ChoiceField`` маҳдуд НАМЕШАВАД: он ``400 validation_error``
    медод, дар ҳоле ки қарордоди §W0-A барои доираи ношинос ``422
    api_scope_unknown`` бо рӯйхати доираҳои эътирофшуда талаб мекунад. Санҷиш
    дар ``services_api_key.validate_scopes`` мемонад — яъне дар ҷои ЯГОНА,
    ки ҳам view ва ҳам ротатсия аз он мегузаранд.
    """

    name = serializers.CharField(max_length=120)
    scopes = serializers.ListField(child=serializers.CharField(), allow_empty=False)
    expires_at = serializers.DateTimeField(required=False, allow_null=True)


class ApiKeyRevokeSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


def scope_catalog(granted_permissions: Collection[str] = ()) -> list[dict]:
    """Реестри scope ҳамчун рӯйхати dict — барои endpoint-и каталог.

    ``granted_permissions`` кодҳои иҷозати корбари ҶОРИСТ (аз
    ``authz.permission_codes``, ЯК бор ҳисобшуда). Пешфарзи он маҷмӯи ХОЛӢ
    аст — яъне бе маълумоти корбар ҳеҷ scope ``grantable`` намешавад. Ин
    fail-closed аст: даъваткунандае, ки иҷозатҳоро додан фаромӯш кард, UI-и
    аз ҳад САХТ мегирад, на аз ҳад нарм.
    """
    catalog: list[dict] = []
    for code in API_SCOPE_CODES:
        definition = API_SCOPES[code]
        _missing_scopes, missing = missing_permissions_for((code,), granted_permissions)
        catalog.append(
            {
                "code": definition.code,
                "name_key": definition.name_key,
                "description_key": definition.description_key,
                "module": definition.module,
                "write": definition.write,
                "required_permissions": list(definition.required_permissions),
                "grantable": not missing,
                "missing_permissions": list(missing),
            }
        )
    return catalog
