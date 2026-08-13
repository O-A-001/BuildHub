"""Метрикаҳои панели платформа: ширкатҳо, обунаҳо, MRR/ARR ва истифода (§16, §21).

*** ЧАРО ҲАМА ҶО ``all_objects`` ***

Ин ягона апп аст, ки ҚАСДАН cross-tenant кор мекунад. Дар ҳамаи модулҳои
дигар ``for_company(request.company)`` қоидаи ҳатмист, вале ин ҷо худи саволи
корбар «ҳамаи ширкатҳо чӣ ҳол доранд?» аст. Барои он ки ин истисно дар review
намоён бошад, ҳар queryset ``all_objects``-ро ОШКОРО менависад ва ҳеҷ ҷо
``objects``-и пешфарз истифода намешавад — хонанда фавран мебинад, ки филтри
tenant НЕСТ ва ин қасдан аст.

``.alive()`` бошад ҳамеша ҳаст: сатри soft-delete-шуда дар ҳисоботи молиявӣ
набояд бошад, вагарна MRR аз рӯи муштариёни рафта ҳисоб мешуд.
"""

from __future__ import annotations

from datetime import timedelta
from decimal import ROUND_HALF_UP, Decimal

from django.db.models import Count, Q, Sum
from django.utils import timezone

from apps.companies.models import Company
from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.subscriptions.models import BillingPeriod, Subscription

#: Дақиқии пул дар тамоми лоиҳа — ``Decimal(16, 2)``.
MONEY_QUANT = Decimal("0.01")

#: Моҳҳо дар як сол. Константа қасдан номдор аст: маҳз ҳамин рақам фарқи
#: MRR-и дуруст ва MRR-и дувоздаҳкарата аст (ниг. ``monthly_recurring_revenue``).
MONTHS_PER_YEAR = 12

#: Ҳолатҳое, ки ба MRR дохил мешаванд.
#:
#: 【ЧАРО ``trial`` НЕСТ】Trial даромад НЕСТ — ҳанӯз ҳеҷ пуле ваъда нашудааст.
#: Гузоштани он ба MRR рақами платформаро дар ҳафтаи аввали ҳар кампания
#: сунъӣ дучанд мекард ва ҳисоботи churn маъно гум мекард.
#:
#: 【ЧАРО ``past_due`` НЕСТ】«Пул наомад» ҳолати воқеии нагирифтани маблағ
#: аст. ``grace_period`` бошад ҳаст: он давраи ошкорои имтиёзист, ки шартнома
#: ҳанӯз амал мекунад.
MRR_STATUSES: tuple[str, ...] = (
    Subscription.Status.ACTIVE,
    Subscription.Status.GRACE_PERIOD,
)

#: «Ширкати нав» — дар чанд рӯзи охир сохта шуда.
NEW_COMPANY_WINDOW_DAYS = 30


def _money(value: Decimal | int | float | None) -> Decimal:
    """Ҳар қиматро ба ``Decimal`` бо ду рақами баъди вергул мебарад."""
    if value is None:
        return Decimal("0.00")
    return Decimal(value).quantize(MONEY_QUANT, rounding=ROUND_HALF_UP)


def subscription_monthly_amount(subscription: Subscription) -> Decimal:
    """Ҳиссаи ЯК обуна ба MRR.

    ФОРМУЛА (§21)::

        billing_period == "annual"  →  annual_price / 12
        billing_period == "monthly" →  monthly_price

    *** ЧАРО ПЛАНИ СОЛОНА ТАҚСИМ МЕШАВАД ***

    MRR маънои «даромади МОҲОНАИ такроршаванда»-ро дорад. Агар шартномаи
    солона пурра ба MRR меомад, як муштарии солона ба дувоздаҳ муштарии
    моҳона баробар мешуд ва ҳар рақами дар асоси MRR сохташуда (ARR, LTV,
    churn дар пул) дувоздаҳ маротиба хато медод. Тақсим ба 12 маҳз ҳамин
    хаторо мебандад ва тести ошкор рақами дақиқро месанҷад.

    Гирдкунӣ ба сатҳи ҲАР обуна татбиқ мешавад, на ба ҷамъи охирин: вагарна
    ҷамъи Decimal-ҳои бо думи дароз (масалан 1200/12) байни база ва ҳисобот
    фарқ мекард.
    """
    plan = subscription.plan
    if plan is None:
        return Decimal("0.00")
    if plan.billing_period == BillingPeriod.ANNUAL:
        return _money(Decimal(plan.annual_price) / Decimal(MONTHS_PER_YEAR))
    return _money(Decimal(plan.monthly_price))


def monthly_recurring_revenue() -> Decimal:
    """MRR-и тамоми платформа — ҷамъи ҳиссаи ҳар обунаи пулакии зинда."""
    subscriptions = (
        Subscription.all_objects.alive()
        .filter(status__in=MRR_STATUSES, plan__isnull=False)
        .select_related("plan")
    )
    total = sum((subscription_monthly_amount(s) for s in subscriptions), Decimal("0.00"))
    return _money(total)


def annual_recurring_revenue(mrr: Decimal | None = None) -> Decimal:
    """ARR = MRR × 12. Ҳамеша аз MRR ҳисоб мешавад, на аз нархи солона.

    Ду роҳи ҳисоб (ҷамъи нархи солона ё MRR×12) дар ҳолати омехтаи планҳо
    натиҷаи гуногун медиҳанд; як манбаъ интихоб шуд, то ҳисоботи платформа
    ҳеҷ гоҳ бо худаш баҳс накунад.
    """
    base = monthly_recurring_revenue() if mrr is None else _money(mrr)
    return _money(base * Decimal(MONTHS_PER_YEAR))


def company_counters() -> dict[str, int]:
    """Шумориши ширкатҳо аз рӯи ҳолат — дар ЯК дархости база."""
    aggregate = Company.all_objects.alive().aggregate(
        total=Count("id"),
        active=Count("id", filter=Q(status=Company.Status.ACTIVE)),
        suspended=Count("id", filter=Q(status=Company.Status.SUSPENDED)),
        pending=Count("id", filter=Q(status=Company.Status.PENDING)),
        archived=Count("id", filter=Q(status=Company.Status.ARCHIVED)),
    )
    return {key: int(value or 0) for key, value in aggregate.items()}


def subscription_counters() -> dict[str, int]:
    """Шумориши обунаҳо аз рӯи ҳолат."""
    aggregate = Subscription.all_objects.alive().aggregate(
        total=Count("id"),
        active=Count("id", filter=Q(status=Subscription.Status.ACTIVE)),
        trial=Count("id", filter=Q(status=Subscription.Status.TRIAL)),
        past_due=Count("id", filter=Q(status=Subscription.Status.PAST_DUE)),
        grace_period=Count("id", filter=Q(status=Subscription.Status.GRACE_PERIOD)),
        cancelled=Count("id", filter=Q(status=Subscription.Status.CANCELLED)),
        expired=Count("id", filter=Q(status=Subscription.Status.EXPIRED)),
    )
    return {key: int(value or 0) for key, value in aggregate.items()}


def storage_bytes_total() -> int:
    """Ҳаҷми умумии захира (байт) — танҳо файлҳои воқеан мавҷуд."""
    aggregate = (
        FileObject.all_objects.alive()
        .filter(status__in=(FileObject.Status.UPLOADED, FileObject.Status.READY))
        .aggregate(total=Sum("size"))
    )
    return int(aggregate["total"] or 0)


def active_user_count() -> int:
    """Корбарони дорои ақаллан ЯК узвияти фаъол (бе такрор)."""
    return (
        Membership.all_objects.alive()
        .filter(status=Membership.Status.ACTIVE)
        .values("user_id")
        .distinct()
        .count()
    )


def new_company_count(days: int = NEW_COMPANY_WINDOW_DAYS) -> int:
    since = timezone.now() - timedelta(days=days)
    return Company.all_objects.alive().filter(created_at__gte=since).count()


def dashboard_snapshot() -> dict:
    """Ҳамаи метрикаҳои саҳифаи асосии платформа дар як сохтор."""
    companies = company_counters()
    subscriptions = subscription_counters()
    mrr = monthly_recurring_revenue()
    return {
        "companies": companies,
        "subscriptions": subscriptions,
        "mrr": mrr,
        "arr": annual_recurring_revenue(mrr),
        "currency": "TJS",
        "new_companies_30d": new_company_count(),
        "active_users": active_user_count(),
        "storage_bytes": storage_bytes_total(),
        "generated_at": timezone.now(),
    }
