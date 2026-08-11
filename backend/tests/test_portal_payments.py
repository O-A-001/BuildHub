"""Phase 9.5 — пардохт, тақсимот, расид ва далели пардохт.

Диққати ин файл (§98):

1. **Танҳо ``confirmed`` ба тавозун таъсир мекунад**, ва тавозунро СЕРВЕР
   медиҳад — на frontend.
2. **``Σ(allocations) == amount``**, барзиёдпардохт 422-и фаҳмо медиҳад
   (``INSTALLMENT_OVERPAYMENT``), на 500-и база.
3. **Сторно тавозунро аз нав мешуморад** ва такрори он 409 медиҳад;
   тасдиқи такрорӣ низ манъ аст.
"""

from __future__ import annotations

import datetime as dt
import uuid
from decimal import Decimal

import pytest

from apps.common import exceptions as err
from apps.crm.models import CRMContact
from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.portal import (
    services_customer,
    services_installment,
    services_payment,
    services_property,
)
from apps.portal.models_installment import InstallmentItemStatus, InstallmentScheduleItem
from apps.portal.models_payment import (
    CustomerPayment,
    CustomerPaymentStatus,
    CustomerReceipt,
    PaymentProofStatus,
)
from apps.projects.models import Project
from apps.properties.models import Building, Floor, Unit

pytestmark = [pytest.mark.django_db, pytest.mark.security]

STAFF_PAYMENTS = "/api/v1/customers/payments/"
STAFF_PROOFS = "/api/v1/customers/payment-proofs/"
PORTAL_ACTIVATE = "/api/v1/portal/auth/activate/"
PORTAL_PAYMENTS = "/api/v1/portal/payments/"
PORTAL_PROOFS = "/api/v1/portal/payment-proofs/"
PORTAL_BALANCE = "/api/v1/portal/balance/"
PASSWORD = "Str0ng-Passw0rd!"


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    from django.core.cache import cache as django_cache

    django_cache.clear()
    yield
    django_cache.clear()


# --- ёрирасонҳо ---------------------------------------------------------------
def _staff(company, user, role="director"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _unit(company, *, number="12"):
    project = Project.objects.create(company=company, name="Лоиҳа", code=f"P{number}")
    building = Building.objects.create(
        company=company, project=project, name="Бинои A", code=f"B{number}", address="Душанбе"
    )
    floor = Floor.objects.create(company=company, building=building, number=3, label="3")
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        floor=floor,
        number=number,
        status=Unit.Status.BOOKED,
        rooms=2,
        floor_number=3,
        total_area=Decimal("64.50"),
        living_area=Decimal("40.00"),
        currency="TJS",
        base_price=Decimal("500000.00"),
        final_price=Decimal("500000.00"),
        current_price=Decimal("500000.00"),
    )


def _customer(company, actor, *, email, phone):
    contact = CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Ном",
        last_name="Насаб",
        display_name="Муштарӣ",
        email=email,
        primary_phone=phone,
    )
    return services_customer.create_customer(company=company, contact=contact, actor=actor)


def _activate(api, company, customer, actor):
    _invitation, raw = services_customer.invite_customer(customer=customer, actor=actor)
    resp = api.post(
        PORTAL_ACTIVATE,
        {"token": raw, "password": PASSWORD},
        format="json",
        HTTP_X_COMPANY_ID=str(company.id),
    )
    assert resp.status_code == 200, resp.content
    customer.refresh_from_db()
    return customer


def _portal_client(company, customer):
    from rest_framework.test import APIClient

    from apps.authentication import services as auth_services

    client = APIClient()
    access, _refresh, _session = auth_services.issue_tokens(customer.user, company=company)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    client.defaults["HTTP_X_COMPANY_ID"] = str(company.id)
    return client


def _file(company, uploaded_by=None):
    """Файли далели пардохт.

    ``uploaded_by`` пас аз ислоҳи Phase 9.8 ҲАТМИСТ, агар файл тавассути API-и
    портал васл шавад: ``services_upload.ensure_customer_file`` муаллифро
    месанҷад, то муштарӣ файли каси дигарро ҳамчун далели худ надиҳад.
    """
    return FileObject.objects.create(
        company=company,
        uploaded_by=uploaded_by,
        category="payment_proof",
        original_filename="receipt.png",
        object_key=f"companies/{company.id}/payment_proof/{uuid.uuid4()}",
        bucket="buildhub",
        content_type="image/png",
        size=1024,
        status=FileObject.Status.READY,
    )


def _setup(company, actor, *, number="12", total="100000.00", down="10000.00", count=3):
    """Муштарӣ + объект + нақшаи ФАЪОЛ бо ``count`` қисти баробар."""
    customer = _customer(
        company, actor, email=f"c{number}@example.com", phone=f"9924460061{number}"
    )
    link = services_property.link_property(
        company=company, customer=customer, unit=_unit(company, number=number), actor=actor
    )
    plan = services_installment.create_plan(
        company=company,
        customer=customer,
        property=link,
        total_amount=Decimal(total),
        down_payment=Decimal(down),
        actor=actor,
    )
    plan = services_installment.generate_schedule(
        plan=plan,
        count=count,
        first_due_date=dt.date.today() + dt.timedelta(days=30),
        expected_version=plan.row_version,
        actor=actor,
    )
    plan = services_installment.activate_plan(
        plan=plan, expected_version=plan.row_version, actor=actor
    )
    return customer, link, plan


def _items(company, plan):
    return list(
        InstallmentScheduleItem.objects.for_company(company).filter(plan=plan).order_by("sequence")
    )


# =============================================================================
# 1. Тақсимот ва баробарӣ
# =============================================================================
def test_allocation_total_must_equal_the_payment_amount(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    customer, link, plan = _setup(company, owner)
    first = _items(company, plan)[0]

    with pytest.raises(err.CustomerPaymentInvalid):
        services_payment.record_payment(
            company=company,
            customer=customer,
            amount=Decimal("30000.00"),
            payment_date=dt.date.today(),
            property=link,
            plan=plan,
            allocations=[{"item": first, "amount": Decimal("10000.00")}],
            actor=owner,
        )


def test_empty_allocation_is_a_prepayment_and_is_allowed(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    customer, link, plan = _setup(company, owner)
    payment = services_payment.record_payment(
        company=company,
        customer=customer,
        amount=Decimal("5000.00"),
        payment_date=dt.date.today(),
        property=link,
        plan=plan,
        actor=owner,
    )
    assert payment.status == CustomerPaymentStatus.PENDING
    assert services_payment.allocation_total(payment) == Decimal("0.00")


def test_auto_allocation_is_oldest_due_first(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    customer, link, plan = _setup(company, owner, count=3)
    items = _items(company, plan)
    # 90000 / 3 = 30000 ба ҳар сатр; 45000 -> сатри 1 пурра + нисфи сатри 2.
    payment = services_payment.record_payment(
        company=company,
        customer=customer,
        amount=Decimal("45000.00"),
        payment_date=dt.date.today(),
        property=link,
        plan=plan,
        auto_allocate=True,
        actor=owner,
    )
    rows = {str(row.item_id): row.amount for row in payment.allocations.all()}
    assert rows[str(items[0].pk)] == Decimal("30000.00")
    assert rows[str(items[1].pk)] == Decimal("15000.00")
    assert str(items[2].pk) not in rows
    assert services_payment.allocation_total(payment) == payment.amount


# =============================================================================
# 2. Танҳо ``confirmed`` ба тавозун таъсир мекунад
# =============================================================================
def test_pending_payment_does_not_touch_the_balance(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    customer, link, plan = _setup(company, owner)
    items = _items(company, plan)
    services_payment.record_payment(
        company=company,
        customer=customer,
        amount=Decimal("30000.00"),
        payment_date=dt.date.today(),
        property=link,
        plan=plan,
        allocations=[{"item": items[0], "amount": Decimal("30000.00")}],
        actor=owner,
    )
    items[0].refresh_from_db()
    assert items[0].paid_amount == Decimal("0.00")
    assert services_payment.customer_balance(customer)["outstanding"] == Decimal("90000.00")


def test_partial_payment_marks_the_item_partially_paid(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    customer, link, plan = _setup(company, owner)
    items = _items(company, plan)
    payment = services_payment.record_payment(
        company=company,
        customer=customer,
        amount=Decimal("12000.00"),
        payment_date=dt.date.today(),
        property=link,
        plan=plan,
        allocations=[{"item": items[0], "amount": Decimal("12000.00")}],
        actor=owner,
    )
    services_payment.confirm_payment(
        payment=payment, expected_version=payment.row_version, actor=owner
    )
    items[0].refresh_from_db()
    assert items[0].paid_amount == Decimal("12000.00")
    assert items[0].outstanding_amount == Decimal("18000.00")
    assert items[0].status == InstallmentItemStatus.PARTIALLY_PAID


def test_overpayment_of_an_item_is_a_clear_422(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    customer, link, plan = _setup(company, owner)
    items = _items(company, plan)
    payment = services_payment.record_payment(
        company=company,
        customer=customer,
        amount=Decimal("31000.00"),
        payment_date=dt.date.today(),
        property=link,
        plan=plan,
        allocations=[{"item": items[0], "amount": Decimal("31000.00")}],
        actor=owner,
    )
    with pytest.raises(err.InstallmentOverpayment):
        services_payment.confirm_payment(
            payment=payment, expected_version=payment.row_version, actor=owner
        )


def test_confirming_twice_is_rejected(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    customer, link, plan = _setup(company, owner)
    items = _items(company, plan)
    payment = services_payment.record_payment(
        company=company,
        customer=customer,
        amount=Decimal("30000.00"),
        payment_date=dt.date.today(),
        property=link,
        plan=plan,
        allocations=[{"item": items[0], "amount": Decimal("30000.00")}],
        actor=owner,
    )
    confirmed = services_payment.confirm_payment(
        payment=payment, expected_version=payment.row_version, actor=owner
    )
    with pytest.raises(err.Conflict):
        services_payment.confirm_payment(
            payment=confirmed, expected_version=confirmed.row_version, actor=owner
        )


def test_allocations_are_frozen_after_confirmation(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    customer, link, plan = _setup(company, owner)
    items = _items(company, plan)
    payment = services_payment.record_payment(
        company=company,
        customer=customer,
        amount=Decimal("30000.00"),
        payment_date=dt.date.today(),
        property=link,
        plan=plan,
        allocations=[{"item": items[0], "amount": Decimal("30000.00")}],
        actor=owner,
    )
    confirmed = services_payment.confirm_payment(
        payment=payment, expected_version=payment.row_version, actor=owner
    )
    with pytest.raises(err.Conflict):
        services_payment.set_allocations(
            payment=confirmed,
            rows=[{"item": items[1], "amount": Decimal("30000.00")}],
            expected_version=confirmed.row_version,
            actor=owner,
        )


# =============================================================================
# 3. Сторно
# =============================================================================
def test_reversal_recomputes_the_balance_and_cannot_repeat(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    customer, link, plan = _setup(company, owner)
    items = _items(company, plan)
    payment = services_payment.record_payment(
        company=company,
        customer=customer,
        amount=Decimal("30000.00"),
        payment_date=dt.date.today(),
        property=link,
        plan=plan,
        allocations=[{"item": items[0], "amount": Decimal("30000.00")}],
        actor=owner,
    )
    confirmed = services_payment.confirm_payment(
        payment=payment, expected_version=payment.row_version, actor=owner
    )
    items[0].refresh_from_db()
    assert items[0].status == InstallmentItemStatus.PAID
    assert services_payment.customer_balance(customer)["outstanding"] == Decimal("60000.00")

    # Сабаб ҲАТМӢ.
    with pytest.raises(err.ValidationError):
        services_payment.reverse_payment(
            payment=confirmed, reason="", expected_version=confirmed.row_version, actor=owner
        )

    reversed_row = services_payment.reverse_payment(
        payment=confirmed,
        reason="пул ба ҳисоби нодуруст афтод",
        expected_version=confirmed.row_version,
        actor=owner,
    )
    assert reversed_row.status == CustomerPaymentStatus.REVERSED
    assert reversed_row.reversed_by_id is not None
    mirror = CustomerPayment.objects.for_company(company).get(pk=reversed_row.reversed_by_id)
    # Ҳеҷ маблағи МАНФӢ — ҳолат манбаи ҳақиқат аст.
    assert mirror.amount == confirmed.amount
    assert mirror.status == CustomerPaymentStatus.REVERSED

    items[0].refresh_from_db()
    assert items[0].paid_amount == Decimal("0.00")
    assert items[0].status != InstallmentItemStatus.PAID
    assert services_payment.customer_balance(customer)["outstanding"] == Decimal("90000.00")

    with pytest.raises(err.CustomerPaymentAlreadyReversed):
        services_payment.reverse_payment(
            payment=reversed_row,
            reason="дубора",
            expected_version=reversed_row.row_version,
            actor=owner,
        )


def test_duplicate_reference_is_a_clear_conflict(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    customer, link, plan = _setup(company, owner)
    kwargs = {
        "company": company,
        "customer": customer,
        "amount": Decimal("1000.00"),
        "payment_date": dt.date.today(),
        "property": link,
        "plan": plan,
        "reference": "PP-2026-77",
        "actor": owner,
    }
    services_payment.record_payment(**kwargs)
    with pytest.raises(err.Conflict):
        services_payment.record_payment(**kwargs)


# =============================================================================
# 4. Расид
# =============================================================================
def test_receipt_is_issued_on_confirmation_and_is_frozen(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    customer, link, plan = _setup(company, owner)
    items = _items(company, plan)
    payment = services_payment.record_payment(
        company=company,
        customer=customer,
        amount=Decimal("30000.00"),
        payment_date=dt.date.today(),
        property=link,
        plan=plan,
        allocations=[{"item": items[0], "amount": Decimal("30000.00")}],
        actor=owner,
    )
    # То тасдиқ расид нест.
    with pytest.raises(err.CustomerPaymentInvalid):
        services_payment.issue_receipt(payment=payment, actor=owner)

    confirmed = services_payment.confirm_payment(
        payment=payment, expected_version=payment.row_version, actor=owner
    )
    receipt = CustomerReceipt.objects.for_company(company).get(payment=confirmed)
    assert receipt.receipt_number.startswith("RCP-")
    assert receipt.snapshot["amount"] == "30000.00"
    assert len(receipt.snapshot["allocations"]) == 1

    # Идемпотентӣ: даъвати такрорӣ ҳамон сатрро медиҳад.
    assert services_payment.issue_receipt(payment=confirmed, actor=owner).pk == receipt.pk

    document = services_payment.receipt_document(receipt)
    # Ҳуҷҷат ФИСКАЛӢ НЕСТ ва ҳеҷ гоҳ чунин намояд.
    assert document["is_fiscal"] is False


# =============================================================================
# 5. Тавозун ва сарҳади муштарӣ
# =============================================================================
def test_balance_comes_from_the_server(api, make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    alice = _activate(
        api, company, _customer(company, owner, email="a@example.com", phone="992446006161"), owner
    )
    link = services_property.link_property(
        company=company, customer=alice, unit=_unit(company, number="55"), actor=owner
    )
    plan = services_installment.create_plan(
        company=company,
        customer=alice,
        property=link,
        total_amount=Decimal("100000.00"),
        down_payment=Decimal("10000.00"),
        actor=owner,
    )
    plan = services_installment.generate_schedule(
        plan=plan,
        count=3,
        first_due_date=dt.date.today() + dt.timedelta(days=30),
        expected_version=plan.row_version,
        actor=owner,
    )
    plan = services_installment.activate_plan(
        plan=plan, expected_version=plan.row_version, actor=owner
    )
    items = _items(company, plan)
    payment = services_payment.record_payment(
        company=company,
        customer=alice,
        amount=Decimal("30000.00"),
        payment_date=dt.date.today(),
        property=link,
        plan=plan,
        allocations=[{"item": items[0], "amount": Decimal("30000.00")}],
        actor=owner,
    )
    services_payment.confirm_payment(
        payment=payment, expected_version=payment.row_version, actor=owner
    )

    body = _portal_client(company, alice).get(PORTAL_BALANCE).json()
    assert body["down_payment"] == "10000.00"
    assert body["paid"] == "30000.00"
    assert body["outstanding"] == "60000.00"
    assert body["overdue"] == "0.00"
    assert body["next_due_date"] is not None
    assert body["next_due_amount"] == "30000.00"


def test_customer_sees_only_their_own_payments_and_receipt(api, make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    alice = _activate(
        api, company, _customer(company, owner, email="a@example.com", phone="992446006161"), owner
    )
    link = services_property.link_property(
        company=company, customer=alice, unit=_unit(company, number="55"), actor=owner
    )
    mine = services_payment.record_payment(
        company=company,
        customer=alice,
        amount=Decimal("1000.00"),
        payment_date=dt.date.today(),
        property=link,
        reference="SECRET-REF-0001",
        notes="ёддошти дохилӣ",
        actor=owner,
    )
    bob, bob_link, _bob_plan = _setup(company, owner, number="77")
    theirs = services_payment.record_payment(
        company=company,
        customer=bob,
        amount=Decimal("2000.00"),
        payment_date=dt.date.today(),
        property=bob_link,
        actor=owner,
    )

    client = _portal_client(company, alice)
    rows = client.get(PORTAL_PAYMENTS).json()["results"]
    assert [row["id"] for row in rows] == [str(mine.id)]
    # ``reference``/``notes`` ба муштарӣ НАМЕРАВАНД.
    assert not {"reference", "notes", "customer", "confirmed_by"} & set(rows[0])

    # Пардохти муштарии ДИГАР -> 404.
    assert client.get(f"{PORTAL_PAYMENTS}{theirs.id}/").status_code == 404
    assert client.get(f"{PORTAL_PAYMENTS}{theirs.id}/receipt/").status_code == 404
    # Пардохти ХУДИ ӯ ҳанӯз тасдиқ нашуд — расид нест.
    assert client.get(f"{PORTAL_PAYMENTS}{mine.id}/receipt/").status_code == 404

    confirmed = services_payment.confirm_payment(
        payment=mine, expected_version=mine.row_version, actor=owner
    )
    body = client.get(f"{PORTAL_PAYMENTS}{confirmed.id}/receipt/")
    assert body.status_code == 200, body.content
    assert body.json()["is_fiscal"] is False


# =============================================================================
# 6. Далели пардохт
# =============================================================================
def test_customer_uploads_a_proof_and_staff_reviews_it(api, make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    alice = _activate(
        api, company, _customer(company, owner, email="a@example.com", phone="992446006161"), owner
    )
    link = services_property.link_property(
        company=company, customer=alice, unit=_unit(company, number="55"), actor=owner
    )
    client = _portal_client(company, alice)

    created = client.post(
        PORTAL_PROOFS,
        {
            "file": str(_file(company, alice.user).id),
            "amount_claimed": "15000.00",
            "paid_at_claimed": dt.date.today().isoformat(),
            "property": str(link.id),
        },
        format="json",
    )
    assert created.status_code == 201, created.content
    proof_id = created.json()["id"]
    assert created.json()["status"] == PaymentProofStatus.SUBMITTED
    # Муштарӣ ҳолатро таъин карда наметавонад.
    assert "created_payment" not in created.json()

    staff = auth_client(owner, company)
    detail = staff.get(f"{STAFF_PROOFS}{proof_id}/")
    assert detail.status_code == 200, detail.content

    reviewed = staff.post(
        f"{STAFF_PROOFS}{proof_id}/review/",
        {
            "decision": PaymentProofStatus.ACCEPTED,
            "review_note": "выписка мувофиқ аст",
            "create_payment": True,
            "expected_version": detail.json()["row_version"],
        },
        format="json",
    )
    assert reviewed.status_code == 200, reviewed.content
    body = reviewed.json()
    assert body["status"] == PaymentProofStatus.ACCEPTED
    assert body["created_payment"] is not None

    # ТАСДИҚИ МОЛИЯВИИ ХУДКОР НЕСТ: пардохти нав ``pending`` аст.
    payment = CustomerPayment.objects.for_company(company).get(pk=body["created_payment"])
    assert payment.status == CustomerPaymentStatus.PENDING


def test_proof_of_another_customer_is_a_404(api, make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    alice = _activate(
        api, company, _customer(company, owner, email="a@example.com", phone="992446006161"), owner
    )
    bob = _customer(company, owner, email="b@example.com", phone="992446006162")
    theirs = services_payment.submit_proof(
        company=company,
        customer=bob,
        file=_file(company),
        amount_claimed=Decimal("100.00"),
        paid_at_claimed=dt.date.today(),
        actor=owner,
    )
    client = _portal_client(company, alice)
    assert client.get(f"{PORTAL_PROOFS}{theirs.id}/").status_code == 404
    assert client.get(PORTAL_PROOFS).json()["results"] == []


def test_rejecting_a_proof_requires_a_note(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    alice = _customer(company, owner, email="a@example.com", phone="992446006161")
    proof = services_payment.submit_proof(
        company=company,
        customer=alice,
        file=_file(company),
        amount_claimed=Decimal("100.00"),
        paid_at_claimed=dt.date.today(),
        actor=owner,
    )
    with pytest.raises(err.ValidationError):
        services_payment.review_proof(
            proof=proof,
            decision=PaymentProofStatus.REJECTED,
            note="",
            expected_version=proof.row_version,
            actor=owner,
        )


# =============================================================================
# 7. Иҷозатҳо — тасдиқ ҶУДОСТ
# =============================================================================
def test_confirming_needs_its_own_permission(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    customer, link, plan = _setup(company, owner)
    items = _items(company, plan)
    payment = services_payment.record_payment(
        company=company,
        customer=customer,
        amount=Decimal("30000.00"),
        payment_date=dt.date.today(),
        property=link,
        plan=plan,
        allocations=[{"item": items[0], "amount": Decimal("30000.00")}],
        actor=owner,
    )

    agent = make_user("agent@example.com")
    _staff(company, agent, role="sales_agent")
    agent_client = auth_client(agent, company)
    assert (
        agent_client.post(
            f"{STAFF_PAYMENTS}{payment.id}/confirm/",
            {"expected_version": payment.row_version},
            format="json",
        ).status_code
        == 403
    )

    ok = auth_client(owner, company).post(
        f"{STAFF_PAYMENTS}{payment.id}/confirm/",
        {"expected_version": payment.row_version},
        format="json",
    )
    assert ok.status_code == 200, ok.content
    assert ok.json()["status"] == CustomerPaymentStatus.CONFIRMED


def test_reference_is_masked_without_the_sensitive_permission(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    customer, link, _plan = _setup(company, owner)
    payment = services_payment.record_payment(
        company=company,
        customer=customer,
        amount=Decimal("1000.00"),
        payment_date=dt.date.today(),
        property=link,
        reference="PP-2026-4321",
        actor=owner,
    )
    accountant = make_user("acc@example.com")
    _staff(company, accountant, role="accountant")

    masked = auth_client(accountant, company).get(f"{STAFF_PAYMENTS}{payment.id}/")
    assert masked.status_code == 200, masked.content
    assert masked.json()["reference"].endswith("4321")
    assert "PP-2026" not in masked.json()["reference"]
