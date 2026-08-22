"""Ҳисоботҳои содиротии молия (Phase 7.9) — CSV ва XLSX.

*** ЧАРО СИНХРОН, НА JOB-и CELERY (фарқ аз ``apps/crm/services_exports``) ***

Содироти CRM метавонад садҳо ҳазор контактро дар бар гирад ва бинобар ин job,
файли хусусӣ ва URL-и имзошуда дорад. Ҳисоботи молиявӣ бошад ҳамеша БУРИШИ
МАҲДУД аст (як лоиҳа, як давра, як реестр) ва муҳосиб онро мисли ҳар саҳифаи
дигар — фавран — интизор аст. Ҷадвали ҷудои job барои ҳазор сатр
инфрасохтори иловагӣ мебуд, ки ҳеҷ саволро ҳал намекунад. Ҳадди сатр
(``FINANCE_REPORT_MAX_ROWS``) маҳз барои он аст, ки «синхрон» ба «тамоми
базаро дар як дархост» табдил наёбад.

*** ЧАРО ТАВЛИДКУНАНДАИ ФАЙЛ АЗ ``apps/crm/services_exports`` ГИРИФТА МЕШАВАД ***

``sanitize_export_cell``/``render_cell``/``generate_csv``/``generate_xlsx``
ҳимояи formula injection ва BOM-и Excel-ро дар бар мегиранд ва дар Phase 4
бо тест мустаҳкам шудаанд. Нусхабардорӣ маънои ду ҳақиқат дошт: илова кардани
пешванди хатарноки нав (масалан ``\\t``) танҳо дар як нусха мемонд. Ҳамон
далеле, ки ``services_budget`` ``properties.import_units.sanitize_cell``-ро
reuse мекунад.

*** FORMULA INJECTION (ҳатмӣ) ***

Ҳар қимати МАТНӢ, ки бо ``=``, ``+``, ``-``, ``@``, TAB ё CR сар мешавад, бо
апостроф-пешванд безарар мешавад. Рақам/сана/UUID-е, ки худи мо аз
``Decimal``/``date`` месозем, даст намехӯранд — вагарна ``-500.00`` ба матн
табдил меёфт ва ҷамъи Excel мешикаст. Номи таъминкунанда, тавсифи сатр ва
эзоҳ маҳз ҳамон майдонҳоеанд, ки корбар менависад ва аз ҳамин ҷо ба ҷадвали
муҳосиб мераванд.

*** РАҚАМҲО АЗ КУҶО МЕОЯНД ***

Ҳисоботҳои ҳосилавӣ (``budget_vs_actual``, ``cost_code_summary``,
``cash_flow_forecast``) АЗ ``services_analytics`` мехонанд, на аз пурсиши
худӣ: «файли Excel» ва «графики dashboard» набояд ду рақами гуногун диҳанд.
Реестрҳо (шартнома, ҳисобнома, пардохт…) бошад рӯйхати ҳуҷҷатҳоянд ва
мустақим аз модел меоянд.
"""

from __future__ import annotations

from collections.abc import Callable, Iterator, Sequence
from dataclasses import dataclass
from typing import Any

from django.conf import settings as django_settings
from django.db.models import Q

from apps.common import exceptions as err
from apps.crm.services_exports import (
    generate_csv,
    generate_xlsx,
    render_cell,
    sanitize_export_cell,
)

from . import services_analytics as analytics
from .models_budget import BudgetLine
from .models_change_order import ChangeOrder
from .models_contract import Commitment, ProjectContract
from .models_cost import LEDGER_STATUSES, ProjectCostTransaction
from .models_invoice import PaymentRecord, VendorInvoice
from .services_payment import mask_reference

#: Иҷозати ЯГОНАИ содироти молиявӣ (реестри permissions онро аллакай дорад).
EXPORT_PERMISSION = "finance.export"

#: Форматҳои дастгиришаванда.
FORMAT_CSV = "csv"
FORMAT_XLSX = "xlsx"
FORMATS: tuple[str, ...] = (FORMAT_CSV, FORMAT_XLSX)

CONTENT_TYPES: dict[str, str] = {
    FORMAT_CSV: "text/csv",
    FORMAT_XLSX: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}


def max_rows() -> int:
    """Ҳадди сатрҳои як ҳисобот — муҳофиз аз «тамоми база дар як дархост»."""
    return int(getattr(django_settings, "FINANCE_REPORT_MAX_ROWS", 50_000))


# =============================================================================
# Тавсифи ҳисобот
# =============================================================================
Row = Sequence[Any]


@dataclass(frozen=True)
class ReportSpec:
    """Як ҳисобот: сарлавҳаҳо + созандаи сатрҳо.

    ``build`` ``AnalyticsQuery`` мегирад ва сатрҳои ХОМ (Decimal, date, str)
    медиҳад — безараргардонӣ ЯК БОР дар ``build_report`` мешавад, то ҳеҷ
    ҳисоботи нав онро фаромӯш карда натавонад.
    """

    slug: str
    title: str
    headers: tuple[str, ...]
    build: Callable[[analytics.AnalyticsQuery], Iterator[Row]]


def _project_q(query: analytics.AnalyticsQuery, field: str = "project_id") -> Q:
    """Ҳамон шарти ``services_analytics`` — филтри ``?project=`` ВА ДОИРА.

    *** ЧАРО ДЕЛЕГАТСИЯ, НА НУСХА ***

    Пештар ин ҷо нусхаи мустақил меистод ва танҳо ``?project=``-ро мефаҳмид.
    Вақте ки ба analytics доираи лоиҳа илова шуд, нусхаи ин ҷо ҲАМОН тавр
    мемонд — яъне ҳамон рақамҳое, ки dashboard пинҳон мекунад, аз файли
    CSV мебаромаданд. Содирот дари фарохтарини маълумот аст ва бояд АЙНАН
    ҳамон шартро гирад, ки экран.
    """
    return analytics._project_q(query, field)


def _cost_code_q(query: analytics.AnalyticsQuery, field: str = "cost_code_id") -> Q:
    return Q(**{field: query.cost_code_id}) if query.cost_code_id is not None else Q()


def _window(field: str, query: analytics.AnalyticsQuery) -> Q:
    condition = Q()
    if query.date_from is not None:
        condition &= Q(**{f"{field}__gte": query.date_from})
    if query.date_to is not None:
        condition &= Q(**{f"{field}__lte": query.date_to})
    return condition


# =============================================================================
# 1. Буҷети лоиҳа
# =============================================================================
def _project_budget_rows(query: analytics.AnalyticsQuery) -> Iterator[Row]:
    rows = (
        BudgetLine.objects.for_company_id(query.company_id)
        .filter(_cost_code_q(query) & _project_q(query, "budget__project_id"))
        .values(
            "budget__project__code",
            "budget__number",
            "budget__version",
            "budget__status",
            "budget__currency",
            "cost_code__code",
            "cost_code__name",
            "category__code",
            "description",
            "quantity",
            "unit",
            "unit_rate",
            "amount",
            "contingency",
            "source",
        )
        .order_by("budget__number", "cost_code__code", "pk")
    )
    for row in rows:
        yield [
            row["budget__project__code"],
            row["budget__number"],
            row["budget__version"],
            row["budget__status"],
            row["budget__currency"],
            row["cost_code__code"],
            row["cost_code__name"],
            row["category__code"] or "",
            row["description"],
            row["quantity"],
            row["unit"],
            row["unit_rate"],
            row["amount"],
            row["contingency"],
            row["source"],
        ]


# =============================================================================
# 2. План-факт (аз ``services_analytics``)
# =============================================================================
def _budget_vs_actual_rows(query: analytics.AnalyticsQuery) -> Iterator[Row]:
    for row in analytics.project_rows(query):
        yield [
            row["project_code"],
            row["project_name"],
            row["currency"],
            row["total_budget"],
            row["approved_changes"],
            row["current_budget"],
            row["committed"],
            row["accrual"],
            row["actual"],
            row["paid"],
            row["invoiced"],
            row["invoice_paid"],
            row["etc"],
            row["eac"],
            row["vac"],
            row["variance_percent"],
            row["effective_etc_method"],
        ]


# =============================================================================
# 3. Реестри ӯҳдадорӣ
# =============================================================================
def _commitment_register_rows(query: analytics.AnalyticsQuery) -> Iterator[Row]:
    rows = (
        Commitment.objects.for_company_id(query.company_id)
        .filter(_project_q(query) & _cost_code_q(query) & _window("committed_at__date", query))
        .values(
            "project__code",
            "cost_code__code",
            "cost_code__name",
            "source_type",
            "source_id",
            "status",
            "currency",
            "original_amount",
            "current_amount",
            "released_amount",
            "committed_at",
        )
        .order_by("committed_at", "pk")
    )
    for row in rows:
        current = analytics.money(row["current_amount"])
        released = analytics.money(row["released_amount"])
        yield [
            row["project__code"],
            row["cost_code__code"],
            row["cost_code__name"],
            row["source_type"],
            row["source_id"],
            row["status"],
            row["currency"],
            row["original_amount"],
            current,
            released,
            current - released,
            row["committed_at"],
        ]


# =============================================================================
# 4. Реестри шартнома
# =============================================================================
def _contract_register_rows(query: analytics.AnalyticsQuery) -> Iterator[Row]:
    rows = (
        ProjectContract.objects.for_company_id(query.company_id)
        .filter(_project_q(query) & _window("start_date", query))
        .values(
            "project__code",
            "number",
            "contract_number",
            "title",
            "contract_type",
            "status",
            "counterparty_supplier__legal_name",
            "counterparty_name",
            "currency",
            "original_value",
            "current_value",
            "retention_percent",
            "start_date",
            "end_date",
        )
        .order_by("number")
    )
    for row in rows:
        yield [
            row["project__code"],
            row["number"],
            row["contract_number"],
            row["title"],
            row["contract_type"],
            row["status"],
            row["counterparty_supplier__legal_name"] or row["counterparty_name"],
            row["currency"],
            row["original_value"],
            row["current_value"],
            row["retention_percent"],
            row["start_date"],
            row["end_date"],
        ]


# =============================================================================
# 5. Реестри ҳисобнома
# =============================================================================
def _invoice_register_rows(query: analytics.AnalyticsQuery) -> Iterator[Row]:
    rows = (
        VendorInvoice.objects.for_company_id(query.company_id)
        .filter(_project_q(query) & _window("invoice_date", query))
        .values(
            "project__code",
            "number",
            "invoice_number",
            "supplier__legal_name",
            "counterparty_name",
            "contract__number",
            "purchase_order__number",
            "status",
            "match_status",
            "currency",
            "subtotal",
            "tax_amount",
            "discount_amount",
            "total_amount",
            "paid_amount",
            "invoice_date",
            "due_date",
        )
        .order_by("invoice_date", "number")
    )
    for row in rows:
        total = analytics.money(row["total_amount"])
        paid = analytics.money(row["paid_amount"])
        yield [
            row["project__code"] or "",
            row["number"],
            row["invoice_number"],
            row["supplier__legal_name"] or row["counterparty_name"],
            row["contract__number"] or "",
            row["purchase_order__number"] or "",
            row["status"],
            row["match_status"],
            row["currency"],
            row["subtotal"],
            row["tax_amount"],
            row["discount_amount"],
            total,
            paid,
            total - paid,
            row["invoice_date"],
            row["due_date"],
        ]


# =============================================================================
# 6. Реестри пардохт
# =============================================================================
def _payment_register_rows(query: analytics.AnalyticsQuery) -> Iterator[Row]:
    """``payment_reference`` НИҚОБ мешавад — ҳамон қоидаи ``_audit``-и пардохт.

    Рақами пурраи супоришномаи бонкӣ реквизити ҳисоби ширкат аст; файли
    содирот аз худи саҳифа осонтар паҳн мешавад, бинобар ин ин ҷо ҳам ҳамон
    ниқоб амал мекунад.
    """
    rows = (
        PaymentRecord.objects.for_company_id(query.company_id)
        .filter(_project_q(query) & _window("payment_date", query))
        .values(
            "project__code",
            "number",
            "payment_reference",
            "supplier__legal_name",
            "counterparty_name",
            "invoice__number",
            "status",
            "method",
            "currency",
            "amount",
            "payment_date",
        )
        .order_by("payment_date", "number")
    )
    for row in rows:
        yield [
            row["project__code"] or "",
            row["number"],
            mask_reference(row["payment_reference"]),
            row["supplier__legal_name"] or row["counterparty_name"],
            row["invoice__number"] or "",
            row["status"],
            row["method"],
            row["currency"],
            row["amount"],
            row["payment_date"],
        ]


# =============================================================================
# 7. Ҳисоботи хароҷот
# =============================================================================
def _cost_report_rows(query: analytics.AnalyticsQuery) -> Iterator[Row]:
    """Ҳамаи СЕ ченак дар як файл, вале дар сутуни ``basis`` — ҷудо.

    Ҷамъи содиротро худи Excel мекунад ва бе ин сутун корбар се ченакро
    ҷамъ мекард (ҳамон ҳисоби дукарата, ниг. ``models_cost``).
    """
    rows = (
        ProjectCostTransaction.objects.for_company_id(query.company_id)
        .filter(
            _project_q(query)
            & _cost_code_q(query)
            & _window("transaction_date", query)
            & Q(status__in=LEDGER_STATUSES)
        )
        .values(
            "project__code",
            "cost_code__code",
            "cost_code__name",
            "category__code",
            "basis",
            "status",
            "source_type",
            "source_id",
            "transaction_date",
            "currency",
            "amount",
            "quantity",
            "description",
        )
        .order_by("transaction_date", "pk")
    )
    for row in rows:
        yield [
            row["project__code"],
            row["cost_code__code"],
            row["cost_code__name"],
            row["category__code"] or "",
            row["basis"],
            row["status"],
            row["source_type"],
            row["source_id"],
            row["transaction_date"],
            row["currency"],
            row["amount"],
            row["quantity"],
            row["description"],
        ]


# =============================================================================
# 8. Журнали фармоиши тағйирот
# =============================================================================
def _change_order_log_rows(query: analytics.AnalyticsQuery) -> Iterator[Row]:
    rows = (
        ChangeOrder.objects.for_company_id(query.company_id)
        .filter(_project_q(query) & _window("effective_date", query))
        .values(
            "project__code",
            "number",
            "title",
            "change_type",
            "status",
            "contract__number",
            "currency",
            "cost_impact",
            "schedule_impact_days",
            "effective_date",
            "applied_at",
        )
        .order_by("number")
    )
    for row in rows:
        yield [
            row["project__code"],
            row["number"],
            row["title"],
            row["change_type"],
            row["status"],
            row["contract__number"] or "",
            row["currency"],
            row["cost_impact"],
            row["schedule_impact_days"],
            row["effective_date"],
            row["applied_at"],
        ]


# =============================================================================
# 9. Пешбинии ҷараёни пул (аз ``services_analytics``)
# =============================================================================
def _cash_flow_forecast_rows(query: analytics.AnalyticsQuery) -> Iterator[Row]:
    data = analytics.cash_flow_analytics(query)
    for row in data["months"]:
        yield [
            row["month"],
            row["invoices"],
            row["invoiced"],
            row["due"],
            row["payments"],
            row["paid"],
        ]


# =============================================================================
# 10. Ҷамъбасти коди хароҷот (аз ``services_analytics``)
# =============================================================================
def _cost_code_summary_rows(query: analytics.AnalyticsQuery) -> Iterator[Row]:
    for row in analytics.cost_code_breakdown(query):
        yield [
            row["code"],
            row["name"],
            row["budget"],
            row["contingency"],
            row["committed"],
            row["accrual"],
            row["actual"],
            row["paid"],
            row["etc"],
            row["eac"],
            row["vac"],
            row["variance_percent"],
        ]


# =============================================================================
# Реестри ҳисоботҳо — манбаи ЯГОНАИ ҳақиқат барои view ва тест
# =============================================================================
REPORTS: dict[str, ReportSpec] = {
    spec.slug: spec
    for spec in (
        ReportSpec(
            slug="project_budget",
            title="Буҷети лоиҳа",
            headers=(
                "project_code",
                "budget_number",
                "version",
                "budget_status",
                "currency",
                "cost_code",
                "cost_code_name",
                "category",
                "description",
                "quantity",
                "unit",
                "unit_rate",
                "amount",
                "contingency",
                "source",
            ),
            build=_project_budget_rows,
        ),
        ReportSpec(
            slug="budget_vs_actual",
            title="План-факт",
            headers=(
                "project_code",
                "project_name",
                "currency",
                "total_budget",
                "approved_changes",
                "current_budget",
                "committed",
                "accrual",
                "actual",
                "paid",
                "invoiced",
                "invoice_paid",
                "etc",
                "eac",
                "vac",
                "variance_percent",
                "etc_method",
            ),
            build=_budget_vs_actual_rows,
        ),
        ReportSpec(
            slug="commitment_register",
            title="Реестри ӯҳдадорӣ",
            headers=(
                "project_code",
                "cost_code",
                "cost_code_name",
                "source_type",
                "source_id",
                "status",
                "currency",
                "original_amount",
                "current_amount",
                "released_amount",
                "open_amount",
                "committed_at",
            ),
            build=_commitment_register_rows,
        ),
        ReportSpec(
            slug="contract_register",
            title="Реестри шартнома",
            headers=(
                "project_code",
                "number",
                "contract_number",
                "title",
                "contract_type",
                "status",
                "counterparty",
                "currency",
                "original_value",
                "current_value",
                "retention_percent",
                "start_date",
                "end_date",
            ),
            build=_contract_register_rows,
        ),
        ReportSpec(
            slug="invoice_register",
            title="Реестри ҳисобнома",
            headers=(
                "project_code",
                "number",
                "invoice_number",
                "counterparty",
                "contract_number",
                "purchase_order_number",
                "status",
                "match_status",
                "currency",
                "subtotal",
                "tax_amount",
                "discount_amount",
                "total_amount",
                "paid_amount",
                "outstanding_amount",
                "invoice_date",
                "due_date",
            ),
            build=_invoice_register_rows,
        ),
        ReportSpec(
            slug="payment_register",
            title="Реестри пардохт",
            headers=(
                "project_code",
                "number",
                "payment_reference",
                "counterparty",
                "invoice_number",
                "status",
                "method",
                "currency",
                "amount",
                "payment_date",
            ),
            build=_payment_register_rows,
        ),
        ReportSpec(
            slug="cost_report",
            title="Ҳисоботи хароҷот",
            headers=(
                "project_code",
                "cost_code",
                "cost_code_name",
                "category",
                "basis",
                "status",
                "source_type",
                "source_id",
                "transaction_date",
                "currency",
                "amount",
                "quantity",
                "description",
            ),
            build=_cost_report_rows,
        ),
        ReportSpec(
            slug="change_order_log",
            title="Журнали фармоиши тағйирот",
            headers=(
                "project_code",
                "number",
                "title",
                "change_type",
                "status",
                "contract_number",
                "currency",
                "cost_impact",
                "schedule_impact_days",
                "effective_date",
                "applied_at",
            ),
            build=_change_order_log_rows,
        ),
        ReportSpec(
            slug="cash_flow_forecast",
            title="Пешбинии ҷараёни пул",
            headers=("month", "invoices", "invoiced", "due", "payments", "paid"),
            build=_cash_flow_forecast_rows,
        ),
        ReportSpec(
            slug="cost_code_summary",
            title="Ҷамъбасти коди хароҷот",
            headers=(
                "cost_code",
                "cost_code_name",
                "budget",
                "contingency",
                "committed",
                "accrual",
                "actual",
                "paid",
                "etc",
                "eac",
                "vac",
                "variance_percent",
            ),
            build=_cost_code_summary_rows,
        ),
    )
}

REPORT_SLUGS: tuple[str, ...] = tuple(REPORTS)


def report_catalog() -> list[dict[str, Any]]:
    """Рӯйхати ҳисоботҳо барои клиент — ном, сарлавҳа ва сутунҳо."""
    return [
        {"slug": spec.slug, "title": spec.title, "columns": list(spec.headers)}
        for spec in REPORTS.values()
    ]


# =============================================================================
# Тавлид
# =============================================================================
def resolve_report(slug: str) -> ReportSpec:
    spec = REPORTS.get(slug)
    if spec is None:
        raise err.NotFound(details={"slug": slug, "allowed": list(REPORT_SLUGS)})
    return spec


def resolve_format(value: str | None) -> str:
    fmt = (value or FORMAT_CSV).strip().lower()
    if fmt not in FORMATS:
        raise err.ValidationError(
            "Формати ҳисобот нодуруст аст.",
            details={"field": "format", "allowed": list(FORMATS)},
        )
    return fmt


def build_rows(spec: ReportSpec, query: analytics.AnalyticsQuery) -> list[list[str]]:
    """Сатрҳои БЕЗАРАРи ҳисобот; аз ҳадди сатр гузаштан -> 422.

    Санҷиши ҳад ҳангоми ҶАМЪ мешавад, на пас аз он: файли 500 000-сатрӣ ҳатто
    сохта намешавад ва хотираи процесс аз як дархост намесӯзад.
    """
    limit = max_rows()
    rows: list[list[str]] = []
    for raw in spec.build(query):
        if len(rows) >= limit:
            raise err.BulkLimitExceeded(
                "Ҳаҷми ҳисобот аз ҳад зиёд аст — давра ё лоиҳаро маҳдуд кунед.",
                details={"limit": limit, "report": spec.slug},
            )
        rows.append([render_cell(value) for value in raw])
    return rows


def build_report(
    *, slug: str, export_format: str, query: analytics.AnalyticsQuery
) -> tuple[bytes, str, str, int]:
    """``(байтҳо, content_type, номи файл, шумораи сатр)``."""
    spec = resolve_report(slug)
    fmt = resolve_format(export_format)
    headers = list(spec.headers)
    rows = build_rows(spec, query)
    if fmt == FORMAT_XLSX:
        content = generate_xlsx(headers, rows, title=spec.slug)
    else:
        content = generate_csv(headers, rows)
    stamp = query.now.strftime("%Y%m%d-%H%M%S")
    filename = f"finance-{spec.slug}-{stamp}.{fmt}"
    return content, CONTENT_TYPES[fmt], filename, len(rows)


__all__ = [
    "CONTENT_TYPES",
    "EXPORT_PERMISSION",
    "FORMATS",
    "FORMAT_CSV",
    "FORMAT_XLSX",
    "REPORTS",
    "REPORT_SLUGS",
    "ReportSpec",
    "build_report",
    "build_rows",
    "max_rows",
    "report_catalog",
    "resolve_format",
    "resolve_report",
    "sanitize_export_cell",
]
