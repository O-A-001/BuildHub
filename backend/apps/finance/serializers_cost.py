"""Serializer-ҳои хароҷоти воқеӣ, тақсим ва интиқол (Phase 7.6).

Ҳамон қарордоди мавҷҳои пешин: serializer танҳо ШАКЛро месанҷад (навъ, ҳудуд,
ҳатмӣ будан). Ҳар қоидае, ки ба ҳолати база вобаста аст — ҳисоби дукарата,
ҷамъи тақсим, давраи молиявӣ, cross-project — дар ``services_cost`` бо
транзаксия ва қулф иҷро мешавад.

*** КАДОМ МАЙДОНҲО ХОНДАНӢ-АНД ВА ЧАРО ***

``status``, ``posted_at``, ``reversed_by``, ``percentage``,
``unallocated_amount`` — ҳамаашон СЕРВЕР-ҳисобанд ва дар serializer-и воридот
УМУМАН ВУҶУД НАДОРАНД (на «нодида гирифта мешаванд»). Агар клиент
``status="posted"`` фиристода метавонист, тамоми дарвозаи ``ensure_open`` ва
санҷиши ҳисоби дукарата давр зада мешуд; агар ``percentage``-ро мефиристод,
фоиз ва маблағ ду ҳақиқати гуногун мешуданд.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from rest_framework import serializers

from .models_cost import CostAllocation, CostTransfer, ProjectCostTransaction

#: Пул: 16.2 — ҳамон қарордоди модел.
_MONEY_KWARGS: dict[str, Any] = {"max_digits": 16, "decimal_places": 2}
#: Миқдор: 16.3.
_QTY_KWARGS: dict[str, Any] = {"max_digits": 16, "decimal_places": 3}


class CostVersionSerializer(serializers.Serializer):
    """Payload-и умумии action-ҳо: version ҳатмӣ, reason ихтиёрӣ."""

    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(required=False, allow_blank=True, default="")


class CostReverseSerializer(serializers.Serializer):
    """Сторно: сабаб ҲАТМӢ — сторнои бесабаб ledger-ро шарҳ намедиҳад."""

    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(allow_blank=False)
    #: Пешфарз имрӯз — ниг. ``services_cost.reverse_transaction``.
    reversal_date = serializers.DateField(required=False, allow_null=True)


# =============================================================================
# CostAllocation
# =============================================================================
class CostAllocationSerializer(serializers.ModelSerializer):
    """Намоиши тақсим — ``percentage`` СЕРВЕР-ҳисоб."""

    class Meta:
        model = CostAllocation
        fields = [
            "id",
            "transaction",
            "cost_code",
            "wbs_node",
            "building",
            "task",
            "amount",
            "percentage",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class CostAllocationRowSerializer(serializers.Serializer):
    """Як сатри тақсим дар дохили ``allocate``."""

    cost_code = serializers.UUIDField()
    wbs_node = serializers.UUIDField(required=False, allow_null=True)
    building = serializers.UUIDField(required=False, allow_null=True)
    task = serializers.UUIDField(required=False, allow_null=True)
    amount = serializers.DecimalField(**_MONEY_KWARGS, min_value=Decimal("0.01"))


class CostAllocationCreateSerializer(CostAllocationRowSerializer):
    """Сохтани тақсим тавассути реестри худ — ``transaction`` ошкоро."""

    transaction = serializers.UUIDField()


class CostAllocateSerializer(serializers.Serializer):
    """Тақсими яквақтаи чанд сатр (action-и ``allocations`` дар транзаксия)."""

    expected_version = serializers.IntegerField(min_value=0)
    allocations = CostAllocationRowSerializer(many=True, allow_empty=False)


class CostAllocationUpdateSerializer(serializers.Serializer):
    cost_code = serializers.UUIDField(required=False)
    wbs_node = serializers.UUIDField(required=False, allow_null=True)
    building = serializers.UUIDField(required=False, allow_null=True)
    task = serializers.UUIDField(required=False, allow_null=True)
    amount = serializers.DecimalField(**_MONEY_KWARGS, required=False, min_value=Decimal("0.01"))

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if not attrs:
            raise serializers.ValidationError("Ҳеҷ майдоне барои навсозӣ дода нашуд.")
        return attrs


# =============================================================================
# ProjectCostTransaction
# =============================================================================
class ProjectCostTransactionSerializer(serializers.ModelSerializer):
    """Намоиши сатри ledger + тақсимҳои он (як дархост, на N+1)."""

    allocations = CostAllocationSerializer(many=True, read_only=True)
    allocated_amount = serializers.DecimalField(**_MONEY_KWARGS, read_only=True)
    unallocated_amount = serializers.DecimalField(**_MONEY_KWARGS, read_only=True)

    class Meta:
        model = ProjectCostTransaction
        fields = [
            "id",
            "project",
            "cost_code",
            "category",
            "source_type",
            "source_id",
            "basis",
            "transaction_date",
            "currency",
            "amount",
            "quantity",
            "description",
            "status",
            "posted_at",
            "reversed_by",
            "wbs_node",
            "building",
            "allocations",
            "allocated_amount",
            "unallocated_amount",
            "created_by",
            "updated_by",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class ProjectCostTransactionCreateSerializer(serializers.Serializer):
    """Воридоти сабти ДАСТИИ хароҷот.

    ``basis`` ошкоро талаб мешавад ва пешфарз НАДОРАД: «ин рақам ӯҳдадорист,
    қарзи эҳтимолист, хароҷоти воқеист ё ҳаракати пул?» саволест, ки танҳо
    одам ҷавоб дода метавонад, ва пешфарзи хомӯш маҳз ҳамон ҷои пайдоиши
    ҳисоби дукарата мебуд.

    ``source_type``/``source_id`` низ ин ҷо ҳастанд, то воридоти маълумот аз
    системаи кӯҳна манбаи худро нигоҳ дорад — ва ҳамон маҳдудияти ягонагӣ
    воридоти такрориро банд кунад.
    """

    project = serializers.UUIDField()
    cost_code = serializers.UUIDField()
    category = serializers.UUIDField(required=False, allow_null=True)
    basis = serializers.ChoiceField(choices=ProjectCostTransaction.Basis.choices)
    source_type = serializers.ChoiceField(
        choices=ProjectCostTransaction.SourceType.choices,
        required=False,
        default=ProjectCostTransaction.SourceType.MANUAL,
    )
    source_id = serializers.UUIDField(required=False, allow_null=True)
    transaction_date = serializers.DateField()
    currency = serializers.RegexField(
        regex=r"^[A-Z]{3}$",
        required=False,
        default="TJS",
        error_messages={"invalid": "Асъор бояд коди се-ҳарфаи ISO 4217 бошад (масалан TJS)."},
    )
    amount = serializers.DecimalField(**_MONEY_KWARGS)
    quantity = serializers.DecimalField(
        **_QTY_KWARGS, required=False, allow_null=True, min_value=Decimal("0")
    )
    description = serializers.CharField(
        max_length=512, required=False, allow_blank=True, default=""
    )
    wbs_node = serializers.UUIDField(required=False, allow_null=True)
    building = serializers.UUIDField(required=False, allow_null=True)

    def validate_amount(self, value: Decimal) -> Decimal:
        if value == Decimal("0"):
            raise serializers.ValidationError("Маблағи хароҷот сифр буда наметавонад.")
        return value


class ProjectCostTransactionUpdateSerializer(serializers.Serializer):
    """Таҳрир — ТАНҲО дар ``pending`` (гейт дар service).

    ``basis``, ``source_type`` ва ``source_id`` НЕСТанд: иваз кардани онҳо
    маънои «ин сатр акнун ченаки дигар/манбаи дигар аст»-ро медод ва
    маҳдудияти ягонагиро давр мезад — сатри ҳамон манбаъ ду бор дар ду ченак
    пайдо мешуд.
    """

    cost_code = serializers.UUIDField(required=False)
    category = serializers.UUIDField(required=False, allow_null=True)
    transaction_date = serializers.DateField(required=False)
    currency = serializers.RegexField(regex=r"^[A-Z]{3}$", required=False)
    amount = serializers.DecimalField(**_MONEY_KWARGS, required=False)
    quantity = serializers.DecimalField(
        **_QTY_KWARGS, required=False, allow_null=True, min_value=Decimal("0")
    )
    description = serializers.CharField(max_length=512, required=False, allow_blank=True)
    wbs_node = serializers.UUIDField(required=False, allow_null=True)
    building = serializers.UUIDField(required=False, allow_null=True)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if not attrs:
            raise serializers.ValidationError("Ҳеҷ майдоне барои навсозӣ дода нашуд.")
        return attrs


# =============================================================================
# CostTransfer
# =============================================================================
class CostTransferSerializer(serializers.ModelSerializer):
    class Meta:
        model = CostTransfer
        fields = [
            "id",
            "project",
            "from_cost_code",
            "to_cost_code",
            "from_wbs",
            "to_wbs",
            "amount",
            "currency",
            "transfer_date",
            "reason",
            "status",
            "approved_by",
            "approved_at",
            "applied_at",
            "from_transaction",
            "to_transaction",
            "created_by",
            "updated_by",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class CostTransferCreateSerializer(serializers.Serializer):
    """Воридоти интиқол. ``reason`` ҲАТМӢ — ниг. docstring-и ``CostTransfer``."""

    project = serializers.UUIDField()
    from_cost_code = serializers.UUIDField()
    to_cost_code = serializers.UUIDField()
    from_wbs = serializers.UUIDField(required=False, allow_null=True)
    to_wbs = serializers.UUIDField(required=False, allow_null=True)
    amount = serializers.DecimalField(**_MONEY_KWARGS, min_value=Decimal("0.01"))
    currency = serializers.RegexField(regex=r"^[A-Z]{3}$", required=False, default="TJS")
    transfer_date = serializers.DateField(required=False, allow_null=True)
    reason = serializers.CharField(allow_blank=False)
