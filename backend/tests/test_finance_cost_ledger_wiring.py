"""Васли дафтари хароҷот ба ҳодисаҳои воқеӣ + инварианти асъор.

*** ЧАРО ИН ФАЙЛ ҶУДО АСТ ***

``test_finance_cost.py`` ledger-ро аз ДОХИЛ месанҷад: сервисро мустақим
даъват мекунад ва мебинад, ки сатр дуруст сохта мешавад. Маҳз барои ҳамин он
хатои ҳақиқиро НАДИД: сервис бенуқсон кор мекард, вале онро ҲЕҶ КАС даъват
намекард. ``actual_from_invoice``/``cash_from_payment`` танҳо аз seed ва аз
худи тестҳо даъват мешуданд, ва дар ҳар tenant-и воқеӣ ``actual``, ``cash``,
EAC, VAC ва ҳамаи KPI-и роҳбарият абадан сифр буданд.

Бинобар ин ин ҷо ҳама чиз аз РОҲИ КОРБАР меравад: HTTP -> view -> сервис ->
ledger. Агар васл кушода шавад, ҳамин тестҳо сурх мешаванд, ҳатто агар ҳар
тести дигари молия сабз монад.

Ҳамон қарордод: ROOT_URLCONF-и ВОҚЕӢ, бе ``pytest.mark.urls``.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal

import pytest

from apps.common import exceptions as err
from apps.finance import services_costcodes, services_payment
from apps.finance.models_contract import Commitment
from apps.finance.models_cost import ProjectCostTransaction
from apps.finance.models_invoice import PaymentAllocation, PaymentRecord, VendorInvoice
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.procurement import services_suppliers
from apps.projects.models import Project
from apps.warehouse.models import Material, UnitOfMeasure, Warehouse

pytestmark = [pytest.mark.django_db]

INVOICES_URL = "/api/v1/finance/invoices/"
PAYMENTS_URL = "/api/v1/finance/payments/"
CONTRACTS_URL = "/api/v1/finance/contracts/"
ORDERS_URL = "/api/v1/procurement/purchase-orders/"

TODAY = dt.date(2026, 5, 4)

_BASIS = ProjectCostTransaction.Basis
_SOURCE_TXN = ProjectCostTransaction.SourceType
_SOURCE_CMT = Commitment.SourceType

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


def _project(company, **overrides) -> Project:
    fields = {"name": "Осмон Резиденс", "code": f"PRJ{_tag()}"}
    fields.update(overrides)
    return Project.objects.create(company=company, **fields)


def _cost_code(company):
    value = f"CC{_tag()}"
    return services_costcodes.create_cost_code(company, code=value, name=f"Хароҷоти {value}")


def _catalog(company):
    unit = UnitOfMeasure.objects.create(company=company, code=f"kg{_tag()}", name="Килограмм")
    material = Material.objects.create(
        company=company, sku=f"STL-{_tag()}", name="Арматура 12мм", base_unit=unit
    )
    warehouse = Warehouse.objects.create(
        company=company, code=f"WH-{_tag()}", name="Анбори марказӣ"
    )
    return unit, material, warehouse


def _supplier(company, actor, legal_name="Металл Сервис ҶДММ"):
    return services_suppliers.create_supplier(
        company, actor=actor, legal_name=legal_name, tax_id=""
    )


def _invoice(manager_client, project, code, *, total="1000.00", **extra):
    payload = {
        "project": str(project.pk),
        "counterparty_name": "Пудратчии Сохтмон",
        "invoice_number": f"INV-EXT-{_tag()}",
        "invoice_date": TODAY.isoformat(),
        "lines": [{"cost_code": str(code.pk), "quantity": "1.000", "unit_rate": total}],
    }
    payload.update(extra)
    created = manager_client.post(INVOICES_URL, payload, format="json")
    assert created.status_code == 201, created.data
    return created.data


def _submit(client, invoice):
    done = client.post(
        f"{INVOICES_URL}{invoice['id']}/submit/",
        {"expected_version": invoice["row_version"]},
        format="json",
    )
    assert done.status_code == 200, done.data
    return done.data


def _approve(client, invoice):
    return client.post(
        f"{INVOICES_URL}{invoice['id']}/approve/",
        {"expected_version": invoice["row_version"]},
        format="json",
    )


def _approved_invoice(manager_client, director_client, project, code, **extra):
    created = _invoice(manager_client, project, code, **extra)
    submitted = _submit(manager_client, created)
    approved = _approve(director_client, submitted)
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


def _ledger(project, basis):
    """Ҷамъи ЯК ченак — маҳз ҳамон тарзе, ки ҳисобот мехонад."""
    rows = ProjectCostTransaction.objects.filter(
        project=project, basis=basis, status__in=("posted", "reversed")
    )
    return sum((row.amount for row in rows), Decimal("0.00"))


def _po_payload(supplier, warehouse, material, unit, project, price="1000.0000"):
    return {
        "supplier": str(supplier.pk),
        "warehouse": str(warehouse.pk),
        "project": str(project.pk),
        "tax_percent": "0.00",
        "lines": [
            {
                "material": str(material.pk),
                "quantity": "10",
                "unit": str(unit.pk),
                "unit_price": price,
                "discount_percent": "0.00",
            }
        ],
    }


def _approved_po(buyer_client, director_client, supplier, warehouse, material, unit, project):
    created = buyer_client.post(
        ORDERS_URL, _po_payload(supplier, warehouse, material, unit, project), format="json"
    )
    assert created.status_code == 201, created.data
    submitted = buyer_client.post(
        f"{ORDERS_URL}{created.data['id']}/submit/",
        {"expected_version": created.data["row_version"]},
        format="json",
    )
    assert submitted.status_code == 200, submitted.data
    approved = director_client.post(
        f"{ORDERS_URL}{created.data['id']}/approve/",
        {"expected_version": submitted.data["row_version"]},
        format="json",
    )
    assert approved.status_code == 200, approved.data
    return approved.data


def _approved_contract(manager_client, director_client, project, supplier, value):
    payload = {
        "project": str(project.pk),
        "contract_type": "supplier",
        "counterparty_supplier": str(supplier.pk),
        "counterparty_name": "",
        "contract_number": f"C-{_tag()}",
        "title": "Таъминоти металл",
        "start_date": TODAY.isoformat(),
        "original_value": value,
    }
    created = manager_client.post(CONTRACTS_URL, payload, format="json")
    assert created.status_code == 201, created.data
    submitted = manager_client.post(
        f"{CONTRACTS_URL}{created.data['id']}/submit/",
        {"expected_version": created.data["row_version"]},
        format="json",
    )
    assert submitted.status_code == 200, submitted.data
    approved = director_client.post(
        f"{CONTRACTS_URL}{created.data['id']}/approve/",
        {"expected_version": submitted.data["row_version"]},
        format="json",
    )
    assert approved.status_code == 200, approved.data
    return approved.data


def _open_commitments(project) -> Decimal:
    rows = Commitment.objects.filter(project=project).exclude(status="cancelled")
    return sum((row.current_amount - row.released_amount for row in rows), Decimal("0.00"))


@pytest.fixture
def scene(make_company, make_user, auth_client):
    """Ширкат + лоиҳа + коди хароҷот + ду мизоҷи нақшдор."""
    company, owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    return {
        "company": company,
        "owner": owner,
        "project": project,
        "code": _cost_code(company),
        "manager": auth_client(manager, company),
        "director": auth_client(director, company),
        "auth_client": auth_client,
    }


# =============================================================================
# P0-1 — тасдиқи ҳисобнома хароҷоти ВОҚЕӢ месозад
# =============================================================================
def test_invoice_approval_writes_actual_to_the_cost_ledger(scene):
    """Хатои асосӣ: ``actual_from_invoice`` ба ҳеҷ ҳодиса васл набуд."""
    invoice = _approved_invoice(
        scene["manager"], scene["director"], scene["project"], scene["code"], total="12500.00"
    )

    txn = ProjectCostTransaction.objects.get(
        source_type=_SOURCE_TXN.VENDOR_INVOICE, source_id=invoice["id"], basis=_BASIS.ACTUAL
    )
    assert txn.status == "posted"
    assert txn.amount == Decimal("12500.00")
    assert txn.cost_code_id == scene["code"].pk
    assert txn.currency == "TJS"
    assert _ledger(scene["project"], _BASIS.ACTUAL) == Decimal("12500.00")


def test_repeated_approval_does_not_double_the_actual(scene):
    """Тасдиқи такрорӣ — идемпотентӣ дар ledger, на сатри дуюм."""
    invoice = _approved_invoice(
        scene["manager"], scene["director"], scene["project"], scene["code"], total="12500.00"
    )
    # Ҳисобномаи тасдиқшуда ба ``disputed`` ва боз ба ``approved`` бармегардад
    # — маҳз ҳамин роҳ дар амал такрори тасдиқро медиҳад.
    row = VendorInvoice.objects.get(pk=invoice["id"])
    disputed = scene["director"].post(
        f"{INVOICES_URL}{invoice['id']}/dispute/",
        {"expected_version": row.row_version, "reason": "Мол нопурра расид"},
        format="json",
    )
    assert disputed.status_code == 200, disputed.data
    again = _approve(scene["director"], disputed.data)
    assert again.status_code == 200, again.data

    assert (
        ProjectCostTransaction.objects.filter(
            source_type=_SOURCE_TXN.VENDOR_INVOICE, source_id=invoice["id"], basis=_BASIS.ACTUAL
        ).count()
        == 1
    )
    assert _ledger(scene["project"], _BASIS.ACTUAL) == Decimal("12500.00")


def test_cancelling_an_approved_invoice_reverses_the_actual(scene):
    """Сторнои ҲАТМӢ: ҳуҷҷат нест шуд — хароҷот низ бояд аз буҷет барояд."""
    invoice = _approved_invoice(
        scene["manager"], scene["director"], scene["project"], scene["code"], total="12500.00"
    )
    assert _ledger(scene["project"], _BASIS.ACTUAL) == Decimal("12500.00")

    row = VendorInvoice.objects.get(pk=invoice["id"])
    cancelled = scene["manager"].post(
        f"{INVOICES_URL}{invoice['id']}/cancel/",
        {"expected_version": row.row_version, "reason": "Ҳуҷҷати нодуруст"},
        format="json",
    )
    assert cancelled.status_code == 200, cancelled.data

    original = ProjectCostTransaction.objects.get(
        source_type=_SOURCE_TXN.VENDOR_INVOICE, source_id=invoice["id"], basis=_BASIS.ACTUAL
    )
    assert original.status == "reversed"
    assert original.reversed_by_id is not None
    # Ҷуфти «аслӣ + баръакс» маҳз ба СИФР меафтад.
    assert _ledger(scene["project"], _BASIS.ACTUAL) == Decimal("0.00")


# =============================================================================
# P0-1 — пости пардохт ҳаракати ПУЛ месозад
# =============================================================================
def test_posting_a_payment_writes_cash_to_the_cost_ledger(scene):
    invoice = _approved_invoice(
        scene["manager"], scene["director"], scene["project"], scene["code"], total="12500.00"
    )
    paid = _pay(scene["manager"], scene["project"], invoice=invoice["id"], amount="5000.00")
    assert paid.status_code == 201, paid.data

    txn = ProjectCostTransaction.objects.get(
        source_type=_SOURCE_TXN.PAYMENT, source_id=paid.data["id"], basis=_BASIS.CASH
    )
    assert txn.status == "posted"
    assert txn.amount == Decimal("5000.00")
    assert txn.cost_code_id == scene["code"].pk
    assert _ledger(scene["project"], _BASIS.CASH) == Decimal("5000.00")
    # ``cash`` ба ``actual`` ҶАМЪ НАМЕШАВАД — ду ченаки ҷудо.
    assert _ledger(scene["project"], _BASIS.ACTUAL) == Decimal("12500.00")


def test_reversing_a_payment_reverses_the_cash(scene):
    invoice = _approved_invoice(
        scene["manager"], scene["director"], scene["project"], scene["code"], total="12500.00"
    )
    paid = _pay(scene["manager"], scene["project"], invoice=invoice["id"], amount="5000.00")
    assert paid.status_code == 201, paid.data
    assert _ledger(scene["project"], _BASIS.CASH) == Decimal("5000.00")

    payment = PaymentRecord.objects.get(pk=paid.data["id"])
    reversed_response = scene["manager"].post(
        f"{PAYMENTS_URL}{paid.data['id']}/reverse/",
        {"expected_version": payment.row_version, "reason": "Супоришнома бекор шуд"},
        format="json",
    )
    assert reversed_response.status_code == 200, reversed_response.data

    original = ProjectCostTransaction.objects.get(
        source_type=_SOURCE_TXN.PAYMENT, source_id=paid.data["id"], basis=_BASIS.CASH
    )
    assert original.status == "reversed"
    assert _ledger(scene["project"], _BASIS.CASH) == Decimal("0.00")
    assert VendorInvoice.objects.get(pk=invoice["id"]).paid_amount == Decimal("0.00")


def test_advance_payment_without_invoice_writes_no_cash_row(scene):
    """Пешпардохт мансубияти хароҷот НАДОРАД — коди тахминӣ сохта намешавад."""
    supplier = _supplier(scene["company"], scene["owner"])
    paid = _pay(
        scene["manager"],
        scene["project"],
        supplier=str(supplier.pk),
        amount="5000.00",
    )
    assert paid.status_code == 201, paid.data
    assert not ProjectCostTransaction.objects.filter(
        source_type=_SOURCE_TXN.PAYMENT, source_id=paid.data["id"]
    ).exists()


# =============================================================================
# P0-2 — тасдиқи шартнома болои PO ӯҳдадории ТАКРОРӢ намесозад
# =============================================================================
def test_contract_approval_does_not_duplicate_an_existing_po_commitment(scene):
    """PO ПЕШ аз шартнома — самти дуюми ҳисоби дукарата."""
    company, project = scene["company"], scene["project"]
    unit, material, warehouse = _catalog(company)
    supplier = _supplier(company, scene["owner"])
    buyer = scene["auth_client"](scene["owner"], company)

    order = _approved_po(buyer, scene["director"], supplier, warehouse, material, unit, project)
    assert _open_commitments(project) == Decimal("10000.00")

    _approved_contract(scene["manager"], scene["director"], project, supplier, "500000.00")

    # Шартнома PO-ро ДАР БАР мегирад: ӯҳдадории кушода = маблағи шартнома,
    # на 510 000.
    assert _open_commitments(project) == Decimal("500000.00")
    po_commitment = Commitment.objects.get(
        source_type=_SOURCE_CMT.PURCHASE_ORDER, source_id=order["id"]
    )
    assert po_commitment.released_amount == Decimal("10000.00")
    assert po_commitment.status == "released"


def test_a_small_contract_does_not_silence_a_large_order_commitment(scene):
    """Хатари МУҚОБИЛ: шартномаи хурд набояд PO-и калонро хомӯш кунад."""
    company, project = scene["company"], scene["project"]
    unit, material, warehouse = _catalog(company)
    supplier = _supplier(company, scene["owner"])
    buyer = scene["auth_client"](scene["owner"], company)

    order = _approved_po(buyer, scene["director"], supplier, warehouse, material, unit, project)
    _approved_contract(scene["manager"], scene["director"], project, supplier, "1000.00")

    po_commitment = Commitment.objects.get(
        source_type=_SOURCE_CMT.PURCHASE_ORDER, source_id=order["id"]
    )
    assert po_commitment.released_amount == Decimal("0.00")
    assert _open_commitments(project) == Decimal("11000.00")


def test_a_small_contract_does_not_swallow_a_later_large_order(scene):
    """Ҳамон хатари муқобил дар самти аввал: шартнома -> PO."""
    company, project = scene["company"], scene["project"]
    unit, material, warehouse = _catalog(company)
    supplier = _supplier(company, scene["owner"])
    buyer = scene["auth_client"](scene["owner"], company)

    _approved_contract(scene["manager"], scene["director"], project, supplier, "1000.00")
    order = _approved_po(buyer, scene["director"], supplier, warehouse, material, unit, project)

    assert Commitment.objects.filter(
        source_type=_SOURCE_CMT.PURCHASE_ORDER, source_id=order["id"]
    ).exists()
    assert _open_commitments(project) == Decimal("11000.00")


# =============================================================================
# P0-3 — асъор инвариант аст
# =============================================================================
def test_payment_in_a_foreign_currency_is_rejected(scene):
    """Исботи зинда: 180 000 USD ҳисобномаи 180 000 TJS-ро мепӯшонид."""
    invoice = _approved_invoice(
        scene["manager"], scene["director"], scene["project"], scene["code"], total="180000.00"
    )
    denied = _pay(
        scene["manager"],
        scene["project"],
        invoice=invoice["id"],
        amount="180000.00",
        currency="USD",
    )
    assert denied.status_code in (400, 422), denied.data
    # ҚАРОРИ 3: ҳамаи роҳҳои асъор акнун ЯК кодро медиҳанд ва паём маҳдудияти
    # маҳсулотро эълон мекунад — ниг. ``services_cost.reject_multi_currency``.
    assert denied.json()["error"]["code"] == "business_rule_violation"
    assert denied.json()["error"]["details"]["reason"] == "multi_currency_unsupported"

    row = VendorInvoice.objects.get(pk=invoice["id"])
    assert row.paid_amount == Decimal("0.00")
    assert row.status == "approved"


def test_payment_currency_must_match_the_invoice_currency(scene):
    """Ҳимояи дуюм: ҳисобномаи асъори бегона (маълумоти кӯҳна) пӯшида намешавад."""
    company = scene["company"]
    usd_project = _project(company, currency="USD")
    # Ҳисобномаи TJS дар лоиҳаи USD — вазъияте, ки танҳо аз маълумоти то ин
    # ислоҳ навишташуда меояд; сохтани нав дигар иҷозат нест.
    invoice = VendorInvoice.objects.create(
        company=company,
        project=usd_project,
        counterparty_name="Пудратчӣ",
        number=f"INV-LEG-{_tag()}",
        invoice_number=f"LEG-{_tag()}",
        invoice_date=TODAY,
        currency="TJS",
        subtotal=Decimal("1000.00"),
        total_amount=Decimal("1000.00"),
        status="approved",
    )
    payment = PaymentRecord.objects.create(
        company=company,
        project=usd_project,
        counterparty_name="Пудратчӣ",
        number=f"PAY-LEG-{_tag()}",
        payment_date=TODAY,
        currency="USD",
        amount=Decimal("1000.00"),
        status="draft",
    )
    PaymentAllocation.objects.create(
        company=company, payment=payment, invoice=invoice, amount=Decimal("1000.00")
    )

    membership = Membership.objects.filter(company=company).first()
    with pytest.raises(err.BusinessRuleViolation) as caught:
        services_payment.post_payment(payment, membership=membership)
    assert caught.value.details["reason"] == "multi_currency_unsupported"
    assert caught.value.details["check"] == "payment_post_currency_mismatch"
    assert VendorInvoice.objects.get(pk=invoice.pk).paid_amount == Decimal("0.00")


def test_cost_ledger_refuses_a_currency_the_project_does_not_use(scene):
    """Сабти 1000 USD ба лоиҳаи TJS ``actual``-ро 328 000 -> 329 000 мебурд."""
    from apps.finance import services_cost

    with pytest.raises(err.BusinessRuleViolation) as caught:
        services_cost.record_posted(
            scene["company"],
            project=scene["project"],
            cost_code=scene["code"],
            basis=_BASIS.ACTUAL,
            source_type=_SOURCE_TXN.MANUAL,
            transaction_date=TODAY,
            amount="1000.00",
            currency="USD",
            actor=scene["owner"],
        )
    assert caught.value.details["reason"] == "multi_currency_unsupported"
    assert caught.value.details["check"] == "project_currency_mismatch"
    assert _ledger(scene["project"], _BASIS.ACTUAL) == Decimal("0.00")


def test_cost_ledger_refuses_an_unsupported_currency(scene):
    from apps.finance import services_cost

    with pytest.raises(err.BusinessRuleViolation) as caught:
        services_cost.record_posted(
            scene["company"],
            project=scene["project"],
            cost_code=scene["code"],
            basis=_BASIS.ACTUAL,
            source_type=_SOURCE_TXN.MANUAL,
            transaction_date=TODAY,
            amount="1000.00",
            currency="EUR",
            actor=scene["owner"],
        )
    # ҚАРОРИ 3: ҳамон КОД, фарқ танҳо дар ``check``.
    assert caught.value.details["reason"] == "multi_currency_unsupported"
    assert caught.value.details["check"] == "unsupported_currency"


# =============================================================================
# P1 — идемпотентӣ пас аз сторно ва «тақсимнашуда»-и варамида
# =============================================================================
def test_reference_of_a_reversed_payment_is_not_silently_reused(scene):
    """201 бо сатри ``reversed`` ба муҳосиб мегуфт «пул сабт шуд» — вале не."""
    invoice = _approved_invoice(
        scene["manager"], scene["director"], scene["project"], scene["code"], total="120000.00"
    )
    reference = f"TJBANK-{_tag()}"
    first = _pay(
        scene["manager"],
        scene["project"],
        invoice=invoice["id"],
        amount="50000.00",
        payment_reference=reference,
    )
    assert first.status_code == 201, first.data
    payment = PaymentRecord.objects.get(pk=first.data["id"])
    undone = scene["manager"].post(
        f"{PAYMENTS_URL}{first.data['id']}/reverse/",
        {"expected_version": payment.row_version, "reason": "Хатои реквизит"},
        format="json",
    )
    assert undone.status_code == 200, undone.data

    again = _pay(
        scene["manager"],
        scene["project"],
        invoice=invoice["id"],
        amount="60000.00",
        payment_reference=reference,
    )
    assert again.status_code == 409, again.data
    assert again.json()["error"]["details"]["reason"] == "payment_reference_not_reusable"
    assert VendorInvoice.objects.get(pk=invoice["id"]).paid_amount == Decimal("0.00")


def test_unallocated_does_not_sum_actual_and_cash_together(scene):
    """Ҳамон як хариди воқеӣ набояд ду бор «бе соҳиб» ҳисоб шавад."""
    from apps.finance import services_cost

    invoice = _approved_invoice(
        scene["manager"], scene["director"], scene["project"], scene["code"], total="12500.00"
    )
    paid = _pay(scene["manager"], scene["project"], invoice=invoice["id"], amount="12500.00")
    assert paid.status_code == 201, paid.data

    summary = services_cost.project_cost_summary(scene["project"])
    assert summary["actual"] == "12500.00"
    assert summary["cash"] == "12500.00"
    # 25 000 мебуд, агар ``cash`` ба ҳисоб гирифта мешуд.
    assert summary["unallocated"] == "12500.00"
