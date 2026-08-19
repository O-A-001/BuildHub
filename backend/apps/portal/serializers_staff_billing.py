"""Serializer-ҳои мизи кории КОРМАНД барои 9.3–9.5.

*** МАСКИНГИ ``reference`` ***

Рақами супоришномаи бонкӣ ҳамон дараҷаи ҳассосияти ``SupplierBankDetail``-и
Phase 6-ро дорад. Бе иҷозати ``customers.view_sensitive`` (флаги
``pii_visible``, ки viewset ЯК БОР дар context ҳисоб мекунад) он маскшуда
мебарояд — ҳамон қоидаи ``serializers_staff.py``. Пешфарзи БЕХАТАР: агар
флаг дар context набошад, маск мешавад.

*** ЧАРО МАЙДОНҲОИ ҲИСОБӢ ДАР WRITE SERIALIZER НЕСТАНД ***

``financed_amount`` (нақша), ``paid_amount``/``outstanding_amount`` (сатр),
``contract_number``/``plan_number``/``payment_number`` (рақамҳо) ва ``status``
ҳама аз сервис меоянд. Агар онҳо дар serializer навишташаванда мебуданд,
инвариантҳои §33 бо як ``PATCH``-и оддӣ вайрон мешуданд.
"""

from __future__ import annotations

from decimal import Decimal

from rest_framework import serializers

from apps.common.serializers import TenantPrimaryKeyRelatedField
from apps.files.models import FileObject

from .models_contract import (
    ContractApprovalDecision,
    ContractPartyRole,
    CustomerContract,
    CustomerContractDocument,
    CustomerContractStatus,
    CustomerContractType,
    CustomerDocumentType,
    DocumentVisibility,
)
from .models_customer import CustomerProfile
from .models_installment import (
    InstallmentAdjustmentKind,
    InstallmentFrequency,
    InstallmentPlan,
    InstallmentScheduleItem,
)
from .models_payment import (
    CustomerPayment,
    CustomerPaymentMethod,
    PaymentProof,
    PaymentProofStatus,
)
from .models_property import CustomerProperty
from .services_payment import mask_reference

_AUDIT_FIELDS = ["archived_at", "created_at", "updated_at", "row_version"]


def _pii_visible(serializer: serializers.BaseSerializer) -> bool:
    return bool(serializer.context.get("pii_visible"))


# =============================================================================
# Шартнома
# =============================================================================
class CustomerContractSerializer(serializers.ModelSerializer):
    """Шартнома барои корманд — ҳамаи майдонҳо, аз ҷумла ``internal_note``."""

    unit_number = serializers.CharField(source="property.unit.number", read_only=True, default="")
    project_name = serializers.CharField(source="property.project.name", read_only=True, default="")
    documents_count = serializers.SerializerMethodField()

    class Meta:
        model = CustomerContract
        fields = [
            "id",
            "customer",
            "property",
            "unit_number",
            "project_name",
            "contract_number",
            "external_number",
            "contract_type",
            "status",
            "currency",
            "contract_value",
            "signed_date",
            "effective_date",
            "version",
            "supersedes",
            "internal_note",
            "documents_count",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields

    def get_documents_count(self, obj: CustomerContract) -> int:
        return (
            CustomerContractDocument.objects.for_company_id(obj.company_id)
            .filter(contract=obj)
            .count()
        )


class CustomerContractCreateSerializer(serializers.Serializer):
    """Сохтани шартнома. Рақам ва ҳолат ин ҷо НЕСТАНД — сервис онҳоро медиҳад."""

    customer = TenantPrimaryKeyRelatedField(CustomerProfile)
    property = TenantPrimaryKeyRelatedField(CustomerProperty)
    contract_type = serializers.ChoiceField(
        choices=CustomerContractType.choices,
        required=False,
        default=CustomerContractType.SALE_CONTRACT,
    )
    contract_value = serializers.DecimalField(
        max_digits=16, decimal_places=2, required=False, default=Decimal("0.00")
    )
    currency = serializers.CharField(max_length=3, required=False, default="TJS")
    external_number = serializers.CharField(
        max_length=64, required=False, allow_blank=True, default=""
    )
    effective_date = serializers.DateField(required=False, allow_null=True, default=None)
    internal_note = serializers.CharField(
        max_length=4000, required=False, allow_blank=True, default=""
    )


class CustomerContractUpdateSerializer(serializers.ModelSerializer):
    """PATCH — ТАНҲО дар ``draft``/``prepared`` (санҷиши viewset).

    ``status``/``version``/``supersedes``/``contract_number`` ҚАСДАН нестанд:
    ҳолат аз ``transition/`` меояд ва версия аз ``version/``.
    """

    class Meta:
        model = CustomerContract
        fields = [
            "contract_type",
            "external_number",
            "currency",
            "contract_value",
            "effective_date",
            "internal_note",
        ]


class CustomerContractTransitionSerializer(serializers.Serializer):
    to_status = serializers.ChoiceField(choices=CustomerContractStatus.choices)
    reason = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
    signed_date = serializers.DateField(required=False, allow_null=True, default=None)
    expected_version = serializers.IntegerField(min_value=0)


class ContractVersionRequestSerializer(serializers.Serializer):
    """Версияи нав. ``changes`` танҳо майдонҳои рӯйхати сафедро мегирад."""

    reason = serializers.CharField(max_length=2000)
    changes = serializers.DictField(required=False, default=dict)
    expected_version = serializers.IntegerField(min_value=0)


class ContractPartySerializer(serializers.Serializer):
    party_role = serializers.ChoiceField(choices=ContractPartyRole.choices)
    customer = TenantPrimaryKeyRelatedField(
        CustomerProfile, required=False, allow_null=True, default=None
    )
    full_name = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    note = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")


class ContractApprovalSerializer(serializers.Serializer):
    decision = serializers.ChoiceField(choices=ContractApprovalDecision.choices)
    reason = serializers.CharField(max_length=2000, required=False, allow_blank=True, default="")


# =============================================================================
# Ҳуҷҷат
# =============================================================================
class CustomerDocumentSerializer(serializers.ModelSerializer):
    """Ҳуҷҷат барои корманд.

    ``file`` ҳамчун ID меравад (корманд ба ``/files/`` дастрасии худро дорад);
    ``object_key``/``bucket`` ҳатто ин ҷо НЕСТАНД — калиди объектӣ дар ҳеҷ
    ҷавоби API-и домен ҷой надорад.
    """

    filename = serializers.CharField(source="file.original_filename", read_only=True, default="")
    content_type = serializers.CharField(source="file.content_type", read_only=True, default="")
    size = serializers.IntegerField(source="file.size", read_only=True, default=0)

    class Meta:
        model = CustomerContractDocument
        fields = [
            "id",
            "customer",
            "contract",
            "property",
            "file",
            "filename",
            "content_type",
            "size",
            "document_type",
            "visibility",
            "title",
            "issued_at",
            "uploaded_by",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class CustomerDocumentCreateSerializer(serializers.Serializer):
    customer = TenantPrimaryKeyRelatedField(CustomerProfile)
    file = TenantPrimaryKeyRelatedField(FileObject)
    title = serializers.CharField(max_length=255)
    document_type = serializers.ChoiceField(
        choices=CustomerDocumentType.choices,
        required=False,
        default=CustomerDocumentType.OTHER,
    )
    #: Пешфарз ДОХИЛӢ — намоён кардан амали ошкор бошад.
    visibility = serializers.ChoiceField(
        choices=DocumentVisibility.choices,
        required=False,
        default=DocumentVisibility.INTERNAL,
    )
    contract = TenantPrimaryKeyRelatedField(
        CustomerContract, required=False, allow_null=True, default=None
    )
    property = TenantPrimaryKeyRelatedField(
        CustomerProperty, required=False, allow_null=True, default=None
    )
    issued_at = serializers.DateField(required=False, allow_null=True, default=None)


class DocumentVisibilitySerializer(serializers.Serializer):
    visibility = serializers.ChoiceField(choices=DocumentVisibility.choices)
    expected_version = serializers.IntegerField(min_value=0)


# =============================================================================
# Нақшаи қистҳо
# =============================================================================
class InstallmentScheduleItemSerializer(serializers.ModelSerializer):
    outstanding_amount = serializers.DecimalField(max_digits=16, decimal_places=2, read_only=True)

    class Meta:
        model = InstallmentScheduleItem
        fields = [
            "id",
            "plan",
            "sequence",
            "due_date",
            "amount",
            "principal",
            "fee",
            "status",
            "paid_amount",
            "outstanding_amount",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class InstallmentPlanSerializer(serializers.ModelSerializer):
    unit_number = serializers.CharField(source="property.unit.number", read_only=True, default="")
    items_count = serializers.SerializerMethodField()

    class Meta:
        model = InstallmentPlan
        fields = [
            "id",
            "customer",
            "property",
            "unit_number",
            "contract",
            "plan_number",
            "currency",
            "total_amount",
            "down_payment",
            "financed_amount",
            "start_date",
            "end_date",
            "frequency",
            "status",
            "version",
            "supersedes",
            "note",
            "items_count",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields

    def get_items_count(self, obj: InstallmentPlan) -> int:
        return (
            InstallmentScheduleItem.objects.for_company_id(obj.company_id).filter(plan=obj).count()
        )


class InstallmentPlanCreateSerializer(serializers.Serializer):
    """``financed_amount`` ин ҷо НЕСТ — онро танҳо сервис мебарорад (§33)."""

    customer = TenantPrimaryKeyRelatedField(CustomerProfile)
    property = TenantPrimaryKeyRelatedField(CustomerProperty)
    contract = TenantPrimaryKeyRelatedField(
        CustomerContract, required=False, allow_null=True, default=None
    )
    total_amount = serializers.DecimalField(max_digits=16, decimal_places=2)
    down_payment = serializers.DecimalField(
        max_digits=16, decimal_places=2, required=False, default=Decimal("0.00")
    )
    currency = serializers.CharField(max_length=3, required=False, default="TJS")
    frequency = serializers.ChoiceField(
        choices=InstallmentFrequency.choices,
        required=False,
        default=InstallmentFrequency.MONTHLY,
    )
    start_date = serializers.DateField(required=False, allow_null=True, default=None)
    note = serializers.CharField(max_length=4000, required=False, allow_blank=True, default="")


class ScheduleRowSerializer(serializers.Serializer):
    """Сатри ҷадвали ДАСТӢ (§35) — ҳамон санҷиши баробарӣ ба он тааллуқ дорад."""

    due_date = serializers.DateField()
    amount = serializers.DecimalField(max_digits=16, decimal_places=2)
    principal = serializers.DecimalField(
        max_digits=16, decimal_places=2, required=False, allow_null=True, default=None
    )
    fee = serializers.DecimalField(
        max_digits=16, decimal_places=2, required=False, allow_null=True, default=None
    )


class GenerateScheduleSerializer(serializers.Serializer):
    count = serializers.IntegerField(min_value=1, max_value=600)
    first_due_date = serializers.DateField()
    frequency = serializers.ChoiceField(
        choices=InstallmentFrequency.choices, required=False, allow_null=True, default=None
    )
    expected_version = serializers.IntegerField(min_value=0)


class SetScheduleSerializer(serializers.Serializer):
    items = ScheduleRowSerializer(many=True)
    expected_version = serializers.IntegerField(min_value=0)


class PlanVersionActionSerializer(serializers.Serializer):
    expected_version = serializers.IntegerField(min_value=0)


class RestructureSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=2000)
    items = ScheduleRowSerializer(many=True)
    effective_date = serializers.DateField(required=False, allow_null=True, default=None)
    expected_version = serializers.IntegerField(min_value=0)


class CancelPlanSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=2000)
    expected_version = serializers.IntegerField(min_value=0)


class AdjustItemSerializer(serializers.Serializer):
    item = serializers.UUIDField()
    kind = serializers.ChoiceField(choices=InstallmentAdjustmentKind.choices)
    reason = serializers.CharField(max_length=2000)
    due_date = serializers.DateField(required=False, allow_null=True, default=None)
    amount = serializers.DecimalField(
        max_digits=16, decimal_places=2, required=False, allow_null=True, default=None
    )
    effective_date = serializers.DateField(required=False, allow_null=True, default=None)
    expected_version = serializers.IntegerField(min_value=0)


# =============================================================================
# Пардохт
# =============================================================================
class CustomerPaymentSerializer(serializers.ModelSerializer):
    """Пардохт барои корманд; ``reference`` мувофиқи ``pii_visible``."""

    reference = serializers.SerializerMethodField()
    allocation_total = serializers.SerializerMethodField()

    class Meta:
        model = CustomerPayment
        fields = [
            "id",
            "customer",
            "property",
            "contract",
            "plan",
            "payment_number",
            "payment_date",
            "amount",
            "currency",
            "method",
            "reference",
            "status",
            "reversed_by",
            "reject_reason",
            "notes",
            "confirmed_by",
            "confirmed_at",
            "allocation_total",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields

    def get_reference(self, obj: CustomerPayment) -> str:
        return obj.reference if _pii_visible(self) else mask_reference(obj.reference)

    def get_allocation_total(self, obj: CustomerPayment) -> Decimal:
        from .services_payment import allocation_total

        return allocation_total(obj)


class AllocationRowSerializer(serializers.Serializer):
    item = serializers.UUIDField()
    amount = serializers.DecimalField(max_digits=16, decimal_places=2)


class CustomerPaymentCreateSerializer(serializers.Serializer):
    """Сабти пардохт. Ҳолат ҳамеша ``pending`` — вуруди он қабул намешавад."""

    customer = TenantPrimaryKeyRelatedField(CustomerProfile)
    amount = serializers.DecimalField(max_digits=16, decimal_places=2)
    payment_date = serializers.DateField(required=False, allow_null=True, default=None)
    method = serializers.ChoiceField(
        choices=CustomerPaymentMethod.choices,
        required=False,
        default=CustomerPaymentMethod.BANK_TRANSFER,
    )
    currency = serializers.CharField(max_length=3, required=False, default="TJS")
    reference = serializers.CharField(max_length=128, required=False, allow_blank=True, default="")
    property = TenantPrimaryKeyRelatedField(
        CustomerProperty, required=False, allow_null=True, default=None
    )
    contract = TenantPrimaryKeyRelatedField(
        CustomerContract, required=False, allow_null=True, default=None
    )
    plan = TenantPrimaryKeyRelatedField(
        InstallmentPlan, required=False, allow_null=True, default=None
    )
    allocations = AllocationRowSerializer(many=True, required=False, default=list)
    auto_allocate = serializers.BooleanField(required=False, default=False)
    notes = serializers.CharField(max_length=4000, required=False, allow_blank=True, default="")

    def validate(self, attrs):
        if attrs.get("auto_allocate") and attrs.get("allocations"):
            raise serializers.ValidationError("Ё тақсими худкор, ё тақсими дастӣ — на ҳарду.")
        # *** ЧАРО ИН ҶО ДИГАР САНА ГУЗОШТА НАМЕШАВАД ***
        #
        # Пештар ин ҷо ``dt.date.today()`` буд — сарчашмаи бадтарини «имрӯз»:
        # он на ``settings.TIME_ZONE``-и Django-ро мебинад ва на
        # ``Company.timezone``-ро, балки соати системаи контейнерро мегирад.
        # Қоидаи лоиҳа (``apps/common/company_time.py``) «имрӯз»-ро аз минтақаи
        # вақти ШИРКАТ талаб мекунад, ва serializer ширкатро намедонад —
        # бинобар ин пешфарз ба ``services_payment.record_payment`` дода шуд,
        # ки ``company``-ро дар даст дорад. ``None`` ин ҷо «худат ҳал кун»
        # маъно дорад.
        return attrs


class CustomerPaymentAllocateSerializer(serializers.Serializer):
    allocations = AllocationRowSerializer(many=True, required=False, default=list)
    auto_allocate = serializers.BooleanField(required=False, default=False)
    expected_version = serializers.IntegerField(min_value=0)

    def validate(self, attrs):
        if attrs.get("auto_allocate") and attrs.get("allocations"):
            raise serializers.ValidationError("Ё тақсими худкор, ё тақсими дастӣ — на ҳарду.")
        return attrs


class PaymentVersionActionSerializer(serializers.Serializer):
    expected_version = serializers.IntegerField(min_value=0)


class PaymentReasonActionSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=2000)
    expected_version = serializers.IntegerField(min_value=0)


# =============================================================================
# Далели пардохт
# =============================================================================
class PaymentProofSerializer(serializers.ModelSerializer):
    filename = serializers.CharField(source="file.original_filename", read_only=True, default="")

    class Meta:
        model = PaymentProof
        fields = [
            "id",
            "customer",
            "payment",
            "property",
            "file",
            "filename",
            "amount_claimed",
            "paid_at_claimed",
            "status",
            "review_note",
            "reviewed_by",
            "reviewed_at",
            "created_payment",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class PaymentProofReviewSerializer(serializers.Serializer):
    """Баррасии далел. Тасдиқи МОЛИЯВӢ ин ҷо НЕСТ — ниг. ``review_proof``."""

    # Set-и ПУРРА эълон мешавад, вале ``review_proof`` танҳо се қиматро
    # қабул мекунад: зерсети «нав» дар OpenAPI компоненти дуюми enum месохт
    # ва бо ``PaymentProofStatusEnum`` бархӯрди ном медод.
    decision = serializers.ChoiceField(choices=PaymentProofStatus.choices)
    review_note = serializers.CharField(
        max_length=500, required=False, allow_blank=True, default=""
    )
    create_payment = serializers.BooleanField(required=False, default=False)
    payment = TenantPrimaryKeyRelatedField(
        CustomerPayment, required=False, allow_null=True, default=None
    )
    expected_version = serializers.IntegerField(min_value=0)


__all__ = [
    "AdjustItemSerializer",
    "AllocationRowSerializer",
    "CancelPlanSerializer",
    "ContractApprovalSerializer",
    "ContractPartySerializer",
    "ContractVersionRequestSerializer",
    "CustomerContractCreateSerializer",
    "CustomerContractSerializer",
    "CustomerContractTransitionSerializer",
    "CustomerContractUpdateSerializer",
    "CustomerDocumentCreateSerializer",
    "CustomerDocumentSerializer",
    "CustomerPaymentAllocateSerializer",
    "CustomerPaymentCreateSerializer",
    "CustomerPaymentSerializer",
    "DocumentVisibilitySerializer",
    "GenerateScheduleSerializer",
    "InstallmentPlanCreateSerializer",
    "InstallmentPlanSerializer",
    "InstallmentScheduleItemSerializer",
    "PaymentProofReviewSerializer",
    "PaymentProofSerializer",
    "PaymentReasonActionSerializer",
    "PaymentVersionActionSerializer",
    "PlanVersionActionSerializer",
    "RestructureSerializer",
    "ScheduleRowSerializer",
    "SetScheduleSerializer",
]
