"""Serializer-ҳои фармоиши тағйирот (Phase 7.8).

Ҳамон қарордоди Phase 5/6/7: serializer танҳо ШАКЛро месанҷад (навъ, ҳудуд,
ҳатмӣ будан). Ҳар қоидае, ки ба ҳолати база вобаста аст — матритсаи гузариш,
буҷети фаъол, cross-project, идемпотентии татбиқ — дар қабати service бо
транзаксия ва қулф иҷро мешавад.

*** ЧАРО ``cost_impact`` МАЙДОНИ ВОРИДОТ НЕСТ ***

Он ҷамъи сатрҳост ва ТАНҲО сервер онро менависад. ``read_only`` кофӣ намебуд:
он қимати клиентро ХОМӮШОНА мепартояд ва корбар боварӣ мекунад, ки «таъсири
5 000»-и ӯ қабул шуд. Ин ҷо чунин майдон умуман вуҷуд надорад — ``DRF`` онро
ҳамчун калиди номаълум мебинад ва ҳисоб намекунад.

*** ЧАРО ``applied_at``/``approved_by`` ХОНДАНӢ-АНД ***

Онҳо далели он чи РӮЙ ДОД мебошанд, на дархости корбар. Агар навишташаванда
мебуданд, клиент метавонист CO-ро «татбиқшуда» эълон кунад ва буҷетро бе ҳеҷ
ҳисоб иваз намуда, ҳисоботро вайрон кунад.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from rest_framework import serializers

from .models_change_order import ChangeOrder, ChangeOrderImpact, ChangeOrderLine

#: Пул: 16.2 — ҳамон қарордоди модел.
_MONEY_KWARGS: dict[str, Any] = {"max_digits": 16, "decimal_places": 2}
#: Миқдор: 16.3.
_QTY_KWARGS: dict[str, Any] = {"max_digits": 16, "decimal_places": 3}
#: Нархи воҳид: 16.4. ``min_value`` НЕСТ — нархи манфӣ камкунии ҳаҷмро ифода
#: мекунад (ниг. docstring-и ``ChangeOrderLine``).
_RATE_KWARGS: dict[str, Any] = {"max_digits": 16, "decimal_places": 4}

_AUDIT_FIELDS = ["created_by", "updated_by", "created_at", "updated_at", "row_version"]


class ChangeOrderTransitionSerializer(serializers.Serializer):
    """Payload-и умумии гузариш: version ҳатмӣ, сабаб ихтиёрӣ.

    Ҳатмияти сабаб барои reject/cancel дар қабати service аст — то ду ҳақиқат
    пайдо нашавад (ҳамон қоидаи ``ContractTransitionSerializer``).
    """

    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(required=False, allow_blank=True, default="")


class ChangeOrderReasonRequiredSerializer(serializers.Serializer):
    """Reject/cancel — сабаб ҲАТМӢ ҳатто дар сатҳи шакл."""

    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(allow_blank=False)


# =============================================================================
# Сатрҳо
# =============================================================================
class ChangeOrderLineSerializer(serializers.ModelSerializer):
    """Намоиши сатр — ``amount`` СЕРВЕР-ҳисоб."""

    class Meta:
        model = ChangeOrderLine
        fields = [
            "id",
            "change_order",
            "cost_code",
            "description",
            "quantity",
            "unit",
            "unit_rate",
            "amount",
            "wbs_node",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class ChangeOrderLineWriteSerializer(serializers.Serializer):
    """Воридоти сатр. ``amount`` НЕСТ — онро сервер аз миқдор × нарх мебарорад."""

    cost_code = serializers.UUIDField()
    description = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )
    quantity = serializers.DecimalField(
        **_QTY_KWARGS, required=False, allow_null=True, min_value=Decimal("0.001")
    )
    unit = serializers.CharField(max_length=32, required=False, allow_blank=True, default="")
    unit_rate = serializers.DecimalField(**_RATE_KWARGS)
    wbs_node = serializers.UUIDField(required=False, allow_null=True)


class ChangeOrderLineCreateSerializer(ChangeOrderLineWriteSerializer):
    """Ҳамон воридот + ``change_order``: сатр тавассути реестри худ сохта мешавад."""

    change_order = serializers.UUIDField()


class ChangeOrderLineUpdateSerializer(serializers.Serializer):
    """Навсозии қисмии сатр — танҳо дар CO-и ``draft`` (гейт дар service)."""

    cost_code = serializers.UUIDField(required=False)
    description = serializers.CharField(max_length=255, required=False, allow_blank=True)
    quantity = serializers.DecimalField(
        **_QTY_KWARGS, required=False, allow_null=True, min_value=Decimal("0.001")
    )
    unit = serializers.CharField(max_length=32, required=False, allow_blank=True)
    unit_rate = serializers.DecimalField(**_RATE_KWARGS, required=False)
    wbs_node = serializers.UUIDField(required=False, allow_null=True)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if not attrs:
            raise serializers.ValidationError("Ҳеҷ майдоне барои навсозӣ дода нашуд.")
        return attrs


# =============================================================================
# Impact
# =============================================================================
class ChangeOrderImpactSerializer(serializers.ModelSerializer):
    """Сабти «чӣ ба чӣ иваз шуд» — ПУРРА хонданӣ."""

    delta = serializers.DecimalField(**_MONEY_KWARGS, read_only=True)

    class Meta:
        model = ChangeOrderImpact
        fields = [
            "id",
            "change_order",
            "target_type",
            "target_id",
            "amount_before",
            "amount_after",
            "delta",
            "applied_at",
            "created_at",
            "row_version",
        ]
        read_only_fields = fields


# =============================================================================
# ChangeOrder
# =============================================================================
class ChangeOrderSerializer(serializers.ModelSerializer):
    """Намоиши CO + сатрҳо + таъсирҳо (як дархост, на N+1)."""

    lines = ChangeOrderLineSerializer(many=True, read_only=True)
    impacts = ChangeOrderImpactSerializer(many=True, read_only=True)
    is_applied = serializers.BooleanField(read_only=True)

    class Meta:
        model = ChangeOrder
        fields = [
            "id",
            "project",
            "contract",
            "number",
            "title",
            "change_type",
            "reason",
            "status",
            "cost_impact",
            "schedule_impact_days",
            "currency",
            "requested_by",
            "approved_by",
            "effective_date",
            "applied_at",
            "is_applied",
            "lines",
            "impacts",
            "archived_at",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class ChangeOrderCreateSerializer(serializers.Serializer):
    """Воридоти сохтани CO.

    ``number``, ``status``, ``cost_impact``, ``approved_by`` ва ``applied_at``
    НЕСТанд: рақамро ``allocate_number`` медиҳад, ҳолати ҳуҷҷати нав ҳамеша
    ``draft`` аст ва боқимонда натиҷаи амалҳои сервер мебошанд.
    """

    project = serializers.UUIDField()
    contract = serializers.UUIDField(required=False, allow_null=True)
    title = serializers.CharField(max_length=255)
    change_type = serializers.ChoiceField(
        choices=ChangeOrder.ChangeType.choices,
        required=False,
        default=ChangeOrder.ChangeType.SCOPE_CHANGE,
    )
    #: Сабаб ҲАТМист — ҳам ин ҷо, ҳам дар service, ҳам дар БАЗА.
    reason = serializers.CharField(allow_blank=False)
    schedule_impact_days = serializers.IntegerField(required=False, default=0)
    currency = serializers.RegexField(
        regex=r"^[A-Z]{3}$",
        required=False,
        allow_blank=True,
        default="",
        error_messages={"invalid": "Асъор бояд коди се-ҳарфаи ISO 4217 бошад (масалан TJS)."},
    )
    effective_date = serializers.DateField(required=False, allow_null=True)
    lines = ChangeOrderLineWriteSerializer(many=True, required=False)


class ChangeOrderUpdateSerializer(serializers.Serializer):
    """Таҳрири header — ТАНҲО дар ``draft`` (гейт дар service)."""

    contract = serializers.UUIDField(required=False, allow_null=True)
    title = serializers.CharField(max_length=255, required=False)
    change_type = serializers.ChoiceField(choices=ChangeOrder.ChangeType.choices, required=False)
    reason = serializers.CharField(required=False, allow_blank=False)
    schedule_impact_days = serializers.IntegerField(required=False)
    effective_date = serializers.DateField(required=False, allow_null=True)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if not attrs:
            raise serializers.ValidationError("Ҳеҷ майдоне барои навсозӣ дода нашуд.")
        return attrs
