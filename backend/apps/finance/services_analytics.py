"""Муҳаррики analytics-и модули молия (Phase 7.9).

Ҳамон қарордоди ``apps/construction/services_analytics.py`` (Phase 5) ва
``apps/procurement/services_analytics.py`` (Phase 6):

* ФУНКСИЯҲОИ ХОЛИСИ ҳисоб — ҳар кадом ``AnalyticsQuery`` мегирад ва
  ``dict``-и JSON-бехатар бармегардонад; view танҳо иҷозат ва render;
* ҳама чиз AGGREGATE аст, на давр аз рӯи сатрҳо — буҷети пурсиши ҳар
  endpoint СОБИТ аст ва дар docstring-и функсия навишта шудааст;
* ҳеҷ ҷо ``float`` нест — фоиз ва маблағ сатри ``Decimal``-и квантизатсияшуда
  (SQLite ``Sum``-и Decimal-ро float бармегардонад, бинобар ин квантизатсия
  ҳатмист, то ду муҳит як ҷавоб диҳанд);
* КЭШ: танҳо ``portfolio`` кэш мегирад; TTL ҳамон
  ``CONSTRUCTION_ANALYTICS_CACHE_TTL``-и муштарак аст (қарори 6.9/7.9 —
  setting-и нав илова НАМЕШАВАД, файли settings ба оркестратор тааллуқ дорад).

*** АЗ КУҶО ҲАР РАҚАМ МЕОЯД (манбаи ЯГОНАИ ҳақиқат) ***

Формулаҳо ин ҷо ТАКРОР НАМЕШАВАНД: ``services_forecast`` (7.7) соҳиби
таърифҳои ``ETC``/``EAC``/``VAC`` аст ва ин модул маҳз ҳамон функсияҳоро
даъват мекунад (``estimate_at_completion``, ``variance_at_completion``).
Ҳамчунин ``OPEN_COMMITMENT_STATUSES``-и ``models_forecast`` таърифи ЯГОНАИ
«ӯҳдадории кушода» аст.

Фарқи ЯГОНАИ ин модул аз ``services_forecast`` роҳи ГИРИФТАНИ рақам аст, на
худи рақам: ``services_forecast.calculate(project)`` барои ЯК лоиҳа ~10
пурсиш мезанад ва дар портфели 200-лоиҳа 2000 пурсиш медод. Ин ҷо ҳамон
ченакҳо бо ``GROUP BY`` дар ЯК пурсиш барои ҳамаи лоиҳаҳо гирифта мешаванд.

=================  ===========================================================
Ченак              Манбаъ
=================  ===========================================================
``total_budget``   ``ProjectBudget.total_budget`` -и версияи ``approved``
                   (= ``original_total``: фармоиши тағйирот ба он даст
                   намезанад — ниг. ``models_budget``)
``current_budget`` ``ProjectBudget.current_total`` = аслӣ + ``approved_changes_total``
``committed``      ``Commitment``: ``Σ current_amount − Σ released_amount``
                   дар ``OPEN_COMMITMENT_STATUSES``
``accrual``        ``ProjectCostTransaction(basis=accrual, status ∈ ledger)``
``actual``         ``ProjectCostTransaction(basis=actual,  status ∈ ledger)``
``paid``           ``ProjectCostTransaction(basis=cash,    status ∈ ledger)``
                   — ҳамон таърифи ``services_forecast.paid``
``invoiced``       ``Σ VendorInvoice.total_amount`` бо ҳолати
                   ``APPROVED_INVOICE_STATUSES`` — манбаи ЯГОНАИ «ҳисобнома
                   ҳисоб мешавад» (ниг. ``models_invoice``)
``invoice_paid``   ``Σ VendorInvoice.paid_amount`` дар ҳамон ҳолатҳо
=================  ===========================================================

``paid`` (ledger-и cash) ва ``invoice_paid`` ду рақами ҶУДОанд ва ҳеҷ гоҳ
ҷамъ намешаванд: аввалӣ аз ledger меояд ва даъвати ошкорои
``services_cost.cash_from_payment`` мехоҳад, дуюмӣ бошад кэши сервер дар
худи ҳисобнома аст (``services_payment.recalc_paid_amount``). Ҳарду дар
ҷавобанд, то фарқ дида шавад, на пинҳон.

*** ПЕШБИНӢ (ETC/EAC/VAC) — ва ЧАРО ИН ҶО ТАНҲО УСУЛИ БАЗАВӢ ***

``ETC`` -и ``services_forecast`` чор усул дорад. Дутоаш AGGREGATE мешаванд ва
ин ҷо ҳисоб мегарданд:

* ``budget_remaining`` (пешфарз) — ``max(current_budget − actual, 0)``;
* ``manual`` — ``ProjectForecast.etc_amount`` (як пурсиш барои ҳамаи лоиҳаҳо).

Дутои дигар (``remaining_commitment``, ``progress_based``) барои ҳар лоиҳа
пурсиши ҷудо мехоҳанд (тарҷумаи ҳисобнома → PO, суратҳои пешрафт) ва дар
dashboard N+1 месохтанд. Барои онҳо ин ҷо ба ``budget_remaining`` бармегардад
ва ҳар сатр ``etc_method`` (танзимшуда) ва ``effective_etc_method``
(воқеан истифодашуда) -ро ОШКОРО эълон мекунад — ҳамон қарордоди
``estimate_to_complete``. Рақами дақиқи чунин лоиҳа дар
``GET /finance/projects/<id>/forecast/`` аст.

``EAC = actual + ETC`` (``committed`` ва ``accrual`` дохил НЕСТАНД — ҳисоби
дукарата), ``VAC = current_budget − EAC``,
``variance_percent = VAC / current_budget``.

*** АСЪОР ***

Ҷамъ БЕ табдили курс аст: Phase 7 ҷадвали курс надорад ва «табдили тахминӣ»
рақами дурӯғ медод. Ҳар сатри лоиҳа асъори буҷети худро эълон мекунад
(``currency``), то клиент омехтаро бубинад.
"""

from __future__ import annotations

import datetime as dt
import hashlib
from collections.abc import Iterable
from dataclasses import dataclass
from decimal import Decimal
from typing import Any

from django.conf import settings as django_settings
from django.core.cache import cache
from django.db.models import Count, Exists, OuterRef, Q, Sum
from django.db.models.functions import TruncMonth
from django.utils import timezone

from apps.permissions.services import authz
from apps.projects.models import Project

from .models_budget import BudgetLine, ProjectBudget
from .models_change_order import ChangeOrder
from .models_contract import LIVE_CONTRACT_STATUSES, Commitment, ProjectContract
from .models_cost import (
    ALLOCATABLE_BASES,
    LEDGER_STATUSES,
    CostAllocation,
    ProjectCostTransaction,
)
from .models_forecast import OPEN_COMMITMENT_STATUSES, ProjectForecast
from .models_foundation import CostCode
from .models_invoice import (
    APPROVED_INVOICE_STATUSES,
    PAYABLE_INVOICE_STATUSES,
    PaymentRecord,
    VendorInvoice,
)
from .services_forecast import estimate_at_completion, variance_at_completion

#: Коди ЯГОНАИ вуруд ба analytics — коди нав сохта намешавад.
VIEW_PERMISSION = "finance.view"

#: TTL-и кэш — АЙНАН ҳамон setting-и Phase 5 reuse мешавад (ниг. docstring).
CACHE_TTL = int(getattr(django_settings, "CONSTRUCTION_ANALYTICS_CACHE_TTL", 60))

#: Версияи схемаи кэш — ҳар тағйири шакли ҷавоб онро як воҳид зиёд мекунад.
CACHE_VERSION = 1

#: Тафовути «баланд»: |VAC| аз 10%-и буҷети ҷорӣ зиёд.
HIGH_VARIANCE_THRESHOLD = Decimal("0.10")

#: Шартнома «ба ҳадди худ наздик» аст, агар ҳисобномаҳои тасдиқшуда аз 90%-и
#: маблағи ҷории он гузаранд.
CONTRACT_LIMIT_THRESHOLD = Decimal("0.90")

#: Ҳадди огоҳии буҷет — ҳамон 90% (``notify_budget_thresholds``).
BUDGET_WARNING_THRESHOLD = Decimal("0.90")

_ZERO = Decimal("0")
_MONEY_Q = Decimal("0.01")
_RATE_Q = Decimal("0.0001")
_HUNDRED = Decimal("100")

_BASIS = ProjectCostTransaction.Basis

#: Лоиҳаҳое, ки ба портфели молиявӣ дохил мешаванд. ``archived``/``cancelled``
#: нестанд: буҷети лоиҳаи бекоршуда «хатари ҷорӣ» нест ва dashboard-ро бо
#: сатрҳои мурда пур мекард.
PORTFOLIO_PROJECT_STATUSES: tuple[str, ...] = (
    Project.Status.DRAFT,
    Project.Status.PLANNED,
    Project.Status.ACTIVE,
    Project.Status.PAUSED,
    Project.Status.COMPLETED,
)

#: Ҳисобномаи «ҳанӯз тасдиқнашуда» — навбати кори тасдиқкунанда.
UNAPPROVED_INVOICE_STATUSES: tuple[str, ...] = (
    VendorInvoice.Status.SUBMITTED,
    VendorInvoice.Status.UNDER_REVIEW,
)

# --- Кодҳои огоҳӣ (ЯГОНА рӯйхат; frontend аз ҳамин router месозад) -----------
ALERT_BUDGET_OVERRUN = "budget_overrun"
ALERT_HIGH_VARIANCE = "high_variance"
ALERT_OVERDUE_INVOICE = "overdue_invoice"
ALERT_UNAPPROVED_INVOICE = "unapproved_invoice"
ALERT_PO_WITHOUT_RECEIPT = "po_without_receipt"
ALERT_INVOICE_WITHOUT_PO = "invoice_without_po"
ALERT_COMMITMENT_BEYOND_BUDGET = "commitment_beyond_budget"
ALERT_UNALLOCATED_COST = "unallocated_cost"
ALERT_CONTRACT_NEARING_LIMIT = "contract_nearing_limit"

ALERT_CODES: tuple[str, ...] = (
    ALERT_BUDGET_OVERRUN,
    ALERT_HIGH_VARIANCE,
    ALERT_OVERDUE_INVOICE,
    ALERT_UNAPPROVED_INVOICE,
    ALERT_PO_WITHOUT_RECEIPT,
    ALERT_INVOICE_WITHOUT_PO,
    ALERT_COMMITMENT_BEYOND_BUDGET,
    ALERT_UNALLOCATED_COST,
    ALERT_CONTRACT_NEARING_LIMIT,
)


# =============================================================================
# Форматкунӣ — ҳеҷ ҷо float нест (ҳамон қарордоди Phase 5/6)
# =============================================================================
def to_decimal(value: Any) -> Decimal:
    """Натиҷаи ``Sum``-ро ба ``Decimal`` меорад (SQLite float бармегардонад)."""
    if value is None:
        return _ZERO
    if isinstance(value, Decimal):
        return value
    return Decimal(str(value))


def money(value: Any) -> Decimal:
    return to_decimal(value).quantize(_MONEY_Q)


def _money(value: Any) -> str:
    return str(money(value))


def _rate(numerator: Any, denominator: Any) -> str:
    """Ҳисса ҳамчун каср (0.1234), на фоиз — клиент худаш формат мекунад."""
    den = to_decimal(denominator)
    if den == _ZERO:
        return str(_ZERO.quantize(_RATE_Q))
    return str((to_decimal(numerator) / den).quantize(_RATE_Q))


def _percent(numerator: Any, denominator: Any) -> str:
    den = to_decimal(denominator)
    if den == _ZERO:
        return str(_ZERO.quantize(_MONEY_Q))
    return str((to_decimal(numerator) / den * _HUNDRED).quantize(_MONEY_Q))


def _month_value(value: Any) -> dt.date | None:
    """``TruncMonth`` дар SQLite ``date`` медиҳад, дар Postgres ``datetime``."""
    if value is None:
        return None
    if isinstance(value, dt.datetime):
        return value.date()
    return value


# =============================================================================
# Дархост
# =============================================================================
@dataclass(frozen=True)
class AnalyticsQuery:
    """Тамоми контексти як дархости analytics — тағйирнопазир.

    ``now``/``today`` ошкоро дода мешаванд, то ҳисобҳои «мӯҳлат гузашт» дар
    тест детерминистӣ бошанд (дарси марзи нимашаби Phase 5).

    *** ``project_id`` ВА ``project_scope`` ДУ ЧИЗИ ГУНОГУНАНД ***

    ``project_id`` — ФИЛТРи ихтиёрии корбар (``?project=``).
    ``project_scope`` — ДОИРАи авторизатсия: ``None`` = тамоми ширкат,
    ``tuple`` = маҳз ҳамин лоиҳаҳо, ``()`` = ҲЕҶ ЛОИҲА (ҷамъбандии сифр).

    Ҳарду дар ``_project_q`` бо ``AND`` мепайванданд, бинобар ин ҷамъбандӣ
    ҲАМЕША ПАС аз филтр ҳисоб мешавад: ягон endpoint наметавонад «аввал ҷамъ,
    баъд буриш» кунад, зеро ҳар пурсиши базавӣ маҳз ҳамон як шартро мегирад.
    """

    company_id: Any
    now: dt.datetime
    today: dt.date
    date_from: dt.date | None = None
    date_to: dt.date | None = None
    project_id: Any | None = None
    cost_code_id: Any | None = None
    #: Доираи авторизатсия — ``authz.project_scope_ids``. ``None`` = бе ҳад.
    project_scope: tuple[Any, ...] | None = None


def build_query(
    company: Any,
    *,
    now: dt.datetime | None = None,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    project: Any = None,
    cost_code: Any = None,
    project_scope: tuple[Any, ...] | None = None,
) -> AnalyticsQuery:
    moment = now or timezone.now()
    return AnalyticsQuery(
        company_id=getattr(company, "pk", company),
        now=moment,
        today=timezone.localtime(moment).date(),
        date_from=date_from,
        date_to=date_to,
        project_id=getattr(project, "pk", project),
        cost_code_id=getattr(cost_code, "pk", cost_code),
        project_scope=project_scope,
    )


def filters_echo(query: AnalyticsQuery) -> dict[str, Any]:
    """Филтрҳои амалкунанда — ҳамеша дар ҷавоб (клиент тахмин накунад)."""
    return {
        "project": str(query.project_id) if query.project_id else None,
        "cost_code": str(query.cost_code_id) if query.cost_code_id else None,
    }


def _envelope(query: AnalyticsQuery) -> dict[str, Any]:
    return {
        "date_from": query.date_from,
        "date_to": query.date_to,
        "generated_at": query.now,
        "filters": filters_echo(query),
    }


def _window(field: str, query: AnalyticsQuery) -> Q:
    """Тирезаи ``DateField``/``DateTimeField.date`` — ҳарду марз дохил."""
    condition = Q()
    if query.date_from is not None:
        condition &= Q(**{f"{field}__gte": query.date_from})
    if query.date_to is not None:
        condition &= Q(**{f"{field}__lte": query.date_to})
    return condition


def _project_q(query: AnalyticsQuery, field: str = "project_id") -> Q:
    """Филтри ``?project=`` ВА доираи авторизатсия дар ЯК шарт.

    *** ЧАРО ҲАМАИ ПУРСИШҲО МАҲЗ АЗ ИН ҶО МЕГУЗАРАНД ***

    Ин ягона ҷоест, ки дар ин модул лоиҳа маҳдуд мешавад. То даме ки ҳар
    пурсиши базавӣ ``_project_q``-ро даъват мекунад, «FILTER FIRST → THEN
    AGGREGATE» на қоидаи иродавӣ, балки хосияти сохторист: ҳеҷ ҷамъе нест,
    ки шартро аз даст диҳад.

    ``project_scope``-и ``()`` ба ``field__in=[]`` мубаддал мешавад — сифр
    сатр. Ин ҚАСДАН ``Q()``-и холӣ НЕСТ (ниг. ``authz.project_scope_q``).
    """
    condition = Q(**{field: query.project_id}) if query.project_id is not None else Q()
    return condition & authz.project_scope_q(query.project_scope, field)


def _cost_code_q(query: AnalyticsQuery, field: str = "cost_code_id") -> Q:
    return Q(**{field: query.cost_code_id}) if query.cost_code_id is not None else Q()


# =============================================================================
# Ҷадвалҳои базавӣ — ҲАР КАДОМ ЯК ПУРСИШ (ҳастаи зидди N+1)
# =============================================================================
def _budget_rows(query: AnalyticsQuery) -> dict[Any, dict[str, Any]]:
    """``project_id -> {original, current, contingency, currency, budget_id}``.

    Танҳо версияи ``approved``: маҳз як чунин версия дар як лоиҳа мавҷуд аст
    (``uq_finance_budget_one_approved_per_project``), бинобар ин ин харита
    бархӯрди калид надорад. Пурсиш: 1.
    """
    rows = (
        ProjectBudget.objects.for_company_id(query.company_id)
        .filter(_project_q(query) & Q(status=ProjectBudget.Status.APPROVED))
        .values(
            "pk",
            "project_id",
            "number",
            "currency",
            "total_budget",
            "contingency",
            "approved_changes_total",
        )
    )
    result: dict[Any, dict[str, Any]] = {}
    for row in rows:
        original = money(row["total_budget"])
        changes = money(row["approved_changes_total"])
        result[row["project_id"]] = {
            "budget_id": row["pk"],
            "number": row["number"],
            "currency": row["currency"],
            "original": original,
            "current": original + changes,
            "contingency": money(row["contingency"]),
            "approved_changes": changes,
        }
    return result


def _commitment_rows(query: AnalyticsQuery) -> dict[Any, Decimal]:
    """``project_id -> ӯҳдадории КУШОДА``. Пурсиш: 1.

    Ҳолатҳо аз ``models_forecast.OPEN_COMMITMENT_STATUSES`` мегиранд — ҳамон
    таърифе, ки ``services_forecast.committed`` истифода мебарад.
    """
    rows = (
        Commitment.objects.for_company_id(query.company_id)
        .filter(
            _project_q(query)
            & _cost_code_q(query)
            & _window("committed_at__date", query)
            & Q(status__in=OPEN_COMMITMENT_STATUSES)
        )
        .values("project_id")
        .annotate(current=Sum("current_amount"), released=Sum("released_amount"))
        .order_by()
    )
    return {row["project_id"]: money(row["current"]) - money(row["released"]) for row in rows}


def _cost_rows(query: AnalyticsQuery) -> dict[Any, dict[str, Decimal]]:
    """``project_id -> {accrual, actual, cash}``. Пурсиш: 1 (group by basis).

    Се ченак дар ЯК group-by ҷамъ мешаванд, вале дар ҷавоб ҲЕҶ ГОҲ ба ҳам
    ҷамъ намешаванд — ниг. docstring-и ``models_cost``.
    """
    rows = (
        ProjectCostTransaction.objects.for_company_id(query.company_id)
        .filter(
            _project_q(query)
            & _cost_code_q(query)
            & _window("transaction_date", query)
            & Q(status__in=LEDGER_STATUSES)
        )
        .values("project_id", "basis")
        .annotate(total=Sum("amount"))
        .order_by()
    )
    result: dict[Any, dict[str, Decimal]] = {}
    for row in rows:
        bucket = result.setdefault(
            row["project_id"], {_BASIS.ACCRUAL: _ZERO, _BASIS.ACTUAL: _ZERO, _BASIS.CASH: _ZERO}
        )
        bucket[row["basis"]] = money(row["total"])
    return result


def _invoice_rows(query: AnalyticsQuery) -> dict[Any, dict[str, Decimal]]:
    """``project_id -> {invoiced, paid, outstanding}``. Пурсиш: 1."""
    rows = (
        VendorInvoice.objects.for_company_id(query.company_id)
        .filter(
            _project_q(query)
            & _window("invoice_date", query)
            & Q(status__in=APPROVED_INVOICE_STATUSES)
        )
        .values("project_id")
        .annotate(invoiced=Sum("total_amount"), paid=Sum("paid_amount"))
        .order_by()
    )
    result: dict[Any, dict[str, Decimal]] = {}
    for row in rows:
        invoiced = money(row["invoiced"])
        paid = money(row["paid"])
        result[row["project_id"]] = {
            "invoiced": invoiced,
            "paid": paid,
            "outstanding": invoiced - paid,
        }
    return result


def _project_names(query: AnalyticsQuery, project_ids: Iterable[Any]) -> dict[Any, dict[str, str]]:
    """``project_id -> {name, code, status}`` — ЯК пурсиш барои тамоми рӯйхат."""
    ids = [pk for pk in project_ids if pk is not None]
    if not ids:
        return {}
    return {
        row["pk"]: {"name": row["name"], "code": row["code"], "status": row["status"]}
        for row in Project.objects.for_company_id(query.company_id)
        .filter(pk__in=ids)
        .values("pk", "name", "code", "status")
    }


def _portfolio_project_ids(query: AnalyticsQuery) -> list[Any]:
    """Лоиҳаҳои портфел — ҳамон доираи ҳамаи endpoint-ҳои сатҳи лоиҳа."""
    return list(
        Project.objects.for_company_id(query.company_id)
        .filter(_project_q(query, "pk") & Q(status__in=PORTFOLIO_PROJECT_STATUSES))
        .order_by("code", "pk")
        .values_list("pk", flat=True)
    )


# =============================================================================
# Пешбинӣ — ҳисоб АЗ ``services_forecast``, вуруд аз харитаҳои aggregate
# =============================================================================
#: Усулҳое, ки БЕ пурсиши иловагӣ ҳисоб мешаванд (ниг. docstring-и модул).
AGGREGATABLE_ETC_METHODS: tuple[str, ...] = (
    ProjectForecast.EtcMethod.BUDGET_REMAINING,
    ProjectForecast.EtcMethod.MANUAL,
)


def _forecast_settings(query: AnalyticsQuery) -> dict[Any, dict[str, Any]]:
    """``project_id -> {etc_method, etc_amount, currency}``. Пурсиш: 1."""
    return {
        row["project_id"]: row
        for row in ProjectForecast.objects.for_company_id(query.company_id)
        .filter(_project_q(query))
        .values("project_id", "etc_method", "etc_amount", "currency")
    }


def forecast_numbers(
    *, current_budget: Decimal, actual: Decimal, setting: dict[str, Any] | None = None
) -> dict[str, Any]:
    """``ETC``/``EAC``/``VAC`` барои як лоиҳа — бе ҳеҷ пурсиш.

    ``EAC``/``VAC`` аз ``services_forecast`` мегиранд; ин ҷо танҳо ``ETC``-и
    усули AGGREGATE сохта мешавад ва усули ВОҚЕАН истифодашуда бармегардад.
    """
    configured = (setting or {}).get("etc_method") or ProjectForecast.EtcMethod.BUDGET_REMAINING
    effective = (
        configured
        if configured in AGGREGATABLE_ETC_METHODS
        else ProjectForecast.EtcMethod.BUDGET_REMAINING
    )
    if effective == ProjectForecast.EtcMethod.MANUAL:
        etc = money((setting or {}).get("etc_amount"))
    else:
        remaining = money(current_budget) - money(actual)
        etc = remaining if remaining > _ZERO else _ZERO
    eac = estimate_at_completion(money(actual), etc)
    return {
        "etc": etc,
        "eac": eac,
        "vac": variance_at_completion(money(current_budget), eac),
        "etc_method": configured,
        "effective_etc_method": effective,
    }


def _project_metrics(
    project_id: Any,
    *,
    budgets: dict[Any, dict[str, Any]],
    commitments: dict[Any, Decimal],
    costs: dict[Any, dict[str, Decimal]],
    invoices: dict[Any, dict[str, Decimal]],
    names: dict[Any, dict[str, str]],
    forecasts: dict[Any, dict[str, Any]],
) -> dict[str, Any]:
    """Як сатри лоиҳа аз ҳамаи харитаҳо — БЕ ягон пурсиши нав."""
    budget = budgets.get(project_id) or {}
    cost = costs.get(project_id) or {}
    invoice = invoices.get(project_id) or {}
    info = names.get(project_id) or {}
    setting = forecasts.get(project_id)

    current_budget = budget.get("current", _ZERO)
    actual = cost.get(_BASIS.ACTUAL, _ZERO)
    committed = commitments.get(project_id, _ZERO)
    numbers = forecast_numbers(current_budget=current_budget, actual=actual, setting=setting)
    return {
        "project_id": str(project_id),
        "project_name": info.get("name", ""),
        "project_code": info.get("code", ""),
        "project_status": info.get("status", ""),
        "currency": (setting or {}).get("currency") or budget.get("currency", ""),
        "budget_id": str(budget["budget_id"]) if budget.get("budget_id") else None,
        "total_budget": _money(budget.get("original", _ZERO)),
        "current_budget": _money(current_budget),
        "contingency": _money(budget.get("contingency", _ZERO)),
        "approved_changes": _money(budget.get("approved_changes", _ZERO)),
        "committed": _money(committed),
        "accrual": _money(cost.get(_BASIS.ACCRUAL, _ZERO)),
        "actual": _money(actual),
        "paid": _money(cost.get(_BASIS.CASH, _ZERO)),
        "invoiced": _money(invoice.get("invoiced", _ZERO)),
        "invoice_paid": _money(invoice.get("paid", _ZERO)),
        "outstanding": _money(invoice.get("outstanding", _ZERO)),
        "etc": _money(numbers["etc"]),
        "eac": _money(numbers["eac"]),
        "vac": _money(numbers["vac"]),
        "etc_method": numbers["etc_method"],
        "effective_etc_method": numbers["effective_etc_method"],
        "variance_percent": _percent(numbers["vac"], current_budget),
        "at_risk": bool(current_budget > _ZERO and numbers["vac"] < _ZERO),
    }


def project_rows(query: AnalyticsQuery) -> list[dict[str, Any]]:
    """Сатрҳои лоиҳа бо ҳамаи ченакҳо — 7 пурсиши СОБИТ, новобаста ба шумора."""
    project_ids = _portfolio_project_ids(query)  # пурсиши №1
    if not project_ids:
        return []
    budgets = _budget_rows(query)  # №2
    commitments = _commitment_rows(query)  # №3
    costs = _cost_rows(query)  # №4
    invoices = _invoice_rows(query)  # №5
    names = _project_names(query, project_ids)  # №6
    forecasts = _forecast_settings(query)  # №7
    return [
        _project_metrics(
            project_id,
            budgets=budgets,
            commitments=commitments,
            costs=costs,
            invoices=invoices,
            names=names,
            forecasts=forecasts,
        )
        for project_id in project_ids
    ]


def _totals(rows: list[dict[str, Any]]) -> dict[str, Any]:
    """Ҷамъи портфел аз сатрҳои аллакай ҳисобшуда — бе пурсиши нав."""
    keys = (
        "total_budget",
        "current_budget",
        "contingency",
        "approved_changes",
        "committed",
        "accrual",
        "actual",
        "paid",
        "invoiced",
        "invoice_paid",
        "outstanding",
        "etc",
        "eac",
        "vac",
    )
    sums = {key: sum((Decimal(row[key]) for row in rows), _ZERO) for key in keys}
    return {
        **{key: _money(value) for key, value in sums.items()},
        "variance_percent": _percent(sums["vac"], sums["current_budget"]),
        "projects": len(rows),
        "projects_at_risk": sum(1 for row in rows if row["at_risk"]),
    }


# =============================================================================
# Кэш (танҳо portfolio — ҳамон қарори Phase 5/6)
# =============================================================================
def portfolio_cache_key(query: AnalyticsQuery) -> str:
    """*** ДОИРА ҲАТМАН ҶУЗЪИ КАЛИД АСТ ***

    Бе ``project_scope`` дар калид кэши портфели СОҲИБ ба мудири лоиҳа дода
    мешуд (ва баръакс): ду корбари як ширкат бо ҳамон филтрҳо ЯК калид
    медоштанд. Ин ҳамон навъи холигоҳест, ки ҳеҷ тести queryset намебинад —
    он на дар SQL, балки дар Redis мешавад.

    ``None`` (тамоми ширкат) ва ``()`` (ҳеҷ лоиҳа) ду сатри ГУНОГУН медиҳанд.
    """
    scope = (
        "all" if query.project_scope is None else ",".join(sorted(map(str, query.project_scope)))
    )
    raw = "|".join(
        (
            "finance-portfolio",
            str(CACHE_VERSION),
            str(query.company_id),
            str(query.date_from),
            str(query.date_to),
            str(query.project_id),
            str(query.cost_code_id),
            scope,
        )
    )
    return f"finance:analytics:{hashlib.sha256(raw.encode()).hexdigest()}"


# =============================================================================
# 1. Портфел
# =============================================================================
def portfolio(query: AnalyticsQuery, *, use_cache: bool = False) -> dict[str, Any]:
    """``GET /finance/analytics/portfolio/`` — ҳамаи лоиҳаҳо дар як ҷадвал.

    БУҶЕТИ ПУРСИШ: 6 — новобаста ба шумораи лоиҳа (ниг. ``project_rows``).
    Майдони ``cached`` ба клиент ошкоро мегӯяд, ки рақамҳо аз кэш омадаанд.
    """
    if use_cache:
        hit = cache.get(portfolio_cache_key(query))
        if hit is not None:
            return {**hit, "cached": True}
    rows = project_rows(query)
    data = {**_envelope(query), "totals": _totals(rows), "projects": rows}
    if use_cache:
        cache.set(portfolio_cache_key(query), data, CACHE_TTL)
    return {**data, "cached": False}


# =============================================================================
# 2. Як лоиҳа + буриши коди хароҷот
# =============================================================================
def _cost_code_names(query: AnalyticsQuery, code_ids: Iterable[Any]) -> dict[Any, dict[str, Any]]:
    ids = [pk for pk in code_ids if pk is not None]
    if not ids:
        return {}
    return {
        row["pk"]: row
        for row in CostCode.objects.for_company_id(query.company_id)
        .filter(pk__in=ids)
        .values("pk", "code", "name", "category_id")
    }


def cost_code_breakdown(query: AnalyticsQuery) -> list[dict[str, Any]]:
    """Буриши буҷет/ӯҳдадорӣ/воқеӣ аз рӯи коди хароҷот — 4 пурсиш.

    Сатри буҷет ТАНҲО аз версияи ``approved`` меояд: сатрҳои draft план нестанд
    ва ба муқоисаи план-факт дохил шудани онҳо тафовутро дурӯғ мекард.
    """
    company_id = query.company_id
    budget_rows = (  # пурсиши №1
        BudgetLine.objects.for_company_id(company_id)
        .filter(
            _cost_code_q(query)
            & Q(budget__status=ProjectBudget.Status.APPROVED)
            & _project_q(query, "budget__project_id")
        )
        .values("cost_code_id")
        .annotate(budget=Sum("amount"), contingency=Sum("contingency"))
        .order_by()
    )
    commitment_rows = (  # пурсиши №2
        Commitment.objects.for_company_id(company_id)
        .filter(_project_q(query) & _cost_code_q(query))
        .exclude(status=Commitment.Status.CANCELLED)
        .values("cost_code_id")
        .annotate(current=Sum("current_amount"), released=Sum("released_amount"))
        .order_by()
    )
    cost_rows = (  # пурсиши №3
        ProjectCostTransaction.objects.for_company_id(company_id)
        .filter(
            _project_q(query)
            & _cost_code_q(query)
            & _window("transaction_date", query)
            & Q(status__in=LEDGER_STATUSES)
        )
        .values("cost_code_id", "basis")
        .annotate(total=Sum("amount"))
        .order_by()
    )

    budgets = {row["cost_code_id"]: row for row in budget_rows}
    commitments = {
        row["cost_code_id"]: money(row["current"]) - money(row["released"])
        for row in commitment_rows
    }
    costs: dict[Any, dict[str, Decimal]] = {}
    for row in cost_rows:
        bucket = costs.setdefault(
            row["cost_code_id"], {_BASIS.ACCRUAL: _ZERO, _BASIS.ACTUAL: _ZERO, _BASIS.CASH: _ZERO}
        )
        bucket[row["basis"]] = money(row["total"])

    code_ids = set(budgets) | set(commitments) | set(costs)
    names = _cost_code_names(query, code_ids)  # пурсиши №4

    rows: list[dict[str, Any]] = []
    for code_id in sorted(code_ids, key=lambda pk: (names.get(pk, {}).get("code", ""), str(pk))):
        info = names.get(code_id, {})
        budget_total = money((budgets.get(code_id) or {}).get("budget"))
        committed = commitments.get(code_id, _ZERO)
        cost = costs.get(code_id) or {}
        actual = cost.get(_BASIS.ACTUAL, _ZERO)
        # Дар сатҳи КОД танзими пешбинӣ вуҷуд надорад (``ProjectForecast`` ба
        # лоиҳа баста аст), бинобар ин усули базавӣ — ``budget_remaining``.
        numbers = forecast_numbers(current_budget=budget_total, actual=actual)
        rows.append(
            {
                "cost_code_id": str(code_id),
                "code": info.get("code", ""),
                "name": info.get("name", ""),
                "category_id": str(info["category_id"]) if info.get("category_id") else None,
                "budget": _money(budget_total),
                "contingency": _money((budgets.get(code_id) or {}).get("contingency")),
                "committed": _money(committed),
                "accrual": _money(cost.get(_BASIS.ACCRUAL, _ZERO)),
                "actual": _money(actual),
                "paid": _money(cost.get(_BASIS.CASH, _ZERO)),
                "etc": _money(numbers["etc"]),
                "eac": _money(numbers["eac"]),
                "vac": _money(numbers["vac"]),
                "variance_percent": _percent(numbers["vac"], budget_total),
            }
        )
    return rows


def project_analytics(query: AnalyticsQuery) -> dict[str, Any]:
    """``GET /finance/analytics/project/?project=<id>`` — як лоиҳа + кодҳо.

    БУҶЕТИ ПУРСИШ: 6 (сатри лоиҳа) + 4 (буриши код) = 10 СОБИТ.
    """
    rows = project_rows(query)
    summary = rows[0] if rows else None
    return {
        **_envelope(query),
        "project": summary,
        "totals": _totals(rows),
        "cost_codes": cost_code_breakdown(query),
    }


# =============================================================================
# 3. Буҷет аз рӯи код ва категория
# =============================================================================
def budget_analytics(query: AnalyticsQuery) -> dict[str, Any]:
    """``GET /finance/analytics/budget/`` — сатрҳои буҷети ТАСДИҚШУДА.

    БУҶЕТИ ПУРСИШ: 4 (буриши код) + 1 (категория) + 1 (сарлавҳаҳо) = 6.
    """
    company_id = query.company_id
    category_rows = list(
        BudgetLine.objects.for_company_id(company_id)
        .filter(
            _cost_code_q(query)
            & Q(budget__status=ProjectBudget.Status.APPROVED)
            & _project_q(query, "budget__project_id")
        )
        .values("category_id", "category__code", "category__name", "category__kind")
        .annotate(budget=Sum("amount"), contingency=Sum("contingency"), lines=Count("pk"))
        .order_by("category__code")
    )
    headers = list(
        ProjectBudget.objects.for_company_id(company_id)
        .filter(_project_q(query) & Q(status=ProjectBudget.Status.APPROVED))
        .values("pk", "project_id", "number", "version", "currency", "total_budget")
        .order_by("number")
    )
    codes = cost_code_breakdown(query)
    return {
        **_envelope(query),
        "budgets": [
            {
                "budget_id": str(row["pk"]),
                "project_id": str(row["project_id"]),
                "number": row["number"],
                "version": row["version"],
                "currency": row["currency"],
                "total_budget": _money(row["total_budget"]),
            }
            for row in headers
        ],
        "by_cost_code": codes,
        "by_category": [
            {
                "category_id": str(row["category_id"]) if row["category_id"] else None,
                "code": row["category__code"] or "",
                "name": row["category__name"] or "",
                "kind": row["category__kind"] or "",
                "lines": row["lines"],
                "budget": _money(row["budget"]),
                "contingency": _money(row["contingency"]),
            }
            for row in category_rows
        ],
    }


# =============================================================================
# 4. Ӯҳдадориҳо
# =============================================================================
def commitment_analytics(query: AnalyticsQuery) -> dict[str, Any]:
    """``GET /finance/analytics/commitments/`` — аз рӯи манбаъ ва ҳолат.

    БУҶЕТИ ПУРСИШ: 3 (ҷамъи умумӣ, буриши манбаъ, буриши ҳолат).
    """
    base = (
        Commitment.objects.for_company_id(query.company_id)
        .filter(_project_q(query) & _cost_code_q(query) & _window("committed_at__date", query))
        .exclude(status=Commitment.Status.CANCELLED)
    )
    totals = base.aggregate(
        count=Count("pk"),
        original=Sum("original_amount"),
        current=Sum("current_amount"),
        released=Sum("released_amount"),
    )
    by_source = list(
        base.values("source_type")
        .annotate(count=Count("pk"), current=Sum("current_amount"), released=Sum("released_amount"))
        .order_by("source_type")
    )
    by_status = list(
        base.values("status")
        .annotate(count=Count("pk"), current=Sum("current_amount"), released=Sum("released_amount"))
        .order_by("status")
    )

    def _row(row: dict[str, Any], key: str) -> dict[str, Any]:
        current = money(row["current"])
        released = money(row["released"])
        return {
            key: row[key],
            "count": row["count"],
            "current_amount": _money(current),
            "released_amount": _money(released),
            "open_amount": _money(current - released),
        }

    current_total = money(totals["current"])
    released_total = money(totals["released"])
    return {
        **_envelope(query),
        "count": totals["count"],
        "original_amount": _money(totals["original"]),
        "current_amount": _money(current_total),
        "released_amount": _money(released_total),
        "open_amount": _money(current_total - released_total),
        "by_source": [_row(row, "source_type") for row in by_source],
        "by_status": [_row(row, "status") for row in by_status],
    }


# =============================================================================
# 5. Хароҷоти воқеӣ
# =============================================================================
def actuals_analytics(query: AnalyticsQuery) -> dict[str, Any]:
    """``GET /finance/analytics/actuals/`` — аз рӯи коди хароҷот ва моҳ.

    Танҳо ченаки ``actual``: ин endpoint ба саволи «чӣ қадар воқеан харҷ шуд»
    ҷавоб медиҳад ва омехтани ``accrual``/``cash`` ҳамон ҳисоби дукаратаро
    бармегардонд. Ду ченаки дигар дар ``portfolio``/``project`` ҳастанд.

    БУҶЕТИ ПУРСИШ: 4 (ҷамъ, код, моҳ, номи кодҳо).
    """
    company_id = query.company_id
    base = ProjectCostTransaction.objects.for_company_id(company_id).filter(
        _project_q(query)
        & _cost_code_q(query)
        & _window("transaction_date", query)
        & Q(status__in=LEDGER_STATUSES)
        & Q(basis=_BASIS.ACTUAL)
    )
    totals = base.aggregate(count=Count("pk"), total=Sum("amount"))
    code_rows = list(
        base.values("cost_code_id").annotate(total=Sum("amount"), count=Count("pk")).order_by()
    )
    month_rows = list(
        base.annotate(month=TruncMonth("transaction_date"))
        .values("month")
        .annotate(total=Sum("amount"), count=Count("pk"))
        .order_by("month")
    )
    names = _cost_code_names(query, [row["cost_code_id"] for row in code_rows])
    return {
        **_envelope(query),
        "count": totals["count"],
        "total": _money(totals["total"]),
        "by_cost_code": [
            {
                "cost_code_id": str(row["cost_code_id"]),
                "code": names.get(row["cost_code_id"], {}).get("code", ""),
                "name": names.get(row["cost_code_id"], {}).get("name", ""),
                "count": row["count"],
                "total": _money(row["total"]),
            }
            for row in sorted(
                code_rows,
                key=lambda r: (
                    names.get(r["cost_code_id"], {}).get("code", ""),
                    str(r["cost_code_id"]),
                ),
            )
        ],
        "by_month": [
            {
                "month": _month_value(row["month"]),
                "count": row["count"],
                "total": _money(row["total"]),
            }
            for row in month_rows
        ],
    }


# =============================================================================
# 6. Ҳисобномаҳо
# =============================================================================
def invoice_analytics(query: AnalyticsQuery) -> dict[str, Any]:
    """``GET /finance/analytics/invoices/`` — ҳолат, мӯҳлатгузашта, қарз.

    ``overdue`` = ҳолати ПАРДОХТШАВАНДА (``PAYABLE_INVOICE_STATUSES``) +
    ``due_date`` -и гузашта + боқимондаи мусбат. ``disputed`` дар он рӯйхат
    нест — ҳисобномаи баҳсӣ то ҳалли баҳс пардохт намешавад ва «мӯҳлат гузашт»
    -и он қарори бизнес аст, на факти соат.

    БУҶЕТИ ПУРСИШ: 2 (ҷамъи умумӣ бо филтрҳо, буриши ҳолат).
    """
    base = VendorInvoice.objects.for_company_id(query.company_id).filter(
        _project_q(query) & _window("invoice_date", query)
    )
    approved = Q(status__in=APPROVED_INVOICE_STATUSES)
    payable = Q(status__in=PAYABLE_INVOICE_STATUSES)
    overdue = payable & Q(due_date__isnull=False, due_date__lt=query.today)
    totals = base.aggregate(
        count=Count("pk"),
        invoiced=Sum("total_amount", filter=approved),
        paid=Sum("paid_amount", filter=approved),
        unapproved=Count("pk", filter=Q(status__in=UNAPPROVED_INVOICE_STATUSES)),
        overdue_count=Count("pk", filter=overdue),
        overdue_total=Sum("total_amount", filter=overdue),
        overdue_paid=Sum("paid_amount", filter=overdue),
        without_po=Count("pk", filter=approved & Q(purchase_order__isnull=True)),
    )
    status_rows = list(
        base.values("status")
        .annotate(count=Count("pk"), total=Sum("total_amount"), paid=Sum("paid_amount"))
        .order_by("status")
    )
    invoiced = money(totals["invoiced"])
    paid = money(totals["paid"])
    overdue_total = money(totals["overdue_total"])
    overdue_paid = money(totals["overdue_paid"])
    return {
        **_envelope(query),
        "count": totals["count"],
        "invoiced": _money(invoiced),
        "paid": _money(paid),
        "outstanding": _money(invoiced - paid),
        "unapproved_count": totals["unapproved"],
        "overdue_count": totals["overdue_count"],
        "overdue_outstanding": _money(overdue_total - overdue_paid),
        "without_purchase_order": totals["without_po"],
        "by_status": [
            {
                "status": row["status"],
                "count": row["count"],
                "total": _money(row["total"]),
                "paid": _money(row["paid"]),
                "outstanding": _money(money(row["total"]) - money(row["paid"])),
            }
            for row in status_rows
        ],
    }


# =============================================================================
# 7. Ҷараёни пул
# =============================================================================
def cash_flow_analytics(query: AnalyticsQuery) -> dict[str, Any]:
    """``GET /finance/analytics/cash-flow/`` — моҳонаи портфел.

    Се сатри ҶУДО дар як тақвим:

    * ``invoiced`` — ҳисобномаҳои тасдиқшуда аз рӯи ``invoice_date``
      (ӯҳдадории пулии ба вуҷуд омада);
    * ``paid`` — пардохтҳои ``posted`` аз рӯи ``payment_date`` (пули воқеан
      рафта);
    * ``due`` — боқимондаи ҳисобномаҳо аз рӯи ``due_date`` (нақшаи хуруҷ).

    Онҳо ҲЕҶ ГОҲ ҷамъ намешаванд: як ҳисобномаи 10 000 дар ҳар се сатр пайдо
    мешавад ва ҷамъашон 30 000 медод.

    БУҶЕТИ ПУРСИШ: 3 (як group-by барои ҳар сатр).
    """
    company_id = query.company_id
    invoice_base = VendorInvoice.objects.for_company_id(company_id).filter(
        _project_q(query) & Q(status__in=APPROVED_INVOICE_STATUSES)
    )
    invoiced_rows = list(
        invoice_base.filter(_window("invoice_date", query))
        .annotate(month=TruncMonth("invoice_date"))
        .values("month")
        .annotate(total=Sum("total_amount"), count=Count("pk"))
        .order_by("month")
    )
    due_rows = list(
        invoice_base.filter(Q(due_date__isnull=False) & _window("due_date", query))
        .annotate(month=TruncMonth("due_date"))
        .values("month")
        .annotate(total=Sum("total_amount"), paid=Sum("paid_amount"))
        .order_by("month")
    )
    payment_rows = list(
        PaymentRecord.objects.for_company_id(company_id)
        .filter(
            _project_q(query)
            & _window("payment_date", query)
            & Q(status=PaymentRecord.Status.POSTED)
        )
        .annotate(month=TruncMonth("payment_date"))
        .values("month")
        .annotate(total=Sum("amount"), count=Count("pk"))
        .order_by("month")
    )

    buckets: dict[dt.date | None, dict[str, Any]] = {}

    def _bucket(month: Any) -> dict[str, Any]:
        key = _month_value(month)
        return buckets.setdefault(
            key,
            {
                "month": key,
                "invoiced": _ZERO,
                "invoices": 0,
                "due": _ZERO,
                "paid": _ZERO,
                "payments": 0,
            },
        )

    for row in invoiced_rows:
        bucket = _bucket(row["month"])
        bucket["invoiced"] = money(row["total"])
        bucket["invoices"] = row["count"]
    for row in due_rows:
        bucket = _bucket(row["month"])
        bucket["due"] = money(row["total"]) - money(row["paid"])
    for row in payment_rows:
        bucket = _bucket(row["month"])
        bucket["paid"] = money(row["total"])
        bucket["payments"] = row["count"]

    months = [
        {
            "month": bucket["month"],
            "invoiced": _money(bucket["invoiced"]),
            "invoices": bucket["invoices"],
            "due": _money(bucket["due"]),
            "paid": _money(bucket["paid"]),
            "payments": bucket["payments"],
        }
        for bucket in sorted(buckets.values(), key=lambda b: (b["month"] is None, b["month"]))
    ]
    return {
        **_envelope(query),
        "months": months,
        "invoiced": _money(sum((Decimal(m["invoiced"]) for m in months), _ZERO)),
        "due": _money(sum((Decimal(m["due"]) for m in months), _ZERO)),
        "paid": _money(sum((Decimal(m["paid"]) for m in months), _ZERO)),
    }


# =============================================================================
# 8. Тафовут
# =============================================================================
def variance_analytics(query: AnalyticsQuery) -> dict[str, Any]:
    """``GET /finance/analytics/variance/`` — лоиҳаҳо аз рӯи VAC (бадтарин аввал).

    БУҶЕТИ ПУРСИШ: 6 — ҳамон ``project_rows``; тартиб дар Python аст, зеро
    VAC дар база сутун надорад (он аз се ҷадвал ҳисоб мешавад).
    """
    rows = project_rows(query)
    ordered = sorted(rows, key=lambda row: (Decimal(row["vac"]), row["project_code"]))
    high_variance = [
        row
        for row in ordered
        if Decimal(row["current_budget"]) > _ZERO
        and abs(Decimal(row["vac"])) > HIGH_VARIANCE_THRESHOLD * Decimal(row["current_budget"])
    ]
    return {
        **_envelope(query),
        "threshold_percent": str((HIGH_VARIANCE_THRESHOLD * _HUNDRED).quantize(_MONEY_Q)),
        "totals": _totals(rows),
        "projects": ordered,
        "high_variance_projects": [row["project_id"] for row in high_variance],
    }


# =============================================================================
# 9. Фармоишҳои тағйирот
# =============================================================================
def change_order_analytics(query: AnalyticsQuery) -> dict[str, Any]:
    """``GET /finance/analytics/change-orders/`` — аз рӯи навъ ва ҳолат.

    БУҶЕТИ ПУРСИШ: 3 (ҷамъ, навъ, ҳолат).
    """
    base = ChangeOrder.objects.for_company_id(query.company_id).filter(
        _project_q(query) & _window("effective_date", query)
    )
    applied = Q(status=ChangeOrder.Status.IMPLEMENTED)
    # 【ЧАРО ``total_impact``, НА ``cost_impact``】 ``aggregate`` alias-ҳоро
    # ПАЙДАРПАЙ ҳал мекунад: alias-и ҳамноми майдон майдонро барои ифодаҳои
    # ояндаи ҳамон даъват мепӯшонад ва ``Sum('cost_impact')``-и дуюм бо
    # ``FieldError`` меафтад.
    totals = base.aggregate(
        count=Count("pk"),
        total_impact=Sum("cost_impact"),
        applied_count=Count("pk", filter=applied),
        applied_impact=Sum("cost_impact", filter=applied),
        schedule_impact=Sum("schedule_impact_days", filter=applied),
    )
    by_type = list(
        base.values("change_type")
        .annotate(count=Count("pk"), cost_impact=Sum("cost_impact"))
        .order_by("change_type")
    )
    by_status = list(
        base.values("status")
        .annotate(count=Count("pk"), cost_impact=Sum("cost_impact"))
        .order_by("status")
    )
    return {
        **_envelope(query),
        "count": totals["count"],
        "cost_impact": _money(totals["total_impact"]),
        "applied_count": totals["applied_count"],
        "applied_cost_impact": _money(totals["applied_impact"]),
        "applied_schedule_impact_days": totals["schedule_impact"] or 0,
        "by_type": [
            {
                "change_type": row["change_type"],
                "count": row["count"],
                "cost_impact": _money(row["cost_impact"]),
            }
            for row in by_type
        ],
        "by_status": [
            {
                "status": row["status"],
                "count": row["count"],
                "cost_impact": _money(row["cost_impact"]),
            }
            for row in by_status
        ],
    }


# =============================================================================
# 10. Огоҳиҳо
# =============================================================================
def _alert(code: str, severity: str, /, **fields: Any) -> dict[str, Any]:
    """``code``/``severity`` POSITIONAL-ONLY мебошанд.

    Вагарна ҳисоботе, ки майдони худаш ``code`` дорад (коди хароҷот), номи
    рӯйдодро бесадо иваз мекард — маҳз он хатое, ки ``mypy`` ин ҷо гирифт.
    """
    return {"code": code, "severity": severity, **fields}


def budget_alerts(query: AnalyticsQuery, rows: list[dict[str, Any]] | None = None) -> list[dict]:
    """``budget_overrun`` ва ``high_variance`` — аз ҳамон сатрҳои лоиҳа."""
    data = project_rows(query) if rows is None else rows
    out: list[dict[str, Any]] = []
    for row in data:
        current = Decimal(row["current_budget"])
        if current <= _ZERO:
            continue
        actual = Decimal(row["actual"])
        if actual > current:
            out.append(
                _alert(
                    ALERT_BUDGET_OVERRUN,
                    "critical",
                    project_id=row["project_id"],
                    project_name=row["project_name"],
                    budget_id=row["budget_id"],
                    current_budget=row["current_budget"],
                    actual=row["actual"],
                    overrun=_money(actual - current),
                    usage_percent=_percent(actual, current),
                )
            )
        vac = Decimal(row["vac"])
        if abs(vac) > HIGH_VARIANCE_THRESHOLD * current:
            out.append(
                _alert(
                    ALERT_HIGH_VARIANCE,
                    "warning",
                    project_id=row["project_id"],
                    project_name=row["project_name"],
                    budget_id=row["budget_id"],
                    current_budget=row["current_budget"],
                    eac=row["eac"],
                    vac=row["vac"],
                    variance_percent=row["variance_percent"],
                )
            )
    return out


def budget_threshold_rows(query: AnalyticsQuery, *, threshold: Decimal | None = None) -> list[dict]:
    """Лоиҳаҳое, ки истифодаи буҷеташон аз ҳад гузашт — барои Celery ва alert.

    «Истифода» = ``actual / current_budget``. Ӯҳдадорӣ дохил НЕСТ: он ҳанӯз
    хароҷот нашудааст ва ҳушдори «буҷет тамом шуд» аз рӯи ваъда дурӯғи мусбат
    медод (фармоиш метавонад бекор шавад). Хатари ваъда дар ``high_variance``
    ва ``commitment_beyond_budget`` дида мешавад.
    """
    limit = BUDGET_WARNING_THRESHOLD if threshold is None else threshold
    out: list[dict[str, Any]] = []
    for row in project_rows(query):
        current = Decimal(row["current_budget"])
        if current <= _ZERO:
            continue
        actual = Decimal(row["actual"])
        if actual >= limit * current:
            out.append(
                {
                    **row,
                    "threshold_percent": str((limit * _HUNDRED).quantize(_MONEY_Q)),
                    "usage_percent": _percent(actual, current),
                }
            )
    return out


def invoice_alerts(query: AnalyticsQuery) -> list[dict[str, Any]]:
    """``overdue_invoice``, ``unapproved_invoice``, ``invoice_without_po``.

    БУҶЕТИ ПУРСИШ: 3 (як пурсиш барои ҳар навъ, ҳамааш ``values``-и маҳдуд).
    """
    base = VendorInvoice.objects.for_company_id(query.company_id).filter(_project_q(query))
    out: list[dict[str, Any]] = []
    for row in (
        base.filter(
            Q(status__in=PAYABLE_INVOICE_STATUSES)
            & Q(due_date__isnull=False, due_date__lt=query.today)
        )
        .values("pk", "project_id", "number", "due_date", "total_amount", "paid_amount", "status")
        .order_by("due_date", "number")
    ):
        outstanding = money(row["total_amount"]) - money(row["paid_amount"])
        if outstanding <= _ZERO:
            continue
        out.append(
            _alert(
                ALERT_OVERDUE_INVOICE,
                "critical",
                invoice_id=str(row["pk"]),
                project_id=str(row["project_id"]) if row["project_id"] else None,
                number=row["number"],
                status=row["status"],
                due_date=row["due_date"],
                days_overdue=(query.today - row["due_date"]).days,
                outstanding=_money(outstanding),
            )
        )
    for row in (
        base.filter(status__in=UNAPPROVED_INVOICE_STATUSES)
        .values("pk", "project_id", "number", "invoice_date", "total_amount", "status")
        .order_by("invoice_date", "number")
    ):
        out.append(
            _alert(
                ALERT_UNAPPROVED_INVOICE,
                "warning",
                invoice_id=str(row["pk"]),
                project_id=str(row["project_id"]) if row["project_id"] else None,
                number=row["number"],
                status=row["status"],
                invoice_date=row["invoice_date"],
                total_amount=_money(row["total_amount"]),
                days_waiting=(query.today - row["invoice_date"]).days,
            )
        )
    for row in (
        base.filter(
            Q(status__in=APPROVED_INVOICE_STATUSES)
            & Q(purchase_order__isnull=True)
            & Q(contract__isnull=True)
        )
        .values("pk", "project_id", "number", "invoice_date", "total_amount", "status")
        .order_by("invoice_date", "number")
    ):
        out.append(
            _alert(
                ALERT_INVOICE_WITHOUT_PO,
                "info",
                invoice_id=str(row["pk"]),
                project_id=str(row["project_id"]) if row["project_id"] else None,
                number=row["number"],
                status=row["status"],
                invoice_date=row["invoice_date"],
                total_amount=_money(row["total_amount"]),
            )
        )
    return out


def purchase_order_alerts(query: AnalyticsQuery) -> list[dict[str, Any]]:
    """``po_without_receipt`` — фармоиши содиршуда бе ҳеҷ қабули мол.

    ``Exists`` -и subquery, на ``annotate(Count)``: шумориши сатрҳои GRN
    ҳамон натиҷаро медиҳад, вале базаро маҷбур мекунад ҳамаи сатрҳоро бихонад.
    БУҶЕТИ ПУРСИШ: 1.
    """
    from apps.procurement.models_orders import PurchaseOrder
    from apps.warehouse.models_receiving import GoodsReceipt

    receipts = GoodsReceipt.objects.filter(
        company_id=query.company_id, order_id=OuterRef("pk")
    ).exclude(status=GoodsReceipt.Status.REJECTED)
    rows = (
        PurchaseOrder.objects.for_company_id(query.company_id)
        .filter(
            _project_q(query)
            & Q(
                status__in=(
                    PurchaseOrder.Status.ISSUED,
                    PurchaseOrder.Status.PARTIALLY_DELIVERED,
                )
            )
        )
        .annotate(has_receipt=Exists(receipts))
        .filter(has_receipt=False)
        .values("pk", "project_id", "number", "status", "total_amount", "issued_at")
        .order_by("number")
    )
    return [
        _alert(
            ALERT_PO_WITHOUT_RECEIPT,
            "warning",
            purchase_order_id=str(row["pk"]),
            project_id=str(row["project_id"]) if row["project_id"] else None,
            number=row["number"],
            status=row["status"],
            total_amount=_money(row["total_amount"]),
            issued_at=row["issued_at"],
        )
        for row in rows
    ]


def commitment_alerts(query: AnalyticsQuery) -> list[dict[str, Any]]:
    """``commitment_beyond_budget`` — ӯҳдадории кушода аз сатри буҷет зиёд.

    Муқоиса дар сатҳи ``(лоиҳа, коди хароҷот)`` меравад: маҳз ҳамон ҷоест, ки
    буҷет ваъда медиҳад ва ӯҳдадорӣ онро мехӯрад. БУҶЕТИ ПУРСИШ: 3.
    """
    company_id = query.company_id
    budget_map = {
        (row["budget__project_id"], row["cost_code_id"]): money(row["budget"])
        for row in BudgetLine.objects.for_company_id(company_id)
        .filter(
            _cost_code_q(query)
            & Q(budget__status=ProjectBudget.Status.APPROVED)
            & _project_q(query, "budget__project_id")
        )
        .values("budget__project_id", "cost_code_id")
        .annotate(budget=Sum("amount"))
        .order_by()
    }
    rows = (
        Commitment.objects.for_company_id(company_id)
        .filter(_project_q(query) & _cost_code_q(query))
        .exclude(status=Commitment.Status.CANCELLED)
        .values("project_id", "cost_code_id")
        .annotate(current=Sum("current_amount"), released=Sum("released_amount"))
        .order_by()
    )
    pairs = [
        (row["project_id"], row["cost_code_id"], money(row["current"]) - money(row["released"]))
        for row in rows
    ]
    names = _cost_code_names(query, [pair[1] for pair in pairs])
    out: list[dict[str, Any]] = []
    for project_id, code_id, open_amount in sorted(
        pairs, key=lambda p: (str(p[0]), names.get(p[1], {}).get("code", ""))
    ):
        budget = budget_map.get((project_id, code_id), _ZERO)
        if open_amount <= budget:
            continue
        out.append(
            _alert(
                ALERT_COMMITMENT_BEYOND_BUDGET,
                "critical",
                project_id=str(project_id),
                cost_code_id=str(code_id),
                cost_code=names.get(code_id, {}).get("code", ""),
                budget=_money(budget),
                committed=_money(open_amount),
                excess=_money(open_amount - budget),
            )
        )
    return out


def unallocated_cost_alerts(query: AnalyticsQuery) -> list[dict[str, Any]]:
    """``unallocated_cost`` — қисми ledger, ки ба кодҳо тақсим нашудааст.

    Ҷамъ дар сатҳи лоиҳа аст, на ҳар транзаксия: рӯйхати ҳазор сатр ба
    dashboard намеравад, вале «дар ин лоиҳа X сомонӣ бе соҳиб мондааст»
    маҳз ҳамон чизест, ки муҳосиб бояд бубинад. БУҶЕТИ ПУРСИШ: 2.

    ***ЧАРО ФИЛТРИ ``ALLOCATABLE_BASES``***

    То ин ислоҳ ҷамъ ҲАМАИ ченакҳоро мегирифт ва як хариди воқеӣ се бор ба
    он меафтод: як бор ҳамчун ``accrual`` (қабули мол), як бор ҳамчун
    ``actual`` (ҳисобнома) ва як бор ҳамчун ``cash`` (пардохт). Корти огоҳӣ
    се баробар варам мекард — дар маълумоти зинда 495 500 = 61 500 + 328 000
    + 106 000. Тақсим танҳо ба ченакҳои ХАРОҶОТ маъно дорад.
    """
    company_id = query.company_id
    ledger = (
        ProjectCostTransaction.objects.for_company_id(company_id)
        .filter(
            _project_q(query)
            & _window("transaction_date", query)
            & Q(status__in=LEDGER_STATUSES)
            & Q(basis__in=ALLOCATABLE_BASES)
        )
        .values("project_id")
        .annotate(total=Sum("amount"))
        .order_by()
    )
    allocated = {
        row["transaction__project_id"]: money(row["total"])
        for row in CostAllocation.objects.for_company_id(company_id)
        .filter(
            _project_q(query, "transaction__project_id")
            & _window("transaction__transaction_date", query)
            & Q(transaction__status__in=LEDGER_STATUSES)
            & Q(transaction__basis__in=ALLOCATABLE_BASES)
        )
        .values("transaction__project_id")
        .annotate(total=Sum("amount"))
        .order_by()
    }
    out: list[dict[str, Any]] = []
    for row in ledger:
        project_id = row["project_id"]
        rest = money(row["total"]) - allocated.get(project_id, _ZERO)
        if rest <= _ZERO:
            continue
        out.append(
            _alert(
                ALERT_UNALLOCATED_COST,
                "info",
                project_id=str(project_id),
                unallocated=_money(rest),
                ledger_total=_money(row["total"]),
            )
        )
    return sorted(out, key=lambda row: row["project_id"])


def contract_alerts(query: AnalyticsQuery) -> list[dict[str, Any]]:
    """``contract_nearing_limit`` — ҳисобномаҳо аз 90%-и маблағи шартнома.

    БУҶЕТИ ПУРСИШ: 2 (шартномаҳо, ҷамъи ҳисобномаҳо аз рӯи шартнома).
    """
    company_id = query.company_id
    invoiced = {
        row["contract_id"]: money(row["total"])
        for row in VendorInvoice.objects.for_company_id(company_id)
        .filter(Q(contract__isnull=False) & Q(status__in=APPROVED_INVOICE_STATUSES))
        .values("contract_id")
        .annotate(total=Sum("total_amount"))
        .order_by()
    }
    rows = (
        ProjectContract.objects.for_company_id(company_id)
        .filter(_project_q(query) & Q(status__in=LIVE_CONTRACT_STATUSES))
        .values("pk", "project_id", "number", "title", "status", "current_value", "currency")
        .order_by("number")
    )
    out: list[dict[str, Any]] = []
    for row in rows:
        value = money(row["current_value"])
        used = invoiced.get(row["pk"], _ZERO)
        if value <= _ZERO or used < CONTRACT_LIMIT_THRESHOLD * value:
            continue
        out.append(
            _alert(
                ALERT_CONTRACT_NEARING_LIMIT,
                "critical" if used > value else "warning",
                contract_id=str(row["pk"]),
                project_id=str(row["project_id"]),
                number=row["number"],
                status=row["status"],
                currency=row["currency"],
                current_value=_money(value),
                invoiced=_money(used),
                usage_percent=_percent(used, value),
            )
        )
    return out


def alerts(query: AnalyticsQuery) -> dict[str, Any]:
    """``GET /finance/analytics/alerts/`` — ҳамаи нӯҳ навъи огоҳӣ дар як ҷавоб.

    БУҶЕТИ ПУРСИШ: 6 (сатрҳои лоиҳа) + 3 + 1 + 3 + 2 + 2 = 17 СОБИТ.
    """
    rows = project_rows(query)
    collected = [
        *budget_alerts(query, rows),
        *invoice_alerts(query),
        *purchase_order_alerts(query),
        *commitment_alerts(query),
        *unallocated_cost_alerts(query),
        *contract_alerts(query),
    ]
    by_code = dict.fromkeys(ALERT_CODES, 0)
    for row in collected:
        by_code[row["code"]] = by_code.get(row["code"], 0) + 1
    return {
        **_envelope(query),
        "count": len(collected),
        "by_code": by_code,
        "alerts": collected,
    }


__all__ = [
    "AGGREGATABLE_ETC_METHODS",
    "ALERT_BUDGET_OVERRUN",
    "ALERT_CODES",
    "ALERT_COMMITMENT_BEYOND_BUDGET",
    "ALERT_CONTRACT_NEARING_LIMIT",
    "ALERT_HIGH_VARIANCE",
    "ALERT_INVOICE_WITHOUT_PO",
    "ALERT_OVERDUE_INVOICE",
    "ALERT_PO_WITHOUT_RECEIPT",
    "ALERT_UNALLOCATED_COST",
    "ALERT_UNAPPROVED_INVOICE",
    "BUDGET_WARNING_THRESHOLD",
    "CACHE_TTL",
    "CACHE_VERSION",
    "CONTRACT_LIMIT_THRESHOLD",
    "HIGH_VARIANCE_THRESHOLD",
    "PORTFOLIO_PROJECT_STATUSES",
    "UNAPPROVED_INVOICE_STATUSES",
    "VIEW_PERMISSION",
    "AnalyticsQuery",
    "actuals_analytics",
    "alerts",
    "budget_alerts",
    "budget_analytics",
    "budget_threshold_rows",
    "build_query",
    "cash_flow_analytics",
    "change_order_analytics",
    "commitment_alerts",
    "commitment_analytics",
    "contract_alerts",
    "cost_code_breakdown",
    "filters_echo",
    "forecast_numbers",
    "invoice_alerts",
    "invoice_analytics",
    "money",
    "portfolio",
    "portfolio_cache_key",
    "project_analytics",
    "project_rows",
    "purchase_order_alerts",
    "to_decimal",
    "unallocated_cost_alerts",
    "variance_analytics",
]
