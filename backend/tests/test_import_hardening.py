"""Audit fixes — global unit types in import, confirm-time duplicates, cancel race."""

from __future__ import annotations

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile

from apps.projects.models import Project
from apps.properties.models import Building, ImportJob, Unit, UnitType
from apps.properties.tasks import import_units_from_job

pytestmark = [pytest.mark.django_db]

URL = "/api/v1/unit-imports/"


def _building(company):
    project = Project.objects.create(company=company, name="P", code="P1")
    return Building.objects.create(company=company, project=project, name="B", code="B1")


def _upload(client, building, csv, name="u.csv"):
    upload = SimpleUploadedFile(name, csv.encode(), content_type="text/csv")
    return client.post(URL, {"building": str(building.id), "file": upload}, format="multipart")


def test_import_resolves_global_unit_type(make_company, auth_client):
    """company__in=[company, None] could never match NULL — global types must
    resolve now, and a company-specific type with the same code must win."""
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    global_type = UnitType.objects.create(company=None, code="apartment", name="Global Apt")
    client = auth_client(owner, company)

    body = _upload(client, building, "number,unit_type\n1,apartment\n").json()
    assert body["valid_rows"] == 1, body
    client.post(f"{URL}{body['id']}/confirm/")
    unit = Unit.objects.for_company(company).get(number="1")
    assert unit.unit_type_id == global_type.id

    # Company-specific type with the same code takes precedence.
    own_type = UnitType.objects.create(company=company, code="apartment", name="Own Apt")
    body2 = _upload(client, building, "number,unit_type\n2,apartment\n").json()
    client.post(f"{URL}{body2['id']}/confirm/")
    assert Unit.objects.for_company(company).get(number="2").unit_type_id == own_type.id


def test_confirm_records_row_error_for_late_duplicate(make_company, auth_client):
    """A unit created between validate and confirm must NOT 500 or be silently
    dropped — the row gets a per-row confirm error and the rest import."""
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    job_id = _upload(client, building, "number,base_price\n5,100\n6,200\n").json()["id"]

    # Sneak in a duplicate AFTER validation.
    Unit.objects.create(company=company, project=building.project, building=building, number="5")

    created = import_units_from_job(job_id, str(owner.id))
    assert created == 1  # only "6"
    job = ImportJob.objects.get(id=job_id)
    assert job.status == ImportJob.Status.COMPLETED
    assert job.created_rows == 1
    assert job.error_rows == 1
    failed = [r for r in job.row_results if not r["valid"]]
    assert failed and "confirm" in failed[0]["errors"]
    assert Unit.objects.for_company(company).filter(number="5").count() == 1  # no dupe


def test_cancel_rejected_while_importing(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    job_id = _upload(client, building, "number\n9\n").json()["id"]
    ImportJob.objects.filter(id=job_id).update(status=ImportJob.Status.IMPORTING)
    resp = client.post(f"{URL}{job_id}/cancel/")
    assert resp.status_code == 409
    assert resp.json()["error"]["details"]["status"] == "importing"
