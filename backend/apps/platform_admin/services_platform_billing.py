"""Биллинги ПЛАТФОРМА аз назари оператор — рӯйхатҳо ва ҷамъбаст (Phase 11.19).

*** ЧАРО ҲАМА ҶО ``all_objects`` ВА ЧАРО ИН БЕХАТАР АСТ ***

Ҳамон истиснои ошкори ``services_dashboard``: ин ягона апп аст, ки ҚАСДАН
cross-tenant кор мекунад ва ҳар queryset ``all_objects``-ро ОШКОРО менависад,
то дар review намоён бошад, ки филтри tenant НЕСТ. Дарвозаи он
``platform.billing_manage`` аст ва он танҳо ба ду нақш (``super_admin``,
``billing``) дода мешавад.

``.alive()`` ҳамеша ҳаст: сатри soft-delete-шуда дар ҳисоботи молиявӣ набояд
бошад, вагарна MRR аз рӯи муштариёни рафта ҳисоб мешуд.

*** ЧАРО MRR АЗ ``services_dashboard`` ГИРИФТА МЕШАВАД, НА АЗ НАВ НАВИШТА ***

Панел ду ҷои гуногун дорад, ки MRR нишон медиҳанд: саҳифаи асосӣ
(``/platform/dashboard/``) ва саҳифаи биллинг (``/platform/billing/summary/``).
Нусхаи дуюми формула ҳатман рӯзе аз аввал ҷудо мешуд — ва оператор ду рақами
гуногунро дар як панел медид, бе ҳеҷ роҳи фаҳмидани он ки кадомаш дуруст аст.
Аз ин рӯ ин модул ``subscription_monthly_amount``/``monthly_recurring_revenue``
-и ҳамон модулро даъват мекунад ва формулаи худро НАДОРАД.

*** ТАЪРИФИ ДАҚИҚИ ҲАР МЕТРИКА — дар ``billing_summary`` ***

Ҳар рақами ин ҷо як таърифи ЯГОНА дорад ва он дар docstring-и
``billing_summary`` навишта шудааст. Ин ҳуҷҷат нест — қарордод аст: тестҳо
маҳз ҳамон таърифҳоро бо рақами дақиқ месанҷанд.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal
from typing import Any

from django.db.models import Count, DecimalField, F, Q, QuerySet, Sum, Value
from django.db.models.functions import Coalesce
from django.utils import timezone
from django.utils.dateparse import parse_date, parse_datetime

from apps.common.utils.money import to_money
from apps.subscriptions.models import Subscription, SubscriptionEvent
from apps.subscriptions.models_billing import (
    BillingInvoice,
    BillingPayment,
    InvoiceStatus,
    PaymentStatus,
)

from .services_dashboard import (
    MONTHS_PER_YEAR,
    MRR_STATUSES,
    monthly_recurring_revenue,
    subscription_monthly_amount,
)

__all__ = [
    "TRIAL_ENDING_WINDOW_DAYS",
    "billing_summary",
    "invoice_queryset",
    "invoice_rows",
    "overdue_invoice_condition",
    "payment_queryset",
    "payment_rows",
    "subscription_queryset",
    "subscription_rows",
]

#: «Trial-и наздик ба хотима» — чанд рӯзи оянда (§21).
TRIAL_ENDING_WINDOW_DAYS = 7

#: Ҳолатҳои ҳисобномае, ки ҳанӯз пул интизоранд. ``draft`` НЕСТ: он ба
#: муштарӣ бароварда нашудааст ва қарзи ӯ ҳисоб намешавад.
OPEN_INVOICE_STATUSES: tuple[str, ...] = (InvoiceStatus.OPEN, InvoiceStatus.PAST_DUE)

#: Ҳодисаҳое, ки churn-ро месозанд. ``cancelled`` қарори КОРБАР аст,
#: ``expired`` натиҷаи гузаштани вақт — ҳарду муштарии рафтаанд, вале дар
#: ҳисоботи амиқтар ҷудо хонда мешаванд (``SubscriptionEvent.event_type``).
CHURN_EVENTS: tuple[str, ...] = (
    SubscriptionEvent.EventType.CANCELLED,
    SubscriptionEvent.EventType.EXPIRED,
)

#: Навъи ошкори натиҷаи ``Sum``/``Coalesce``. Бе он PostgreSQL/SQLite барои
#: ифодаи ``F("total") − F("amount_paid")`` навъи худро тахмин мезад ва
#: натиҷа метавонист ``float`` шавад — маҳз он чи ``money.py`` манъ мекунад.
_MONEY_FIELD: DecimalField = DecimalField(max_digits=16, decimal_places=2)


def _money(value: Decimal | int | None) -> Decimal:
    """``Decimal(16, 2)`` бо коркарди ``None`` — ҳамон қарордоди ``to_money``."""
    return to_money(0) if value is None else to_money(value)


# =============================================================================
# Ёрирасонҳои филтр
# =============================================================================
def _as_bool(raw: Any) -> bool | None:
    if raw is None or raw == "":
        return None
    if isinstance(raw, bool):
        return raw
    return str(raw).strip().lower() in ("1", "true", "yes", "on")


def _parse_moment(raw: str | None, *, end_of_day: bool = False) -> dt.datetime | None:
    """``2026-01-01`` ё ``2026-01-01T10:00:00Z`` — ҳарду шакл.

    *** ЧАРО ВАҚТИ МАҲАЛЛӢ, НА UTC ***

    Оператор дар консол САНА менависад ва ҳамон санаро дар сутуни
    ``issued_at`` мебинад — он ҷо сана бо вақти маҳаллии платформа
    (``settings.TIME_ZONE``) нишон дода мешавад. Марзи UTC ин ду рақамро
    ба ҳам номувофиқ мекард: дар Душанбе (+05) ҳисобномаи соати 01:00-и
    маҳаллӣ дар UTC ҳанӯз рӯзи гузашта аст, ва филтри «аз имрӯз» онро
    гум мекард.

    *** ЧАРО ``end_of_day`` ***

    Барои марзи БОЛОӢ сана маънои «то охири ҳамон рӯз»-ро дорад.
    ``time.min`` ҳисобномаҳои худи ҳамон рӯзро истисно мекард — хатои
    классикии off-by-one, ки танҳо баъд аз нимишаб намоён мешавад.

    ``datetime``-и наиви (бе минтақа) низ ба минтақаи ҷорӣ баста мешавад,
    вагарна Django ``RuntimeWarning`` медиҳад ва муқоисаро худсарона
    тафсир мекунад.
    """
    if not raw:
        return None
    parsed = parse_datetime(raw)
    if parsed is not None:
        if timezone.is_naive(parsed):
            return timezone.make_aware(parsed)
        return parsed
    day = parse_date(raw)
    if day is None:
        return None
    moment = dt.datetime.combine(day, dt.time.max if end_of_day else dt.time.min)
    return timezone.make_aware(moment)


def _sum_money(queryset: QuerySet, expression) -> Decimal:
    """``Sum``-и пулӣ, ки ҳеҷ гоҳ ``None`` намедиҳад."""
    total = queryset.aggregate(
        total=Coalesce(
            Sum(expression, output_field=_MONEY_FIELD),
            Value(Decimal("0.00")),
            output_field=_MONEY_FIELD,
        )
    )["total"]
    return _money(total)


# =============================================================================
# 1. Обунаҳо
# =============================================================================
def subscription_queryset(params: dict[str, Any] | None = None) -> QuerySet:
    """Ҳамаи обунаҳои платформа бо филтрҳои §21.

    Филтрҳо: ``status``, ``plan_code``, ``trial``, ``past_due``, ``company``,
    ``q`` (ном/slug-и ширкат).
    """
    params = params or {}
    queryset: QuerySet = (
        Subscription.all_objects.alive().select_related("plan", "company").order_by("-created_at")
    )

    status = (params.get("status") or "").strip()
    if status:
        queryset = queryset.filter(status=status)

    plan_code = (params.get("plan_code") or params.get("plan") or "").strip()
    if plan_code:
        queryset = queryset.filter(plan_code=plan_code)

    trial = _as_bool(params.get("trial"))
    if trial is not None:
        condition = Q(status=Subscription.Status.TRIAL)
        queryset = queryset.filter(condition) if trial else queryset.exclude(condition)

    past_due = _as_bool(params.get("past_due"))
    if past_due is not None:
        # ``past_due`` ва ``grace_period`` ҳарду «пул наомад»-ро мегӯянд, вале
        # ``grace_period`` дастрасиро нигоҳ медорад. Оператори биллинг ҳардуро
        # дар як рӯйхат мехоҳад — вагарна ширкати дар давраи имтиёзӣ буда аз
        # назар мемонд, дар ҳоле ки маҳз ӯ занги ёдрасонӣ мехоҳад.
        condition = Q(status__in=(Subscription.Status.PAST_DUE, Subscription.Status.GRACE_PERIOD))
        queryset = queryset.filter(condition) if past_due else queryset.exclude(condition)

    company = (params.get("company") or "").strip()
    if company:
        queryset = queryset.filter(company_id=company)

    search = (params.get("q") or params.get("search") or "").strip()
    if search:
        queryset = queryset.filter(
            Q(company__name__icontains=search) | Q(company__slug__icontains=search)
        )
    return queryset


def subscription_rows(subscriptions) -> list[dict]:
    """Сатрҳо бо ҳиссаи MRR-и ҲАР обуна.

    ``mrr`` ин ҷо ҳамон формулаи ``services_dashboard`` аст ва барои обунаи
    ғайрипулакӣ (trial, cancelled) ``0.00`` мешавад — то ҷамъи сутун бо
    рақами ``billing/summary`` рост ояд.
    """
    rows = []
    for subscription in subscriptions:
        contributes = subscription.status in MRR_STATUSES and subscription.plan_id is not None
        rows.append(
            {
                "id": subscription.pk,
                "company_id": subscription.company_id,
                "company_name": getattr(subscription.company, "name", ""),
                "company_slug": getattr(subscription.company, "slug", ""),
                "plan_code": subscription.plan_code,
                "plan_name": getattr(subscription.plan, "name", "") if subscription.plan else "",
                "billing_period": (
                    getattr(subscription.plan, "billing_period", "") if subscription.plan else ""
                ),
                "status": subscription.status,
                "is_trial": subscription.is_trial,
                "trial_ends_at": subscription.trial_ends_at,
                "current_period_end": subscription.current_period_end,
                "cancel_at_period_end": subscription.cancel_at_period_end,
                "grace_until": subscription.grace_until,
                "mrr": (
                    subscription_monthly_amount(subscription) if contributes else Decimal("0.00")
                ),
                # ``row_version`` барои ``expected_version``-и иваз кардани
                # план лозим аст (Phase 17.2). Бе он мизоҷ маҷбур мешуд ё
                # версияро тахмин кунад, ё дархости дуюм фиристад — ва ҳарду
                # роҳ optimistic locking-ро аз маъно холӣ мекарданд.
                "row_version": int(getattr(subscription, "row_version", 0) or 0),
                "created_at": subscription.created_at,
            }
        )
    return rows


# =============================================================================
# 2. Ҳисобномаҳо
# =============================================================================
def invoice_queryset(params: dict[str, Any] | None = None) -> QuerySet:
    """Ҳисобномаҳои ПЛАТФОРМА бо филтрҳои §21.

    Филтрҳо: ``status``, ``currency``, ``company``, ``issued_from``,
    ``issued_to``, ``overdue`` ва ``q`` (рақами ҳисобнома).
    """
    params = params or {}
    queryset: QuerySet = (
        BillingInvoice.all_objects.alive()
        .select_related("company")
        .order_by("-issued_at", "-created_at")
    )

    status = (params.get("status") or "").strip()
    if status:
        queryset = queryset.filter(status=status)

    currency = (params.get("currency") or "").strip()
    if currency:
        queryset = queryset.filter(currency=currency.upper())

    company = (params.get("company") or "").strip()
    if company:
        queryset = queryset.filter(company_id=company)

    issued_from = _parse_moment(params.get("issued_from"))
    if issued_from is not None:
        queryset = queryset.filter(issued_at__gte=issued_from)
    issued_to = _parse_moment(params.get("issued_to"), end_of_day=True)
    if issued_to is not None:
        queryset = queryset.filter(issued_at__lte=issued_to)

    overdue = _as_bool(params.get("overdue"))
    if overdue is not None:
        condition = overdue_invoice_condition()
        queryset = queryset.filter(condition) if overdue else queryset.exclude(condition)

    search = (params.get("q") or params.get("search") or "").strip()
    if search:
        queryset = queryset.filter(Q(number__icontains=search) | Q(company__name__icontains=search))
    return queryset


def overdue_invoice_condition(today: dt.date | None = None) -> Q:
    """«Мӯҳлатгузашта» — ТАЪРИФИ ЯГОНАИ ин калима дар тамоми апп.

    Ду шарт бо `ё`: ё ҳолати ошкори ``past_due``, ё ҳисобномаи ҲАНӮЗ кушода,
    ки санаи пардохти он гузаштааст. Шарти дуюм ҳатмист, зеро гузариши
    ``open → past_due``-ро задачаи ШАБОНА мекунад: бе он ҳисобномаи дирӯз
    мӯҳлаташ гузашта то субҳи оянда «муқаррарӣ» менамуд ва оператор онро
    намедид.
    """
    day = today or timezone.now().date()
    return Q(status=InvoiceStatus.PAST_DUE) | Q(
        status=InvoiceStatus.OPEN, due_date__isnull=False, due_date__lt=day
    )


def invoice_rows(invoices) -> list[dict]:
    return [
        {
            "id": invoice.pk,
            "number": invoice.number,
            "company_id": invoice.company_id,
            "company_name": getattr(invoice.company, "name", ""),
            "plan_code": invoice.plan_code,
            "period_start": invoice.period_start,
            "period_end": invoice.period_end,
            "subtotal": invoice.subtotal,
            "discount": invoice.discount,
            "tax": invoice.tax,
            "total": invoice.total,
            "amount_paid": invoice.amount_paid,
            "amount_due": invoice.amount_due,
            "currency": invoice.currency,
            "status": invoice.status,
            "issued_at": invoice.issued_at,
            "due_date": invoice.due_date,
            "paid_at": invoice.paid_at,
            "created_at": invoice.created_at,
        }
        for invoice in invoices
    ]


# =============================================================================
# 3. Пардохтҳо
# =============================================================================
def payment_queryset(params: dict[str, Any] | None = None) -> QuerySet:
    """Пардохтҳо бо филтрҳои ``status``, ``provider``, ``company``, ``currency``."""
    params = params or {}
    queryset: QuerySet = (
        BillingPayment.all_objects.alive()
        .select_related("company", "invoice")
        .order_by("-received_at", "-created_at")
    )

    status = (params.get("status") or "").strip()
    if status:
        queryset = queryset.filter(status=status)

    provider = (params.get("provider") or "").strip()
    if provider:
        queryset = queryset.filter(provider=provider)

    company = (params.get("company") or "").strip()
    if company:
        queryset = queryset.filter(company_id=company)

    currency = (params.get("currency") or "").strip()
    if currency:
        queryset = queryset.filter(currency=currency.upper())

    received_from = _parse_moment(params.get("received_from"))
    if received_from is not None:
        queryset = queryset.filter(received_at__gte=received_from)
    received_to = _parse_moment(params.get("received_to"), end_of_day=True)
    if received_to is not None:
        queryset = queryset.filter(received_at__lte=received_to)
    return queryset


def payment_rows(payments) -> list[dict]:
    return [
        {
            "id": payment.pk,
            "company_id": payment.company_id,
            "company_name": getattr(payment.company, "name", ""),
            "invoice_id": payment.invoice_id,
            "invoice_number": getattr(payment.invoice, "number", "") if payment.invoice else "",
            "provider": payment.provider,
            "external_id": payment.external_id,
            "amount": payment.amount,
            "currency": payment.currency,
            "status": payment.status,
            "received_at": payment.received_at,
            "reference": payment.reference,
            "failure_reason": payment.failure_reason,
            "created_at": payment.created_at,
        }
        for payment in payments
    ]


# =============================================================================
# 4. Ҷамъбасти биллинг (§21)
# =============================================================================
def current_month_bounds(moment: dt.datetime | None = None) -> tuple[dt.datetime, dt.datetime]:
    """``[оғози моҳи ҷорӣ, оғози моҳи оянда)`` — фосилаи НИМКУШОДА.

    *** ЧАРО ИН ҶО ``company_localdate`` ИСТИФОДА НАМЕШАВАД ***

    ``apps/subscriptions/company_time.py`` (§33) ба саволи «имрӯз кадом рӯз
    аст барои ИН ШИРКАТ?» ҷавоб медиҳад ва он барои задачаи биллинг ҳатмист:
    он ҷо қарор ба як муштарии мушаххас дахл дорад. Ҷамъбасти ПЛАТФОРМА
    баръакс — як рақами ЯГОНА барои ҳамаи муштариён аст ва «моҳи ҷорӣ» бояд
    барои ҳама ЯК фосила бошад, вагарна ҷамъ бо худаш баҳс мекард (ширкати
    зеландӣ ва амрикоӣ ду марзи гуногун медоданд ва як пардохт метавонист ба
    ду моҳ афтад ё ба ҳеҷ кадом). Дафтари МО дар минтақаи МО баста мешавад.
    """
    now = moment or timezone.now()
    start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    if start.month == 12:
        end = start.replace(year=start.year + 1, month=1)
    else:
        end = start.replace(month=start.month + 1)
    return start, end


def billing_summary(moment: dt.datetime | None = None) -> dict[str, Any]:
    """Ҷамъбасти §21 — ТАЪРИФИ ДАҚИҚИ ҲАР РАҚАМ.

    Ҳамаи маблағҳо ``Decimal(16, 2)`` мебошанд ва дар JSON ҳамчун САТР
    мераванд (``DecimalField``-и DRF) — ҳеҷ ҷо ``float``.

    ``mrr`` — «даромади моҳонаи такроршаванда»::

        Σ по обунаҳо, ки:
            subscription.status ∈ {active, grace_period}   ва   plan IS NOT NULL
        ҳиссаи ҳар обуна:
            plan.billing_period == "annual"   →  plan.annual_price / 12
            plan.billing_period == "monthly"  →  plan.monthly_price

    ``trial`` ва ``past_due`` ҚАСДАН НЕСТАНД: trial ҳанӯз ҳеҷ пуле ваъда
    накардааст ва ҳисоби платформаро дар ҳафтаи аввали ҳар кампания сунъӣ
    дучанд мекард; ``past_due`` ҳолати ВОҚЕИИ нагирифтани пул аст.
    ``grace_period`` ҲАСТ: он давраи ошкорои имтиёзист, ки шартнома ҳанӯз
    амал мекунад ва дастрасӣ кор мекунад (ниг. ``Subscription.is_active``).
    Плани солона ҳатман ба 12 тақсим мешавад — вагарна як муштарии солона ба
    дувоздаҳ муштарии моҳона баробар мешуд. Гирдкунӣ ба сатҳи ҲАР обуна.

    ``arr`` — ``mrr × 12``. ҲАМЕША аз MRR, на аз ҷамъи нархи солона: ду роҳи
    ҳисоб дар планҳои омехта натиҷаи гуногун медиҳанд.

    ``active_subscriptions`` — шумораи обунаҳои ``status == active``.
    Ин рақам аз маҷмӯи MRR ФАРҚ мекунад (он ``grace_period``-ро низ мегирад)
    ва ин қасдан аст: «чанд муштарии солим дорем» ва «чанд пул интизорем» ду
    саволи гуногунанд.

    ``trials_ending`` — обунаҳои ``status == trial``, ки ``trial_ends_at``-и
    онҳо дар фосилаи ``[ҳозир, ҳозир + 7 рӯз)`` аст. Trial-и АЛЛАКАЙ
    гузашта дохил намешавад: он кори задачаи ``expire_trials`` аст, на
    рӯйхати «занг задан лозим».

    ``overdue_invoices`` — ``{count, amount}``. Ҳисобнома «мӯҳлатгузашта» аст,
    агар ``status == past_due`` бошад, Ё ``status == open`` ва ``due_date``-и
    он аз имрӯз хурдтар бошад (гузариши ҳолатро задачаи шабона мекунад —
    ниг. ``overdue_invoice_condition``). ``amount`` ҷамъи БОҚИМОНДА аст
    (``total − amount_paid``), на ҷамъи ``total``: қисман пардохтшуда танҳо
    боқимондаи худро қарз аст.

    ``paid_this_month`` — ``{count, amount}`` аз ҷадвали ПАРДОХТ
    (``status == succeeded``, ``received_at ∈ [оғози моҳ, оғози моҳи оянда)``).
    Маҳз пардохт, на ҳисобнома: савол «ин моҳ чанд пул ГИРИФТЕМ» аст, ва
    ҳисобномаи моҳи гузашта, ки имрӯз пардохт шуд, ба ҳамин моҳ тааллуқ дорад.

    ``churn_count`` — шумораи обунаҳои ЯГОНА, ки дар ҳамон фосила ҳодисаи
    ``cancelled`` ё ``expired`` гирифтаанд (аз ``SubscriptionEvent``, на аз
    ``status``-и ҷорӣ). Аз рӯи ``status`` шумурдан ҳамаи бекоркуниҳои
    таърихиро ҳар моҳ аз нав мешумурд.

    ``plan_distribution`` — ``[{plan_code, plan_name, count, mrr}]`` барои
    обунаҳое, ки ба MRR дохил мешаванд. Ҷамъи ``mrr``-и сутун бо рақами
    умумии ``mrr`` баробар аст — ҳамин ҳамоҳангӣ тест дорад.
    """
    now = moment or timezone.now()
    period_start, period_end = current_month_bounds(now)

    live = Subscription.all_objects.alive()

    mrr = monthly_recurring_revenue()
    arr = _money(mrr * Decimal(MONTHS_PER_YEAR))

    active_subscriptions = live.filter(status=Subscription.Status.ACTIVE).count()

    trials_ending = live.filter(
        status=Subscription.Status.TRIAL,
        trial_ends_at__gte=now,
        trial_ends_at__lt=now + dt.timedelta(days=TRIAL_ENDING_WINDOW_DAYS),
    ).count()

    overdue = BillingInvoice.all_objects.alive().filter(overdue_invoice_condition(now.date()))
    overdue_amount = _sum_money(overdue, F("total") - F("amount_paid"))

    paid = BillingPayment.all_objects.alive().filter(
        status=PaymentStatus.SUCCEEDED,
        received_at__gte=period_start,
        received_at__lt=period_end,
    )
    paid_amount = _sum_money(paid, F("amount"))

    churn_count = (
        SubscriptionEvent.all_objects.alive()
        .filter(
            event_type__in=CHURN_EVENTS,
            created_at__gte=period_start,
            created_at__lt=period_end,
        )
        # ``order_by()``-и холӣ ҲАТМИСТ: ``SubscriptionEvent.Meta.ordering``
        # ``-created_at`` аст ва он дар PostgreSQL ба ``SELECT DISTINCT``
        # ҳамроҳ мешуд — яъне ду ҳодисаи як обуна ду сатри «ягона» медоданд.
        .order_by()
        .values("subscription_id")
        .distinct()
        .count()
    )

    return {
        "mrr": mrr,
        "arr": arr,
        "currency": "TJS",
        "active_subscriptions": int(active_subscriptions),
        "trials_ending": int(trials_ending),
        "trials_ending_window_days": TRIAL_ENDING_WINDOW_DAYS,
        "overdue_invoices": {"count": int(overdue.count()), "amount": overdue_amount},
        "paid_this_month": {"count": int(paid.count()), "amount": paid_amount},
        "churn_count": int(churn_count),
        "plan_distribution": plan_distribution(),
        "period_start": period_start,
        "period_end": period_end,
        "generated_at": now,
    }


def plan_distribution() -> list[dict]:
    """Тақсими обунаҳои ПУЛАКӢ аз рӯи план + ҳиссаи MRR-и ҳар план.

    Ду дархост: як ``GROUP BY`` барои шумориш ва як хониши обунаҳо барои
    ҷамъи MRR. Ҳисоби MRR дар Python иҷро мешавад, зеро формулаи он
    (``annual/12`` ё ``monthly``) шартӣ аст ва такрори он дар SQL нусхаи
    дуюми қоидаи молиявӣ месохт — маҳз ҳамон чиз, ки docstring-и модул манъ
    мекунад.
    """
    subscriptions = list(
        Subscription.all_objects.alive()
        .filter(status__in=MRR_STATUSES, plan__isnull=False)
        .select_related("plan")
    )
    buckets: dict[str, dict] = {}
    for subscription in subscriptions:
        plan = subscription.plan
        key = subscription.plan_code or (plan.code if plan else "")
        bucket = buckets.setdefault(
            key,
            {
                "plan_code": key,
                "plan_name": plan.name if plan else "",
                "count": 0,
                "mrr": Decimal("0.00"),
            },
        )
        bucket["count"] += 1
        bucket["mrr"] = _money(bucket["mrr"] + subscription_monthly_amount(subscription))
    return sorted(buckets.values(), key=lambda row: (-row["count"], row["plan_code"]))


def subscription_status_counts() -> dict[str, int]:
    """Шумориши обунаҳо аз рӯи ҳолат — барои сарлавҳаи рӯйхат."""
    rows = (
        Subscription.all_objects.alive()
        .values("status")
        .annotate(total=Count("id"))
        .order_by("status")
    )
    return {row["status"]: int(row["total"]) for row in rows}
