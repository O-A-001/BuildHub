"""Phase 6.9 (Agent AN) — analytics-и таҷҳизот (endpoint-и ягона)."""

from __future__ import annotations

import datetime as dt
from decimal import Decimal

import pytest
from django.core.cache import cache
from django.utils import timezone

from apps.equipment.models_equipment import (
    Equipment,
    EquipmentAssignment,
    EquipmentDowntime,
    EquipmentMaintenancePlan,
    EquipmentMaintenanceRecord,
)
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project

pytestmark = [pytest.mark.django_db]

ANALYTICS_URL = "/api/v1/equipment/analytics/"

_SEQ = {"n": 0}


def _tag() -> str:
    _SEQ["n"] += 1
    return f"EQ{_SEQ['n']:04d}"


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


def _equipment(company, status=Equipment.Status.AVAILABLE, **overrides) -> Equipment:
    data = {"company": company, "code": f"EX-{_tag()}", "name": "Экскаватор", "status": status}
    data.update(overrides)
    return Equipment.objects.create(**data)


def _project(company) -> Project:
    tag = _tag()
    return Project.objects.create(
        company=company, name=tag, code=tag, slug=f"{tag.lower()}-{company.slug}"
    )


def test_overview_reports_utilization_downtime_and_maintenance(
    make_company, make_user, auth_client
):
    company, owner, _ = make_company()
    viewer = make_user()
    _member(company, viewer)
    project = _project(company)
    now = timezone.now()

    assigned = _equipment(company, Equipment.Status.ASSIGNED, current_project=project)
    _equipment(company, Equipment.Status.IN_USE)
    _equipment(company, Equipment.Status.AVAILABLE)
    down = _equipment(company, Equipment.Status.OUT_OF_SERVICE)
    _equipment(company, Equipment.Status.RETIRED)  # ба махраҷи utilization не

    EquipmentAssignment.objects.create(
        company=company,
        equipment=assigned,
        project=project,
        responsible=owner,
        started_at=now - dt.timedelta(days=10),
        expected_return_at=now - dt.timedelta(days=1),  # дермонда
        status=EquipmentAssignment.Status.ACTIVE,
    )
    EquipmentDowntime.objects.create(
        company=company,
        equipment=down,
        started_at=now - dt.timedelta(hours=8),
        reason="Мотор шикаст",
        severity=EquipmentDowntime.Severity.HIGH,
        status=EquipmentDowntime.Status.OPEN,
    )
    EquipmentDowntime.objects.create(
        company=company,
        equipment=down,
        started_at=now - dt.timedelta(hours=10),
        ended_at=now - dt.timedelta(hours=4),
        reason="Чархи кафида",
        status=EquipmentDowntime.Status.RESOLVED,
    )
    EquipmentMaintenancePlan.objects.create(
        company=company,
        equipment=assigned,
        next_due_at=now - dt.timedelta(days=2),  # гузашта
        is_active=True,
    )
    EquipmentMaintenanceRecord.objects.create(
        company=company,
        equipment=down,
        status=EquipmentMaintenanceRecord.Status.SCHEDULED,
        scheduled_at=now - dt.timedelta(days=1),  # дермонда
    )

    response = auth_client(viewer, company).get(ANALYTICS_URL)
    assert response.status_code == 200, response.data
    data = response.data
    assert data["fleet_total"] == 5
    assert data["by_status"]["assigned"] == 1
    assert data["by_status"]["in_use"] == 1
    assert data["by_status"]["retired"] == 1
    # 2 аз 4 воҳиди корӣ дар кор аст (retired берун аз махраҷ).
    assert Decimal(data["utilization_rate"]) == Decimal("0.5000")
    assert data["assignments_active"] == 1
    assert data["assignments_overdue"] == 1
    assert data["downtime_open"] == 1
    assert data["downtime_open_high"] == 1
    assert data["downtime_resolved"] == 1
    assert Decimal(data["downtime_resolved_hours"]) == Decimal("6.00")
    assert data["maintenance_plans_overdue"] == 1
    assert data["maintenance_records_overdue"] == 1
    assert data["overdue_maintenance"] == 2
    assert data["cached"] is False


def test_overview_is_tenant_scoped_and_cached(make_company, make_user, auth_client):
    company_a, _o1, _ = make_company("Alpha", slug="alpha-eq")
    company_b, _o2, _ = make_company("Beta", slug="beta-eq")
    viewer = make_user()
    _member(company_a, viewer)
    _equipment(company_b, Equipment.Status.ASSIGNED)

    client = auth_client(viewer, company_a)
    first = client.get(ANALYTICS_URL)
    assert first.status_code == 200
    assert first.data["fleet_total"] == 0
    assert first.data["cached"] is False
    second = client.get(ANALYTICS_URL)
    assert second.data["cached"] is True


def test_overview_filters_by_category_and_requires_view(
    make_company, make_user, auth_client, api
):
    from apps.equipment.models_equipment import EquipmentCategory

    company, _owner, _ = make_company()
    viewer = make_user()
    outsider = make_user()
    _member(company, viewer)
    _member(company, outsider, role="sales_agent")  # warehouse.view надорад
    category = EquipmentCategory.objects.create(company=company, code=f"C-{_tag()}", name="Кран")
    _equipment(company, Equipment.Status.AVAILABLE, category=category)
    _equipment(company, Equipment.Status.AVAILABLE)

    assert api.get(ANALYTICS_URL).status_code == 401
    assert auth_client(outsider, company).get(ANALYTICS_URL).status_code == 403

    response = auth_client(viewer, company).get(ANALYTICS_URL, {"category": str(category.pk)})
    assert response.status_code == 200
    assert response.data["fleet_total"] == 1
    assert response.data["filters"]["category"] == str(category.pk)
