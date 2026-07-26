"""Phase 3 — муҳаррики matching-и объектҳо: детерминизм, шарҳ ва изолятсия.

Ду қабат алоҳида санҷида мешавад:

1. **Функсияҳои ТОЗА** (``_score_*``, ``score_unit``, ``normalize_weights``) —
   бе база, бо объектҳои сохтаи ``SimpleNamespace``. Маҳз ин ҷо мантиқи
   холгузорӣ мустаҳкам мешавад, зеро ҳар қоида (таҳаммули 25%, ҷаримаи 0.25 ба
   ҳуҷра, тақсими вазни омили набуда) метавонад ҳангоми рефакторинг хомӯшона
   гум шавад.
2. **Endpoint** — иҷозат, tenant, филтри ҳолат, саҳифабандӣ, парчамҳои амал,
   throttle ва **шумораи query**.

URL-ҳо мисли ``tests/test_crm_leads.py`` тавассути ``pytest.mark.urls`` васл
мешаванд — тестҳо ба тартиби васли ``apps/crm/urls.py`` вобаста набошанд.
"""

from __future__ import annotations

import uuid
from decimal import Decimal
from types import SimpleNamespace

import pytest
from django.conf import settings as dj_settings
from django.core.cache import cache
from django.test import override_settings
from django.urls import include, path

from apps.common import exceptions as err
from apps.crm import matching
from apps.crm.models import CRMContact, Lead, Opportunity, UnitInterest
from apps.memberships.models import Membership
from apps.permissions.models import Permission, Role, RolePermission
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.properties.models import (
    Building,
    Unit,
    UnitFeatureDefinition,
    UnitFeatureValue,
    UnitType,
)
from apps.reservations.models import Reservation

urlpatterns = [path("api/v1/", include("apps.crm.urls_leads"))]

pytestmark = [pytest.mark.django_db, pytest.mark.urls("tests.test_crm_matching")]

URL = "/api/v1/crm/leads/"

#: Ҳадди боло барои тести шумораи query. Дар ҳолати ҷорӣ 14 дархост иҷро
#: мешавад (auth + tenant + иҷозатҳо + lead + объектҳо + хусусиятҳо +
#: таваҷҷуҳҳо + бандҳо) — ҳама СОБИТ. Захира гузошта шудааст, вале ҳар N+1
#: фавран аз ҳад мебарояд: он ҷо ҳадди ақал +10 ва +50 query пайдо мешавад.
MAX_MATCH_QUERIES = 20


# --- ёридиҳандаҳои умумӣ ------------------------------------------------------
_PHONE_SEQ = {"n": 0}


def _member(company, user, role, *, status=Membership.Status.ACTIVE):
    membership = Membership.objects.create(company=company, user=user, status=status)
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _custom_role(company, code, permission_codes):
    """Нақши фармоишии ширкат бо маҷмӯи ДАҚИҚи иҷозатҳо.

    Ҳеҷ нақши системавӣ ``crm_lead.view``-ро бе ``unit.view`` надорад, бинобар
    ин барои санҷиши гейти дуюм нақши махсус лозим аст.
    """
    role = Role.objects.create(
        company=company, code=code, name=code, is_system=False, is_custom=True
    )
    for permission_code in permission_codes:
        RolePermission.objects.create(
            role=role, permission=Permission.objects.get(code=permission_code)
        )
    return role


def _contact(company, **extra):
    _PHONE_SEQ["n"] += 1
    return CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Тест",
        last_name="Муштарӣ",
        display_name="Тест Муштарӣ",
        primary_phone=extra.pop("primary_phone", f"99291000{_PHONE_SEQ['n']:04d}"),
        **extra,
    )


def _lead(company, *, contact=None, **extra):
    return Lead.objects.create(
        company=company,
        contact=contact or _contact(company),
        status=Lead.Status.CONTACTED,
        title="Хонаи 2-хона",
        currency="TJS",
        **extra,
    )


def _project(company, code="P1"):
    return Project.objects.create(company=company, name=f"Лоиҳа {code}", code=code)


def _building(company, project, code="B1"):
    return Building.objects.create(
        company=company, project=project, name=f"Бинои {code}", code=code
    )


def _unit(company, project, building, number, **extra):
    defaults = {
        "status": Unit.Status.AVAILABLE,
        "currency": "TJS",
        "rooms": 3,
        "total_area": Decimal("60.00"),
        "final_price": Decimal("150000.00"),
        "floor_number": 5,
    }
    defaults.update(extra)
    return Unit.objects.create(
        company=company, project=project, building=building, number=number, **defaults
    )


def _match(client, lead, body=None):
    return client.post(f"{URL}{lead.id}/match-units/", body or {}, format="json")


def _error(response):
    return response.json()["error"]


# --- объектҳои сохта барои функсияҳои ТОЗА -----------------------------------
def _fake_lead(**overrides):
    base = {
        "preferred_price_min": None,
        "preferred_price_max": None,
        "estimated_budget_min": None,
        "estimated_budget_max": None,
        "preferred_area_min": None,
        "preferred_area_max": None,
        "preferred_rooms_min": None,
        "preferred_rooms_max": None,
        "preferred_floor_min": None,
        "preferred_floor_max": None,
        "preferred_project_id": None,
        "preferred_unit_type_id": None,
        "preferred_features": [],
    }
    base.update(overrides)
    return SimpleNamespace(**base)


def _fake_unit(**overrides):
    base = {
        "pk": uuid.uuid4(),
        "currency": "TJS",
        "final_price": None,
        "current_price": None,
        "base_price": None,
        "total_area": None,
        "rooms": 0,
        "bedrooms": 0,
        "floor_number": None,
        "project_id": None,
        "unit_type_id": None,
        "status": Unit.Status.AVAILABLE,
    }
    base.update(overrides)
    return SimpleNamespace(**base)


# =============================================================================
# 1) Омили нарх (функсияи тоза)
# =============================================================================
def test_price_inside_range_scores_full():
    lead = _fake_lead(preferred_price_min=Decimal("100000"), preferred_price_max=Decimal("200000"))
    unit = _fake_unit(final_price=Decimal("150000"))
    ratio, code, params = matching._score_price(lead, unit)
    assert ratio == Decimal("1")
    assert code == "price_in_range"
    assert params["price"] == "150000.00"


def test_price_above_range_decays_linearly():
    """25% берун = 0 бал, яъне 12.5% берун маҳз нисфи бал медиҳад."""
    lead = _fake_lead(preferred_price_min=Decimal("100000"), preferred_price_max=Decimal("200000"))
    unit = _fake_unit(final_price=Decimal("225000"))
    ratio, code, params = matching._score_price(lead, unit)
    assert ratio == Decimal("0.5")
    assert code == "price_above"
    assert params["delta"] == "25000.00"


def test_price_beyond_tolerance_scores_zero():
    lead = _fake_lead(preferred_price_max=Decimal("200000"))
    unit = _fake_unit(final_price=Decimal("300000"))
    ratio, code, _params = matching._score_price(lead, unit)
    assert ratio == Decimal("0")
    assert code == "price_above"


def test_price_below_range_is_reported_separately():
    lead = _fake_lead(preferred_price_min=Decimal("100000"), preferred_price_max=Decimal("200000"))
    unit = _fake_unit(final_price=Decimal("87500"))
    ratio, code, params = matching._score_price(lead, unit)
    assert ratio == Decimal("0.5")
    assert code == "price_below"
    assert params["delta"] == "12500.00"


def test_price_falls_back_to_estimated_budget():
    """``preferred_price_*`` набошад, буҷаи тахминӣ истифода мешавад."""
    lead = _fake_lead(
        estimated_budget_min=Decimal("100000"), estimated_budget_max=Decimal("200000")
    )
    unit = _fake_unit(final_price=Decimal("120000"))
    ratio, code, _params = matching._score_price(lead, unit)
    assert (ratio, code) == (Decimal("1"), "price_in_range")


def test_price_uses_current_then_base_price_as_fallback():
    lead = _fake_lead(preferred_price_max=Decimal("200000"))
    assert matching._score_price(lead, _fake_unit(current_price=Decimal("150000")))[1] == (
        "price_in_range"
    )
    assert matching._score_price(lead, _fake_unit(base_price=Decimal("150000")))[1] == (
        "price_in_range"
    )


def test_price_without_customer_preference_is_skipped():
    """Хоҳиш надодааст -> ``None``, на 0 бал."""
    ratio, code, params = matching._score_price(_fake_lead(), _fake_unit(final_price=Decimal("1")))
    assert ratio is None
    assert (code, params) == ("", {})


def test_price_missing_on_unit_is_an_explicit_mismatch():
    """Муштарӣ пурсид, вале объект нарх надорад — ин камбудии сабт аст."""
    lead = _fake_lead(preferred_price_max=Decimal("200000"))
    ratio, code, _params = matching._score_price(lead, _fake_unit())
    assert ratio == Decimal("0")
    assert code == "price_unknown"


# =============================================================================
# 2) Омили масоҳат
# =============================================================================
def test_area_inside_range_scores_full():
    lead = _fake_lead(preferred_area_min=Decimal("50"), preferred_area_max=Decimal("70"))
    ratio, code, params = matching._score_area(lead, _fake_unit(total_area=Decimal("60")))
    assert (ratio, code) == (Decimal("1"), "area_in_range")
    assert params["area"] == "60.00"


def test_area_above_range_decays_linearly():
    lead = _fake_lead(preferred_area_min=Decimal("50"), preferred_area_max=Decimal("80"))
    ratio, code, params = matching._score_area(lead, _fake_unit(total_area=Decimal("90")))
    # таҳаммул = 80 * 0.25 = 20; фарқ = 10 -> 1 - 10/20 = 0.5
    assert ratio == Decimal("0.5")
    assert (code, params["delta"]) == ("area_above", "10.00")


def test_area_unknown_on_unit_is_mismatch_not_skip():
    lead = _fake_lead(preferred_area_max=Decimal("80"))
    ratio, code, _params = matching._score_area(lead, _fake_unit())
    assert (ratio, code) == (Decimal("0"), "area_unknown")


def test_area_without_preference_is_skipped():
    assert matching._score_area(_fake_lead(), _fake_unit(total_area=Decimal("60")))[0] is None


# =============================================================================
# 3) Омили ҳуҷраҳо
# =============================================================================
def test_rooms_exact_match_scores_full():
    lead = _fake_lead(preferred_rooms_min=3, preferred_rooms_max=3)
    ratio, code, params = matching._score_rooms(lead, _fake_unit(rooms=3))
    assert (ratio, code) == (Decimal("1"), "rooms_match")
    assert params["rooms"] == 3


def test_rooms_each_extra_room_costs_a_quarter():
    lead = _fake_lead(preferred_rooms_min=3, preferred_rooms_max=3)
    ratio, code, params = matching._score_rooms(lead, _fake_unit(rooms=4))
    assert ratio == Decimal("0.75")
    assert (code, params["delta"]) == ("rooms_more", 1)


def test_rooms_fewer_rooms_are_reported_as_fewer():
    lead = _fake_lead(preferred_rooms_min=4, preferred_rooms_max=5)
    ratio, code, params = matching._score_rooms(lead, _fake_unit(rooms=2))
    assert ratio == Decimal("0.5")
    assert (code, params["delta"]) == ("rooms_fewer", 2)


def test_rooms_averages_bedrooms_when_recorded():
    """``bedrooms`` алоҳида ҳисоб шуда, бо ``rooms`` миёна гирифта мешавад."""
    lead = _fake_lead(preferred_rooms_min=3, preferred_rooms_max=3)
    ratio, code, _params = matching._score_rooms(lead, _fake_unit(rooms=3, bedrooms=2))
    # (1.0 + 0.75) / 2
    assert ratio == Decimal("0.875")
    assert code == "rooms_match"


def test_rooms_unknown_when_unit_has_no_room_data():
    lead = _fake_lead(preferred_rooms_min=3, preferred_rooms_max=3)
    ratio, code, _params = matching._score_rooms(lead, _fake_unit(rooms=0, bedrooms=0))
    assert (ratio, code) == (Decimal("0"), "rooms_unknown")


def test_rooms_without_preference_is_skipped():
    assert matching._score_rooms(_fake_lead(), _fake_unit(rooms=3))[0] is None


# =============================================================================
# 4) Омили лоиҳа/навъ
# =============================================================================
def test_project_match_and_mismatch():
    wanted = uuid.uuid4()
    lead = _fake_lead(preferred_project_id=wanted)
    assert matching._score_project(lead, _fake_unit(project_id=wanted))[:2] == (
        Decimal("1"),
        "project_match",
    )
    assert matching._score_project(lead, _fake_unit(project_id=uuid.uuid4()))[:2] == (
        Decimal("0"),
        "project_mismatch",
    )


def test_project_and_unit_type_are_averaged():
    project_id, type_id = uuid.uuid4(), uuid.uuid4()
    lead = _fake_lead(preferred_project_id=project_id, preferred_unit_type_id=type_id)
    both = matching._score_project(lead, _fake_unit(project_id=project_id, unit_type_id=type_id))
    half = matching._score_project(
        lead, _fake_unit(project_id=project_id, unit_type_id=uuid.uuid4())
    )
    assert both[:2] == (Decimal("1"), "project_and_type_match")
    assert half[:2] == (Decimal("0.5"), "unit_type_mismatch")


def test_project_without_preference_is_skipped():
    assert matching._score_project(_fake_lead(), _fake_unit(project_id=uuid.uuid4()))[0] is None


# =============================================================================
# 5) Омили ошёна
# =============================================================================
def test_floor_inside_range_scores_full():
    lead = _fake_lead(preferred_floor_min=5, preferred_floor_max=9)
    ratio, code, params = matching._score_floor(lead, _fake_unit(floor_number=7))
    assert (ratio, code, params["floor"]) == (Decimal("1"), "floor_in_range", 7)


def test_floor_one_above_costs_two_tenths():
    lead = _fake_lead(preferred_floor_min=5, preferred_floor_max=7)
    ratio, code, params = matching._score_floor(lead, _fake_unit(floor_number=8))
    assert ratio == Decimal("0.8")
    assert (code, params["delta"]) == ("floor_above", 1)


def test_floor_below_range_is_reported_as_below():
    lead = _fake_lead(preferred_floor_min=5, preferred_floor_max=7)
    ratio, code, params = matching._score_floor(lead, _fake_unit(floor_number=2))
    assert ratio == Decimal("0.4")
    assert (code, params["delta"]) == ("floor_below", 3)


def test_floor_unknown_on_unit_is_mismatch():
    lead = _fake_lead(preferred_floor_min=5)
    assert matching._score_floor(lead, _fake_unit())[:2] == (Decimal("0"), "floor_unknown")


# =============================================================================
# 6) Омили хусусиятҳо
# =============================================================================
def test_features_all_present_scores_full():
    lead = _fake_lead(preferred_features=["balcony", "parking"])
    ratio, code, params = matching._score_features(lead, frozenset({"balcony", "parking", "lift"}))
    assert (ratio, code) == (Decimal("1"), "features_all_match")
    assert params["missing"] == []


def test_features_partial_match_is_a_ratio():
    lead = _fake_lead(preferred_features=["balcony", "parking"])
    ratio, code, params = matching._score_features(lead, frozenset({"balcony"}))
    assert ratio == Decimal("0.5")
    assert (code, params["missing"]) == ("features_partial", ["parking"])


def test_features_none_present_scores_zero():
    lead = _fake_lead(preferred_features=["balcony"])
    assert matching._score_features(lead, frozenset())[:2] == (Decimal("0"), "features_none")


def test_features_without_preference_is_skipped():
    assert matching._score_features(_fake_lead(), frozenset({"balcony"}))[0] is None


# =============================================================================
# 7) Холи ниҳоӣ
# =============================================================================
def test_absent_factor_redistributes_weight_instead_of_scoring_zero():
    """Lead-и бе буҷа набояд «барои надонистан» бал гум кунад.

    Ин ҷо танҳо як омил (нарх) татбиқ мешавад; вазни он 30 аст, вале махраҷ
    низ 30 мешавад -> холи пурра. Агар омилҳои набуда 0 мегирифтанд, хол 30
    мешуд.
    """
    lead = _fake_lead(preferred_price_min=Decimal("100000"), preferred_price_max=Decimal("200000"))
    unit = _fake_unit(final_price=Decimal("150000"))
    assert matching.score_unit(lead, unit).score == 100


def test_score_stays_within_zero_and_hundred():
    lead = _fake_lead(
        preferred_price_min=Decimal("100000"),
        preferred_price_max=Decimal("200000"),
        preferred_area_min=Decimal("50"),
        preferred_area_max=Decimal("70"),
        preferred_rooms_min=3,
        preferred_rooms_max=3,
        preferred_floor_min=5,
        preferred_floor_max=7,
        preferred_project_id=uuid.uuid4(),
        preferred_features=["balcony"],
    )
    worst = matching.score_unit(lead, _fake_unit())
    best = matching.score_unit(
        lead,
        _fake_unit(
            final_price=Decimal("150000"),
            total_area=Decimal("60"),
            rooms=3,
            floor_number=6,
            project_id=lead.preferred_project_id,
        ),
        feature_codes={"balcony"},
    )
    assert worst.score == 0
    assert best.score == 100
    for result in (worst, best):
        assert 0 <= result.score <= 100


def test_score_unit_is_deterministic():
    lead = _fake_lead(
        preferred_price_min=Decimal("100000"),
        preferred_price_max=Decimal("200000"),
        preferred_rooms_min=2,
        preferred_rooms_max=4,
    )
    unit = _fake_unit(final_price=Decimal("230000"), rooms=5)
    first = matching.score_unit(lead, unit)
    second = matching.score_unit(lead, unit)
    assert first == second


def test_reasons_are_split_by_threshold():
    """``ratio >= 0.8`` -> matched, вагарна mismatched бо фарқи МУШАХХАС."""
    lead = _fake_lead(
        preferred_price_min=Decimal("100000"),
        preferred_price_max=Decimal("200000"),
        preferred_floor_min=5,
        preferred_floor_max=7,
    )
    unit = _fake_unit(final_price=Decimal("150000"), floor_number=10)
    result = matching.score_unit(lead, unit)
    assert [reason["code"] for reason in result.matched_reasons] == ["price_in_range"]
    mismatch = result.mismatched_reasons[0]
    assert mismatch["code"] == "floor_above"
    assert mismatch["params"]["delta"] == 3
    assert "3 ошёна баландтар" in mismatch["message"]


# =============================================================================
# 8) Вазнҳо
# =============================================================================
def test_default_weights_sum_to_one_hundred():
    assert sum(matching.DEFAULT_WEIGHTS.values()) == Decimal("100")


def test_unknown_weight_key_is_rejected():
    with pytest.raises(err.ValidationError) as exc:
        matching.normalize_weights({"price": 50, "karma": 50})
    assert exc.value.details["reason"] == "unknown_key"
    assert exc.value.details["unknown"] == ["karma"]


def test_negative_weight_is_rejected():
    with pytest.raises(err.ValidationError) as exc:
        matching.normalize_weights({"price": -1})
    assert exc.value.details["reason"] == "negative"


def test_zero_total_weight_is_rejected():
    with pytest.raises(err.ValidationError) as exc:
        matching.normalize_weights({"price": 0, "area": 0})
    assert exc.value.details["reason"] == "zero_total"


def test_weights_are_normalized_when_total_is_not_hundred():
    """Ҷамъи != 100 хато НЕСТ — вазн нисбат аст, на воҳиди ченак."""
    normalized = matching.normalize_weights({"price": 3, "area": 1})
    assert normalized["price"] == Decimal("75")
    assert normalized["area"] == Decimal("25")
    assert sum(normalized.values()) == Decimal("100")


def test_explicit_weights_replace_defaults_entirely():
    normalized = matching.normalize_weights({"price": 100})
    assert normalized["price"] == Decimal("100")
    assert normalized["rooms"] == Decimal("0")


# =============================================================================
# 9) Филтри ҳолат (функсияи тоза)
# =============================================================================
def test_default_status_filter_is_available_only():
    assert matching.resolve_statuses(None) == (Unit.Status.AVAILABLE,)


@pytest.mark.parametrize(
    "forbidden", [Unit.Status.SOLD, Unit.Status.CANCELLED, Unit.Status.ARCHIVED]
)
def test_forbidden_statuses_are_dropped_silently(forbidden):
    assert matching.resolve_statuses([Unit.Status.AVAILABLE, forbidden]) == (Unit.Status.AVAILABLE,)
    assert matching.resolve_statuses([forbidden]) == ()


# =============================================================================
# 10) Endpoint — натиҷа, тартиб ва детерминизм
# =============================================================================
def test_match_units_returns_scored_and_explained_results(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    building = _building(company, project)
    _unit(company, project, building, "1", final_price=Decimal("150000.00"), rooms=3)
    _unit(company, project, building, "2", final_price=Decimal("400000.00"), rooms=6)
    lead = _lead(
        company,
        preferred_price_min=Decimal("100000.00"),
        preferred_price_max=Decimal("200000.00"),
        preferred_rooms_min=3,
        preferred_rooms_max=3,
    )

    resp = _match(auth_client(owner, company), lead)
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["count"] == 2
    first, second = body["results"]
    assert first["score"] == 100
    assert first["score"] > second["score"]
    assert {r["code"] for r in first["matched_reasons"]} == {"price_in_range", "rooms_match"}
    assert all(r["message"] for r in second["mismatched_reasons"])
    assert first["unit"]["number"] == "1"


def test_results_are_ordered_by_score_desc(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    building = _building(company, project)
    _unit(company, project, building, "far", final_price=Decimal("400000.00"))
    _unit(company, project, building, "near", final_price=Decimal("150000.00"))
    _unit(company, project, building, "mid", final_price=Decimal("220000.00"))
    lead = _lead(
        company,
        preferred_price_min=Decimal("100000.00"),
        preferred_price_max=Decimal("200000.00"),
    )

    body = _match(auth_client(owner, company), lead).json()
    scores = [row["score"] for row in body["results"]]
    assert scores == sorted(scores, reverse=True)
    assert body["results"][0]["unit"]["number"] == "near"


def test_equal_scores_fall_back_to_unit_id_order(make_company, auth_client):
    """Баробарии хол бо ``unit.id`` шикаста мешавад — тартиб тасодуфӣ нест."""
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    building = _building(company, project)
    for number in ("a", "b", "c", "d"):
        _unit(company, project, building, number, final_price=Decimal("150000.00"))
    lead = _lead(company, preferred_price_max=Decimal("200000.00"))

    body = _match(auth_client(owner, company), lead).json()
    assert {row["score"] for row in body["results"]} == {100}
    ids = [row["unit"]["id"] for row in body["results"]]
    assert ids == sorted(ids)


def test_two_identical_calls_return_identical_payload(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    building = _building(company, project)
    for index in range(6):
        _unit(
            company,
            project,
            building,
            f"u{index}",
            final_price=Decimal(150000 + index * 10000),
            rooms=2 + index % 3,
            floor_number=index,
        )
    lead = _lead(
        company,
        preferred_price_min=Decimal("100000.00"),
        preferred_price_max=Decimal("200000.00"),
        preferred_rooms_min=3,
        preferred_rooms_max=3,
        preferred_floor_min=2,
        preferred_floor_max=4,
    )
    client = auth_client(owner, company)

    first = _match(client, lead).json()
    second = _match(client, lead).json()
    assert first == second


def test_normalized_weights_change_ranking_without_error(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    building = _building(company, project)
    _unit(company, project, building, "cheap-small", final_price=Decimal("150000.00"), rooms=1)
    _unit(company, project, building, "dear-right", final_price=Decimal("400000.00"), rooms=3)
    lead = _lead(
        company,
        preferred_price_max=Decimal("200000.00"),
        preferred_rooms_min=3,
        preferred_rooms_max=3,
    )
    client = auth_client(owner, company)

    # Ҷамъ = 4, на 100 -> нормализатсия, на хато.
    body = _match(client, lead, {"weights": {"price": 1, "rooms": 3}}).json()
    assert body["results"][0]["unit"]["number"] == "dear-right"


def test_unknown_weight_key_returns_400(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company)
    resp = _match(auth_client(owner, company), lead, {"weights": {"karma": 100}})
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["code"] == "validation_error"
    assert _error(resp)["details"]["reason"] == "unknown_key"


def test_negative_weight_returns_400(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company)
    resp = _match(auth_client(owner, company), lead, {"weights": {"price": -5}})
    assert resp.status_code == 400
    assert _error(resp)["details"]["reason"] == "negative"


# =============================================================================
# 11) Endpoint — филтрҳо ва саҳифабандӣ
# =============================================================================
def test_sold_cancelled_archived_are_never_returned(make_company, auth_client):
    """Ҳатто дархости ОШКОРО объекти фурӯхташударо намебарорад."""
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    building = _building(company, project)
    _unit(company, project, building, "ok")
    _unit(company, project, building, "sold", status=Unit.Status.SOLD)
    _unit(company, project, building, "cancelled", status=Unit.Status.CANCELLED)
    _unit(company, project, building, "archived", status=Unit.Status.ARCHIVED)
    lead = _lead(company, preferred_price_max=Decimal("200000.00"))

    body = _match(
        auth_client(owner, company),
        lead,
        {"statuses": ["available", "sold", "cancelled", "archived"]},
    ).json()
    assert body["count"] == 1
    assert body["results"][0]["unit"]["number"] == "ok"


def test_requesting_only_forbidden_statuses_returns_nothing(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    building = _building(company, project)
    _unit(company, project, building, "sold", status=Unit.Status.SOLD)
    lead = _lead(company)
    body = _match(auth_client(owner, company), lead, {"statuses": ["sold"]}).json()
    assert body["count"] == 0


def test_default_statuses_exclude_reserved_units(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    building = _building(company, project)
    _unit(company, project, building, "free")
    _unit(company, project, building, "held", status=Unit.Status.RESERVED)
    lead = _lead(company)
    body = _match(auth_client(owner, company), lead).json()
    assert [row["unit"]["number"] for row in body["results"]] == ["free"]
    # Вале ҳангоми дархости ошкоро `reserved` иҷозат дода мешавад.
    wider = _match(auth_client(owner, company), lead, {"statuses": ["available", "reserved"]})
    assert wider.json()["count"] == 2


def test_unknown_status_value_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company)
    resp = _match(auth_client(owner, company), lead, {"statuses": ["fried"]})
    assert resp.status_code == 400
    assert _error(resp)["code"] == "validation_error"


def test_project_and_building_filters_narrow_the_pool(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project_a, project_b = _project(company, "PA"), _project(company, "PB")
    building_a = _building(company, project_a, "BA")
    building_b = _building(company, project_b, "BB")
    _unit(company, project_a, building_a, "a1")
    _unit(company, project_b, building_b, "b1")
    lead = _lead(company)
    client = auth_client(owner, company)

    assert _match(client, lead).json()["count"] == 2
    by_project = _match(client, lead, {"project": str(project_a.id)}).json()
    assert [row["unit"]["number"] for row in by_project["results"]] == ["a1"]
    by_building = _match(client, lead, {"building": str(building_b.id)}).json()
    assert [row["unit"]["number"] for row in by_building["results"]] == ["b1"]


def test_pagination_slices_the_ranked_list(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    building = _building(company, project)
    for index in range(7):
        _unit(company, project, building, f"u{index}")
    lead = _lead(company)
    client = auth_client(owner, company)

    first = _match(client, lead, {"page": 1, "page_size": 3}).json()
    second = _match(client, lead, {"page": 2, "page_size": 3}).json()
    assert first["count"] == second["count"] == 7
    assert (first["page"], first["page_size"], first["num_pages"]) == (1, 3, 3)
    assert len(first["results"]) == 3
    assert len(second["results"]) == 3
    first_ids = {row["unit"]["id"] for row in first["results"]}
    second_ids = {row["unit"]["id"] for row in second["results"]}
    assert first_ids.isdisjoint(second_ids)


def test_limit_caps_the_candidate_pool(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    building = _building(company, project)
    for index in range(9):
        _unit(company, project, building, f"u{index}")
    lead = _lead(company)
    body = _match(auth_client(owner, company), lead, {"limit": 4}).json()
    assert body["count"] == 4


# =============================================================================
# 12) Endpoint — изолятсияи tenant
# =============================================================================
def test_lead_of_another_company_is_not_found(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    foreign_lead = _lead(company_b)
    resp = _match(auth_client(owner_a, company_a), foreign_lead)
    assert resp.status_code == 404, resp.json()


def test_units_of_another_company_never_appear(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    project_a = _project(company_a, "PA")
    project_b = _project(company_b, "PB")
    _unit(company_a, project_a, _building(company_a, project_a, "BA"), "mine")
    _unit(company_b, project_b, _building(company_b, project_b, "BB"), "theirs")
    lead = _lead(company_a)

    body = _match(auth_client(owner_a, company_a), lead).json()
    assert [row["unit"]["number"] for row in body["results"]] == ["mine"]


# =============================================================================
# 13) Endpoint — парчамҳои амал
# =============================================================================
def test_flags_are_true_for_a_sales_agent(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    building = _building(company, project)
    _unit(company, project, building, "1")
    lead = _lead(company)
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")

    row = _match(auth_client(agent, company), lead).json()["results"][0]
    assert row["can_create_interest"] is True
    assert row["can_create_hold"] is True


def test_can_create_interest_is_false_when_active_interest_exists(
    make_company, make_user, auth_client
):
    company, _owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    building = _building(company, project)
    unit = _unit(company, project, building, "1")
    contact = _contact(company)
    lead = _lead(company, contact=contact)
    UnitInterest.objects.create(
        company=company, contact=contact, lead=lead, unit=unit, is_active=True
    )
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")

    row = _match(auth_client(agent, company), lead).json()["results"][0]
    assert row["can_create_interest"] is False
    assert row["can_create_hold"] is True


def test_interest_of_the_leads_opportunity_also_blocks(make_company, make_user, auth_client):
    """Баъди конверсия таваҷҷуҳ ба deal мегузарад — он ҳам бояд ба ҳисоб равад."""
    from apps.crm.services_opportunities import resolve_initial_stage

    company, _owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    building = _building(company, project)
    unit = _unit(company, project, building, "1")
    contact = _contact(company)
    lead = _lead(company, contact=contact)
    opportunity = Opportunity.objects.create(
        company=company, lead=lead, contact=contact, stage=resolve_initial_stage(company)
    )
    UnitInterest.objects.create(
        company=company, contact=contact, opportunity=opportunity, unit=unit, is_active=True
    )
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")

    row = _match(auth_client(agent, company), lead).json()["results"][0]
    assert row["can_create_interest"] is False


def test_inactive_interest_does_not_block(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    building = _building(company, project)
    unit = _unit(company, project, building, "1")
    contact = _contact(company)
    lead = _lead(company, contact=contact)
    UnitInterest.objects.create(
        company=company, contact=contact, lead=lead, unit=unit, is_active=False
    )
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")

    row = _match(auth_client(agent, company), lead).json()["results"][0]
    assert row["can_create_interest"] is True


def test_can_create_hold_is_false_when_unit_is_already_held(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    building = _building(company, project)
    unit = _unit(company, project, building, "1")
    contact = _contact(company)
    lead = _lead(company, contact=contact)
    Reservation.objects.create(
        company=company,
        reservation_number="RES-2026-000001",
        contact=contact,
        unit=unit,
        status=Reservation.Status.ACTIVE,
    )
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")

    row = _match(auth_client(agent, company), lead).json()["results"][0]
    assert row["can_create_hold"] is False
    assert row["can_create_interest"] is True


def test_flags_are_false_without_the_matching_permissions(make_company, make_user, auth_client):
    """``accountant`` lead ва объектро мебинад, вале амал карда наметавонад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    building = _building(company, project)
    _unit(company, project, building, "1")
    lead = _lead(company)
    viewer = make_user("viewer@example.com")
    _member(company, viewer, "accountant")

    row = _match(auth_client(viewer, company), lead).json()["results"][0]
    assert row["can_create_interest"] is False
    assert row["can_create_hold"] is False


# =============================================================================
# 14) Endpoint — иҷозат ва throttle
# =============================================================================
def test_matching_requires_crm_lead_view(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company)
    employee = make_user("employee@example.com")
    _member(company, employee, "employee")  # `unit.view` дорад, `crm_lead.view` не
    resp = _match(auth_client(employee, company), lead)
    assert resp.status_code == 403, resp.json()
    assert _error(resp)["details"]["required_permission"] == "crm_lead.view"


def test_matching_requires_unit_view(make_company, make_user, auth_client):
    """Танҳо ``crm_lead.view`` кифоя нест — натиҷа маълумоти инвентар аст."""
    company, _owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company)
    user = make_user("leadonly@example.com")
    _custom_role(company, "lead-only", ["crm_lead.view"])
    _member(company, user, "lead-only")
    resp = _match(auth_client(user, company), lead)
    assert resp.status_code == 403, resp.json()
    assert _error(resp)["details"]["required_permission"] == "unit.view"


def test_matching_is_rate_limited(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company)
    client = auth_client(owner, company)

    config = dict(dj_settings.REST_FRAMEWORK)
    config["DEFAULT_THROTTLE_RATES"] = {**config["DEFAULT_THROTTLE_RATES"], "crm_matching": "1/min"}
    cache.clear()
    try:
        with override_settings(REST_FRAMEWORK=config):
            assert _match(client, lead).status_code == 200
            resp = _match(client, lead)
            assert resp.status_code == 429, resp.json()
            assert _error(resp)["code"] == "rate_limited"
            # Action-ҳои дигари lead ба ин scope дохил нестанд.
            assert client.get(f"{URL}{lead.id}/").status_code == 200
    finally:
        cache.clear()


# =============================================================================
# 15) Endpoint — шумораи query (ҳимоя аз N+1)
# =============================================================================
def _seed_for_query_test(company, size):
    project = _project(company)
    building = _building(company, project)
    unit_type = UnitType.objects.create(company=company, code="flat", name="Хона")
    feature = UnitFeatureDefinition.objects.create(
        company=company,
        code="balcony",
        name="Балкон",
        value_type=UnitFeatureDefinition.ValueType.BOOLEAN,
    )
    for index in range(size):
        unit = _unit(
            company,
            project,
            building,
            f"u{index}",
            unit_type=unit_type,
            floor_number=index % 9,
            rooms=1 + index % 4,
            total_area=Decimal("50.00") + index,
            final_price=Decimal("120000.00") + index * 1000,
        )
        UnitFeatureValue.objects.create(
            company=company, unit=unit, feature=feature, value_boolean=True
        )
    return _lead(
        company,
        preferred_price_min=Decimal("100000.00"),
        preferred_price_max=Decimal("200000.00"),
        preferred_area_min=Decimal("50.00"),
        preferred_area_max=Decimal("80.00"),
        preferred_rooms_min=2,
        preferred_rooms_max=3,
        preferred_floor_min=2,
        preferred_floor_max=6,
        preferred_project=project,
        preferred_unit_type=unit_type,
        preferred_features=["balcony"],
    )


def test_query_count_does_not_grow_with_the_number_of_units(
    make_company, auth_client, django_assert_max_num_queries
):
    """ЯК ҳадди query ҳам барои 10 ва ҳам барои 50 объект.

    Ин ягона тестест, ки N+1-ро воқеан мегирад: агар хусусиятҳо, таваҷҷуҳҳо ё
    бандҳо дар дохили ҳалқа хонда шаванд, шумораи query бо шумораи объектҳо
    мерӯяд ва ҳарду шарти зер вайрон мешаванд.
    """
    counts: dict[int, int] = {}
    for size in (10, 50):
        company, owner, _ = make_company(f"Acme {size}", slug=f"acme-{size}")
        lead = _seed_for_query_test(company, size)
        client = auth_client(owner, company)
        with django_assert_max_num_queries(MAX_MATCH_QUERIES) as captured:
            resp = _match(client, lead, {"limit": 100, "page_size": 5})
        assert resp.status_code == 200, resp.json()
        assert resp.json()["count"] == size
        counts[size] = len(captured.captured_queries)

    assert counts[10] == counts[50], counts
