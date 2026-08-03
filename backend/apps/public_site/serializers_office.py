"""Serializer-ҳои офисҳо ва формаи тамос (Phase 4.13).

СИЁСАТИ САРҲАД (ҳамон қоидаи Phase 4.5/4.8). Ин ҷо ҲЕҶ ``ModelSerializer``
нест: ҳар майдони оммавӣ ОШКОРО эълон мешавад (allowlist). Модел бо мурури
замон майдони нав мегирад ва serializer-и «ҳама майдонҳо» онро хомӯшона ба
сарҳади оммавӣ мебарорад. Тест маҷмӯи калидҳоро БАРОБАР месанҷад (``==``, на
``issubset``), бинобар ин ҳар майдони нав қарори бошуурона мехоҳад.

Он чи ин ҷо ҲЕҶ ГОҲ намебарояд:

* ҳар ID-и хоми база (``id``, ``company``, ``company_id``) — танҳо ``public_id``;
* ``publication_status``, ``is_public``, ``published_by``, ``row_version``,
  ``published_snapshot`` — ҳолати дохилии таҳрир;
* координати офисе, ки ``show_map=False`` дорад;
* телефон/почта/соатҳои офисе, ки парчами мувофиқи ``show_*`` -ро хомӯш
  кардааст.

Координата ``FloatField`` аст (ченаки геометрӣ, на пул) — ҳамон қарордоди
``bootstrap.company.map`` ва ``/locations/``.
"""

from __future__ import annotations

from rest_framework import serializers

from .validators_office import MAX_EMAILS, MAX_PHONES


class PublicOfficeHoursSerializer(serializers.Serializer):
    """Як рӯзи ҷадвали корӣ.

    ``opens``/``closes`` барои рӯзи истироҳат сатри ХОЛӢ мешаванд, на ``null``:
    ҷадвал ҳамеша як шакл дорад ва frontend шохаи ``null``-и алоҳида намехоҳад.
    """

    day = serializers.IntegerField(min_value=0, max_value=6)
    is_closed = serializers.BooleanField()
    opens = serializers.CharField(allow_blank=True)
    closes = serializers.CharField(allow_blank=True)


class PublicOfficeSerializer(serializers.Serializer):
    """Як офиси ОММАВӢ."""

    key = serializers.CharField()
    public_id = serializers.UUIDField()
    office_type = serializers.CharField()
    is_primary = serializers.BooleanField()
    title = serializers.CharField()
    description = serializers.CharField(allow_blank=True)
    directions = serializers.CharField(allow_blank=True)
    address = serializers.CharField(allow_blank=True)
    city = serializers.CharField(allow_blank=True)
    district = serializers.CharField(allow_blank=True)
    region = serializers.CharField(allow_blank=True)
    country = serializers.CharField(allow_blank=True)
    postal_code = serializers.CharField(allow_blank=True)
    lat = serializers.FloatField(allow_null=True)
    lng = serializers.FloatField(allow_null=True)
    phones = serializers.ListField(child=serializers.CharField())
    emails = serializers.ListField(child=serializers.CharField())
    working_hours = PublicOfficeHoursSerializer(many=True)
    #: Истинодҳои берунаи навигатсия; ``null`` вақте координат оммавӣ нест.
    map_url = serializers.CharField(allow_null=True)
    geo_uri = serializers.CharField(allow_null=True)


class PublicOfficesResponseSerializer(serializers.Serializer):
    """Ҷавоби ``GET /api/public/v1/offices/``."""

    locale = serializers.CharField()
    count = serializers.IntegerField()
    #: Калиди офиси АСОСӢ — то UI онро бе ҷустуҷӯ дар рӯйхат ёбад.
    primary_key = serializers.CharField(allow_null=True)
    results = PublicOfficeSerializer(many=True)


# --- Manage API (dashboard) ------------------------------------------------------
class OfficeTranslationSerializer(serializers.Serializer):
    """Тарҷумаи як локал — ҳам барои хондан, ҳам барои навиштан."""

    title = serializers.CharField(max_length=160, allow_blank=True)
    address_line = serializers.CharField(max_length=512, allow_blank=True, required=False)
    description = serializers.CharField(max_length=500, allow_blank=True, required=False)
    directions = serializers.CharField(max_length=500, allow_blank=True, required=False)


class OfficeManageSerializer(serializers.Serializer):
    """Намоиши ДОХИЛИИ офис барои dashboard.

    Ин ҷо ҳолати нашр ҲАСТ (таҳриргар бояд онро бубинад), вале ``id``-и хоми
    база ҳамоно НЕСТ: dashboard низ бо ``public_id`` кор мекунад, то ҳеҷ
    компонент тасодуфан идентификатори дохилиро ба URL-и оммавӣ набарорад.
    """

    public_id = serializers.UUIDField()
    name = serializers.CharField()
    office_type = serializers.CharField()
    address = serializers.CharField(allow_blank=True)
    city = serializers.CharField(allow_blank=True)
    district = serializers.CharField(allow_blank=True)
    region = serializers.CharField(allow_blank=True)
    country = serializers.CharField(allow_blank=True)
    postal_code = serializers.CharField(allow_blank=True)
    latitude = serializers.DecimalField(max_digits=9, decimal_places=6, allow_null=True)
    longitude = serializers.DecimalField(max_digits=9, decimal_places=6, allow_null=True)
    phones = serializers.ListField(child=serializers.CharField())
    emails = serializers.ListField(child=serializers.CharField())
    working_hours = PublicOfficeHoursSerializer(many=True)
    display_order = serializers.IntegerField()
    is_primary = serializers.BooleanField()
    show_map = serializers.BooleanField()
    show_phones = serializers.BooleanField()
    show_emails = serializers.BooleanField()
    show_working_hours = serializers.BooleanField()
    publication_status = serializers.CharField()
    is_public = serializers.BooleanField()
    published_at = serializers.DateTimeField(allow_null=True)
    row_version = serializers.IntegerField()
    translations = serializers.DictField(child=OfficeTranslationSerializer())
    #: Сабабҳои бастани нашр — ҳамон рӯйхат, ки ``publish`` мепартояд.
    publish_blockers = serializers.ListField(child=serializers.CharField())


class OfficeWriteSerializer(serializers.Serializer):
    """Payload-и сохтан/навсозии офис.

    ``publication_status``/``is_public`` қасдан НЕСТАНД — онҳо танҳо тавассути
    ``publish``/``unpublish`` ҳаракат мекунанд (ниг. ``services_office``).
    """

    name = serializers.CharField(max_length=160)
    office_type = serializers.ChoiceField(
        choices=["head", "sales", "showroom", "service", "other"], required=False
    )
    address = serializers.CharField(max_length=512, allow_blank=True, required=False)
    city = serializers.CharField(max_length=120, allow_blank=True, required=False)
    district = serializers.CharField(max_length=120, allow_blank=True, required=False)
    region = serializers.CharField(max_length=120, allow_blank=True, required=False)
    country = serializers.CharField(max_length=120, allow_blank=True, required=False)
    postal_code = serializers.CharField(max_length=20, allow_blank=True, required=False)
    latitude = serializers.DecimalField(
        max_digits=9, decimal_places=6, allow_null=True, required=False
    )
    longitude = serializers.DecimalField(
        max_digits=9, decimal_places=6, allow_null=True, required=False
    )
    phones = serializers.ListField(
        child=serializers.CharField(max_length=32), max_length=MAX_PHONES, required=False
    )
    emails = serializers.ListField(
        child=serializers.CharField(max_length=254), max_length=MAX_EMAILS, required=False
    )
    working_hours = serializers.ListField(child=serializers.DictField(), required=False)
    display_order = serializers.IntegerField(min_value=0, required=False)
    is_primary = serializers.BooleanField(required=False)
    show_map = serializers.BooleanField(required=False)
    show_phones = serializers.BooleanField(required=False)
    show_emails = serializers.BooleanField(required=False)
    show_working_hours = serializers.BooleanField(required=False)


class OfficeTranslationsWriteSerializer(serializers.Serializer):
    """``PUT`` -и тарҷумаҳо: ``{"translations": {"tg": {...}, "ru": {...}}}``."""

    translations = serializers.DictField(child=OfficeTranslationSerializer())


class OfficeReorderSerializer(serializers.Serializer):
    """Тартиби НАВ — рӯйхати ПУРРАи ``public_id``."""

    order = serializers.ListField(child=serializers.UUIDField(), allow_empty=True)
