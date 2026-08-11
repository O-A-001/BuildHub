"""Мизи кории роҳбарият (Phase 10.3) — §24, §26, §27, §91, §95, §129, §130.

*** ЧАРО ЯК ENDPOINT-И ВАЗНИН НЕСТ (§95) ***

Роҳи «оддӣ» ин мебуд, ки ``GET /executive/dashboard/`` ҳама чизро якҷоя
диҳад: кортҳо, рӯйхати лоиҳаҳо, KPI-ҳо, масъалаҳо. Он рад шудааст:

* саҳифа то тайёр шудани САНГИНТАРИН бахш чизе намоиш дода наметавонад;
* ҳар бахш иҷозати ХУДРО дорад ва як ҷавоби якҷоя маънои онро дошт, ки
  корбари бе ``view_financial`` ҳамоно ҳамон ҳисобро интизор мешавад;
* кэш кардани бахшҳо бо TTL-и гуногун ғайриимкон мешуд.

Бинобар ин чор дарвоза:

* ``dashboard`` — САБУК: кортҳои боло + шумораи лоиҳа аз рӯи саломатӣ;
* ``action_required`` — рӯйхати масъалаҳои детерминистӣ;
* ``project_list`` — лоиҳаҳо бо саломатӣ ва KPI-и асосӣ;
* ``project_detail`` — тафсилот бо бахшҳои ҶУДО.

*** ТАРТИБИ МАСЪАЛАҲО — ФОРМУЛАИ ОШКОР (§26, §27) ***

``priority = severity_weight × impact_weight × overdue_age_factor``

Ҳар се зарбкунанда константаи номдори ин модул аст ва дар худи ҷавоб
(``priority_inputs``) баргардонида мешавад. Ҳеҷ рейтинги AI, ҳеҷ «моделе,
ки медонад» — роҳбар бояд битавонад бипурсад «чаро ин банд аввал аст?» ва
ҷавоби рақамӣ бигирад.

Тартиб ДЕТЕРМИНИСТӢ аст: баробарии ``priority`` бо ``(code, source_id)``
шикаста мешавад, вагарна ду дархости пайдарпай ду тартиб медоданд ва
саҳифабандӣ сатрҳоро такрор ё гум мекард.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any, Final

from . import services_engine as engine
from . import services_health as health

__all__ = [
    "ACTION_RULES",
    "IMPACT_WEIGHTS",
    "MAX_ACTION_ITEMS",
    "SEVERITY_WEIGHTS",
    "action_required",
    "dashboard",
    "project_detail",
    "project_list",
    "projects_compare",
]

_ZERO = Decimal("0")

# =============================================================================
# Вазнҳои формулаи афзалият (§27)
# =============================================================================
#: Вазни ШИДДАТ. Фарқи ``critical``/``high`` қасдан калон аст (3×): рӯйхати
#: масъалаҳо бояд бӯҳронро ба сари саҳифа барорад, на бо панҷ «миёна» пахш
#: кунад.
SEVERITY_WEIGHTS: Final[dict[str, Decimal]] = {
    "critical": Decimal("9"),
    "high": Decimal("3"),
    "medium": Decimal("1"),
    "low": Decimal("0.5"),
}

#: Вазни ТАЪСИР — масъала ба чӣ дахл дорад. Пул ва ҷадвал болотар аз ҳуҷҷат.
IMPACT_WEIGHTS: Final[dict[str, Decimal]] = {
    "schedule": Decimal("3"),
    "cost": Decimal("3"),
    "quality": Decimal("2"),
    "customer": Decimal("2"),
    "procurement": Decimal("1.5"),
    "workforce": Decimal("1"),
}

#: Кӯҳнагӣ: ҳар ``AGE_STEP_DAYS`` рӯзи мӯҳлатгузашт зарбкунандаро
#: ``AGE_STEP`` зиёд мекунад, вале на бештар аз ``MAX_AGE_FACTOR``. Бе ҳадди
#: боло масъалаи соли гузашта абадан дар сари рӯйхат мемонд ва масъалаи
#: имрӯзаи бӯҳронӣ ҳеҷ гоҳ ба он намерасид.
AGE_STEP_DAYS: Final = 7
AGE_STEP: Final = Decimal("0.25")
MAX_AGE_FACTOR: Final = Decimal("3")

#: Ҳадди рӯйхат. Мизи корӣ рӯйхати кор аст, на ҳисоботи пурра — 200 банд
#: ҳеҷ кас намехонад ва ҷавобро вазнин мекунад.
MAX_ACTION_ITEMS: Final = 50


def _age_factor(days: int) -> Decimal:
    if days <= 0:
        return Decimal("1")
    factor = Decimal("1") + (Decimal(days) // Decimal(AGE_STEP_DAYS)) * AGE_STEP
    return min(factor, MAX_AGE_FACTOR)


# =============================================================================
# Қоидаҳои масъала — ҶАДВАЛ, на занҷири ``if``
# =============================================================================
#: Ҳар қоида: калиди сатр, шиддат, домени таъсир, майдони шумора ва майдони
#: «синну сол». Ҷадвал будани онҳо маънои онро дорад, ки илова кардани
#: қоидаи нав як сатр аст ва ҳеҷ мантиқи нав талаб намекунад.
ACTION_RULES: Final[tuple[dict[str, Any], ...]] = (
    {
        "code": "schedule.delay",
        "severity": "critical",
        "impact": "schedule",
        "count_field": "schedule_delay_days",
        "age_field": "schedule_delay_days",
        "threshold": health.SCHEDULE_DELAY_CRITICAL_DAYS,
        "permission": "executive.view_operations",
    },
    {
        "code": "schedule.entries_overdue",
        "severity": "high",
        "impact": "schedule",
        "count_field": "schedule_entries_overdue",
        "age_field": None,
        "threshold": 1,
        "permission": "executive.view_operations",
    },
    {
        "code": "schedule.milestones_missed",
        "severity": "high",
        "impact": "schedule",
        "count_field": "milestones_missed",
        "age_field": None,
        "threshold": 1,
        "permission": "executive.view_operations",
    },
    {
        "code": "cost.budget_overrun",
        "severity": "critical",
        "impact": "cost",
        "count_field": None,
        "age_field": None,
        "threshold": None,
        "permission": "executive.view_financial",
    },
    {
        "code": "quality.critical_defects",
        "severity": "critical",
        "impact": "quality",
        "count_field": "defects_critical_open",
        "age_field": None,
        "threshold": health.QUALITY_CRITICAL_DEFECTS_WARNING,
        "permission": "executive.view_operations",
    },
    {
        "code": "quality.defects_overdue",
        "severity": "medium",
        "impact": "quality",
        "count_field": "defects_overdue",
        "age_field": None,
        "threshold": health.QUALITY_OVERDUE_DEFECTS_WARNING,
        "permission": "executive.view_operations",
    },
    {
        "code": "procurement.deliveries_overdue",
        "severity": "medium",
        "impact": "procurement",
        "count_field": "procurement_orders_overdue",
        "age_field": None,
        "threshold": health.PROCUREMENT_OVERDUE_ORDERS_WARNING,
        "permission": "executive.view_operations",
    },
    {
        "code": "customer.receivables_overdue",
        "severity": "high",
        "impact": "customer",
        "count_field": "receivables_overdue_items",
        "age_field": None,
        "threshold": 1,
        "permission": "executive.view_customers",
    },
    {
        "code": "construction.tasks_overdue",
        "severity": "low",
        "impact": "schedule",
        "count_field": "tasks_overdue",
        "age_field": None,
        "threshold": 1,
        "permission": "executive.view_operations",
    },
)


def _rule_applies(rule: dict[str, Any], row: dict[str, Any]) -> tuple[bool, int, int]:
    """``(оё қоида кор мекунад, шумора, синну сол)``."""
    if rule["code"] == "cost.budget_overrun":
        # Ягона қоидаи «шумора надошта»: он ба аломати VAC такя мекунад.
        if "vac" not in row:
            return False, 0, 0
        vac = Decimal(str(row.get("vac") or "0"))
        budget = Decimal(str(row.get("current_budget") or "0"))
        if budget <= _ZERO or vac >= _ZERO:
            return False, 0, 0
        return True, 1, 0
    field = rule["count_field"]
    if field is None or field not in row:
        return False, 0, 0
    count = int(row.get(field) or 0)
    if count < rule["threshold"]:
        return False, 0, 0
    age = int(row.get(rule["age_field"]) or 0) if rule["age_field"] else 0
    return True, count, age


def action_required(query: engine.ExecutiveQuery, rows: list[dict[str, Any]]) -> list[dict]:
    """Рӯйхати масъалаҳо бо тартиби ДЕТЕРМИНИСТӢ (§26, §27).

    Ҳар банд ``reason_key`` ва ``source_link`` дорад: frontend бояд аз як
    банд ба саҳифаи объекти воқеӣ гузарад, на «ҷустуҷӯ кунад».

    Қоидаи иҷозат ҳамон қоидаи ``services_engine`` аст: агар майдони манбаъ
    дар сатр набошад (маскшуда), қоида умуман кор намекунад — яъне корбари
    бе ``view_financial`` банди «аз буҷет баромад»-ро НАМЕБИНАД.
    """
    items: list[dict[str, Any]] = []
    for row in rows:
        for rule in ACTION_RULES:
            if not query.allows(rule["permission"]):
                continue
            applies, count, age = _rule_applies(rule, row)
            if not applies:
                continue
            severity_weight = SEVERITY_WEIGHTS[rule["severity"]]
            impact_weight = IMPACT_WEIGHTS[rule["impact"]]
            age_factor = _age_factor(age)
            items.append(
                {
                    "code": rule["code"],
                    "severity": rule["severity"],
                    "impact": rule["impact"],
                    "count": count,
                    "reason_key": f"executive.action.{rule['code']}",
                    "project_id": row["project_id"],
                    "project_code": row["project_code"],
                    "project_name": row["project_name"],
                    # §26 — банд бояд ба ҷои ВОҚЕӢ бибарад. Навъи объект +
                    # id, на URL: роҳи frontend дар backend навишта
                    # намешавад (қарордоди Phase 5–9).
                    "source_link": {"type": "project", "id": row["project_id"]},
                    "priority": str(
                        (severity_weight * impact_weight * age_factor).quantize(Decimal("0.0001"))
                    ),
                    # Формулаи ОШКОР — роҳбар метавонад «чаро?» бипурсад.
                    "priority_inputs": {
                        "severity_weight": str(severity_weight),
                        "impact_weight": str(impact_weight),
                        "overdue_age_factor": str(age_factor),
                        "overdue_days": age,
                    },
                }
            )
    # Тартиби детерминистӣ: афзалияти БОЛО аввал; баробарӣ бо код ва лоиҳа.
    items.sort(key=lambda item: (-Decimal(item["priority"]), item["code"], item["project_id"]))
    return items[:MAX_ACTION_ITEMS]


# =============================================================================
# Кортҳои боло (§24)
# =============================================================================
def _cards(query: engine.ExecutiveQuery, totals: dict[str, Any]) -> list[dict[str, Any]]:
    """Кортҳои сарлавҳа. Корти домени манъшуда умуман сохта НАМЕШАВАД."""
    cards: list[dict[str, Any]] = [
        {"code": "projects", "value": str(totals.get("projects", 0)), "unit": "count"},
    ]
    if query.allows("executive.view_financial") and "current_budget" in totals:
        cards += [
            {"code": "budget", "value": totals["current_budget"], "unit": "currency"},
            {"code": "actual", "value": totals["actual"], "unit": "currency"},
            {"code": "variance_percent", "value": totals["variance_percent"], "unit": "percent"},
        ]
    if query.allows("executive.view_sales") and "units_total" in totals:
        cards += [
            {"code": "units_sold", "value": str(totals["units_sold"]), "unit": "count"},
            {"code": "sell_through_rate", "value": totals["sell_through_rate"], "unit": "percent"},
        ]
    if query.allows("executive.view_customers") and "receivables_overdue" in totals:
        cards.append(
            {
                "code": "receivables_overdue",
                "value": totals["receivables_overdue"],
                "unit": "currency",
            }
        )
    if query.allows("executive.view_operations") and "tasks_overdue" in totals:
        cards.append(
            {"code": "tasks_overdue", "value": str(totals["tasks_overdue"]), "unit": "count"}
        )
    return cards


# =============================================================================
# Дарвозаҳо
# =============================================================================
def _rows_with_health(
    query: engine.ExecutiveQuery, *, use_cache: bool = True
) -> tuple[list[dict[str, Any]], dict[str, dict[str, Any]]]:
    """Сатрҳо + саломатии ҳар кадом. Override-ҳо ЯК пурсиш барои ҳама."""
    rows = engine.project_kpi_rows(query, use_cache=use_cache)
    overrides = health.override_map(
        query.company, [row["project_id"] for row in rows], now=query.now
    )
    healths = {
        row["project_id"]: health.project_health(
            query, row, override=overrides.get(row["project_id"])
        )
        for row in rows
    }
    return rows, healths


def dashboard(query: engine.ExecutiveQuery, *, use_cache: bool = True) -> dict[str, Any]:
    """``GET /executive/dashboard/`` — ҷамъбасти САБУК (§24, §95)."""
    # ``cached`` ПЕШ аз ҳисоб санҷида мешавад: пас аз он сатрҳо ба кэш
    # навишта мешаванд ва санҷиш ҳамеша ``True`` медод.
    cached = use_cache and engine.is_cached(query)
    rows, healths = _rows_with_health(query, use_cache=use_cache)
    totals = engine.company_totals(rows)
    return {
        "generated_at": query.now,
        "period": engine.period_echo(query),
        "cached": cached,
        "cards": _cards(query, totals),
        "projects": len(rows),
        "health": health.health_counts(healths.values()),
        "totals": totals,
        # ``last_refreshed`` == санаи охирини сурати пешрафт дар портфел.
        # Он аз ``generated_at`` ФАРҚ мекунад: якум мегӯяд «маълумот то кай
        # нав аст», дуюм «ҷавоб кай сохта шуд».
        "last_refreshed": max(
            (row["progress_as_of"] for row in rows if row.get("progress_as_of")),
            default=None,
        ),
    }


def project_list(query: engine.ExecutiveQuery, *, use_cache: bool = True) -> dict[str, Any]:
    """``GET /executive/projects/`` — рӯйхат бо саломатӣ ва KPI-и асосӣ (§91)."""
    rows, healths = _rows_with_health(query, use_cache=use_cache)
    return {
        "generated_at": query.now,
        "period": engine.period_echo(query),
        "count": len(rows),
        "projects": [{**row, "health": healths[row["project_id"]]} for row in rows],
    }


def project_detail(
    query: engine.ExecutiveQuery, project_id: str, *, use_cache: bool = False
) -> dict[str, Any]:
    """``GET /executive/projects/{id}/`` — тафсилот (§129, §130).

    Бахшҳо калидҳои ҶУДО мебошанд (``finance``, ``schedule``, ``quality``,
    …), на як луғати ҳамвор: frontend метавонад бахши манъшударо набинад ва
    ҳеҷ калиди «холӣ» вонамуд накунад.
    """
    rows, healths = _rows_with_health(query, use_cache=use_cache)
    row = next((item for item in rows if item["project_id"] == str(project_id)), None)
    if row is None:
        from apps.common import exceptions as err

        raise err.ExecutiveProjectNotFound(details={"project": str(project_id)})
    return {
        "generated_at": query.now,
        "period": engine.period_echo(query),
        "project": {
            "id": row["project_id"],
            "code": row["project_code"],
            "name": row["project_name"],
            "status": row["project_status"],
        },
        "health": healths[row["project_id"]],
        "sections": _sections(row),
        "action_required": action_required(query, [row]),
    }


_SECTION_FIELDS: Final[dict[str, tuple[str, ...]]] = {
    "finance": (
        "currency",
        "budget",
        "current_budget",
        "committed",
        "actual",
        "paid",
        "invoiced",
        "outstanding",
        "etc",
        "eac",
        "vac",
        "variance_percent",
        "margin_percent",
        "at_risk",
    ),
    "progress": (
        "progress_planned",
        "progress_actual",
        "progress_variance",
        "progress_as_of",
        "schedule_delay_days",
        "progress_at_risk",
        "progress_stale",
    ),
    "schedule": (
        "schedule_entries_total",
        "schedule_entries_overdue",
        "milestones_total",
        "milestones_achieved",
        "milestones_missed",
        "milestones_on_time",
        "milestones_critical_open",
        "milestone_on_time_rate",
    ),
    "quality": (
        "tasks_total",
        "tasks_open",
        "tasks_overdue",
        "defects_total",
        "defects_open",
        "defects_overdue",
        "defects_critical_open",
        "inspections_decided",
        "inspections_passed",
        "inspection_pass_rate",
    ),
    "procurement": ("procurement_requests_pending", "procurement_orders_overdue"),
    "sales": (
        "units_total",
        "units_available",
        "units_reserved",
        "units_sold",
        "sell_through_rate",
        "inventory_value_total",
        "inventory_value_sold",
    ),
    "workforce": (
        "workforce_roster",
        "workforce_present_today",
        "workforce_worked_minutes",
        "workforce_overtime_minutes",
    ),
    "customers": (
        "receivables_scheduled",
        "receivables_paid",
        "receivables_outstanding",
        "receivables_overdue",
        "receivables_overdue_items",
        "collection_rate",
    ),
}


def _sections(row: dict[str, Any]) -> dict[str, dict[str, Any]]:
    """Сатри ҳамворро ба бахшҳо тақсим мекунад. Бахши ХОЛӢ намеояд."""
    sections: dict[str, dict[str, Any]] = {}
    for name, fields in _SECTION_FIELDS.items():
        block = {field: row[field] for field in fields if field in row}
        if block:
            sections[name] = block
    return sections


#: Ҳадди муқоиса (§22). Камтар аз ду лоиҳа муқоиса нест; бештар аз даҳ дар
#: ҷадвали экран ғунҷоиш надорад ва ҷавобро бемаъно калон мекунад.
COMPARE_MIN: Final = 2
COMPARE_MAX: Final = 10


def projects_compare(
    query: engine.ExecutiveQuery, project_ids: list[str], *, use_cache: bool = True
) -> dict[str, Any]:
    """``GET /executive/projects/compare/?ids=a,b,c`` — ҷадвали муқоиса (§22).

    Лоиҳаи берун аз scope ``EXECUTIVE_PROJECT_NOT_FOUND`` мегирад — ҳамон
    қоидаи ``build_query``: 404, на 403.
    """
    from apps.common import exceptions as err

    if not (COMPARE_MIN <= len(project_ids) <= COMPARE_MAX):
        raise err.ValidationError(
            "Барои муқоиса аз 2 то 10 лоиҳа лозим аст.",
            details={"min": COMPARE_MIN, "max": COMPARE_MAX, "given": len(project_ids)},
        )
    rows, healths = _rows_with_health(query, use_cache=use_cache)
    available = engine.project_row_map(rows)
    missing = [pk for pk in project_ids if pk not in available]
    if missing:
        raise err.ExecutiveProjectNotFound(details={"projects": missing})
    selected = [available[pk] for pk in project_ids]
    # Сутунҳо аз калидҳои сатри АВВАЛ гирифта мешаванд: ҳамаи сатрҳо ҳамон
    # маскро гузаштаанд, бинобар ин набори калидҳо якхела аст.
    columns = [field for field in selected[0] if not field.startswith("project_")]
    return {
        "generated_at": query.now,
        "period": engine.period_echo(query),
        "columns": columns,
        "projects": [
            {
                "project_id": row["project_id"],
                "project_code": row["project_code"],
                "project_name": row["project_name"],
                "health": healths[row["project_id"]]["status"],
                "values": {field: row[field] for field in columns},
            }
            for row in selected
        ],
    }
