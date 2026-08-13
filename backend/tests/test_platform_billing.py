"""Phase 11.19 — биллинги ПЛАТФОРМА аз назари оператор.

Ин файл маҳз он рақамҳоеро месанҷад, ки ба ҳисоби МО мерасанд: MRR/ARR,
қарзи мӯҳлатгузашта, пули ин моҳ ва churn. Ҳар тест рақами ДАҚИҚ мегирад —
«тахминан дуруст» дар ҳисоботи молиявӣ маъно надорад.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal

import pytest
from django.utils import timezone
from rest_framework.test import APIRequestFactory

from apps.platform_admin import errors_platform as perr
from apps.platform_admin import services_platform_billing as pbilling
from apps.platform_admin.constants import (
    PLATFORM_PERMISSIONS,
    PlatformPermission,
    PlatformRole,
)
from apps.platform_admin.permissions_platform import HasPlatformPermission
from apps.subscriptions.models import BillingPeriod, Plan, Subscription, SubscriptionEvent
from apps.subscriptions.models_billing import (
    BillingInvoice,
    BillingPayment,
    InvoiceStatus,
    PaymentStatus,
)
from tests.test_platform_admin import error_code, make_platform_user, platform_client

SUBSCRIPTIONS_URL = "/api/v1/platform/subscriptions/"
INVOICES_URL = "/api/v1/platform/invoices/"
PAYMENTS_URL = "/api/v1/platform/payments/"
SUMMARY_URL = "/api/v1/platform/billing/summary/"

S = Subscription.Status


# =============================================================================
# Ёридиҳандаҳо
# =============================================================================
def make_plan(code: str, *, period: str, monthly="0.00", annual="0.00") -> Plan:
    return Plan.objects.create(
        code=code,
        name=code.title(),
        billing_period=period,
        monthly_price=Decimal(monthly),
        annual_price=Decimal(annual),
    )


def attach(company, plan: Plan, status: str) -> Subscription:
    Subscription.all_objects.filter(company=company).update(
        plan=plan, plan_code=plan.code, status=status
    )
    return Subscription.all_objects.get(company=company)


def make_invoice(company, *, number: str, total: str, status: str, due_date=None, paid="0.00"):
    now = timezone.now()
    return BillingInvoice.objects.create(
        company=company,
        number=number,
        plan_code="pro",
        period_start=now - dt.timedelta(days=30),
        period_end=now,
        subtotal=Decimal(total),
        total=Decimal(total),
        amount_paid=Decimal(paid),
        status=status,
        issued_at=now,
        due_date=due_date,
    )


def make_payment(company, *, external_id: str, amount: str, status: str, received_at=None):
    return BillingPayment.objects.create(
        company=company,
        provider=BillingPayment.Provider.MANUAL,
        external_id=external_id,
        amount=Decimal(amount),
        status=status,
        received_at=received_at or timezone.now(),
    )


# =============================================================================
# 1. Ҷамъбаст: MRR бо рақами ДАҚИҚ (§21)
# =============================================================================
@pytest.mark.django_db
def test_mrr_divides_annual_by_twelve_and_ignores_trial_and_past_due(make_user, make_company):
    """Тести ОШКОРи формула — ҳар рақам дастӣ ҳисобшаванда аст.

    * солона 12 000 → ҳиссаи MRR маҳз 1 000.00 (на 12 000);
    * моҳона   250 → 250.00;
    * trial ва past_due ба MRR НАМЕДАРОЯНД;
    * ARR = MRR × 12.

    Ҷамъ: 1 250.00; ARR: 15 000.00.
    """
    annual = make_plan("annual-pro", period=BillingPeriod.ANNUAL, annual="12000.00")
    monthly = make_plan("monthly-basic", period=BillingPeriod.MONTHLY, monthly="250.00")

    company_a, _o, _m = make_company(name="Annual LLC", slug="annual-llc")
    company_b, _o2, _m2 = make_company(name="Monthly LLC", slug="monthly-llc")
    company_c, _o3, _m3 = make_company(name="Trial LLC", slug="trial-llc")
    company_d, _o4, _m4 = make_company(name="Debt LLC", slug="debt-llc")

    attach(company_a, annual, S.ACTIVE)
    attach(company_b, monthly, S.ACTIVE)
    attach(company_c, monthly, S.TRIAL)
    attach(company_d, monthly, S.PAST_DUE)

    summary = pbilling.billing_summary()
    assert summary["mrr"] == Decimal("1250.00")
    assert summary["arr"] == Decimal("15000.00")
    assert summary["arr"] == summary["mrr"] * 12
    assert summary["active_subscriptions"] == 2

    # Тақсими планҳо бо ҷамъи умумӣ рост меояд — ҳамоҳангии ҳатмӣ.
    distribution = {row["plan_code"]: row for row in summary["plan_distribution"]}
    assert distribution["annual-pro"]["mrr"] == Decimal("1000.00")
    assert distribution["monthly-basic"]["mrr"] == Decimal("250.00")
    assert sum(row["mrr"] for row in summary["plan_distribution"]) == summary["mrr"]

    user, _membership = make_platform_user(make_user)
    response = platform_client(user).get(SUMMARY_URL)
    assert response.status_code == 200, response.json()
    body = response.json()
    # Пул ҲАМЕША сатри Decimal аст — ҳеҷ float дар JSON.
    assert body["mrr"] == "1250.00"
    assert body["arr"] == "15000.00"
    assert isinstance(body["mrr"], str)


@pytest.mark.django_db
def test_grace_period_counts_towards_mrr(make_company):
    """``grace_period`` шартномаи ЗИНДА аст — ҳамон таърифи ``MRR_STATUSES``."""
    plan = make_plan("std", period=BillingPeriod.MONTHLY, monthly="100.00")
    company, _o, _m = make_company(name="Grace LLC", slug="grace-llc")
    attach(company, plan, S.GRACE_PERIOD)
    assert pbilling.billing_summary()["mrr"] == Decimal("100.00")


@pytest.mark.django_db
def test_overdue_and_paid_and_churn_buckets(make_company):
    """``overdue_invoices``, ``paid_this_month``, ``trials_ending`` ва ``churn``."""
    now = timezone.now()
    company, _o, _m = make_company(name="Books LLC", slug="books-llc")

    # Мӯҳлатгузашта: як бо ҳолати ошкор, як бо ``open`` + санаи гузашта.
    make_invoice(company, number="BINV-1", total="300.00", status=InvoiceStatus.PAST_DUE)
    make_invoice(
        company,
        number="BINV-2",
        total="200.00",
        status=InvoiceStatus.OPEN,
        due_date=now.date() - dt.timedelta(days=1),
        paid="50.00",
    )
    # Кушода, вале ҲАНӮЗ дар мӯҳлат — ба қарз намедарояд.
    make_invoice(
        company,
        number="BINV-3",
        total="999.00",
        status=InvoiceStatus.OPEN,
        due_date=now.date() + dt.timedelta(days=10),
    )
    # ``draft`` умуман ҳуҷҷат нест.
    make_invoice(company, number="BINV-4", total="777.00", status=InvoiceStatus.DRAFT)

    make_payment(company, external_id="p-1", amount="120.00", status=PaymentStatus.SUCCEEDED)
    make_payment(company, external_id="p-2", amount="80.00", status=PaymentStatus.SUCCEEDED)
    make_payment(company, external_id="p-3", amount="500.00", status=PaymentStatus.FAILED)

    subscription = Subscription.all_objects.get(company=company)
    SubscriptionEvent.objects.create(
        company=company,
        subscription=subscription,
        event_type=SubscriptionEvent.EventType.CANCELLED,
    )
    SubscriptionEvent.objects.create(
        company=company,
        subscription=subscription,
        event_type=SubscriptionEvent.EventType.EXPIRED,
    )

    summary = pbilling.billing_summary()
    # 300 + (200 − 50) = 450.00 — ҷамъи БОҚИМОНДА, на ҷамъи ``total``.
    assert summary["overdue_invoices"] == {"count": 2, "amount": Decimal("450.00")}
    # Танҳо пардохти МУВАФФАҚ: 120 + 80.
    assert summary["paid_this_month"] == {"count": 2, "amount": Decimal("200.00")}
    # Ду ҳодиса, вале ЯК обуна — churn обунаҳои ЯГОНАро мешуморад.
    assert summary["churn_count"] == 1


@pytest.mark.django_db
def test_trials_ending_window(make_company):
    """``trials_ending`` = trial-и дар 7 рӯзи ОЯНДА, на trial-и аллакай гузашта."""
    now = timezone.now()
    soon, _o1, _m1 = make_company(name="Soon LLC", slug="soon-llc")
    later, _o2, _m2 = make_company(name="Later LLC", slug="later-llc")
    past, _o3, _m3 = make_company(name="Past LLC", slug="past-llc")

    Subscription.all_objects.filter(company=soon).update(
        status=S.TRIAL, trial_ends_at=now + dt.timedelta(days=3)
    )
    Subscription.all_objects.filter(company=later).update(
        status=S.TRIAL, trial_ends_at=now + dt.timedelta(days=30)
    )
    Subscription.all_objects.filter(company=past).update(
        status=S.TRIAL, trial_ends_at=now - dt.timedelta(days=1)
    )

    summary = pbilling.billing_summary()
    assert summary["trials_ending"] == 1
    assert summary["trials_ending_window_days"] == 7


# =============================================================================
# 2. Рӯйхатҳо ва филтрҳо
# =============================================================================
@pytest.mark.django_db
def test_subscription_list_and_filters(make_user, make_company):
    user, _membership = make_platform_user(make_user)
    plan = make_plan("pro", period=BillingPeriod.MONTHLY, monthly="400.00")
    live, _o1, _m1 = make_company(name="Live LLC", slug="live-llc")
    trial, _o2, _m2 = make_company(name="Trial LLC", slug="trial-llc")
    debt, _o3, _m3 = make_company(name="Debt LLC", slug="debt-llc")
    attach(live, plan, S.ACTIVE)
    attach(trial, plan, S.TRIAL)
    attach(debt, plan, S.PAST_DUE)
    client = platform_client(user)

    rows = client.get(SUBSCRIPTIONS_URL).json()["results"]
    assert {row["company_slug"] for row in rows} >= {"live-llc", "trial-llc", "debt-llc"}
    live_row = next(row for row in rows if row["company_slug"] == "live-llc")
    assert live_row["mrr"] == "400.00"
    assert live_row["plan_name"] == "Pro"
    # Обунаи trial ба MRR ҳисса намедиҳад — сутун бо ҷамъбаст рост меояд.
    trial_row = next(row for row in rows if row["company_slug"] == "trial-llc")
    assert trial_row["mrr"] == "0.00"

    only_trial = client.get(SUBSCRIPTIONS_URL, {"trial": "true"}).json()["results"]
    assert [row["company_slug"] for row in only_trial] == ["trial-llc"]

    only_debt = client.get(SUBSCRIPTIONS_URL, {"past_due": "true"}).json()["results"]
    assert [row["company_slug"] for row in only_debt] == ["debt-llc"]

    by_status = client.get(SUBSCRIPTIONS_URL, {"status": S.ACTIVE}).json()["results"]
    assert [row["company_slug"] for row in by_status] == ["live-llc"]

    by_plan = client.get(SUBSCRIPTIONS_URL, {"plan_code": "pro"}).json()["results"]
    assert len(by_plan) == 3

    by_company = client.get(SUBSCRIPTIONS_URL, {"company": str(live.pk)}).json()["results"]
    assert [row["company_slug"] for row in by_company] == ["live-llc"]


@pytest.mark.django_db
def test_invoice_list_and_filters(make_user, make_company):
    user, _membership = make_platform_user(make_user)
    company, _o, _m = make_company(name="Books LLC", slug="books-llc")
    other, _o2, _m2 = make_company(name="Other LLC", slug="other-llc")
    now = timezone.now()

    make_invoice(company, number="BINV-1", total="300.00", status=InvoiceStatus.PAST_DUE)
    make_invoice(company, number="BINV-2", total="100.00", status=InvoiceStatus.PAID)
    make_invoice(
        other,
        number="BINV-3",
        total="500.00",
        status=InvoiceStatus.OPEN,
        due_date=now.date() + dt.timedelta(days=5),
    )
    client = platform_client(user)

    numbers = {row["number"] for row in client.get(INVOICES_URL).json()["results"]}
    assert numbers == {"BINV-1", "BINV-2", "BINV-3"}

    paid = client.get(INVOICES_URL, {"status": InvoiceStatus.PAID}).json()["results"]
    assert [row["number"] for row in paid] == ["BINV-2"]

    overdue = client.get(INVOICES_URL, {"overdue": "true"}).json()["results"]
    assert [row["number"] for row in overdue] == ["BINV-1"]

    by_company = client.get(INVOICES_URL, {"company": str(other.pk)}).json()["results"]
    assert [row["number"] for row in by_company] == ["BINV-3"]

    by_currency = client.get(INVOICES_URL, {"currency": "tjs"}).json()["results"]
    assert len(by_currency) == 3

    # Санаи ошкоро ОЯНДА: филтр бо санаи МАҲАЛЛӢ кор мекунад, ва
    # `now + 1 рӯз`-и UTC дар Душанбе (+05) метавонад ҳамон рӯзи маҳаллӣ
    # бошад — он гоҳ ҳисобномаи ҳозира дуруст ба натиҷа медаромад ва
    # тест «холӣ»-ро беасос талаб мекард.
    future = timezone.localdate(now) + dt.timedelta(days=2)
    empty = client.get(INVOICES_URL, {"issued_from": future.isoformat()}).json()["results"]
    assert empty == []

    row = next(r for r in client.get(INVOICES_URL).json()["results"] if r["number"] == "BINV-1")
    assert row["amount_due"] == "300.00"
    assert row["company_name"] == "Books LLC"


@pytest.mark.django_db
def test_payment_list_and_filters(make_user, make_company):
    user, _membership = make_platform_user(make_user)
    company, _o, _m = make_company(name="Books LLC", slug="books-llc")
    make_payment(company, external_id="p-1", amount="120.00", status=PaymentStatus.SUCCEEDED)
    make_payment(company, external_id="p-2", amount="60.00", status=PaymentStatus.FAILED)
    client = platform_client(user)

    assert len(client.get(PAYMENTS_URL).json()["results"]) == 2

    ok = client.get(PAYMENTS_URL, {"status": PaymentStatus.SUCCEEDED}).json()["results"]
    assert [row["external_id"] for row in ok] == ["p-1"]

    by_provider = client.get(PAYMENTS_URL, {"provider": "manual"}).json()["results"]
    assert len(by_provider) == 2

    by_company = client.get(PAYMENTS_URL, {"company": str(company.pk)}).json()["results"]
    assert len(by_company) == 2
    assert by_company[0]["company_name"] == "Books LLC"


# =============================================================================
# 3. Дарвоза
# =============================================================================
@pytest.mark.security
@pytest.mark.django_db
@pytest.mark.parametrize("url", [SUBSCRIPTIONS_URL, INVOICES_URL, PAYMENTS_URL, SUMMARY_URL])
def test_non_platform_user_gets_404(make_company, url):
    """404, на 403: мавҷудияти сарҳади платформа ошкор намешавад."""
    _company, owner, _membership = make_company()
    response = platform_client(owner).get(url)
    assert response.status_code == 404
    assert error_code(response) == "not_found"


@pytest.mark.security
@pytest.mark.django_db
@pytest.mark.parametrize("url", [SUBSCRIPTIONS_URL, INVOICES_URL, PAYMENTS_URL, SUMMARY_URL])
def test_support_role_has_no_billing_access(make_user, url):
    user, _membership = make_platform_user(make_user, role=PlatformRole.SUPPORT)
    response = platform_client(user).get(url)
    assert response.status_code == 403
    assert error_code(response) == "platform_access_denied"
    assert (
        response.json()["error"]["details"]["required_permission"]
        == PlatformPermission.BILLING_MANAGE
    )


@pytest.mark.security
@pytest.mark.django_db
def test_billing_manage_without_platform_access_is_denied(make_user, monkeypatch):
    """``platform.access`` дарвозаи УМУМӢ аст ва ҳеҷ коди дигар ӯро иваз намекунад.

    Нақше, ки бо хатогӣ ``billing_manage``-ро гирад, вале ``access``-ро не,
    набояд ба панел роҳ ёбад — санҷиши ҷудогонаи
    ``HasPlatformPermission.has_permission``.
    """

    class _View:
        required_platform_permission = PlatformPermission.BILLING_MANAGE

    user, membership = make_platform_user(make_user, role=PlatformRole.BILLING)
    monkeypatch.setitem(
        PLATFORM_PERMISSIONS,
        PlatformRole.BILLING,
        (PlatformPermission.BILLING_MANAGE,),  # ``platform.access`` қасдан нест
    )
    request = APIRequestFactory().get(SUMMARY_URL)
    request.user = user

    with pytest.raises(perr.PlatformAccessDenied) as excinfo:
        HasPlatformPermission().has_permission(request, _View())
    assert excinfo.value.details["required_permission"] == PlatformPermission.ACCESS
    assert membership.role == PlatformRole.BILLING


@pytest.mark.security
@pytest.mark.django_db
def test_billing_endpoints_reject_writes(make_user):
    """``ReadOnlyPlatformPermission``: ҳар методи ғайри-SAFE фавран рад мешавад."""
    user, _membership = make_platform_user(make_user)
    response = platform_client(user).post(SUMMARY_URL, {}, format="json")
    assert response.status_code in (403, 405)
