"""Phase 6.9 (Agent AN) — analytics-и таъминот.

Ҳамон қарордоди ``test_construction_analytics``: ROOT_URLCONF-и воқеӣ,
seed-и мустақими ORM (analytics танҳо мехонад), санҷиши изолятсияи tenant,
кэш ва иҷозат.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal

import pytest
from django.core.cache import cache
from django.utils import timezone

from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.procurement.models_orders import DeliverySchedule, PurchaseOrder
from apps.procurement.models_requests import (
    PurchaseRequest,
    RequestForQuotation,
    SupplierQuotation,
)
from apps.procurement.models_suppliers import Supplier, SupplierContract
from apps.warehouse.models_catalog import Material, UnitOfMeasure
from apps.warehouse.models_receiving import GoodsReceipt, GoodsReceiptLine
from apps.warehouse.models_stock import Warehouse

pytestmark = [pytest.mark.django_db]

SUMMARY_URL = "/api/v1/procurement/analytics/summary/"
SUPPLIERS_URL = "/api/v1/procurement/analytics/suppliers/"
ORDERS_URL = "/api/v1/procurement/analytics/purchase-orders/"

_SEQ = {"n": 0}


def _tag() -> str:
    _SEQ["n"] += 1
    return f"AN{_SEQ['n']:04d}"


@pytest.fixture(autouse=True)
def _clean_cache():
    """Кэши summary дар байни тестҳо набояд «сироят» кунад."""
    cache.clear()
    yield
    cache.clear()


def _member(company, user, role="procurement_manager"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _supplier(company, name="Таъминкунанда") -> Supplier:
    return Supplier.objects.create(
        company=company, supplier_code=f"SUP-{_tag()}", legal_name=name
    )


def _warehouse(company) -> Warehouse:
    return Warehouse.objects.create(company=company, code=f"WH-{_tag()}", name="Анбор")


def _catalog(company):
    unit = UnitOfMeasure.objects.create(company=company, code=f"kg{_tag()}", name="кг")
    material = Material.objects.create(
        company=company,
        sku=f"M-{_tag()}",
        name="Мавод",
        base_unit=unit,
        status=Material.Status.ACTIVE,
    )
    return unit, material


def _pr(company, status, **extra) -> PurchaseRequest:
    return PurchaseRequest.objects.create(
        company=company,
        number=f"PR-{_tag()}",
        required_date=timezone.localdate(),
        status=status,
        **extra,
    )


def _po(company, supplier, warehouse, status, total="100.00") -> PurchaseOrder:
    return PurchaseOrder.objects.create(
        company=company,
        number=f"PO-{_tag()}",
        supplier=supplier,
        warehouse=warehouse,
        status=status,
        total_amount=Decimal(total),
    )


# =============================================================================
# Summary
# =============================================================================
def test_summary_counts_the_procurement_headline(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    viewer = make_user()
    _member(company, viewer)
    supplier = _supplier(company)
    warehouse = _warehouse(company)

    _pr(company, PurchaseRequest.Status.DRAFT)
    _pr(company, PurchaseRequest.Status.IN_REVIEW)
    _pr(company, PurchaseRequest.Status.REJECTED)  # кушода нест
    RequestForQuotation.objects.create(
        company=company, number=f"RFQ-{_tag()}", status=RequestForQuotation.Status.ISSUED
    )
    rfq = RequestForQuotation.objects.create(
        company=company, number=f"RFQ-{_tag()}", status=RequestForQuotation.Status.AWARDED
    )
    SupplierQuotation.objects.create(
        company=company,
        rfq=rfq,
        supplier=supplier,
        quotation_number=f"Q-{_tag()}",
        quote_date=timezone.localdate(),
        status=SupplierQuotation.Status.SUBMITTED,
    )
    _po(company, supplier, warehouse, PurchaseOrder.Status.SUBMITTED, "500.00")
    issued = _po(company, supplier, warehouse, PurchaseOrder.Status.ISSUED, "1000.00")
    _po(company, supplier, warehouse, PurchaseOrder.Status.PARTIALLY_DELIVERED, "200.00")
    _po(company, supplier, warehouse, PurchaseOrder.Status.CANCELLED, "9999.00")  # ба ҷамъ не
    DeliverySchedule.objects.create(
        company=company,
        order=issued,
        expected_date=timezone.localdate() - dt.timedelta(days=2),
    )
    receipt = GoodsReceipt.objects.create(
        company=company,
        number=f"GRN-{_tag()}",
        supplier=supplier,
        warehouse=warehouse,
        status=GoodsReceipt.Status.REJECTED,
    )
    assert receipt.status == GoodsReceipt.Status.REJECTED

    response = auth_client(viewer, company).get(SUMMARY_URL)
    assert response.status_code == 200, response.data
    data = response.data
    assert data["open_purchase_requests"] == 2  # draft + in_review
    assert data["pending_approvals"] == 2  # PR in_review + PO submitted
    assert data["active_rfqs"] == 1
    assert data["quotations_awaiting"] == 1
    assert Decimal(data["purchase_order_total"]) == Decimal("1700.00")
    assert data["overdue_purchase_orders"] == 1
    assert data["partial_deliveries"] == 1
    assert data["rejected_receipts"] == 1
    assert data["cached"] is False


def test_summary_is_tenant_scoped(make_company, make_user, auth_client):
    company_a, _owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    viewer = make_user()
    _member(company_a, viewer)
    _pr(company_b, PurchaseRequest.Status.IN_REVIEW)
    supplier_b = _supplier(company_b)
    warehouse_b = _warehouse(company_b)
    _po(company_b, supplier_b, warehouse_b, PurchaseOrder.Status.ISSUED, "777.00")

    response = auth_client(viewer, company_a).get(SUMMARY_URL)
    assert response.status_code == 200, response.data
    assert response.data["open_purchase_requests"] == 0
    assert response.data["pending_approvals"] == 0
    assert Decimal(response.data["purchase_order_total"]) == Decimal("0.00")


def test_summary_uses_the_shared_cache_ttl(make_company, make_user, auth_client, settings):
    """Кэш reuse-и ҳамон CONSTRUCTION_ANALYTICS_CACHE_TTL аст (қарори 6.9)."""
    from apps.procurement import services_analytics

    assert int(settings.CONSTRUCTION_ANALYTICS_CACHE_TTL) == services_analytics.CACHE_TTL

    company, _owner, _ = make_company()
    viewer = make_user()
    _member(company, viewer)
    client = auth_client(viewer, company)

    first = client.get(SUMMARY_URL)
    assert first.data["cached"] is False
    _pr(company, PurchaseRequest.Status.DRAFT)  # то TTL нонамоён мемонад
    second = client.get(SUMMARY_URL)
    assert second.data["cached"] is True
    assert second.data["open_purchase_requests"] == first.data["open_purchase_requests"]


def test_analytics_requires_procurement_view(make_company, make_user, auth_client, api):
    company, _owner, _ = make_company()
    outsider = make_user()
    _member(company, outsider, role="employee")  # employee procurement.view надорад

    assert api.get(SUMMARY_URL).status_code == 401
    for url in (SUMMARY_URL, SUPPLIERS_URL, ORDERS_URL):
        response = auth_client(outsider, company).get(url)
        assert response.status_code == 403, url


def test_foreign_supplier_filter_returns_404(make_company, make_user, auth_client):
    """ID-и tenant-и бегона 404 мегирад, на ҷавоби холии гумроҳкунанда."""
    company_a, _o1, _ = make_company("Alpha", slug="alpha-x")
    company_b, _o2, _ = make_company("Beta", slug="beta-x")
    viewer = make_user()
    _member(company_a, viewer)
    foreign = _supplier(company_b)

    response = auth_client(viewer, company_a).get(SUMMARY_URL, {"supplier": str(foreign.pk)})
    assert response.status_code == 404


# =============================================================================
# Suppliers
# =============================================================================
def test_supplier_metrics_are_derived_from_grn_and_po(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    viewer = make_user()
    _member(company, viewer)
    supplier = _supplier(company, "Метал Сервис")
    warehouse = _warehouse(company)
    _unit, material = _catalog(company)

    now = timezone.now()
    order = _po(company, supplier, warehouse, PurchaseOrder.Status.ISSUED)
    order.issued_at = now - dt.timedelta(days=5)
    order.save(update_fields=["issued_at"])
    DeliverySchedule.objects.create(
        company=company, order=order, expected_date=timezone.localdate() + dt.timedelta(days=1)
    )
    receipt = GoodsReceipt.objects.create(
        company=company,
        number=f"GRN-{_tag()}",
        order=order,
        supplier=supplier,
        warehouse=warehouse,
        status=GoodsReceipt.Status.POSTED,
        posted_at=now,
    )
    GoodsReceiptLine.objects.create(
        company=company,
        receipt=receipt,
        material=material,
        quantity_received=Decimal("10"),
        quantity_accepted=Decimal("8"),
        quantity_rejected=Decimal("2"),
    )
    SupplierContract.objects.create(
        company=company,
        supplier=supplier,
        contract_number=f"C-{_tag()}",
        start_date=timezone.localdate() - dt.timedelta(days=100),
        end_date=timezone.localdate() + dt.timedelta(days=10),
        status=SupplierContract.Status.ACTIVE,
    )

    response = auth_client(viewer, company).get(SUPPLIERS_URL)
    assert response.status_code == 200, response.data
    rows = response.data["suppliers"]
    assert len(rows) == 1
    row = rows[0]
    assert row["supplier_id"] == str(supplier.pk)
    assert row["receipts"] == 1
    assert Decimal(row["on_time_rate"]) == Decimal("1.0000")  # пеш аз expected пост шуд
    assert Decimal(row["acceptance_rate"]) == Decimal("0.8000")
    assert Decimal(row["rejection_rate"]) == Decimal("0.2000")
    assert Decimal(row["average_lead_time_days"]) == Decimal("5.00")
    assert row["active_contracts"] == 1
    assert row["expiring_contracts"] == 1  # то мӯҳлат 10 рӯз < 30
    assert row["next_contract_expiry"] == (timezone.localdate() + dt.timedelta(days=10))


def test_supplier_rows_are_tenant_scoped(make_company, make_user, auth_client):
    company_a, _o1, _ = make_company("Alpha", slug="alpha-s")
    company_b, _o2, _ = make_company("Beta", slug="beta-s")
    viewer = make_user()
    _member(company_a, viewer)
    supplier_b = _supplier(company_b)
    SupplierContract.objects.create(
        company=company_b,
        supplier=supplier_b,
        contract_number=f"C-{_tag()}",
        start_date=timezone.localdate(),
        status=SupplierContract.Status.ACTIVE,
    )

    response = auth_client(viewer, company_a).get(SUPPLIERS_URL)
    assert response.status_code == 200
    assert response.data["suppliers"] == []


# =============================================================================
# Purchase orders
# =============================================================================
def test_purchase_orders_grouped_by_status_and_month(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    viewer = make_user()
    _member(company, viewer)
    supplier = _supplier(company)
    warehouse = _warehouse(company)

    _po(company, supplier, warehouse, PurchaseOrder.Status.DRAFT, "10.00")
    _po(company, supplier, warehouse, PurchaseOrder.Status.ISSUED, "20.00")
    _po(company, supplier, warehouse, PurchaseOrder.Status.ISSUED, "30.00")
    _po(company, supplier, warehouse, PurchaseOrder.Status.CANCELLED, "40.00")

    response = auth_client(viewer, company).get(ORDERS_URL)
    assert response.status_code == 200, response.data
    data = response.data
    assert data["total"] == 4
    assert data["by_status"]["draft"] == 1
    assert data["by_status"]["issued"] == 2
    assert data["by_status"]["cancelled"] == 1
    # Ҷамъ бе бекоршуда: 10 + 20 + 30.
    assert Decimal(data["total_amount"]) == Decimal("60.00")
    assert len(data["by_month"]) == 1
    month_row = data["by_month"][0]
    assert month_row["orders"] == 4
    assert month_row["month"] == timezone.localdate().replace(day=1)


def test_purchase_orders_window_filters_by_created_date(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    viewer = make_user()
    _member(company, viewer)
    supplier = _supplier(company)
    warehouse = _warehouse(company)
    _po(company, supplier, warehouse, PurchaseOrder.Status.ISSUED, "50.00")

    tomorrow = timezone.localdate() + dt.timedelta(days=1)
    response = auth_client(viewer, company).get(ORDERS_URL, {"date_from": tomorrow.isoformat()})
    assert response.status_code == 200
    assert response.data["total"] == 0
    assert response.data["filters"] == {"project": None, "supplier": None}
