"""Separate internal-write and public-read schemas for landing pages."""

from __future__ import annotations

from rest_framework import serializers


class LandingPageTranslationWriteSerializer(serializers.Serializer):
    locale = serializers.ChoiceField(choices=("tg", "ru", "en"))
    title = serializers.CharField(required=False, allow_blank=True, max_length=255)
    seo_title = serializers.CharField(required=False, allow_blank=True, max_length=255)
    seo_description = serializers.CharField(required=False, allow_blank=True, max_length=320)


class LandingPageWriteSerializer(serializers.Serializer):
    expected_version = serializers.IntegerField(min_value=1)
    title = serializers.CharField(required=False, allow_blank=True, max_length=255)
    seo_title = serializers.CharField(required=False, allow_blank=True, max_length=255)
    seo_description = serializers.CharField(required=False, allow_blank=True, max_length=320)
    og_image = serializers.UUIDField(required=False, allow_null=True)
    translations = LandingPageTranslationWriteSerializer(many=True, required=False)


class SectionTranslationWriteSerializer(serializers.Serializer):
    locale = serializers.ChoiceField(choices=("tg", "ru", "en"))
    eyebrow = serializers.CharField(required=False, allow_blank=True, max_length=120)
    title = serializers.CharField(required=False, allow_blank=True, max_length=255)
    subtitle = serializers.CharField(required=False, allow_blank=True, max_length=320)
    body = serializers.CharField(required=False, allow_blank=True, max_length=4000)
    primary_cta_label = serializers.CharField(required=False, allow_blank=True, max_length=100)
    secondary_cta_label = serializers.CharField(required=False, allow_blank=True, max_length=100)
    image_alt = serializers.CharField(required=False, allow_blank=True, max_length=255)
    items = serializers.JSONField(required=False)


class LandingSectionCreateSerializer(serializers.Serializer):
    section_type = serializers.ChoiceField(
        choices=(
            "hero",
            "company_intro",
            "featured_projects",
            "featured_apartments",
            "statistics",
            "advantages",
            "testimonials",
            "partners",
            "contact_preview",
            "cta",
        )
    )
    is_enabled = serializers.BooleanField(required=False)
    layout_variant = serializers.CharField(required=False, allow_blank=True, max_length=40)
    background_variant = serializers.CharField(required=False, max_length=20)
    anchor_id = serializers.CharField(required=False, allow_blank=True, max_length=64)
    settings = serializers.JSONField(required=False)
    image = serializers.UUIDField(required=False, allow_null=True)
    translations = SectionTranslationWriteSerializer(many=True, required=False)
    featured_project_ids = serializers.ListField(
        child=serializers.UUIDField(), required=False, max_length=12
    )
    featured_unit_ids = serializers.ListField(
        child=serializers.UUIDField(), required=False, max_length=12
    )
    testimonial_ids = serializers.ListField(
        child=serializers.UUIDField(), required=False, max_length=12
    )
    partner_ids = serializers.ListField(
        child=serializers.UUIDField(), required=False, max_length=20
    )


class LandingSectionUpdateSerializer(LandingSectionCreateSerializer):
    expected_version = serializers.IntegerField(min_value=1)
    section_type = serializers.ChoiceField(
        choices=LandingSectionCreateSerializer().fields["section_type"].choices,
        read_only=True,
    )


class LandingSectionReorderSerializer(serializers.Serializer):
    expected_version = serializers.IntegerField(min_value=1)
    section_ids = serializers.ListField(child=serializers.UUIDField(), max_length=30)


class LandingMutationVersionSerializer(serializers.Serializer):
    expected_version = serializers.IntegerField(min_value=1)


class LandingPageTranslationSerializer(serializers.Serializer):
    locale = serializers.ChoiceField(choices=("tg", "ru", "en"))
    title = serializers.CharField(allow_blank=True)
    seo_title = serializers.CharField(allow_blank=True)
    seo_description = serializers.CharField(allow_blank=True)
    row_version = serializers.IntegerField()


class LandingSectionTranslationSerializer(serializers.Serializer):
    locale = serializers.ChoiceField(choices=("tg", "ru", "en"))
    eyebrow = serializers.CharField(allow_blank=True)
    title = serializers.CharField(allow_blank=True)
    subtitle = serializers.CharField(allow_blank=True)
    body = serializers.CharField(allow_blank=True)
    primary_cta_label = serializers.CharField(allow_blank=True)
    secondary_cta_label = serializers.CharField(allow_blank=True)
    image_alt = serializers.CharField(allow_blank=True)
    items = serializers.JSONField()
    row_version = serializers.IntegerField()


class LandingSectionSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    section_type = serializers.ChoiceField(
        choices=LandingSectionCreateSerializer().fields["section_type"].choices
    )
    position = serializers.IntegerField()
    is_enabled = serializers.BooleanField()
    status = serializers.ChoiceField(choices=("draft", "published"))
    layout_variant = serializers.CharField(allow_blank=True)
    background_variant = serializers.CharField()
    anchor_id = serializers.CharField(allow_blank=True)
    settings = serializers.JSONField()
    image = serializers.UUIDField(allow_null=True)
    featured_project_ids = serializers.ListField(child=serializers.UUIDField())
    featured_unit_ids = serializers.ListField(child=serializers.UUIDField())
    testimonial_ids = serializers.ListField(child=serializers.UUIDField())
    partner_ids = serializers.ListField(child=serializers.UUIDField())
    published_at = serializers.DateTimeField(allow_null=True)
    row_version = serializers.IntegerField()
    translations = LandingSectionTranslationSerializer(many=True)


class LandingPageSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    title = serializers.CharField(allow_blank=True)
    seo_title = serializers.CharField(allow_blank=True)
    seo_description = serializers.CharField(allow_blank=True)
    og_image = serializers.UUIDField(allow_null=True)
    status = serializers.ChoiceField(choices=("draft", "published", "unpublished"))
    row_version = serializers.IntegerField()
    published_at = serializers.DateTimeField(allow_null=True)
    published_by = serializers.UUIDField(allow_null=True)
    translations = LandingPageTranslationSerializer(many=True)
    sections = LandingSectionSerializer(many=True)


class LandingPreviewTokenSerializer(serializers.Serializer):
    token = serializers.CharField()
    expires_in = serializers.IntegerField()
    page_version = serializers.IntegerField()


class LandingFeaturedOptionSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    label = serializers.CharField()
    status = serializers.CharField(required=False)


class LandingFeaturedOptionsSerializer(serializers.Serializer):
    results = LandingFeaturedOptionSerializer(many=True)


class PublicLandingContentSerializer(serializers.Serializer):
    eyebrow = serializers.CharField(allow_blank=True)
    title = serializers.CharField(allow_blank=True)
    subtitle = serializers.CharField(allow_blank=True)
    body = serializers.CharField(allow_blank=True)
    primary_cta_label = serializers.CharField(allow_blank=True)
    secondary_cta_label = serializers.CharField(allow_blank=True)
    image_alt = serializers.CharField(allow_blank=True)
    items = serializers.JSONField()


class PublicProjectCardSerializer(serializers.Serializer):
    slug = serializers.CharField(allow_null=True)
    title = serializers.CharField()
    location = serializers.CharField(allow_blank=True)
    status = serializers.CharField()
    image = serializers.CharField(allow_null=True)
    starting_price = serializers.CharField(allow_null=True)
    currency = serializers.CharField()
    available_units = serializers.IntegerField()
    clickable = serializers.BooleanField()


class PublicApartmentCardSerializer(serializers.Serializer):
    key = serializers.CharField()
    rooms = serializers.IntegerField()
    area = serializers.CharField(allow_null=True)
    floor = serializers.IntegerField(allow_null=True)
    project = serializers.CharField()
    building = serializers.CharField()
    price = serializers.CharField(allow_null=True)
    currency = serializers.CharField()
    status = serializers.CharField()
    image = serializers.CharField(allow_null=True)
    clickable = serializers.BooleanField()


class HeroSectionPayload(serializers.Serializer):
    content = PublicLandingContentSerializer()
    settings = serializers.JSONField()
    image = serializers.CharField(allow_null=True)


class CompanyIntroSectionPayload(HeroSectionPayload):
    pass


class FeaturedProjectsSectionPayload(HeroSectionPayload):
    projects = PublicProjectCardSerializer(many=True)


class FeaturedApartmentsSectionPayload(HeroSectionPayload):
    apartments = PublicApartmentCardSerializer(many=True)


class StatisticsSectionPayload(HeroSectionPayload):
    statistics = serializers.JSONField(required=False)


class AdvantagesSectionPayload(HeroSectionPayload):
    pass


class TestimonialsSectionPayload(HeroSectionPayload):
    testimonials = serializers.JSONField(required=False)


class PartnersSectionPayload(HeroSectionPayload):
    partners = serializers.JSONField(required=False)


class ContactPreviewSectionPayload(HeroSectionPayload):
    contact = serializers.JSONField(required=False)


class CTASectionPayload(HeroSectionPayload):
    pass


class PublicLandingSectionSerializer(serializers.Serializer):
    key = serializers.CharField()
    type = serializers.CharField()
    position = serializers.IntegerField()
    layout = serializers.CharField(allow_blank=True)
    background = serializers.CharField()
    anchor = serializers.CharField(allow_null=True)
    content = PublicLandingContentSerializer()
    settings = serializers.JSONField()
    image = serializers.CharField(allow_null=True)
    projects = PublicProjectCardSerializer(many=True, required=False)
    apartments = PublicApartmentCardSerializer(many=True, required=False)
    statistics = serializers.JSONField(required=False)
    testimonials = serializers.JSONField(required=False)
    partners = serializers.JSONField(required=False)
    contact = serializers.JSONField(required=False)


class PublicLandingPageMetaSerializer(serializers.Serializer):
    title = serializers.CharField(allow_blank=True)
    seo_title = serializers.CharField(allow_blank=True)
    seo_description = serializers.CharField(allow_blank=True)
    og_image = serializers.CharField(allow_null=True)
    locale = serializers.CharField()
    published_at = serializers.CharField(allow_null=True)


class PublicLandingPageSerializer(serializers.Serializer):
    page = PublicLandingPageMetaSerializer()
    sections = PublicLandingSectionSerializer(many=True)
