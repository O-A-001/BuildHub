"""Phase 7.6 — хароҷоти воқеӣ, тақсим ва интиқол.

*** ЧАРО ИН ҶО ``pytest.mark.urls`` НЕСТ (дарси Phase 4.5/5) ***

Тестҳо маҳз ``ROOT_URLCONF``-и ВОҚЕИРО мезананд: router-и молия дар
``apps/finance/urls.py`` сабт шудааст ва ``apps/common/api/urls_v1.py`` онро бо
префикси ``finance/`` васл мекунад. URLconf-и «шахсӣ» маҳз ҳамон wiring-ро
намесанҷид, ки корбар мебинад.

*** ТЕСТИ МАРКАЗӢ ***

``test_grn_accrual_is_released_when_invoice_becomes_actual`` — қабули мол
accrual месозад, ҳисобномаи ҳамон қабул actual месозад ва accrual-ро сторно
мекунад. Агар ин занҷир вайрон шавад, хароҷоти лоиҳа ДУ БАРОБАР мешавад ва
ҳеҷ чизи дигар нашикастааст — маҳз барои ҳамин тест ин ҷо мавҷуд аст.
"""

from __future__ import annotations

import datetime as dt
import uuid
from decimal import Decimal

import pytest

from apps.audit.models import AuditEvent
from apps.construction.models import WorkBreakdownNode
from apps.finance import services_commitment, services_cost, services_costcodes
from apps.finance.models_cost import CostAllocation, CostTransfer, ProjectCostTransaction
from apps.finance.models_foundation import FinancialPeriod
from apps.finance.models_invoice import PaymentRecord, VendorInvoice
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.procurement import services_orders, services_suppliers
from apps.procurement.models_foundation import ProcurementSettings
from apps.procurement.models_orders import PurchaseOrder
from apps.projects.models import Project
from apps.warehouse import services_receiving
from apps.warehouse.models_catalog import Material, UnitOfMeasure
from apps.warehouse.models_stock import Warehouse

pytestmark = [pytest.mark.django_db]

TXN_URL = "/api/v1/finance/cost-transactions/"
ALLOC_URL = "/api/v1/finance/cost-allocations/"
TRANSFER_URL = "/api/v1/finance/cost-transfers/"

TODAY = dt.date(2026, 4, 1)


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


def _project(company, code="PRJ1", name="Осмон Резиденс") -> Project:
    return Project.objects.create(company=company, name=name, code=code)


def _cost_code(company, code="01"):
    return services_costcodes.create_cost_code(company, code=code, name=f"Хароҷоти {code}")


def _payload(project, code, **overrides):
    payload = {
        "project": str(project.pk),
        "cost_code": str(code.pk),
        "basis": "actual",
        "transaction_date": TODAY.isoformat(),
        "amount": "1000.00",
        "description": "Бетон М300",
    }
    payload.update(overrides)
    return payload


def _create(client, project, code, **overrides):
    response = client.post(TXN_URL, _payload(project, code, **overrides), format="json")
    assert response.status_code == 201, response.data
    return response.data


def _post_txn(client, txn_id, version):
    return client.post(f"{TXN_URL}{txn_id}/post/", {"expected_version": version}, format="json")


def _posted(client, project, code, **overrides):
    """Сатри ба ledger даровардашуда."""
    created = _create(client, project, code, **overrides)
    response = _post_txn(client, created["id"], created["row_version"])
    assert response.status_code == 200, response.data
    return response.data


# --- саҳнаи қабули мол (GRN) --------------------------------------------------
def _grn_scene(company, owner, project, *, quantity="10", unit_price="100.0000"):
    """PO-и лоиҳадор -> GRN-и постшуда. ``apps/warehouse`` ТАНҲО хонда мешавад."""
    ProcurementSettings.objects.create(company=company)
    unit = UnitOfMeasure.objects.create(
        company=company, code="kg", name="кг", category=UnitOfMeasure.Category.MASS
    )
    material = Material.objects.create(
        company=company,
        sku="CEM-001",
        name="Семент",
        base_unit=unit,
        status=Material.Status.ACTIVE,
    )
    warehouse = Warehouse.objects.create(company=company, code="WH1", name="Анбори марказӣ")
    supplier = services_suppliers.create_supplier(
        company, actor=owner, legal_name="Металл Сервис ҶДММ", tax_id=""
    )
    order = services_orders.create_purchase_order(
        company,
        actor=owner,
        supplier=supplier,
        warehouse=warehouse,
        project=project,
        lines=[
            {
                "material": material,
                "quantity": Decimal(quantity),
                "unit": unit,
                "unit_price": Decimal(unit_price),
            }
        ],
    )
    order.status = PurchaseOrder.Status.ISSUED
    order.save(update_fields=["status", "updated_at"])

    receipt = services_receiving.create_receipt(
        company,
        actor=owner,
        warehouse=warehouse,
        order=order,
        lines=[
            {
                "material": material,
                "quantity_received": Decimal(quantity),
                "order_line": order.lines.get(),
            }
        ],
    )
    receipt = services_receiving.receive_receipt(
        receipt, actor=owner, expected_version=receipt.row_version
    )
    receipt = services_receiving.post_receipt(
        receipt, actor=owner, expected_version=receipt.row_version
    )
    return order, receipt


class _FakeInvoice:
    """Ҷойгузини ҳисобнома — қарордоди duck-typing-ро ТАНҲО месанҷад.

    Ин ҷо маҳз ҳамон атрибутҳое ҳастанд, ки ``actual_from_invoice`` мехонад ва
    ҳеҷ чизи зиёдатӣ. Ҳамин тавр мантиқи хароҷот аз модели мушаххас ОЗОД
    мемонад: он бо ҳар объекте кор мекунад, ки ин қарордодро иҷро кунад
    (импорт, миграцияи системаи кӯҳна, ҳисобномаи ояндаи навъи дигар).

    Ҳамгироӣ бо модели ВОҚЕИИ ``VendorInvoice`` алоҳида санҷида мешавад —
    ниг. ``test_real_vendor_invoice_releases_the_grn_accrual``.
    """

    def __init__(self, *, company, project, cost_code, total_amount, order, status="approved"):
        self.pk = uuid.uuid4()
        self.company = company
        self.project = project
        self.cost_code = cost_code
        self.total_amount = Decimal(total_amount)
        self.currency = "TJS"
        self.status = status
        self.number = "INV-2026-000001"
        self.invoice_date = TODAY
        self.order_id = order.pk


class _FakePayment:
    """Ҷойгузини пардохт — ниг. ``_FakeInvoice``."""

    def __init__(self, *, company, project, cost_code, amount, status="posted"):
        self.pk = uuid.uuid4()
        self.company = company
        self.project = project
        self.cost_code = cost_code
        self.amount = Decimal(amount)
        self.currency = "TJS"
        self.status = status
        self.number = "PAY-2026-000001"
        self.payment_date = TODAY


@pytest.fixture
def scene(make_company, make_user, auth_client):
    """Ширкат + муҳосиб (manage_cost) + директор (approve_budget) + лоиҳа."""
    company, owner, _ = make_company()
    accountant, director = make_user(), make_user()
    _member(company, accountant)
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    return {
        "company": company,
        "owner": owner,
        "project": project,
        "code": code,
        "client": auth_client(accountant, company),
        "director": auth_client(director, company),
    }


# =============================================================================
# ҲИСОБИ ДУКАРАТА — сабаби вуҷуди тамоми ин мавҷ
# =============================================================================
def test_same_source_and_basis_twice_is_double_count(scene):
    """Ҳамон манбаъ + ҳамон ченак ду бор -> 422, на сатри дуюм."""
    client, project, code = scene["client"], scene["project"], scene["code"]
    source_id = str(uuid.uuid4())
    _create(client, project, code, source_type="vendor_invoice", source_id=source_id)

    duplicate = client.post(
        TXN_URL,
        _payload(project, code, source_type="vendor_invoice", source_id=source_id),
        format="json",
    )
    assert duplicate.status_code == 422, duplicate.data
    assert duplicate.json()["error"]["code"] == "cost_double_count"
    assert ProjectCostTransaction.objects.filter(source_id=source_id).count() == 1


def test_same_source_in_another_basis_is_allowed(scene):
    """Як ҳуҷҷат дар ДУ ченаки гуногун — ин ҳисоби дукарата НЕСТ.

    Ҳамон ҳисобнома ҳам ``actual`` (хароҷот) ҳам ``cash`` (пардохт) дошта
    метавонад: ин ду ҷавоб ба ду саволи гуногунанд.
    """
    client, project, code = scene["client"], scene["project"], scene["code"]
    source_id = str(uuid.uuid4())
    _create(client, project, code, basis="actual", source_id=source_id)
    second = client.post(
        TXN_URL, _payload(project, code, basis="cash", source_id=source_id), format="json"
    )
    assert second.status_code == 201, second.data


def test_manual_rows_without_source_never_collide(scene):
    """Сабтҳои дастӣ (``source_id`` холӣ) аз маҳдудияти ягонагӣ берунанд."""
    client, project, code = scene["client"], scene["project"], scene["code"]
    _create(client, project, code)
    second = client.post(TXN_URL, _payload(project, code), format="json")
    assert second.status_code == 201, second.data
    assert ProjectCostTransaction.objects.filter(project=project).count() == 2


def test_grn_posting_creates_accrual_measure(scene):
    company, owner, project = scene["company"], scene["owner"], scene["project"]
    _order, receipt = _grn_scene(company, owner, project)

    accrual = services_cost.accrue_from_goods_receipt(receipt, cost_code=scene["code"])

    assert accrual is not None
    # 10 кг × 100.0000 = 1 000.00 — миқдори ҚАБУЛШУДА, на фармоишшуда.
    assert accrual.amount == Decimal("1000.00")
    assert accrual.basis == ProjectCostTransaction.Basis.ACCRUAL
    assert accrual.status == ProjectCostTransaction.Status.POSTED
    assert accrual.source_id == receipt.pk


def test_grn_accrual_is_released_when_invoice_becomes_actual(scene):
    """*** ТЕСТИ МАРКАЗӢ: ҷамъ ДУ БАРОБАР НАМЕШАВАД ***

    Занҷир: GRN -> accrual 1 000; ҳисобномаи ҳамон GRN тасдиқ -> actual 1 000
    ВА accrual сторно. Агар сторно набошад, лоиҳа 2 000 хароҷот нишон медод.
    """
    company, owner, project, code = (
        scene["company"],
        scene["owner"],
        scene["project"],
        scene["code"],
    )
    order, receipt = _grn_scene(company, owner, project)
    services_cost.accrue_from_goods_receipt(receipt, cost_code=code)

    before = services_cost.project_cost_summary(project)
    assert before["accrual"] == "1000.00"
    assert before["actual"] == "0.00"

    invoice = _FakeInvoice(
        company=company, project=project, cost_code=code, total_amount="1000.00", order=order
    )
    actual = services_cost.actual_from_invoice(invoice)

    assert actual is not None
    after = services_cost.project_cost_summary(project)
    # Accrual сторно шуд — ҷуфти «аслӣ + баръакс» ба сифр афтод.
    assert after["accrual"] == "0.00"
    assert after["actual"] == "1000.00"
    # Маҳз ин баробарӣ ҳисоби дукаратаро мебандад.
    assert Decimal(after["accrual"]) + Decimal(after["actual"]) == Decimal("1000.00")

    accrual_row = ProjectCostTransaction.objects.get(
        source_id=receipt.pk, basis=ProjectCostTransaction.Basis.ACCRUAL
    )
    assert accrual_row.status == ProjectCostTransaction.Status.REVERSED
    assert accrual_row.reversed_by is not None
    assert accrual_row.reversed_by.amount == Decimal("-1000.00")
    # Сатри сторно манбаъ надорад — вагарна ба маҳдудияти ягонагӣ мезад.
    assert accrual_row.reversed_by.source_id is None


def test_reaccrual_after_invoice_does_not_resurrect_the_cost(scene):
    """Даъвати такрории accrual пас аз ҳисобнома сатри НАВ намесозад."""
    company, owner, project, code = (
        scene["company"],
        scene["owner"],
        scene["project"],
        scene["code"],
    )
    order, receipt = _grn_scene(company, owner, project)
    services_cost.accrue_from_goods_receipt(receipt, cost_code=code)
    invoice = _FakeInvoice(
        company=company, project=project, cost_code=code, total_amount="1000.00", order=order
    )
    services_cost.actual_from_invoice(invoice)

    again = services_cost.accrue_from_goods_receipt(receipt, cost_code=code)

    assert again.status == ProjectCostTransaction.Status.REVERSED
    summary = services_cost.project_cost_summary(project)
    assert summary["accrual"] == "0.00"
    assert summary["actual"] == "1000.00"


def test_invoice_actual_is_idempotent(scene):
    """Тасдиқи такрории ҳисобнома сатри дуюм намесозад."""
    company, owner, project, code = (
        scene["company"],
        scene["owner"],
        scene["project"],
        scene["code"],
    )
    order, receipt = _grn_scene(company, owner, project)
    services_cost.accrue_from_goods_receipt(receipt, cost_code=code)
    invoice = _FakeInvoice(
        company=company, project=project, cost_code=code, total_amount="1000.00", order=order
    )

    first = services_cost.actual_from_invoice(invoice)
    second = services_cost.actual_from_invoice(invoice)

    assert first.pk == second.pk
    assert (
        ProjectCostTransaction.objects.filter(
            source_id=invoice.pk, basis=ProjectCostTransaction.Basis.ACTUAL
        ).count()
        == 1
    )
    assert services_cost.project_cost_summary(project)["actual"] == "1000.00"


def test_release_accrual_without_accrual_is_noop(scene):
    """Ҳисобномаи бе GRN набояд 422 диҳад — accrual танҳо набуд."""
    company, project, code = scene["company"], scene["project"], scene["code"]
    released = services_cost.release_accrual(uuid.uuid4(), company, reason="тест")
    assert released is None
    assert services_cost.project_cost_summary(project)["accrual"] == "0.00"
    assert code.pk is not None


def test_unapproved_invoice_never_becomes_actual(scene):
    company, project, code = scene["company"], scene["project"], scene["code"]
    order, _receipt = _grn_scene(company, scene["owner"], project)
    draft = _FakeInvoice(
        company=company,
        project=project,
        cost_code=code,
        total_amount="1000.00",
        order=order,
        status="draft",
    )
    from apps.common import exceptions as err

    with pytest.raises(err.BusinessRuleViolation) as excinfo:
        services_cost.actual_from_invoice(draft)
    assert excinfo.value.details["reason"] == "invoice_not_approved"


# =============================================================================
# СЕ ЧЕНАКИ ҶУДО
# =============================================================================
def test_summary_keeps_four_measures_separate(scene):
    """Ҳамон як хариди 1 000 дар чор ченак — ва ҳеҷ ҷамъи умумӣ."""
    company, owner, project, code = (
        scene["company"],
        scene["owner"],
        scene["project"],
        scene["code"],
    )
    order, receipt = _grn_scene(company, owner, project)
    services_commitment.sync_purchase_order_commitment(order, actor=owner)
    services_cost.accrue_from_goods_receipt(receipt, cost_code=code)
    payment = _FakePayment(company=company, project=project, cost_code=code, amount="400.00")
    services_cost.cash_from_payment(payment)

    summary = services_cost.project_cost_summary(project)

    assert summary["committed"] == "1000.00"
    assert summary["accrual"] == "1000.00"
    assert summary["actual"] == "0.00"
    assert summary["cash"] == "400.00"
    # Калиди «ҷамъи умумӣ» ҚАСДАН вуҷуд надорад — ниг. docstring-и сервис.
    assert "total" not in summary
    assert "grand_total" not in summary


def test_summary_endpoint_requires_project_and_scopes_to_tenant(
    scene, make_company, make_user, auth_client
):
    client, project = scene["client"], scene["project"]
    missing = client.get(f"{TXN_URL}summary/")
    assert missing.status_code == 400, missing.data

    other, _owner, _ = make_company(name="Дигар ҶДММ", slug="digar-cost-1")
    foreign = _project(other, code="OTH")
    stolen = client.get(f"{TXN_URL}summary/?project={foreign.pk}")
    assert stolen.status_code == 404, stolen.data

    ok = client.get(f"{TXN_URL}summary/?project={project.pk}")
    assert ok.status_code == 200, ok.data
    assert set(ok.data) >= {"committed", "accrual", "actual", "cash", "unallocated"}


def test_cash_never_adds_to_actual(scene):
    """Пардохт хароҷоти НАВ намесозад — танҳо ченаки сеюмро пур мекунад."""
    company, project, code = scene["company"], scene["project"], scene["code"]
    order, receipt = _grn_scene(company, scene["owner"], project)
    services_cost.accrue_from_goods_receipt(receipt, cost_code=code)
    invoice = _FakeInvoice(
        company=company, project=project, cost_code=code, total_amount="1000.00", order=order
    )
    services_cost.actual_from_invoice(invoice)
    services_cost.cash_from_payment(
        _FakePayment(company=company, project=project, cost_code=code, amount="1000.00")
    )

    summary = services_cost.project_cost_summary(project)
    assert summary["actual"] == "1000.00"
    assert summary["cash"] == "1000.00"


# =============================================================================
# Тағйирнопазирии сатри postshuda ва сторно
# =============================================================================
def test_posted_transaction_cannot_be_patched(scene):
    client, project, code = scene["client"], scene["project"], scene["code"]
    posted = _posted(client, project, code)

    response = client.patch(
        f"{TXN_URL}{posted['id']}/",
        {"amount": "5000.00", "expected_version": posted["row_version"]},
        format="json",
    )
    assert response.status_code == 409, response.data
    assert response.json()["error"]["details"]["reason"] == "cost_transaction_immutable"
    assert ProjectCostTransaction.objects.get(pk=posted["id"]).amount == Decimal("1000.00")


def test_posted_transaction_cannot_be_deleted(scene):
    client, project, code = scene["client"], scene["project"], scene["code"]
    posted = _posted(client, project, code)

    response = client.delete(
        f"{TXN_URL}{posted['id']}/",
        {"expected_version": posted["row_version"]},
        format="json",
    )
    assert response.status_code == 409, response.data
    assert ProjectCostTransaction.objects.filter(pk=posted["id"]).exists()


def test_pending_transaction_is_editable_and_deletable(scene):
    client, project, code = scene["client"], scene["project"], scene["code"]
    created = _create(client, project, code)

    patched = client.patch(
        f"{TXN_URL}{created['id']}/",
        {"amount": "1500.00", "expected_version": created["row_version"]},
        format="json",
    )
    assert patched.status_code == 200, patched.data
    assert patched.data["amount"] == "1500.00"

    removed = client.delete(
        f"{TXN_URL}{created['id']}/",
        {"expected_version": patched.data["row_version"]},
        format="json",
    )
    assert removed.status_code == 204
    assert ProjectCostTransaction.objects.filter(pk=created["id"]).count() == 0


def test_reverse_creates_opposite_row_and_nets_to_zero(scene):
    client, project, code = scene["client"], scene["project"], scene["code"]
    posted = _posted(client, project, code)

    response = client.post(
        f"{TXN_URL}{posted['id']}/reverse/",
        {"expected_version": posted["row_version"], "reason": "Ҳуҷҷати нодуруст"},
        format="json",
    )
    assert response.status_code == 201, response.data
    assert response.data["reversal"]["amount"] == "-1000.00"
    assert response.data["transaction"]["status"] == "reversed"
    # Ledger ба сифр афтод: ҷуфт ҳисоб мешавад, на танҳо ``posted``.
    assert services_cost.project_cost_summary(project)["actual"] == "0.00"


def test_reverse_twice_is_rejected(scene):
    client, project, code = scene["client"], scene["project"], scene["code"]
    posted = _posted(client, project, code)
    first = client.post(
        f"{TXN_URL}{posted['id']}/reverse/",
        {"expected_version": posted["row_version"], "reason": "Хато"},
        format="json",
    )
    assert first.status_code == 201, first.data

    again = client.post(
        f"{TXN_URL}{posted['id']}/reverse/",
        {
            "expected_version": first.data["transaction"]["row_version"],
            "reason": "Боз як бор",
        },
        format="json",
    )
    assert again.status_code == 409, again.data
    assert again.json()["error"]["details"]["reason"] == "cost_transaction_not_posted"


def test_reverse_requires_reason(scene):
    client, project, code = scene["client"], scene["project"], scene["code"]
    posted = _posted(client, project, code)

    response = client.post(
        f"{TXN_URL}{posted['id']}/reverse/",
        {"expected_version": posted["row_version"], "reason": ""},
        format="json",
    )
    assert response.status_code == 400, response.data


def test_pending_transaction_cannot_be_reversed(scene):
    client, project, code = scene["client"], scene["project"], scene["code"]
    created = _create(client, project, code)

    response = client.post(
        f"{TXN_URL}{created['id']}/reverse/",
        {"expected_version": created["row_version"], "reason": "Пеш аз пост"},
        format="json",
    )
    assert response.status_code == 409, response.data
    assert response.json()["error"]["details"]["reason"] == "cost_transaction_not_posted"


def test_post_is_idempotent(scene):
    client, project, code = scene["client"], scene["project"], scene["code"]
    created = _create(client, project, code)
    first = _post_txn(client, created["id"], created["row_version"])
    assert first.status_code == 200, first.data

    again = _post_txn(client, created["id"], first.data["row_version"])
    assert again.status_code == 200, again.data
    assert again.data["row_version"] == first.data["row_version"]


def test_zero_amount_is_rejected(scene):
    client, project, code = scene["client"], scene["project"], scene["code"]
    response = client.post(TXN_URL, _payload(project, code, amount="0.00"), format="json")
    assert response.status_code == 400, response.data


# =============================================================================
# Тақсим (allocation)
# =============================================================================
def _allocate(client, txn, rows, version):
    return client.post(
        f"{TXN_URL}{txn}/allocations/",
        {"expected_version": version, "allocations": rows},
        format="json",
    )


def test_allocation_total_cannot_exceed_transaction_amount(scene):
    client, project, code = scene["client"], scene["project"], scene["code"]
    second = _cost_code(scene["company"], code="02")
    created = _create(client, project, code)

    response = _allocate(
        client,
        created["id"],
        [
            {"cost_code": str(code.pk), "amount": "700.00"},
            {"cost_code": str(second.pk), "amount": "400.00"},
        ],
        created["row_version"],
    )
    assert response.status_code == 422, response.data
    assert response.json()["error"]["code"] == "cost_allocation_invalid"
    # Ҳеҷ сатре сохта нашуд — тамоми дархост дар як транзаксия аст.
    assert CostAllocation.objects.filter(transaction_id=created["id"]).count() == 0


def test_partial_allocation_leaves_unallocated_remainder(scene):
    client, project, code = scene["client"], scene["project"], scene["code"]
    created = _create(client, project, code)

    response = _allocate(
        client,
        created["id"],
        [{"cost_code": str(code.pk), "amount": "250.00"}],
        created["row_version"],
    )
    assert response.status_code == 201, response.data
    assert response.data["allocated_amount"] == "250.00"
    assert response.data["unallocated_amount"] == "750.00"


def test_allocation_percentage_is_server_computed(scene):
    client, project, code = scene["client"], scene["project"], scene["code"]
    created = _create(client, project, code)

    response = _allocate(
        client,
        created["id"],
        [{"cost_code": str(code.pk), "amount": "250.00"}],
        created["row_version"],
    )
    assert response.status_code == 201, response.data
    allocation = CostAllocation.objects.get(transaction_id=created["id"])
    assert allocation.percentage == Decimal("25.00")


def test_allocation_rejects_wbs_node_of_another_project(scene):
    client, project, code = scene["client"], scene["project"], scene["code"]
    other_project = _project(scene["company"], code="PRJ2", name="Лоиҳаи дуюм")
    node = WorkBreakdownNode.objects.create(
        company=scene["company"], project=other_project, code="WBS-1", name="Гиреҳи бегона"
    )
    created = _create(client, project, code)

    response = _allocate(
        client,
        created["id"],
        [{"cost_code": str(code.pk), "amount": "100.00", "wbs_node": str(node.pk)}],
        created["row_version"],
    )
    assert response.status_code == 422, response.data
    assert response.json()["error"]["code"] == "cost_allocation_invalid"
    assert response.json()["error"]["details"]["field"] == "wbs_node"


def test_allocation_can_be_added_to_posted_transaction(scene):
    """Тақсими баъдина иҷозат аст — ҳисобнома аксар вақт дертар тақсим мешавад."""
    client, project, code = scene["client"], scene["project"], scene["code"]
    posted = _posted(client, project, code)

    response = _allocate(
        client,
        posted["id"],
        [{"cost_code": str(code.pk), "amount": "600.00"}],
        posted["row_version"],
    )
    assert response.status_code == 201, response.data
    assert response.data["unallocated_amount"] == "400.00"


def test_allocation_of_posted_transaction_cannot_be_edited(scene):
    client, project, code = scene["client"], scene["project"], scene["code"]
    posted = _posted(client, project, code)
    _allocate(
        client,
        posted["id"],
        [{"cost_code": str(code.pk), "amount": "600.00"}],
        posted["row_version"],
    )
    allocation = CostAllocation.objects.get(transaction_id=posted["id"])

    patched = client.patch(
        f"{ALLOC_URL}{allocation.pk}/",
        {"amount": "900.00", "expected_version": allocation.row_version},
        format="json",
    )
    assert patched.status_code == 409, patched.data
    assert patched.json()["error"]["details"]["reason"] == "cost_allocation_immutable"

    removed = client.delete(
        f"{ALLOC_URL}{allocation.pk}/",
        {"expected_version": allocation.row_version},
        format="json",
    )
    assert removed.status_code == 409, removed.data
    assert CostAllocation.objects.filter(pk=allocation.pk).exists()


def test_allocation_of_pending_transaction_is_editable(scene):
    client, project, code = scene["client"], scene["project"], scene["code"]
    created = _create(client, project, code)
    _allocate(
        client,
        created["id"],
        [{"cost_code": str(code.pk), "amount": "300.00"}],
        created["row_version"],
    )
    allocation = CostAllocation.objects.get(transaction_id=created["id"])

    patched = client.patch(
        f"{ALLOC_URL}{allocation.pk}/",
        {"amount": "800.00", "expected_version": allocation.row_version},
        format="json",
    )
    assert patched.status_code == 200, patched.data
    assert patched.data["amount"] == "800.00"
    assert patched.data["percentage"] == "80.00"


def test_negative_transaction_cannot_be_allocated(scene):
    """Сатри сторно/интиқоли манфӣ тақсим намешавад."""
    client, project, code = scene["client"], scene["project"], scene["code"]
    posted = _posted(client, project, code)
    reversal = client.post(
        f"{TXN_URL}{posted['id']}/reverse/",
        {"expected_version": posted["row_version"], "reason": "Хато"},
        format="json",
    ).data["reversal"]

    response = _allocate(
        client,
        reversal["id"],
        [{"cost_code": str(code.pk), "amount": "100.00"}],
        reversal["row_version"],
    )
    assert response.status_code == 422, response.data
    assert response.json()["error"]["code"] == "cost_allocation_invalid"


def test_unallocated_is_reported_in_project_summary(scene):
    client, project, code = scene["client"], scene["project"], scene["code"]
    posted = _posted(client, project, code)
    _allocate(
        client,
        posted["id"],
        [{"cost_code": str(code.pk), "amount": "400.00"}],
        posted["row_version"],
    )

    summary = services_cost.project_cost_summary(project)
    assert summary["unallocated"] == "600.00"


# =============================================================================
# Интиқол (transfer)
# =============================================================================
def _transfer_payload(project, source, target, **overrides):
    payload = {
        "project": str(project.pk),
        "from_cost_code": str(source.pk),
        "to_cost_code": str(target.pk),
        "amount": "300.00",
        "transfer_date": TODAY.isoformat(),
        "reason": "Хароҷот ба коди нодуруст афтод",
    }
    payload.update(overrides)
    return payload


def test_transfer_to_the_same_cost_code_is_rejected(scene):
    client, project, code = scene["client"], scene["project"], scene["code"]
    response = client.post(TRANSFER_URL, _transfer_payload(project, code, code), format="json")
    assert response.status_code == 422, response.data
    assert response.json()["error"]["code"] == "cost_transfer_invalid"


def test_transfer_requires_reason(scene):
    client, project, code = scene["client"], scene["project"], scene["code"]
    target = _cost_code(scene["company"], code="02")
    response = client.post(
        TRANSFER_URL, _transfer_payload(project, code, target, reason=""), format="json"
    )
    assert response.status_code == 400, response.data


def test_transfer_apply_creates_two_rows_and_never_touches_the_original(scene):
    """Сатри аслӣ даст намехӯрад — ду сатри НАВ месозад."""
    client, director = scene["client"], scene["director"]
    project, code = scene["project"], scene["code"]
    target = _cost_code(scene["company"], code="02")
    original = _posted(client, project, code)

    transfer = client.post(TRANSFER_URL, _transfer_payload(project, code, target), format="json")
    assert transfer.status_code == 201, transfer.data
    approved = director.post(
        f"{TRANSFER_URL}{transfer.data['id']}/approve/",
        {"expected_version": transfer.data["row_version"]},
        format="json",
    )
    assert approved.status_code == 200, approved.data
    applied = client.post(
        f"{TRANSFER_URL}{transfer.data['id']}/apply/",
        {"expected_version": approved.data["row_version"]},
        format="json",
    )
    assert applied.status_code == 200, applied.data
    assert applied.data["status"] == "applied"

    row = CostTransfer.objects.get(pk=transfer.data["id"])
    assert row.from_transaction.amount == Decimal("-300.00")
    assert row.to_transaction.amount == Decimal("300.00")
    assert row.from_transaction.cost_code_id == code.pk
    assert row.to_transaction.cost_code_id == target.pk

    # Сатри аслӣ дар ҳама ҳол даст нахӯрда мемонад.
    untouched = ProjectCostTransaction.objects.get(pk=original["id"])
    assert untouched.amount == Decimal("1000.00")
    assert untouched.cost_code_id == code.pk
    assert untouched.row_version == original["row_version"]

    # Ҷамъи лоиҳа тағйир наёфт — танҳо тақсим аз рӯи кодҳо иваз шуд.
    assert services_cost.project_cost_summary(project)["actual"] == "1000.00"


def test_transfer_cannot_be_applied_before_approval(scene):
    client, project, code = scene["client"], scene["project"], scene["code"]
    target = _cost_code(scene["company"], code="02")
    transfer = client.post(TRANSFER_URL, _transfer_payload(project, code, target), format="json")

    response = client.post(
        f"{TRANSFER_URL}{transfer.data['id']}/apply/",
        {"expected_version": transfer.data["row_version"]},
        format="json",
    )
    assert response.status_code == 422, response.data
    assert response.json()["error"]["details"]["reason"] == "transfer_not_approved"
    assert ProjectCostTransaction.objects.filter(project=project).count() == 0


def test_transfer_approval_requires_budget_permission(scene):
    """Муҳосиб интиқол месозад, вале ТАСДИҚ намекунад."""
    client, project, code = scene["client"], scene["project"], scene["code"]
    target = _cost_code(scene["company"], code="02")
    transfer = client.post(TRANSFER_URL, _transfer_payload(project, code, target), format="json")
    assert transfer.status_code == 201, transfer.data

    denied = client.post(
        f"{TRANSFER_URL}{transfer.data['id']}/approve/",
        {"expected_version": transfer.data["row_version"]},
        format="json",
    )
    assert denied.status_code == 403, denied.data
    assert denied.json()["error"]["details"]["required_permission"] == "finance.approve_budget"


def test_transfer_apply_is_idempotent(scene):
    client, director = scene["client"], scene["director"]
    project, code = scene["project"], scene["code"]
    target = _cost_code(scene["company"], code="02")
    transfer = client.post(
        TRANSFER_URL, _transfer_payload(project, code, target), format="json"
    ).data
    approved = director.post(
        f"{TRANSFER_URL}{transfer['id']}/approve/",
        {"expected_version": transfer["row_version"]},
        format="json",
    ).data
    first = client.post(
        f"{TRANSFER_URL}{transfer['id']}/apply/",
        {"expected_version": approved["row_version"]},
        format="json",
    )
    assert first.status_code == 200, first.data

    again = client.post(
        f"{TRANSFER_URL}{transfer['id']}/apply/",
        {"expected_version": first.data["row_version"]},
        format="json",
    )
    assert again.status_code == 200, again.data
    # Такрор сатрҳои иловагӣ намесозад.
    assert ProjectCostTransaction.objects.filter(project=project).count() == 2


# =============================================================================
# Давраи молиявӣ
# =============================================================================
def _period(company, *, status, year=TODAY.year, month=TODAY.month):
    return FinancialPeriod.objects.create(company=company, year=year, month=month, status=status)


def test_locked_period_blocks_new_cost_transaction(scene):
    client, project, code = scene["client"], scene["project"], scene["code"]
    _period(scene["company"], status=FinancialPeriod.Status.LOCKED)

    response = client.post(TXN_URL, _payload(project, code), format="json")
    assert response.status_code == 422, response.data
    assert response.json()["error"]["code"] == "finance_period_locked"


def test_locked_period_blocks_posting_an_existing_row(scene):
    """Давра пас аз сохтани сатр баста шуд — пост дигар намегузарад."""
    client, project, code = scene["client"], scene["project"], scene["code"]
    created = _create(client, project, code)
    _period(scene["company"], status=FinancialPeriod.Status.LOCKED)

    response = _post_txn(client, created["id"], created["row_version"])
    assert response.status_code == 422, response.data
    assert response.json()["error"]["code"] == "finance_period_locked"
    assert ProjectCostTransaction.objects.get(pk=created["id"]).status == "pending"


def test_closed_period_blocks_transfer(scene):
    client, project, code = scene["client"], scene["project"], scene["code"]
    target = _cost_code(scene["company"], code="02")
    _period(scene["company"], status=FinancialPeriod.Status.CLOSED)

    response = client.post(TRANSFER_URL, _transfer_payload(project, code, target), format="json")
    assert response.status_code == 422, response.data
    assert response.json()["error"]["details"]["reason"] == "period_closed"


# =============================================================================
# Tenant, иҷозат, version, audit
# =============================================================================
def test_cost_transactions_are_isolated_between_tenants(
    scene, make_company, make_user, auth_client
):
    client, project, code = scene["client"], scene["project"], scene["code"]
    created = _create(client, project, code)

    other, _owner, _ = make_company(name="Дигар ҶДММ", slug="digar-cost-2")
    outsider = make_user()
    _member(other, outsider)
    outsider_client = auth_client(outsider, other)

    assert outsider_client.get(f"{TXN_URL}{created['id']}/").status_code == 404
    assert outsider_client.get(TXN_URL).data["count"] == 0
    stolen = _post_txn(outsider_client, created["id"], created["row_version"])
    assert stolen.status_code == 404, stolen.data
    assert ProjectCostTransaction.objects.get(pk=created["id"]).status == "pending"


def test_cost_permission_matrix(scene, make_user, auth_client):
    """Муҳандис танҳо мебинад; муҳосиб сабт мекунад; тасдиқи интиқол — директор."""
    company, project, code = scene["company"], scene["project"], scene["code"]
    engineer = make_user()
    _member(company, engineer, role="engineer")
    _assign_to_project(company, engineer, project)
    engineer_client = auth_client(engineer, company)

    denied = engineer_client.post(TXN_URL, _payload(project, code), format="json")
    assert denied.status_code == 403, denied.data
    assert denied.json()["error"]["details"]["required_permission"] == "finance.manage_cost"

    created = _create(scene["client"], project, code)
    assert engineer_client.get(f"{TXN_URL}{created['id']}/").status_code == 200

    post_denied = _post_txn(engineer_client, created["id"], created["row_version"])
    assert post_denied.status_code == 403, post_denied.data


def test_cross_project_wbs_on_transaction_is_rejected(scene):
    client, project, code = scene["client"], scene["project"], scene["code"]
    other_project = _project(scene["company"], code="PRJ3", name="Лоиҳаи сеюм")
    node = WorkBreakdownNode.objects.create(
        company=scene["company"], project=other_project, code="WBS-9", name="Гиреҳи бегона"
    )

    response = client.post(TXN_URL, _payload(project, code, wbs_node=str(node.pk)), format="json")
    assert response.status_code == 400, response.data
    assert response.json()["error"]["details"]["field"] == "wbs_node"


def test_cross_tenant_project_is_not_found(scene, make_company):
    client, code = scene["client"], scene["code"]
    other, _owner, _ = make_company(name="Дигар ҶДММ", slug="digar-cost-3")
    foreign = _project(other, code="OTH")

    response = client.post(TXN_URL, _payload(foreign, code), format="json")
    assert response.status_code == 404, response.data


def test_stale_version_is_conflict(scene):
    client, project, code = scene["client"], scene["project"], scene["code"]
    created = _create(client, project, code)

    first = client.patch(
        f"{TXN_URL}{created['id']}/",
        {"description": "Матни нав", "expected_version": created["row_version"]},
        format="json",
    )
    assert first.status_code == 200, first.data

    stale = client.patch(
        f"{TXN_URL}{created['id']}/",
        {"description": "Матни кӯҳна", "expected_version": created["row_version"]},
        format="json",
    )
    assert stale.status_code == 409
    assert stale.json()["error"]["code"] == "stale_version"


def test_every_cost_mutation_is_audited(scene):
    client, director = scene["client"], scene["director"]
    project, code = scene["project"], scene["code"]
    target = _cost_code(scene["company"], code="02")
    posted = _posted(client, project, code)
    _allocate(
        client,
        posted["id"],
        [{"cost_code": str(code.pk), "amount": "100.00"}],
        posted["row_version"],
    )
    client.post(
        f"{TXN_URL}{posted['id']}/reverse/",
        {"expected_version": posted["row_version"], "reason": "Хато"},
        format="json",
    )
    transfer = client.post(
        TRANSFER_URL, _transfer_payload(project, code, target), format="json"
    ).data
    approved = director.post(
        f"{TRANSFER_URL}{transfer['id']}/approve/",
        {"expected_version": transfer["row_version"]},
        format="json",
    ).data
    client.post(
        f"{TRANSFER_URL}{transfer['id']}/apply/",
        {"expected_version": approved["row_version"]},
        format="json",
    )

    actions = set(
        AuditEvent.objects.filter(company=scene["company"]).values_list("action", flat=True)
    )
    assert {
        "finance_cost_transaction.created",
        "finance_cost_transaction.posted",
        "finance_cost_transaction.reversed",
        "finance_cost_allocation.created",
        "finance_cost_transfer.created",
        "finance_cost_transfer.approved",
        "finance_cost_transfer.applied",
    } <= actions


# =============================================================================
# Қарордоди ҳамгироӣ бо мавҷи 7.5 (моделҳои ВОҚЕӢ)
#
# Тестҳои боло duck-typing-ро бо ҷойгузин месанҷанд, то мантиқи хароҷот ба
# мавҷи 7.5 ВОБАСТА НАШАВАД. Ду тести поён баръакс — маҳз ҳамон wiring-ро бо
# моделҳои ВОҚЕИИ ``VendorInvoice``/``PaymentRecord`` месанҷанд. Агар мавҷи 7.5
# номи майдонеро иваз кунад (``total_amount``, ``invoice_date``,
# ``purchase_order``, ``payment_date``, ``amount``, ``status``), ҳамин ҷо сурх
# мешавад — на дар production пас аз як моҳ бо ҳисоботи дукарата.
# =============================================================================
def _real_invoice(company, project, order, *, total="1000.00", status="approved"):
    return VendorInvoice.objects.create(
        company=company,
        project=project,
        supplier=order.supplier,
        purchase_order=order,
        number="INV-2026-000001",
        invoice_number="SUP-77",
        invoice_date=TODAY,
        currency="TJS",
        subtotal=Decimal(total),
        total_amount=Decimal(total),
        status=status,
    )


def test_real_vendor_invoice_releases_the_grn_accrual(scene):
    """Қарордоди 7.5 -> 7.6 бо модели ВОҚЕӢ, на ҷойгузин."""
    company, owner, project, code = (
        scene["company"],
        scene["owner"],
        scene["project"],
        scene["code"],
    )
    order, receipt = _grn_scene(company, owner, project)
    services_cost.accrue_from_goods_receipt(receipt, cost_code=code)
    assert services_cost.project_cost_summary(project)["accrual"] == "1000.00"

    invoice = _real_invoice(company, project, order)
    # ``cost_code`` ошкоро дода мешавад: ``VendorInvoice``-и 7.5 майдони
    # ``cost_code`` НАДОРАД — ниг. ёддошти оркестратор.
    actual = services_cost.actual_from_invoice(invoice, cost_code=code)

    assert actual.amount == Decimal("1000.00")
    assert actual.source_id == invoice.pk
    summary = services_cost.project_cost_summary(project)
    assert summary["accrual"] == "0.00"
    assert summary["actual"] == "1000.00"


def test_real_payment_record_feeds_the_cash_measure(scene):
    company, owner, project, code = (
        scene["company"],
        scene["owner"],
        scene["project"],
        scene["code"],
    )
    order, _receipt = _grn_scene(company, owner, project)
    invoice = _real_invoice(company, project, order)
    payment = PaymentRecord.objects.create(
        company=company,
        project=project,
        supplier=order.supplier,
        invoice=invoice,
        number="PAY-2026-000001",
        payment_date=TODAY,
        currency="TJS",
        amount=Decimal("600.00"),
        status=PaymentRecord.Status.POSTED,
    )

    cash = services_cost.cash_from_payment(payment, cost_code=code)

    assert cash.amount == Decimal("600.00")
    assert cash.basis == ProjectCostTransaction.Basis.CASH
    summary = services_cost.project_cost_summary(project)
    assert summary["cash"] == "600.00"
    # Пардохт хароҷоти НАВ намесозад — ``actual`` даст нахӯрд.
    assert summary["actual"] == "0.00"
