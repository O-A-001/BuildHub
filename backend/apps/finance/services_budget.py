"""Қабати service-и буҷети лоиҳа (Phase 7.2).

*** ЧОР ҚОИДАИ ИН МОДУЛ ***

1. **Ҷамъ ТАНҲО сервер.** ``recalc_totals`` ягона ҷоест, ки ``BudgetLine.amount``,
   ``ProjectBudget.total_budget`` ва ``contingency`` навишта мешаванд. Қимати
   аз клиент омада, ки бо ҳисоби сервер намехонад, 422
   ``budget_total_invalid`` мегирад — на «хомӯшона нодида гирифта мешавад»:
   тафовути беэълон маънои онро дошт, ки корбар як рақамро мебинад ва база
   рақами дигарро нигоҳ медорад.
2. **Тасдиқшуда тағйирнопазир.** ``ensure_editable`` дарвозаи ягонаи ҳамаи
   mutation-ҳои сатр ва сарлавҳа аст (-> ``BudgetAlreadyApproved``, 422).
   Ислоҳ танҳо ``create_revision``.
3. **Тасдиқ атомӣ.** ``approve`` дар ЯК транзаксия: версияи қаблиро
   ``superseded`` мекунад, snapshot месозад ва танҳо баъд версияи ҷориро
   ``approved``. Тартиб муҳим аст: ``uq_finance_budget_one_approved_per_project``
   дар ҳар изҳорот санҷида мешавад, бинобар ин «аввал озод кардани ҷой».
4. **Муҳаррики тасдиқ такрор намешавад.** Сиёсат, занҷири қадамҳо ва манъи
   худ-тасдиқ аз ``procurement.services_approvals`` меоянд.

*** ИМПОРТ: ЧАРО ``preview`` ВА ``commit`` ЯК ФУНКСИЯАНД ***

Агар preview ва commit ду роҳи ҷудогонаи таҳлил медоштанд, корбар метавонист
дар preview 100 сатри дуруст бинад ва дар commit 98-тоаш гузарад. Ин ҷо
таҳлил ЯК аст ва ``commit`` танҳо навиштро илова мекунад.

*** ИМПОРТ: FORMULA INJECTION ***

Ҳар қимати МАТНӢ, ки бо ``=``, ``+``, ``-`` ё ``@`` сар мешавад, бо апостроф
безарар карда мешавад (``sanitize_cell``) — вагарна содироти баъдии ҳамин
сатрҳо ба CSV дар мошини корбар формулаи иҷрошаванда мегашт.
"""

from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from typing import Any

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.versioning import lock_and_check
from apps.procurement import services_approvals, services_sequences
from apps.procurement.models_foundation import ApprovalDocumentType, DocumentType
from apps.properties.import_units import sanitize_cell

from . import events as finance_events
from . import notifications as finance_notifications
from .models_budget import BudgetLine, BudgetLineSource, BudgetSnapshot, ProjectBudget
from .services_invoice import finance_settings
from .models_foundation import CostCategory, CostCode

#: Slug-ҳои audit.
BUDGET_ENTITY = "finance_project_budget"
LINE_ENTITY = "finance_budget_line"
SNAPSHOT_ENTITY = "finance_budget_snapshot"

_MONEY = Decimal("0.01")
_STATUS = ProjectBudget.Status

#: Ҳадди сатрҳои як импорт. Файли бузургтар бояд ба порчаҳо тақсим шавад —
#: як дархости 100 000-сатрӣ ҳам хотираи web-worker-ро мехӯрд, ҳам
#: транзаксияро барои даҳҳо сония қулф мекард.
MAX_IMPORT_ROWS = 1000

#: Ҳолатҳое, ки дар онҳо сарлавҳа ва сатрҳо таҳриршавандаанд.
EDITABLE_STATUSES: frozenset[str] = frozenset({_STATUS.DRAFT, _STATUS.SUBMITTED})

#: Матритсаи гузариш — ЯК ҷои ҳақиқат (дарси Phase 6).
TRANSITIONS: dict[str, set[str]] = {
    _STATUS.DRAFT: {_STATUS.SUBMITTED, _STATUS.CANCELLED},
    _STATUS.SUBMITTED: {_STATUS.APPROVED, _STATUS.DRAFT, _STATUS.CANCELLED},
    _STATUS.APPROVED: {_STATUS.SUPERSEDED, _STATUS.CANCELLED},
    _STATUS.SUPERSEDED: set(),
    _STATUS.CANCELLED: set(),
}


def _money(value: Decimal) -> Decimal:
    return Decimal(value).quantize(_MONEY, rounding=ROUND_HALF_UP)


# =============================================================================
# Ҳисоби сатр ва ҷамъ — ягона манбаи рақам
# =============================================================================
def line_amount(
    *, quantity: Decimal | None, unit_rate: Decimal | None, amount: Decimal | None
) -> Decimal:
    """``amount``-и сатрро ҳал мекунад ва қимати мухолифи клиентро рад мекунад.

    - ``quantity`` ва ``unit_rate`` ҳарду ҳастанд -> СЕРВЕР ҳисоб мекунад;
      ``amount``-и клиент танҳо ҳамчун САНҶИШ қабул мешавад ва ҳангоми
      нохонӣ 422 медиҳад.
    - вагарна сатр «яклухт» аст ва ``amount`` ҳатмист.
    """
    if quantity is not None and unit_rate is not None:
        computed = _money(Decimal(quantity) * Decimal(unit_rate))
        if amount is not None and _money(Decimal(amount)) != computed:
            raise err.BudgetTotalInvalid(
                "Маблағи сатр аз ҷониби сервер ҳисоб мешавад.",
                details={
                    "field": "amount",
                    "client": str(_money(Decimal(amount))),
                    "server": str(computed),
                },
            )
        return computed
    if amount is None:
        raise err.ValidationError(
            "Барои сатри яклухт ``amount`` ҳатмист (ё ҳам quantity ҳам unit_rate диҳед).",
            details={"field": "amount", "reason": "lump_sum_requires_amount"},
        )
    return _money(Decimal(amount))


def reject_client_totals(payload: Any) -> None:
    """Ҷамъи сатҳи ҳуҷҷатро аз клиент ҚАБУЛ НАМЕКУНАД.

    ``total_budget``/``contingency``-и сарлавҳа ҳеҷ гоҳ воридот нестанд: онҳо
    аз сатрҳо ҳисоб мешаванд. Serializer онҳоро ``read_only`` мекард ва
    хомӯшона мепартофт — вале он гоҳ клиенте, ки рақами худро мефиристад,
    боварӣ мекард, ки он қабул шуд.
    """
    if not isinstance(payload, dict):
        return
    # Phase 7.8: ``approved_changes_total``/``current_total`` низ ҳамон қоида
    # доранд — онҳоро ТАНҲО ``services_change_order.apply`` менависад.
    offending = [
        key
        for key in (
            "total_budget",
            "contingency",
            "grand_total",
            "approved_changes_total",
            "original_total",
            "current_total",
        )
        if key in payload
    ]
    if offending:
        raise err.BudgetTotalInvalid(
            "Ҷамъи буҷет танҳо дар сервер ҳисоб мешавад.",
            details={"fields": offending, "reason": "server_computed"},
        )


def stored_line_amount(line: BudgetLine) -> Decimal:
    """``amount``-и ҳақиқии сатри аллакай захирашуда.

    【ЧАРО НЕ ``line_amount``】 он функсия дарвозаи НАВИШТ аст ва қимати
    мухолифи клиентро бо 422 мепартояд. Дар ``recalc`` сатр аллакай дар база
    аст: ин ҷо кор БАРҚАРОРСОЗИИ ҳақиқат аст, на рад кардани дархост —
    вагарна як сатри кӯҳнаи ноҳамоҳанг тамоми ҳисоби буҷетро ба хато мебурд
    ва ҳатто ``create_revision`` кор намекард.
    """
    if line.quantity is not None and line.unit_rate is not None:
        return _money(Decimal(line.quantity) * Decimal(line.unit_rate))
    return _money(Decimal(line.amount or 0))


def recalc_totals(budget: ProjectBudget) -> ProjectBudget:
    """``amount``-и ҳар сатр ва ҷамъҳои сарлавҳаро аз нав ҳисоб мекунад."""
    total = Decimal("0.00")
    reserve = Decimal("0.00")
    for line in budget.lines.all():
        amount = stored_line_amount(line)
        if line.amount != amount:
            line.amount = amount
            line.save(update_fields=["amount", "updated_at"])
        total += amount
        reserve += line.contingency or Decimal("0.00")

    total = _money(total)
    reserve = _money(reserve)
    if budget.total_budget != total or budget.contingency != reserve:
        budget.total_budget = total
        budget.contingency = reserve
        budget.save(update_fields=["total_budget", "contingency", "updated_at"])
    return budget


# =============================================================================
# Дарвозаҳо
# =============================================================================
def ensure_editable(budget: ProjectBudget) -> None:
    """Оё буҷет ҳоло таҳриршаванда аст? Вагарна 422 бо роҳи ҳалли ошкоро."""
    if budget.status not in EDITABLE_STATUSES:
        raise err.BudgetAlreadyApproved(
            details={
                "budget_id": str(budget.pk),
                "status": budget.status,
                "resolution": "create_revision",
            }
        )


def _transition(budget: ProjectBudget, new_status: str) -> str:
    allowed = TRANSITIONS.get(budget.status, set())
    if new_status not in allowed:
        raise err.InvalidStatusTransition(
            details={
                "entity": BUDGET_ENTITY,
                "from": budget.status,
                "to": new_status,
                "allowed": sorted(allowed),
            }
        )
    return budget.status


def _ensure_same_project(budget: ProjectBudget, **objects: Any) -> None:
    """FK-и cross-project/cross-tenant рад мешавад (404 ҳамчун «нест»).

    Сатри буҷети лоиҳаи А, ки ба бинои лоиҳаи Б ишора мекунад, ҳисоботи ҳар
    ду лоиҳаро вайрон мекард ва база инро намебинад: FK танҳо мавҷудияти
    сатрро месанҷад, на тааллуқи онро.
    """
    for field, obj in objects.items():
        if obj is None:
            continue
        if getattr(obj, "company_id", None) != budget.company_id:
            raise err.FinanceWrongTenant(details={"field": field})
        project_id = getattr(obj, "project_id", None)
        if project_id is not None and project_id != budget.project_id:
            raise err.ValidationError(
                "Объект ба лоиҳаи дигар тааллуқ дорад.",
                details={
                    "field": field,
                    "reason": "cross_project",
                    "expected_project": str(budget.project_id),
                },
            )


def _audit(
    action: str,
    budget: ProjectBudget,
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
        f"{BUDGET_ENTITY}.{action}",
        company=budget.company,
        actor=actor,
        membership=membership,
        entity_type=BUDGET_ENTITY,
        entity_id=budget.pk,
        entity_label=str(budget)[:255],
        old_values=old,
        new_values=new,
        reason=reason,
        severity=severity,
        request=request,
    )


# =============================================================================
# Сохтан
# =============================================================================
def _next_version(company, project) -> int:
    """Версияи навбатӣ дар доираи лоиҳа — сатрҳои ҳазфшуда ҲАМ ҳисоб мешаванд.

    ``all_objects``: версияи 2-и soft-delete-шуда бояд ҷои худро нигоҳ дорад,
    вагарна версияи нав ҳамон рақамро мегирифт ва таърих ду «версияи 2» медошт.
    """
    latest = (
        ProjectBudget.all_objects.for_company(company)
        .filter(project=project)
        .order_by("-version")
        .values_list("version", flat=True)
        .first()
    )
    return 1 if latest is None else int(latest) + 1


def create_budget(
    company,
    *,
    project,
    name: str,
    actor=None,
    membership=None,
    lines: list[dict[str, Any]] | None = None,
    currency: str = "",
    notes: str = "",
    source_estimate=None,
    request=None,
) -> ProjectBudget:
    """Буҷети нави ``draft`` бо рақами ``BUD-YYYY-NNNNNN``."""
    if project.company_id != company.id:
        raise err.FinanceWrongTenant(details={"field": "project"})
    clean_name = (name or "").strip()
    if not clean_name:
        raise err.ValidationError("Номи буҷет ҳатмист.", details={"field": "name"})

    number = services_sequences.allocate_number(company, DocumentType.BUDGET)
    budget = ProjectBudget.objects.create(
        company=company,
        project=project,
        number=number,
        name=clean_name,
        currency=(currency or project.currency or "TJS"),
        version=_next_version(company, project),
        notes=notes or "",
        source_estimate=source_estimate,
        created_by=actor,
        updated_by=actor,
    )
    for payload in lines or []:
        add_line(budget, actor=actor, **payload)
    recalc_totals(budget)
    _audit(
        "created",
        budget,
        actor=actor,
        membership=membership,
        new={"number": number, "version": budget.version, "lines": len(lines or [])},
        request=request,
    )
    return budget


def add_line(budget: ProjectBudget, *, actor=None, **data: Any) -> BudgetLine:
    """Сатри нав месозад — ``amount`` ҳатман аз ``line_amount`` мегузарад."""
    ensure_editable(budget)
    _ensure_same_project(
        budget,
        building=data.get("building"),
        wbs_node=data.get("wbs_node"),
    )
    cost_code = data.get("cost_code")
    if cost_code is None:
        raise err.ValidationError("Коди хароҷот ҳатмист.", details={"field": "cost_code"})
    if getattr(cost_code, "company_id", None) != budget.company_id:
        raise err.CostCodeNotFound()
    category = data.get("category")
    if category is not None and getattr(category, "company_id", None) != budget.company_id:
        raise err.FinanceWrongTenant(details={"field": "category"})

    quantity = data.get("quantity")
    unit_rate = data.get("unit_rate")
    amount = line_amount(quantity=quantity, unit_rate=unit_rate, amount=data.get("amount"))
    return BudgetLine.objects.create(
        company=budget.company,
        budget=budget,
        cost_code=cost_code,
        category=category,
        building=data.get("building"),
        wbs_node=data.get("wbs_node"),
        description=sanitize_cell((data.get("description") or "").strip()),
        quantity=quantity,
        unit=sanitize_cell((data.get("unit") or "").strip()),
        unit_rate=unit_rate,
        amount=amount,
        contingency=_money(Decimal(data.get("contingency") or "0")),
        notes=sanitize_cell(data.get("notes") or ""),
        source=data.get("source") or BudgetLineSource.MANUAL,
        sort_order=int(data.get("sort_order") or 0),
        created_by=actor,
        updated_by=actor,
    )


#: Майдонҳои сатр, ки навсозӣ иваз карда метавонад. ``budget`` НЕСТ: кӯчонидани
#: сатр ба буҷети дигар ду ҳуҷҷатро якбора тағйир медод ва ҳарду бояд қулф
#: мешуданд — ин амали алоҳида мехоҳад, на PATCH-и оддӣ.
LINE_UPDATABLE_FIELDS: tuple[str, ...] = (
    "cost_code",
    "category",
    "building",
    "wbs_node",
    "description",
    "quantity",
    "unit",
    "unit_rate",
    "amount",
    "contingency",
    "notes",
    "source",
    "sort_order",
)

#: Майдонҳои матнӣ, ки пеш аз захира аз formula injection безарар мешаванд.
_LINE_TEXT_FIELDS: frozenset[str] = frozenset({"description", "unit", "notes"})


def update_line(
    line: BudgetLine, budget: ProjectBudget, *, actor=None, **fields: Any
) -> BudgetLine:
    """Сатри мавҷударо навсозӣ мекунад — ``amount`` ҳамеша аз нав ҳал мешавад.

    ``budget`` бояд аллакай зери қулф бошад (``locked_budget`` дар view):
    ҳисоби ҷамъ ва санҷиши таҳриршавандагӣ ҳарду ба ҳамон сарлавҳа такя
    мекунанд.
    """
    ensure_editable(budget)
    unknown = set(fields) - set(LINE_UPDATABLE_FIELDS)
    if unknown:
        raise err.ValidationError("Майдони номаълум.", details={"fields": sorted(unknown)})
    _ensure_same_project(
        budget,
        building=fields.get("building"),
        wbs_node=fields.get("wbs_node"),
    )
    if (
        "cost_code" in fields
        and getattr(fields["cost_code"], "company_id", None) != budget.company_id
    ):
        raise err.CostCodeNotFound()
    if (
        fields.get("category") is not None
        and getattr(fields["category"], "company_id", None) != budget.company_id
    ):
        raise err.FinanceWrongTenant(details={"field": "category"})

    changed: list[str] = []
    for name in LINE_UPDATABLE_FIELDS:
        if name not in fields or name == "amount":
            continue
        value = fields[name]
        if name == "notes":
            value = sanitize_cell(str(value or ""))
        elif name in _LINE_TEXT_FIELDS:
            value = sanitize_cell(str(value or "").strip())
        elif name == "contingency":
            value = _money(Decimal(value or "0"))
        setattr(line, name, value)
        changed.append(name)

    # ``amount`` ҳамеша ОХИРИН ҳал мешавад — ба ``quantity``/``unit_rate``-и
    # НАВ такя мекунад, на ба қиматҳои пеш аз PATCH.
    #
    # 【ЧАРО ``None``, ВАҚТЕ КИ КЛИЕНТ ``amount`` НАФИРИСТОДААСТ】 қимати
    # захирашуда ба ``line_amount`` ҳамчун «даъвои клиент» рафта наметавонад:
    # PATCH-и «миқдорро 10 -> 20 кун» он гоҳ 422 медод, зеро ``amount``-и
    # КӮҲНА бо ҳисоби НАВ намехонад. Даъво танҳо он чизест, ки клиент маҳз
    # ҳозир фиристодааст.
    if "amount" in fields:
        claimed = fields["amount"]
    elif line.quantity is not None and line.unit_rate is not None:
        claimed = None
    else:
        claimed = line.amount
    line.amount = line_amount(quantity=line.quantity, unit_rate=line.unit_rate, amount=claimed)
    changed.append("amount")
    line.updated_by = actor
    line.bump_version()
    line.save(update_fields=[*changed, "updated_by", "row_version", "updated_at"])
    return line


#: Майдонҳои сарлавҳа, ки навсозии оддӣ иваз карда метавонад. ``status``,
#: ``version``, ``number`` ва ҷамъҳо қасдан НЕСТанд — ҳар кадом амали худро
#: дорад ё танҳо сервер онро менависад.
HEADER_UPDATABLE_FIELDS: tuple[str, ...] = ("name", "currency", "notes")


def update_header(
    budget: ProjectBudget, *, membership, request=None, **fields: Any
) -> ProjectBudget:
    """Майдонҳои тавсифии сарлавҳа — танҳо дар ҳолати таҳриршаванда."""
    ensure_editable(budget)
    unknown = set(fields) - set(HEADER_UPDATABLE_FIELDS)
    if unknown:
        raise err.ValidationError("Майдони номаълум.", details={"fields": sorted(unknown)})

    before = {name: getattr(budget, name) for name in fields}
    changed: list[str] = []
    if "name" in fields:
        clean = (fields["name"] or "").strip()
        if not clean:
            raise err.ValidationError("Номи буҷет ҳатмист.", details={"field": "name"})
        budget.name = clean
        changed.append("name")
    if "currency" in fields:
        budget.currency = fields["currency"]
        changed.append("currency")
    if "notes" in fields:
        budget.notes = fields["notes"] or ""
        changed.append("notes")

    budget.updated_by = membership.user
    budget.bump_version()
    budget.save(update_fields=[*changed, "updated_by", "row_version", "updated_at"])
    _audit(
        "updated",
        budget,
        actor=membership.user,
        membership=membership,
        old={key: str(value) for key, value in before.items()},
        new={key: str(getattr(budget, key)) for key in fields},
        severity="info",
        request=request,
    )
    return budget


# =============================================================================
# Lifecycle
# =============================================================================
def _save_status(
    budget: ProjectBudget,
    old_status: str,
    new_status: str,
    *,
    membership,
    reason: str = "",
    action: str | None = None,
    request=None,
    extra_fields: list[str] | None = None,
) -> ProjectBudget:
    budget.status = new_status
    budget.updated_by = membership.user
    budget.bump_version()
    budget.save(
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
        budget,
        actor=membership.user,
        membership=membership,
        old={"status": old_status},
        new={"status": new_status},
        reason=reason,
        request=request,
    )
    return budget


def submit(budget: ProjectBudget, *, membership, request=None) -> ProjectBudget:
    """draft -> submitted. Ҷамъ ПЕШ аз интихоби сиёсат аз нав ҳисоб мешавад.

    Сиёсати amount-based бояд маҳз ҳамон рақамеро бинад, ки тасдиқкунанда
    мебинад — вагарна буҷете, ки пас аз таҳрир аз ҳадди сиёсат гузашт, бе
    занҷири лозимӣ тасдиқ мешуд.
    """
    if not budget.lines.exists():
        raise err.ValidationError(
            "Буҷети бе сатр пешниҳод намешавад.",
            details={"budget_id": str(budget.pk), "reason": "no_lines"},
        )
    recalc_totals(budget)
    old_status = _transition(budget, _STATUS.SUBMITTED)
    # Ҳар submit ДАВРИ НАВИ тасдиқ аст — қарорҳои даври пешина ҳисоб намешаванд.
    services_approvals.reset_chain(
        budget, document_type=ApprovalDocumentType.BUDGET, actor=membership.user
    )
    saved = _save_status(
        budget, old_status, _STATUS.SUBMITTED, membership=membership, request=request
    )
    # 7.9: огоҳинома ПАС аз commit — ниг. ``notifications.notify_after_commit``.
    finance_notifications.emit_budget(
        saved, finance_events.BUDGET_APPROVAL_REQUIRED, actor=membership.user
    )
    return saved


def _supersede_previous(budget: ProjectBudget, *, actor) -> ProjectBudget | None:
    """Версияи тасдиқшудаи қаблии ҳамон лоиҳаро ``superseded`` мекунад.

    Зери қулф: ду тасдиқи ҳамзамон набояд ҳарду «ҷои холӣ» бинанд.
    """
    previous = (
        ProjectBudget.objects.for_company_id(budget.company_id)
        .order_by()
        .select_for_update()
        .filter(project_id=budget.project_id, status=_STATUS.APPROVED)
        .exclude(pk=budget.pk)
        .first()
    )
    if previous is None:
        return None
    previous.status = _STATUS.SUPERSEDED
    previous.superseded_by = budget
    previous.updated_by = actor
    previous.bump_version()
    previous.save(
        update_fields=["status", "superseded_by", "updated_by", "row_version", "updated_at"]
    )
    return previous


def build_snapshot_payload(budget: ProjectBudget) -> dict[str, Any]:
    """Нусхаи JSON-и сарлавҳа + сатрҳо дар лаҳзаи тасдиқ."""
    return {
        "budget_id": str(budget.pk),
        "number": budget.number,
        "name": budget.name,
        "project_id": str(budget.project_id),
        "version": budget.version,
        "currency": budget.currency,
        "status": _STATUS.APPROVED,
        "total_budget": str(budget.total_budget),
        "contingency": str(budget.contingency),
        "grand_total": str(budget.grand_total),
        # Phase 7.8: дар лаҳзаи тасдиқ ин одатан сифр аст, вале snapshot бояд
        # ҲАМАИ рақамҳои сарлавҳаро дошта бошад — вагарна нусхаи таърихӣ
        # нопурра мешуд ва «буҷети ҷорӣ дар он рӯз» аз он барқарор намешуд.
        "approved_changes_total": str(budget.approved_changes_total),
        "current_total": str(budget.current_total),
        "lines": [
            {
                "line_id": str(line.pk),
                "cost_code_id": str(line.cost_code_id),
                "category_id": str(line.category_id) if line.category_id else None,
                "building_id": str(line.building_id) if line.building_id else None,
                "wbs_node_id": str(line.wbs_node_id) if line.wbs_node_id else None,
                "description": line.description,
                "quantity": str(line.quantity) if line.quantity is not None else None,
                "unit": line.unit,
                "unit_rate": str(line.unit_rate) if line.unit_rate is not None else None,
                "amount": str(line.amount),
                "contingency": str(line.contingency),
                "source": line.source,
            }
            for line in budget.lines.all()
        ],
    }


def approve(budget: ProjectBudget, *, membership, reason: str = "", request=None) -> ProjectBudget:
    """submitted -> approved: занҷири тасдиқ, supersede-и қаблӣ ва snapshot.

    Ҳамааш дар ЯК транзаксияи даъваткунанда (view буҷетро зери қулф медорад).
    Тартиб: (1) занҷир, (2) озод кардани ҷои «ягона тасдиқшуда», (3) навишти
    ҳолат, (4) snapshot. Тағйири тартиб constraint-и ягонаро мешикаст.
    """
    recalc_totals(budget)
    old_status = _transition(budget, _STATUS.APPROVED)

    policy = services_approvals.resolve_policy(
        budget.company, ApprovalDocumentType.BUDGET, budget.total_budget
    )
    if policy is not None:
        _decision, chain_complete = services_approvals.advance_chain(
            budget,
            document_type=ApprovalDocumentType.BUDGET,
            policy=policy,
            approver_membership=membership,
            decision="approved",
            reason=reason,
            request=request,
        )
        if not chain_complete:
            # Имзои қадам сабт шуд (audit дар ``decide``); ҳуҷҷат то имзои
            # қадами охирин дар ``submitted`` мемонад.
            return budget
    else:
        services_approvals.ensure_decision_guards(
            budget,
            membership,
            settings_row=finance_settings(budget.company),
        )

    budget.approved_at = timezone.now()
    budget.approved_by = membership.user
    # 【ЧАРО ДУ ``atomic``】 берунӣ supersede + тасдиқ + snapshot-ро ЯК воҳиди
    # тақсимнашаванда мекунад (даъваткунандаи бе транзаксия ҳам набояд
    # «версияи кӯҳна superseded, вале нав тасдиқнашуда»-ро гузорад); дарунӣ
    # savepoint аст, то ``IntegrityError``-и constraint-и «як тасдиқшуда»
    # ба 409-и фаҳмо табдил ёбад ва транзаксияи берунӣ насӯзад.
    with transaction.atomic():
        try:
            with transaction.atomic():
                _supersede_previous(budget, actor=membership.user)
                saved = _save_status(
                    budget,
                    old_status,
                    _STATUS.APPROVED,
                    membership=membership,
                    reason=reason,
                    request=request,
                    extra_fields=["approved_at", "approved_by"],
                )
        except IntegrityError as exc:
            # Ду тасдиқи ҳамзамон: constraint ғолибро интихоб кард.
            raise err.BudgetVersionConflict(
                details={
                    "reason": "another_approved_budget",
                    "project_id": str(budget.project_id),
                    "budget_id": str(budget.pk),
                }
            ) from exc

        snapshot = BudgetSnapshot.objects.create(
            company=saved.company,
            budget=saved,
            taken_at=saved.approved_at,
            payload=build_snapshot_payload(saved),
            created_by=membership.user,
            updated_by=membership.user,
        )
        audit.record(
            f"{SNAPSHOT_ENTITY}.created",
            company=saved.company,
            actor=membership.user,
            membership=membership,
            entity_type=SNAPSHOT_ENTITY,
            entity_id=snapshot.pk,
            entity_label=str(saved)[:255],
            new_values={"budget_id": str(saved.pk), "total_budget": str(saved.total_budget)},
            severity="notice",
            request=request,
        )
    # 7.9: маҳз БЕРУН аз ``atomic`` — ``on_commit`` танҳо пас аз навишти
    # муваффақ кор мекунад ва ``BudgetVersionConflict`` огоҳиномаи дурӯғ
    # намесозад.
    finance_notifications.emit_budget(saved, finance_events.BUDGET_APPROVED, actor=membership.user)
    return saved


def reject(budget: ProjectBudget, *, membership, reason: str, request=None) -> ProjectBudget:
    """submitted -> draft бо қарори ``rejected`` дар муҳаррики тасдиқ.

    【ЧАРО ``draft``, НА ҲОЛАТИ ``rejected``】 буҷет ҳолати ``rejected``
    надорад қасдан: рад маънои «ба муаллиф баргард ва ислоҳ кун» дорад, ва
    ҳолати ҷудогона роҳи бозгашт (``rejected -> draft``) талаб мекард, ки
    ҳеҷ маънои иловагӣ намедод. Худи рад дар ``ApprovalDecision`` ва audit
    боқӣ мемонад — таърих гум намешавад.
    """
    if not (reason or "").strip():
        raise err.ValidationError(
            "Барои рад кардани буҷет сабаб ҳатмист.", details={"field": "reason"}
        )
    old_status = _transition(budget, _STATUS.DRAFT)
    policy = services_approvals.resolve_policy(
        budget.company, ApprovalDocumentType.BUDGET, budget.total_budget
    )
    if policy is not None:
        services_approvals.advance_chain(
            budget,
            document_type=ApprovalDocumentType.BUDGET,
            policy=policy,
            approver_membership=membership,
            decision="rejected",
            reason=reason,
            request=request,
        )
    else:
        services_approvals.decide(
            budget,
            document_type=ApprovalDocumentType.BUDGET,
            approver_membership=membership,
            decision="rejected",
            reason=reason,
            request=request,
        )
    saved = _save_status(
        budget,
        old_status,
        _STATUS.DRAFT,
        membership=membership,
        reason=reason,
        action="rejected",
        request=request,
    )
    # 7.9: гиранда муаллифи буҷет аст — маҳз ӯ бояд ислоҳ кунад. Сабаби рад
    # ба payload НАМЕРАВАД (матни озод; ниг. ``events.py``).
    finance_notifications.emit_budget(saved, finance_events.BUDGET_REJECTED, actor=membership.user)
    return saved


def cancel(budget: ProjectBudget, *, membership, reason: str, request=None) -> ProjectBudget:
    if not (reason or "").strip():
        raise err.ValidationError(
            "Барои бекор кардани буҷет сабаб ҳатмист.", details={"field": "reason"}
        )
    old_status = _transition(budget, _STATUS.CANCELLED)
    return _save_status(
        budget,
        old_status,
        _STATUS.CANCELLED,
        membership=membership,
        reason=reason,
        request=request,
    )


# =============================================================================
# Ревизия
# =============================================================================
def create_revision(
    budget: ProjectBudget, *, membership, reason: str = "", request=None
) -> ProjectBudget:
    """Версияи нави ``draft`` бо нусхаи сатрҳо (``version + 1``).

    Буҷети сарчашма ДАСТ НАМЕХӮРАД: он то тасдиқи версияи нав «плани ҷорӣ»
    мемонад. Иваз шудани он маҳз дар ``approve`` рӯй медиҳад.
    """
    if budget.status == _STATUS.CANCELLED:
        raise err.InvalidStatusTransition(
            "Аз буҷети бекоршуда версияи нав сохта намешавад.",
            details={"budget_id": str(budget.pk), "status": budget.status},
        )
    existing_draft = (
        ProjectBudget.objects.for_company_id(budget.company_id)
        .filter(project_id=budget.project_id, status__in=[_STATUS.DRAFT, _STATUS.SUBMITTED])
        .exclude(pk=budget.pk)
        .first()
    )
    if existing_draft is not None:
        raise err.BudgetVersionConflict(
            "Барои ин лоиҳа аллакай версияи кушода ҳаст.",
            details={
                "reason": "open_version_exists",
                "budget_id": str(existing_draft.pk),
                "status": existing_draft.status,
            },
        )

    actor = membership.user
    number = services_sequences.allocate_number(budget.company, DocumentType.BUDGET)
    try:
        with transaction.atomic():
            revision = ProjectBudget.objects.create(
                company=budget.company,
                project=budget.project,
                number=number,
                name=budget.name,
                currency=budget.currency,
                status=_STATUS.DRAFT,
                version=_next_version(budget.company, budget.project),
                notes=budget.notes,
                source_estimate=budget.source_estimate,
                created_by=actor,
                updated_by=actor,
            )
    except IntegrityError as exc:
        raise err.BudgetVersionConflict(
            details={"reason": "version_race", "project_id": str(budget.project_id)}
        ) from exc

    BudgetLine.objects.bulk_create(
        [
            BudgetLine(
                company=budget.company,
                budget=revision,
                cost_code_id=line.cost_code_id,
                category_id=line.category_id,
                building_id=line.building_id,
                wbs_node_id=line.wbs_node_id,
                description=line.description,
                quantity=line.quantity,
                unit=line.unit,
                unit_rate=line.unit_rate,
                amount=line.amount,
                contingency=line.contingency,
                notes=line.notes,
                source=line.source,
                sort_order=line.sort_order,
                created_by=actor,
                updated_by=actor,
            )
            for line in budget.lines.all()
        ]
    )
    recalc_totals(revision)
    _audit(
        "revision_created",
        revision,
        actor=actor,
        membership=membership,
        old={"budget_id": str(budget.pk), "version": budget.version},
        new={"budget_id": str(revision.pk), "version": revision.version},
        reason=reason,
        request=request,
    )
    return revision


# =============================================================================
# Импорт
# =============================================================================
#: Сутунҳое, ки импорт мешиносад. Сутуни ношинос ХАТО аст, на нодидагирӣ:
#: «нархи 2026»-и хато навишташуда бесадо гум мешуд.
IMPORT_COLUMNS: frozenset[str] = frozenset(
    {
        "cost_code",
        "description",
        "quantity",
        "unit",
        "unit_rate",
        "amount",
        "contingency",
        "notes",
    }
)

_TEXT_COLUMNS: frozenset[str] = frozenset({"description", "unit", "notes"})


def _parse_decimal(raw: Any, *, field: str, row_number: int) -> tuple[Decimal | None, dict | None]:
    text = str(raw if raw is not None else "").strip()
    if not text:
        return None, None
    try:
        value = Decimal(text)
    except (InvalidOperation, ValueError):
        return None, {"row": row_number, "field": field, "message": "Рақами нодуруст."}
    if value < 0:
        return None, {"row": row_number, "field": field, "message": "Қимат манфӣ буда наметавонад."}
    return value, None


def import_lines(
    budget: ProjectBudget,
    rows: list[dict[str, Any]],
    *,
    commit: bool = False,
    actor=None,
    membership=None,
    request=None,
) -> dict[str, Any]:
    """Сатрҳоро аз файл/JSON таҳлил мекунад; ``commit=False`` — танҳо preview.

    Сатри нодуруст ХОМӮШОНА партофта НАМЕШАВАД: он бо рақами сатр, майдон ва
    сабаб ба ``errors`` меравад. Агар ақаллан як сатр хато дошта бошад,
    ``commit`` ҲЕҶ сатрро намесозад — импорти нимкора буҷети «қисман нав»-ро
    мемонд, ки на кӯҳна аст, на нав.
    """
    ensure_editable(budget)
    if len(rows) > MAX_IMPORT_ROWS:
        raise err.ValidationError(
            "Шумораи сатрҳои импорт аз ҳад зиёд аст.",
            details={"limit": MAX_IMPORT_ROWS, "received": len(rows)},
        )

    codes = {
        code.code: code
        for code in CostCode.objects.for_company_id(budget.company_id).filter(
            archived_at__isnull=True
        )
    }
    categories = {
        item.code: item for item in CostCategory.objects.for_company_id(budget.company_id).all()
    }

    parsed: list[dict[str, Any]] = []
    errors: list[dict[str, Any]] = []

    for index, raw_row in enumerate(rows, start=1):
        if not isinstance(raw_row, dict):
            errors.append({"row": index, "field": "row", "message": "Сатр бояд объект бошад."})
            continue
        row = {str(key).strip().lower(): value for key, value in raw_row.items()}
        unknown = sorted(set(row) - IMPORT_COLUMNS - {"category"})
        if unknown:
            errors.append(
                {
                    "row": index,
                    "field": "columns",
                    # Номи сутуни ношинос низ аз файли корбар меояд —
                    # он ҳам безарар карда мешавад.
                    "message": f"Сутунҳои ношинос: {', '.join(sanitize_cell(u) for u in unknown)}",
                }
            )
            continue

        code_text = str(row.get("cost_code") or "").strip()
        cost_code = codes.get(code_text)
        if cost_code is None:
            errors.append(
                {
                    "row": index,
                    "field": "cost_code",
                    "message": f"Коди хароҷот ёфт нашуд: {sanitize_cell(code_text)}",
                }
            )
            continue

        category = None
        category_text = str(row.get("category") or "").strip()
        if category_text:
            category = categories.get(category_text)
            if category is None:
                errors.append(
                    {
                        "row": index,
                        "field": "category",
                        "message": f"Категория ёфт нашуд: {sanitize_cell(category_text)}",
                    }
                )
                continue

        numbers: dict[str, Decimal | None] = {}
        failed = False
        for field in ("quantity", "unit_rate", "amount", "contingency"):
            value, problem = _parse_decimal(row.get(field), field=field, row_number=index)
            if problem is not None:
                errors.append(problem)
                failed = True
                break
            numbers[field] = value
        if failed:
            continue

        try:
            amount = line_amount(
                quantity=numbers["quantity"],
                unit_rate=numbers["unit_rate"],
                amount=numbers["amount"],
            )
        except err.AppError as exc:
            errors.append({"row": index, "field": "amount", "message": exc.message})
            continue

        parsed.append(
            {
                "row": index,
                "cost_code": cost_code,
                "category": category,
                "description": sanitize_cell(str(row.get("description") or "").strip()),
                "quantity": numbers["quantity"],
                "unit": sanitize_cell(str(row.get("unit") or "").strip()),
                "unit_rate": numbers["unit_rate"],
                "amount": amount,
                "contingency": _money(numbers["contingency"] or Decimal("0")),
                "notes": sanitize_cell(str(row.get("notes") or "")),
            }
        )

    report: dict[str, Any] = {
        "budget_id": str(budget.pk),
        "committed": False,
        "total_rows": len(rows),
        "valid_rows": len(parsed),
        "invalid_rows": len(errors),
        "created": 0,
        "errors": errors,
        "preview": [
            {
                "row": item["row"],
                "cost_code": item["cost_code"].code,
                "description": item["description"],
                "quantity": str(item["quantity"]) if item["quantity"] is not None else None,
                "unit": item["unit"],
                "unit_rate": str(item["unit_rate"]) if item["unit_rate"] is not None else None,
                "amount": str(item["amount"]),
                "contingency": str(item["contingency"]),
            }
            for item in parsed
        ],
    }
    if not commit:
        return report
    if errors:
        raise err.ValidationError(
            "Импорт бо сатрҳои нодуруст иҷро намешавад.",
            details={"invalid_rows": len(errors), "errors": errors[:20]},
        )

    highest = budget.lines.order_by("-sort_order").values_list("sort_order", flat=True).first() or 0
    created = BudgetLine.objects.bulk_create(
        [
            BudgetLine(
                company=budget.company,
                budget=budget,
                cost_code=item["cost_code"],
                category=item["category"],
                description=item["description"],
                quantity=item["quantity"],
                unit=item["unit"],
                unit_rate=item["unit_rate"],
                amount=item["amount"],
                contingency=item["contingency"],
                notes=item["notes"],
                source=BudgetLineSource.IMPORT,
                sort_order=int(highest) + offset,
                created_by=actor,
                updated_by=actor,
            )
            for offset, item in enumerate(parsed, start=1)
        ]
    )
    recalc_totals(budget)
    # 【ЧАРО ``bump_version`` МАҲЗ ИН ҶО】 импорт даҳҳо сатрро илова мекунад,
    # вале ҳеҷ яке аз онҳо ``row_version``-и САРЛАВҲАро намебардорад. Бе ин
    # такрори тасодуфии ҳамон дархост (ду клик, retry-и шабака) ҳамон
    # ``expected_version``-ро мебурд ва сатрҳо ДУ БОР сохта мешуданд. Акнун
    # дархости дуюм 409 мегирад.
    budget.updated_by = actor
    budget.bump_version()
    budget.save(update_fields=["updated_by", "row_version", "updated_at"])
    report["committed"] = True
    report["created"] = len(created)
    _audit(
        "lines_imported",
        budget,
        actor=actor,
        membership=membership,
        new={"created": len(created), "total_budget": str(budget.total_budget)},
        request=request,
    )
    return report


# =============================================================================
# Қулфи сарлавҳа барои mutation-и сатр
# =============================================================================
def locked_budget(company, budget_id) -> ProjectBudget:
    """Сарлавҳаро зери ``FOR UPDATE`` мегирад — сериализатсияи mutation-и сатр.

    ``order_by()``-и холӣ дарси Phase 5 аст: ``Meta.ordering`` зери
    ``FOR UPDATE`` метавонад JOIN-и нолозим орад.
    """
    budget = (
        ProjectBudget.objects.for_company(company)
        .order_by()
        .select_for_update()
        .filter(pk=budget_id)
        .first()
    )
    if budget is None:
        raise err.BudgetNotFound()
    return budget


def lock_budget(budget: ProjectBudget, *, expected_version: int) -> ProjectBudget:
    return lock_and_check(
        ProjectBudget,
        pk=budget.pk,
        company=budget.company,
        expected_version=expected_version,
        entity_type=BUDGET_ENTITY,
    )
