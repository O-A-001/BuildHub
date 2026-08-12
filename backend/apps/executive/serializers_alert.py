"""Serializer-ҳои огоҳӣ ва Management Inbox (Phase 10.6).

*** ``metric`` — ВАЛИДАТСИЯ АЗ РӮЙХАТИ САФЕД (§111) ***

``ExecutiveAlertRule.metric`` майдони матнист (реестр дар код мерӯяд ва
``choices``-и модел ҳар илова migration талаб мекард), вале вуруд ҳамеша аз
``alert_metrics.ALERT_METRICS`` мегузарад. Коди ношинос 422-и ФАҲМО мегирад
бо рӯйхати иҷозатдодашуда — на «қоида сохта шуд ва хомӯшона намекор».

*** ЧАРО ``detail`` ``DictField``-и ОЗОД АСТ ***

Мазмуни он аз метрика вобаста аст (қимат, остона, коди лоиҳа). Схемаи собит
ин ҷо дурӯғ мебуд. Вале он ҳеҷ гоҳ PII намегирад — ниг. docstring-и
``models_alert``.
"""

from __future__ import annotations

from rest_framework import serializers

from .alert_metrics import ALERT_METRICS
from .models_alert import (
    AlertCategory,
    AlertOperator,
    AlertSeverity,
    AlertStatus,
    ExecutiveAlert,
    ExecutiveAlertRule,
)

__all__ = [
    "AlertAcknowledgeWriteSerializer",
    "AlertAssignWriteSerializer",
    "AlertDismissWriteSerializer",
    "AlertMetricSerializer",
    "AlertResolveWriteSerializer",
    "AlertRuleSerializer",
    "AlertRuleWriteSerializer",
    "AlertTransitionWriteSerializer",
    "ExecutiveAlertSerializer",
    "InboxItemSerializer",
    "InboxSerializer",
    "ManualAlertWriteSerializer",
]

MAX_TEXT = 2000


# =============================================================================
# Реестри метрика (танҳо хониш)
# =============================================================================
class AlertMetricSerializer(serializers.Serializer):
    """``GET /executive/alert-metrics/`` — рӯйхати САФЕД барои конструктори UI."""

    code = serializers.CharField()
    name_key = serializers.CharField()
    category = serializers.CharField()
    unit = serializers.CharField()
    permission = serializers.CharField(allow_null=True)
    higher_is_worse = serializers.BooleanField()


# =============================================================================
# Қоида
# =============================================================================
class AlertRuleSerializer(serializers.ModelSerializer):
    class Meta:
        model = ExecutiveAlertRule
        fields = [
            "id",
            "code",
            "name",
            "description",
            "category",
            "metric",
            "operator",
            "threshold",
            "severity",
            "is_active",
            "auto_resolve",
            "cooldown_hours",
            "row_version",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class AlertRuleWriteSerializer(serializers.Serializer):
    code = serializers.RegexField(r"^[a-z0-9_]{1,64}$", max_length=64)
    name = serializers.CharField(max_length=255)
    description = serializers.CharField(
        required=False, allow_blank=True, default="", max_length=MAX_TEXT
    )
    category = serializers.ChoiceField(choices=AlertCategory.choices)
    metric = serializers.CharField(max_length=64)
    operator = serializers.ChoiceField(choices=AlertOperator.choices)
    threshold = serializers.DecimalField(max_digits=18, decimal_places=4)
    severity = serializers.ChoiceField(
        choices=AlertSeverity.choices, required=False, default=AlertSeverity.WARNING
    )
    is_active = serializers.BooleanField(required=False, default=True)
    auto_resolve = serializers.BooleanField(required=False, default=True)
    cooldown_hours = serializers.IntegerField(required=False, default=0, min_value=0, max_value=720)
    expected_version = serializers.IntegerField(required=False, write_only=True)

    def validate_metric(self, value: str) -> str:
        """§111 — танҳо коди реестри КОД."""
        if value not in ALERT_METRICS:
            raise serializers.ValidationError(
                f"Метрикаи ношинос. Иҷозатдодашуда: {', '.join(sorted(ALERT_METRICS))}."
            )
        return value


# =============================================================================
# Огоҳӣ
# =============================================================================
class ExecutiveAlertSerializer(serializers.ModelSerializer):
    source_link = serializers.DictField(read_only=True)

    class Meta:
        model = ExecutiveAlert
        fields = [
            "id",
            "rule",
            "rule_code",
            "category",
            "severity",
            "title_key",
            "detail",
            "project",
            "fingerprint",
            "status",
            "metric_value",
            "threshold_value",
            "first_seen_at",
            "last_seen_at",
            "occurrence_count",
            "acknowledged_at",
            "resolved_at",
            "resolved_reason",
            "ready_for_review",
            "dismissed_reason",
            "source_type",
            "source_id",
            "source_link",
            "row_version",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class ManualAlertWriteSerializer(serializers.Serializer):
    """Огоҳии ДАСТӢ. ``source_type``/``source_id`` ҲАТМӢ (§132)."""

    category = serializers.ChoiceField(choices=AlertCategory.choices)
    severity = serializers.ChoiceField(choices=AlertSeverity.choices)
    title_key = serializers.CharField(max_length=128)
    detail = serializers.DictField(required=False, default=dict)
    project = serializers.UUIDField(required=False, allow_null=True)
    source_type = serializers.CharField(max_length=32)
    source_id = serializers.CharField(max_length=64)


class AlertAcknowledgeWriteSerializer(serializers.Serializer):
    note = serializers.CharField(required=False, allow_blank=True, default="", max_length=MAX_TEXT)


class AlertAssignWriteSerializer(serializers.Serializer):
    user = serializers.UUIDField()
    note = serializers.CharField(required=False, allow_blank=True, default="", max_length=MAX_TEXT)


class AlertTransitionWriteSerializer(serializers.Serializer):
    to_status = serializers.ChoiceField(choices=AlertStatus.choices)
    reason = serializers.CharField(
        required=False, allow_blank=True, default="", max_length=MAX_TEXT
    )


class AlertResolveWriteSerializer(serializers.Serializer):
    reason = serializers.CharField(
        required=False, allow_blank=True, default="", max_length=MAX_TEXT
    )


class AlertDismissWriteSerializer(serializers.Serializer):
    """Сабаб ҲАТМИСТ — вагарна «рад» ҳазфи хомӯш мешуд.

    ``allow_blank=True`` ҚАСДАН аст: санҷиши холӣ будан дар СЕРВИС меравад ва
    ``ALERT``-и домен 422 медиҳад. Агар serializer онро мебаст, ҳамон қоида
    ду ҷо (400-и схема ва 422-и домен) мезист ва мизоҷ ду коди гуногун
    мегирифт.
    """

    reason = serializers.CharField(allow_blank=True, max_length=MAX_TEXT)


# =============================================================================
# Inbox
# =============================================================================
class InboxItemSerializer(serializers.Serializer):
    kind = serializers.CharField()
    id = serializers.CharField()
    title_key = serializers.CharField()
    severity = serializers.CharField()
    category = serializers.CharField()
    status = serializers.CharField()
    project_id = serializers.CharField(allow_null=True)
    due_date = serializers.DateField(allow_null=True)
    #: §132 — ``{type, id, url}``. Ҳеҷ банд бе он намеояд.
    source_link = serializers.DictField()


class InboxSerializer(serializers.Serializer):
    generated_at = serializers.DateTimeField()
    counts = serializers.DictField(child=serializers.IntegerField())
    sections = serializers.DictField(
        child=serializers.ListField(child=serializers.DictField()),
        help_text=(
            "Бахшҳо: critical, due_today, overdue, awaiting_my_decision, "
            "acknowledged, resolved. Ҳар банд ``source_link``-и худро дорад."
        ),
    )
