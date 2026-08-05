"""Serializer-ҳои таъминкунандагон (Phase 6.2).

Ҳамон тақсими масъулияти W1/6.3: serializer ШАКЛ ва истинодҳои tenant-ро
месанҷад; қоидаҳои вобаста ба ҳолати база (дубликат, контакти асосии дуюм)
ин ҷо 409-и хушсифат медиҳанд, вале ҳимояи охирин constraint-ҳои базаанд.

*** PII: РАҚАМИ ҲИСОБ ***

``SupplierBankDetailSerializer`` (оддӣ) рақамро ҲАМЕША маск мекунад —
маҳз ҳамин синф дар namoishи nested-и таъминкунанда меравад. Шакли пурра
(``SupplierBankDetailFullSerializer``) танҳо аз action-и ``bank-details``
бо ``procurement.manage`` бармегардад ва дар ҳеҷ рӯйхати оддӣ нест.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any, cast

from rest_framework import serializers

from apps.common import exceptions as err
from apps.common.serializers import TenantPrimaryKeyRelatedField
from apps.files.models import FileObject

from .models_suppliers import (
    Supplier,
    SupplierAddress,
    SupplierBankDetail,
    SupplierCategory,
    SupplierContact,
    SupplierContract,
    SupplierDocument,
    SupplierEvaluation,
)
from .services_suppliers import mask_account

_AUDIT_FIELDS = ["archived_at", "created_at", "updated_at", "row_version"]

_CURRENCY_KWARGS: dict[str, Any] = {
    "regex": r"^[A-Z]{3}$",
    "required": False,
    "error_messages": {"invalid": "Асъор бояд коди се-ҳарфаи ISO 4217 бошад (масалан TJS)."},
}


def _company_of(serializer: serializers.Serializer) -> Any:
    return serializer.context.get("company")


def _field_value(serializer: serializers.Serializer, attrs: dict, key: str) -> Any:
    """Қимат аз payload, вагарна аз instance (барои PATCH-и қисмӣ)."""
    if attrs.get(key) is not None:
        return attrs[key]
    return getattr(serializer.instance, key, None)


def _check_unique(
    serializer: serializers.Serializer,
    *,
    model: type,
    field: str,
    value: Any,
    message: str,
) -> None:
    """Дубликат дар доираи ширкат -> 409 бо коди устувор (на 400-и DRF)."""
    company = _company_of(serializer)
    if value in (None, "") or company is None:
        return
    queryset = model.objects.for_company(company).filter(**{field: value})  # type: ignore[attr-defined]
    if serializer.instance is not None:
        queryset = queryset.exclude(pk=serializer.instance.pk)
    if queryset.exists():
        raise err.Conflict(message, details={"field": field, "value": str(value)})


class SupplierCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = SupplierCategory
        fields = ["id", "name", "code", *_AUDIT_FIELDS]
        read_only_fields = ["id", *_AUDIT_FIELDS]

    def validate(self, attrs: dict) -> dict:
        _check_unique(
            self,
            model=SupplierCategory,
            field="code",
            value=_field_value(self, attrs, "code"),
            message="Категорияи таъминкунанда бо ин код аллакай мавҷуд аст.",
        )
        return attrs


class SupplierBankDetailSerializer(serializers.ModelSerializer):
    """Шакли ОДДӢ — рақами ҳисоб ҳамеша маскшуда (танҳо 4 рақами охир)."""

    account_number = serializers.SerializerMethodField()

    class Meta:
        model = SupplierBankDetail
        fields = [
            "id",
            "supplier",
            "bank_name",
            "account_number",
            "bik",
            "swift",
            "comment",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields

    def get_account_number(self, obj: SupplierBankDetail) -> str:
        return mask_account(obj.account_number)


class SupplierBankDetailFullSerializer(serializers.ModelSerializer):
    """Шакли ПУРРА — танҳо аз action-и ``bank-details`` бо procurement.manage."""

    class Meta:
        model = SupplierBankDetail
        fields = [
            "id",
            "supplier",
            "bank_name",
            "account_number",
            "bik",
            "swift",
            "comment",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = ["id", "supplier", *_AUDIT_FIELDS]


class SupplierBankDetailWriteSerializer(serializers.ModelSerializer):
    """Навишти реквизит — supplier аз URL меояд, на аз payload."""

    class Meta:
        model = SupplierBankDetail
        fields = ["bank_name", "account_number", "bik", "swift", "comment"]

    def validate_account_number(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 5:
            raise serializers.ValidationError("Рақами ҳисоб хеле кӯтоҳ аст.")
        return cleaned


class SupplierSerializer(serializers.ModelSerializer):
    """Намоиши пурраи таъминкунанда; реквизити бонкӣ nested ва МАСКшуда."""

    bank_details = SupplierBankDetailSerializer(many=True, read_only=True)

    class Meta:
        model = Supplier
        fields = [
            "id",
            "supplier_code",
            "legal_name",
            "display_name",
            "tax_id",
            "registration_number",
            "status",
            "categories",
            "payment_terms",
            "currency",
            "lead_time_days",
            "minimum_order_amount",
            "rating",
            "risk_status",
            "notes",
            "bank_details",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class SupplierWriteSerializer(serializers.ModelSerializer):
    """Сохтан/навсозӣ: ``status`` ва ``supplier_code`` ин ҷо НЕСТАНД.

    Ҳолат танҳо аз action-ҳои гузариш тағйир меёбад (submit/approve/...),
    код autogen аст — PATCH-и одӣ ҳеҷ кадомро «пинҳонӣ» иваз карда наметавонад.
    """

    currency = serializers.RegexField(**_CURRENCY_KWARGS)
    rating = serializers.DecimalField(
        max_digits=3,
        decimal_places=2,
        min_value=Decimal("0"),
        max_value=Decimal("5"),
        required=False,
        allow_null=True,
    )
    minimum_order_amount = serializers.DecimalField(
        max_digits=14,
        decimal_places=2,
        min_value=Decimal("0"),
        required=False,
        allow_null=True,
    )
    categories = TenantPrimaryKeyRelatedField(SupplierCategory, many=True, required=False)

    class Meta:
        model = Supplier
        fields = [
            "legal_name",
            "display_name",
            "tax_id",
            "registration_number",
            "categories",
            "payment_terms",
            "currency",
            "lead_time_days",
            "minimum_order_amount",
            "rating",
            "risk_status",
            "notes",
        ]

    def validate(self, attrs: dict) -> dict:
        tax_id = (_field_value(self, attrs, "tax_id") or "").strip()
        if "tax_id" in attrs:
            attrs["tax_id"] = tax_id
        if tax_id:
            company = _company_of(self)
            queryset = Supplier.objects.for_company(company).filter(tax_id=tax_id)
            instance = cast("Supplier | None", self.instance)
            if instance is not None:
                queryset = queryset.exclude(pk=instance.pk)
            duplicate = queryset.first()
            if duplicate is not None:
                raise err.SupplierDuplicate(
                    details={"tax_id": tax_id, "supplier_id": str(duplicate.pk)}
                )
        return attrs


class SupplierContactSerializer(serializers.ModelSerializer):
    supplier = TenantPrimaryKeyRelatedField(Supplier)

    class Meta:
        model = SupplierContact
        fields = [
            "id",
            "supplier",
            "name",
            "role",
            "phone",
            "email",
            "is_primary",
            "locale",
            "notify",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = ["id", *_AUDIT_FIELDS]

    def validate(self, attrs: dict) -> dict:
        is_primary = attrs.get("is_primary", getattr(self.instance, "is_primary", False))
        supplier = _field_value(self, attrs, "supplier")
        if is_primary and supplier is not None:
            queryset = SupplierContact.objects.filter(supplier=supplier, is_primary=True)
            instance = cast("SupplierContact | None", self.instance)
            if instance is not None:
                queryset = queryset.exclude(pk=instance.pk)
            if queryset.exists():
                raise err.Conflict(
                    "Таъминкунанда аллакай контакти асосӣ дорад.",
                    details={"supplier_id": str(supplier.pk)},
                )
        return attrs


class SupplierAddressSerializer(serializers.ModelSerializer):
    supplier = TenantPrimaryKeyRelatedField(Supplier)

    class Meta:
        model = SupplierAddress
        fields = [
            "id",
            "supplier",
            "kind",
            "address_line",
            "city",
            "country",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = ["id", *_AUDIT_FIELDS]


class SupplierDocumentSerializer(serializers.ModelSerializer):
    supplier = TenantPrimaryKeyRelatedField(Supplier)
    file = TenantPrimaryKeyRelatedField(FileObject)

    class Meta:
        model = SupplierDocument
        fields = [
            "id",
            "supplier",
            "kind",
            "file",
            "title",
            "expires_at",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = ["id", *_AUDIT_FIELDS]


class SupplierEvaluationSerializer(serializers.ModelSerializer):
    supplier = TenantPrimaryKeyRelatedField(Supplier)

    class Meta:
        model = SupplierEvaluation
        fields = [
            "id",
            "supplier",
            "period",
            "quality",
            "delivery",
            "price",
            "communication",
            "compliance",
            "notes",
            "manual",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = ["id", *_AUDIT_FIELDS]

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, **kwargs)
        # Панҷ меъёр ҳамон як ҳудуд доранд — таъриф дар ЯК ҷо, то меъёри нав
        # ҳудудро фаромӯш карда натавонад.
        for name in ("quality", "delivery", "price", "communication", "compliance"):
            self.fields[name] = serializers.DecimalField(
                max_digits=3,
                decimal_places=1,
                min_value=Decimal("0"),
                max_value=Decimal("10"),
            )


class SupplierContractSerializer(serializers.ModelSerializer):
    supplier = TenantPrimaryKeyRelatedField(Supplier)
    file = TenantPrimaryKeyRelatedField(FileObject, required=False, allow_null=True)
    currency = serializers.RegexField(**_CURRENCY_KWARGS)
    limit_amount = serializers.DecimalField(
        max_digits=14,
        decimal_places=2,
        min_value=Decimal("0"),
        required=False,
        allow_null=True,
    )

    class Meta:
        model = SupplierContract
        fields = [
            "id",
            "supplier",
            "contract_number",
            "start_date",
            "end_date",
            "currency",
            "payment_terms",
            "delivery_terms",
            "limit_amount",
            "status",
            "file",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = ["id", *_AUDIT_FIELDS]

    def validate(self, attrs: dict) -> dict:
        start_date = _field_value(self, attrs, "start_date")
        end_date = _field_value(self, attrs, "end_date")
        if start_date and end_date and end_date < start_date:
            raise serializers.ValidationError(
                {"end_date": "Санаи анҷом аз санаи оғоз пештар буда наметавонад."}
            )
        _check_unique(
            self,
            model=SupplierContract,
            field="contract_number",
            value=_field_value(self, attrs, "contract_number"),
            message="Шартнома бо ин рақам аллакай мавҷуд аст.",
        )
        return attrs


class SupplierTransitionSerializer(serializers.Serializer):
    """Payload-и action-ҳои гузариш: version ҳатмӣ, reason ихтиёрӣ.

    Ҳатмияти reason барои suspend/block дар қабати service аст
    (``REASON_REQUIRED``) — serializer инро такрор намекунад, то ду ҳақиқат
    пайдо нашавад.
    """

    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(required=False, allow_blank=True, default="")
