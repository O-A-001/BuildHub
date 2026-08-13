"""Phase 10.4 — муҳаррики KPI-и байнидоменӣ ва мизи кории роҳбарият.

Ин файл маҳз он чизеро месанҷад, ки дар ҷамъбасти роҳбарият ХОМӮШ вайрон
мешавад:

* scope (рӯйхат ва ҶАМЪ бояд ЯК хел бурида шаванд);
* маскаи иҷозат (майдони манъшуда набояд дар JSON бошад);
* мувофиқати рақам бо домени МАНБАЪ (фонди объектҳо, пешрафт);
* калиди кэш (ду иҷозати гуногун → ду калид);
* муқоисаи давраи гузашта ва аниқии ``Decimal``.

``_clean_cache`` ҳатмист: кэши муҳаррик байни тестҳо «сироят» мекунад ва
тести иҷозат бе он ҳамеша сабз мешуд.
"""

from __future__ import annotations

import datetime as dt
import uuid
from decimal import Decimal

import pytest
from django.core.cache import cache
from django.utils import timezone

from apps.executive import services_engine as engine
from apps.executive.kpi_registry import KPIDomain
from apps.executive.models_foundation import ExecutiveKPITarget
from apps.permissions.services import authz
from apps.properties.analytics import inventory_stats
from tests import executive_fixtures as fx

pytestmark = [pytest.mark.django_db, pytest.mark.security]


@pytest.fixture(autouse=True)
def _clean_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def world(make_company):
    return fx.ready_portfolio(make_company)


def _now():
    """Лаҳзаи СОБИТ дар нимаи рӯзи маҳаллӣ — марзи нимашаб ҳеҷ гоҳ намелағжад."""
    return timezone.make_aware(dt.datetime.combine(fx.TODAY, dt.time(12, 0)))


def _query(world, membership=None, **kwargs):
    return engine.build_query(
        world["company"],
        membership=membership or world["membership"],
        now=_now(),
        **kwargs,
    )


# =============================================================================
# 1. Scope: рӯйхат ВА ҷамъ якхела бурида мешаванд (тести асосии ошкоршавӣ)
# =============================================================================
def test_project_manager_sees_only_assigned_project_in_rows_and_totals(world, make_user):
    """Менеҷери як лоиҳа: ҳам сатрҳо ҳам ҶАМЪ танҳо ҳамон лоиҳа.

    Маҳз ин ҷо сӯрохи воқеӣ пайдо мешавад: рӯйхат филтр мешавад, вале
    ҷамъбаст аз ``aggregate``-и бефилтр меояд ва тамоми ширкатро ошкор
    мекунад.
    """
    user = make_user(f"pm-{uuid.uuid4().hex[:8]}@example.com")
    membership = fx.staff_member(world["company"], user, role="project_manager")
    fx.assign_to_project(world["company"], user, world["at_risk"])

    query = _query(world, membership=membership)
    assert query.project_ids == (world["at_risk"].pk,)

    rows = engine.project_kpi_rows(query)
    assert [row["project_id"] for row in rows] == [str(world["at_risk"].pk)]

    totals = engine.company_totals(rows)
    assert totals["projects"] == 1
    assert totals["units_total"] == 12  # 8 + 2 + 2 -- танҳо лоиҳаи худаш


def test_executive_view_without_assignment_gets_zero_totals(world, make_user):
    """``executive.view`` бе ягон таъинот → ҲАМА ҶАМЪҲО СИФР, на тамоми ширкат.

    ``accessible_project_ids`` дар ин ҳолат ``()`` бармегардонад ва
    ``project_scope_q`` бояд онро ҳамчун «ҳеҷ сатр» бифаҳмад, на «бе филтр».
    """
    user = make_user(f"none-{uuid.uuid4().hex[:8]}@example.com")
    membership = fx.staff_member(world["company"], user, role="project_manager")
    # ҲЕҶ ``assign_to_project`` — маҳз ҳамин ҷои санҷиш.

    query = _query(world, membership=membership)
    assert query.project_ids == ()
    rows = engine.project_kpi_rows(query)
    assert rows == []
    assert engine.company_totals(rows)["projects"] == 0


def test_director_sees_every_project(world):
    query = _query(world)
    assert query.project_ids is None
    rows = engine.project_kpi_rows(query)
    assert len(rows) == 3


def test_cross_tenant_project_returns_not_found(world, make_company):
    """Лоиҳаи ширкати бегона → 404 (на 403 ва на 200-и холӣ)."""
    from apps.common import exceptions as err

    other = fx.ready_portfolio(make_company)
    with pytest.raises(err.ExecutiveProjectNotFound):
        _query(world, project=other["healthy"])


def test_project_outside_scope_returns_not_found(world, make_user):
    from apps.common import exceptions as err

    user = make_user(f"pm2-{uuid.uuid4().hex[:8]}@example.com")
    membership = fx.staff_member(world["company"], user, role="project_manager")
    fx.assign_to_project(world["company"], user, world["healthy"])
    with pytest.raises(err.ExecutiveProjectNotFound):
        _query(world, membership=membership, project=world["critical"])


# =============================================================================
# 2. Маскаи иҷозат
# =============================================================================
def test_rows_hide_financial_fields_without_permission(world, make_user):
    """Бе ``executive.view_financial`` калидҳо НЕСТАНД (на ``null``)."""
    user = make_user(f"ops-{uuid.uuid4().hex[:8]}@example.com")
    membership = fx.staff_member(world["company"], user, role="project_manager")
    fx.assign_to_project(world["company"], user, world["healthy"])
    assert not authz.has_permission(membership, "executive.view_financial")

    rows = engine.project_kpi_rows(_query(world, membership=membership))
    assert rows, "лоиҳаи таъиншуда бояд дар рӯйхат бошад"
    for field in ("budget", "current_budget", "actual", "eac", "vac", "margin_percent"):
        assert field not in rows[0], f"майдони молиявии {field} набояд дар ҷавоб бошад"
    # Ва ҳамон сатр барои роҳбар ҳамаи онҳоро ДОРАД.
    director_rows = engine.project_kpi_rows(_query(world))
    assert "vac" in director_rows[0]


def test_totals_hide_financial_fields_without_permission(world, make_user):
    user = make_user(f"ops2-{uuid.uuid4().hex[:8]}@example.com")
    membership = fx.staff_member(world["company"], user, role="project_manager")
    fx.assign_to_project(world["company"], user, world["healthy"])
    totals = engine.company_totals(engine.project_kpi_rows(_query(world, membership=membership)))
    assert "current_budget" not in totals
    assert "variance_percent" not in totals


def test_kpi_values_drop_finance_domain_without_permission(world, make_user):
    user = make_user(f"ops3-{uuid.uuid4().hex[:8]}@example.com")
    membership = fx.staff_member(world["company"], user, role="project_manager")
    fx.assign_to_project(world["company"], user, world["healthy"])
    items = engine.kpi_values(_query(world, membership=membership))
    domains = {item["domain"] for item in items}
    assert KPIDomain.FINANCE not in domains
    assert KPIDomain.CASH not in domains


def test_response_has_no_pii(world, auth_client):
    """§106 — ҷамъбаст ҳеҷ ном, телефон, email ва суроға надорад."""
    client = auth_client(world["owner"], world["company"])
    for url in (fx.DASHBOARD_URL, fx.PROJECTS_URL, fx.KPI_VALUES_URL):
        response = client.get(url)
        assert response.status_code == 200, response.content
        body = response.content.decode()
        for needle in ("primary_phone", "@example.com", "display_name", "9924", "first_name"):
            assert needle not in body, f"{needle} дар {url} ошкор шуд"


# =============================================================================
# 3. Мувофиқат бо домени МАНБАЪ
# =============================================================================
def test_inventory_matches_properties_analytics(world):
    """Тести №7 — рақами фонд бо ``properties.analytics.inventory_stats``.

    Муҳаррик пурсиши ``GROUP BY project`` дорад (зидди N+1); ҳамин тест
    кафолат медиҳад, ки он ҳамон таърифро истифода мебарад.
    """
    rows = engine.project_row_map(engine.project_kpi_rows(_query(world)))
    for key in ("healthy", "at_risk", "critical"):
        project = world[key]
        expected = inventory_stats(world["company"], project=project)
        row = rows[str(project.pk)]
        assert row["units_total"] == expected["unit_count"]
        assert row["units_available"] == expected["available_count"]
        assert row["units_reserved"] == expected["reserved_count"]
        assert row["units_sold"] == expected["sold_count"]
        assert Decimal(row["sell_through_rate"]) == Decimal(expected["sell_through_rate"])


def test_progress_matches_construction_snapshot(world):
    """Тести №8 — пешрафт бо охирин ``ProgressSnapshot``-и домени сохтмон."""
    from apps.construction.models_progress import ProgressSnapshot

    rows = engine.project_row_map(engine.project_kpi_rows(_query(world)))
    for key in ("healthy", "at_risk", "critical"):
        project = world[key]
        snapshot = (
            ProgressSnapshot.objects.for_company(world["company"])
            .filter(project=project, wbs_node__isnull=True)
            .order_by("-snapshot_date")
            .first()
        )
        row = rows[str(project.pk)]
        assert Decimal(row["progress_actual"]) == snapshot.actual_progress
        assert Decimal(row["progress_planned"]) == snapshot.planned_progress
        assert row["schedule_delay_days"] == snapshot.schedule_delay_days


def test_finance_matches_finance_analytics(world):
    """Молия АЙНАН аз ``finance.services_analytics.project_rows`` меояд."""
    from apps.finance import services_analytics as finance

    fin_query = finance.build_query(world["company"], now=_now(), date_from=None, date_to=None)
    expected = {row["project_id"]: row for row in finance.project_rows(fin_query)}
    rows = engine.project_row_map(engine.project_kpi_rows(_query(world, period="year")))
    for project_id, row in rows.items():
        assert Decimal(row["vac"]) == Decimal(expected[project_id]["vac"])
        assert Decimal(row["actual"]) == Decimal(expected[project_id]["actual"])


def test_budget_actual_and_receivables_are_not_mixed(world):
    """Тести №9 — буҷет, факт ва ҷамъоварии муштарӣ ТАМОМАН ҷудоянд.

    Се рақами гуногун бо се манбаи гуногун: ҳамин ки касе онҳоро ҷамъ кунад
    ё ҷои ҳамдигар гузорад, ин тест сурх мешавад.
    """
    rows = engine.project_row_map(engine.project_kpi_rows(_query(world, period="year")))
    row = rows[str(world["healthy"].pk)]
    assert Decimal(row["budget"]) == fx.HEALTHY_BUDGET
    assert Decimal(row["actual"]) == fx.HEALTHY_ACTUAL
    # Ҷамъоварии муштарӣ рақами ТАМОМАН дигар аст ва ба ``actual`` дахл надорад.
    assert Decimal(row["receivables_paid"]) == Decimal("450000.00")
    assert Decimal(row["receivables_scheduled"]) == Decimal("500000.00")
    assert Decimal(row["actual"]) != Decimal(row["receivables_paid"])


def test_receivables_match_portal_service(world):
    """Қарзи муштарӣ БЕВОСИТА аз ``portal.services_payment`` меояд."""
    from apps.portal.services_payment import company_receivables_summary

    expected = company_receivables_summary(world["company"], project_ids=None)
    rows = engine.project_kpi_rows(_query(world))
    total_overdue = sum(Decimal(row["receivables_overdue"]) for row in rows)
    assert total_overdue == expected["overdue"]


# =============================================================================
# 4. Портфел
# =============================================================================
def test_portfolio_totals_equal_sum_of_its_accessible_projects(world):
    """Тести №12 — ҷамъбасти портфел = ҷамъи лоиҳаҳои ДАСТРАСИ он."""
    from apps.executive import services_portfolio

    portfolio = services_portfolio.create_portfolio(
        company=world["company"],
        actor=world["owner"],
        name="Шимол",
        code="NORTH",
    )
    for key in ("healthy", "at_risk"):
        services_portfolio.add_project(
            portfolio=portfolio, project=world[key], actor=world["owner"]
        )

    portfolio_rows = engine.project_kpi_rows(_query(world, portfolio=portfolio))
    assert {row["project_id"] for row in portfolio_rows} == {
        str(world["healthy"].pk),
        str(world["at_risk"].pk),
    }

    all_rows = engine.project_row_map(engine.project_kpi_rows(_query(world)))
    expected = sum(
        Decimal(all_rows[str(world[key].pk)]["current_budget"]) for key in ("healthy", "at_risk")
    )
    assert Decimal(engine.company_totals(portfolio_rows)["current_budget"]) == expected


# =============================================================================
# 5. Кэш — ТЕСТИ ҲАЛКУНАНДА
# =============================================================================
def test_cache_key_differs_for_different_permission_sets(world, make_user):
    """Тести №14 — ду корбари дорои иҷозати ГУНОГУН ду калиди кэш доранд.

    Бе ин, корбари бе ``view_financial`` ҷавоби кэшшудаи роҳбарро бо тамоми
    буҷет мегирифт.
    """
    user = make_user(f"pm3-{uuid.uuid4().hex[:8]}@example.com")
    membership = fx.staff_member(world["company"], user, role="project_manager")
    fx.assign_to_project(world["company"], user, world["healthy"])

    director_query = _query(world, project=world["healthy"])
    manager_query = _query(world, membership=membership, project=world["healthy"])
    assert director_query.project_ids == manager_query.project_ids
    assert director_query.permissions != manager_query.permissions
    assert engine.executive_cache_key(director_query, "rows") != engine.executive_cache_key(
        manager_query, "rows"
    )


def test_cached_rows_do_not_leak_between_permission_sets(world, make_user):
    """Ҳамон санҷиш, вале дар КОР: аввал роҳбар кэш мекунад, баъд менеҷер."""
    user = make_user(f"pm4-{uuid.uuid4().hex[:8]}@example.com")
    membership = fx.staff_member(world["company"], user, role="project_manager")
    fx.assign_to_project(world["company"], user, world["healthy"])

    director_rows = engine.project_kpi_rows(_query(world, project=world["healthy"]), use_cache=True)
    assert "vac" in director_rows[0]
    manager_rows = engine.project_kpi_rows(
        _query(world, membership=membership, project=world["healthy"]), use_cache=True
    )
    assert "vac" not in manager_rows[0]


def test_cache_key_ignores_now_but_uses_today(world):
    """``now`` ба калид намеравад, вагарна кэш ҳеҷ гоҳ hit намешуд."""
    first = _query(world)
    second = engine.build_query(
        world["company"],
        membership=world["membership"],
        now=_now() + dt.timedelta(seconds=37),
    )
    assert engine.executive_cache_key(first, "rows") == engine.executive_cache_key(second, "rows")


# =============================================================================
# 6. Давра ва муқоисаи давраи гузашта
# =============================================================================
@pytest.mark.parametrize(
    ("period", "expected_from"),
    [
        ("today", fx.TODAY),
        ("7d", fx.TODAY - dt.timedelta(days=6)),
        ("30d", fx.TODAY - dt.timedelta(days=29)),
        ("quarter", dt.date(2026, 7, 1)),
        ("year", dt.date(2026, 1, 1)),
    ],
)
def test_period_bounds(period, expected_from):
    start, end = engine.period_bounds(period, fx.TODAY, date_from=None, date_to=None)
    assert (start, end) == (expected_from, fx.TODAY)


def test_invalid_period_raises_date_range_error():
    from apps.common import exceptions as err

    with pytest.raises(err.ExecutiveDateRangeInvalid):
        engine.period_bounds("last_decade", fx.TODAY, date_from=None, date_to=None)


def test_custom_period_requires_both_dates_and_valid_order():
    from apps.common import exceptions as err

    with pytest.raises(err.ExecutiveDateRangeInvalid):
        engine.period_bounds("custom", fx.TODAY, date_from=fx.TODAY, date_to=None)
    with pytest.raises(err.ExecutiveDateRangeInvalid):
        engine.period_bounds(
            "custom", fx.TODAY, date_from=fx.TODAY, date_to=fx.TODAY - dt.timedelta(days=1)
        )


def test_previous_period_has_same_length_and_precedes_current(world):
    """Тести №11 — давраи пешин ҲАМОН дарозиро дорад ва фавран пеш меистад."""
    query = _query(world, period="30d")
    prior = engine.previous_query(query)
    assert (query.date_to - query.date_from) == (prior.date_to - prior.date_from)
    assert prior.date_to == query.date_from - dt.timedelta(days=1)


def test_kpi_values_carry_previous_and_delta(world):
    items = {item["code"]: item for item in engine.kpi_values(_query(world, period="30d"))}
    row = items["inventory.units_sold"]
    assert row["value"] is not None
    assert row["previous"] is not None
    assert Decimal(row["delta"]) == Decimal(row["value"]) - Decimal(row["previous"])


# =============================================================================
# 7. Ҳадаф
# =============================================================================
def test_target_status_reflected_in_kpi_values(world):
    """Тести №10 — ҳолати ҳадаф аз ``services_kpi.target_status`` меояд."""
    rows = engine.project_row_map(engine.project_kpi_rows(_query(world)))
    sold_total = sum(row["units_sold"] for row in rows.values())
    ExecutiveKPITarget.objects.create(
        company=world["company"],
        kpi_code="inventory.units_sold",
        target_value=Decimal(sold_total + 10),
        warning_threshold=Decimal(sold_total + 5),
        critical_threshold=Decimal(sold_total + 1),
        effective_from=fx.TODAY - dt.timedelta(days=30),
    )
    items = {item["code"]: item for item in engine.kpi_values(_query(world))}
    entry = items["inventory.units_sold"]
    assert entry["target"] is not None
    # ``higher_is_better``: қимат аз ҳадди критикӣ поинтар аст → ``critical``.
    assert entry["status"] == "critical"


# =============================================================================
# 8. Аниқии Decimal
# =============================================================================
def test_decimal_precision_is_exact(world):
    """Тести №13 — ҳеҷ ҷо ``float`` нест ва квантизатсия собит аст."""
    rows = engine.project_row_map(engine.project_kpi_rows(_query(world, period="year")))
    row = rows[str(world["critical"].pk)]
    assert row["budget"] == "2000000.00"
    assert row["actual"] == "2600000.00"
    # VAC = current_budget - EAC = 2 000 000 - 2 600 000 = -600 000.
    assert row["vac"] == "-600000.00"
    assert Decimal(row["variance_percent"]) == Decimal("-30.00")


# =============================================================================
# 9. API + буҷети пурсиш (§116)
# =============================================================================
#: Ҳадди пурсиш (§116). Ченкунии воқеӣ: ``dashboard`` ва ``projects`` = 33,
#: ``action-required`` = 32, ``kpis/values`` = 105 — ва ҳамаашон СОБИТанд:
#: ҳангоми зиёд шудани лоиҳа аз 3 то 8 рақам ҲАМОН мемонад.
#:
#: Ҳадди гузошташуда каме баландтар аст, то тағйири хурди қабати auth тестро
#: сурх накунад — вале на он қадар, ки як даъвати сервиси домен дар давр
#: (N+1) аз назар афтад: 8 лоиҳа × ҳатто 3 пурсиш аллакай аз ҳадд мебарояд.
#:
#: +1 дар Phase 11 W5: дарвозаи entitlement (``RequiresFeature``) як
#: ``SELECT``-и СОБИТи обуна илова мекунад. Он аз шумораи лоиҳа вобаста НЕСТ,
#: бинобар ин маънои ин буҷетҳо — «нарх аз миқдори маълумот вобаста нест» —
#: бетағйир мемонад.
DASHBOARD_QUERY_BUDGET = 37
PROJECTS_QUERY_BUDGET = 37
KPI_VALUES_QUERY_BUDGET = 111


def test_dashboard_query_count_is_independent_of_project_count(
    world, auth_client, django_assert_max_num_queries
):
    client = auth_client(world["owner"], world["company"])
    with django_assert_max_num_queries(DASHBOARD_QUERY_BUDGET):
        response = client.get(fx.DASHBOARD_URL)
    assert response.status_code == 200, response.content

    # Панҷ лоиҳаи ИЛОВАГӢ — буҷет набояд тағйир ёбад.
    for _ in range(5):
        fx.build_healthy(world["company"])
    cache.clear()
    with django_assert_max_num_queries(DASHBOARD_QUERY_BUDGET):
        response = client.get(fx.DASHBOARD_URL)
    assert response.status_code == 200
    assert response.json()["projects"] == 8


def test_project_list_query_count(world, auth_client, django_assert_max_num_queries):
    client = auth_client(world["owner"], world["company"])
    with django_assert_max_num_queries(PROJECTS_QUERY_BUDGET):
        response = client.get(fx.PROJECTS_URL)
    assert response.status_code == 200, response.content
    assert response.json()["count"] == 3


def test_kpi_values_query_count(world, auth_client, django_assert_max_num_queries):
    """``kpis/values/`` вазнинтарин дарвоза аст (ду давра ҳисоб мешавад),
    вале ҳамоно СОБИТ: ҳадафҳо дар ЯК пурсиш ҳал мешаванд, на 52-то."""
    client = auth_client(world["owner"], world["company"])
    with django_assert_max_num_queries(KPI_VALUES_QUERY_BUDGET):
        response = client.get(fx.KPI_VALUES_URL)
    assert response.status_code == 200, response.content

    for _ in range(5):
        fx.build_healthy(world["company"])
    cache.clear()
    with django_assert_max_num_queries(KPI_VALUES_QUERY_BUDGET):
        response = client.get(fx.KPI_VALUES_URL)
    assert response.status_code == 200


def test_dashboard_api_returns_cards_and_health(world, auth_client):
    client = auth_client(world["owner"], world["company"])
    body = client.get(fx.DASHBOARD_URL).json()
    assert {card["code"] for card in body["cards"]} >= {"projects", "budget", "actual"}
    assert set(body["health"]) == {"healthy", "watch", "at_risk", "critical"}
    assert sum(body["health"].values()) == 3


def test_dashboard_api_hides_financial_cards_without_permission(world, auth_client, make_user):
    user = make_user(f"pm5-{uuid.uuid4().hex[:8]}@example.com")
    fx.staff_member(world["company"], user, role="project_manager")
    client = auth_client(user, world["company"])
    body = client.get(fx.DASHBOARD_URL).json()
    assert "budget" not in {card["code"] for card in body["cards"]}
    assert "current_budget" not in body["totals"]


def test_cross_tenant_project_query_param_returns_404(world, auth_client, make_company):
    other = fx.ready_portfolio(make_company)
    client = auth_client(world["owner"], world["company"])
    response = client.get(fx.PROJECTS_URL, {"project": str(other["healthy"].pk)})
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "executive_project_not_found"


def test_unknown_project_uuid_returns_404(world, auth_client):
    client = auth_client(world["owner"], world["company"])
    response = client.get(fx.PROJECTS_URL, {"project": str(uuid.uuid4())})
    assert response.status_code == 404


def test_compare_requires_two_to_ten_projects(world, auth_client):
    client = auth_client(world["owner"], world["company"])
    single = client.get(fx.COMPARE_URL, {"ids": str(world["healthy"].pk)})
    assert single.status_code == 400

    both = client.get(
        fx.COMPARE_URL,
        {"ids": f"{world['healthy'].pk},{world['critical'].pk}"},
    )
    assert both.status_code == 200, both.content
    body = both.json()
    assert [item["project_id"] for item in body["projects"]] == [
        str(world["healthy"].pk),
        str(world["critical"].pk),
    ]


def test_action_required_is_deterministic_and_explains_priority(world, auth_client):
    client = auth_client(world["owner"], world["company"])
    body = client.get(fx.ACTION_REQUIRED_URL).json()
    assert body["count"] > 0
    priorities = [Decimal(item["priority"]) for item in body["items"]]
    assert priorities == sorted(priorities, reverse=True)
    first = body["items"][0]
    assert set(first["priority_inputs"]) == {
        "severity_weight",
        "impact_weight",
        "overdue_age_factor",
        "overdue_days",
    }
    inputs = first["priority_inputs"]
    expected = (
        Decimal(inputs["severity_weight"])
        * Decimal(inputs["impact_weight"])
        * Decimal(inputs["overdue_age_factor"])
    )
    assert Decimal(first["priority"]) == expected.quantize(Decimal("0.0001"))
    assert first["source_link"]["type"] == "project"
    # Ду даъвати пайдарпай ҲАМОН тартибро медиҳанд.
    again = client.get(fx.ACTION_REQUIRED_URL).json()
    assert [item["code"] for item in again["items"]] == [item["code"] for item in body["items"]]


def test_action_required_hides_financial_rule_without_permission(world, auth_client, make_user):
    user = make_user(f"pm6-{uuid.uuid4().hex[:8]}@example.com")
    membership = fx.staff_member(world["company"], user, role="project_manager")
    fx.assign_to_project(world["company"], user, world["critical"])
    assert not authz.has_permission(membership, "executive.view_financial")
    client = auth_client(user, world["company"])
    body = client.get(fx.ACTION_REQUIRED_URL).json()
    assert "cost.budget_overrun" not in {item["code"] for item in body["items"]}


def test_project_detail_splits_sections(world, auth_client):
    client = auth_client(world["owner"], world["company"])
    url = f"{fx.PROJECTS_URL}{world['critical'].pk}/"
    body = client.get(url).json()
    assert set(body["sections"]) >= {
        "finance",
        "progress",
        "schedule",
        "quality",
        "procurement",
        "sales",
        "customers",
    }
    assert body["health"]["status"] == "critical"


def test_kpi_values_endpoint_filters_by_domain(world, auth_client):
    client = auth_client(world["owner"], world["company"])
    body = client.get(fx.KPI_VALUES_URL, {"domain": "inventory"}).json()
    assert body["count"] > 0
    assert {item["domain"] for item in body["kpis"]} == {"inventory"}


def test_kpi_values_endpoint_rejects_unknown_domain(world, auth_client):
    client = auth_client(world["owner"], world["company"])
    response = client.get(fx.KPI_VALUES_URL, {"domain": "astrology"})
    assert response.status_code == 400
