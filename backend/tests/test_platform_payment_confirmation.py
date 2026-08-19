"""P0-2 — оператор эъломияи пардохти муштариро тасдиқ/рад мекунад (HTTP).

*** ЧАРО ИН ФАЙЛ ЛОЗИМ ШУД, ГАРЧАНДЕ ТЕСТИ «ТАСДИҚ» АЛЛАКАЙ БУД ***

``tests/test_saas_billing_providers.py::test_operator_confirmation_is_what_closes_the_invoice``
занҷири молиявиро месанҷад, вале ``services_billing.confirm_payment``-ро
БЕВОСИТА аз Python даъват мекунад. Яъне он исбот мекунад, ки МАНТИҚ дуруст
аст — ва ҳеҷ чиз дар бораи он намегӯяд, ки оператор ба он мантиқ РАСИДА
метавонад ё не. Дар амал расида наметавонист: ягона роҳи ``/platform/payments/``
``GET`` ва ``POST``-и коллексия буд, ва ``…/{id}/confirm/`` 404 медод.

Натиҷаи амалӣ маҳз ҳамин буд: муштарӣ боҷи бонкиро эълон мекард, эъломия дар
``pending`` менишаст, занҷири dunning ӯро ба ``past_due → grace_period →
suspended`` мебурд — ва оператор танҳо аз ``manage.py billing_payment``
метавонист онро наҷот диҳад.

Аз ин рӯ ҳар тести ин файл АЗ САРҲАДИ HTTP медарояд. Даъвати мустақими
сервис ин ҷо МАНЪ аст — вагарна файл ҳамон холигиро такрор мекард.

*** ЧАРО ҲАЛҚАИ ПУРРА ДАР ЯК ТЕСТ ***

Сарҳади муштарӣ (``declare-payment``) ва сарҳади оператор (``confirm``) ду
барномаи ГУНОГУНАНД (dashboard ва super-admin) ва то ҳол ҳеҷ тест онҳоро дар
як ҷо надида буд. Маҳз дар ҳамон дарз камбудӣ пинҳон буд.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal

import pytest
from django.core.management import call_command
from django.utils import timezone

from apps.subscriptions import services_billing
from apps.subscriptions.models_billing import (
    BillingInvoice,
    BillingPayment,
    InvoiceStatus,
    PaymentStatus,
)
from tests.test_platform_admin import error_code, make_platform_user, platform_client

pytestmark = [pytest.mark.django_db, pytest.mark.api]

CUSTOMER_INVOICES_URL = "/api/v1/billing/invoices/"
PLATFORM_PAYMENTS_URL = "/api/v1/platform/payments/"


@pytest.fixture
def seeded_plans(db):
    call_command("seed_plans")


def make_invoice(company, **kwargs) -> BillingInvoice:
    now = timezone.now()
    return services_billing.create_invoice(
        company,
        plan_code=kwargs.pop("plan_code", "starter"),
        period_start=kwargs.pop("period_start", now),
        period_end=kwargs.pop("period_end", now + dt.timedelta(days=30)),
        currency=kwargs.pop("currency", "TJS"),
        lines=kwargs.pop("lines", [{"description": "Обуна", "quantity": "1", "unit_price": "490"}]),
        **kwargs,
    )


def declare(auth_client, owner, company, invoice, *, reference: str, key: str):
    """Ҳамон роҳе, ки UI-и муштарӣ мезанад — на даъвати сервис."""
    return auth_client(owner, company).post(
        f"{CUSTOMER_INVOICES_URL}{invoice.pk}/declare-payment/",
        {"amount": str(invoice.total), "reference": reference},
        format="json",
        HTTP_IDEMPOTENCY_KEY=key,
    )


# =============================================================================
# 1. Ҳалқаи ПУРРА — муштарӣ эълон мекунад, оператор мебинад ва тасдиқ мекунад
# =============================================================================
def test_operator_can_confirm_a_declaration_over_http(
    seeded_plans, make_company, make_user, auth_client
):
    """Се қадам, се сарҳади HTTP, ҳеҷ даъвати мустақими сервис."""
    company, owner, _m = make_company()
    invoice = make_invoice(company)
    operator, _membership = make_platform_user(make_user)

    # 1. Муштарӣ боҷро эълон мекунад.
    declared = declare(auth_client, owner, company, invoice, reference="БП-101", key="decl-1")
    assert declared.status_code == 201, declared.json()
    payment_id = declared.json()["id"]
    assert declared.json()["status"] == PaymentStatus.PENDING

    # 2. Эъломия дар навбати оператор пайдо мешавад.
    pending = platform_client(operator).get(f"{PLATFORM_PAYMENTS_URL}?status=pending")
    assert pending.status_code == 200
    assert [row["id"] for row in pending.json()["results"]] == [payment_id]

    # 3. Оператор онро тасдиқ мекунад — маҳз ин ҳисобномаро мепӯшад.
    confirmed = platform_client(operator).post(
        f"{PLATFORM_PAYMENTS_URL}{payment_id}/confirm/", {}, format="json"
    )
    assert confirmed.status_code == 200, confirmed.content
    assert confirmed.json()["status"] == PaymentStatus.SUCCEEDED

    invoice.refresh_from_db()
    assert invoice.status == InvoiceStatus.PAID
    assert invoice.amount_paid == invoice.total


def test_confirm_is_idempotent_over_http(seeded_plans, make_company, make_user, auth_client):
    """Зеркунии дукаратаи оператор ҳисобномаро ду бор пардохта намекунад."""
    company, owner, _m = make_company()
    invoice = make_invoice(company)
    operator, _membership = make_platform_user(make_user)
    payment_id = declare(
        auth_client, owner, company, invoice, reference="БП-102", key="decl-2"
    ).json()["id"]

    first = platform_client(operator).post(
        f"{PLATFORM_PAYMENTS_URL}{payment_id}/confirm/", {}, format="json"
    )
    second = platform_client(operator).post(
        f"{PLATFORM_PAYMENTS_URL}{payment_id}/confirm/", {}, format="json"
    )

    assert first.status_code == 200
    assert second.status_code == 200
    invoice.refresh_from_db()
    assert invoice.amount_paid == invoice.total
    assert BillingPayment.objects.filter(company=company).count() == 1


# =============================================================================
# 2. Рад кардан — пул дар дафтари бонк ЁФТ НАШУД
# =============================================================================
def test_operator_can_reject_a_false_declaration(
    seeded_plans, make_company, make_user, auth_client
):
    """Рад ҳисобномаро КУШОДА мемонад — маҳз ин ҳимоя аз эъломияи бардурӯғ аст."""
    company, owner, _m = make_company()
    invoice = make_invoice(company)
    operator, _membership = make_platform_user(make_user)
    payment_id = declare(
        auth_client, owner, company, invoice, reference="БП-103", key="decl-3"
    ).json()["id"]

    response = platform_client(operator).post(
        f"{PLATFORM_PAYMENTS_URL}{payment_id}/reject/",
        {"reason": "Дар дафтари бонк чунин боҷ нест"},
        format="json",
    )

    assert response.status_code == 200, response.content
    assert response.json()["status"] == PaymentStatus.FAILED
    invoice.refresh_from_db()
    assert invoice.status == InvoiceStatus.OPEN
    assert invoice.amount_paid == Decimal("0.00")


def test_reject_requires_a_reason(seeded_plans, make_company, make_user, auth_client):
    """Ҳамон қоидаи ``void_invoice``: рад бе сабаб изи таҳқиқотро нест мекард."""
    company, owner, _m = make_company()
    invoice = make_invoice(company)
    operator, _membership = make_platform_user(make_user)
    payment_id = declare(
        auth_client, owner, company, invoice, reference="БП-104", key="decl-4"
    ).json()["id"]

    response = platform_client(operator).post(
        f"{PLATFORM_PAYMENTS_URL}{payment_id}/reject/", {"reason": ""}, format="json"
    )

    assert response.status_code == 400, response.content


def test_a_confirmed_payment_cannot_be_rejected(seeded_plans, make_company, make_user, auth_client):
    """Танҳо ``pending`` рад мешавад — вагарна пули омада «нест» мешуд."""
    company, owner, _m = make_company()
    invoice = make_invoice(company)
    operator, _membership = make_platform_user(make_user)
    payment_id = declare(
        auth_client, owner, company, invoice, reference="БП-105", key="decl-5"
    ).json()["id"]
    platform_client(operator).post(
        f"{PLATFORM_PAYMENTS_URL}{payment_id}/confirm/", {}, format="json"
    )

    response = platform_client(operator).post(
        f"{PLATFORM_PAYMENTS_URL}{payment_id}/reject/", {"reason": "дер шуд"}, format="json"
    )

    # 400, на 422: ``reject_payment`` ``err.ValidationError``-и умумӣ мепартояд
    # (``http_status = 400``), на хатои домении ҷудо. Ин рақам дар зинда низ
    # тасдиқ шуд ва тест маҳз ҳамонро мебандад, на он чи «мантиқан бояд бошад».
    assert response.status_code == 400, response.content
    assert error_code(response) == "validation_error"


# =============================================================================
# 3. Баргардонидани пул — сервис ҳаст, сарҳад набуд
# =============================================================================
def test_operator_can_refund_a_confirmed_payment(
    seeded_plans, make_company, make_user, auth_client
):
    """``refund_payment`` то ҳол ҳеҷ даъваткунандаи HTTP надошт."""
    company, owner, _m = make_company()
    invoice = make_invoice(company)
    operator, _membership = make_platform_user(make_user)
    payment_id = declare(
        auth_client, owner, company, invoice, reference="БП-106", key="decl-6"
    ).json()["id"]
    platform_client(operator).post(
        f"{PLATFORM_PAYMENTS_URL}{payment_id}/confirm/", {}, format="json"
    )

    response = platform_client(operator).post(
        f"{PLATFORM_PAYMENTS_URL}{payment_id}/refund/",
        {"reason": "Хизмат нарасид"},
        format="json",
    )

    assert response.status_code == 200, response.content
    assert response.json()["status"] == PaymentStatus.REFUNDED
    invoice.refresh_from_db()
    assert invoice.status == InvoiceStatus.REFUNDED


# =============================================================================
# 4. Дарвозаҳо
# =============================================================================
def test_support_role_cannot_confirm_payments(seeded_plans, make_company, make_user, auth_client):
    """``support`` ``billing_manage`` надорад — пул сарҳади ҷудо дорад."""
    from apps.platform_admin.constants import PlatformRole

    company, owner, _m = make_company()
    invoice = make_invoice(company)
    support, _membership = make_platform_user(make_user, role=PlatformRole.SUPPORT)
    payment_id = declare(
        auth_client, owner, company, invoice, reference="БП-107", key="decl-7"
    ).json()["id"]

    response = platform_client(support).post(
        f"{PLATFORM_PAYMENTS_URL}{payment_id}/confirm/", {}, format="json"
    )

    assert response.status_code == 403, response.content


def test_unknown_payment_is_not_found(seeded_plans, make_user):
    """ID-и ношинос 404 медиҳад, на 500."""
    operator, _membership = make_platform_user(make_user)

    response = platform_client(operator).post(
        f"{PLATFORM_PAYMENTS_URL}00000000-0000-0000-0000-000000000000/confirm/",
        {},
        format="json",
    )

    assert response.status_code == 404, response.content
    assert error_code(response) != ""
