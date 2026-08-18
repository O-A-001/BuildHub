"""Phase 17.1 + 17.2 — provider-и ВОҚЕИИ пардохт ва амалиёти биллинг.

Ин файл маҳз он даъвоҳоро мебандад, ки шикастани онҳо ба ПУЛ мерасад ва дар
муқоисаи дастии дафтари бонк ошкор мешавад:

* provider-и воқеӣ бе калид дар реестр УМУМАН нест (на «demo mode»-и хомӯш);
* ҳеҷ ``checkout``-и қалбакӣ: роҳи дастӣ ``checkout_url = None`` медиҳад;
* ``return_path`` redirect-и кушода намесозад;
* эъломияи пардохти МУШТАРӢ ҳисобномаро пардохтшуда НАМЕКУНАД — маҳз ин
  сарҳад хидмати ройгонро бо ду зеркунӣ пешгирӣ мекунад;
* баргардонидани пул ҳуҷҷатро ба ҳолати ПӮШИДА мебарад, на ба «боз қарздор»;
* занҷири lifecycle воқеан ба provider мерасад ва нокомии ӯ ҳеҷ изи маҳаллӣ
  намемонад.
"""

from __future__ import annotations

import datetime as dt
import hashlib
import hmac
import json
import time
from decimal import Decimal

import pytest
from django.core.management import call_command
from django.test import override_settings
from django.utils import timezone

from apps.common import exceptions as err
from apps.subscriptions import billing_providers, services_billing
from apps.subscriptions import services_subscription as lifecycle
from apps.subscriptions.billing_stripe import StripeProvider
from apps.subscriptions.models import Plan, Subscription
from apps.subscriptions.models_billing import (
    BillingInvoice,
    BillingPayment,
    InvoiceStatus,
    PaymentStatus,
)
from tests.test_saas_subscription import attach_plan, error_code, grant

INVOICES_URL = "/api/v1/billing/invoices/"
PAYMENTS_URL = "/api/v1/billing/payments/"
STRIPE_WEBHOOK_URL = "/api/v1/billing/webhooks/stripe/"

STRIPE_KEY = "sk_live_not-a-real-key"
STRIPE_WEBHOOK_SECRET = "whsec_test_value"


# =============================================================================
# Ёридиҳандаҳо
# =============================================================================
@pytest.fixture
def seeded_plans(db):
    """Каталоги планҳо (ҳамон сабаби ``test_saas_billing``: ``F811``)."""
    call_command("seed_plans")


def make_invoice(company, *, currency: str = "TJS", **kwargs) -> BillingInvoice:
    now = timezone.now()
    return services_billing.create_invoice(
        company,
        plan_code=kwargs.pop("plan_code", "starter"),
        period_start=kwargs.pop("period_start", now),
        period_end=kwargs.pop("period_end", now + dt.timedelta(days=30)),
        currency=currency,
        lines=kwargs.pop("lines", [{"description": "Обуна", "quantity": "1", "unit_price": "560"}]),
        **kwargs,
    )


def stripe_signed_post(client, event: dict, *, secret: str = STRIPE_WEBHOOK_SECRET, age: int = 0):
    """Webhook-и Stripe бо имзои схемаи ҲАМОН provider.

    Имзо ба маҳз ҳамон байтҳо ҳисоб мешавад ва объекти имзошаванда
    ``f"{t}.{body}"`` аст — ниг. ``apps/integrations/signing``.
    """
    raw = json.dumps(event).encode("utf-8")
    moment = int(time.time()) - age
    digest = hmac.new(
        secret.encode("utf-8"), f"{moment}.".encode("ascii") + raw, hashlib.sha256
    ).hexdigest()
    return client.post(
        STRIPE_WEBHOOK_URL,
        data=raw,
        content_type="application/json",
        HTTP_STRIPE_SIGNATURE=f"t={moment},v1={digest}",
    )


def checkout_session_event(invoice, *, event_id="evt_ok", intent="pi_1") -> dict:
    return {
        "id": event_id,
        "type": "checkout.session.completed",
        "data": {
            "object": {
                "id": "cs_1",
                "object": "checkout.session",
                "client_reference_id": invoice.number,
                "amount_total": int(invoice.total * 100),
                "currency": invoice.currency.lower(),
                "payment_intent": intent,
            }
        },
    }


class RecordingProvider:
    """Provider-и ТЕСТӢ, ки танҳо даъватҳоро сабт мекунад.

    Provider-и сохта ба реестр танҳо дар доираи як тест ва бо ``monkeypatch``
    гузошта мешавад: ин ягона роҳи санҷидани ЗАНҶИР аст, бе ҳеҷ шабака ва бе
    коди «намоишӣ» дар маҳсулот.
    """

    code = "recording"
    is_demo = True
    display_name = "Тестӣ"

    def __init__(self, *, fail: Exception | None = None) -> None:
        self.calls: list[tuple] = []
        self._fail = fail

    def _record(self, name: str, *args) -> None:
        self.calls.append((name, *args))
        if self._fail is not None:
            raise self._fail

    def create_checkout(self, invoice, *, return_url=None):
        self._record("create_checkout", invoice.number, return_url)
        return {
            "provider": self.code,
            "is_demo": True,
            "checkout_url": None,
            "instructions": "",
            "reference": invoice.number,
            "amount": str(invoice.amount_due),
            "currency": invoice.currency,
            "return_url": return_url,
        }

    def verify_payment(self, payload):  # pragma: no cover — истифода намешавад
        return {"provider": self.code, "kind": "ignored", "external_id": "", "payment_id": ""}

    def verify_signature(self, raw_body, headers):  # pragma: no cover
        return False

    def cancel_subscription(self, subscription, *, at_period_end: bool = True) -> None:
        self._record("cancel_subscription", at_period_end)

    def resume_subscription(self, subscription) -> None:
        self._record("resume_subscription")

    def change_plan(self, subscription, plan) -> None:
        self._record("change_plan", plan.code)

    def refund(self, payment, *, reason: str = "") -> None:
        self._record("refund", reason)


@pytest.fixture
def recording(monkeypatch):
    provider = RecordingProvider()
    monkeypatch.setitem(billing_providers.PROVIDERS, provider.code, provider)
    return provider


def use_provider(subscription: Subscription, code: str) -> Subscription:
    subscription.provider = code
    subscription.save(update_fields=["provider"])
    return subscription


# =============================================================================
# 1. Реестр: provider-и воқеӣ бе калид УМУМАН вуҷуд надорад
# =============================================================================
@pytest.mark.django_db
def test_real_provider_is_absent_from_the_registry_without_a_key(api):
    """Бе калид — на дар каталог, на дар маршрут. Ҳеҷ «demo mode»-и хомӯш."""
    codes = {item["code"] for item in billing_providers.provider_catalog()}
    assert codes == {"manual"}

    response = api.post(STRIPE_WEBHOOK_URL, data=b"{}", content_type="application/json")
    assert response.status_code == 422
    assert error_code(response) == "billing_payment_provider_unknown"


@override_settings(STRIPE_SECRET_KEY=STRIPE_KEY)
@pytest.mark.django_db
def test_real_provider_appears_with_a_key_and_is_not_marked_demo():
    """Бо калид provider ҳаст ва ``is_demo`` ошкоро ``False`` аст."""
    catalog = {item["code"]: item for item in billing_providers.provider_catalog()}
    assert set(catalog) == {"manual", "stripe"}
    assert catalog["stripe"]["is_demo"] is False
    assert catalog["manual"]["is_demo"] is True


@override_settings(BILLING_DEFAULT_PROVIDER="stripe", STRIPE_SECRET_KEY="")
@pytest.mark.django_db
def test_default_provider_falls_back_when_the_configured_one_has_no_key():
    """``BILLING_DEFAULT_PROVIDER=stripe`` бе калид ба ``manual`` бармегардад."""
    assert billing_providers.default_provider_code() == "manual"


# =============================================================================
# 2. Checkout
# =============================================================================
@pytest.mark.django_db
def test_manual_checkout_returns_instructions_and_never_a_fake_url(
    seeded_plans, make_company, auth_client
):
    """§11.9: роҳи дастӣ саҳифаи пардохт НАДОРАД ва онро тақлид намекунад."""
    company, owner, _m = make_company()
    invoice = make_invoice(company)

    response = auth_client(owner, company).post(
        f"{INVOICES_URL}{invoice.pk}/checkout/", {}, format="json"
    )
    assert response.status_code == 200
    body = response.json()
    assert body["provider"] == "manual"
    assert body["is_demo"] is True
    assert body["checkout_url"] is None
    assert body["instructions"]
    assert body["reference"] == invoice.number


@pytest.mark.django_db
def test_checkout_needs_billing_manage_not_just_view(
    seeded_plans, make_company, make_user, auth_client
):
    """Оғози ҷараёни пардохт амали ПУЛ аст — ``billing.view`` кофӣ нест."""
    from apps.memberships.models import Membership, MemberType

    company, _owner, _m = make_company()
    invoice = make_invoice(company)
    viewer = make_user()
    membership = Membership.objects.create(
        company=company, user=viewer, status=Membership.Status.ACTIVE, member_type=MemberType.STAFF
    )
    grant(membership, "billing.view")

    response = auth_client(viewer, company).post(
        f"{INVOICES_URL}{invoice.pk}/checkout/", {}, format="json"
    )
    assert response.status_code == 403
    assert error_code(response) == "permission_denied"


@pytest.mark.django_db
def test_checkout_on_another_tenants_invoice_is_404(seeded_plans, make_company, auth_client):
    """404, на 403: рақами ҳисобнома ГЛОБАЛӢ аст ва 403 мавҷудияти онро тасдиқ мекард."""
    mine, owner, _m = make_company(name="Mine LLC", slug="mine-llc")
    theirs, _o2, _m2 = make_company(name="Theirs LLC", slug="theirs-llc")
    foreign = make_invoice(theirs)

    response = auth_client(owner, mine).post(
        f"{INVOICES_URL}{foreign.pk}/checkout/", {}, format="json"
    )
    assert response.status_code == 404


@pytest.mark.django_db
def test_checkout_refuses_an_absolute_return_url(seeded_plans, make_company, auth_client):
    """Redirect-и кушода: provider браузери корбарро маҳз ба ``return_url`` мебарад."""
    company, owner, _m = make_company()
    invoice = make_invoice(company)
    client = auth_client(owner, company)

    for hostile in ("https://evil.example/pay", "//evil.example", "/ok\\evil"):
        response = client.post(
            f"{INVOICES_URL}{invoice.pk}/checkout/", {"return_path": hostile}, format="json"
        )
        assert response.status_code in (400, 422), hostile
        assert error_code(response) == "validation_error", hostile


@override_settings(BILLING_CHECKOUT_RETURN_URL_BASE="https://app.example/billing")
@pytest.mark.django_db
def test_checkout_joins_an_internal_path_to_the_configured_base(
    seeded_plans, make_company, auth_client
):
    company, owner, _m = make_company()
    invoice = make_invoice(company)

    response = auth_client(owner, company).post(
        f"{INVOICES_URL}{invoice.pk}/checkout/", {"return_path": "/invoices/1"}, format="json"
    )
    assert response.status_code == 200
    assert response.json()["return_url"] == "https://app.example/billing/invoices/1"


@pytest.mark.django_db
def test_checkout_on_a_paid_invoice_has_its_own_code(seeded_plans, make_company, auth_client):
    company, owner, _m = make_company()
    invoice = make_invoice(company)
    services_billing.record_payment(
        company, invoice=invoice, external_id="paid-1", amount=invoice.total
    )

    response = auth_client(owner, company).post(
        f"{INVOICES_URL}{invoice.pk}/checkout/", {}, format="json"
    )
    assert response.status_code == 409
    assert error_code(response) == "billing_invoice_already_paid"


@pytest.mark.django_db
def test_checkout_with_an_unknown_provider_is_422(seeded_plans, make_company, auth_client):
    """Provider-и воқеии бе калид ҳамон ҷавоби provider-и вуҷуднадоштаро мегирад."""
    company, owner, _m = make_company()
    invoice = make_invoice(company)

    response = auth_client(owner, company).post(
        f"{INVOICES_URL}{invoice.pk}/checkout/", {"provider": "stripe"}, format="json"
    )
    assert response.status_code == 422
    assert error_code(response) == "billing_payment_provider_unknown"


@override_settings(STRIPE_SECRET_KEY=STRIPE_KEY, STRIPE_CURRENCIES=["USD"])
@pytest.mark.django_db
def test_stripe_checkout_builds_a_hosted_session(
    seeded_plans, make_company, auth_client, monkeypatch
):
    """Роҳи hosted: сессия сохта мешавад ва ``checkout_url``-и ВОҚЕӢ бармегардад.

    ``_call`` иваз карда мешавад — тест набояд ба Stripe-и ҳақиқӣ равад. Он чи
    санҷида мешавад, шакли дархост аст: ``client_reference_id`` рақами
    ҳисобномаи МОСТ ва маҳз он ҳодисаи баргаштаро ба ҳуҷҷат мебандад.
    """
    captured: dict = {}

    def fake_call(self, method, path, *, data=None, idempotency_key=""):
        captured.update({"method": method, "path": path, "data": data or {}})
        return {"id": "cs_test", "url": "https://checkout.stripe.com/c/pay/cs_test"}

    monkeypatch.setattr(StripeProvider, "_call", fake_call)
    company, owner, _m = make_company()
    invoice = make_invoice(company, currency="USD")

    response = auth_client(owner, company).post(
        f"{INVOICES_URL}{invoice.pk}/checkout/", {"provider": "stripe"}, format="json"
    )
    assert response.status_code == 200
    body = response.json()
    assert body["is_demo"] is False
    assert body["checkout_url"] == "https://checkout.stripe.com/c/pay/cs_test"

    assert captured["path"] == "/checkout/sessions"
    assert captured["data"]["client_reference_id"] == invoice.number
    assert captured["data"]["line_items[0][price_data][currency]"] == "usd"
    # Маблағ дар воҳиди ХУРД меравад ва аз ``Decimal`` ҳисоб мешавад.
    assert captured["data"]["line_items[0][price_data][unit_amount]"] == str(
        int(invoice.total * 100)
    )


@override_settings(STRIPE_SECRET_KEY=STRIPE_KEY, STRIPE_CURRENCIES=["USD"])
@pytest.mark.django_db
def test_stripe_refuses_a_currency_it_cannot_take(seeded_plans, make_company, auth_client):
    """``TJS`` дар Stripe вуҷуд надорад — хато дар тарафи МО ва бо сабаби фаҳмо."""
    company, owner, _m = make_company()
    invoice = make_invoice(company, currency="TJS")

    response = auth_client(owner, company).post(
        f"{INVOICES_URL}{invoice.pk}/checkout/", {"provider": "stripe"}, format="json"
    )
    assert response.status_code == 422
    assert error_code(response) == "billing_invoice_not_payable"
    assert response.json()["error"]["details"]["currency"] == "TJS"


# =============================================================================
# 3. Имзои Stripe — fail-closed ва тирезаи replay
# =============================================================================
@override_settings(STRIPE_SECRET_KEY=STRIPE_KEY, STRIPE_WEBHOOK_SECRET=STRIPE_WEBHOOK_SECRET)
def test_stripe_signature_accepts_only_a_fresh_and_correct_one():
    provider = StripeProvider.from_settings()
    assert provider is not None
    body = b'{"id":"evt_1"}'

    def header(secret: str, moment: int) -> dict:
        digest = hmac.new(
            secret.encode("utf-8"), f"{moment}.".encode("ascii") + body, hashlib.sha256
        ).hexdigest()
        return {"HTTP_STRIPE_SIGNATURE": f"t={moment},v1={digest}"}

    now = int(time.time())
    assert provider.verify_signature(body, header(STRIPE_WEBHOOK_SECRET, now)) is True
    # Секрети бегона.
    assert provider.verify_signature(body, header("whsec_other", now)) is False
    # Кӯҳна: тирезаи replay 300 сония аст.
    assert provider.verify_signature(body, header(STRIPE_WEBHOOK_SECRET, now - 3600)) is False
    # Сарлавҳа умуман нест.
    assert provider.verify_signature(body, {}) is False
    # Байти иловагӣ дар бадан — имзо ба маҳз ҳамон байтҳо ҳисоб мешавад.
    assert provider.verify_signature(body + b" ", header(STRIPE_WEBHOOK_SECRET, now)) is False


@override_settings(STRIPE_SECRET_KEY=STRIPE_KEY, STRIPE_WEBHOOK_SECRET="")
def test_stripe_signature_fails_closed_without_a_configured_secret():
    """Бе сирр ҳар дархост рад мешавад — fail-CLOSED, на fail-open."""
    provider = StripeProvider.from_settings()
    assert provider is not None
    assert provider.verify_signature(b"{}", {"HTTP_STRIPE_SIGNATURE": "t=1,v1=deadbeef"}) is False


@override_settings(STRIPE_SECRET_KEY=STRIPE_KEY, STRIPE_WEBHOOK_SECRET=STRIPE_WEBHOOK_SECRET)
@pytest.mark.django_db
def test_stripe_webhook_records_the_payment_under_the_payment_intent_id(
    seeded_plans, make_company, api
):
    """Пардохт бо идентификатори ОБЪЕКТ сабт мешавад, на бо идентификатори ҳодиса.

    Маҳз ин ду майдонро ҷудо кардан баргардонидани баъдиро имконпазир мекунад:
    ҳодисаи ``charge.refunded`` идентификатори ДИГАР дорад ва пардохти аслиро
    танҳо аз рӯи ``payment_intent`` меёбад.
    """
    company, _owner, _m = make_company()
    invoice = make_invoice(company, currency="USD")

    response = stripe_signed_post(api, checkout_session_event(invoice))
    assert response.status_code == 200
    assert response.json()["status"] == "paid"

    payment = BillingPayment.objects.get(provider="stripe")
    assert payment.external_id == "pi_1"
    assert payment.amount == invoice.total
    invoice.refresh_from_db()
    assert invoice.status == InvoiceStatus.PAID


@override_settings(STRIPE_SECRET_KEY=STRIPE_KEY, STRIPE_WEBHOOK_SECRET=STRIPE_WEBHOOK_SECRET)
@pytest.mark.django_db
def test_stripe_webhook_with_a_stale_timestamp_is_rejected(seeded_plans, make_company, api):
    company, _owner, _m = make_company()
    invoice = make_invoice(company, currency="USD")

    response = stripe_signed_post(api, checkout_session_event(invoice), age=3600)
    assert response.status_code == 400
    assert error_code(response) == "billing_webhook_signature_invalid"
    assert BillingPayment.objects.count() == 0


@override_settings(STRIPE_SECRET_KEY=STRIPE_KEY, STRIPE_WEBHOOK_SECRET=STRIPE_WEBHOOK_SECRET)
@pytest.mark.django_db
def test_stripe_refund_event_reverses_the_original_payment(seeded_plans, make_company, api):
    """``charge.refunded`` ҳуҷҷатро ба ҳолати ПӮШИДА мебарад, на ба «боз қарздор»."""
    company, _owner, _m = make_company()
    invoice = make_invoice(company, currency="USD")
    stripe_signed_post(api, checkout_session_event(invoice))

    refund_event = {
        "id": "evt_refund",
        "type": "charge.refunded",
        "data": {
            "object": {
                "id": "ch_1",
                "object": "charge",
                "payment_intent": "pi_1",
                "amount_refunded": int(invoice.total * 100),
                "currency": "usd",
                "metadata": {"invoice_number": invoice.number},
            }
        },
    }
    response = stripe_signed_post(api, refund_event)
    assert response.status_code == 200
    assert response.json()["status"] == "refunded"

    payment = BillingPayment.objects.get(external_id="pi_1")
    assert payment.status == PaymentStatus.REFUNDED
    assert payment.refunded_at is not None
    # ``amount`` ДАСТ НАХӮРД — он маблағи воқеан ҳаракаткарда аст.
    assert payment.amount == invoice.total
    invoice.refresh_from_db()
    assert invoice.status == InvoiceStatus.REFUNDED
    assert invoice.amount_paid == Decimal("0.00")


@override_settings(STRIPE_SECRET_KEY=STRIPE_KEY, STRIPE_WEBHOOK_SECRET=STRIPE_WEBHOOK_SECRET)
@pytest.mark.django_db
def test_an_unknown_stripe_event_is_ignored_not_an_error(seeded_plans, make_company, api):
    """Stripe даҳҳо навъи ҳодиса мефиристад — «нофаҳмо» набояд retry-и абадӣ созад."""
    company, _owner, _m = make_company()
    make_invoice(company, currency="USD")

    response = stripe_signed_post(
        api, {"id": "evt_x", "type": "customer.updated", "data": {"object": {"id": "cus_1"}}}
    )
    assert response.status_code == 200
    assert response.json()["status"] == "ignored"
    assert BillingPayment.objects.count() == 0


# =============================================================================
# 4. Эъломияи пардохт (муштарӣ) → тасдиқ (оператор)
# =============================================================================
@pytest.mark.django_db
def test_a_customer_declaration_never_marks_the_invoice_paid(
    seeded_plans, make_company, auth_client
):
    """САРҲАДИ АСОСӢ: эъломия ≠ тасдиқ.

    Агар ин даъво шиканад, ҳар муштарӣ метавонад ҳисобномаи худро бе пул
    пӯшад — хидмати ройгон бо ду зеркунӣ.
    """
    company, owner, _m = make_company()
    invoice = make_invoice(company)

    response = auth_client(owner, company).post(
        f"{INVOICES_URL}{invoice.pk}/declare-payment/",
        {"amount": str(invoice.total), "reference": "БП-77"},
        format="json",
        HTTP_IDEMPOTENCY_KEY="declare-1",
    )
    assert response.status_code == 201
    assert response.json()["status"] == PaymentStatus.PENDING

    invoice.refresh_from_db()
    assert invoice.status == InvoiceStatus.OPEN
    assert invoice.amount_paid == Decimal("0.00")
    assert invoice.amount_due == invoice.total


@pytest.mark.django_db
def test_operator_confirmation_is_what_closes_the_invoice(seeded_plans, make_company, auth_client):
    company, owner, _m = make_company()
    invoice = make_invoice(company)
    auth_client(owner, company).post(
        f"{INVOICES_URL}{invoice.pk}/declare-payment/",
        {"amount": str(invoice.total), "reference": "БП-88"},
        format="json",
        HTTP_IDEMPOTENCY_KEY="declare-2",
    )
    payment = BillingPayment.objects.get(company=company)

    services_billing.confirm_payment(payment)

    payment.refresh_from_db()
    invoice.refresh_from_db()
    assert payment.status == PaymentStatus.SUCCEEDED
    assert invoice.status == InvoiceStatus.PAID
    assert invoice.amount_paid == invoice.total


@pytest.mark.django_db
def test_confirming_twice_changes_nothing(seeded_plans, make_company):
    """Идемпотент: фармони такрории оператор ҳисобномаро ду бор пардохта намекунад."""
    company, _owner, _m = make_company()
    invoice = make_invoice(company)
    payment = services_billing.declare_payment(
        company, invoice=invoice, amount=invoice.total, reference="БП-99"
    )

    services_billing.confirm_payment(payment)
    services_billing.confirm_payment(payment)

    invoice.refresh_from_db()
    assert invoice.amount_paid == invoice.total
    assert BillingPayment.objects.filter(company=company).count() == 1


@pytest.mark.django_db
def test_the_same_bank_transfer_cannot_be_declared_twice(seeded_plans, make_company):
    """Такрор дар САТҲИ БАЗА баста мешавад — ``external_id`` детерминистӣ аст."""
    company, _owner, _m = make_company()
    invoice = make_invoice(company)
    services_billing.declare_payment(company, invoice=invoice, amount="100.00", reference="БП-777")

    with pytest.raises(err.BillingPaymentAlreadyProcessed):
        services_billing.declare_payment(
            company, invoice=invoice, amount="100.00", reference="БП-777"
        )


@pytest.mark.django_db
def test_a_declaration_without_a_transfer_reference_is_refused(seeded_plans, make_company):
    """Бе рақами боҷ оператор эъломияро ба дафтари бонк баста наметавонад."""
    company, _owner, _m = make_company()
    invoice = make_invoice(company)

    with pytest.raises(err.ValidationError):
        services_billing.declare_payment(company, invoice=invoice, amount="10.00", reference="   ")


@pytest.mark.django_db
def test_declaring_needs_billing_manage(seeded_plans, make_company, make_user, auth_client):
    from apps.memberships.models import Membership, MemberType

    company, _owner, _m = make_company()
    invoice = make_invoice(company)
    viewer = make_user()
    membership = Membership.objects.create(
        company=company, user=viewer, status=Membership.Status.ACTIVE, member_type=MemberType.STAFF
    )
    grant(membership, "billing.view")

    response = auth_client(viewer, company).post(
        f"{INVOICES_URL}{invoice.pk}/declare-payment/",
        {"amount": "10.00", "reference": "БП-1"},
        format="json",
        HTTP_IDEMPOTENCY_KEY="declare-3",
    )
    assert response.status_code == 403
    assert BillingPayment.objects.count() == 0


@pytest.mark.django_db
def test_a_rejected_declaration_keeps_its_trace(seeded_plans, make_company):
    """Эъломияи рад шуда ҲАЗФ намешавад: ҳазф калиди такрорро озод мекард."""
    company, _owner, _m = make_company()
    invoice = make_invoice(company)
    payment = services_billing.declare_payment(
        company, invoice=invoice, amount="50.00", reference="БП-555"
    )

    services_billing.reject_payment(payment, reason="боҷ дар дафтар нест")

    payment.refresh_from_db()
    assert payment.status == PaymentStatus.FAILED
    assert payment.failure_reason
    invoice.refresh_from_db()
    assert invoice.amount_paid == Decimal("0.00")

    with pytest.raises(err.BillingPaymentAlreadyProcessed):
        services_billing.declare_payment(
            company, invoice=invoice, amount="50.00", reference="БП-555"
        )


@pytest.mark.django_db
def test_the_operator_command_confirms_a_declared_transfer(seeded_plans, make_company):
    """Фармони идоракунӣ роҳи КОРИИ оператор аст, то ``platform_admin`` пайдо шавад."""
    company, _owner, _m = make_company()
    invoice = make_invoice(company)
    payment = services_billing.declare_payment(
        company, invoice=invoice, amount=invoice.total, reference="БП-321"
    )

    call_command("billing_payment", f"--confirm={payment.external_id}")

    invoice.refresh_from_db()
    assert invoice.status == InvoiceStatus.PAID


@pytest.mark.django_db
def test_the_operator_command_can_finally_void_an_invoice(seeded_plans, make_company):
    """``void_invoice`` то ин фаза ЯГОН даъваткунанда надошт.

    Ҳисобномаи хато бароварда шуда ҳеҷ роҳи бастан надошт ва ``process_past_due``
    ширкати беайбро дар охир хомӯш мекард.
    """
    company, _owner, _m = make_company()
    invoice = make_invoice(company)

    call_command("billing_invoice", f"--void={invoice.number}", "--reason=ҳуҷҷат хато буд")

    invoice.refresh_from_db()
    assert invoice.status == InvoiceStatus.VOID
    assert invoice.void_reason


@pytest.mark.django_db
def test_voiding_without_a_reason_is_refused_by_the_command(seeded_plans, make_company):
    from django.core.management.base import CommandError

    company, _owner, _m = make_company()
    invoice = make_invoice(company)

    with pytest.raises(CommandError):
        call_command("billing_invoice", f"--void={invoice.number}")

    invoice.refresh_from_db()
    assert invoice.status == InvoiceStatus.OPEN


# =============================================================================
# 5. Баргардонидани пул
# =============================================================================
@pytest.mark.django_db
def test_a_full_refund_closes_the_invoice_instead_of_reopening_it(seeded_plans, make_company):
    """``refunded`` ҳолати ПӮШИДА аст: аз муштарӣ дигар чизе талаб намешавад."""
    company, _owner, _m = make_company()
    invoice = make_invoice(company)
    payment = services_billing.record_payment(
        company, invoice=invoice, external_id="p-full", amount=invoice.total
    )
    invoice.refresh_from_db()
    assert invoice.status == InvoiceStatus.PAID

    services_billing.refund_payment(payment, reason="шартнома бекор шуд")

    payment.refresh_from_db()
    invoice.refresh_from_db()
    assert payment.status == PaymentStatus.REFUNDED
    assert payment.refund_reason
    assert payment.amount == invoice.total  # ``amount`` даст намехӯрад
    assert invoice.status == InvoiceStatus.REFUNDED
    assert invoice.amount_paid == Decimal("0.00")


@pytest.mark.django_db
def test_a_partial_refund_leaves_the_invoice_open(seeded_plans, make_company):
    """Як пардохт аз ду баргардонида шуд — қарз ҲАСТ ва ҳуҷҷат кушода мемонад."""
    company, _owner, _m = make_company()
    invoice = make_invoice(company)
    first = services_billing.record_payment(
        company, invoice=invoice, external_id="p-1", amount="300.00"
    )
    services_billing.record_payment(company, invoice=invoice, external_id="p-2", amount="260.00")
    invoice.refresh_from_db()
    assert invoice.status == InvoiceStatus.PAID

    services_billing.refund_payment(first, reason="хатои маблағ")

    invoice.refresh_from_db()
    assert invoice.status == InvoiceStatus.OPEN
    assert invoice.amount_paid == Decimal("260.00")


@pytest.mark.django_db
def test_refund_requires_a_reason_and_a_succeeded_payment(seeded_plans, make_company):
    company, _owner, _m = make_company()
    invoice = make_invoice(company)
    payment = services_billing.record_payment(
        company, invoice=invoice, external_id="p-r", amount="100.00"
    )

    with pytest.raises(err.ValidationError):
        services_billing.refund_payment(payment, reason="  ")

    pending = services_billing.declare_payment(
        company, invoice=invoice, amount="10.00", reference="БП-2"
    )
    with pytest.raises(err.ValidationError):
        services_billing.refund_payment(pending, reason="кӯшиши барвақт")


@pytest.mark.django_db
def test_refund_routes_through_the_provider(seeded_plans, make_company, recording):
    """Занҷир: баргардонидан ба provider мерасад, на танҳо ба база."""
    company, _owner, _m = make_company()
    invoice = make_invoice(company)
    payment = services_billing.record_payment(
        company,
        invoice=invoice,
        provider=recording.code,
        external_id="p-provider",
        amount=invoice.total,
    )

    services_billing.refund_payment(payment, reason="дархости муштарӣ")

    assert ("refund", "дархости муштарӣ") in recording.calls


@pytest.mark.django_db
def test_a_provider_that_refuses_leaves_no_local_trace_of_the_refund(
    seeded_plans, make_company, monkeypatch
):
    """Нокомии provider тамоми транзаксияро бекор мекунад.

    Тартиби баръакс (аввал маҳаллӣ) ҳуҷҷатро ба ``refunded`` мебурд, дар ҳоле
    ки пул дар ҳисоби мо мемонд.
    """
    failing = RecordingProvider(fail=err.ServiceUnavailable())
    monkeypatch.setitem(billing_providers.PROVIDERS, failing.code, failing)
    company, _owner, _m = make_company()
    invoice = make_invoice(company)
    payment = services_billing.record_payment(
        company,
        invoice=invoice,
        provider=failing.code,
        external_id="p-fail",
        amount=invoice.total,
    )

    with pytest.raises(err.ServiceUnavailable):
        services_billing.refund_payment(payment, reason="кӯшиш")

    payment.refresh_from_db()
    invoice.refresh_from_db()
    assert payment.status == PaymentStatus.SUCCEEDED
    assert payment.refunded_at is None
    assert invoice.status == InvoiceStatus.PAID


# =============================================================================
# 6. Занҷири lifecycle → provider
# =============================================================================
@pytest.mark.django_db
def test_cancel_at_period_end_tells_the_provider_the_same_thing(
    seeded_plans, make_company, recording
):
    """``at_period_end`` то тарафи provider мерасад — вагарна муштарӣ рӯзҳояшро гум мекунад."""
    company, _owner, _m = make_company()
    subscription = use_provider(attach_plan(company, "starter"), recording.code)

    lifecycle.cancel(subscription, at_period_end=True)

    assert ("cancel_subscription", True) in recording.calls
    subscription.refresh_from_db()
    assert subscription.cancel_at_period_end is True
    assert subscription.status == Subscription.Status.ACTIVE


@pytest.mark.django_db
def test_an_immediate_cancel_clears_the_provider_reference(seeded_plans, make_company, recording):
    """Обунаи provider нест шуд — идентификатори мурда нигоҳ дошта намешавад."""
    company, _owner, _m = make_company()
    subscription = use_provider(attach_plan(company, "starter"), recording.code)
    subscription.provider_subscription_id = "sub_ext_1"
    subscription.save(update_fields=["provider_subscription_id"])

    lifecycle.cancel(subscription, at_period_end=False)

    assert ("cancel_subscription", False) in recording.calls
    subscription.refresh_from_db()
    assert subscription.status == Subscription.Status.CANCELLED
    assert subscription.provider_subscription_id == ""


@pytest.mark.django_db
def test_a_repeated_cancel_makes_no_second_provider_call(seeded_plans, make_company, recording):
    """Бекоркунии такрорӣ идемпотент аст ва набояд дархости шабака созад."""
    company, _owner, _m = make_company()
    subscription = use_provider(attach_plan(company, "starter"), recording.code)

    lifecycle.cancel(subscription, at_period_end=True)
    lifecycle.cancel(subscription, at_period_end=True)

    assert [call for call in recording.calls if call[0] == "cancel_subscription"] == [
        ("cancel_subscription", True)
    ]


@pytest.mark.django_db
def test_reactivate_resumes_the_live_provider_subscription(seeded_plans, make_company, recording):
    """Бе ``resume`` муштарӣ дар мо фаъол ва дар provider хомӯш мемонд."""
    company, _owner, _m = make_company()
    subscription = use_provider(attach_plan(company, "starter"), recording.code)
    lifecycle.cancel(subscription, at_period_end=True)

    lifecycle.reactivate(subscription)

    assert ("resume_subscription",) in recording.calls
    subscription.refresh_from_db()
    assert subscription.cancel_at_period_end is False


@pytest.mark.django_db
def test_change_plan_goes_through_the_provider(seeded_plans, make_company, recording):
    company, _owner, _m = make_company()
    subscription = use_provider(attach_plan(company, "starter"), recording.code)
    target = Plan.objects.get(code="professional")

    lifecycle.change_plan(subscription, new_plan=target, expected_version=subscription.row_version)

    assert ("change_plan", "professional") in recording.calls
    subscription.refresh_from_db()
    assert subscription.plan_code == "professional"


@pytest.mark.django_db
def test_a_provider_failure_keeps_the_old_plan(seeded_plans, make_company, monkeypatch):
    """Нокомии provider → план КӮҲНА мемонад.

    Ин ягона ҳолатест, ки дар он ҳисоби мо ва entitlement-ҳои муштарӣ
    ҳамоҳанг мемонанд.
    """
    failing = RecordingProvider(fail=err.ServiceUnavailable())
    monkeypatch.setitem(billing_providers.PROVIDERS, failing.code, failing)
    company, _owner, _m = make_company()
    subscription = use_provider(attach_plan(company, "starter"), failing.code)
    target = Plan.objects.get(code="professional")

    with pytest.raises(err.ServiceUnavailable):
        lifecycle.change_plan(
            subscription, new_plan=target, expected_version=subscription.row_version
        )

    subscription.refresh_from_db()
    assert subscription.plan_code == "starter"
    assert subscription.events.filter(event_type="plan_changed").count() == 0


@pytest.mark.django_db
def test_a_subscription_whose_provider_vanished_fails_loudly(seeded_plans, make_company):
    """Калиди бардошташуда → 422, на бозгашти хомӯш ба роҳи дастӣ.

    Бозгашти хомӯш бекоркуниро дар тарафи МО иҷро мекард ва дар тарафи
    provider не — муштарӣ бекор мекард ва моҳи оянда боз ҳам ҳисоб мегирифт.
    """
    company, _owner, _m = make_company()
    subscription = use_provider(attach_plan(company, "starter"), "stripe")

    with pytest.raises(err.BillingPaymentProviderUnknown):
        lifecycle.cancel(subscription, at_period_end=True)

    subscription.refresh_from_db()
    assert subscription.cancel_at_period_end is False


@pytest.mark.django_db
def test_existing_subscriptions_default_to_the_manual_provider(seeded_plans, make_company):
    """Мигратсия рафтори сатрҳои мавҷударо иваз намекунад."""
    company, _owner, _m = make_company()
    subscription = attach_plan(company, "starter")
    assert subscription.provider == "manual"

    lifecycle.cancel(subscription, at_period_end=True)
    subscription.refresh_from_db()
    assert subscription.cancel_at_period_end is True
