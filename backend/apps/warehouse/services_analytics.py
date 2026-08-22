"""Муҳаррики analytics-и модули анбор (Phase 6.9).

Ҳамон қарордоди ``apps/procurement/services_analytics.py`` (ва Phase 5):
функсияҳои холис, ҳама чиз aggregate, ``Decimal`` ҳамчун сатр, давраи
пешфарз нест, кэш танҳо барои ``stock`` (сарлавҳаи dashboard-и анбор) бо
TTL-и муштараки ``CONSTRUCTION_ANALYTICS_CACHE_TTL``.

*** ЧАРО «LOW STOCK» ДАР СATҲИ МАВОД, НА SLOT ***

Баланс дар ``StockItem`` аз рӯи (анбор, ҷойгир, партия, силсила) пора-пора
аст; «кам шуд» саволи МАВОД аст. Бинобар ин аввал ``GROUP BY material`` бо
``Sum(quantity_on_hand)`` меравад ва муқоиса бо ``reorder_level`` дар
``HAVING`` (филтр болои annotation) — на дар Python ва на дар ҳар slot.
"""

from __future__ import annotations

import datetime as dt
import hashlib
from dataclasses import dataclass
from decimal import Decimal
from typing import Any

from django.conf import settings as django_settings
from django.core.cache import cache
from django.db.models import Count, DecimalField, Exists, F, OuterRef, Q, Sum
from django.db.models.functions import TruncDate, TruncMonth
from django.utils import timezone

from apps.permissions.services import authz

from .models_issues import MaterialConsumption, MaterialConsumptionLine
from .models_stock import (
    StockBatch,
    StockCount,
    StockItem,
    StockMovement,
    StockMovementLine,
)

#: Ҳамон кодҳои мавҷудаи иҷозат (қарори W3 — кодҳои нав сохта намешаванд).
VIEW_PERMISSION = "warehouse.view"

#: TTL-и кэш — reuse-и setting-и Phase 5 (setting-и нав илова НАМЕШАВАД).
CACHE_TTL = int(getattr(django_settings, "CONSTRUCTION_ANALYTICS_CACHE_TTL", 60))
CACHE_VERSION = 1

#: Партия «ба зудӣ мегузарад», агар то ``expiry_date`` камтар аз ин қадар рӯз
#: монда бошад.
EXPIRY_SOON_DAYS = 30

#: Тирезаи пешфарзи ``movements`` (рӯз) — графика 30-рӯза аст.
MOVEMENT_WINDOW_DAYS = 30

#: Барӯйхатгирии «дар ҷараён» — ҳанӯз пост нашудааст.
PENDING_COUNT_STATUSES: tuple[str, ...] = (
    StockCount.Status.DRAFT,
    StockCount.Status.IN_PROGRESS,
    StockCount.Status.SUBMITTED,
    StockCount.Status.APPROVED,
)

_ZERO = Decimal("0")
_QTY_Q = Decimal("0.001")
_MONEY_Q = Decimal("0.01")
_RATE_Q = Decimal("0.0001")


def _qty(value: Any) -> str:
    """Миқдор ҳамчун сатри Decimal-и 3-рақама (воҳиди асосии мавод)."""
    if value is None:
        return str(_ZERO.quantize(_QTY_Q))
    return str(Decimal(str(value)).quantize(_QTY_Q))


def _money(value: Any) -> str:
    """Маблағ ҳамчун сатри Decimal-и 2-рақама (ҳамон қолиби procurement)."""
    if value is None:
        return str(_ZERO.quantize(_MONEY_Q))
    return str(Decimal(str(value)).quantize(_MONEY_Q))


# =============================================================================
# Дархост
# =============================================================================
@dataclass(frozen=True)
class AnalyticsQuery:
    """Контексти тағйирнопазири дархост; ``now``/``today`` ошкоро (Phase 5)."""

    company_id: Any
    now: dt.datetime
    today: dt.date
    date_from: dt.date | None = None
    date_to: dt.date | None = None
    warehouse_id: Any | None = None
    project_id: Any | None = None
    material_id: Any | None = None
    #: Доираи авторизатсия — ``authz.project_scope_ids``. ``None`` = бе ҳад,
    #: ``()`` = ҲЕҶ лоиҳа. Ин ``project_id``-и филтри корбар НЕСТ.
    project_scope: tuple[Any, ...] | None = None


def build_query(
    company: Any,
    *,
    now: dt.datetime | None = None,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    warehouse: Any = None,
    project: Any = None,
    material: Any = None,
    project_scope: tuple[Any, ...] | None = None,
) -> AnalyticsQuery:
    moment = now or timezone.now()
    return AnalyticsQuery(
        company_id=getattr(company, "pk", company),
        now=moment,
        today=timezone.localtime(moment).date(),
        date_from=date_from,
        date_to=date_to,
        warehouse_id=getattr(warehouse, "pk", warehouse),
        project_id=getattr(project, "pk", project),
        material_id=getattr(material, "pk", material),
        project_scope=project_scope,
    )


def filters_echo(query: AnalyticsQuery) -> dict[str, Any]:
    return {
        "warehouse": str(query.warehouse_id) if query.warehouse_id else None,
        "project": str(query.project_id) if query.project_id else None,
        "material": str(query.material_id) if query.material_id else None,
    }


def _envelope(query: AnalyticsQuery) -> dict[str, Any]:
    return {
        "date_from": query.date_from,
        "date_to": query.date_to,
        "generated_at": query.now,
        "filters": filters_echo(query),
    }


def _window(field: str, query: AnalyticsQuery) -> Q:
    condition = Q()
    if query.date_from is not None:
        condition &= Q(**{f"{field}__gte": query.date_from})
    if query.date_to is not None:
        condition &= Q(**{f"{field}__lte": query.date_to})
    return condition


def _warehouse_q(query: AnalyticsQuery, field: str = "warehouse_id") -> Q:
    return Q(**{field: query.warehouse_id}) if query.warehouse_id is not None else Q()


def _material_q(query: AnalyticsQuery, field: str = "material_id") -> Q:
    return Q(**{field: query.material_id}) if query.material_id is not None else Q()


def _scope_q(query: AnalyticsQuery, field: str, *, nullable: bool = False) -> Q:
    """Доираи АВТОРИЗАТСИЯ (на филтри ``?project=``) ҳамчун ``Q``.

    *** ЧАРО ҶУДО АЗ ФИЛТРИ КОРБАР ***

    Дар ин модул роҳи филтри ``?project=`` дар ҳар ҷадвал дигар аст
    (``consumption__project_id`` дар истеъмол, ``warehouse__project_id`` дар
    захира) ва ҷои даъвати он аллакай сатр ба сатр навишта шудааст. Доира
    бошад ҲАМЕША ва дар ҲАР пурсиш зарур аст — бинобар ин функсияи алоҳида,
    ки ҳеҷ пурсиши базавӣ онро фаромӯш карда наметавонад.

    ``nullable=True`` барои роҳҳое, ки ба анбори БЕ лоиҳа (марказӣ) ё
    ҳуҷҷати бе лоиҳа мерасанд — экран ҳамон сатрҳоро нишон медиҳад
    (``project_scope_nullable`` дар viewset), пас ҷамъ низ бояд.
    ``is not None`` ҳатмист: ``Q() | Q(isnull=True)`` доираи «бе маҳдудият»-ро
    ба «танҳо сатрҳои бе лоиҳа» табдил медод.
    """
    scope = authz.project_scope_q(query.project_scope, field)
    if nullable and query.project_scope is not None:
        relation = field[:-3] if field.endswith("_id") else field
        scope |= Q(**{f"{relation}__isnull": True})
    return scope


# =============================================================================
# Кэш
# =============================================================================
def stock_cache_key(query: AnalyticsQuery) -> str:
    # ҲАМАИ майдонҳои AnalyticsQuery, ки ба ҷавоб таъсир мерасонанд (аз ҷумла
    # echo-и filters/date_* дар `_envelope`), бояд дар калид бошанд — вагарна
    # дархости дигар-филтр ҷавоби кэшшудаи филтри ПЕШИНАРО мегирад (ҳамон
    # қарордоди `procurement.summary_cache_key`).
    # ДОИРА ҲАТМАН ҷузъи калид аст: бе он соҳиб ва мудири лоиҳа бо ҳамон
    # филтрҳо ЯК калид медоштанд ва рақамҳои соҳиб ба мудир дода мешуданд —
    # холигоҳе, ки на дар SQL, балки дар Redis мешавад. ``None`` (тамоми
    # ширкат) ва ``()`` (ҳеҷ лоиҳа) ду сатри ГУНОГУН медиҳанд.
    scope = (
        "all" if query.project_scope is None else ",".join(sorted(map(str, query.project_scope)))
    )
    raw = "|".join(
        (
            "warehouse-stock",
            str(CACHE_VERSION),
            str(query.company_id),
            str(query.date_from),
            str(query.date_to),
            str(query.warehouse_id),
            str(query.project_id),
            str(query.material_id),
            scope,
        )
    )
    return f"warehouse:analytics:{hashlib.sha256(raw.encode()).hexdigest()}"


# =============================================================================
# 1. Захира
# =============================================================================
def stock(query: AnalyticsQuery, *, use_cache: bool = False) -> dict[str, Any]:
    """Сарлавҳаи dashboard-и анбор.

    БУҶЕТИ ПУРСИШ: 6 (low, out, ҷамъҳо, партияҳои гузаранда, quarantine,
    барӯйхатгирии кушода) — аз шумораи мавод ва slot вобаста НЕСТ.
    """
    if use_cache:
        hit = cache.get(stock_cache_key(query))
        if hit is not None:
            return {**hit, "cached": True}
    data = _stock_fresh(query)
    if use_cache:
        cache.set(stock_cache_key(query), data, CACHE_TTL)
    return {**data, "cached": False}


def _stock_fresh(query: AnalyticsQuery) -> dict[str, Any]:
    company_id = query.company_id
    # Доира ПЕШ аз ҳар ҷамъбандӣ: ``items`` асоси ҳар шаш пурсиш аст, бинобар
    # ин филтр як маротиба ин ҷо гузошта мешавад ва ягон ҷамъ аз он берун
    # намемонад. ``StockItem`` лоиҳаро тавассути анбор мебинад.
    scope = (
        _warehouse_q(query)
        & _material_q(query)
        & _scope_q(query, "warehouse__project_id", nullable=True)
    )
    items = StockItem.objects.for_company(company_id).filter(scope)

    # пурсиши №1: GROUP BY material + HAVING total < reorder_level (танҳо
    # маводи дорои остона — бе остона «кам» таъриф надорад).
    low_stock = (
        items.filter(material__reorder_level__isnull=False)
        .values("material_id")
        .annotate(total=Sum("quantity_on_hand"))
        .filter(total__lt=F("material__reorder_level"), total__gt=0)
        .count()
    )
    # пурсиши №2: ҷамъ аз рӯи мавод == 0 — «тамом шуд» (сатри баланс ҳаст,
    # вале миқдор нест; маводи ҳеҷ гоҳ воридношуда ҳисоб намешавад).
    out_of_stock = (
        items.values("material_id").annotate(total=Sum("quantity_on_hand")).filter(total=0).count()
    )
    totals = items.aggregate(  # пурсиши №3
        on_hand=Sum("quantity_on_hand"),
        reserved=Sum("quantity_reserved"),
        in_transit=Sum("quantity_in_transit"),
    )

    soon = query.today + dt.timedelta(days=EXPIRY_SOON_DAYS)
    # ``StockBatch`` на анбор дорад ва на лоиҳа — вай ба МАВОД баста аст.
    # Доира тавассути слотҳои захираи ҳамон партия меравад: партия он вақт
    # ба корбар дахл дорад, ки дар анбори БА Ӯ ДИДАШАВАНДА хобидааст.
    # Филтр ҲАТМАН пеш аз ``annotate`` меистад, то ``Sum`` низ маҳз ҳамон
    # сатрҳоро гирад (як JOIN барои ҳарду).
    batch_scope = _material_q(query) & _scope_q(
        query, "stock_items__warehouse__project_id", nullable=True
    )
    batches = StockBatch.objects.for_company(company_id).filter(batch_scope)
    # пурсиши №4: партияи OK бо мӯҳлати дар 30 рӯз мегузашта, ки ҲАНӮЗ захира
    # дорад — партияи холӣ огоҳии бардурӯғ медод.
    expiring = (
        batches.filter(
            quality_status=StockBatch.QualityStatus.OK,
            expiry_date__isnull=False,
            expiry_date__gte=query.today,
            expiry_date__lte=soon,
        )
        .annotate(on_hand=Sum("stock_items__quantity_on_hand"))
        .filter(on_hand__gt=0)
        .count()
    )
    # пурсиши №5: ``distinct`` ҳатмист — JOIN-и ``stock_items`` як партияро
    # барои ҳар слоти он такрор мекунад.
    quarantine = (
        batches.filter(quality_status=StockBatch.QualityStatus.QUARANTINE).distinct().count()
    )

    pending_counts = (  # пурсиши №6
        StockCount.objects.for_company(company_id)
        .filter(
            _warehouse_q(query)
            & _scope_q(query, "warehouse__project_id", nullable=True)
            & Q(status__in=PENDING_COUNT_STATUSES)
        )
        .count()
    )
    return {
        **_envelope(query),
        "low_stock_materials": low_stock,
        "out_of_stock_materials": out_of_stock,
        "on_hand_total": _qty(totals["on_hand"]),
        "reserved_total": _qty(totals["reserved"]),
        "in_transit_total": _qty(totals["in_transit"]),
        "expiring_batches": expiring,
        "quarantine_batches": quarantine,
        "pending_stock_counts": pending_counts,
    }


# =============================================================================
# 1б. АРЗИШИ захира (Phase 10 — талаби Маркази назорати роҳбарият)
# =============================================================================
#: Партияи «суст ҳаракаткунанда»: аз рӯзи охирини ҲАРАКАТИ мавод ин қадар рӯз
#: гузашт. Рақам аз ``MOVEMENT_WINDOW_DAYS``-и графика ҶУДО аст ва қасдан
#: калонтар: график тирезаи намоиш аст, «сустҳаракат» бошад қарори тиҷоратӣ.
SLOW_MOVING_DAYS = 90


def stock_value(query: AnalyticsQuery) -> dict[str, Any]:
    """Арзиши ПУЛИИ захираи анбор.

    *** ЧАРО ИН ФУНКСИЯ ДАР ``warehouse`` АСТ, НА ДАР ``executive`` ***

    Талабгори якуми он мизи кории роҳбарият аст (``warehouse.stock_value``),
    вале худи ҳисоб ба домени анбор тааллуқ дорад: он ба маънои
    ``StockItem.average_cost`` ва ба он такя мекунад, ки «арзиш» =
    ``quantity_on_hand × average_cost``. Агар ин формула дар ``executive``
    менишаст, домени анбор наметавонист онро иваз кунад ва ду ҷои ҳисоб
    пайдо мешуд.

    *** ``average_cost`` ``NULL`` МЕШАВАД — ВА ИН ПИНҲОН НАМЕШАВАД ***

    Мавод метавонад ҳанӯз ягон қабули дорои нарх надошта бошад. Чунин slot
    ба ҷамъ ҲАМЧУН СИФР дохил намешавад (он «сифр сомонӣ» нест, балки
    «номаълум» аст) ва алоҳида дар ``unvalued_items``/``unvalued_quantity``
    шумурда мешавад. Бе ин ду майдон ҷамъи 0 ва ҷамъи «ҳанӯз баҳо нашуда»
    дар экран як хел менамуданд.

    *** ЛОИҲА ***

    ``StockItem`` майдони ``project`` НАДОРАД — банди он ба лоиҳа тавассути
    ``warehouse.project`` меравад. Бинобар ин филтри ``project`` анбори
    МАРКАЗӢ-ро (бе лоиҳа) берун мемонад; ин рафтори дуруст аст: захираи
    анбори марказӣ ба ҳеҷ лоиҳаи мушаххас тааллуқ надорад.

    БУҶЕТИ ПУРСИШ: 2 (ҷамъи арзиш, слоти сустҳаракат).
    """
    company_id = query.company_id
    scope = (
        _warehouse_q(query)
        & _material_q(query)
        & _scope_q(query, "warehouse__project_id", nullable=True)
    )
    if query.project_id is not None:
        scope &= Q(warehouse__project_id=query.project_id)
    items = StockItem.objects.for_company(company_id).filter(scope)

    valued = Q(average_cost__isnull=False)
    totals = items.aggregate(  # пурсиши №1
        total_value=Sum(
            F("quantity_on_hand") * F("average_cost"),
            filter=valued,
            output_field=DecimalField(max_digits=24, decimal_places=4),
        ),
        reserved_value=Sum(
            F("quantity_reserved") * F("average_cost"),
            filter=valued,
            output_field=DecimalField(max_digits=24, decimal_places=4),
        ),
        valued_items=Count("pk", filter=valued),
        unvalued_items=Count("pk", filter=~valued),
        unvalued_quantity=Sum("quantity_on_hand", filter=~valued),
    )

    # пурсиши №2: слоте, ки мавод[-и он] дар ``SLOW_MOVING_DAYS`` рӯзи охир
    # ҳеҷ ҳаракати ПОСТШУДА надошт. Санҷиш бо ``Exists`` меравад, на бо
    # ``Max`` + муқоиса дар Python: дуюмаш ҳамаи ҳаракатҳои таърихро мехонд.
    # Танҳо ``posted``: ҳаракати draft ҳеҷ захираро ҳаракат надодааст.
    cutoff = query.today - dt.timedelta(days=SLOW_MOVING_DAYS)
    recent_movement = StockMovementLine.objects.for_company(company_id).filter(
        material_id=OuterRef("material_id"),
        movement__status=StockMovement.Status.POSTED,
        movement__posted_at__date__gte=cutoff,
    )
    slow = (
        items.filter(valued).annotate(has_recent=Exists(recent_movement)).filter(has_recent=False)
    )
    slow_value = slow.aggregate(
        value=Sum(
            F("quantity_on_hand") * F("average_cost"),
            output_field=DecimalField(max_digits=24, decimal_places=4),
        )
    )["value"]

    return {
        **_envelope(query),
        "total_value": _money(totals["total_value"]),
        "reserved_value": _money(totals["reserved_value"]),
        "slow_moving_value": _money(slow_value),
        "slow_moving_days": SLOW_MOVING_DAYS,
        "valued_items": totals["valued_items"],
        "unvalued_items": totals["unvalued_items"],
        "unvalued_quantity": _qty(totals["unvalued_quantity"]),
    }


# =============================================================================
# 2. Истеъмол
# =============================================================================
def consumption(query: AnalyticsQuery) -> dict[str, Any]:
    """Истеъмол аз рӯи лоиҳа, мавод ва моҳ.

    Манбаъ ``MaterialConsumptionLine`` аст (на ҳаракат): маҳз он «дар куҷо
    сарф шуд»-ро медонад. Танҳо ҳисоботҳои ПЕШНИҲОДШУДА ва ТАСДИҚШУДА
    ҳисоб мешаванд — draft ҳанӯз даъвои прораб аст, на факт.

    БУҶЕТИ ПУРСИШ: 3 (лоиҳа, мавод, моҳ).
    """
    company_id = query.company_id
    counted = Q(
        consumption__status__in=(
            MaterialConsumption.Status.SUBMITTED,
            MaterialConsumption.Status.APPROVED,
        )
    )
    scope = (
        counted
        & _window("consumption__consumed_at__date", query)
        & _material_q(query, "issue_line__material_id")
        # Истеъмол лоиҳаи ХУДРО дорад (FK ҳатмист) — доира мустақим аст ва
        # сатри бе лоиҳа вуҷуд надорад, пас ``nullable`` лозим нест.
        & _scope_q(query, "consumption__project_id")
    )
    if query.project_id is not None:
        scope &= Q(consumption__project_id=query.project_id)
    if query.warehouse_id is not None:
        scope &= Q(consumption__issue__warehouse_id=query.warehouse_id)
    base = MaterialConsumptionLine.objects.for_company(company_id).filter(scope)

    by_project = [  # пурсиши №1
        {"project_id": str(row["consumption__project_id"]), "quantity": _qty(row["total"])}
        for row in base.values("consumption__project_id")
        .annotate(total=Sum("quantity"))
        .order_by("consumption__project_id")
    ]
    by_material = [  # пурсиши №2
        {
            "material_id": str(row["issue_line__material_id"]),
            "sku": row["issue_line__material__sku"],
            "quantity": _qty(row["total"]),
        }
        for row in base.values("issue_line__material_id", "issue_line__material__sku")
        .annotate(total=Sum("quantity"))
        .order_by("issue_line__material__sku")
    ]
    by_month = [  # пурсиши №3
        {
            "month": row["month"].date() if row["month"] else None,
            "quantity": _qty(row["total"]),
        }
        for row in base.annotate(month=TruncMonth("consumption__consumed_at"))
        .values("month")
        .annotate(total=Sum("quantity"))
        .order_by("month")
    ]
    return {
        **_envelope(query),
        "by_project": by_project,
        "by_material": by_material,
        "by_month": by_month,
    }


# =============================================================================
# 3. Ҳаракатҳо
# =============================================================================
def movements(query: AnalyticsQuery) -> dict[str, Any]:
    """Шумори ҳаракатҳои ПОСТШУДА аз рӯи навъ ва рӯз (30 рӯзи охир).

    Тиреза аз ``posted_at`` меравад — маҳз пост лаҳзаи таъсир ба баланс аст.
    Агар корбар давра надода бошад, 30 рӯзи охир гирифта мешавад: график бе
    марз ба синну соли ширкат вобаста мешуд.

    БУҶЕТИ ПУРСИШ: 2 (навъ, рӯз).
    """
    company_id = query.company_id
    end = query.date_to or query.today
    start = query.date_from or (end - dt.timedelta(days=MOVEMENT_WINDOW_DAYS - 1))
    base = StockMovement.objects.for_company(company_id).filter(
        _warehouse_q(query)
        & _scope_q(query, "warehouse__project_id", nullable=True)
        & Q(status=StockMovement.Status.POSTED)
        & Q(posted_at__date__gte=start)
        & Q(posted_at__date__lte=end)
    )
    by_type = {  # пурсиши №1
        row["movement_type"]: row["total"]
        for row in base.values("movement_type").annotate(total=Count("pk")).order_by()
    }
    by_day = [  # пурсиши №2
        {"day": row["day"], "movements": row["total"]}
        for row in base.annotate(day=TruncDate("posted_at"))
        .values("day")
        .annotate(total=Count("pk"))
        .order_by("day")
    ]
    return {
        **_envelope(query),
        "window_from": start,
        "window_to": end,
        "total": sum(by_type.values()),
        "by_type": {
            movement_type: by_type.get(movement_type, 0)
            for movement_type in StockMovement.MovementType.values
        },
        "by_day": by_day,
    }


__all__ = [
    "CACHE_TTL",
    "CACHE_VERSION",
    "EXPIRY_SOON_DAYS",
    "MOVEMENT_WINDOW_DAYS",
    "PENDING_COUNT_STATUSES",
    "SLOW_MOVING_DAYS",
    "VIEW_PERMISSION",
    "AnalyticsQuery",
    "build_query",
    "consumption",
    "filters_echo",
    "movements",
    "stock",
    "stock_cache_key",
    "stock_value",
]
