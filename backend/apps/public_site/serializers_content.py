"""Serializer-ҳои CMS-и мазмуни оммавӣ (Phase 4.12).

ДУ САРҲАДИ ҶУДО
---------------
1. ``Public*`` — сарҳади БЕНОМ. Ҳар майдон ОШКОРО эълон шудааст (``Serializer``,
   на ``ModelSerializer``): ``ModelSerializer`` ҳангоми илова шудани майдони
   нави модел онро ХОМӮШОНА ба ҷавоби оммавӣ мебарорад, ва маҳз ҳамин тарзи
   ошкоршавии маълумоти дохилӣ аст, ки қарордод манъ мекунад. Тести
   ``test_public_content_public_api.py`` маҷмӯи калидҳоро БАРОБАР месанҷад.
2. ``ContentPage*Write`` — сарҳади dashboard: танҳо валидатсияи ШАКЛ. Ҳар
   қоидаи домен (slug, sanitize, ҳолати нашр) дар ``services_content`` ва дар
   худи модел аст — serializer онҳоро такрор намекунад.
"""

from __future__ import annotations

from rest_framework import serializers

from .models_content import PublicContentPage
from .services_content import CONTENT_TYPES, SORT_CHOICES, TRANSLATION_FIELDS

# =============================================================================
# Сарҳади оммавӣ
# =============================================================================


class PublicContentCategoryRefSerializer(serializers.Serializer):
    """Категорияи корт — ТАНҲО slug ва матни намоён, ҳеҷ ID."""

    slug = serializers.CharField()
    # ``label`` ва ``url`` номҳои атрибути худи ``Field`` ҳастанд; ин ҷо онҳо
    # майдонҳои МАЪЛУМОТанд ва номашон қисми қарордоди сарҳади оммавист —
    # тағйири ном шакли ҷавобро мешикаст.
    label = serializers.CharField(allow_blank=True)  # type: ignore[assignment]


class PublicContentPromoSerializer(serializers.Serializer):
    badge = serializers.CharField(allow_blank=True)
    starts_at = serializers.CharField(allow_null=True)
    ends_at = serializers.CharField(allow_null=True)


class PublicContentBannerSerializer(serializers.Serializer):
    placement = serializers.CharField(allow_blank=True)
    link_url = serializers.CharField(allow_null=True)


class PublicContentCtaSerializer(serializers.Serializer):
    label = serializers.CharField(allow_blank=True)  # type: ignore[assignment]
    url = serializers.CharField(allow_blank=True)


class PublicContentCardSerializer(serializers.Serializer):
    """Корти рӯйхат. ``public_id`` UUID-и ҶУДОГОНА аст, на PK-и дохилӣ."""

    public_id = serializers.CharField()
    slug = serializers.CharField()
    content_type = serializers.CharField()
    title = serializers.CharField(allow_blank=True)
    summary = serializers.CharField(allow_blank=True)
    image = serializers.CharField(allow_null=True)
    image_alt = serializers.CharField(allow_blank=True)
    published_at = serializers.CharField(allow_null=True)
    is_featured = serializers.BooleanField()
    category = PublicContentCategoryRefSerializer(allow_null=True)
    detail_path = serializers.CharField(allow_null=True)
    promo = PublicContentPromoSerializer(allow_null=True)
    banner = PublicContentBannerSerializer(allow_null=True)
    cta = PublicContentCtaSerializer(allow_null=True)


class PublicContentSeoSerializer(serializers.Serializer):
    title = serializers.CharField(allow_blank=True)
    description = serializers.CharField(allow_blank=True)
    og_image = serializers.CharField(allow_null=True)


class PublicContentDetailSerializer(PublicContentCardSerializer):
    """Тафсилот = корт + матни бой + SEO + локалҳои дастрас."""

    body_html = serializers.CharField(allow_blank=True)
    seo = PublicContentSeoSerializer()
    locale = serializers.CharField()
    available_locales = serializers.ListField(child=serializers.CharField())


class PublicContentListSerializer(serializers.Serializer):
    content_type = serializers.CharField()
    locale = serializers.CharField()
    count = serializers.IntegerField()
    page = serializers.IntegerField()
    page_size = serializers.IntegerField()
    total_pages = serializers.IntegerField()
    results = PublicContentCardSerializer(many=True)
    categories = PublicContentCategoryRefSerializer(many=True)


class PublicContentBannerListSerializer(serializers.Serializer):
    results = PublicContentCardSerializer(many=True)


# =============================================================================
# Сарҳади dashboard
# =============================================================================
class StrictSerializer(serializers.Serializer):
    """Serializer-е, ки калиди НОМАЪЛУМро ошкоро рад мекунад.

    DRF пешфарз калиди номаълумро ХОМӮШОНА мепартояд. Барои CMS ин хатарнок
    аст: муштарӣ ``{"status": "published"}`` мефиристад, 200 мегирад ва фикр
    мекунад, ки саҳифа нашр шуд — дар ҳоле ки ҳеҷ чиз нашуд. Хатои возеҳ
    беҳтар аз муваффақияти дурӯғ аст.
    """

    def to_internal_value(self, data):
        """Санҷиш маҳз ин ҷо, на дар ``validate``.

        ``validate()`` ба ҷои маълумоти ХОМ қиматҳои аллакай тозашударо
        мегирад, ва serializer-и лонашуда (``translations``) умуман
        ``initial_data`` надорад. ``to_internal_value`` ягона нуқтаест, ки
        ҳам дар сатҳи боло ва ҳам дар лона dict-и хомро мебинад.
        """
        if isinstance(data, dict):
            unknown = sorted(set(data) - set(self.fields))
            if unknown:
                raise serializers.ValidationError({key: "Майдони номаълум." for key in unknown})
        return super().to_internal_value(data)


class ContentTranslationWriteSerializer(StrictSerializer):
    locale = serializers.ChoiceField(choices=["tg", "ru", "en"])
    title = serializers.CharField(required=False, allow_blank=True, max_length=4000)
    summary = serializers.CharField(required=False, allow_blank=True, max_length=4000)
    #: Матни бой БЕ ҳадди сахти serializer — ҳадди воқеӣ дар ``sanitizer``
    #: (``MAX_INPUT_LENGTH``) аст ва он ҷо хатои фаҳмо медиҳад.
    body_html = serializers.CharField(required=False, allow_blank=True, trim_whitespace=False)
    seo_title = serializers.CharField(required=False, allow_blank=True, max_length=4000)
    seo_description = serializers.CharField(required=False, allow_blank=True, max_length=4000)
    cta_label = serializers.CharField(required=False, allow_blank=True, max_length=4000)
    cta_url = serializers.CharField(required=False, allow_blank=True, max_length=500)
    image_alt = serializers.CharField(required=False, allow_blank=True, max_length=4000)


class ContentPageWriteSerializer(StrictSerializer):
    """Сохтани саҳифа. ``content_type`` танҳо ҳамин ҷо гирифта мешавад."""

    content_type = serializers.ChoiceField(choices=list(CONTENT_TYPES))
    slug = serializers.SlugField(max_length=100)
    category = serializers.UUIDField(required=False, allow_null=True)
    display_order = serializers.IntegerField(required=False, min_value=0, max_value=100_000)
    is_featured = serializers.BooleanField(required=False)
    cover_image = serializers.UUIDField(required=False, allow_null=True)
    og_image = serializers.UUIDField(required=False, allow_null=True)
    publish_at = serializers.DateTimeField(required=False, allow_null=True)
    unpublish_at = serializers.DateTimeField(required=False, allow_null=True)
    promo_starts_at = serializers.DateTimeField(required=False, allow_null=True)
    promo_ends_at = serializers.DateTimeField(required=False, allow_null=True)
    promo_badge = serializers.CharField(required=False, allow_blank=True, max_length=200)
    banner_placement = serializers.ChoiceField(
        choices=list(PublicContentPage.BannerPlacement.values),
        required=False,
        allow_blank=True,
    )
    banner_link_url = serializers.CharField(required=False, allow_blank=True, max_length=500)
    translations = ContentTranslationWriteSerializer(many=True, required=False)


class ContentPageUpdateSerializer(ContentPageWriteSerializer):
    """PATCH: ``content_type`` тағйирнопазир аст ва умуман қабул намешавад.

    ``= None`` дар зерсинф майдонро аз ``_declared_fields`` мебарорад (қоидаи
    худи DRF) — яъне навъи мазмун дар PATCH умуман вуҷуд надорад ва хомӯшона
    нодида гирифта намешавад.
    """

    content_type = None  # type: ignore[assignment]
    slug = serializers.SlugField(max_length=100, required=False)
    expected_version = serializers.IntegerField(required=False, min_value=0)


class ContentCategoryWriteSerializer(StrictSerializer):
    content_type = serializers.ChoiceField(choices=list(CONTENT_TYPES))
    slug = serializers.SlugField(max_length=80)
    name_tg = serializers.CharField(required=False, allow_blank=True, max_length=200)
    name_ru = serializers.CharField(required=False, allow_blank=True, max_length=200)
    name_en = serializers.CharField(required=False, allow_blank=True, max_length=200)
    order = serializers.IntegerField(required=False, min_value=0, max_value=100_000)
    is_active = serializers.BooleanField(required=False)


class ContentCategoryUpdateSerializer(ContentCategoryWriteSerializer):
    content_type = None  # type: ignore[assignment]
    slug = serializers.SlugField(max_length=80, required=False)
    expected_version = serializers.IntegerField(required=False, min_value=0)


class ContentVersionSerializer(StrictSerializer):
    expected_version = serializers.IntegerField(required=False, min_value=0)


class ContentReorderSerializer(StrictSerializer):
    content_type = serializers.ChoiceField(choices=list(CONTENT_TYPES))
    page_ids = serializers.ListField(
        child=serializers.UUIDField(), allow_empty=False, max_length=500
    )


class ContentPreviewTokenSerializer(serializers.Serializer):
    token = serializers.CharField()
    expires_in = serializers.IntegerField()


class ContentTranslationReadSerializer(serializers.Serializer):
    """Тарҷумаи шакли dashboard.

    Майдонҳо ОШКОРО номбар шудаанд; ``_TRANSLATION_FIELDS_GUARD`` поинтар
    кафолат медиҳад, ки ин рӯйхат аз ``services_content.TRANSLATION_FIELDS``
    ақиб намонад — вагарна майдони нави мазмун дар dashboard хомӯшона гум мешуд.
    """

    locale = serializers.CharField()
    row_version = serializers.IntegerField()
    title = serializers.CharField(allow_blank=True)
    summary = serializers.CharField(allow_blank=True)
    body_html = serializers.CharField(allow_blank=True)
    seo_title = serializers.CharField(allow_blank=True)
    seo_description = serializers.CharField(allow_blank=True)
    cta_label = serializers.CharField(allow_blank=True)
    cta_url = serializers.CharField(allow_blank=True)
    image_alt = serializers.CharField(allow_blank=True)


class ContentPageReadSerializer(serializers.Serializer):
    """Шакли dashboard — ошкоро эълоншуда (барои OpenAPI ва тестҳои шакл)."""

    id = serializers.CharField()
    public_id = serializers.CharField()
    content_type = serializers.CharField()
    slug = serializers.CharField()
    status = serializers.CharField()
    category = serializers.CharField(allow_null=True)
    display_order = serializers.IntegerField()
    is_featured = serializers.BooleanField()
    cover_image = serializers.CharField(allow_null=True)
    og_image = serializers.CharField(allow_null=True)
    publish_at = serializers.DateTimeField(allow_null=True)
    unpublish_at = serializers.DateTimeField(allow_null=True)
    published_at = serializers.DateTimeField(allow_null=True)
    promo_starts_at = serializers.DateTimeField(allow_null=True)
    promo_ends_at = serializers.DateTimeField(allow_null=True)
    promo_badge = serializers.CharField(allow_blank=True)
    banner_placement = serializers.CharField(allow_blank=True)
    banner_link_url = serializers.CharField(allow_blank=True)
    row_version = serializers.IntegerField()
    publish_blockers = serializers.ListField(child=serializers.CharField())
    translations = ContentTranslationReadSerializer(many=True)


class ContentCategoryReadSerializer(serializers.Serializer):
    id = serializers.CharField()
    content_type = serializers.CharField()
    slug = serializers.CharField()
    name_tg = serializers.CharField(allow_blank=True)
    name_ru = serializers.CharField(allow_blank=True)
    name_en = serializers.CharField(allow_blank=True)
    order = serializers.IntegerField()
    is_active = serializers.BooleanField()
    row_version = serializers.IntegerField()


#: Муҳофиз: маҷмӯи майдонҳои тарҷумаи dashboard ва домен бояд БАРОБАР бошад.
_TRANSLATION_FIELDS_GUARD = frozenset(ContentTranslationReadSerializer().fields) - {
    "locale",
    "row_version",
}
assert frozenset(TRANSLATION_FIELDS) == _TRANSLATION_FIELDS_GUARD, (
    "ContentTranslationReadSerializer ва services_content.TRANSLATION_FIELDS аз ҳам дур шуданд: "
    f"{sorted(_TRANSLATION_FIELDS_GUARD ^ frozenset(TRANSLATION_FIELDS))}"
)

#: Маҷмӯи КАНОНИКИИ калидҳои корти оммавӣ. Тест онро БАРОБАР месанҷад (``==``,
#: на ``issubset``) — ҳамин рӯйхат қарордоди сарҳад аст.
PUBLIC_CARD_KEYS: frozenset[str] = frozenset(PublicContentCardSerializer().fields)
PUBLIC_DETAIL_KEYS: frozenset[str] = frozenset(PublicContentDetailSerializer().fields)

__all__ = [
    "PUBLIC_CARD_KEYS",
    "PUBLIC_DETAIL_KEYS",
    "SORT_CHOICES",
    "ContentCategoryReadSerializer",
    "ContentCategoryUpdateSerializer",
    "ContentCategoryWriteSerializer",
    "ContentPageReadSerializer",
    "ContentPageUpdateSerializer",
    "ContentPageWriteSerializer",
    "ContentPreviewTokenSerializer",
    "ContentReorderSerializer",
    "ContentVersionSerializer",
    "PublicContentBannerListSerializer",
    "PublicContentCardSerializer",
    "PublicContentDetailSerializer",
    "PublicContentListSerializer",
]
