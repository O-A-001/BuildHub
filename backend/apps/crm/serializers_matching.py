"""Serializer-ҳои matching-и объектҳо (дархост ва ҷавоб).

Тақсими масъулият дар ин ҷо қатъист:

* **Serializer** танҳо шакли payload-ро месанҷад (навъ, ҳудуди рақам, FK-и
  tenant) ва ҷавобро render мекунад;
* **``apps.crm.matching``** ҳамаи қоидаҳои домениро дорад — вазнҳо, филтри
  ҳолатҳои манъшуда, холгузорӣ ва сабабҳо.

Маҳз барои ҳамин ``weights`` дар ин ҷо ``DictField``-и озод аст: тафтиши он
(калиди номаълум, қимати манфӣ, ҷамъи сифр, нормализатсия) дар
``matching.normalize_weights`` зиндагӣ мекунад, то ҳар роҳи даъват — API, job
ё тести дохилӣ — ҳамон қоидаҳоро гирад ва кодҳои хатои устувор нигоҳ дошта
шаванд.
"""

from __future__ import annotations

from rest_framework import serializers

from apps.common.pagination import DefaultPageNumberPagination
from apps.common.serializers import ProjectScopedPrimaryKeyRelatedField
from apps.projects.models import Project
from apps.properties.models import Building, Unit
from apps.properties.serializers import UnitListSerializer

from . import matching


class MatchUnitsRequestSerializer(serializers.Serializer):
    """Дархости matching — ҲАМАИ майдонҳо ихтиёрӣанд.

    Танҳои ``statuses``: рӯйхат аз ҳолатҳои воқеии ``Unit`` бошад, вагарна
    хатои имлои клиент хомӯшона ба «ҳеҷ натиҷа» табдил меёфт. Вале ҳолатҳои
    манъшуда (``sold``/``cancelled``/``archived``) ин ҷо РАД карда намешаванд —
    онҳо дар қабати домен хомӯшона филтр мешаванд (ниг.
    ``matching.FORBIDDEN_STATUSES``).
    """

    project = ProjectScopedPrimaryKeyRelatedField(
        model=Project, project_field="id", required=False, allow_null=True
    )
    building = ProjectScopedPrimaryKeyRelatedField(
        model=Building, project_field="project_id", required=False, allow_null=True
    )
    statuses = serializers.ListField(
        child=serializers.ChoiceField(choices=Unit.Status.choices),
        required=False,
        allow_null=True,
        allow_empty=True,
        max_length=len(Unit.Status.choices),
    )
    limit = serializers.IntegerField(
        required=False, allow_null=True, min_value=1, max_value=matching.MAX_CANDIDATE_LIMIT
    )
    page = serializers.IntegerField(required=False, allow_null=True, min_value=1)
    page_size = serializers.IntegerField(
        required=False,
        allow_null=True,
        min_value=1,
        max_value=DefaultPageNumberPagination.max_page_size,
    )
    weights = serializers.DictField(required=False, allow_null=True)


class MatchReasonSerializer(serializers.Serializer):
    """Сабаб: коди устувор + параметрҳо + матни тайёри тоҷикӣ.

    Ҳам ``code`` ва ҳам ``message`` дода мешаванд: frontend метавонад аз рӯи
    код тарҷумаи худро гирад, вале то он даме ки тарҷума нест, матни сервер
    намоиш дода мешавад — ҳеҷ гоҳ сатри холӣ.
    """

    code = serializers.CharField()
    params = serializers.DictField()
    message = serializers.CharField()


class MatchedUnitSerializer(serializers.Serializer):
    """Як сатри натиҷа. ``unit`` бо намуди сабуки рӯйхат дода мешавад."""

    unit = UnitListSerializer()
    score = serializers.IntegerField(min_value=0, max_value=100)
    matched_reasons = MatchReasonSerializer(many=True)
    mismatched_reasons = MatchReasonSerializer(many=True)
    can_create_interest = serializers.BooleanField()
    can_create_hold = serializers.BooleanField()


class MatchUnitsResponseSerializer(serializers.Serializer):
    """Саҳифаи натиҷа. ``count`` шумораи ПУРРАи мувофиқатҳост, на саҳифа."""

    count = serializers.IntegerField()
    page = serializers.IntegerField()
    page_size = serializers.IntegerField()
    num_pages = serializers.IntegerField()
    results = MatchedUnitSerializer(many=True)
