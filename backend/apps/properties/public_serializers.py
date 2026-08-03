"""Explicit allow-list serializers for public buildings and floors."""

from __future__ import annotations

from rest_framework import serializers

LOCALES = ("tg", "ru", "en")


class BuildingTranslationInputSerializer(serializers.Serializer):
    locale = serializers.ChoiceField(choices=LOCALES)
    title = serializers.CharField(max_length=255)
    short_description = serializers.CharField(max_length=500, allow_blank=True, required=False)
    full_description = serializers.CharField(allow_blank=True, required=False)
    public_location = serializers.CharField(max_length=255, allow_blank=True, required=False)
    stage_label = serializers.CharField(max_length=120, allow_blank=True, required=False)
    status_label = serializers.CharField(max_length=120, allow_blank=True, required=False)
    cta_label = serializers.CharField(max_length=120, allow_blank=True, required=False)
    seo_title = serializers.CharField(max_length=70, allow_blank=True, required=False)
    seo_description = serializers.CharField(max_length=180, allow_blank=True, required=False)
    image_alt = serializers.CharField(max_length=255, allow_blank=True, required=False)


class BuildingGalleryInputSerializer(serializers.Serializer):
    id = serializers.UUIDField(required=False)
    file = serializers.UUIDField()
    sort_order = serializers.IntegerField(min_value=0, max_value=1000, required=False)
    caption_tg = serializers.CharField(max_length=255, allow_blank=True, required=False)
    caption_ru = serializers.CharField(max_length=255, allow_blank=True, required=False)
    caption_en = serializers.CharField(max_length=255, allow_blank=True, required=False)
    alt_tg = serializers.CharField(max_length=255, allow_blank=True, required=False)
    alt_ru = serializers.CharField(max_length=255, allow_blank=True, required=False)
    alt_en = serializers.CharField(max_length=255, allow_blank=True, required=False)


class BuildingAmenityInputSerializer(serializers.Serializer):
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
            "accessibility",
            "storage",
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


class BuildingDocumentInputSerializer(serializers.Serializer):
    id = serializers.UUIDField(required=False)
    file = serializers.UUIDField()
    document_type = serializers.ChoiceField(
        choices=(
            "brochure",
            "building_plan",
            "technical_overview",
            "permit_summary",
            "price_list",
            "presentation",
            "other",
        )
    )
    locale = serializers.ChoiceField(choices=("", *LOCALES), required=False)
    title_tg = serializers.CharField(max_length=255)
    title_ru = serializers.CharField(max_length=255, allow_blank=True, required=False)
    title_en = serializers.CharField(max_length=255, allow_blank=True, required=False)
    sort_order = serializers.IntegerField(min_value=0, max_value=1000, required=False)
    is_public = serializers.BooleanField(required=False)


class FloorTranslationInputSerializer(serializers.Serializer):
    locale = serializers.ChoiceField(choices=LOCALES)
    public_label = serializers.CharField(max_length=120)
    plan_alt = serializers.CharField(max_length=255, allow_blank=True, required=False)
    seo_title = serializers.CharField(max_length=70, allow_blank=True, required=False)
    seo_description = serializers.CharField(max_length=180, allow_blank=True, required=False)


class FloorProfileInputSerializer(serializers.Serializer):
    floor = serializers.UUIDField()
    expected_version = serializers.IntegerField(min_value=0, required=False)
    public_identifier = serializers.SlugField(max_length=80, required=False)
    is_visible = serializers.BooleanField(required=False)
    display_order = serializers.IntegerField(min_value=-1000, max_value=10000, required=False)
    plan_image = serializers.UUIDField(allow_null=True, required=False)
    show_unit_numbers = serializers.BooleanField(required=False)
    show_prices = serializers.BooleanField(required=False)
    show_statuses = serializers.BooleanField(required=False)
    show_areas = serializers.BooleanField(required=False)
    translations = FloorTranslationInputSerializer(many=True, required=False)


class BuildingPublicProfileUpdateSerializer(serializers.Serializer):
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
    show_progress = serializers.BooleanField(required=False)
    show_completion_date = serializers.BooleanField(required=False)
    show_floors = serializers.BooleanField(required=False)
    show_available_units = serializers.BooleanField(required=False)
    show_prices = serializers.BooleanField(required=False)
    show_documents = serializers.BooleanField(required=False)
    show_amenities = serializers.BooleanField(required=False)
    translations = BuildingTranslationInputSerializer(many=True, required=False)
    gallery = serializers.ListField(
        child=BuildingGalleryInputSerializer(), max_length=40, required=False
    )
    amenities = serializers.ListField(
        child=BuildingAmenityInputSerializer(), max_length=40, required=False
    )
    documents = serializers.ListField(
        child=BuildingDocumentInputSerializer(), max_length=40, required=False
    )
    floors = serializers.ListField(
        child=FloorProfileInputSerializer(), max_length=120, required=False
    )


class FloorPublicProfileUpdateSerializer(serializers.Serializer):
    expected_version = serializers.IntegerField(min_value=0)
    public_identifier = serializers.SlugField(max_length=80, required=False)
    is_visible = serializers.BooleanField(required=False)
    display_order = serializers.IntegerField(min_value=-1000, max_value=10000, required=False)
    plan_image = serializers.UUIDField(allow_null=True, required=False)
    show_unit_numbers = serializers.BooleanField(required=False)
    show_prices = serializers.BooleanField(required=False)
    show_statuses = serializers.BooleanField(required=False)
    show_areas = serializers.BooleanField(required=False)
    translations = FloorTranslationInputSerializer(many=True, required=False)


class PropertyPublicExpectedVersionSerializer(serializers.Serializer):
    expected_version = serializers.IntegerField(min_value=0)


class FloorReorderItemSerializer(serializers.Serializer):
    floor = serializers.UUIDField()
    expected_version = serializers.IntegerField(min_value=0)
    display_order = serializers.IntegerField(min_value=-1000, max_value=10000)


class FloorReorderSerializer(serializers.Serializer):
    items = serializers.ListField(child=FloorReorderItemSerializer(), min_length=1, max_length=120)


class FloorBulkItemSerializer(serializers.Serializer):
    floor = serializers.UUIDField()
    expected_version = serializers.IntegerField(min_value=0)


class FloorBulkSerializer(serializers.Serializer):
    action = serializers.ChoiceField(choices=("publish", "hide"))
    items = serializers.ListField(
        child=FloorBulkItemSerializer(),
        min_length=1,
        max_length=120,
    )


class PreviewResponseSerializer(serializers.Serializer):
    token = serializers.CharField()
    expires_in = serializers.IntegerField()
    url = serializers.CharField()


class BuildingPublicProfileSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    building = serializers.UUIDField()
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
    show_progress = serializers.BooleanField()
    show_completion_date = serializers.BooleanField()
    show_floors = serializers.BooleanField()
    show_available_units = serializers.BooleanField()
    show_prices = serializers.BooleanField()
    show_documents = serializers.BooleanField()
    show_amenities = serializers.BooleanField()
    published_at = serializers.DateTimeField(allow_null=True)
    published_by = serializers.UUIDField(allow_null=True)
    row_version = serializers.IntegerField()
    translations = serializers.ListField(child=serializers.DictField())
    gallery = serializers.ListField(child=serializers.DictField())
    amenities = serializers.ListField(child=serializers.DictField())
    documents = serializers.ListField(child=serializers.DictField())
    floors = serializers.ListField(child=serializers.DictField())


class FloorPublicProfileSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    floor = serializers.UUIDField()
    building = serializers.UUIDField()
    public_id = serializers.UUIDField()
    public_identifier = serializers.CharField()
    number = serializers.IntegerField()
    floor_type = serializers.CharField()
    is_visible = serializers.BooleanField()
    display_order = serializers.IntegerField()
    plan_image = serializers.UUIDField(allow_null=True)
    show_unit_numbers = serializers.BooleanField()
    show_prices = serializers.BooleanField()
    show_statuses = serializers.BooleanField()
    show_areas = serializers.BooleanField()
    publication_status = serializers.CharField()
    published_at = serializers.DateTimeField(allow_null=True)
    row_version = serializers.IntegerField()
    translations = serializers.ListField(child=serializers.DictField())


class PublicBuildingCardSerializer(serializers.Serializer):
    public_id = serializers.UUIDField()
    slug = serializers.CharField()
    project_slug = serializers.CharField()
    title = serializers.CharField()
    code = serializers.CharField()
    status = serializers.CharField()
    progress = serializers.IntegerField(allow_null=True)
    completion_date = serializers.DateField(allow_null=True)
    floors_count = serializers.IntegerField()
    apartments_count = serializers.IntegerField()
    available_units = serializers.IntegerField()
    starting_price = serializers.DecimalField(max_digits=16, decimal_places=2, allow_null=True)
    currency = serializers.CharField()
    image = serializers.CharField(allow_null=True)
    image_alt = serializers.CharField()
    detail_path = serializers.CharField()


class PublicBuildingListSerializer(serializers.Serializer):
    count = serializers.IntegerField()
    results = PublicBuildingCardSerializer(many=True)


class PublicFloorSummarySerializer(serializers.Serializer):
    public_id = serializers.UUIDField()
    identifier = serializers.CharField()
    label = serializers.CharField()  # type: ignore[assignment]
    number = serializers.IntegerField()
    floor_type = serializers.CharField()
    display_order = serializers.IntegerField()
    units_count = serializers.IntegerField()
    available_units = serializers.IntegerField()
    detail_path = serializers.CharField()


class PublicFloorListSerializer(serializers.Serializer):
    count = serializers.IntegerField()
    results = PublicFloorSummarySerializer(many=True)


class PublicUnitPreviewSerializer(serializers.Serializer):
    public_identifier = serializers.CharField()
    number = serializers.CharField(allow_null=True)
    rooms = serializers.IntegerField()
    total_area = serializers.DecimalField(max_digits=12, decimal_places=2, allow_null=True)
    living_area = serializers.DecimalField(max_digits=12, decimal_places=2, allow_null=True)
    status = serializers.CharField()
    status_label = serializers.CharField()
    price = serializers.DecimalField(max_digits=16, decimal_places=2, allow_null=True)
    currency = serializers.CharField()
    layout = serializers.CharField()
    orientation = serializers.CharField()
    image = serializers.CharField(allow_null=True)


class PublicFloorStatisticsSerializer(serializers.Serializer):
    """Ҷамъбасти ошёна — ҲАР майдон ошкоро эълоншуда.

    Пеш аз ин ин ҷо ``serializers.DictField()`` буд. Фарзанди пешфарзи он
    ``_UnvalidatedField`` аст, бинобар ин ``Decimal`` БЕТАҒЙИР мегузашт ва
    ``JSONEncoder``-и DRF онро ``float(obj)`` мекард: ``"starting_price":
    300000.0`` дар ҳоле ки ҳамаи роҳҳои дигар сатр медиҳанд ва frontend
    ``string | null`` эълон кардааст. Дар ҳудуди майдон ин талафоти дақиқӣ
    ҳам медод: ``Decimal("99999999999999.99")`` дар JSON ``99999999999999.98``
    мешуд. ``DecimalField`` пулро ҳамеша ҳамчун сатри Decimal мебарорад.
    """

    units = serializers.IntegerField()
    available_units = serializers.IntegerField()
    reserved_units = serializers.IntegerField()
    sold_units = serializers.IntegerField()
    not_available_units = serializers.IntegerField()
    by_rooms = serializers.ListField(child=serializers.DictField())
    minimum_area = serializers.DecimalField(max_digits=12, decimal_places=2, allow_null=True)
    maximum_area = serializers.DecimalField(max_digits=12, decimal_places=2, allow_null=True)
    starting_price = serializers.DecimalField(max_digits=16, decimal_places=2, allow_null=True)


class PublicBuildingStatisticsSerializer(serializers.Serializer):
    """Ҷамъбасти бино — ҳамон сабаби ``PublicFloorStatisticsSerializer``.

    Саҳифаи бино тамоми ин dict-ро ҳамчун ``<dl>`` render мекунад ва ба ҳар
    калид барчаспи худро мегузорад, бинобар ин ҳар қимати ин ҷо БЕВОСИТА ба
    меҳмон мерасад — ҳеҷ майдони «дохилӣ» ин ҷо буда наметавонад.
    """

    floors = serializers.IntegerField()
    apartments = serializers.IntegerField()
    available_units = serializers.IntegerField()
    reserved_units = serializers.IntegerField()
    sold_units = serializers.IntegerField()
    not_available_units = serializers.IntegerField()
    minimum_area = serializers.DecimalField(max_digits=12, decimal_places=2, allow_null=True)
    maximum_area = serializers.DecimalField(max_digits=12, decimal_places=2, allow_null=True)
    starting_price = serializers.DecimalField(max_digits=16, decimal_places=2, allow_null=True)


class PublicFloorDetailSerializer(serializers.Serializer):
    public_id = serializers.UUIDField()
    identifier = serializers.CharField()
    label = serializers.CharField()  # type: ignore[assignment]
    number = serializers.IntegerField()
    floor_type = serializers.CharField()
    building = serializers.DictField()
    plan = serializers.DictField()
    statistics = PublicFloorStatisticsSerializer()
    units = PublicUnitPreviewSerializer(many=True)
    legend = serializers.ListField(child=serializers.DictField())
    seo = serializers.DictField()
    updated_at = serializers.DateTimeField()


class PublicBuildingDetailSerializer(serializers.Serializer):
    public_id = serializers.UUIDField()
    slug = serializers.CharField()
    project = serializers.DictField()
    title = serializers.CharField()
    short_description = serializers.CharField()
    full_description = serializers.CharField()
    location = serializers.CharField()
    status = serializers.CharField()
    progress = serializers.DictField()
    completion_date = serializers.DateField(allow_null=True)
    starting_price = serializers.DecimalField(max_digits=16, decimal_places=2, allow_null=True)
    currency = serializers.CharField()
    available_units = serializers.IntegerField()
    image = serializers.CharField(allow_null=True)
    image_alt = serializers.CharField()
    gallery = serializers.ListField(child=serializers.DictField())
    statistics = PublicBuildingStatisticsSerializer()
    floors = PublicFloorSummarySerializer(many=True)
    amenities = serializers.ListField(child=serializers.DictField())
    documents = serializers.ListField(child=serializers.DictField())
    related_buildings = PublicBuildingCardSerializer(many=True)
    seo = serializers.DictField()
    cta = serializers.DictField()
    updated_at = serializers.DateTimeField()


# --- Phase 4.5 — каталоги оммавии квартираҳо --------------------------------
#
# Ҳамаи serializer-ҳои поён ALLOWLIST-и ҚАТЪӢ мебошанд: ҳеҷ ``ModelSerializer``
# ва ҳеҷ ``fields = "__all__"``. Маҷмӯи калидҳои корт бо
# ``public_catalog.CARD_FIELDS`` як ба як мувофиқ аст ва тест маҳз ҳамин
# баробариро месанҷад, бинобар ин майдони нав бе қарори ошкоро ба сарҳади
# оммавӣ намебарояд.


class PublicApartmentFeatureSerializer(serializers.Serializer):
    code = serializers.CharField()
    name = serializers.CharField()
    value_type = serializers.CharField()
    #: Барои ``boolean`` сатри холӣ (худи мавҷудият маънои «ҳа»-ро дорад);
    #: барои навъҳои дигар қимат ҳамчун сатр — дар JSON ҳеҷ гоҳ float.
    value = serializers.CharField(allow_blank=True)


class PublicApartmentParentSerializer(serializers.Serializer):
    """Лоиҳа ё бинои волидайн — ТАНҲО slug-и оммавӣ ва сарлавҳаи тарҷумашуда."""

    slug = serializers.CharField()
    title = serializers.CharField(allow_blank=True)


class PublicApartmentFloorSerializer(serializers.Serializer):
    identifier = serializers.CharField()
    label = serializers.CharField(allow_blank=True)  # type: ignore[assignment]
    number = serializers.IntegerField()


class PublicApartmentCatalogCardSerializer(serializers.Serializer):
    public_id = serializers.UUIDField()
    slug = serializers.CharField()
    title = serializers.CharField(allow_blank=True)
    short_description = serializers.CharField(allow_blank=True)
    number = serializers.CharField(allow_null=True)
    status = serializers.CharField(allow_null=True)
    #: Пул ҳамчун сатри Decimal (§4) — ҳеҷ гоҳ float.
    price = serializers.CharField(allow_null=True)
    price_per_m2 = serializers.CharField(allow_null=True)
    currency = serializers.CharField(allow_null=True)
    #: Калиди i18n («нарх пинҳон» / «нарх бо дархост») ё ``null``.
    price_display = serializers.CharField(allow_null=True)
    rooms = serializers.IntegerField()
    bedrooms = serializers.IntegerField()
    bathrooms = serializers.IntegerField()
    balconies = serializers.IntegerField()
    total_area = serializers.CharField(allow_null=True)
    living_area = serializers.CharField(allow_null=True)
    kitchen_area = serializers.CharField(allow_null=True)
    ceiling_height = serializers.CharField(allow_null=True)
    floor = PublicApartmentFloorSerializer(allow_null=True)
    project = PublicApartmentParentSerializer(allow_null=True)
    building = PublicApartmentParentSerializer(allow_null=True)
    unit_type = serializers.CharField(allow_blank=True)
    category = serializers.CharField(allow_blank=True)
    #: Рамзи ХОМ — барои филтр ва ``data-*``, на барои чашми меҳмон.
    finishing = serializers.CharField(allow_blank=True)
    #: Барчаспи локализатсияшуда ё ``null``. UI ҲЕҶ ГОҲ рамзи хомро намебарорад
    #: ва рӯйхати худии тарҷумаи enum-ро нигоҳ намедорад.
    finishing_label = serializers.CharField(allow_null=True)
    orientation = serializers.CharField(allow_blank=True)
    orientation_label = serializers.CharField(allow_null=True)
    view_type = serializers.CharField(allow_blank=True)
    is_furnished = serializers.BooleanField()
    is_corner = serializers.BooleanField()
    is_duplex = serializers.BooleanField()
    is_accessible = serializers.BooleanField()
    is_featured = serializers.BooleanField()
    available_from = serializers.DateField(allow_null=True)
    features = PublicApartmentFeatureSerializer(many=True)
    image = serializers.CharField(allow_null=True)
    image_alt = serializers.CharField(allow_blank=True)
    floor_plan = serializers.CharField(allow_null=True)
    detail_path = serializers.CharField()


class PublicApartmentFiltersSerializer(serializers.Serializer):
    """Филтрҳои ТАТБИҚШУДА дар шакли каноникӣ (сериализатсияи детерминистӣ)."""

    search = serializers.CharField(allow_blank=True)
    project = serializers.CharField(allow_blank=True)
    building = serializers.CharField(allow_blank=True)
    floor = serializers.CharField(allow_blank=True)
    unit_type = serializers.ListField(child=serializers.CharField())
    rooms = serializers.ListField(child=serializers.CharField())
    bedrooms = serializers.ListField(child=serializers.CharField())
    min_area = serializers.CharField(allow_null=True)
    max_area = serializers.CharField(allow_null=True)
    min_price = serializers.CharField(allow_null=True)
    max_price = serializers.CharField(allow_null=True)
    currency = serializers.CharField(allow_blank=True)
    status = serializers.ListField(child=serializers.CharField())
    finishing = serializers.ListField(child=serializers.CharField())
    orientation = serializers.ListField(child=serializers.CharField())
    features = serializers.ListField(child=serializers.CharField())
    available_from = serializers.CharField(allow_null=True)


class PublicApartmentCatalogSerializer(serializers.Serializer):
    count = serializers.IntegerField()
    page = serializers.IntegerField()
    page_size = serializers.IntegerField()
    total_pages = serializers.IntegerField()
    next = serializers.CharField(allow_null=True)
    previous = serializers.CharField(allow_null=True)
    filters = PublicApartmentFiltersSerializer()
    sort = serializers.CharField()
    view = serializers.CharField()
    results = PublicApartmentCatalogCardSerializer(many=True)


class PublicApartmentOptionSerializer(serializers.Serializer):
    value = serializers.CharField()
    count = serializers.IntegerField()


class PublicApartmentNumberOptionSerializer(serializers.Serializer):
    value = serializers.IntegerField()
    count = serializers.IntegerField()


class PublicApartmentProjectOptionSerializer(serializers.Serializer):
    slug = serializers.CharField()
    title = serializers.CharField(allow_blank=True)
    count = serializers.IntegerField()


class PublicApartmentBuildingOptionSerializer(serializers.Serializer):
    slug = serializers.CharField()
    project = serializers.CharField(allow_blank=True)
    title = serializers.CharField(allow_blank=True)
    count = serializers.IntegerField()


class PublicApartmentFloorOptionSerializer(serializers.Serializer):
    identifier = serializers.CharField()
    building = serializers.CharField(allow_blank=True)
    number = serializers.IntegerField()
    label = serializers.CharField(allow_blank=True)  # type: ignore[assignment]
    count = serializers.IntegerField()


class PublicApartmentUnitTypeOptionSerializer(serializers.Serializer):
    code = serializers.CharField()
    name = serializers.CharField()
    category = serializers.CharField()
    count = serializers.IntegerField()


class PublicApartmentFeatureOptionSerializer(serializers.Serializer):
    code = serializers.CharField()
    name = serializers.CharField()
    value_type = serializers.CharField()
    count = serializers.IntegerField()


class PublicApartmentPriceBoundsSerializer(serializers.Serializer):
    min = serializers.CharField(allow_null=True)
    max = serializers.CharField(allow_null=True)
    currencies = serializers.ListField(child=serializers.CharField())
    #: Агар tenant зиёда аз як валюта дошта бошад, филтри нарх бе ``currency``
    #: қабул намешавад (табдили валюта ҲЕҶ ГОҲ иҷро намешавад).
    currency_required = serializers.BooleanField()


class PublicApartmentAreaBoundsSerializer(serializers.Serializer):
    min = serializers.CharField(allow_null=True)
    max = serializers.CharField(allow_null=True)


class PublicApartmentFilterOptionsSerializer(serializers.Serializer):
    projects = PublicApartmentProjectOptionSerializer(many=True)
    buildings = PublicApartmentBuildingOptionSerializer(many=True)
    floors = PublicApartmentFloorOptionSerializer(many=True)
    unit_types = PublicApartmentUnitTypeOptionSerializer(many=True)
    rooms = PublicApartmentNumberOptionSerializer(many=True)
    bedrooms = PublicApartmentNumberOptionSerializer(many=True)
    statuses = PublicApartmentOptionSerializer(many=True)
    finishing = PublicApartmentOptionSerializer(many=True)
    orientations = PublicApartmentOptionSerializer(many=True)
    view_types = PublicApartmentOptionSerializer(many=True)
    features = PublicApartmentFeatureOptionSerializer(many=True)
    price = PublicApartmentPriceBoundsSerializer()
    area = PublicApartmentAreaBoundsSerializer()
    sorts = serializers.ListField(child=serializers.CharField())
    page_sizes = serializers.ListField(child=serializers.IntegerField())
    views = serializers.ListField(child=serializers.CharField())
    total = serializers.IntegerField()
