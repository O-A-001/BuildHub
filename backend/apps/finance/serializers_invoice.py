"""Serializer-ҳои ҳисобнома ва пардохт (Phase 7.5).

Ҳамон қарордоди Phase 5/6/7.1–7.4: serializer танҳо ШАКЛро месанҷад (навъ,
ҳудуд, ҳатмӣ будан). Ҳар қоидае, ки ба ҳолати база вобаста аст — матритсаи
гузариш, мутобиқати сеҷониба, қарзи боқимонда, тақсим — дар қабати service бо
транзаксия ва қулф иҷро мешавад.

*** ЧАРО ҶАМЪҲО ХОНДАНӢ-АНД, ВАЛЕ ``total_amount``-и КЛИЕНТ ҚАБУЛ МЕШАВАД ***

``subtotal``/``tax_amount``/``paid_amount`` умуман майдони навишт надоранд —
онҳо СЕРВЕР-ҳисобанд ва DRF қимати клиентро рад мекунад. Вале
``claimed_total`` майдони АЛОҲИДАи қасдан аст: муҳосиб рақами КОҒАЗро
менависад ва сервер онро бо ҳисоби худ МУҚОИСА мекунад. Ин чизи ба куллӣ
дигар аст: «клиент ҷамъро таъин мекунад» манъ аст, «клиент ҷамъро даъво
мекунад ва мо санҷида хато медиҳем» маҳз он чизест, ки хатои воридотро дар
лаҳзаи воридот мегирад, на пас аз пардохт.

*** ЧАРО ``payment_reference``/``notes`` МАСКШУДА БАРМЕГАРДАНД ***

Онҳо реквизити молиявианд (ҳамон синфи маълумот бо ``SupplierBankDetail``).
Бе иҷозати ``finance.view_sensitive`` танҳо 4 аломати охир дида мешавад.
Маскинг дар СЕРИАЛИЗАТОР аст, на дар view — вагарна ҳар action-и нав
метавонист онро фаромӯш кунад ва маълумот аз роҳи наве берун мешуд.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any, cast

from rest_framework import serializers

from apps.common.serializers import ProjectScopedPrimaryKeyRelatedField

from .models_invoice import (
    InvoiceAttachment,
    PaymentAllocation,
    PaymentRecord,
    VendorInvoice,
    VendorInvoiceLine,
)
from .services_payment import mask_reference

#: Пул: 16.2 — ҳамон қарордоди модел.
_MONEY_KWARGS: dict[str, Any] = {"max_digits": 16, "decimal_places": 2}
#: Миқдор: 16.3.
_QTY_KWARGS: dict[str, Any] = {"max_digits": 16, "decimal_places": 3}
#: Нархи воҳид: 16.4.
_RATE_KWARGS: dict[str, Any] = {"max_digits": 16, "decimal_places": 4}

VIEW_SENSITIVE_PERMISSION = "finance.view_sensitive"


class InvoiceTransitionSerializer(serializers.Serializer):
    """Payload-и умумии action-ҳои гузариш: version ҳатмӣ, reason ихтиёрӣ.

    Ҳатмияти ``reason`` барои reject/dispute/cancel дар қабати service аст —
    то ду ҳақиқат пайдо нашавад (ҳамон қоидаи ``ContractTransitionSerializer``).
    """

    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(required=False, allow_blank=True, default="")


# =============================================================================
# VendorInvoice
# =============================================================================
class VendorInvoiceLineSerializer(serializers.ModelSerializer):
    """Намоиши сатр — ``amount`` СЕРВЕР-ҳисоб."""

    class Meta:
        model = VendorInvoiceLine
        fields = [
            "id",
            "invoice",
            "cost_code",
            "description",
            "quantity",
            "unit_rate",
            "amount",
            "tax_percent",
            "po_line",
            "contract_line",
            "goods_receipt_line",
            "wbs_node",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class VendorInvoiceLineWriteSerializer(serializers.Serializer):
    """Воридоти сатр. ``amount`` НЕСТ — онро сервер аз миқдор × нарх мебарорад."""

    cost_code = serializers.UUIDField()
    description = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )
    quantity = serializers.DecimalField(**_QTY_KWARGS, min_value=Decimal("0.001"))
    unit_rate = serializers.DecimalField(**_RATE_KWARGS, min_value=Decimal("0"))
    tax_percent = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        required=False,
        default=Decimal("0.00"),
        min_value=Decimal("0"),
        max_value=Decimal("100"),
    )
    po_line = serializers.UUIDField(required=False, allow_null=True)
    contract_line = serializers.UUIDField(required=False, allow_null=True)
    goods_receipt_line = serializers.UUIDField(required=False, allow_null=True)
    wbs_node = serializers.UUIDField(required=False, allow_null=True)


class VendorInvoiceLineCreateSerializer(VendorInvoiceLineWriteSerializer):
    """Ҳамон воридот + ``invoice``: сатр тавассути реестри худ сохта мешавад.

    *** ЧАРО ИН ҶО ``UUIDField`` НЕСТ ***

    То ин ислоҳ ``invoice`` ``UUIDField``-и хом буд ва волидро
    ``services_invoice.load_invoice(request.company, …)`` бор мекард — яъне
    ТАНҲО ба tenant маҳдуд. Дар аудити зинда чунин чен шуд::

        GET  /finance/invoices/<ҳисобномаи лоиҳаи бегона>/ -> 404
        POST /finance/invoice-lines/ {"invoice": "<ҳамон>", "unit_rate": "100"} -> 201
        # ҷамъи ҳисобномаи лоиҳаи бегона аз 0.00 ба 100.00 расид

    Ин ҳамон СИНФИ FK-и сериализатори навишт аст, вале дар ниқоби ``UUIDField``
    — ва маҳз барои ҳамин гейти «ҳар ``TenantPrimaryKeyRelatedField``» онро
    намедид. Ҳоло майдон ҳамон роҳи ``VendorInvoiceLineViewSet``-ро мегирад
    (``invoice__project_id`` -> волид ``project_id``) ва ID-и берун аз доира
    ба ``400`` меафтад, бе фош кардани мавҷудият.
    """

    invoice = ProjectScopedPrimaryKeyRelatedField(VendorInvoice, project_field="project_id")


class VendorInvoiceLineUpdateSerializer(serializers.Serializer):
    """Навсозии қисмии сатр — танҳо дар ҳисобномаи ``draft`` (гейт дар service)."""

    cost_code = serializers.UUIDField(required=False)
    description = serializers.CharField(max_length=255, required=False, allow_blank=True)
    quantity = serializers.DecimalField(**_QTY_KWARGS, required=False, min_value=Decimal("0.001"))
    unit_rate = serializers.DecimalField(**_RATE_KWARGS, required=False, min_value=Decimal("0"))
    tax_percent = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        required=False,
        min_value=Decimal("0"),
        max_value=Decimal("100"),
    )
    po_line = serializers.UUIDField(required=False, allow_null=True)
    contract_line = serializers.UUIDField(required=False, allow_null=True)
    goods_receipt_line = serializers.UUIDField(required=False, allow_null=True)
    wbs_node = serializers.UUIDField(required=False, allow_null=True)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if not attrs:
            raise serializers.ValidationError("Ҳеҷ майдоне барои навсозӣ дода нашуд.")
        return attrs


class InvoiceAttachmentSerializer(serializers.ModelSerializer):
    """Замима — танҳо пайванд; ``object_key``/``bucket`` ҳеҷ гоҳ намебарояд."""

    class Meta:
        model = InvoiceAttachment
        fields = [
            "id",
            "invoice",
            "file",
            "title",
            "created_by",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class InvoiceAttachmentWriteSerializer(serializers.Serializer):
    file = serializers.UUIDField()
    title = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class InvoiceAttachmentRemoveSerializer(serializers.Serializer):
    attachment = serializers.UUIDField()


class VendorInvoiceSerializer(serializers.ModelSerializer):
    """Намоиши ҳисобнома + сатрҳо + замимаҳо (як дархост, на N+1)."""

    lines = VendorInvoiceLineSerializer(many=True, read_only=True)
    attachments = InvoiceAttachmentSerializer(many=True, read_only=True)
    counterparty_label = serializers.CharField(read_only=True)
    outstanding_amount = serializers.DecimalField(**_MONEY_KWARGS, read_only=True)

    class Meta:
        model = VendorInvoice
        fields = [
            "id",
            "project",
            "supplier",
            "counterparty_name",
            "counterparty_label",
            "contract",
            "purchase_order",
            "number",
            "invoice_number",
            "invoice_date",
            "due_date",
            "currency",
            "subtotal",
            "tax_amount",
            "discount_amount",
            "total_amount",
            "paid_amount",
            "outstanding_amount",
            "status",
            "match_status",
            "match_flags",
            "notes",
            "lines",
            "attachments",
            "archived_at",
            "created_by",
            "updated_by",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class VendorInvoiceCreateSerializer(serializers.Serializer):
    """Воридоти сохтани ҳисобнома.

    ``number``, ҷамъҳо ва ``status`` НЕСТанд: рақами дохилиро
    ``allocate_number`` медиҳад, ҷамъҳоро сервер аз сатрҳо мебарорад ва
    ҳолати ҳисобномаи нав ҳамеша ``draft`` аст — вагарна клиент метавонист
    онро фавран «тасдиқшуда» эълон кунад ва тамоми занҷири тасдиқро гузарад.
    """

    project = serializers.UUIDField()
    supplier = serializers.UUIDField(required=False, allow_null=True)
    counterparty_name = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )
    contract = serializers.UUIDField(required=False, allow_null=True)
    purchase_order = serializers.UUIDField(required=False, allow_null=True)
    invoice_number = serializers.CharField(max_length=64)
    invoice_date = serializers.DateField()
    due_date = serializers.DateField(required=False, allow_null=True)
    currency = serializers.RegexField(
        regex=r"^[A-Z]{3}$",
        required=False,
        default="TJS",
        error_messages={"invalid": "Асъор бояд коди се-ҳарфаи ISO 4217 бошад (масалан TJS)."},
    )
    discount_amount = serializers.DecimalField(
        **_MONEY_KWARGS, required=False, default=Decimal("0.00"), min_value=Decimal("0")
    )
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    lines = VendorInvoiceLineWriteSerializer(many=True, required=False)
    #: ДАЪВОи клиент, на таъиноти он — ниг. docstring-и модул.
    claimed_total = serializers.DecimalField(
        **_MONEY_KWARGS, required=False, allow_null=True, min_value=Decimal("0")
    )


class VendorInvoiceUpdateSerializer(serializers.Serializer):
    """Таҳрири header — ТАНҲО дар ``draft`` (гейт дар service)."""

    supplier = serializers.UUIDField(required=False, allow_null=True)
    counterparty_name = serializers.CharField(max_length=255, required=False, allow_blank=True)
    contract = serializers.UUIDField(required=False, allow_null=True)
    purchase_order = serializers.UUIDField(required=False, allow_null=True)
    invoice_number = serializers.CharField(max_length=64, required=False)
    invoice_date = serializers.DateField(required=False)
    due_date = serializers.DateField(required=False, allow_null=True)
    discount_amount = serializers.DecimalField(
        **_MONEY_KWARGS, required=False, min_value=Decimal("0")
    )
    notes = serializers.CharField(required=False, allow_blank=True)
    claimed_total = serializers.DecimalField(
        **_MONEY_KWARGS, required=False, allow_null=True, min_value=Decimal("0")
    )

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if not {key for key in attrs if key != "claimed_total"}:
            raise serializers.ValidationError("Ҳеҷ майдоне барои навсозӣ дода нашуд.")
        return attrs


class InvoiceMatchResultSerializer(serializers.Serializer):
    """Натиҷаи мутобиқати сеҷониба — ПУРРА хонданӣ (сервер онро месозад)."""

    match_status = serializers.CharField(read_only=True)
    match_flags = serializers.ListField(child=serializers.CharField(), read_only=True)
    tolerance_percent = serializers.CharField(read_only=True)
    lines = serializers.ListField(child=serializers.DictField(), read_only=True)
    checked_at = serializers.CharField(read_only=True)


# =============================================================================
# PaymentRecord / PaymentAllocation
# =============================================================================
class _SensitivePaymentMixin:
    """Маскинги ``payment_reference``/``notes`` аз рӯи ``finance.view_sensitive``.

    Ҳамон намунаи ``crm.serializers_contacts._SensitiveContactMixin``: натиҷаи
    RBAC як бор дар як дархост ҳисоб ва кэш мешавад — вагарна рӯйхати 50
    пардохт 100 пурсиши иҷозат мезад.
    """

    _sensitive_cache: bool | None = None

    @property
    def _can_view_sensitive(self) -> bool:
        if self._sensitive_cache is not None:
            return self._sensitive_cache
        context = cast(Any, self).context
        membership = context.get("membership")
        if membership is None:
            request = context.get("request")
            membership = getattr(request, "membership", None)
        from apps.permissions.services import authz

        allowed = membership is not None and authz.has_permission(
            membership, VIEW_SENSITIVE_PERMISSION
        )
        self._sensitive_cache = allowed
        return allowed

    def _sensitive(self, value: str | None) -> str:
        raw = value or ""
        if self._can_view_sensitive:
            return raw
        return mask_reference(raw)

    def get_payment_reference(self, obj: PaymentRecord) -> str:
        return self._sensitive(obj.payment_reference)

    def get_notes(self, obj: PaymentRecord) -> str:
        return self._sensitive(obj.notes)


class PaymentAllocationSerializer(serializers.ModelSerializer):
    class Meta:
        model = PaymentAllocation
        fields = [
            "id",
            "payment",
            "invoice",
            "amount",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class PaymentRecordSerializer(_SensitivePaymentMixin, serializers.ModelSerializer):
    """Намоиши пардохт — реквизит ва шарҳ маскшуда (ниг. docstring-и модул)."""

    payment_reference = serializers.SerializerMethodField()
    notes = serializers.SerializerMethodField()
    allocations = PaymentAllocationSerializer(many=True, read_only=True)
    counterparty_label = serializers.CharField(read_only=True)

    class Meta:
        model = PaymentRecord
        fields = [
            "id",
            "project",
            "supplier",
            "counterparty_name",
            "counterparty_label",
            "invoice",
            "number",
            "payment_reference",
            "payment_date",
            "currency",
            "amount",
            "method",
            "status",
            "reversed_by",
            "notes",
            "allocations",
            "archived_at",
            "created_by",
            "updated_by",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class PaymentAllocationWriteSerializer(serializers.Serializer):
    invoice = serializers.UUIDField()
    amount = serializers.DecimalField(**_MONEY_KWARGS, min_value=Decimal("0.01"))


class PaymentRecordCreateSerializer(serializers.Serializer):
    """Воридоти сабти пардохт.

    ``auto_post`` пешфарз ``True``: роҳи асосии муҳосиб «пул рафт — сабт кун»
    аст ва ҳуҷҷати draft-и фаромӯшшуда қарзи ҳисобномаро дурӯғ нишон медод.
    Барои омодасозии пешакӣ (тасдиқи роҳбар пеш аз фиристодан) ``false``
    дода мешавад ва баъд ``post`` даъват мегардад.
    """

    project = serializers.UUIDField()
    supplier = serializers.UUIDField(required=False, allow_null=True)
    counterparty_name = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )
    invoice = serializers.UUIDField(required=False, allow_null=True)
    payment_reference = serializers.CharField(
        max_length=128, required=False, allow_blank=True, default=""
    )
    payment_date = serializers.DateField()
    currency = serializers.RegexField(
        regex=r"^[A-Z]{3}$",
        required=False,
        default="TJS",
        error_messages={"invalid": "Асъор бояд коди се-ҳарфаи ISO 4217 бошад (масалан TJS)."},
    )
    amount = serializers.DecimalField(**_MONEY_KWARGS, min_value=Decimal("0.01"))
    method = serializers.ChoiceField(
        choices=PaymentRecord.Method.choices,
        required=False,
        default=PaymentRecord.Method.BANK_TRANSFER,
    )
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    allocations = PaymentAllocationWriteSerializer(many=True, required=False)
    auto_post = serializers.BooleanField(required=False, default=True)


class PaymentAllocateSerializer(serializers.Serializer):
    """Аз нав навиштани тақсим — танҳо дар ``draft`` (гейт дар service)."""

    expected_version = serializers.IntegerField(min_value=0)
    allocations = PaymentAllocationWriteSerializer(many=True, allow_empty=False)


class PaymentTransitionSerializer(serializers.Serializer):
    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(required=False, allow_blank=True, default="")
