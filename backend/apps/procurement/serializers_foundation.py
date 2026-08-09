"""Serializer-ҳои пойдевори таъминот (Phase 6.1).

Ҳамон қарордоди Phase 5: serializer танҳо ШАКЛро месанҷад (навъ, ҳудуд,
ҳатмӣ будан); ҳар қоидае, ки ба ҳолати база вобаста аст, дар қабати
service/view бо transaction ва қулф иҷро мешавад. ``expected_version`` дар
mutation-ҳо ҲАТМист — онро ``InventoryViewSetMixin`` аз payload мехонад,
бинобар ин ин ҷо майдони алоҳида надорад.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from rest_framework import serializers

from apps.memberships.models import Membership

from .models_foundation import ApprovalPolicy, ApprovalStep, ProcurementSettings


class ProcurementSettingsSerializer(serializers.ModelSerializer):
    """Танзимоти ширкат — singleton; ``company`` танҳо хонданист."""

    default_currency = serializers.RegexField(
        # ISO 4217: маҳз се ҳарфи калон. CharField(3)-и модел дарозиро
        # маҳдуд мекунад, вале «tjs» ё «12x»-ро намегирифт.
        regex=r"^[A-Z]{3}$",
        required=False,
        error_messages={"invalid": "Асъор бояд коди се-ҳарфаи ISO 4217 бошад (масалан TJS)."},
    )
    over_receipt_tolerance_percent = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        min_value=Decimal("0"),
        max_value=Decimal("100"),
        required=False,
    )

    class Meta:
        model = ProcurementSettings
        fields = [
            "id",
            "company",
            "default_currency",
            "over_receipt_tolerance_percent",
            "allow_negative_stock",
            "self_approval_allowed",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = ["id", "company", "created_at", "updated_at", "row_version"]


class ApprovalStepSerializer(serializers.ModelSerializer):
    """Қадами занҷир — ҳамеша дар дохили сиёсат навишта мешавад."""

    class Meta:
        model = ApprovalStep
        fields = ["id", "sequence", "approver_role", "approver_user", "is_parallel"]
        read_only_fields = ["id"]

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        role = attrs.get("approver_role", "")
        user = attrs.get("approver_user")
        if not role and user is None:
            raise serializers.ValidationError(
                "Қадам бояд ё нақши тасдиқкунанда ё корбари мушаххас дошта бошад."
            )
        return attrs


class ApprovalPolicySerializer(serializers.ModelSerializer):
    """Намоиши пурраи сиёсат бо занҷири қадамҳо (танҳо хониш)."""

    steps = ApprovalStepSerializer(many=True, read_only=True)

    class Meta:
        model = ApprovalPolicy
        fields = [
            "id",
            "document_type",
            "min_amount",
            "max_amount",
            "is_active",
            "steps",
            "archived_at",
            "created_by",
            "updated_by",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class ApprovalPolicyWriteSerializer(serializers.ModelSerializer):
    """Сохтан/навсозии сиёсат; ``steps`` — иваз кардани ПУРРАИ занҷир.

    【ЧАРО】иваз, на patch-и қадам ба қадам: занҷири нимсола-таҳриршуда
    (қадами 2 нав, қадами 3 кӯҳна) ҳолатест, ки ҳеҷ кас қасдан намехоҳад,
    вале API-и granular онро осон мекард. Клиент ҳамеша рӯйхати пурраи нав
    мефиристад; сатрҳои кӯҳна soft-delete мешаванд, то таърихи қарорҳои
    аллакай додашуда (FK-и ``ApprovalDecision.step``) зинда монад.
    """

    steps = ApprovalStepSerializer(many=True, required=False)

    class Meta:
        model = ApprovalPolicy
        fields = ["document_type", "min_amount", "max_amount", "is_active", "steps"]

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        min_amount = attrs.get("min_amount", getattr(self.instance, "min_amount", None))
        max_amount = attrs.get("max_amount", getattr(self.instance, "max_amount", None))
        if max_amount is not None and min_amount is not None and max_amount <= min_amount:
            raise serializers.ValidationError(
                {"max_amount": "max_amount бояд аз min_amount калон бошад (ё холӣ монад)."}
            )
        steps = attrs.get("steps")
        if steps is not None:
            sequences = [step["sequence"] for step in steps]
            if len(sequences) != len(set(sequences)):
                raise serializers.ValidationError(
                    {"steps": "Рақами тартибии қадамҳо такрор шуда наметавонад."}
                )
            self._validate_step_users(steps)
        return attrs

    def _validate_step_users(self, steps: list[dict[str, Any]]) -> None:
        """Корбари қадам бояд узви ФАЪОЛИ ҳамин ширкат бошад.

        ``User`` модели глобалист — бе ин санҷиш сиёсат метавонист корбари
        ширкати дигарро тасдиқкунанда таъин кунад ва занҷир абадӣ мебаст.
        """
        request = self.context.get("request")
        company = getattr(request, "company", None)
        if company is None:  # pragma: no cover — танҳо берун аз API
            return
        user_ids = {step["approver_user"].id for step in steps if step.get("approver_user")}
        if not user_ids:
            return
        active = set(
            Membership.objects.for_company(company)
            .filter(user_id__in=user_ids, status=Membership.Status.ACTIVE)
            .values_list("user_id", flat=True)
        )
        missing = user_ids - active
        if missing:
            raise serializers.ValidationError(
                {"steps": "Тасдиқкунанда бояд узви фаъоли ҳамин ширкат бошад."}
            )

    def create(self, validated_data: dict[str, Any]) -> ApprovalPolicy:
        steps = validated_data.pop("steps", [])
        policy = ApprovalPolicy.objects.create(**validated_data)
        self._write_steps(policy, steps)
        return policy

    def update(self, instance: ApprovalPolicy, validated_data: dict[str, Any]) -> ApprovalPolicy:
        steps = validated_data.pop("steps", None)
        for field, value in validated_data.items():
            setattr(instance, field, value)
        instance.save()
        if steps is not None:
            for old in list(instance.steps.all()):
                old.soft_delete(by=instance.updated_by)
            self._write_steps(instance, steps)
        return instance

    @staticmethod
    def _write_steps(policy: ApprovalPolicy, steps: list[dict[str, Any]]) -> None:
        for step in steps:
            ApprovalStep.objects.create(
                company=policy.company,
                policy=policy,
                created_by=policy.updated_by or policy.created_by,
                updated_by=policy.updated_by or policy.created_by,
                **step,
            )
