"""Phase 10.9 — ҷустуҷӯи умумӣ (§87, §135).

Ҷустуҷӯи умумӣ дарвозаи хатарнок аст: он даҳ ҷадвали доменро дар ЯК дархост
мехонад ва ҳар яке аз онҳо қоидаи бехатарии ХУДРО дорад. Ин файл маҳз ҳамон
чор чизро мебандад:

* авторизатсия ПЕШ аз пурсиш — навъи бе иҷозат умуман пурсида намешавад;
* scope-и лоиҳа — объекти лоиҳаи бегона дар натиҷа нест;
* ҷудоии tenant — объекти ширкати дигар ҳеҷ гоҳ намеояд;
* §135 — ҳеҷ телефон, email ва суроға дар порчаи натиҷа.
"""

from __future__ import annotations

import json
import uuid

import pytest
from django.core.cache import cache

from apps.crm.models import CRMContact
from apps.executive import services_search as search_service
from apps.properties.models import Unit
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


def _search(world, term, membership=None, **kwargs):
    return search_service.search(
        world["company"],
        membership=membership or world["membership"],
        term=term,
        **kwargs,
    )


def _by_type(payload, kind):
    return [item for item in payload["results"] if item["type"] == kind]


# =============================================================================
# 1. Шакли натиҷа
# =============================================================================
def test_every_result_has_the_contract_shape(world):
    """§87 — ҳар натиҷа ``type``, ``id``, ``label``, ``sublabel``, ``url``."""
    payload = _search(world, world["healthy"].code)

    assert payload["results"], "лоиҳаи фикстура бояд ёфт шавад"
    for item in payload["results"]:
        assert set(item) == {"type", "id", "label", "sublabel", "url"}
        assert item["type"] in search_service.SEARCH_TYPES
        assert item["url"], "натиҷаи бе роҳ корбарро ба ҳеҷ ҷо намебарад"


def test_project_is_found_by_code_and_by_name(world):
    by_code = _by_type(_search(world, world["healthy"].code), "project")
    by_name = _by_type(_search(world, "Лоиҳаи солим"), "project")

    assert [item["id"] for item in by_code] == [str(world["healthy"].pk)]
    assert str(world["healthy"].pk) in {item["id"] for item in by_name}


def test_unit_is_found_by_number(world):
    unit = Unit.objects.for_company(world["company"]).filter(project=world["healthy"]).first()
    payload = _search(world, unit.number, types="unit")

    assert [item["id"] for item in payload["results"]] == [str(unit.pk)]
    assert payload["counts"] == {"unit": 1}


# =============================================================================
# 2. Валидатсия
# =============================================================================
def test_short_term_is_rejected(world):
    from apps.common import exceptions as err

    with pytest.raises(err.ValidationError):
        _search(world, "a")


def test_unknown_type_is_rejected(world):
    from apps.common import exceptions as err

    with pytest.raises(err.ValidationError):
        _search(world, "test", types="project,unicorn")


def test_per_type_limit_cannot_be_raised_by_the_client(world):
    """Мизоҷ ҳадди навъро бардошта наметавонад — ин муҳофизи база аст."""
    payload = _search(world, "EX", limit=999)
    for kind, count in payload["counts"].items():
        assert count <= search_service.PER_TYPE_LIMIT, kind


# =============================================================================
# 3. Авторизатсия — ПЕШ аз пурсиш
# =============================================================================
def test_type_without_its_permission_is_absent_from_the_response(world, make_user):
    """Навъи бе иҷозат на дар ``results`` ва на дар ``counts``.

    ``counts`` бо сифр «ёфт нашуд» хонда мешавад — ва ин дурӯғ аст: он воқеан
    «шумо инро намебинед» мебуд.
    """
    from apps.permissions.services import authz

    user = make_user(f"pm-{uuid.uuid4().hex[:8]}@example.com")
    membership = fx.staff_member(world["company"], user, role="project_manager")
    fx.assign_to_project(world["company"], user, world["healthy"])

    payload = _search(world, "EX", membership=membership)
    granted = set(payload["types"])
    codes = set(authz.permission_codes(membership))

    # Рӯйхати навъҳо АЙНАН ба иҷозатҳои воқеӣ рост меояд — на камтар ва на
    # зиёдтар. Ҳисоб аз худи реестр гирифта мешавад, то илова кардани навъи
    # нав ин тестро худкор дар бар гирад.
    expected = {
        code
        for code in search_service.SEARCH_TYPES
        if search_service.TYPE_PERMISSIONS[code] in codes
    }
    assert granted == expected
    # ``project_manager`` иҷозати ``customers.view`` НАДОРАД.
    assert "customer" not in granted
    assert "customer" not in payload["counts"]
    assert _by_type(payload, "customer") == []
    assert "project" in granted


def test_a_membership_without_executive_view_is_denied(world, make_user):
    """Бе ``executive.view`` ҷустуҷӯ 403 медиҳад, на рӯйхати холӣ."""
    from apps.common import exceptions as err

    user = make_user(f"eng-{uuid.uuid4().hex[:8]}@example.com")
    membership = fx.staff_member(world["company"], user, role="engineer")

    with pytest.raises(err.PermissionDenied):
        _search(world, "EX", membership=membership)


# =============================================================================
# 4. Scope-и лоиҳа ва ҷудоии tenant
# =============================================================================
def test_project_outside_the_scope_is_not_returned(world, make_user):
    """Менеҷери як лоиҳа лоиҳаи дигарро НАМЕБИНАД — ҳатто бо коди аниқ."""
    user = make_user(f"pm-{uuid.uuid4().hex[:8]}@example.com")
    membership = fx.staff_member(world["company"], user, role="project_manager")
    fx.assign_to_project(world["company"], user, world["healthy"])

    mine = _by_type(_search(world, world["healthy"].code, membership=membership), "project")
    theirs = _by_type(_search(world, world["critical"].code, membership=membership), "project")

    assert [item["id"] for item in mine] == [str(world["healthy"].pk)]
    assert theirs == []


def test_units_of_an_out_of_scope_project_are_not_returned(world, make_user):
    user = make_user(f"pm-{uuid.uuid4().hex[:8]}@example.com")
    membership = fx.staff_member(world["company"], user, role="project_manager")
    fx.assign_to_project(world["company"], user, world["healthy"])
    foreign = Unit.objects.for_company(world["company"]).filter(project=world["critical"]).first()

    payload = _search(world, foreign.number, types="unit", membership=membership)
    assert payload["results"] == []


def test_results_never_cross_the_tenant_boundary(world, make_company):
    other = fx.ready_portfolio(make_company)
    payload = _search(world, other["healthy"].code)

    assert payload["results"] == []


def test_company_level_risk_stays_visible_for_an_unrestricted_scope(world):
    """Доми ``Q()``-и холӣ: хатари ЛОИҲА набояд аз scope-и бемаҳдудият афтад."""
    fx.make_risk(world["company"], project=world["critical"], title="Хатари ҷустуҷӯ лоиҳа")
    fx.make_risk(world["company"], project=None, title="Хатари ҷустуҷӯ ширкат")

    titles = {item["label"] for item in _by_type(_search(world, "Хатари ҷустуҷӯ"), "risk")}
    assert titles == {"Хатари ҷустуҷӯ лоиҳа", "Хатари ҷустуҷӯ ширкат"}


def test_restricted_risk_needs_view_sensitive(world, make_user):
    """§108 — хатари ``restricted`` бе иҷозат дар ҷустуҷӯ нест."""
    fx.make_risk(
        world["company"],
        project=world["healthy"],
        title="Хатари пинҳонии ҷустуҷӯ",
        visibility="restricted",
    )
    user = make_user(f"pm-{uuid.uuid4().hex[:8]}@example.com")
    membership = fx.staff_member(world["company"], user, role="project_manager")
    fx.assign_to_project(world["company"], user, world["healthy"])

    assert _by_type(_search(world, "Хатари пинҳонии"), "risk")
    assert _by_type(_search(world, "Хатари пинҳонии", membership=membership), "risk") == []


# =============================================================================
# 5. §135 — ҳеҷ PII дар порчаи натиҷа
# =============================================================================
def test_customer_result_carries_only_name_and_number(world):
    contact = CRMContact.objects.for_company(world["company"]).first()
    payload = _search(world, contact.display_name, types="customer")
    body = json.dumps(payload, default=str)

    assert payload["results"], "муштарии фикстура бояд ёфт шавад"
    assert contact.primary_phone not in body
    assert contact.email not in body
    for item in payload["results"]:
        assert item["sublabel"].startswith("CUS-")


def test_customer_cannot_be_found_by_phone_or_email(world):
    """Ҷустуҷӯ набояд мавҷудияти телефон ё email-ро ТАСДИҚ кунад (§135)."""
    contact = CRMContact.objects.for_company(world["company"]).first()

    assert _search(world, contact.primary_phone, types="customer")["results"] == []
    assert _search(world, contact.email, types="customer")["results"] == []


def test_no_pii_anywhere_in_a_wide_search(world):
    body = json.dumps(_search(world, "EX"), default=str)
    for contact in CRMContact.objects.for_company(world["company"]):
        assert contact.primary_phone not in body
        assert contact.email not in body


# =============================================================================
# 6. API
# =============================================================================
def test_search_endpoint_returns_grouped_counts(world, auth_client):
    client = auth_client(world["owner"], world["company"])
    response = client.get(fx.SEARCH_URL, {"q": world["healthy"].code})

    assert response.status_code == 200
    body = response.json()
    assert body["query"] == world["healthy"].code
    assert body["count"] == len(body["results"])
    assert sum(body["counts"].values()) == body["count"]


def test_search_endpoint_rejects_a_missing_query(world, auth_client):
    """Матни набуда хатои ВАЛИДАТСИЯ аст (400), на 404 ва на рӯйхати холӣ."""
    client = auth_client(world["owner"], world["company"])
    response = client.get(fx.SEARCH_URL)

    assert response.status_code == 400
    assert response.json()["error"]["details"]["field"] == "q"


def test_search_query_budget_is_one_query_per_type(world, django_assert_max_num_queries):
    """Даҳ навъ = даҳ пурсиш плюс хондани иҷозат ва scope — на бештар."""
    with django_assert_max_num_queries(15):
        _search(world, "EX")
