"""Phase 11.32 + 11.23 — аналитика ва ҳисобкунаки дархостҳои API.

Се сарҳади ҷудо дар як файл, зеро ҳамаашон як манбаъ доранд
(``UsageSnapshot``/``CompanyUsage``) ва фарқи онҳо маҳз дар ДАРВОЗА аст:

* ``/api/v1/usage/history/``   — маълумоти ЯК ширкат (``usage.view``);
* ``/api/v1/billing/summary/`` — ҳисоби ЯК ширкат (``billing.view``);
* ``/api/v1/platform/analytics/`` — cross-tenant (``platform.usage_view``).
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal

import pytest
from django.utils import timezone

from apps.platform_admin import services_analytics as platform_analytics
from apps.platform_admin.constants import PlatformRole
from apps.subscriptions import services_analytics as saas_analytics
from apps.subscriptions import services_api_access
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.limit_registry import LIMIT_CODES, Limit
from apps.subscriptions.middleware_usage import current_month_start, increment_api_usage
from apps.subscriptions.models import BillingPeriod, Plan, Subscription, SubscriptionEvent
from apps.subscriptions.models_billing import (
    BillingInvoice,
    BillingPayment,
    InvoiceStatus,
    PaymentStatus,
)
from apps.subscriptions.models_usage import CompanyUsage, UsageSnapshot
from tests.test_platform_admin import error_code, make_platform_user, platform_client
from tests.test_saas_subscription import grant

HISTORY_URL = "/api/v1/usage/history/"
USAGE_URL = "/api/v1/usage/"
BILLING_SUMMARY_URL = "/api/v1/billing/summary/"
PLATFORM_ANALYTICS_URL = "/api/v1/platform/analytics/"
PLANS_PUBLIC_URL = "/api/v1/plans/"

S = Subscription.Status
API_METRIC = Limit.API_REQUESTS_MONTH


def snapshot(company, *, day, **metrics) -> UsageSnapshot:
    return UsageSnapshot.objects.create(company=company, snapshot_date=day, metrics=metrics)


# =============================================================================
# 1. Таърихи истифода (``/usage/history/``)
# =============================================================================
@pytest.mark.django_db
def test_usage_history_reads_from_snapshots(make_company, auth_client):
    company, owner, membership = make_company()
    grant(membership, "usage.view")
    today = timezone.localdate()
    snapshot(company, day=today - dt.timedelta(days=2), projects=3)
    snapshot(company, day=today - dt.timedelta(days=1), projects=5)
    snapshot(company, day=today, projects=8)

    response = auth_client(owner, company).get(HISTORY_URL, {"metric": "projects"})
    assert response.status_code == 200, response.json()
    body = response.json()
    assert body["metric"] == "projects"
    assert body["window"] == "30d"
    # Манбаъ ОШКОР аст: рақам таърихист ва бо `/usage/`-и лаҳзавӣ фарқ мекунад.
    assert body["source"] == "usage_snapshot"
    assert [point["value"] for point in body["points"]] == [3, 5, 8]
    assert body["points"][-1]["date"] == today.isoformat()


@pytest.mark.django_db
def test_usage_history_window_and_unknown_keys(make_company, auth_client):
    company, owner, membership = make_company()
    grant(membership, "usage.view")
    today = timezone.localdate()
    snapshot(company, day=today - dt.timedelta(days=200), projects=1)
    snapshot(company, day=today, projects=9)
    client = auth_client(owner, company)

    # 30d нуқтаи 200-рӯза намебинад, 12m мебинад.
    short = client.get(HISTORY_URL, {"metric": "projects", "window": "30d"}).json()
    assert [point["value"] for point in short["points"]] == [9]
    long_window = client.get(HISTORY_URL, {"metric": "projects", "window": "12m"}).json()
    assert [point["value"] for point in long_window["points"]] == [1, 9]

    unknown_metric = client.get(HISTORY_URL, {"metric": "seats"})
    assert unknown_metric.status_code == 422
    assert error_code(unknown_metric) == "usage_metric_unknown"

    unknown_window = client.get(HISTORY_URL, {"metric": "projects", "window": "5y"})
    assert unknown_window.status_code == 422
    assert error_code(unknown_window) == "usage_window_invalid"
    assert unknown_window.json()["error"]["details"]["known_windows"] == ["12m", "30d", "90d"]


@pytest.mark.isolation
@pytest.mark.django_db
def test_usage_history_is_tenant_isolated(make_company, auth_client):
    """Ширкати B таърихи ширкати A-ро ҲЕҶ ГОҲ намебинад."""
    company_a, _owner_a, _m_a = make_company(name="Alpha LLC", slug="alpha-llc")
    company_b, owner_b, membership_b = make_company(name="Beta LLC", slug="beta-llc")
    grant(membership_b, "usage.view")
    today = timezone.localdate()
    snapshot(company_a, day=today, projects=42)
    snapshot(company_b, day=today, projects=7)

    body = auth_client(owner_b, company_b).get(HISTORY_URL, {"metric": "projects"}).json()
    assert [point["value"] for point in body["points"]] == [7]

    # Ҳамон савол дар қабати сервис — ҳеҷ ID аз дархост гирифта намешавад.
    direct = saas_analytics.usage_history(company_b, metric="projects")
    assert [point["value"] for point in direct["points"]] == [7]


@pytest.mark.security
@pytest.mark.django_db
def test_usage_history_requires_permission(make_company, make_user, auth_client):
    """Аъзои бе нақш ``usage.view`` надорад → 403.

    Соҳиб санҷида НАМЕШАВАД: ӯ ҳамаи иҷозатҳоро дорад ва ҳеҷ дарвозаро исбот
    намекунад. Аъзои НАВи бе нақш маҳз ҳолати «пешфарз рад кун»-ро месанҷад.
    """
    from apps.memberships.models import Membership, MemberType

    company, _owner, _membership = make_company()
    member = make_user()
    Membership.objects.create(
        company=company,
        user=member,
        status=Membership.Status.ACTIVE,
        member_type=MemberType.STAFF,
    )
    response = auth_client(member, company).get(HISTORY_URL)
    assert response.status_code == 403
    assert error_code(response) == "permission_denied"
    assert response.json()["error"]["details"]["required_permission"] == "usage.view"


# =============================================================================
# 2. Ҷамъбасти ҳисоби ШИРКАТ (``/billing/summary/``)
# =============================================================================
@pytest.mark.django_db
def test_company_billing_summary(make_company, auth_client):
    """Се ҷамъи ҶУДО — таърифи ҳар кадом дар ``services_analytics``.

    * ``invoiced``    = 300 + 100 (``draft``/``void`` намедароянд);
    * ``paid``        = 150 (танҳо пардохти ``succeeded``);
    * ``outstanding`` = 300 − 50 (танҳо ҳисобномаҳои ``open``/``past_due``).
    """
    company, owner, membership = make_company()
    grant(membership, "billing.view")
    now = timezone.now()

    BillingInvoice.objects.create(
        company=company,
        number="BINV-A",
        period_start=now - dt.timedelta(days=30),
        period_end=now,
        subtotal=Decimal("300.00"),
        total=Decimal("300.00"),
        amount_paid=Decimal("50.00"),
        status=InvoiceStatus.PAST_DUE,
        issued_at=now,
    )
    BillingInvoice.objects.create(
        company=company,
        number="BINV-B",
        period_start=now - dt.timedelta(days=60),
        period_end=now - dt.timedelta(days=30),
        subtotal=Decimal("100.00"),
        total=Decimal("100.00"),
        amount_paid=Decimal("100.00"),
        status=InvoiceStatus.PAID,
        issued_at=now - dt.timedelta(days=30),
    )
    BillingInvoice.objects.create(
        company=company,
        number="BINV-C",
        period_start=now,
        period_end=now,
        subtotal=Decimal("999.00"),
        total=Decimal("999.00"),
        status=InvoiceStatus.DRAFT,
    )
    BillingPayment.objects.create(
        company=company,
        provider=BillingPayment.Provider.MANUAL,
        external_id="pay-1",
        amount=Decimal("150.00"),
        status=PaymentStatus.SUCCEEDED,
        received_at=now,
    )
    BillingPayment.objects.create(
        company=company,
        provider=BillingPayment.Provider.MANUAL,
        external_id="pay-2",
        amount=Decimal("900.00"),
        status=PaymentStatus.FAILED,
    )

    response = auth_client(owner, company).get(BILLING_SUMMARY_URL)
    assert response.status_code == 200, response.json()
    body = response.json()
    assert body["totals"]["invoiced"] == "400.00"
    assert body["totals"]["paid"] == "150.00"
    assert body["totals"]["outstanding"] == "250.00"
    assert body["overdue_invoices"] == {"count": 1, "amount": "250.00"}
    assert body["subscription"]["status"] == S.TRIAL
    assert {row["number"] for row in body["invoices"]} == {"BINV-A", "BINV-B", "BINV-C"}
    assert body["last_payment_at"] is not None


@pytest.mark.isolation
@pytest.mark.django_db
def test_billing_summary_is_tenant_isolated(make_company, auth_client):
    company_a, _owner_a, _m_a = make_company(name="Alpha LLC", slug="alpha-llc")
    company_b, owner_b, membership_b = make_company(name="Beta LLC", slug="beta-llc")
    grant(membership_b, "billing.view")
    now = timezone.now()
    BillingInvoice.objects.create(
        company=company_a,
        number="BINV-SECRET",
        period_start=now,
        period_end=now,
        subtotal=Decimal("500.00"),
        total=Decimal("500.00"),
        status=InvoiceStatus.OPEN,
        issued_at=now,
    )

    body = auth_client(owner_b, company_b).get(BILLING_SUMMARY_URL).json()
    assert body["invoices"] == []
    assert body["totals"]["invoiced"] == "0.00"


# =============================================================================
# 3. Аналитикаи ПЛАТФОРМА (``/platform/analytics/``)
# =============================================================================
@pytest.mark.django_db
def test_platform_analytics_conversion_and_churn(make_user, make_company):
    """Conversion бо рақами ДАҚИҚ: 4 trial, 1 гузашт → 25.0%.

    Когорта = обунаҳои дар тиреза сохташуда, ки бо trial оғоз шудаанд;
    сурат = аз ҲАМОН когорта онҳое, ки ҳодисаи ``activated``/``plan_changed``
    доранд.
    """
    companies = [make_company(name=f"C{index} LLC", slug=f"c{index}-llc")[0] for index in range(4)]
    converted = Subscription.all_objects.get(company=companies[0])
    SubscriptionEvent.objects.create(
        company=companies[0],
        subscription=converted,
        event_type=SubscriptionEvent.EventType.ACTIVATED,
    )
    churned = Subscription.all_objects.get(company=companies[1])
    SubscriptionEvent.objects.create(
        company=companies[1],
        subscription=churned,
        event_type=SubscriptionEvent.EventType.CANCELLED,
    )

    conversion = platform_analytics.trial_conversion()
    assert conversion["cohort"] == 4
    assert conversion["converted"] == 1
    assert conversion["rate"] == 25.0

    churn = platform_analytics.churn_by_month()
    current = f"{timezone.now().year:04d}-{timezone.now().month:02d}"
    assert next(row["count"] for row in churn if row["month"] == current) == 1

    user, _membership = make_platform_user(make_user)
    response = platform_client(user).get(PLATFORM_ANALYTICS_URL)
    assert response.status_code == 200, response.json()
    body = response.json()
    assert body["trial_conversion"]["rate"] == 25.0
    assert body["window_months"] == 12
    assert len(body["companies_by_month"]) == 12  # моҳи холӣ ҳам сатр дорад
    assert next(row["count"] for row in body["companies_by_month"] if row["month"] == current) == 4
    assert isinstance(body["mrr"], str)


@pytest.mark.django_db
def test_empty_cohort_returns_null_rate(db):
    """Когортаи ХОЛӢ ``None`` медиҳад, на ``0`` — ду ҳолати гуногун."""
    assert platform_analytics.trial_conversion()["rate"] is None


@pytest.mark.django_db
def test_platform_analytics_usage_distribution(make_user, make_company):
    user, _membership = make_platform_user(make_user)
    company_a, _o1, _m1 = make_company(name="Alpha LLC", slug="alpha-llc")
    company_b, _o2, _m2 = make_company(name="Beta LLC", slug="beta-llc")
    CompanyUsage.objects.update_or_create(
        company=company_a, metric="projects", defaults={"value": 10}
    )
    CompanyUsage.objects.update_or_create(
        company=company_b, metric="projects", defaults={"value": 20}
    )

    body = platform_client(user).get(PLATFORM_ANALYTICS_URL).json()
    rows = {row["metric"]: row for row in body["usage_distribution"]}
    # Ҳар метрикаи реестр ҳамеша дар ҷавоб аст — ҷавоби «камбудӣ»-дор нест.
    assert set(rows) == set(LIMIT_CODES)
    assert rows["projects"]["companies"] == 2
    assert rows["projects"]["total"] == 30
    assert rows["projects"]["average"] == 15.0


@pytest.mark.django_db
def test_platform_analytics_mrr_matches_dashboard(make_user, make_company):
    """Ду саҳифаи як панел ҳеҷ гоҳ ду рақами гуногун нишон намедиҳанд."""
    from apps.platform_admin import services_dashboard

    plan = Plan.objects.create(
        code="annual",
        name="Annual",
        billing_period=BillingPeriod.ANNUAL,
        annual_price=Decimal("6000.00"),
    )
    company, _o, _m = make_company(name="Annual LLC", slug="annual-llc")
    Subscription.all_objects.filter(company=company).update(
        plan=plan, plan_code=plan.code, status=S.ACTIVE
    )
    snapshot_data = platform_analytics.platform_analytics()
    assert snapshot_data["mrr"] == Decimal("500.00")
    assert snapshot_data["mrr"] == services_dashboard.monthly_recurring_revenue()
    assert snapshot_data["arr"] == Decimal("6000.00")


@pytest.mark.security
@pytest.mark.django_db
def test_platform_analytics_gate(make_company, make_user):
    _company, owner, _membership = make_company()
    assert platform_client(owner).get(PLATFORM_ANALYTICS_URL).status_code == 404

    # ``platform.usage_view`` ба ҳар се нақш дода шудааст — ҳисоботи маҳсулот
    # доираи ҳамаи тимҳост, вале рақами нозуки молиявӣ дар ин ҷавоб нест.
    support, _m = make_platform_user(make_user, role=PlatformRole.SUPPORT)
    assert platform_client(support).get(PLATFORM_ANALYTICS_URL).status_code == 200


@pytest.mark.django_db
def test_platform_analytics_months_parameter(make_user):
    user, _membership = make_platform_user(make_user)
    client = platform_client(user)
    assert len(client.get(PLATFORM_ANALYTICS_URL, {"months": 3}).json()["companies_by_month"]) == 3
    bad = client.get(PLATFORM_ANALYTICS_URL, {"months": 999})
    assert bad.status_code == 400
    assert error_code(bad) == "validation_error"


# =============================================================================
# 4. Ҳисобкунаки дархостҳои API (11.23, §25)
# =============================================================================
def _api_counter(company) -> int:
    row = CompanyUsage.all_objects.alive().filter(company=company, metric=API_METRIC).first()
    return int(row.value) if row else 0


@pytest.mark.django_db
def test_dashboard_traffic_is_not_counted_against_the_api_quota(
    make_company, auth_client, api
):
    """Мизи корӣ ҳудуди ФУРӮХТАШУДАи интегратсияро НАМЕХӮРАД (тасҳеҳи Phase 12).

    Дар Phase 11 ин ҳисобкунак ба ``/api/v1/`` васл буд, зеро сарҳади дигаре
    вуҷуд надошт. Ду зарар дошт: плане, ки «дархости API» мефурӯшад, воқеан
    кушодани саҳифаро мешумурд (ширкати серкор танҳо аз кори кормандонаш ба
    ҳад мерасид), ва ҳар дархости ҳар корманд як навиштани базаро ба роҳи
    ГАРМ меовард — ҳамаашон ба ЯК сатр, яъне нуқтаи рақобати қулф.

    Аз Phase 12 сарҳади воқеӣ ``/api/ext/v1/`` бо калиди API вуҷуд дорад ва
    ҳисоб маҳз ба он маҳдуд шуд. Ҳисоби сарҳади берунӣ дар
    ``tests/test_integrations_api_keys.py`` санҷида мешавад.
    """
    company_a, owner_a, membership_a = make_company(name="Alpha LLC", slug="alpha-llc")
    company_b, _owner_b, _m_b = make_company(name="Beta LLC", slug="beta-llc")
    grant(membership_a, "usage.view")
    client = auth_client(owner_a, company_a)

    assert client.get(USAGE_URL).status_code == 200
    assert client.get(USAGE_URL).status_code == 200

    assert _api_counter(company_a) == 0
    assert _api_counter(company_b) == 0
    # Ҳеҷ сатри counter умуман сохта нашуд — на танҳо қимат сифр аст.
    assert CompanyUsage.all_objects.filter(metric=API_METRIC).count() == 0


@pytest.mark.django_db
def test_anonymous_requests_are_not_counted(api, make_company):
    """Дархости БЕ auth ҳеҷ tenant надорад ва ҳисоб НАМЕШАВАД."""
    company, _owner, _membership = make_company()
    assert api.get(PLANS_PUBLIC_URL).status_code == 200
    assert CompanyUsage.all_objects.filter(metric=API_METRIC).count() == 0
    assert _api_counter(company) == 0


@pytest.mark.django_db
def test_counter_resets_on_month_boundary(make_company):
    """Марзи моҳ ба ХУДИ ``UPDATE`` дохил аст — ҳеҷ задачаи иловагӣ лозим нест."""
    company, _owner, _membership = make_company()
    stale = current_month_start() - dt.timedelta(days=1)
    CompanyUsage.objects.create(company=company, metric=API_METRIC, value=5000, computed_at=stale)

    increment_api_usage(company.pk)
    row = CompanyUsage.objects.get(company=company, metric=API_METRIC)
    # Қимати моҳи ГУЗАШТА нигоҳ дошта намешавад — counter аз нав сар мешавад.
    assert row.value == 1
    assert row.computed_at >= current_month_start()

    increment_api_usage(company.pk)
    row.refresh_from_db()
    assert row.value == 2


@pytest.mark.django_db
def test_api_usage_feeds_the_limit_registry(make_company):
    """``api_requests_month`` метрикаи ``counter_backed`` аст — resolver аз counter мехонад."""
    from apps.subscriptions import services_entitlements as entitlements

    company, _owner, _membership = make_company()
    increment_api_usage(company.pk, amount=7)
    assert entitlements.get_usage(company, API_METRIC) == 7


# =============================================================================
# 5. Дарвозаи `api_access` (§25 — калидҳои API берун аз доира)
# =============================================================================
@pytest.mark.django_db
def test_api_access_gate_follows_the_plan(make_company):
    """Дарвоза ТАЙЁР аст; модели ``ApiKey`` дар ин фаза сохта НАШУД (§25)."""
    from apps.common import exceptions as err

    company, _owner, _membership = make_company()
    plan = Plan.objects.create(code="basic", name="Basic", entitlements={Feature.API_ACCESS: False})
    Subscription.all_objects.filter(company=company).update(
        plan=plan, plan_code=plan.code, status=S.ACTIVE
    )
    company.refresh_from_db()

    assert services_api_access.has_api_access(company) is False
    with pytest.raises(err.FeatureNotAvailable) as excinfo:
        services_api_access.guard_api_key_creation(company)
    assert excinfo.value.details["upgrade_required"] is True

    plan.entitlements = {Feature.API_ACCESS: True}
    plan.save(update_fields=["entitlements"])
    assert services_api_access.has_api_access(company) is True
    services_api_access.require_api_access(company)  # хато НАМЕпартояд

    state = services_api_access.api_access_state(company)
    assert state["enabled"] is True
    assert state["feature"] == Feature.API_ACCESS
