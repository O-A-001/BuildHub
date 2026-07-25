"""File upload authorization/isolation and audit API access control."""

from __future__ import annotations

import pytest

from apps.files.models import FileObject

pytestmark = [pytest.mark.django_db]

PRESIGN = "/api/v1/files/presign-upload/"
AUDIT = "/api/v1/audit-events/"


def test_presign_upload_and_complete(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    resp = client.post(
        PRESIGN,
        {"filename": "passport.pdf", "content_type": "application/pdf", "size": 1024},
        format="json",
    )
    assert resp.status_code == 201
    file_id = resp.json()["file"]["id"]
    key = FileObject.objects.get(id=file_id).object_key
    assert key.startswith(f"companies/{company.id}/")
    assert "passport.pdf" not in key  # original filename not leaked into key

    done = client.post("/api/v1/files/complete-upload/", {"file_id": file_id}, format="json")
    assert done.status_code == 200
    assert done.json()["status"] == "ready"


def test_upload_rejects_disallowed_type(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    resp = client.post(
        PRESIGN,
        {"filename": "x.exe", "content_type": "application/x-msdownload", "size": 10},
        format="json",
    )
    assert resp.status_code == 415
    assert resp.json()["error"]["code"] == "file_type_not_allowed"


def test_upload_rejects_too_large(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    resp = client.post(
        PRESIGN,
        {"filename": "big.pdf", "content_type": "application/pdf", "size": 10**12},
        format="json",
    )
    assert resp.status_code == 413
    assert resp.json()["error"]["code"] == "file_too_large"


def test_cannot_get_download_url_for_other_tenant_file(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta")
    b_file = FileObject.objects.create(
        company=company_b,
        category="general",
        original_filename="secret.pdf",
        object_key="companies/x/general/1",
        bucket="buildhub",
        content_type="application/pdf",
        status=FileObject.Status.READY,
    )
    client = auth_client(owner_a, company_a)
    resp = client.get(f"/api/v1/files/{b_file.id}/download-url/")
    assert resp.status_code == 404  # not found, no URL generated


def test_audit_requires_permission(make_company, make_user, auth_client):
    from apps.memberships.models import Membership
    from apps.permissions.services import assign_role, create_default_scope

    company, owner, _ = make_company("Acme", slug="acme")
    # owner has audit.view
    assert auth_client(owner, company).get(AUDIT).status_code == 200

    emp = make_user("emp@example.com")
    m = Membership.objects.create(company=company, user=emp, status=Membership.Status.ACTIVE)
    assign_role(m, "employee")
    create_default_scope(m, "company")
    assert auth_client(emp, company).get(AUDIT).status_code == 403
