"""P1-3 — ``over_limit_since`` танҳо ҳангоми пасткунии МАҶБУРӢ навишта мешуд.

*** ЧӢ БУД ***

Дар тамоми backend ЯГОНА нависандаи ``over_limit_since`` вуҷуд дошт:
``services_subscription.change_plan`` (сатри ~988), ва он ҳам танҳо дар роҳи
``?force=true``. Ҳар ширкате, ки бо роҳи ДИГАР аз ҳад гузашт — ҳудуди план
дастӣ иваз шуд, ҳисобкунии нави ҳаҷм омад, маълумот аз роҳи бе ``consume_slot``
ворид шуд — абадӣ ``over_limit_since = NULL`` мемонд.

Оқибати ошкор: баннери огоҳии ``/settings/usage`` (`page.tsx:105`) сахт ба
``over_limit_since !== null`` баста аст, яъне вай ҲЕҶ ГОҲ намебаромад.
Ҳисобкунакҳо сурх мешуданд, вале ҳеҷ кас намегуфт, ки чӣ шуд ва аз кай.

Нимаи ДУЮМИ ҳамон камбудӣ камтар намоён, вале ҳамон қадар воқеист: ҳеҷ чиз
парчамро ПОК ҳам намекард. Ширкате, ки пас аз пасткунии маҷбурӣ маълумоти
зиёдатиро ҳазф кард ва ба ҳудуд баргашт, баннери сурхро то абад мебурд.

*** ЧАРО САНҶИШ АЗ ``capture_usage_snapshot`` МЕГУЗАРАД ***

Он ЯГОНА роҳест, ки истифодаи ҲАМАИ метрикаҳоро аз ҳақиқат аз нав мешуморад
(``recompute_usage(company)`` бе филтр) ва задачаи шабона маҳз ӯро барои ҳар
ширкат даъват мекунад. Ҳар нависандаи дигар нопурра мебуд: ``consume_slot``
гузаштанро УМУМАН намемонад (вай 409 медиҳад), яъне вай ҳолати «аз ҳад
болотар»-и органикиро дида наметавонад.
"""

from __future__ import annotations

import pytest
from django.core.management import call_command
from django.utils import timezone

from apps.public_site.models import CompanyDomain
from apps.subscriptions import services_usage
from apps.subscriptions.models import Subscription
from tests.test_saas_subscription import attach_plan

pytestmark = pytest.mark.django_db


@pytest.fixture
def seeded_plans(db):
    call_command("seed_plans")


def make_custom_domains(company, count: int) -> None:
    """Домени фармоишӣ роҳи КӮТОҲТАРИН ба ҳолати «аз ҳад болотар» аст.

    ``business`` ҳадди ``custom_domains: 3``-ро дорад ва ``starter`` — ``0``,
    яъне як ширкат бе ҳеҷ маълумоти калон аз ҳад мебарояд.
    """
    for index in range(count):
        CompanyDomain.objects.create(
            company=company,
            domain=f"d{index}-{company.pk.hex[:6]}.example.com",
            domain_type=CompanyDomain.DomainType.CUSTOM,
            verification_token=f"token-{index}",
        )


def state(company) -> Subscription:
    return Subscription.objects.get(company=company)


# =============================================================================
# 1. Гузаштани ОРГАНИКӢ — маҳз ҳамон ҳолате, ки парчам намедид
# =============================================================================
def test_organic_over_limit_is_recorded(seeded_plans, make_company):
    """Ҳудуд бе ҳеҷ ``force`` вайрон шуд → парчам бояд гузошта шавад."""
    company, _owner, _m = make_company()
    attach_plan(company, "starter")  # `custom_domains: 0`
    make_custom_domains(company, 3)

    assert state(company).over_limit_since is None  # ҳолати оғоз

    services_usage.capture_usage_snapshot(company)

    subscription = state(company)
    assert subscription.over_limit_since is not None
    assert subscription.over_limit_resources == ["custom_domains"]


def test_the_clock_is_not_restarted_on_every_run(seeded_plans, make_company):
    """Санаи «аз кай» бояд ҲАМОН монад — вагарна баннер ҳар рӯз нав менамуд."""
    company, _owner, _m = make_company()
    attach_plan(company, "starter")
    make_custom_domains(company, 2)

    services_usage.capture_usage_snapshot(company)
    first = state(company).over_limit_since
    services_usage.capture_usage_snapshot(company)

    assert state(company).over_limit_since == first


def test_returning_under_the_limit_clears_the_flag(seeded_plans, make_company):
    """Нимаи ДУЮМИ камбудӣ: баннери сурх абадӣ мемонд."""
    company, _owner, _m = make_company()
    attach_plan(company, "starter")
    make_custom_domains(company, 2)
    services_usage.capture_usage_snapshot(company)
    assert state(company).over_limit_since is not None

    CompanyDomain.objects.filter(company=company).delete()
    services_usage.capture_usage_snapshot(company)

    subscription = state(company)
    assert subscription.over_limit_since is None
    assert subscription.over_limit_resources == []


def test_a_company_within_its_limits_is_never_flagged(seeded_plans, make_company):
    company, _owner, _m = make_company()
    attach_plan(company, "business")  # `custom_domains: 3`
    make_custom_domains(company, 2)

    services_usage.capture_usage_snapshot(company)

    assert state(company).over_limit_since is None


def test_unlimited_metrics_never_trigger_the_flag(seeded_plans, make_company):
    """``enterprise`` ``custom_domains: None`` дорад — «бе ҳад» ҳеҷ гоҳ вайрон намешавад."""
    company, _owner, _m = make_company()
    attach_plan(company, "enterprise")
    make_custom_domains(company, 9)

    services_usage.capture_usage_snapshot(company)

    assert state(company).over_limit_since is None


# =============================================================================
# 2. Сарҳади API — маҳз он чи баннер мехонад
# =============================================================================
def test_usage_endpoint_reports_the_recorded_state(seeded_plans, make_company, auth_client):
    """``/usage/`` ва парчам бояд ЯК ҳақиқатро гӯянд.

    Пеш аз ин ислоҳ ҷавоб худаш ба худ зид буд: ``over_limit: true`` дар
    метрика ва ``over_limit_since: null`` дар сатҳи боло.
    """
    company, owner, _m = make_company()
    attach_plan(company, "starter")
    make_custom_domains(company, 3)
    services_usage.capture_usage_snapshot(company)

    response = auth_client(owner, company).get("/api/v1/usage/")

    assert response.status_code == 200, response.content
    body = response.json()
    metric = next(item for item in body["metrics"] if item["resource"] == "custom_domains")
    assert metric["over_limit"] is True
    # Маҳз ин ҷуфт пеш ҳамеша аз ҳам ҷудо мешуд.
    assert body["over_limit_since"] is not None
    assert body["over_limit_resources"] == ["custom_domains"]


# =============================================================================
# 3. Роҳи ``force`` набояд шиканад
# =============================================================================
def test_forced_downgrade_still_records_the_state(seeded_plans, make_company):
    """Нависандаи КӮҲНА (``change_plan(force=True)``) ҳамоно кор мекунад."""
    from apps.subscriptions import services_subscription as lifecycle
    from apps.subscriptions.models import Plan

    company, _owner, _m = make_company()
    attach_plan(company, "business")
    make_custom_domains(company, 3)
    subscription = state(company)

    # ``new_plan`` калидӣ аст (``*`` дар имзо) — ин ҷо ошкоро навишта мешавад,
    # то тест ба тартиби аргументҳо такя накунад.
    lifecycle.change_plan(
        subscription,
        new_plan=Plan.objects.get(code="starter"),
        expected_version=subscription.row_version,
        force=True,
    )

    refreshed = state(company)
    assert refreshed.over_limit_since is not None
    assert refreshed.over_limit_resources == ["custom_domains"]


def test_snapshot_does_not_wipe_a_freshly_forced_state(seeded_plans, make_company):
    """Задачаи шабона набояд санаи пасткунии маҷбуриро ба ҳозира иваз кунад."""
    company, _owner, _m = make_company()
    attach_plan(company, "starter")
    make_custom_domains(company, 1)
    stamped = timezone.now() - timezone.timedelta(days=5)
    Subscription.objects.filter(company=company).update(
        over_limit_since=stamped, over_limit_resources=["custom_domains"]
    )

    services_usage.capture_usage_snapshot(company)

    assert state(company).over_limit_since == stamped
