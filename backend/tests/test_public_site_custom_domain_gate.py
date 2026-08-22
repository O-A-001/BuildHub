"""P1-2 — домени фармоишӣ ФУРӮХТА мешуд, вале ҳеҷ дарвоза надошт.

*** ЧӢ БУД ***

Каталоги ОММАВИИ планҳо домени худиро ҳамчун фарқи асосии плани ``business``
мефурӯшад (``seed_plans``: «Домени худӣ, дастрасии API ва ҳудудҳои васеъ»), ва
``limit_registry`` ҳатто resolver-и тайёри ``custom_domains``-ро дошт
(``_resolve_custom_domains``). Вале дар тамоми backend ЯГОН ҷо на
``require_feature(Feature.CUSTOM_DOMAIN)`` буд ва на ``consume_slot(
Limit.CUSTOM_DOMAINS)``.

Натиҷаи амалӣ: ширкати плани ``starter`` (490 TJS) ҳамон лаҳза ҳам домени
фармоишӣ гирифта метавонист, ҳам БЕМАҲДУД — яъне фарқи асосии плани
``business`` (2990 TJS) сохта нашуда буд.

*** ЧАРО ДАРВОЗА ДАР VIEW АСТ, НА ДАР ``services.add_domain`` ***

Ин конвенсияи ХУДИ лоиҳаст ва он дар ``apps/projects/views.py`` ва
``apps/properties/views.py`` аллакай кор мекунад: ``consume_slot`` дар view,
дар ҳамон транзаксияи ``INSERT``. Сабаб амалист — сервис аз seed, аз фармони
``manage.py`` ва аз миграция низ даъват мешавад, ва он ҷо ҳеҷ обунаи муштарӣ
нест. Гузоштани дарвоза дар сервис маънои онро дошт, ки ҳар ду сарҳад ба ҳам
мечаспанд.

*** ЧАРО ``subdomain``/``path`` ДАРВОЗА НАДОРАНД ***

``_resolve_custom_domains`` ТАНҲО сатрҳои ``domain_type=custom``-ро мешуморад.
Зердомени платформа (``acme.buildhub.tj``) на фурӯхта мешавад ва на ба ҳудуд
дохил аст — бастани он ҳар ширкатро аз сайти оммавии худ маҳрум мекард.
"""

from __future__ import annotations

import pytest
from django.core.management import call_command

from apps.public_site.models import CompanyDomain
from tests.test_saas_subscription import attach_plan, error_code

pytestmark = [pytest.mark.django_db, pytest.mark.api]

DOMAINS_URL = "/api/v1/public-site/domains/"


@pytest.fixture
def seeded_plans(db):
    call_command("seed_plans")


@pytest.fixture
def tenant(make_company, auth_client):
    company, owner, _membership = make_company(name="Domain Gate Co", slug="domain-gate-co")
    return company, owner, auth_client(owner, company)


# =============================================================================
# 1. Дарвозаи ИМКОНИЯТ — плане, ки домен НАМЕФУРӮШАД
# =============================================================================
def test_starter_plan_cannot_add_a_custom_domain(seeded_plans, tenant):
    """``starter``: ``custom_domain: False`` → 403, на 201."""
    company, _owner, client = tenant
    attach_plan(company, "starter")

    response = client.post(DOMAINS_URL, {"domain": "shop.example.com"}, format="json")

    assert response.status_code == 403, response.content
    assert error_code(response) == "feature_not_available"
    # Ҳеҷ сатр сохта НАШУД — дарвоза пеш аз ``INSERT`` меистад.
    assert CompanyDomain.objects.filter(company=company).count() == 0


def test_professional_plan_also_cannot(seeded_plans, tenant):
    """``professional`` (1490 TJS) низ домени худӣ НАДОРАД — ниг. `seed_plans`."""
    company, _owner, client = tenant
    attach_plan(company, "professional")

    response = client.post(DOMAINS_URL, {"domain": "pro.example.com"}, format="json")

    assert response.status_code == 403, response.content


def test_business_plan_can_add_a_custom_domain(seeded_plans, tenant):
    """``business``: ``custom_domain: True`` ва ``custom_domains: 3``."""
    company, _owner, client = tenant
    attach_plan(company, "business")

    response = client.post(DOMAINS_URL, {"domain": "shop.example.com"}, format="json")

    assert response.status_code == 201, response.content
    assert CompanyDomain.objects.filter(company=company).count() == 1


# =============================================================================
# 2. Дарвозаи ҲУДУД — фарқи ВОҚЕИИ `business` (3) аз `enterprise` (бе ҳад)
# =============================================================================
def test_business_plan_stops_at_three_custom_domains(seeded_plans, tenant):
    """Чорумин домен 409 мегирад — маҳз ин рақами фурӯхташаванда аст."""
    company, _owner, client = tenant
    attach_plan(company, "business")

    for index in range(3):
        created = client.post(DOMAINS_URL, {"domain": f"shop{index}.example.com"}, format="json")
        assert created.status_code == 201, created.content

    response = client.post(DOMAINS_URL, {"domain": "shop4.example.com"}, format="json")

    assert response.status_code == 409, response.content
    assert error_code(response) == "plan_limit_reached"
    assert CompanyDomain.objects.filter(company=company).count() == 3


def test_deleting_a_domain_frees_the_slot(seeded_plans, tenant):
    """Ҳазфи мулоим ҷойро озод мекунад — вагарна ширкат абадӣ дар ҳад мемонд."""
    company, _owner, client = tenant
    attach_plan(company, "business")
    ids = []
    for index in range(3):
        ids.append(
            client.post(DOMAINS_URL, {"domain": f"a{index}.example.com"}, format="json").json()[
                "id"
            ]
        )
    assert client.post(DOMAINS_URL, {"domain": "b.example.com"}, format="json").status_code == 409

    assert client.delete(f"{DOMAINS_URL}{ids[0]}/").status_code == 204

    assert client.post(DOMAINS_URL, {"domain": "b.example.com"}, format="json").status_code == 201


# =============================================================================
# 3. Он чи дарвоза НАБОЯД бандад
# =============================================================================
def test_platform_subdomain_is_not_gated(seeded_plans, tenant):
    """Зердомени платформа на фурӯхта мешавад ва на ба ҳудуд дохил аст."""
    company, _owner, client = tenant
    attach_plan(company, "starter")

    response = client.post(
        DOMAINS_URL,
        {"domain": "starter-co.buildhub.tj", "domain_type": "subdomain"},
        format="json",
    )

    assert response.status_code == 201, response.content


def test_downgraded_tenant_can_still_see_and_delete_its_domains(seeded_plans, tenant):
    """Пасткунии план набояд ширкатро дар ҳолати бебозгашт монад.

    Агар ``list``/``destroy`` низ баста мешуданд, ширкат домени кӯҳнаро на
    дида метавонист ва на ҳазф — яъне роҳи баргаштан ба ҳудуд УМУМАН намонд.
    """
    company, _owner, client = tenant
    attach_plan(company, "business")
    created = client.post(DOMAINS_URL, {"domain": "old.example.com"}, format="json")
    assert created.status_code == 201
    domain_id = created.json()["id"]

    # Пасткунӣ ба плане, ки домени фармоиширо намефурӯшад.
    attach_plan(company, "starter")

    listed = client.get(DOMAINS_URL)
    assert listed.status_code == 200, listed.content
    assert client.get(f"{DOMAINS_URL}{domain_id}/").status_code == 200
    assert client.delete(f"{DOMAINS_URL}{domain_id}/").status_code == 204


def test_verify_is_gated_too(seeded_plans, tenant):
    """Тасдиқ қадамест, ки доменро ЗИНДА мекунад — он бояд ҳамон дарвоза дошта бошад."""
    company, _owner, client = tenant
    attach_plan(company, "business")
    domain_id = client.post(DOMAINS_URL, {"domain": "live.example.com"}, format="json").json()["id"]

    attach_plan(company, "starter")
    response = client.post(f"{DOMAINS_URL}{domain_id}/verify/", {}, format="json")

    assert response.status_code == 403, response.content
