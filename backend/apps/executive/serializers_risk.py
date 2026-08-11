"""Serializer-ҳои феҳристи хатар (Phase 10.5).

*** ЧАРО ``exposure``/``level``/``status`` ДАР ВУРУД НЕСТАНД ***

Ҳар се СЕРВЕРӢ мебошанд:

* ``exposure`` = ``probability × impact`` (``ProjectRisk.apply_scores``);
* ``level`` аз ``exposure`` бо остонаи константа;
* ``status`` танҳо аз ``POST {id}/transition/`` ҳаракат мекунад — вагарна
  матритсаи §110 бемаъно мешуд.

``ModelSerializer``-и вурудӣ ҚАСДАН нест: ``.save()``-и он ҳамаи ин
дарвозаҳоро гузашта метавонист. Вуруд ``Serializer``-и ОШКОР аст ва
навиштан ҳамеша аз ``services_risk`` меравад.
"""

from __future__ import annotations

from rest_framework import serializers

from .models_risk import (
    MitigationStatus,
    ProjectRisk,
    RiskAssessment,
    RiskCategory,
    RiskMitigationAction,
    RiskReview,
    RiskStatus,
    RiskStatusHistory,
    RiskVisibility,
)

__all__ = [
    "RiskAssessWriteSerializer",
    "RiskAssessmentSerializer",
    "RiskCategorySerializer",
    "RiskCategoryWriteSerializer",
    "RiskMatrixCellSerializer",
    "RiskMatrixSerializer",
    "RiskMitigationSerializer",
    "RiskMitigationWriteSerializer",
    "RiskReviewSerializer",
    "RiskSerializer",
    "RiskStatusHistorySerializer",
    "RiskTransitionWriteSerializer",
    "RiskWriteSerializer",
]

MAX_TEXT = 4000


# =============================================================================
# Луғати категория
# =============================================================================
class RiskCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = RiskCategory
        fields = [
            "id",
            "code",
            "name",
            "sort_order",
            "is_system",
            "is_active",
            "row_version",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class RiskCategoryWriteSerializer(serializers.Serializer):
    """``code`` бо regex маҳдуд аст: он ба ҳисобот ва ба қоидаҳои системавӣ
    меравад ва фосила/аломати махсус дар он ҳисоботро мешикаст."""

    code = serializers.RegexField(r"^[a-z0-9_]{1,32}$", max_length=32)
    name = serializers.CharField(max_length=255)
    sort_order = serializers.IntegerField(required=False, default=0)
    is_active = serializers.BooleanField(required=False, default=True)
    expected_version = serializers.IntegerField(required=False, write_only=True)


# =============================================================================
# Хатар
# =============================================================================
class RiskSerializer(serializers.ModelSerializer):
    """Хониши хатар. ``category_code`` барои UI, то он пурсиши дуюм накунад."""

    category_code = serializers.CharField(source="category.code", read_only=True)
    open_mitigations = serializers.SerializerMethodField()

    class Meta:
        model = ProjectRisk
        fields = [
            "id",
            "project",
            "portfolio",
            "title",
            "description",
            "category",
            "category_code",
            "probability",
            "impact",
            "exposure",
            "level",
            "status",
            "owner",
            "identified_at",
            "review_date",
            "due_date",
            "source",
            "rule_code",
            "visibility",
            "closed_at",
            "close_reason",
            "open_mitigations",
            "row_version",
            "created_at",
            "updated_at",
        ]
        # ҲАМА майдонҳо танҳо барои ХОНИШ: навиштан аз ``services_risk``
        # меравад ва ``RiskWriteSerializer`` вурудро ошкоро эълон мекунад.
        read_only_fields = fields

    def get_open_mitigations(self, obj) -> int:
        """Шумораи чораҳои КУШОДА.

        ``annotate`` дар queryset-и view гузошта мешавад; ин ҷо ``getattr``
        бо пешфарз аст, то serializer берун аз он контекст низ кор кунад
        (масалан дар ҷавоби ``create``).
        """
        return int(getattr(obj, "open_mitigation_count", 0) or 0)


class RiskWriteSerializer(serializers.Serializer):
    """Сохтан/таҳрири хатар.

    ``exposure``/``level``/``status`` ин ҷо НЕСТАНД — ниг. docstring-и модул.
    ``category`` бо КОД дода мешавад, на бо ID: код қарордоди устувор аст ва
    ҳамон чизест, ки қоидаҳои системавӣ истифода мебаранд.
    """

    title = serializers.CharField(max_length=255)
    description = serializers.CharField(
        required=False, allow_blank=True, default="", max_length=MAX_TEXT
    )
    category_code = serializers.RegexField(r"^[a-z0-9_]{1,32}$", max_length=32)
    probability = serializers.IntegerField(min_value=1, max_value=5)
    impact = serializers.IntegerField(min_value=1, max_value=5)
    project = serializers.UUIDField(required=False, allow_null=True)
    portfolio = serializers.UUIDField(required=False, allow_null=True)
    owner = serializers.UUIDField(required=False, allow_null=True)
    identified_at = serializers.DateField(required=False)
    review_date = serializers.DateField(required=False, allow_null=True)
    due_date = serializers.DateField(required=False, allow_null=True)
    visibility = serializers.ChoiceField(
        choices=RiskVisibility.choices, required=False, default=RiskVisibility.NORMAL
    )
    expected_version = serializers.IntegerField(required=False, write_only=True)


class RiskAssessWriteSerializer(serializers.Serializer):
    """``POST /executive/risks/{id}/assess/``."""

    probability = serializers.IntegerField(min_value=1, max_value=5)
    impact = serializers.IntegerField(min_value=1, max_value=5)
    comment = serializers.CharField(
        required=False, allow_blank=True, default="", max_length=MAX_TEXT
    )


class RiskTransitionWriteSerializer(serializers.Serializer):
    """``POST /executive/risks/{id}/transition/``.

    ``reason`` ин ҷо ``required=False`` аст, вале барои
    ``accepted|closed|cancelled`` дар СЕРВИС ҳатмӣ мешавад — санҷиш ба
    ҳолати мақсад вобаста аст ва serializer онро намедонад.
    """

    to_status = serializers.ChoiceField(choices=RiskStatus.choices)
    reason = serializers.CharField(
        required=False, allow_blank=True, default="", max_length=MAX_TEXT
    )
    expected_version = serializers.IntegerField(required=False, write_only=True)


# =============================================================================
# Чора, баҳогузорӣ, бознигарӣ, таърих
# =============================================================================
class RiskMitigationSerializer(serializers.ModelSerializer):
    class Meta:
        model = RiskMitigationAction
        fields = [
            "id",
            "risk",
            "action",
            "owner",
            "due_date",
            "status",
            "progress_percent",
            "completed_at",
            "note",
            "row_version",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class RiskMitigationWriteSerializer(serializers.Serializer):
    """``completed_at`` вуруд НАМЕГИРАД — он ФАКТи сервер аст."""

    action = serializers.CharField(max_length=MAX_TEXT)
    owner = serializers.UUIDField(required=False, allow_null=True)
    due_date = serializers.DateField(required=False, allow_null=True)
    status = serializers.ChoiceField(
        choices=MitigationStatus.choices, required=False, default=MitigationStatus.PLANNED
    )
    progress_percent = serializers.IntegerField(
        required=False, default=0, min_value=0, max_value=100
    )
    note = serializers.CharField(required=False, allow_blank=True, default="", max_length=MAX_TEXT)
    expected_version = serializers.IntegerField(required=False, write_only=True)


class RiskAssessmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = RiskAssessment
        fields = [
            "id",
            "risk",
            "probability",
            "impact",
            "exposure",
            "comment",
            "assessed_by",
            "assessed_at",
            "created_at",
        ]
        read_only_fields = fields


class RiskReviewSerializer(serializers.ModelSerializer):
    class Meta:
        model = RiskReview
        fields = [
            "id",
            "risk",
            "old_probability",
            "new_probability",
            "old_impact",
            "new_impact",
            "comment",
            "reviewed_by",
            "reviewed_at",
            "created_at",
        ]
        read_only_fields = fields


class RiskStatusHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = RiskStatusHistory
        fields = ["id", "risk", "from_status", "to_status", "reason", "actor", "created_at"]
        read_only_fields = fields


# =============================================================================
# Матритса (§58)
# =============================================================================
class RiskMatrixCellSerializer(serializers.Serializer):
    probability = serializers.IntegerField()
    impact = serializers.IntegerField()
    exposure = serializers.IntegerField()
    level = serializers.CharField()
    count = serializers.IntegerField()
    #: Барои клик: UI аз хона ба рӯйхати ҳамон хатарҳо мегузарад (§58).
    risk_ids = serializers.ListField(child=serializers.CharField())


class RiskMatrixSerializer(serializers.Serializer):
    size = serializers.IntegerField()
    total = serializers.IntegerField()
    levels = serializers.DictField(child=serializers.IntegerField())
    cells = RiskMatrixCellSerializer(many=True)
