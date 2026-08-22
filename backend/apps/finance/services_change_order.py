"""Қабати service-и фармоиши тағйирот (Phase 7.8).

*** ЧОР ҚОИДАИ ИН МОДУЛ ***

1. **``cost_impact`` ТАНҲО аз сатрҳо.** ``recalc_cost_impact`` ягона ҷоест, ки
   онро менависад. Қимати клиент умуман майдон надорад — вагарна ҳуҷҷат
   метавонист «таъсири 5 000» эълон кунад ва 500 000-ро ба буҷет занад.
2. **Тасдиқ аз муҳаррики Phase 6.** Сиёсат бо маблағи ``abs(cost_impact)``
   интихоб мешавад: барои сиёсат «чӣ қадар пул ҳаракат мекунад» муҳим аст, на
   самти он — камкунии 500 000 ҳамон қадар ваколати баланд мехоҳад, ки иловаи
   500 000.
3. **``apply`` ЯК БОР.** Се қабати ҳимоя: ``applied_at`` зери ``FOR UPDATE``,
   матритсаи гузариш ва ``uq_change_order_impact_target`` дар БАЗА. Даъвати
   такрорӣ 409 мегирад ва ҲЕҶ рақамро дуюмбора намезанад.
4. **``apply`` атомӣ.** Буҷет, шартнома ва ӯҳдадорӣ дар ЯК транзаксия зери
   қулфи детерминистӣ иваз мешаванд. Агар қадами шартнома хато диҳад, буҷет
   низ ба ҳолати аввал бармегардад — «нисф-татбиқшуда» ҳолати мавҷуднашаванда
   аст.

*** ЧАРО ``unapply`` НЕСТ ***

Бекор кардани татбиқ маънои «ин тағйирот ҳеҷ гоҳ набуд»-ро медод, дар ҳолате
ки буҷет ва шартнома аллакай ба ҳисоботи расмӣ рафтаанд. Ислоҳ ТАНҲО бо
фармоиши тағйироти НАВИ баръакс (``cost_impact``-и манфӣ бо сабаби худ)
меравад: он ҳам занҷири тасдиқи худро мегузарад ва дар ``ChangeOrderImpact``
сатри худро мемонад. Ҳамин қоида дар ``ContractRevision`` ва дар ledger-и
ӯҳдадорӣ низ ҳаст — таърих ҳеҷ гоҳ пок карда намешавад.

*** ЧАРО ТАРТИБИ ҚУЛФ СОБИТ АСТ ***

``apply`` то се ҷадвали гуногунро мебандад. Агар ду CO-и ҳамзамон онҳоро бо
тартиби гуногун мегирифтанд, deadlock кафолат мешуд. Тартиб ҳамеша ЯК аст:
фармоиши тағйирот -> буҷет -> шартнома -> ӯҳдадорӣ; дар доираи як модел аз
рӯи ``pk``.

*** ЧАРО ВЕРСИЯИ НАВИ БУҶЕТ ACCUMULATOR-РО НАМЕБАРАД ***

``services_budget.create_revision`` ``approved_changes_total``-ро НУСХА
намекунад ва ин қасдан аст: версияи нави буҷет baseline-и НАВ аст ва сатрҳои
он бояд тағйироти аллакай тасдиқшударо дар худ дошта бошанд. Агар мо
accumulator-ро мебурдем, ҳамон пул ду бор ҳисоб мешуд — як бор дар сатрҳои
навшуда, як бор дар ҷамъи CO-ҳо. Сабти таърихии ``ChangeOrderImpact`` ба
версияи КӮҲНА ишора мекунад ва ҳамон ҷо мемонад.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal
from typing import Any

from django.db import IntegrityError, transaction
from django.db.models import Sum
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.utils.money import to_money
from apps.common.versioning import lock_and_check
from apps.construction.models import WorkBreakdownNode
from apps.procurement import services_approvals, services_sequences
from apps.procurement.models_foundation import ApprovalDocumentType, DocumentType
from apps.projects.models import Project

from . import (
    events as finance_events,
)
from . import (
    notifications as finance_notifications,
)
from . import (
    services_commitment,
    services_contract,
    services_periods,
)
from .models_budget import ProjectBudget
from .models_change_order import ChangeOrder, ChangeOrderImpact, ChangeOrderLine
from .models_contract import Commitment, ProjectContract
from .models_foundation import CostCode
from .services_invoice import finance_settings

__all__ = [
    "CHANGE_ORDER_TRANSITIONS",
    "ENTITY_TYPE",
    "IMPACT_ENTITY",
    "LINE_ENTITY",
    "add_line",
    "apply_change_order",
    "approve",
    "cancel",
    "create_change_order",
    "ensure_editable",
    "load_change_order",
    "locked_change_order",
    "recalc_cost_impact",
    "recalc_line_amount",
    "reject",
    "remove_line",
    "submit",
    "update_change_order",
    "update_line",
]

#: Slug-ҳои ягона барои audit.
ENTITY_TYPE = "finance_change_order"
LINE_ENTITY = "finance_change_order_line"
IMPACT_ENTITY = "finance_change_order_impact"

_STATUS = ChangeOrder.Status
_TARGET = ChangeOrderImpact.TargetType
_ZERO = Decimal("0.00")

#: Матритсаи гузариш. ``implemented``/``cancelled`` бе баромадгоҳанд: татбиқи
#: ба қафо нест (ниг. «ЧАРО ``unapply`` НЕСТ»), ва CO-и бекоршуда «аз нав
#: зинда» намешавад — барои тағйироти нав ҳуҷҷати нав кушода мешавад.
#:
#: ``under_review`` ҳолати ВОҚЕӢ дорад, на ороишӣ: вақте сиёсати тасдиқ
#: занҷири бисёрқадама дорад ва як қадам аллакай имзо шудааст, ҳуҷҷат дигар
#: «танҳо пешниҳодшуда» нест, вале ҳанӯз тасдиқ ҳам нашудааст.
CHANGE_ORDER_TRANSITIONS: dict[str, set[str]] = {
    _STATUS.DRAFT: {_STATUS.SUBMITTED, _STATUS.CANCELLED},
    _STATUS.SUBMITTED: {
        _STATUS.UNDER_REVIEW,
        _STATUS.APPROVED,
        _STATUS.REJECTED,
        _STATUS.DRAFT,
        _STATUS.CANCELLED,
    },
    _STATUS.UNDER_REVIEW: {_STATUS.APPROVED, _STATUS.REJECTED, _STATUS.CANCELLED},
    _STATUS.APPROVED: {_STATUS.IMPLEMENTED, _STATUS.CANCELLED},
    _STATUS.REJECTED: {_STATUS.DRAFT, _STATUS.CANCELLED},
    _STATUS.CANCELLED: set(),
    _STATUS.IMPLEMENTED: set(),
}

#: Ҳолатҳое, ки таҳрири мустақими сарлавҳа/сатрҳо иҷозат аст.
EDITABLE_STATUSES: frozenset[str] = frozenset({_STATUS.DRAFT})

#: Ҳолатҳое, ки аз онҳо тасдиқ қабул мешавад.
APPROVABLE_STATUSES: frozenset[str] = frozenset({_STATUS.SUBMITTED, _STATUS.UNDER_REVIEW})


# =============================================================================
# Ёридиҳандаҳо
# =============================================================================
def _audit(
    action: str,
    instance: Any,
    *,
    entity_type: str = ENTITY_TYPE,
    actor=None,
    membership=None,
    old: dict[str, Any] | None = None,
    new: dict[str, Any] | None = None,
    reason: str = "",
    severity: str = "notice",
    request=None,
) -> None:
    audit.record(
        f"{entity_type}.{action}",
        company=instance.company,
        actor=actor,
        membership=membership,
        entity_type=entity_type,
        entity_id=instance.pk,
        entity_label=str(instance)[:255],
        old_values=old,
        new_values=new,
        reason=reason,
        severity=severity,
        request=request,
    )


def _load(company, model, value: Any):
    """FK-ро дар доираи ҳамон ширкат бор мекунад; cross-tenant -> 404-и молия."""
    if value is None:
        return None
    if isinstance(value, model):
        if value.company_id != company.id:
            raise err.FinanceWrongTenant()
        return value
    found = model.objects.for_company(company).filter(pk=value).first()
    if found is None:
        raise err.FinanceWrongTenant()
    return found


def load_change_order(company, value: Any) -> ChangeOrder:
    """CO-ро дар доираи tenant бор мекунад; cross-tenant -> 404-и CO."""
    if isinstance(value, ChangeOrder):
        if value.company_id != company.id:
            raise err.ChangeOrderNotFound()
        return value
    found = ChangeOrder.objects.for_company(company).filter(pk=value).first()
    if found is None:
        raise err.ChangeOrderNotFound()
    return found


def ensure_editable(change_order: ChangeOrder) -> None:
    """Таҳрири мустақим танҳо дар ``draft``.

    ``submitted``/``under_review`` зери тасдиқанд: иваз кардани сатрҳо маънои
    иваз кардани ҳамон ҳуҷҷате мебуд, ки тасдиқкунанда ҳозир мебинад ва
    сиёсати amount-based аллакай аз рӯи он интихоб шудааст.
    """
    if change_order.status in EDITABLE_STATUSES:
        return
    raise err.BusinessRuleViolation(
        "Фармоиши тағйирот дар ин ҳолат таҳрир намешавад.",
        details={
            "change_order_id": str(change_order.pk),
            "status": change_order.status,
            "reason": "change_order_not_editable",
        },
    )


def _transition(change_order: ChangeOrder, new_status: str) -> str:
    old_status = change_order.status
    allowed = CHANGE_ORDER_TRANSITIONS.get(old_status, set())
    if new_status not in allowed:
        raise err.InvalidStatusTransition(
            details={
                "entity": ENTITY_TYPE,
                "from": old_status,
                "to": new_status,
                "allowed": sorted(allowed),
            }
        )
    return old_status


def _save_status(
    change_order: ChangeOrder,
    old_status: str,
    new_status: str,
    *,
    membership,
    reason: str = "",
    request=None,
    extra_fields: list[str] | None = None,
) -> ChangeOrder:
    change_order.status = new_status
    change_order.updated_by = membership.user
    change_order.bump_version()
    change_order.save(
        update_fields=["status", "updated_by", "row_version", "updated_at", *(extra_fields or [])]
    )
    _audit(
        "status_changed",
        change_order,
        actor=membership.user,
        membership=membership,
        old={"status": old_status},
        new={"status": new_status},
        reason=reason,
        severity="warning" if new_status == _STATUS.IMPLEMENTED else "notice",
        request=request,
    )
    return change_order


def _require_reason(reason: str, action: str) -> str:
    value = (reason or "").strip()
    if not value:
        raise err.ValidationError(
            f"Барои амали «{action}» сабаб ҳатмист.", details={"field": "reason"}
        )
    return value


# =============================================================================
# Ҳисобҳои СЕРВЕР
# =============================================================================
def recalc_line_amount(line: ChangeOrderLine) -> Decimal:
    """``amount = (quantity ё 1) × unit_rate``.

    ``quantity``-и холӣ маънои сатри ЯКЛУХТ дорад (нархи воҳид худи маблағ
    аст), на «сифр». ``unit_rate`` метавонад манфӣ бошад — ниг. docstring-и
    ``ChangeOrderLine``.
    """
    if line.unit_rate is None:
        raise err.ValidationError(
            "Сатри фармоиши тағйирот бе нархи воҳид маблағ надорад.",
            details={"field": "unit_rate", "line_id": str(line.pk) if line.pk else None},
        )
    quantity = Decimal("1") if line.quantity is None else line.quantity
    line.amount = to_money(quantity * line.unit_rate)
    return line.amount


def lines_total(change_order: ChangeOrder) -> Decimal:
    total = (
        ChangeOrderLine.objects.for_company_id(change_order.company_id)
        .filter(change_order=change_order)
        .aggregate(total=Sum("amount"))["total"]
    )
    return to_money(total or _ZERO)


def recalc_cost_impact(change_order: ChangeOrder, *, save: bool = True) -> Decimal:
    """``cost_impact = Σ(amount-и сатрҳо)`` — ягона ҷои навишти ин рақам.

    CO-и БЕ сатр ``cost_impact = 0`` мегирад ва ин ҳолати қонунист: тағйироти
    танҳо-ҷадвалӣ (``schedule_impact_days``) пул талаб намекунад.
    """
    total = lines_total(change_order)
    change_order.cost_impact = total
    if save:
        change_order.save(update_fields=["cost_impact", "updated_at"])
    return total


# =============================================================================
# Сохтан ва таҳрир
# =============================================================================
def _resolve_line_fields(
    company, change_order: ChangeOrder, data: dict[str, Any]
) -> dict[str, Any]:
    """FK-ҳои сатрро валид мекунад (tenant + cross-project) ва dict месозад."""
    cost_code = _load(company, CostCode, data.get("cost_code"))
    if cost_code is None:
        raise err.CostCodeNotFound()
    wbs_node = _load(company, WorkBreakdownNode, data.get("wbs_node"))
    if wbs_node is not None and wbs_node.project_id != change_order.project_id:
        # FK мавҷудияти сатрро месанҷад, вале тааллуқи лоиҳаро НЕ — ва
        # ҳисоботи ду лоиҳа хомӯшона омехта мешуд.
        raise err.ValidationError(
            "Гиреҳи WBS ба лоиҳаи ин фармоиши тағйирот тааллуқ надорад.",
            details={
                "field": "wbs_node",
                "change_order_project": str(change_order.project_id),
                "wbs_project": str(wbs_node.project_id),
            },
        )
    return {
        "cost_code": cost_code,
        "wbs_node": wbs_node,
        "description": (data.get("description") or "")[:255],
        "unit": (data.get("unit") or "")[:32],
        "quantity": data.get("quantity"),
        "unit_rate": data.get("unit_rate"),
    }


def _resolve_contract(company, project, value: Any) -> ProjectContract | None:
    """Шартнома бояд ба ҲАМОН лоиҳа тааллуқ дошта бошад.

    Бе ин санҷиш CO-и лоиҳаи А метавонист шартномаи лоиҳаи Б-ро revision
    кунад — ва ҳарду ҳисоботи план-факт хомӯшона нодуруст мешуданд.
    """
    contract = _load(company, ProjectContract, value)
    if contract is None:
        return None
    if contract.project_id != project.pk:
        raise err.ValidationError(
            "Шартнома ба лоиҳаи ин фармоиши тағйирот тааллуқ надорад.",
            details={
                "field": "contract",
                "reason": "cross_project",
                "expected_project": str(project.pk),
            },
        )
    return contract


def create_change_order(
    company,
    *,
    actor,
    membership=None,
    lines: list[dict[str, Any]] | None = None,
    request=None,
    **fields: Any,
) -> ChangeOrder:
    """Фармоиши тағйироти нав дар ҳолати ``draft`` бо рақами ``CO-…``.

    ``cost_impact`` фавран аз сатрҳо ҳисоб мешавад; агар сатр набошад — сифр.
    """
    project = _load(company, Project, fields.get("project"))
    if project is None:
        raise err.ValidationError("Лоиҳа ҳатмист.", details={"field": "project"})
    contract = _resolve_contract(company, project, fields.get("contract"))
    reason = _require_reason(fields.get("reason", ""), "create")
    effective_date = fields.get("effective_date")
    if effective_date is not None:
        # Санаи эътибор дар давраи басташуда маънои сабти пас аз ҷамъбаст
        # медод — ҳамон дарвозаи ягонаи ҳамаи сервисҳои молиявӣ.
        services_periods.ensure_open(company, effective_date)

    number = services_sequences.allocate_number(company, DocumentType.CHANGE_ORDER)
    with transaction.atomic():
        change_order = ChangeOrder.objects.create(
            company=company,
            project=project,
            contract=contract,
            number=number,
            title=fields["title"],
            change_type=fields.get("change_type", ChangeOrder.ChangeType.SCOPE_CHANGE),
            reason=reason,
            status=_STATUS.DRAFT,
            cost_impact=_ZERO,
            schedule_impact_days=int(fields.get("schedule_impact_days") or 0),
            currency=fields.get("currency") or (contract.currency if contract else "TJS"),
            requested_by=fields.get("requested_by") or actor,
            effective_date=effective_date,
            created_by=actor,
            updated_by=actor,
        )
        for raw in lines or []:
            add_line(change_order, actor=actor, membership=membership, audit_line=False, **raw)
        recalc_cost_impact(change_order)

    _audit(
        "created",
        change_order,
        actor=actor,
        membership=membership,
        new={
            "number": change_order.number,
            "change_type": change_order.change_type,
            "cost_impact": str(change_order.cost_impact),
            "currency": change_order.currency,
        },
        request=request,
    )
    return change_order


def add_line(
    change_order: ChangeOrder,
    *,
    actor,
    membership=None,
    audit_line: bool = True,
    request=None,
    **data: Any,
) -> ChangeOrderLine:
    """Сатри нав; ``amount`` ва ``cost_impact`` СЕРВЕР-ҳисоб. Танҳо дар ``draft``."""
    ensure_editable(change_order)
    resolved = _resolve_line_fields(change_order.company, change_order, data)
    line = ChangeOrderLine(
        company=change_order.company,
        change_order=change_order,
        created_by=actor,
        updated_by=actor,
        **resolved,
    )
    recalc_line_amount(line)
    line.save()
    if audit_line:
        recalc_cost_impact(change_order)
        _audit(
            "line_added",
            line,
            entity_type=LINE_ENTITY,
            actor=actor,
            membership=membership,
            new={
                "amount": str(line.amount),
                "cost_code": str(line.cost_code_id),
                "cost_impact": str(change_order.cost_impact),
            },
            request=request,
        )
    return line


def update_line(
    line: ChangeOrderLine,
    *,
    actor,
    membership=None,
    request=None,
    **data: Any,
) -> ChangeOrderLine:
    """Навсозии сатр бо recalc-и ҳатмии ``amount`` ва ``cost_impact``."""
    change_order = line.change_order
    ensure_editable(change_order)
    before = {"amount": str(line.amount), "unit_rate": str(line.unit_rate)}
    merged = {
        "cost_code": data.get("cost_code", line.cost_code_id),
        "wbs_node": data.get("wbs_node", line.wbs_node_id),
        "description": data.get("description", line.description),
        "unit": data.get("unit", line.unit),
        # ``get(key, default)``, на ``get(key) or default``: ``quantity``
        # метавонад ошкоро ``null`` шавад (сатри ЯКЛУХТ).
        "quantity": data.get("quantity", line.quantity),
        "unit_rate": data.get("unit_rate", line.unit_rate),
    }
    resolved = _resolve_line_fields(change_order.company, change_order, merged)
    for field, value in resolved.items():
        setattr(line, field, value)
    recalc_line_amount(line)
    line.updated_by = actor
    line.bump_version()
    line.save()
    recalc_cost_impact(change_order)
    _audit(
        "line_updated",
        line,
        entity_type=LINE_ENTITY,
        actor=actor,
        membership=membership,
        old=before,
        new={"amount": str(line.amount), "cost_impact": str(change_order.cost_impact)},
        severity="info",
        request=request,
    )
    return line


def remove_line(line: ChangeOrderLine, *, actor, membership=None, request=None) -> None:
    """Soft-delete-и сатр + recalc — танҳо дар ``draft``."""
    change_order = line.change_order
    ensure_editable(change_order)
    line.soft_delete(by=actor)
    recalc_cost_impact(change_order)
    _audit(
        "line_deleted",
        line,
        entity_type=LINE_ENTITY,
        actor=actor,
        membership=membership,
        old={"amount": str(line.amount)},
        new={"cost_impact": str(change_order.cost_impact)},
        request=request,
    )


#: Майдонҳои сарлавҳа, ки PATCH-и мустақим (танҳо дар ``draft``) иваз мекунад.
#: ``cost_impact``, ``number``, ``status``, ``applied_at`` қасдан НЕСТанд.
UPDATABLE_HEADER_FIELDS: tuple[str, ...] = (
    "title",
    "change_type",
    "schedule_impact_days",
)


def update_change_order(
    change_order: ChangeOrder,
    *,
    actor,
    membership=None,
    request=None,
    **data: Any,
) -> ChangeOrder:
    """Таҳрири header-и CO-и ``draft``."""
    ensure_editable(change_order)
    before = {
        "title": change_order.title,
        "change_type": change_order.change_type,
        "reason": change_order.reason,
    }
    touched: list[str] = []
    for field in UPDATABLE_HEADER_FIELDS:
        if field in data:
            setattr(change_order, field, data[field])
            touched.append(field)
    if "reason" in data:
        change_order.reason = _require_reason(data["reason"], "update")
        touched.append("reason")
    if "contract" in data:
        change_order.contract = _resolve_contract(
            change_order.company, change_order.project, data["contract"]
        )
        touched.append("contract")
    if "effective_date" in data:
        if data["effective_date"] is not None:
            services_periods.ensure_open(change_order.company, data["effective_date"])
        change_order.effective_date = data["effective_date"]
        touched.append("effective_date")

    change_order.updated_by = actor
    change_order.bump_version()
    change_order.save(update_fields=[*touched, "updated_by", "row_version", "updated_at"])
    _audit(
        "updated",
        change_order,
        actor=actor,
        membership=membership,
        old=before,
        new={
            "title": change_order.title,
            "change_type": change_order.change_type,
            "reason": change_order.reason,
        },
        severity="info",
        request=request,
    )
    return change_order


# =============================================================================
# Буҷети фаъоли лоиҳа
# =============================================================================
def active_budget(company, project_id, *, lock: bool = False) -> ProjectBudget:
    """Буҷети ``approved``-и фаъоли лоиҳа; вагарна ``BudgetApprovalRequired``.

    【ЧАРО ҲАТМИСТ】 фармоиши тағйирот «плани иваз мешавандаро» талаб мекунад.
    Бе буҷети тасдиқшуда ҳеҷ базае нест, ки ба он ``+25 000`` зада шавад, ва
    рақами «буҷети ҷорӣ» аз ҳеҷ ҷо намебаромад. Инро ҳам дар ``submit`` ва ҳам
    дар ``apply`` месанҷем: submit — то ки ҳуҷҷати ҳеҷ гоҳ татбиқнашаванда ба
    занҷири тасдиқ наравад; apply — зеро байни ду амал буҷет метавонад
    бекор/superseded шавад.
    """
    queryset = ProjectBudget.objects.for_company(company).filter(
        project_id=project_id, status=ProjectBudget.Status.APPROVED
    )
    if lock:
        queryset = queryset.order_by().select_for_update()
    budget = queryset.first()
    if budget is None:
        raise err.BudgetApprovalRequired(
            "Барои фармоиши тағйирот буҷети тасдиқшудаи лоиҳа лозим аст.",
            details={"reason": "no_approved_budget", "project_id": str(project_id)},
        )
    return budget


# =============================================================================
# Lifecycle
# =============================================================================
def submit(change_order: ChangeOrder, *, membership, reason: str = "", request=None) -> ChangeOrder:
    """``draft -> submitted``; ҳар submit ДАВРИ НАВИ тасдиқ аст."""
    old_status = _transition(change_order, _STATUS.SUBMITTED)
    active_budget(change_order.company, change_order.project_id)
    recalc_cost_impact(change_order)
    # Даври нави тасдиқ: қарорҳои даври пешина ҳамчун имзо ҳисоб намешаванд.
    services_approvals.reset_chain(
        change_order, document_type=ApprovalDocumentType.CHANGE_ORDER, actor=membership.user
    )
    saved = _save_status(
        change_order,
        old_status,
        _STATUS.SUBMITTED,
        membership=membership,
        reason=reason,
        request=request,
        extra_fields=["cost_impact"],
    )
    # 7.9: огоҳинома ПАС аз commit — ниг. ``notifications.notify_after_commit``.
    finance_notifications.emit_change_order(
        saved, finance_events.CHANGE_ORDER_APPROVAL_REQUIRED, actor=membership.user
    )
    return saved


def approve(
    change_order: ChangeOrder, *, membership, reason: str = "", request=None
) -> ChangeOrder:
    """``submitted/under_review -> approved`` тавассути муҳаррики Phase 6.

    Маблағи сиёсат ``abs(cost_impact)`` аст — ниг. қоидаи №2-и модул. Тасдиқ
    ҳанӯз ҲЕҶ рақамро намезанад: барои он ``apply`` ҳаст. Ин ду қасдан ҷудоянд,
    зеро дар амалия байни «роҳбар имзо кард» ва «муҳосиб ба буҷет зад» вақт ва
    ҳатто ваколати гуногун мешавад.
    """
    if change_order.status not in APPROVABLE_STATUSES:
        raise err.InvalidStatusTransition(
            details={
                "entity": ENTITY_TYPE,
                "from": change_order.status,
                "to": _STATUS.APPROVED,
                "allowed": sorted(CHANGE_ORDER_TRANSITIONS.get(change_order.status, set())),
            }
        )
    active_budget(change_order.company, change_order.project_id)
    policy = services_approvals.resolve_policy(
        change_order.company, ApprovalDocumentType.CHANGE_ORDER, abs(change_order.cost_impact)
    )
    if policy is not None:
        _decision, chain_complete = services_approvals.advance_chain(
            change_order,
            document_type=ApprovalDocumentType.CHANGE_ORDER,
            policy=policy,
            approver_membership=membership,
            decision="approved",
            reason=reason,
            request=request,
        )
        if not chain_complete:
            # Имзои қадам сабт шуд. Ҳуҷҷат ба ``under_review`` мегузарад: он
            # дигар «нав пешниҳодшуда» нест ва рӯйхати кории тасдиқкунандаи
            # навбатӣ бояд инро бубинад.
            if change_order.status == _STATUS.SUBMITTED:
                old_status = _transition(change_order, _STATUS.UNDER_REVIEW)
                _save_status(
                    change_order,
                    old_status,
                    _STATUS.UNDER_REVIEW,
                    membership=membership,
                    reason=reason,
                    request=request,
                )
            return change_order
    else:
        services_approvals.ensure_decision_guards(
            change_order,
            membership,
            settings_row=finance_settings(change_order.company),
        )

    old_status = _transition(change_order, _STATUS.APPROVED)
    change_order.approved_by = membership.user
    saved = _save_status(
        change_order,
        old_status,
        _STATUS.APPROVED,
        membership=membership,
        reason=reason,
        request=request,
        extra_fields=["approved_by"],
    )
    # 7.9: маҳз ``approve``, на ``apply`` — луғати рӯйдодҳо ``applied`` надорад
    # ва такрори ``approved`` дар ду ҷо огоҳиномаи дуюм месохт.
    finance_notifications.emit_change_order(
        saved, finance_events.CHANGE_ORDER_APPROVED, actor=membership.user
    )
    return saved


def reject(change_order: ChangeOrder, *, membership, reason: str, request=None) -> ChangeOrder:
    """``submitted/under_review -> rejected`` бо сабаби ҲАТМӢ.

    Бар хилофи буҷет (ки ба ``draft`` бармегардад), CO ҳолати ``rejected``-и
    худро дорад: фармоиши тағйироти радшуда ҳуҷҷати расмии муносибат бо
    фармоишгар/пудратчист ва «нопадид шудани» он ба ҳолати draft таърихро
    норавшан мекард. Роҳи бозгашт ҳаст: ``rejected -> draft`` барои коркард.
    """
    value = _require_reason(reason, "reject")
    if change_order.status not in APPROVABLE_STATUSES:
        raise err.InvalidStatusTransition(
            details={
                "entity": ENTITY_TYPE,
                "from": change_order.status,
                "to": _STATUS.REJECTED,
                "allowed": sorted(CHANGE_ORDER_TRANSITIONS.get(change_order.status, set())),
            }
        )
    policy = services_approvals.resolve_policy(
        change_order.company, ApprovalDocumentType.CHANGE_ORDER, abs(change_order.cost_impact)
    )
    if policy is not None:
        services_approvals.advance_chain(
            change_order,
            document_type=ApprovalDocumentType.CHANGE_ORDER,
            policy=policy,
            approver_membership=membership,
            decision="rejected",
            reason=value,
            request=request,
        )
    else:
        services_approvals.decide(
            change_order,
            document_type=ApprovalDocumentType.CHANGE_ORDER,
            approver_membership=membership,
            decision="rejected",
            reason=value,
            request=request,
        )
    old_status = _transition(change_order, _STATUS.REJECTED)
    return _save_status(
        change_order,
        old_status,
        _STATUS.REJECTED,
        membership=membership,
        reason=value,
        request=request,
    )


def cancel(change_order: ChangeOrder, *, membership, reason: str, request=None) -> ChangeOrder:
    """Бекоркунӣ бо сабаби ҲАТМӢ — то лаҳзаи татбиқ.

    CO-и ``implemented`` бекор НАМЕШАВАД: пул аллакай ба буҷет ва шартнома
    рафтааст ва «бекоркунӣ» онро баргардонида наметавонад — барои ин фармоиши
    тағйироти баръакс лозим аст.
    """
    value = _require_reason(reason, "cancel")
    old_status = _transition(change_order, _STATUS.CANCELLED)
    return _save_status(
        change_order,
        old_status,
        _STATUS.CANCELLED,
        membership=membership,
        reason=value,
        request=request,
    )


def reopen(change_order: ChangeOrder, *, membership, reason: str = "", request=None) -> ChangeOrder:
    """``rejected/submitted -> draft`` барои коркарди дубора."""
    old_status = _transition(change_order, _STATUS.DRAFT)
    return _save_status(
        change_order,
        old_status,
        _STATUS.DRAFT,
        membership=membership,
        reason=reason,
        request=request,
    )


# =============================================================================
# ТАТБИҚ — қалби 7.8
# =============================================================================
def _record_impact(
    change_order: ChangeOrder,
    *,
    target_type: str,
    target_id,
    before: Decimal,
    after: Decimal,
    applied_at: dt.datetime,
    actor,
) -> ChangeOrderImpact:
    """Сатри ТАҒЙИРНОПАЗИРи «чӣ ба чӣ иваз шуд».

    ``IntegrityError`` ин ҷо маънои ЯК чиз дорад: ҳамин CO ба ҳамин ҳадаф
    аллакай задааст (даъвати такрории мувозӣ, ки аз санҷиши ``applied_at``
    гузашт). Он ба 409-и ҳамон оила табдил мешавад — ҳисоби дукарата дар
    сатҳи БАЗА баста аст.
    """
    try:
        with transaction.atomic():
            return ChangeOrderImpact.objects.create(
                company=change_order.company,
                change_order=change_order,
                target_type=target_type,
                target_id=target_id,
                amount_before=to_money(before),
                amount_after=to_money(after),
                applied_at=applied_at,
                created_by=actor,
                updated_by=actor,
            )
    except IntegrityError as exc:
        raise err.ChangeOrderAlreadyApplied(
            details={
                "change_order_id": str(change_order.pk),
                "target_type": target_type,
                "target_id": str(target_id),
                "reason": "impact_already_recorded",
            }
        ) from exc


def _apply_to_budget(
    change_order: ChangeOrder,
    *,
    applied_at: dt.datetime,
    membership,
) -> tuple[ProjectBudget, ChangeOrderImpact]:
    """Буҷети АСЛӢ даст намехӯрад — танҳо accumulator-и тағйирот меафзояд."""
    budget = active_budget(change_order.company, change_order.project_id, lock=True)
    before = budget.current_total
    after = to_money(before + change_order.cost_impact)
    if after < _ZERO:
        # Буҷети манфӣ маънои иқтисодӣ надорад ва ҳамаи ҳисоботи фоизиро
        # (сарфшуда аз буҷет) ба тақсим бар адади манфӣ мебурд.
        raise err.BudgetTotalInvalid(
            "Буҷети ҷорӣ пас аз фармоиши тағйирот манфӣ мешавад.",
            details={
                "current_total": str(before),
                "cost_impact": str(change_order.cost_impact),
                "resulting_total": str(after),
            },
        )
    budget.approved_changes_total = to_money(
        budget.approved_changes_total + change_order.cost_impact
    )
    budget.updated_by = membership.user
    budget.bump_version()
    budget.save(update_fields=["approved_changes_total", "updated_by", "row_version", "updated_at"])
    impact = _record_impact(
        change_order,
        target_type=_TARGET.BUDGET,
        target_id=budget.pk,
        before=before,
        after=after,
        applied_at=applied_at,
        actor=membership.user,
    )
    return budget, impact


def _apply_to_contract(
    change_order: ChangeOrder,
    *,
    applied_at: dt.datetime,
    membership,
    request=None,
) -> list[ChangeOrderImpact]:
    """Шартнома ``ContractRevision`` мегирад; ӯҳдадории он ҳамон лаҳза нав мешавад.

    ``revise_contract`` аллакай ҳамаи чорро мекунад (сатри revision,
    ``current_value``, retention ва ``adjust``-и ӯҳдадорӣ) — такрори он ин ҷо
    роҳи дуюми ҳисоби маблағи шартнома медод. Мо танҳо рақамҳои пеш/баъдро
    мегирем ва ду сатри ``ChangeOrderImpact`` месозем.
    """
    impacts: list[ChangeOrderImpact] = []
    contract = (
        ProjectContract.objects.for_company_id(change_order.company_id)
        .order_by()
        .select_for_update()
        .filter(pk=change_order.contract_id)
        .first()
    )
    if contract is None:  # pragma: no cover — FK PROTECT сатрро нигоҳ медорад
        raise err.ContractNotFound()

    commitment = services_commitment.for_source(
        contract.company, source_type=Commitment.SourceType.CONTRACT, source_id=contract.pk
    )
    contract_before = contract.current_value
    commitment_before = commitment.current_amount if commitment is not None else None

    services_contract.revise_contract(
        contract,
        membership=membership,
        reason=f"change_order:{change_order.number} — {change_order.reason}",
        value_delta=change_order.cost_impact,
        request=request,
    )
    impacts.append(
        _record_impact(
            change_order,
            target_type=_TARGET.CONTRACT,
            target_id=contract.pk,
            before=contract_before,
            after=contract.current_value,
            applied_at=applied_at,
            actor=membership.user,
        )
    )

    if commitment is not None and commitment_before is not None:
        # Сатрро АЗ НАВ мехонем, на ``refresh_from_db``: ягона манбаи ҳақиқати
        # «ӯҳдадории ин манбаъ» ҳамон ``for_source`` аст.
        updated = services_commitment.for_source(
            contract.company, source_type=Commitment.SourceType.CONTRACT, source_id=contract.pk
        )
        impacts.append(
            _record_impact(
                change_order,
                target_type=_TARGET.COMMITMENT,
                target_id=commitment.pk,
                before=commitment_before,
                after=updated.current_amount if updated is not None else commitment_before,
                applied_at=applied_at,
                actor=membership.user,
            )
        )
    return impacts


def apply_change_order(
    change_order: ChangeOrder,
    *,
    membership,
    request=None,
) -> ChangeOrder:
    """CO-и тасдиқшударо ба буҷет, шартнома ва ӯҳдадорӣ мезанад — ЯК БОР.

    Тартиби қатъӣ (ниг. docstring-и модул):

    1. Қулфи худи CO + санҷиши ``status``/``applied_at``.
    2. Дарвозаи давраи молиявӣ (``effective_date`` ё имрӯз).
    3. Буҷет: ``approved_changes_total`` меафзояд, ``total_budget`` ДАСТ
       НАМЕХӮРАД.
    4. Шартнома (агар бошад): ``ContractRevision`` бо ``value_delta =
       cost_impact``.
    5. Ӯҳдадорӣ: дар қадами 4 худ ба худ ``adjust`` мешавад.
    6. Ҳар ҳадаф сатри ``ChangeOrderImpact`` мегирад.
    7. ``status = implemented``, ``applied_at = now``, audit.

    ҲАМААШ дар ЯК ``transaction.atomic``: агар қадами 4 хато диҳад (масалан
    шартнома ҳанӯз тасдиқ нашудааст), қадами 3 низ бекор мешавад ва CO дар
    ҳолати ``approved`` мемонад — на «нисфи буҷет иваз шуд».
    """
    with transaction.atomic():
        locked = (
            ChangeOrder.objects.for_company_id(change_order.company_id)
            .order_by()
            .select_for_update()
            .filter(pk=change_order.pk)
            .first()
        )
        if locked is None:  # pragma: no cover — сатр байни ду дархост нест шуд
            raise err.ChangeOrderNotFound()

        # *** ИДЕМПОТЕНТИИ ВОҚЕӢ ***
        # ``applied_at`` зери қулф хонда мешавад: дархости дуюм то озод шудани
        # қулфи аввал интизор мешавад ва он гоҳ рақами навро мебинад.
        if locked.applied_at is not None or locked.status == _STATUS.IMPLEMENTED:
            raise err.ChangeOrderAlreadyApplied(
                details={
                    "change_order_id": str(locked.pk),
                    "status": locked.status,
                    "applied_at": locked.applied_at.isoformat() if locked.applied_at else None,
                }
            )
        if locked.status != _STATUS.APPROVED:
            # Ҳолати нодуруст «аллакай татбиқшуда» НЕСТ — гуфтани ҳақиқат
            # муҳимтар аст: ҳарду 409-анд, вале сабабашон гуногун.
            raise err.InvalidStatusTransition(
                details={
                    "entity": ENTITY_TYPE,
                    "from": locked.status,
                    "to": _STATUS.IMPLEMENTED,
                    "allowed": sorted(CHANGE_ORDER_TRANSITIONS.get(locked.status, set())),
                }
            )

        applied_at = timezone.now()
        services_periods.ensure_open(
            locked.company, locked.effective_date or timezone.localdate(applied_at)
        )

        budget, _budget_impact = _apply_to_budget(
            locked, applied_at=applied_at, membership=membership
        )
        contract_impacts: list[ChangeOrderImpact] = []
        if locked.contract_id is not None and locked.cost_impact != _ZERO:
            # ``value_delta == 0`` барои ``revise_contract`` хатост (revision-и
            # бе тағйир маъно надорад), бинобар ин CO-и танҳо-ҷадвалӣ
            # шартномаро даст намезанад.
            contract_impacts = _apply_to_contract(
                locked, applied_at=applied_at, membership=membership, request=request
            )

        old_status = _transition(locked, _STATUS.IMPLEMENTED)
        locked.applied_at = applied_at
        _save_status(
            locked,
            old_status,
            _STATUS.IMPLEMENTED,
            membership=membership,
            reason=locked.reason,
            request=request,
            extra_fields=["applied_at"],
        )

    _audit(
        "applied",
        locked,
        actor=membership.user,
        membership=membership,
        old={"status": _STATUS.APPROVED},
        new={
            "status": _STATUS.IMPLEMENTED,
            "cost_impact": str(locked.cost_impact),
            "budget_id": str(budget.pk),
            "budget_current_total": str(budget.current_total),
            "impacts": 1 + len(contract_impacts),
        },
        reason=locked.reason,
        severity="warning",
        request=request,
    )
    # Объекти даъваткунанда бояд ҳолати НАВро бубинад (view онро render мекунад).
    change_order.status = locked.status
    change_order.applied_at = locked.applied_at
    change_order.row_version = locked.row_version
    return locked


# =============================================================================
# Қулф ва ҷамъбаст
# =============================================================================
def locked_change_order(change_order: ChangeOrder, *, expected_version: int) -> ChangeOrder:
    """CO-ро қулф мекунад ва version-ро дар ҳамон транзаксия месанҷад."""
    return lock_and_check(
        ChangeOrder,
        pk=change_order.pk,
        company=change_order.company,
        expected_version=expected_version,
        entity_type=ENTITY_TYPE,
    )


def change_order_summary(change_order: ChangeOrder) -> dict[str, Any]:
    """Ҷамъбасти хондашаванда — ҳамаи рақамҳо аз СЕРВЕР."""
    budget = (
        ProjectBudget.objects.for_company_id(change_order.company_id)
        .filter(project_id=change_order.project_id, status=ProjectBudget.Status.APPROVED)
        .first()
    )
    return {
        "change_order_id": str(change_order.pk),
        "lines_total": str(lines_total(change_order)),
        "cost_impact": str(change_order.cost_impact),
        "schedule_impact_days": change_order.schedule_impact_days,
        "applied": change_order.is_applied,
        "budget_id": str(budget.pk) if budget else None,
        "budget_original_total": str(budget.original_total) if budget else None,
        "budget_approved_changes_total": str(budget.approved_changes_total) if budget else None,
        "budget_current_total": str(budget.current_total) if budget else None,
        "generated_at": timezone.now().isoformat(),
    }
