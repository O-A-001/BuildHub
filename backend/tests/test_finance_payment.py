"""Phase 7.5 — пардохт: тақсим, сторно, идемпотентӣ ва маскинги реквизит.

*** ЧАРО ИН ҶО ``pytest.mark.urls`` НЕСТ (дарси Phase 4.5/5) ***

Тестҳо маҳз ``ROOT_URLCONF``-и ВОҚЕИРО мезананд — ҳамон wiring-и
``apps/common/api/urls_v1.py``, ки корбар мебинад.

*** ЧАРО ТЕСТИ ``caplog`` ҶУДО ҲАСТ ***

Маскинг дар ҷавоби API кофӣ НЕСТ: рақами супоришномаи бонкӣ метавонад аз
роҳи log ба файл барояд ва он ҷо ҳеҷ RBAC вуҷуд надорад.
``test_payment_reference_never_reaches_the_log`` маҳз ҳаминро исбот мекунад.
"""

from __future__ import annotations

import datetime as dt
import logging
from decimal import Decimal

import pytest

from apps.audit.models import AuditEvent
from apps.finance import services_costcodes
from apps.finance.models_foundation import FinancialPeriod
from apps.finance.models_invoice import PaymentAllocation, PaymentRecord, VendorInvoice
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.procurement.models_suppliers import Supplier
from apps.projects.models import Project

pytestmark = [pytest.mark.django_db]

INVOICES_URL = "/api/v1/finance/invoices/"
PAYMENTS_URL = "/api/v1/finance/payments/"
ALLOCATIONS_URL = "/api/v1/finance/payment-allocations/"

TODAY = dt.date(2026, 5, 4)
FULL_REFERENCE = "TJBANK-2026-9977001234"

_SEQ = {"n": 0}


def _tag() -> str:
    _SEQ["n"] += 1
    return f"{_SEQ['n']:04d}"


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role="accountant"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _assign_to_project(company, user, project, role="engineer"):
    """Таъиноти лоиҳа — БЕ он корбари лоиҳавӣ ҳеҷ сатрро НАМЕБИНАД.

    Пас аз ``ProjectScopedViewSetMixin`` (ниг.
    ``tests/test_finance_project_scope.py``) хониши молия ду қабат дорад:
    ширкат ВА лоиҳа. Муҳандиси бе ``ConstructionRoleAssignment`` дар доираи
    худ СИФР лоиҳа дорад ва 404 мегирад — ин рафтори ДУРУСТ аст. Тестҳои
    поён матритсаи ИҶОЗАТ-ро месанҷанд, на доираро, бинобар ин актёр бояд
    ба лоиҳаи саҳна воқеан таъин шуда бошад.
    """
    from apps.construction.models import ConstructionRoleAssignment

    return ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=user, role=role
    )


def _project(company, code=None, name="Осмон Резиденс") -> Project:
    return Project.objects.create(company=company, name=name, code=code or f"PRJ{_tag()}")


def _cost_code(company):
    value = f"CC{_tag()}"
    return services_costcodes.create_cost_code(company, code=value, name=f"Хароҷоти {value}")


def _supplier(company, name="Металл Сервис ҶДММ") -> Supplier:
    return Supplier.objects.create(company=company, supplier_code=f"SUP-{_tag()}", legal_name=name)


def _invoice_payload(project, **overrides):
    payload = {
        "project": str(project.pk),
        "counterparty_name": "Пудратчии Сохтмон",
        "invoice_number": f"INV-EXT-{_tag()}",
        "invoice_date": TODAY.isoformat(),
    }
    payload.update(overrides)
    return payload


def _approved_invoice(manager_client, director_client, project, code, *, total="1000.00", **extra):
    """Ҳисобномаи тасдиқшуда бо ҷамъи додашуда (як сатр, бе андоз)."""
    payload = _invoice_payload(
        project,
        lines=[{"cost_code": str(code.pk), "quantity": "1.000", "unit_rate": total}],
        **extra,
    )
    created = manager_client.post(INVOICES_URL, payload, format="json")
    assert created.status_code == 201, created.data
    body = created.data
    submitted = manager_client.post(
        f"{INVOICES_URL}{body['id']}/submit/",
        {"expected_version": body["row_version"]},
        format="json",
    )
    assert submitted.status_code == 200, submitted.data
    approved = director_client.post(
        f"{INVOICES_URL}{body['id']}/approve/",
        {"expected_version": submitted.data["row_version"]},
        format="json",
    )
    assert approved.status_code == 200, approved.data
    return approved.data


def _pay(client, project, **overrides):
    payload = {
        "project": str(project.pk),
        "payment_date": TODAY.isoformat(),
        "amount": "1000.00",
        "method": "bank_transfer",
    }
    payload.update(overrides)
    return client.post(PAYMENTS_URL, payload, format="json")


def _invoice(invoice_id) -> VendorInvoice:
    return VendorInvoice.objects.get(pk=invoice_id)


# =============================================================================
# Пардохти қисмӣ ва пурра
# =============================================================================
def test_partial_payment_moves_invoice_to_partially_paid(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    manager_client = auth_client(manager, company)
    invoice = _approved_invoice(manager_client, auth_client(director, company), project, code)

    paid = _pay(manager_client, project, invoice=invoice["id"], amount="400.00")
    assert paid.status_code == 201, paid.data
    assert paid.data["status"] == "posted"
    assert paid.data["number"].startswith("PAY-")

    row = _invoice(invoice["id"])
    assert row.paid_amount == Decimal("400.00")
    assert row.status == "partially_paid"
    assert row.outstanding_amount == Decimal("600.00")


def test_full_payment_moves_invoice_to_paid(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    manager_client = auth_client(manager, company)
    invoice = _approved_invoice(manager_client, auth_client(director, company), project, code)

    first = _pay(manager_client, project, invoice=invoice["id"], amount="400.00")
    assert first.status_code == 201, first.data
    second = _pay(manager_client, project, invoice=invoice["id"], amount="600.00")
    assert second.status_code == 201, second.data

    row = _invoice(invoice["id"])
    assert row.paid_amount == Decimal("1000.00")
    assert row.status == "paid"
    assert row.outstanding_amount == Decimal("0.00")


def test_overpayment_is_rejected(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    manager_client = auth_client(manager, company)
    invoice = _approved_invoice(manager_client, auth_client(director, company), project, code)

    denied = _pay(manager_client, project, invoice=invoice["id"], amount="1500.00")
    assert denied.status_code == 422, denied.data
    assert denied.json()["error"]["code"] == "payment_exceeds_outstanding"
    assert _invoice(invoice["id"]).paid_amount == Decimal("0.00")


def test_payment_on_draft_invoice_is_rejected(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    code = _cost_code(company)
    client = auth_client(manager, company)
    created = client.post(
        INVOICES_URL,
        _invoice_payload(
            project, lines=[{"cost_code": str(code.pk), "quantity": "1.000", "unit_rate": "500.00"}]
        ),
        format="json",
    )
    assert created.status_code == 201, created.data

    denied = _pay(client, project, invoice=created.data["id"], amount="100.00")
    assert denied.status_code == 422, denied.data
    assert denied.json()["error"]["code"] == "payment_invalid"


def test_second_payment_on_fully_paid_invoice_is_rejected(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    manager_client = auth_client(manager, company)
    invoice = _approved_invoice(manager_client, auth_client(director, company), project, code)

    assert _pay(manager_client, project, invoice=invoice["id"], amount="1000.00").status_code == 201
    again = _pay(manager_client, project, invoice=invoice["id"], amount="10.00")
    assert again.status_code == 422, again.data
    assert again.json()["error"]["code"] == "invoice_already_paid"


# =============================================================================
# Тақсими бисёрҳисобномавӣ
# =============================================================================
def test_one_payment_can_settle_several_invoices(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    manager_client = auth_client(manager, company)
    director_client = auth_client(director, company)
    supplier = _supplier(company)
    first = _approved_invoice(
        manager_client,
        director_client,
        project,
        code,
        total="300.00",
        supplier=str(supplier.pk),
        counterparty_name="",
    )
    second = _approved_invoice(
        manager_client,
        director_client,
        project,
        code,
        total="700.00",
        supplier=str(supplier.pk),
        counterparty_name="",
    )

    paid = _pay(
        manager_client,
        project,
        supplier=str(supplier.pk),
        amount="1000.00",
        allocations=[
            {"invoice": first["id"], "amount": "300.00"},
            {"invoice": second["id"], "amount": "700.00"},
        ],
    )
    assert paid.status_code == 201, paid.data
    assert _invoice(first["id"]).status == "paid"
    assert _invoice(second["id"]).status == "paid"
    assert PaymentAllocation.objects.filter(payment_id=paid.data["id"]).count() == 2


def test_allocation_sum_must_equal_payment_amount(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    manager_client = auth_client(manager, company)
    invoice = _approved_invoice(manager_client, auth_client(director, company), project, code)

    denied = _pay(
        manager_client,
        project,
        amount="1000.00",
        allocations=[{"invoice": invoice["id"], "amount": "400.00"}],
    )
    assert denied.status_code == 422, denied.data
    body = denied.json()["error"]
    assert body["code"] == "payment_invalid"
    assert body["details"]["allocations_total"] == "400.00"
    assert PaymentRecord.objects.filter(company=company).count() == 0


def test_draft_payment_can_be_reallocated_then_posted(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    manager_client = auth_client(manager, company)
    director_client = auth_client(director, company)
    supplier = _supplier(company)
    first = _approved_invoice(
        manager_client,
        director_client,
        project,
        code,
        total="600.00",
        supplier=str(supplier.pk),
        counterparty_name="",
    )
    second = _approved_invoice(
        manager_client,
        director_client,
        project,
        code,
        total="400.00",
        supplier=str(supplier.pk),
        counterparty_name="",
    )

    draft = _pay(
        manager_client,
        project,
        supplier=str(supplier.pk),
        amount="1000.00",
        auto_post=False,
        allocations=[{"invoice": first["id"], "amount": "1000.00"}],
    )
    assert draft.status_code == 201, draft.data
    assert draft.data["status"] == "draft"
    # Draft ба ҳеҷ ҳисобнома даст нарасонд.
    assert _invoice(first["id"]).paid_amount == Decimal("0.00")

    reallocated = manager_client.post(
        f"{PAYMENTS_URL}{draft.data['id']}/allocations/",
        {
            "expected_version": draft.data["row_version"],
            "allocations": [
                {"invoice": first["id"], "amount": "600.00"},
                {"invoice": second["id"], "amount": "400.00"},
            ],
        },
        format="json",
    )
    assert reallocated.status_code == 201, reallocated.data

    current = manager_client.get(f"{PAYMENTS_URL}{draft.data['id']}/").data
    posted = manager_client.post(
        f"{PAYMENTS_URL}{draft.data['id']}/post/",
        {"expected_version": current["row_version"]},
        format="json",
    )
    assert posted.status_code == 200, posted.data
    assert _invoice(first["id"]).status == "paid"
    assert _invoice(second["id"]).status == "paid"


def test_allocations_cannot_be_changed_after_posting(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    manager_client = auth_client(manager, company)
    invoice = _approved_invoice(manager_client, auth_client(director, company), project, code)
    paid = _pay(manager_client, project, invoice=invoice["id"], amount="1000.00")

    denied = manager_client.post(
        f"{PAYMENTS_URL}{paid.data['id']}/allocations/",
        {
            "expected_version": paid.data["row_version"],
            "allocations": [{"invoice": invoice["id"], "amount": "1000.00"}],
        },
        format="json",
    )
    assert denied.status_code == 422, denied.data
    assert denied.json()["error"]["code"] == "payment_invalid"


# =============================================================================
# Сторно
# =============================================================================
def test_reverse_restores_paid_amount_and_cannot_repeat(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    manager_client = auth_client(manager, company)
    invoice = _approved_invoice(manager_client, auth_client(director, company), project, code)
    paid = _pay(manager_client, project, invoice=invoice["id"], amount="1000.00")
    assert _invoice(invoice["id"]).status == "paid"

    reversed_response = manager_client.post(
        f"{PAYMENTS_URL}{paid.data['id']}/reverse/",
        {"expected_version": paid.data["row_version"], "reason": "Пул баргардонида шуд"},
        format="json",
    )
    assert reversed_response.status_code == 200, reversed_response.data
    assert reversed_response.data["status"] == "reversed"
    # Сторно ҳуҷҷати НАВ месозад ва пардохти аслӣ ба он ишора мекунад.
    assert reversed_response.data["reversed_by"] is not None

    row = _invoice(invoice["id"])
    assert row.paid_amount == Decimal("0.00")
    assert row.status == "approved"

    current = manager_client.get(f"{PAYMENTS_URL}{paid.data['id']}/").data
    again = manager_client.post(
        f"{PAYMENTS_URL}{paid.data['id']}/reverse/",
        {"expected_version": current["row_version"], "reason": "Такрор"},
        format="json",
    )
    assert again.status_code == 422, again.data
    assert again.json()["error"]["code"] == "payment_already_reversed"


def test_reverse_requires_reason(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    manager_client = auth_client(manager, company)
    invoice = _approved_invoice(manager_client, auth_client(director, company), project, code)
    paid = _pay(manager_client, project, invoice=invoice["id"], amount="1000.00")

    denied = manager_client.post(
        f"{PAYMENTS_URL}{paid.data['id']}/reverse/",
        {"expected_version": paid.data["row_version"]},
        format="json",
    )
    assert denied.status_code == 400, denied.data
    assert denied.json()["error"]["details"]["field"] == "reason"


def test_paid_invoice_cannot_be_cancelled_before_reversal(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    manager_client = auth_client(manager, company)
    invoice = _approved_invoice(manager_client, auth_client(director, company), project, code)
    _pay(manager_client, project, invoice=invoice["id"], amount="400.00")

    current = manager_client.get(f"{INVOICES_URL}{invoice['id']}/").data
    denied = manager_client.post(
        f"{INVOICES_URL}{invoice['id']}/cancel/",
        {"expected_version": current["row_version"], "reason": "Ғалат буд"},
        format="json",
    )
    assert denied.status_code == 422, denied.data
    assert denied.json()["error"]["details"]["reason"] == "invoice_has_payments"


# =============================================================================
# Идемпотентӣ
# =============================================================================
def test_same_payment_reference_never_pays_twice(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    manager_client = auth_client(manager, company)
    invoice = _approved_invoice(manager_client, auth_client(director, company), project, code)

    first = _pay(
        manager_client,
        project,
        invoice=invoice["id"],
        amount="400.00",
        payment_reference=FULL_REFERENCE,
    )
    assert first.status_code == 201, first.data

    retry = _pay(
        manager_client,
        project,
        invoice=invoice["id"],
        amount="400.00",
        payment_reference=FULL_REFERENCE,
    )
    assert retry.status_code == 201, retry.data
    # ҲАМОН сатр баргашт — пардохти дуюм САБТ НАШУД.
    assert retry.data["id"] == first.data["id"]
    assert PaymentRecord.objects.filter(company=company).count() == 1
    assert _invoice(invoice["id"]).paid_amount == Decimal("400.00")


# =============================================================================
# МАХФИЯТ — маскинги реквизит
# =============================================================================
def test_payment_reference_is_masked_without_view_sensitive(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director, engineer = make_user(), make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    _member(company, engineer, role="engineer")
    project = _project(company)
    code = _cost_code(company)
    _assign_to_project(company, engineer, project)
    manager_client = auth_client(manager, company)
    invoice = _approved_invoice(manager_client, auth_client(director, company), project, code)
    paid = _pay(
        manager_client,
        project,
        invoice=invoice["id"],
        amount="1000.00",
        payment_reference=FULL_REFERENCE,
        notes="Супоришномаи бонкии 9977001234",
    )
    assert paid.status_code == 201, paid.data

    # Муҳандис `finance.view` дорад, вале `finance.view_sensitive` НЕ.
    masked = auth_client(engineer, company).get(f"{PAYMENTS_URL}{paid.data['id']}/")
    assert masked.status_code == 200, masked.data
    assert masked.data["payment_reference"] == "****1234"
    assert FULL_REFERENCE not in str(masked.data)
    assert masked.data["notes"] == "****1234"

    # Муҳосиб `finance.view_sensitive` дорад — рақами пурраро мебинад.
    full = manager_client.get(f"{PAYMENTS_URL}{paid.data['id']}/")
    assert full.data["payment_reference"] == FULL_REFERENCE

    # Дар рӯйхат низ ҳамон қоида кор мекунад.
    listed = auth_client(engineer, company).get(PAYMENTS_URL)
    assert listed.data["results"][0]["payment_reference"] == "****1234"


def test_payment_reference_never_reaches_the_log(make_company, make_user, auth_client, caplog):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    manager_client = auth_client(manager, company)
    invoice = _approved_invoice(manager_client, auth_client(director, company), project, code)

    with caplog.at_level(logging.DEBUG):
        paid = _pay(
            manager_client,
            project,
            invoice=invoice["id"],
            amount="1000.00",
            payment_reference=FULL_REFERENCE,
        )
        assert paid.status_code == 201, paid.data

    assert FULL_REFERENCE not in caplog.text
    assert "9977001234" not in caplog.text

    # Дар audit низ танҳо шакли маскшуда мемонад.
    events = AuditEvent.objects.filter(
        company=company, entity_type="finance_payment_record"
    ).values_list("new_values", flat=True)
    dumped = str(list(events))
    assert FULL_REFERENCE not in dumped
    assert "****1234" in dumped


# =============================================================================
# Давраи молиявӣ
# =============================================================================
def test_payment_in_locked_period_is_rejected(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    manager_client = auth_client(manager, company)
    invoice = _approved_invoice(manager_client, auth_client(director, company), project, code)
    FinancialPeriod.objects.create(
        company=company,
        year=TODAY.year,
        month=TODAY.month,
        status=FinancialPeriod.Status.LOCKED,
    )

    denied = _pay(manager_client, project, invoice=invoice["id"], amount="100.00")
    assert denied.status_code == 422, denied.data
    assert denied.json()["error"]["code"] == "finance_period_locked"
    assert PaymentRecord.objects.filter(company=company).count() == 0


# =============================================================================
# Иҷозат, tenant ва version
# =============================================================================
def test_payment_permission_matrix(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director, engineer, planner = (
        make_user(),
        make_user(),
        make_user(),
        make_user(),
    )
    _member(company, manager)
    _member(company, director, role="director")
    _member(company, engineer, role="engineer")
    # `project_manager` -> _FINANCE_PREPARE: ҳуҷҷат месозад, вале пул НЕ.
    _member(company, planner, role="project_manager")
    project = _project(company)
    code = _cost_code(company)
    manager_client = auth_client(manager, company)
    invoice = _approved_invoice(manager_client, auth_client(director, company), project, code)

    denied = _pay(auth_client(engineer, company), project, invoice=invoice["id"], amount="10.00")
    assert denied.status_code == 403, denied.data

    planner_denied = _pay(
        auth_client(planner, company), project, invoice=invoice["id"], amount="10.00"
    )
    assert planner_denied.status_code == 403, planner_denied.data

    allowed = _pay(manager_client, project, invoice=invoice["id"], amount="10.00")
    assert allowed.status_code == 201, allowed.data
    # Хондан барои ҳар касе, ки `finance.view` дорад, кушода аст.
    assert auth_client(engineer, company).get(PAYMENTS_URL).status_code == 200


def test_payment_is_isolated_between_tenants(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    other, _other_owner, _ = make_company(name="Дигар ҶДММ", slug="digar-pay")
    manager, director, outsider = make_user(), make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    _member(other, outsider)
    project = _project(company)
    code = _cost_code(company)
    manager_client = auth_client(manager, company)
    invoice = _approved_invoice(manager_client, auth_client(director, company), project, code)
    paid = _pay(manager_client, project, invoice=invoice["id"], amount="100.00")

    outsider_client = auth_client(outsider, other)
    assert outsider_client.get(f"{PAYMENTS_URL}{paid.data['id']}/").status_code == 404
    assert outsider_client.get(PAYMENTS_URL).data["count"] == 0
    assert outsider_client.get(ALLOCATIONS_URL).data["count"] == 0


def test_payment_cannot_settle_another_tenants_invoice(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    other, _other_owner, _ = make_company(name="Дигар ҶДММ", slug="digar-pay-2")
    manager, director, outsider = make_user(), make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    _member(other, outsider)
    project = _project(company)
    code = _cost_code(company)
    invoice = _approved_invoice(
        auth_client(manager, company), auth_client(director, company), project, code
    )
    foreign_project = _project(other, code="OTH2")

    stolen = _pay(
        auth_client(outsider, other),
        foreign_project,
        invoice=invoice["id"],
        amount="100.00",
    )
    assert stolen.status_code == 404, stolen.data


def test_payment_stale_version_is_conflict(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    manager_client = auth_client(manager, company)
    invoice = _approved_invoice(manager_client, auth_client(director, company), project, code)
    paid = _pay(manager_client, project, invoice=invoice["id"], amount="1000.00")

    stale = manager_client.post(
        f"{PAYMENTS_URL}{paid.data['id']}/reverse/",
        {"expected_version": paid.data["row_version"] + 5, "reason": "Сторно"},
        format="json",
    )
    assert stale.status_code == 409, stale.data
    assert stale.json()["error"]["code"] == "stale_version"


def test_payment_summary_reports_server_numbers(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    manager_client = auth_client(manager, company)
    invoice = _approved_invoice(manager_client, auth_client(director, company), project, code)
    paid = _pay(manager_client, project, invoice=invoice["id"], amount="250.00")

    summary = manager_client.get(f"{PAYMENTS_URL}{paid.data['id']}/summary/")
    assert summary.status_code == 200, summary.data
    assert summary.data["amount"] == "250.00"
    assert summary.data["allocated_amount"] == "250.00"
    assert summary.data["unallocated_amount"] == "0.00"
    assert summary.data["invoice_count"] == 1


def test_advance_payment_without_invoice_is_allowed(make_company, make_user, auth_client):
    """Пешпардохт ҳисобнома надорад — ниг. docstring-и ``PaymentRecord``."""
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    supplier = _supplier(company)

    paid = _pay(
        auth_client(manager, company),
        project,
        supplier=str(supplier.pk),
        amount="5000.00",
        payment_reference="ADV-2026-0001",
    )
    assert paid.status_code == 201, paid.data
    assert paid.data["status"] == "posted"
    assert paid.data["invoice"] is None
    assert PaymentAllocation.objects.filter(payment_id=paid.data["id"]).count() == 0
