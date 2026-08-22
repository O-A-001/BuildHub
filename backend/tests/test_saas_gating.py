"""Phase 11 W5 — дарвозаи entitlement ва ҳудудҳо дар view-ҳои ВОҚЕӢ.

W0 муҳаррики entitlement-ро сохт, вале онро ба ҳеҷ view васл накард. Ин файл
маҳз ҲАМОН васлро месанҷад — на муҳаррикро (он ``test_saas_entitlements`` ва
``test_saas_limits`` доранд), балки саволи амалиро:

    «Агар корбари плани `starter` `/finance`-ро кушояд, оё backend рад мекунад?»

Се гурӯҳи инвариант:

1. **Дарвозаи FEATURE** — модули нахарида 403 ``feature_not_available``
   медиҳад, модули харида 200 (Scenario B/C-и QA).
2. **Дарвозаи ҲУДУД** — сохтани объекти аз ҳад зиёд 409 ``plan_limit_reached``
   бо ``details``-и ягона медиҳад, ва дар ҳамзамонӣ ҳам ҳадро намегузаронад.
3. **Сарҳадҳои ИСТИСНО** — API-и оммавӣ, портали муштарӣ ва ҳастаи маҳсул
   ҲЕҶ ГОҲ баста намешаванд.
"""

from __future__ import annotations

import threading

import pytest
from django.core.management import call_command
from django.db import connection, connections

from apps.memberships import services as membership_services
from apps.memberships.models import Membership
from apps.subscriptions import services_entitlements as entitlements
from apps.subscriptions.models import Plan, Subscription

pytestmark = [pytest.mark.django_db]

# --- сарҳадҳои санҷидашаванда ------------------------------------------------
FINANCE_URL = "/api/v1/finance/cost-categories/"
CRM_URL = "/api/v1/crm/leads/"
EXECUTIVE_URL = "/api/v1/executive/preferences/"
CONSTRUCTION_URL = "/api/v1/construction/wbs/"
PROCUREMENT_URL = "/api/v1/procurement/suppliers/"
WAREHOUSE_URL = "/api/v1/warehouse/material-categories/"
EQUIPMENT_URL = "/api/v1/equipment/categories/"
WORKFORCE_URL = "/api/v1/workforce/workers/"
CUSTOMERS_URL = "/api/v1/customers/contracts/"
PUBLIC_SITE_MANAGE_URL = "/api/v1/public-site/domains/"
RESERVATIONS_URL = "/api/v1/reservations/"

PROJECTS_URL = "/api/v1/projects/"
PRESIGN_URL = "/api/v1/files/presign-upload/"

# Ҳастаи маҳсул — дар ҲАМА планҳо кушода.
CORE_URLS = (
    "/api/v1/auth/me/",
    "/api/v1/companies/current/",
    "/api/v1/subscriptions/current/",
)

#: Ҳамаи модулҳои домен — барои тести регрессияи «плани professian ҳама чиз».
MODULE_URLS = (
    CRM_URL,
    RESERVATIONS_URL,
    CONSTRUCTION_URL,
    PROCUREMENT_URL,
    WAREHOUSE_URL,
    EQUIPMENT_URL,
    FINANCE_URL,
    WORKFORCE_URL,
    EXECUTIVE_URL,
    CUSTOMERS_URL,
    PUBLIC_SITE_MANAGE_URL,
)


@pytest.fixture
def seeded_plans(db):
    call_command("seed_plans")


def _attach_plan(company, code: str, *, status=Subscription.Status.ACTIVE) -> Subscription:
    plan = Plan.objects.get(code=code)
    subscription = Subscription.objects.get(company=company)
    subscription.plan = plan
    subscription.plan_code = plan.code
    subscription.status = status
    subscription.save()
    return subscription


def _set_limit(company, key: str, value: int | None) -> Subscription:
    """Ҳадро дар сатҳи ОБУНА мегузорад — каталоги планро даст намерасонад."""
    subscription = Subscription.objects.get(company=company)
    limits = dict(subscription.limits or {})
    limits[key] = value
    subscription.limits = limits
    subscription.save()
    return subscription


def _code(response) -> str:
    body = response.json()
    return body.get("error", body).get("code", "")


def _details(response) -> dict:
    body = response.json()
    return body.get("error", body).get("details") or {}


# =============================================================================
# 1. Дарвозаи FEATURE — Scenario B ва C-и QA
# =============================================================================
def test_starter_plan_closes_finance_but_keeps_crm(seeded_plans, make_company, auth_client):
    """§7: `/finance` бо плани `starter` дар BACKEND рад мешавад, на дар UI."""
    company, owner, _m = make_company()
    _attach_plan(company, "starter")
    client = auth_client(owner, company)

    denied = client.get(FINANCE_URL)
    assert denied.status_code == 403, denied.content
    assert _code(denied) == "feature_not_available"
    # ``details`` қарордоди ягонаи баннери «плани худро баланд кунед» аст.
    assert _details(denied)["feature"] == "finance"
    assert _details(denied)["upgrade_required"] is True
    assert _details(denied)["plan_code"] == "starter"

    # ...ва ҳамзамон модули ХАРИДАШУДА кушода мемонад — дарвоза интихобист.
    assert client.get(CRM_URL).status_code == 200


def test_starter_plan_closes_executive_and_customer_portal_desk(
    seeded_plans, make_company, auth_client
):
    """`starter` се модул надорад: finance, executive, customer_portal."""
    company, owner, _m = make_company()
    _attach_plan(company, "starter")
    client = auth_client(owner, company)

    for url, feature in (
        (EXECUTIVE_URL, "executive"),
        (CUSTOMERS_URL, "customer_portal"),
    ):
        resp = client.get(url)
        assert resp.status_code == 403, (url, resp.content)
        assert _code(resp) == "feature_not_available"
        assert _details(resp)["feature"] == feature


def test_upgrade_to_professional_opens_finance(seeded_plans, make_company, auth_client):
    """Scenario C: `starter` → `professional` ва ҳамон endpoint кушода мешавад.

    Тест ``change_plan``-и ВОҚЕИРО мегузаронад (на ``save()``-и дастӣ), то
    роҳи муштарӣ пурра санҷида шавад: пас аз пардохт дарвоза бе ҳеҷ deploy
    ва бе ҳеҷ кэши тоза кардан кушода мешавад.
    """
    from apps.subscriptions import services_subscription

    company, owner, _m = make_company()
    subscription = _attach_plan(company, "starter")
    client = auth_client(owner, company)
    assert client.get(FINANCE_URL).status_code == 403

    services_subscription.change_plan(
        subscription,
        new_plan=Plan.objects.get(code="professional"),
        actor=owner,
        expected_version=subscription.row_version,
    )

    assert client.get(FINANCE_URL).status_code == 200


def test_feature_gate_is_not_a_replacement_for_rbac(seeded_plans, make_company, make_user):
    """Плани дуруст ҳақи RBAC намедиҳад — ду дарвоза ду саволи ҷудоянд."""
    from rest_framework.test import APIClient

    from apps.authentication import services as auth_services
    from apps.permissions.services import create_default_scope

    company, _owner, _m = make_company()
    _attach_plan(company, "professional")
    stranger = make_user()
    membership = Membership.objects.create(
        company=company, user=stranger, status=Membership.Status.ACTIVE
    )
    create_default_scope(membership, "company")

    access, _r, _s = auth_services.issue_tokens(stranger, company=company)
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    client.defaults["HTTP_X_COMPANY_ID"] = str(company.id)

    resp = client.get(FINANCE_URL)
    assert resp.status_code == 403
    assert _code(resp) == "permission_denied"


def test_inactive_subscription_closes_every_module(seeded_plans, make_company, auth_client):
    """Обунаи `expired` ҳамаи модулҳоро мебандад, ҳатто агар план ҳама чиз дошта бошад."""
    company, owner, _m = make_company()
    _attach_plan(company, "business", status=Subscription.Status.EXPIRED)
    client = auth_client(owner, company)

    resp = client.get(CRM_URL)
    assert resp.status_code == 403
    assert _code(resp) == "feature_not_available"


# =============================================================================
# 2. Қарори FAIL-OPEN — «план тамоман муайян нашудааст»
# =============================================================================
def test_company_without_any_plan_keeps_every_module_open(make_company, auth_client):
    """ҚАРОРИ ОШКОР: обунаи бе план = ҳама чиз кушода (ниг. `permissions_saas`).

    ``provision_company`` обунаи ``trial`` бо ``plan=None`` месозад ва каталоги
    план seed-и ҶУДОГОНА аст. Агар дарвоза чунин ҳолатро fail-closed мехонд,
    ҳар ширкати мавҷуда фардои деплой 403 мегирифт — яъне васл кардани
    дарвоза ба хомӯшкунии маҳсул табдил меёфт.
    """
    company, owner, _m = make_company()
    subscription = Subscription.objects.get(company=company)
    assert subscription.plan_id is None
    assert entitlements.has_entitlement_source(company) is False

    client = auth_client(owner, company)
    for url in (CRM_URL, FINANCE_URL, EXECUTIVE_URL, CUSTOMERS_URL):
        assert client.get(url).status_code == 200, url


def test_fail_open_does_not_leak_into_has_feature(make_company):
    """Истисно ТАНҲО дар дарвозаи DRF аст — муҳаррик ҳамоно fail-closed."""
    company, _owner, _m = make_company()
    assert entitlements.has_feature(company, "finance") is False
    snapshot = entitlements.entitlement_snapshot(company)
    assert snapshot["features"]["finance"] is False


def test_subscription_override_alone_is_a_valid_entitlement_source(make_company, auth_client):
    """Override бе план ҳам «манбаъ» аст — вагарна он хомӯшона нодида мемонд."""
    company, owner, _m = make_company()
    subscription = Subscription.objects.get(company=company)
    subscription.entitlements = {"crm": True}
    subscription.save()

    assert entitlements.has_entitlement_source(company) is True
    client = auth_client(owner, company)
    assert client.get(CRM_URL).status_code == 200
    # `finance` дар override нест → акнун дарвоза кор мекунад.
    assert client.get(FINANCE_URL).status_code == 403


def test_gate_feature_costs_exactly_one_query(
    seeded_plans, make_company, django_assert_num_queries
):
    """НАРХИ дарвоза қисми қарордод аст — ЯК ``SELECT``, на ду.

    Дарвоза дар ҳар дархости ҳар модул кор мекунад. Ду даъвати алоҳида
    (``has_entitlement_source`` + ``require_feature``) обунаро ду бор
    мехонданд ва буҷети дархости рӯйхатҳо (``django_assert_max_num_queries``)
    дар даҳҳо тест вайрон мешуд. Ин тест ҳамон регрессияро мебандад.
    """
    company, _owner, _m = make_company()
    _attach_plan(company, "professional")
    with django_assert_num_queries(1):
        entitlements.gate_feature(company, "finance")


def test_gate_feature_matches_the_engine_decision(seeded_plans, make_company):
    """``gate_feature`` танҳо оптимизатсия аст — қарор ҳамон қарори муҳаррик."""
    from apps.common import exceptions as err

    company, _owner, _m = make_company()
    _attach_plan(company, "starter")

    entitlements.gate_feature(company, "crm")  # ҳаст → бе истисно
    with pytest.raises(err.FeatureNotAvailable) as excinfo:
        entitlements.gate_feature(company, "finance")
    assert excinfo.value.details == {
        "feature": "finance",
        "plan_code": "starter",
        "upgrade_required": True,
    }

    # Ҳолати «манбаъ нест» — fail-open, ҳамон тавре ки дарвоза талаб мекунад.
    Subscription.objects.filter(company=company).update(plan=None, entitlements={})
    entitlements.gate_feature(company, "finance")


# =============================================================================
# 3. Ҳудуди ЛОИҲА
# =============================================================================
def _create_project(client, code: str):
    return client.post(
        PROJECTS_URL,
        {"name": f"Лоиҳаи {code}", "code": code},
        format="json",
    )


def test_project_limit_returns_409_with_upgrade_details(seeded_plans, make_company, auth_client):
    company, owner, _m = make_company()
    _attach_plan(company, "starter")  # `starter` → projects=3
    client = auth_client(owner, company)

    for index in range(3):
        created = _create_project(client, f"PRJ{index}")
        assert created.status_code == 201, created.content

    blocked = _create_project(client, "PRJ4")
    assert blocked.status_code == 409, blocked.content
    assert _code(blocked) == "plan_limit_reached"
    details = _details(blocked)
    assert details["resource"] == "projects"
    assert details["current"] == 3
    assert details["limit"] == 3
    assert details["upgrade_required"] is True


def test_project_limit_is_lifted_by_a_bigger_plan(seeded_plans, make_company, auth_client):
    """Ҳад маълумотро нест намекунад — плани калонтар фавран ҷой мекушояд."""
    company, owner, _m = make_company()
    _attach_plan(company, "starter")
    client = auth_client(owner, company)
    for index in range(3):
        assert _create_project(client, f"P{index}").status_code == 201
    assert _create_project(client, "P4").status_code == 409

    _attach_plan(company, "professional")
    assert _create_project(client, "P4").status_code == 201


def test_unlimited_plan_never_blocks_project_creation(seeded_plans, make_company, auth_client):
    """``None`` = бемаҳдудият ва аз ``0`` фарқ мекунад (ниг. ``get_limit``)."""
    company, owner, _m = make_company()
    _attach_plan(company, "starter")
    _set_limit(company, "projects", None)
    client = auth_client(owner, company)

    for index in range(5):
        assert _create_project(client, f"U{index}").status_code == 201


# =============================================================================
# 4. Ҳудуди ОБЪЕКТ (units)
# =============================================================================
def _unit_payload(building, floor, number: str) -> dict:
    return {
        "project": str(building.project_id),
        "building": str(building.id),
        "floor": str(floor.id),
        "number": number,
        "total_area": "42.50",
    }


def _building_tree(company, project):
    from apps.properties.models import Building, Floor

    building = Building.objects.create(
        company=company, project=project, name="A", code="B1", address="Душанбе"
    )
    floor = Floor.objects.create(company=company, building=building, number=1, label="1")
    return building, floor


def test_unit_limit_blocks_the_next_unit(seeded_plans, make_company, auth_client):
    from apps.projects.models import Project

    company, owner, _m = make_company()
    _attach_plan(company, "starter")
    _set_limit(company, "units", 2)
    project = Project.objects.create(company=company, name="Лоиҳа", code="PRJ")
    building, floor = _building_tree(company, project)
    client = auth_client(owner, company)

    for number in ("1", "2"):
        created = client.post(
            "/api/v1/units/", _unit_payload(building, floor, number), format="json"
        )
        assert created.status_code == 201, created.content

    blocked = client.post("/api/v1/units/", _unit_payload(building, floor, "3"), format="json")
    assert blocked.status_code == 409, blocked.content
    assert _code(blocked) == "plan_limit_reached"
    assert _details(blocked)["resource"] == "units"


def test_bulk_create_consumes_the_whole_batch_at_once(seeded_plans, make_company):
    """Даста «ҳама ё ҳеҷ» аст — ҳад ҳам якбора барои тамоми даста санҷида мешавад."""
    from apps.common import exceptions as err
    from apps.projects.models import Project
    from apps.properties import bulk

    company, owner, _m = make_company()
    _attach_plan(company, "starter")
    _set_limit(company, "units", 2)
    project = Project.objects.create(company=company, name="Лоиҳа", code="PRJ")
    building, _floor = _building_tree(company, project)

    from types import SimpleNamespace

    # ``membership`` ҲАМ лозим аст: ``UnitWriteSerializer.building/project``
    # ҳоло ба доираи ЛОИҲА маҳдуданд ва онро аз ``request.membership``
    # мегиранд. Узвияти СОҲИБ доираи ``None`` (тамоми ширкат) медиҳад —
    # ҳамон чизе, ки ин тест лозим дорад, зеро мавзӯаш ҲАДДИ ПЛАН аст.
    context = {"request": SimpleNamespace(company=company, membership=_m)}
    with pytest.raises(err.PlanLimitReached) as excinfo:
        bulk.bulk_create_units(
            company,
            building_id=str(building.id),
            defaults={},
            items=[{"number": "1"}, {"number": "2"}, {"number": "3"}],
            context=context,
            actor=owner,
            commit=True,
            # Соҳиб — доираи лоиҳа надорад (``None`` = тамоми ширкат).
            project_scope=None,
        )
    assert excinfo.value.details["resource"] == "units"
    # Ҳеҷ сатр навишта нашуд — транзаксия бекор шуд.
    from apps.properties.models import Unit

    assert Unit.objects.for_company(company).count() == 0


# =============================================================================
# 5. Ҳудуди КОРБАР
# =============================================================================
def test_invitation_is_refused_when_the_user_limit_is_full(seeded_plans, make_company):
    from apps.common import exceptions as err

    company, owner, _m = make_company()
    _attach_plan(company, "starter")
    _set_limit(company, "users", 1)  # худи owner ин ҷойро гирифтааст

    with pytest.raises(err.PlanLimitReached) as excinfo:
        membership_services.create_invitation(company, invited_by=owner, email="new@example.com")
    assert excinfo.value.details["resource"] == "users"
    assert excinfo.value.details["upgrade_required"] is True


def test_accepting_an_invitation_consumes_the_user_slot(seeded_plans, make_company):
    """Ҷои корбар маҳз ҳангоми сохтани ``Membership`` банд мешавад.

    Даъватнома метавонад ҳеҷ гоҳ қабул нашавад, бинобар ин сохтани он ҳеҷ
    ҷойро намегирад — санҷиши он ҷо танҳо пешакӣ (мулоим) аст.
    """
    from apps.common import exceptions as err

    company, owner, _m = make_company()
    _attach_plan(company, "starter")
    _set_limit(company, "users", 2)

    _inv, raw = membership_services.create_invitation(
        company, invited_by=owner, email="second@example.com"
    )
    membership = membership_services.accept_invitation(raw, first_name="Дил", password="Str0ng!x9")
    assert membership.status == Membership.Status.ACTIVE
    assert entitlements.get_usage(company, "users") == 2

    # Ҷои сеюм нест: даъватномаи навбатӣ аллакай дар роҳи сохтан рад мешавад.
    with pytest.raises(err.PlanLimitReached):
        membership_services.create_invitation(company, invited_by=owner, email="third@example.com")


def test_accepting_twice_does_not_consume_a_second_slot(seeded_plans, make_company):
    """Қабули такрорӣ идемпотент аст ва набояд ҷои дуюмро бигирад."""
    company, owner, _m = make_company()
    _attach_plan(company, "starter")
    _set_limit(company, "users", 2)

    _inv, raw = membership_services.create_invitation(
        company, invited_by=owner, email="again@example.com"
    )
    first = membership_services.accept_invitation(raw, password="Str0ng!x9")
    second = membership_services.accept_invitation(raw, password="Str0ng!x9")
    assert first.pk == second.pk
    assert entitlements.get_usage(company, "users") == 2


def test_portal_customers_never_eat_the_staff_user_limit(seeded_plans, make_company):
    """Муштарии портал ``Membership`` дорад, вале ҳадди КОРМАНДро намегирад."""
    from apps.memberships.models import MemberType

    company, owner, _m = make_company()
    _attach_plan(company, "starter")
    _set_limit(company, "users", 1)

    from apps.accounts.models import User

    customer_user = User.objects.create_user(email="buyer@example.com", password="Str0ng!x9")
    Membership.objects.create(
        company=company,
        user=customer_user,
        status=Membership.Status.ACTIVE,
        member_type=MemberType.CUSTOMER,
    )
    assert entitlements.get_usage(company, "users") == 1


# =============================================================================
# 6. Ҳудуди ЗАХИРА
# =============================================================================
def test_upload_over_the_storage_limit_is_refused_before_presign(
    seeded_plans, make_company, auth_client
):
    """Санҷиш ПЕШ аз presign: пас аз он мизоҷ бе backend менависад."""
    company, owner, _m = make_company()
    _attach_plan(company, "starter")
    _set_limit(company, "storage_bytes", 1000)
    client = auth_client(owner, company)

    ok = client.post(
        PRESIGN_URL,
        {"filename": "a.pdf", "content_type": "application/pdf", "size": 400},
        format="json",
    )
    assert ok.status_code == 201, ok.content

    from apps.files.models import FileObject

    FileObject.objects.filter(pk=ok.json()["file"]["id"]).update(status=FileObject.Status.READY)

    blocked = client.post(
        PRESIGN_URL,
        {"filename": "b.pdf", "content_type": "application/pdf", "size": 900},
        format="json",
    )
    assert blocked.status_code == 409, blocked.content
    assert _code(blocked) == "plan_limit_reached"
    details = _details(blocked)
    assert details["resource"] == "storage_bytes"
    assert details["limit"] == 1000
    assert details["current"] == 400


# =============================================================================
# 7. RACE — ду сохтани ҳамзамон дар ҳадди 1
# =============================================================================
@pytest.mark.django_db(transaction=True)
def test_two_concurrent_project_creations_never_exceed_a_limit_of_one(make_company, auth_client):
    """§8/§32: ҳадди 1 → маҳз ЯК лоиҳа сохта мешавад, дуюм 409 мегирад.

    Тест роҳи ПУРРАИ HTTP-ро мегузаронад, на танҳо ``consume_slot``: маҳз
    васлкунӣ (``perform_create`` дар як транзаксия бо ``consume_slot``) чизест,
    ки метавонад шиканад. Дар PostgreSQL thread-ҳои ҳақиқӣ мераванд ва
    ``select_for_update`` онҳоро навбат мекунонад; дар муҳити бе қулф ҳамон
    ҳаҷми кор пай дар пай иҷро мешавад ва тест ҳамоно маънидор аст.
    """
    call_command("seed_plans")
    company, owner, _m = make_company()
    _attach_plan(company, "starter")
    _set_limit(company, "projects", 1)

    attempts = 4
    clients = [auth_client(owner, company) for _ in range(attempts)]
    created: list[int] = []
    rejected: list[int] = []
    unexpected: list[str] = []
    guard = threading.Lock()

    def attempt(index: int) -> None:
        try:
            resp = _create_project(clients[index], f"RACE{index}")
            with guard:
                if resp.status_code == 201:
                    created.append(index)
                elif resp.status_code == 409 and _code(resp) == "plan_limit_reached":
                    rejected.append(index)
                else:
                    unexpected.append(f"{resp.status_code}:{resp.content!r}")
        finally:
            connections.close_all()

    if connection.vendor == "postgresql":
        threads = [threading.Thread(target=attempt, args=(i,)) for i in range(attempts)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()
    else:  # pragma: no cover — танҳо дар backend-и бе қулф
        for index in range(attempts):
            attempt(index)

    from apps.projects.models import Project

    assert unexpected == []
    assert len(created) == 1, (created, rejected)
    assert len(rejected) == attempts - 1
    assert Project.objects.for_company(company).count() == 1


# =============================================================================
# 8. Сарҳадҳои ИСТИСНО
# =============================================================================
def test_public_api_ignores_the_plan_entirely(seeded_plans, api, make_company, settings):
    """`/api/public/v1/**` — муштарии ниҳоӣ план надорад ва набояд дошта бошад."""
    from tests.test_public_site_resolution import make_published_site

    # Сарҳади оммавӣ бо host-и tenant ҳал мешавад (ҳамон намунаи
    # `test_public_site_api`), бинобар ин subdomain иҷозат дода мешавад.
    settings.ALLOWED_HOSTS = ["testserver", "localhost", ".localhost"]

    company, _owner, _m = make_company(name="Acme LLC", slug="acme-public-gate")
    make_published_site(company, subdomain="acme-public-gate")
    # Плани поёнӣ бе ҳеҷ модули иловагӣ.
    _attach_plan(company, "starter")

    resp = api.get("/api/public/v1/site/bootstrap/", HTTP_HOST="acme-public-gate.localhost")
    assert resp.status_code == 200, resp.content
    assert resp.json()["tenant"]["slug"] == "acme-public-gate"


def test_customer_portal_survives_a_plan_that_lost_the_module(
    seeded_plans, api, make_company, auth_client
):
    """`/api/v1/portal/**` — қарори МАҲСУЛОТ: муштарӣ обунаро нахаридааст.

    Пасткунии плани ширкат набояд харидорро аз шартнома, графики пардохт ва
    ҳисоби ХУДАШ ҷудо кунад. Мизи кории КОРМАНД (`/api/v1/customers/**`)
    бошад дарвозаро дорад — ва ҳамин ҷо ин фарқ ошкоро санҷида мешавад.
    """
    from tests.portal_handover_fixtures import PORTAL_DASHBOARD, ready_environment

    env = ready_environment(api, make_company, slug="portal-gate")
    company = env["company"]
    _attach_plan(company, "starter")  # `starter` `customer_portal` НАДОРАД

    assert env["client"].get(PORTAL_DASHBOARD).status_code == 200

    # ...ва ҳамон лаҳза мизи кории КОРМАНД баста аст. Ду сарҳад — ду қарор.
    staff_client = auth_client(env["owner"], company)
    blocked = staff_client.get(CUSTOMERS_URL)
    assert blocked.status_code == 403
    assert _code(blocked) == "feature_not_available"


def test_product_core_is_open_on_every_plan(seeded_plans, make_company, auth_client):
    """Ҳаста (auth/company/subscription) дар ҳама планҳо кушода аст."""
    for plan_code in ("starter", "professional", "business"):
        company, owner, _m = make_company(name=f"Core {plan_code}", slug=f"core-{plan_code}")
        _attach_plan(company, plan_code)
        client = auth_client(owner, company)
        for url in CORE_URLS:
            assert client.get(url).status_code == 200, (plan_code, url)


def test_projects_and_properties_are_core_and_never_feature_gated(
    seeded_plans, make_company, auth_client
):
    """Лоиҳа ва объект «ҳаста»-анд: онҳо ҳудуд доранд, вале дарвозаи feature НЕ."""
    company, owner, _m = make_company()
    _attach_plan(company, "starter")
    client = auth_client(owner, company)

    assert client.get(PROJECTS_URL).status_code == 200
    assert client.get("/api/v1/units/").status_code == 200


# =============================================================================
# 9. Регрессия — плани пурра ҳамаи модулҳои фазаҳои 1–10-ро мекушояд
# =============================================================================
def test_business_plan_opens_every_module(seeded_plans, make_company, auth_client):
    company, owner, _m = make_company()
    _attach_plan(company, "business")
    client = auth_client(owner, company)

    for url in MODULE_URLS:
        resp = client.get(url)
        assert resp.status_code == 200, (url, resp.status_code, resp.content)


def test_professional_plan_opens_every_module(seeded_plans, make_company, auth_client):
    """`professional` — плани ширкати демо; ҳамаи модулҳои корӣ бояд кор кунанд."""
    company, owner, _m = make_company()
    _attach_plan(company, "professional")
    client = auth_client(owner, company)

    for url in MODULE_URLS:
        resp = client.get(url)
        assert resp.status_code == 200, (url, resp.status_code, resp.content)


def test_every_gated_view_declares_a_known_feature_code():
    """Ҳар ``required_feature``-и васлшуда бояд дар РЕЕСТР бошад.

    Хатои имло (``required_feature = "financee"``) дарвозаро хомӯшона ба
    «ҳамеша рад кун» табдил медод — ва он танҳо дар prod дида мешуд.
    """
    from django.urls import get_resolver

    from apps.subscriptions.feature_registry import is_valid_feature

    seen: set[str] = set()

    def walk(resolver):
        for pattern in resolver.url_patterns:
            if hasattr(pattern, "url_patterns"):
                walk(pattern)
                continue
            view_class = getattr(pattern.callback, "cls", None) or getattr(
                pattern.callback, "view_class", None
            )
            if view_class is None:
                continue
            feature = getattr(view_class, "required_feature", None)
            if feature:
                seen.add(feature)

    walk(get_resolver())
    assert seen, "ҳеҷ view дарвозаи feature надорад — васлкунӣ гум шудааст"
    unknown = {code for code in seen if not is_valid_feature(code)}
    assert unknown == set()
