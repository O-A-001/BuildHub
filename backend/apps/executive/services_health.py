"""Саломатии лоиҳа (§28, §29, §137, §138) — ЯГОНА ҷои ин мантиқ.

*** ҲЕҶ SCORE-И BLACK-BOX ***

Дар лоиҳаҳои ҳамшабеҳ «саломатии лоиҳа» одатан як рақами 0–100 мешавад, ки
аз куҷо омаданашро ҳеҷ кас шарҳ дода наметавонад. Ин ҷо чунин рақам ҚАСДАН
сохта нашудааст. Ба ҷои он:

* саломатӣ аз ШАШ ченаки МУСТАҚИЛ ҷамъ мешавад (``schedule``, ``cost``,
  ``quality``, ``procurement``, ``workforce``, ``customer``);
* ҳар ченак ҳолати ХУДРО (``good|warning|critical``), ҶАЗОи худро
  (``points``) ва САБАБИ МОШИНИИ худро (``reason_key``) медиҳад;
* ҳар остона КОНСТАНТАИ НОМДОРи ин модул аст — ҳеҷ рақами ҷодугарӣ дар
  дохили ``if`` нест. Тағйири сиёсат = тағйири як константа ва он дар
  ``git blame`` намоён мемонад.

Яъне UI метавонад бигӯяд «лоиҳа сурх аст, зеро ҷадвал 45 рӯз қафо мондааст
ва ду нуқси критикӣ кушода аст» — на «саломатӣ 38 бол».

*** СИЁСАТИ УМУМӢ ***

1. Агар ягон ченаки ҲАТМӢ (``CRITICAL_DIMENSIONS``) ``critical`` бошад →
   лоиҳа ``critical``. Ҳеҷ ҷамъбасти хубе қафомонии 60-рӯзаро наметавонад
   бипӯшонад.
2. Вагарна аз рӯи ҶАМЪИ ҷазо: ``healthy`` → ``watch`` → ``at_risk``.

*** ЧЕНАКИ БЕ МАЪЛУМОТ ***

Агар ченак маълумот НАДОШТА бошад (масалан лоиҳа ҳанӯз ягон сурати пешрафт
надорад), он ``unknown`` мегирад ва ҶАЗО НАМЕДИҲАД. Ин муҳим аст: лоиҳаи нав
набояд танҳо аз сабаби холӣ будан «сурх» шавад — вагарна ҳамаи лоиҳаҳои нав
дар мизи корӣ сурх мешуданд ва ранг маънои худро гум мекард.

*** BEKОРКУНИИ ДАСТӢ (§138) ***

``ProjectHealthOverride`` ҳолати ҳисобшударо ҲЕҶ ГОҲ бознависӣ намекунад.
Ҷавоб ҳар дуро дар бар мегирад: ``system_status`` (ҳисоб) ва ``override``
(қарори дастӣ). Дар ин ҳолат ``status`` ба ҳолати дастӣ баробар мешавад,
вале ``system_status`` дар паҳлӯи он мемонад ва ҳеҷ гоҳ пинҳон намешавад —
тести №15 маҳз ҳаминро мебандад.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal
from typing import Any, Final

from django.utils import timezone

__all__ = [
    "CRITICAL_DIMENSIONS",
    "DIMENSION_CODES",
    "HEALTH_AT_RISK",
    "HEALTH_CRITICAL",
    "HEALTH_HEALTHY",
    "HEALTH_STATUSES",
    "HEALTH_WATCH",
    "STATUS_CRITICAL",
    "STATUS_GOOD",
    "STATUS_UNKNOWN",
    "STATUS_WARNING",
    "active_override",
    "health_counts",
    "override_map",
    "project_health",
]

# =============================================================================
# Луғатҳо
# =============================================================================
STATUS_GOOD: Final = "good"
STATUS_WARNING: Final = "warning"
STATUS_CRITICAL: Final = "critical"
STATUS_UNKNOWN: Final = "unknown"

HEALTH_HEALTHY: Final = "healthy"
HEALTH_WATCH: Final = "watch"
HEALTH_AT_RISK: Final = "at_risk"
HEALTH_CRITICAL: Final = "critical"

#: Манбаи ЯГОНАИ ҳақиқат — frontend аз ҳамин рӯйхат харитаи ранг месозад ва
#: ``ProjectHealthOverride.manual_status`` маҳз бо он тасдиқ мешавад.
HEALTH_STATUSES: Final[tuple[str, ...]] = (
    HEALTH_HEALTHY,
    HEALTH_WATCH,
    HEALTH_AT_RISK,
    HEALTH_CRITICAL,
)

DIM_SCHEDULE: Final = "schedule"
DIM_COST: Final = "cost"
DIM_QUALITY: Final = "quality"
DIM_PROCUREMENT: Final = "procurement"
DIM_WORKFORCE: Final = "workforce"
DIM_CUSTOMER: Final = "customer"

DIMENSION_CODES: Final[tuple[str, ...]] = (
    DIM_SCHEDULE,
    DIM_COST,
    DIM_QUALITY,
    DIM_PROCUREMENT,
    DIM_WORKFORCE,
    DIM_CUSTOMER,
)

#: Ченакҳое, ки ``critical``-и онҳо ФАВРАН тамоми лоиҳаро ``critical``
#: мекунад. Танҳо се ченак: ҷадвал, хароҷот ва сифат. Таъминот, қувваи корӣ
#: ва муштарӣ ҷазо медиҳанд, вале ҳукм намекунанд — набудани як бригада
#: муваққатӣ лоиҳаро вайрон намекунад, вале се моҳ қафомонӣ мекунад.
CRITICAL_DIMENSIONS: Final[frozenset[str]] = frozenset({DIM_SCHEDULE, DIM_COST, DIM_QUALITY})


# =============================================================================
# Остонаҳо — ҲАР РАҚАМИ СИЁСАТ ИН ҶОСТ
# =============================================================================
#: --- Ҷадвал ---------------------------------------------------------------
#: Қафомонӣ дар рӯзи КОРӢ (``ProgressSnapshot.schedule_delay_days``).
SCHEDULE_DELAY_WARNING_DAYS: Final = 7
SCHEDULE_DELAY_CRITICAL_DAYS: Final = 30
#: Инҳирофи пешрафт (воқеӣ − нақшавӣ) дар банди фоиз.
SCHEDULE_VARIANCE_WARNING: Final = Decimal("-5.00")
SCHEDULE_VARIANCE_CRITICAL: Final = Decimal("-15.00")
#: Сурати кӯҳна: агар охирин сурат аз ин қадар рӯз пеш бошад, рақамҳои
#: пешрафт дигар боварибахш нестанд.
SCHEDULE_SNAPSHOT_STALE_DAYS: Final = 14

#: --- Хароҷот ---------------------------------------------------------------
#: ``VAC`` ҳамчун ҲИССАИ буҷет (манфӣ = аз буҷет баромадан).
COST_VAC_WARNING_RATIO: Final = Decimal("-0.02")  # 2% аз буҷет
COST_VAC_CRITICAL_RATIO: Final = Decimal("-0.10")  # 10% аз буҷет
#: Истифодаи буҷет: аз ин фоиз болотар ҳатто бе VAC-и манфӣ ҳушдор аст.
COST_UTILIZATION_WARNING: Final = Decimal("90.00")
COST_UTILIZATION_CRITICAL: Final = Decimal("100.00")

#: --- Сифат ------------------------------------------------------------------
QUALITY_CRITICAL_DEFECTS_WARNING: Final = 1
QUALITY_CRITICAL_DEFECTS_CRITICAL: Final = 3
QUALITY_OVERDUE_DEFECTS_WARNING: Final = 5
QUALITY_OVERDUE_DEFECTS_CRITICAL: Final = 15
#: Фоизи гузариши санҷиш (0..1). Махраҷи хеле хурд ба ҳисоб гирифта
#: намешавад — ду санҷиш «сифати лоиҳа» нест.
QUALITY_PASS_RATE_WARNING: Final = Decimal("0.9000")
QUALITY_PASS_RATE_CRITICAL: Final = Decimal("0.7000")
QUALITY_PASS_RATE_MIN_SAMPLE: Final = 5

#: --- Таъминот ---------------------------------------------------------------
PROCUREMENT_OVERDUE_ORDERS_WARNING: Final = 1
PROCUREMENT_OVERDUE_ORDERS_CRITICAL: Final = 5

#: --- Қувваи корӣ ------------------------------------------------------------
#: Ҳиссаи ҳозирбудагон нисбат ба рӯйхат (0..1).
WORKFORCE_PRESENCE_WARNING: Final = Decimal("0.7000")
WORKFORCE_PRESENCE_CRITICAL: Final = Decimal("0.4000")

#: --- Муштарӣ ----------------------------------------------------------------
#: Ҳиссаи қарзи мӯҳлатгузашта дар ҷадвали пурра (0..1).
CUSTOMER_OVERDUE_RATIO_WARNING: Final = Decimal("0.1000")
CUSTOMER_OVERDUE_RATIO_CRITICAL: Final = Decimal("0.3000")

#: Ҷазои ҳар ҳолат. Ҷамъ ба ҳолати умумӣ табдил меёбад (ниг. поин).
POINTS: Final[dict[str, int]] = {
    STATUS_GOOD: 0,
    STATUS_UNKNOWN: 0,
    STATUS_WARNING: 1,
    STATUS_CRITICAL: 3,
}

#: Марзи ҳолати умумӣ аз рӯи ҶАМЪИ ҷазо.
WATCH_POINTS: Final = 1
AT_RISK_POINTS: Final = 3

_ZERO = Decimal("0")


def _dec(value: Any) -> Decimal:
    if value is None:
        return _ZERO
    if isinstance(value, Decimal):
        return value
    return Decimal(str(value))


def _dimension(
    code: str, status: str, reason_key: str, detail: dict[str, Any] | None = None
) -> dict[str, Any]:
    """Як ченак. ``reason_key`` калиди i18n аст, на матни тайёр — тарҷума
    дар frontend зиндагӣ мекунад ва backend забони корбарро тахмин намезанад.
    """
    return {
        "code": code,
        "status": status,
        "points": POINTS[status],
        "reason_key": f"executive.health.{code}.{reason_key}",
        "detail": detail or {},
    }


# =============================================================================
# Ченакҳо
# =============================================================================
def _schedule_dimension(row: dict[str, Any], today: dt.date) -> dict[str, Any]:
    if "schedule_delay_days" not in row:
        return _dimension(DIM_SCHEDULE, STATUS_UNKNOWN, "no_access")
    as_of = row.get("progress_as_of")
    if as_of is None:
        return _dimension(DIM_SCHEDULE, STATUS_UNKNOWN, "no_snapshot")
    if isinstance(as_of, dt.datetime):
        as_of = as_of.date()
    age = (today - as_of).days
    if age > SCHEDULE_SNAPSHOT_STALE_DAYS:
        # Сурати кӯҳна ҷазо НАМЕДИҲАД, вале «сабз» ҳам намешавад: ҳисоботи
        # нав нест ва ҳар хулоса дар бораи ҷадвал тахмин мешавад.
        return _dimension(
            DIM_SCHEDULE,
            STATUS_UNKNOWN,
            "stale_snapshot",
            {"snapshot_age_days": age, "stale_after_days": SCHEDULE_SNAPSHOT_STALE_DAYS},
        )

    delay = int(row.get("schedule_delay_days") or 0)
    variance = _dec(row.get("progress_variance"))
    detail = {
        "delay_days": delay,
        "progress_variance": str(variance),
        "warning_delay_days": SCHEDULE_DELAY_WARNING_DAYS,
        "critical_delay_days": SCHEDULE_DELAY_CRITICAL_DAYS,
    }
    if delay >= SCHEDULE_DELAY_CRITICAL_DAYS:
        return _dimension(DIM_SCHEDULE, STATUS_CRITICAL, "delay_critical", detail)
    if variance <= SCHEDULE_VARIANCE_CRITICAL:
        return _dimension(DIM_SCHEDULE, STATUS_CRITICAL, "variance_critical", detail)
    if delay >= SCHEDULE_DELAY_WARNING_DAYS:
        return _dimension(DIM_SCHEDULE, STATUS_WARNING, "delay_warning", detail)
    if variance <= SCHEDULE_VARIANCE_WARNING:
        return _dimension(DIM_SCHEDULE, STATUS_WARNING, "variance_warning", detail)
    return _dimension(DIM_SCHEDULE, STATUS_GOOD, "on_track", detail)


def _cost_dimension(row: dict[str, Any]) -> dict[str, Any]:
    if "vac" not in row:
        # Корбари бе ``executive.view_financial``. Ченак ``unknown`` мешавад
        # ва ҷазо намедиҳад — вагарна саломатии ҳамон лоиҳа ба ду корбар ду
        # хел менамуд ва ин худаш ништи маълумот мешуд.
        return _dimension(DIM_COST, STATUS_UNKNOWN, "no_access")
    budget = _dec(row.get("current_budget"))
    if budget <= _ZERO:
        return _dimension(DIM_COST, STATUS_UNKNOWN, "no_budget")
    vac = _dec(row.get("vac"))
    ratio = vac / budget
    utilization = _dec(row.get("actual")) / budget * Decimal("100")
    detail = {
        "vac": str(vac),
        "current_budget": str(budget),
        "vac_ratio": str(ratio.quantize(Decimal("0.0001"))),
        "utilization_percent": str(utilization.quantize(Decimal("0.01"))),
        "warning_ratio": str(COST_VAC_WARNING_RATIO),
        "critical_ratio": str(COST_VAC_CRITICAL_RATIO),
    }
    if ratio <= COST_VAC_CRITICAL_RATIO or utilization >= COST_UTILIZATION_CRITICAL:
        return _dimension(DIM_COST, STATUS_CRITICAL, "overrun_critical", detail)
    if ratio <= COST_VAC_WARNING_RATIO or utilization >= COST_UTILIZATION_WARNING:
        return _dimension(DIM_COST, STATUS_WARNING, "overrun_warning", detail)
    return _dimension(DIM_COST, STATUS_GOOD, "within_budget", detail)


def _quality_dimension(row: dict[str, Any]) -> dict[str, Any]:
    if "defects_open" not in row:
        return _dimension(DIM_QUALITY, STATUS_UNKNOWN, "no_access")
    critical_open = int(row.get("defects_critical_open") or 0)
    overdue = int(row.get("defects_overdue") or 0)
    decided = int(row.get("inspections_decided") or 0)
    pass_rate = _dec(row.get("inspection_pass_rate"))
    detail = {
        "critical_open": critical_open,
        "overdue": overdue,
        "inspections_decided": decided,
        "pass_rate": str(pass_rate),
        "min_sample": QUALITY_PASS_RATE_MIN_SAMPLE,
    }
    if critical_open >= QUALITY_CRITICAL_DEFECTS_CRITICAL:
        return _dimension(DIM_QUALITY, STATUS_CRITICAL, "critical_defects", detail)
    if overdue >= QUALITY_OVERDUE_DEFECTS_CRITICAL:
        return _dimension(DIM_QUALITY, STATUS_CRITICAL, "overdue_defects_critical", detail)
    if decided >= QUALITY_PASS_RATE_MIN_SAMPLE and pass_rate <= QUALITY_PASS_RATE_CRITICAL:
        return _dimension(DIM_QUALITY, STATUS_CRITICAL, "pass_rate_critical", detail)
    if critical_open >= QUALITY_CRITICAL_DEFECTS_WARNING:
        return _dimension(DIM_QUALITY, STATUS_WARNING, "critical_defects_warning", detail)
    if overdue >= QUALITY_OVERDUE_DEFECTS_WARNING:
        return _dimension(DIM_QUALITY, STATUS_WARNING, "overdue_defects_warning", detail)
    if decided >= QUALITY_PASS_RATE_MIN_SAMPLE and pass_rate <= QUALITY_PASS_RATE_WARNING:
        return _dimension(DIM_QUALITY, STATUS_WARNING, "pass_rate_warning", detail)
    if (
        decided == 0
        and critical_open == 0
        and overdue == 0
        and int(row.get("defects_total") or 0) == 0
    ):
        return _dimension(DIM_QUALITY, STATUS_UNKNOWN, "no_data", detail)
    return _dimension(DIM_QUALITY, STATUS_GOOD, "acceptable", detail)


def _procurement_dimension(row: dict[str, Any]) -> dict[str, Any]:
    if "procurement_orders_overdue" not in row:
        return _dimension(DIM_PROCUREMENT, STATUS_UNKNOWN, "no_access")
    overdue = int(row.get("procurement_orders_overdue") or 0)
    pending = int(row.get("procurement_requests_pending") or 0)
    detail = {
        "orders_overdue": overdue,
        "requests_pending": pending,
        "warning_threshold": PROCUREMENT_OVERDUE_ORDERS_WARNING,
        "critical_threshold": PROCUREMENT_OVERDUE_ORDERS_CRITICAL,
    }
    if overdue >= PROCUREMENT_OVERDUE_ORDERS_CRITICAL:
        return _dimension(DIM_PROCUREMENT, STATUS_CRITICAL, "deliveries_critical", detail)
    if overdue >= PROCUREMENT_OVERDUE_ORDERS_WARNING:
        return _dimension(DIM_PROCUREMENT, STATUS_WARNING, "deliveries_warning", detail)
    return _dimension(DIM_PROCUREMENT, STATUS_GOOD, "on_schedule", detail)


def _workforce_dimension(row: dict[str, Any]) -> dict[str, Any]:
    if "workforce_roster" not in row:
        return _dimension(DIM_WORKFORCE, STATUS_UNKNOWN, "no_access")
    roster = int(row.get("workforce_roster") or 0)
    if roster == 0:
        return _dimension(DIM_WORKFORCE, STATUS_UNKNOWN, "no_roster")
    present = int(row.get("workforce_present_today") or 0)
    ratio = (Decimal(present) / Decimal(roster)).quantize(Decimal("0.0001"))
    detail = {
        "roster": roster,
        "present_today": present,
        "presence_ratio": str(ratio),
        "warning_ratio": str(WORKFORCE_PRESENCE_WARNING),
        "critical_ratio": str(WORKFORCE_PRESENCE_CRITICAL),
    }
    if ratio <= WORKFORCE_PRESENCE_CRITICAL:
        return _dimension(DIM_WORKFORCE, STATUS_CRITICAL, "presence_critical", detail)
    if ratio <= WORKFORCE_PRESENCE_WARNING:
        return _dimension(DIM_WORKFORCE, STATUS_WARNING, "presence_warning", detail)
    return _dimension(DIM_WORKFORCE, STATUS_GOOD, "staffed", detail)


def _customer_dimension(row: dict[str, Any]) -> dict[str, Any]:
    if "receivables_overdue" not in row:
        return _dimension(DIM_CUSTOMER, STATUS_UNKNOWN, "no_access")
    scheduled = _dec(row.get("receivables_scheduled"))
    if scheduled <= _ZERO:
        return _dimension(DIM_CUSTOMER, STATUS_UNKNOWN, "no_schedule")
    overdue = _dec(row.get("receivables_overdue"))
    ratio = (overdue / scheduled).quantize(Decimal("0.0001"))
    detail = {
        "overdue": str(overdue),
        "scheduled": str(scheduled),
        "overdue_ratio": str(ratio),
        "overdue_items": int(row.get("receivables_overdue_items") or 0),
        "warning_ratio": str(CUSTOMER_OVERDUE_RATIO_WARNING),
        "critical_ratio": str(CUSTOMER_OVERDUE_RATIO_CRITICAL),
    }
    if ratio >= CUSTOMER_OVERDUE_RATIO_CRITICAL:
        return _dimension(DIM_CUSTOMER, STATUS_CRITICAL, "overdue_critical", detail)
    if ratio >= CUSTOMER_OVERDUE_RATIO_WARNING:
        return _dimension(DIM_CUSTOMER, STATUS_WARNING, "overdue_warning", detail)
    return _dimension(DIM_CUSTOMER, STATUS_GOOD, "collecting", detail)


# =============================================================================
# Ҳисоби умумӣ
# =============================================================================
def project_health(query, row: dict[str, Any], *, override=None) -> dict[str, Any]:
    """Саломатии як лоиҳа аз сатри ``services_engine.project_kpi_rows``.

    ``query`` барои ``today`` (кӯҳнагии сурат) лозим аст ва ҳеҷ пурсиш
    намекунад. ``override`` сатри ``ProjectHealthOverride``-и АЛЛАКАЙ
    хондашуда аст (ниг. ``override_map``) — ин функсия ҳеҷ гоҳ худаш ба база
    намезанад, вагарна дар рӯйхати 50 лоиҳа 50 пурсиши иловагӣ пайдо мешуд.

    Ҷавоб::

        {status, system_status, score, dimensions: [...], override: {...}|None}

    ``score`` ҶАМЪИ ҷазост (0 = беҳтарин). Он рейтинг НЕСТ ва ҳеҷ гоҳ ба
    100 табдил намешавад — ниг. docstring-и модул.
    """
    today = getattr(query, "today", None) or timezone.localdate()
    dimensions = [
        _schedule_dimension(row, today),
        _cost_dimension(row),
        _quality_dimension(row),
        _procurement_dimension(row),
        _workforce_dimension(row),
        _customer_dimension(row),
    ]
    score = sum(dimension["points"] for dimension in dimensions)
    blocking = [
        dimension["code"]
        for dimension in dimensions
        if dimension["status"] == STATUS_CRITICAL and dimension["code"] in CRITICAL_DIMENSIONS
    ]
    if blocking:
        system_status = HEALTH_CRITICAL
    elif score >= AT_RISK_POINTS:
        system_status = HEALTH_AT_RISK
    elif score >= WATCH_POINTS:
        system_status = HEALTH_WATCH
    else:
        system_status = HEALTH_HEALTHY

    override_echo = None
    status = system_status
    if override is not None:
        override_echo = {
            "manual_status": override.manual_status,
            "reason": override.reason,
            "expires_at": override.expires_at,
            "set_by": str(override.set_by_id) if override.set_by_id else None,
        }
        status = override.manual_status
    return {
        "status": status,
        "system_status": system_status,
        "score": score,
        "blocking_dimensions": blocking,
        "dimensions": dimensions,
        "override": override_echo,
    }


def active_override(override, *, now: dt.datetime | None = None):
    """Сатри бекоркунӣ, агар он ҲОЛО амал кунад; вагарна ``None``.

    Мӯҳлатгузашта (``expires_at < now``) ҳамчун набуда ҳисоб мешавад —
    вагарна «сабз»-и дастии соли гузашта абадан мемонд.
    """
    if override is None:
        return None
    moment = now or timezone.now()
    if override.expires_at is not None and override.expires_at < moment:
        return None
    return override


def override_map(company, project_ids, *, now: dt.datetime | None = None) -> dict[str, Any]:
    """``project_id -> override`` — ЯК пурсиш барои тамоми рӯйхат."""
    from .models_portfolio import ProjectHealthOverride

    rows = ProjectHealthOverride.objects.for_company(company)
    if project_ids is not None:
        rows = rows.filter(project_id__in=list(project_ids))
    result: dict[str, Any] = {}
    for row in rows:
        active = active_override(row, now=now)
        if active is not None:
            result[str(row.project_id)] = active
    return result


def health_counts(healths) -> dict[str, int]:
    """Шумораи лоиҳа аз рӯи ҳолати ``status`` — ҳамаи чор калид ҳамеша ҳаст.

    Калиди холинашуда ҚАСДАН сифр мешавад, на нопадид: диаграммаи фронт
    набояд ҳар бор сохтори дигар гирад.
    """
    counts = dict.fromkeys(HEALTH_STATUSES, 0)
    for health in healths:
        counts[health["status"]] = counts.get(health["status"], 0) + 1
    return counts
