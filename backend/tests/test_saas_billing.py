"""Phase 11.8–11.9 + 11.20/11.21/11.31 — биллинги платформа.

Ин файл маҳз он ҷойҳоеро месанҷад, ки хатогии онҳо ба ПУЛ мерасад:

* ҷамъбасти ҳисобнома ва тағйирнопазирии ҳуҷҷати пардохтшуда;
* ``amount_paid`` аз ``Sum``, на аз ``+=`` (доми retry-и webhook);
* replay protection-и webhook ва имзои нодуруст;
* ҳисобномаи такрории даврӣ (task-и ду бор иҷрошуда);
* вақти МАҲАЛЛИИ ширкат (§33) — хатари асосии ин мавҷ;
* дарвозаи иҷозат ва изолятсияи tenant.
"""

from __future__ import annotations

import datetime as dt
import hashlib
import hmac
import json
from decimal import Decimal

import pytest
from django.core.management import call_command
from django.test import override_settings
from django.utils import timezone

from apps.common import exceptions as err
from apps.common.api.errors import DEFAULT_HTTP_STATUS, ErrorCode
from apps.subscriptions import notifications as saas_notify
from apps.subscriptions import services_billing, services_email, tasks_billing
from apps.subscriptions.company_time import company_localdate
from apps.subscriptions.models import Plan, Subscription
from apps.subscriptions.models_billing import (
    BillingInvoice,
    BillingPayment,
    BillingProfile,
    BillingWebhookEvent,
    InvoiceStatus,
    PaymentStatus,
)
from tests.test_saas_subscription import attach_plan, error_code, grant

PROFILE_URL = "/api/v1/billing/profile/"
INVOICES_URL = "/api/v1/billing/invoices/"
PAYMENTS_URL = "/api/v1/billing/payments/"
WEBHOOK_URL = "/api/v1/billing/webhooks/manual/"

WEBHOOK_SECRET = "test-secret-value"


# =============================================================================
# Ёридиҳандаҳо
# =============================================================================
@pytest.fixture
def seeded_plans(db):
    """Каталоги планҳо.

    Fixture ин ҷо АЗ НАВ эълон мешавад, на аз ``test_saas_subscription``
    import: import-и fixture онро дар ҳарду модул сабт мекунад ва ``ruff``
    онро ҳамчун ``F811`` (эълони такрорӣ) мехонад. Ҳамон як сатр дар ду ҷой
    аз ``# noqa``-и абадӣ беҳтар аст.
    """
    call_command("seed_plans")


def make_invoice(company, *, subscription=None, lines=None, **kwargs) -> BillingInvoice:
    now = timezone.now()
    return services_billing.create_invoice(
        company,
        subscription=subscription,
        plan_code=kwargs.pop("plan_code", "starter"),
        period_start=kwargs.pop("period_start", now),
        period_end=kwargs.pop("period_end", now + dt.timedelta(days=30)),
        lines=lines
        or [
            {"description": "Обунаи моҳона", "quantity": "1", "unit_price": "490.00"},
            {"description": "Корбари иловагӣ", "quantity": "2", "unit_price": "50.00"},
        ],
        **kwargs,
    )


def signed_post(client, payload: dict, *, secret: str | None = WEBHOOK_SECRET):
    """Webhook-и бо имзои ДУРУСТ. Имзо ба маҳз ҳамон байтҳо ҳисоб мешавад."""
    raw = json.dumps(payload).encode("utf-8")
    digest = hmac.new((secret or "").encode("utf-8"), raw, hashlib.sha256).hexdigest()
    return client.post(
        WEBHOOK_URL,
        data=raw,
        content_type="application/json",
        HTTP_X_BUILDHUB_SIGNATURE=digest,
    )


# =============================================================================
# 1. Ҷамъбасти ҳисобнома ва тағйирнопазирии ҳуҷҷати пардохтшуда
# =============================================================================
@pytest.mark.django_db
def test_invoice_totals_match_lines(seeded_plans, make_company):
    company, _owner, _m = make_company()
    invoice = make_invoice(company, discount="40.00", tax="10.00")

    lines_sum = sum((line.amount for line in invoice.lines.all()), Decimal("0.00"))
    assert lines_sum == invoice.subtotal == Decimal("590.00")
    assert invoice.total == invoice.subtotal - invoice.discount + invoice.tax == Decimal("560.00")
    assert invoice.amount_due == invoice.total
    assert invoice.status == InvoiceStatus.OPEN


@pytest.mark.django_db
def test_invoice_number_is_globally_unique_across_tenants(seeded_plans, make_company):
    """Рақам ГЛОБАЛӢ аст — ду ширкат ҳеҷ гоҳ ҳамон рақамро намегиранд."""
    first, _o1, _m1 = make_company(name="Alpha LLC", slug="alpha-llc")
    second, _o2, _m2 = make_company(name="Beta LLC", slug="beta-llc")

    a = make_invoice(first)
    b = make_invoice(second)

    assert a.number != b.number
    assert a.number.startswith("BINV-")
    assert BillingInvoice.objects.count() == 2


@pytest.mark.django_db
def test_amount_paid_is_recomputed_from_sum_not_incremented(seeded_plans, make_company):
    """Ду пардохти қисман → ``amount_paid`` = ҶАМЪ, на суммаи инкременталӣ."""
    company, _owner, _m = make_company()
    invoice = make_invoice(company)

    services_billing.record_payment(
        company, invoice=invoice, external_id="p-1", amount="200.00", currency="TJS"
    )
    services_billing.record_payment(
        company, invoice=invoice, external_id="p-2", amount="150.00", currency="TJS"
    )
    invoice.refresh_from_db()
    assert invoice.amount_paid == Decimal("350.00")
    assert invoice.amount_due == Decimal("240.00")
    assert invoice.status == InvoiceStatus.OPEN

    # Ҳисоби такрорӣ ҳамон натиҷаро медиҳад — амали ИДЕМПОТЕНТ.
    services_billing.recalculate_invoice_paid(invoice)
    invoice.refresh_from_db()
    assert invoice.amount_paid == Decimal("350.00")


@pytest.mark.django_db
def test_full_payment_marks_invoice_paid(seeded_plans, make_company):
    company, _owner, _m = make_company()
    invoice = make_invoice(company)

    services_billing.record_payment(
        company, invoice=invoice, external_id="p-full", amount=invoice.total
    )
    invoice.refresh_from_db()
    assert invoice.status == InvoiceStatus.PAID
    assert invoice.paid_at is not None
    assert invoice.amount_due == Decimal("0.00")


@pytest.mark.django_db
def test_paid_invoice_is_immutable(seeded_plans, make_company):
    """Ҳуҷҷати пардохтшуда на пардохти нав мегирад, на бекор мешавад."""
    company, _owner, _m = make_company()
    invoice = make_invoice(company)
    services_billing.record_payment(
        company, invoice=invoice, external_id="p-x", amount=invoice.total
    )
    invoice.refresh_from_db()

    with pytest.raises(err.BillingInvoiceAlreadyPaid):
        services_billing.record_payment(company, invoice=invoice, external_id="p-y", amount="1.00")
    with pytest.raises(err.BillingInvoiceAlreadyPaid):
        services_billing.void_invoice(invoice, reason="хато")


@pytest.mark.django_db
def test_void_requires_a_reason(seeded_plans, make_company):
    company, _owner, _m = make_company()
    invoice = make_invoice(company)

    with pytest.raises(err.ValidationError):
        services_billing.void_invoice(invoice, reason="   ")

    invoice.refresh_from_db()
    assert invoice.status == InvoiceStatus.OPEN


@pytest.mark.django_db
def test_draft_invoice_is_not_payable(seeded_plans, make_company):
    company, _owner, _m = make_company()
    invoice = make_invoice(company, issue=False)
    assert invoice.status == InvoiceStatus.DRAFT

    with pytest.raises(err.BillingInvoiceNotPayable):
        services_billing.record_payment(
            company, invoice=invoice, external_id="p-draft", amount="10.00"
        )


# =============================================================================
# 2. Webhook: имзо ва replay protection
# =============================================================================
@override_settings(BILLING_WEBHOOK_SECRET=WEBHOOK_SECRET)
@pytest.mark.django_db
def test_webhook_replay_creates_exactly_one_payment(seeded_plans, make_company, api):
    company, _owner, _m = make_company()
    invoice = make_invoice(company)
    payload = {
        "external_id": "evt-1",
        "invoice_number": invoice.number,
        "amount": str(invoice.total),
        "currency": invoice.currency,
        "event_type": "payment.succeeded",
    }

    first = signed_post(api, payload)
    second = signed_post(api, payload)

    assert first.status_code == 200
    assert first.json()["processed"] is True
    # Такрор — 200-и ИДЕМПОТЕНТӢ, на 409 (provider ҳар 4xx-ро retry мекунад).
    assert second.status_code == 200
    assert second.json()["status"] == "duplicate"
    assert second.json()["processed"] is False

    assert BillingPayment.objects.filter(external_id="evt-1").count() == 1
    assert BillingWebhookEvent.objects.filter(external_id="evt-1").count() == 1
    invoice.refresh_from_db()
    assert invoice.status == InvoiceStatus.PAID
    assert invoice.amount_paid == invoice.total


@override_settings(BILLING_WEBHOOK_SECRET=WEBHOOK_SECRET)
@pytest.mark.django_db
def test_webhook_with_invalid_signature_is_400_and_leaks_nothing(seeded_plans, make_company, api):
    company, _owner, _m = make_company()
    invoice = make_invoice(company)
    payload = {"external_id": "evt-bad", "invoice_number": invoice.number, "amount": "10.00"}

    response = api.post(
        WEBHOOK_URL,
        data=json.dumps(payload).encode("utf-8"),
        content_type="application/json",
        HTTP_X_BUILDHUB_SIGNATURE="deadbeef",
    )
    assert response.status_code == 400
    assert error_code(response) == "billing_webhook_signature_invalid"

    # Ҳеҷ секрет дар ҷавоб.
    assert WEBHOOK_SECRET not in response.content.decode("utf-8")
    # Пардохт СОХТА НАШУД, вале кӯшиш САБТ шуд (сигнали амниятӣ).
    assert BillingPayment.objects.count() == 0
    event = BillingWebhookEvent.objects.get(external_id="evt-bad")
    assert event.signature_verified is False
    assert event.result == "signature_invalid"


@pytest.mark.django_db
def test_webhook_without_configured_secret_fails_closed(seeded_plans, make_company, api):
    """Секрет танзим нашуда → ҲАР дархост 400. Fail-CLOSED, на fail-open."""
    company, _owner, _m = make_company()
    invoice = make_invoice(company)

    response = signed_post(api, {"external_id": "evt-x", "invoice_number": invoice.number})
    assert response.status_code == 400
    assert error_code(response) == "billing_webhook_signature_invalid"


@override_settings(BILLING_WEBHOOK_SECRET=WEBHOOK_SECRET)
@pytest.mark.django_db
def test_webhook_scrubs_secret_keys_from_the_stored_payload(seeded_plans, make_company, api):
    company, _owner, _m = make_company()
    invoice = make_invoice(company)

    signed_post(
        api,
        {
            "external_id": "evt-scrub",
            "invoice_number": invoice.number,
            "amount": "10.00",
            "secret": "must-not-be-stored",
            "nested": {"token": "also-not-stored"},
        },
    )
    event = BillingWebhookEvent.objects.get(external_id="evt-scrub")
    assert event.payload["secret"] == "***"
    assert event.payload["nested"]["token"] == "***"


@pytest.mark.django_db
def test_unknown_provider_is_422(api):
    response = api.post(
        "/api/v1/billing/webhooks/stripe/", data=b"{}", content_type="application/json"
    )
    assert response.status_code == 422
    assert error_code(response) == "billing_payment_provider_unknown"


@pytest.mark.django_db
def test_manual_provider_is_openly_marked_as_demo(seeded_plans, make_company, auth_client):
    """§11.9: provider-и қалбакии «истеҳсолӣ» нест — ``is_demo`` дар ҷавоб намоён."""
    company, owner, _m = make_company()

    response = auth_client(owner, company).get(f"{PAYMENTS_URL}providers/")
    assert response.status_code == 200
    codes = {item["code"]: item for item in response.json()}
    assert set(codes) == {"manual"}
    assert codes["manual"]["is_demo"] is True


# =============================================================================
# 3. Ҳисобномаи такрории даврӣ (§32)
# =============================================================================
@pytest.mark.django_db
def test_recurring_invoice_task_is_idempotent(seeded_plans, make_company):
    """Task ду бор → ЯК ҳисобнома (маҳдудияти ``uq_billing_invoice_period``)."""
    company, _owner, _m = make_company()
    subscription = attach_plan(company, "starter")
    now = timezone.now()
    subscription.current_period_start = now - dt.timedelta(days=30)
    subscription.current_period_end = now - dt.timedelta(hours=1)
    subscription.save()

    tasks_billing.generate_recurring_invoices(now=now)
    after_first = BillingInvoice.objects.filter(company=company).count()
    tasks_billing.generate_recurring_invoices(now=now)

    assert after_first == 1
    assert BillingInvoice.objects.filter(company=company).count() == 1


@pytest.mark.django_db
def test_recurring_invoice_skips_a_pending_cancellation(seeded_plans, make_company):
    """Обунаи бекоршаванда ҳисобномаи нав НАМЕГИРАД — вагарна аз ӯ беҳуда пул металабидем."""
    company, _owner, _m = make_company()
    subscription = attach_plan(company, "starter")
    now = timezone.now()
    subscription.current_period_end = now - dt.timedelta(hours=1)
    subscription.cancel_at_period_end = True
    subscription.save()

    tasks_billing.generate_recurring_invoices(now=now)

    assert BillingInvoice.objects.filter(company=company).count() == 0


# =============================================================================
# 4. §33 — ВАҚТИ МАҲАЛЛИИ ШИРКАТ (хатари асосии фаза)
# =============================================================================
@pytest.mark.django_db
def test_company_localdate_differs_between_timezones(make_company):
    """Ёридиҳанда: ҳамон лаҳза — ду рӯзи гуногун."""
    east, _o1, _m1 = make_company(name="East LLC", slug="east-llc")
    west, _o2, _m2 = make_company(name="West LLC", slug="west-llc")
    east.timezone = "Asia/Dushanbe"  # UTC+5
    east.save(update_fields=["timezone"])
    west.timezone = "UTC"
    west.save(update_fields=["timezone"])

    moment = dt.datetime(2026, 8, 12, 20, 0, tzinfo=dt.UTC)
    assert company_localdate(west, moment) == dt.date(2026, 8, 12)
    assert company_localdate(east, moment) == dt.date(2026, 8, 13)


@pytest.mark.django_db
def test_trial_expiry_uses_the_company_local_day(seeded_plans, make_company):
    """ДУ ширкат, ЯК лаҳзаи ``trial_ends_at`` — вале рӯзи маҳаллӣ фарқ мекунад.

    ``trial_ends_at = 2026-08-12 20:00 UTC``:

    * барои ширкати ``UTC`` ин рӯзи маҳаллии **12-ум** аст;
    * барои ширкати ``Asia/Dushanbe`` (UTC+5) — рӯзи маҳаллии **13-ум**.

    Иҷрои задача дар ``2026-08-13 02:00 UTC``:

    * ``UTC``: имрӯз 13-ум > 12-ум → trial ТАМОМ;
    * ``Dushanbe``: имрӯз 13-ум == 13-ум → рӯзи охирин ҲАНӮЗ давом дорад.

    Бо ``timezone.localdate()``-и хом ҳарду ба як натиҷа мерафтанд ва ширкати
    дуюм як рӯзи пардохтаашро гум мекард.
    """
    east, _o1, _m1 = make_company(name="Dushanbe LLC", slug="dushanbe-llc")
    west, _o2, _m2 = make_company(name="Utc LLC", slug="utc-llc")
    east.timezone = "Asia/Dushanbe"
    east.save(update_fields=["timezone"])
    west.timezone = "UTC"
    west.save(update_fields=["timezone"])

    trial_end = dt.datetime(2026, 8, 12, 20, 0, tzinfo=dt.UTC)
    for company in (east, west):
        subscription = attach_plan(company, "starter", status=Subscription.Status.TRIAL)
        subscription.trial_ends_at = trial_end
        subscription.save(update_fields=["trial_ends_at"])

    tasks_billing.expire_trials(now=dt.datetime(2026, 8, 13, 2, 0, tzinfo=dt.UTC))

    assert Subscription.objects.get(company=west).status == Subscription.Status.EXPIRED
    assert Subscription.objects.get(company=east).status == Subscription.Status.TRIAL


# =============================================================================
# 5. Огоҳиномаҳо (11.20) — дедупликатсия
# =============================================================================
@pytest.mark.django_db
def test_limit_notifications_are_sent_once_per_day(
    seeded_plans, make_company, django_capture_on_commit_callbacks
):
    """80% ва 100% ҳар кадом ЯК бор дар як рӯз — ду иҷро паёми дуюм намедиҳад."""
    from apps.notifications.models import Notification
    from apps.projects.models import Project

    company, _owner, _m = make_company()
    subscription = attach_plan(company, "starter")
    subscription.limits = {"projects": 2}
    subscription.save(update_fields=["limits"])
    for index in range(2):
        Project.objects.create(company=company, name=f"Л{index}", code=f"L{index}")

    with django_capture_on_commit_callbacks(execute=True):
        tasks_billing.capture_usage_snapshots()
    first = Notification.all_objects.filter(company=company, type=saas_notify.LIMIT_100).count()

    with django_capture_on_commit_callbacks(execute=True):
        tasks_billing.capture_usage_snapshots()
    second = Notification.all_objects.filter(company=company, type=saas_notify.LIMIT_100).count()

    assert first >= 1
    assert second == first


@pytest.mark.django_db
def test_eighty_percent_threshold_fires_before_the_limit_is_full(
    seeded_plans, make_company, django_capture_on_commit_callbacks
):
    from apps.notifications.models import Notification
    from apps.projects.models import Project

    company, _owner, _m = make_company()
    subscription = attach_plan(company, "starter")
    subscription.limits = {"projects": 5}
    subscription.save(update_fields=["limits"])
    for index in range(4):  # 80%
        Project.objects.create(company=company, name=f"Л{index}", code=f"L{index}")

    with django_capture_on_commit_callbacks(execute=True):
        tasks_billing.capture_usage_snapshots()

    assert Notification.all_objects.filter(company=company, type=saas_notify.LIMIT_80).exists()
    assert not Notification.all_objects.filter(company=company, type=saas_notify.LIMIT_100).exists()


@pytest.mark.django_db
def test_invoice_issued_notification_is_deduplicated(
    seeded_plans, make_company, django_capture_on_commit_callbacks
):
    from apps.notifications.models import Notification

    company, _owner, _m = make_company()
    with django_capture_on_commit_callbacks(execute=True):
        invoice = make_invoice(company)
    with django_capture_on_commit_callbacks(execute=True):
        services_billing.issue_invoice(invoice)  # такрор — no-op

    assert (
        Notification.all_objects.filter(company=company, type=saas_notify.INVOICE_ISSUED).count()
        == 1
    )


# =============================================================================
# 6. Email (11.21)
# =============================================================================
def test_every_declared_template_renders():
    """Ҳашт қолаби §11.21 ҳама мавҷуданд ва бе истисно render мешаванд.

    *** ЧАРО ``==`` БА ``<=`` ИВАЗ ШУД (Phase 16) ***

    Ин тағйири ҚАСДОНАИ рафтор аст. Реестр аз Phase 14 боз МУШТАРАК аст
    (``apps/notifications/templates.py``) ва акнун қолаби кории
    ``portal.announcement``-ро низ дар бар мегирад. Баробарии ДАҚИҚ ин ҷо
    даъвои нодурустро тасдиқ мекард: «реестр танҳо мактубҳои биллинг дорад» —
    ва маҳз ҳамон қулф сабаб шуд, ки то Phase 16 ягон қолаби маркетингӣ дар
    маҳсулот пайдо шуда наметавонист.

    Даъвои воқеии ин файл дигар аст ва пурра нигоҳ дошта шудааст: ҳашт мактуби
    биллинг МАВҶУДАНД ва ҳар яке render мешавад. Пуррагии реестр ва
    транзаксионӣ будани ҳамин ҳашт дар
    ``tests/test_notifications_channels.py`` баста мешаванд — он ҷои дурусти
    ин даъво аст, зеро реестр он ҷо зиндагӣ мекунад.
    """
    assert set(services_email.KNOWN_TEMPLATES) >= {
        "welcome",
        "verify_email",
        "invoice_issued",
        "payment_received",
        "payment_failed",
        "trial_ending",
        "subscription_cancelled",
        "company_suspended",
    }
    for code in services_email.KNOWN_TEMPLATES:
        subject, body = services_email.render_email(code, {})
        assert subject and body


def test_missing_context_key_does_not_raise():
    """Калиди фаромӯшшуда мактубро НАМЕКУШАД — ниг. ``_SafeContext``."""
    subject, body = services_email.render_email("invoice_issued", {})
    assert "—" in body
    assert subject


@pytest.mark.django_db
def test_invoice_email_goes_to_the_billing_contact(
    seeded_plans, make_company, django_capture_on_commit_callbacks
):
    from django.core import mail

    company, _owner, _m = make_company()
    services_billing.upsert_profile(company, billing_email="buh@example.com", legal_name="ҶДММ")

    with django_capture_on_commit_callbacks(execute=True):
        make_invoice(company)

    assert any("buh@example.com" in message.to for message in mail.outbox)


# =============================================================================
# 7. Изолятсияи tenant ва дарвозаи иҷозат
# =============================================================================
@pytest.mark.django_db
def test_another_tenants_invoice_is_404(seeded_plans, make_company, auth_client):
    mine, owner, _m = make_company(name="Mine LLC", slug="mine-llc")
    theirs, _o2, _m2 = make_company(name="Theirs LLC", slug="theirs-llc")
    foreign = make_invoice(theirs)

    response = auth_client(owner, mine).get(f"{INVOICES_URL}{foreign.pk}/")
    assert response.status_code == 404

    listing = auth_client(owner, mine).get(INVOICES_URL)
    numbers = {row["number"] for row in listing.json()["results"]}
    assert foreign.number not in numbers


@pytest.mark.django_db
def test_billing_view_cannot_change_the_profile(seeded_plans, make_company, make_user, auth_client):
    """``billing.view`` БЕ ``billing.manage`` → хониш ОК, навиштан 403."""
    from apps.memberships.models import Membership, MemberType

    company, _owner, _m = make_company()
    services_billing.upsert_profile(company, legal_name="ҶДММ Аввал")
    viewer = make_user()
    membership = Membership.objects.create(
        company=company, user=viewer, status=Membership.Status.ACTIVE, member_type=MemberType.STAFF
    )
    grant(membership, "billing.view")
    client = auth_client(viewer, company)

    assert client.get(PROFILE_URL).status_code == 200

    response = client.put(PROFILE_URL, {"legal_name": "Дигар"}, format="json")
    assert response.status_code == 403
    assert error_code(response) == "permission_denied"
    assert BillingProfile.objects.get(company=company).legal_name == "ҶДММ Аввал"


@pytest.mark.django_db
def test_billing_manage_can_write_the_profile(seeded_plans, make_company, auth_client):
    company, owner, _m = make_company()

    response = auth_client(owner, company).put(
        PROFILE_URL,
        {"legal_name": "ҶДММ Сохтмон", "billing_email": "b@example.com", "currency": "USD"},
        format="json",
    )
    assert response.status_code == 200
    assert response.json()["currency"] == "USD"
    assert BillingProfile.objects.filter(company=company).count() == 1


@pytest.mark.django_db
def test_missing_profile_is_reported_with_its_own_code(seeded_plans, make_company, auth_client):
    company, owner, _m = make_company()

    response = auth_client(owner, company).get(PROFILE_URL)
    assert response.status_code == 422
    assert error_code(response) == "billing_profile_required"


@pytest.mark.django_db
def test_invoice_download_returns_printable_html(seeded_plans, make_company, auth_client):
    """Қарори Phase 9 такрор мешавад: HTML барои чоп, PDF СОХТА НАШУД."""
    company, owner, _m = make_company()
    invoice = make_invoice(company)

    response = auth_client(owner, company).get(f"{INVOICES_URL}{invoice.pk}/download/")
    assert response.status_code == 200
    assert response["Content-Type"].startswith("text/html")
    body = response.content.decode("utf-8")
    assert invoice.number in body
    assert "@media print" in body


@pytest.mark.django_db
def test_invoices_are_read_only_over_the_api(seeded_plans, make_company, auth_client):
    """Ҳисобнома ҳуҷҷати МОСТ — муштарӣ онро намесозад ва тағйир намедиҳад."""
    company, owner, _m = make_company()

    response = auth_client(owner, company).post(INVOICES_URL, {}, format="json")
    assert response.status_code in (403, 405)


# =============================================================================
# 8. Реестри кодҳои хато — ҳар код дар СЕ ҷой
# =============================================================================
def test_new_error_codes_exist_in_all_three_places():
    """``ErrorCode`` + ``DEFAULT_HTTP_STATUS`` + синфи ``AppError``."""
    expected = {
        ErrorCode.BILLING_PROFILE_REQUIRED: (422, err.BillingProfileRequired),
        ErrorCode.BILLING_INVOICE_NOT_FOUND: (404, err.BillingInvoiceNotFound),
        ErrorCode.BILLING_INVOICE_ALREADY_PAID: (409, err.BillingInvoiceAlreadyPaid),
        ErrorCode.BILLING_INVOICE_NOT_PAYABLE: (422, err.BillingInvoiceNotPayable),
        ErrorCode.BILLING_PAYMENT_ALREADY_PROCESSED: (409, err.BillingPaymentAlreadyProcessed),
        ErrorCode.BILLING_PAYMENT_PROVIDER_UNKNOWN: (422, err.BillingPaymentProviderUnknown),
        ErrorCode.BILLING_WEBHOOK_SIGNATURE_INVALID: (400, err.BillingWebhookSignatureInvalid),
        ErrorCode.SUPPORT_SESSION_REASON_REQUIRED: (422, err.SupportSessionReasonRequired),
        ErrorCode.SUPPORT_SESSION_TTL_INVALID: (422, err.SupportSessionTtlInvalid),
        ErrorCode.BILLING_CURRENCY_MISMATCH: (422, err.BillingCurrencyMismatch),
    }
    for code, (status, cls) in expected.items():
        assert DEFAULT_HTTP_STATUS[code] == status, code
        assert cls.code == code
        assert cls().http_status == status, cls.__name__


def test_platform_billing_codes_do_not_shadow_the_procurement_ones():
    """§10: ду домени ҳисобнома — ду коди ҶУДО, на як коди муштарак."""
    assert ErrorCode.INVOICE_ALREADY_PAID != ErrorCode.BILLING_INVOICE_ALREADY_PAID
    assert DEFAULT_HTTP_STATUS[ErrorCode.INVOICE_ALREADY_PAID] == 422
    assert DEFAULT_HTTP_STATUS[ErrorCode.BILLING_INVOICE_ALREADY_PAID] == 409


# =============================================================================
# 9. Занҷири қарз
# =============================================================================
@pytest.mark.django_db
def test_past_due_chain_advances_one_step_per_run(seeded_plans, make_company):
    """active → past_due → grace_period — ЯК зина дар як иҷро."""
    company, _owner, _m = make_company()
    subscription = attach_plan(company, "starter")
    now = timezone.now()
    invoice = make_invoice(company, subscription=subscription)
    invoice.due_date = timezone.localdate(now) - dt.timedelta(days=3)
    invoice.save(update_fields=["due_date"])

    tasks_billing.process_past_due(now=now)
    subscription.refresh_from_db()
    invoice.refresh_from_db()
    assert invoice.status == InvoiceStatus.PAST_DUE
    assert subscription.status == Subscription.Status.PAST_DUE

    tasks_billing.process_past_due(now=now)
    subscription.refresh_from_db()
    assert subscription.status == Subscription.Status.GRACE_PERIOD
    assert subscription.grace_until is not None

    tasks_billing.process_past_due(now=subscription.grace_until + dt.timedelta(minutes=1))
    subscription.refresh_from_db()
    assert subscription.status == Subscription.Status.SUSPENDED


@pytest.mark.django_db
def test_payment_failure_records_the_reason_and_keeps_the_invoice_open(seeded_plans, make_company):
    company, _owner, _m = make_company()
    invoice = make_invoice(company)

    services_billing.record_payment(
        company,
        invoice=invoice,
        external_id="p-failed",
        amount=invoice.total,
        status=PaymentStatus.FAILED,
        failure_reason="маблағи нокифоя",
    )
    invoice.refresh_from_db()
    # Пардохти НОКОМ ба ``amount_paid`` дохил намешавад.
    assert invoice.amount_paid == Decimal("0.00")
    assert invoice.status == InvoiceStatus.OPEN
    assert BillingPayment.objects.get(external_id="p-failed").status == PaymentStatus.FAILED


@pytest.mark.django_db
def test_duplicate_external_id_is_rejected_at_the_service_layer(seeded_plans, make_company):
    company, _owner, _m = make_company()
    invoice = make_invoice(company)
    services_billing.record_payment(company, invoice=invoice, external_id="dup-1", amount="10.00")

    with pytest.raises(err.BillingPaymentAlreadyProcessed):
        services_billing.record_payment(
            company, invoice=invoice, external_id="dup-1", amount="10.00"
        )


# =============================================================================
# 10. W2-D — ДАРВОЗАИ ПУЛ ДАР РОҲИ WEBHOOK
#
# Се сӯрохи, ки ҳамаашон ба ЯК ҷумла мерасанд: то ин мавҷ ``verify_payment``
# ба ``amount``/``currency``-и ФИРИСТАНДА комилан бовар мекард. Ҳодисаи
# имзошуда бо ``{"amount": "999999.00"}`` ҳисобномаи ҳар ширкатро ``paid``
# мекард, асъори ``EUR`` ва ``USD`` дар ``Sum``-и ягона меомехтанд, ва
# ``{"amount": "abc"}`` ба ``500`` мебаромад — сатри ҳодиса бо ``result=''``
# АБАДӢ коркарднашуда мемонд ва пул хомӯшона гум мешуд.
# =============================================================================
@override_settings(BILLING_WEBHOOK_SECRET=WEBHOOK_SECRET)
@pytest.mark.django_db
def test_webhook_with_a_wrong_amount_records_no_payment(seeded_plans, make_company, api):
    """``amount != amount_due`` → ҳеҷ пардохт, натиҷаи НОМДОР дар журнал."""
    company, _owner, _m = make_company()
    invoice = make_invoice(company)

    response = signed_post(
        api,
        {
            "external_id": "evt-amount-mismatch",
            "invoice_number": invoice.number,
            "amount": "999999.00",
            "currency": invoice.currency,
        },
    )

    # 200-и ором: provider ҳар 4xx-ро АБАДӢ такрор мекунад.
    assert response.status_code == 200
    assert response.json()["status"] == "amount_mismatch"
    assert BillingPayment.objects.count() == 0
    invoice.refresh_from_db()
    assert invoice.status == InvoiceStatus.OPEN
    assert invoice.amount_paid == Decimal("0.00")
    # Оператор сабабро дар журнал мебинад — ҳодиса КОРКАРДШУДА ҳисоб мешавад.
    event = BillingWebhookEvent.objects.get(external_id="evt-amount-mismatch")
    assert event.result == "amount_mismatch"
    assert event.processed_at is not None


@override_settings(BILLING_WEBHOOK_SECRET=WEBHOOK_SECRET)
@pytest.mark.django_db
def test_webhook_with_a_foreign_currency_records_no_payment(seeded_plans, make_company, api):
    """``1490.00 USD`` ба ҳисобномаи ``TJS`` — рақам якхела, пул НЕ."""
    company, _owner, _m = make_company()
    invoice = make_invoice(company)
    assert invoice.currency == "TJS"

    response = signed_post(
        api,
        {
            "external_id": "evt-currency-mismatch",
            "invoice_number": invoice.number,
            "amount": str(invoice.amount_due),
            "currency": "USD",
        },
    )

    assert response.status_code == 200
    assert response.json()["status"] == "currency_mismatch"
    assert BillingPayment.objects.count() == 0
    invoice.refresh_from_db()
    assert invoice.status == InvoiceStatus.OPEN


@override_settings(BILLING_WEBHOOK_SECRET=WEBHOOK_SECRET)
@pytest.mark.django_db
@pytest.mark.parametrize(
    ("label", "amount"),
    [
        ("text", "abc"),
        ("overflow", "1e400"),
        ("dict", {"a": 1}),
        ("list", [1]),
        # ``NaN`` аз ``Decimal`` МЕГУЗАШТ ва танҳо дар қабати база меафтод.
        ("nan", "NaN"),
        # ``1e-400`` хомӯшона ``0.00`` мешавад — ин ҳам пардохти воқеӣ НЕСТ.
        ("underflow", "1e-400"),
    ],
)
def test_webhook_with_a_broken_amount_is_never_500(seeded_plans, make_company, api, label, amount):
    """Ҳеҷ қимати вайрон набояд 500 диҳад ва ҳеҷ пул набояд гум шавад."""
    company, _owner, _m = make_company()
    invoice = make_invoice(company)
    external_id = f"evt-broken-{label}"

    response = signed_post(
        api,
        {
            "external_id": external_id,
            "invoice_number": invoice.number,
            "amount": amount,
            "currency": invoice.currency,
        },
    )

    assert response.status_code == 200, response.content
    assert response.json()["status"] in ("invalid_amount", "amount_mismatch")
    assert BillingPayment.objects.count() == 0
    invoice.refresh_from_db()
    assert invoice.status == InvoiceStatus.OPEN
    # Доми аслӣ: ҳодиса бе ``result``/``processed_at`` абадӣ овезон мемонд.
    event = BillingWebhookEvent.objects.get(external_id=external_id)
    assert event.result != ""
    assert event.processed_at is not None


@override_settings(BILLING_WEBHOOK_SECRET=WEBHOOK_SECRET)
@pytest.mark.django_db
def test_webhook_pays_the_remaining_balance_not_the_total(seeded_plans, make_company, api):
    """Роҳи МУВАФФАҚ: муқоиса ба ``amount_due`` меравад, на ба ``total``."""
    company, _owner, _m = make_company()
    invoice = make_invoice(company)
    services_billing.record_payment(
        company, invoice=invoice, external_id="part-1", amount="90.00", currency="TJS"
    )
    invoice.refresh_from_db()
    assert invoice.amount_due == Decimal("500.00")

    response = signed_post(
        api,
        {
            "external_id": "evt-remainder",
            "invoice_number": invoice.number,
            "amount": "500.00",
            "currency": "TJS",
        },
    )

    assert response.status_code == 200
    assert response.json()["status"] == "paid"
    invoice.refresh_from_db()
    assert invoice.status == InvoiceStatus.PAID
    assert invoice.amount_paid == Decimal("590.00")


@pytest.mark.parametrize("value", ["NaN", "sNaN", "Infinity", "-Infinity"])
def test_to_money_rejects_non_finite_values(value):
    """``NaN`` пештар ХОМӮШОНА бармегашт ва ҳар муқоисаро дурӯғ мекард."""
    from apps.common.utils.money import to_money

    with pytest.raises((ArithmeticError, ValueError)):
        to_money(value)


@pytest.mark.parametrize(
    ("raw", "expected"),
    [("1490", Decimal("1490.00")), ("0.005", Decimal("0.01")), (Decimal("-3.14159"), None)],
)
def test_to_money_still_quantizes_normal_values(raw, expected):
    """Регрессия: дарвозаи нав роҳи ОДДИРО тағйир намедиҳад."""
    from apps.common.utils.money import to_money

    result = to_money(raw)
    assert result == (expected if expected is not None else Decimal("-3.14"))
    assert result.as_tuple().exponent == -2


@pytest.mark.django_db
def test_record_payment_rejects_a_currency_that_does_not_match_the_invoice(
    seeded_plans, make_company
):
    company, _owner, _m = make_company()
    invoice = make_invoice(company)

    with pytest.raises(err.BillingCurrencyMismatch) as caught:
        services_billing.record_payment(
            company, invoice=invoice, external_id="cur-1", amount=invoice.total, currency="USD"
        )
    assert caught.value.http_status == 422
    assert BillingPayment.objects.count() == 0


@pytest.mark.django_db
def test_record_payment_rejects_an_unknown_currency(seeded_plans, make_company):
    """``ZZZ`` ҳатто бе ҳисобнома сатр намесозад."""
    company, _owner, _m = make_company()

    with pytest.raises(err.BillingCurrencyMismatch):
        services_billing.record_payment(
            company, invoice=None, external_id="cur-2", amount="10.00", currency="ZZZ"
        )
    assert BillingPayment.objects.count() == 0


@pytest.mark.django_db
def test_recalculate_does_not_sum_payments_of_another_currency(seeded_plans, make_company):
    """Ҳимояи ДУЮМ: сатри асъори бегона (маълумоти кӯҳна) ба ҷамъ намеравад."""
    company, _owner, _m = make_company()
    invoice = make_invoice(company)

    # Ин сатрҳо аз паси сервис сохта мешаванд — маҳз ҳамон ҳолати «то дарвоза».
    for index, currency in enumerate(("USD", "EUR")):
        BillingPayment.objects.create(
            company=company,
            invoice=invoice,
            provider="manual",
            external_id=f"legacy-{index}",
            amount=Decimal("295.00"),
            currency=currency,
            status=PaymentStatus.SUCCEEDED,
            received_at=timezone.now(),
        )

    services_billing.recalculate_invoice_paid(invoice)
    invoice.refresh_from_db()
    assert invoice.amount_paid == Decimal("0.00")
    assert invoice.status == InvoiceStatus.OPEN


@pytest.mark.django_db
def test_customer_declaration_still_works(seeded_plans, make_company):
    """Регрессия: роҳи МУШТАРӢ асъорро аз ҳисобнома мегирад ва бояд гузарад."""
    company, _owner, _m = make_company()
    invoice = make_invoice(company)

    payment = services_billing.declare_payment(
        company, invoice=invoice, amount="590.00", reference="боҷ-№1"
    )
    assert payment.status == PaymentStatus.PENDING
    assert payment.currency == invoice.currency

    services_billing.confirm_payment(payment)
    invoice.refresh_from_db()
    assert invoice.status == InvoiceStatus.PAID


@pytest.mark.django_db
def test_plan_catalog_still_public_after_billing_routes_are_mounted(api):
    """Регресси маршрут: router-и ``billing/`` набояд роҳи оммавиро бипӯшонад."""
    call_command("seed_plans")
    assert api.get("/api/v1/plans/").status_code == 200
    assert Plan.objects.filter(is_public=True).exists()
