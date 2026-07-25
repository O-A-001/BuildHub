"""Phase 2C — Unit status transitions & pricing: history, guards, permissions."""

from __future__ import annotations

from decimal import Decimal

import pytest

from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.properties.models import Building, Unit

pytestmark = [pytest.mark.django_db]

URL = "/api/v1/units/"


def _member(company, user, role):
    m = Membership.objects.create(company=company, user=user, status=Membership.Status.ACTIVE)
    assign_role(m, role)
    create_default_scope(m, "company")
    return m


def _unit(company, *, status=Unit.Status.DRAFT, **extra):
    project = Project.objects.create(company=company, name="P", code="P1")
    building = Building.objects.create(company=company, project=project, name="B", code="B1")
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        number="1",
        status=status,
        base_price=Decimal("100000.00"),
        current_price=Decimal("100000.00"),
        **extra,
    )


def test_change_status_records_history(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=Unit.Status.AVAILABLE)
    client = auth_client(owner, company)
    resp = client.post(
        f"{URL}{unit.id}/change-status/",
        {
            "to_status": "reserved",
            "reason": "held for client",
            "expected_version": unit.row_version,
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == "reserved"
    hist = client.get(f"{URL}{unit.id}/status-history/")
    assert hist.status_code == 200
    rows = hist.json()["results"]
    assert rows[0]["from_status"] == "available"
    assert rows[0]["to_status"] == "reserved"
    assert rows[0]["reason"] == "held for client"


def test_invalid_status_transition_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=Unit.Status.DRAFT)
    client = auth_client(owner, company)
    # draft -> sold is not allowed
    resp = client.post(
        f"{URL}{unit.id}/change-status/",
        {"to_status": "sold", "expected_version": unit.row_version},
        format="json",
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "invalid_status_transition"


def test_change_status_requires_permission(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=Unit.Status.AVAILABLE)
    emp = make_user("emp@example.com")
    _member(company, emp, "employee")  # unit.view only
    client = auth_client(emp, company)
    resp = client.post(
        f"{URL}{unit.id}/change-status/",
        {"to_status": "reserved", "expected_version": unit.row_version},
        format="json",
    )
    assert resp.status_code == 403


def test_change_price_recomputes_and_records(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=Unit.Status.AVAILABLE)
    client = auth_client(owner, company)
    resp = client.post(
        f"{URL}{unit.id}/change-price/",
        {
            "base_price": "200000.00",
            "discount_percent": "25.00",
            "reason": "promo",
            "expected_version": unit.row_version,
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert Decimal(body["base_price"]) == Decimal("200000.00")
    # 200000 * (100-25)/100 = 150000
    assert Decimal(body["current_price"]) == Decimal("150000.00")
    hist = client.get(f"{URL}{unit.id}/price-history/").json()["results"]
    assert Decimal(hist[0]["old_current_price"]) == Decimal("100000.00")
    assert Decimal(hist[0]["new_current_price"]) == Decimal("150000.00")


def test_change_price_rejects_negative(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=Unit.Status.AVAILABLE)
    client = auth_client(owner, company)
    resp = client.post(
        f"{URL}{unit.id}/change-price/",
        {"base_price": "-5.00", "expected_version": unit.row_version},
        format="json",
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "invalid_price"


def test_change_price_rejects_out_of_range_discount(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=Unit.Status.AVAILABLE)
    client = auth_client(owner, company)
    resp = client.post(
        f"{URL}{unit.id}/change-price/",
        {"discount_percent": "150.00", "expected_version": unit.row_version},
        format="json",
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "discount_out_of_range"


def test_change_price_requires_permission(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=Unit.Status.AVAILABLE)
    emp = make_user("emp@example.com")
    _member(company, emp, "employee")  # no unit.change_price
    client = auth_client(emp, company)
    resp = client.post(
        f"{URL}{unit.id}/change-price/",
        {"base_price": "5.00", "expected_version": unit.row_version},
        format="json",
    )
    assert resp.status_code == 403


def test_change_status_optimistic_lock(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=Unit.Status.AVAILABLE)
    client = auth_client(owner, company)
    stale = client.post(
        f"{URL}{unit.id}/change-status/",
        {"to_status": "reserved", "expected_version": 99},
        format="json",
    )
    assert stale.status_code == 409
    assert stale.json()["error"]["code"] == "stale_version"


def test_history_is_tenant_isolated(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta")
    b_unit = _unit(company_b, status=Unit.Status.AVAILABLE)
    client_a = auth_client(owner_a, company_a)
    # Cross-tenant unit is a 404, so its history is unreachable.
    assert client_a.get(f"{URL}{b_unit.id}/status-history/").status_code == 404
