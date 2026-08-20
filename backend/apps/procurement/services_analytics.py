"""Муҳаррики analytics-и модули таъминот (Phase 6.9).

Ҳамон қарордоди ``apps/construction/services_analytics.py`` (Phase 5):

* ФУНКСИЯҲОИ ХОЛИСИ ҳисоб — ҳар кадом ``AnalyticsQuery`` мегирад ва
  ``dict``-и JSON-бехатар бармегардонад; view танҳо иҷозат ва render;
* ҳама чиз AGGREGATE аст, на давр аз рӯи сатрҳо — буҷети пурсиши ҳар
  endpoint СОБИТ аст ва дар docstring-и функсия навишта шудааст;
* ҳеҷ ҷо ``float`` нест — фоиз ва маблағ сатри ``Decimal``-и квантизатсияшуда
  (SQLite ``Sum``-и Decimal-ро float бармегардонад, бинобар ин квантизатсия
  ҳатмист, то ду муҳит як ҷавоб диҳанд);
* давраи пешфарз НЕСТ: ``date_from``/``date_to`` ихтиёрӣ — фармоиши кушодаи
  соли гузашта маҳз ҳамон рақамест, ки dashboard бояд нишон диҳад;
* КЭШ: танҳо ``summary`` кэш мегирад; TTL ҳамон
  ``CONSTRUCTION_ANALYTICS_CACHE_TTL``-и муштарак аст (қарори 6.9 — setting-и
  нав илова НАМЕШАВАД, файли settings ба оркестратор тааллуқ дорад).
"""

from __future__ import annotations

import datetime as dt
import hashlib
from dataclasses import dataclass
from decimal import Decimal
from typing import Any

from django.conf import settings as django_settings
from django.core.cache import cache
from django.db.models import (
    Avg,
    Count,
    DurationField,
    ExpressionWrapper,
    F,
    Min,
    OuterRef,
    Q,
    Subquery,
    Sum,
)
from django.db.models.functions import TruncMonth
from django.utils import timezone

from apps.permissions.services import authz

from .models_orders import PurchaseOrder
from .models_requests import PurchaseRequest, RequestForQuotation, SupplierQuotation
from .models_suppliers import Supplier, SupplierContract

#: Коди ЯГОНАИ вуруд ба analytics — кодҳои нав сохта намешаванд (қарори W3).
VIEW_PERMISSION = "procurement.view"

#: TTL-и кэш — АЙНАН ҳамон setting-и Phase 5 reuse мешавад (ниг. docstring).
CACHE_TTL = int(getattr(django_settings, "CONSTRUCTION_ANALYTICS_CACHE_TTL", 60))

#: Версияи схемаи кэш — ҳар тағйири шакли ҷавоб онро як воҳид зиёд мекунад.
CACHE_VERSION = 1

#: Шартнома «ба зудӣ мегузарад», агар то ``end_date`` камтар аз ин қадар рӯз
#: монда бошад — вақти воқеии бастани шартномаи нав.
CONTRACT_EXPIRY_SOON_DAYS = 30

_ZERO = Decimal("0")
_MONEY_Q = Decimal("0.01")
_RATE_Q = Decimal("0.0001")
_DAY_SECONDS = 86_400

#: PR-и «кушода» — кор ҳанӯз идома дорад.
OPEN_PR_STATUSES: tuple[str, ...] = (
    PurchaseRequest.Status.DRAFT,
    PurchaseRequest.Status.SUBMITTED,
    PurchaseRequest.Status.IN_REVIEW,
    PurchaseRequest.Status.APPROVED,
    PurchaseRequest.Status.PARTIALLY_SOURCED,
)

#: RFQ-и «фаъол» — ҷавоб ё арзёбӣ ҳанӯз пеш аст.
ACTIVE_RFQ_STATUSES: tuple[str, ...] = (
    RequestForQuotation.Status.ISSUED,
    RequestForQuotation.Status.RESPONSES_PENDING,
    RequestForQuotation.Status.RESPONSES_RECEIVED,
    RequestForQuotation.Status.EVALUATING,
)

#: PO-и «зинда», ки интиқолашон метавонад дер шавад.
OVERDUE_PO_STATUSES: tuple[str, ...] = (
    PurchaseOrder.Status.ISSUED,
    PurchaseOrder.Status.PARTIALLY_DELIVERED,
)

#: PO-ҳое, ки ба ҷамъи «портфели харид» дохил мешаванд — бекоршуда не.
COUNTABLE_PO_STATUSES: tuple[str, ...] = tuple(
    status for status in PurchaseOrder.Status.values if status != PurchaseOrder.Status.CANCELLED
)


# =============================================================================
# Форматкунӣ — ҳеҷ ҷо float нест (ҳамон қарордоди Phase 5)
# =============================================================================
def _money(value: Any) -> str:
    if value is None:
        return str(_ZERO.quantize(_MONEY_Q))
    return str(Decimal(str(value)).quantize(_MONEY_Q))


def _rate(numerator: int | Decimal, denominator: int | Decimal) -> str:
    if not denominator:
        return str(_ZERO.quantize(_RATE_Q))
    return str((Decimal(numerator) / Decimal(denominator)).quantize(_RATE_Q))


def _days(delta: dt.timedelta | None) -> str | None:
    if delta is None:
        return None
    seconds = Decimal(str(delta.total_seconds()))
    return str((seconds / Decimal(_DAY_SECONDS)).quantize(_MONEY_Q))


# =============================================================================
# Дархост
# =============================================================================
@dataclass(frozen=True)
class AnalyticsQuery:
    """Тамоми контексти як дархости analytics — тағйирнопазир.

    ``now``/``today`` ошкоро дода мешаванд, то ҳисобҳои «мӯҳлат гузашт» дар
    тест детерминистӣ бошанд (дарси марзи нимашаби Phase 5).
    """

    company_id: Any
    now: dt.datetime
    today: dt.date
    date_from: dt.date | None = None
    date_to: dt.date | None = None
    project_id: Any | None = None
    supplier_id: Any | None = None
    #: Доираи авторизатсия — ``authz.project_scope_ids``. ``None`` = бе ҳад,
    #: ``()`` = ҲЕҶ лоиҳа (ҷамъбандии сифр). Ин ``project_id``-и филтри
    #: корбар НЕСТ: ҳарду дар ``_project_q`` бо ``AND`` мепайванданд.
    project_scope: tuple[Any, ...] | None = None


def build_query(
    company: Any,
    *,
    now: dt.datetime | None = None,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    project: Any = None,
    supplier: Any = None,
    project_scope: tuple[Any, ...] | None = None,
) -> AnalyticsQuery:
    moment = now or timezone.now()
    return AnalyticsQuery(
        company_id=getattr(company, "pk", company),
        now=moment,
        today=timezone.localtime(moment).date(),
        date_from=date_from,
        date_to=date_to,
        project_id=getattr(project, "pk", project),
        supplier_id=getattr(supplier, "pk", supplier),
        project_scope=project_scope,
    )


def filters_echo(query: AnalyticsQuery) -> dict[str, Any]:
    """Филтрҳои амалкунанда — ҳамеша дар ҷавоб (клиент тахмин накунад)."""
    return {
        "project": str(query.project_id) if query.project_id else None,
        "supplier": str(query.supplier_id) if query.supplier_id else None,
    }


def _envelope(query: AnalyticsQuery) -> dict[str, Any]:
    return {
        "date_from": query.date_from,
        "date_to": query.date_to,
        "generated_at": query.now,
        "filters": filters_echo(query),
    }


def _window(field: str, query: AnalyticsQuery) -> Q:
    """Тирезаи ``DateField``/``DateTimeField.date`` — ҳарду марз дохил."""
    condition = Q()
    if query.date_from is not None:
        condition &= Q(**{f"{field}__gte": query.date_from})
    if query.date_to is not None:
        condition &= Q(**{f"{field}__lte": query.date_to})
    return condition


def _project_q(query: AnalyticsQuery, field: str = "project_id", *, nullable: bool = False) -> Q:
    """Филтри ``?project=`` ВА доираи авторизатсия дар ЯК шарт.

    *** ЧАРО ҲАМАИ ПУРСИШҲО МАҲЗ АЗ ИН ҶО МЕГУЗАРАНД ***

    То даме ки ҳар пурсиши базавӣ ``_project_q``-ро даъват мекунад,
    «FILTER FIRST → THEN AGGREGATE» на қоидаи иродавӣ, балки хосияти
    сохторист: ҳеҷ ҷамъе нест, ки шартро аз даст диҳад.

    ``nullable=True`` барои ҳамон ҷадвалҳое, ки viewset-ашон
    ``project_scope_nullable`` дорад (PR, PO, анбори марказӣ) — экран ва
    ҳисобот бояд ЯК маҷмӯи сатрро бинанд, вагарна ҷамъ бо рӯйхат мувофиқат
    намекард. Санҷиши ``is not None`` ҳатмист: ``Q() | Q(isnull=True)`` дар
    Django ба ``Q(isnull=True)`` печонда мешавад ва доираи «бе маҳдудият»-ро
    ба «танҳо сатрҳои бе лоиҳа» табдил медод.
    """
    condition = Q(**{field: query.project_id}) if query.project_id is not None else Q()
    scope = authz.project_scope_q(query.project_scope, field)
    if nullable and query.project_scope is not None:
        relation = field[:-3] if field.endswith("_id") else field
        scope |= Q(**{f"{relation}__isnull": True})
    return condition & scope


def _supplier_q(query: AnalyticsQuery, field: str = "supplier_id") -> Q:
    return Q(**{field: query.supplier_id}) if query.supplier_id is not None else Q()


# =============================================================================
# Кэш (танҳо summary — ҳамон қарори Phase 5)
# =============================================================================
def summary_cache_key(query: AnalyticsQuery) -> str:
    # *** ДОИРА ҲАТМАН ҶУЗЪИ КАЛИД АСТ ***
    # Бе ``project_scope`` соҳиб ва мудири лоиҳа бо ҳамон филтрҳо ЯК калид
    # медоштанд ва dashboard-и соҳиб ба мудир дода мешуд — холигоҳе, ки ҳеҷ
    # тести queryset намебинад, зеро он на дар SQL, балки дар Redis мешавад.
    # ``None`` (тамоми ширкат) ва ``()`` (ҳеҷ лоиҳа) ду сатри ГУНОГУН медиҳанд.
    scope = (
        "all" if query.project_scope is None else ",".join(sorted(map(str, query.project_scope)))
    )
    raw = "|".join(
        (
            "procurement-summary",
            str(CACHE_VERSION),
            str(query.company_id),
            str(query.date_from),
            str(query.date_to),
            str(query.project_id),
            str(query.supplier_id),
            scope,
        )
    )
    return f"procurement:analytics:{hashlib.sha256(raw.encode()).hexdigest()}"


# =============================================================================
# 1. Summary
# =============================================================================
def summary(query: AnalyticsQuery, *, use_cache: bool = False) -> dict[str, Any]:
    """Сарлавҳаи dashboard-и таъминот.

    БУҶЕТИ ПУРСИШ: 5 (PR, RFQ, нархнома, PO, қабулҳои радшуда) + 1 пурсиши
    overdue аз ҷадвали интиқол. Майдони ``cached`` ба клиент ошкоро мегӯяд,
    ки рақамҳо аз кэш омадаанд (кӯҳнагии ҳадди аксар = TTL).
    """
    if use_cache:
        key = summary_cache_key(query)
        hit = cache.get(key)
        if hit is not None:
            return {**hit, "cached": True}
    data = _summary_fresh(query)
    if use_cache:
        cache.set(summary_cache_key(query), data, CACHE_TTL)
    return {**data, "cached": False}


def _summary_fresh(query: AnalyticsQuery) -> dict[str, Any]:
    company_id = query.company_id

    requests = (  # пурсиши №1
        PurchaseRequest.objects.for_company(company_id)
        .filter(_project_q(query, nullable=True) & _window("required_date", query))
        .aggregate(
            open=Count("pk", filter=Q(status__in=OPEN_PR_STATUSES)),
            pending_approval=Count("pk", filter=Q(status=PurchaseRequest.Status.IN_REVIEW)),
        )
    )
    # ``rfqs``/``quotations`` доира НАМЕГИРАНД: ин ду ҷадвал ченаки лоиҳа
    # надоранд ва як RFQ қасдан сатрҳои чанд лоиҳаро якҷоя мекунад (ниг.
    # docstring-и ``RFQViewSet``). Ин холигоҳи ҲУҶҶАТШУДА аст ва танҳо ду
    # ШУМОРАИ умумиширкатист — маблағ ва нархи лоиҳа дар PR/PO мемонанд, ки
    # ҳарду доира гирифтаанд.
    rfqs = (  # пурсиши №2
        RequestForQuotation.objects.for_company(company_id)
        .filter(_window("issue_date", query))
        .aggregate(active=Count("pk", filter=Q(status__in=ACTIVE_RFQ_STATUSES)))
    )
    quotations = (  # пурсиши №3
        SupplierQuotation.objects.for_company(company_id)
        .filter(_supplier_q(query) & _window("quote_date", query))
        .aggregate(
            awaiting=Count("pk", filter=Q(status=SupplierQuotation.Status.SUBMITTED)),
        )
    )
    orders = (  # пурсиши №4
        PurchaseOrder.objects.for_company(company_id)
        .filter(
            _project_q(query, nullable=True)
            & _supplier_q(query)
            & _window("created_at__date", query)
        )
        .aggregate(
            total_amount=Sum("total_amount", filter=Q(status__in=COUNTABLE_PO_STATUSES)),
            pending_approval=Count("pk", filter=Q(status=PurchaseOrder.Status.SUBMITTED)),
            partially_delivered=Count(
                "pk", filter=Q(status=PurchaseOrder.Status.PARTIALLY_DELIVERED)
            ),
        )
    )
    # пурсиши №5: PO-и зинда, ки интиқоли нақшавиаш аллакай гузашт. DISTINCT
    # ҳатмист — як фармоиш метавонад якчанд сатри ҷадвали гузашта дошта бошад.
    overdue = (
        PurchaseOrder.objects.for_company(company_id)
        .filter(
            _project_q(query, nullable=True)
            & _supplier_q(query)
            & Q(status__in=OVERDUE_PO_STATUSES)
            & Q(delivery_schedules__expected_date__lt=query.today)
        )
        .distinct()
        .count()
    )
    # пурсиши №6: қабулҳои радшуда — аз GRN-и анбор ДЕРИВАТИВӢ (домени 6.9).
    from apps.warehouse.models_receiving import GoodsReceipt

    # GRN майдони лоиҳа надорад — доира аз АНБОРИ қабул меояд (анбори бе
    # лоиҳа марказист ва умумиширкатӣ мемонад, ҳамон қоидаи
    # ``WarehouseViewSet``).
    rejected_receipts = (
        GoodsReceipt.objects.for_company(company_id)
        .filter(
            _project_q(query, "warehouse__project_id", nullable=True)
            & _supplier_q(query)
            & Q(status=GoodsReceipt.Status.REJECTED)
        )
        .count()
    )
    return {
        **_envelope(query),
        "open_purchase_requests": requests["open"],
        "pending_approvals": requests["pending_approval"] + orders["pending_approval"],
        "active_rfqs": rfqs["active"],
        "quotations_awaiting": quotations["awaiting"],
        "purchase_order_total": _money(orders["total_amount"]),
        "overdue_purchase_orders": overdue,
        "partial_deliveries": orders["partially_delivered"],
        "rejected_receipts": rejected_receipts,
    }


# =============================================================================
# 2. Таъминкунандагон
# =============================================================================
def suppliers(query: AnalyticsQuery) -> dict[str, Any]:
    """Сифати таъминкунанда — ҲАМААШ деривативӣ аз GRN/PO (на баҳои дастӣ).

    ТАЪРИФҲО:

    * ``on_time_rate`` — ҳиссаи GRN-ҳои постшуда, ки ``posted_at`` то
      НАЗДИКТАРИН ``expected_date``-и ҳамон фармоиш аст;
    * ``acceptance_rate``/``rejection_rate`` — ҳиссаи миқдори қабулшуда/
      радшуда аз миқдори омада (сатрҳои GRN-и постшуда);
    * ``average_lead_time_days`` — миёнаи ``posted_at − issued_at``;
    * ``expiring_contracts`` — шартномаи фаъол, ки то ``end_date`` камтар аз
      30 рӯз мондааст (ва ҳанӯз нагузаштааст).

    *** ДОИРАИ ЛОИҲА ***

    Метрикаҳои GRN (``receipts``/``on_time``/қабул/рад/lead time) аз рӯи
    АНБОРИ қабул доира мегиранд. ``SupplierContract`` бошад НАМЕГИРАД:
    шартнома бо ТАЪМИНКУНАНДА баста мешавад, на бо лоиҳа, ва майдони лоиҳа
    надорад — вай маълумоти умумиширкатист, ҳамон гурӯҳи феҳрист/луғат.

    БУҶЕТИ ПУРСИШ: 4 (сатрҳои GRN, GRN+lead, шартнома, рӯйхати таъминкунанда)
    — аз шумораи таъминкунанда вобаста НЕСТ.
    """
    from apps.warehouse.models_receiving import GoodsReceipt, GoodsReceiptLine

    company_id = query.company_id
    posted = Q(receipt__status=GoodsReceipt.Status.POSTED)

    line_rows = {  # пурсиши №1
        row["receipt__supplier_id"]: row
        for row in (
            GoodsReceiptLine.objects.for_company(company_id)
            .filter(
                posted
                & Q(receipt__supplier_id__isnull=False)
                & _project_q(query, "receipt__warehouse__project_id", nullable=True)
                & _supplier_q(query, "receipt__supplier_id")
                & _window("receipt__posted_at__date", query)
            )
            .values("receipt__supplier_id")
            .annotate(
                received=Sum("quantity_received"),
                accepted=Sum("quantity_accepted"),
                rejected=Sum("quantity_rejected"),
            )
            .order_by()
        )
    }

    lead = _date_diff(F("posted_at"), F("order__issued_at"))
    # Санаи НАЗДИКТАРИНИ интизории фармоиш — Subquery-и сатрӣ, на Min-и
    # aggregate: Min дар дохили GROUP BY-и таъминкунанда «aggregate дар
    # aggregate» мешуд ва SQLite онро рад мекунад.
    from .models_orders import DeliverySchedule

    earliest_expected = (
        DeliverySchedule.objects.filter(order=OuterRef("order"))
        .order_by("expected_date")
        .values("expected_date")[:1]
    )
    receipt_rows = {  # пурсиши №2
        row["supplier_id"]: row
        for row in (
            GoodsReceipt.objects.for_company(company_id)
            .filter(
                Q(status=GoodsReceipt.Status.POSTED)
                & Q(supplier_id__isnull=False)
                & _project_q(query, "warehouse__project_id", nullable=True)
                & _supplier_q(query)
                & _window("posted_at__date", query)
            )
            .annotate(earliest_expected=Subquery(earliest_expected))
            .values("supplier_id")
            .annotate(
                receipts=Count("pk"),
                on_time=Count(
                    "pk",
                    filter=Q(earliest_expected__isnull=True)
                    | Q(posted_at__date__lte=F("earliest_expected")),
                ),
                lead_time=Avg(lead, filter=Q(order__issued_at__isnull=False)),
            )
            .order_by()
        )
    }

    soon = query.today + dt.timedelta(days=CONTRACT_EXPIRY_SOON_DAYS)
    contract_rows = {  # пурсиши №3
        row["supplier_id"]: row
        for row in (
            SupplierContract.objects.for_company(company_id)
            .filter(_supplier_q(query))
            .values("supplier_id")
            .annotate(
                active=Count("pk", filter=Q(status=SupplierContract.Status.ACTIVE)),
                expiring=Count(
                    "pk",
                    filter=Q(status=SupplierContract.Status.ACTIVE)
                    & Q(end_date__isnull=False)
                    & Q(end_date__gte=query.today)
                    & Q(end_date__lte=soon),
                ),
                next_expiry=Min(
                    "end_date",
                    filter=Q(status=SupplierContract.Status.ACTIVE) & Q(end_date__gte=query.today),
                ),
            )
            .order_by()
        )
    }

    supplier_ids = set(line_rows) | set(receipt_rows) | set(contract_rows)
    names = dict(  # пурсиши №4
        Supplier.objects.for_company(company_id)
        .filter(pk__in=supplier_ids)
        .values_list("pk", "legal_name")
    )

    rows: list[dict[str, Any]] = []
    for supplier_id in sorted(supplier_ids, key=str):
        lines = line_rows.get(supplier_id, {})
        receipts = receipt_rows.get(supplier_id, {})
        contracts = contract_rows.get(supplier_id, {})
        received = lines.get("received") or _ZERO
        rows.append(
            {
                "supplier_id": str(supplier_id),
                "name": names.get(supplier_id, ""),
                "receipts": receipts.get("receipts", 0),
                "on_time_rate": _rate(receipts.get("on_time", 0), receipts.get("receipts", 0)),
                "acceptance_rate": _rate(lines.get("accepted") or _ZERO, received),
                "rejection_rate": _rate(lines.get("rejected") or _ZERO, received),
                "average_lead_time_days": _days(receipts.get("lead_time")),
                "active_contracts": contracts.get("active", 0),
                "expiring_contracts": contracts.get("expiring", 0),
                "next_contract_expiry": contracts.get("next_expiry"),
            }
        )
    return {**_envelope(query), "suppliers": rows}


def _date_diff(later: Any, earlier: Any) -> ExpressionWrapper:
    """Фарқи ду лаҳза ҳамчун ``DurationField`` — ҳисоб дар база мемонад."""
    return ExpressionWrapper(later - earlier, output_field=DurationField())


# =============================================================================
# 3. Фармоишҳо
# =============================================================================
def purchase_orders(query: AnalyticsQuery) -> dict[str, Any]:
    """PO аз рӯи ҳолат ва моҳ.

    БУҶЕТИ ПУРСИШ: 2 (ҳолатҳо дар як aggregate, моҳҳо дар як group-by).
    Тиреза аз рӯи санаи САБТ (``created_at``) аст — фармоиш дар ҳамон моҳе
    ҳисобида мешавад, ки ба портфел даромад.
    """
    company_id = query.company_id
    base = PurchaseOrder.objects.for_company(company_id).filter(
        _project_q(query, nullable=True) & _supplier_q(query) & _window("created_at__date", query)
    )
    by_status = base.aggregate(  # пурсиши №1
        total=Count("pk"),
        total_amount=Sum("total_amount", filter=Q(status__in=COUNTABLE_PO_STATUSES)),
        **{status: Count("pk", filter=Q(status=status)) for status in PurchaseOrder.Status.values},
    )
    month_rows = list(  # пурсиши №2
        base.annotate(month=TruncMonth("created_at"))
        .values("month")
        .annotate(orders=Count("pk"), amount=Sum("total_amount"))
        .order_by("month")
    )
    return {
        **_envelope(query),
        "total": by_status["total"],
        "total_amount": _money(by_status["total_amount"]),
        "by_status": {status: by_status[status] for status in PurchaseOrder.Status.values},
        "by_month": [
            {
                "month": row["month"].date() if row["month"] else None,
                "orders": row["orders"],
                "amount": _money(row["amount"]),
            }
            for row in month_rows
        ],
    }


# =============================================================================
# Ёридиҳандаи вазифаҳои даврӣ (reuse аз views ҳам мумкин)
# =============================================================================
def overdue_order_ids(query: AnalyticsQuery) -> list[Any]:
    """PO-ҳои зинда бо интиқоли гузашта — ҳамон таърифи ``summary``.

    ``_project_q`` ин ҷо низ ҳатмист, гарчанде имрӯз танҳо вазифаи даврӣ
    инро даъват мекунад (он ``project_scope=None`` медиҳад, яъне рафтор
    сатр ба сатр ҳамон аст). Функсия дар ``__all__`` содир шудааст ва
    рӯзе, ки касе онро ба endpoint васл мекунад, набояд ягона пурсише
    бошад, ки доираро аз даст медиҳад — ҳамон сабабе, ки ``summary``-и
    ҳамин файл ``rejected_receipts``-ро ҳам аз ин ҷо мегузаронад.
    """
    return list(
        PurchaseOrder.objects.for_company(query.company_id)
        .filter(
            _project_q(query, nullable=True)
            & Q(status__in=OVERDUE_PO_STATUSES)
            & Q(delivery_schedules__expected_date__lt=query.today)
        )
        .distinct()
        .values_list("pk", flat=True)
    )


__all__ = [
    "ACTIVE_RFQ_STATUSES",
    "CACHE_TTL",
    "CACHE_VERSION",
    "CONTRACT_EXPIRY_SOON_DAYS",
    "COUNTABLE_PO_STATUSES",
    "OPEN_PR_STATUSES",
    "OVERDUE_PO_STATUSES",
    "VIEW_PERMISSION",
    "AnalyticsQuery",
    "build_query",
    "filters_echo",
    "overdue_order_ids",
    "purchase_orders",
    "summary",
    "summary_cache_key",
    "suppliers",
]
