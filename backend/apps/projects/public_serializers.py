from decimal import Decimal

from rest_framework import serializers


class PublicTranslationInputSerializer(serializers.Serializer):
    locale = serializers.ChoiceField(choices=("tg", "ru", "en"))
    title = serializers.CharField(max_length=255)
    short_description = serializers.CharField(max_length=500, allow_blank=True, required=False)
    full_description = serializers.CharField(max_length=5000, allow_blank=True, required=False)
    location_label = serializers.CharField(max_length=255, allow_blank=True, required=False)
    status_label = serializers.CharField(max_length=120, allow_blank=True, required=False)
    hero_eyebrow = serializers.CharField(max_length=120, allow_blank=True, required=False)
    cta_label = serializers.CharField(max_length=120, allow_blank=True, required=False)
    seo_title = serializers.CharField(max_length=70, allow_blank=True, required=False)
    seo_description = serializers.CharField(max_length=180, allow_blank=True, required=False)
    image_alt = serializers.CharField(max_length=255, allow_blank=True, required=False)


class GalleryInputSerializer(serializers.Serializer):
    id = serializers.UUIDField(required=False)
    file = serializers.UUIDField()
    sort_order = serializers.IntegerField(min_value=0, max_value=1000, required=False)
    caption_tg = serializers.CharField(max_length=255, allow_blank=True, required=False)
    caption_ru = serializers.CharField(max_length=255, allow_blank=True, required=False)
    caption_en = serializers.CharField(max_length=255, allow_blank=True, required=False)
    alt_tg = serializers.CharField(max_length=255, allow_blank=True, required=False)
    alt_ru = serializers.CharField(max_length=255, allow_blank=True, required=False)
    alt_en = serializers.CharField(max_length=255, allow_blank=True, required=False)


class AmenityInputSerializer(serializers.Serializer):
    id = serializers.UUIDField(required=False)
    key = serializers.SlugField(max_length=50)
    icon = serializers.ChoiceField(
        choices=(
            "parking",
            "playground",
            "security",
            "elevator",
            "heating",
            "green",
            "gym",
            "school",
            "shop",
            "cctv",
        )
    )
    category = serializers.CharField(max_length=50, allow_blank=True, required=False)
    title_tg = serializers.CharField(max_length=120)
    title_ru = serializers.CharField(max_length=120, allow_blank=True, required=False)
    title_en = serializers.CharField(max_length=120, allow_blank=True, required=False)
    description_tg = serializers.CharField(max_length=300, allow_blank=True, required=False)
    description_ru = serializers.CharField(max_length=300, allow_blank=True, required=False)
    description_en = serializers.CharField(max_length=300, allow_blank=True, required=False)
    sort_order = serializers.IntegerField(min_value=0, max_value=1000, required=False)
    is_visible = serializers.BooleanField(required=False)


class DocumentInputSerializer(serializers.Serializer):
    id = serializers.UUIDField(required=False)
    file = serializers.UUIDField()
    document_type = serializers.ChoiceField(
        choices=("brochure", "floor_plan", "presentation", "permit_summary", "price_list", "other")
    )
    locale = serializers.ChoiceField(choices=("", "tg", "ru", "en"), required=False)
    title_tg = serializers.CharField(max_length=255)
    title_ru = serializers.CharField(max_length=255, allow_blank=True, required=False)
    title_en = serializers.CharField(max_length=255, allow_blank=True, required=False)
    sort_order = serializers.IntegerField(min_value=0, max_value=1000, required=False)
    is_public = serializers.BooleanField(required=False)


class ProjectPublicProfileUpdateSerializer(serializers.Serializer):
    expected_version = serializers.IntegerField(min_value=0)
    public_slug = serializers.SlugField(max_length=120, required=False)
    is_featured = serializers.BooleanField(required=False)
    display_order = serializers.IntegerField(min_value=0, max_value=100000, required=False)
    cover_image = serializers.UUIDField(allow_null=True, required=False)
    hero_image = serializers.UUIDField(allow_null=True, required=False)
    og_image = serializers.UUIDField(allow_null=True, required=False)
    public_progress = serializers.IntegerField(min_value=0, max_value=100, required=False)
    public_stage = serializers.CharField(max_length=120, allow_blank=True, required=False)
    progress_updated_at = serializers.DateField(allow_null=True, required=False)
    starting_price_override = serializers.DecimalField(
        max_digits=16,
        decimal_places=2,
        min_value=Decimal("0"),
        allow_null=True,
        required=False,
    )
    show_starting_price = serializers.BooleanField(required=False)
    show_available_units = serializers.BooleanField(required=False)
    show_progress = serializers.BooleanField(required=False)
    show_completion_date = serializers.BooleanField(required=False)
    show_location = serializers.BooleanField(required=False)
    show_buildings = serializers.BooleanField(required=False)
    show_documents = serializers.BooleanField(required=False)
    show_amenities = serializers.BooleanField(required=False)
    translations = PublicTranslationInputSerializer(many=True, required=False)
    gallery = serializers.ListField(child=GalleryInputSerializer(), max_length=30, required=False)
    amenities = serializers.ListField(child=AmenityInputSerializer(), max_length=30, required=False)
    documents = serializers.ListField(
        child=DocumentInputSerializer(), max_length=30, required=False
    )


class ExpectedVersionSerializer(serializers.Serializer):
    expected_version = serializers.IntegerField(min_value=0)


class ProjectPreviewResponseSerializer(serializers.Serializer):
    token = serializers.CharField()
    expires_in = serializers.IntegerField()
    url = serializers.CharField()


class ProjectPublicTranslationSerializer(serializers.Serializer):
    locale = serializers.CharField()
    title = serializers.CharField()
    short_description = serializers.CharField()
    full_description = serializers.CharField()
    location_label = serializers.CharField()
    status_label = serializers.CharField()
    hero_eyebrow = serializers.CharField()
    cta_label = serializers.CharField()
    seo_title = serializers.CharField()
    seo_description = serializers.CharField()
    image_alt = serializers.CharField()


class ProjectPublicProfileSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    project = serializers.UUIDField()
    public_id = serializers.UUIDField()
    public_slug = serializers.CharField()
    publication_status = serializers.CharField()
    is_public = serializers.BooleanField()
    is_featured = serializers.BooleanField()
    display_order = serializers.IntegerField()
    cover_image = serializers.UUIDField(allow_null=True)
    hero_image = serializers.UUIDField(allow_null=True)
    og_image = serializers.UUIDField(allow_null=True)
    public_progress = serializers.IntegerField()
    public_stage = serializers.CharField()
    progress_updated_at = serializers.DateField(allow_null=True)
    starting_price_override = serializers.DecimalField(
        max_digits=16, decimal_places=2, allow_null=True
    )
    show_starting_price = serializers.BooleanField()
    show_available_units = serializers.BooleanField()
    show_progress = serializers.BooleanField()
    show_completion_date = serializers.BooleanField()
    show_location = serializers.BooleanField()
    show_buildings = serializers.BooleanField()
    show_documents = serializers.BooleanField()
    show_amenities = serializers.BooleanField()
    published_at = serializers.DateTimeField(allow_null=True)
    published_by = serializers.UUIDField(allow_null=True)
    row_version = serializers.IntegerField()
    translations = ProjectPublicTranslationSerializer(many=True)
    gallery = serializers.ListField(child=serializers.DictField())
    amenities = serializers.ListField(child=serializers.DictField())
    documents = serializers.ListField(child=serializers.DictField())


class PublicProjectCatalogCardSerializer(serializers.Serializer):
    public_id = serializers.UUIDField()
    slug = serializers.CharField()
    title = serializers.CharField()
    short_description = serializers.CharField()
    location = serializers.CharField()
    city = serializers.CharField()
    status = serializers.CharField()
    progress = serializers.IntegerField(allow_null=True)
    completion_date = serializers.DateField(allow_null=True)
    starting_price = serializers.DecimalField(max_digits=16, decimal_places=2, allow_null=True)
    currency = serializers.CharField()
    available_units = serializers.IntegerField()
    buildings_count = serializers.IntegerField()
    is_featured = serializers.BooleanField()
    image = serializers.CharField(allow_null=True)
    image_alt = serializers.CharField()
    detail_path = serializers.CharField()


class PublicProjectCatalogSerializer(serializers.Serializer):
    count = serializers.IntegerField()
    page = serializers.IntegerField()
    page_size = serializers.IntegerField()
    total_pages = serializers.IntegerField()
    next = serializers.CharField(allow_null=True)
    previous = serializers.CharField(allow_null=True)
    applied_filters = serializers.DictField()
    filter_options = serializers.DictField()
    results = PublicProjectCatalogCardSerializer(many=True)


class PublicProjectStatisticsSerializer(serializers.Serializer):
    """Ҷамъбасти саҳифаи лоиҳа — ҳамон сабаби ``PublicBuildingStatisticsSerializer``.

    *** ЧАРО `DictField` НЕСТ ***
    ``DictField`` фарзанди ``_UnvalidatedField`` дорад, бинобар ин ``Decimal``
    бетағйир мегузарад ва ``JSONEncoder``-и DRF онро ``float(obj)`` мекунад.
    Дар натиҷа ин блок ``650000.0``-и ададӣ медод, дар ҳоле ки қарордоди §4
    «пул ҳамеша сатри Decimal» аст ва frontend онро ``string | null`` эълон
    кардааст. Дар ҳудуди майдон (``max_digits=16``) ин талафоти дақиқӣ низ
    медиҳад: ``Decimal("99999999999999.99")`` дар JSON ``…98`` мешавад.
    """

    buildings = serializers.IntegerField()
    apartments = serializers.IntegerField()
    available_units = serializers.IntegerField()
    reserved_units = serializers.IntegerField()
    sold_units = serializers.IntegerField()
    land_area = serializers.DecimalField(max_digits=14, decimal_places=2, allow_null=True)
    building_area = serializers.DecimalField(max_digits=14, decimal_places=2, allow_null=True)


class PublicProjectApartmentSummarySerializer(serializers.Serializer):
    """Ҷамъбасти квартираҳои лоиҳа — ҳамон сабаб, ҳамон қоидаи пул."""

    total = serializers.IntegerField()
    available = serializers.IntegerField()
    reserved = serializers.IntegerField()
    sold = serializers.IntegerField()
    by_rooms = serializers.ListField(child=serializers.DictField())
    minimum_area = serializers.DecimalField(max_digits=12, decimal_places=2, allow_null=True)
    maximum_area = serializers.DecimalField(max_digits=12, decimal_places=2, allow_null=True)
    starting_price = serializers.DecimalField(max_digits=16, decimal_places=2, allow_null=True)


class PublicProjectDetailSerializer(serializers.Serializer):
    public_id = serializers.UUIDField()
    slug = serializers.CharField()
    title = serializers.CharField()
    short_description = serializers.CharField()
    full_description = serializers.CharField()
    location = serializers.DictField()
    status = serializers.CharField()
    progress = serializers.DictField()
    completion_date = serializers.DateField(allow_null=True)
    starting_price = serializers.DecimalField(max_digits=16, decimal_places=2, allow_null=True)
    currency = serializers.CharField()
    available_units = serializers.IntegerField()
    image = serializers.CharField(allow_null=True)
    image_alt = serializers.CharField()
    gallery = serializers.ListField(child=serializers.DictField())
    statistics = PublicProjectStatisticsSerializer()
    buildings = serializers.ListField(child=serializers.DictField())
    apartment_summary = PublicProjectApartmentSummarySerializer()
    amenities = serializers.ListField(child=serializers.DictField())
    documents = serializers.ListField(child=serializers.DictField())
    related_projects = PublicProjectCatalogCardSerializer(many=True)
    seo = serializers.DictField()
    cta = serializers.DictField()
    updated_at = serializers.DateTimeField()
