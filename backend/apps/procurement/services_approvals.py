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

from dataclasses import dataclass
from decimal import Decimal
from typing import Any, Final

from django.db import IntegrityError, transaction
from django.db.models import Q

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.permissions.models import MembershipRole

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


def ensure_decision_guards(document: Any, approver_membership) -> None:
    """Санҷишҳои ҳатмии ҲАР қарор: узвият фаъол, ҳам-tenant, худ-тасдиқ.

    【ЧАРО ҶУДО】ин guard-ҳо бояд ҳатто вақте иҷро шаванд, ки сиёсат мувофиқ
    наомадааст (маблағ аз ``min_amount`` паст, сиёсат ғайрифаъол ё умуман
    нест) — вагарна муаллиф ҳуҷҷати худро маҳз ЗЕРИ ҳадди сиёсат худ-тасдиқ
    мекард, ҳарчанд ``self_approval_allowed=False`` глобалӣ эълон шудааст.
    Қабатҳои approve-и PR/PO инро дар шохаи «бе сиёсат» даъват мекунанд;
    ``decide`` худаш ҳам аз ҳамин мегузарад.
    """
    if not approver_membership.is_active:
        raise err.MembershipInactive()
    company_id = getattr(document, "company_id", None)
    if company_id is None:  # pragma: no cover — ҳуҷҷати ғайри-InventoryModel
        raise err.ValidationError("Ҳуҷҷат company надорад — тасдиқ номумкин аст.")
    if approver_membership.company_id != company_id:
        # Тасдиқкунандаи ширкати дигар: ин на «иҷозат нест», балки кӯшиши
        # убури сарҳади tenant аст — ҳамон коде, ки қабати tenancy медиҳад.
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

    Idempotent танҳо барои ҲАМОН қарор: агар сатри мавҷуда қарори ДИГАР дошта
    бошад (масалан rejected ҳаст, approve мепурсанд) — 409, на дубораистифода:
    сатри rejected ҳеҷ гоҳ «имзои тасдиқ» ҳисоб намешавад.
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
    ensure_decision_guards(document, approver_membership)
    company_id = document.company_id
    if step is not None and step.company_id != company_id:
        raise err.TenantMismatch()

    approver = approver_membership.user
    existing = _existing_decision(company_id, document_type, document.pk, approver, step)
    if existing is not None:
        return _require_same_decision(existing, decision)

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
        return _require_same_decision(existing, decision)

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


def advance_chain(
    document: Any,
    *,
    document_type: str,
    policy: ApprovalPolicy,
    approver_membership,
    decision: str,
    reason: str = "",
    request: Any = None,
) -> tuple[ApprovalDecision, bool]:
    """Як қарорро дар занҷири қадамҳои сиёсат пеш мебарад.

    Бармегардонад ``(сатри қарор, оё занҷир пурра шуд)``.

    - Сиёсати бе қадам: рафтори пешина — як қарори озод (``step=None``),
      занҷир фавран пурра.
    - Бо қадамҳо: ТАСДИҚ танҳо аз тасдиқкунандаи қадами навбатии кушода
      (мувофиқати ``approver_user`` ё ``approver_role`` бо нақшҳои фаъоли
      узвият) қабул мешавад; қадамҳои ``is_parallel`` бо ҳамсояи худ як
      гурӯҳанд ва бетартиб имзо мешаванд. Занҷир танҳо вақте пурра мешавад,
      ки ҲАМАИ қадамҳо қарори approved дошта бошанд.
    - РАД занҷирро фавран мебандад: агар радкунанда ба яке аз қадамҳои кушода
      мувофиқ ояд, қарор ба ҳамон қадам сабт мешавад, вагарна ҳамчун «қарори
      озоди ҳуҷҷат» (рад аз ҷониби роҳбар берун аз занҷир — қасдан иҷозат).
    """
    steps = list(policy.steps.all())
    if not steps:
        row = decide(
            document,
            document_type=document_type,
            approver_membership=approver_membership,
            decision=decision,
            reason=reason,
            request=request,
        )
        return row, True

    approved_step_ids = set(
        ApprovalDecision.objects.for_company_id(document.company_id)
        .filter(
            document_type=document_type,
            document_id=document.pk,
            decision=ApprovalDecision.Decision.APPROVED,
            step__in=steps,
        )
        .values_list("step_id", flat=True)
    )
    pending = [step for step in steps if step.pk not in approved_step_ids]

    if decision != ApprovalDecision.Decision.APPROVED:
        matched = next(
            (s for s in pending if _membership_matches_step(approver_membership, s)), None
        )
        row = decide(
            document,
            document_type=document_type,
            approver_membership=approver_membership,
            decision=decision,
            reason=reason,
            step=matched,
            request=request,
        )
        return row, True

    if not pending:  # pragma: no cover — занҷири аллакай пурра
        raise err.Conflict(
            "Занҷири тасдиқ аллакай пурра аст.",
            details={"document_id": str(document.pk)},
        )

    current_group = next(
        group for group in _step_groups(steps) if any(s.pk not in approved_step_ids for s in group)
    )
    eligible = [
        s
        for s in current_group
        if s.pk not in approved_step_ids and _membership_matches_step(approver_membership, s)
    ]
    # Мувофиқати мушаххаси approver_user аз мувофиқати нақшӣ афзалтар аст:
    # директоре, ки ҳам ба қадами нақшии «director» ва ҳам ба қадами шахсии
    # худ рост меояд, бояд имзояшро ба қадами ШАХСӢ гузорад.
    matched = next(
        (s for s in eligible if s.approver_user_id == approver_membership.user_id),
        eligible[0] if eligible else None,
    )
    if matched is None:
        raise err.BusinessRuleViolation(
            "Тасдиқи қадами навбатии занҷир дар ваколати шумо нест.",
            details={
                "reason": "approval_step_mismatch",
                "document_id": str(document.pk),
                "pending_steps": [
                    {
                        "sequence": s.sequence,
                        "approver_role": s.approver_role,
                        "approver_user": str(s.approver_user_id) if s.approver_user_id else None,
                    }
                    for s in current_group
                    if s.pk not in approved_step_ids
                ],
            },
        )
    row = decide(
        document,
        document_type=document_type,
        approver_membership=approver_membership,
        decision=decision,
        reason=reason,
        step=matched,
        request=request,
    )
    remaining = [s for s in pending if s.pk != matched.pk]
    return row, not remaining


def reset_chain(document: Any, *, document_type: str, actor=None) -> int:
    """Қарорҳои даври пешинаи ҳуҷҷатро soft-delete мекунад (даври нав).

    Пас аз рад/таҳрир ҳуҷҷат дубора submit мешавад — қарорҳои даври гузашта
    (аз ҷумла rejected) набояд ҳамчун имзои даври нав ҳисоб шаванд ва набояд
    constraint-и ягона сабти қарори навро банданд. Сатрҳо нест НАМЕШАВАНД:
    дар ``all_objects`` ва дар audit trail мемонанд.
    """
    rows = list(
        ApprovalDecision.objects.for_company_id(document.company_id).filter(
            document_type=document_type, document_id=document.pk
        )
    )
    for row in rows:
        row.soft_delete(by=actor)
    return len(rows)


def _require_same_decision(existing: ApprovalDecision, decision: str) -> ApprovalDecision:
    """Idempotency танҳо барои ҳамон қарор; қарори дигар — 409, на пинҳонкунӣ."""
    if existing.decision != decision:
        raise err.Conflict(
            "Барои ин ҳуҷҷат/қадам аллакай қарори дигар сабт шудааст.",
            details={
                "existing_decision": existing.decision,
                "requested": decision,
                "decision_id": str(existing.pk),
            },
        )
    return existing


def _membership_matches_step(membership, step: ApprovalStep) -> bool:
    """Оё узвият тасдиқкунандаи ҳамин қадам аст (корбар ё нақши фаъол)?"""
    if step.approver_user_id is not None and step.approver_user_id == membership.user_id:
        return True
    if step.approver_role:
        return MembershipRole.objects.filter(
            membership=membership,
            role__code=step.approver_role,
            role__is_active=True,
        ).exists()
    return False


def _step_groups(steps: list[ApprovalStep]) -> list[list[ApprovalStep]]:
    """Қадамҳоро ба гурӯҳҳои пайдарпай тақсим мекунад; ``is_parallel`` қадамро
    ба гурӯҳи ҳамсояи пешинааш мечаспонад (ҳамзамон имзо мешаванд)."""
    groups: list[list[ApprovalStep]] = []
    for step in steps:
        if groups and step.is_parallel:
            groups[-1].append(step)
        else:
            groups.append([step])
    return groups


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


# =============================================================================
# «Тасдиқҳои интизории ман» (Phase 10.6, §66)
# =============================================================================
#
# 【ЧАРО ИН ҶО, НА ДАР ``apps/executive``】
#
# То ин лаҳза мантиқи «кадом қадам интизори кист» ТАНҲО дар дохили
# ``advance_chain`` вуҷуд дошт ва ба берун export нашуда буд, ва
# ``_membership_matches_step`` private аст. Такрори он дар Маркази назорат
# нусхаи ДУЮМи қоидаи тасдиқ месохт — ва ду нусха ногузир аз ҳам ҷудо
# мешаванд (қадами ``is_parallel``, бартарии ``approver_user`` бар нақш).
#
# Бинобар ин функсияи ОММАВӢ маҳз дар ҳамин файл зиндагӣ мекунад ва ҲАМОН
# ёридиҳандаҳоро истифода мебарад: ``_step_groups`` ва
# ``_membership_matches_step``. Маркази назорат онро танҳо ДАЪВАТ мекунад.
#
# 【N+1】 барои ҳар навъи ҳуҷҷат СЕ пурсиш: ҳуҷҷатҳо, сиёсатҳо (бо
# ``prefetch_related("steps")``) ва қарорҳои тасдиқшуда. Ҳеҷ пурсиш дар
# дохили давр аз рӯи ҳуҷҷат нест.


@dataclass(frozen=True)
class PendingDocumentSpec:
    """Як навъи ҳуҷҷате, ки метавонад интизори тасдиқ бошад.

    ``model_path`` сатр аст, на синф: ``apps.finance``-ро дар сатҳи модул
    import кардан даври import месохт (``finance`` худаш ``procurement``-ро
    import мекунад).
    """

    document_type: str
    model_path: str
    statuses: tuple[str, ...]
    amount_field: str
    number_field: str
    #: Навъи объект барои ``source_link`` (§132) — ҳамон луғате, ки frontend
    #: ба роҳи саҳифа табдил медиҳад.
    source_type: str
    #: Роҳи frontend. Backend роҳро НАМЕСОЗАД, вале қарордоди ягона лозим аст,
    #: вагарна ҳар экран роҳи худро тахмин мекард.
    url_template: str


def _pending_specs() -> tuple[PendingDocumentSpec, ...]:
    """Реестри ҳуҷҷатҳои интизорӣ — Phase 6 (PR/PO) ва Phase 7 (молия).

    ФУНКСИЯ аст, на константаи модул: ҳолатҳо аз худи моделҳо гирифта
    мешаванд ва import-и сатҳи модул ба даври import мебурд (ҳамон ҳиллаи
    ``apps/construction/tasks_maintenance.py``).
    """
    from apps.finance.models_budget import ProjectBudget
    from apps.finance.models_change_order import ChangeOrder
    from apps.finance.models_contract import ProjectContract
    from apps.finance.models_estimate import Estimate
    from apps.finance.models_invoice import VendorInvoice

    from .models_orders import PurchaseOrder
    from .models_requests import PurchaseRequest

    return (
        PendingDocumentSpec(
            document_type=ApprovalDocumentType.PURCHASE_REQUEST,
            model_path="apps.procurement.models_requests.PurchaseRequest",
            statuses=(PurchaseRequest.Status.SUBMITTED, PurchaseRequest.Status.IN_REVIEW),
            amount_field="total_estimated",
            number_field="number",
            source_type="purchase_request",
            url_template="/procurement/requests/{id}",
        ),
        PendingDocumentSpec(
            document_type=ApprovalDocumentType.PURCHASE_ORDER,
            model_path="apps.procurement.models_orders.PurchaseOrder",
            statuses=(PurchaseOrder.Status.SUBMITTED,),
            amount_field="total_amount",
            number_field="number",
            source_type="purchase_order",
            url_template="/procurement/orders/{id}",
        ),
        PendingDocumentSpec(
            document_type=ApprovalDocumentType.BUDGET,
            model_path="apps.finance.models_budget.ProjectBudget",
            statuses=(ProjectBudget.Status.SUBMITTED,),
            amount_field="total_budget",
            number_field="number",
            source_type="project_budget",
            url_template="/finance/budgets/{id}",
        ),
        PendingDocumentSpec(
            document_type=ApprovalDocumentType.ESTIMATE,
            model_path="apps.finance.models_estimate.Estimate",
            statuses=(Estimate.Status.SUBMITTED,),
            amount_field="total",
            number_field="number",
            source_type="estimate",
            url_template="/finance/estimates/{id}",
        ),
        PendingDocumentSpec(
            document_type=ApprovalDocumentType.PROJECT_CONTRACT,
            model_path="apps.finance.models_contract.ProjectContract",
            statuses=(ProjectContract.Status.SUBMITTED,),
            amount_field="current_value",
            number_field="number",
            source_type="project_contract",
            url_template="/finance/contracts/{id}",
        ),
        PendingDocumentSpec(
            document_type=ApprovalDocumentType.VENDOR_INVOICE,
            model_path="apps.finance.models_invoice.VendorInvoice",
            statuses=(VendorInvoice.Status.SUBMITTED, VendorInvoice.Status.UNDER_REVIEW),
            amount_field="total_amount",
            number_field="number",
            source_type="vendor_invoice",
            url_template="/finance/invoices/{id}",
        ),
        PendingDocumentSpec(
            document_type=ApprovalDocumentType.CHANGE_ORDER,
            model_path="apps.finance.models_change_order.ChangeOrder",
            statuses=(ChangeOrder.Status.SUBMITTED, ChangeOrder.Status.UNDER_REVIEW),
            amount_field="cost_impact",
            number_field="number",
            source_type="change_order",
            url_template="/finance/change-orders/{id}",
        ),
    )


def _load_model(path: str) -> Any:
    from importlib import import_module

    module_path, _, class_name = path.rpartition(".")
    return getattr(import_module(module_path), class_name)


def _match_policy(policies: list[ApprovalPolicy], amount: Decimal) -> ApprovalPolicy | None:
    """Ҳамон қоидаи ``resolve_policy``, вале рӯи рӯйхати АЛЛАКАЙ хондашуда.

    Рӯйхат бо ``-min_amount`` мураттаб меояд, бинобар ин аввалин мувофиқат
    МУШАХХАСТАРИН аст — айнан ҳамон интихобе, ки ``resolve_policy`` мекунад.
    Бе ин функсия ҳар ҳуҷҷат як пурсиши сиёсат мегирифт (N+1).
    """
    for policy in policies:
        if policy.min_amount <= amount and (
            policy.max_amount is None or policy.max_amount > amount
        ):
            return policy
    return None


#: Ҳадди рӯйхат — inbox рӯйхати кор аст, на ҳисоботи пурра.
MAX_PENDING_APPROVALS: Final = 100


def pending_approvals_for(membership) -> list[dict[str, Any]]:
    """Ҳуҷҷатҳое, ки интизори имзои МАҲЗ ҲАМИН узвият мебошанд.

    Бармегардонад рӯйхати луғатҳо::

        {document_type, source_type, source_id, number, amount, currency,
         project_id, status, step_sequence, submitted_at, url}

    Қоида АЙНАН ҳамон қоидаи ``advance_chain`` аст:

    * сиёсат аз рӯи МАБЛАҒи ҳуҷҷат интихоб мешавад;
    * гурӯҳи ҶОРИИ қадамҳо (бо ``is_parallel``) гирифта мешавад;
    * узвият бояд ба яке аз қадамҳои ҲАНӮЗ ИМЗОНАШУДАи ҳамон гурӯҳ мувофиқ
      ояд (``_membership_matches_step``).

    Ҳуҷҷати бе сиёсат ё бе қадам дар рӯйхат НЕСТ: он «интизори ман» нест —
    онро ҳар соҳиби иҷозати тасдиқ бидуни навбат имзо карда метавонад ва
    гузоштани он ба inbox-и ҳама рӯйхатро бемаъно мекард.
    """
    if membership is None or not membership.is_active:
        return []
    company_id = membership.company_id
    items: list[dict[str, Any]] = []

    for spec in _pending_specs():
        policies = list(
            ApprovalPolicy.objects.for_company_id(company_id)
            .filter(
                document_type=spec.document_type,
                is_active=True,
                archived_at__isnull=True,
            )
            .prefetch_related("steps")
            .order_by("-min_amount", "created_at")
        )
        if not policies:
            continue
        model = _load_model(spec.model_path)
        documents = list(
            model.objects.for_company_id(company_id)
            .filter(status__in=list(spec.statuses))
            .order_by("created_at", "pk")
        )
        if not documents:
            continue
        approved: dict[str, set[Any]] = {}
        for document_id, step_id in (
            ApprovalDecision.objects.for_company_id(company_id)
            .filter(
                document_type=spec.document_type,
                document_id__in=[doc.pk for doc in documents],
                decision=ApprovalDecision.Decision.APPROVED,
            )
            .values_list("document_id", "step_id")
        ):
            approved.setdefault(str(document_id), set()).add(step_id)

        for document in documents:
            amount = Decimal(str(getattr(document, spec.amount_field, 0) or 0))
            policy = _match_policy(policies, abs(amount))
            if policy is None:
                continue
            steps = list(policy.steps.all())
            if not steps:
                continue
            done = approved.get(str(document.pk), set())
            current = next(
                (
                    group
                    for group in _step_groups(steps)
                    if any(step.pk not in done for step in group)
                ),
                None,
            )
            if current is None:
                continue
            matched = next(
                (
                    step
                    for step in current
                    if step.pk not in done and _membership_matches_step(membership, step)
                ),
                None,
            )
            if matched is None:
                continue
            items.append(
                {
                    "document_type": spec.document_type,
                    "source_type": spec.source_type,
                    "source_id": str(document.pk),
                    "number": str(getattr(document, spec.number_field, "") or ""),
                    "amount": str(amount),
                    "currency": getattr(document, "currency", "") or "",
                    "project_id": (
                        str(document.project_id) if getattr(document, "project_id", None) else None
                    ),
                    "status": document.status,
                    "step_sequence": matched.sequence,
                    "submitted_at": document.created_at,
                    "url": spec.url_template.format(id=document.pk),
                }
            )
    # Тартиби ДЕТЕРМИНИСТӢ: кӯҳнатарин аввал, баробарӣ бо навъ ва рақам.
    items.sort(key=lambda item: (item["submitted_at"], item["document_type"], item["number"]))
    return items[:MAX_PENDING_APPROVALS]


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
