"""Қабати service-и смета/BOQ (Phase 7.3).

*** ЧАРО ``compare`` АЗ РӮИ ``cost_code``, НА АЗ РӮИ ``id``-и САТР ***

Ду версияи смета сатрҳои ҷудогона доранд: сатри версияи 2 ҳеҷ пайванди
техникӣ ба сатри версияи 1 надорад (ва набояд дошта бошад — вагарна ҳар
таҳрир занҷири FK-и абадӣ месохт). Ягона чизе, ки ду версияро мантиқан
мебандад, коди хароҷот аст: маҳз он «ҳамон кор»-ро мефаҳмонад. Бинобар ин
муқоиса аз рӯи ``cost_code`` ҷамъбаст мешавад ва се тафовутро ҷудо нишон
медиҳад: миқдор, нархи воҳид ва маблағ.

*** ЧАРО ``create_budget_draft`` ҲАМЕША ``draft`` МЕСОЗАД ***

Смета ва буҷет ду ҳуҷҷати ҲУҚУҚАН гуногунанд: якум арзёбии муҳандисӣ,
дуюм ӯҳдадории молиявии ширкат. Агар тасдиқи смета буҷети тасдиқшуда
мезоид, тасдиқи молиявӣ ба имзои муҳандис вобаста мешуд ва занҷири
``ApprovalDocumentType.BUDGET`` тамоман гузаронда мешуд. Auto-approve ин ҷо
МАНЪ аст — буҷети нав ҳамеша аз сифр тасдиқ мешавад.

*** ПУЛ ***

``amount = quantize(quantity × (1 + waste/100) × unit_rate, 0.01)``. Танҳо
сервер онро менависад; қимати мухолифи клиент 422 мегирад.
"""

from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.versioning import lock_and_check
from apps.procurement import services_approvals, services_sequences
from apps.procurement.models_foundation import ApprovalDocumentType, DocumentType
from apps.properties.import_units import sanitize_cell

from . import services_budget
from .models_budget import BudgetLine, BudgetLineSource, ProjectBudget
from .models_estimate import Estimate, EstimateItem, EstimateSection
from .services_invoice import finance_settings

#: Slug-ҳои audit.
ESTIMATE_ENTITY = "finance_estimate"
ITEM_ENTITY = "finance_estimate_item"
SECTION_ENTITY = "finance_estimate_section"

_MONEY = Decimal("0.01")
_HUNDRED = Decimal("100")
_STATUS = Estimate.Status

#: Ҳолатҳое, ки дар онҳо смета ва сатрҳояш таҳриршавандаанд.
EDITABLE_STATUSES: frozenset[str] = frozenset({_STATUS.DRAFT, _STATUS.SUBMITTED})

TRANSITIONS: dict[str, set[str]] = {
    _STATUS.DRAFT: {_STATUS.SUBMITTED, _STATUS.CANCELLED},
    _STATUS.SUBMITTED: {_STATUS.APPROVED, _STATUS.DRAFT, _STATUS.CANCELLED},
    _STATUS.APPROVED: {_STATUS.SUPERSEDED, _STATUS.CANCELLED},
    _STATUS.SUPERSEDED: set(),
    _STATUS.CANCELLED: set(),
}

#: Кадом ``BudgetLineSource`` ба кадом навъи смета мувофиқ аст. Ҳарду қимат
#: дар enum ҳастанд — истифодаи танҳо якеашон нимеашро мурда мемонд.
_SOURCE_BY_KIND: dict[str, str] = {
    Estimate.Kind.ESTIMATE: BudgetLineSource.ESTIMATE,
    Estimate.Kind.BOQ: BudgetLineSource.BOQ,
}


def _money(value: Decimal) -> Decimal:
    return Decimal(value).quantize(_MONEY, rounding=ROUND_HALF_UP)


# =============================================================================
# Ҳисоб
# =============================================================================
def item_amount(
    *, quantity: Decimal, unit_rate: Decimal, waste_percentage: Decimal | None = None
) -> Decimal:
    """``qty × (1 + waste/100) × rate``, яклухт то тини (0.01).

    Яклухткунӣ ЯК бор дар охир мешавад, на ду бор: ``quantize`` пас аз зарби
    ҳадаррав ва боз пас аз зарби нарх хатои то як тинро дар ҳар сатр меовард
    ва дар сметаи ҳазорсатра ба даҳҳо сомонӣ ҷамъ мешуд.
    """
    waste = Decimal(waste_percentage or 0)
    return _money(Decimal(quantity) * (Decimal("1") + waste / _HUNDRED) * Decimal(unit_rate))


def reject_client_totals(payload: Any) -> None:
    """``total``/``amount``-и сатҳи ҳуҷҷат аз клиент қабул НАМЕШАВАД."""
    if not isinstance(payload, dict):
        return
    offending = [key for key in ("total", "amount") if key in payload]
    if offending:
        raise err.BudgetTotalInvalid(
            "Ҷамъи смета танҳо дар сервер ҳисоб мешавад.",
            details={"fields": offending, "reason": "server_computed"},
        )


def recalc(estimate: Estimate) -> Estimate:
    """``amount``-и ҳар сатр ва ``total``-и смета — ягона манбаи рақам."""
    total = Decimal("0.00")
    for item in estimate.items.all():
        amount = item_amount(
            quantity=item.quantity,
            unit_rate=item.unit_rate,
            waste_percentage=item.waste_percentage,
        )
        if item.amount != amount:
            item.amount = amount
            item.save(update_fields=["amount", "updated_at"])
        total += amount
    total = _money(total)
    if estimate.total != total:
        estimate.total = total
        estimate.save(update_fields=["total", "updated_at"])
    return estimate


# =============================================================================
# Дарвозаҳо
# =============================================================================
def ensure_editable(estimate: Estimate) -> None:
    if estimate.status not in EDITABLE_STATUSES:
        raise err.EstimateVersionInvalid(
            "Сметаи тасдиқшуда таҳрир намешавад — версияи нав созед.",
            details={
                "estimate_id": str(estimate.pk),
                "status": estimate.status,
                "resolution": "new_version",
            },
        )


def _transition(estimate: Estimate, new_status: str) -> str:
    allowed = TRANSITIONS.get(estimate.status, set())
    if new_status not in allowed:
        raise err.InvalidStatusTransition(
            details={
                "entity": ESTIMATE_ENTITY,
                "from": estimate.status,
                "to": new_status,
                "allowed": sorted(allowed),
            }
        )
    return estimate.status


def _ensure_same_project(estimate: Estimate, **objects: Any) -> None:
    for field, obj in objects.items():
        if obj is None:
            continue
        if getattr(obj, "company_id", None) != estimate.company_id:
            raise err.FinanceWrongTenant(details={"field": field})
        project_id = getattr(obj, "project_id", None)
        if project_id is not None and project_id != estimate.project_id:
            raise err.ValidationError(
                "Объект ба лоиҳаи дигар тааллуқ дорад.",
                details={
                    "field": field,
                    "reason": "cross_project",
                    "expected_project": str(estimate.project_id),
                },
            )


def _audit(
    action: str,
    estimate: Estimate,
    *,
    actor=None,
    membership=None,
    old: dict[str, Any] | None = None,
    new: dict[str, Any] | None = None,
    reason: str = "",
    severity: str = "notice",
    request=None,
) -> None:
    audit.record(
        f"{ESTIMATE_ENTITY}.{action}",
        company=estimate.company,
        actor=actor,
        membership=membership,
        entity_type=ESTIMATE_ENTITY,
        entity_id=estimate.pk,
        entity_label=str(estimate)[:255],
        old_values=old,
        new_values=new,
        reason=reason,
        severity=severity,
        request=request,
    )


# =============================================================================
# Сохтан
# =============================================================================
def _next_version(company, project, kind: str) -> int:
    latest = (
        Estimate.all_objects.for_company(company)
        .filter(project=project, kind=kind)
        .order_by("-version")
        .values_list("version", flat=True)
        .first()
    )
    return 1 if latest is None else int(latest) + 1


def create_estimate(
    company,
    *,
    project,
    name: str,
    kind: str = Estimate.Kind.ESTIMATE,
    currency: str = "",
    notes: str = "",
    prepared_by=None,
    items: list[dict[str, Any]] | None = None,
    actor=None,
    membership=None,
    request=None,
) -> Estimate:
    """Сметаи нави ``draft`` бо рақами ``EST-YYYY-NNNNNN``."""
    if project.company_id != company.id:
        raise err.FinanceWrongTenant(details={"field": "project"})
    if kind not in Estimate.Kind.values:
        raise err.ValidationError("Навъи смета номаълум аст.", details={"field": "kind"})
    clean_name = (name or "").strip()
    if not clean_name:
        raise err.ValidationError("Номи смета ҳатмист.", details={"field": "name"})

    number = services_sequences.allocate_number(company, DocumentType.ESTIMATE)
    estimate = Estimate.objects.create(
        company=company,
        project=project,
        number=number,
        name=clean_name,
        kind=kind,
        currency=(currency or project.currency or "TJS"),
        version=_next_version(company, project, kind),
        notes=notes or "",
        prepared_by=prepared_by or actor,
        created_by=actor,
        updated_by=actor,
    )
    for payload in items or []:
        add_item(estimate, actor=actor, **payload)
    recalc(estimate)
    _audit(
        "created",
        estimate,
        actor=actor,
        membership=membership,
        new={"number": number, "kind": kind, "items": len(items or [])},
        request=request,
    )
    return estimate


def add_item(estimate: Estimate, *, actor=None, **data: Any) -> EstimateItem:
    """Сатри нави смета — ``amount`` ҳатман server-ҳисоб."""
    ensure_editable(estimate)
    _ensure_same_project(estimate, building=data.get("building"), wbs_node=data.get("wbs_node"))
    cost_code = data.get("cost_code")
    if cost_code is None:
        raise err.ValidationError("Коди хароҷот ҳатмист.", details={"field": "cost_code"})
    if getattr(cost_code, "company_id", None) != estimate.company_id:
        raise err.CostCodeNotFound()
    section = data.get("section")
    if section is not None and section.estimate_id != estimate.pk:
        raise err.ValidationError(
            "Бахш ба сметаи дигар тааллуқ дорад.", details={"field": "section"}
        )

    quantity = Decimal(str(data["quantity"]))
    if quantity <= 0:
        raise err.ValidationError("Миқдор бояд аз сифр зиёд бошад.", details={"field": "quantity"})
    unit_rate = Decimal(str(data["unit_rate"]))
    waste = Decimal(str(data.get("waste_percentage") or "0"))
    amount = item_amount(quantity=quantity, unit_rate=unit_rate, waste_percentage=waste)
    client_amount = data.get("amount")
    if client_amount is not None and _money(Decimal(str(client_amount))) != amount:
        raise err.BudgetTotalInvalid(
            "Маблағи сатри смета аз ҷониби сервер ҳисоб мешавад.",
            details={
                "field": "amount",
                "client": str(_money(Decimal(str(client_amount)))),
                "server": str(amount),
            },
        )

    return EstimateItem.objects.create(
        company=estimate.company,
        estimate=estimate,
        section=section,
        cost_code=cost_code,
        description=sanitize_cell((data.get("description") or "").strip()),
        quantity=quantity,
        uom=sanitize_cell((data.get("uom") or "").strip()),
        unit_rate=unit_rate,
        waste_percentage=waste,
        amount=amount,
        building=data.get("building"),
        wbs_node=data.get("wbs_node"),
        sort_order=int(data.get("sort_order") or 0),
        created_by=actor,
        updated_by=actor,
    )


#: Майдонҳои сатр, ки навсозӣ иваз карда метавонад. ``estimate`` НЕСТ —
#: кӯчонидани сатр ба сметаи дигар ду ҳуҷҷатро якбора тағйир медод.
ITEM_UPDATABLE_FIELDS: tuple[str, ...] = (
    "section",
    "cost_code",
    "description",
    "quantity",
    "uom",
    "unit_rate",
    "waste_percentage",
    "building",
    "wbs_node",
    "sort_order",
)


def update_item(
    item: EstimateItem, estimate: Estimate, *, actor=None, **fields: Any
) -> EstimateItem:
    """Сатри сметаро навсозӣ мекунад; ``amount`` ҳамеша аз нав ҳисоб мешавад.

    ``estimate`` бояд аллакай зери қулф бошад (``locked_estimate`` дар view).
    ``amount``-и клиент танҳо ҳамчун САНҶИШ қабул мешавад — фарқ 422 медиҳад.
    """
    ensure_editable(estimate)
    claimed_amount = fields.pop("amount", None)
    unknown = set(fields) - set(ITEM_UPDATABLE_FIELDS)
    if unknown:
        raise err.ValidationError("Майдони номаълум.", details={"fields": sorted(unknown)})
    _ensure_same_project(estimate, building=fields.get("building"), wbs_node=fields.get("wbs_node"))
    if (
        "cost_code" in fields
        and getattr(fields["cost_code"], "company_id", None) != estimate.company_id
    ):
        raise err.CostCodeNotFound()
    section = fields.get("section")
    if section is not None and section.estimate_id != estimate.pk:
        raise err.ValidationError(
            "Бахш ба сметаи дигар тааллуқ дорад.", details={"field": "section"}
        )

    changed: list[str] = []
    for name in ITEM_UPDATABLE_FIELDS:
        if name not in fields:
            continue
        value = fields[name]
        if name in {"description", "uom"}:
            value = sanitize_cell(str(value or "").strip())
        setattr(item, name, value)
        changed.append(name)

    if item.quantity is None or item.quantity <= 0:
        raise err.ValidationError("Миқдор бояд аз сифр зиёд бошад.", details={"field": "quantity"})
    amount = item_amount(
        quantity=item.quantity,
        unit_rate=item.unit_rate,
        waste_percentage=item.waste_percentage,
    )
    if claimed_amount is not None and _money(Decimal(str(claimed_amount))) != amount:
        raise err.BudgetTotalInvalid(
            "Маблағи сатри смета аз ҷониби сервер ҳисоб мешавад.",
            details={
                "field": "amount",
                "client": str(_money(Decimal(str(claimed_amount)))),
                "server": str(amount),
            },
        )
    item.amount = amount
    changed.append("amount")
    item.updated_by = actor
    item.bump_version()
    item.save(update_fields=[*changed, "updated_by", "row_version", "updated_at"])
    return item


HEADER_UPDATABLE_FIELDS: tuple[str, ...] = ("name", "currency", "notes", "reviewed_by")


def resolve_member_user(company, user_id):
    """UUID-и корбарро ба корбари узви ҲАМИН ширкат табдил медиҳад.

    【ЧАРО】 ``reviewed_by`` FK ба ``User`` аст ва FK-и оддӣ ҳар корбари
    системаро мегузаронд — аз ҷумла корбари ширкати дигар. Ин ҷо ҷустуҷӯ аз
    рӯи узвияти ФАЪОЛ меравад; ҳар чизи дигар ҳамон 400-ро мегирад, ки
    корбари набуда (мавҷудияти tenant-и бегона фош намешавад).
    """
    if user_id is None:
        return None
    # Import-и деринавақт: `apps.memberships` -> `apps.finance` вобастагӣ
    # надорад, вале import-и сатҳи модул занҷири боркуниро дароз мекунад.
    from apps.memberships.models import Membership

    membership = (
        Membership.objects.filter(company=company, user_id=user_id, status=Membership.Status.ACTIVE)
        .select_related("user")
        .first()
    )
    if membership is None:
        raise err.ValidationError(
            "Корбар узви фаъоли ин ширкат нест.", details={"field": "reviewed_by"}
        )
    return membership.user


def update_header(estimate: Estimate, *, membership, request=None, **fields: Any) -> Estimate:
    """Майдонҳои тавсифии сарлавҳа — танҳо дар ҳолати таҳриршаванда."""
    ensure_editable(estimate)
    unknown = set(fields) - set(HEADER_UPDATABLE_FIELDS)
    if unknown:
        raise err.ValidationError("Майдони номаълум.", details={"fields": sorted(unknown)})

    changed: list[str] = []
    before = {name: str(getattr(estimate, name, "")) for name in fields}
    if "name" in fields:
        clean = (fields["name"] or "").strip()
        if not clean:
            raise err.ValidationError("Номи смета ҳатмист.", details={"field": "name"})
        estimate.name = clean
        changed.append("name")
    if "currency" in fields:
        estimate.currency = fields["currency"]
        changed.append("currency")
    if "notes" in fields:
        estimate.notes = fields["notes"] or ""
        changed.append("notes")
    if "reviewed_by" in fields:
        estimate.reviewed_by = resolve_member_user(estimate.company, fields["reviewed_by"])
        changed.append("reviewed_by")

    estimate.updated_by = membership.user
    estimate.bump_version()
    estimate.save(update_fields=[*changed, "updated_by", "row_version", "updated_at"])
    _audit(
        "updated",
        estimate,
        actor=membership.user,
        membership=membership,
        old=before,
        new={key: str(getattr(estimate, key, "")) for key in fields},
        severity="info",
        request=request,
    )
    return estimate


# =============================================================================
# Lifecycle
# =============================================================================
def _save_status(
    estimate: Estimate,
    old_status: str,
    new_status: str,
    *,
    membership,
    reason: str = "",
    action: str | None = None,
    request=None,
    extra_fields: list[str] | None = None,
) -> Estimate:
    estimate.status = new_status
    estimate.updated_by = membership.user
    estimate.bump_version()
    estimate.save(
        update_fields=[
            "status",
            "updated_by",
            "row_version",
            "updated_at",
            *(extra_fields or []),
        ]
    )
    _audit(
        action or new_status,
        estimate,
        actor=membership.user,
        membership=membership,
        old={"status": old_status},
        new={"status": new_status},
        reason=reason,
        request=request,
    )
    return estimate


def submit(estimate: Estimate, *, membership, request=None) -> Estimate:
    """draft -> submitted; ҷамъ ПЕШ аз интихоби сиёсат аз нав ҳисоб мешавад."""
    if not estimate.items.exists():
        raise err.ValidationError(
            "Сметаи бе сатр пешниҳод намешавад.",
            details={"estimate_id": str(estimate.pk), "reason": "no_items"},
        )
    recalc(estimate)
    old_status = _transition(estimate, _STATUS.SUBMITTED)
    services_approvals.reset_chain(
        estimate, document_type=ApprovalDocumentType.ESTIMATE, actor=membership.user
    )
    return _save_status(
        estimate, old_status, _STATUS.SUBMITTED, membership=membership, request=request
    )


def _supersede_previous(estimate: Estimate, *, actor) -> Estimate | None:
    previous = (
        Estimate.objects.for_company_id(estimate.company_id)
        .order_by()
        .select_for_update()
        .filter(project_id=estimate.project_id, kind=estimate.kind, status=_STATUS.APPROVED)
        .exclude(pk=estimate.pk)
        .first()
    )
    if previous is None:
        return None
    previous.status = _STATUS.SUPERSEDED
    previous.superseded_by = estimate
    previous.updated_by = actor
    previous.bump_version()
    previous.save(
        update_fields=["status", "superseded_by", "updated_by", "row_version", "updated_at"]
    )
    return previous


def approve(estimate: Estimate, *, membership, reason: str = "", request=None) -> Estimate:
    """submitted -> approved; версияи қаблии ҳамон навъ ``superseded`` мешавад."""
    recalc(estimate)
    old_status = _transition(estimate, _STATUS.APPROVED)

    policy = services_approvals.resolve_policy(
        estimate.company, ApprovalDocumentType.ESTIMATE, estimate.total
    )
    if policy is not None:
        _decision, chain_complete = services_approvals.advance_chain(
            estimate,
            document_type=ApprovalDocumentType.ESTIMATE,
            policy=policy,
            approver_membership=membership,
            decision="approved",
            reason=reason,
            request=request,
        )
        if not chain_complete:
            return estimate
    else:
        services_approvals.ensure_decision_guards(
            estimate,
            membership,
            settings_row=finance_settings(estimate.company),
        )

    estimate.approved_at = timezone.now()
    estimate.approved_by = membership.user
    # Supersede + тасдиқ ЯК воҳиданд (ҳамон сабаби ``services_budget.approve``):
    # версияи кӯҳна набояд «superseded» монад, агар нав тасдиқ нашуда бошад.
    try:
        with transaction.atomic():
            _supersede_previous(estimate, actor=membership.user)
            return _save_status(
                estimate,
                old_status,
                _STATUS.APPROVED,
                membership=membership,
                reason=reason,
                request=request,
                extra_fields=["approved_at", "approved_by"],
            )
    except IntegrityError as exc:
        raise err.EstimateVersionInvalid(
            "Барои ин лоиҳа ва навъ аллакай сметаи тасдиқшуда ҳаст.",
            details={
                "reason": "another_approved_estimate",
                "project_id": str(estimate.project_id),
                "kind": estimate.kind,
            },
        ) from exc


def reject(estimate: Estimate, *, membership, reason: str, request=None) -> Estimate:
    """submitted -> draft бо қарори ``rejected`` (ҳамон мантиқи буҷет)."""
    if not (reason or "").strip():
        raise err.ValidationError(
            "Барои рад кардани смета сабаб ҳатмист.", details={"field": "reason"}
        )
    old_status = _transition(estimate, _STATUS.DRAFT)
    policy = services_approvals.resolve_policy(
        estimate.company, ApprovalDocumentType.ESTIMATE, estimate.total
    )
    if policy is not None:
        services_approvals.advance_chain(
            estimate,
            document_type=ApprovalDocumentType.ESTIMATE,
            policy=policy,
            approver_membership=membership,
            decision="rejected",
            reason=reason,
            request=request,
        )
    else:
        services_approvals.decide(
            estimate,
            document_type=ApprovalDocumentType.ESTIMATE,
            approver_membership=membership,
            decision="rejected",
            reason=reason,
            request=request,
        )
    return _save_status(
        estimate,
        old_status,
        _STATUS.DRAFT,
        membership=membership,
        reason=reason,
        action="rejected",
        request=request,
    )


def cancel(estimate: Estimate, *, membership, reason: str, request=None) -> Estimate:
    if not (reason or "").strip():
        raise err.ValidationError(
            "Барои бекор кардани смета сабаб ҳатмист.", details={"field": "reason"}
        )
    old_status = _transition(estimate, _STATUS.CANCELLED)
    return _save_status(
        estimate,
        old_status,
        _STATUS.CANCELLED,
        membership=membership,
        reason=reason,
        request=request,
    )


# =============================================================================
# Муқоисаи ду версия
# =============================================================================
def _aggregate_by_cost_code(estimate: Estimate) -> dict[str, dict[str, Decimal | str]]:
    rows: dict[str, dict[str, Decimal | str]] = {}
    for item in estimate.items.select_related("cost_code"):
        key = str(item.cost_code_id)
        row = rows.setdefault(
            key,
            {
                "cost_code": item.cost_code.code,
                "name": item.cost_code.name,
                "quantity": Decimal("0.000"),
                "amount": Decimal("0.00"),
            },
        )
        row["quantity"] = Decimal(str(row["quantity"])) + item.quantity
        row["amount"] = Decimal(str(row["amount"])) + item.amount
    for row in rows.values():
        quantity = Decimal(str(row["quantity"]))
        amount = Decimal(str(row["amount"]))
        # Нархи миёнаи вазншуда: ду сатри ҳамон код бо нархҳои гуногун як
        # рақами муқоисашаванда медиҳанд. Ҳангоми миқдори сифрӣ (имконнопазир
        # бо `ck_..._quantity_positive`, вале ҳимояи охирин) нол мемонад.
        row["unit_rate"] = (
            (amount / quantity).quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)
            if quantity
            else Decimal("0.0000")
        )
    return rows


def _row_status(left: Any, right: Any, *, changed: bool) -> str:
    """Ҳолати сатри муқоиса — ҷудо, то шарти сеқабата хонда шавад."""
    if left is None:
        return "added"
    if right is None:
        return "removed"
    return "changed" if changed else "same"


def compare(first: Estimate, second: Estimate) -> dict[str, Any]:
    """Тафовути ду смета аз рӯи ``cost_code``: миқдор, нарх ва маблағ.

    Ҳарду бояд ба ҲАМОН ширкат ва ҲАМОН лоиҳа тааллуқ дошта бошанд — муқоисаи
    сметаи ду лоиҳа рақами бемаъно медод.
    """
    if first.company_id != second.company_id:
        raise err.FinanceWrongTenant(details={"field": "estimate"})
    if first.project_id != second.project_id:
        raise err.ValidationError(
            "Муқоиса танҳо дар доираи як лоиҳа имконпазир аст.",
            details={"reason": "cross_project", "first": str(first.pk), "second": str(second.pk)},
        )

    left = _aggregate_by_cost_code(first)
    right = _aggregate_by_cost_code(second)
    merged = {**right, **left}
    rows: list[dict[str, Any]] = []
    for key in sorted(merged, key=lambda k: str(merged[k]["cost_code"])):
        a = left.get(key)
        b = right.get(key)
        reference = merged[key]
        qty_a = Decimal(str(a["quantity"])) if a else Decimal("0.000")
        qty_b = Decimal(str(b["quantity"])) if b else Decimal("0.000")
        rate_a = Decimal(str(a["unit_rate"])) if a else Decimal("0.0000")
        rate_b = Decimal(str(b["unit_rate"])) if b else Decimal("0.0000")
        amount_a = Decimal(str(a["amount"])) if a else Decimal("0.00")
        amount_b = Decimal(str(b["amount"])) if b else Decimal("0.00")
        rows.append(
            {
                "cost_code_id": key,
                "cost_code": reference["cost_code"],
                "name": reference["name"],
                "status": _row_status(
                    a,
                    b,
                    changed=(qty_a, rate_a, amount_a) != (qty_b, rate_b, amount_b),
                ),
                "quantity": {
                    "first": str(qty_a),
                    "second": str(qty_b),
                    "delta": str(qty_b - qty_a),
                },
                "unit_rate": {
                    "first": str(rate_a),
                    "second": str(rate_b),
                    "delta": str(rate_b - rate_a),
                },
                "amount": {
                    "first": str(amount_a),
                    "second": str(amount_b),
                    "delta": str(_money(amount_b - amount_a)),
                },
            }
        )
    return {
        "first": {
            "id": str(first.pk),
            "number": first.number,
            "version": first.version,
            "kind": first.kind,
            "total": str(first.total),
        },
        "second": {
            "id": str(second.pk),
            "number": second.number,
            "version": second.version,
            "kind": second.kind,
            "total": str(second.total),
        },
        "total_delta": str(_money(second.total - first.total)),
        "rows": rows,
    }


# =============================================================================
# Смета -> буҷети draft
# =============================================================================
def _effective_quantity(item: EstimateItem) -> Decimal:
    """Миқдори ХАРИДОРӢ: миқдори лоиҳавӣ + ҳадаррав, то се рақами даҳӣ.

    Ҳангоми ``waste_percentage = 0`` ин маҳз ҳамон миқдор аст, бинобар ин
    ``amount``-и буҷет бо ``amount``-и смета то тин баробар мемонад. Бо
    ҳадаррав фарқи яклухткунӣ то як ҳазорумин воҳид имконпазир аст — ин
    қасдан аст: миқдори харид рақами амалист, на касри беохир.
    """
    waste = Decimal(item.waste_percentage or 0)
    return (Decimal(item.quantity) * (Decimal("1") + waste / _HUNDRED)).quantize(
        Decimal("0.001"), rounding=ROUND_HALF_UP
    )


def create_budget_draft(
    estimate: Estimate,
    *,
    membership,
    name: str = "",
    request=None,
) -> ProjectBudget:
    """Аз смета буҷети ``draft`` месозад — auto-approve МАНЪ (ниг. docstring-и модул).

    Сатрҳо аз рӯи ``cost_code``+``building``+``wbs_node`` як ба як кӯчонида
    мешаванд ва ``source`` ба навъи смета мувофиқ мешавад, то дар буҷет
    ҳамеша аён бошад, ки рақам аз куҷо омад.
    """
    if estimate.status == _STATUS.CANCELLED:
        raise err.EstimateVersionInvalid(
            "Аз сметаи бекоршуда буҷет сохта намешавад.",
            details={"estimate_id": str(estimate.pk), "status": estimate.status},
        )
    if not estimate.items.exists():
        raise err.ValidationError(
            "Сметаи бе сатр ба буҷет табдил намешавад.",
            details={"estimate_id": str(estimate.pk), "reason": "no_items"},
        )
    recalc(estimate)

    actor = membership.user
    budget = services_budget.create_budget(
        estimate.company,
        project=estimate.project,
        name=(name or "").strip() or f"{estimate.name} (аз смета {estimate.number})",
        currency=estimate.currency,
        actor=actor,
        membership=membership,
        source_estimate=estimate,
        request=request,
    )
    source = _SOURCE_BY_KIND.get(estimate.kind, BudgetLineSource.ESTIMATE)
    BudgetLine.objects.bulk_create(
        [
            BudgetLine(
                company=budget.company,
                budget=budget,
                cost_code_id=item.cost_code_id,
                building_id=item.building_id,
                wbs_node_id=item.wbs_node_id,
                description=item.description,
                # 【ЧАРО ҲАДАРРАВ БА МИҚДОР МЕРАВАД, НА БА НАРХ】 буҷет сутуни
                # `waste_percentage` надорад ва `amount`-и он ҳатман
                # `quantity × unit_rate` аст. Агар ҳадаррав ба НАРХ дохил
                # мешуд, буҷет нархи воҳиди сохта нишон медод, ки бо ягон
                # шартнома ё ҳисобнома муқоиса намешуд. Ҳадаррав дар миқдор
                # маънои воқеии сохтмонро дорад: «ин қадар мавод ХАРИДА
                # мешавад». Нархи воҳид даст нахӯрда мемонад.
                quantity=_effective_quantity(item),
                unit=item.uom,
                unit_rate=item.unit_rate,
                amount=_money(_effective_quantity(item) * item.unit_rate),
                source=source,
                sort_order=item.sort_order,
                created_by=actor,
                updated_by=actor,
            )
            for item in estimate.items.all()
        ]
    )
    services_budget.recalc_totals(budget)
    _audit(
        "budget_draft_created",
        estimate,
        actor=actor,
        membership=membership,
        new={
            "budget_id": str(budget.pk),
            "budget_number": budget.number,
            "status": budget.status,
            "lines": budget.lines.count(),
        },
        request=request,
    )
    return budget


# =============================================================================
# Қулф
# =============================================================================
def locked_estimate(company, estimate_id) -> Estimate:
    estimate = (
        Estimate.objects.for_company(company)
        .order_by()
        .select_for_update()
        .filter(pk=estimate_id)
        .first()
    )
    if estimate is None:
        raise err.EstimateNotFound()
    return estimate


def lock_estimate(estimate: Estimate, *, expected_version: int) -> Estimate:
    return lock_and_check(
        Estimate,
        pk=estimate.pk,
        company=estimate.company,
        expected_version=expected_version,
        entity_type=ESTIMATE_ENTITY,
    )


def section_estimate(section: EstimateSection) -> Estimate:
    """Сметаи бахш — барои қулфи волидайн дар viewset-и бахшҳо."""
    return section.estimate
