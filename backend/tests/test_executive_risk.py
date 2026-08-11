"""Phase 10.5 — феҳристи хатар.

Мавзӯи асосии файл: **``exposure``/``level`` СЕРВЕРианд ва хатари системавӣ
ИДЕМПОТЕНТ**. Ҳамин ки клиент ``exposure``-ро таъин карда тавонад ё
муҳаррики автоматӣ дар як шароит ду сатр созад, феҳрист ҳамчун асбоби
қарорӣ маъно гум мекунад — ва тестҳои поин маҳз ҳамон лаҳзаҳоро мебанданд.
"""

from __future__ import annotations

import datetime as dt
import uuid

import pytest
from django.core.cache import cache

from apps.common import exceptions as err
from apps.executive import services_engine as engine
from apps.executive import services_risk
from apps.executive.models_risk import (
    ProjectRisk,
    RiskLevel,
    RiskStatus,
    RiskVisibility,
    risk_level_for,
)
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


def _client(auth_client, world):
    return auth_client(world["owner"], world["company"])


# =============================================================================
# 1. ``exposure`` ва ``level`` — СЕРВЕРӢ
# =============================================================================
def test_exposure_is_probability_times_impact(world):
    risk = fx.make_risk(world["company"], probability=4, impact=5)
    assert risk.exposure == 20
    assert risk.level == RiskLevel.CRITICAL


@pytest.mark.parametrize(
    ("exposure", "level"),
    [
        (1, "low"),
        (4, "low"),
        (5, "medium"),
        (9, "medium"),
        (10, "high"),
        (15, "high"),
        (16, "critical"),
        (25, "critical"),
    ],
)
def test_level_thresholds_are_documented_constants(exposure, level):
    """Остонаҳо ≤4 low, ≤9 medium, ≤15 high, >15 critical."""
    assert risk_level_for(exposure) == level


def test_client_cannot_send_exposure_or_level(auth_client, world):
    """Майдонҳои ҳосилшуда дар вуруд НЕСТАНД — сервер онҳоро аз нав месозад."""
    client = _client(auth_client, world)
    response = client.post(
        fx.RISKS_URL,
        {
            "title": "Кӯшиши бознависӣ",
            "category_code": "schedule",
            "probability": 2,
            "impact": 2,
            # Ин ду майдон бояд ХОМӮШОНА партофта шаванд.
            "exposure": 25,
            "level": "critical",
        },
        format="json",
    )
    assert response.status_code == 201, response.data
    assert response.data["exposure"] == 4
    assert response.data["level"] == RiskLevel.LOW


def test_assess_updates_exposure_and_writes_review(world):
    risk = fx.make_risk(world["company"], probability=1, impact=1)
    services_risk.assess_risk(
        risk=risk, probability=5, impact=4, actor=world["owner"], comment="аз нав баҳо"
    )
    risk.refresh_from_db()
    assert risk.exposure == 20
    assert risk.level == RiskLevel.CRITICAL
    review = risk.reviews.first()
    assert (review.old_probability, review.new_probability) == (1, 5)
    assert (review.old_impact, review.new_impact) == (1, 4)
    # Аввалин баҳогузорӣ ҳамроҳи худи хатар сохта шуда буд + ҳозира.
    assert risk.assessments.count() == 2


def test_assessment_out_of_range_is_rejected(world):
    risk = fx.make_risk(world["company"])
    with pytest.raises(err.RiskAssessmentInvalid):
        services_risk.assess_risk(risk=risk, probability=7, impact=2, actor=world["owner"])


# =============================================================================
# 2. Матритсаи гузариш (§110)
# =============================================================================
def test_transition_matrix_follows_the_chain(world):
    risk = fx.make_risk(world["company"])
    for to_status in (RiskStatus.ASSESSING, RiskStatus.MITIGATING, RiskStatus.MONITORING):
        services_risk.transition_risk(risk=risk, to_status=to_status, actor=world["owner"])
        assert risk.status == to_status
    services_risk.transition_risk(
        risk=risk, to_status=RiskStatus.CLOSED, actor=world["owner"], reason="бартараф шуд"
    )
    assert risk.status == RiskStatus.CLOSED
    assert risk.closed_at is not None
    assert [row.to_status for row in risk.status_history.all()] == [
        RiskStatus.IDENTIFIED,
        RiskStatus.ASSESSING,
        RiskStatus.MITIGATING,
        RiskStatus.MONITORING,
        RiskStatus.CLOSED,
    ]


def test_invalid_transition_is_rejected(world):
    risk = fx.make_risk(world["company"])
    with pytest.raises(err.RiskTransitionInvalid):
        services_risk.transition_risk(
            risk=risk, to_status=RiskStatus.CLOSED, actor=world["owner"], reason="х"
        )


def test_terminal_status_is_terminal(world):
    risk = fx.make_risk(world["company"])
    services_risk.transition_risk(
        risk=risk, to_status=RiskStatus.CANCELLED, actor=world["owner"], reason="бекор"
    )
    with pytest.raises(err.RiskTransitionInvalid):
        services_risk.transition_risk(
            risk=risk, to_status=RiskStatus.ASSESSING, actor=world["owner"]
        )


@pytest.mark.parametrize(
    "path",
    [
        (RiskStatus.CANCELLED,),
        (RiskStatus.ASSESSING, RiskStatus.MITIGATING, RiskStatus.MONITORING, RiskStatus.ACCEPTED),
    ],
)
def test_reason_is_mandatory_for_closing_statuses(world, path):
    risk = fx.make_risk(world["company"])
    for to_status in path[:-1]:
        services_risk.transition_risk(risk=risk, to_status=to_status, actor=world["owner"])
    with pytest.raises(err.RiskTransitionInvalid):
        services_risk.transition_risk(
            risk=risk, to_status=path[-1], actor=world["owner"], reason="   "
        )


def test_closed_risk_rejects_assessment(world):
    risk = fx.make_risk(world["company"])
    services_risk.transition_risk(
        risk=risk, to_status=RiskStatus.CANCELLED, actor=world["owner"], reason="бекор"
    )
    with pytest.raises(err.RiskTransitionInvalid):
        services_risk.assess_risk(risk=risk, probability=2, impact=2, actor=world["owner"])


# =============================================================================
# 3. §108 — ``restricted`` танҳо бо ``executive.view_sensitive``
# =============================================================================
def test_restricted_risk_is_invisible_without_view_sensitive(auth_client, world, make_user):
    restricted = fx.make_risk(
        world["company"], visibility=RiskVisibility.RESTRICTED, title="Даъвои судӣ"
    )
    normal = fx.make_risk(world["company"], title="Хатари муқаррарӣ")

    user = make_user()
    # ``project_manager`` ``view_sensitive`` надорад, вале ``executive.view``
    # дорад — маҳз ҳамин комбинатсия сӯрохро ошкор мекунад.
    fx.staff_member(world["company"], user, role="project_manager")
    fx.assign_to_project(world["company"], user, world["healthy"])
    client = auth_client(user, world["company"])

    listed = client.get(fx.RISKS_URL)
    assert listed.status_code == 200
    ids = {row["id"] for row in listed.data["results"]}
    assert str(restricted.pk) not in ids
    assert str(normal.pk) in ids

    assert client.get(f"{fx.RISKS_URL}{restricted.pk}/").status_code == 404


def test_restricted_risk_is_visible_for_owner(auth_client, world):
    restricted = fx.make_risk(world["company"], visibility=RiskVisibility.RESTRICTED)
    client = _client(auth_client, world)
    assert client.get(f"{fx.RISKS_URL}{restricted.pk}/").status_code == 200


# =============================================================================
# 4. Scope-и лоиҳа
# =============================================================================
def test_risk_of_project_outside_scope_is_404(auth_client, world, make_user):
    outside = fx.make_risk(world["company"], project=world["critical"], title="Берун аз scope")
    inside = fx.make_risk(world["company"], project=world["healthy"], title="Дар scope")

    user = make_user()
    fx.staff_member(world["company"], user, role="project_manager")
    fx.assign_to_project(world["company"], user, world["healthy"])
    client = auth_client(user, world["company"])

    listed = client.get(fx.RISKS_URL)
    ids = {row["id"] for row in listed.data["results"]}
    assert str(inside.pk) in ids
    assert str(outside.pk) not in ids
    assert client.get(f"{fx.RISKS_URL}{outside.pk}/").status_code == 404


def test_cross_tenant_risk_is_404(auth_client, world, make_company):
    other = fx.ready_portfolio(make_company, name="Ширкати бегона", slug="alien-risk")
    alien = fx.make_risk(other["company"])
    client = _client(auth_client, world)
    assert client.get(f"{fx.RISKS_URL}{alien.pk}/").status_code == 404


# =============================================================================
# 5. Хатари ХУДКОР (§53, §54) — идемпотентӣ
# =============================================================================
def _suggest(world):
    query = engine.build_query(world["company"], membership=world["membership"])
    return services_risk.suggest_system_risks(query, actor=world["owner"])


def test_system_risks_are_created_from_deterministic_rules(world):
    created = _suggest(world)
    codes = {(risk.project_id, risk.rule_code) for risk in created}
    # Лоиҳаи бӯҳронӣ 45 рӯз қафо мондааст ва аз буҷет баромадааст.
    assert (world["critical"].pk, "schedule_delay") in codes
    assert (world["critical"].pk, "cost_overrun") in codes
    assert (world["critical"].pk, "quality_critical_defects") in codes
    for risk in created:
        assert risk.status == RiskStatus.IDENTIFIED
        assert risk.rule_code  # ҳамеша ҳамчун СИСТЕМАВӢ нишон дода мешавад
        assert risk.source != "manual"


def test_same_condition_twice_creates_one_risk(world):
    first = _suggest(world)
    cache.clear()
    second = _suggest(world)
    assert first
    assert second == []
    open_rows = ProjectRisk.objects.filter(
        company=world["company"], project=world["critical"], rule_code="schedule_delay"
    )
    assert open_rows.count() == 1


def test_closed_system_risk_may_be_recreated(world):
    created = _suggest(world)
    risk = next(row for row in created if row.rule_code == "schedule_delay")
    for to_status in (RiskStatus.ASSESSING, RiskStatus.MITIGATING, RiskStatus.MONITORING):
        services_risk.transition_risk(risk=risk, to_status=to_status, actor=world["owner"])
    services_risk.transition_risk(
        risk=risk, to_status=RiskStatus.CLOSED, actor=world["owner"], reason="иҷро шуд"
    )
    cache.clear()
    again = _suggest(world)
    assert any(row.rule_code == "schedule_delay" for row in again)


def test_suggest_endpoint_is_idempotent(auth_client, world):
    client = _client(auth_client, world)
    first = client.post(fx.RISK_SUGGEST_URL, {}, format="json")
    assert first.status_code == 200
    assert first.data
    cache.clear()
    second = client.post(fx.RISK_SUGGEST_URL, {}, format="json")
    assert second.status_code == 200
    assert second.data == []


# =============================================================================
# 6. Матритсаи 5×5 (§58)
# =============================================================================
def test_matrix_counts_are_correct(auth_client, world):
    fx.make_risk(world["company"], probability=1, impact=1)
    fx.make_risk(world["company"], probability=1, impact=1)
    fx.make_risk(world["company"], probability=5, impact=5)
    closed = fx.make_risk(world["company"], probability=2, impact=2)
    services_risk.transition_risk(
        risk=closed, to_status=RiskStatus.CANCELLED, actor=world["owner"], reason="бекор"
    )

    response = auth_client(world["owner"], world["company"]).get(fx.RISK_MATRIX_URL)
    assert response.status_code == 200
    body = response.data
    assert body["size"] == 5
    assert len(body["cells"]) == 25
    cells = {(cell["probability"], cell["impact"]): cell for cell in body["cells"]}
    assert cells[(1, 1)]["count"] == 2
    assert len(cells[(1, 1)]["risk_ids"]) == 2
    assert cells[(5, 5)]["count"] == 1
    assert cells[(5, 5)]["level"] == RiskLevel.CRITICAL
    # Хатари БАСТА ба матритса намеравад.
    assert cells[(2, 2)]["count"] == 0
    assert body["total"] == 3
    assert body["levels"]["critical"] == 1
    assert body["levels"]["low"] == 2


def test_matrix_hides_restricted_rows_without_permission(auth_client, world, make_user):
    fx.make_risk(
        world["company"],
        probability=5,
        impact=5,
        visibility=RiskVisibility.RESTRICTED,
        project=world["healthy"],
    )
    user = make_user()
    fx.staff_member(world["company"], user, role="project_manager")
    fx.assign_to_project(world["company"], user, world["healthy"])
    response = auth_client(user, world["company"]).get(fx.RISK_MATRIX_URL)
    assert response.status_code == 200
    assert response.data["total"] == 0


# =============================================================================
# 7. Луғати категория ва чораҳо
# =============================================================================
def test_categories_are_seeded_lazily(auth_client, world):
    response = auth_client(world["owner"], world["company"]).get(fx.RISK_CATEGORIES_URL)
    assert response.status_code == 200
    codes = {row["code"] for row in response.data["results"]}
    assert {"schedule", "cost", "quality", "procurement", "other"} <= codes
    assert all(row["is_system"] for row in response.data["results"])


def test_system_category_cannot_be_deleted(auth_client, world):
    client = _client(auth_client, world)
    client.get(fx.RISK_CATEGORIES_URL)
    category = services_risk.resolve_category(world["company"], "schedule")
    response = client.delete(f"{fx.RISK_CATEGORIES_URL}{category.pk}/")
    assert response.status_code == 422


def test_mitigation_completion_sets_progress_and_timestamp(auth_client, world):
    risk = fx.make_risk(world["company"])
    client = _client(auth_client, world)
    created = client.post(
        f"{fx.RISKS_URL}{risk.pk}/mitigations/",
        {"action": "Бригадаи иловагӣ", "due_date": str(dt.date(2026, 9, 1))},
        format="json",
    )
    assert created.status_code == 201, created.data
    mitigation_id = created.data["id"]
    done = client.patch(
        f"{fx.RISKS_URL}{risk.pk}/mitigations/{mitigation_id}/",
        {"status": "completed"},
        format="json",
    )
    assert done.status_code == 200
    assert done.data["progress_percent"] == 100
    assert done.data["completed_at"] is not None


def test_history_and_reviews_are_readable(auth_client, world):
    risk = fx.make_risk(world["company"])
    services_risk.assess_risk(risk=risk, probability=5, impact=5, actor=world["owner"])
    client = _client(auth_client, world)
    assert client.get(f"{fx.RISKS_URL}{risk.pk}/history/").status_code == 200
    reviews = client.get(f"{fx.RISKS_URL}{risk.pk}/reviews/")
    assert reviews.status_code == 200
    assert len(reviews.data) == 1


def test_unknown_risk_id_is_404(auth_client, world):
    client = _client(auth_client, world)
    assert client.get(f"{fx.RISKS_URL}{uuid.uuid4()}/").status_code == 404
