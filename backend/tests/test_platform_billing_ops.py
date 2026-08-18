"""Phase 17.2 — мутатсияи биллинг АЗ ПАНЕЛИ ПЛАТФОРМА.

То ин мавҷ ҳамаи чор сарҳади биллинги платформа танҳо ХОНИШ буданд ва
оператор боҷи бонкии воқеиро сабт карда наметавонист. Ин файл маҳз он
занҷирро месанҷад: сарҳад → ``services_billing_ops`` → сервиси ЯГОНАИ
``apps/subscriptions/services_billing``.

Инварианти асосии тест: ҳисоб ҳеҷ гоҳ дар ``platform_admin`` такрор
НАМЕШАВАД. Аз ин рӯ ҳар тест натиҷаи МОЛИЯВӢ (``amount_paid``, ``status``)
-ро месанҷад, на он ки кадом функсия даъват шуд.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal

import pytest
from django.utils import timezone

from apps.platform_admin.constants import PlatformRole
from apps.subscriptions.models import BillingPeriod, Plan, Subscription
from apps.subscriptions.models_billing import (
    BillingInvoice,
    BillingPayment,
    InvoiceStatus,
    PaymentStatus,
)
from tests.test_platform_admin import error_code, make_platform_user, platform_client

pytestmark = [pytest.mark.django_db, pytest.mark.api]

INVOICES_URL = "/api/v1/platform/invoices/"
PAYMENTS_URL = "/api/v1/platform/payments/"
SUBSCRIPTIONS_URL = "/api/v1/platform/subscriptions/"


def make_plan(code: str, *, monthly="100.00") -> Plan:
    return Plan.objects.create(
        code=code,
        name=code.title(),
        billing_period=BillingPeriod.MONTHLY,
        monthly_price=Decimal(monthly),
        annual_price=Decimal("0.00"),
    )


def make_open_invoice(company, *, total="500.00") -> BillingInvoice:
    now = timezone.now()
    return BillingInvoice.objects.create(
        company=company,
        number="INV-TEST-0001",
        plan_code="pro",
        period_start=now - dt.timedelta(days=30),
        period_end=now,
        subtotal=Decimal(total),
        total=Decimal(total),
        amount_paid=Decimal("0.00"),
        status=InvoiceStatus.OPEN,
        issued_at=now,
        due_date=timezone.localdate(now) + dt.timedelta(days=10),
    )


# =============================================================================
# 1. Пардохти ДАСТӢ — сӯрохии амалии №1
# =============================================================================
def test_manual_payment_marks_the_invoice_paid(make_user, make_company):
    """Ҳамон занҷири воқеӣ: пул ба бонк омад → ҳисобнома ``paid`` шуд."""
    user, _membership = make_platform_user(make_user)
    company, _owner, _m = make_company()
    invoice = make_open_invoice(company, total="500.00")

    response = platform_client(user).post(
        PAYMENTS_URL,
        {
            "company_id": str(company.pk),
            "invoice_id": str(invoice.pk),
            "amount": "500.00",
            "currency": "TJS",
            "external_id": "BANK-2026-0007",
            "reference": "боҷи бонкӣ №7",
        },
        format="json",
    )

    assert response.status_code == 201, response.json()
    invoice.refresh_from_db()
    assert invoice.status == InvoiceStatus.PAID
    assert invoice.amount_paid == Decimal("500.00")

    payment = BillingPayment.objects.get(external_id="BANK-2026-0007")
    assert payment.provider == BillingPayment.Provider.MANUAL
    assert payment.amount == Decimal("500.00")


def test_partial_payment_leaves_the_invoice_open(make_user, make_company):
    """Пардохти нопурра набояд ҳисобномаро пӯшад — рақами дақиқ санҷида мешавад."""
    user, _membership = make_platform_user(make_user)
    company, _owner, _m = make_company()
    invoice = make_open_invoice(company, total="500.00")

    platform_client(user).post(
        PAYMENTS_URL,
        {
            "company_id": str(company.pk),
            "invoice_id": str(invoice.pk),
            "amount": "200.00",
            "external_id": "BANK-PART-1",
        },
        format="json",
    )

    invoice.refresh_from_db()
    assert invoice.amount_paid == Decimal("200.00")
    assert invoice.status == InvoiceStatus.OPEN


def test_the_same_bank_reference_cannot_be_recorded_twice(make_user, make_company):
    """Ҳимояи replay дар сатҳи БАЗА, на дар Python."""
    user, _membership = make_platform_user(make_user)
    company, _owner, _m = make_company()
    invoice = make_open_invoice(company, total="500.00")
    payload = {
        "company_id": str(company.pk),
        "invoice_id": str(invoice.pk),
        "amount": "100.00",
        "external_id": "BANK-DUP-1",
    }
    client = platform_client(user)

    assert client.post(PAYMENTS_URL, payload, format="json").status_code == 201
    second = client.post(PAYMENTS_URL, payload, format="json")

    assert second.status_code == 409
    assert error_code(second) == "billing_payment_already_processed"
    assert BillingPayment.objects.filter(external_id="BANK-DUP-1").count() == 1


def test_payment_currency_must_be_a_supported_one(make_user, make_company):
    """``ZZZ`` дар сарҳад мемонад — пештар вай бо ``201`` дар ҷадвал менишаст.

    400, на 422: ин хатои МАЙДОН аст ва оператор рӯйхати иҷозатдодашударо
    ҳамон ҷо мебинад.
    """
    user, _membership = make_platform_user(make_user)
    company, _owner, _m = make_company()

    response = platform_client(user).post(
        PAYMENTS_URL,
        {"company_id": str(company.pk), "amount": "10.00", "currency": "ZZZ"},
        format="json",
    )
    assert response.status_code == 400, response.json()
    assert BillingPayment.objects.count() == 0


def test_payment_amount_must_be_positive(make_user, make_company):
    user, _membership = make_platform_user(make_user)
    company, _owner, _m = make_company()

    response = platform_client(user).post(
        PAYMENTS_URL, {"company_id": str(company.pk), "amount": "0.00"}, format="json"
    )
    assert response.status_code == 400


# =============================================================================
# 2. Ҳисобнома: сохтан, баровардан, бекор кардан
# =============================================================================
def test_operator_can_create_a_draft_and_then_issue_it(make_user, make_company):
    user, _membership = make_platform_user(make_user)
    company, _owner, _m = make_company()
    now = timezone.now()
    client = platform_client(user)

    created = client.post(
        INVOICES_URL,
        {
            "company_id": str(company.pk),
            "period_start": now.isoformat(),
            "period_end": (now + dt.timedelta(days=30)).isoformat(),
            "issue": False,
            "lines": [{"description": "Хидмати иловагӣ", "quantity": "2", "unit_price": "150.00"}],
        },
        format="json",
    )

    assert created.status_code == 201, created.json()
    assert created.json()["status"] == InvoiceStatus.DRAFT
    # 2 × 150 = 300 — ҳисоб дар сервиси ЯГОНА, на дар панел.
    assert created.json()["total"] == "300.00"

    invoice_id = created.json()["id"]
    issued = client.post(f"{INVOICES_URL}{invoice_id}/issue/", {}, format="json")
    assert issued.status_code == 200
    assert issued.json()["status"] == InvoiceStatus.OPEN


def test_void_requires_a_reason(make_user, make_company):
    user, _membership = make_platform_user(make_user)
    company, _owner, _m = make_company()
    invoice = make_open_invoice(company)

    response = platform_client(user).post(
        f"{INVOICES_URL}{invoice.pk}/void/", {"reason": ""}, format="json"
    )
    assert response.status_code == 400


def test_void_marks_the_invoice_and_keeps_the_document(make_user, make_company):
    """Ҳуҷҷат ҲАЗФ намешавад — ``void`` ҳолати ошкор аст."""
    user, _membership = make_platform_user(make_user)
    company, _owner, _m = make_company()
    invoice = make_open_invoice(company)

    response = platform_client(user).post(
        f"{INVOICES_URL}{invoice.pk}/void/", {"reason": "хатои оператор"}, format="json"
    )

    assert response.status_code == 200
    invoice.refresh_from_db()
    assert invoice.status == InvoiceStatus.VOID
    assert invoice.void_reason == "хатои оператор"
    assert BillingInvoice.all_objects.filter(pk=invoice.pk).exists()


def test_a_paid_invoice_cannot_be_voided(make_user, make_company):
    user, _membership = make_platform_user(make_user)
    company, _owner, _m = make_company()
    invoice = make_open_invoice(company)
    invoice.status = InvoiceStatus.PAID
    invoice.save(update_fields=["status"])

    response = platform_client(user).post(
        f"{INVOICES_URL}{invoice.pk}/void/", {"reason": "дер шуд"}, format="json"
    )
    assert response.status_code == 409
    assert error_code(response) == "billing_invoice_already_paid"


# =============================================================================
# 3. Обуна: иваз кардан, бекор кардан, барқарор кардан
# =============================================================================
def test_change_plan_requires_the_current_version(make_user, make_company):
    """``expected_version``-и кӯҳна 409 медиҳад — ду оператор ҳамдигарро нақш намекунанд."""
    user, _membership = make_platform_user(make_user)
    company, _owner, _m = make_company()
    plan = make_plan("pro")
    subscription = Subscription.all_objects.get(company=company)

    response = platform_client(user).post(
        f"{SUBSCRIPTIONS_URL}{subscription.pk}/change-plan/",
        {"plan_code": plan.code, "expected_version": subscription.row_version + 99},
        format="json",
    )

    assert response.status_code == 409
    assert error_code(response) == "saas_stale_version"


def test_change_plan_applies_with_the_right_version(make_user, make_company):
    user, _membership = make_platform_user(make_user)
    company, _owner, _m = make_company()
    plan = make_plan("pro")
    subscription = Subscription.all_objects.get(company=company)

    response = platform_client(user).post(
        f"{SUBSCRIPTIONS_URL}{subscription.pk}/change-plan/",
        {"plan_code": plan.code, "expected_version": subscription.row_version},
        format="json",
    )

    assert response.status_code == 200, response.json()
    subscription.refresh_from_db()
    assert subscription.plan_code == "pro"
    # Ҷавоб ``row_version``-и НАВро медиҳад, то амали дуюм дархости иловагӣ
    # талаб накунад.
    assert response.json()["row_version"] == subscription.row_version


def test_cancel_defaults_to_end_of_period(make_user, make_company):
    """Пешфарзи «мулоим»: хидмат то охири давра кор мекунад."""
    user, _membership = make_platform_user(make_user)
    company, _owner, _m = make_company()
    subscription = Subscription.all_objects.get(company=company)

    response = platform_client(user).post(
        f"{SUBSCRIPTIONS_URL}{subscription.pk}/cancel/", {"reason": "шартнома тамом"}, format="json"
    )

    assert response.status_code == 200
    subscription.refresh_from_db()
    assert subscription.cancel_at_period_end is True
    assert subscription.status != Subscription.Status.CANCELLED


def test_immediate_cancel_is_an_explicit_choice(make_user, make_company):
    user, _membership = make_platform_user(make_user)
    company, _owner, _m = make_company()
    subscription = Subscription.all_objects.get(company=company)

    platform_client(user).post(
        f"{SUBSCRIPTIONS_URL}{subscription.pk}/cancel/",
        {"at_period_end": False, "reason": "қатъи фаврӣ"},
        format="json",
    )

    subscription.refresh_from_db()
    assert subscription.status == Subscription.Status.CANCELLED


def test_reactivate_clears_the_pending_cancellation(make_user, make_company):
    user, _membership = make_platform_user(make_user)
    company, _owner, _m = make_company()
    subscription = Subscription.all_objects.get(company=company)
    client = platform_client(user)
    client.post(f"{SUBSCRIPTIONS_URL}{subscription.pk}/cancel/", {}, format="json")

    response = client.post(
        f"{SUBSCRIPTIONS_URL}{subscription.pk}/reactivate/",
        {"reason": "муштарӣ монд"},
        format="json",
    )

    assert response.status_code == 200
    subscription.refresh_from_db()
    assert subscription.cancel_at_period_end is False


# =============================================================================
# 4. Дарвоза
# =============================================================================
@pytest.mark.security
def test_support_role_cannot_touch_billing(make_user, make_company):
    """Маълумот ва мутатсияи молиявӣ доираи тими billing аст."""
    user, _membership = make_platform_user(make_user, role=PlatformRole.SUPPORT)
    company, _owner, _m = make_company()

    response = platform_client(user).post(
        PAYMENTS_URL, {"company_id": str(company.pk), "amount": "10.00"}, format="json"
    )
    assert response.status_code == 403


@pytest.mark.security
def test_billing_role_can_record_payments(make_user, make_company):
    user, _membership = make_platform_user(make_user, role=PlatformRole.BILLING)
    company, _owner, _m = make_company()

    response = platform_client(user).post(
        PAYMENTS_URL,
        {"company_id": str(company.pk), "amount": "10.00", "external_id": "B-1"},
        format="json",
    )
    assert response.status_code == 201


def test_unknown_company_is_not_found(make_user):
    import uuid

    user, _membership = make_platform_user(make_user)
    response = platform_client(user).post(
        PAYMENTS_URL, {"company_id": str(uuid.uuid4()), "amount": "10.00"}, format="json"
    )
    assert response.status_code == 404


def test_payment_is_idempotent_by_header(make_user, make_company):
    """``Idempotency-Key`` такрори ҳамон дархостро ҷавоби ҲАМОН мекунад."""
    user, _membership = make_platform_user(make_user)
    company, _owner, _m = make_company()
    payload = {"company_id": str(company.pk), "amount": "42.00", "external_id": ""}
    client = platform_client(user)

    first = client.post(PAYMENTS_URL, payload, format="json", HTTP_IDEMPOTENCY_KEY="key-1")
    second = client.post(PAYMENTS_URL, payload, format="json", HTTP_IDEMPOTENCY_KEY="key-1")

    assert first.status_code == 201
    assert second.status_code == 201
    assert first.json()["id"] == second.json()["id"]
    assert BillingPayment.all_objects.filter(company=company).count() == 1


def test_paid_this_month_reflects_the_manual_payment(make_user, make_company):
    """Ҷамъбасти платформа ҳамон пулро мебинад — ҳисоб дар ЯК ҷост."""
    user, _membership = make_platform_user(make_user)
    company, _owner, _m = make_company()
    invoice = make_open_invoice(company, total="500.00")
    client = platform_client(user)
    client.post(
        PAYMENTS_URL,
        {
            "company_id": str(company.pk),
            "invoice_id": str(invoice.pk),
            "amount": "500.00",
            "external_id": "BANK-SUM-1",
        },
        format="json",
    )

    summary = client.get("/api/v1/platform/billing/summary/").json()
    assert summary["paid_this_month"]["count"] == 1
    assert summary["paid_this_month"]["amount"] == "500.00"
    assert PaymentStatus.SUCCEEDED == "succeeded"
