"""Serializer-ҳои сарҳади МУШТАРӢ барои 9.3–9.5 — allowlist-и ДАСТӢ (§81).

Ҳамон қарордоди ``serializers_portal.py``: ``serializers.Serializer``, на
``ModelSerializer``. Майдони нави модел (``internal_note``, ``notes``,
``reference``) ба ҷавоб ХУДКОР намеафтад — сатри ``fields``-и эълоннашуда
роҳи баромад надорад.

*** ЧИ ҲЕҶ ГОҲ БА МУШТАРӢ НАМЕБАРОЯД ***

* ``internal_note`` (шартнома), ``notes`` (пардохт) — матни дохилӣ;
* ``reference`` — рақами супоришномаи бонкӣ (ҳатто рақами ХУДИ ӯ: он ба
  ҳисоби бонкии ширкат ишора мекунад ва дар канали портал ҷой надорад);
* ``object_key``/``bucket``/``file_id`` — танҳо URL-и имзошудаи кӯтоҳмуддат
  ва танҳо аз action-и ``download/``;
* ``created_by``/``updated_by``/``company``/``customer`` — ID-ҳои дохилӣ;
* ``snapshot``-и хоми версия ва ``approvals`` — таърихи ДОХИЛӢ.

*** ТАВОЗУНРО СЕРВЕР МЕШУМОРАД ***

Ҳамаи майдонҳои ҷамъбаст (``outstanding_amount``, ``overdue_amount``,
``next_due_*``) аз ``services_installment.plan_summary`` ва
``services_payment.customer_balance`` меоянд. Frontend ҳеҷ як ададро аз нав
ҳисоб намекунад — вагарна ду манбаи ҳақиқат пайдо мешуд ва хатои яклухткунӣ
дар браузер ба «қарзи дигар» табдил меёфт.
"""

from __future__ import annotations

from typing import Any

from rest_framework import serializers

from apps.common.serializers import TenantPrimaryKeyRelatedField
from apps.files.models import FileObject

# =============================================================================
# Шартнома
# =============================================================================


class PortalContractPartySerializer(serializers.Serializer):
    """Тарафи шартнома.

    Ном танҳо барои ҲАМОН ҳуҷҷате нишон дода мешавад, ки муштарӣ худаш имзо
    гузоштааст ва нусхаи коғазии он дар дасти ӯст — ин ошкоркунии нав нест.
    Телефон, email ва ҳар маълумоти дигари тараф ин ҷо НЕСТ.
    """

    party_role = serializers.CharField()
    name = serializers.CharField(allow_blank=True)


class PortalContractListSerializer(serializers.Serializer):
    """Сатри рӯйхати «шартномаҳои ман»."""

    id = serializers.UUIDField()
    contract_number = serializers.CharField()
    external_number = serializers.CharField(allow_blank=True)
    contract_type = serializers.CharField()
    status = serializers.CharField()
    currency = serializers.CharField()
    contract_value = serializers.DecimalField(max_digits=16, decimal_places=2)
    signed_date = serializers.DateField(allow_null=True)
    effective_date = serializers.DateField(allow_null=True)
    version = serializers.IntegerField()
    unit_number = serializers.CharField(allow_blank=True)
    project_name = serializers.CharField(allow_blank=True)


class PortalContractDetailSerializer(PortalContractListSerializer):
    """Тафсилоти шартнома + тарафҳо + ҳуҷҷатҳои НАМОЁН."""

    parties = PortalContractPartySerializer(many=True)
    documents_count = serializers.IntegerField()


def build_contract_row(contract) -> dict[str, Any]:
    """Сатри рӯйхатро аз модел месозад — ЯГОНА ҷои харитасозӣ."""
    link = contract.property
    unit = getattr(link, "unit", None)
    project = getattr(link, "project", None)
    return {
        "id": contract.id,
        "contract_number": contract.contract_number,
        "external_number": contract.external_number,
        "contract_type": contract.contract_type,
        "status": contract.status,
        "currency": contract.currency,
        "contract_value": contract.contract_value,
        "signed_date": contract.signed_date,
        "effective_date": contract.effective_date,
        "version": contract.version,
        "unit_number": getattr(unit, "number", "") or "",
        "project_name": getattr(project, "name", "") or "",
    }


def build_contract_detail(contract, *, documents_count: int) -> dict[str, Any]:
    row = build_contract_row(contract)
    row["parties"] = [
        {
            "party_role": party.party_role,
            "name": (party.customer.display_name if party.customer_id else party.full_name) or "",
        }
        for party in contract.parties.all()
    ]
    row["documents_count"] = documents_count
    return row


# =============================================================================
# Ҳуҷҷат
# =============================================================================
class PortalDocumentSerializer(serializers.Serializer):
    """Ҳуҷҷати намоён. ``file_id``/``object_key`` ҚАСДАН НЕСТАНД."""

    id = serializers.UUIDField()
    title = serializers.CharField()
    document_type = serializers.CharField()
    visibility = serializers.CharField()
    issued_at = serializers.DateField(allow_null=True)
    created_at = serializers.DateTimeField()
    content_type = serializers.CharField(allow_blank=True)
    size = serializers.IntegerField()


class PortalDocumentDownloadSerializer(serializers.Serializer):
    """URL-и имзошуда ва мӯҳлати он.

    URL кӯтоҳмуддат аст (``FILE_SIGNED_URL_TTL``) ва дар ҳеҷ log сабт
    намешавад — ниг. ``services_contract.document_download_url``.
    """

    url = serializers.CharField()
    expires_in = serializers.IntegerField()
    filename = serializers.CharField(allow_blank=True)


def build_document_row(document) -> dict[str, Any]:
    file = document.file
    return {
        "id": document.id,
        "title": document.title,
        "document_type": document.document_type,
        "visibility": document.visibility,
        "issued_at": document.issued_at,
        "created_at": document.created_at,
        "content_type": getattr(file, "content_type", "") or "",
        "size": getattr(file, "size", 0) or 0,
    }


# =============================================================================
# Қистҳо
# =============================================================================
class PortalScheduleItemSerializer(serializers.Serializer):
    """Сатри ҷадвал. ``outstanding_amount`` ҳосилшаванда аст, на майдон."""

    id = serializers.UUIDField()
    sequence = serializers.IntegerField()
    due_date = serializers.DateField()
    amount = serializers.DecimalField(max_digits=16, decimal_places=2)
    paid_amount = serializers.DecimalField(max_digits=16, decimal_places=2)
    outstanding_amount = serializers.DecimalField(max_digits=16, decimal_places=2)
    status = serializers.CharField()


class PortalPlanSummarySerializer(serializers.Serializer):
    """Ҷамъбасти нақша — пурра аз сервер."""

    currency = serializers.CharField()
    total_amount = serializers.DecimalField(max_digits=16, decimal_places=2)
    down_payment = serializers.DecimalField(max_digits=16, decimal_places=2)
    financed_amount = serializers.DecimalField(max_digits=16, decimal_places=2)
    scheduled_amount = serializers.DecimalField(max_digits=16, decimal_places=2)
    paid_amount = serializers.DecimalField(max_digits=16, decimal_places=2)
    outstanding_amount = serializers.DecimalField(max_digits=16, decimal_places=2)
    overdue_amount = serializers.DecimalField(max_digits=16, decimal_places=2)
    items_count = serializers.IntegerField()
    next_due_date = serializers.DateField(allow_null=True)
    next_due_amount = serializers.DecimalField(max_digits=16, decimal_places=2, allow_null=True)


class PortalInstallmentPlanSerializer(serializers.Serializer):
    """Нақша + ҷадвал + ҷамъбаст дар ЯК ҷавоб.

    Се дархости алоҳида (нақша, ҷадвал, ҷамъбаст) маънои онро дошт, ки
    саҳифаи муштарӣ се лаҳзаи гуногуни базаро мебинад ва ҷамъ бо ҷадвал
    мувофиқ намеомад.
    """

    id = serializers.UUIDField()
    plan_number = serializers.CharField()
    status = serializers.CharField()
    frequency = serializers.CharField()
    version = serializers.IntegerField()
    start_date = serializers.DateField(allow_null=True)
    end_date = serializers.DateField(allow_null=True)
    unit_number = serializers.CharField(allow_blank=True)
    project_name = serializers.CharField(allow_blank=True)
    summary = PortalPlanSummarySerializer()
    items = PortalScheduleItemSerializer(many=True)


def build_schedule_item_row(item) -> dict[str, Any]:
    return {
        "id": item.id,
        "sequence": item.sequence,
        "due_date": item.due_date,
        "amount": item.amount,
        "paid_amount": item.paid_amount,
        "outstanding_amount": item.outstanding_amount,
        "status": item.status,
    }


def build_plan_row(plan, *, summary: dict[str, Any], items) -> dict[str, Any]:
    link = plan.property
    unit = getattr(link, "unit", None)
    project = getattr(link, "project", None)
    return {
        "id": plan.id,
        "plan_number": plan.plan_number,
        "status": plan.status,
        "frequency": plan.frequency,
        "version": plan.version,
        "start_date": plan.start_date,
        "end_date": plan.end_date,
        "unit_number": getattr(unit, "number", "") or "",
        "project_name": getattr(project, "name", "") or "",
        "summary": summary,
        "items": [build_schedule_item_row(item) for item in items],
    }


# =============================================================================
# Пардохт ва расид
# =============================================================================
class PortalPaymentSerializer(serializers.Serializer):
    """Пардохт барои муштарӣ. ``reference`` ва ``notes`` ҚАСДАН НЕСТАНД."""

    id = serializers.UUIDField()
    payment_number = serializers.CharField()
    payment_date = serializers.DateField()
    amount = serializers.DecimalField(max_digits=16, decimal_places=2)
    currency = serializers.CharField()
    method = serializers.CharField()
    status = serializers.CharField()
    confirmed_at = serializers.DateTimeField(allow_null=True)
    has_receipt = serializers.BooleanField()


def build_payment_row(payment, *, has_receipt: bool) -> dict[str, Any]:
    return {
        "id": payment.id,
        "payment_number": payment.payment_number,
        "payment_date": payment.payment_date,
        "amount": payment.amount,
        "currency": payment.currency,
        "method": payment.method,
        "status": payment.status,
        "confirmed_at": payment.confirmed_at,
        "has_receipt": has_receipt,
    }


class PortalReceiptSerializer(serializers.Serializer):
    """Расид барои чоп. ``is_fiscal`` ҲАМЕША ``false`` аст — ниг. сервис."""

    receipt_number = serializers.CharField()
    issued_at = serializers.CharField()
    payment_number = serializers.CharField()
    payment_date = serializers.CharField()
    amount = serializers.CharField()
    currency = serializers.CharField()
    method = serializers.CharField()
    customer_number = serializers.CharField()
    property = serializers.CharField(allow_blank=True)
    allocations = serializers.ListField(child=serializers.DictField())
    is_fiscal = serializers.BooleanField()


class PortalBalanceSerializer(serializers.Serializer):
    """Тавозуни муштарӣ — ҳамаи ададҳо аз сервер (§42)."""

    currency = serializers.CharField()
    contract_value = serializers.DecimalField(max_digits=16, decimal_places=2)
    down_payment = serializers.DecimalField(max_digits=16, decimal_places=2)
    paid = serializers.DecimalField(max_digits=16, decimal_places=2)
    outstanding = serializers.DecimalField(max_digits=16, decimal_places=2)
    overdue = serializers.DecimalField(max_digits=16, decimal_places=2)
    next_due_date = serializers.DateField(allow_null=True)
    next_due_amount = serializers.DecimalField(max_digits=16, decimal_places=2, allow_null=True)


# =============================================================================
# Далели пардохт — ЯГОНА амали навиштани муштарӣ дар ин домен
# =============================================================================
class PortalPaymentProofCreateSerializer(serializers.Serializer):
    """Боркунии далел.

    ``status`` ва ``review_note`` ин ҷо НЕСТАНД: муштарӣ ҳолати баррасиро
    таъин карда наметавонад — вагарна ҳар скриншот «қабулшуда» мешуд.
    """

    file = TenantPrimaryKeyRelatedField(FileObject)
    amount_claimed = serializers.DecimalField(max_digits=16, decimal_places=2)
    paid_at_claimed = serializers.DateField()
    property = serializers.UUIDField(required=False, allow_null=True, default=None)


class PortalPaymentProofSerializer(serializers.Serializer):
    """Далели пардохт дар кабинети муштарӣ."""

    id = serializers.UUIDField()
    amount_claimed = serializers.DecimalField(max_digits=16, decimal_places=2)
    paid_at_claimed = serializers.DateField()
    status = serializers.CharField()
    review_note = serializers.CharField(allow_blank=True)
    reviewed_at = serializers.DateTimeField(allow_null=True)
    created_at = serializers.DateTimeField()


def build_proof_row(proof) -> dict[str, Any]:
    return {
        "id": proof.id,
        "amount_claimed": proof.amount_claimed,
        "paid_at_claimed": proof.paid_at_claimed,
        "status": proof.status,
        # Ёддошти баррасӣ ба муштарӣ МЕРАВАД: маҳз он мегӯяд, чаро рад шуд.
        # Матни он аз корманд меояд ва қоидаи «ба муштарӣ» дар UI огоҳ аст.
        "review_note": proof.review_note,
        "reviewed_at": proof.reviewed_at,
        "created_at": proof.created_at,
    }


__all__ = [
    "PortalBalanceSerializer",
    "PortalContractDetailSerializer",
    "PortalContractListSerializer",
    "PortalContractPartySerializer",
    "PortalDocumentDownloadSerializer",
    "PortalDocumentSerializer",
    "PortalInstallmentPlanSerializer",
    "PortalPaymentProofCreateSerializer",
    "PortalPaymentProofSerializer",
    "PortalPaymentSerializer",
    "PortalPlanSummarySerializer",
    "PortalReceiptSerializer",
    "PortalScheduleItemSerializer",
    "build_contract_detail",
    "build_contract_row",
    "build_document_row",
    "build_payment_row",
    "build_plan_row",
    "build_proof_row",
    "build_schedule_item_row",
]
