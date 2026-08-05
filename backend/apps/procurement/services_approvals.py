"""Қабати service-и тасдиқ (Phase 6.1): интихоби сиёсат ва қабули қарор.

*** ЧАРО ``decide`` GENERIC АСТ ***

Ҳуҷҷатҳои PR/PO/GRN/Supplier дар мавҷҳои гуногун ва файлҳои гуногун меоянд,
вале қоидаҳои қарор ЯКхелаанд: тасдиқкунанда фаъол ва ҳам-tenant, худ-тасдиқ
танҳо бо иҷозати танзимот, такрор idempotent, snapshot + audit ҳатмӣ. Агар ин
мантиқ дар ҳар ҳуҷҷат такрор мешуд, ақаллан яке аз нусхаҳо ногузир яке аз
санҷишҳоро гум мекард. Ҳуҷҷат танҳо се атрибут дошта бошад, кофист:
``company``(``company_id``), ``created_by_id`` ва ``pk``.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from django.db import IntegrityError, transaction
from django.db.models import Q

from apps.audit import services as audit
from apps.common import exceptions as err

from .models_foundation import (
    ApprovalDecision,
    ApprovalDocumentType,
    ApprovalPolicy,
    ApprovalStep,
    ProcurementSettings,
)

#: Slug-и audit барои қарорҳои тасдиқ.
ENTITY_TYPE = "procurement_approval_decision"


def get_settings(company) -> ProcurementSettings | None:
    """Танзимоти таъминоти ширкат; ``None`` = пешфарзҳои сахтгирона.

    Сатри танзимот lazily сохта мешавад (дар API), бинобар ин service набояд
    ба мавҷудияти он такя кунад: набудани сатр маънои «ҳамаи иҷозатҳо хомӯш»
    дорад — аз ҷумла ``self_approval_allowed=False``.
    """
    return ProcurementSettings.objects.for_company(company).first()


def resolve_policy(
    company, document_type: str, amount: Decimal | int | str
) -> ApprovalPolicy | None:
    """Сиёсати фаъоли мувофиқро меёбад; ``None`` = тасдиқ талаб намешавад.

    Диапазон ним-кушода аст: ``min_amount <= amount < max_amount`` (``max``
    холӣ — беохир). Ҳангоми чанд сиёсати мувофиқ МУШАХХАСТАРИНАШ мебарад —
    сиёсате, ки ``min_amount``-и баландтарин дорад: сиёсати «аз 100 000»
    барои маблағи калон аз сиёсати умумии «аз 0» аниқтар аст.
    """
    amount = Decimal(str(amount))
    return (
        ApprovalPolicy.objects.for_company(company)
        .filter(
            document_type=document_type,
            is_active=True,
            archived_at__isnull=True,
            min_amount__lte=amount,
        )
        .filter(Q(max_amount__isnull=True) | Q(max_amount__gt=amount))
        .order_by("-min_amount", "created_at")
        .first()
    )


def decide(
    document: Any,
    *,
    document_type: str,
    approver_membership,
    decision: str,
    reason: str = "",
    step: ApprovalStep | None = None,
    request: Any = None,
) -> ApprovalDecision:
    """Қарори тасдиқро сабт мекунад; такрори ҳамон approver idempotent аст.

    Ҳуҷҷат бояд ``company``/``company_id``, ``created_by_id`` ва ``pk`` дошта
    бошад (ҳамаи меросбарони ``InventoryModel`` доранд). ``step`` ихтиёрист —
    қарори бе қадам «қарори озоди ҳуҷҷат» аст (масалан рад аз ҷониби роҳбар
    берун аз занҷир).
    """
    if document_type not in ApprovalDocumentType.values:
        raise err.ValidationError(
            "Навъи ҳуҷҷат барои тасдиқ номаълум аст.",
            details={"document_type": document_type},
        )
    if decision not in ApprovalDecision.Decision.values:
        raise err.ValidationError(
            "Қарори тасдиқ нодуруст аст.",
            details={"decision": decision, "allowed": list(ApprovalDecision.Decision.values)},
        )
    if not approver_membership.is_active:
        raise err.MembershipInactive()
    company_id = getattr(document, "company_id", None)
    if company_id is None:  # pragma: no cover — ҳуҷҷати ғайри-InventoryModel
        raise err.ValidationError("Ҳуҷҷат company надорад — тасдиқ номумкин аст.")
    if approver_membership.company_id != company_id:
        # Тасдиқкунандаи ширкати дигар: ин на «иҷозат нест», балки кӯшиши
        # убури сарҳади tenant аст — ҳамон коде, ки қабати tenancy медиҳад.
        raise err.TenantMismatch()
    if step is not None and step.company_id != company_id:
        raise err.TenantMismatch()

    approver = approver_membership.user
    settings_row = get_settings(approver_membership.company)
    self_approval_allowed = bool(settings_row and settings_row.self_approval_allowed)
    if (
        not self_approval_allowed
        and getattr(document, "created_by_id", None) is not None
        and document.created_by_id == approver.id
    ):
        raise err.BusinessRuleViolation(
            "Худ-тасдиқ бо танзимоти ҷорӣ манъ аст.",
            details={"reason": "self_approval_forbidden", "document_id": str(document.pk)},
        )

    existing = _existing_decision(company_id, document_type, document.pk, approver, step)
    if existing is not None:
        return existing

    snapshot = _document_snapshot(document)
    try:
        with transaction.atomic():
            row = ApprovalDecision.objects.create(
                company_id=company_id,
                document_type=document_type,
                document_id=document.pk,
                step=step,
                approver=approver,
                decision=decision,
                reason=reason,
                snapshot=snapshot,
                created_by=approver,
                updated_by=approver,
            )
    except IntegrityError:
        # Ду дархости ҳамзамони ҳамон approver: constraint-и ягона ғолибро
        # интихоб кард — мо сатри ӯро бармегардонем (idempotency-и воқеӣ).
        existing = _existing_decision(company_id, document_type, document.pk, approver, step)
        if existing is None:  # pragma: no cover — race-и аз даст рафта
            raise err.Conflict("Қарори тасдиқ сабт нашуд — такрор кунед.") from None
        return existing

    audit.record(
        "procurement.approval.decided",
        company=approver_membership.company,
        actor=approver,
        membership=approver_membership,
        entity_type=ENTITY_TYPE,
        entity_id=row.pk,
        entity_label=f"{document_type}:{document.pk}",
        new_values={"decision": decision, "snapshot": snapshot},
        reason=reason,
        severity="notice",
        request=request,
    )
    return row


def _existing_decision(
    company_id, document_type: str, document_id, approver, step: ApprovalStep | None
) -> ApprovalDecision | None:
    return (
        ApprovalDecision.objects.for_company_id(company_id)
        .filter(
            document_type=document_type,
            document_id=document_id,
            approver=approver,
            step=step,
        )
        .first()
    )


def _document_snapshot(document: Any) -> dict:
    """Ҳолати ҳуҷҷат дар лаҳзаи қарор — JSON-и бехатар ва мустақил аз навъ."""
    snapshot: dict[str, Any] = {
        "entity": document._meta.label_lower if hasattr(document, "_meta") else "",
        "id": str(document.pk),
        "label": str(document)[:255],
    }
    for attr in ("status", "row_version", "total_amount", "amount", "currency"):
        value = getattr(document, attr, None)
        if value is not None:
            snapshot[attr] = str(value) if isinstance(value, Decimal) else value
    return snapshot
