"""Таҳлили амиқ имконияти ФУРӮХТАШАВАНДА аст — ва то ин ҷо ройгон буд.

【МАСЪАЛАИ ВОҚЕӢ】Нархнома ду планро маҳз бо ҳамин ҷудо мекунад::

    starter       490 сомонӣ  — «Барои дастаи хурд: фурӯш, сохтмон ва анбор.»
    professional 1490 сомонӣ  — «Ҳамаи модулҳо, содирот ва ТАҲЛИЛИ АМИҚ.»

Дар код бошад ``Feature.ADVANCED_ANALYTICS`` дар тамоми ``apps/`` **сифр**
истифода дошт: он фурӯхта мешуд ва ҳеҷ ҷо талаб намешуд.

Марз: ``starter`` модулҳои худро ПУРРА мегирад — рӯйхат, сохтан, тағйири
ҳолат, ҳисобот — вале қабати ``*/analytics/*`` пулакӣ аст.
"""

from __future__ import annotations

import pytest
from django.core.management import call_command
from django.urls import get_resolver

from apps.subscriptions.models import Plan, Subscription

pytestmark = [pytest.mark.django_db]


@pytest.fixture
def seeded_plans(db):
    call_command("seed_plans")


def _attach_plan(company, code: str) -> Subscription:
    plan = Plan.objects.get(code=code)
    subscription = Subscription.objects.get(company=company)
    subscription.plan = plan
    subscription.plan_code = plan.code
    subscription.status = Subscription.Status.ACTIVE
    subscription.save()
    return subscription


def _analytics_routes() -> list[str]:
    """Ҳамаи роҳҳои ``analytics`` аз ХУДИ resolver.

    Рӯйхати дастӣ ин ҷо кор намекунад: сарҳади НАВИ фардо ба он намеафтад ва
    гейт хомӯшона аз он мегузарад.
    """
    routes: list[str] = []
    for pattern in get_resolver().url_patterns:
        _collect(pattern, "", routes)
    return sorted({r for r in routes if "/analytics/" in r or r.endswith("/analytics/")})


def _collect(pattern, prefix: str, out: list[str]) -> None:
    from django.urls.resolvers import URLPattern, URLResolver

    if isinstance(pattern, URLResolver):
        for child in pattern.url_patterns:
            _collect(child, prefix + str(pattern.pattern), out)
    elif isinstance(pattern, URLPattern):
        out.append("/" + prefix + str(pattern.pattern))


def _view_of(route: str):
    from django.urls import resolve

    concrete = route.replace("(?P<pk>[^/.]+)", "00000000-0000-0000-0000-000000000000")
    concrete = concrete.replace("^", "").replace("$", "").replace("\\", "")
    try:
        return resolve(concrete).func
    except Exception:  # pragma: no cover — роҳи параметрдор
        return None


#: Роҳҳое, ки ба имконияти ИҶОРАНИШИН тааллуқ надоранд.
#:
#: `/platform/**` консоли ХУДИ BuildHub аст (super-admin, `platform.*`), на
#: маҳсулоте, ки ба ширкат фурӯхта мешавад. Бастани он бо обунаи иҷоранишин
#: бемаъно мебуд: он умуман ба ягон ширкат тааллуқ надорад ва обуна надорад.
#:
#: Ин рӯйхат ОШКОР аст, на филтри хомӯш — роҳи нави `analytics` бояд ё дарвоза
#: гирад, ё ин ҷо бо сабаб номбар шавад.
EXEMPT_ANALYTICS_ROUTES = frozenset({"/api/v1/platform/analytics/"})


def test_every_analytics_route_requires_the_paid_entitlement():
    """ГЕЙТИ СИНФӢ: сарҳади нави ``analytics`` худ ба худ гирифта мешавад."""
    from apps.subscriptions.permissions_saas import RequiresAdvancedAnalytics

    missing = []
    for route in _analytics_routes():
        if route in EXEMPT_ANALYTICS_ROUTES:
            continue
        view = _view_of(route)
        if view is None:
            continue
        classes = getattr(getattr(view, "cls", view), "permission_classes", []) or []
        if RequiresAdvancedAnalytics not in classes:
            missing.append(route)

    assert not missing, (
        "ин роҳҳои analytics имконияти `advanced_analytics`-ро талаб намекунанд: "
        + ", ".join(missing)
    )

    # КОНТРОЛИ МАНФӢ барои худи рӯйхати истисно: агар роҳи истиснокардашуда
    # нест шавад, рӯйхат бояд ҳамроҳи он тоза шавад, вагарна вай истиснои
    # мурда мешавад ва рӯзе роҳи ДИГАРРО пинҳон мекунад.
    known = set(_analytics_routes())
    stale = EXEMPT_ANALYTICS_ROUTES - known
    assert not stale, f"истиснои мурда: {sorted(stale)}"


def test_the_analytics_layer_is_refused_on_starter_and_allowed_on_professional(
    seeded_plans, make_company, auth_client
):
    """Ягона фарқ маҳз ``advanced_analytics`` аст.

    Роҳ аз домени ``crm`` гирифта шудааст, зеро ``crm`` дар ҲАРДУ план ҳаст —
    вагарна `starter` бо коди МОДУЛ рад мешуд ва тест дарвозаи таҳлилро
    умуман намесанҷид.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    url = "/api/v1/crm/analytics/summary/"

    _attach_plan(company, "starter")
    refused = client.get(url)
    assert refused.status_code == 403, refused.data
    body = refused.json()["error"]
    assert body["code"] == "feature_not_available"
    assert body["details"]["feature"] == "advanced_analytics"

    _attach_plan(company, "professional")
    allowed = client.get(url)
    assert allowed.status_code == 200, allowed.data


def test_starter_keeps_the_module_it_paid_for(seeded_plans, make_company, auth_client):
    """КОНТРОЛИ МАНФӢ: дарвоза танҳо қабати таҳлилро мебандад.

    Бе ин тест «`starter` → 403» метавонист маънои шикастани тамоми модулро
    дошта бошад, на танҳо таҳлилро.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    _attach_plan(company, "starter")

    assert client.get("/api/v1/crm/contacts/").status_code == 200
    assert client.get("/api/v1/crm/leads/").status_code == 200
    assert client.get("/api/v1/crm/deal-stages/").status_code == 200


def test_removing_only_the_entitlement_closes_the_layer(seeded_plans, make_company, auth_client):
    """`professional` ҳамаи модулҳоро дорад — пас 403 маҳз аз ин имконият меояд."""
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    subscription = _attach_plan(company, "professional")
    url = "/api/v1/construction/analytics/summary/"

    assert client.get(url).status_code == 200

    entitlements = dict(subscription.entitlements or {})
    entitlements["advanced_analytics"] = False
    subscription.entitlements = entitlements
    subscription.save(update_fields=["entitlements"])

    refused = client.get(url)
    assert refused.status_code == 403
    assert refused.json()["error"]["details"]["feature"] == "advanced_analytics"
