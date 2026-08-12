"""Ҳисоботҳои Маркази назорат (Phase 10.9 — §83, §84, §134).

*** ЧАРО PDF НЕСТ ***

Дар лоиҳа инфрасохтори PDF УМУМАН вуҷуд надорад — ин қарори ошкори Phase 9
буд ва ин ҷо иваз намешавад. Илова кардани як китобхонаи PDF барои як
ҳисобот маънои шрифти кириллӣ/тоҷикӣ, ҳошия, саҳифабандӣ, тарҷума ва
муҳити рендеринг дар worker-ро дошт — яъне як зерсистемаи пурра.

Ба ҷои он ду роҳ ҳаст:

* ``CSV``/``XLSX`` — маълумоти ХОМ барои таҳлил (ҳамон қолиби
  ``finance.services_reports``);
* ``GET /executive/review/`` — JSON-и СОХТОРӢ бо бахшҳои 1–9, ки frontend
  онро бо ``@media print`` худаш чоп мекунад. Чоп дар браузер ҳамон
  шрифтҳоеро мебинад, ки корбар аллакай дорад.

*** ЧАРО ФАЙЛСОЗӢ ТАКРОР НАВИШТА НАМЕШАВАД ***

``generate_csv``/``generate_xlsx``/``render_cell``/``sanitize_export_cell`` аз
``apps.crm.services_exports`` меоянд. Маҳз онҳо ҳимояи инъексияи формула
(``=``/``+``/``-``/``@``/tab/CR → пешванди ``'``) ва BOM-и Excel-ро доранд.
Нусхаи маҳаллӣ навиштан маънои онро дошт, ки рӯзе яке аз ду нусха ислоҳ
мешавад ва дигаре не — ва маҳз ҳамон дуюмӣ ба дасти корбар меафтад.

*** §134 — СУТУНИ ҲАССОС БЕ ИҶОЗАТ УМУМАН НЕСТ ***

Ҳар сутун иҷозати ХУДРО эълон мекунад. Сутуни манъшуда на бо қимати холӣ
меояд ва на бо ``***`` — он дар САРЛАВҲА ҳам нест. Сарлавҳаи холӣ худаш
маълумот аст: он мегӯяд «чунин сутун вуҷуд дорад ва шумо иҷозат надоред»,
ва дар як файли CSV-и ба берун фиристодашуда ҳамин кофист.

Барои ҳамин созандаҳо ЛУҒАТ бармегардонанд, на рӯйхат: интихоби сутун ЯК
бор дар ``build_rows`` мешавад ва ҳеҷ ҳисоботи нав онро фаромӯш карда
наметавонад.

*** ҶАМЪБАСТ ҚОИДАВӢ АСТ (§84) ***

``review()`` ҳеҷ AI надорад. Ҳар банди ҷамъбаст аз ҳадди НОМДОРИ
``services_health`` меояд ва рақамҳои воридии худро дар ҷавоб бармегардонад
— роҳбар метавонад бипурсад «чаро ин ҷо навишта шудааст?» ва ҷавоби рақамӣ
бигирад.
"""

from __future__ import annotations

from collections.abc import Callable, Iterator
from dataclasses import dataclass
from typing import Any, Final

from django.conf import settings as django_settings

from apps.common import exceptions as err
from apps.crm.services_exports import (
    generate_csv,
    generate_xlsx,
    render_cell,
    sanitize_export_cell,
)

from . import services_dashboard as dashboards
from . import services_engine as engine
from . import services_health as health
from . import services_sections as sections

__all__ = [
    "CONTENT_TYPES",
    "EXPORT_PERMISSION",
    "FORMATS",
    "FORMAT_CSV",
    "FORMAT_XLSX",
    "MAX_REVIEW_RISKS",
    "REPORTS",
    "REPORT_SLUGS",
    "REVIEW_SECTIONS",
    "ReportColumn",
    "ReportSpec",
    "build_report",
    "build_rows",
    "max_rows",
    "report_catalog",
    "resolve_format",
    "resolve_report",
    "review",
    "sanitize_export_cell",
    "visible_columns",
]

EXPORT_PERMISSION: Final = "executive.export"

FORMAT_CSV: Final = "csv"
FORMAT_XLSX: Final = "xlsx"
FORMATS: Final[tuple[str, ...]] = (FORMAT_CSV, FORMAT_XLSX)

CONTENT_TYPES: Final[dict[str, str]] = {
    FORMAT_CSV: "text/csv",
    FORMAT_XLSX: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}

#: Ҳадди хатарҳо дар бастаи баррасӣ — он ҳуҷҷати ҶАЛАСА аст, на реестри
#: пурра. Барои реестри пурра ``GET /executive/risks/`` ҳаст.
MAX_REVIEW_RISKS: Final = 25

VIEW_FINANCIAL: Final = "executive.view_financial"
VIEW_SALES: Final = "executive.view_sales"
VIEW_OPERATIONS: Final = "executive.view_operations"
VIEW_WORKFORCE: Final = "executive.view_workforce"
VIEW_CUSTOMERS: Final = "executive.view_customers"
VIEW_SENSITIVE: Final = "executive.view_sensitive"


def max_rows() -> int:
    """Ҳадди сатрҳои як ҳисобот — муҳофиз аз «тамоми база дар як дархост».

    Функсия аст, на константа: тест метавонад онро бо ``override_settings``
    паст кунад ва рафтори ҳадро бе сохтани 50 000 сатр бисанҷад (ҳамон
    қарори ``finance.services_reports.max_rows``).
    """
    return int(getattr(django_settings, "EXECUTIVE_REPORT_MAX_ROWS", 50_000))


# =============================================================================
# Тавсифи ҳисобот
# =============================================================================
@dataclass(frozen=True)
class ReportColumn:
    """Як сутун. ``permission=None`` — ҳамеша намоён."""

    key: str
    permission: str | None = None


@dataclass(frozen=True)
class ReportSpec:
    """Як ҳисобот: сутунҳо + созандаи сатрҳо.

    ``build`` ``ExecutiveQuery`` мегирад ва ЛУҒАТҲОи хом медиҳад (``Decimal``,
    ``date``, ``str``). Интихоби сутун ва безараргардонӣ ЯК БОР дар
    ``build_rows`` мешаванд — ниг. docstring-и модул.
    """

    slug: str
    title: str
    columns: tuple[ReportColumn, ...]
    build: Callable[[engine.ExecutiveQuery], Iterator[dict[str, Any]]]
    #: Иҷозати ИЛОВАГӢ барои худи ҳисобот (болои ``executive.export``).
    permission: str | None = None


def visible_columns(spec: ReportSpec, query: engine.ExecutiveQuery) -> tuple[str, ...]:
    """Сутунҳое, ки ин дархосткунанда дида метавонад (§134)."""
    return tuple(
        column.key
        for column in spec.columns
        if column.permission is None or query.allows(column.permission)
    )


def _col(key: str, permission: str | None = None) -> ReportColumn:
    return ReportColumn(key=key, permission=permission)


# =============================================================================
# Созандаҳои сатр — ҳамаашон аз ``project_kpi_rows`` мехонанд
# =============================================================================
def _executive_summary_rows(query: engine.ExecutiveQuery) -> Iterator[dict[str, Any]]:
    """Рӯйхати KPI бо қимат, давраи гузашта ва ҳадаф.

    ``kpi_values`` аллакай KPI-и домени манъшударо БЕРУН мекунад, бинобар ин
    ин ҷо ягон филтри иловагӣ лозим нест — ҳамон дарвоза ду бор санҷида
    намешавад.
    """
    for item in engine.kpi_values(query, use_cache=True):
        yield {
            "kpi_code": item["code"],
            "domain": item["domain"],
            "unit": item["unit"],
            "direction": item["direction"],
            "value": item["value"],
            "previous": item["previous"],
            "delta": item["delta"],
            "delta_percent": item["delta_percent"],
            "target": (item["target"] or {}).get("target_value"),
            "status": item["status"],
            "source": item["source"],
        }


def _health_map(query: engine.ExecutiveQuery, rows: list[dict[str, Any]]) -> dict[str, dict]:
    overrides = health.override_map(
        query.company, [row["project_id"] for row in rows], now=query.now
    )
    return {
        row["project_id"]: health.project_health(
            query, row, override=overrides.get(row["project_id"])
        )
        for row in rows
    }


def _portfolio_review_rows(query: engine.ExecutiveQuery) -> Iterator[dict[str, Any]]:
    rows = engine.project_kpi_rows(query, use_cache=True)
    healths = _health_map(query, rows)
    for row in rows:
        item = healths[row["project_id"]]
        yield {
            "project_code": row["project_code"],
            "project_name": row["project_name"],
            "project_status": row["project_status"],
            "health": item["status"],
            "health_score": item["score"],
            "progress_planned": row.get("progress_planned"),
            "progress_actual": row.get("progress_actual"),
            "schedule_delay_days": row.get("schedule_delay_days"),
            "tasks_overdue": row.get("tasks_overdue"),
            "defects_critical_open": row.get("defects_critical_open"),
            "units_sold": row.get("units_sold"),
            "sell_through_rate": row.get("sell_through_rate"),
            "currency": row.get("currency"),
            "current_budget": row.get("current_budget"),
            "actual": row.get("actual"),
            "eac": row.get("eac"),
            "vac": row.get("vac"),
            "variance_percent": row.get("variance_percent"),
            "receivables_overdue": row.get("receivables_overdue"),
        }


def _project_health_rows(query: engine.ExecutiveQuery) -> Iterator[dict[str, Any]]:
    """Ҳар лоиҳа бо ҳолати ҳар ЧЕНАКИ саломатӣ.

    Ченакҳо сутунҳои ҶУДО мебошанд, на як сатри «сабабҳо»: маҳз ҳамин имкон
    медиҳад, ки ҷадвал дар Excel аз рӯи «кадом лоиҳа аз рӯи ҷадвал сурх аст»
    филтр карда шавад.
    """
    rows = engine.project_kpi_rows(query, use_cache=True)
    healths = _health_map(query, rows)
    for row in rows:
        item = healths[row["project_id"]]
        dimensions = {entry["code"]: entry for entry in item["dimensions"]}
        payload: dict[str, Any] = {
            "project_code": row["project_code"],
            "project_name": row["project_name"],
            "health": item["status"],
            "system_health": item["system_status"],
            "health_score": item["score"],
            "blocking_dimensions": ",".join(item["blocking_dimensions"]),
        }
        for code in health.DIMENSION_CODES:
            entry = dimensions.get(code) or {}
            payload[f"dim_{code}"] = entry.get("status", health.STATUS_UNKNOWN)
            payload[f"dim_{code}_reason"] = entry.get("reason_key", "")
        yield payload


def _sales_inventory_rows(query: engine.ExecutiveQuery) -> Iterator[dict[str, Any]]:
    for row in engine.project_kpi_rows(query, use_cache=True):
        yield {
            "project_code": row["project_code"],
            "project_name": row["project_name"],
            "units_total": row.get("units_total"),
            "units_available": row.get("units_available"),
            "units_reserved": row.get("units_reserved"),
            "units_sold": row.get("units_sold"),
            "sell_through_rate": row.get("sell_through_rate"),
            "inventory_value_total": row.get("inventory_value_total"),
            "inventory_value_sold": row.get("inventory_value_sold"),
        }


def _finance_rows(query: engine.ExecutiveQuery) -> Iterator[dict[str, Any]]:
    for row in engine.project_kpi_rows(query, use_cache=True):
        yield {
            "project_code": row["project_code"],
            "project_name": row["project_name"],
            "currency": row.get("currency"),
            "budget": row.get("budget"),
            "current_budget": row.get("current_budget"),
            "committed": row.get("committed"),
            "actual": row.get("actual"),
            "paid": row.get("paid"),
            "invoiced": row.get("invoiced"),
            "outstanding": row.get("outstanding"),
            "etc": row.get("etc"),
            "eac": row.get("eac"),
            "vac": row.get("vac"),
            "variance_percent": row.get("variance_percent"),
            "at_risk": row.get("at_risk"),
            # §70 — пули МУШТАРӢ дар сутунҳои ҶУДО ва бо номи ошкор
            # ``customer_*``. Дар як файл бо хароҷоти лоиҳа буданашон
            # мушкил нест; ОМЕХТА шуданашон мушкил аст.
            "customer_scheduled": row.get("receivables_scheduled"),
            "customer_paid": row.get("receivables_paid"),
            "customer_overdue": row.get("receivables_overdue"),
        }


def _construction_rows(query: engine.ExecutiveQuery) -> Iterator[dict[str, Any]]:
    for row in engine.project_kpi_rows(query, use_cache=True):
        yield {
            "project_code": row["project_code"],
            "project_name": row["project_name"],
            "progress_planned": row.get("progress_planned"),
            "progress_actual": row.get("progress_actual"),
            "progress_variance": row.get("progress_variance"),
            "progress_as_of": row.get("progress_as_of"),
            "schedule_delay_days": row.get("schedule_delay_days"),
            "schedule_entries_total": row.get("schedule_entries_total"),
            "schedule_entries_overdue": row.get("schedule_entries_overdue"),
            "milestones_total": row.get("milestones_total"),
            "milestones_achieved": row.get("milestones_achieved"),
            "milestones_missed": row.get("milestones_missed"),
            "tasks_total": row.get("tasks_total"),
            "tasks_open": row.get("tasks_open"),
            "tasks_overdue": row.get("tasks_overdue"),
            "defects_open": row.get("defects_open"),
            "defects_overdue": row.get("defects_overdue"),
            "defects_critical_open": row.get("defects_critical_open"),
            "inspection_pass_rate": row.get("inspection_pass_rate"),
        }


def _risk_rows(query: engine.ExecutiveQuery) -> Iterator[dict[str, Any]]:
    """Феҳристи хатар — бо ҳамон ДУ дарвозаи ``views_risk.get_queryset``.

    Scope-и лоиҳа ва §108 (``visibility=restricted`` бе
    ``executive.view_sensitive`` умуман нест) ин ҷо ТАКРОР мешаванд, зеро
    ``get_queryset``-и viewset дар роҳи содирот иҷро намешавад.

    Соҳиби хатар (``owner``) дар ҳисобот НЕСТ: он корбари мушаххас аст ва
    номи ӯ дар файли ба берун фиристодашуда PII мебошад (§106).
    """
    from .models_risk import ProjectRisk, RiskVisibility
    from .services_search import risk_scope_q

    base = ProjectRisk.objects.for_company_id(query.company_id).filter(
        risk_scope_q(query.project_ids)
    )
    if not query.allows(VIEW_SENSITIVE):
        base = base.exclude(visibility=RiskVisibility.RESTRICTED)
    rows = base.select_related("category", "project").order_by("-exposure", "identified_at", "pk")
    for risk in rows:
        yield {
            "project_code": risk.project.code if risk.project_id else "",
            "category": risk.category.code if risk.category_id else "",
            "title": risk.title,
            "probability": risk.probability,
            "impact": risk.impact,
            "exposure": risk.exposure,
            "level": risk.level,
            "status": risk.status,
            "source": risk.source,
            "identified_at": risk.identified_at,
            "review_date": risk.review_date,
            "due_date": risk.due_date,
            "visibility": risk.visibility,
        }


def _customer_handover_rows(query: engine.ExecutiveQuery) -> Iterator[dict[str, Any]]:
    """Муштарӣ ва супоридан аз рӯи ЛОИҲА — ҲЕҶ PII (§106).

    Ҳисобот сатри «лоиҳа» дорад, на сатри «муштарӣ»: файли CSV бо номи
    харидорон маҳз ҳамон ҳуҷҷатест, ки аз даст меравад.
    """
    rows = engine.project_kpi_rows(query, use_cache=True)
    for row in rows:
        yield {
            "project_code": row["project_code"],
            "project_name": row["project_name"],
            "receivables_scheduled": row.get("receivables_scheduled"),
            "receivables_paid": row.get("receivables_paid"),
            "receivables_outstanding": row.get("receivables_outstanding"),
            "receivables_overdue": row.get("receivables_overdue"),
            "receivables_overdue_items": row.get("receivables_overdue_items"),
            "collection_rate": row.get("collection_rate"),
        }


# =============================================================================
# Реестри ҳисоботҳо — МАНБАИ ЯГОНАИ ҲАҚИҚАТ
# =============================================================================
REPORTS: Final[dict[str, ReportSpec]] = {
    spec.slug: spec
    for spec in (
        ReportSpec(
            slug="executive-summary",
            title="Ҷамъбасти роҳбарият",
            columns=(
                _col("kpi_code"),
                _col("domain"),
                _col("unit"),
                _col("direction"),
                _col("value"),
                _col("previous"),
                _col("delta"),
                _col("delta_percent"),
                _col("target"),
                _col("status"),
                _col("source"),
            ),
            build=_executive_summary_rows,
        ),
        ReportSpec(
            slug="portfolio-review",
            title="Баррасии портфел",
            columns=(
                _col("project_code"),
                _col("project_name"),
                _col("project_status"),
                _col("health"),
                _col("health_score"),
                _col("progress_planned", VIEW_OPERATIONS),
                _col("progress_actual", VIEW_OPERATIONS),
                _col("schedule_delay_days", VIEW_OPERATIONS),
                _col("tasks_overdue", VIEW_OPERATIONS),
                _col("defects_critical_open", VIEW_OPERATIONS),
                _col("units_sold", VIEW_SALES),
                _col("sell_through_rate", VIEW_SALES),
                _col("currency", VIEW_FINANCIAL),
                _col("current_budget", VIEW_FINANCIAL),
                _col("actual", VIEW_FINANCIAL),
                _col("eac", VIEW_FINANCIAL),
                _col("vac", VIEW_FINANCIAL),
                _col("variance_percent", VIEW_FINANCIAL),
                _col("receivables_overdue", VIEW_CUSTOMERS),
            ),
            build=_portfolio_review_rows,
        ),
        ReportSpec(
            slug="project-health",
            title="Саломатии лоиҳаҳо",
            columns=(
                _col("project_code"),
                _col("project_name"),
                _col("health"),
                _col("system_health"),
                _col("health_score"),
                _col("blocking_dimensions"),
                _col("dim_schedule"),
                _col("dim_schedule_reason"),
                _col("dim_cost", VIEW_FINANCIAL),
                _col("dim_cost_reason", VIEW_FINANCIAL),
                _col("dim_quality"),
                _col("dim_quality_reason"),
                _col("dim_procurement"),
                _col("dim_procurement_reason"),
                _col("dim_workforce", VIEW_WORKFORCE),
                _col("dim_workforce_reason", VIEW_WORKFORCE),
                _col("dim_customer", VIEW_CUSTOMERS),
                _col("dim_customer_reason", VIEW_CUSTOMERS),
            ),
            build=_project_health_rows,
        ),
        ReportSpec(
            slug="sales-inventory",
            title="Фурӯш ва фонди объектҳо",
            columns=(
                _col("project_code"),
                _col("project_name"),
                _col("units_total", VIEW_SALES),
                _col("units_available", VIEW_SALES),
                _col("units_reserved", VIEW_SALES),
                _col("units_sold", VIEW_SALES),
                _col("sell_through_rate", VIEW_SALES),
                _col("inventory_value_total", VIEW_SALES),
                _col("inventory_value_sold", VIEW_SALES),
            ),
            build=_sales_inventory_rows,
            permission=VIEW_SALES,
        ),
        ReportSpec(
            slug="finance",
            title="Молия аз рӯи лоиҳа",
            columns=(
                _col("project_code"),
                _col("project_name"),
                _col("currency", VIEW_FINANCIAL),
                _col("budget", VIEW_FINANCIAL),
                _col("current_budget", VIEW_FINANCIAL),
                _col("committed", VIEW_FINANCIAL),
                _col("actual", VIEW_FINANCIAL),
                _col("paid", VIEW_FINANCIAL),
                _col("invoiced", VIEW_FINANCIAL),
                _col("outstanding", VIEW_FINANCIAL),
                _col("etc", VIEW_FINANCIAL),
                _col("eac", VIEW_FINANCIAL),
                _col("vac", VIEW_FINANCIAL),
                _col("variance_percent", VIEW_FINANCIAL),
                _col("at_risk", VIEW_FINANCIAL),
                _col("customer_scheduled", VIEW_CUSTOMERS),
                _col("customer_paid", VIEW_CUSTOMERS),
                _col("customer_overdue", VIEW_CUSTOMERS),
            ),
            build=_finance_rows,
            permission=VIEW_FINANCIAL,
        ),
        ReportSpec(
            slug="construction",
            title="Сохтмон ва ҷадвал",
            columns=(
                _col("project_code"),
                _col("project_name"),
                _col("progress_planned"),
                _col("progress_actual"),
                _col("progress_variance"),
                _col("progress_as_of"),
                _col("schedule_delay_days"),
                _col("schedule_entries_total"),
                _col("schedule_entries_overdue"),
                _col("milestones_total"),
                _col("milestones_achieved"),
                _col("milestones_missed"),
                _col("tasks_total"),
                _col("tasks_open"),
                _col("tasks_overdue"),
                _col("defects_open"),
                _col("defects_overdue"),
                _col("defects_critical_open"),
                _col("inspection_pass_rate"),
            ),
            build=_construction_rows,
            permission=VIEW_OPERATIONS,
        ),
        ReportSpec(
            slug="risk",
            title="Феҳристи хатар",
            columns=(
                _col("project_code"),
                _col("category"),
                _col("title"),
                _col("probability"),
                _col("impact"),
                _col("exposure"),
                _col("level"),
                _col("status"),
                _col("source"),
                _col("identified_at"),
                _col("review_date"),
                _col("due_date"),
                _col("visibility", VIEW_SENSITIVE),
            ),
            build=_risk_rows,
        ),
        ReportSpec(
            slug="customer-handover",
            title="Муштариён ва супоридан",
            columns=(
                _col("project_code"),
                _col("project_name"),
                _col("receivables_scheduled", VIEW_CUSTOMERS),
                _col("receivables_paid", VIEW_CUSTOMERS),
                _col("receivables_outstanding", VIEW_CUSTOMERS),
                _col("receivables_overdue", VIEW_CUSTOMERS),
                _col("receivables_overdue_items", VIEW_CUSTOMERS),
                _col("collection_rate", VIEW_CUSTOMERS),
            ),
            build=_customer_handover_rows,
            permission=VIEW_CUSTOMERS,
        ),
    )
}

REPORT_SLUGS: Final[tuple[str, ...]] = tuple(REPORTS)


# =============================================================================
# Сохтани файл
# =============================================================================
def report_catalog(query: engine.ExecutiveQuery) -> list[dict[str, Any]]:
    """Каталог бо сутунҳои МАҲЗ ҳамин дархосткунанда (§134).

    Ҳисоботе, ки иҷозати иловагии он нест, УМУМАН дар каталог нест — вагарна
    frontung тугмаеро нишон медод, ки ҳамеша 403 медиҳад.
    """
    return [
        {
            "slug": spec.slug,
            "title": spec.title,
            "columns": list(visible_columns(spec, query)),
        }
        for spec in REPORTS.values()
        if spec.permission is None or query.allows(spec.permission)
    ]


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


def build_rows(spec: ReportSpec, query: engine.ExecutiveQuery) -> tuple[list[str], list[list[str]]]:
    """``(сарлавҳаҳо, сатрҳои БЕЗАРАР)``. Аз ҳадди сатр гузаштан → 422.

    Ҳад ҳангоми ҶАМЪ шудан санҷида мешавад, на баъд аз он: вагарна сохтани
    рӯйхати 10 миллион сатрӣ дар хотира анҷом мешуд ва баъд хато мебаромад.
    """
    headers = list(visible_columns(spec, query))
    limit = max_rows()
    rows: list[list[str]] = []
    for raw in spec.build(query):
        if len(rows) >= limit:
            raise err.BulkLimitExceeded(
                "Ҳаҷми ҳисобот аз ҳад зиёд аст — давра ё лоиҳаро маҳдуд кунед.",
                details={"limit": limit, "report": spec.slug},
            )
        rows.append([render_cell(raw.get(key)) for key in headers])
    return headers, rows


def build_report(
    *, slug: str, export_format: str, query: engine.ExecutiveQuery
) -> tuple[bytes, str, str, int]:
    """``(байтҳо, content_type, номи файл, шумораи сатр)``."""
    spec = resolve_report(slug)
    if spec.permission is not None and not query.allows(spec.permission):
        raise err.ExecutiveAccessDenied(
            details={"report": spec.slug, "permission": spec.permission}
        )
    fmt = resolve_format(export_format)
    headers, rows = build_rows(spec, query)
    content = (
        generate_xlsx(headers, rows, title=spec.slug)
        if fmt == FORMAT_XLSX
        else generate_csv(headers, rows)
    )
    stamp = query.now.strftime("%Y%m%d-%H%M%S")
    return content, CONTENT_TYPES[fmt], f"executive-{spec.slug}-{stamp}.{fmt}", len(rows)


# =============================================================================
# §84 — бастаи баррасӣ (JSON-и сохторӣ барои ЧОП дар frontend)
# =============================================================================
#: Тартиби бахшҳо ҚАРОРДОДИ ОММАВӢ аст: frontend аз ҳамин рӯйхат саҳифаҳои
#: чопро месозад ва бахш ҳеҷ гоҳ ҷои худро иваз намекунад.
REVIEW_SECTIONS: Final[tuple[str, ...]] = (
    "overview",
    "portfolio_health",
    "financial",
    "sales",
    "delivery",
    "quality",
    "supply_chain",
    "people",
    "risks_and_actions",
)

#: Қоидаҳои ҷамъбаст — ҶАДВАЛ, на занҷири ``if``. Ҳар банд ҳадди НОМДОРИ
#: ``services_health``-ро истифода мебарад; ҳеҷ рақами ҷодугарӣ ин ҷо нест.
_SUMMARY_RULES: Final[tuple[dict[str, Any], ...]] = (
    {
        "code": "portfolio.critical_projects",
        "severity": "critical",
        "permission": None,
        "field": "critical",
        "threshold": 1,
    },
    {
        "code": "portfolio.at_risk_projects",
        "severity": "high",
        "permission": None,
        "field": "at_risk",
        "threshold": 1,
    },
    {
        "code": "finance.budget_overrun",
        "severity": "critical",
        "permission": VIEW_FINANCIAL,
        "field": "projects_at_risk",
        "threshold": 1,
    },
    {
        "code": "schedule.delayed_projects",
        "severity": "high",
        "permission": VIEW_OPERATIONS,
        "field": "delayed_projects",
        "threshold": 1,
    },
    {
        "code": "quality.critical_defects",
        "severity": "critical",
        "permission": VIEW_OPERATIONS,
        "field": "defects_critical_open",
        "threshold": health.QUALITY_CRITICAL_DEFECTS_WARNING,
    },
    {
        "code": "customers.receivables_overdue_items",
        "severity": "high",
        "permission": VIEW_CUSTOMERS,
        "field": "receivables_overdue_items",
        "threshold": 1,
    },
)


def _summary(query: engine.ExecutiveQuery, facts: dict[str, int]) -> list[dict[str, Any]]:
    """Ҷамъбасти ҚОИДАВӢ — §84. Ҳеҷ AI, ҳеҷ матни озод.

    Ҳар банд ``reason_key`` (барои тарҷума) ва рақами ВОРИДӢ бармегардонад,
    то роҳбар «чаро?» пурсида тавонад.
    """
    items: list[dict[str, Any]] = []
    for rule in _SUMMARY_RULES:
        permission = rule["permission"]
        if permission is not None and not query.allows(permission):
            continue
        value = int(facts.get(rule["field"], 0) or 0)
        if value < rule["threshold"]:
            continue
        items.append(
            {
                "code": rule["code"],
                "severity": rule["severity"],
                "reason_key": f"executive.review.{rule['code']}",
                "value": value,
                "threshold": rule["threshold"],
            }
        )
    return items


def _safe_section(query: engine.ExecutiveQuery, code: str) -> dict[str, Any] | None:
    """Бахш, агар иҷозат бошад; вагарна ``None`` (калид умуман намеояд).

    ``None`` бо луғати холӣ ФАРҚ мекунад: луғати холӣ «маълумот нест» хонда
    мешавад, набудани калид — «шумо инро намебинед».
    """
    if not query.allows(sections.SECTION_PERMISSIONS[code]):
        return None
    return sections.section(query, code, use_cache=True)


def review(query: engine.ExecutiveQuery) -> dict[str, Any]:
    """``GET /executive/review/`` — бастаи баррасӣ бо бахшҳои 1–9 (§84).

    Ин ҷои PDF-ро мегирад: frontend ҳамин JSON-ро бо ``@media print`` чоп
    мекунад. Ниг. docstring-и модул дар бораи «чаро PDF нест».
    """
    rows = engine.project_kpi_rows(query, use_cache=True)
    healths = _health_map(query, rows)
    totals = engine.company_totals(rows)
    counts = health.health_counts(healths.values())
    delays = [int(row["schedule_delay_days"]) for row in rows if "schedule_delay_days" in row]
    facts = {
        "critical": counts.get(health.HEALTH_CRITICAL, 0),
        "at_risk": counts.get(health.HEALTH_AT_RISK, 0),
        "projects_at_risk": int(totals.get("projects_at_risk", 0)),
        "delayed_projects": sum(1 for value in delays if value > 0),
        "defects_critical_open": int(totals.get("defects_critical_open", 0) or 0),
        "receivables_overdue_items": int(totals.get("receivables_overdue_items", 0) or 0),
    }
    return {
        "generated_at": query.now,
        "period": engine.period_echo(query),
        "sections_order": list(REVIEW_SECTIONS),
        # §84 — ҷамъбасти ҚОИДАВӢ, бо рақамҳои воридии ошкор.
        "summary": _summary(query, facts),
        "summary_inputs": facts,
        "sections": {
            "overview": {
                "projects": len(rows),
                "health": counts,
                "totals": totals,
                "last_refreshed": max(
                    (row["progress_as_of"] for row in rows if row.get("progress_as_of")),
                    default=None,
                ),
            },
            "portfolio_health": {
                "projects": [
                    {
                        "project_id": row["project_id"],
                        "project_code": row["project_code"],
                        "project_name": row["project_name"],
                        "health": healths[row["project_id"]],
                    }
                    for row in rows
                ]
            },
            "financial": _safe_section(query, "finance"),
            "sales": _safe_section(query, "sales"),
            "delivery": _safe_section(query, "construction"),
            "quality": _safe_section(query, "quality"),
            "supply_chain": _safe_section(query, "procurement"),
            "people": _safe_section(query, "workforce"),
            "risks_and_actions": {
                "action_required": dashboards.action_required(query, rows),
                "risks": list(_risk_rows(query))[:MAX_REVIEW_RISKS],
            },
        },
    }
