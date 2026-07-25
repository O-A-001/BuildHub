"""Phase 2G — Unit media/documents + MinIO public-endpoint signing."""

from __future__ import annotations

import uuid

import pytest
from django.test import override_settings

from apps.files.models import FileObject
from apps.files.storage import S3FileStorage
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.properties.models import Building, Unit

pytestmark = [pytest.mark.django_db]

MEDIA_URL = "/api/v1/unit-media/"
DOC_URL = "/api/v1/unit-documents/"


def _member(company, user, role):
    m = Membership.objects.create(company=company, user=user, status=Membership.Status.ACTIVE)
    assign_role(m, role)
    create_default_scope(m, "company")
    return m


def _unit(company):
    project = Project.objects.create(company=company, name="P", code="P1")
    building = Building.objects.create(company=company, project=project, name="B", code="B1")
    return Unit.objects.create(company=company, project=project, building=building, number="1")


def _file(company, *, status=FileObject.Status.READY, ct="image/png"):
    return FileObject.objects.create(
        company=company,
        category="unit_media",
        original_filename="photo.png",
        object_key=f"companies/{company.id}/unit_media/{uuid.uuid4()}",
        bucket="buildhub",
        content_type=ct,
        size=2048,
        status=status,
    )


# --- media ------------------------------------------------------------------
def test_upload_media_returns_url(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    fobj = _file(company)
    client = auth_client(owner, company)
    resp = client.post(
        MEDIA_URL,
        {"unit": str(unit.id), "file": str(fobj.id), "kind": "photo", "title": "Front"},
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    assert resp.json()["url"]  # presigned download url present
    assert resp.json()["original_filename"] == "photo.png"


def test_media_is_cover_sets_unit_cover(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    f1, f2 = _file(company), _file(company)
    client = auth_client(owner, company)
    m1 = client.post(
        MEDIA_URL, {"unit": str(unit.id), "file": str(f1.id), "is_cover": True}, format="json"
    ).json()
    client.post(
        MEDIA_URL, {"unit": str(unit.id), "file": str(f2.id), "is_cover": True}, format="json"
    )
    unit.refresh_from_db()
    assert str(unit.cover_image_id) == str(f2.id)
    # First media is no longer the cover.
    assert client.get(f"{MEDIA_URL}{m1['id']}/").json()["is_cover"] is False


def test_media_rejects_not_ready_file(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    pending = _file(company, status=FileObject.Status.PENDING)
    client = auth_client(owner, company)
    resp = client.post(MEDIA_URL, {"unit": str(unit.id), "file": str(pending.id)}, format="json")
    assert resp.status_code == 400


def test_media_upload_requires_permission(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    fobj = _file(company)
    emp = make_user("emp@example.com")
    _member(company, emp, "employee")  # unit_media.view, not upload
    client = auth_client(emp, company)
    resp = client.post(MEDIA_URL, {"unit": str(unit.id), "file": str(fobj.id)}, format="json")
    assert resp.status_code == 403


def test_media_download_action(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    fobj = _file(company)
    client = auth_client(owner, company)
    mid = client.post(
        MEDIA_URL, {"unit": str(unit.id), "file": str(fobj.id)}, format="json"
    ).json()["id"]
    resp = client.get(f"{MEDIA_URL}{mid}/download/")
    assert resp.status_code == 200
    assert "url" in resp.json()


def test_media_tenant_isolation(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, owner_b, _ = make_company("Beta", slug="beta")
    unit_b = _unit(company_b)
    fobj_b = _file(company_b)
    client_b = auth_client(owner_b, company_b)
    mid = client_b.post(
        MEDIA_URL, {"unit": str(unit_b.id), "file": str(fobj_b.id)}, format="json"
    ).json()["id"]
    client_a = auth_client(owner_a, company_a)
    assert client_a.get(f"{MEDIA_URL}{mid}/").status_code == 404


# --- documents & confidentiality --------------------------------------------
def test_confidential_document_hidden_without_permission(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    fobj = _file(company, ct="application/pdf")
    owner_client = auth_client(owner, company)
    doc = owner_client.post(
        DOC_URL,
        {
            "unit": str(unit.id),
            "file": str(fobj.id),
            "doc_type": "contract",
            "is_confidential": True,
        },
        format="json",
    )
    assert doc.status_code == 201, doc.json()
    doc_id = doc.json()["id"]
    # Owner (has view_confidential) sees it.
    assert doc_id in {d["id"] for d in owner_client.get(DOC_URL).json()["results"]}

    # Employee has unit_document.view but not view_confidential.
    emp = make_user("emp@example.com")
    _member(company, emp, "employee")
    emp_client = auth_client(emp, company)
    assert doc_id not in {d["id"] for d in emp_client.get(DOC_URL).json()["results"]}
    assert emp_client.get(f"{DOC_URL}{doc_id}/").status_code == 404
    assert emp_client.get(f"{DOC_URL}{doc_id}/download/").status_code == 404


def test_document_upload_requires_permission(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    fobj = _file(company, ct="application/pdf")
    emp = make_user("emp@example.com")
    _member(company, emp, "employee")  # no unit_document.upload
    client = auth_client(emp, company)
    resp = client.post(DOC_URL, {"unit": str(unit.id), "file": str(fobj.id)}, format="json")
    assert resp.status_code == 403


# --- MinIO public-endpoint fix ----------------------------------------------
@override_settings(
    FILE_STORAGE_BACKEND="s3",
    AWS_S3_ENDPOINT_URL="http://minio:9000",
    AWS_S3_PUBLIC_ENDPOINT_URL="http://localhost:9002",
    AWS_ACCESS_KEY_ID="k",
    AWS_SECRET_ACCESS_KEY="s",
)
def test_presigned_urls_use_public_endpoint():
    storage = S3FileStorage()
    key = "companies/x/unit_media/abc"
    download = storage.presign_download(key)
    upload = storage.presign_upload(key, "image/png")["url"]
    # Signed for the browser-reachable host, not the internal one.
    assert "localhost:9002" in download and "minio:9000" not in download
    assert "localhost:9002" in upload and "minio:9000" not in upload
