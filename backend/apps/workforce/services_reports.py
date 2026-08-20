"""Ҳисоботҳои содиротии workforce (Phase 8.9) — CSV ва XLSX.

Ҳамон қарордоди ``apps/finance/services_reports.py`` (Phase 7):

* СИНХРОН, на job-и Celery — ҳисобот ҳамеша буриши маҳдуд аст ва ҳадди сатр
  (``WORKFORCE_REPORT_MAX_ROWS``) «синхрон»-ро аз «тамоми база» ҷудо мекунад;
* тавлидкунандаи файл аз ``apps/crm/services_exports`` (formula injection +
  BOM-и Excel дар Phase 4 бо тест мустаҳкам шудаанд) — нусхабардорӣ ду
  ҳақиқат месохт;
* FORMULA INJECTION ҳатмист: ҳар қимати матние, ки бо ``=+-@``/TAB/CR сар
  мешавад, бо апостроф безарар мешавад (``render_cell``); ному насаб ва
  эзоҳҳо маҳз ҳамон майдонҳоеанд, ки корбар менависад.

*** PII — ФАРҚИ АСОСИИ ИН ДОМЕН АЗ PHASE 7 ***

Телефон/email-и шахсӣ, санаи таваллуд ва рақами сертификат PII мебошанд.
Ҳар ``ReportSpec`` парчами ``include_sensitive`` мегирад: бе иҷозати
``workforce.view_sensitive`` қиматҳо аз ҲАМОН ``services_worker.mask_contact``
мегузаранд (як татбиқи маскинг дар тамоми домен). Санаи таваллуд ҳатто дар
ҳисоботи sensitive ҚАСДАН нест — барои ягон ҳисоботи рӯйхатӣ лозим нест.

*** ВОБАСТАГИИ 8.8 ***

``document_expiry`` бе ``models_safety`` рӯйхати холӣ медиҳад (try-import) —
каталог мемонад, файл холӣ мебарояд, хато не.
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
from apps.permissions.services import authz

from . import services_analytics as analytics
from .models_assignment import AssignmentStatus, WorkerAssignment
from .models_attendance import AttendanceRecord
from .models_org import ContractorWorkerLink
from .models_qualification import WorkerCertification
from .models_time import LeaveRequest, OvertimeRequest, Timesheet
from .models_worker import WorkerProfile
from .services_qualification import annotate_certification_status
from .services_worker import mask_contact

#: Иҷозати ЯГОНАИ содирот (реестри permissions онро аллакай дорад).
EXPORT_PERMISSION = "workforce.export"

#: Иҷозате, ки PII-ро дар файл мекушояд.
SENSITIVE_PERMISSION = "workforce.view_sensitive"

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
    return int(getattr(django_settings, "WORKFORCE_REPORT_MAX_ROWS", 50_000))


# =============================================================================
# Тавсифи ҳисобот
# =============================================================================
Row = Sequence[Any]


@dataclass(frozen=True)
class ReportSpec:
    """Як ҳисобот: сарлавҳаҳо + созандаи сатрҳо.

    ``build`` ``(AnalyticsQuery, include_sensitive)`` мегирад ва сатрҳои ХОМ
    медиҳад — безараргардонӣ ЯК БОР дар ``build_rows`` мешавад, то ҳеҷ
    ҳисоботи нав онро фаромӯш карда натавонад.
    """

    slug: str
    title: str
    headers: tuple[str, ...]
    build: Callable[[analytics.AnalyticsQuery, bool], Iterator[Row]]


def _project_q(query: analytics.AnalyticsQuery, field: str = "project_id") -> Q:
    """Ҳамон таърифи ``services_analytics._project_q``.

    *** СОДИРОТ ҲАМОН ДОИРАРО ДОРАД, КИ ЭКРАН ***
    ``AnalyticsQuery`` барои dashboard ва барои CSV/XLSX ЯГОНА аст (view-и
    ҳисобот ``build_query``-и analytics-ро мерос мегирад), бинобар ин
    ``project_scope`` худ ба худ ба ҳар сатри файл мерасад. Ин муҳим аст:
    экрани маҳдуд + содироти бемаҳдуд ҳамон leak-и пештара мебуд, вале ин
    дафъа ҳамчун файли зеркашишуда.
    """
    condition = Q(**{field: query.project_id}) if query.project_id is not None else Q()
    return condition & authz.project_scope_q(query.project_scope, field)


# Ҳисоботҳои ПАРВАНДАИ КАДРӢ (``workers``, ``contractor-roster``,
# ``overtime``, ``leave``, ``certification-expiry``, ``document-expiry``) доира
# намегиранд — ҳамон қарори ``views_worker.py``: онҳо ``project`` надоранд ва
# бо иҷозат ҳимоя мешаванд (``workforce.export`` + ``view_sensitive`` барои
# сутунҳои PII). Ҳисоботҳои ЛОИҲАВӢ (``project-roster``, ``attendance``,
# ``timesheets``, ``project-labor-hours``) доираи ҳамон экранро доранд.


def _window(field: str, query: analytics.AnalyticsQuery) -> Q:
    condition = Q()
    if query.date_from is not None:
        condition &= Q(**{f"{field}__gte": query.date_from})
    if query.date_to is not None:
        condition &= Q(**{f"{field}__lte": query.date_to})
    return condition


def _contact(value: str, include_sensitive: bool) -> str:
    """PII-и тамос: пурра танҳо бо ``view_sensitive`` — вагарна маск."""
    return value if include_sensitive else mask_contact(value)


# =============================================================================
# 1. Феҳристи кормандон
# =============================================================================
def _workers_rows(query: analytics.AnalyticsQuery, include_sensitive: bool) -> Iterator[Row]:
    rows = (
        WorkerProfile.objects.for_company_id(query.company_id)
        .order_by("worker_number")
        .values(
            "worker_number",
            "display_name",
            "status",
            "employment_type",
            "primary_trade__code",
            "hire_date",
            "end_date",
            "work_phone",
            "work_email",
            "personal_phone",
            "personal_email",
        )
    )
    for row in rows:
        yield [
            row["worker_number"],
            row["display_name"],
            row["status"],
            row["employment_type"],
            row["primary_trade__code"] or "",
            row["hire_date"],
            row["end_date"],
            row["work_phone"],
            row["work_email"],
            _contact(row["personal_phone"], include_sensitive),
            _contact(row["personal_email"], include_sensitive),
        ]


# =============================================================================
# 2. Roster-и лоиҳа
# =============================================================================
def _project_roster_rows(query: analytics.AnalyticsQuery, include_sensitive: bool) -> Iterator[Row]:
    del include_sensitive  # PII дар ин ҳисобот нест
    rows = (
        WorkerAssignment.objects.for_company_id(query.company_id)
        .filter(_project_q(query) & _window("start_date", query))
        .exclude(status=AssignmentStatus.CANCELLED)
        .values(
            "project__code",
            "project__name",
            "worker__worker_number",
            "worker__display_name",
            "trade__code",
            "status",
            "start_date",
            "end_date",
            "allocation_percent",
        )
        .order_by("project__code", "worker__worker_number", "pk")
    )
    for row in rows:
        yield [
            row["project__code"],
            row["project__name"],
            row["worker__worker_number"],
            row["worker__display_name"],
            row["trade__code"] or "",
            row["status"],
            row["start_date"],
            row["end_date"],
            row["allocation_percent"],
        ]


# =============================================================================
# 3. Roster-и пудратчӣ
# =============================================================================
def _contractor_roster_rows(
    query: analytics.AnalyticsQuery, include_sensitive: bool
) -> Iterator[Row]:
    del include_sensitive
    rows = (
        ContractorWorkerLink.objects.for_company_id(query.company_id)
        .filter(_window("started_at", query))
        .values(
            "contractor__code",
            "contractor__name",
            "contractor__status",
            "worker__worker_number",
            "worker__display_name",
            "worker__status",
            "started_at",
            "ended_at",
        )
        .order_by("contractor__code", "worker__worker_number", "pk")
    )
    for row in rows:
        yield [
            row["contractor__code"],
            row["contractor__name"],
            row["contractor__status"],
            row["worker__worker_number"],
            row["worker__display_name"],
            row["worker__status"],
            row["started_at"],
            row["ended_at"],
        ]


# =============================================================================
# 4. Ҳозирӣ
# =============================================================================
def _attendance_rows(query: analytics.AnalyticsQuery, include_sensitive: bool) -> Iterator[Row]:
    del include_sensitive
    rows = (
        AttendanceRecord.objects.for_company_id(query.company_id)
        .filter(_project_q(query) & _window("date", query))
        .values(
            "date",
            "worker__worker_number",
            "worker__display_name",
            "project__code",
            "status",
            "source",
            "check_in",
            "check_out",
            "worked_minutes",
            "break_minutes",
            "late_minutes",
            "early_leave_minutes",
            "overtime_minutes",
        )
        .order_by("date", "worker__worker_number", "pk")
    )
    for row in rows:
        yield [
            row["date"],
            row["worker__worker_number"],
            row["worker__display_name"],
            row["project__code"],
            row["status"],
            row["source"],
            row["check_in"],
            row["check_out"],
            row["worked_minutes"],
            row["break_minutes"],
            row["late_minutes"],
            row["early_leave_minutes"],
            row["overtime_minutes"],
        ]


# =============================================================================
# 5. Varaqaҳои корвақт
# =============================================================================
def _timesheets_rows(query: analytics.AnalyticsQuery, include_sensitive: bool) -> Iterator[Row]:
    del include_sensitive
    rows = (
        Timesheet.objects.for_company_id(query.company_id)
        # ТАБЕЛ: ҳамон роҳи ``TimesheetViewSet`` — сатрҳои табел объекти
        # ҳисобро мегӯянд. ``distinct()`` ҳатмист, зеро ``entries`` JOIN-и
        # як-ба-бисёр аст ва бе он як табел чанд сатри такрорӣ медод.
        .filter(_window("period_start", query) & _project_q(query, "entries__project_id"))
        .distinct()
        .values(
            "worker__worker_number",
            "worker__display_name",
            "period_start",
            "period_end",
            "status",
            "regular_minutes",
            "overtime_minutes",
        )
        .order_by("period_start", "worker__worker_number", "pk")
    )
    for row in rows:
        yield [
            row["worker__worker_number"],
            row["worker__display_name"],
            row["period_start"],
            row["period_end"],
            row["status"],
            row["regular_minutes"],
            row["overtime_minutes"],
        ]


# =============================================================================
# 6. Изофакорӣ
# =============================================================================
def _overtime_rows(query: analytics.AnalyticsQuery, include_sensitive: bool) -> Iterator[Row]:
    """``reason`` ҚАСДАН нест — матни озод ба файли паҳншаванда намеравад."""
    del include_sensitive
    rows = (
        OvertimeRequest.objects.for_company_id(query.company_id)
        .filter(_window("date", query))
        .values(
            "worker__worker_number",
            "worker__display_name",
            "date",
            "minutes",
            "status",
        )
        .order_by("date", "worker__worker_number", "pk")
    )
    for row in rows:
        yield [
            row["worker__worker_number"],
            row["worker__display_name"],
            row["date"],
            row["minutes"],
            row["status"],
        ]


# =============================================================================
# 7. Рухсатӣ
# =============================================================================
def _leave_rows(query: analytics.AnalyticsQuery, include_sensitive: bool) -> Iterator[Row]:
    """``reason`` ҚАСДАН нест — сабаби рухсатӣ маълумоти шахсист."""
    del include_sensitive
    rows = (
        LeaveRequest.objects.for_company_id(query.company_id)
        .filter(_window("start_date", query))
        .values(
            "worker__worker_number",
            "worker__display_name",
            "leave_type__code",
            "leave_type__kind",
            "start_date",
            "end_date",
            "partial_day",
            "status",
        )
        .order_by("start_date", "worker__worker_number", "pk")
    )
    for row in rows:
        yield [
            row["worker__worker_number"],
            row["worker__display_name"],
            row["leave_type__code"],
            row["leave_type__kind"],
            row["start_date"],
            row["end_date"],
            row["partial_day"],
            row["status"],
        ]


# =============================================================================
# 8. Мӯҳлати сертификатҳо
# =============================================================================
def _certification_expiry_rows(
    query: analytics.AnalyticsQuery, include_sensitive: bool
) -> Iterator[Row]:
    """``certificate_number`` PII-и сабук аст — бе ``view_sensitive`` маск."""
    rows = (
        annotate_certification_status(
            WorkerCertification.objects.for_company_id(query.company_id), today=query.today
        )
        .filter(_window("expiry_date", query))
        # ``derived_status`` annotate аст — django-stubs онро дар values() намебинад.
        .values(  # type: ignore[misc]
            "worker__worker_number",
            "worker__display_name",
            "certification_type__code",
            "certification_type__name",
            "certificate_number",
            "issued_date",
            "expiry_date",
            "derived_status",
        )
        .order_by("expiry_date", "worker__worker_number", "pk")
    )
    for row in rows:
        yield [
            row["worker__worker_number"],
            row["worker__display_name"],
            row["certification_type__code"],
            row["certification_type__name"],
            _contact(row["certificate_number"], include_sensitive),
            row["issued_date"],
            row["expiry_date"],
            row["derived_status"],
        ]


# =============================================================================
# 9. Мӯҳлати ҳуҷҷатҳои корманд (8.8 — try-import)
# =============================================================================
def _document_expiry_rows(
    query: analytics.AnalyticsQuery, include_sensitive: bool
) -> Iterator[Row]:
    """``document_number`` PII-и сабук аст — бе ``view_sensitive`` маск.

    Бе ``models_safety`` рӯйхати холӣ — 8.8 ҳамзамон сохта мешавад ва
    вобастагии сахт манъ аст (try-import). Статус аз ҲАМОН
    ``annotate_document_status``-и 8.8 меояд.
    """
    try:
        from .models_safety import WorkerDocument  # type: ignore[attr-defined]
        from .services_safety import annotate_document_status  # type: ignore[attr-defined]
    except Exception:  # pragma: no cover — то расидани 8.8
        return
    rows = (
        annotate_document_status(
            WorkerDocument.objects.for_company_id(query.company_id), today=query.today
        )
        .filter(_window("expiry_date", query))
        # ``derived_status_db`` annotate аст — django-stubs онро намебинад.
        .values(  # type: ignore[misc]
            "worker__worker_number",
            "worker__display_name",
            "document_type__code",
            "document_number",
            "issued_date",
            "expiry_date",
            "derived_status_db",
        )
        .order_by("expiry_date", "worker__worker_number", "pk")
    )
    for row in rows:
        yield [
            row["worker__worker_number"],
            row["worker__display_name"],
            row["document_type__code"],
            _contact(row["document_number"], include_sensitive),
            row["issued_date"],
            row["expiry_date"],
            row["derived_status_db"],
        ]


# =============================================================================
# 10. Соатҳои меҳнатии лоиҳа (аз ``services_analytics``)
# =============================================================================
def _project_labor_hours_rows(
    query: analytics.AnalyticsQuery, include_sensitive: bool
) -> Iterator[Row]:
    """АЗ ``services_analytics`` мехонад — файли Excel ва dashboard набояд
    ду рақами гуногун диҳанд (ҳамон қарори Phase 7)."""
    del include_sensitive
    data = analytics.hours_analytics(query)
    for row in data["attendance"]["by_project"]:
        yield [
            row["project_code"],
            row["project_name"],
            row["worked_minutes"],
            row["overtime_minutes"],
            row["worked_minutes"] + row["overtime_minutes"],
        ]


# =============================================================================
# Реестри ҳисоботҳо — манбаи ЯГОНАИ ҳақиқат барои view ва тест
# =============================================================================
REPORTS: dict[str, ReportSpec] = {
    spec.slug: spec
    for spec in (
        ReportSpec(
            slug="workers",
            title="Феҳристи кормандон",
            headers=(
                "worker_number",
                "display_name",
                "status",
                "employment_type",
                "trade",
                "hire_date",
                "end_date",
                "work_phone",
                "work_email",
                "personal_phone",
                "personal_email",
            ),
            build=_workers_rows,
        ),
        ReportSpec(
            slug="project_roster",
            title="Roster-и лоиҳа",
            headers=(
                "project_code",
                "project_name",
                "worker_number",
                "display_name",
                "trade",
                "status",
                "start_date",
                "end_date",
                "allocation_percent",
            ),
            build=_project_roster_rows,
        ),
        ReportSpec(
            slug="contractor_roster",
            title="Roster-и пудратчӣ",
            headers=(
                "contractor_code",
                "contractor_name",
                "contractor_status",
                "worker_number",
                "display_name",
                "worker_status",
                "started_at",
                "ended_at",
            ),
            build=_contractor_roster_rows,
        ),
        ReportSpec(
            slug="attendance",
            title="Ҳозирӣ",
            headers=(
                "date",
                "worker_number",
                "display_name",
                "project_code",
                "status",
                "source",
                "check_in",
                "check_out",
                "worked_minutes",
                "break_minutes",
                "late_minutes",
                "early_leave_minutes",
                "overtime_minutes",
            ),
            build=_attendance_rows,
        ),
        ReportSpec(
            slug="timesheets",
            title="Varaqaҳои корвақт",
            headers=(
                "worker_number",
                "display_name",
                "period_start",
                "period_end",
                "status",
                "regular_minutes",
                "overtime_minutes",
            ),
            build=_timesheets_rows,
        ),
        ReportSpec(
            slug="overtime",
            title="Изофакорӣ",
            headers=("worker_number", "display_name", "date", "minutes", "status"),
            build=_overtime_rows,
        ),
        ReportSpec(
            slug="leave",
            title="Рухсатӣ",
            headers=(
                "worker_number",
                "display_name",
                "leave_type",
                "kind",
                "start_date",
                "end_date",
                "partial_day",
                "status",
            ),
            build=_leave_rows,
        ),
        ReportSpec(
            slug="certification_expiry",
            title="Мӯҳлати сертификатҳо",
            headers=(
                "worker_number",
                "display_name",
                "certification_code",
                "certification_name",
                "certificate_number",
                "issued_date",
                "expiry_date",
                "status",
            ),
            build=_certification_expiry_rows,
        ),
        ReportSpec(
            slug="document_expiry",
            title="Мӯҳлати ҳуҷҷатҳои корманд",
            headers=(
                "worker_number",
                "display_name",
                "document_type",
                "document_number",
                "issued_date",
                "expiry_date",
                "status",
            ),
            build=_document_expiry_rows,
        ),
        ReportSpec(
            slug="project_labor_hours",
            title="Соатҳои меҳнатии лоиҳа",
            headers=(
                "project_code",
                "project_name",
                "worked_minutes",
                "overtime_minutes",
                "total_minutes",
            ),
            build=_project_labor_hours_rows,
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


def build_rows(
    spec: ReportSpec,
    query: analytics.AnalyticsQuery,
    *,
    include_sensitive: bool = False,
) -> list[list[str]]:
    """Сатрҳои БЕЗАРАРи ҳисобот; аз ҳадди сатр гузаштан -> 422."""
    limit = max_rows()
    rows: list[list[str]] = []
    for raw in spec.build(query, include_sensitive):
        if len(rows) >= limit:
            raise err.BulkLimitExceeded(
                "Ҳаҷми ҳисобот аз ҳад зиёд аст — давра ё лоиҳаро маҳдуд кунед.",
                details={"limit": limit, "report": spec.slug},
            )
        rows.append([render_cell(value) for value in raw])
    return rows


def build_report(
    *,
    slug: str,
    export_format: str,
    query: analytics.AnalyticsQuery,
    include_sensitive: bool = False,
) -> tuple[bytes, str, str, int]:
    """``(байтҳо, content_type, номи файл, шумораи сатр)``."""
    spec = resolve_report(slug)
    fmt = resolve_format(export_format)
    headers = list(spec.headers)
    rows = build_rows(spec, query, include_sensitive=include_sensitive)
    if fmt == FORMAT_XLSX:
        content = generate_xlsx(headers, rows, title=spec.slug)
    else:
        content = generate_csv(headers, rows)
    stamp = query.now.strftime("%Y%m%d-%H%M%S")
    filename = f"workforce-{spec.slug}-{stamp}.{fmt}"
    return content, CONTENT_TYPES[fmt], filename, len(rows)


__all__ = [
    "CONTENT_TYPES",
    "EXPORT_PERMISSION",
    "FORMATS",
    "FORMAT_CSV",
    "FORMAT_XLSX",
    "REPORTS",
    "REPORT_SLUGS",
    "SENSITIVE_PERMISSION",
    "ReportSpec",
    "build_report",
    "build_rows",
    "max_rows",
    "report_catalog",
    "resolve_format",
    "resolve_report",
    "sanitize_export_cell",
]
