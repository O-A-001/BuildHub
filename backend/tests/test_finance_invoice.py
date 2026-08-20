"""Phase 7.5 — ҳисобномаи таъминкунанда: ҷамъҳо, такрор, мутобиқати сеҷониба.

*** ЧАРО ИН ҶО ``pytest.mark.urls`` НЕСТ (дарси Phase 4.5/5) ***

Тестҳо маҳз ``ROOT_URLCONF``-и ВОҚЕИРО мезананд: router-и молия дар
``apps/finance/urls.py`` сабт шудааст ва ``apps/common/api/urls_v1.py`` онро бо
префикси ``finance/`` васл мекунад. URLconf-и «шахсӣ» маҳз ҳамон wiring-ро
намесанҷид, ки корбар мебинад.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal

import pytest

from apps.audit.models import AuditEvent
from apps.files.models import FileObject
from apps.finance import services_costcodes
from apps.finance.models_foundation import FinanceSettings, FinancialPeriod
from apps.finance.models_invoice import InvoiceAttachment, VendorInvoice
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.procurement.models_orders import PurchaseOrder, PurchaseOrderLine
from apps.procurement.models_suppliers import Supplier
from apps.projects.models import Project
from apps.warehouse.models_catalog import Material, UnitOfMeasure
from apps.warehouse.models_stock import Warehouse

pytestmark = [pytest.mark.django_db]

INVOICES_URL = "/api/v1/finance/invoices/"
LINES_URL = "/api/v1/finance/invoice-lines/"

TODAY = dt.date(2026, 4, 1)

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


def _cost_code(company, code=None):
    value = code or f"CC{_tag()}"
    return services_costcodes.create_cost_code(company, code=value, name=f"Хароҷоти {value}")


def _supplier(company, name="Металл Сервис ҶДММ") -> Supplier:
    return Supplier.objects.create(company=company, supplier_code=f"SUP-{_tag()}", legal_name=name)


def _settings(company, **kwargs) -> FinanceSettings:
    row, _ = FinanceSettings.objects.get_or_create(company=company)
    for key, value in kwargs.items():
        setattr(row, key, value)
    row.save()
    return row


def _po_line(company, supplier, *, quantity="10.000", price="100.0000", received="10.000"):
    """Сатри фармоиши харид бо миқдори қабулшудаи додашуда."""
    unit = UnitOfMeasure.objects.create(company=company, code=f"kg{_tag()}", name="кг")
    material = Material.objects.create(
        company=company,
        sku=f"M-{_tag()}",
        name="Мавод",
        base_unit=unit,
        status=Material.Status.ACTIVE,
    )
    warehouse = Warehouse.objects.create(company=company, code=f"WH-{_tag()}", name="Анбор")
    order = PurchaseOrder.objects.create(
        company=company,
        number=f"PO-{_tag()}",
        supplier=supplier,
        warehouse=warehouse,
        status=PurchaseOrder.Status.ISSUED,
    )
    line = PurchaseOrderLine.objects.create(
        company=company,
        order=order,
        material=material,
        quantity=Decimal(quantity),
        unit=unit,
        unit_price=Decimal(price),
        received_quantity=Decimal(received),
    )
    return order, line


def _payload(project, **overrides):
    payload = {
        "project": str(project.pk),
        "counterparty_name": "Пудратчии Сохтмон",
        "invoice_number": f"INV-EXT-{_tag()}",
        "invoice_date": TODAY.isoformat(),
        "due_date": (TODAY + dt.timedelta(days=30)).isoformat(),
    }
    payload.update(overrides)
    return payload


def _create(client, project, **overrides):
    response = client.post(INVOICES_URL, _payload(project, **overrides), format="json")
    assert response.status_code == 201, response.data
    return response.data


def _run(client, invoice_id, action, version, **body):
    return client.post(
        f"{INVOICES_URL}{invoice_id}/{action}/",
        {"expected_version": version, **body},
        format="json",
    )


def _approved(manager_client, director_client, project, **overrides):
    """Ҳисобномаи то ҳолати ``approved`` расонидашуда."""
    created = _create(manager_client, project, **overrides)
    submitted = _run(manager_client, created["id"], "submit", created["row_version"])
    assert submitted.status_code == 200, submitted.data
    approved = _run(director_client, created["id"], "approve", submitted.data["row_version"])
    assert approved.status_code == 200, approved.data
    return approved.data


def _line(code, **overrides):
    payload = {"cost_code": str(code.pk), "quantity": "10.000", "unit_rate": "100.0000"}
    payload.update(overrides)
    return payload


# =============================================================================
# Сохтан ва ҷамъҳои СЕРВЕР
# =============================================================================
def test_invoice_create_allocates_number_and_computes_totals(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    code = _cost_code(company)

    body = _create(
        auth_client(manager, company),
        project,
        lines=[
            _line(code, quantity="10.000", unit_rate="100.0000", tax_percent="18.00"),
            _line(code, quantity="2.000", unit_rate="50.5000"),
        ],
    )

    assert body["number"].startswith("INV-")
    assert body["status"] == "draft"
    # 10×100 = 1000.00, 2×50.5 = 101.00 -> subtotal 1101.00
    assert body["subtotal"] == "1101.00"
    # андоз танҳо аз сатри аввал: 1000 × 18% = 180.00
    assert body["tax_amount"] == "180.00"
    assert body["total_amount"] == "1281.00"
    assert body["paid_amount"] == "0.00"
    assert body["outstanding_amount"] == "1281.00"


def test_invoice_line_amount_is_server_computed(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    code = _cost_code(company)

    body = _create(
        auth_client(manager, company),
        project,
        lines=[_line(code, quantity="3.000", unit_rate="33.3333")],
    )

    # 3 × 33.3333 = 99.9999 -> quantize HALF_UP -> 100.00
    assert body["lines"][0]["amount"] == "100.00"
    assert body["total_amount"] == "100.00"


def test_invoice_client_total_claim_is_verified_not_trusted(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    code = _cost_code(company)
    client = auth_client(manager, company)

    wrong = client.post(
        INVOICES_URL,
        _payload(project, lines=[_line(code)], claimed_total="9999.00"),
        format="json",
    )
    assert wrong.status_code == 422, wrong.data
    body = wrong.json()["error"]
    assert body["code"] == "invoice_total_invalid"
    assert body["details"]["server_total"] == "1000.00"
    # Ҳуҷҷат САБТ НАШУД — транзаксия пурра баргашт.
    assert VendorInvoice.objects.filter(company=company).count() == 0

    right = client.post(
        INVOICES_URL,
        _payload(project, lines=[_line(code)], claimed_total="1000.00"),
        format="json",
    )
    assert right.status_code == 201, right.data


def test_invoice_discount_cannot_exceed_total(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    code = _cost_code(company)

    response = auth_client(manager, company).post(
        INVOICES_URL,
        _payload(project, lines=[_line(code)], discount_amount="5000.00"),
        format="json",
    )
    assert response.status_code == 422, response.data
    assert response.json()["error"]["code"] == "invoice_total_invalid"


# =============================================================================
# Такрори ҳисобнома (ҳимоя аз пардохти дукарата)
# =============================================================================
def test_duplicate_invoice_number_for_same_supplier_is_conflict(
    make_company, make_user, auth_client
):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    supplier = _supplier(company)
    client = auth_client(manager, company)

    payload = _payload(
        project, supplier=str(supplier.pk), counterparty_name="", invoice_number="SF-100"
    )
    assert client.post(INVOICES_URL, payload, format="json").status_code == 201

    duplicate = client.post(INVOICES_URL, payload, format="json")
    assert duplicate.status_code == 409, duplicate.data
    assert duplicate.json()["error"]["code"] == "invoice_duplicate"
    assert VendorInvoice.objects.filter(company=company).count() == 1


def test_duplicate_invoice_number_for_same_counterparty_name_is_conflict(
    make_company, make_user, auth_client
):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    client = auth_client(manager, company)

    payload = _payload(project, counterparty_name="Барқи Тоҷик", invoice_number="EL-77")
    assert client.post(INVOICES_URL, payload, format="json").status_code == 201

    duplicate = client.post(INVOICES_URL, payload, format="json")
    assert duplicate.status_code == 409, duplicate.data
    assert duplicate.json()["error"]["code"] == "invoice_duplicate"

    # Ҳамон рақам, вале тарафи ДИГАР — ин ҳисобномаи тамоман дигар аст.
    other = client.post(
        INVOICES_URL,
        _payload(project, counterparty_name="Обу Корез", invoice_number="EL-77"),
        format="json",
    )
    assert other.status_code == 201, other.data


def test_invoice_requires_exactly_one_counterparty(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    supplier = _supplier(company)
    client = auth_client(manager, company)

    missing = client.post(INVOICES_URL, _payload(project, counterparty_name=""), format="json")
    assert missing.status_code == 400, missing.data

    both = client.post(INVOICES_URL, _payload(project, supplier=str(supplier.pk)), format="json")
    assert both.status_code == 400, both.data


# =============================================================================
# МУТОБИҚАТИ СЕҶОНИБА
# =============================================================================
def test_match_is_clean_when_invoice_mirrors_order_and_receipt(
    make_company, make_user, auth_client
):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    code = _cost_code(company)
    supplier = _supplier(company)
    order, po_line = _po_line(company, supplier)
    client = auth_client(manager, company)

    invoice = _create(
        client,
        project,
        supplier=str(supplier.pk),
        counterparty_name="",
        purchase_order=str(order.pk),
        lines=[_line(code, quantity="10.000", unit_rate="100.0000", po_line=str(po_line.pk))],
    )

    result = client.post(f"{INVOICES_URL}{invoice['id']}/match/", {}, format="json")
    assert result.status_code == 200, result.data
    assert result.data["match_flags"] == []
    assert result.data["match_status"] == "matched"


def test_match_flags_missing_receipt_when_nothing_was_received(
    make_company, make_user, auth_client
):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    code = _cost_code(company)
    supplier = _supplier(company)
    order, po_line = _po_line(company, supplier, received="0.000")
    client = auth_client(manager, company)

    invoice = _create(
        client,
        project,
        supplier=str(supplier.pk),
        counterparty_name="",
        purchase_order=str(order.pk),
        lines=[_line(code, quantity="10.000", unit_rate="100.0000", po_line=str(po_line.pk))],
    )
    result = client.post(f"{INVOICES_URL}{invoice['id']}/match/", {}, format="json")

    assert "missing_receipt" in result.data["match_flags"]
    # Қабули сифр -> ҳар миқдори ҳисобнома аз он зиёд аст.
    assert "over_invoice" in result.data["match_flags"]
    assert result.data["match_status"] == "variance"


def test_match_flags_quantity_variance_within_ordered_amount(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    code = _cost_code(company)
    supplier = _supplier(company)
    # Фармоиш 10, қабул 8 — ҳисобнома барои 8-и қабулшуда набояд flag гирад…
    order, po_line = _po_line(company, supplier, quantity="10.000", received="8.000")
    client = auth_client(manager, company)

    # …вале ҳисобнома барои 10 (аз қабул зиёд, аз фармоиш баробар) — мегирад.
    invoice = _create(
        client,
        project,
        supplier=str(supplier.pk),
        counterparty_name="",
        purchase_order=str(order.pk),
        lines=[_line(code, quantity="10.000", unit_rate="100.0000", po_line=str(po_line.pk))],
    )
    result = client.post(f"{INVOICES_URL}{invoice['id']}/match/", {}, format="json")

    assert "quantity_variance" in result.data["match_flags"]
    assert "over_invoice" in result.data["match_flags"]


def test_match_flags_price_variance(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    code = _cost_code(company)
    supplier = _supplier(company)
    order, po_line = _po_line(company, supplier, price="100.0000")
    client = auth_client(manager, company)

    invoice = _create(
        client,
        project,
        supplier=str(supplier.pk),
        counterparty_name="",
        purchase_order=str(order.pk),
        # Нархи ҳисобнома 105 ба ҷои 100-и фармоиш.
        lines=[_line(code, quantity="10.000", unit_rate="105.0000", po_line=str(po_line.pk))],
    )
    result = client.post(f"{INVOICES_URL}{invoice['id']}/match/", {}, format="json")

    assert "price_variance" in result.data["match_flags"]
    # Миқдор дуруст аст — фарқ танҳо дар нарх.
    assert "quantity_variance" not in result.data["match_flags"]


def test_match_flags_over_invoice_across_two_invoices(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    supplier = _supplier(company)
    order, po_line = _po_line(company, supplier, quantity="10.000", received="10.000")
    manager_client = auth_client(manager, company)
    director_client = auth_client(director, company)

    # Ҳисобномаи ЯКУМ — пурра тасдиқшуда, 10 адад.
    _approved(
        manager_client,
        director_client,
        project,
        supplier=str(supplier.pk),
        counterparty_name="",
        purchase_order=str(order.pk),
        lines=[_line(code, quantity="10.000", unit_rate="100.0000", po_line=str(po_line.pk))],
    )

    # Ҳисобномаи ДУЮМ барои ҳамон сатр — ҷамъан 12 > 10-и қабулшуда.
    second = _create(
        manager_client,
        project,
        supplier=str(supplier.pk),
        counterparty_name="",
        purchase_order=str(order.pk),
        lines=[_line(code, quantity="2.000", unit_rate="100.0000", po_line=str(po_line.pk))],
    )
    result = manager_client.post(f"{INVOICES_URL}{second['id']}/match/", {}, format="json")

    assert "over_invoice" in result.data["match_flags"]
    assert result.data["lines"][0]["invoiced"] == "12.000"


def test_match_flags_duplicate_invoice_twin(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    code = _cost_code(company)
    supplier = _supplier(company)
    client = auth_client(manager, company)

    # Ҳамон тараф, ҳамон сана, ҳамон ҷамъ — вале рақами дигар.
    _create(
        client,
        project,
        supplier=str(supplier.pk),
        counterparty_name="",
        invoice_number="SF-500",
        lines=[_line(code)],
    )
    twin = _create(
        client,
        project,
        supplier=str(supplier.pk),
        counterparty_name="",
        invoice_number="SF-500/1",
        lines=[_line(code)],
    )

    result = client.post(f"{INVOICES_URL}{twin['id']}/match/", {}, format="json")
    assert "duplicate_invoice" in result.data["match_flags"]


def test_tolerance_absorbs_small_variance_but_zero_tolerance_does_not(
    make_company, make_user, auth_client
):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    code = _cost_code(company)
    supplier = _supplier(company)
    order, po_line = _po_line(company, supplier, quantity="10.000", price="100.0000")
    client = auth_client(manager, company)

    # tolerance 0% (пешфарз) — фарқи 5% flag мегирад.
    invoice = _create(
        client,
        project,
        supplier=str(supplier.pk),
        counterparty_name="",
        purchase_order=str(order.pk),
        lines=[_line(code, quantity="10.000", unit_rate="105.0000", po_line=str(po_line.pk))],
    )
    strict = client.post(f"{INVOICES_URL}{invoice['id']}/match/", {}, format="json")
    assert "price_variance" in strict.data["match_flags"]

    # tolerance 10% — ҳамон фарқ дигар flag намегирад.
    _settings(company, invoice_tolerance_percent=Decimal("10.00"))
    relaxed = client.post(f"{INVOICES_URL}{invoice['id']}/match/", {}, format="json")
    assert relaxed.data["match_flags"] == []
    assert relaxed.data["match_status"] == "matched"
    assert relaxed.data["tolerance_percent"] == "10.00"


# =============================================================================
# Блокҳои ҳангоми тасдиқ
# =============================================================================
def test_approve_is_blocked_by_over_invoice(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    supplier = _supplier(company)
    order, po_line = _po_line(company, supplier, quantity="10.000", received="10.000")
    manager_client = auth_client(manager, company)

    created = _create(
        manager_client,
        project,
        supplier=str(supplier.pk),
        counterparty_name="",
        purchase_order=str(order.pk),
        # 15 > 10-и қабулшуда ва > 10-и фармоишшуда.
        lines=[_line(code, quantity="15.000", unit_rate="100.0000", po_line=str(po_line.pk))],
    )
    submitted = _run(manager_client, created["id"], "submit", created["row_version"])
    assert submitted.status_code == 200, submitted.data

    denied = _run(
        auth_client(director, company), created["id"], "approve", submitted.data["row_version"]
    )
    assert denied.status_code == 422, denied.data
    assert denied.json()["error"]["code"] == "invoice_over_po"
    assert VendorInvoice.objects.get(pk=created["id"]).status == "submitted"


def test_require_po_for_invoice_blocks_approval_without_order(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    _settings(company, require_po_for_invoice=True)
    project = _project(company)
    code = _cost_code(company)
    manager_client = auth_client(manager, company)

    created = _create(manager_client, project, lines=[_line(code)])
    submitted = _run(manager_client, created["id"], "submit", created["row_version"])
    denied = _run(
        auth_client(director, company), created["id"], "approve", submitted.data["row_version"]
    )

    assert denied.status_code == 422, denied.data
    assert denied.json()["error"]["code"] == "invoice_match_failed"
    assert VendorInvoice.objects.get(pk=created["id"]).match_status == "failed"


def test_price_variance_alone_does_not_block_approval(make_company, make_user, auth_client):
    """Тафовути нарх FLAG аст, на блок — вагарна ҳар тини гирдкунӣ пардохтро мебаст."""
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    supplier = _supplier(company)
    order, po_line = _po_line(company, supplier, quantity="10.000", price="100.0000")

    approved = _approved(
        auth_client(manager, company),
        auth_client(director, company),
        project,
        supplier=str(supplier.pk),
        counterparty_name="",
        purchase_order=str(order.pk),
        lines=[_line(code, quantity="10.000", unit_rate="101.0000", po_line=str(po_line.pk))],
    )

    assert approved["status"] == "approved"
    assert approved["match_status"] == "variance"
    assert "price_variance" in approved["match_flags"]


# =============================================================================
# Тағйирнопазирии ҳуҷҷати тасдиқшуда
# =============================================================================
def test_approved_invoice_cannot_be_edited(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    manager_client = auth_client(manager, company)
    approved = _approved(
        manager_client, auth_client(director, company), project, lines=[_line(code)]
    )

    patched = manager_client.patch(
        f"{INVOICES_URL}{approved['id']}/",
        {"notes": "Ислоҳи баъдӣ", "expected_version": approved["row_version"]},
        format="json",
    )
    assert patched.status_code == 422, patched.data
    assert patched.json()["error"]["details"]["reason"] == "invoice_not_editable"

    removed = manager_client.delete(
        f"{INVOICES_URL}{approved['id']}/",
        {"expected_version": approved["row_version"]},
        format="json",
    )
    assert removed.status_code == 422, removed.data


def test_approved_invoice_lines_are_frozen(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    manager_client = auth_client(manager, company)
    approved = _approved(
        manager_client, auth_client(director, company), project, lines=[_line(code)]
    )

    added = manager_client.post(
        LINES_URL,
        {"invoice": approved["id"], **_line(code)},
        format="json",
    )
    assert added.status_code == 422, added.data

    line_id = approved["lines"][0]["id"]
    patched = manager_client.patch(
        f"{LINES_URL}{line_id}/",
        {"quantity": "99.000", "expected_version": approved["lines"][0]["row_version"]},
        format="json",
    )
    assert patched.status_code == 422, patched.data


def test_reject_requires_reason_and_allows_reopen(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    manager_client = auth_client(manager, company)
    director_client = auth_client(director, company)

    created = _create(manager_client, project, lines=[_line(code)])
    submitted = _run(manager_client, created["id"], "submit", created["row_version"])

    blank = _run(director_client, created["id"], "reject", submitted.data["row_version"])
    assert blank.status_code == 400, blank.data
    assert blank.json()["error"]["details"]["field"] == "reason"

    rejected = _run(
        director_client,
        created["id"],
        "reject",
        submitted.data["row_version"],
        reason="Рақами шартнома нодуруст",
    )
    assert rejected.status_code == 200, rejected.data
    assert rejected.data["status"] == "rejected"

    reopened = _run(manager_client, created["id"], "reopen", rejected.data["row_version"])
    assert reopened.status_code == 200, reopened.data
    assert reopened.data["status"] == "draft"


# =============================================================================
# Давраи молиявӣ
# =============================================================================
def test_invoice_in_locked_period_is_rejected(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    FinancialPeriod.objects.create(
        company=company,
        year=TODAY.year,
        month=TODAY.month,
        status=FinancialPeriod.Status.LOCKED,
    )

    response = auth_client(manager, company).post(INVOICES_URL, _payload(project), format="json")
    assert response.status_code == 422, response.data
    assert response.json()["error"]["code"] == "finance_period_locked"
    assert VendorInvoice.objects.filter(company=company).count() == 0


def test_invoice_in_closed_period_is_rejected(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    FinancialPeriod.objects.create(
        company=company,
        year=TODAY.year,
        month=TODAY.month,
        status=FinancialPeriod.Status.CLOSED,
    )

    response = auth_client(manager, company).post(INVOICES_URL, _payload(project), format="json")
    assert response.status_code == 422, response.data
    assert response.json()["error"]["details"]["reason"] == "period_closed"


# =============================================================================
# Замимаҳо
# =============================================================================
def test_invoice_attachments_add_list_and_remove(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    client = auth_client(manager, company)
    created = _create(client, project)
    file_object = FileObject.objects.create(
        company=company,
        original_filename="scan.pdf",
        object_key=f"invoices/{_tag()}.pdf",
        bucket="buildhub",
        content_type="application/pdf",
        status=FileObject.Status.READY,
    )
    url = f"{INVOICES_URL}{created['id']}/attachments/"

    added = client.post(url, {"file": str(file_object.pk), "title": "Скан"}, format="json")
    assert added.status_code == 201, added.data
    # Дар ҷавоб ҳеҷ `object_key`/`bucket` нест — танҳо пайванд.
    assert "object_key" not in added.data

    listed = client.get(url)
    assert listed.status_code == 200
    assert len(listed.data) == 1

    removed = client.delete(url, {"attachment": added.data["id"]}, format="json")
    assert removed.status_code == 204
    assert InvoiceAttachment.objects.filter(invoice_id=created["id"]).count() == 0


# =============================================================================
# Audit
# =============================================================================
def test_invoice_lifecycle_is_audited(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    approved = _approved(
        auth_client(manager, company),
        auth_client(director, company),
        project,
        lines=[_line(code)],
    )

    actions = set(
        AuditEvent.objects.filter(company=company, entity_id=approved["id"]).values_list(
            "action", flat=True
        )
    )
    assert "finance_vendor_invoice.created" in actions
    assert "finance_vendor_invoice.status_changed" in actions


# =============================================================================
# Иҷозат, tenant ва version
# =============================================================================
def test_invoice_permission_matrix(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    accountant, engineer, director = make_user(), make_user(), make_user()
    _member(company, accountant)
    _member(company, engineer, role="engineer")
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    _assign_to_project(company, engineer, project)

    engineer_client = auth_client(engineer, company)
    denied = engineer_client.post(INVOICES_URL, _payload(project), format="json")
    assert denied.status_code == 403, denied.data

    accountant_client = auth_client(accountant, company)
    created = _create(accountant_client, project, lines=[_line(code)])
    # Муҳандис мехонад, вале наменависад.
    assert engineer_client.get(f"{INVOICES_URL}{created['id']}/").status_code == 200

    submitted = _run(accountant_client, created["id"], "submit", created["row_version"])
    # Муҳосиб ҳуҷҷат месозад, вале ТАСДИҚ намекунад — тақсими вазифаҳо.
    approve_denied = _run(
        accountant_client, created["id"], "approve", submitted.data["row_version"]
    )
    assert approve_denied.status_code == 403, approve_denied.data

    approved = _run(
        auth_client(director, company), created["id"], "approve", submitted.data["row_version"]
    )
    assert approved.status_code == 200, approved.data


def test_invoice_author_cannot_self_approve(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    director = make_user()
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    client = auth_client(director, company)

    created = _create(client, project, lines=[_line(code)])
    submitted = _run(client, created["id"], "submit", created["row_version"])
    denied = _run(client, created["id"], "approve", submitted.data["row_version"])

    assert denied.status_code == 422, denied.data
    assert denied.json()["error"]["details"]["reason"] == "self_approval_forbidden"


def test_procurement_self_approval_flag_does_not_leak_into_finance(
    make_company, make_user, auth_client
):
    """Танзимоти ТАЪМИНОТ дарвозаи МОЛИЯро накушояд.

    【КАМБУДИИ ВОҚЕИИ ЗИНДА, КИ ИН ТЕСТ МЕБАНДАД】
    `ensure_decision_guards` аз ЧОР домен даъват мешавад, вале ҳамеша
    `ProcurementSettings.self_approval_allowed`-ро мехонд.
    `FinanceSettings.self_approval_allowed` вуҷуд дорад, дар `/finance/settings/`
    намоён ва ТАҲРИРШАВАНДА аст — ва ҳеҷ ҷо хонда намешуд.

    Дар системаи зинда дуҷониба исбот шуд (муаллиф = тасдиқкунанда):
        finance=False, procurement=True  → approve → 200 approved   ❌
        procurement=False                → approve → 422            ✅

    Яъне ҳар ширкате, ки худтасдиқкуниро барои харидҳои ХУРД мекушояд,
    бехабар ҳамон дарвозаро дар МОЛИЯ низ мекушод — ҳисобнома, шартнома,
    смета, фармони тағйирот. Ду танзимоти мустақил дар UI, як рафтор дар амал.

    `test_invoice_author_cannot_self_approve`-и мавҷуд инро НАМЕДИД, зеро он
    ҳарду танзимотро дар пешфарзи `False` мегузошт — дарзи байнидоменӣ маҳз
    дар ҳолати НОБАРОБАР зоҳир мешавад.
    """
    from apps.procurement.models_foundation import ProcurementSettings

    company, _owner, _ = make_company()
    director = make_user()
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    client = auth_client(director, company)

    # Таъминот кушода, молия баста — ҳолати НОБАРОБАР.
    ProcurementSettings.objects.update_or_create(
        company=company, defaults={"self_approval_allowed": True}
    )
    _settings(company, self_approval_allowed=False)

    created = _create(client, project, lines=[_line(code)])
    submitted = _run(client, created["id"], "submit", created["row_version"])
    denied = _run(client, created["id"], "approve", submitted.data["row_version"])

    assert denied.status_code == 422, denied.data
    assert denied.json()["error"]["details"]["reason"] == "self_approval_forbidden"


def test_finance_self_approval_flag_is_the_one_that_counts(make_company, make_user, auth_client):
    """Ва баръакс: агар МОЛИЯ кушода бошад, тасдиқ мегузарад.

    Ҷуфти тести боло — бе ин, ислоҳ метавонист танҳо «ҳамеша манъ кун» бошад
    ва тест боз сабз мемонд.
    """
    from apps.procurement.models_foundation import ProcurementSettings

    company, _owner, _ = make_company(name="Молия кушода", slug="fin-self-open")
    director = make_user()
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    client = auth_client(director, company)

    ProcurementSettings.objects.update_or_create(
        company=company, defaults={"self_approval_allowed": False}
    )
    _settings(company, self_approval_allowed=True)

    created = _create(client, project, lines=[_line(code)])
    submitted = _run(client, created["id"], "submit", created["row_version"])
    approved = _run(client, created["id"], "approve", submitted.data["row_version"])

    assert approved.status_code == 200, approved.data
    assert approved.data["status"] == "approved"


def test_invoice_is_isolated_between_tenants(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    other, _other_owner, _ = make_company(name="Дигар ҶДММ", slug="digar-inv")
    manager, outsider = make_user(), make_user()
    _member(company, manager)
    _member(other, outsider)
    project = _project(company)
    created = _create(auth_client(manager, company), project)

    outsider_client = auth_client(outsider, other)
    assert outsider_client.get(f"{INVOICES_URL}{created['id']}/").status_code == 404
    assert outsider_client.get(INVOICES_URL).data["count"] == 0
    stolen = _run(outsider_client, created["id"], "submit", created["row_version"])
    assert stolen.status_code == 404, stolen.data


def test_invoice_cross_tenant_project_is_not_found(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    other, _other_owner, _ = make_company(name="Дигар ҶДММ", slug="digar-inv-2")
    manager = make_user()
    _member(company, manager)
    foreign_project = _project(other, code="OTH1")

    response = auth_client(manager, company).post(
        INVOICES_URL, _payload(foreign_project), format="json"
    )
    assert response.status_code == 404, response.data


def test_invoice_stale_version_is_conflict(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    client = auth_client(manager, company)
    created = _create(client, project)

    first = client.patch(
        f"{INVOICES_URL}{created['id']}/",
        {"notes": "Шарҳи нав", "expected_version": created["row_version"]},
        format="json",
    )
    assert first.status_code == 200, first.data

    stale = client.patch(
        f"{INVOICES_URL}{created['id']}/",
        {"notes": "Шарҳи кӯҳна", "expected_version": created["row_version"]},
        format="json",
    )
    assert stale.status_code == 409
    assert stale.json()["error"]["code"] == "stale_version"


def test_invoice_summary_reports_server_totals(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    code = _cost_code(company)
    client = auth_client(manager, company)
    created = _create(client, project, lines=[_line(code)])

    summary = client.get(f"{INVOICES_URL}{created['id']}/summary/")
    assert summary.status_code == 200, summary.data
    assert summary.data["lines_total"] == "1000.00"
    assert summary.data["total_amount"] == "1000.00"
    assert summary.data["outstanding_amount"] == "1000.00"
