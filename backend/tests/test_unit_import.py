"""Phase 2F — CSV/XLSX unit import: validate on upload, create on confirm."""

from __future__ import annotations

import io

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile

from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.properties.models import Building, ImportJob, Unit

pytestmark = [pytest.mark.django_db]

URL = "/api/v1/unit-imports/"


def _member(company, user, role):
    m = Membership.objects.create(company=company, user=user, status=Membership.Status.ACTIVE)
    assign_role(m, role)
    create_default_scope(m, "company")
    return m


def _building(company):
    project = Project.objects.create(company=company, name="P", code="P1")
    return Building.objects.create(company=company, project=project, name="B", code="B1")


def _csv(text: str, name="units.csv"):
    return SimpleUploadedFile(name, text.encode("utf-8"), content_type="text/csv")


def _upload(client, building, upload):
    return client.post(URL, {"building": str(building.id), "file": upload}, format="multipart")


def test_csv_upload_validates(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    csv = (
        "number,total_area,base_price,discount_percent,rooms,floor_number\n"
        "12,60.00,300000.00,10,3,5\n"
        "13,55.00,250000.00,0,2,5\n"
        ",40.00,100000.00,0,1,4\n"  # missing number -> error
    )
    resp = _upload(client, building, _csv(csv))
    assert resp.status_code == 201, resp.json()
    body = resp.json()
    assert body["status"] == "validated"
    assert body["total_rows"] == 3
    assert body["valid_rows"] == 2
    assert body["error_rows"] == 1
    # Nothing created yet.
    assert Unit.objects.filter(building=building).count() == 0


def test_confirm_creates_units(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    csv = "number,base_price\n12,300000.00\n13,250000.00\n"
    job_id = _upload(client, building, _csv(csv)).json()["id"]
    resp = client.post(f"{URL}{job_id}/confirm/")
    assert resp.status_code == 200, resp.json()
    # Eager Celery -> job already completed.
    assert resp.json()["status"] == "completed"
    assert resp.json()["created_rows"] == 2
    assert Unit.objects.filter(building=building).count() == 2


def test_formula_injection_sanitized(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    csv = "number,base_price\n=1+2,300000.00\n"
    job_id = _upload(client, building, _csv(csv)).json()["id"]
    client.post(f"{URL}{job_id}/confirm/")
    unit = Unit.objects.get(building=building)
    assert unit.number == "'=1+2"  # leading '=' neutralized


def test_in_file_duplicate_number(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    csv = "number,base_price\n7,100000\n7,200000\n"
    body = _upload(client, building, _csv(csv)).json()
    assert body["valid_rows"] == 1
    assert body["error_rows"] == 1


def test_missing_required_column_fails(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    csv = "name,base_price\nX,100\n"
    body = _upload(client, building, _csv(csv)).json()
    assert body["status"] == "failed"
    assert body["header_errors"][0]["error"] == "missing_required_columns"


def test_confirm_requires_validated(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    csv = "name,base_price\nX,100\n"  # fails header validation
    job_id = _upload(client, building, _csv(csv)).json()["id"]
    resp = client.post(f"{URL}{job_id}/confirm/")
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "import_not_ready"


def test_confirm_no_valid_rows(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    csv = "number,base_price\n,100\n,200\n"  # header ok, all rows invalid
    job_id = _upload(client, building, _csv(csv)).json()["id"]
    resp = client.post(f"{URL}{job_id}/confirm/")
    assert resp.status_code == 409
    assert resp.json()["error"]["details"]["reason"] == "no_valid_rows"


def test_xlsx_upload(make_company, auth_client):
    from openpyxl import Workbook

    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    wb = Workbook()
    ws = wb.active
    ws.append(["number", "base_price", "floor_number"])
    ws.append([101, 300000, 1])
    ws.append([102, 320000, 1])
    buf = io.BytesIO()
    wb.save(buf)
    upload = SimpleUploadedFile(
        "units.xlsx",
        buf.getvalue(),
        content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )
    body = _upload(client, building, upload).json()
    assert body["status"] == "validated"
    assert body["valid_rows"] == 2


def test_import_requires_permission(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    emp = make_user("emp@example.com")
    _member(company, emp, "employee")  # no unit_import.create
    client = auth_client(emp, company)
    resp = _upload(client, building, _csv("number,base_price\n1,100\n"))
    assert resp.status_code == 403


def test_cancel_import(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    job_id = _upload(client, building, _csv("number,base_price\n1,100\n")).json()["id"]
    resp = client.post(f"{URL}{job_id}/cancel/")
    assert resp.status_code == 200
    assert resp.json()["status"] == "cancelled"
    assert ImportJob.objects.get(id=job_id).status == "cancelled"


def test_import_tenant_isolation(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, owner_b, _ = make_company("Beta", slug="beta")
    building_b = _building(company_b)
    client_b = auth_client(owner_b, company_b)
    job_id = _upload(client_b, building_b, _csv("number,base_price\n1,100\n")).json()["id"]
    client_a = auth_client(owner_a, company_a)
    assert client_a.get(f"{URL}{job_id}/").status_code == 404
