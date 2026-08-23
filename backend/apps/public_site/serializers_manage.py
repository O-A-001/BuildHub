"""Serializer-ҳои manage API-и вебсайти оммавӣ (/api/v1/public-site/).

Танҳо шакли даромад/баромади API — ҲЕҶ мантиқи домен ин ҷо нест (қабати
service). Токени тасдиқи домен ҳамчун ҚИСМИ дастури DNS бармегардад
(``dns_instructions``): бе он корбар сабти TXT сохта наметавонад ва тасдиқ
имконнопазир мешавад. Матни худи дастур дар ``dns_check`` сохта мешавад.

FK-ҳои файлӣ (logo, favicon, ...) ҳамчун UUID қабул мешаванд ва маҳз дар
service ба ``FileObject``-и ҳамин ширкат ҳал мешаванд — то serializer тасодуфан
мавҷудияти файли ширкати дигарро ошкор накунад.
"""

from __future__ import annotations

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.common import exceptions as err

from . import dns_check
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

    #: ``expected_version`` майдони ин serializer НЕСТ — онро
    #: ``LockedVersionMixin.get_expected_version()`` мустақиман аз
    #: ``request.data`` мехонад. Вале он дар ҲАМОН бадан меояд, бинобар ин
    #: санҷиши «майдони номаълум» бояд онро иҷозат диҳад.
    _ALLOWED_EXTRA_KEYS = frozenset({"expected_version"})

    subdomain = serializers.CharField(max_length=63, required=False, allow_blank=True)
    #: ``path_slug`` низ БЕ validator-и uniqueness-и DRF: serializer дар view
    #: бе ``instance`` сохта мешавад, пас validator сатри ҶОРИРО аз худаш
    #: истисно карда наметавонист ва ҳар PATCH бо slug-и бетағйир 400 «алакай
    #: вуҷуд дорад» мегирифт. Ягонагиро ``full_clean`` дар service месанҷад —
    #: он ``pk``-и худи сатрро дуруст истисно мекунад.
    path_slug = serializers.SlugField(max_length=63, required=False, allow_blank=True)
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

    def validate(self, attrs):
        """Майдони НОМАЪЛУМ рад мешавад, на хомӯшона партофта.

        *** ХАТОИ ВОҚЕӢ, КИ ИН САНҶИШ МЕБАНДАД ***

        `features` дар serializer-и ХОНИШ майдони ҳақиқист, вале `read_only`
        аст; майдонҳои НАВИШТАН бошанд `feature_projects`,
        `feature_apartments` ва ғайра мебошанд. Дар стеки зинда чунин чен
        шуд::

            PATCH /public-site/settings/
            {"features": {"projects": true, "apartments": true}, "tagline": "…"}
            -> 200

            GET /public-site/settings/
            -> "feature_projects": false, "feature_apartments": false

        Яъне `tagline` навишта шуд, `features` ба хомӯшӣ партофта шуд, ва
        ҷавоб `200` буд. Оператор мутмаин мешавад, ки бахшҳои сайтро фаъол
        кард — вале сайт онҳоро нишон намедиҳад, ва ҳеҷ чиз инро намегӯяд.

        Дар боқимондаи API қарордодҳо сахтанд (`services_wbs`,
        `services_imports` ҳамин корро мекунанд) — пас ин ҷо дом буд, на
        қоида.
        """
        unknown = set(getattr(self, "initial_data", None) or {}) - set(self.fields)
        unknown -= self._ALLOWED_EXTRA_KEYS
        if unknown:
            raise err.ValidationError(
                "Майдони номаълум.",
                details={"fields": sorted(unknown), "reason": "unknown_field"},
            )
        return super().validate(attrs)


class CompanyDomainSerializer(serializers.ModelSerializer):
    """Намоиши домейн бо натиҷаи санҷиш ва дастури DNS.

    ``dns_instructions`` токенро дар бар мегирад ва ин ҚАСДАН аст: бе он
    корбар сабти TXT сохта наметавонад ва тасдиқ умуман имконнопазир аст.
    Дастрасӣ бо иҷозати ``public_site.manage_domain`` ва доираи tenant
    маҳдуд мешавад (домени ширкати бегона → 404, на ҷавоби холӣ).

    Худи майдони ``verification_token`` ҷудо БАРОВАРДА НАМЕШАВАД: як шакли
    ягона (сатри пурраи сабт) камтар имкони хатои корбар медиҳад.
    """

    dns_instructions = serializers.SerializerMethodField()

    class Meta:
        model = CompanyDomain
        fields = (
            "id",
            "domain",
            "domain_type",
            "status",
            "is_primary",
            "verified_at",
            "failure_reason",
            "last_checked_at",
            "check_attempts",
            "tls_status",
            "tls_checked_at",
            "dns_instructions",
            "created_at",
            "updated_at",
        )
        read_only_fields = fields

    @extend_schema_field(
        {
            "type": "object",
            "nullable": True,
            "properties": {
                "txt_record_type": {"type": "string"},
                "txt_record_name": {"type": "string"},
                "txt_record_value": {"type": "string"},
                "target_record_type": {"type": "string"},
                "target_record_name": {"type": "string"},
                "target_record_value": {"type": "string"},
                "apex_requires_a_record": {"type": "boolean"},
            },
        }
    )
    def get_dns_instructions(self, obj: CompanyDomain) -> dict[str, object] | None:
        """Дастури DNS аз ``dns_check`` — нусхаи дуюми ин матн вуҷуд надорад."""
        return dns_check.build_instructions(obj)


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


# ``CompanyDomainVerifySerializer`` БАРДОШТА ШУД: тасдиқ дигар ҳеҷ вуруд
# намегирад. Он майдони ҳатмии ``token`` дошт, ки корбар ҳеҷ гоҳ гирифта
# наметавонист — бинобар ин ҳар зеркунии тугма 400 медод. Ҳоло исбот аз
# зонаи DNS хонда мешавад ва бадани дархост зиёдатист.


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
