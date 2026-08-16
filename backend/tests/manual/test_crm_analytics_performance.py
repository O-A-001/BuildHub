"""Performance-и analytics-и CRM дар dataset-и КАЛОН (Phase 3D).

Се гурӯҳи кафолат:

1. **Набудани N+1.** Барои ҲАР ҳашт endpoint шумораи query бо dataset-и хурд
   (leads=50) ва калон (leads=1000) МАҲЗ БАРОБАР аст. Ин ягона исботи воқеии
   собит будани нақшаи query аст: ҳудуди «на бештар аз N» метавонад N+1-и
   сустро пинҳон кунад, баробарӣ — не.
2. **Муҳофиз аз таназзули фалокатбор.** Вақти ҷавоби ҳар endpoint дар dataset-и
   калон зери буҷети сахтгирона (5 сония дар SQLite) мемонад. Ин benchmark-и
   дақиқ НЕСТ — танҳо дарвозае, ки регрессияи тартибан-сустарро дошта мегирад.
3. **Дурустии рақамҳо дар ҳаҷм.** Ҷамъҳои pipeline/sources/funnel/agents/
   reservations бо ҳисобкунакҳои ДАҚИҚи фабрика (ва бо ҳисоби мустақими база)
   мувофиқанд — aggregate-ҳо дар ҳаҷми калон маълумот гум намекунанд.

**Дар бораи URL.** Endpoint-ҳои analytics ҳанӯз ба ``apps/crm/urls.py`` васл
нашудаанд (васлкунӣ қадами ҷудогона аст), бинобар ин тестҳо қабати SERVICE
(``apps.crm.analytics_crm``)-ро мустақим месанҷанд — маҳз ҳамон функсияҳое, ки
view-ҳо даъват мекунанд. Маҷмӯа router-и худро ҳамроҳ НАМЕКУНАД.

**Дар бораи суръати худи маҷмӯа.** Ҳар тест dataset-и худро месозад (изолятсияи
transaction-и pytest-django), бинобар ин файл қасдан ``slow`` тамға шудааст —
вале фабрика пурра бо ``bulk_create`` кор мекунад ва сохтмони калонтарин зери
60 сония мемонад (тести охирин маҳз ҳаминро муҳофизат мекунад).
"""

from __future__ import annotations

import os
import time
from decimal import Decimal

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from apps.crm import analytics_crm as analytics
from apps.crm.models import Lead, Opportunity
from apps.reservations.models import ACTIVE_RESERVATION_STATUSES, Reservation
from tests.perf_crm import build_large_crm

pytestmark = [pytest.mark.django_db, pytest.mark.slow, pytest.mark.perf]

#: Андозаҳои dataset-и ХУРД — ҳамон сохтор, тартибан камтар сатр.
SMALL = {"leads": 50, "opportunities": 25, "activities": 250, "reservations": 25}
#: Андозаҳои dataset-и КАЛОН — талаботи Phase 3D.
LARGE = {"leads": 1000, "opportunities": 500, "activities": 5000, "reservations": 500}

#: Буҷети вақт барои як endpoint дар dataset-и калон (SQLite, сония).
# Буҷети вақт ба муҳит вобаста аст — ҳамон намунаи Playwright (CI ? 90s : 60s).
# Дар мошини корӣ ҳар 8 ҳисоб дар ҳиссаи сония аст ва 5s таназзули фалокатборро
# мегирад. Runner-и дуядрагии CI бошад фабрикаи 1000-lead, PostgreSQL ва худи
# тестҳоро дар ЯК мошини сербор мебарад — funnel он ҷо то ~15s кашол ёфт, дар
# ҳоле ки EXPLAIN ҳамон query-ҳоро зери 1ms нишон медиҳад ва дар PostgreSQL-и
# маҳаллӣ ҳар 8 тест зери буҷети 5s аст. Ҳадди CI муҳофизро нигоҳ медорад
# (сустшавии воқеии ҳисоб онро мешиканад), вале сустии runner-ро flake намекунад.
LATENCY_BUDGET_SECONDS = 30.0 if os.environ.get("CI") else 5.0
#: Буҷети вақт барои сохтмони пурраи dataset-и калон (сония).
FACTORY_BUDGET_SECONDS = 60.0

#: Ҳашт функсияи ҳисоб — айнан ҳамонҳое, ки view-ҳои analytics даъват мекунанд.
ENDPOINTS = (
    analytics.summary,
    analytics.funnel,
    analytics.pipeline,
    analytics.sources,
    analytics.agents,
    analytics.activities,
    analytics.showings,
    analytics.reservations,
)
ENDPOINT_IDS = [compute.__name__ for compute in ENDPOINTS]


# --- ёридиҳандаҳо ------------------------------------------------------------
def _query(company) -> analytics.AnalyticsQuery:
    """Дархости scope=company бо давраи пешфарзи 90-рӯза."""
    return analytics.build_query(company, scope=analytics.SCOPE_COMPANY, user_ids=None)


def _count_queries(compute, query: analytics.AnalyticsQuery) -> int:
    """Шумораи query-и як ҳисоб — бо CaptureQueriesContext (аз DEBUG новобаста)."""
    with CaptureQueriesContext(connection) as captured:
        compute(query)
    return len(captured)


def _steps(result: dict) -> dict[str, dict]:
    return {step["step"]: step for step in result["steps"]}


# =============================================================================
# 1) Шумораи query: хурд == калон — ягона исботи набудани N+1
# =============================================================================
@pytest.mark.parametrize("compute", ENDPOINTS, ids=ENDPOINT_IDS)
def test_query_count_is_independent_of_dataset_size(compute, make_company):
    """counts[small] == counts[large] барои ҳамин endpoint.

    Агар дар ягон ҷо ҳалқаи Python ба ҳар сатр query мезад (N+1), шумораи
    query-и dataset-и 1000-lead аз они 50-lead ҲАТМАН зиёд мешуд.
    """
    small_company, _owner_s, _ = make_company("Perf Small", slug="perf-small")
    large_company, _owner_l, _ = make_company("Perf Large", slug="perf-large")
    build_large_crm(small_company, **SMALL)
    build_large_crm(large_company, **LARGE)

    small_count = _count_queries(compute, _query(small_company))
    large_count = _count_queries(compute, _query(large_company))
    assert small_count == large_count, (
        f"{compute.__name__}: query-ҳо бо ҳаҷм меафзоянд — "
        f"хурд={small_count}, калон={large_count} (аломати N+1)"
    )


# =============================================================================
# 2) Вақти ҷавоб дар dataset-и калон — муҳофиз аз таназзули фалокатбор
# =============================================================================
@pytest.mark.parametrize("compute", ENDPOINTS, ids=ENDPOINT_IDS)
def test_latency_on_large_dataset_is_bounded(compute, make_company):
    """Ҷавоби endpoint дар dataset-и калон зери буҷети 5 сония (SQLite).

    Иҷрои аввал queryset-ҳоро «гарм» мекунад, вақт дар иҷрои дуюм чен мешавад —
    то флуктуатсияи import/кэши аввалин ба ченак наафтад.
    """
    company, _owner, _ = make_company("Perf Latency", slug="perf-latency")
    build_large_crm(company, **LARGE)
    query = _query(company)

    compute(query)  # гармкунӣ
    started = time.perf_counter()
    compute(query)
    elapsed = time.perf_counter() - started
    assert (
        elapsed < LATENCY_BUDGET_SECONDS
    ), f"{compute.__name__}: {elapsed:.2f}s >= {LATENCY_BUDGET_SECONDS}s дар dataset-и калон"


# =============================================================================
# 3) Дурустии рақамҳо дар dataset-и калон
# =============================================================================
def test_pipeline_totals_match_open_deals_on_large_dataset(make_company):
    """Ҷамъи deal_count-и pipeline = шумораи deal-ҳои КУШОДи зинда.

    Ҳам бо ҳисобкунаки дақиқи фабрика, ҳам бо ҳисоби мустақими база муқоиса
    мешавад; ҷамъи total_value низ бояд то тин (Decimal) мувофиқ ояд.
    """
    company, _owner, _ = make_company("Perf Pipeline", slug="perf-pipeline")
    summary = build_large_crm(company, **LARGE)
    counts = summary["counts"]

    result = analytics.pipeline(_query(company))
    total_deals = sum(row["deal_count"] for row in result["stages"])
    assert total_deals == counts["opportunities_open_alive"]

    db_open = (
        Opportunity.objects.for_company(company)
        .filter(status=Opportunity.Status.OPEN, archived_at__isnull=True)
        .count()
    )
    assert total_deals == db_open

    total_value = sum((Decimal(row["total_value"]) for row in result["stages"]), Decimal("0"))
    assert total_value == counts["open_alive_pipeline_value"].quantize(Decimal("0.01"))


def test_sources_lead_totals_match_cohort_on_large_dataset(make_company):
    """Ҷамъи lead_count-и sources = ҳамаи lead-ҳои зинда (аз ҷумла unknown).

    Ҳеҷ lead гум намешавад: lead-и бе манбаъ дар сатри ``code="unknown"``
    ҳисоб мешавад, lead-и архивӣ тамоман ба когорта намеояд.
    """
    company, _owner, _ = make_company("Perf Sources", slug="perf-sources")
    summary = build_large_crm(company, **LARGE)
    counts = summary["counts"]

    result = analytics.sources(_query(company))
    total_leads = sum(row["lead_count"] for row in result["sources"])
    assert total_leads == counts["leads_alive"]

    db_alive = Lead.objects.for_company(company).filter(archived_at__isnull=True).count()
    assert total_leads == db_alive

    unknown = next(row for row in result["sources"] if row["code"] == "unknown")
    assert unknown["source"] is None
    assert unknown["lead_count"] > 0  # lead-ҳои бе манбаъ воқеан ҳастанд ва гум нашудаанд


def test_funnel_step_counts_match_history_on_large_dataset(make_company):
    """Қадамҳои воронка бо шумораи субъектҳои таърихдори фабрика мувофиқанд.

    Зинапояи вақти фабрика (+2 рӯз ба ҳар қадам) детерминистӣ аст, бинобар ин
    ``avg_transition_days``-и қадамҳои lead маҳз "2.00" мебарояд.
    """
    company, _owner, _ = make_company("Perf Funnel", slug="perf-funnel")
    summary = build_large_crm(company, **LARGE)
    counts = summary["counts"]

    steps = _steps(analytics.funnel(_query(company)))
    assert steps["lead_created"]["count"] == counts["leads_alive"]
    assert steps["contacted"]["count"] == counts["funnel_contacted_alive"]
    assert steps["qualified"]["count"] == counts["funnel_qualified_alive"]
    assert (
        steps["opportunity_created"]["count"]
        == counts["opportunities_total"] - counts["opportunities_archived"]
    )
    assert steps["won"]["count"] == counts["opportunities_won"]

    assert steps["contacted"]["avg_transition_days"] == "2.00"
    assert steps["qualified"]["avg_transition_days"] == "2.00"
    assert steps["opportunity_created"]["avg_transition_days"] == "2.00"


def test_reservation_and_agent_totals_on_large_dataset(make_company):
    """Snapshot-и бандҳо ва ҷамъи lead-ҳои агентҳо дар ҳаҷми калон дурустанд.

    ``active_holds`` = бандҳои банднигоҳдоранда, ``reserved_inventory_value`` =
    ҷамъи Decimal-и нархҳои фиксшуда; ҷамъи assigned_leads аз рӯи ҳамаи
    агентҳо = lead-ҳои зиндаи дорои масъул.
    """
    company, _owner, _ = make_company("Perf Res", slug="perf-res")
    summary = build_large_crm(company, **LARGE)
    counts = summary["counts"]

    result = analytics.reservations(_query(company))
    assert result["current"]["active_holds"] == counts["reservations_holding"]
    assert Decimal(result["current"]["reserved_inventory_value"]) == counts[
        "reserved_inventory_value"
    ].quantize(Decimal("0.01"))

    db_holding = (
        Reservation.objects.for_company(company)
        .filter(status__in=ACTIVE_RESERVATION_STATUSES)
        .count()
    )
    assert result["current"]["active_holds"] == db_holding

    agents_result = analytics.agents(_query(company))
    assigned_total = sum(row["assigned_leads"] for row in agents_result["agents"])
    assert assigned_total == counts["leads_alive_assigned"]


# =============================================================================
# 4) Суръати худи фабрика — то маҷмӯаи performance тобовар монад
# =============================================================================
def test_factory_builds_large_dataset_under_a_minute(make_company):
    """Сохтмони dataset-и калон (1000/500/5000/500) зери 60 сония мемонад.

    Ин муҳофизи худи фабрика аст: агар касе bulk_create-ро ба ҳалқаи save()
    иваз кунад, маҳз ҳамин тест аввал шуда месӯзад, на тамоми маҷмӯа.
    """
    company, _owner, _ = make_company("Perf Speed", slug="perf-speed")
    started = time.perf_counter()
    summary = build_large_crm(company, **LARGE)
    elapsed = time.perf_counter() - started
    assert elapsed < FACTORY_BUDGET_SECONDS, f"фабрика {elapsed:.1f}s кор кард"
    assert summary["counts"]["leads_total"] == LARGE["leads"]
    assert summary["counts"]["reservations_total"] == LARGE["reservations"]
