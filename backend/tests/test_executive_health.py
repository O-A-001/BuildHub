"""Phase 10 — саломатии лоиҳа (§28, §29, §137, §138).

Ду чизи ҳалкунанда санҷида мешавад:

1. **Ҳар ченак сабаби МОШИНӢ медиҳад** — саломатӣ рақами black-box нест ва
   UI бояд битавонад «чаро сурх?»-ро ҷавоб диҳад.
2. **Бекоркунии дастӣ ҳолати системавиро ПИНҲОН НАМЕКУНАД** — маҳз ҳамин
   ҷо асбоби ошкор ба асбоби пинҳон табдил меёбад, агар кас беэҳтиётӣ кунад.
"""

from __future__ import annotations

import datetime as dt
import uuid
from decimal import Decimal

import pytest
from django.core.cache import cache
from django.utils import timezone

from apps.executive import services_engine as engine
from apps.executive import services_health as health
from apps.executive.models_portfolio import ProjectHealthOverride
from tests import executive_fixtures as fx

pytestmark = [pytest.mark.django_db]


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
        world["company"], membership=membership or world["membership"], now=_now(), **kwargs
    )


def _health_for(world, key, **kwargs):
    query = _query(world, period="year", **kwargs)
    rows = engine.project_row_map(engine.project_kpi_rows(query))
    return query, health.project_health(query, rows[str(world[key].pk)])


# =============================================================================
# 1. Се сенария → се ҳолати гуногун
# =============================================================================
def test_healthy_project_is_healthy(world):
    _query_obj, result = _health_for(world, "healthy")
    assert result["status"] == health.HEALTH_HEALTHY
    assert result["system_status"] == health.HEALTH_HEALTHY
    assert result["score"] == 0
    assert result["blocking_dimensions"] == []


def test_at_risk_project_is_not_healthy(world):
    _query_obj, result = _health_for(world, "at_risk")
    assert result["status"] in (health.HEALTH_WATCH, health.HEALTH_AT_RISK, health.HEALTH_CRITICAL)
    assert result["score"] > 0


def test_critical_project_is_critical_and_names_the_blocking_dimension(world):
    _query_obj, result = _health_for(world, "critical")
    assert result["status"] == health.HEALTH_CRITICAL
    # Ҳам ҷадвал (қафомонии 45-рӯза), ҳам хароҷот, ҳам сифат бояд ҳукм диҳанд.
    assert health.DIM_SCHEDULE in result["blocking_dimensions"]
    assert health.DIM_COST in result["blocking_dimensions"]
    assert health.DIM_QUALITY in result["blocking_dimensions"]


# =============================================================================
# 2. Ҳеҷ score-и black-box: ҳар ченак сабаб ва ҷазои худро дорад
# =============================================================================
def test_every_dimension_reports_reason_and_points(world):
    _query_obj, result = _health_for(world, "critical")
    codes = [dimension["code"] for dimension in result["dimensions"]]
    assert codes == list(health.DIMENSION_CODES)
    for dimension in result["dimensions"]:
        assert dimension["status"] in (
            health.STATUS_GOOD,
            health.STATUS_WARNING,
            health.STATUS_CRITICAL,
            health.STATUS_UNKNOWN,
        )
        assert dimension["points"] == health.POINTS[dimension["status"]]
        assert dimension["reason_key"].startswith(f"executive.health.{dimension['code']}.")
        assert isinstance(dimension["detail"], dict)
    assert result["score"] == sum(d["points"] for d in result["dimensions"])


def test_schedule_dimension_thresholds_come_from_constants(world):
    _query_obj, result = _health_for(world, "critical")
    schedule = next(d for d in result["dimensions"] if d["code"] == health.DIM_SCHEDULE)
    assert schedule["status"] == health.STATUS_CRITICAL
    assert schedule["detail"]["delay_days"] == fx.CRITICAL_DELAY_DAYS
    assert schedule["detail"]["critical_delay_days"] == health.SCHEDULE_DELAY_CRITICAL_DAYS


def test_dimension_without_data_is_unknown_and_free_of_penalty(world):
    """Лоиҳаи НАВ набояд танҳо аз сабаби холӣ будан «сурх» шавад."""
    empty = fx.make_project(world["company"], code="EMPTY1", name="Лоиҳаи холӣ")
    query = _query(world)
    rows = engine.project_row_map(engine.project_kpi_rows(query))
    result = health.project_health(query, rows[str(empty.pk)])
    statuses = {d["code"]: d["status"] for d in result["dimensions"]}
    assert statuses[health.DIM_SCHEDULE] == health.STATUS_UNKNOWN
    assert statuses[health.DIM_COST] == health.STATUS_UNKNOWN
    assert statuses[health.DIM_WORKFORCE] == health.STATUS_UNKNOWN
    assert result["system_status"] == health.HEALTH_HEALTHY


def test_stale_snapshot_makes_schedule_unknown_not_good(world):
    """Сурати кӯҳна «сабз» намедиҳад — хулоса дар бораи ҷадвал тахмин мешавад."""
    from apps.construction.models_progress import ProgressSnapshot

    project = world["healthy"]
    ProgressSnapshot.objects.filter(project=project).update(
        snapshot_date=fx.TODAY - dt.timedelta(days=health.SCHEDULE_SNAPSHOT_STALE_DAYS + 5)
    )
    cache.clear()
    _query_obj, result = _health_for(world, "healthy")
    schedule = next(d for d in result["dimensions"] if d["code"] == health.DIM_SCHEDULE)
    assert schedule["status"] == health.STATUS_UNKNOWN
    assert schedule["reason_key"].endswith("stale_snapshot")


def test_cost_dimension_is_unknown_without_financial_permission(world, make_user):
    """Бе ``view_financial`` ченаки хароҷот ҷазо НАМЕДИҲАД (``unknown``)."""
    user = make_user(f"pm-{uuid.uuid4().hex[:8]}@example.com")
    membership = fx.staff_member(world["company"], user, role="project_manager")
    fx.assign_to_project(world["company"], user, world["critical"])
    query = _query(world, membership=membership, period="year")
    rows = engine.project_row_map(engine.project_kpi_rows(query))
    result = health.project_health(query, rows[str(world["critical"].pk)])
    cost = next(d for d in result["dimensions"] if d["code"] == health.DIM_COST)
    assert cost["status"] == health.STATUS_UNKNOWN
    assert cost["points"] == 0
    assert cost["reason_key"].endswith("no_access")


# =============================================================================
# 3. Бекоркунии дастӣ (§138) — ТЕСТИ №15
# =============================================================================
def test_override_never_hides_system_status(world):
    query = _query(world, period="year")
    rows = engine.project_row_map(engine.project_kpi_rows(query))
    row = rows[str(world["critical"].pk)]
    override = ProjectHealthOverride.objects.create(
        company=world["company"],
        project=world["critical"],
        manual_status=health.HEALTH_HEALTHY,
        reason="Қафомонӣ бо тағйири шартнома тасдиқ шудааст.",
        set_by=world["owner"],
    )
    result = health.project_health(query, row, override=override)
    assert result["status"] == health.HEALTH_HEALTHY
    # ВА ҳолати системавӣ ҳамоно намоён аст.
    assert result["system_status"] == health.HEALTH_CRITICAL
    assert result["override"]["reason"] == override.reason
    assert result["override"]["manual_status"] == health.HEALTH_HEALTHY


def test_expired_override_is_ignored(world):
    override = ProjectHealthOverride(
        manual_status=health.HEALTH_HEALTHY,
        reason="Кӯҳна",
        expires_at=timezone.now() - dt.timedelta(days=1),
    )
    assert health.active_override(override) is None


def test_override_requires_reason_at_database_level(world):
    """Сабаб МАҶБУР аст — маҳдудият дар БАЗА, на танҳо дар serializer."""
    from django.db import IntegrityError, transaction

    with pytest.raises(IntegrityError), transaction.atomic():
        ProjectHealthOverride.objects.create(
            company=world["company"],
            project=world["healthy"],
            manual_status=health.HEALTH_HEALTHY,
            reason="",
        )


def test_override_api_round_trip(world, auth_client):
    client = auth_client(world["owner"], world["company"])
    url = f"/api/v1/executive/projects/{world['critical'].pk}/health-override/"

    empty = client.get(url)
    assert empty.status_code == 200
    assert empty.json() == {"override": None}

    created = client.put(
        url,
        {"manual_status": "watch", "reason": "Бо мудири лоиҳа мувофиқа шуд."},
        format="json",
    )
    assert created.status_code == 200, created.content
    assert created.json()["override"]["manual_status"] == "watch"

    # Ҳолати системавӣ дар ҷавоби рӯйхат ҳамоно ``critical`` мемонад.
    cache.clear()
    listing = client.get(fx.PROJECTS_URL).json()
    row = next(
        item for item in listing["projects"] if item["project_id"] == str(world["critical"].pk)
    )
    assert row["health"]["status"] == "watch"
    assert row["health"]["system_status"] == "critical"

    removed = client.delete(url)
    assert removed.status_code == 204


def test_override_rejects_blank_reason_via_api(world, auth_client):
    client = auth_client(world["owner"], world["company"])
    url = f"/api/v1/executive/projects/{world['healthy'].pk}/health-override/"
    response = client.put(url, {"manual_status": "healthy", "reason": "   "}, format="json")
    assert response.status_code in (400, 422)


def test_override_rejects_unknown_status(world, auth_client):
    client = auth_client(world["owner"], world["company"])
    url = f"/api/v1/executive/projects/{world['healthy'].pk}/health-override/"
    response = client.put(url, {"manual_status": "excellent", "reason": "чаро не"}, format="json")
    assert response.status_code == 400


# =============================================================================
# 4. Шумориши саломатӣ
# =============================================================================
def test_health_counts_always_carry_all_four_keys(world):
    query = _query(world, period="year")
    rows = engine.project_kpi_rows(query)
    counts = health.health_counts(health.project_health(query, row) for row in rows)
    assert set(counts) == set(health.HEALTH_STATUSES)
    assert sum(counts.values()) == len(rows)


def test_points_table_matches_documented_policy():
    """Ҷазоҳо константаанд — тағйири хомӯши сиёсат ин ҷо сурх мешавад."""
    assert health.POINTS[health.STATUS_GOOD] == 0
    assert health.POINTS[health.STATUS_UNKNOWN] == 0
    assert health.POINTS[health.STATUS_WARNING] == 1
    assert health.POINTS[health.STATUS_CRITICAL] == 3
    assert health.WATCH_POINTS < health.AT_RISK_POINTS
    assert set(health.CRITICAL_DIMENSIONS) == {
        health.DIM_SCHEDULE,
        health.DIM_COST,
        health.DIM_QUALITY,
    }


def test_customer_dimension_uses_overdue_ratio(world):
    _query_obj, result = _health_for(world, "critical")
    customer = next(d for d in result["dimensions"] if d["code"] == health.DIM_CUSTOMER)
    assert customer["status"] in (health.STATUS_WARNING, health.STATUS_CRITICAL)
    ratio = Decimal(customer["detail"]["overdue_ratio"])
    assert ratio >= health.CUSTOMER_OVERDUE_RATIO_WARNING
