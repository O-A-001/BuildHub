"""Бахшҳои аналитикии мизи корӣ (Phase 10.7 + 10.8 — §32, §33, §70, §71, §73, §95).

*** ЧАРО ҲАР БАХШ ENDPOINT-И ҶУДО ДОРАД (§95) ***

Ҳамон далели ``services_dashboard``: як ҷавоби якҷоя маънои онро дошт, ки
саҳифа то тайёр шудани сангинтарин бахш чизе намоиш дода наметавонад ва
корбари бе ``view_financial`` ҳамоно интизори ҳисоби молиявӣ мешавад. Ин ҷо
ҳашт дарвозаи мустақил аст ва ҳар кадом иҷозати ХУДРО дорад.

*** ПРИНСИПИ ОҲАНИН: ҲЕҶ ФОРМУЛАИ НАВ ***

Қариб ҳамаи рақамҳо аз ``services_engine.project_kpi_rows`` меоянд — ҳамон
сатрҳое, ки мизи корӣ ва муҳаррики огоҳӣ истифода мебаранд. Ин на «сарфаи
код» аст, балки кафолати он, ки корт, ҷадвал ва бахш ҳеҷ гоҳ се рақами
гуногун нишон намедиҳанд.

Он чи дар сатрҳо НЕСТ (ҷараёни пул аз рӯи моҳ, пиршавии фонд, вақти ҳалли
нуқс) бо пурсиши ``GROUP BY``-и ЯКТА сохта мешавад — ҳамон филтр ва ҳамон
константаҳои домен, бо тести муқоисавӣ дар ``tests/test_executive_sections.py``.

*** §70 — ҶАМЪОВАРИИ МУШТАРӢ ВА ХАРОҶОТИ ЛОИҲА ҲЕҶ ГОҲ ОМЕХТА НАМЕШАВАНД ***

Ин ду ҷараёни ТАМОМАН гуногунанд:

* ``customer_collections`` — пуле, ки аз ХАРИДОР меояд (қистҳо, пардохтҳо);
* ``project_costs`` — пуле, ки ба ТАЪМИНКУНАНДА меравад (буҷет, ӯҳдадорӣ,
  хароҷот, ҳисобномаҳо).

Онҳо дар ҷавоб ду калиди ҶУДО мебошанд ва ҳеҷ ҷо ба ҳам ҷамъ ё тарҳ карда
намешаванд. Як бор «ҷамъбасти умумии пул» сохтан кофӣ буд, то роҳбар қарзи
харидорро ҳамчун захираи пардохти таъминкунанда бихонад.

*** §71 — «МАРЖАИ ПЕШБИНИШУДАИ ЛОИҲА» МЕТРИКАИ ДОХИЛӢ АСТ ***

``projected_margin = contracted_sales − forecast_cost``. Ин фоидаи
БАҲИСОБГИРӢ НЕСТ: он на андоз мебинад, на хароҷоти умумиширкатӣ, на
эътирофи даромад аз рӯи мӯҳлат. Ҷавоб ин ҳақиқатро ОШКОРО эълон мекунад
(``is_accounting_profit: false`` + ``disclaimer_key``), то он рақам рӯзе ба
ҳисоботи молиявӣ нарасад.

*** ЧАРО БАЪЗЕ БЛОКҲО ``available: false`` МЕДИҲАНД ***

Se сервиси домен (CRM ва анбор) ЯК лоиҳаро ифода мекунанд ва рӯйхати
лоиҳаҳоро қабул намекунанд. Барои корбари дорои ду ё зиёда лоиҳаи маҳдуд
рақами дурусти онҳо вуҷуд надорад — ва рақами ТАХМИНӢ бадтар аз набудани
рақам аст (ҳамон қарори ``_UNAVAILABLE``-и муҳаррик). Дар чунин ҳолат блок
``available: false`` бо ``reason_key`` меояд, на рақами ширкат: рақами
ширкат ба корбари маҳдуд додан маҳз ҳамон дарзи scope буд.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal
from typing import Any, Final

from django.core.cache import cache
from django.db.models import Avg, Count, DurationField, ExpressionWrapper, F, Q, Sum
from django.db.models.functions import Coalesce, TruncDate, TruncMonth

from apps.common import exceptions as err

from . import services_engine as engine

__all__ = [
    "DEFAULT_INVENTORY_AGING_DAYS",
    "INVENTORY_AGING_BUCKETS",
    "LATE_SUPPLIER_LIMIT",
    "MAX_INVENTORY_AGING_DAYS",
    "SECTION_CODES",
    "SECTION_PERMISSIONS",
    "section",
]

_ZERO: Final = Decimal("0")
_MONEY_Q: Final = Decimal("0.01")
_UNIT_Q: Final = Decimal("0.01")
_RATE_Q: Final = Decimal("0.0001")
_HUNDRED: Final = Decimal("100")

#: Бахш → иҷозате, ки онро мекушояд (§95, §107). Ҳамон харитаи
#: ``engine.DOMAIN_PERMISSIONS``, вале дар сатҳи БАХШ: як бахш метавонад
#: чанд домени KPI-ро дар бар гирад (``quality`` = санҷиш + нуқс).
SECTION_PERMISSIONS: Final[dict[str, str]] = {
    "sales": "executive.view_sales",
    "finance": "executive.view_financial",
    "construction": "executive.view_operations",
    "procurement": "executive.view_operations",
    "warehouse": "executive.view_operations",
    "workforce": "executive.view_workforce",
    "quality": "executive.view_operations",
    "customers": "executive.view_customers",
}

SECTION_CODES: Final[tuple[str, ...]] = tuple(SECTION_PERMISSIONS)

#: §33 — марзи «фонди пиршуда» бо рӯз. Мизоҷ метавонад онро иваз кунад
#: (``?aging_days=``), вале на бемаҳдуд: тирезаи даҳсола ба ҷои таҳлил як
#: сканкунии пурраи ҷадвал медод.
DEFAULT_INVENTORY_AGING_DAYS: Final = 90
MAX_INVENTORY_AGING_DAYS: Final = 1095

#: Сатилҳои пиршавӣ бо рӯз — марзҳои БОЛОӢ. Сатили охирин «аз ҳама зиёд».
INVENTORY_AGING_BUCKETS: Final[tuple[int, ...]] = (30, 60, 90, 180)

#: Ҳадди рӯйхати таъминкунандагони дермон — ин корт аст, на реестр.
LATE_SUPPLIER_LIMIT: Final = 5

#: Сабаби набудани блок — калиди тарҷума, на матни тайёр (ҳамон қарордоди
#: ``kpi_registry.name_key``).
REASON_SCOPE_NOT_EXPRESSIBLE: Final = "executive.section.scope_not_expressible"


# =============================================================================
# Форматкунӣ — ҳеҷ ҷо ``float`` (қарордоди Phase 5–10)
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
    den = _dec(denominator)
    if den == _ZERO:
        return str(_ZERO.quantize(_RATE_Q))
    return str((_dec(numerator) / den).quantize(_RATE_Q))


def _percent(numerator: Any, denominator: Any) -> str:
    den = _dec(denominator)
    if den == _ZERO:
        return str(_ZERO.quantize(_UNIT_Q))
    return str((_dec(numerator) / den * _HUNDRED).quantize(_UNIT_Q))


def _hours(delta: dt.timedelta | None) -> str | None:
    """Давомнокӣ ба СОАТ — ҳамон қолиби ``construction._hours``.

    ``None`` мемонад ``None``: «ҳанӯз ягон нуқс ҳал нашудааст» ва «ба ҳисоби
    миёна сифр соат» ду ҷавоби гуногунанд.
    """
    if delta is None:
        return None
    seconds = Decimal(str(delta.total_seconds()))
    return str((seconds / Decimal(3600)).quantize(_UNIT_Q))


def _date_diff(later: Any, earlier: Any) -> ExpressionWrapper:
    """Ҳамон ифодаи ``construction.services_analytics._date_diff``."""
    return ExpressionWrapper(later - earlier, output_field=DurationField())


def _months_in(query: engine.ExecutiveQuery) -> Decimal:
    """Дарозии давра бо МОҲ (30.44 рӯз) — на камтар аз як моҳ.

    Марзи поёнӣ ҳатмист: барои давраи ``today`` тақсим ба 0.03 моҳ суръати
    бемаънои «1000 воҳид дар як моҳ» медод.
    """
    days = Decimal((query.date_to - query.date_from).days + 1)
    return max(days / Decimal("30.44"), Decimal("1"))


# =============================================================================
# Ёридиҳандаҳои scope
# =============================================================================
def _scope(query: engine.ExecutiveQuery, field: str = "project_id") -> Q:
    from apps.permissions.services import authz

    return authz.project_scope_q(query.project_ids, field)


def _date_window(field: str, query: engine.ExecutiveQuery) -> Q:
    return Q(**{f"{field}__gte": query.date_from, f"{field}__lte": query.date_to})


def _single_project(query: engine.ExecutiveQuery) -> Any | None:
    """Лоиҳаи ЯГОНАи амалкунанда, агар чунин лоиҳа вуҷуд дошта бошад.

    Барои сервисҳои домен, ки ``project`` -и ЯКТА мегиранд. Се ҳолат:

    * лоиҳаи ошкори дархост (``?project=``) → ҳамон;
    * scope-и маҳдуд бо ЯК лоиҳа → ҳамон лоиҳа (маҳз ин ҳолати менеҷери як
      лоиҳа аст ва бе он ба сервиси домен ``None`` мерафт, яъне ТАМОМИ
      ширкат — дарзи ошкори scope);
    * дар боқӣ ``None``.
    """
    if query.project_id is not None:
        return query.project_id
    if query.project_ids is not None and len(query.project_ids) == 1:
        return query.project_ids[0]
    return None


def _scope_expressible(query: engine.ExecutiveQuery) -> bool:
    """Оё scope-и ин дархостро ба сервиси ``project``-и ЯКТА супоридан мумкин."""
    return query.project_ids is None or _single_project(query) is not None


def _unavailable() -> dict[str, Any]:
    return {"available": False, "reason_key": REASON_SCOPE_NOT_EXPRESSIBLE}


# =============================================================================
# Дарвозаи бахш
# =============================================================================
def _cache_part(code: str) -> str:
    return f"section:{code}"


def section(
    query: engine.ExecutiveQuery,
    code: str,
    *,
    use_cache: bool = True,
    aging_days: int | None = None,
) -> dict[str, Any]:
    """Як бахшро месозад ва ҳамаи дарвозаҳоро ҳамин ҷо мебандад.

    Иҷозат ПЕШ аз ҳар пурсиш санҷида мешавад: бахши манъшуда умуман ҳисоб
    намешавад ва ``EXECUTIVE_ACCESS_DENIED`` (403) мегирад — на ҷавоби холӣ.
    Ҷавоби холӣ «маълумот нест» хонда мешавад ва ин дурӯғ аст.

    Калиди кэш ҳамон қоидаи ``executive_cache_key`` аст (``company_id``
    алоҳида + sha256 бо набори ИҶОЗАТ), бо ``part``-и ҷудо барои ҳар бахш.
    """
    if code not in SECTION_PERMISSIONS:
        raise err.ValidationError(details={"section": code, "allowed": list(SECTION_CODES)})
    required = SECTION_PERMISSIONS[code]
    if not query.allows(required):
        raise err.ExecutiveAccessDenied(details={"section": code, "permission": required})

    days = _resolve_aging_days(aging_days)
    part = _cache_part(code) if code != "sales" else f"{_cache_part(code)}:{days}"
    key = engine.executive_cache_key(query, part)
    if use_cache:
        # Сатри кэш бо ``cached: True`` нигоҳ дошта мешавад, бинобар ин
        # ``cached`` ҲАҚИҚАТРО мегӯяд ва ҳеҷ санҷиши дуюм лозим нест.
        hit = cache.get(key)
        if hit is not None:
            return hit

    payload = {
        **_envelope(query, code, cached=False),
        **_BUILDERS[code](query, days),
    }
    if use_cache:
        cache.set(key, {**payload, "cached": True}, engine.CACHE_TTL)
    return payload


def _resolve_aging_days(raw: int | None) -> int:
    if raw is None:
        return DEFAULT_INVENTORY_AGING_DAYS
    value = int(raw)
    if value < 1 or value > MAX_INVENTORY_AGING_DAYS:
        raise err.ValidationError(
            "Тирезаи пиршавӣ аз ҳадди иҷозатдодашуда берун аст.",
            details={"field": "aging_days", "min": 1, "max": MAX_INVENTORY_AGING_DAYS},
        )
    return value


def _envelope(query: engine.ExecutiveQuery, code: str, *, cached: bool) -> dict[str, Any]:
    """Ҳар ҷавоб ЯК шакли сарлавҳа дорад — §95."""
    return {
        "section": code,
        "generated_at": query.now,
        "period": engine.period_echo(query),
        "cached": cached,
        "filters": {
            "project": str(query.project_id) if query.project_id else None,
            "portfolio": str(query.portfolio_id) if query.portfolio_id else None,
            "period": query.period_code,
        },
    }


def _rows_and_totals(query: engine.ExecutiveQuery) -> tuple[list[dict], dict[str, Any]]:
    rows = engine.project_kpi_rows(query, use_cache=True)
    return rows, engine.company_totals(rows)


def _project_slice(rows: list[dict], fields: tuple[str, ...]) -> list[dict[str, Any]]:
    """Сатри лоиҳа бо ТАНҲО майдонҳои ин бахш.

    Майдоне, ки дар сатр нест (маскшуда), дар буриш ҳам нест — вагарна бахш
    маълумоти манъшударо аз паси дар нишон медод.
    """
    return [
        {
            "project_id": row["project_id"],
            "project_code": row["project_code"],
            "project_name": row["project_name"],
            **{field: row[field] for field in fields if field in row},
        }
        for row in rows
    ]


# =============================================================================
# 10.7 — ФУРӮШ (§32, §33)
# =============================================================================
_SALES_ROW_FIELDS: Final[tuple[str, ...]] = (
    "units_total",
    "units_available",
    "units_reserved",
    "units_sold",
    "sell_through_rate",
    "inventory_value_total",
    "inventory_value_sold",
)


def _sales(query: engine.ExecutiveQuery, aging_days: int) -> dict[str, Any]:
    rows, totals = _rows_and_totals(query)
    contracts = _contract_rows(query)
    value_total = _dec(totals.get("inventory_value_total"))
    value_sold = _dec(totals.get("inventory_value_sold"))
    return {
        "units": {
            "total": totals.get("units_total", 0),
            "available": totals.get("units_available", 0),
            "reserved": totals.get("units_reserved", 0),
            "sold": totals.get("units_sold", 0),
            "sell_through_rate": totals.get("sell_through_rate", _percent(0, 0)),
        },
        "inventory_value": {
            "total": _money(value_total),
            "sold": _money(value_sold),
            # «Фурӯхтанашуда» аз «дастрас» ФАРҚ мекунад: банду блокшуда низ
            # фурӯхта нашудаанд, вале барои фурӯш дастрас нестанд.
            "unsold": _money(value_total - value_sold),
        },
        "velocity": _sales_velocity(query, totals, contracts),
        "aging": _inventory_aging(query, aging_days),
        "sales_by_month": contracts["by_month"],
        "crm": _crm_block(query),
        "by_project": _project_slice(rows, _SALES_ROW_FIELDS),
    }


def _contracted_statuses() -> tuple[str, ...]:
    """Ҳолатҳои шартномаи ВОҚЕАН бастшуда — АЙНАН рӯйхати домени портал.

    Нусхаи маҳаллӣ навиштан маънои онро дошт, ки рӯзе ҳолати нав дар домен
    пайдо мешавад ва рақами роҳбар хомӯшона аз рақами портал ҷудо мешавад.
    """
    from apps.portal.models_contract import LOCKED_CONTRACT_STATUSES

    return tuple(sorted(LOCKED_CONTRACT_STATUSES))


def _contract_rows(query: engine.ExecutiveQuery) -> dict[str, Any]:
    """Шартномаҳои муштарӣ: ҷамъи умумӣ ва тақсим аз рӯи МОҲ — 2 пурсиш.

    Роҳи лоиҳа ``property__project_id`` аст (``CustomerProperty.project``
    майдони денормализатсияшуда ва ҲАТМИСТ), бинобар ин ``distinct`` лозим
    нест: як шартнома ЯК объект дорад.
    """
    from apps.portal.models_contract import CustomerContract

    base = CustomerContract.objects.for_company_id(query.company_id).filter(
        _scope(query, "property__project_id") & Q(status__in=_contracted_statuses())
    )
    # Ҷамъи УМУМӢ — бе тиреза: он ба ``forecast_cost``-и то ба охир расидан
    # муқобил гузошта мешавад (§71) ва тиреза онро бемаъно мекард.
    overall = base.aggregate(
        contracts=Count("pk"),
        value=Sum("contract_value"),
    )
    monthly = (
        base.filter(Q(signed_date__isnull=False) & _date_window("signed_date", query))
        .annotate(month=TruncMonth("signed_date"))
        .values("month")
        .annotate(contracts=Count("pk"), value=Sum("contract_value"))
        .order_by("month")
    )
    return {
        "contracts_total": overall["contracts"] or 0,
        "value_total": _dec(overall["value"]),
        "by_month": [
            {
                "month": row["month"],
                "contracts": row["contracts"],
                "value": _money(row["value"]),
            }
            for row in monthly
        ],
    }


def _sales_velocity(
    query: engine.ExecutiveQuery, totals: dict[str, Any], contracts: dict[str, Any]
) -> dict[str, Any]:
    """§32 — суръати фурӯш ва пешбинии «фонд кай тамом мешавад».

    Манбаъ ШАРТНОМАи имзошуда аст, на ҳолати ``Unit``: ҳолати воҳид санаи
    иваз шудан НАДОРАД ва аз он «чанд воҳид дар моҳи май фурӯхта шуд»-ро
    гирифтан имконнопазир аст. Шартнома санаи имзо дорад ва маҳз он лаҳзаи
    тиҷоратии фурӯш аст.

    ``months_to_sell_out`` ``None`` мешавад, вақте суръат сифр аст: «беохир»
    рақам нест ва ``0`` навиштани он «фардо тамом мешавад» хонда мешуд.
    """
    signed = sum(int(row["contracts"]) for row in contracts["by_month"])
    months = _months_in(query)
    per_month = _dec(signed) / months
    available = _dec(totals.get("units_available", 0))
    return {
        "period_months": _amount(months),
        "contracts_signed": signed,
        "units_per_month": _amount(per_month),
        "units_available": int(available),
        "months_to_sell_out": (None if per_month == _ZERO else _amount(available / per_month)),
    }


def _inventory_aging(query: engine.ExecutiveQuery, aging_days: int) -> dict[str, Any]:
    """§33 — чанд вақт аст, ки воҳиди ФУРӮХТАНАШУДА дар фонд истодааст.

    Санаи оғоз ``availability_date`` аст ва агар он холӣ бошад — санаи
    сохтани сатр. ``COALESCE`` дар ҲАМОН пурсиш ҳисоб мешавад: хондани
    ҳамаи воҳидҳо ба Python барои ширкати ҳазорквартирагӣ ҳазор объекти
    нолозим месохт.

    Танҳо воҳидҳои ``available``: воҳиди фурӯхташуда «пир» намешавад.
    """
    from apps.properties.models import Unit

    since = Coalesce("availability_date", TruncDate("created_at"))
    base = (
        Unit.objects.for_company_id(query.company_id)
        .filter(_scope(query) & Q(status=Unit.Status.AVAILABLE))
        .annotate(available_since=since)
    )
    aggregates: dict[str, Any] = {}
    previous = 0
    for edge in INVENTORY_AGING_BUCKETS:
        lower = query.today - dt.timedelta(days=edge)
        upper = query.today - dt.timedelta(days=previous)
        aggregates[f"b_{edge}"] = Count(
            "pk",
            filter=Q(available_since__gt=lower) & Q(available_since__lte=upper),
        )
        aggregates[f"v_{edge}"] = Sum(
            "current_price",
            filter=Q(available_since__gt=lower) & Q(available_since__lte=upper),
        )
        previous = edge
    oldest = query.today - dt.timedelta(days=INVENTORY_AGING_BUCKETS[-1])
    aggregates["b_over"] = Count("pk", filter=Q(available_since__lte=oldest))
    aggregates["v_over"] = Sum("current_price", filter=Q(available_since__lte=oldest))
    threshold = query.today - dt.timedelta(days=aging_days)
    aggregates["aged"] = Count("pk", filter=Q(available_since__lte=threshold))
    aggregates["aged_value"] = Sum("current_price", filter=Q(available_since__lte=threshold))
    aggregates["total"] = Count("pk")
    data = base.aggregate(**aggregates)

    buckets: list[dict[str, Any]] = []
    previous = 0
    for edge in INVENTORY_AGING_BUCKETS:
        buckets.append(
            {
                "code": f"{previous}_{edge}",
                "from_days": previous,
                "to_days": edge,
                "units": data[f"b_{edge}"] or 0,
                "value": _money(data[f"v_{edge}"]),
            }
        )
        previous = edge
    buckets.append(
        {
            "code": f"{INVENTORY_AGING_BUCKETS[-1]}_plus",
            "from_days": INVENTORY_AGING_BUCKETS[-1],
            "to_days": None,
            "units": data["b_over"] or 0,
            "value": _money(data["v_over"]),
        }
    )
    return {
        "threshold_days": aging_days,
        "available_units": data["total"] or 0,
        "aged_units": data["aged"] or 0,
        "aged_value": _money(data["aged_value"]),
        "aged_share": _rate(data["aged"] or 0, data["total"] or 0),
        "buckets": buckets,
    }


def _crm_block(query: engine.ExecutiveQuery) -> dict[str, Any]:
    """Воронка ва манбаи lead — БЕВОСИТА аз ``crm.analytics_crm``.

    ``AnalyticsQuery``-и CRM ЯК лоиҳаро ифода мекунад; ниг. docstring-и
    модул дар бораи ``available: false``.
    """
    if not _scope_expressible(query):
        return _unavailable()
    from apps.crm import analytics_crm

    crm_query = analytics_crm.build_query(
        query.company,
        scope=analytics_crm.SCOPE_COMPANY,
        user_ids=None,
        date_from=query.dt_from,
        date_to=query.dt_to,
        now=query.now,
        project=_single_project(query),
    )
    funnel = analytics_crm.funnel(crm_query)
    sources = analytics_crm.sources(crm_query)
    summary = analytics_crm.summary(crm_query)
    return {
        "available": True,
        "new_leads": summary["new_leads"],
        "won_this_period": summary["won_this_period"],
        "conversion_rate": summary["conversion_rate"],
        "pipeline_value": summary["pipeline_value"],
        "funnel": funnel["steps"],
        "lead_sources": sources["sources"],
    }


# =============================================================================
# 10.7 — МОЛИЯ (§70, §71, §73)
# =============================================================================
_FINANCE_ROW_FIELDS: Final[tuple[str, ...]] = (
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
)


def _finance(query: engine.ExecutiveQuery, _aging_days: int) -> dict[str, Any]:
    rows, totals = _rows_and_totals(query)
    contracts = _contract_rows(query)
    return {
        # --- §70: ДУ калиди ҶУДО, ҳеҷ гоҳ як «ҷамъбасти пул» --------------
        "project_costs": {
            "budget": totals.get("budget", _money(0)),
            "current_budget": totals.get("current_budget", _money(0)),
            "committed": totals.get("committed", _money(0)),
            "actual": totals.get("actual", _money(0)),
            "paid": totals.get("paid", _money(0)),
            "invoiced": totals.get("invoiced", _money(0)),
            "outstanding": totals.get("outstanding", _money(0)),
            "etc": totals.get("etc", _money(0)),
            "eac": totals.get("eac", _money(0)),
            "vac": totals.get("vac", _money(0)),
            "variance_percent": totals.get("variance_percent", _percent(0, 0)),
            "projects_at_risk": totals.get("projects_at_risk", 0),
        },
        "customer_collections": _customer_collections(query, totals),
        "projected_margin": _projected_margin(totals, contracts),
        "cash_flow": _cash_flow(query),
        "by_project": _project_slice(rows, _FINANCE_ROW_FIELDS),
    }


def _customer_collections(query: engine.ExecutiveQuery, totals: dict[str, Any]) -> dict[str, Any]:
    """Пули ХАРИДОР — §70. Ҳеҷ гоҳ бо хароҷоти лоиҳа омехта намешавад.

    Рақамҳо аз ҳамон ``portal.services_payment.company_receivables_summary``
    меоянд, ки портал истифода мебарад — вагарна муштарӣ дар кабинети худ як
    рақам ва роҳбар рақами дигар медид.

    Бе ``executive.view_customers`` майдонҳои қарз дар сатрҳо НЕСТАНД ва аз
    ин рӯ ин блок низ холӣ мемонад — ин ҳамон қоидаи маскаи §107 аст, на
    хатогӣ.
    """
    if "receivables_scheduled" not in totals:
        return {"available": False, "reason_key": "executive.section.permission_required"}
    return {
        "available": True,
        "scheduled": totals["receivables_scheduled"],
        "paid": totals["receivables_paid"],
        "outstanding": totals["receivables_outstanding"],
        "overdue": totals["receivables_overdue"],
        "overdue_items": totals["receivables_overdue_items"],
        "collection_rate": totals["collection_rate"],
        "source": "portal.services_payment.company_receivables_summary",
        "note_key": "executive.finance.collections_not_project_cost",
        # Санҷиши ошкори тести №4: ду калид ҳеҷ гоҳ ба ҳам намеоянд.
        "is_project_cost": False,
        "period": engine.period_echo(query),
    }


def _projected_margin(totals: dict[str, Any], contracts: dict[str, Any]) -> dict[str, Any]:
    """§71 — «Маржаи пешбинишудаи лоиҳа». МЕТРИКАИ ДОХИЛӢ.

    ``contracted_sales`` — арзиши шартномаҳои ИМЗОШУДАи муштариён (ҳолатҳои
    ``signed``/``active``/``completed`` аз домени портал).
    ``forecast_cost`` — ``EAC``-и молия, яъне хароҷоти пешбинишуда то ба
    охир расидан.

    Ин фоидаи БАҲИСОБГИРӢ НЕСТ ва ҷавоб инро ошкоро мегӯяд. Ниг. docstring-и
    модул.
    """
    contracted = contracts["value_total"]
    forecast_cost = _dec(totals.get("eac"))
    margin = contracted - forecast_cost
    return {
        "contracted_sales": _money(contracted),
        "contracts": contracts["contracts_total"],
        "forecast_cost": _money(forecast_cost),
        "projected_margin": _money(margin),
        "margin_percent": _percent(margin, contracted),
        "basis": "contracted_sales - forecast_cost (EAC)",
        # ДУ майдони ҳушдор — ҳарду ҲАТМӢ ва ҳарду дар тест баста мешаванд.
        "is_accounting_profit": False,
        "disclaimer_key": "executive.finance.projected_margin_internal_metric",
    }


def _cash_flow(query: engine.ExecutiveQuery) -> dict[str, Any]:
    """§73 — ҷараёни пул аз рӯи МОҲ: даромади муштарӣ vs пардохти лоиҳа.

    Ду пурсиши ҷудо ва ду сутуни ҷудо (§70). ``net`` ҳисоб мешавад, вале он
    ФАРҚИ ду ҷараён аст, на «фоида»: он ҳеҷ андоз ва ҳеҷ хароҷоти
    умумиширкатиро намебинад.

    Даромад: ``CustomerPayment`` -и ТАСДИҚШУДА (ҳамон қоидаи №1-и
    ``portal.services_payment``). Хароҷот: ``ProjectCostTransaction`` бо
    асоси ``cash`` ва ҳамон ``LEDGER_STATUSES``-и молия — маҳз ҳамон рақаме,
    ки дар сатри лоиҳа ``paid`` ном дорад.
    """
    from apps.finance.models_cost import LEDGER_STATUSES, ProjectCostTransaction
    from apps.portal.models_payment import CustomerPayment, CustomerPaymentStatus

    inflow_rows = (
        CustomerPayment.objects.for_company_id(query.company_id)
        .filter(
            _scope(query, "property__project_id")
            & Q(status=CustomerPaymentStatus.CONFIRMED)
            & _date_window("payment_date", query)
        )
        .annotate(month=TruncMonth("payment_date"))
        .values("month")
        .annotate(amount=Sum("amount"), payments=Count("pk"))
        .order_by("month")
    )
    outflow_rows = (
        ProjectCostTransaction.objects.for_company_id(query.company_id)
        .filter(
            _scope(query)
            & Q(basis=ProjectCostTransaction.Basis.CASH)
            & Q(status__in=list(LEDGER_STATUSES))
            & _date_window("transaction_date", query)
        )
        .annotate(month=TruncMonth("transaction_date"))
        .values("month")
        .annotate(amount=Sum("amount"))
        .order_by("month")
    )

    buckets: dict[Any, dict[str, Any]] = {}

    def _bucket(month: Any) -> dict[str, Any]:
        return buckets.setdefault(
            month,
            {
                "month": month,
                "customer_inflow": _ZERO,
                "customer_payments": 0,
                "project_outflow": _ZERO,
            },
        )

    for row in inflow_rows:
        bucket = _bucket(row["month"])
        bucket["customer_inflow"] = _dec(row["amount"])
        bucket["customer_payments"] = row["payments"]
    for row in outflow_rows:
        _bucket(row["month"])["project_outflow"] = _dec(row["amount"])

    months = [
        {
            "month": bucket["month"],
            "customer_inflow": _money(bucket["customer_inflow"]),
            "customer_payments": bucket["customer_payments"],
            "project_outflow": _money(bucket["project_outflow"]),
            "net": _money(bucket["customer_inflow"] - bucket["project_outflow"]),
        }
        for bucket in sorted(
            buckets.values(), key=lambda item: (item["month"] is None, item["month"])
        )
    ]
    inflow_total = sum((_dec(row["customer_inflow"]) for row in months), _ZERO)
    outflow_total = sum((_dec(row["project_outflow"]) for row in months), _ZERO)
    return {
        "months": months,
        "customer_inflow": _money(inflow_total),
        "project_outflow": _money(outflow_total),
        "net": _money(inflow_total - outflow_total),
        "note_key": "executive.finance.cash_flow_two_streams",
    }


# =============================================================================
# 10.8 — СОХТМОН
# =============================================================================
_CONSTRUCTION_ROW_FIELDS: Final[tuple[str, ...]] = (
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
    "milestones_critical_open",
    "tasks_total",
    "tasks_open",
    "tasks_overdue",
    "defects_open",
    "defects_critical_open",
)


def _construction(query: engine.ExecutiveQuery, _aging_days: int) -> dict[str, Any]:
    rows, totals = _rows_and_totals(query)
    planned = [_dec(row["progress_planned"]) for row in rows if "progress_planned" in row]
    actual = [_dec(row["progress_actual"]) for row in rows if "progress_actual" in row]
    delays = [int(row["schedule_delay_days"]) for row in rows if "schedule_delay_days" in row]
    count = Decimal(len(rows)) if rows else Decimal("1")
    return {
        "progress": {
            # Миёнаи СОДДА аз рӯи лоиҳа. Миёнаи ВАЗНДОР (аз рӯи буҷет) қасдан
            # нест: он бе ``view_financial`` ҳисоб намешуд ва ду корбар ду
            # фоизи гуногун медиданд.
            "planned": _amount(sum(planned, _ZERO) / count),
            "actual": _amount(sum(actual, _ZERO) / count),
            "variance": _amount((sum(actual, _ZERO) - sum(planned, _ZERO)) / count),
            "as_of": max(
                (row["progress_as_of"] for row in rows if row.get("progress_as_of")),
                default=None,
            ),
            "at_risk_projects": sum(1 for row in rows if row.get("progress_at_risk")),
            "stale_projects": sum(1 for row in rows if row.get("progress_stale")),
        },
        "delay": {
            "average_days": _amount(Decimal(sum(delays)) / count if delays else _ZERO),
            # «Лағжиши бадтарин» — ҳамон қарори ``schedule.critical_path_slip_days``:
            # як лоиҳаи 90-рӯза дар миёнаи даҳ лоиҳа нопадид мешавад.
            "worst_days": max(delays) if delays else 0,
            "delayed_projects": sum(1 for value in delays if value > 0),
        },
        "milestones": {
            "total": totals.get("milestones_total", 0),
            "achieved": totals.get("milestones_achieved", 0),
            "missed": totals.get("milestones_missed", 0),
            "critical_open": totals.get("milestones_critical_open", 0),
            "on_time_rate": totals.get("milestone_on_time_rate", _rate(0, 0)),
        },
        "schedule": {
            "entries_total": totals.get("schedule_entries_total", 0),
            "entries_overdue": totals.get("schedule_entries_overdue", 0),
        },
        "tasks": {
            "total": totals.get("tasks_total", 0),
            "open": totals.get("tasks_open", 0),
            "overdue": totals.get("tasks_overdue", 0),
        },
        "defects": {
            "total": totals.get("defects_total", 0),
            "open": totals.get("defects_open", 0),
            "overdue": totals.get("defects_overdue", 0),
            "critical_open": totals.get("defects_critical_open", 0),
        },
        "by_project": _project_slice(rows, _CONSTRUCTION_ROW_FIELDS),
    }


# =============================================================================
# 10.8 — ТАЪМИНОТ
# =============================================================================
def _procurement(query: engine.ExecutiveQuery, _aging_days: int) -> dict[str, Any]:
    """Таъминот бо scope-и ЛОИҲА.

    ``procurement.services_analytics.summary`` ин ҷо даъват НАМЕШАВАД ва ин
    қасдан: се рақами он (RFQ, пешниҳод, қабули радшуда) умуман бо лоиҳа
    филтр намешаванд ва барои корбари МАҲДУД рақами тамоми ширкатро медоданд.
    Ин ҷо ҳамон константаҳои домен (``OPEN_PR_STATUSES``,
    ``OVERDUE_PO_STATUSES``, ``COUNTABLE_PO_STATUSES``) дар пурсишҳои
    scope-дор истифода мешаванд — тести муқоисавӣ натиҷаро бо худи сервиси
    домен барои ЯК лоиҳа месанҷад.
    """
    rows, totals = _rows_and_totals(query)
    return {
        "requests": _purchase_requests(query),
        "orders": _purchase_orders(query),
        "late_suppliers": _late_suppliers(query),
        "receipts": _receipt_quality(query),
        "by_project": _project_slice(
            rows, ("procurement_requests_pending", "procurement_orders_overdue")
        ),
        "totals": {
            "requests_pending": totals.get("procurement_requests_pending", 0),
            "orders_overdue": totals.get("procurement_orders_overdue", 0),
        },
    }


def _purchase_requests(query: engine.ExecutiveQuery) -> dict[str, Any]:
    from apps.procurement.models_requests import PurchaseRequest
    from apps.procurement.services_analytics import OPEN_PR_STATUSES

    open_q = Q(status__in=list(OPEN_PR_STATUSES))
    data = (
        PurchaseRequest.objects.for_company_id(query.company_id)
        .filter(_scope(query))
        .aggregate(
            total=Count("pk"),
            open=Count("pk", filter=open_q),
            pending_approval=Count("pk", filter=Q(status=PurchaseRequest.Status.IN_REVIEW)),
            partially_sourced=Count(
                "pk", filter=Q(status=PurchaseRequest.Status.PARTIALLY_SOURCED)
            ),
            # «Камбудӣ» — дархости КУШОДА, ки санаи талаботи он гузаштааст.
            # Маҳз ин ҳолат ба таваққуфи объект мебарад.
            overdue=Count("pk", filter=open_q & Q(required_date__lt=query.today)),
        )
    )
    return {
        "total": data["total"],
        "open": data["open"],
        "pending_approval": data["pending_approval"],
        "partially_sourced": data["partially_sourced"],
        "overdue": data["overdue"],
    }


def _purchase_orders(query: engine.ExecutiveQuery) -> dict[str, Any]:
    from apps.procurement.models_orders import PurchaseOrder
    from apps.procurement.services_analytics import COUNTABLE_PO_STATUSES, OVERDUE_PO_STATUSES

    base = PurchaseOrder.objects.for_company_id(query.company_id).filter(_scope(query))
    data = base.aggregate(
        total=Count("pk"),
        total_amount=Sum("total_amount", filter=Q(status__in=list(COUNTABLE_PO_STATUSES))),
        pending_approval=Count("pk", filter=Q(status=PurchaseOrder.Status.SUBMITTED)),
        partially_delivered=Count("pk", filter=Q(status=PurchaseOrder.Status.PARTIALLY_DELIVERED)),
    )
    # ``distinct`` ҳатмист: як фармоиш чанд сатри ҷадвали интиқол дорад
    # (ҳамон эзоҳи ``procurement.summary`` ва ``engine._procurement_rows``).
    overdue = (
        base.filter(
            Q(status__in=list(OVERDUE_PO_STATUSES))
            & Q(delivery_schedules__expected_date__lt=query.today)
        )
        .distinct()
        .count()
    )
    return {
        "total": data["total"],
        "total_amount": _money(data["total_amount"]),
        "pending_approval": data["pending_approval"],
        "partially_delivered": data["partially_delivered"],
        "overdue": overdue,
    }


def _late_suppliers(query: engine.ExecutiveQuery) -> list[dict[str, Any]]:
    """Таъминкунандагони дермон — аз рӯи фармоишҳои МӮҲЛАТГУЗАШТА.

    Таърифи «дермон» ҳамон таърифи фармоиши мӯҳлатгузашта аст
    (``OVERDUE_PO_STATUSES`` + санаи интизории гузашта) — вагарна ду ҷои
    система ду «дермон»-и гуногун медоштанд.
    """
    from apps.procurement.models_orders import PurchaseOrder
    from apps.procurement.services_analytics import OVERDUE_PO_STATUSES

    rows = (
        PurchaseOrder.objects.for_company_id(query.company_id)
        .filter(
            _scope(query)
            & Q(status__in=list(OVERDUE_PO_STATUSES))
            & Q(delivery_schedules__expected_date__lt=query.today)
            & Q(supplier__isnull=False)
        )
        .values("supplier_id", "supplier__display_name")
        .annotate(overdue_orders=Count("pk", distinct=True))
        .order_by("-overdue_orders", "supplier__display_name")[:LATE_SUPPLIER_LIMIT]
    )
    return [
        {
            "supplier_id": str(row["supplier_id"]),
            "name": row["supplier__display_name"] or "",
            "overdue_orders": row["overdue_orders"],
        }
        for row in rows
    ]


def _receipt_quality(query: engine.ExecutiveQuery) -> dict[str, Any]:
    """Рад шудани қабул — ҳамон таърифи МИҚДОРИИ ``procurement.suppliers``.

    Ҳисса аз рӯи МИҚДОР ҳисоб мешавад, на аз рӯи шумораи ҳуҷҷат: як санади
    қабули 1000-халта ва як санади 1-халта вазни якхела надоранд.

    Роҳи лоиҳа ``receipt__order__project_id`` аст ва он ``NULL`` шуда
    метавонад (қабули бе фармоиш). Барои корбари МАҲДУД чунин сатр ба
    ҳисоб намеояд — ва ин дуруст аст: онро ба ҳеҷ лоиҳа нисбат додан мумкин
    нест.
    """
    from apps.warehouse.models_receiving import GoodsReceipt, GoodsReceiptLine

    data = (
        GoodsReceiptLine.objects.for_company_id(query.company_id)
        .filter(
            _scope(query, "receipt__order__project_id")
            & Q(receipt__status=GoodsReceipt.Status.POSTED)
        )
        .aggregate(
            received=Sum("quantity_received"),
            accepted=Sum("quantity_accepted"),
            rejected=Sum("quantity_rejected"),
        )
    )
    received = _dec(data["received"])
    return {
        "quantity_received": _amount(received),
        "quantity_accepted": _amount(data["accepted"]),
        "quantity_rejected": _amount(data["rejected"]),
        "acceptance_rate": _rate(data["accepted"], received),
        "rejection_rate": _rate(data["rejected"], received),
    }


# =============================================================================
# 10.8 — АНБОР
# =============================================================================
def _warehouse(query: engine.ExecutiveQuery, _aging_days: int) -> dict[str, Any]:
    """Анбор — БЕВОСИТА аз ``warehouse.services_analytics``.

    Ин ягона бахшест, ки пурсиши худро НАМЕНАВИСАД ва барои он сабаби ошкор
    ҳаст: захира ба ЛОИҲА тақсим намешавад, балки ба АНБОР. ``Warehouse.
    project`` майдони ихтиёрист (анбори марказӣ ба филиал баста аст), яъне
    «захираи лоиҳа» дар ин схема умуман мафҳуми пурра надорад.

    Аз ин рӯ сервиси домен бо ҳамон лоиҳаи ягона даъват мешавад ва барои
    scope-и чандлоиҳагӣ блок ``available: false`` мегирад — ниг. docstring-и
    модул.
    """
    if not _scope_expressible(query):
        return {"stock": _unavailable(), "value": _unavailable(), "consumption": _unavailable()}
    from apps.warehouse import services_analytics as warehouse

    wh_query = warehouse.build_query(
        query.company,
        now=query.now,
        date_from=query.date_from,
        date_to=query.date_to,
        project=_single_project(query),
    )
    stock = warehouse.stock(wh_query)
    value = warehouse.stock_value(wh_query)
    consumption = warehouse.consumption(wh_query)
    return {
        "stock": {
            "available": True,
            "low_stock_materials": stock["low_stock_materials"],
            "out_of_stock_materials": stock["out_of_stock_materials"],
            "on_hand_total": stock["on_hand_total"],
            "reserved_total": stock["reserved_total"],
            "in_transit_total": stock["in_transit_total"],
            "expiring_batches": stock["expiring_batches"],
            "quarantine_batches": stock["quarantine_batches"],
            "pending_stock_counts": stock["pending_stock_counts"],
        },
        "value": {
            "available": True,
            "total_value": value["total_value"],
            "reserved_value": value["reserved_value"],
            "slow_moving_value": value["slow_moving_value"],
            "slow_moving_days": value["slow_moving_days"],
            "unvalued_items": value["unvalued_items"],
        },
        "consumption": {
            "available": True,
            "by_project": consumption["by_project"],
            "by_month": consumption["by_month"],
        },
        "alerts": {
            # Огоҳиҳои захира — ҳамон се рақами домен, вале дар як ҷои ошкор,
            # то frontend онҳоро ҷустуҷӯ накунад.
            "low_stock": stock["low_stock_materials"],
            "stockout": stock["out_of_stock_materials"],
            "quarantine": stock["quarantine_batches"],
            "expiring": stock["expiring_batches"],
        },
    }


# =============================================================================
# 10.8 — ҚУВВАИ КОРӢ
# =============================================================================
_WORKFORCE_ROW_FIELDS: Final[tuple[str, ...]] = (
    "workforce_roster",
    "workforce_present_today",
    "workforce_worked_minutes",
    "workforce_overtime_minutes",
)


def _workforce(query: engine.ExecutiveQuery, _aging_days: int) -> dict[str, Any]:
    """Қувваи корӣ — ҲЕҶ PII (§106).

    ``workforce.services_analytics`` рӯйхати ЛОИҲА медиҳад (на як лоиҳа),
    бинобар ин он бевосита даъват мешавад ва ҳеҷ N+1 нест. Ҳамаи рақамҳо
    ҶАМЪБАСТӢ мебошанд: ном, телефон, суроға ва санаи таваллуд дар ҳеҷ
    калид нестанд.
    """
    from apps.workforce import services_analytics as wf

    rows, totals = _rows_and_totals(query)
    wf_query = wf.build_query(
        query.company,
        now=query.now,
        date_from=query.date_from,
        date_to=query.date_to,
        project=_single_project(query),
    )
    summary = wf.summary(wf_query)
    attendance = wf.attendance_summary(wf_query)
    compliance = wf.compliance_analytics(wf_query)
    overtime = totals.get("workforce_overtime_minutes", 0)
    worked = totals.get("workforce_worked_minutes", 0)
    return {
        "on_site": {
            "present_today": totals.get("workforce_present_today", 0),
            "roster": totals.get("workforce_roster", 0),
            "active_workers": summary["active_workers"],
            "on_site_now": summary["on_site_now"],
            "active_teams": summary["active_teams"],
            "active_contractors": summary["active_contractors"],
        },
        "attendance": {
            "date": attendance["date"],
            "scheduled": attendance["scheduled"],
            "present": attendance["present"],
            "late": attendance["late"],
            "absent": attendance["absent"],
            "on_leave": attendance["on_leave"],
            "presence_rate": _percent(attendance["present"], attendance["scheduled"]),
        },
        "hours": {
            "worked_minutes": worked,
            "overtime_minutes": overtime,
            "overtime_hours": _amount(Decimal(int(overtime)) / Decimal(60)),
            "overtime_share": _rate(overtime, worked),
        },
        "certifications": compliance["certifications"],
        "by_project": _project_slice(rows, _WORKFORCE_ROW_FIELDS),
    }


# =============================================================================
# 10.8 — СИФАТ
# =============================================================================
_QUALITY_ROW_FIELDS: Final[tuple[str, ...]] = (
    "inspections_decided",
    "inspections_passed",
    "inspection_pass_rate",
    "defects_total",
    "defects_open",
    "defects_overdue",
    "defects_critical_open",
)


def _quality(query: engine.ExecutiveQuery, _aging_days: int) -> dict[str, Any]:
    rows, totals = _rows_and_totals(query)
    return {
        "inspections": {
            "decided": totals.get("inspections_decided", 0),
            "passed": totals.get("inspections_passed", 0),
            "pass_rate": totals.get("inspection_pass_rate", _rate(0, 0)),
            # Махраҷ ТАНҲО санҷишҳои қарорёфта — ҳамон таърифи
            # ``construction.services_analytics.inspections``.
            "denominator_key": "decided_inspections_only",
        },
        "defects": {
            "total": totals.get("defects_total", 0),
            "open": totals.get("defects_open", 0),
            "overdue": totals.get("defects_overdue", 0),
            "critical_open": totals.get("defects_critical_open", 0),
            **_defect_durations(query),
        },
        "handover_snags": _handover_snags(query),
        "by_project": _project_slice(rows, _QUALITY_ROW_FIELDS),
    }


def _defect_durations(query: engine.ExecutiveQuery) -> dict[str, Any]:
    """Вақти миёнаи ҳал ва тасдиқ — АЙНАН ифодаи домени сохтмон.

    ``resolved_at − detected_at`` ва ``verified_at − resolved_at`` бо ҳамон
    филтрҳои ``isnull``. Такрори ифода ин ҷо барои он аст, ки сервиси домен
    ЯК лоиҳа мегирад ва даври он аз рӯи 50 лоиҳа 50 пурсиш медод.
    """
    from apps.construction.models_defect import ConstructionDefect

    data = (
        ConstructionDefect.objects.for_company_id(query.company_id)
        .filter(_scope(query))
        .aggregate(
            resolution=Avg(
                _date_diff(F("resolved_at"), F("detected_at")),
                filter=Q(resolved_at__isnull=False),
            ),
            verification=Avg(
                _date_diff(F("verified_at"), F("resolved_at")),
                filter=Q(verified_at__isnull=False) & Q(resolved_at__isnull=False),
            ),
        )
    )
    return {
        "average_resolution_hours": _hours(data["resolution"]),
        "average_verification_hours": _hours(data["verification"]),
    }


def _handover_snags(query: engine.ExecutiveQuery) -> dict[str, Any]:
    """Нуқсҳои СУПОРИДАН (snag list) — ``portal.HandoverDefect``.

    *** ДИҚҚАТ: ДУ ТАЪРИФИ «КУШОДА» ***
    ``portal.OPEN_HANDOVER_DEFECT_STATUSES`` ``resolved``-ро ДАРБАР
    НАМЕГИРАД, вале ``construction.OPEN_DEFECT_STATUSES`` мегирад. Ин фарқи
    қасдии домен аст (барои муштарӣ «ҳал шуд» яъне баста) ва ин ҷо ҳар кадом
    бо ҳамон домени худ ҳисоб мешавад — омехтани онҳо як рақами «кушода»-и
    сеюм месохт.

    Роҳи лоиҳа ``handover__property__project_id`` — ҳарду пайванд ҲАТМӢ, аз
    ин рӯ ``distinct`` лозим нест.
    """
    from apps.portal.models_handover import OPEN_HANDOVER_DEFECT_STATUSES, HandoverDefect

    data = (
        HandoverDefect.objects.for_company_id(query.company_id)
        .filter(_scope(query, "handover__property__project_id"))
        .aggregate(
            total=Count("pk"),
            open=Count("pk", filter=Q(status_cache__in=sorted(OPEN_HANDOVER_DEFECT_STATUSES))),
            resolved=Count("pk", filter=Q(resolved_at__isnull=False)),
            resolution=Avg(
                _date_diff(F("resolved_at"), F("created_at")),
                filter=Q(resolved_at__isnull=False),
            ),
        )
    )
    return {
        "total": data["total"],
        "open": data["open"],
        "resolved": data["resolved"],
        "average_resolution_hours": _hours(data["resolution"]),
        "open_definition_key": "portal.open_handover_defect_statuses",
    }


# =============================================================================
# 10.8 — МУШТАРИЁН (ҲЕҶ PII — §106)
# =============================================================================
_CUSTOMER_ROW_FIELDS: Final[tuple[str, ...]] = (
    "receivables_scheduled",
    "receivables_paid",
    "receivables_outstanding",
    "receivables_overdue",
    "receivables_overdue_items",
    "collection_rate",
)


def _customers(query: engine.ExecutiveQuery, _aging_days: int) -> dict[str, Any]:
    """Муштариён — ТАНҲО рақамҳои ҷамъбастӣ.

    Ҳеҷ ном, телефон, email ва суроға. Ҳатто рӯйхати «даҳ қарздори калон»
    сохта намешавад: он бе ном бемаъно аст ва бо ном PII мешавад. Барои
    чунин рӯйхат домени портал саҳифаи худро дорад, ки иҷозати худро талаб
    мекунад.
    """
    from apps.portal.models_customer import ACTIVE_PORTAL_STATUSES, CustomerProfile
    from apps.portal.models_handover import HandoverStatus, PropertyHandover
    from apps.portal.models_request import (
        OPEN_REQUEST_STATUSES,
        CustomerRequest,
        CustomerRequestPriority,
    )
    from apps.portal.models_warranty import OPEN_WARRANTY_STATUSES, WarrantyRequest

    rows, totals = _rows_and_totals(query)
    scope_property = _scope(query, "property__project_id")

    portal_users = (
        CustomerProfile.objects.for_company_id(query.company_id)
        .filter(_scope(query, "properties__project_id"))
        .aggregate(
            total=Count("pk", distinct=True),
            active=Count(
                "pk",
                filter=Q(portal_status__in=sorted(ACTIVE_PORTAL_STATUSES)),
                distinct=True,
            ),
        )
    )
    requests = (
        CustomerRequest.objects.for_company_id(query.company_id)
        .filter(scope_property)
        .aggregate(
            total=Count("pk"),
            open=Count("pk", filter=Q(status__in=sorted(OPEN_REQUEST_STATUSES))),
            # «Фаврӣ» = дархости КУШОДА бо афзалияти ``urgent``/``high``.
            #
            # 【ЧАРО НА «МӮҲЛАТ ГУЗАШТ»】``CustomerRequest`` майдони мӯҳлат
            # (``due_at``) НАДОРАД — SLA дар ин домен ҳанӯз сохта нашудааст.
            # Ҳисоб кардани мӯҳлат аз ``created_at`` маънои ихтироъ кардани
            # SLA-и нонавишта дошт, ва он ҳамон «формулаи худсохт»-и §112 буд.
            urgent=Count(
                "pk",
                filter=Q(status__in=sorted(OPEN_REQUEST_STATUSES))
                & Q(
                    priority__in=(
                        CustomerRequestPriority.URGENT,
                        CustomerRequestPriority.HIGH,
                    )
                ),
            ),
        )
    )
    handovers = (
        PropertyHandover.objects.for_company_id(query.company_id)
        .filter(scope_property)
        .aggregate(
            total=Count("pk"),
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
    warranty = (
        WarrantyRequest.objects.for_company_id(query.company_id)
        .filter(scope_property)
        .aggregate(
            total=Count("pk"),
            open=Count("pk", filter=Q(status__in=sorted(OPEN_WARRANTY_STATUSES))),
        )
    )
    return {
        "portal": {
            "customers": portal_users["total"],
            "active_portal_users": portal_users["active"],
        },
        "receivables": {
            "scheduled": totals.get("receivables_scheduled", _money(0)),
            "paid": totals.get("receivables_paid", _money(0)),
            "outstanding": totals.get("receivables_outstanding", _money(0)),
            "overdue": totals.get("receivables_overdue", _money(0)),
            "overdue_items": totals.get("receivables_overdue_items", 0),
            "collection_rate": totals.get("collection_rate", _percent(0, 0)),
        },
        "requests": {
            "total": requests["total"],
            "open": requests["open"],
            "urgent": requests["urgent"],
        },
        "handover": {
            "total": handovers["total"],
            "ready": handovers["ready"],
            "completed": handovers["completed"],
        },
        "warranty": {
            "total": warranty["total"],
            "open": warranty["open"],
        },
        "by_project": _project_slice(rows, _CUSTOMER_ROW_FIELDS),
    }


# =============================================================================
# Ҷадвали созандаҳо — илова кардани бахши нав ДУ сатр аст
# =============================================================================
_BUILDERS: Final[dict[str, Any]] = {
    "sales": _sales,
    "finance": _finance,
    "construction": _construction,
    "procurement": _procurement,
    "warehouse": _warehouse,
    "workforce": _workforce,
    "quality": _quality,
    "customers": _customers,
}
