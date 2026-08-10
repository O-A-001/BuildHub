"""Serializer-ҳои шартнома ва ӯҳдадорӣ (Phase 7.4).

Ҳамон қарордоди Phase 5/6/7.1: serializer танҳо ШАКЛро месанҷад (навъ, ҳудуд,
ҳатмӣ будан). Ҳар қоидае, ки ба ҳолати база вобаста аст — матритсаи гузариш,
ҳисоби ``current_value``, ӯҳдадорӣ, cross-project — дар қабати service бо
транзаксия ва қулф иҷро мешавад.

*** ЧАРО ``current_value``, ``amount``, ``retention_amount`` ХОНДАНӢ-АНД ***

Ҳамаашон СЕРВЕР-ҳисобанд. Агар навишташаванда мебуданд, клиент метавонист
шартномаи 100 000-ро бо ``current_value = 1`` нишон диҳад ва тамоми ҳисоботи
буҷет ва блоки «аз буҷет зиёд» бемаъно мешуд. Қимати онҳо дар payload
хомӯшона нодида гирифта НАМЕШАВАД — майдон умуман вуҷуд надорад, бинобар ин
``DRF`` онро рад мекунад.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from rest_framework import serializers

from .models_contract import (
    Commitment,
    ContractMilestone,
    ContractRetention,
    ContractRevision,
    ProjectContract,
    ProjectContractLine,
)

#: Пул: 16.2 — ҳамон қарордоди модел.
_MONEY_KWARGS: dict[str, Any] = {"max_digits": 16, "decimal_places": 2}
#: Миқдор: 16.3.
_QTY_KWARGS: dict[str, Any] = {"max_digits": 16, "decimal_places": 3}
#: Нархи воҳид: 16.4.
_RATE_KWARGS: dict[str, Any] = {"max_digits": 16, "decimal_places": 4}


class ContractTransitionSerializer(serializers.Serializer):
    """Payload-и умумии action-ҳои гузариш: version ҳатмӣ, reason ихтиёрӣ.

    Ҳатмияти ``reason`` барои suspend/terminate/cancel дар қабати service аст —
    то ду ҳақиқат пайдо нашавад (ҳамон қоидаи ``ProcurementTransitionSerializer``).
    """

    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(required=False, allow_blank=True, default="")


# =============================================================================
# ProjectContract
# =============================================================================
class ProjectContractLineSerializer(serializers.ModelSerializer):
    """Намоиши сатр — ``amount`` СЕРВЕР-ҳисоб."""

    class Meta:
        model = ProjectContractLine
        fields = [
            "id",
            "contract",
            "cost_code",
            "description",
            "quantity",
            "unit",
            "unit_rate",
            "amount",
            "wbs_node",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class ProjectContractLineWriteSerializer(serializers.Serializer):
    """Воридоти сатр. ``amount`` НЕСТ — онро сервер аз миқдор × нарх мебарорад."""

    cost_code = serializers.UUIDField()
    description = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )
    quantity = serializers.DecimalField(
        **_QTY_KWARGS, required=False, allow_null=True, min_value=Decimal("0.001")
    )
    unit = serializers.CharField(max_length=32, required=False, allow_blank=True, default="")
    unit_rate = serializers.DecimalField(**_RATE_KWARGS, min_value=Decimal("0"))
    wbs_node = serializers.UUIDField(required=False, allow_null=True)


class ProjectContractLineCreateSerializer(ProjectContractLineWriteSerializer):
    """Ҳамон воридот + ``contract``: сатр тавассути реестри худ сохта мешавад."""

    contract = serializers.UUIDField()


class ProjectContractLineUpdateSerializer(serializers.Serializer):
    """Навсозии қисмии сатр — танҳо дар шартномаи ``draft`` (гейт дар service)."""

    cost_code = serializers.UUIDField(required=False)
    description = serializers.CharField(max_length=255, required=False, allow_blank=True)
    quantity = serializers.DecimalField(
        **_QTY_KWARGS, required=False, allow_null=True, min_value=Decimal("0.001")
    )
    unit = serializers.CharField(max_length=32, required=False, allow_blank=True)
    unit_rate = serializers.DecimalField(**_RATE_KWARGS, required=False, min_value=Decimal("0"))
    wbs_node = serializers.UUIDField(required=False, allow_null=True)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if not attrs:
            raise serializers.ValidationError("Ҳеҷ майдоне барои навсозӣ дода нашуд.")
        return attrs


class ContractRetentionSerializer(serializers.ModelSerializer):
    class Meta:
        model = ContractRetention
        fields = [
            "id",
            "contract",
            "retention_amount",
            "released_amount",
            "notes",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = [
            "id",
            "contract",
            "retention_amount",
            "created_at",
            "updated_at",
            "row_version",
        ]


class ProjectContractSerializer(serializers.ModelSerializer):
    """Намоиши шартнома + сатрҳо + нигоҳдошт (як дархост, на N+1)."""

    lines = ProjectContractLineSerializer(many=True, read_only=True)
    retention = serializers.SerializerMethodField()
    counterparty_label = serializers.CharField(read_only=True)

    class Meta:
        model = ProjectContract
        fields = [
            "id",
            "project",
            "contract_type",
            "counterparty_supplier",
            "counterparty_name",
            "counterparty_label",
            "contract_number",
            "number",
            "title",
            "currency",
            "start_date",
            "end_date",
            "original_value",
            "current_value",
            "retention_percent",
            "payment_terms",
            "status",
            "file",
            "source_supplier_contract",
            "lines",
            "retention",
            "archived_at",
            "created_by",
            "updated_by",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields

    def get_retention(self, obj: ProjectContract) -> dict[str, Any] | None:
        row = next(iter(obj.retentions.all()), None)
        return ContractRetentionSerializer(row).data if row is not None else None


class ProjectContractCreateSerializer(serializers.Serializer):
    """Воридоти сохтани шартнома.

    ``number``, ``current_value`` ва ``status`` НЕСТанд: рақами дохилиро
    ``allocate_number`` медиҳад, маблағи ҷориро сервер мебарорад ва ҳолати
    шартномаи нав ҳамеша ``draft`` аст — вагарна клиент метавонист шартномаро
    фавран «тасдиқшуда» эълон кунад ва тамоми занҷири тасдиқро гузарад.
    """

    project = serializers.UUIDField()
    contract_type = serializers.ChoiceField(
        choices=ProjectContract.ContractType.choices,
        required=False,
        default=ProjectContract.ContractType.SUPPLIER,
    )
    counterparty_supplier = serializers.UUIDField(required=False, allow_null=True)
    counterparty_name = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )
    contract_number = serializers.CharField(max_length=64)
    title = serializers.CharField(max_length=255)
    currency = serializers.RegexField(
        regex=r"^[A-Z]{3}$",
        required=False,
        default="TJS",
        error_messages={"invalid": "Асъор бояд коди се-ҳарфаи ISO 4217 бошад (масалан TJS)."},
    )
    start_date = serializers.DateField()
    end_date = serializers.DateField(required=False, allow_null=True)
    original_value = serializers.DecimalField(**_MONEY_KWARGS, min_value=Decimal("0.01"))
    retention_percent = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        required=False,
        default=Decimal("0.00"),
        min_value=Decimal("0"),
        max_value=Decimal("100"),
    )
    payment_terms = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )
    file = serializers.UUIDField(required=False, allow_null=True)
    source_supplier_contract = serializers.UUIDField(required=False, allow_null=True)
    lines = ProjectContractLineWriteSerializer(many=True, required=False)


class ProjectContractUpdateSerializer(serializers.Serializer):
    """Таҳрири header — ТАНҲО дар ``draft`` (гейт дар service).

    ``original_value`` ин ҷо ҳаст, зеро дар draft шартнома ҳанӯз имзо
    нашудааст; пас аз тасдиқ ҳамин майдон дигар қабул намешавад ва тағйир
    танҳо тавассути revision меравад.
    """

    contract_type = serializers.ChoiceField(
        choices=ProjectContract.ContractType.choices, required=False
    )
    counterparty_supplier = serializers.UUIDField(required=False, allow_null=True)
    counterparty_name = serializers.CharField(max_length=255, required=False, allow_blank=True)
    contract_number = serializers.CharField(max_length=64, required=False)
    title = serializers.CharField(max_length=255, required=False)
    start_date = serializers.DateField(required=False)
    end_date = serializers.DateField(required=False, allow_null=True)
    original_value = serializers.DecimalField(
        **_MONEY_KWARGS, required=False, min_value=Decimal("0.01")
    )
    retention_percent = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        required=False,
        min_value=Decimal("0"),
        max_value=Decimal("100"),
    )
    payment_terms = serializers.CharField(max_length=255, required=False, allow_blank=True)
    file = serializers.UUIDField(required=False, allow_null=True)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if not attrs:
            raise serializers.ValidationError("Ҳеҷ майдоне барои навсозӣ дода нашуд.")
        return attrs


class ContractReviseSerializer(serializers.Serializer):
    """Revision: сабаб ва тағйири маблағ ҲАТМӢ; ``value_delta`` метавонад манфӣ."""

    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(allow_blank=False)
    value_delta = serializers.DecimalField(**_MONEY_KWARGS)


# =============================================================================
# ContractRevision / ContractMilestone
# =============================================================================
class ContractRevisionSerializer(serializers.ModelSerializer):
    class Meta:
        model = ContractRevision
        fields = [
            "id",
            "contract",
            "sequence",
            "reason",
            "value_delta",
            "snapshot",
            "approved_by",
            "applied",
            "created_by",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class ContractRevisionCreateSerializer(serializers.Serializer):
    """Сохтани revision тавассути реестр — ``contract`` ошкоро дода мешавад."""

    contract = serializers.UUIDField()
    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(allow_blank=False)
    value_delta = serializers.DecimalField(**_MONEY_KWARGS)


class ContractMilestoneSerializer(serializers.ModelSerializer):
    class Meta:
        model = ContractMilestone
        fields = [
            "id",
            "contract",
            "name",
            "due_date",
            "amount",
            "status",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = ["id", "status", "created_at", "updated_at", "row_version"]


class ContractMilestoneWriteSerializer(serializers.Serializer):
    contract = serializers.UUIDField()
    name = serializers.CharField(max_length=255)
    due_date = serializers.DateField()
    amount = serializers.DecimalField(**_MONEY_KWARGS, min_value=Decimal("0"))


class ContractMilestoneUpdateSerializer(serializers.Serializer):
    """Навсозии қисмӣ; ``status`` аз матритсаи гузариш мегузарад (service)."""

    name = serializers.CharField(max_length=255, required=False)
    due_date = serializers.DateField(required=False)
    amount = serializers.DecimalField(**_MONEY_KWARGS, required=False, min_value=Decimal("0"))
    status = serializers.ChoiceField(choices=ContractMilestone.Status.choices, required=False)
    reason = serializers.CharField(required=False, allow_blank=True, default="")

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if not {"name", "due_date", "amount", "status"} & set(attrs):
            raise serializers.ValidationError("Ҳеҷ майдоне барои навсозӣ дода нашуд.")
        return attrs


# =============================================================================
# Commitment
# =============================================================================
class CommitmentSerializer(serializers.ModelSerializer):
    """Ledger-и ӯҳдадорӣ — ПУРРА хонданӣ.

    Сатр танҳо аз манбаи худ (PO/шартнома/CO) навишта мешавад; API-и мустақими
    навишт мавҷуд нест, вагарна ledger аз ҳуҷҷатҳои воқеӣ ҷудо мешуд.
    """

    open_amount = serializers.DecimalField(**_MONEY_KWARGS, read_only=True)

    class Meta:
        model = Commitment
        fields = [
            "id",
            "project",
            "cost_code",
            "source_type",
            "source_id",
            "original_amount",
            "current_amount",
            "released_amount",
            "open_amount",
            "committed_at",
            "status",
            "currency",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class CommitmentReleaseSerializer(serializers.Serializer):
    """Озодкунии қисмӣ ё пурраи ӯҳдадорӣ."""

    expected_version = serializers.IntegerField(min_value=0)
    amount = serializers.DecimalField(**_MONEY_KWARGS, min_value=Decimal("0.01"))
    reason = serializers.CharField(required=False, allow_blank=True, default="")
