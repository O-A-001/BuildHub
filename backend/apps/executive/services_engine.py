"""Муҳаррики KPI-и байнидоменӣ (Phase 10.4).

*** ПРИНСИПИ ОҲАНИНИ ИН ФАЙЛ: ҲЕҶ ЧИЗ ДУБОРА ҲИСОБ НАМЕШАВАД ***

Маркази назорат рақами НАВ намесозад — он рақамҳои аллакай мавҷудро ҷамъ
меорад. Ҳар ченак манбаи худро дорад ва он манбаъ дар ``KPI_SOURCES`` ошкоро
номбар шудааст. Агар рӯзе таърифи «нуқси кушода» дар домени сохтмон иваз
шавад, Маркази назорат ҳамроҳи он иваз мешавад — зеро ҳамон рӯйхати
``OPEN_DEFECT_STATUSES``-и худи домен истифода мешавад, на нусхаи маҳаллӣ.

*** ЧАРО БАЪЗЕ ҶОЙҲО ПУРСИШИ ГУРӮҲӢ ДОРАНД, НА ДАЪВАТИ СЕРВИСИ ДОМЕН ***

``construction.services_analytics.defects(query)``, ``properties.analytics.
inventory_stats(company, project=p)`` ва монанди онҳо ЯК лоиҳаро мегиранд.
Даъвати онҳо дар давр аз рӯи 50 лоиҳа маънои 150+ пурсишро дорад — маҳз
ҳамон N+1-е, ки §116 манъ мекунад. Бинобар ин ин ҷо ҳамон филтр ва ҳамон
константаҳои домен дар ЯК пурсиши ``GROUP BY project_id`` истифода мешаванд.

Ин «нусхабардории формула» НЕСТ ва тестҳо инро мебанданд: ҳар чунин пурсиш
тести муқоисавӣ дорад, ки натиҷаи онро бо натиҷаи сервиси домен барои ҳамон
як лоиҳа муқоиса мекунад (``test_executive_kpi.py``). Ҳамин ки таърифи домен
иваз шавад ва ин ҷо не — тест сурх мешавад.

Ҷойҳое, ки сервиси домен воқеан РӮЙХАТИ лоиҳаҳоро медиҳад
(``workforce.services_analytics.projects_analytics``,
``portal.services_payment.company_receivables_summary``,
``finance.services_analytics.project_rows``) БЕВОСИТА даъват мешаванд.

*** ДАРВОЗАИ ИҶОЗАТ (§107) ***

Ҳимоя ду зина дорад:

1. **Домен.** Бе ``executive.view_financial`` ҳамаи KPI-и домени
   ``finance``/``cash`` аз ҷавоб БЕРУН меоянд — на бо ``null``, балки умуман
   набуда. ``null`` мизоҷро гумроҳ мекунад: он «сифр» хонда мешавад.
2. **Майдон.** Дар сатри лоиҳа майдонҳои ``budget``/``actual``/``eac``/
   ``vac``/``margin`` низ бо ҳамон қоида бароварда мешаванд.

Набори иҷозат ҶУЗЪИ КАЛИДИ КЭШ аст (``executive_cache_key``). Бе ин корбари
бе ``view_financial`` ҷавоби кэшшудаи роҳбарро мегирифт — маҳз ҳамон сӯрохи
хомӯшона, ки тести №14 онро мебандад.

*** PII (§106) ***

Ин ҷо ҳеҷ ном, телефон, email, суроға ва санаи таваллуд ҷамъ намешавад.
Сатри лоиҳа танҳо ``project_name``/``project_code``-и ХУДИ ЛОИҲА дорад — он
маълумоти ташкилот аст, на маълумоти шахс.
"""

from __future__ import annotations

import datetime as dt
import hashlib
from dataclasses import dataclass, replace
from decimal import Decimal
from typing import Any, Final

from django.conf import settings as django_settings
from django.core.cache import cache
from django.db.models import Count, F, Max, Q, Sum
from django.utils import timezone

from apps.common import exceptions as err
from apps.permissions.services import authz

from . import services_kpi
from .kpi_registry import KPI_REGISTRY, KPIDomain

__all__ = [
    "CACHE_TTL",
    "CACHE_VERSION",
    "DEFAULT_PERIOD",
    "DOMAIN_PERMISSIONS",
    "EXECUTIVE_PERMISSION_CODES",
    "FINANCIAL_ROW_FIELDS",
    "PERIOD_CODES",
    "PROJECT_UNIVERSE_STATUSES",
    "ExecutiveQuery",
    "build_query",
    "company_kpis",
    "executive_cache_key",
    "is_cached",
    "kpi_values",
    "period_bounds",
    "previous_query",
    "project_kpi_rows",
    "project_row_map",
    "resolve_targets",
]

# =============================================================================
# Константаҳо
# =============================================================================
CACHE_TTL: Final = int(getattr(django_settings, "CONSTRUCTION_ANALYTICS_CACHE_TTL", 60))
#: Ҳар тағйири ШАКЛИ ҷавоб ин рақамро як воҳид зиёд мекунад — вагарна
#: сатри кэши кӯҳна ба коди нав мерасад ва ``KeyError``-и тасодуфӣ медиҳад.
CACHE_VERSION: Final = 1

_ZERO: Final = Decimal("0")
_MONEY_Q: Final = Decimal("0.01")
_UNIT_Q: Final = Decimal("0.01")
_RATE_Q: Final = Decimal("0.0001")
_HUNDRED: Final = Decimal("100")

#: Давраҳои §44. ``custom`` ҳатман ҳарду сана мехоҳад.
PERIOD_TODAY: Final = "today"
PERIOD_7D: Final = "7d"
PERIOD_30D: Final = "30d"
PERIOD_QUARTER: Final = "quarter"
PERIOD_YEAR: Final = "year"
PERIOD_CUSTOM: Final = "custom"

PERIOD_CODES: Final[tuple[str, ...]] = (
    PERIOD_TODAY,
    PERIOD_7D,
    PERIOD_30D,
    PERIOD_QUARTER,
    PERIOD_YEAR,
    PERIOD_CUSTOM,
)
DEFAULT_PERIOD: Final = PERIOD_30D

#: Ҳадди тирезаи дилхоҳ. Бе он як дархости ``?date_from=1900-01-01`` тамоми
#: таърихи ширкатро мехонд ва базаро мебаст.
MAX_CUSTOM_PERIOD_DAYS: Final = 1096  # се сол


#: Кадом лоиҳаҳо умуман ба Маркази назорат мераванд. АЙНАН ҳамон рӯйхати
#: ``finance.services_analytics.PORTFOLIO_PROJECT_STATUSES`` — ду манбаи
#: ҳақиқат буд, агар ин ҷо нусхаи дигар менавиштем.
def _project_universe_statuses() -> tuple[str, ...]:
    from apps.finance.services_analytics import PORTFOLIO_PROJECT_STATUSES

    return tuple(PORTFOLIO_PROJECT_STATUSES)


PROJECT_UNIVERSE_STATUSES: Final[tuple[str, ...]] = _project_universe_statuses()

#: Домени KPI -> коди иҷозате, ки онро мекушояд (§107). Домени ``risk`` ин
#: ҷо НЕСТ ва ин қасдан: шумораи хатари кушода ҳеҷ маблағ ва ҳеҷ PII надорад,
#: бинобар ин ба ҳар соҳиби ``executive.view`` намоён аст.
DOMAIN_PERMISSIONS: Final[dict[str, str]] = {
    KPIDomain.SALES: "executive.view_sales",
    KPIDomain.INVENTORY: "executive.view_sales",
    KPIDomain.CONSTRUCTION: "executive.view_operations",
    KPIDomain.SCHEDULE: "executive.view_operations",
    KPIDomain.FINANCE: "executive.view_financial",
    KPIDomain.CASH: "executive.view_financial",
    KPIDomain.PROCUREMENT: "executive.view_operations",
    KPIDomain.WAREHOUSE: "executive.view_operations",
    KPIDomain.WORKFORCE: "executive.view_workforce",
    KPIDomain.QUALITY: "executive.view_operations",
    KPIDomain.CUSTOMERS: "executive.view_customers",
    KPIDomain.HANDOVER: "executive.view_customers",
}

#: Ҳамаи кодҳои дарвозаи Марказ — маҳз онҳо ба калиди кэш мераванд.
#: ``manage_*`` ва ``export`` ин ҷо НЕСТАНД: онҳо ба МАЗМУНИ ҷавоб таъсир
#: намекунанд ва воридкунии онҳо калидҳои бефоида зиёд мекард.
EXECUTIVE_PERMISSION_CODES: Final[tuple[str, ...]] = (
    "executive.view",
    "executive.view_company",
    "executive.view_customers",
    "executive.view_financial",
    "executive.view_operations",
    "executive.view_portfolio",
    "executive.view_sales",
    "executive.view_sensitive",
    "executive.view_workforce",
)

#: Майдонҳои МОЛИЯВИИ сатри лоиҳа — бе ``executive.view_financial`` онҳо аз
#: сатр БЕРУН мешаванд (§107, тести №5).
FINANCIAL_ROW_FIELDS: Final[frozenset[str]] = frozenset(
    {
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
        "currency",
    }
)

#: Гурӯҳи майдонҳои ҳар домени дигар дар сатри лоиҳа.
_ROW_FIELD_GROUPS: Final[dict[str, frozenset[str]]] = {
    "executive.view_financial": FINANCIAL_ROW_FIELDS,
    "executive.view_sales": frozenset(
        {
            "units_total",
            "units_available",
            "units_reserved",
            "units_sold",
            "sell_through_rate",
            "inventory_value_total",
            "inventory_value_sold",
        }
    ),
    "executive.view_workforce": frozenset(
        {
            "workforce_roster",
            "workforce_present_today",
            "workforce_worked_minutes",
            "workforce_overtime_minutes",
        }
    ),
    "executive.view_customers": frozenset(
        {
            "receivables_scheduled",
            "receivables_paid",
            "receivables_outstanding",
            "receivables_overdue",
            "receivables_overdue_items",
            "collection_rate",
        }
    ),
    "executive.view_operations": frozenset(
        {
            "progress_planned",
            "progress_actual",
            "progress_variance",
            "progress_as_of",
            "schedule_delay_days",
            "progress_at_risk",
            "progress_stale",
            "schedule_entries_total",
            "schedule_entries_overdue",
            "milestones_total",
            "milestones_achieved",
            "milestones_missed",
            "milestones_on_time",
            "milestones_critical_open",
            "milestone_on_time_rate",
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
            "procurement_requests_pending",
            "procurement_orders_overdue",
        }
    ),
}

#: Майдонҳои ҲАМЕША намоён — шиносаи лоиҳа ва ҳолати он.
_ROW_ALWAYS_VISIBLE: Final[frozenset[str]] = frozenset(
    {"project_id", "project_code", "project_name", "project_status"}
)


# =============================================================================
# Форматкунӣ — ҳеҷ ҷо ``float`` нест (қарордоди Phase 5–9)
# =============================================================================
def _dec(value: Any) -> Decimal:
    if value is None:
        return _ZERO
    if isinstance(value, Decimal):
        return value
    return Decimal(str(value))


def _money(value: Any) -> str:
    return str(_dec(value).quantize(_MONEY_Q))


def _amount(value: Any) -> str:
    return str(_dec(value).quantize(_UNIT_Q))


def _rate(numerator: Any, denominator: Any) -> str:
    """Ҳисса ҳамчун каср 0..1 бо чор рақам (ҳамон қолиби construction/crm)."""
    den = _dec(denominator)
    if den == _ZERO:
        return str(_ZERO.quantize(_RATE_Q))
    return str((_dec(numerator) / den).quantize(_RATE_Q))


def _percent(numerator: Any, denominator: Any) -> str:
    """Фоиз 0..100 бо ду рақам (ҳамон қолиби properties.sell_through_rate)."""
    den = _dec(denominator)
    if den == _ZERO:
        return str(_ZERO.quantize(_UNIT_Q))
    return str((_dec(numerator) / den * _HUNDRED).quantize(_UNIT_Q))


# =============================================================================
# Дархост
# =============================================================================
@dataclass(frozen=True)
class ExecutiveQuery:
    """Тамоми контексти як дархости Маркази назорат — тағйирнопазир.

    ``project_ids`` ҲАТМАН аз ``authz.accessible_project_ids`` меояд:

    * ``None`` = маҳдудият нест (тамоми ширкат);
    * ``()`` = ҲЕҶ лоиҳа ва аз ин рӯ ҳамаи ҷамъҳо сифр.

    Ин ду ҳолат ҳеҷ гоҳ ба ҳам омехта намешаванд — ``if not project_ids``-и
    бепарво тамоми ширкатро ба корбари бе таъинот мекушояд (тести №2).

    ``permissions`` ба калиди кэш меравад ва рӯйхати майдонҳои ҷавобро ҳал
    мекунад. Он дар ``build_query`` ЯК бор хонда мешавад — вагарна ҳар
    санҷиши иҷозат як пурсиши иловагӣ мешуд.
    """

    company: Any
    company_id: Any
    now: dt.datetime
    today: dt.date
    date_from: dt.date
    date_to: dt.date
    dt_from: dt.datetime
    dt_to: dt.datetime
    project_ids: tuple[Any, ...] | None
    portfolio_id: Any | None
    project_id: Any | None
    period_code: str
    permissions: frozenset[str]

    # --- ёридиҳандаҳои иҷозат -------------------------------------------------
    def allows(self, code: str) -> bool:
        return code in self.permissions

    def allows_domain(self, domain: str) -> bool:
        required = DOMAIN_PERMISSIONS.get(domain)
        return required is None or required in self.permissions


def _start_of_day(day: dt.date) -> dt.datetime:
    """Нимашаби МАҲАЛЛӢ (``Asia/Dushanbe``) — ҳамон қолиби construction."""
    return timezone.make_aware(dt.datetime.combine(day, dt.time.min))


def _end_of_day(day: dt.date) -> dt.datetime:
    return timezone.make_aware(dt.datetime.combine(day, dt.time.max))


def _quarter_start(day: dt.date) -> dt.date:
    return dt.date(day.year, ((day.month - 1) // 3) * 3 + 1, 1)


def period_bounds(
    period: str, today: dt.date, *, date_from: dt.date | None, date_to: dt.date | None
) -> tuple[dt.date, dt.date]:
    """Давраро ба ҷуфти санаҳои МАРЗҲОИ ДОХИЛӢ табдил медиҳад (§44).

    Ҳар давра ба ИМРӮЗ тамом мешавад: роҳбар «30 рӯзи охир»-ро мепурсад, на
    «30 рӯз то дирӯз». ``today`` ҳамеша дохил аст.

    Давраи номаълум ё тирезаи нодуруст → ``EXECUTIVE_DATE_RANGE_INVALID``
    (422), на 400-и умумӣ: мизоҷ бояд фарқи «давраи бегона» ва «схемаи
    вайрон»-ро дида тавонад.
    """
    if period == PERIOD_TODAY:
        return today, today
    if period == PERIOD_7D:
        return today - dt.timedelta(days=6), today
    if period == PERIOD_30D:
        return today - dt.timedelta(days=29), today
    if period == PERIOD_QUARTER:
        return _quarter_start(today), today
    if period == PERIOD_YEAR:
        return dt.date(today.year, 1, 1), today
    if period != PERIOD_CUSTOM:
        raise err.ExecutiveDateRangeInvalid(
            details={"period": period, "allowed": list(PERIOD_CODES)}
        )
    if date_from is None or date_to is None:
        raise err.ExecutiveDateRangeInvalid(
            "Барои давраи дилхоҳ ҳарду сана лозим аст.",
            details={"period": period},
        )
    if date_to < date_from:
        raise err.ExecutiveDateRangeInvalid(
            details={"date_from": str(date_from), "date_to": str(date_to)}
        )
    if (date_to - date_from).days + 1 > MAX_CUSTOM_PERIOD_DAYS:
        raise err.ExecutiveDateRangeInvalid(
            "Тирезаи дархостшуда аз ҳадди иҷозатдодашуда калон аст.",
            details={"max_days": MAX_CUSTOM_PERIOD_DAYS},
        )
    return date_from, date_to


def _membership_permissions(membership) -> frozenset[str]:
    """Кодҳои дарвозаи Марказ, ки ин узвият ДОРАД — ЯК пурсиш.

    ``authz.permission_codes`` барои ``owner`` тамоми реестрро бармегардонад
    (бе пурсиш), барои дигарон як пурсиши ``RolePermission``. Даъвати
    ``has_permission`` барои ҳар код нӯҳ пурсиш медод.
    """
    granted = set(authz.permission_codes(membership))
    return frozenset(code for code in EXECUTIVE_PERMISSION_CODES if code in granted)


def _portfolio_scope_ids(company, portfolio, scope: tuple[Any, ...] | None) -> tuple[Any, ...]:
    from .services_portfolio import portfolio_project_ids

    return portfolio_project_ids(portfolio, scope_ids=scope)


def build_query(
    company,
    *,
    membership,
    now: dt.datetime | None = None,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    project=None,
    portfolio=None,
    period: str | None = None,
) -> ExecutiveQuery:
    """Контексти дархостро месозад ва ҲАМАИ дарвозаҳоро ҳамин ҷо мебандад.

    Тартиб муҳим аст:

    1. ``accessible_project_ids`` — он ҳам дарвозаи ``executive.view`` аст
       (бе он ``PermissionDenied`` меандозад) ва ҳам scope-и лоиҳа;
    2. портфел бо scope БУРИДА мешавад;
    3. лоиҳаи ошкор бо натиҷаи қадами 2 санҷида мешавад.

    Лоиҳаи берун аз scope ``EXECUTIVE_PROJECT_NOT_FOUND`` (404) мегирад, на
    403: мавҷудияти лоиҳа худаш маълумоти тиҷоратист ва бо 403 корбар
    метавонист рӯйхати лоиҳаҳои ширкатро бо тахмини ID ҷамъ кунад.
    """
    moment = now or timezone.now()
    today = timezone.localtime(moment).date()
    period_code = period or DEFAULT_PERIOD
    start, end = period_bounds(period_code, today, date_from=date_from, date_to=date_to)

    scope = authz.accessible_project_ids(membership)  # дарвозаи ``executive.view``
    permissions = _membership_permissions(membership)

    portfolio_id = getattr(portfolio, "pk", None)
    if portfolio is not None:
        scope = _portfolio_scope_ids(company, portfolio, scope)

    project_id = getattr(project, "pk", None)
    if project is not None:
        if getattr(project, "company_id", None) != getattr(company, "pk", company):
            # Лоиҳаи ширкати бегона — ҳамон 404, на ``EXECUTIVE_WRONG_TENANT``:
            # ҷавоби гуногун худаш мегуфт «чунин лоиҳа вуҷуд дорад».
            raise err.ExecutiveProjectNotFound(details={"project": str(project_id)})
        if scope is not None and project_id not in set(scope):
            raise err.ExecutiveProjectNotFound(details={"project": str(project_id)})
        scope = (project_id,)

    return ExecutiveQuery(
        company=company,
        company_id=getattr(company, "pk", company),
        now=moment,
        today=today,
        date_from=start,
        date_to=end,
        dt_from=_start_of_day(start),
        dt_to=_end_of_day(end),
        project_ids=scope,
        portfolio_id=portfolio_id,
        project_id=project_id,
        period_code=period_code,
        permissions=permissions,
    )


def previous_query(query: ExecutiveQuery) -> ExecutiveQuery:
    """Давраи ҳамон ДАРОЗӢ фавран пеш аз давраи ҷорӣ (§45).

    Мисол: ``30d`` = [1..30 сентябр] → пешин = [2..31 август]. Дарозӣ айнан
    ҳамон аст, вагарна фоизи «+12%» аз муқоисаи 30 рӯз бо 31 рӯз меомад ва
    ҳеҷ кас инро намедид.

    ``period_code`` ба ``custom`` иваз мешавад: тирезаи пешин дигар «30 рӯзи
    охир» нест ва бо ҳамон код ном бурдани он калиди кэшро низ бархӯрд
    медод.
    """
    length = (query.date_to - query.date_from).days + 1
    end = query.date_from - dt.timedelta(days=1)
    start = end - dt.timedelta(days=length - 1)
    return replace(
        query,
        date_from=start,
        date_to=end,
        dt_from=_start_of_day(start),
        dt_to=_end_of_day(end),
        period_code=PERIOD_CUSTOM,
    )


def executive_cache_key(query: ExecutiveQuery, part: str) -> str:
    """Калиди кэш. ``company_id`` АЛОҲИДА мемонад, боқӣ — sha256.

    *** ЧАРО НАБОРИ ИҶОЗАТ ҶУЗЪИ КАЛИД АСТ ***
    Ҷавоби ин муҳаррик аз рӯи иҷозат ФАРҚ мекунад (майдонҳои молиявӣ). Бе
    иҷозат дар калид, корбари бе ``view_financial`` метавонист ҷавоби
    кэшшудаи роҳбарро бо тамоми буҷет гирад. Тести №14 маҳз ҳаминро мебандад.

    *** ЧАРО ``now`` ДАР КАЛИД НЕСТ ***
    ``now`` дар ҳар дархост нав аст ва кэшро тамоман бемаъно мекард. Ба ҷои
    он ``today`` меравад: марзи «мӯҳлат гузашт» рӯзона иваз мешавад.
    """
    raw = "|".join(
        (
            "executive",
            part,
            str(CACHE_VERSION),
            str(query.today),
            str(query.date_from),
            str(query.date_to),
            "*" if query.project_ids is None else ",".join(sorted(map(str, query.project_ids))),
            str(query.portfolio_id),
            str(query.project_id),
            ",".join(sorted(query.permissions)),
        )
    )
    digest = hashlib.sha256(raw.encode()).hexdigest()
    return f"executive:{query.company_id}:{digest}"


def is_cached(query: ExecutiveQuery, part: str = "rows") -> bool:
    """Оё ҷавоб АЗ КЭШ хоҳад омад.

    Ҷавоби ҳар endpoint майдони ``cached`` дорад ва он бояд ҲАҚИҚАТРО гӯяд:
    рақами кӯҳнаи то ``CACHE_TTL`` сония аз рақами тоза фарқ мекунад ва
    роҳбар бояд инро бидонад. Бе ин функсия ``cached`` доимии ``False``
    мешуд — яъне дурӯғи хомӯш.
    """
    return cache.get(executive_cache_key(query, part)) is not None


# =============================================================================
# Блокҳои филтр
# =============================================================================
def _scope_q(query: ExecutiveQuery, field: str = "project_id") -> Q:
    return authz.project_scope_q(query.project_ids, field)


def _date_window(field: str, query: ExecutiveQuery) -> Q:
    return Q(**{f"{field}__gte": query.date_from, f"{field}__lte": query.date_to})


def _datetime_window(field: str, query: ExecutiveQuery) -> Q:
    return Q(**{f"{field}__gte": query.dt_from, f"{field}__lte": query.dt_to})


# =============================================================================
# 1. Олами лоиҳаҳо
# =============================================================================
def _project_universe(query: ExecutiveQuery) -> list[dict[str, Any]]:
    """Лоиҳаҳои ДАСТРАС бо тартиби устувор — пурсиши №1.

    Тартиб ``(code, pk)`` аст, на ``name``: ду лоиҳаи ҳамном саҳифабандиро
    вайрон мекарданд.
    """
    from apps.projects.models import Project

    return list(
        Project.objects.for_company_id(query.company_id)
        .filter(_scope_q(query, "pk") & Q(status__in=PROJECT_UNIVERSE_STATUSES))
        .order_by("code", "pk")
        .values("pk", "code", "name", "status", "currency")
    )


# =============================================================================
# 2. Молия — АЙНАН ``finance.services_analytics.project_rows`` (7 пурсиш)
# =============================================================================
def _finance_rows(query: ExecutiveQuery) -> dict[str, dict[str, Any]]:
    from apps.finance import services_analytics as finance

    fin_query = finance.build_query(
        query.company,
        now=query.now,
        date_from=query.date_from,
        date_to=query.date_to,
        project=query.project_id,
    )
    return {row["project_id"]: row for row in finance.project_rows(fin_query)}


# =============================================================================
# 3. Пешрафт — охирин ``ProgressSnapshot(wbs_node IS NULL)`` (2 пурсиш)
# =============================================================================
def _progress_rows(query: ExecutiveQuery) -> dict[Any, dict[str, Any]]:
    """Ҳамон роҳе, ки ``construction.services_analytics.progress`` меравад.

    Сурати сатҳи лоиҳа (``wbs_node IS NULL``) манбаи ЯГОНАИ пешрафт аст:
    ҳисоби зиндаи дарахт (``services_rollup``) барои ҳар лоиҳа шаш пурсиш
    мебарад ва dashboard-и 50 лоиҳа 300 пурсиш мегирифт.

    Тиреза ба сурат ТАТБИҚ НАМЕШАВАД: «мо ҳозир дар кадом ҳолатем» саволи
    ҲОЗИРА аст ва суратгирии моҳи гузашта ҷавоби он нест. Ҳамин қарор дар
    ``construction.services_analytics.tasks`` низ ҳаст (``overdue``-и
    snapshot-ӣ).
    """
    from apps.construction.models_progress import ProgressSnapshot

    base = ProgressSnapshot.objects.for_company_id(query.company_id).filter(
        _scope_q(query) & Q(wbs_node__isnull=True)
    )
    pairs = list(base.values("project_id").annotate(last=Max("snapshot_date")).order_by())
    if not pairs:
        return {}
    condition = Q()
    for row in pairs:
        condition |= Q(project_id=row["project_id"], snapshot_date=row["last"])
    return {
        row["project_id"]: row
        for row in base.filter(condition).values(
            "project_id",
            "snapshot_date",
            "planned_progress",
            "actual_progress",
            "variance",
            "schedule_delay_days",
            "at_risk",
            "is_stale",
        )
    }


# =============================================================================
# 4. Ҷадвал ва marra (2 пурсиш)
# =============================================================================
def _schedule_rows(query: ExecutiveQuery) -> dict[Any, dict[str, Any]]:
    """Сатрҳои ҷадвал аз рӯи лоиҳа — таърифи ``overdue``-и домени сохтмон."""
    from apps.construction.models_schedule import ScheduleEntry

    open_row = Q(actual_end__isnull=True)
    overdue = open_row & Q(planned_end__isnull=False) & Q(planned_end__lt=query.today)
    rows = (
        ScheduleEntry.objects.for_company_id(query.company_id)
        .filter(_scope_q(query, "schedule__project_id") & Q(schedule__deleted_at__isnull=True))
        .values(project=F("schedule__project_id"))
        .annotate(total=Count("pk"), overdue=Count("pk", filter=overdue))
        .order_by()
    )
    return {row["project"]: row for row in rows}


def _milestone_rows(query: ExecutiveQuery) -> dict[Any, dict[str, Any]]:
    from apps.construction.models_schedule import ConstructionMilestone

    achieved = Q(status=ConstructionMilestone.Status.ACHIEVED)
    open_statuses = (
        ConstructionMilestone.Status.PLANNED,
        ConstructionMilestone.Status.AT_RISK,
    )
    rows = (
        ConstructionMilestone.objects.for_company_id(query.company_id)
        .filter(_scope_q(query))
        .values("project_id")
        .annotate(
            total=Count("pk"),
            achieved=Count("pk", filter=achieved),
            missed=Count("pk", filter=Q(status=ConstructionMilestone.Status.MISSED)),
            on_time=Count("pk", filter=achieved & Q(actual_date__lte=F("planned_date"))),
            critical_open=Count("pk", filter=Q(is_critical=True) & Q(status__in=open_statuses)),
        )
        .order_by()
    )
    return {row["project_id"]: row for row in rows}


# =============================================================================
# 5. Вазифа, нуқс, санҷиш (3 пурсиш)
# =============================================================================
def _task_rows(query: ExecutiveQuery) -> dict[Any, dict[str, Any]]:
    from apps.construction.models_task import ConstructionTask
    from apps.construction.services_analytics import OPEN_TASK_STATUSES

    open_q = Q(status__in=OPEN_TASK_STATUSES)
    rows = (
        ConstructionTask.objects.for_company_id(query.company_id)
        .filter(_scope_q(query))
        .values("project_id")
        .annotate(
            total=Count("pk"),
            open=Count("pk", filter=open_q),
            overdue=Count(
                "pk",
                filter=open_q
                & Q(planned_end_date__isnull=False)
                & Q(planned_end_date__lt=query.today),
            ),
        )
        .order_by()
    )
    return {row["project_id"]: row for row in rows}


def _defect_rows(query: ExecutiveQuery) -> dict[Any, dict[str, Any]]:
    from apps.construction.models_defect import ConstructionDefect, DefectSeverity
    from apps.construction.services_analytics import OPEN_DEFECT_STATUSES

    open_q = Q(status__in=OPEN_DEFECT_STATUSES)
    rows = (
        ConstructionDefect.objects.for_company_id(query.company_id)
        .filter(_scope_q(query))
        .values("project_id")
        .annotate(
            total=Count("pk"),
            open=Count("pk", filter=open_q),
            overdue=Count(
                "pk", filter=open_q & Q(due_date__isnull=False) & Q(due_date__lt=query.today)
            ),
            critical_open=Count("pk", filter=open_q & Q(severity=DefectSeverity.CRITICAL)),
        )
        .order_by()
    )
    return {row["project_id"]: row for row in rows}


def _inspection_rows(query: ExecutiveQuery) -> dict[Any, dict[str, Any]]:
    """Махраҷи ``pass_rate`` — ТАНҲО санҷишҳои қарорёфта.

    ``draft``/``scheduled`` натиҷа надоранд ва воридкунии онҳо ба махраҷ
    «сифати кор»-ро бо банақшагирии моҳи оянда поин мебурд (ҳамон
    таърифи ``construction.services_analytics.inspections``).
    """
    from apps.construction.models_inspection import Inspection, InspectionStatus
    from apps.construction.services_analytics import DECIDED_INSPECTION_STATUSES

    rows = (
        Inspection.objects.for_company_id(query.company_id)
        .filter(_scope_q(query))
        .values("project_id")
        .annotate(
            total=Count("pk"),
            decided=Count("pk", filter=Q(status__in=DECIDED_INSPECTION_STATUSES)),
            passed=Count("pk", filter=Q(status=InspectionStatus.PASSED)),
        )
        .order_by()
    )
    return {row["project_id"]: row for row in rows}


# =============================================================================
# 6. Фонди объектҳо — ҳамон таърифи ``properties.analytics.inventory_stats``
# =============================================================================
def _inventory_rows(query: ExecutiveQuery) -> dict[Any, dict[str, Any]]:
    """``GROUP BY project_id`` бо ҳамон филтр ва ҳамон ҳолатҳо.

    Тести ``test_inventory_matches_properties_analytics`` натиҷаи ин
    пурсишро бо ``inventory_stats(company, project=p)`` муқоиса мекунад.
    """
    from apps.properties.models import Unit

    sold_statuses = (Unit.Status.BOOKED, Unit.Status.SOLD)
    rows = (
        Unit.objects.for_company_id(query.company_id)
        .filter(_scope_q(query))
        .exclude(status=Unit.Status.ARCHIVED)
        .values("project_id")
        .annotate(
            total=Count("pk"),
            available=Count("pk", filter=Q(status=Unit.Status.AVAILABLE)),
            reserved=Count("pk", filter=Q(status=Unit.Status.RESERVED)),
            sold=Count("pk", filter=Q(status__in=sold_statuses)),
            value_total=Sum("current_price"),
            value_sold=Sum("current_price", filter=Q(status__in=sold_statuses)),
        )
        .order_by()
    )
    return {row["project_id"]: row for row in rows}


# =============================================================================
# 7. Таъминот (2 пурсиш)
# =============================================================================
def _procurement_rows(query: ExecutiveQuery) -> dict[Any, dict[str, Any]]:
    from apps.procurement.models_orders import PurchaseOrder
    from apps.procurement.models_requests import PurchaseRequest
    from apps.procurement.services_analytics import OPEN_PR_STATUSES, OVERDUE_PO_STATUSES

    requests = (
        PurchaseRequest.objects.for_company_id(query.company_id)
        .filter(_scope_q(query))
        .values("project_id")
        .annotate(pending=Count("pk", filter=Q(status__in=OPEN_PR_STATUSES)))
        .order_by()
    )
    result: dict[Any, dict[str, Any]] = {
        row["project_id"]: {"requests_pending": row["pending"], "orders_overdue": 0}
        for row in requests
    }
    # ``distinct`` ҳатмист: як фармоиш метавонад чанд сатри ҷадвали
    # интиқоли гузашта дошта бошад (ҳамон эзоҳи ``procurement.summary``).
    overdue = (
        PurchaseOrder.objects.for_company_id(query.company_id)
        .filter(
            _scope_q(query)
            & Q(status__in=OVERDUE_PO_STATUSES)
            & Q(delivery_schedules__expected_date__lt=query.today)
        )
        .values("project_id")
        .annotate(overdue=Count("pk", distinct=True))
        .order_by()
    )
    for row in overdue:
        bucket = result.setdefault(row["project_id"], {"requests_pending": 0, "orders_overdue": 0})
        bucket["orders_overdue"] = row["overdue"]
    return result


# =============================================================================
# 8. Қувваи корӣ — БЕВОСИТА аз сервиси домен (он рӯйхати лоиҳа медиҳад)
# =============================================================================
def _workforce_rows(query: ExecutiveQuery) -> dict[str, dict[str, Any]]:
    from apps.workforce import services_analytics as workforce

    wf_query = workforce.build_query(
        query.company,
        now=query.now,
        date_from=query.date_from,
        date_to=query.date_to,
        project=query.project_id,
    )
    return {row["project_id"]: row for row in workforce.projects_analytics(wf_query)["projects"]}


# =============================================================================
# 9. Муштариён — БЕВОСИТА аз ``portal.services_payment``
# =============================================================================
def _receivable_rows(query: ExecutiveQuery) -> dict[str, dict[str, Any]]:
    from apps.portal.services_payment import company_receivables_summary

    data = company_receivables_summary(query.company, project_ids=query.project_ids)
    return data["by_project"]


# =============================================================================
# Сатри лоиҳа
# =============================================================================
def _mask_row(row: dict[str, Any], permissions: frozenset[str]) -> dict[str, Any]:
    """Майдонҳои домени манъшударо аз сатр БЕРУН мекунад (на ``null``)."""
    hidden: set[str] = set()
    for code, fields in _ROW_FIELD_GROUPS.items():
        if code not in permissions:
            hidden |= set(fields)
    hidden -= _ROW_ALWAYS_VISIBLE
    return {key: value for key, value in row.items() if key not in hidden}


def project_kpi_rows(query: ExecutiveQuery, *, use_cache: bool = False) -> list[dict[str, Any]]:
    """Як сатр барои ҲАР лоиҳаи дастрас — бо шумораи СОБИТИ пурсиш.

    БУҶЕТИ ПУРСИШ: 25, новобаста ба шумораи лоиҳа —
    1 олам + 7 молия + 2 пешрафт + 2 ҷадвал + 3 сифат + 1 фонд +
    2 таъминот + 4 қувваи корӣ + 3 муштарӣ.

    Сатрҳо аллакай МАСКШУДА бармегарданд (``_mask_row``), бинобар ин
    даъваткунанда наметавонад майдони манъшударо тасодуфан ба ҷавоб гузорад.
    """
    if use_cache:
        hit = cache.get(executive_cache_key(query, "rows"))
        if hit is not None:
            return hit
    rows = _build_rows(query)
    if use_cache:
        cache.set(executive_cache_key(query, "rows"), rows, CACHE_TTL)
    return rows


def _build_rows(query: ExecutiveQuery) -> list[dict[str, Any]]:
    universe = _project_universe(query)
    if not universe:
        return []
    finance_rows = _finance_rows(query)
    progress = _progress_rows(query)
    schedules = _schedule_rows(query)
    milestones = _milestone_rows(query)
    tasks = _task_rows(query)
    defects = _defect_rows(query)
    inspections = _inspection_rows(query)
    inventory = _inventory_rows(query)
    procurement = _procurement_rows(query)
    workforce = _workforce_rows(query)
    receivables = _receivable_rows(query)

    rows: list[dict[str, Any]] = []
    for project in universe:
        pk = project["pk"]
        key = str(pk)
        fin = finance_rows.get(key, {})
        prog = progress.get(pk, {})
        sched = schedules.get(pk, {})
        mile = milestones.get(pk, {})
        task = tasks.get(pk, {})
        defect = defects.get(pk, {})
        inspection = inspections.get(pk, {})
        units = inventory.get(pk, {})
        proc = procurement.get(pk, {})
        crew = workforce.get(key, {})
        money_row = receivables.get(key, {})

        current_budget = _dec(fin.get("current_budget"))
        actual = _dec(fin.get("actual"))
        row = {
            "project_id": key,
            "project_code": project["code"],
            "project_name": project["name"],
            "project_status": project["status"],
            # --- молия -------------------------------------------------------
            "currency": fin.get("currency") or project["currency"],
            "budget": _money(fin.get("total_budget")),
            "current_budget": _money(current_budget),
            "committed": _money(fin.get("committed")),
            "actual": _money(actual),
            "paid": _money(fin.get("paid")),
            "invoiced": _money(fin.get("invoiced")),
            "outstanding": _money(fin.get("outstanding")),
            "etc": _money(fin.get("etc")),
            "eac": _money(fin.get("eac")),
            "vac": _money(fin.get("vac")),
            "variance_percent": fin.get("variance_percent") or _money(_ZERO),
            # «Маржа» ин ҷо таърифи БУҶЕТӢ дорад: чанд фоизи буҷет ҳанӯз
            # сарф нашудааст. Он бо маржаи ФУРӮШ ОМЕХТА намешавад — фурӯш
            # рақами худро дар домени ``sales`` дорад (тести №9).
            "margin_percent": _percent(current_budget - actual, current_budget),
            "at_risk": bool(fin.get("at_risk", False)),
            # --- пешрафт -----------------------------------------------------
            "progress_planned": _amount(prog.get("planned_progress")),
            "progress_actual": _amount(prog.get("actual_progress")),
            "progress_variance": _amount(prog.get("variance")),
            "progress_as_of": prog.get("snapshot_date"),
            "schedule_delay_days": int(prog.get("schedule_delay_days") or 0),
            "progress_at_risk": bool(prog.get("at_risk", False)),
            "progress_stale": bool(prog.get("is_stale", False)),
            # --- ҷадвал ------------------------------------------------------
            "schedule_entries_total": sched.get("total", 0),
            "schedule_entries_overdue": sched.get("overdue", 0),
            "milestones_total": mile.get("total", 0),
            "milestones_achieved": mile.get("achieved", 0),
            "milestones_missed": mile.get("missed", 0),
            "milestones_on_time": mile.get("on_time", 0),
            "milestones_critical_open": mile.get("critical_open", 0),
            "milestone_on_time_rate": _rate(mile.get("on_time", 0), mile.get("achieved", 0)),
            # --- вазифа ва сифат ---------------------------------------------
            "tasks_total": task.get("total", 0),
            "tasks_open": task.get("open", 0),
            "tasks_overdue": task.get("overdue", 0),
            "defects_total": defect.get("total", 0),
            "defects_open": defect.get("open", 0),
            "defects_overdue": defect.get("overdue", 0),
            "defects_critical_open": defect.get("critical_open", 0),
            "inspections_decided": inspection.get("decided", 0),
            "inspections_passed": inspection.get("passed", 0),
            "inspection_pass_rate": _rate(
                inspection.get("passed", 0), inspection.get("decided", 0)
            ),
            # --- таъминот ----------------------------------------------------
            "procurement_requests_pending": proc.get("requests_pending", 0),
            "procurement_orders_overdue": proc.get("orders_overdue", 0),
            # --- фонди объектҳо ----------------------------------------------
            "units_total": units.get("total", 0),
            "units_available": units.get("available", 0),
            "units_reserved": units.get("reserved", 0),
            "units_sold": units.get("sold", 0),
            "sell_through_rate": _percent(units.get("sold", 0), units.get("total", 0)),
            "inventory_value_total": _money(units.get("value_total")),
            "inventory_value_sold": _money(units.get("value_sold")),
            # --- қувваи корӣ --------------------------------------------------
            "workforce_roster": crew.get("roster", 0),
            "workforce_present_today": crew.get("present_today", 0),
            "workforce_worked_minutes": crew.get("worked_minutes", 0),
            "workforce_overtime_minutes": crew.get("overtime_minutes", 0),
            # --- муштариён ----------------------------------------------------
            "receivables_scheduled": _money(money_row.get("scheduled")),
            "receivables_paid": _money(money_row.get("paid")),
            "receivables_outstanding": _money(money_row.get("outstanding")),
            "receivables_overdue": _money(money_row.get("overdue")),
            "receivables_overdue_items": money_row.get("overdue_items", 0),
            "collection_rate": _percent(
                money_row.get("allocated", _ZERO), money_row.get("scheduled", _ZERO)
            ),
        }
        rows.append(_mask_row(row, query.permissions))
    return rows


def project_row_map(rows: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    return {row["project_id"]: row for row in rows}


# =============================================================================
# Ҷамъбасти сатҳи ширкат
# =============================================================================
#: Майдонҳое, ки ҷамъ мешаванд (маблағ ва шумора).
_SUM_MONEY_FIELDS: Final[tuple[str, ...]] = (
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
    "inventory_value_total",
    "inventory_value_sold",
    "receivables_scheduled",
    "receivables_paid",
    "receivables_outstanding",
    "receivables_overdue",
)
_SUM_COUNT_FIELDS: Final[tuple[str, ...]] = (
    "schedule_entries_total",
    "schedule_entries_overdue",
    "milestones_total",
    "milestones_achieved",
    "milestones_missed",
    "milestones_on_time",
    "milestones_critical_open",
    "tasks_total",
    "tasks_open",
    "tasks_overdue",
    "defects_total",
    "defects_open",
    "defects_overdue",
    "defects_critical_open",
    "inspections_decided",
    "inspections_passed",
    "procurement_requests_pending",
    "procurement_orders_overdue",
    "units_total",
    "units_available",
    "units_reserved",
    "units_sold",
    "workforce_roster",
    "workforce_present_today",
    "workforce_worked_minutes",
    "workforce_overtime_minutes",
    "receivables_overdue_items",
)


def company_totals(rows: list[dict[str, Any]]) -> dict[str, Any]:
    """Ҷамъи ширкат аз сатрҳои АЛЛАКАЙ ҳисобшуда — бе ягон пурсиши нав.

    Майдоне, ки дар сатрҳо нест (маскшуда), дар ҷамъ ҳам НЕСТ — вагарна
    ҷамъбаст маълумоти манъшударо аз паси дар нишон медод.
    """
    present = set(rows[0]) if rows else set()
    totals: dict[str, Any] = {}
    for field in _SUM_MONEY_FIELDS:
        if field in present:
            totals[field] = _money(sum((_dec(row[field]) for row in rows), _ZERO))
    for field in _SUM_COUNT_FIELDS:
        if field in present:
            totals[field] = sum(int(row[field]) for row in rows)

    if "current_budget" in totals:
        current = _dec(totals["current_budget"])
        totals["variance_percent"] = _percent(_dec(totals.get("vac")), current)
        totals["margin_percent"] = _percent(current - _dec(totals.get("actual")), current)
    if "milestones_achieved" in totals:
        totals["milestone_on_time_rate"] = _rate(
            totals["milestones_on_time"], totals["milestones_achieved"]
        )
    if "inspections_decided" in totals:
        totals["inspection_pass_rate"] = _rate(
            totals["inspections_passed"], totals["inspections_decided"]
        )
    if "units_total" in totals:
        totals["sell_through_rate"] = _percent(totals["units_sold"], totals["units_total"])
    if "receivables_scheduled" in totals:
        totals["collection_rate"] = _percent(
            _dec(totals["receivables_paid"]), _dec(totals["receivables_scheduled"])
        )
    totals["projects"] = len(rows)
    totals["projects_at_risk"] = sum(1 for row in rows if row.get("at_risk"))
    return totals


def company_kpis(query: ExecutiveQuery, *, use_cache: bool = False) -> dict[str, Any]:
    """Ҷамъбасти сатҳи ширкат — аз ҲАМОН сатрҳои лоиҳа.

    Ин функсия ҲЕҶ пурсиши иловагӣ намекунад: ҳар рақами он ҷамъи сатрҳои
    ``project_kpi_rows`` аст. Маҳз ҳамин кафолат медиҳад, ки рӯйхат ва
    рақами ҷамъӣ ҳеҷ гоҳ аз ҳам ҷудо намешаванд — тести №1 маҳз инро
    месанҷад (менеҷери дорои як лоиҳа).
    """
    rows = project_kpi_rows(query, use_cache=use_cache)
    return {
        "generated_at": query.now,
        "period": period_echo(query),
        "projects": len(rows),
        "totals": company_totals(rows),
    }


def period_echo(query: ExecutiveQuery) -> dict[str, Any]:
    """Давраи амалкунанда — ҳамеша дар ҷавоб, то мизоҷ тахмин накунад."""
    return {
        "code": query.period_code,
        "date_from": query.date_from,
        "date_to": query.date_to,
    }


# =============================================================================
# Манбаъҳои сатҳи ШИРКАТ (танҳо барои ``kpi_values``)
# =============================================================================
def _crm_summary(query: ExecutiveQuery) -> dict[str, Any]:
    """Ҷамъбасти CRM.

    ДИҚҚАТ: CRM scope-и ХУДРО дорад (``crm_analytics.view_*``) ва он ба
    scope-и Маркази назорат баробар нест. Ин ҷо ҳамеша scope-и ``company``
    дода мешавад ва буриш аз рӯи ЛОИҲА меравад — ҳамон бурише, ки корбар
    аллакай ба он ҳақ дорад (``project_ids``). Агар корбар ба ҳеҷ лоиҳа
    ҳақ надошта бошад, натиҷаи он холист.
    """
    from apps.crm import analytics_crm

    if query.project_ids is not None and len(query.project_ids) != 1:
        # ``crm.AnalyticsQuery`` танҳо ЯК лоиҳаро ифода мекунад. Барои
        # рӯйхати лоиҳаҳо рақами дурусти CRM вуҷуд надорад ва рақами
        # ТАХМИНӢ бадтар аз набудани рақам аст — ниг. ``_UNAVAILABLE``.
        return {}
    crm_query = analytics_crm.build_query(
        query.company,
        scope=analytics_crm.SCOPE_COMPANY,
        user_ids=None,
        date_from=query.dt_from,
        date_to=query.dt_to,
        now=query.now,
        project=(query.project_ids[0] if query.project_ids else None),
    )
    return analytics_crm.summary(crm_query)


def _warehouse_summary(query: ExecutiveQuery) -> dict[str, Any]:
    from apps.warehouse import services_analytics as warehouse

    wh_query = warehouse.build_query(
        query.company,
        now=query.now,
        date_from=query.date_from,
        date_to=query.date_to,
        project=query.project_id,
    )
    return {**warehouse.stock(wh_query), **warehouse.stock_value(wh_query)}


def _workforce_summary(query: ExecutiveQuery) -> dict[str, Any]:
    from apps.workforce import services_analytics as workforce

    wf_query = workforce.build_query(
        query.company,
        now=query.now,
        date_from=query.date_from,
        date_to=query.date_to,
        project=query.project_id,
    )
    attendance = workforce.attendance_summary(wf_query)
    return {**workforce.summary(wf_query), "attendance": attendance}


def _portal_summary(query: ExecutiveQuery) -> dict[str, Any]:
    """Муштарӣ ва супоридан — чор пурсиши гурӯҳии сатҳи ширкат."""
    from apps.portal.models_customer import ACTIVE_PORTAL_STATUSES, CustomerProfile
    from apps.portal.models_handover import (
        HandoverStatus,
        PropertyHandover,
    )
    from apps.portal.models_request import OPEN_REQUEST_STATUSES, CustomerRequest
    from apps.portal.models_warranty import OPEN_WARRANTY_STATUSES, WarrantyRequest

    scope_property = _scope_q(query, "property__project_id")
    active_users = (
        CustomerProfile.objects.for_company_id(query.company_id)
        .filter(portal_status__in=sorted(ACTIVE_PORTAL_STATUSES))
        .count()
    )
    requests_open = (
        CustomerRequest.objects.for_company_id(query.company_id)
        .filter(scope_property & Q(status__in=sorted(OPEN_REQUEST_STATUSES)))
        .count()
    )
    handovers = (
        PropertyHandover.objects.for_company_id(query.company_id)
        .filter(scope_property)
        .aggregate(
            ready=Count(
                "pk",
                filter=Q(
                    status__in=(
                        HandoverStatus.READY,
                        HandoverStatus.SCHEDULED,
                        HandoverStatus.READY_FOR_ACCEPTANCE,
                    )
                ),
            ),
            completed=Count("pk", filter=Q(status=HandoverStatus.COMPLETED)),
        )
    )
    warranty_open = (
        WarrantyRequest.objects.for_company_id(query.company_id)
        .filter(scope_property & Q(status__in=sorted(OPEN_WARRANTY_STATUSES)))
        .count()
    )
    return {
        "portal_active_users": active_users,
        "requests_open": requests_open,
        "handover_ready": handovers["ready"],
        "handover_completed": handovers["completed"],
        "warranty_requests_open": warranty_open,
    }


# =============================================================================
# Харитаи KPI
# =============================================================================
#: Нишонаи «ин KPI ҳанӯз манбаи ҳисоб надорад». Аз ``None``-и «сифр» ФАРҚ
#: мекунад: ҷавоб ``value=None`` ва ``source=None`` медиҳад ва frontend
#: метавонад «маълумот нест»-ро аз «сифр» ҷудо нишон диҳад.
_UNAVAILABLE: Final = object()

#: Аз кадом манбаъ ҳар KPI меояд — ҳуҷҷат ва қарордоди ҷавоб.
KPI_SOURCES: Final[dict[str, str]] = {
    KPIDomain.SALES: "crm.analytics_crm.summary",
    KPIDomain.INVENTORY: "properties.Unit (group by project)",
    KPIDomain.CONSTRUCTION: "construction.ProgressSnapshot + ConstructionTask",
    KPIDomain.SCHEDULE: "construction.ScheduleEntry + ConstructionMilestone",
    KPIDomain.FINANCE: "finance.services_analytics.project_rows",
    KPIDomain.CASH: "finance.services_analytics.project_rows + portal receivables",
    KPIDomain.PROCUREMENT: "procurement.PurchaseRequest + PurchaseOrder",
    KPIDomain.WAREHOUSE: "warehouse.services_analytics.stock/stock_value",
    KPIDomain.WORKFORCE: "workforce.services_analytics",
    KPIDomain.QUALITY: "construction.Inspection + ConstructionDefect",
    KPIDomain.CUSTOMERS: "portal.services_payment + portal.CustomerRequest",
    KPIDomain.HANDOVER: "portal.PropertyHandover + WarrantyRequest",
    KPIDomain.RISK: "executive (мавҷи W2)",
}


def _kpi_map(query: ExecutiveQuery, rows: list[dict[str, Any]]) -> dict[str, Any]:
    """Код -> қимат (``Decimal``/``int``) ё ``_UNAVAILABLE``.

    Ҳамаи қиматҳо аз ҷамъи сатрҳо ё аз сервисҳои сатҳи ширкат меоянд.
    Ҳеҷ формулаи нав ин ҷо нест — ҳисоби ҳақиқӣ дар доменҳо мондааст.
    """
    totals = company_totals(rows)
    values: dict[str, Any] = dict.fromkeys(KPI_REGISTRY, _UNAVAILABLE)

    def _put(code: str, value: Any) -> None:
        values[code] = value

    # --- фурӯш (CRM) ----------------------------------------------------------
    if query.allows_domain(KPIDomain.SALES):
        crm = _crm_summary(query)
        if crm:
            _put("sales.leads_new", crm["new_leads"])
            _put("sales.lead_conversion_rate", _dec(crm["conversion_rate"]) * _HUNDRED)
            _put("sales.deals_won", crm["won_this_period"])
            _put("sales.win_rate", _dec(crm["conversion_rate"]) * _HUNDRED)
            _put("sales.revenue_booked", _dec(crm["pipeline_value"]))

    # --- фонди объектҳо -------------------------------------------------------
    if query.allows_domain(KPIDomain.INVENTORY) and "units_total" in totals:
        _put("inventory.units_available", totals["units_available"])
        _put("inventory.units_reserved", totals["units_reserved"])
        _put("inventory.units_sold", totals["units_sold"])
        _put("inventory.sell_through_rate", _dec(totals["sell_through_rate"]))

    # --- сохтмон --------------------------------------------------------------
    if query.allows_domain(KPIDomain.CONSTRUCTION):
        if rows and "progress_actual" in rows[0]:
            actuals = [_dec(row["progress_actual"]) for row in rows]
            _put(
                "construction.progress_percent",
                sum(actuals, _ZERO) / Decimal(len(actuals)) if actuals else _ZERO,
            )
        if "tasks_open" in totals:
            _put("construction.tasks_open", totals["tasks_open"])
            _put("construction.tasks_overdue", totals["tasks_overdue"])
        if "milestones_achieved" in totals:
            _put("construction.milestones_completed", totals["milestones_achieved"])

    # --- ҷадвал ---------------------------------------------------------------
    if query.allows_domain(KPIDomain.SCHEDULE) and "milestones_total" in totals:
        _put("schedule.milestone_on_time_rate", _dec(totals["milestone_on_time_rate"]) * _HUNDRED)
        delays = [int(row["schedule_delay_days"]) for row in rows if "schedule_delay_days" in row]
        if delays:
            _put("schedule.delay_days_avg", Decimal(sum(delays)) / Decimal(len(delays)))
            # «Лағжиши роҳи критикӣ» — БАДТАРИН қафомонӣ дар портфел. Миёна
            # ин ҷо ҷавоби нодуруст медод: як лоиҳаи 90-рӯза қафомонда дар
            # миёнаи даҳ лоиҳа нопадид мешавад.
            _put("schedule.critical_path_slip_days", Decimal(max(delays)))
        _put(
            "schedule.projects_delayed",
            sum(1 for row in rows if int(row.get("schedule_delay_days", 0)) > 0),
        )

    # --- молия ----------------------------------------------------------------
    if query.allows_domain(KPIDomain.FINANCE) and "current_budget" in totals:
        _put("finance.budget_total", _dec(totals["current_budget"]))
        _put(
            "finance.budget_utilization",
            _dec(_percent(_dec(totals["actual"]), _dec(totals["current_budget"]))),
        )
        # ``cost_variance`` = VAC. Аломат ҳамон аломати молия аст: манфӣ =
        # аз буҷет баромадан. Реестр онро ``lower_is_better`` эълон мекунад.
        _put("finance.cost_variance", _dec(totals["vac"]))
        _put("finance.margin_percent", _dec(totals["margin_percent"]))

    # --- гардиши пул ----------------------------------------------------------
    if query.allows_domain(KPIDomain.CASH):
        if "paid" in totals:
            _put("cash.outflow", _dec(totals["paid"]))
        if "receivables_paid" in totals:
            _put("cash.inflow", _dec(totals["receivables_paid"]))
            _put("cash.receivables_overdue", _dec(totals["receivables_overdue"]))
            _put("cash.collection_rate", _dec(totals["collection_rate"]))

    # --- таъминот -------------------------------------------------------------
    if query.allows_domain(KPIDomain.PROCUREMENT) and "procurement_requests_pending" in totals:
        _put("procurement.requests_pending", totals["procurement_requests_pending"])

    # --- анбор ----------------------------------------------------------------
    if query.allows_domain(KPIDomain.WAREHOUSE):
        stock = _warehouse_summary(query)
        _put("warehouse.stock_value", _dec(stock["total_value"]))
        _put("warehouse.stock_out_events", stock["out_of_stock_materials"])
        _put("warehouse.slow_moving_value", _dec(stock["slow_moving_value"]))

    # --- қувваи корӣ ----------------------------------------------------------
    if query.allows_domain(KPIDomain.WORKFORCE):
        crew = _workforce_summary(query)
        _put("workforce.headcount", crew["active_workers"])
        attendance = crew["attendance"]
        _put(
            "workforce.attendance_rate",
            _dec(_percent(attendance["present"], attendance["scheduled"])),
        )
        if "workforce_overtime_minutes" in totals:
            _put(
                "workforce.overtime_hours",
                (Decimal(totals["workforce_overtime_minutes"]) / Decimal(60)).quantize(_UNIT_Q),
            )

    # --- сифат ----------------------------------------------------------------
    if query.allows_domain(KPIDomain.QUALITY) and "defects_open" in totals:
        _put("quality.inspection_pass_rate", _dec(totals["inspection_pass_rate"]) * _HUNDRED)
        _put("quality.defects_open", totals["defects_open"])

    # --- муштариён ------------------------------------------------------------
    if query.allows_domain(KPIDomain.CUSTOMERS):
        portal = _portal_summary(query)
        _put("customers.portal_active_users", portal["portal_active_users"])
        _put("customers.requests_open", portal["requests_open"])
        if "receivables_overdue_items" in totals:
            _put("customers.installments_overdue", totals["receivables_overdue_items"])
        if query.allows_domain(KPIDomain.HANDOVER):
            _put("handover.units_ready", portal["handover_ready"])
            _put("handover.units_completed", portal["handover_completed"])
            _put("handover.warranty_requests_open", portal["warranty_requests_open"])

    # --- хатар ----------------------------------------------------------------
    # Феҳристи хатар ва огоҳӣ ба мавҷи W2 тааллуқ дорад; ягона рақами
    # ҳозир дастрас ин «лоиҳаҳои дар хатар» аз ҳисоби молиявист.
    if "projects_at_risk" in totals and query.allows_domain(KPIDomain.FINANCE):
        _put("risk.projects_at_risk", totals["projects_at_risk"])

    return values


def kpi_values(
    query: ExecutiveQuery,
    *,
    domains: tuple[str, ...] | None = None,
    use_cache: bool = False,
) -> list[dict[str, Any]]:
    """Рӯйхати KPI бо қимат, давраи гузашта, ҳадаф ва ҳолат.

    Шакли ҳар банд (§12, §14, §45)::

        {code, domain, unit, direction, value, previous, delta,
         delta_percent, target, status, source}

    KPI-и домени МАНЪШУДА умуман БАРНАМЕГАРДАД (§107) — на бо ``value=null``.

    ``delta``/``delta_percent`` дар СЕРВЕР ҳисоб мешаванд: агар мизоҷ онҳоро
    мешумурд, мобил ва веб рӯзе ду фоизи гуногун нишон медоданд.
    """
    allowed_domains = set(domains) if domains else None
    definitions = [
        definition
        for definition in KPI_REGISTRY.values()
        if query.allows_domain(definition.domain)
        and (allowed_domains is None or definition.domain in allowed_domains)
    ]
    if not definitions:
        return []

    current = _kpi_map(query, project_kpi_rows(query, use_cache=use_cache))
    prior_query = previous_query(query)
    previous = _kpi_map(prior_query, project_kpi_rows(prior_query, use_cache=use_cache))
    targets = resolve_targets(query, tuple(d.code for d in definitions))

    items: list[dict[str, Any]] = []
    for definition in definitions:
        value = current.get(definition.code, _UNAVAILABLE)
        prior = previous.get(definition.code, _UNAVAILABLE)
        value_dec = None if value is _UNAVAILABLE else _dec(value)
        prior_dec = None if prior is _UNAVAILABLE else _dec(prior)
        delta = None if value_dec is None or prior_dec is None else value_dec - prior_dec
        target = targets.get(definition.code)
        items.append(
            {
                "code": definition.code,
                "name_key": definition.name_key,
                "domain": definition.domain,
                "unit": definition.unit,
                "direction": definition.direction,
                "value": None if value_dec is None else _amount(value_dec),
                "previous": None if prior_dec is None else _amount(prior_dec),
                "delta": None if delta is None else _amount(delta),
                "delta_percent": (
                    None
                    if delta is None or prior_dec is None or prior_dec == _ZERO
                    else _amount(delta / prior_dec * _HUNDRED)
                ),
                "target": _target_echo(target),
                "status": services_kpi.target_status(
                    kpi_code=definition.code, value=value_dec, target=target
                ),
                "source": KPI_SOURCES.get(definition.domain),
            }
        )
    return items


def resolve_targets(query: ExecutiveQuery, codes: tuple[str, ...]) -> dict[str, Any]:
    """Ҳадафи АМАЛКУНАНДАи ҳамаи KPI-ҳо дар ЯК пурсиш.

    ``services_kpi.resolve_target`` як KPI мегирад ва дар рӯйхати 52 KPI
    52 пурсиш медод — ҳамон N+1-и §116, вале дар шакли «як пурсиш ба ҳар
    сатри ҷавоб». Ин ҷо ҳамон ЗИНАНИЗОМ такрор мешавад (ҳадафи ЛОИҲА аз
    ҳадафи ШИРКАТ болотар аст, дар байни ҳамсатҳҳо навтарин
    ``effective_from``), вале дар Python — рӯи натиҷаи ЯК пурсиш.

    Мантиқи ҳолат (``target_status``) дар ``services_kpi`` мемонад; ин ҷо
    танҳо ИНТИХОБИ сатр аст.
    """
    from django.db.models import Q as _Q

    from .models_foundation import ExecutiveKPITarget

    if not codes:
        return {}
    rows = (
        ExecutiveKPITarget.objects.for_company_id(query.company_id)
        .filter(kpi_code__in=list(codes), effective_from__lte=query.date_to)
        .filter(_Q(effective_to__isnull=True) | _Q(effective_to__gte=query.date_to))
        .order_by("kpi_code", "-effective_from", "-created_at")
    )
    company_level: dict[str, Any] = {}
    project_level: dict[str, Any] = {}
    for row in rows:
        # ``order_by`` навтаринро АВВАЛ мегузорад — аввалин сатри ҳар код
        # ғолиб аст ва ``setdefault`` маҳз ҳаминро ифода мекунад.
        if row.project_id is None:
            company_level.setdefault(row.kpi_code, row)
        elif query.project_id is not None and row.project_id == query.project_id:
            project_level.setdefault(row.kpi_code, row)
    return {**company_level, **project_level}


def _target_echo(target) -> dict[str, Any] | None:
    if target is None:
        return None
    return {
        "id": str(target.pk),
        "target_value": target.target_value,
        "warning_threshold": target.warning_threshold,
        "critical_threshold": target.critical_threshold,
        "project": str(target.project_id) if target.project_id else None,
    }
