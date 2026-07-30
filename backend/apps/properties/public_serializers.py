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


class PublicFloorDetailSerializer(serializers.Serializer):
    public_id = serializers.UUIDField()
    identifier = serializers.CharField()
    label = serializers.CharField()  # type: ignore[assignment]
    number = serializers.IntegerField()
    floor_type = serializers.CharField()
    building = serializers.DictField()
    plan = serializers.DictField()
    statistics = serializers.DictField()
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
    statistics = serializers.DictField()
    floors = PublicFloorSummarySerializer(many=True)
    amenities = serializers.ListField(child=serializers.DictField())
    documents = serializers.ListField(child=serializers.DictField())
    related_buildings = PublicBuildingCardSerializer(many=True)
    seo = serializers.DictField()
    cta = serializers.DictField()
    updated_at = serializers.DateTimeField()
