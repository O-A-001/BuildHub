"""Serializer-и ҷавоби тафсилоти оммавии квартира (Phase 4.6).

ҲАМОН қоидаи Phase 4.5: ҳеҷ ``ModelSerializer``, ҳеҷ ``fields = "__all__"``.
Ҳар майдон ошкоро эълон мешавад ва маҷмӯи калидҳо бо
``public_detail.DETAIL_FIELDS`` як ба як мувофиқ аст; тест маҳз ҳамин
БАРОБАРИРО месанҷад, бинобар ин майдони нав бе қарори ошкоро ба сарҳади
оммавӣ намебарояд.

Пул ва масоҳат ҳамеша ``CharField``-и сатри Decimal мебошанд — дар JSON ҳеҷ
гоҳ float (қарордоди §4).
"""

from __future__ import annotations

from rest_framework import serializers

from .public_serializers import (
    PublicApartmentCatalogCardSerializer,
    PublicApartmentFeatureSerializer,
    PublicApartmentFloorSerializer,
)


class PublicApartmentGalleryItemSerializer(serializers.Serializer):
    url = serializers.CharField()
    alt = serializers.CharField(allow_blank=True)
    caption = serializers.CharField(allow_blank=True)
    kind = serializers.CharField()


class PublicApartmentFloorPlanSerializer(serializers.Serializer):
    url = serializers.CharField(allow_null=True)
    alt = serializers.CharField(allow_blank=True)
    available = serializers.BooleanField()


class PublicApartmentBrochureSerializer(serializers.Serializer):
    url = serializers.CharField()
    title = serializers.CharField(allow_blank=True)
    content_type = serializers.CharField()
    size = serializers.IntegerField()


class PublicApartmentParentDetailSerializer(serializers.Serializer):
    """Хулосаи лоиҳа/бино — slug, сарлавҳа, тавсифи кӯтоҳ ва роҳи саҳифа.

    Ҳеҷ ID-и дохилӣ: ``slug`` ягона идентификатори оммавист.
    """

    slug = serializers.CharField(allow_blank=True)
    title = serializers.CharField(allow_blank=True)
    summary = serializers.CharField(allow_blank=True)
    detail_path = serializers.CharField(allow_blank=True)


class PublicApartmentBreadcrumbSerializer(serializers.Serializer):
    label = serializers.CharField(allow_blank=True)  # type: ignore[assignment]
    path = serializers.CharField()


class PublicApartmentDetailSeoSerializer(serializers.Serializer):
    title = serializers.CharField(allow_blank=True)
    description = serializers.CharField(allow_blank=True)
    image = serializers.CharField(allow_null=True)
    canonical_path = serializers.CharField()
    robots = serializers.CharField()


class PublicApartmentDetailCtaSerializer(serializers.Serializer):
    phone = serializers.CharField(allow_null=True)
    email = serializers.CharField(allow_null=True)
    contact_path = serializers.CharField()


class PublicApartmentDetailSerializer(serializers.Serializer):
    public_id = serializers.UUIDField()
    #: ҲАМЕША slug-и КАНОНӢ. Агар он бо slug-и дархостшуда фарқ кунад, қабати
    #: саҳифа redirect-и доимӣ мекунад (таърихи redirect-и Phase 4.6).
    slug = serializers.CharField()
    title = serializers.CharField(allow_blank=True)
    short_description = serializers.CharField(allow_blank=True)
    description = serializers.CharField(allow_blank=True)
    number = serializers.CharField(allow_null=True)
    status = serializers.CharField(allow_null=True)
    price = serializers.CharField(allow_null=True)
    price_per_m2 = serializers.CharField(allow_null=True)
    currency = serializers.CharField(allow_null=True)
    price_display = serializers.CharField(allow_null=True)
    rooms = serializers.IntegerField()
    bedrooms = serializers.IntegerField()
    bathrooms = serializers.IntegerField()
    balconies = serializers.IntegerField()
    total_area = serializers.CharField(allow_null=True)
    living_area = serializers.CharField(allow_null=True)
    kitchen_area = serializers.CharField(allow_null=True)
    balcony_area = serializers.CharField(allow_null=True)
    terrace_area = serializers.CharField(allow_null=True)
    ceiling_height = serializers.CharField(allow_null=True)
    unit_type = serializers.CharField(allow_blank=True)
    category = serializers.CharField(allow_blank=True)
    finishing = serializers.CharField(allow_blank=True)
    #: Барчаспи локализатсияшуда ё ``null`` — ҳамон қоидаи корти каталог.
    finishing_label = serializers.CharField(allow_null=True)
    orientation = serializers.CharField(allow_blank=True)
    orientation_label = serializers.CharField(allow_null=True)
    view_type = serializers.CharField(allow_blank=True)
    view_type_label = serializers.CharField(allow_null=True)
    is_furnished = serializers.BooleanField()
    is_corner = serializers.BooleanField()
    is_duplex = serializers.BooleanField()
    is_accessible = serializers.BooleanField()
    is_featured = serializers.BooleanField()
    available_from = serializers.DateField(allow_null=True)
    project = PublicApartmentParentDetailSerializer(allow_null=True)
    building = PublicApartmentParentDetailSerializer(allow_null=True)
    floor = PublicApartmentFloorSerializer(allow_null=True)
    gallery = PublicApartmentGalleryItemSerializer(many=True)
    floor_plan = PublicApartmentFloorPlanSerializer()
    brochure = PublicApartmentBrochureSerializer(allow_null=True)
    features = PublicApartmentFeatureSerializer(many=True)
    breadcrumbs = PublicApartmentBreadcrumbSerializer(many=True)
    catalog_path = serializers.CharField()
    seo = PublicApartmentDetailSeoSerializer()
    cta = PublicApartmentDetailCtaSerializer()
    #: Квартираҳои монанд ҳамон шакли КОРТИ каталогро доранд — саҳифа ҳамон
    #: компонентро истифода мебарад ва шакли дуюм лозим намешавад.
    similar = PublicApartmentCatalogCardSerializer(many=True)
    updated_at = serializers.DateTimeField()
