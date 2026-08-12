"""Суратгирӣ ва тренд (Phase 10.9 — §81, §82, §136).

*** ЧАРО ТРЕНД АЗ СУРАТ МЕХОНАД, НА АЗ ҲИСОБИ ЗИНДА ***

Ҳисоби зинда ба саволи «имрӯз чӣ хел аст» ҷавоб медиҳад. Тренд саволи ДИГАР
мепурсад: «моҳи гузашта чӣ хел буд». Ҷавоби ин саволро аз ҳолати ҷории база
гирифтан ғайриимкон аст — буҷет аз нав тасдиқ мешавад, нуқс баста мешавад,
шартнома бекор мешавад. Аз ин рӯ рақами ҳар рӯз ЯХ карда мешавад
(``ExecutiveSnapshot``) ва тренд маҳз онро мехонад.

*** §136 — ҶАВОБ БОЯД ГӮЯД, КИ РАҚАМ АЗ КУҶОСТ ***

Ҳар ҷавоб ``source`` дорад:

* ``"snapshot"`` — рақамҳо аз суратҳои яхкардашуда, ``as_of`` санаи охирин;
* ``"live"`` — ҳанӯз ягон сурат нест ва ЯК нуқтаи имрӯза аз ҳисоби зинда
  сохта шудааст.

Бе ин майдон роҳбар ду графики шабеҳро якхела мехонд, дар ҳоле ки яке
таърих ва дигаре як нуқтаи имрӯза буд.

*** SCOPE ВА СУРАТИ СAТҲИ ШИРКАТ ***

Сатри ``project IS NULL`` ҷамъи ТАМОМИ ширкат аст. Онро ба корбари МАҲДУД
додан дарзи ошкори scope мебуд. Аз ин рӯ:

* scope бе маҳдудият → сатри сатҳи ширкат хонда мешавад (арзон, як сатр
  ба як рӯз);
* scope бо ЯК лоиҳа → сатри ҳамон лоиҳа;
* scope бо ЧАНД лоиҳа → сатрҳои ҳамон лоиҳаҳо аз рӯи САНА ҷамъ мешаванд.

Ҳар се роҳ ЯК пурсиш мебарад.

*** ЧАРО ``avg`` ВА ``sum`` ДУ ҶАМЪКУНАКИ ГУНОГУНАНД ***

«Пешрафт 40%» -и ду лоиҳа 80% намешавад. Ҳар ченак дар реестр ошкоро эълон
мекунад, ки чӣ гуна ҷамъ мешавад, ва ҳеҷ ҷо тахмин нест.
"""

from __future__ import annotations

import datetime as dt
from dataclasses import dataclass
from decimal import Decimal
from typing import Any, Final

from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone

from apps.common import exceptions as err

from . import services_engine as engine
from .models_snapshot import ExecutiveSnapshot, SnapshotSource

__all__ = [
    "TREND_METRICS",
    "TREND_METRIC_CODES",
    "TREND_WINDOWS",
    "TrendMetric",
    "capture_executive_snapshots",
    "metric_catalog",
    "resolve_metric",
    "resolve_window",
    "trend",
]

_ZERO: Final = Decimal("0")
_MONEY_Q: Final = Decimal("0.01")
_HUNDRED: Final = Decimal("100")

AGG_SUM: Final = "sum"
AGG_AVG: Final = "avg"

SOURCE_SNAPSHOT: Final = "snapshot"
SOURCE_LIVE: Final = "live"


@dataclass(frozen=True)
class TrendMetric:
    """Як ченаки сурат.

    ``row_field`` майдони сатри лоиҳаи ``services_engine`` аст — маҳз ҳамин
    боис мешавад, ки тренд ва мизи корӣ ҳеҷ гоҳ ду рақами гуногун надиҳанд.
    ``None`` маънои «манбаи ин ченак берун аз сатр аст» дорад (ҳоло танҳо
    хатар).

    ``permission`` дарвозаи §107 аст: ченаки домени манъшуда умуман хонда
    намешавад.
    """

    code: str
    unit: str
    permission: str
    aggregate: str
    row_field: str | None
    name_key: str


def _metric(code: str, unit: str, permission: str, aggregate: str, row_field: str | None):
    return TrendMetric(
        code=code,
        unit=unit,
        permission=permission,
        aggregate=aggregate,
        row_field=row_field,
        name_key=f"executive.trend.{code}",
    )


#: §81 — маҳз ин ченакҳо ҳар рӯз ях карда мешаванд. Рӯйхат ҚАСДАН кӯтоҳ аст:
#: сурат бояд арзон бошад ва «ҳама чизро ҳар рӯз нигоҳ доштан» ҷадвали
#: садҳазорсатраи бефоида месохт. Ҳар банд ба саволи роҳбарӣ ҷавоб медиҳад,
#: на «чунки маълумот ҳаст».
TREND_METRICS: Final[dict[str, TrendMetric]] = {
    metric.code: metric
    for metric in (
        # --- фурӯш -----------------------------------------------------------
        _metric("sales.units_sold", "count", "executive.view_sales", AGG_SUM, "units_sold"),
        _metric(
            "sales.value_sold",
            "currency",
            "executive.view_sales",
            AGG_SUM,
            "inventory_value_sold",
        ),
        # --- ҷамъоварӣ (пули МУШТАРӢ — §70) ----------------------------------
        _metric(
            "cash.collected",
            "currency",
            "executive.view_customers",
            AGG_SUM,
            "receivables_paid",
        ),
        _metric(
            "customers.receivables_overdue",
            "currency",
            "executive.view_customers",
            AGG_SUM,
            "receivables_overdue",
        ),
        _metric(
            "customers.receivables_overdue_items",
            "count",
            "executive.view_customers",
            AGG_SUM,
            "receivables_overdue_items",
        ),
        # --- пешрафт ---------------------------------------------------------
        _metric(
            "construction.progress_actual",
            "percent",
            "executive.view_operations",
            AGG_AVG,
            "progress_actual",
        ),
        # --- буҷет / факт / пешбинӣ (хароҷоти ЛОИҲА — §70) -------------------
        _metric(
            "finance.budget", "currency", "executive.view_financial", AGG_SUM, "current_budget"
        ),
        _metric("finance.actual", "currency", "executive.view_financial", AGG_SUM, "actual"),
        _metric("finance.forecast", "currency", "executive.view_financial", AGG_SUM, "eac"),
        # --- сифат -----------------------------------------------------------
        _metric(
            "quality.defects_critical_open",
            "count",
            "executive.view_operations",
            AGG_SUM,
            "defects_critical_open",
        ),
        # --- қувваи корӣ ------------------------------------------------------
        _metric(
            "workforce.headcount",
            "count",
            "executive.view_workforce",
            AGG_SUM,
            "workforce_roster",
        ),
        # --- хатар ------------------------------------------------------------
        # Домени ``risk`` дар ``engine.DOMAIN_PERMISSIONS`` НЕСТ ва ин қасдан:
        # шумораи хатари кушода на маблағ дорад ва на PII.
        _metric("risk.open_risks", "count", "executive.view", AGG_SUM, None),
    )
}

TREND_METRIC_CODES: Final[tuple[str, ...]] = tuple(TREND_METRICS)

#: Тирезаҳои §82. ``12m`` аз рӯи МОҲ гурӯҳбандӣ мешавад — 365 нуқта дар як
#: график хонда намешавад ва ҷавобро бесабаб калон мекунад.
WINDOW_7D: Final = "7d"
WINDOW_30D: Final = "30d"
WINDOW_90D: Final = "90d"
WINDOW_12M: Final = "12m"

TREND_WINDOWS: Final[dict[str, int]] = {
    WINDOW_7D: 7,
    WINDOW_30D: 30,
    WINDOW_90D: 90,
    WINDOW_12M: 365,
}
DEFAULT_WINDOW: Final = WINDOW_30D

#: Ҳадди нуқтаҳои ҷавоб — муҳофиз аз ҷадвали беохир, агар рӯзе тирезаи нав
#: илова шавад.
MAX_POINTS: Final = 400


# =============================================================================
# Форматкунӣ
# =============================================================================
def _dec(value: Any) -> Decimal:
    if value is None:
        return _ZERO
    if isinstance(value, Decimal):
        return value
    return Decimal(str(value))


def _num(value: Any) -> str:
    """Рақам ҳамчун САТР бо ду рақами аср — ниг. docstring-и ``models_snapshot``."""
    return str(_dec(value).quantize(_MONEY_Q))


# =============================================================================
# Суратгирӣ
# =============================================================================
def _open_risk_counts(company_id: Any) -> dict[str | None, int]:
    """``project_id (str) | None -> шумораи хатари КУШОДА`` — ЯК пурсиш.

    Калиди ``None`` хатарҳои сатҳи ШИРКАТанд (``project IS NULL``); онҳо ба
    ҳеҷ сатри лоиҳа намераванд, вале дар ҷамъбасти ширкат ҳастанд.
    """
    from .models_risk import OPEN_RISK_STATUSES, ProjectRisk

    rows = (
        ProjectRisk.objects.for_company_id(company_id)
        .filter(Q(status__in=list(OPEN_RISK_STATUSES)))
        .values("project_id")
        .annotate(total=Count("pk"))
        .order_by()
    )
    return {(str(row["project_id"]) if row["project_id"] else None): row["total"] for row in rows}


def _row_metrics(row: dict[str, Any], risks: dict[str | None, int]) -> dict[str, str]:
    """Ченакҳои ЯК лоиҳа. Майдони набуда УМУМАН калид намегирад.

    Суратгирӣ бо ``system_query`` меравад (ҳамаи иҷозатҳо), бинобар ин дар
    амал ҳамаи майдонҳо ҳастанд. Санҷиш ҳамоно мемонад: агар рӯзе сатр
    маскшуда ба ин ҷо расад, сурати ``0``-и бардурӯғ сохта намешавад.
    """
    metrics: dict[str, str] = {}
    for metric in TREND_METRICS.values():
        if metric.row_field is None:
            continue
        if metric.row_field in row:
            metrics[metric.code] = _num(row[metric.row_field])
    metrics["risk.open_risks"] = _num(risks.get(row["project_id"], 0))
    return metrics


def _company_metrics(rows: list[dict[str, Any]], risks: dict[str | None, int]) -> dict[str, str]:
    """Ҷамъбасти ширкат — АЗ ҲАМОН сатрҳо, ҳеҷ пурсиши нав.

    ``avg`` ва ``sum`` фарқ мекунанд — ниг. docstring-и модул.
    """
    metrics: dict[str, str] = {}
    count = Decimal(len(rows)) if rows else Decimal("1")
    for metric in TREND_METRICS.values():
        if metric.row_field is None:
            continue
        values = [_dec(row[metric.row_field]) for row in rows if metric.row_field in row]
        if not values:
            continue
        total = sum(values, _ZERO)
        metrics[metric.code] = _num(total if metric.aggregate == AGG_SUM else total / count)
    metrics["risk.open_risks"] = _num(sum(risks.values()))
    return metrics


def _upsert(
    *,
    company_id: Any,
    project_id: Any | None,
    as_of: dt.date,
    today: dt.date,
    metrics: dict[str, str],
    actor: Any,
) -> ExecutiveSnapshot:
    """Upsert бо ҳамон қоидаи ``construction.services_rollup.capture_snapshots``.

    Рӯзи ГУЗАШТА бознависӣ НАМЕШАВАД: ҳисоботи бастаи моҳи гузашта набояд аз
    иҷрои имрӯзаи вазифа тағйир ёбад. Рӯзи ҶОРӢ навсозӣ мешавад — он ҳанӯз
    ҳолати кории имрӯза аст.

    Сатри НАБУДАи рӯзи гузашта ҳамоно сохта мешавад: пур кардани холигии
    рӯзи гумшуда иҷозат аст, БОЗНАВИСӢ — не.
    """
    existing = (
        ExecutiveSnapshot.objects.for_company_id(company_id)
        .filter(project_id=project_id, snapshot_date=as_of)
        .first()
    )
    if existing is not None and as_of < today:
        return existing
    if existing is None:
        return ExecutiveSnapshot.objects.create(
            company_id=company_id,
            project_id=project_id,
            snapshot_date=as_of,
            metrics=metrics,
            source=SnapshotSource.DAILY_TASK if actor is None else SnapshotSource.MANUAL,
            created_by=actor,
        )
    existing.metrics = metrics
    existing.source = SnapshotSource.DAILY_TASK if actor is None else SnapshotSource.MANUAL
    existing.updated_by = actor
    existing.row_version += 1
    existing.save()
    return existing


def capture_executive_snapshots(
    company,
    *,
    as_of: dt.date | None = None,
    actor: Any = None,
) -> list[ExecutiveSnapshot]:
    """Суратҳои рӯзро мебандад: ЯК сатри ширкат + ЯК сатр ба ҳар лоиҳа.

    Ҳисоб бо ``services_alert.system_query`` меравад — бе корбар ва бо ҲАМАИ
    иҷозатҳо. Ин ҳатмист: сурат бояд ПУРРА бошад, вагарна корбари дорои
    ``view_financial`` фардо графики бе буҷет медид, зеро вазифаро корбари
    бе он иҷозат ба кор андохта буд.

    Буҷети пурсиш: 25 (муҳаррик) + 1 (хатар) + ``2×(N+1)`` барои upsert.
    """
    from .services_alert import system_query

    today = timezone.localdate()
    day = as_of or today
    moment = timezone.make_aware(dt.datetime.combine(day, dt.time(12, 0)))
    query = system_query(company, now=moment)
    rows = engine.project_kpi_rows(query)
    risks = _open_risk_counts(query.company_id)

    saved: list[ExecutiveSnapshot] = []
    with transaction.atomic():
        saved.append(
            _upsert(
                company_id=query.company_id,
                project_id=None,
                as_of=day,
                today=today,
                metrics=_company_metrics(rows, risks),
                actor=actor,
            )
        )
        for row in rows:
            saved.append(
                _upsert(
                    company_id=query.company_id,
                    project_id=row["project_id"],
                    as_of=day,
                    today=today,
                    metrics=_row_metrics(row, risks),
                    actor=actor,
                )
            )
    return saved


# =============================================================================
# Хониши тренд
# =============================================================================
def resolve_metric(code: str | None) -> TrendMetric:
    metric = TREND_METRICS.get((code or "").strip())
    if metric is None:
        raise err.ValidationError(
            "Ченаки тренд номаълум аст.",
            details={"field": "metric", "allowed": list(TREND_METRIC_CODES)},
        )
    return metric


def resolve_window(code: str | None) -> str:
    window = (code or DEFAULT_WINDOW).strip()
    if window not in TREND_WINDOWS:
        raise err.ExecutiveDateRangeInvalid(
            details={"field": "window", "allowed": list(TREND_WINDOWS)},
        )
    return window


def metric_catalog() -> list[dict[str, str]]:
    """Реестр барои frontend — ном, воҳид ва иҷозати ҳар ченак."""
    return [
        {
            "code": metric.code,
            "name_key": metric.name_key,
            "unit": metric.unit,
            "aggregate": metric.aggregate,
            "permission": metric.permission,
        }
        for metric in TREND_METRICS.values()
    ]


def _snapshot_rows(query: engine.ExecutiveQuery, start: dt.date, end: dt.date) -> list[dict]:
    """Сатрҳои сурат бо scope-и дуруст — ЯК пурсиш. Ниг. docstring-и модул."""
    base = ExecutiveSnapshot.objects.for_company_id(query.company_id).filter(
        snapshot_date__gte=start, snapshot_date__lte=end
    )
    explicit = query.project_id
    if explicit is not None:
        base = base.filter(project_id=explicit)
    elif query.project_ids is None:
        base = base.filter(project__isnull=True)
    else:
        base = base.filter(project_id__in=list(query.project_ids))
    return list(base.order_by("snapshot_date", "project_id").values("snapshot_date", "metrics"))


def _fold(rows: list[dict], metric: TrendMetric) -> list[tuple[dt.date, Decimal]]:
    """Сатрҳоро ба ҷуфти ``(сана, қимат)`` табдил медиҳад.

    Дар як сана метавонад чанд сатр бошад (scope-и чандлоиҳагӣ) — онҳо аз
    рӯи қоидаи ХУДИ ЧЕНАК ҷамъ мешаванд, на ҳамеша бо ``sum``.
    """
    buckets: dict[dt.date, list[Decimal]] = {}
    for row in rows:
        raw = (row["metrics"] or {}).get(metric.code)
        if raw is None:
            continue
        buckets.setdefault(row["snapshot_date"], []).append(_dec(raw))
    points: list[tuple[dt.date, Decimal]] = []
    for day in sorted(buckets):
        values = buckets[day]
        total = sum(values, _ZERO)
        points.append((day, total if metric.aggregate == AGG_SUM else total / Decimal(len(values))))
    return points


def _monthly(points: list[tuple[dt.date, Decimal]]) -> list[tuple[dt.date, Decimal]]:
    """Тирезаи ``12m`` — сурати ОХИРИНИ ҳар моҳ.

    Миёнаи моҳ ин ҷо нодуруст мебуд: «буҷет» ва «шумораи корманд» ченакҳои
    ҲОЛАТанд, на ҷараён, ва миёнаи моҳи онҳо ҳеҷ маъно надорад. Сурати
    охирин ба саволи «дар охири моҳ чӣ хел буд» ҷавоб медиҳад.
    """
    latest: dict[tuple[int, int], tuple[dt.date, Decimal]] = {}
    for day, value in points:
        latest[(day.year, day.month)] = (day, value)
    return [latest[key] for key in sorted(latest)]


def _live_point(query: engine.ExecutiveQuery, metric: TrendMetric) -> Decimal | None:
    """Як нуқтаи ИМРӮЗА аз ҳисоби зинда — вақте ҳанӯз ягон сурат нест.

    Ин ҷои ЯГОНАест, ки тренд рақами зинда бармегардонад, ва ҷавоб инро бо
    ``source="live"`` ошкоро мегӯяд (§136).
    """
    rows = engine.project_kpi_rows(query, use_cache=True)
    if metric.row_field is None:
        risks = _open_risk_counts(query.company_id)
        if query.project_ids is None:
            return _dec(sum(risks.values()))
        return _dec(sum(risks.get(str(pk), 0) for pk in query.project_ids))
    values = [_dec(row[metric.row_field]) for row in rows if metric.row_field in row]
    if not values:
        return None
    total = sum(values, _ZERO)
    return total if metric.aggregate == AGG_SUM else total / Decimal(len(values))


def trend(
    query: engine.ExecutiveQuery,
    *,
    metric_code: str | None,
    window_code: str | None = None,
) -> dict[str, Any]:
    """``GET /executive/trends/`` — ҳам диаграмма ҳам ҷадвал (§82).

    ``points`` барои диаграмма (сана + қимат), ``table`` барои ҷадвал (илова
    бо ``delta``/``delta_percent``). Ҳарду аз ЯК рӯйхат сохта мешаванд —
    вагарна график ва ҷадвал рӯзе ду ҳикоя мегуфтанд.

    ``delta`` дар СЕРВЕР ҳисоб мешавад (ҳамон қарори ``kpi_values``): агар
    мизоҷ онро мешумурд, веб ва мобил ду фоизи гуногун нишон медоданд.
    """
    metric = resolve_metric(metric_code)
    if not query.allows(metric.permission):
        raise err.ExecutiveAccessDenied(
            details={"metric": metric.code, "permission": metric.permission}
        )
    window = resolve_window(window_code)
    end = query.today
    start = end - dt.timedelta(days=TREND_WINDOWS[window] - 1)

    rows = _snapshot_rows(query, start, end)
    points = _fold(rows, metric)
    if window == WINDOW_12M:
        points = _monthly(points)
    points = points[-MAX_POINTS:]

    source = SOURCE_SNAPSHOT
    if not points:
        # Ҳеҷ сурат нест — ЯК нуқтаи зинда, бо эълони ошкор (§136).
        value = _live_point(query, metric)
        points = [] if value is None else [(end, value)]
        source = SOURCE_LIVE

    series = [{"date": day, "value": _num(value)} for day, value in points]
    table: list[dict[str, Any]] = []
    previous: Decimal | None = None
    for day, value in points:
        delta = None if previous is None else value - previous
        table.append(
            {
                "date": day,
                "value": _num(value),
                "delta": None if delta is None else _num(delta),
                "delta_percent": (
                    None
                    if delta is None or previous is None or previous == _ZERO
                    else _num(delta / previous * _HUNDRED)
                ),
            }
        )
        previous = value

    return {
        "metric": metric.code,
        "name_key": metric.name_key,
        "unit": metric.unit,
        "aggregate": metric.aggregate,
        "window": window,
        "date_from": start,
        "date_to": end,
        # §136 — маълумот аз сурат аст ё зинда, ва то кай нав аст.
        "source": source,
        "as_of": points[-1][0] if points else None,
        "points": series,
        "table": table,
        "generated_at": query.now,
        "filters": {
            "project": str(query.project_id) if query.project_id else None,
            "portfolio": str(query.portfolio_id) if query.portfolio_id else None,
        },
    }
