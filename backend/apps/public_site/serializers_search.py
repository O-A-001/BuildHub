"""Serializer-ҳои ҷустуҷӯи ягонаи оммавӣ (Phase 4.7).

Ин serializer-ҳо ЯГОНА вазифа доранд: **тасдиқи шакли ҷавоб**. Онҳо ҳеҷ гоҳ аз
модел сохта намешаванд (``ModelSerializer`` ин ҷо манъ аст) — сарҳади оммавӣ
бояд allowlist-и ошкоро дошта бошад, вагарна майдони нави модел худ аз худ ба
интернет мебаромад.

Ҳамаи қиматҳои ``meta`` САТРАНД: пул сатри ``Decimal`` аст (ҳеҷ гоҳ float), ва
рақами ҳуҷра низ ҳамчун сатр меравад, то як навъи ягонаи хониш дошта бошем.
"""

from __future__ import annotations

from rest_framework import serializers


class PublicSearchResultSerializer(serializers.Serializer):
    """Як натиҷа — маҳз ``search.RESULT_FIELDS``."""

    #: ``projects|buildings|apartments|content``.
    type = serializers.CharField()
    #: Идентификатори ОММАВӢ (``public_id``-и профил ё калиди бахши CMS).
    #: ID-и хоми база ҳеҷ гоҳ ин ҷо намеояд.
    public_id = serializers.CharField()
    title = serializers.CharField(allow_blank=True)
    subtitle = serializers.CharField(allow_blank=True)
    #: Ҳамеша route-и ВОҚЕАН мавҷуди сайт — истиноди мурда дода намешавад.
    url = serializers.CharField()
    image = serializers.CharField(allow_null=True)
    meta = serializers.DictField(child=serializers.CharField(allow_blank=True))


class PublicSearchGroupSerializer(serializers.Serializer):
    type = serializers.CharField()
    #: Шумораи УМУМИИ ҳамин навъ (на танҳо саҳифаи ҷорӣ).
    count = serializers.IntegerField()
    results = PublicSearchResultSerializer(many=True)


class PublicSearchFiltersSerializer(serializers.Serializer):
    """Филтрҳои ТАТБИҚШУДА дар шакли каноникӣ."""

    project = serializers.CharField(allow_blank=True)
    city = serializers.CharField(allow_blank=True)
    rooms = serializers.ListField(child=serializers.CharField())
    min_price = serializers.CharField(allow_null=True)
    max_price = serializers.CharField(allow_null=True)
    currency = serializers.CharField(allow_blank=True)
    min_area = serializers.CharField(allow_null=True)
    max_area = serializers.CharField(allow_null=True)
    status = serializers.ListField(child=serializers.CharField())


class PublicSearchSuggestionSerializer(serializers.Serializer):
    """Пешниҳод — сарлавҳаи натиҷаи ВОҚЕИИ оммавӣ, на матни худи корбар."""

    text = serializers.CharField()
    type = serializers.CharField()


class PublicSearchCountsSerializer(serializers.Serializer):
    """Шумора барои ҲАР навъ; навъи хомӯш ё нодастрас ``0`` мегирад."""

    projects = serializers.IntegerField()
    buildings = serializers.IntegerField()
    apartments = serializers.IntegerField()
    content = serializers.IntegerField()


class PublicSearchSerializer(serializers.Serializer):
    #: Матни каноникишудаи ҷустуҷӯ (ҳамон чизе, ки воқеан иҷро шуд).
    query = serializers.CharField()
    #: Навъҳои ВОҚЕАН ҷустуҷӯшуда — пас аз дарвозаи feature ва қоидаи
    #: «filter-what-you-can-honor».
    types = serializers.ListField(child=serializers.CharField())
    filters = PublicSearchFiltersSerializer()
    counts = PublicSearchCountsSerializer()
    count = serializers.IntegerField()
    page = serializers.IntegerField()
    page_size = serializers.IntegerField()
    total_pages = serializers.IntegerField()
    next = serializers.CharField(allow_null=True)
    previous = serializers.CharField(allow_null=True)
    groups = PublicSearchGroupSerializer(many=True)
    suggestions = PublicSearchSuggestionSerializer(many=True)


#: Рӯйхати ошкорои калидҳои сатҳи боло — тест онро БАРОБАР месанҷад.
SEARCH_RESPONSE_FIELDS: tuple[str, ...] = tuple(PublicSearchSerializer().fields)

#: Ҳамон рӯйхат барои як натиҷа. Мувофиқати он бо ``search.RESULT_FIELDS`` дар
#: ``tests/test_public_search_api.py`` санҷида мешавад (``==``, на ``issubset``)
#: — санҷиш дар тест аст, на ``assert``-и вақти import: ``python -O`` ``assert``-ро
#: тамоман мепартояд ва чунин муҳофиз хомӯшона нест мешуд.
SEARCH_RESULT_FIELDS: tuple[str, ...] = tuple(PublicSearchResultSerializer().fields)
