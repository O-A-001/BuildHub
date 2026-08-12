"""Аналитикаи ПЛАТФОРМА — §22/§32 (Phase 11.32).

*** ФАРҚИ ИН МОДУЛ АЗ ``services_dashboard`` ***

``services_dashboard`` ба саволи «ҲОЗИР чӣ ҳол дорем?» ҷавоб медиҳад: як
сатри рақамҳои лаҳзавӣ барои саҳифаи асосӣ. Ин модул ба саволи «ТАМОЮЛ чӣ
гуна аст?» ҷавоб медиҳад: қатори моҳона, conversion, churn. Ҳарду ба як
манбаъ такя мекунанд (``monthly_recurring_revenue``) ва ҳеҷ гоҳ формулаи
худро аз нав НАМЕНАВИСАНД — вагарна ду саҳифаи як панел ду рақами гуногун
нишон медоданд.

*** ЧАРО CONVERSION АЗ РӮИ КОГОРТА ҲИСОБ МЕШАВАД ***

Таърифи соддалавҳона («ширкатҳои имрӯз пулакӣ ÷ ширкатҳои имрӯз trial») ду
маҷмӯи комилан гуногунро тақсим мекунад ва рақами бемаъно медиҳад: сураташ
ҳамаи муштариёни таърих, махраҷаш танҳо онҳое, ки ҳозир дар trial-анд. Дар
моҳи хуб (бисёр бақайдгирии нав) чунин «conversion» ПАСТ мешавад, гарчанде
фурӯш беҳтар шудааст.

Аз ин рӯ ин ҷо КОГОРТА гирифта мешавад: махраҷ — обунаҳое, ки дар ҳамон
фосила бо trial ОҒОЗ шудаанд; сурат — маҳз аз ҲАМОН обунаҳо онҳое, ки
баъдтар ба план гузаштаанд. Гузариши дертар аз охири фосила ба когортаи худ
ҳисоб мешавад — ин таърифи стандартии cohort conversion аст ва он бо
гузашти вақт танҳо БАЛАНД шуда метавонад, ҳеҷ гоҳ ҷаҳиши сунъӣ намедиҳад.
"""

from __future__ import annotations

import datetime as dt
from typing import Any

from django.db.models import Count, Sum
from django.db.models.functions import TruncMonth
from django.utils import timezone

from apps.companies.models import Company
from apps.subscriptions.limit_registry import LIMIT_CODES
from apps.subscriptions.models import Subscription, SubscriptionEvent
from apps.subscriptions.models_billing import BillingInvoice
from apps.subscriptions.models_usage import CompanyUsage

from .services_dashboard import (
    MONTHS_PER_YEAR,
    annual_recurring_revenue,
    monthly_recurring_revenue,
)
from .services_platform_billing import (
    CHURN_EVENTS,
    current_month_bounds,
    overdue_invoice_condition,
    plan_distribution,
)

__all__ = [
    "DEFAULT_TREND_MONTHS",
    "companies_by_month",
    "platform_analytics",
    "trial_conversion",
    "usage_distribution",
]

#: Тирезаи пешфарзи қаторҳои моҳона (моҳ).
DEFAULT_TREND_MONTHS = 12

#: Ҳодисаҳое, ки «trial ба муштарии пулакӣ табдил ёфт»-ро исбот мекунанд.
#:
#: ``ACTIVATED`` — пардохт омад ва обуна фаъол шуд; ``PLAN_CHANGED`` — муштарӣ
#: аз trial ба плани пулакӣ гузашт. Дуюм ҳатмист: дар роҳи «худам планро
#: интихоб мекунам» ҳодисаи ``activated`` набуда метавонад.
CONVERSION_EVENTS: tuple[str, ...] = (
    SubscriptionEvent.EventType.ACTIVATED,
    SubscriptionEvent.EventType.PLAN_CHANGED,
)


def _window_start(months: int, moment: dt.datetime) -> dt.datetime:
    """Оғози моҳи (``months − 1``) моҳ пеш — фосила ҳамеша ``months`` сатр дорад."""
    start, _end = current_month_bounds(moment)
    year = start.year
    month = start.month - (months - 1)
    while month <= 0:
        month += MONTHS_PER_YEAR
        year -= 1
    return start.replace(year=year, month=month)


def _month_key(value: dt.date | dt.datetime) -> str:
    return f"{value.year:04d}-{value.month:02d}"


def _month_sequence(months: int, moment: dt.datetime) -> list[str]:
    """Ҳамаи калидҳои моҳ дар фосила — БО моҳҳои холӣ.

    Моҳи бе ягон бақайдгирӣ бояд дар график ``0`` бошад, на набошад: графики
    бе сатр «маълумот нест»-ро менамояд ва хатти тамоюлро мешиканад.
    """
    start = _window_start(months, moment)
    keys: list[str] = []
    year, month = start.year, start.month
    for _ in range(months):
        keys.append(f"{year:04d}-{month:02d}")
        month += 1
        if month > MONTHS_PER_YEAR:
            month = 1
            year += 1
    return keys


def companies_by_month(months: int = DEFAULT_TREND_MONTHS, moment=None) -> list[dict]:
    """Ширкатҳои НАВ аз рӯи моҳи сохта шудан (``months`` моҳи охир)."""
    now = moment or timezone.now()
    start = _window_start(months, now)
    rows = (
        Company.all_objects.alive()
        .filter(created_at__gte=start)
        .annotate(month=TruncMonth("created_at"))
        .values("month")
        .annotate(total=Count("id"))
        .order_by("month")
    )
    counts = {_month_key(row["month"]): int(row["total"]) for row in rows if row["month"]}
    return [{"month": key, "count": counts.get(key, 0)} for key in _month_sequence(months, now)]


def subscriptions_by_month(months: int = DEFAULT_TREND_MONTHS, moment=None) -> list[dict]:
    """Обунаҳои нав аз рӯи моҳ — ҳамон тирезаи ``companies_by_month``."""
    now = moment or timezone.now()
    start = _window_start(months, now)
    rows = (
        Subscription.all_objects.alive()
        .filter(created_at__gte=start)
        .annotate(month=TruncMonth("created_at"))
        .values("month")
        .annotate(total=Count("id"))
        .order_by("month")
    )
    counts = {_month_key(row["month"]): int(row["total"]) for row in rows if row["month"]}
    return [{"month": key, "count": counts.get(key, 0)} for key in _month_sequence(months, now)]


def trial_conversion(months: int = DEFAULT_TREND_MONTHS, moment=None) -> dict[str, Any]:
    """Conversion-и КОГОРТАИ trial — таърифи дақиқ (ниг. docstring-и модул).

    ФОРМУЛА::

        когорта  = обунаҳо, ки created_at ∈ [оғози тиреза, ҳозир)
                   ва бо trial оғоз шудаанд (trial_ends_at IS NOT NULL)
        гузашта  = аз ҳамон когорта онҳое, ки ҳодисаи
                   `activated` ё `plan_changed` доранд (дар ҳар вақт)
        rate     = гузашта ÷ когорта   (фоиз, бо як рақами баъди вергул)

    Когортаи ХОЛӢ ``rate = None`` медиҳад, на ``0``: «ҳанӯз ҳеҷ trial набуд»
    ва «ҳеҷ trial табдил наёфт» ду ҳолати комилан гуногунанд ва ``0`` дуюмро
    ба ҷои якум нишон медод.
    """
    now = moment or timezone.now()
    start = _window_start(months, now)

    cohort_ids = list(
        Subscription.all_objects.alive()
        .filter(created_at__gte=start, trial_ends_at__isnull=False)
        .values_list("id", flat=True)
    )
    cohort = len(cohort_ids)
    if not cohort:
        return {
            "cohort": 0,
            "converted": 0,
            "rate": None,
            "window_months": months,
            "window_start": start,
        }

    converted = (
        SubscriptionEvent.all_objects.alive()
        .filter(subscription_id__in=cohort_ids, event_type__in=CONVERSION_EVENTS)
        .order_by()
        .values("subscription_id")
        .distinct()
        .count()
    )
    rate = round(converted * 100 / cohort, 1)
    return {
        "cohort": cohort,
        "converted": int(converted),
        "rate": rate,
        "window_months": months,
        "window_start": start,
    }


def churn_by_month(months: int = DEFAULT_TREND_MONTHS, moment=None) -> list[dict]:
    """Churn аз рӯи моҳ — обунаҳои ЯГОНА бо ҳодисаи ``cancelled``/``expired``.

    Манбаъ ``SubscriptionEvent`` аст, на ``Subscription.status``: аз рӯи
    ҳолати ҷорӣ ҳар моҳ ҳамаи бекоркуниҳои ТАЪРИХӢ аз нав шумурда мешуданд.
    """
    now = moment or timezone.now()
    start = _window_start(months, now)
    rows = (
        SubscriptionEvent.all_objects.alive()
        .filter(event_type__in=CHURN_EVENTS, created_at__gte=start)
        .annotate(month=TruncMonth("created_at"))
        .order_by()
        .values("month", "subscription_id")
        .distinct()
    )
    counts: dict[str, int] = {}
    for row in rows:
        if not row["month"]:  # pragma: no cover — роҳи муҳофизатӣ
            continue
        key = _month_key(row["month"])
        counts[key] = counts.get(key, 0) + 1
    return [{"month": key, "count": counts.get(key, 0)} for key in _month_sequence(months, now)]


def usage_distribution() -> list[dict]:
    """Тақсими истифода аз рӯи метрика — аз counter-и ``CompanyUsage``.

    ``CompanyUsage`` кэш аст, на манбаи ҳақиқат (ниг. ``models_usage``), вале
    маҳз он ягона ҷадвалест, ки истифодаи ҲАМАИ ширкатҳоро бе даҳҳо дархости
    resolver ҷамъ карда метавонад. Барои ҳисоботи ТАМОЮЛӢ ин дақиқӣ кофист;
    санҷиши ҲАД ҳамон тавр аз resolver мегузарад ва ба ин рақам такя намекунад.

    Ҳар метрикаи реестр ҳамеша дар ҷавоб ҳаст (``0``-ҳо низ) — ҷавоби
    «камбудӣ»-дор frontend-ро маҷбур мекард набудани калидро худаш тафсир кунад.
    """
    rows = (
        CompanyUsage.all_objects.alive()
        .values("metric")
        .annotate(companies=Count("id"), total=Sum("value"))
    )
    by_metric = {row["metric"]: row for row in rows}
    result = []
    for code in LIMIT_CODES:
        row = by_metric.get(code)
        companies = int(row["companies"]) if row else 0
        total = int(row["total"] or 0) if row else 0
        result.append(
            {
                "metric": code,
                "companies": companies,
                "total": total,
                "average": round(total / companies, 2) if companies else 0.0,
            }
        )
    return result


def platform_analytics(months: int = DEFAULT_TREND_MONTHS, moment=None) -> dict[str, Any]:
    """Ҳамаи метрикаҳои саҳифаи «Аналитика»-и платформа дар ЯК сохтор.

    ТАЪРИФҲО (ҳар кадом дар функсияи худ низ ҳуҷҷат шудааст):

    * ``companies_by_month`` / ``subscriptions_by_month`` — шумораи сатрҳои
      НАВ дар ҳар моҳи тиреза; моҳи холӣ ``0`` мешавад, на намерасад.
    * ``trial_conversion`` — conversion-и КОГОРТА (ниг. ``trial_conversion``):
      обунаҳои бо trial оғозшудаи тиреза ба махраҷ, ҳодисаи
      ``activated``/``plan_changed`` ба сурат.
    * ``active_subscriptions`` — обунаҳои ``status == active``.
    * ``mrr``/``arr`` — ҳамон формулаи ЯГОНАИ ``services_dashboard``
      (плани солона ÷ 12; ``trial`` ва ``past_due`` дохил намешаванд).
    * ``churn_by_month`` — обунаҳои ЯГОНАИ дорои ҳодисаи ``cancelled``/
      ``expired`` дар ҳар моҳ.
    * ``plan_distribution`` — тақсими обунаҳои пулакӣ аз рӯи план бо ҳиссаи MRR.
    * ``overdue_invoices`` — ҳисобномаҳои ``past_due`` ё ``open``-и
      мӯҳлатгузашта (шумора).
    * ``usage_distribution`` — ҷамъ ва миёнаи ҳар метрикаи ``limit_registry``.
    """
    now = moment or timezone.now()
    mrr = monthly_recurring_revenue()
    overdue = (
        BillingInvoice.all_objects.alive().filter(overdue_invoice_condition(now.date())).count()
    )

    return {
        "window_months": months,
        "companies_by_month": companies_by_month(months, now),
        "subscriptions_by_month": subscriptions_by_month(months, now),
        "trial_conversion": trial_conversion(months, now),
        "active_subscriptions": Subscription.all_objects.alive()
        .filter(status=Subscription.Status.ACTIVE)
        .count(),
        "mrr": mrr,
        "arr": annual_recurring_revenue(mrr),
        "currency": "TJS",
        "churn_by_month": churn_by_month(months, now),
        "plan_distribution": plan_distribution(),
        "overdue_invoices": int(overdue),
        "usage_distribution": usage_distribution(),
        "generated_at": now,
    }
