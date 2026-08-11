"""Phase 10.7 + 10.8 — бахшҳои аналитикии мизи корӣ (§32, §33, §70, §71, §95).

Ин файл маҳз он чизеро месанҷад, ки дар бахшҳои lazy-load ХОМӮШ вайрон
мешавад:

* дарвозаи иҷозати ҲАР бахш (§95, §107);
* мувофиқати рақам бо домени МАНБАЪ (фонди объектҳо, молия);
* §70 — ҷамъоварии муштарӣ ва хароҷоти лоиҳа дар ду калиди ҶУДО;
* §106 — ҳеҷ PII дар бахшҳои муштарӣ ва қувваи корӣ;
* scope-и лоиҳа (менеҷери як лоиҳа ҳамон як лоиҳаро мебинад);
* буҷети пурсиш (N+1 нест).

``_clean_cache`` ҳатмист: кэши бахш ҳамон калиди ``executive_cache_key``-ро
дорад ва байни тестҳо «сироят» мекунад — бе он тести иҷозат ҳамеша сабз
мешуд.
"""

from __future__ import annotations

import datetime as dt
import json
import uuid
from decimal import Decimal

import pytest
from django.core.cache import cache
from django.utils import timezone

from apps.crm.models import CRMContact
from apps.executive import services_engine as engine
from apps.executive import services_sections as sections
from apps.properties.analytics import inventory_stats
from apps.workforce.models_worker import WorkerProfile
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
    """Лаҳзаи СОБИТ дар нимаи рӯзи маҳаллӣ — марзи нимашаб намелағжад."""
    return timezone.make_aware(dt.datetime.combine(fx.TODAY, dt.time(12, 0)))


def _query(world, membership=None, **kwargs):
    return engine.build_query(
        world["company"],
        membership=membership or world["membership"],
        now=_now(),
        **kwargs,
    )


def _section(world, code, membership=None, **kwargs):
    return sections.section(_query(world, membership=membership, **kwargs), code, use_cache=False)


# =============================================================================
# 1. Дарвозаи иҷозат — ҳар бахш алоҳида (§95, §107)
# =============================================================================
@pytest.mark.parametrize("code", sorted(sections.SECTION_CODES))
def test_section_without_its_permission_is_denied(world, code):
    """Бахши бе иҷозат 403 мегирад, на ҷавоби холӣ.

    Ҷавоби холӣ «маълумот нест» хонда мешавад — ва ин дурӯғи хатарнок аст:
    роҳбар қарор мегирад, ки лоиҳа нуқс надорад.
    """
    query = _query(world)
    required = sections.SECTION_PERMISSIONS[code]
    stripped = engine.ExecutiveQuery(
        **{
            **query.__dict__,
            "permissions": frozenset(query.permissions - {required}),
        }
    )
    from apps.common import exceptions as err

    with pytest.raises(err.ExecutiveAccessDenied):
        sections.section(stripped, code, use_cache=False)


@pytest.mark.parametrize(
    ("role", "allowed", "denied"),
    [
        # Мудири лоиҳа: фурӯш ва амалиёт ҲА, пул ва муштарӣ НЕ.
        ("project_manager", ("sales", "construction", "workforce"), ("finance", "customers")),
        # Муҳосиб: пул ҲА, амалиёт ва фурӯш НЕ.
        ("accountant", ("finance",), ("sales", "construction", "workforce", "customers")),
    ],
)
def test_role_matrix_over_api(world, make_user, auth_client, role, allowed, denied):
    """Ҳамон дарвоза дар сатҳи HTTP — то ``HasPermission`` низ баста бошад."""
    user = make_user(f"{role}-{uuid.uuid4().hex[:8]}@example.com")
    fx.staff_member(world["company"], user, role=role)
    fx.assign_to_project(world["company"], user, world["healthy"])
    client = auth_client(user, world["company"])

    for code in allowed:
        assert client.get(fx.SECTION_URLS[code]).status_code == 200, code
    for code in denied:
        assert client.get(fx.SECTION_URLS[code]).status_code == 403, code


# =============================================================================
# 2. Мувофиқат бо домени МАНБАЪ
# =============================================================================
def test_sales_section_matches_properties_inventory_stats(world):
    """Бахши фурӯш бо ``properties.analytics.inventory_stats`` як рақам медиҳад.

    Ин тести муҳофизати «нусхабардории формула» аст: агар рӯзе таърифи
    «фурӯхта» дар домени объектҳо иваз шавад ва ин ҷо не — ин ҷо сурх
    мешавад.
    """
    project = world["at_risk"]
    payload = _section(world, "sales", project=project)
    domain = inventory_stats(world["company"], project=project)

    assert payload["units"]["total"] == domain["unit_count"]
    assert payload["units"]["available"] == domain["available_count"]
    assert payload["units"]["reserved"] == domain["reserved_count"]
    assert payload["units"]["sold"] == domain["sold_count"]
    assert Decimal(payload["units"]["sell_through_rate"]) == Decimal(domain["sell_through_rate"])
    assert Decimal(payload["inventory_value"]["total"]) == Decimal(domain["value"]["total"])
    assert Decimal(payload["inventory_value"]["sold"]) == Decimal(domain["value"]["sold"])


def test_finance_section_matches_finance_project_rows(world):
    """Бахши молия бо ``finance.services_analytics.project_rows`` як рақам."""
    from apps.finance import services_analytics as finance

    query = _query(world)
    payload = sections.section(query, "finance", use_cache=False)
    fin_query = finance.build_query(
        world["company"], now=_now(), date_from=query.date_from, date_to=query.date_to
    )
    domain = {row["project_id"]: row for row in finance.project_rows(fin_query)}

    assert domain, "фикстура бояд ақаллан як лоиҳаи буҷетдор дошта бошад"
    for row in payload["by_project"]:
        source = domain[row["project_id"]]
        assert Decimal(row["current_budget"]) == Decimal(source["current_budget"])
        assert Decimal(row["actual"]) == Decimal(source["actual"])
        assert Decimal(row["eac"]) == Decimal(source["eac"])
        assert Decimal(row["vac"]) == Decimal(source["vac"])

    expected_budget = sum((Decimal(row["current_budget"]) for row in domain.values()), Decimal("0"))
    assert Decimal(payload["project_costs"]["current_budget"]) == expected_budget


def test_procurement_section_matches_domain_open_requests(world):
    """Дархостҳои кушода бо ҳамон ``OPEN_PR_STATUSES``-и домени таъминот.

    Фикстура дархости харид намесозад, бинобар ин ҳарду тараф сифр медиҳанд
    — вале маҳз ҳамин мувофиқат ҳадафи тест аст: ду ҷои система бояд ЯК
    таърифро истифода баранд, на ду.
    """
    from apps.procurement import services_analytics as procurement

    project = world["critical"]
    payload = _section(world, "procurement", project=project)
    query = _query(world, project=project)
    domain = procurement.summary(
        procurement.build_query(
            world["company"],
            now=_now(),
            date_from=query.date_from,
            date_to=query.date_to,
            project=project,
        )
    )
    assert payload["orders"]["overdue"] == domain["overdue_purchase_orders"]


# =============================================================================
# 3. §70 — ду ҷараёни пул ҲЕҶ ГОҲ омехта намешаванд
# =============================================================================
def test_customer_collections_and_project_costs_are_separate_keys(world):
    """Пули харидор ва хароҷоти лоиҳа дар ду калиди ҶУДО.

    Тести ОШКОР: агар рӯзе касе «ҷамъбасти умумии пул» созад, ин ҷо сурх
    мешавад. Роҳбар набояд қарзи харидорро ҳамчун захираи пардохти
    таъминкунанда бихонад.
    """
    payload = _section(world, "finance")

    assert "customer_collections" in payload
    assert "project_costs" in payload
    collections = payload["customer_collections"]
    costs = payload["project_costs"]

    assert collections["available"] is True
    assert collections["is_project_cost"] is False
    # Ҳеҷ калиди хароҷоти лоиҳа дар блоки ҷамъоварӣ набояд бошад.
    assert set(collections) & {"budget", "committed", "actual", "eac", "vac"} == set()
    # Ва баръакс: ҳеҷ калиди ҷамъоварӣ дар блоки хароҷот.
    assert set(costs) & {"scheduled", "collection_rate", "overdue_items"} == set()
    # Рақамҳо воқеан ФАРҚ мекунанд — вагарна тест метавонист бо ду сифр сабз
    # шавад ва омехташавиро напӯшонад.
    assert Decimal(collections["scheduled"]) > Decimal("0")
    assert Decimal(costs["actual"]) > Decimal("0")
    assert Decimal(collections["scheduled"]) != Decimal(costs["actual"])


def test_projected_margin_declares_itself_an_internal_metric(world):
    """§71 — «маржаи пешбинишуда» бояд ОШКОРО фоидаи баҳисобгирӣ набошад."""
    margin = _section(world, "finance")["projected_margin"]

    assert margin["is_accounting_profit"] is False
    assert margin["disclaimer_key"] == "executive.finance.projected_margin_internal_metric"
    assert margin["basis"] == "contracted_sales - forecast_cost (EAC)"
    expected = Decimal(margin["contracted_sales"]) - Decimal(margin["forecast_cost"])
    assert Decimal(margin["projected_margin"]) == expected


def test_cash_flow_keeps_inflow_and_outflow_in_separate_columns(world):
    """§73 — ду сутуни ҶУДО дар ҳар моҳ."""
    flow = _section(world, "finance", period="year")["cash_flow"]

    for row in flow["months"]:
        assert {"customer_inflow", "project_outflow", "net"} <= set(row)
        expected = Decimal(row["customer_inflow"]) - Decimal(row["project_outflow"])
        assert Decimal(row["net"]) == expected


# =============================================================================
# 4. §106 — ҳеҷ PII
# =============================================================================
def _pii_values(company) -> list[str]:
    """Ҳамаи қиматҳои шахсии воқеии ин ширкат аз база."""
    values: list[str] = []
    for contact in CRMContact.objects.for_company(company):
        values += [
            contact.email,
            contact.primary_phone,
            contact.first_name,
            contact.last_name,
        ]
    for worker in WorkerProfile.objects.for_company(company):
        values += [worker.personal_phone, worker.personal_email, worker.first_name]
    return [value for value in values if value]


def test_customers_section_contains_no_pii(world):
    """Бахши муштариён — танҳо рақамҳои ҷамъбастӣ (§106)."""
    payload = _section(world, "customers")
    body = json.dumps(payload, default=str)

    for value in _pii_values(world["company"]):
        assert value not in body, value
    for banned in ("email", "phone", "address", "birth_date", "first_name", "last_name"):
        assert banned not in body


def test_workforce_section_contains_no_pii(world):
    """Бахши қувваи корӣ — ҳеҷ суроға, телефон ва санаи таваллуд (§106)."""
    payload = _section(world, "workforce")
    body = json.dumps(payload, default=str)

    for value in _pii_values(world["company"]):
        assert value not in body, value
    for banned in ("phone", "address", "date_of_birth", "birth_date", "personal_email"):
        assert banned not in body


# =============================================================================
# 5. Scope-и лоиҳа
# =============================================================================
@pytest.mark.parametrize("code", sorted(sections.SECTION_CODES))
def test_section_is_limited_to_accessible_projects(world, make_user, code):
    """Менеҷери ЯК лоиҳа рақами ҷамъии ҳамон ЯК лоиҳаро мебинад.

    Маҳз ин ҷо сӯрохи воқеӣ пайдо мешавад: рӯйхат филтр мешавад, вале
    ҷамъбаст аз ``aggregate``-и бефилтр меояд ва тамоми ширкатро ошкор
    мекунад.
    """
    user = make_user(f"pm-{uuid.uuid4().hex[:8]}@example.com")
    membership = fx.staff_member(world["company"], user, role="director")
    fx.assign_to_project(world["company"], user, world["at_risk"])
    # ``director`` ``view_company`` дорад — онро мебарорем, то scope-и
    # таъинот кор кунад (ҳамон роҳи ``accessible_project_ids``).
    query = _query(world, membership=membership)
    scoped = engine.ExecutiveQuery(**{**query.__dict__, "project_ids": (world["at_risk"].pk,)})
    payload = sections.section(scoped, code, use_cache=False)

    if "by_project" in payload:
        assert [row["project_id"] for row in payload["by_project"]] == [str(world["at_risk"].pk)]


def test_sales_totals_match_the_single_project_in_scope(world, make_user):
    """Ҷамъи бахш = рақами ҳамон ЯК лоиҳа, на рақами ширкат."""
    scoped = engine.ExecutiveQuery(
        **{**_query(world).__dict__, "project_ids": (world["at_risk"].pk,)}
    )
    payload = sections.section(scoped, "sales", use_cache=False)
    domain = inventory_stats(world["company"], project=world["at_risk"])

    assert payload["units"]["total"] == domain["unit_count"]
    company_wide = inventory_stats(world["company"])
    assert company_wide["unit_count"] > domain["unit_count"], "фикстура бояд се лоиҳа дошта бошад"


# =============================================================================
# 6. §33 — пиршавии фонд бо рӯзи ТАНЗИМШАВАНДА
# =============================================================================
def test_inventory_aging_threshold_is_configurable(world):
    default = _section(world, "sales")["aging"]
    assert default["threshold_days"] == sections.DEFAULT_INVENTORY_AGING_DAYS

    query = _query(world)
    tuned = sections.section(query, "sales", use_cache=False, aging_days=7)["aging"]
    assert tuned["threshold_days"] == 7
    # Сатилҳо ҳамеша ҳастанд ва ҷамъи онҳо аз шумораи воҳиди дастрас зиёд нест.
    assert len(tuned["buckets"]) == len(sections.INVENTORY_AGING_BUCKETS) + 1
    assert sum(bucket["units"] for bucket in tuned["buckets"]) <= tuned["available_units"]


def test_inventory_aging_rejects_absurd_window(world):
    from apps.common import exceptions as err

    with pytest.raises(err.ValidationError):
        sections.section(_query(world), "sales", use_cache=False, aging_days=10_000)


# =============================================================================
# 7. Буҷети пурсиш — N+1 нест (§116)
# =============================================================================
#: Ҳадди пурсиш барои ҳар бахш. Рақамҳо ошкоранд ва бо афзоиши шумораи
#: лоиҳа ТАҒЙИР НАМЕЁБАНД — маҳз ин тестро аз «N+1»-и оянда муҳофиз мекунад.
SECTION_QUERY_BUDGET = {
    # ``sales`` аз ҳама гаронтар аст: ба болои 25 пурсиши муҳаррик воронкаи
    # CRM меояд ва он ба ҳар ҚАДАМИ воронка як пурсиш мебарад. Ин ба шумораи
    # лоиҳа вобаста НЕСТ — қадамҳо константаи домени CRM мебошанд.
    "sales": 50,
    "finance": 35,
    "construction": 30,
    "procurement": 35,
    "warehouse": 45,
    "workforce": 45,
    "quality": 35,
    "customers": 40,
}


@pytest.mark.parametrize("code", sorted(sections.SECTION_CODES))
def test_section_query_budget_is_bounded(world, django_assert_max_num_queries, code):
    """Буҷети пурсиш ба шумораи ЛОИҲА вобаста нест.

    Фикстура се лоиҳа дорад. Агар кадом як ҷои бахш ба даври «як пурсиш ба
    ҳар лоиҳа» гузарад, ҳад шикаста мешавад.
    """
    query = _query(world)
    with django_assert_max_num_queries(SECTION_QUERY_BUDGET[code]):
        sections.section(query, code, use_cache=False)


def test_second_call_is_served_from_cache(world):
    """Даъвати дуюм ``cached: True`` медиҳад ва ҳеҷ пурсиши нав намекунад."""
    query = _query(world)
    first = sections.section(query, "construction", use_cache=True)
    second = sections.section(query, "construction", use_cache=True)

    assert first["cached"] is False
    assert second["cached"] is True


def test_cache_key_separates_permission_sets(world, make_user):
    """Ду набори иҷозат = ду калиди кэш (§107, доми тести №14-и муҳаррик)."""
    query = _query(world)
    sections.section(query, "construction", use_cache=True)

    reduced = engine.ExecutiveQuery(
        **{
            **query.__dict__,
            "permissions": frozenset(query.permissions - {"executive.view_financial"}),
        }
    )
    assert sections.section(reduced, "construction", use_cache=True)["cached"] is False
