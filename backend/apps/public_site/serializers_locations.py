"""Serializer-ҳои сарҳади оммавии харита (Phase 4.8).

СИЁСАТИ САРҲАД. Ин ҷо ҲЕҶ ModelSerializer нест ва ҳеҷ serializer-и дохилӣ
такрор карда намешавад: ҳар майдон ОШКОРО эълон мешавад (allowlist). Сабаб
ҳамон сабабест, ки дар Phase 4.5 барои каталоги квартираҳо навишта шуд —
модел бо мурури замон майдони нав мегирад, ва serializer-и «ҳама майдонҳо»
онро хомӯшона ба сарҳади оммавӣ мебарорад. Тест маҷмӯи калидҳоро БАРОБАР
месанҷад (``==``, на ``issubset``), бинобар ин ҳар майдони нав ҳатман қарори
бошуурона мехоҳад.

Он чи ин ҷо ҲЕҶ ГОҲ намебарояд:

* ҳар ID-и хоми база (``id``, ``project_id``, ``company_id``, ``file_id``) —
  танҳо ``public_id`` ва ``slug``-и оммавӣ;
* ``Project.address`` — суроғаи КӮЧАГИИ дохилии лоиҳа. Сарҳади оммавии 4.3
  онро ҳеҷ гоҳ надодааст (танҳо ``location_label``, шаҳр ва ноҳия), ва
  харита набояд канали нави ошкоршавӣ шавад;
* координати ҳар объекте, ки профилаш ``show_location=False`` дорад;
* ҳар маълумоти сохта: ҳеҷ гоҳ координати «тахминӣ» аз шаҳр сохта намешавад —
  агар лоиҳа координат надошта бошад, он маркер надорад ва ТАНҲО дар рӯйхат
  бо матни суроға мемонад.

Пул ҳамеша ``DecimalField`` аст (DRF-и лоиҳа онро ба САТР табдил медиҳад),
ҳеҷ гоҳ float. Координата баръакс ``FloatField`` аст — ин ченаки геометрист,
на пул, ва қарордоди мавҷудаи ``bootstrap.company.map`` аллакай float медиҳад.
"""

from __future__ import annotations

from rest_framework import serializers


class PublicMapPointSerializer(serializers.Serializer):
    """Як нуқтаи харита (маркази пешфарзи харита)."""

    lat = serializers.FloatField()
    lng = serializers.FloatField()


class PublicMapBoundsSerializer(serializers.Serializer):
    """Чорчӯбаи ҳамаи маркерҳо — то frontend zoom-ро худаш ҳисоб накунад."""

    north = serializers.FloatField()
    south = serializers.FloatField()
    east = serializers.FloatField()
    west = serializers.FloatField()


class PublicLocationCountsSerializer(serializers.Serializer):
    """Шумораи маркерҳо аз рӯи навъ — барои тугмаи list/map ва a11y."""

    projects = serializers.IntegerField()
    offices = serializers.IntegerField()
    total = serializers.IntegerField()


class PublicOfficeLocationSerializer(serializers.Serializer):
    """Офиси ширкат — маркери харита.

    Манбаъ модели ``PublicOffice`` (Phase 4.13) аст: ҳамон сатрҳое, ки
    ``GET /api/public/v1/offices/`` медиҳад (``services_office.office_public_row``).
    Нуқтаи ``PublicSiteSettings.map_lat``/``map_lng`` танҳо fallback-и tenant-и
    бе офиси нашршуда мемонад.

    Пеш аз Phase 4.15 ин ҷо ТАНҲО ҳамон як нуқтаи танзимот буд, дар ҳоле ки
    4.13 аллакай модели офисро дода буд — ду endpoint-и оммавӣ дар бораи як
    маълумот ҷавоби мухолиф медоданд (``/offices/`` ду офис, ``/locations/``
    рӯйхати холӣ).
    """

    kind = serializers.CharField()
    key = serializers.CharField()
    title = serializers.CharField()
    address = serializers.CharField(allow_blank=True)
    lat = serializers.FloatField()
    lng = serializers.FloatField()
    phone = serializers.CharField(allow_null=True)
    email = serializers.CharField(allow_null=True)
    map_url = serializers.CharField()
    geo_uri = serializers.CharField()


class PublicProjectLocationSerializer(serializers.Serializer):
    """Маркери лоиҳа — ҳамон маълумоте, ки корти каталоги 4.3 медиҳад."""

    kind = serializers.CharField()
    key = serializers.CharField()
    public_id = serializers.UUIDField()
    slug = serializers.CharField()
    title = serializers.CharField()
    short_description = serializers.CharField(allow_blank=True)
    address = serializers.CharField(allow_blank=True)
    city = serializers.CharField(allow_blank=True)
    district = serializers.CharField(allow_blank=True)
    region = serializers.CharField(allow_blank=True)
    country = serializers.CharField(allow_blank=True)
    lat = serializers.FloatField()
    lng = serializers.FloatField()
    status = serializers.CharField(allow_blank=True)
    available_units = serializers.IntegerField()
    starting_price = serializers.DecimalField(max_digits=16, decimal_places=2, allow_null=True)
    currency = serializers.CharField(allow_null=True)
    image = serializers.CharField(allow_null=True)
    image_alt = serializers.CharField(allow_blank=True)
    detail_path = serializers.CharField()
    map_url = serializers.CharField()
    geo_uri = serializers.CharField()


class PublicLocationsResponseSerializer(serializers.Serializer):
    """Ҷавоби ``GET /api/public/v1/locations/``."""

    locale = serializers.CharField()
    center = PublicMapPointSerializer(allow_null=True)
    bounds = PublicMapBoundsSerializer(allow_null=True)
    counts = PublicLocationCountsSerializer()
    offices = PublicOfficeLocationSerializer(many=True)
    projects = PublicProjectLocationSerializer(many=True)
