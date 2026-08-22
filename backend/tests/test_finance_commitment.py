"""Phase 7.4 — ledger-и ӯҳдадорӣ ва ҳамгироии он бо PO-и Phase 6.

Тамаркуз: идемпотентии манбаъ, озодкунӣ/ислоҳ, ва — муҳимтарин — набудани
ҲИСОБИ ДУКАРАТА, вақте ки як лоиҳа ҳам шартнома дорад ҳам фармоиши харид.

Ҳамон қарордод: ROOT_URLCONF-и ВОҚЕӢ, бе ``pytest.mark.urls``.
"""

from __future__ import annotations

import datetime as dt
import uuid
from decimal import Decimal

import pytest

from apps.common import exceptions as err
from apps.finance import services_commitment
from apps.finance.models_contract import Commitment
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.procurement import services_suppliers
from apps.procurement.models_orders import PurchaseOrder
from apps.projects.models import Project
from apps.warehouse.models import Material, UnitOfMeasure, Warehouse

pytestmark = [pytest.mark.django_db]

CONTRACTS_URL = "/api/v1/finance/contracts/"
COMMITMENTS_URL = "/api/v1/finance/commitments/"
ORDERS_URL = "/api/v1/procurement/purchase-orders/"

TODAY = dt.date(2026, 3, 1)
_SOURCE = Commitment.SourceType


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role="accountant"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _project(company, code="PRJ1") -> Project:
    return Project.objects.create(company=company, name=f"Лоиҳаи {code}", code=code)


def _assign_to_project(company, user, project, role="engineer"):
    """Таъиноти лоиҳа — БЕ он корбари лоиҳавӣ лоиҳаро дар FK НИШОН ДОДА
    НАМЕТАВОНАД.

    ``PurchaseOrderCreateSerializer.project`` як
    ``ProjectScopedPrimaryKeyRelatedField`` аст: ID-и берун аз доираи актёр
    умуман дар queryset нест ва ``does_not_exist``-и 400 мегирад. Нақши
    ``procurement_manager`` ``project.view_all`` надорад, бинобар ин доираи
    ӯ ``()`` аст. Ин тестҳо занҷири PO → commitment-ро месанҷанд, на доираро.
    Ҳамон ёридиҳанда, ки дар ``tests/test_finance_invoice.py`` барои 152
    тест истифода мешавад.
    """
    from apps.construction.models import ConstructionRoleAssignment

    return ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=user, role=role
    )


def _catalog(company):
    unit = UnitOfMeasure.objects.create(company=company, code="kg", name="Килограмм")
    material = Material.objects.create(
        company=company, sku="STL-001", name="Арматура 12мм", base_unit=unit
    )
    warehouse = Warehouse.objects.create(company=company, code="WH-MAIN", name="Анбори марказӣ")
    return unit, material, warehouse


def _supplier(company, actor, legal_name="Металл Сервис ҶДММ"):
    return services_suppliers.create_supplier(
        company, actor=actor, legal_name=legal_name, tax_id=""
    )


def _po_payload(supplier, warehouse, material, unit, project=None, **overrides):
    payload = {
        "supplier": str(supplier.pk),
        "warehouse": str(warehouse.pk),
        "tax_percent": "0.00",
        "lines": [
            {
                "material": str(material.pk),
                "quantity": "10",
                "unit": str(unit.pk),
                "unit_price": "1000.0000",
                "discount_percent": "0.00",
            }
        ],
    }
    if project is not None:
        payload["project"] = str(project.pk)
    payload.update(overrides)
    return payload


def _po_action(client, order_id, action, version, **body):
    return client.post(
        f"{ORDERS_URL}{order_id}/{action}/", {"expected_version": version, **body}, format="json"
    )


def _approved_po(buyer_client, director_client, supplier, warehouse, material, unit, project):
    created = buyer_client.post(
        ORDERS_URL, _po_payload(supplier, warehouse, material, unit, project), format="json"
    )
    assert created.status_code == 201, created.data
    submitted = _po_action(buyer_client, created.data["id"], "submit", created.data["row_version"])
    assert submitted.status_code == 200, submitted.data
    approved = _po_action(
        director_client, created.data["id"], "approve", submitted.data["row_version"]
    )
    assert approved.status_code == 200, approved.data
    return approved.data


def _contract_payload(project, **overrides):
    payload = {
        "project": str(project.pk),
        "contract_type": "supplier",
        "counterparty_name": "Пудратчӣ",
        "contract_number": "C-001",
        "title": "Таъминоти металл",
        "start_date": TODAY.isoformat(),
        "original_value": "500000.00",
    }
    payload.update(overrides)
    return payload


def _approved_contract(manager_client, director_client, project, **overrides):
    created = manager_client.post(
        CONTRACTS_URL, _contract_payload(project, **overrides), format="json"
    )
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


# =============================================================================
# Ledger: идемпотентӣ ва ҳисоб
# =============================================================================
def test_create_for_source_is_idempotent(make_company):
    company, owner, _ = make_company()
    project = _project(company)
    key = uuid.uuid4()

    first = services_commitment.create_for_source(
        company,
        project=project,
        source_type=_SOURCE.CONTRACT,
        source_id=key,
        amount="1000.00",
        actor=owner,
    )
    second = services_commitment.create_for_source(
        company,
        project=project,
        source_type=_SOURCE.CONTRACT,
        source_id=key,
        amount="9999.00",
        actor=owner,
    )

    assert first.pk == second.pk
    # Такрор маблағро ҳам ИВАЗ НАМЕКУНАД: манбаъ ҳамон аст, сатр ҳамон.
    assert second.current_amount == Decimal("1000.00")
    assert Commitment.objects.filter(source_id=key).count() == 1


def test_manual_commitment_duplicate_key_is_conflict(make_company):
    company, owner, _ = make_company()
    project = _project(company)
    key = uuid.uuid4()
    services_commitment.create_manual(
        company, project=project, amount="500.00", source_id=key, actor=owner
    )

    with pytest.raises(err.CommitmentDuplicate) as caught:
        services_commitment.create_manual(
            company, project=project, amount="500.00", source_id=key, actor=owner
        )
    assert caught.value.http_status == 409


def test_commitment_requires_project(make_company):
    company, owner, _ = make_company()
    with pytest.raises(err.CommitmentInvalid) as caught:
        services_commitment.create_for_source(
            company,
            project=None,
            source_type=_SOURCE.MANUAL,
            source_id=uuid.uuid4(),
            amount="10.00",
            actor=owner,
        )
    assert caught.value.details["reason"] == "project_required"


def test_commitment_rejects_project_of_another_tenant(make_company):
    company, owner, _ = make_company()
    other, _other_owner, _ = make_company(name="Дигар ҶДММ", slug="digar-c")
    foreign_project = _project(other, code="OTH")

    with pytest.raises(err.FinanceWrongTenant):
        services_commitment.create_for_source(
            company,
            project=foreign_project,
            source_type=_SOURCE.MANUAL,
            source_id=uuid.uuid4(),
            amount="10.00",
            actor=owner,
        )


def test_release_moves_status_partial_then_released(make_company):
    company, owner, _ = make_company()
    project = _project(company)
    commitment = services_commitment.create_manual(
        company, project=project, amount="1000.00", actor=owner
    )

    partial = services_commitment.release(commitment, "400.00", "қисман", actor=owner)
    assert partial.status == Commitment.Status.PARTIALLY_RELEASED
    assert partial.open_amount == Decimal("600.00")

    full = services_commitment.release(partial, "600.00", "боқимонда", actor=owner)
    assert full.status == Commitment.Status.RELEASED
    assert full.open_amount == Decimal("0.00")


def test_release_above_open_amount_is_rejected(make_company):
    company, owner, _ = make_company()
    project = _project(company)
    commitment = services_commitment.create_manual(
        company, project=project, amount="100.00", actor=owner
    )

    with pytest.raises(err.CommitmentInvalid) as caught:
        services_commitment.release(commitment, "100.01", "зиёд", actor=owner)
    assert caught.value.http_status == 422
    assert caught.value.details["open_amount"] == "100.00"


def test_adjust_below_released_amount_is_rejected(make_company):
    company, owner, _ = make_company()
    project = _project(company)
    commitment = services_commitment.create_manual(
        company, project=project, amount="1000.00", actor=owner
    )
    services_commitment.release(commitment, "700.00", "қисман", actor=owner)

    with pytest.raises(err.CommitmentInvalid):
        services_commitment.adjust_amount(
            commitment, new_amount="500.00", reason="кам кардем", actor=owner
        )


def test_cancel_is_idempotent_and_blocks_release(make_company):
    company, owner, _ = make_company()
    project = _project(company)
    commitment = services_commitment.create_manual(
        company, project=project, amount="1000.00", actor=owner
    )

    cancelled = services_commitment.cancel(commitment, reason="манбаъ бекор шуд", actor=owner)
    again = services_commitment.cancel(cancelled, reason="такрор", actor=owner)
    assert again.status == Commitment.Status.CANCELLED
    assert again.row_version == cancelled.row_version

    with pytest.raises(err.CommitmentInvalid):
        services_commitment.release(again, "10.00", "баъд аз бекоркунӣ", actor=owner)


# =============================================================================
# Ҳамгироӣ бо PO-и Phase 6
# =============================================================================
def test_purchase_order_approval_creates_commitment(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    buyer, director = make_user(), make_user()
    _member(company, buyer, role="procurement_manager")
    _member(company, director, role="director")
    project = _project(company)
    _assign_to_project(company, buyer, project)
    unit, material, warehouse = _catalog(company)
    supplier = _supplier(company, owner)

    approved = _approved_po(
        auth_client(buyer, company),
        auth_client(director, company),
        supplier,
        warehouse,
        material,
        unit,
        project,
    )

    commitment = Commitment.objects.get(source_id=approved["id"])
    assert commitment.source_type == _SOURCE.PURCHASE_ORDER
    assert commitment.current_amount == Decimal("10000.00")
    assert commitment.project_id == project.pk


def test_purchase_order_issue_does_not_create_second_commitment(
    make_company, make_user, auth_client
):
    company, owner, _ = make_company()
    buyer, director = make_user(), make_user()
    _member(company, buyer, role="procurement_manager")
    _member(company, director, role="director")
    project = _project(company)
    _assign_to_project(company, buyer, project)
    unit, material, warehouse = _catalog(company)
    supplier = _supplier(company, owner)
    buyer_client = auth_client(buyer, company)
    approved = _approved_po(
        buyer_client, auth_client(director, company), supplier, warehouse, material, unit, project
    )

    issued = _po_action(buyer_client, approved["id"], "issue", approved["row_version"])
    assert issued.status_code == 200, issued.data
    assert Commitment.objects.filter(source_id=approved["id"]).count() == 1


def test_purchase_order_cancel_releases_commitment(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    buyer, director = make_user(), make_user()
    _member(company, buyer, role="procurement_manager")
    _member(company, director, role="director")
    project = _project(company)
    _assign_to_project(company, buyer, project)
    unit, material, warehouse = _catalog(company)
    supplier = _supplier(company, owner)
    buyer_client = auth_client(buyer, company)
    approved = _approved_po(
        buyer_client, auth_client(director, company), supplier, warehouse, material, unit, project
    )

    cancelled = _po_action(
        buyer_client, approved["id"], "cancel", approved["row_version"], reason="Таъминкунанда рад"
    )
    assert cancelled.status_code == 200, cancelled.data

    commitment = Commitment.objects.get(source_id=approved["id"])
    assert commitment.status == Commitment.Status.RELEASED
    assert commitment.open_amount == Decimal("0.00")


def test_purchase_order_amendment_adjusts_commitment_amount(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    director = make_user()
    _member(company, director, role="director")
    project = _project(company)
    unit, material, warehouse = _catalog(company)
    supplier = _supplier(company, owner)
    owner_client = auth_client(owner, company)
    director_client = auth_client(director, company)
    approved = _approved_po(
        owner_client, director_client, supplier, warehouse, material, unit, project
    )
    issued = _po_action(owner_client, approved["id"], "issue", approved["row_version"])
    order = PurchaseOrder.objects.get(pk=approved["id"])
    line = order.lines.first()

    amended = director_client.post(
        f"{ORDERS_URL}{approved['id']}/amend/",
        {
            "expected_version": issued.data["row_version"],
            "reason": "Ҳаҷми иловагӣ",
            "lines": [{"id": str(line.pk), "quantity": "15"}],
        },
        format="json",
    )
    assert amended.status_code == 201, amended.data

    commitment = Commitment.objects.get(source_id=approved["id"])
    # Ислоҳ, на сатри нав: манбаъ ҳамон PO мемонад.
    assert Commitment.objects.filter(source_id=approved["id"]).count() == 1
    assert commitment.current_amount == Decimal("15000.00")
    assert commitment.original_amount == Decimal("10000.00")


def test_purchase_order_without_project_creates_no_commitment(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    buyer, director = make_user(), make_user()
    _member(company, buyer, role="procurement_manager")
    _member(company, director, role="director")
    unit, material, warehouse = _catalog(company)
    supplier = _supplier(company, owner)

    approved = _approved_po(
        auth_client(buyer, company),
        auth_client(director, company),
        supplier,
        warehouse,
        material,
        unit,
        None,
    )
    assert Commitment.objects.filter(source_id=approved["id"]).count() == 0


def test_contract_and_po_of_same_supplier_are_not_double_counted(
    make_company, make_user, auth_client
):
    """Шартномаи зинда PO-и ҳамон таъминкунанда/лоиҳаро мепӯшонад."""
    company, owner, _ = make_company()
    accountant, director = make_user(), make_user()
    _member(company, accountant)
    _member(company, director, role="director")
    project = _project(company)
    unit, material, warehouse = _catalog(company)
    supplier = _supplier(company, owner)
    accountant_client = auth_client(accountant, company)
    director_client = auth_client(director, company)

    contract = _approved_contract(
        accountant_client,
        director_client,
        project,
        counterparty_name="",
        counterparty_supplier=str(supplier.pk),
    )
    approved_po = _approved_po(
        auth_client(owner, company), director_client, supplier, warehouse, material, unit, project
    )

    assert Commitment.objects.filter(project=project).count() == 1
    only = Commitment.objects.get(project=project)
    assert only.source_type == _SOURCE.CONTRACT
    assert str(only.source_id) == contract["id"]
    assert Commitment.objects.filter(source_id=approved_po["id"]).count() == 0


def test_po_of_a_different_supplier_still_creates_its_own_commitment(
    make_company, make_user, auth_client
):
    company, owner, _ = make_company()
    accountant, director = make_user(), make_user()
    _member(company, accountant)
    _member(company, director, role="director")
    project = _project(company)
    unit, material, warehouse = _catalog(company)
    contracted = _supplier(company, owner)
    other_supplier = _supplier(company, owner, legal_name="Бетон Сервис ҶДММ")
    accountant_client = auth_client(accountant, company)
    director_client = auth_client(director, company)

    _approved_contract(
        accountant_client,
        director_client,
        project,
        counterparty_name="",
        counterparty_supplier=str(contracted.pk),
    )
    approved_po = _approved_po(
        auth_client(owner, company),
        director_client,
        other_supplier,
        warehouse,
        material,
        unit,
        project,
    )

    assert Commitment.objects.filter(project=project).count() == 2
    assert Commitment.objects.filter(source_id=approved_po["id"]).count() == 1


# =============================================================================
# API-и ledger
# =============================================================================
def test_commitment_api_is_read_only_except_release(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    accountant = make_user()
    _member(company, accountant)
    project = _project(company)
    commitment = services_commitment.create_manual(
        company, project=project, amount="1000.00", actor=owner
    )
    client = auth_client(accountant, company)

    listed = client.get(COMMITMENTS_URL)
    assert listed.status_code == 200
    assert listed.data["count"] == 1
    assert listed.data["results"][0]["open_amount"] == "1000.00"

    # POST-и мустақим ба реестр handler надорад ва ба калиди ``default``-и
    # «ҳеҷ кас надорад» меафтад — 403, на 500 ва на сатри нав.
    created = client.post(COMMITMENTS_URL, {"amount": "10.00"}, format="json")
    assert created.status_code == 403
    assert Commitment.objects.count() == 1

    released = client.post(
        f"{COMMITMENTS_URL}{commitment.pk}/release/",
        {"expected_version": commitment.row_version, "amount": "250.00", "reason": "ҳисобнома"},
        format="json",
    )
    assert released.status_code == 200, released.data
    assert released.data["status"] == "partially_released"
    assert released.data["open_amount"] == "750.00"


def test_commitment_release_rejects_stale_version(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    accountant = make_user()
    _member(company, accountant)
    project = _project(company)
    commitment = services_commitment.create_manual(
        company, project=project, amount="1000.00", actor=owner
    )
    client = auth_client(accountant, company)
    stale_version = commitment.row_version
    services_commitment.release(commitment, "100.00", "аввалин", actor=owner)

    response = client.post(
        f"{COMMITMENTS_URL}{commitment.pk}/release/",
        {"expected_version": stale_version, "amount": "100.00"},
        format="json",
    )
    assert response.status_code == 409, response.data
    assert response.json()["error"]["code"] == "stale_version"


def test_commitment_is_isolated_between_tenants(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    other, _other_owner, _ = make_company(name="Дигар ҶДММ", slug="digar-cm")
    outsider = make_user()
    _member(other, outsider)
    project = _project(company)
    commitment = services_commitment.create_manual(
        company, project=project, amount="1000.00", actor=owner
    )

    client = auth_client(outsider, other)
    assert client.get(f"{COMMITMENTS_URL}{commitment.pk}/").status_code == 404
    assert client.get(COMMITMENTS_URL).data["count"] == 0
    stolen = client.post(
        f"{COMMITMENTS_URL}{commitment.pk}/release/",
        {"expected_version": commitment.row_version, "amount": "10.00"},
        format="json",
    )
    assert stolen.status_code == 404, stolen.data
