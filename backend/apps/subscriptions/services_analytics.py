"""Аналитикаи ШИРКАТ: таърихи истифода ва ҷамъбасти ҳисоб (Phase 11.32).

*** ФАРҚИ ҲАЛКУНАНДА АЗ ``apps/platform_admin/services_analytics.py`` ***

Ду модули ҳамном ду ҷаҳони гуногунанд ва ҳеҷ гоҳ набояд омехта шаванд:

* ин ҷо — ҷавоб ба МУШТАРӢ ва ҳар queryset ``for_company(company)`` дорад;
  сатри ширкати бегона ҳатто бо ID-и дуруст дида намешавад;
* он ҷо — ҷавоб ба ОПЕРАТОР ва ҳар queryset ``all_objects``-и cross-tenant.

Ҳамин фарқ дар ном низ намоён аст: серializer-ҳои ин модул префикси ``Saas``
доранд, аз они платформа — ``Platform``.

*** ЧАРО ТАЪРИХ АЗ ``UsageSnapshot``, НА АЗ RESOLVER ***

Resolver ба саволи «ҲОЗИР чанд то?» ҷавоб медиҳад ва таърих надорад: шумораи
лоиҳаҳои моҳи гузашта аз ҷадвали ``Project`` дигар барқарор намешавад (сатр
ҳазф шуда метавонад, ҳолат иваз шуда метавонад). ``UsageSnapshot`` маҳз
барои ҳамин ҳаст — як сатр ба як рӯз, ки задачаи шабона
(``capture_usage_snapshots``) месозад. Аз ин рӯ ҷавоб майдони ``source``-и
ОШКОР дорад: мизоҷ бояд донад, ки ин рақами ТАЪРИХӢ аст ва бо рақами
``GET /api/v1/usage/`` (лаҳзавӣ) метавонад як рӯз фарқ кунад.

*** ЧАРО ``12m`` АЗ РӮИ МОҲ ГУРӮҲ МЕШАВАД ***

365 нуқтаи рӯзона дар графики солона хондан мумкин нест ва ҳаҷми ҷавобро
даҳ маротиба зиёд мекунад. Барои ҳар моҳ сатри ОХИРИН гирифта мешавад (на
миёна): истифода қимати ЛАҲЗАВист (чанд лоиҳа ҳозир ҳаст), на ҷараён —
миёнаи он маънои физикӣ надорад.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal
from typing import Any

from django.db.models import Q, Sum
from django.utils import timezone

from apps.common import exceptions as err
from apps.common.utils.money import to_money

from . import services_entitlements as entitlements
from .limit_registry import get_limit_definition
from .models import Subscription
from .models_billing import BillingInvoice, BillingPayment, InvoiceStatus, PaymentStatus
from .models_usage import UsageSnapshot

__all__ = [
    "USAGE_WINDOWS",
    "billing_summary",
    "usage_history",
]

#: ``window`` → шумораи рӯз. Реестр дар КОД аст — ҳамон қарори
#: ``feature_registry``: тирезаи нав тағйири код ва review мехоҳад, на сатри
#: озоди дархост.
USAGE_WINDOWS: dict[str, int] = {
    "30d": 30,
    "90d": 90,
    "12m": 365,
}

#: Тирезае, ки ба ҷои нуқтаҳои рӯзона нуқтаҳои МОҲОНА медиҳад.
MONTHLY_WINDOWS: frozenset[str] = frozenset({"12m"})

#: Манбаи ошкори рақамҳо — ба ҷавоб меравад (ниг. docstring-и модул).
USAGE_HISTORY_SOURCE = "usage_snapshot"


def _resolve_window(window: str | None) -> str:
    """Тирезаи эътирофшуда ё ``usage_window_invalid`` (422).

    Пешфарз ``30d`` аст: график бе параметр бояд чизи маънодор нишон диҳад,
    на хатои «параметр ҳатмист».
    """
    key = (window or "30d").strip().lower()
    if key not in USAGE_WINDOWS:
        raise err.UsageWindowInvalid(
            details={"window": key, "known_windows": sorted(USAGE_WINDOWS)},
        )
    return key


def usage_history(company, *, metric: str, window: str | None = None) -> dict[str, Any]:
    """Қатори таърихии як метрика барои ЯК ширкат.

    Ҷавоб::

        {
          "metric": "projects",
          "window": "30d",
          "points": [{"date": "2026-07-14", "value": 12}, …],
          "limit": 25 | null,      # null = бемаҳдудият
          "source": "usage_snapshot"
        }

    Метрикаи ношинос ``usage_metric_unknown`` (422) мегирад — ҳамон роҳи
    ``limit_registry.get_limit_definition``; тирезаи ношинос —
    ``usage_window_invalid`` (422).

    Нуқтаи набуда ИХТИРОЪ намешавад: агар задачаи шабона як рӯз надавида
    бошад, он рӯз дар қатор НЕСТ. Пур кардани холигӣ бо қимати ҳамсоя рақами
    сохта месохт ва график «маълумот ҳаст»-ро дурӯғ менамуд.
    """
    definition = get_limit_definition(metric)  # калиди ношинос → 422
    key = _resolve_window(window)
    days = USAGE_WINDOWS[key]

    since = timezone.localdate() - dt.timedelta(days=days)
    snapshots = (
        UsageSnapshot.objects.for_company(company)
        .filter(snapshot_date__gte=since)
        .order_by("snapshot_date")
        .values_list("snapshot_date", "metrics")
    )

    points: list[dict[str, Any]] = []
    if key in MONTHLY_WINDOWS:
        # Барои ҳар моҳ сатри ОХИРИН (ниг. docstring-и модул). Итератсия аз
        # рӯи сана мураттаб аст, бинобар ин навиштани такрорӣ ба калиди моҳ
        # худ ба худ «охирин»-ро мемонад.
        monthly: dict[str, dict[str, Any]] = {}
        for day, metrics in snapshots:
            monthly[f"{day.year:04d}-{day.month:02d}"] = {
                "date": day,
                "value": int((metrics or {}).get(metric, 0)),
            }
        points = list(monthly.values())
    else:
        points = [
            {"date": day, "value": int((metrics or {}).get(metric, 0))}
            for day, metrics in snapshots
        ]

    return {
        "metric": definition.code,
        "unit": definition.unit,
        "window": key,
        "points": points,
        "limit": entitlements.get_limit(company, metric),
        "source": USAGE_HISTORY_SOURCE,
    }


# =============================================================================
# Ҷамъбасти ҳисоби ШИРКАТ
# =============================================================================
#: Чанд ҳисобномаи охирин ба ҷамъбаст меравад. Таърихи пурра дар
#: ``GET /api/v1/billing/invoices/`` бо саҳифабандӣ мемонад — ҷамъбаст набояд
#: ба рӯйхати беохир табдил ёбад.
RECENT_INVOICE_LIMIT = 12

#: Ҳисобномаҳое, ки ҳанӯз пул интизоранд (``draft`` ба муштарӣ бароварда
#: нашудааст ва қарз ҳисоб намешавад).
OPEN_STATUSES: tuple[str, ...] = (InvoiceStatus.OPEN, InvoiceStatus.PAST_DUE)


def _money(value) -> Decimal:
    return to_money(0) if value is None else to_money(value)


def billing_summary(company) -> dict[str, Any]:
    """Ҷамъбасти ҳисоби ЯК ширкат — таърифи дақиқи ҳар рақам.

    ``subscription`` — ҳолати ҶОРӢ (план, ҳолат, охири давра, парчами
    «дар охири давра бекор кун»). Он ҷои ``GET /subscriptions/current/`` -ро
    намегирад: ин ҷо танҳо он майдонҳо ҳастанд, ки ба ПУЛ дахл доранд.

    ``totals.invoiced`` — Σ(``total``) аз рӯи ҳамаи ҳисобномаҳои
    ғайри-``draft`` ва ғайри-``void``. ``draft`` ҳанӯз ҳуҷҷат нест, ``void``
    бекор шудааст — ҳарду ба ҳисоби муштарӣ намедароянд.

    ``totals.paid`` — Σ(``amount``) аз ҷадвали ПАРДОХТ бо ``status ==
    succeeded``. Маҳз аз пардохт, на аз ``invoice.amount_paid``: пешпардохт
    (``invoice IS NULL``) низ пули воқеан гирифташуда аст ва ҳисобнома надорад.

    ``totals.outstanding`` — Σ(``total − amount_paid``) аз рӯи ҳисобномаҳои
    ``open``/``past_due``. Ин ``invoiced − paid`` НЕСТ ва набояд бошад:
    пешпардохт ҳарду тарафро номутаносиб мекунад ва «қарзи манфӣ» месохт.

    ``open_invoices``/``overdue_invoices`` — ``{count, amount}``;
    «мӯҳлатгузашта» = ``status == past_due`` Ё ``open`` бо ``due_date <
    имрӯз`` (ҳамон таърифи панели платформа — гузариши ҳолатро задачаи
    шабона мекунад).

    ``last_payment_at`` — ``received_at``-и охирин пардохти муваффақ.
    """
    subscription = Subscription.objects.for_company(company).select_related("plan").first()

    invoices = BillingInvoice.objects.for_company(company)
    counted = invoices.exclude(status__in=(InvoiceStatus.DRAFT, InvoiceStatus.VOID))
    invoiced_total = _money(counted.aggregate(total=Sum("total"))["total"])

    payments = BillingPayment.objects.for_company(company).filter(status=PaymentStatus.SUCCEEDED)
    paid_total = _money(payments.aggregate(total=Sum("amount"))["total"])
    last_payment = payments.order_by("-received_at", "-created_at").first()

    open_invoices = list(invoices.filter(status__in=OPEN_STATUSES))
    today = timezone.localdate()
    overdue = [
        invoice
        for invoice in open_invoices
        if invoice.status == InvoiceStatus.PAST_DUE
        or (invoice.due_date is not None and invoice.due_date < today)
    ]
    outstanding = _money(sum((invoice.amount_due for invoice in open_invoices), Decimal("0.00")))

    recent = list(invoices.order_by("-issued_at", "-created_at")[:RECENT_INVOICE_LIMIT])

    return {
        "currency": _currency(company, recent),
        "subscription": {
            "plan_code": subscription.plan_code if subscription else "",
            "plan_name": (
                getattr(subscription.plan, "name", "") if subscription and subscription.plan else ""
            ),
            "status": subscription.status if subscription else "",
            "is_active": bool(subscription and subscription.is_active),
            "current_period_end": subscription.current_period_end if subscription else None,
            "cancel_at_period_end": bool(subscription and subscription.cancel_at_period_end),
            "trial_ends_at": subscription.trial_ends_at if subscription else None,
        },
        "totals": {
            "invoiced": invoiced_total,
            "paid": paid_total,
            "outstanding": outstanding,
        },
        "open_invoices": {
            "count": len(open_invoices),
            "amount": _money(
                sum((invoice.amount_due for invoice in open_invoices), Decimal("0.00"))
            ),
        },
        "overdue_invoices": {
            "count": len(overdue),
            "amount": _money(sum((invoice.amount_due for invoice in overdue), Decimal("0.00"))),
        },
        "last_payment_at": getattr(last_payment, "received_at", None),
        "invoices": [
            {
                "id": invoice.pk,
                "number": invoice.number,
                "plan_code": invoice.plan_code,
                "period_start": invoice.period_start,
                "period_end": invoice.period_end,
                "total": invoice.total,
                "amount_paid": invoice.amount_paid,
                "amount_due": invoice.amount_due,
                "currency": invoice.currency,
                "status": invoice.status,
                "issued_at": invoice.issued_at,
                "due_date": invoice.due_date,
                "paid_at": invoice.paid_at,
            }
            for invoice in recent
        ],
        "generated_at": timezone.now(),
    }


def _currency(company, invoices: list[BillingInvoice]) -> str:
    """Валютаи ҷамъбаст: аз ҳисобномаи охирин, вагарна аз профил, вагарна TJS.

    Ҷамъбаст ЯК валюта дорад ва ин соддагӣ қасдан аст: ширкат ҳисобномаҳои
    худро дар як валюта мегирад (``BillingProfile.currency``). Агар рӯзе
    омехта пайдо шавад, ин ҷо бояд ба тақсими валютаӣ табдил ёбад — ва маҳз
    ҳамин эзоҳ он лаҳзаро намоён мекунад.
    """
    if invoices:
        return invoices[0].currency
    from .models_billing import BillingProfile

    profile = BillingProfile.objects.for_company(company).first()
    return getattr(profile, "currency", "") or "TJS"


def has_open_invoices(company) -> bool:
    """Ёвари хониш барои баннери UI — як дархости ``EXISTS``."""
    return BillingInvoice.objects.for_company(company).filter(Q(status__in=OPEN_STATUSES)).exists()
