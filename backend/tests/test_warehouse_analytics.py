"""Phase 6.9 (Agent AN) — analytics-и анбор.

Seed-и мустақими ORM (analytics танҳо мехонад); санҷиши сатҳи мавод (на slot),
изолятсияи tenant, кэш ва иҷозат.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal

import pytest
from django.core.cache import cache
from django.utils import timezone

from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.warehouse.models_catalog import Material, UnitOfMeasure
from apps.warehouse.models_issues import (
    MaterialConsumption,
    MaterialConsumptionLine,
    MaterialIssue,
    MaterialIssueLine,
)
from apps.warehouse.models_stock import (
    StockBatch,
    StockCount,
    StockItem,
    StockMovement,
    Warehouse,
)

pytestmark = [pytest.mark.django_db]

STOCK_URL = "/api/v1/warehouse/analytics/stock/"
CONSUMPTION_URL = "/api/v1/warehouse/analytics/consumption/"
MOVEMENTS_URL = "/api/v1/warehouse/analytics/movements/"

_SEQ = {"n": 0}


def _tag() -> str:
    _SEQ["n"] += 1
    return f"WA{_SEQ['n']:04d}"


@pytest.fixture(autouse=True)
def _clean_cache():
    cache.clear()
    yield
    cache.clear()


def _member(company, user, role="warehouse_manager"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _warehouse(company) -> Warehouse:
    return Warehouse.objects.create(company=company, code=f"WH-{_tag()}", name="Анбор")


def _material(company, unit, **overrides) -> Material:
    data = {
        "company": company,
        "sku": f"M-{_tag()}",
        "name": "Мавод",
        "base_unit": unit,
        "status": Material.Status.ACTIVE,
    }
    data.update(overrides)
    return Material.objects.create(**data)


def _unit(company) -> UnitOfMeasure:
    return UnitOfMeasure.objects.create(company=company, code=f"kg{_tag()}", name="кг")


def _item(company, warehouse, material, on_hand, *, reserved="0", in_transit="0", batch=None):
    return StockItem.objects.create(
        company=company,
        warehouse=warehouse,
        material=material,
        batch=batch,
        quantity_on_hand=Decimal(str(on_hand)),
        quantity_reserved=Decimal(str(reserved)),
        quantity_in_transit=Decimal(str(in_transit)),
    )


def _project(company) -> Project:
    tag = _tag()
    return Project.objects.create(
        company=company, name=tag, code=tag, slug=f"{tag.lower()}-{company.slug}"
    )


# =============================================================================
# Stock
# =============================================================================
def test_stock_headline_counts_low_out_and_totals(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    viewer = make_user()
    _member(company, viewer)
    unit = _unit(company)
    warehouse_a = _warehouse(company)
    warehouse_b = _warehouse(company)

    # Кам: 3 + 4 = 7 < 10 (аз ду slot — санҷиши сатҳи МАВОД, на slot).
    low = _material(company, unit, reorder_level=Decimal("10"))
    _item(company, warehouse_a, low, "3", reserved="1")
    _item(company, warehouse_b, low, "4", in_transit="2")
    # Тамом: сатри баланс ҳаст, миқдор 0.
    out = _material(company, unit, reorder_level=Decimal("5"))
    _item(company, warehouse_a, out, "0")
    # Кофӣ: аз остона боло — на кам, на тамом.
    ok = _material(company, unit, reorder_level=Decimal("1"))
    _item(company, warehouse_a, ok, "50")

    today = timezone.localdate()
    expiring_batch = StockBatch.objects.create(
        company=company,
        material=low,
        batch_number=f"B-{_tag()}",
        expiry_date=today + dt.timedelta(days=10),
    )
    _item(company, warehouse_a, low, "2", batch=expiring_batch)
    # Партияи холӣ бо мӯҳлати наздик — ҳисоб НАМЕШАВАД (захира надорад).
    StockBatch.objects.create(
        company=company,
        material=low,
        batch_number=f"B-{_tag()}",
        expiry_date=today + dt.timedelta(days=5),
    )
    StockBatch.objects.create(
        company=company,
        material=low,
        batch_number=f"B-{_tag()}",
        quality_status=StockBatch.QualityStatus.QUARANTINE,
    )
    StockCount.objects.create(
        company=company,
        number=f"CNT-{_tag()}",
        warehouse=warehouse_a,
        status=StockCount.Status.IN_PROGRESS,
    )
    StockCount.objects.create(
        company=company,
        number=f"CNT-{_tag()}",
        warehouse=warehouse_a,
        status=StockCount.Status.POSTED,  # тамомшуда — pending нест
    )

    response = auth_client(viewer, company).get(STOCK_URL)
    assert response.status_code == 200, response.data
    data = response.data
    assert data["low_stock_materials"] == 1  # low: 3+4+2=9 < 10
    assert data["out_of_stock_materials"] == 1
    assert Decimal(data["on_hand_total"]) == Decimal("59.000")
    assert Decimal(data["reserved_total"]) == Decimal("1.000")
    assert Decimal(data["in_transit_total"]) == Decimal("2.000")
    assert data["expiring_batches"] == 1
    assert data["quarantine_batches"] == 1
    assert data["pending_stock_counts"] == 1
    assert data["cached"] is False


def test_stock_is_tenant_scoped_and_cached(make_company, make_user, auth_client):
    company_a, _o1, _ = make_company("Alpha", slug="alpha-w")
    company_b, _o2, _ = make_company("Beta", slug="beta-w")
    viewer = make_user()
    _member(company_a, viewer)
    unit_b = _unit(company_b)
    _item(company_b, _warehouse(company_b), _material(company_b, unit_b), "100")

    client = auth_client(viewer, company_a)
    first = client.get(STOCK_URL)
    assert first.status_code == 200
    assert Decimal(first.data["on_hand_total"]) == Decimal("0.000")
    assert first.data["cached"] is False
    second = client.get(STOCK_URL)
    assert second.data["cached"] is True


def test_stock_requires_warehouse_view(make_company, make_user, auth_client, api):
    company, _owner, _ = make_company()
    outsider = make_user()
    _member(company, outsider, role="sales_agent")  # sales_agent warehouse.view надорад

    assert api.get(STOCK_URL).status_code == 401
    for url in (STOCK_URL, CONSUMPTION_URL, MOVEMENTS_URL):
        response = auth_client(outsider, company).get(url)
        assert response.status_code == 403, url


def test_foreign_warehouse_filter_returns_404(make_company, make_user, auth_client):
    company_a, _o1, _ = make_company("Alpha", slug="alpha-wf")
    company_b, _o2, _ = make_company("Beta", slug="beta-wf")
    viewer = make_user()
    _member(company_a, viewer)
    foreign = _warehouse(company_b)

    response = auth_client(viewer, company_a).get(STOCK_URL, {"warehouse": str(foreign.pk)})
    assert response.status_code == 404


# =============================================================================
# Consumption
# =============================================================================
def _consumption(company, actor, project, issue, issue_line, quantity, status, consumed_at=None):
    consumption = MaterialConsumption.objects.create(
        company=company,
        issue=issue,
        project=project,
        reported_by=actor,
        status=status,
        consumed_at=consumed_at or timezone.now(),
    )
    MaterialConsumptionLine.objects.create(
        company=company,
        consumption=consumption,
        issue_line=issue_line,
        quantity=Decimal(str(quantity)),
    )
    return consumption


def test_consumption_grouped_by_project_material_and_month(
    make_company, make_user, auth_client
):
    company, owner, _ = make_company()
    viewer = make_user()
    _member(company, viewer)
    unit = _unit(company)
    material = _material(company, unit)
    warehouse = _warehouse(company)
    project = _project(company)
    issue = MaterialIssue.objects.create(
        company=company,
        number=f"ISS-{_tag()}",
        warehouse=warehouse,
        project=project,
        requested_by=owner,
        status=MaterialIssue.Status.ISSUED,
    )
    line = MaterialIssueLine.objects.create(
        company=company,
        issue=issue,
        material=material,
        quantity=Decimal("100"),
        unit=unit,
    )
    _consumption(company, owner, project, issue, line, "10", MaterialConsumption.Status.APPROVED)
    _consumption(company, owner, project, issue, line, "5", MaterialConsumption.Status.SUBMITTED)
    # Draft ҳисоб НАМЕШАВАД — ҳанӯз факт нест.
    _consumption(company, owner, project, issue, line, "99", MaterialConsumption.Status.DRAFT)

    response = auth_client(viewer, company).get(CONSUMPTION_URL)
    assert response.status_code == 200, response.data
    data = response.data
    assert data["by_project"] == [
        {"project_id": str(project.pk), "quantity": "15.000"}
    ]
    assert data["by_material"] == [
        {"material_id": str(material.pk), "sku": material.sku, "quantity": "15.000"}
    ]
    assert len(data["by_month"]) == 1
    assert data["by_month"][0]["quantity"] == "15.000"


def test_consumption_is_tenant_scoped(make_company, make_user, auth_client):
    company_a, _o1, _ = make_company("Alpha", slug="alpha-c")
    company_b, owner_b, _ = make_company("Beta", slug="beta-c")
    viewer = make_user()
    _member(company_a, viewer)
    unit = _unit(company_b)
    material = _material(company_b, unit)
    warehouse = _warehouse(company_b)
    project = _project(company_b)
    issue = MaterialIssue.objects.create(
        company=company_b,
        number=f"ISS-{_tag()}",
        warehouse=warehouse,
        project=project,
        requested_by=owner_b,
        status=MaterialIssue.Status.ISSUED,
    )
    line = MaterialIssueLine.objects.create(
        company=company_b, issue=issue, material=material, quantity=Decimal("10"), unit=unit
    )
    _consumption(
        company_b, owner_b, project, issue, line, "10", MaterialConsumption.Status.APPROVED
    )

    response = auth_client(viewer, company_a).get(CONSUMPTION_URL)
    assert response.status_code == 200
    assert response.data["by_project"] == []
    assert response.data["by_material"] == []


# =============================================================================
# Movements
# =============================================================================
def _movement(company, warehouse, movement_type, *, posted_at=None, status=None):
    return StockMovement.objects.create(
        company=company,
        number=f"MV-{_tag()}",
        warehouse=warehouse,
        movement_type=movement_type,
        status=status or StockMovement.Status.POSTED,
        posted_at=posted_at or timezone.now(),
    )


def test_movements_counted_by_type_and_day(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    viewer = make_user()
    _member(company, viewer)
    warehouse = _warehouse(company)
    now = timezone.now()

    _movement(company, warehouse, StockMovement.MovementType.RECEIPT)
    _movement(company, warehouse, StockMovement.MovementType.RECEIPT)
    _movement(company, warehouse, StockMovement.MovementType.ISSUE)
    # Draft пост нашудааст — ҳисоб намешавад.
    _movement(
        company,
        warehouse,
        StockMovement.MovementType.ISSUE,
        status=StockMovement.Status.DRAFT,
        posted_at=None,
    )
    # Берун аз тирезаи 30-рӯза.
    _movement(
        company,
        warehouse,
        StockMovement.MovementType.RECEIPT,
        posted_at=now - dt.timedelta(days=45),
    )

    response = auth_client(viewer, company).get(MOVEMENTS_URL)
    assert response.status_code == 200, response.data
    data = response.data
    assert data["total"] == 3
    assert data["by_type"]["receipt"] == 2
    assert data["by_type"]["issue"] == 1
    assert data["by_type"]["transfer_out"] == 0
    assert len(data["by_day"]) == 1
    assert data["by_day"][0]["movements"] == 3
    assert data["window_to"] == timezone.localdate()


def test_movements_respects_explicit_window(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    viewer = make_user()
    _member(company, viewer)
    warehouse = _warehouse(company)
    now = timezone.now()
    _movement(
        company,
        warehouse,
        StockMovement.MovementType.RECEIPT,
        posted_at=now - dt.timedelta(days=45),
    )

    start = (timezone.localdate() - dt.timedelta(days=60)).isoformat()
    end = (timezone.localdate() - dt.timedelta(days=40)).isoformat()
    response = auth_client(viewer, company).get(
        MOVEMENTS_URL, {"date_from": start, "date_to": end}
    )
    assert response.status_code == 200
    assert response.data["total"] == 1
