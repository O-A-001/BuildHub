"""Қабати service-и шартномаи лоиҳа (Phase 7.4).

*** ЧАРО ҲАМА ЧИЗ ИН ҶО, НА ДАР VIEW ***

Ҳамон қарордоди Phase 5/6/7.1: view лоғар аст. Ҳар қоидаи шартнома (матритсаи
гузариш, ҳисоби ``current_value``, retention, сохтани ӯҳдадорӣ) аз ин ҷо
даъват мешавад — ҳам аз API, ҳам аз импорт, ҳам аз мавҷҳои баъдии Phase 7
(ҳисобнома, фармоиши тағйирот). Нусхаи дуюм дар view маънои он мебуд, ки
ҳисобнома шартномаро бе тасдиқ иваз карда метавонист.

*** СЕ ИНВАРИАНТИ КАЛИДӢ ***

1. **``current_value`` ҲЕҶ ГОҲ аз клиент намеояд.** Формула:
   ``original_value + Σ(value_delta-и revision-ҳои татбиқшуда)``. Клиент
   танҳо ``original_value``-и шартномаи draft-ро дода метавонад.
2. **Шартномаи approved/active мустақим ТАҲРИР НАМЕШАВАД.** Ягона роҳ —
   ``revise_contract``: сабаб + snapshot + сатри revision. Ниг. docstring-и
   ``ContractRevision``.
3. **Тасдиқ ӯҳдадорӣ месозад, revision онро ҳамон лаҳза нав мекунад.** Ҳарду
   дар ЯК транзаксия зери қулф — вагарна лаҳзае пайдо мешуд, ки маблағи
   шартнома дар БАЗА як чиз аст ва дар ledger-и буҷет чизи дигар.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from django.db import IntegrityError, transaction
from django.db.models import Max, Sum
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.utils.money import to_money
from apps.common.versioning import lock_and_check
from apps.construction.models import WorkBreakdownNode
from apps.files.models import FileObject
from apps.procurement import services_approvals, services_sequences
from apps.procurement.models_foundation import ApprovalDocumentType, DocumentType
from apps.procurement.models_suppliers import Supplier, SupplierContract
from apps.projects.models import Project

from . import events as finance_events
from . import notifications as finance_notifications
from . import services_commitment
from .models_contract import (
    LIVE_CONTRACT_STATUSES,
    Commitment,
    ContractMilestone,
    ContractRetention,
    ContractRevision,
    ProjectContract,
    ProjectContractLine,
)
from .models_foundation import CostCode
from .services_invoice import finance_settings

__all__ = [
    "CONTRACT_TRANSITIONS",
    "ENTITY_TYPE",
    "activate_contract",
    "approve_contract",
    "cancel_contract",
    "complete_contract",
    "create_contract",
    "ensure_contract_editable",
    "recalc_contract_value",
    "recalc_line_amount",
    "recalc_retention",
    "revise_contract",
    "submit_contract",
    "suspend_contract",
    "terminate_contract",
]

#: Slug-ҳои ягона барои audit.
ENTITY_TYPE = "finance_project_contract"
LINE_ENTITY = "finance_project_contract_line"
REVISION_ENTITY = "finance_contract_revision"
MILESTONE_ENTITY = "finance_contract_milestone"

_STATUS = ProjectContract.Status
_ZERO = Decimal("0.00")
_HUNDRED = Decimal("100")

#: Матритсаи гузариш. ``completed``/``terminated``/``cancelled`` бе баромадгоҳанд:
#: шартномаи басташуда «аз нав зинда» намешавад — барои кори нав шартномаи нав
#: имзо мешавад ва занҷири аудит бурида намемонад.
CONTRACT_TRANSITIONS: dict[str, set[str]] = {
    _STATUS.DRAFT: {_STATUS.SUBMITTED, _STATUS.CANCELLED},
    _STATUS.SUBMITTED: {_STATUS.APPROVED, _STATUS.DRAFT, _STATUS.CANCELLED},
    _STATUS.APPROVED: {_STATUS.ACTIVE, _STATUS.CANCELLED},
    _STATUS.ACTIVE: {_STATUS.SUSPENDED, _STATUS.COMPLETED, _STATUS.TERMINATED},
    _STATUS.SUSPENDED: {_STATUS.ACTIVE, _STATUS.TERMINATED},
    _STATUS.COMPLETED: set(),
    _STATUS.TERMINATED: set(),
    _STATUS.CANCELLED: set(),
}

#: Ҳолатҳое, ки таҳрири МУСТАҚИМи header/сатрҳо иҷозат аст.
EDITABLE_STATUSES: frozenset[str] = frozenset({_STATUS.DRAFT})

#: Ҳолатҳое, ки revision қабул мешавад — шартнома бояд аллакай тасдиқ шуда
#: бошад (пеш аз тасдиқ таҳрири мустақим ҳаст) ва ҳанӯз баста нашуда бошад.
#:
#: 【ЧАРО АЙНАН ``LIVE_CONTRACT_STATUSES``】 «шартнома ӯҳдадории зинда дорад» ва
#: «шартномаро revision карда мешавад» ЯК маҷмӯаанд. Нусхаи дуюми рӯйхат
#: ногузир аз аслаш ҷудо мешуд ва он гоҳ шартномае пайдо мешуд, ки маблағаш
#: revision мегирад, вале ledger-и буҷет онро зинда намешуморад.
REVISABLE_STATUSES: frozenset[str] = frozenset(LIVE_CONTRACT_STATUSES)

#: Ҳолатҳои ниҳоӣ — ӯҳдадории кушода дар онҳо озод мешавад.
CLOSING_STATUSES: frozenset[str] = frozenset(
    {_STATUS.COMPLETED, _STATUS.TERMINATED, _STATUS.CANCELLED}
)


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
    """FK-ро дар доираи ҳамон ширкат бор мекунад; вагарна 404-и молия.

    Ҳамон намунаи ``services_costcenters._load_target``: cross-tenant ҳамчун
    «ёфт нашуд» баргардонида мешавад, то мавҷудияти сатри ширкати бегона фош
    нашавад.
    """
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


def load_contract(company, value: Any) -> ProjectContract:
    """Шартномаро дар доираи tenant бор мекунад; cross-tenant -> 404-и молия."""
    contract = _load(company, ProjectContract, value)
    if contract is None:
        raise err.ContractNotFound()
    return contract


def ensure_contract_editable(contract: ProjectContract) -> None:
    """Таҳрири мустақим танҳо дар ``draft``.

    Шартномаи ``submitted`` дар зери тасдиқ аст: таҳрири он маънои иваз
    кардани ҳуҷҷате мебуд, ки тасдиқкунанда аллакай мебинад. Шартномаи
    ``approved``/``active`` бошад ҳуҷҷати ҳуқуқист — ниг. инварианти №2-и
    модул.
    """
    if contract.status in EDITABLE_STATUSES:
        return
    if contract.status in REVISABLE_STATUSES:
        raise err.BusinessRuleViolation(
            "Шартномаи тасдиқшуда танҳо тавассути revision тағйир меёбад.",
            details={
                "contract_id": str(contract.pk),
                "status": contract.status,
                "reason": "contract_requires_revision",
            },
        )
    raise err.BusinessRuleViolation(
        "Шартнома дар ин ҳолат таҳрир намешавад.",
        details={
            "contract_id": str(contract.pk),
            "status": contract.status,
            "reason": "contract_not_editable",
        },
    )


def _transition(contract: ProjectContract, new_status: str) -> str:
    old_status = contract.status
    allowed = CONTRACT_TRANSITIONS.get(old_status, set())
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
    contract: ProjectContract,
    old_status: str,
    new_status: str,
    *,
    membership,
    reason: str = "",
    request=None,
    extra_fields: list[str] | None = None,
) -> ProjectContract:
    contract.status = new_status
    contract.updated_by = membership.user
    contract.bump_version()
    contract.save(
        update_fields=["status", "updated_by", "row_version", "updated_at", *(extra_fields or [])]
    )
    _audit(
        "status_changed",
        contract,
        actor=membership.user,
        membership=membership,
        old={"status": old_status},
        new={"status": new_status},
        reason=reason,
        severity="warning" if new_status in CLOSING_STATUSES else "notice",
        request=request,
    )
    return contract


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
def recalc_line_amount(line: ProjectContractLine) -> Decimal:
    """``amount = (quantity ё 1) × unit_rate`` — ниг. docstring-и модели сатр.

    ``quantity``-и холӣ маънои сатри ЯКЛУХТ дорад (нархи воҳид худи маблағ
    аст), на «сифр»: сифр ҳамаи сатрҳои яклухтро аз ҷамъ мебурд.
    """
    if line.unit_rate is None:
        raise err.ContractValueInvalid(
            "Сатри шартнома бе нархи воҳид маблағ надорад.",
            details={"field": "unit_rate", "line_id": str(line.pk) if line.pk else None},
        )
    quantity = Decimal("1") if line.quantity is None else line.quantity
    line.amount = to_money(quantity * line.unit_rate)
    return line.amount


def lines_total(contract: ProjectContract) -> Decimal:
    total = (
        ProjectContractLine.objects.for_company_id(contract.company_id)
        .filter(contract=contract)
        .aggregate(total=Sum("amount"))["total"]
    )
    return to_money(total or _ZERO)


def milestones_total(contract: ProjectContract) -> Decimal:
    total = (
        ContractMilestone.objects.for_company_id(contract.company_id)
        .filter(contract=contract)
        .aggregate(total=Sum("amount"))["total"]
    )
    return to_money(total or _ZERO)


def recalc_contract_value(contract: ProjectContract, *, save: bool = True) -> Decimal:
    """``current_value = original_value + Σ(revision-ҳои ТАТБИҚШУДА)``.

    Танҳо ин функсия ``current_value``-ро менависад — ниг. инварианти №1.
    """
    delta = (
        ContractRevision.objects.for_company_id(contract.company_id)
        .filter(contract=contract, applied=True)
        .aggregate(total=Sum("value_delta"))["total"]
        or _ZERO
    )
    value = to_money(contract.original_value + delta)
    if value < _ZERO:
        raise err.ContractValueInvalid(
            "Маблағи шартнома пас аз revision манфӣ мешавад.",
            details={"original_value": str(contract.original_value), "delta": str(delta)},
        )
    contract.current_value = value
    if save:
        contract.save(update_fields=["current_value", "updated_at"])
    return value


def recalc_retention(contract: ProjectContract, *, actor=None) -> ContractRetention:
    """``retention_amount = current_value × retention_percent / 100``.

    Сатр lazily сохта мешавад: шартномаи бе фоизи нигоҳдошт низ сатри худро
    мегирад (бо сифр), то ҳисоботи «нигоҳдошти лоиҳа» LEFT JOIN-и холӣ
    надошта бошад.
    """
    amount = to_money(contract.current_value * contract.retention_percent / _HUNDRED)
    retention = (
        ContractRetention.objects.for_company_id(contract.company_id)
        .filter(contract=contract)
        .first()
    )
    if retention is None:
        return ContractRetention.objects.create(
            company=contract.company,
            contract=contract,
            retention_amount=amount,
            released_amount=_ZERO,
            created_by=actor,
            updated_by=actor,
        )
    if retention.retention_amount == amount:
        return retention
    if amount < retention.released_amount:
        # Камкунии фоиз/маблағ набояд сатрро ба ҳолати «бештар аз нигоҳдошт
        # баргардонидем» орад — ин ``ck_contract_retention_released_lte_total``
        # -ро мешикаст ва хатои база 500 медод.
        raise err.ContractValueInvalid(
            "Маблағи нави нигоҳдошт аз маблағи аллакай баргардонидашуда камтар аст.",
            details={"new_amount": str(amount), "released": str(retention.released_amount)},
        )
    retention.retention_amount = amount
    retention.updated_by = actor
    retention.bump_version()
    retention.save(update_fields=["retention_amount", "updated_by", "row_version", "updated_at"])
    return retention


# =============================================================================
# Сохтан ва таҳрир
# =============================================================================
def _resolve_counterparty(company, *, counterparty_supplier, counterparty_name: str):
    """Маҳз ЯК тарафи муқобил: ё таъминкунандаи феҳрист, ё номи матнӣ."""
    supplier = _load(company, Supplier, counterparty_supplier)
    name = (counterparty_name or "").strip()
    if supplier is None and not name:
        raise err.ValidationError(
            "Тарафи муқобил ҳатмист: ё таъминкунанда, ё номи он.",
            details={"fields": ["counterparty_supplier", "counterparty_name"]},
        )
    if supplier is not None and name:
        # Ду манбаи ном = ду ҷавоб ба «шартнома бо кӣ» дар ҳисобот.
        raise err.ValidationError(
            "Ҳамзамон таъминкунанда ва номи матнӣ дода намешавад.",
            details={"fields": ["counterparty_supplier", "counterparty_name"]},
        )
    return supplier, name


def _resolve_line_fields(
    company, contract: ProjectContract, data: dict[str, Any]
) -> dict[str, Any]:
    """FK-ҳои сатрро валид мекунад (tenant + cross-project) ва dict месозад."""
    cost_code = _load(company, CostCode, data.get("cost_code"))
    if cost_code is None:
        raise err.CostCodeNotFound()
    wbs_node = _load(company, WorkBreakdownNode, data.get("wbs_node"))
    if wbs_node is not None and wbs_node.project_id != contract.project_id:
        # Гиреҳи WBS-и лоиҳаи БЕГОНА: FK мавҷудияти сатрро месанҷад, вале
        # тааллуқи лоиҳаро НЕ — ва ҳисоботи ду лоиҳа хомӯшона нодуруст мешуд.
        raise err.ValidationError(
            "Гиреҳи WBS ба лоиҳаи ин шартнома тааллуқ надорад.",
            details={
                "field": "wbs_node",
                "contract_project": str(contract.project_id),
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


def create_contract(
    company,
    *,
    actor,
    membership=None,
    lines: list[dict[str, Any]] | None = None,
    request=None,
    **fields: Any,
) -> ProjectContract:
    """Шартномаи нав дар ҳолати ``draft`` бо рақами дохилии ``CON-…``.

    ``current_value`` фавран ба ``original_value`` баробар мешавад (ҳанӯз ҳеҷ
    revision нест) ва сатри retention сохта мешавад.
    """
    project = _load(company, Project, fields.get("project"))
    if project is None:
        raise err.ValidationError("Лоиҳа ҳатмист.", details={"field": "project"})
    supplier, name = _resolve_counterparty(
        company,
        counterparty_supplier=fields.get("counterparty_supplier"),
        counterparty_name=fields.get("counterparty_name", ""),
    )
    source_contract = _load(company, SupplierContract, fields.get("source_supplier_contract"))
    original_value = to_money(fields["original_value"])
    if original_value <= _ZERO:
        raise err.ContractValueInvalid(
            "Маблағи шартнома бояд аз сифр зиёд бошад.",
            details={"field": "original_value", "value": str(original_value)},
        )
    retention_percent = to_money(fields.get("retention_percent") or _ZERO)
    if not _ZERO <= retention_percent <= _HUNDRED:
        raise err.ValidationError(
            "Фоизи нигоҳдошт бояд аз 0 то 100 бошад.",
            details={"field": "retention_percent"},
        )
    start_date = fields["start_date"]
    end_date = fields.get("end_date")
    if end_date is not None and end_date < start_date:
        raise err.ValidationError(
            "Санаи анҷом пеш аз санаи оғоз буда наметавонад.",
            details={"field": "end_date"},
        )

    number = services_sequences.allocate_number(company, DocumentType.PROJECT_CONTRACT)
    try:
        with transaction.atomic():
            contract = ProjectContract.objects.create(
                company=company,
                project=project,
                contract_type=fields.get("contract_type", ProjectContract.ContractType.SUPPLIER),
                counterparty_supplier=supplier,
                counterparty_name=name,
                contract_number=fields["contract_number"],
                number=number,
                title=fields["title"],
                currency=fields.get("currency") or "TJS",
                start_date=start_date,
                end_date=end_date,
                original_value=original_value,
                current_value=original_value,
                retention_percent=retention_percent,
                payment_terms=fields.get("payment_terms", ""),
                status=_STATUS.DRAFT,
                file=_load(company, FileObject, fields.get("file")),
                source_supplier_contract=source_contract,
                created_by=actor,
                updated_by=actor,
            )
            for raw in lines or []:
                add_line(contract, actor=actor, membership=membership, audit_line=False, **raw)
            recalc_retention(contract, actor=actor)
    except IntegrityError as exc:
        raise err.Conflict(
            "Шартнома бо ин рақам аллакай мавҷуд аст.",
            details={"contract_number": fields.get("contract_number")},
        ) from exc

    _audit(
        "created",
        contract,
        actor=actor,
        membership=membership,
        new={
            "number": contract.number,
            "contract_number": contract.contract_number,
            "original_value": str(contract.original_value),
            "currency": contract.currency,
        },
        request=request,
    )
    return contract


def add_line(
    contract: ProjectContract,
    *,
    actor,
    membership=None,
    audit_line: bool = True,
    request=None,
    **data: Any,
) -> ProjectContractLine:
    """Сатри нав; ``amount`` СЕРВЕР-ҳисоб. Танҳо дар ``draft``."""
    ensure_contract_editable(contract)
    resolved = _resolve_line_fields(contract.company, contract, data)
    line = ProjectContractLine(
        company=contract.company,
        contract=contract,
        created_by=actor,
        updated_by=actor,
        **resolved,
    )
    recalc_line_amount(line)
    line.save()
    if audit_line:
        _audit(
            "line_added",
            line,
            entity_type=LINE_ENTITY,
            actor=actor,
            membership=membership,
            new={"amount": str(line.amount), "cost_code": str(line.cost_code_id)},
            request=request,
        )
    return line


#: Майдонҳои header, ки PATCH-и мустақим (танҳо дар ``draft``) иваз мекунад.
UPDATABLE_HEADER_FIELDS: tuple[str, ...] = (
    "contract_type",
    "contract_number",
    "title",
    "start_date",
    "end_date",
    "payment_terms",
)


def update_contract(
    contract: ProjectContract,
    *,
    actor,
    membership=None,
    request=None,
    **data: Any,
) -> ProjectContract:
    """Таҳрири header-и шартномаи ``draft``.

    ``original_value``/``retention_percent`` ин ҷо ҳам мераванд ва пас аз ҳар
    тағйир ``current_value`` ва retention АЗ НАВ ҳисоб мешаванд: дар draft
    ҳанӯз revision нест, пас ``current_value == original_value`` — вале ҳамон
    як формула кор мекунад, ду роҳи ҳисоб пайдо намешавад.
    """
    ensure_contract_editable(contract)
    before = {
        "original_value": str(contract.original_value),
        "retention_percent": str(contract.retention_percent),
        "title": contract.title,
    }
    touched: list[str] = []
    for field in UPDATABLE_HEADER_FIELDS:
        if field in data:
            setattr(contract, field, data[field])
            touched.append(field)

    if "counterparty_supplier" in data or "counterparty_name" in data:
        supplier, name = _resolve_counterparty(
            contract.company,
            counterparty_supplier=data.get("counterparty_supplier", contract.counterparty_supplier),
            counterparty_name=data.get("counterparty_name", contract.counterparty_name),
        )
        contract.counterparty_supplier = supplier
        contract.counterparty_name = name
        touched += ["counterparty_supplier", "counterparty_name"]

    if "file" in data:
        contract.file = _load(contract.company, FileObject, data["file"])
        touched.append("file")

    if "original_value" in data:
        value = to_money(data["original_value"])
        if value <= _ZERO:
            raise err.ContractValueInvalid(
                "Маблағи шартнома бояд аз сифр зиёд бошад.",
                details={"field": "original_value", "value": str(value)},
            )
        contract.original_value = value
        touched.append("original_value")
    if "retention_percent" in data:
        contract.retention_percent = to_money(data["retention_percent"])
        touched.append("retention_percent")

    if contract.end_date is not None and contract.end_date < contract.start_date:
        raise err.ValidationError(
            "Санаи анҷом пеш аз санаи оғоз буда наметавонад.", details={"field": "end_date"}
        )

    recalc_contract_value(contract, save=False)
    contract.updated_by = actor
    contract.bump_version()
    contract.save(
        update_fields=[*touched, "current_value", "updated_by", "row_version", "updated_at"]
    )
    recalc_retention(contract, actor=actor)
    _audit(
        "updated",
        contract,
        actor=actor,
        membership=membership,
        old=before,
        new={
            "original_value": str(contract.original_value),
            "retention_percent": str(contract.retention_percent),
            "title": contract.title,
        },
        severity="info",
        request=request,
    )
    return contract


def update_line(
    line: ProjectContractLine,
    *,
    actor,
    membership=None,
    request=None,
    **data: Any,
) -> ProjectContractLine:
    """Навсозии сатр бо recalc-и ҳатмии ``amount``. Танҳо дар ``draft``."""
    contract = line.contract
    ensure_contract_editable(contract)
    before = {"amount": str(line.amount), "unit_rate": str(line.unit_rate)}
    merged = {
        "cost_code": data.get("cost_code", line.cost_code_id),
        "wbs_node": data.get("wbs_node", line.wbs_node_id),
        "description": data.get("description", line.description),
        "unit": data.get("unit", line.unit),
        # ``get(key, default)``, на ``get(key) or default``: ``quantity``
        # метавонад ошкоро ``null`` шавад (сатри ЯКЛУХТ) ва ``or`` онро
        # хомӯшона ба қимати кӯҳна бармегардонд.
        "quantity": data.get("quantity", line.quantity),
        "unit_rate": data.get("unit_rate", line.unit_rate),
    }
    resolved = _resolve_line_fields(contract.company, contract, merged)
    for field, value in resolved.items():
        setattr(line, field, value)
    recalc_line_amount(line)
    line.updated_by = actor
    line.bump_version()
    line.save()
    _audit(
        "line_updated",
        line,
        entity_type=LINE_ENTITY,
        actor=actor,
        membership=membership,
        old=before,
        new={"amount": str(line.amount)},
        severity="info",
        request=request,
    )
    return line


def remove_line(line: ProjectContractLine, *, actor, membership=None, request=None) -> None:
    """Soft-delete-и сатр — танҳо дар ``draft``."""
    ensure_contract_editable(line.contract)
    line.soft_delete(by=actor)
    _audit(
        "line_deleted",
        line,
        entity_type=LINE_ENTITY,
        actor=actor,
        membership=membership,
        old={"amount": str(line.amount)},
        request=request,
    )


# =============================================================================
# Гузаришҳо
# =============================================================================
def submit_contract(
    contract: ProjectContract, *, membership, reason: str = "", request=None
) -> ProjectContract:
    """``draft -> submitted``; ҳар submit ДАВРИ НАВИ тасдиқ аст.

    Санҷиши тақсимот: агар сатрҳо бошанд, ҷамъи онҳо аз маблағи шартнома
    ЗИЁД буда наметавонад — вагарна тақсимоти хароҷот аз ҳамон рӯзи аввал
    аз шартнома калонтар мебуд ва ҳисоботи буҷет бемаъно мешуд. Баробарӣ
    талаб НЕСТ: тақсимоти ҚИСМӢ (танҳо бобҳои маълум) амалияи муқаррарист.
    """
    old_status = _transition(contract, _STATUS.SUBMITTED)
    recalc_contract_value(contract)
    total = lines_total(contract)
    if total > contract.current_value:
        raise err.ContractValueInvalid(
            "Ҷамъи сатрҳо аз маблағи шартнома зиёд аст.",
            details={"lines_total": str(total), "current_value": str(contract.current_value)},
        )
    # Даври нави тасдиқ: қарорҳои даври пешина ҳамчун имзо ҳисоб намешаванд.
    services_approvals.reset_chain(
        contract, document_type=ApprovalDocumentType.PROJECT_CONTRACT, actor=membership.user
    )
    saved = _save_status(
        contract,
        old_status,
        _STATUS.SUBMITTED,
        membership=membership,
        reason=reason,
        request=request,
        extra_fields=["current_value"],
    )
    # 7.9: огоҳинома ПАС аз commit — ниг. ``notifications.notify_after_commit``.
    finance_notifications.emit_contract(
        saved, finance_events.CONTRACT_APPROVAL_REQUIRED, actor=membership.user
    )
    return saved


def approve_contract(
    contract: ProjectContract, *, membership, reason: str = "", request=None
) -> ProjectContract:
    """``submitted -> approved`` + сохтани ӯҳдадорӣ.

    Тасдиқ аз муҳаррики умумии Phase 6 мегузарад
    (``ApprovalDocumentType.PROJECT_CONTRACT``, маблағ = ``current_value``):
    сиёсат аз рӯи маблағ интихоб мешавад, занҷири қадамҳо риоя мешавад ва
    ҳуҷҷат танҳо пас аз имзои ҳамаи қадамҳо ``approved`` мешавад. Бе сиёсат
    guard-ҳои худ-тасдиқ/tenant ба ҳар ҳол иҷро мешаванд.

    ӮҲДАДОРӢ маҳз ин ҷо сохта мешавад ва дар ҲАМОН транзаксия: аз лаҳзаи
    тасдиқ пул ваъда шудааст ва буҷет бояд онро фавран бубинад.
    """
    old_status = _transition(contract, _STATUS.APPROVED)
    recalc_contract_value(contract)
    policy = services_approvals.resolve_policy(
        contract.company, ApprovalDocumentType.PROJECT_CONTRACT, contract.current_value
    )
    if policy is not None:
        _decision, chain_complete = services_approvals.advance_chain(
            contract,
            document_type=ApprovalDocumentType.PROJECT_CONTRACT,
            policy=policy,
            approver_membership=membership,
            decision="approved",
            reason=reason,
            request=request,
        )
        if not chain_complete:
            # Имзои қадам сабт шуд; шартнома то имзои охирин submitted мемонад.
            return contract
    else:
        services_approvals.ensure_decision_guards(
            contract,
            membership,
            settings_row=finance_settings(contract.company),
        )

    saved = _save_status(
        contract,
        old_status,
        _STATUS.APPROVED,
        membership=membership,
        reason=reason,
        request=request,
        extra_fields=["current_value"],
    )
    recalc_retention(saved, actor=membership.user)
    # *** ТАРТИБ МУҲИМ АСТ: АВВАЛ ОЗОДКУНӢ, БАЪД СОХТАН ***
    #
    # PO-ҳои ҳамин (лоиҳа + таъминкунанда), ки ПЕШ аз шартнома тасдиқ шудаанд,
    # аллакай ӯҳдадории худро доранд. Агар мо танҳо ӯҳдадории шартномаро
    # месохтем, ҳамон пул ДУ БОР захира мешуд (ниг.
    # ``release_orders_covered_by_contract`` — дар маълумоти зинда 588 000 ->
    # 705 600). Озодкунӣ ПЕШ меравад, то дар ҳеҷ лаҳза, ҳатто дар дохили
    # транзаксия, ҳарду ӯҳдадорӣ ҳамзамон кушода набошанд.
    services_commitment.release_orders_covered_by_contract(
        saved,
        actor=membership.user,
        membership=membership,
        request=request,
    )
    services_commitment.create_for_source(
        saved.company,
        project=saved.project,
        source_type=Commitment.SourceType.CONTRACT,
        source_id=saved.pk,
        amount=saved.current_value,
        currency=saved.currency,
        actor=membership.user,
        membership=membership,
        request=request,
    )
    # 7.9: маҳз пас аз сохтани ӯҳдадорӣ — огоҳинома набояд пеш аз рақами
    # буҷет равад.
    finance_notifications.emit_contract(
        saved, finance_events.CONTRACT_APPROVED, actor=membership.user
    )
    return saved


def activate_contract(
    contract: ProjectContract, *, membership, reason: str = "", request=None
) -> ProjectContract:
    """``approved -> active`` — кор оғоз шуд."""
    old_status = _transition(contract, _STATUS.ACTIVE)
    return _save_status(
        contract, old_status, _STATUS.ACTIVE, membership=membership, reason=reason, request=request
    )


def suspend_contract(
    contract: ProjectContract, *, membership, reason: str, request=None
) -> ProjectContract:
    """``active -> suspended`` бо сабаби ҲАТМӢ.

    Ӯҳдадорӣ ЗИНДА мемонад: боздошт маънои «пул дигар лозим нест» надорад —
    кор метавонад аз сар гирад ва озод кардани захира буҷетро дурӯғ нишон
    медод.
    """
    value = _require_reason(reason, "suspend")
    old_status = _transition(contract, _STATUS.SUSPENDED)
    return _save_status(
        contract,
        old_status,
        _STATUS.SUSPENDED,
        membership=membership,
        reason=value,
        request=request,
    )


def _close(
    contract: ProjectContract,
    new_status: str,
    *,
    membership,
    reason: str,
    request=None,
) -> ProjectContract:
    """Гузариши ниҳоӣ + озодкунии ӯҳдадории кушода дар ҳамон транзаксия."""
    old_status = _transition(contract, new_status)
    saved = _save_status(
        contract, old_status, new_status, membership=membership, reason=reason, request=request
    )
    commitment = services_commitment.for_source(
        saved.company, source_type=Commitment.SourceType.CONTRACT, source_id=saved.pk
    )
    if commitment is not None:
        services_commitment.release_remaining(
            commitment,
            reason=f"contract_{new_status}:{saved.number}",
            actor=membership.user,
            membership=membership,
            request=request,
        )
    return saved


def complete_contract(
    contract: ProjectContract, *, membership, reason: str = "", request=None
) -> ProjectContract:
    """``active -> completed``; ӯҳдадории боқимонда озод мешавад."""
    return _close(
        contract, _STATUS.COMPLETED, membership=membership, reason=reason, request=request
    )


def terminate_contract(
    contract: ProjectContract, *, membership, reason: str, request=None
) -> ProjectContract:
    """``active/suspended -> terminated`` бо сабаби ҲАТМӢ."""
    value = _require_reason(reason, "terminate")
    return _close(
        contract, _STATUS.TERMINATED, membership=membership, reason=value, request=request
    )


def cancel_contract(
    contract: ProjectContract, *, membership, reason: str, request=None
) -> ProjectContract:
    """``draft/submitted/approved -> cancelled`` бо сабаби ҲАТМӢ."""
    value = _require_reason(reason, "cancel")
    return _close(contract, _STATUS.CANCELLED, membership=membership, reason=value, request=request)


# =============================================================================
# Revision
# =============================================================================
def revise_contract(
    contract: ProjectContract,
    *,
    membership,
    reason: str,
    value_delta: Decimal | int | str,
    request=None,
) -> ContractRevision:
    """ЯГОНА роҳи тағйири маблағи шартномаи тасдиқшуда.

    Дар ЯК транзаксия: сатри revision сохта мешавад, ``current_value`` аз нав
    ҳисоб мешавад, retention нав мешавад ВА ``current_amount``-и ӯҳдадорӣ
    ҳамон лаҳза ислоҳ мешавад. Агар ин чор амал ҷудо мебуданд, лаҳзае пайдо
    мешуд, ки шартнома аллакай 120 000 аст, вале буҷет ҳанӯз 100 000-ро
    мебинад — ва ҳисоботи он лаҳза бардурӯғ мешуд.

    ``value_delta`` метавонад манфӣ бошад; натиҷа бояд мусбат монад.
    """
    value = _require_reason(reason, "revise")
    delta = to_money(value_delta)
    if delta == _ZERO:
        raise err.ContractValueInvalid(
            "Revision бе тағйири маблағ маъно надорад.", details={"field": "value_delta"}
        )
    if contract.status not in REVISABLE_STATUSES:
        raise err.BusinessRuleViolation(
            "Revision танҳо барои шартномаи тасдиқшуда/фаъол аст.",
            details={
                "contract_id": str(contract.pk),
                "status": contract.status,
                "allowed": sorted(REVISABLE_STATUSES),
            },
        )

    new_value = to_money(contract.current_value + delta)
    if new_value <= _ZERO:
        raise err.ContractValueInvalid(
            "Маблағи шартнома пас аз revision бояд мусбат бошад.",
            details={"current_value": str(contract.current_value), "value_delta": str(delta)},
        )

    sequence = (
        ContractRevision.objects.for_company_id(contract.company_id)
        .filter(contract=contract)
        .aggregate(Max("sequence"))["sequence__max"]
        or 0
    ) + 1
    snapshot: dict[str, dict[str, Any]] = {
        "before": {
            "current_value": str(contract.current_value),
            "status": contract.status,
            "row_version": contract.row_version,
        },
        "after": {"current_value": str(new_value), "status": contract.status},
    }

    revision = ContractRevision.objects.create(
        company=contract.company,
        contract=contract,
        sequence=sequence,
        reason=value,
        value_delta=delta,
        snapshot=snapshot,
        approved_by=membership.user,
        applied=True,
        created_by=membership.user,
        updated_by=membership.user,
    )
    recalc_contract_value(contract, save=False)
    contract.updated_by = membership.user
    contract.bump_version()
    contract.save(update_fields=["current_value", "updated_by", "row_version", "updated_at"])
    recalc_retention(contract, actor=membership.user)

    commitment = services_commitment.for_source(
        contract.company, source_type=Commitment.SourceType.CONTRACT, source_id=contract.pk
    )
    if commitment is not None:
        services_commitment.adjust_amount(
            commitment,
            new_amount=contract.current_value,
            reason=f"contract_revision:{revision.sequence}",
            actor=membership.user,
            membership=membership,
            request=request,
        )

    _audit(
        "revised",
        contract,
        actor=membership.user,
        membership=membership,
        old=snapshot["before"],
        new={**snapshot["after"], "sequence": sequence, "value_delta": str(delta)},
        reason=value,
        severity="warning",
        request=request,
    )
    return revision


# =============================================================================
# Марҳилаҳо
# =============================================================================
#: Марҳила танҳо ба пеш меравад — ниг. docstring-и ``ContractMilestone``.
MILESTONE_TRANSITIONS: dict[str, set[str]] = {
    ContractMilestone.Status.PENDING: {ContractMilestone.Status.ACHIEVED},
    ContractMilestone.Status.ACHIEVED: {ContractMilestone.Status.INVOICED},
    ContractMilestone.Status.INVOICED: {ContractMilestone.Status.PAID},
    ContractMilestone.Status.PAID: set(),
}


def ensure_milestone_budget(contract: ProjectContract, *, extra: Decimal, exclude_pk=None) -> None:
    """Ҷамъи марҳилаҳо аз маблағи шартнома зиёд шуда наметавонад.

    Бе ин санҷиш ҷадвали пардохт метавонист аз худи шартнома калонтар бошад ва
    ҳисоботи cash-flow пули нонавишташударо ваъда медод.
    """
    current = ContractMilestone.objects.for_company_id(contract.company_id).filter(
        contract=contract
    )
    if exclude_pk is not None:
        current = current.exclude(pk=exclude_pk)
    total = to_money((current.aggregate(total=Sum("amount"))["total"] or _ZERO) + extra)
    if total > contract.current_value:
        raise err.ContractLimitExceeded(
            "Ҷамъи марҳилаҳо аз маблағи шартнома зиёд аст.",
            details={"milestones_total": str(total), "current_value": str(contract.current_value)},
        )


def add_milestone(
    contract: ProjectContract,
    *,
    actor,
    membership=None,
    request=None,
    **data: Any,
) -> ContractMilestone:
    """Марҳилаи нав дар ҳолати ``pending``.

    Марҳила ба шартномаи БЕКОРШУДА/басташуда илова намешавад: ҷадвали пардохти
    шартномаи мурда танҳо ҳисоботи cash-flow-ро ифлос мекунад.
    """
    if contract.status in CLOSING_STATUSES:
        raise err.BusinessRuleViolation(
            "Ба шартномаи басташуда марҳила илова намешавад.",
            details={"contract_id": str(contract.pk), "status": contract.status},
        )
    amount = to_money(data["amount"])
    ensure_milestone_budget(contract, extra=amount)
    milestone = ContractMilestone.objects.create(
        company=contract.company,
        contract=contract,
        name=data["name"],
        due_date=data["due_date"],
        amount=amount,
        status=ContractMilestone.Status.PENDING,
        created_by=actor,
        updated_by=actor,
    )
    _audit(
        "created",
        milestone,
        entity_type=MILESTONE_ENTITY,
        actor=actor,
        membership=membership,
        new={"amount": str(amount), "due_date": str(data["due_date"])},
        request=request,
    )
    return milestone


def update_milestone(
    milestone: ContractMilestone,
    *,
    membership,
    reason: str = "",
    request=None,
    **data: Any,
) -> ContractMilestone:
    """Навсозии марҳила; ``status`` ҳатман аз матритсаи гузариш мегузарад."""
    to_status = data.pop("status", None)
    touched: list[str] = []
    if "amount" in data:
        amount = to_money(data["amount"])
        ensure_milestone_budget(milestone.contract, extra=amount, exclude_pk=milestone.pk)
        milestone.amount = amount
        touched.append("amount")
    for field in ("name", "due_date"):
        if field in data:
            setattr(milestone, field, data[field])
            touched.append(field)
    if touched:
        milestone.updated_by = membership.user
        milestone.bump_version()
        milestone.save(update_fields=[*touched, "updated_by", "row_version", "updated_at"])
        _audit(
            "updated",
            milestone,
            entity_type=MILESTONE_ENTITY,
            actor=membership.user,
            membership=membership,
            new={field: str(getattr(milestone, field)) for field in touched},
            severity="info",
            request=request,
        )
    if to_status is not None:
        milestone = change_milestone_status(
            milestone,
            to_status=to_status,
            membership=membership,
            reason=reason,
            request=request,
        )
    return milestone


def change_milestone_status(
    milestone: ContractMilestone, *, to_status: str, membership, reason: str = "", request=None
) -> ContractMilestone:
    """Гузариши марҳила бо матритса — танҳо ба пеш."""
    if to_status not in ContractMilestone.Status.values:
        raise err.ValidationError("Ҳолати марҳила нодуруст аст.", details={"field": "status"})
    current = milestone.status
    if current == to_status:
        return milestone
    if to_status not in MILESTONE_TRANSITIONS.get(current, set()):
        raise err.InvalidStatusTransition(
            details={
                "entity": MILESTONE_ENTITY,
                "from": current,
                "to": to_status,
                "allowed": sorted(MILESTONE_TRANSITIONS.get(current, set())),
            }
        )
    milestone.status = to_status
    milestone.updated_by = membership.user
    milestone.bump_version()
    milestone.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
    _audit(
        "status_changed",
        milestone,
        entity_type=MILESTONE_ENTITY,
        actor=membership.user,
        membership=membership,
        old={"status": current},
        new={"status": to_status},
        reason=reason,
        request=request,
    )
    return milestone


def locked_contract(contract: ProjectContract, *, expected_version: int) -> ProjectContract:
    """Шартномаро қулф мекунад ва version-ро дар ҳамон транзаксия месанҷад."""
    return lock_and_check(
        ProjectContract,
        pk=contract.pk,
        company=contract.company,
        expected_version=expected_version,
        entity_type=ENTITY_TYPE,
    )


def contract_summary(contract: ProjectContract) -> dict[str, Any]:
    """Ҷамъбасти хондашаванда барои API — ҳамаи рақамҳо аз СЕРВЕР."""
    commitment = services_commitment.for_source(
        contract.company, source_type=Commitment.SourceType.CONTRACT, source_id=contract.pk
    )
    return {
        "lines_total": str(lines_total(contract)),
        "milestones_total": str(milestones_total(contract)),
        "commitment_id": str(commitment.pk) if commitment else None,
        "commitment_open": str(commitment.open_amount) if commitment else None,
        "generated_at": timezone.now().isoformat(),
    }
