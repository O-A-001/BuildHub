"""Phase 10.9 — суратгирӣ ва тренд (§81, §82, §136).

Се чизи ХОМӮШ вайроншаванда ин ҷо баста мешаванд:

* upsert-и сурат — ду иҷро дар як рӯз ЯК сатр, рӯзи гузашта бознависӣ
  намешавад (ҳамон қоидаи ``construction.services_rollup.capture_snapshots``);
* scope — сатри сатҳи ШИРКАТ ба корбари МАҲДУД намеравад;
* §136 — ҷавоб ошкоро мегӯяд, ки рақам аз сурат аст ё зинда.
"""

from __future__ import annotations

import datetime as dt
import uuid
from decimal import Decimal

import pytest
from django.core.cache import cache
from django.utils import timezone

from apps.executive import services_engine as engine
from apps.executive import services_trends as trends
from apps.executive.models_snapshot import ExecutiveSnapshot, SnapshotSource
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
    return timezone.make_aware(dt.datetime.combine(fx.TODAY, dt.time(12, 0)))


def _query(world, membership=None, **kwargs):
    return engine.build_query(
        world["company"],
        membership=membership or world["membership"],
        now=_now(),
        **kwargs,
    )


def _capture(world, *, as_of=None):
    return trends.capture_executive_snapshots(world["company"], as_of=as_of)


# =============================================================================
# 1. Upsert-и сурат
# =============================================================================
def test_capture_writes_one_company_row_and_one_row_per_project(world):
    rows = _capture(world)
    company_rows = [row for row in rows if row.project_id is None]

    assert len(company_rows) == 1
    assert len(rows) == 1 + 3  # ширкат + се лоиҳаи фикстура
    assert ExecutiveSnapshot.objects.for_company(world["company"]).count() == 4


def test_capture_twice_in_one_day_keeps_a_single_row(world):
    """Ду иҷро дар як рӯз → ЯК сатр (upsert, на append).

    Бе ин, вазифаи ҳаррӯза пас аз як retry ду сатри ҳамон рӯзро месохт ва
    тренд қуллаи бардурӯғ нишон медод.
    """
    first = _capture(world)
    second = _capture(world)

    assert ExecutiveSnapshot.objects.for_company(world["company"]).count() == 4
    assert {row.pk for row in first} == {row.pk for row in second}


def test_past_day_is_never_overwritten(world):
    """Сурати рӯзи ГУЗАШТА бознависӣ намешавад — ҳисоботи баста бояд собит бимонад."""
    yesterday = timezone.localdate() - dt.timedelta(days=1)
    _capture(world, as_of=yesterday)
    row = ExecutiveSnapshot.objects.for_company(world["company"]).get(
        project__isnull=True, snapshot_date=yesterday
    )
    row.metrics = {"sales.units_sold": "999.00"}
    row.save(update_fields=["metrics"])

    _capture(world, as_of=yesterday)
    row.refresh_from_db()
    assert row.metrics == {"sales.units_sold": "999.00"}


def test_today_row_is_refreshed(world):
    """Сурати рӯзи ҶОРӢ навсозӣ мешавад — он ҳанӯз ҳолати кории имрӯза аст."""
    _capture(world)
    row = ExecutiveSnapshot.objects.for_company(world["company"]).get(
        project__isnull=True, snapshot_date=timezone.localdate()
    )
    before = row.row_version
    row.metrics = {"sales.units_sold": "0.00"}
    row.save(update_fields=["metrics"])

    _capture(world)
    row.refresh_from_db()
    assert row.row_version > before
    assert row.metrics != {"sales.units_sold": "0.00"}


def test_metrics_are_stored_as_strings(world):
    """Рақамҳо дар JSON САТРанд — ниг. docstring-и ``models_snapshot``."""
    _capture(world)
    row = ExecutiveSnapshot.objects.for_company(world["company"]).get(project__isnull=True)

    assert row.metrics, "сурат бояд холӣ набошад"
    assert all(isinstance(value, str) for value in row.metrics.values())
    assert set(row.metrics) <= set(trends.TREND_METRIC_CODES)
    assert row.source == SnapshotSource.DAILY_TASK


def test_company_row_sums_project_rows_for_sum_metrics(world):
    """Сатри ширкат = ҷамъи сатрҳои лоиҳа (барои ченаки ``sum``)."""
    rows = _capture(world)
    company = next(row for row in rows if row.project_id is None)
    projects = [row for row in rows if row.project_id is not None]

    expected = sum((Decimal(row.metrics["sales.units_sold"]) for row in projects), Decimal("0"))
    assert Decimal(company.metrics["sales.units_sold"]) == expected


def test_company_row_averages_progress(world):
    """«Пешрафт 40%»-и ду лоиҳа 80% намешавад — ченаки ``avg``."""
    rows = _capture(world)
    company = next(row for row in rows if row.project_id is None)
    projects = [row for row in rows if row.project_id is not None]

    values = [Decimal(row.metrics["construction.progress_actual"]) for row in projects]
    expected = sum(values, Decimal("0")) / Decimal(len(values))
    assert Decimal(company.metrics["construction.progress_actual"]) == expected.quantize(
        Decimal("0.01")
    )


# =============================================================================
# 2. Тренд — тиреза, манбаъ, delta
# =============================================================================
def test_trend_without_snapshots_falls_back_to_a_live_point(world):
    """§136 — ҳанӯз сурат нест → ЯК нуқтаи зинда бо ``source="live"``."""
    payload = trends.trend(_query(world), metric_code="sales.units_sold")

    assert payload["source"] == "live"
    assert len(payload["points"]) == 1
    assert payload["points"][0]["date"] == fx.TODAY
    assert payload["as_of"] == fx.TODAY


def test_trend_reads_snapshots_when_they_exist(world):
    for offset in range(3):
        _capture(world, as_of=timezone.localdate() - dt.timedelta(days=offset))
    payload = trends.trend(_query(world), metric_code="sales.units_sold", window_code="30d")

    assert payload["source"] == "snapshot"
    assert len(payload["points"]) == 3
    assert payload["as_of"] == timezone.localdate()


@pytest.mark.parametrize("window", sorted(trends.TREND_WINDOWS))
def test_every_window_is_accepted_and_echoed(world, window):
    _capture(world)
    payload = trends.trend(_query(world), metric_code="finance.budget", window_code=window)

    assert payload["window"] == window
    expected_from = fx.TODAY - dt.timedelta(days=trends.TREND_WINDOWS[window] - 1)
    assert payload["date_from"] == expected_from
    assert payload["date_to"] == fx.TODAY


def test_unknown_window_is_rejected_with_the_date_range_code(world):
    from apps.common import exceptions as err

    with pytest.raises(err.ExecutiveDateRangeInvalid):
        trends.trend(_query(world), metric_code="finance.budget", window_code="42d")


def test_unknown_metric_is_rejected(world):
    from apps.common import exceptions as err

    with pytest.raises(err.ValidationError):
        trends.trend(_query(world), metric_code="finance.unicorn")


def test_table_carries_server_side_delta(world):
    """§82 — ҳам диаграмма ҳам ҷадвал; ``delta`` дар СЕРВЕР ҳисоб мешавад."""
    for offset in (1, 0):
        _capture(world, as_of=timezone.localdate() - dt.timedelta(days=offset))
    payload = trends.trend(_query(world), metric_code="finance.actual", window_code="7d")

    assert len(payload["table"]) == len(payload["points"])
    assert payload["table"][0]["delta"] is None
    assert payload["table"][0]["delta_percent"] is None
    for row in payload["table"][1:]:
        assert row["delta"] is not None


def test_twelve_month_window_groups_by_month(world):
    """``12m`` як нуқта ба МОҲ медиҳад — сурати ОХИРИНИ он моҳ."""
    today = timezone.localdate()
    for offset in (0, 1, 40):
        _capture(world, as_of=today - dt.timedelta(days=offset))
    payload = trends.trend(_query(world), metric_code="finance.budget", window_code="12m")

    months = {(point["date"].year, point["date"].month) for point in payload["points"]}
    assert len(payload["points"]) == len(months)
    assert payload["points"][-1]["date"] == today


# =============================================================================
# 3. Иҷозат ва scope
# =============================================================================
def test_metric_of_a_forbidden_domain_is_denied(world):
    from apps.common import exceptions as err

    query = _query(world)
    stripped = engine.ExecutiveQuery(
        **{
            **query.__dict__,
            "permissions": frozenset(query.permissions - {"executive.view_financial"}),
        }
    )
    with pytest.raises(err.ExecutiveAccessDenied):
        trends.trend(stripped, metric_code="finance.budget")


def test_restricted_scope_never_reads_the_company_level_row(world, make_user):
    """Корбари МАҲДУД сатри сатҳи ширкатро НАМЕБИНАД.

    Сатри ``project IS NULL`` ҷамъи тамоми портфел аст; додани он ба менеҷери
    як лоиҳа маҳз ҳамон дарзи scope мебуд, ки §107 мебандад.
    """
    _capture(world)
    query = _query(world)
    company_row = ExecutiveSnapshot.objects.for_company(world["company"]).get(project__isnull=True)
    scoped = engine.ExecutiveQuery(**{**query.__dict__, "project_ids": (world["at_risk"].pk,)})
    payload = trends.trend(scoped, metric_code="sales.units_sold", window_code="7d")
    project_row = ExecutiveSnapshot.objects.for_company(world["company"]).get(
        project=world["at_risk"]
    )

    assert payload["source"] == "snapshot"
    assert payload["points"][-1]["value"] == project_row.metrics["sales.units_sold"]
    assert payload["points"][-1]["value"] != company_row.metrics["sales.units_sold"]


def test_snapshots_are_isolated_between_tenants(world, make_company):
    other = fx.ready_portfolio(make_company)
    _capture(world)
    _capture(other)

    payload = trends.trend(_query(world), metric_code="sales.units_sold", window_code="7d")
    own_total = Decimal(
        ExecutiveSnapshot.objects.for_company(world["company"])
        .get(project__isnull=True)
        .metrics["sales.units_sold"]
    )
    assert Decimal(payload["points"][-1]["value"]) == own_total


# =============================================================================
# 4. API
# =============================================================================
def test_trend_endpoint_returns_chart_and_table(world, auth_client):
    _capture(world)
    client = auth_client(world["owner"], world["company"])
    response = client.get(fx.TRENDS_URL, {"metric": "finance.budget", "window": "7d"})

    assert response.status_code == 200
    body = response.json()
    assert body["metric"] == "finance.budget"
    assert body["source"] in {"snapshot", "live"}
    assert "points" in body and "table" in body


def test_metric_catalog_hides_forbidden_metrics(world, make_user, auth_client):
    """Ченаки домени манъшуда дар каталог НЕСТ — тугмаи ҳамеша-403 сохта намешавад."""
    user = make_user(f"pm-{uuid.uuid4().hex[:8]}@example.com")
    fx.staff_member(world["company"], user, role="project_manager")
    fx.assign_to_project(world["company"], user, world["healthy"])
    client = auth_client(user, world["company"])

    response = client.get(fx.TREND_METRICS_URL)
    assert response.status_code == 200
    codes = {item["code"] for item in response.json()["metrics"]}
    assert "sales.units_sold" in codes
    assert "finance.budget" not in codes
