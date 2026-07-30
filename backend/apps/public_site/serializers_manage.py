"""Serializer-ҳои manage API-и вебсайти оммавӣ (/api/v1/public-site/).

Танҳо шакли даромад/баромади API — ҲЕҶ мантиқи домен ин ҷо нест (қабати
service). ``verification_token`` дар ҲЕҶ serializer-и ин модул мавҷуд нест —
он ҳеҷ гоҳ ба ҷавоби API намебарояд.

FK-ҳои файлӣ (logo, favicon, ...) ҳамчун UUID қабул мешаванд ва маҳз дар
service ба ``FileObject``-и ҳамин ширкат ҳал мешаванд — то serializer тасодуфан
мавҷудияти файли ширкати дигарро ошкор накунад.
"""

from __future__ import annotations

from rest_framework import serializers

from .models import CompanyDomain, PublicNavigationItem, PublicSiteSettings

# --- Танзимот ------------------------------------------------------------------
#: Майдонҳои хониш — ``row_version`` ҳатман ҳаст (клиент онро ҳамчун
#: ``expected_version`` бармегардонад).
_SETTINGS_READ_FIELDS = (
    "id",
    "row_version",
    "status",
    "is_enabled",
    "published_at",
    "site_name",
    "tagline",
    "description",
    "subdomain",
    "path_slug",
    "contact_phone",
    "contact_email",
    "whatsapp",
    "telegram",
    "instagram",
    "facebook",
    "youtube",
    "address",
    "map_lat",
    "map_lng",
    "primary_color",
    "secondary_color",
    "accent_color",
    "background_color",
    "surface_color",
    "text_color",
    "heading_font",
    "body_font",
    "header_style",
    "footer_style",
    "default_locale",
    "supported_locales",
    "features",
    "feature_projects",
    "feature_apartments",
    "feature_favorites",
    "feature_compare",
    "feature_reservations",
    "feature_mortgage",
    "feature_map",
    "feature_blog",
    "feature_promotions",
    "feature_contact_form",
    "seo_title",
    "seo_description",
    "seo_keywords",
    "robots_index",
    "robots_follow",
    "analytics",
    "logo",
    "logo_dark",
    "favicon",
    "og_image",
    "created_at",
    "updated_at",
)


class PublicSiteSettingsSerializer(serializers.ModelSerializer):
    """Намоиши пурраи танзимот барои manage UI (танҳо хониш)."""

    features = serializers.DictField(child=serializers.BooleanField(), read_only=True)
    # ``read_only`` queryset надорад, бинобар ин параметри generic-ро mypy
    # худаш бароварда наметавонад — annotation-и ошкоро лозим аст.
    logo: serializers.PrimaryKeyRelatedField = serializers.PrimaryKeyRelatedField(read_only=True)
    logo_dark: serializers.PrimaryKeyRelatedField = serializers.PrimaryKeyRelatedField(
        read_only=True
    )
    favicon: serializers.PrimaryKeyRelatedField = serializers.PrimaryKeyRelatedField(read_only=True)
    og_image: serializers.PrimaryKeyRelatedField = serializers.PrimaryKeyRelatedField(
        read_only=True
    )

    class Meta:
        model = PublicSiteSettings
        fields = _SETTINGS_READ_FIELDS
        read_only_fields = _SETTINGS_READ_FIELDS


class PublicSiteSettingsUpdateSerializer(serializers.ModelSerializer):
    """PATCH-и танзимот: ҳамаи майдонҳо ихтиёрӣ, файлҳо — UUID.

    ``subdomain`` ин ҷо БЕ validator-и модел аст: даромад аввал дар service
    normalize мешавад (lowercase) ва баъд ``full_clean`` қоидаҳоро месанҷад —
    вагарна «ACME» пеш аз normalization рад мешуд.
    """

    subdomain = serializers.CharField(max_length=63, required=False, allow_blank=True)
    logo = serializers.UUIDField(required=False, allow_null=True)
    logo_dark = serializers.UUIDField(required=False, allow_null=True)
    favicon = serializers.UUIDField(required=False, allow_null=True)
    og_image = serializers.UUIDField(required=False, allow_null=True)

    class Meta:
        model = PublicSiteSettings
        fields = (
            "site_name",
            "tagline",
            "description",
            "subdomain",
            "path_slug",
            "contact_phone",
            "contact_email",
            "whatsapp",
            "telegram",
            "instagram",
            "facebook",
            "youtube",
            "address",
            "map_lat",
            "map_lng",
            "primary_color",
            "secondary_color",
            "accent_color",
            "background_color",
            "surface_color",
            "text_color",
            "heading_font",
            "body_font",
            "header_style",
            "footer_style",
            "default_locale",
            "supported_locales",
            "is_enabled",
            "feature_projects",
            "feature_apartments",
            "feature_favorites",
            "feature_compare",
            "feature_reservations",
            "feature_mortgage",
            "feature_map",
            "feature_blog",
            "feature_promotions",
            "feature_contact_form",
            "seo_title",
            "seo_description",
            "seo_keywords",
            "robots_index",
            "robots_follow",
            "analytics",
            "logo",
            "logo_dark",
            "favicon",
            "og_image",
        )
        extra_kwargs = {name: {"required": False} for name in fields}


# --- Доменҳо -------------------------------------------------------------------
class CompanyDomainSerializer(serializers.ModelSerializer):
    """Намоиши домейн. ``verification_token`` ҚАСДАН нест."""

    class Meta:
        model = CompanyDomain
        fields = (
            "id",
            "domain",
            "domain_type",
            "status",
            "is_primary",
            "verified_at",
            "created_at",
            "updated_at",
        )
        read_only_fields = fields


class CompanyDomainCreateSerializer(serializers.Serializer):
    """Сохтани домейн — normalization дар service мегузарад."""

    domain = serializers.CharField(max_length=253)
    domain_type = serializers.ChoiceField(
        choices=CompanyDomain.DomainType.choices, default=CompanyDomain.DomainType.CUSTOM
    )
    is_primary = serializers.BooleanField(default=False)


class CompanyDomainUpdateSerializer(serializers.Serializer):
    """Навсозии маҳдуд: primary ва хомӯш/фаъол. ``domain`` тағйирнопазир аст."""

    is_primary = serializers.BooleanField(required=False)
    status = serializers.ChoiceField(
        choices=(
            (CompanyDomain.Status.ACTIVE.value, "Active"),
            (CompanyDomain.Status.DISABLED.value, "Disabled"),
        ),
        required=False,
    )


class CompanyDomainVerifySerializer(serializers.Serializer):
    """Қадами дастии тасдиқ: token-и пешниҳодшуда (дар ҷавоб ҳеҷ гоҳ нест)."""

    token = serializers.CharField(max_length=128, trim_whitespace=True)


# --- Навигатсия ----------------------------------------------------------------
_NAV_READ_FIELDS = (
    "id",
    "label_tg",
    "label_ru",
    "label_en",
    "destination_type",
    "route",
    "external_url",
    "parent",
    "order",
    "is_visible",
    "open_in_new_tab",
    "required_feature",
    "created_at",
    "updated_at",
)


class PublicNavigationItemSerializer(serializers.ModelSerializer):
    """Намоиши банди меню (рӯйхати ҳамвор; иерархия аз ``parent`` барқарор мешавад)."""

    # Номи майдон «parent» атрибути дохилии ``Field.parent``-ро дар сатҳи СИНФ
    # соя мекунад; DRF metaclass онро ба ``_declared_fields`` мекӯчонад ва аз
    # атрибутҳои синф МЕГИРАД, бинобар ин runtime тоза аст — танҳо mypy
    # номувофиқати навъро мебинад.
    parent: serializers.PrimaryKeyRelatedField = serializers.PrimaryKeyRelatedField(  # type: ignore[assignment]
        read_only=True
    )

    class Meta:
        model = PublicNavigationItem
        fields = _NAV_READ_FIELDS
        read_only_fields = _NAV_READ_FIELDS


class PublicNavigationItemWriteSerializer(serializers.Serializer):
    """Сохтан/таҳрири банди меню; қоидаҳои сохторӣ дар ``model.clean``.

    ``parent`` UUID аст ва дар service дар доираи ҲАМОН сайт ҳал мешавад.
    """

    label_tg = serializers.CharField(max_length=100, required=False, allow_blank=True)
    label_ru = serializers.CharField(max_length=100, required=False, allow_blank=True)
    label_en = serializers.CharField(max_length=100, required=False, allow_blank=True)
    destination_type = serializers.ChoiceField(
        choices=PublicNavigationItem.DestinationType.choices, required=False
    )
    route = serializers.CharField(max_length=32, required=False, allow_blank=True)
    external_url = serializers.CharField(max_length=500, required=False, allow_blank=True)
    # Ҳамон ҳолати сояи ``Field.parent`` — ниг. эзоҳи serializer-и хониш.
    parent: serializers.UUIDField = serializers.UUIDField(  # type: ignore[assignment]
        required=False, allow_null=True
    )
    order = serializers.IntegerField(required=False, min_value=0)
    is_visible = serializers.BooleanField(required=False)
    open_in_new_tab = serializers.BooleanField(required=False)
    required_feature = serializers.CharField(max_length=32, required=False, allow_blank=True)
