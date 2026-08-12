"""Реестри KPI-и Маркази назорати роҳбарият (Phase 10, §12 ва §31–43).

*** ҚАРОРИ МЕЪМОРИИ КАЛИДӢ: РЕЕСТР ДАР КОД, НА ДАР БАЗА ***

Дар лоиҳаҳои ҳамшабеҳ реестри KPI одатан ҷадвали база мешавад
(``ExecutiveKPIDefinition``) — то «маъмур KPI-и нав илова кунад». Ин ҷо чунин
ҷадвал ҚАСДАН СОХТА НАШУДААСТ. Сабабҳо:

1. **§112 — «формулаи худсохти корбар манъ».** Агар таъриф дар база бошад,
   қадами навбатӣ ногузир майдони ``formula``/``expression`` мешавад ва он
   амалан як забони ҳисоби корбарӣ дар дохили ERP месозад: инъексия, ҳисоби
   бесарҳад ва натиҷаи такрорнашаванда. Ҳар KPI дар ин система бо КОДИ
   Python ҳисоб мешавад ва аз ин рӯ таърифи он низ ҷои худро дар код дорад.
2. **Ҳисобкунак ва таъриф бояд ҳамеша як хел бошанд.** Сатри база метавонад
   ба коде ишора кунад, ки ҳисобкунандаи он вуҷуд надорад — ва dashboard
   сутуни холии «доимо no_target» нишон медиҳад. Реестри код чунин ҳолатро
   дар вақти import вайрон мекунад, на дар вақти намоиш.
3. **Migration лозим нест.** Мавҷи оянда KPI илова мекунад — ин тағйири КОД
   аст ва ба review меафтад; ҳеҷ маълумоти tenant ҳам эҷод намешавад.

Он чи КОРБАР танзим мекунад, ҲАДАФ аст (``ExecutiveKPITarget``) — на таъриф.
Ҳадаф маълумоти tenant аст ва дар база мемонад.

Сохт
----
``KPIDefinition`` — dataclass-и ``frozen`` (ҳеҷ кас реестрро дар runtime
тағйир дода наметавонад). ``KPI_REGISTRY`` — луғати ``code -> KPIDefinition``.

``name_key``/``description_key`` — калиди тарҷума, на матни тайёр: тарҷума
дар frontend (i18n) зиндагӣ мекунад, бинобар ин backend ҳеҷ гоҳ забони
корбарро тахмин намезанад.

``source_domain`` — аз кадом app қимат ҲИСОБ хоҳад шуд (мавҷи оянда). Он ҳам
ҳуҷҷат аст, ҳам харитаи корҳо: ҳар KPI манбаи худро аз ҳозир эълон мекунад.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Final

__all__ = [
    "KPI_DIRECTIONS",
    "KPI_DOMAINS",
    "KPI_REGISTRY",
    "KPI_UNITS",
    "KPIDefinition",
    "KPIDirection",
    "KPIDomain",
    "KPIUnit",
    "get_definition",
    "is_valid_kpi_code",
    "kpi_codes",
    "kpis_for_domain",
]


# =============================================================================
# Луғатҳои собит (§12)
# =============================================================================
class KPIDomain:
    """Домени KPI — §12. Ҳамон 13 домен, на зиёд ва на кам.

    Ин синф ``TextChoices`` НЕСТ ва қасдан: реестр ба ORM вобаста нест ва
    ``kpi_registry`` бидуни бор шудани Django import мешавад (ин ба тестҳои
    воҳидии ``target_status`` суръат медиҳад ва даври import намесозад).
    """

    SALES: Final = "sales"
    INVENTORY: Final = "inventory"
    CONSTRUCTION: Final = "construction"
    SCHEDULE: Final = "schedule"
    FINANCE: Final = "finance"
    CASH: Final = "cash"
    PROCUREMENT: Final = "procurement"
    WAREHOUSE: Final = "warehouse"
    WORKFORCE: Final = "workforce"
    QUALITY: Final = "quality"
    CUSTOMERS: Final = "customers"
    HANDOVER: Final = "handover"
    RISK: Final = "risk"


KPI_DOMAINS: Final[tuple[str, ...]] = (
    KPIDomain.SALES,
    KPIDomain.INVENTORY,
    KPIDomain.CONSTRUCTION,
    KPIDomain.SCHEDULE,
    KPIDomain.FINANCE,
    KPIDomain.CASH,
    KPIDomain.PROCUREMENT,
    KPIDomain.WAREHOUSE,
    KPIDomain.WORKFORCE,
    KPIDomain.QUALITY,
    KPIDomain.CUSTOMERS,
    KPIDomain.HANDOVER,
    KPIDomain.RISK,
)


class KPIDirection:
    """Ҷиҳати «хубӣ» — мантиқи ``services_kpi.target_status`` маҳз ба ин такя мекунад.

    ``INFORMATIONAL`` ҳадаф ҚАБУЛ НАМЕКУНАД (ниг. ``services_kpi``): рақами
    маълумотӣ «хуб» ё «бад» надорад ва ранг додан ба он хонандаро гумроҳ
    мекунад.
    """

    HIGHER_IS_BETTER: Final = "higher_is_better"
    LOWER_IS_BETTER: Final = "lower_is_better"
    TARGET_RANGE: Final = "target_range"
    INFORMATIONAL: Final = "informational"


KPI_DIRECTIONS: Final[tuple[str, ...]] = (
    KPIDirection.HIGHER_IS_BETTER,
    KPIDirection.LOWER_IS_BETTER,
    KPIDirection.TARGET_RANGE,
    KPIDirection.INFORMATIONAL,
)


class KPIUnit:
    """Воҳиди ченак — frontend аз рӯи он форматкуниро интихоб мекунад.

    ``CURRENCY`` асъори мушаххасро НАМЕГӮЯД: асъор ба ширкат вобаста аст ва
    ҳангоми ҳисоб (мавҷи оянда) ҳамроҳи қимат бармегардад.
    """

    COUNT: Final = "count"
    CURRENCY: Final = "currency"
    PERCENT: Final = "percent"
    DAYS: Final = "days"
    HOURS: Final = "hours"
    RATIO: Final = "ratio"
    SCORE: Final = "score"


KPI_UNITS: Final[tuple[str, ...]] = (
    KPIUnit.COUNT,
    KPIUnit.CURRENCY,
    KPIUnit.PERCENT,
    KPIUnit.DAYS,
    KPIUnit.HOURS,
    KPIUnit.RATIO,
    KPIUnit.SCORE,
)


@dataclass(frozen=True, slots=True)
class KPIDefinition:
    """Таърифи ЯК KPI. Тағйирнопазир — реестр дар runtime иваз намешавад."""

    code: str
    name_key: str
    domain: str
    unit: str
    direction: str
    source_domain: str
    description_key: str


def _kpi(
    code: str,
    domain: str,
    unit: str,
    direction: str,
    source_domain: str,
) -> KPIDefinition:
    """Таъриф месозад ва калидҳои i18n-ро аз рӯи қоида ҳосил мекунад.

    Калид ҳамеша ``executive.kpi.<code>.name`` / ``.description`` аст — то
    ҳеҷ гоҳ калиди дастнависи хато ба frontend наравад.
    """
    return KPIDefinition(
        code=code,
        name_key=f"executive.kpi.{code}.name",
        domain=domain,
        unit=unit,
        direction=direction,
        source_domain=source_domain,
        description_key=f"executive.kpi.{code}.description",
    )


# =============================================================================
# Реестр (§31–43) — 52 KPI дар 13 домен
# =============================================================================
# ТАРТИБ = тартиби намоиши пешфарз дар dashboard. Ҳар домен блоки худро дорад
# ва блокҳо ба тартиби «фурӯш -> сохтмон -> пул -> одам -> хатар» меоянд.
_DEFINITIONS: Final[tuple[KPIDefinition, ...]] = (
    # --- §31 фурӯш ------------------------------------------------------------
    _kpi("sales.leads_new", KPIDomain.SALES, KPIUnit.COUNT, KPIDirection.HIGHER_IS_BETTER, "crm"),
    _kpi(
        "sales.lead_conversion_rate",
        KPIDomain.SALES,
        KPIUnit.PERCENT,
        KPIDirection.HIGHER_IS_BETTER,
        "crm",
    ),
    _kpi("sales.deals_won", KPIDomain.SALES, KPIUnit.COUNT, KPIDirection.HIGHER_IS_BETTER, "crm"),
    _kpi("sales.win_rate", KPIDomain.SALES, KPIUnit.PERCENT, KPIDirection.HIGHER_IS_BETTER, "crm"),
    _kpi(
        "sales.revenue_booked",
        KPIDomain.SALES,
        KPIUnit.CURRENCY,
        KPIDirection.HIGHER_IS_BETTER,
        "crm",
    ),
    # --- §32 фонди объектҳо ---------------------------------------------------
    _kpi(
        "inventory.units_available",
        KPIDomain.INVENTORY,
        KPIUnit.COUNT,
        KPIDirection.INFORMATIONAL,
        "properties",
    ),
    _kpi(
        "inventory.units_reserved",
        KPIDomain.INVENTORY,
        KPIUnit.COUNT,
        KPIDirection.INFORMATIONAL,
        "properties",
    ),
    _kpi(
        "inventory.units_sold",
        KPIDomain.INVENTORY,
        KPIUnit.COUNT,
        KPIDirection.HIGHER_IS_BETTER,
        "properties",
    ),
    _kpi(
        "inventory.sell_through_rate",
        KPIDomain.INVENTORY,
        KPIUnit.PERCENT,
        KPIDirection.HIGHER_IS_BETTER,
        "properties",
    ),
    # --- §33 сохтмон ----------------------------------------------------------
    _kpi(
        "construction.progress_percent",
        KPIDomain.CONSTRUCTION,
        KPIUnit.PERCENT,
        KPIDirection.HIGHER_IS_BETTER,
        "construction",
    ),
    _kpi(
        "construction.tasks_open",
        KPIDomain.CONSTRUCTION,
        KPIUnit.COUNT,
        KPIDirection.INFORMATIONAL,
        "construction",
    ),
    _kpi(
        "construction.tasks_overdue",
        KPIDomain.CONSTRUCTION,
        KPIUnit.COUNT,
        KPIDirection.LOWER_IS_BETTER,
        "construction",
    ),
    _kpi(
        "construction.milestones_completed",
        KPIDomain.CONSTRUCTION,
        KPIUnit.COUNT,
        KPIDirection.HIGHER_IS_BETTER,
        "construction",
    ),
    # --- §34 ҷадвал -----------------------------------------------------------
    _kpi(
        "schedule.milestone_on_time_rate",
        KPIDomain.SCHEDULE,
        KPIUnit.PERCENT,
        KPIDirection.HIGHER_IS_BETTER,
        "construction",
    ),
    _kpi(
        "schedule.delay_days_avg",
        KPIDomain.SCHEDULE,
        KPIUnit.DAYS,
        KPIDirection.LOWER_IS_BETTER,
        "construction",
    ),
    _kpi(
        "schedule.critical_path_slip_days",
        KPIDomain.SCHEDULE,
        KPIUnit.DAYS,
        KPIDirection.LOWER_IS_BETTER,
        "construction",
    ),
    _kpi(
        "schedule.projects_delayed",
        KPIDomain.SCHEDULE,
        KPIUnit.COUNT,
        KPIDirection.LOWER_IS_BETTER,
        "construction",
    ),
    # --- §35 молия ------------------------------------------------------------
    _kpi(
        "finance.budget_total",
        KPIDomain.FINANCE,
        KPIUnit.CURRENCY,
        KPIDirection.INFORMATIONAL,
        "finance",
    ),
    # Истифодаи буҷет ЯГОНА KPI-и ``target_range`` аст ва ин қасдан: ҳам
    # зиёдхарҷӣ (>100%) ва ҳам камхарҷии амиқ (<70%) нишонаи мушкиланд —
    # дуюмаш маънои «кор наистодааст?» дорад.
    _kpi(
        "finance.budget_utilization",
        KPIDomain.FINANCE,
        KPIUnit.PERCENT,
        KPIDirection.TARGET_RANGE,
        "finance",
    ),
    _kpi(
        "finance.cost_variance",
        KPIDomain.FINANCE,
        KPIUnit.CURRENCY,
        KPIDirection.LOWER_IS_BETTER,
        "finance",
    ),
    _kpi(
        "finance.change_orders_pending",
        KPIDomain.FINANCE,
        KPIUnit.COUNT,
        KPIDirection.LOWER_IS_BETTER,
        "finance",
    ),
    _kpi(
        "finance.margin_percent",
        KPIDomain.FINANCE,
        KPIUnit.PERCENT,
        KPIDirection.HIGHER_IS_BETTER,
        "finance",
    ),
    # --- §36 гардиши пул ------------------------------------------------------
    _kpi("cash.inflow", KPIDomain.CASH, KPIUnit.CURRENCY, KPIDirection.HIGHER_IS_BETTER, "finance"),
    _kpi("cash.outflow", KPIDomain.CASH, KPIUnit.CURRENCY, KPIDirection.LOWER_IS_BETTER, "finance"),
    _kpi(
        "cash.receivables_overdue",
        KPIDomain.CASH,
        KPIUnit.CURRENCY,
        KPIDirection.LOWER_IS_BETTER,
        "portal",
    ),
    _kpi(
        "cash.collection_rate",
        KPIDomain.CASH,
        KPIUnit.PERCENT,
        KPIDirection.HIGHER_IS_BETTER,
        "portal",
    ),
    # --- §37 таъминот ---------------------------------------------------------
    _kpi(
        "procurement.requests_pending",
        KPIDomain.PROCUREMENT,
        KPIUnit.COUNT,
        KPIDirection.LOWER_IS_BETTER,
        "procurement",
    ),
    _kpi(
        "procurement.po_cycle_days",
        KPIDomain.PROCUREMENT,
        KPIUnit.DAYS,
        KPIDirection.LOWER_IS_BETTER,
        "procurement",
    ),
    _kpi(
        "procurement.on_time_delivery_rate",
        KPIDomain.PROCUREMENT,
        KPIUnit.PERCENT,
        KPIDirection.HIGHER_IS_BETTER,
        "procurement",
    ),
    _kpi(
        "procurement.savings_rate",
        KPIDomain.PROCUREMENT,
        KPIUnit.PERCENT,
        KPIDirection.HIGHER_IS_BETTER,
        "procurement",
    ),
    # --- §38 анбор ------------------------------------------------------------
    _kpi(
        "warehouse.stock_value",
        KPIDomain.WAREHOUSE,
        KPIUnit.CURRENCY,
        KPIDirection.INFORMATIONAL,
        "warehouse",
    ),
    _kpi(
        "warehouse.stock_out_events",
        KPIDomain.WAREHOUSE,
        KPIUnit.COUNT,
        KPIDirection.LOWER_IS_BETTER,
        "warehouse",
    ),
    _kpi(
        "warehouse.slow_moving_value",
        KPIDomain.WAREHOUSE,
        KPIUnit.CURRENCY,
        KPIDirection.LOWER_IS_BETTER,
        "warehouse",
    ),
    _kpi(
        "warehouse.inventory_turnover",
        KPIDomain.WAREHOUSE,
        KPIUnit.RATIO,
        KPIDirection.HIGHER_IS_BETTER,
        "warehouse",
    ),
    # --- §39 қувваи корӣ ------------------------------------------------------
    _kpi(
        "workforce.headcount",
        KPIDomain.WORKFORCE,
        KPIUnit.COUNT,
        KPIDirection.INFORMATIONAL,
        "workforce",
    ),
    _kpi(
        "workforce.attendance_rate",
        KPIDomain.WORKFORCE,
        KPIUnit.PERCENT,
        KPIDirection.HIGHER_IS_BETTER,
        "workforce",
    ),
    _kpi(
        "workforce.overtime_hours",
        KPIDomain.WORKFORCE,
        KPIUnit.HOURS,
        KPIDirection.LOWER_IS_BETTER,
        "workforce",
    ),
    _kpi(
        "workforce.safety_incidents",
        KPIDomain.WORKFORCE,
        KPIUnit.COUNT,
        KPIDirection.LOWER_IS_BETTER,
        "workforce",
    ),
    # --- §40 сифат ------------------------------------------------------------
    _kpi(
        "quality.inspection_pass_rate",
        KPIDomain.QUALITY,
        KPIUnit.PERCENT,
        KPIDirection.HIGHER_IS_BETTER,
        "construction",
    ),
    _kpi(
        "quality.defects_open",
        KPIDomain.QUALITY,
        KPIUnit.COUNT,
        KPIDirection.LOWER_IS_BETTER,
        "construction",
    ),
    _kpi(
        "quality.defect_close_days_avg",
        KPIDomain.QUALITY,
        KPIUnit.DAYS,
        KPIDirection.LOWER_IS_BETTER,
        "construction",
    ),
    _kpi(
        "quality.rework_cost",
        KPIDomain.QUALITY,
        KPIUnit.CURRENCY,
        KPIDirection.LOWER_IS_BETTER,
        "finance",
    ),
    # --- §41 муштариён --------------------------------------------------------
    _kpi(
        "customers.portal_active_users",
        KPIDomain.CUSTOMERS,
        KPIUnit.COUNT,
        KPIDirection.HIGHER_IS_BETTER,
        "portal",
    ),
    _kpi(
        "customers.requests_open",
        KPIDomain.CUSTOMERS,
        KPIUnit.COUNT,
        KPIDirection.LOWER_IS_BETTER,
        "portal",
    ),
    _kpi(
        "customers.first_response_hours",
        KPIDomain.CUSTOMERS,
        KPIUnit.HOURS,
        KPIDirection.LOWER_IS_BETTER,
        "portal",
    ),
    _kpi(
        "customers.installments_overdue",
        KPIDomain.CUSTOMERS,
        KPIUnit.COUNT,
        KPIDirection.LOWER_IS_BETTER,
        "portal",
    ),
    # --- §42 супоридан --------------------------------------------------------
    _kpi(
        "handover.units_ready",
        KPIDomain.HANDOVER,
        KPIUnit.COUNT,
        KPIDirection.HIGHER_IS_BETTER,
        "portal",
    ),
    _kpi(
        "handover.units_completed",
        KPIDomain.HANDOVER,
        KPIUnit.COUNT,
        KPIDirection.HIGHER_IS_BETTER,
        "portal",
    ),
    _kpi(
        "handover.warranty_requests_open",
        KPIDomain.HANDOVER,
        KPIUnit.COUNT,
        KPIDirection.LOWER_IS_BETTER,
        "portal",
    ),
    # --- §43 хатар ------------------------------------------------------------
    # Манбаи ин чор KPI худи ``executive`` аст: сатрҳои хатар ва огоҳӣ дар
    # мавҷи оянда маҳз дар ҳамин app пайдо мешаванд.
    _kpi(
        "risk.open_risks", KPIDomain.RISK, KPIUnit.COUNT, KPIDirection.LOWER_IS_BETTER, "executive"
    ),
    _kpi(
        "risk.high_severity_risks",
        KPIDomain.RISK,
        KPIUnit.COUNT,
        KPIDirection.LOWER_IS_BETTER,
        "executive",
    ),
    _kpi(
        "risk.alerts_open", KPIDomain.RISK, KPIUnit.COUNT, KPIDirection.LOWER_IS_BETTER, "executive"
    ),
    _kpi(
        "risk.projects_at_risk",
        KPIDomain.RISK,
        KPIUnit.COUNT,
        KPIDirection.LOWER_IS_BETTER,
        "executive",
    ),
)


def _build_registry() -> dict[str, KPIDefinition]:
    """Реестрро месозад ва инвариантҳоро ҲАНГОМИ IMPORT месанҷад.

    Хатои реестр бояд app-ро дар оғоз афтонад, на dashboard-ро дар назди
    роҳбар: коди такрорӣ, домени бегона ё воҳиди номаълум маҳз ҳамин ҷо
    ошкор мешавад.
    """
    registry: dict[str, KPIDefinition] = {}
    for definition in _DEFINITIONS:
        if definition.code in registry:
            raise ValueError(f"KPI-и такрорӣ дар реестр: {definition.code}")
        if definition.domain not in KPI_DOMAINS:
            raise ValueError(f"Домени номаълум барои {definition.code}: {definition.domain}")
        if definition.direction not in KPI_DIRECTIONS:
            raise ValueError(f"Ҷиҳати номаълум барои {definition.code}: {definition.direction}")
        if definition.unit not in KPI_UNITS:
            raise ValueError(f"Воҳиди номаълум барои {definition.code}: {definition.unit}")
        registry[definition.code] = definition
    return registry


#: Манбаи ЯГОНАИ ҳақиқат барои ҳар KPI-и система.
KPI_REGISTRY: Final[dict[str, KPIDefinition]] = _build_registry()


def kpi_codes() -> tuple[str, ...]:
    """Кодҳо ба тартиби намоиши реестр (на алифбоӣ)."""
    return tuple(KPI_REGISTRY)


def is_valid_kpi_code(code: str) -> bool:
    return code in KPI_REGISTRY


def get_definition(code: str) -> KPIDefinition | None:
    return KPI_REGISTRY.get(code)


def kpis_for_domain(domain: str) -> tuple[KPIDefinition, ...]:
    return tuple(d for d in KPI_REGISTRY.values() if d.domain == domain)
