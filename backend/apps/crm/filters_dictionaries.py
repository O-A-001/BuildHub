"""Филтрҳои луғатҳои CRM ва дастаи фурӯш.

Дар ин ҷо танҳо он чизе ҳаст, ки ``filterset_fields``-и оддӣ ифода карда
наметавонад: филтри ``scope`` (глобалӣ ё аз они ширкат).

**``include_inactive`` дар ин ҷо НЕСТ** ва ин қасдан аст: он на филтри маълумот,
балки қарори ДОИРАИ асосии рӯйхат аст ва дар ``get_queryset`` татбиқ мешавад
(ҳамон ҷое, ки ``dictionary_queryset`` даъват мешавад). Агар он филтр мебуд,
``retrieve``-и сатри ғайрифаъол ба он вобаста мешуд ва сатри кӯҳна, ки ба он
lead-ҳои архивӣ истинод мекунанд, аз рӯи ID низ 404 медод.
"""

from __future__ import annotations

from django_filters import rest_framework as filters

from .models import ActivityType, DealStage, LeadSource, LostReason, SalesTeam

#: Қиматҳои филтри ``scope``.
SCOPE_GLOBAL = "global"
SCOPE_COMPANY = "company"
_SCOPE_CHOICES = ((SCOPE_GLOBAL, "Global"), (SCOPE_COMPANY, "Company"))


class _DictionaryFilter(filters.FilterSet):
    """Асоси филтри луғат — филтри ``scope``.

    Рӯйхат ҳамеша ҳам сатрҳои глобалӣ ва ҳам сатрҳои ширкатро бармегардонад;
    ``scope`` ба саҳифаи танзимот имкон медиҳад, ки танҳо сатрҳои ХУДРО (он чи
    ширкат таҳрир карда метавонад) ҷудо нишон диҳад.
    """

    scope = filters.ChoiceFilter(choices=_SCOPE_CHOICES, method="filter_scope")

    def filter_scope(self, queryset, name, value):
        if value == SCOPE_GLOBAL:
            return queryset.filter(company__isnull=True)
        if value == SCOPE_COMPANY:
            return queryset.filter(company__isnull=False)
        return queryset


class LeadSourceFilter(_DictionaryFilter):
    """Филтри манбаи lead."""

    class Meta:
        model = LeadSource
        fields = ["code", "source_type", "is_active"]


class LostReasonFilter(_DictionaryFilter):
    """Филтри сабаби бохт."""

    class Meta:
        model = LostReason
        fields = ["code", "is_active"]


class ActivityTypeFilter(_DictionaryFilter):
    """Филтри навъи фаъолият."""

    class Meta:
        model = ActivityType
        fields = ["code", "is_active"]


class DealStageFilter(_DictionaryFilter):
    """Филтри марҳилаи қубур.

    ``is_system`` ва ``is_closed`` филтрҳои амалианд: аввалӣ ба саҳифаи танзимот
    («кадомашро таҳрир кардан мумкин аст»), дуюмӣ ба ҳисоботи қубур («марҳилаҳои
    хотимавиро ҷудо кун») лозим мешавад.
    """

    class Meta:
        model = DealStage
        fields = ["code", "is_active", "is_system", "is_closed"]


class SalesTeamFilter(filters.FilterSet):
    """Филтри дастаи фурӯш.

    ``scope`` вуҷуд надорад: даста ҳамеша аз они як ширкат аст ва сатри глобалӣ
    надорад.
    """

    #: Дастаҳое, ки корбари додашуда узви онҳост (M2M).
    member = filters.UUIDFilter(field_name="members__id")
    project = filters.UUIDFilter(field_name="projects__id")

    class Meta:
        model = SalesTeam
        fields = ["code", "is_active", "manager"]
