"""Реестри метрикаҳои огоҳӣ — РӮЙХАТИ САФЕДи КОД (§111).

*** ЧАРО РЕЕСТР ДАР КОД АСТ, НА ДАР БАЗА ***

Ҳамон далели ``kpi_registry.py``: ҷадвали метрикаҳо ногузир ба майдони
``expression`` мебурд ва он забони ҳисобкунии корбарӣ дар дохили ERP месохт.
Ин ҷо ҳар метрика ФУНКСИЯи Python аст ва қоидаи корбар танҳо коди онро
интихоб карда метавонад. Коди ношинос → хатои валидатсия (``ValidationError``),
на «қоидаи хомӯшона намекор».

*** ЧАРО ``resolver`` САТРИ ЛОИҲАРО МЕГИРАД, НА ``ExecutiveQuery`` ***

Муҳаррики огоҳӣ БОЯД ``N+1``-ро надошта бошад (§116). ``services_engine.
project_kpi_rows(query)`` ЯК бор барои ҲАМАИ лоиҳаҳо иҷро мешавад (буҷети
собити 25 пурсиш) ва ҳар metric resolver рӯи сатри ТАЙЁР кор мекунад — ҳеҷ
пурсиши нав. Ҳамин қарор аст, ки ба ҷои «як пурсиш ба ҳар қоида ба ҳар
лоиҳа» (даҳҳо ҳазор пурсиш) ЯК маҷмӯаи пурсиш медиҳад.

Аз ин рӯ ҳар метрика МАҶБУРАН аз майдонҳои сатри лоиҳа сохта мешавад. Агар
рӯзе метрикаи сатҳи ширкат лозим шавад (масалан «арзиши анбор»), он domain-и
худро мегирад ва resolver-и он ``None``-и лоиҳа мегирад — вале то он вақт
рӯйхат қасдан ба сатри лоиҳа маҳдуд аст.

*** ``None`` ВА СИФР ДУ ЧИЗИ ГУНОГУНАНД ***

Resolver ``None`` бармегардонад, вақте майдон дар сатр НЕСТ — ин ду ҳолат
дорад: (а) корбар иҷозати домениро надорад ва майдон маскшуда аст, (б) домен
барои ин лоиҳа маълумот надорад. Дар ҳар ду ҳолат қоида кор НАМЕКУНАД
(``models_alert.compare`` ``None``-ро ҳамеша ``False`` мешуморад). Сифр
гузоштан ба ҷои ``None`` ҳар лоиҳаи холиро ба огоҳии бардурӯғ мебурд.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
from typing import Any, Final

from .models_alert import AlertCategory

__all__ = [
    "ALERT_METRICS",
    "ALERT_METRIC_CODES",
    "AlertMetric",
    "get_metric",
    "is_valid_metric",
    "metric_value",
]

_ZERO: Final = Decimal("0")
_HUNDRED: Final = Decimal("100")


def _dec(value: Any) -> Decimal | None:
    """Қиматро ба ``Decimal`` табдил медиҳад; чизи ношинос → ``None``."""
    if value is None:
        return None
    if isinstance(value, Decimal):
        return value
    if isinstance(value, bool):
        # ``bool`` зерсинфи ``int`` аст ва ``Decimal(True)`` = 1 медод —
        # ``at_risk``-и лоиҳа ҳеҷ гоҳ метрикаи ададӣ нест.
        return None
    try:
        return Decimal(str(value))
    except (InvalidOperation, ValueError):
        return None


def _field(name: str) -> Callable[[dict[str, Any]], Decimal | None]:
    """Resolver-и оддӣ: як майдони сатри лоиҳа.

    Майдони НАБУДА ``None`` медиҳад — маҳз ин корбари бе иҷозати доменро аз
    огоҳии бардурӯғ ҳимоя мекунад (сатр маскшуда аст, ниг. ``_mask_row``).
    """

    def resolve(row: dict[str, Any]) -> Decimal | None:
        if name not in row:
            return None
        return _dec(row[name])

    return resolve


def _ratio_percent(numerator: str, denominator: str) -> Callable[[dict[str, Any]], Decimal | None]:
    """Resolver-и ҳисса дар ФОИЗ (0..100) аз ду майдони сатр."""

    def resolve(row: dict[str, Any]) -> Decimal | None:
        if numerator not in row or denominator not in row:
            return None
        den = _dec(row[denominator])
        num = _dec(row[numerator])
        if den is None or num is None or den == _ZERO:
            return None
        return (num / den * _HUNDRED).quantize(Decimal("0.0001"))

    return resolve


@dataclass(frozen=True)
class AlertMetric:
    """Як метрикаи иҷозатдодашуда.

    ``permission`` коди дарвозаи домен аст (ҳамон ``_ROW_FIELD_GROUPS``-и
    ``services_engine``). Он ин ҷо на барои филтр, балки барои ҲУҶҶАТ аст:
    UI метавонад қоидаи метрикаеро, ки корбар ҳеҷ гоҳ намебинад, хокистарӣ
    кунад.

    ``unit`` — ``count`` | ``days`` | ``percent`` | ``currency``. Он ба
    ҳисоб таъсир намекунад ва танҳо ба намоиши остона дар UI меравад.
    """

    code: str
    category: str
    unit: str
    permission: str | None
    #: Ҳангоми ``True`` афзоиш БАД аст (``defects_overdue``); ҳангоми ``False``
    #: коҳиш бад аст (``collection_rate``). Барои интихоби пешфарзи оператор
    #: дар UI, на барои ҳисоб.
    higher_is_worse: bool
    resolver: Callable[[dict[str, Any]], Decimal | None]
    name_key: str = ""

    def __post_init__(self) -> None:  # pragma: no cover — сохти статикӣ
        if not self.name_key:
            object.__setattr__(self, "name_key", f"executive.alert.metric.{self.code}")


def _metric(
    code: str,
    *,
    category: str,
    unit: str,
    permission: str | None,
    higher_is_worse: bool,
    resolver: Callable[[dict[str, Any]], Decimal | None],
) -> AlertMetric:
    return AlertMetric(
        code=code,
        category=category,
        unit=unit,
        permission=permission,
        higher_is_worse=higher_is_worse,
        resolver=resolver,
    )


#: **РӮЙХАТИ САФЕД.** Танҳо ин кодҳо дар ``ExecutiveAlertRule.metric`` иҷозат
#: доранд. Илова кардани метрика = тағйири КОД (review + тест), на сатри
#: базаи як tenant.
ALERT_METRICS: Final[dict[str, AlertMetric]] = {
    metric.code: metric
    for metric in (
        # --- ҷадвал -----------------------------------------------------------
        _metric(
            "schedule.delay_days",
            category=AlertCategory.SCHEDULE,
            unit="days",
            permission="executive.view_operations",
            higher_is_worse=True,
            resolver=_field("schedule_delay_days"),
        ),
        _metric(
            "schedule.entries_overdue",
            category=AlertCategory.SCHEDULE,
            unit="count",
            permission="executive.view_operations",
            higher_is_worse=True,
            resolver=_field("schedule_entries_overdue"),
        ),
        _metric(
            "schedule.milestones_missed",
            category=AlertCategory.SCHEDULE,
            unit="count",
            permission="executive.view_operations",
            higher_is_worse=True,
            resolver=_field("milestones_missed"),
        ),
        _metric(
            "schedule.progress_variance",
            category=AlertCategory.SCHEDULE,
            unit="percent",
            permission="executive.view_operations",
            higher_is_worse=False,
            resolver=_field("progress_variance"),
        ),
        # --- молия ------------------------------------------------------------
        _metric(
            "finance.vac",
            category=AlertCategory.FINANCE,
            unit="currency",
            permission="executive.view_financial",
            higher_is_worse=False,
            resolver=_field("vac"),
        ),
        _metric(
            "finance.variance_percent",
            category=AlertCategory.FINANCE,
            unit="percent",
            permission="executive.view_financial",
            higher_is_worse=False,
            resolver=_field("variance_percent"),
        ),
        _metric(
            "finance.budget_utilization",
            category=AlertCategory.FINANCE,
            unit="percent",
            permission="executive.view_financial",
            higher_is_worse=True,
            resolver=_ratio_percent("actual", "current_budget"),
        ),
        # --- сифат ------------------------------------------------------------
        _metric(
            "quality.defects_critical_open",
            category=AlertCategory.QUALITY,
            unit="count",
            permission="executive.view_operations",
            higher_is_worse=True,
            resolver=_field("defects_critical_open"),
        ),
        _metric(
            "quality.defects_overdue",
            category=AlertCategory.QUALITY,
            unit="count",
            permission="executive.view_operations",
            higher_is_worse=True,
            resolver=_field("defects_overdue"),
        ),
        _metric(
            "quality.tasks_overdue",
            category=AlertCategory.QUALITY,
            unit="count",
            permission="executive.view_operations",
            higher_is_worse=True,
            resolver=_field("tasks_overdue"),
        ),
        # --- таъминот ---------------------------------------------------------
        _metric(
            "procurement.orders_overdue",
            category=AlertCategory.PROCUREMENT,
            unit="count",
            permission="executive.view_operations",
            higher_is_worse=True,
            resolver=_field("procurement_orders_overdue"),
        ),
        _metric(
            "procurement.requests_pending",
            category=AlertCategory.PROCUREMENT,
            unit="count",
            permission="executive.view_operations",
            higher_is_worse=True,
            resolver=_field("procurement_requests_pending"),
        ),
        # --- фурӯш ------------------------------------------------------------
        _metric(
            "sales.units_available",
            category=AlertCategory.SALES,
            unit="count",
            permission="executive.view_sales",
            higher_is_worse=True,
            resolver=_field("units_available"),
        ),
        _metric(
            "sales.sell_through_rate",
            category=AlertCategory.SALES,
            unit="percent",
            permission="executive.view_sales",
            higher_is_worse=False,
            resolver=_field("sell_through_rate"),
        ),
        # --- муштарӣ ----------------------------------------------------------
        _metric(
            "customer.receivables_overdue",
            category=AlertCategory.CUSTOMER,
            unit="currency",
            permission="executive.view_customers",
            higher_is_worse=True,
            resolver=_field("receivables_overdue"),
        ),
        _metric(
            "customer.receivables_overdue_items",
            category=AlertCategory.CUSTOMER,
            unit="count",
            permission="executive.view_customers",
            higher_is_worse=True,
            resolver=_field("receivables_overdue_items"),
        ),
        _metric(
            "customer.collection_rate",
            category=AlertCategory.CUSTOMER,
            unit="percent",
            permission="executive.view_customers",
            higher_is_worse=False,
            resolver=_field("collection_rate"),
        ),
        # --- қувваи корӣ ------------------------------------------------------
        _metric(
            "workforce.present_today",
            category=AlertCategory.WORKFORCE,
            unit="count",
            permission="executive.view_workforce",
            higher_is_worse=False,
            resolver=_field("workforce_present_today"),
        ),
        _metric(
            "workforce.presence_rate",
            category=AlertCategory.WORKFORCE,
            unit="percent",
            permission="executive.view_workforce",
            higher_is_worse=False,
            resolver=_ratio_percent("workforce_present_today", "workforce_roster"),
        ),
    )
}

ALERT_METRIC_CODES: Final[tuple[str, ...]] = tuple(ALERT_METRICS)


def is_valid_metric(code: str) -> bool:
    return code in ALERT_METRICS


def get_metric(code: str) -> AlertMetric | None:
    return ALERT_METRICS.get(code)


def metric_value(code: str, row: dict[str, Any]) -> Decimal | None:
    """Қимати метрика барои як сатри лоиҳа; метрикаи ношинос → ``None``."""
    metric = ALERT_METRICS.get(code)
    if metric is None:
        return None
    return metric.resolver(row)
