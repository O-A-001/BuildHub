"""Media & documents for Project and Building (mirrors the Unit media suite).

The four viewsets live in ``apps.properties.attachment_views`` and are routed by
``apps.properties.attachment_urls``, ки дар ``apps/common/api/urls_v1.py``
васл шудааст.
"""

from __future__ import annotations

import uuid

import pytest

from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.properties.attachment_models import (
    BuildingDocument,
    BuildingMedia,
    ProjectDocument,
    ProjectMedia,
)
from apps.properties.models import Building

# URLconf-и воқеии барнома истифода мешавад — роутинг дар
# apps/common/api/urls_v1.py васл шудааст.
pytestmark = [pytest.mark.django_db]

PROJECT_MEDIA_URL = "/api/v1/project-media/"
PROJECT_DOC_URL = "/api/v1/project-documents/"
BUILDING_MEDIA_URL = "/api/v1/building-media/"
BUILDING_DOC_URL = "/api/v1/building-documents/"


def _member(company, user, role):
    m = Membership.objects.create(company=company, user=user, status=Membership.Status.ACTIVE)
    assign_role(m, role)
    create_default_scope(m, "company")
    return m


def _project(company, code="P1"):
    return Project.objects.create(company=company, name="P", code=code)


def _building(company, project=None, code="B1"):
    project = project or _project(company)
    return Building.objects.create(company=company, project=project, name="B", code=code)


def _assign_to_project(company, user, project, role="engineer"):
    """Таъиноти лоиҳа — БЕ он корбари лоиҳавӣ ҳеҷ ҳуҷҷатро НАМЕБИНАД.

    ``BuildingDocumentViewSet`` ба лоиҳа доира дорад
    (``building__project_id``). Нақши ``employee`` ҚАСДАН
    ``project.view_all`` намегирад, бинобар ин доираи ӯ ``()`` аст ва
    рӯйхат ХОЛӢ мебарояд — на «ҳуҷҷати оммавӣ ҳаст, махфӣ нест». Ин тест
    филтри МАХФИЯТ-ро месанҷад, на доираро. Ҳамон ёридиҳанда, ки дар
    ``tests/test_finance_invoice.py`` барои 152 тест истифода мешавад.
    """
    from apps.construction.models import ConstructionRoleAssignment

    return ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=user, role=role
    )


def _file(company, *, status=FileObject.Status.READY, ct="image/png"):
    return FileObject.objects.create(
        company=company,
        category="project_media",
        original_filename="photo.png",
        object_key=f"companies/{company.id}/project_media/{uuid.uuid4()}",
        bucket="buildhub",
        content_type=ct,
        size=2048,
        status=status,
    )


# --- upload + presigned url -------------------------------------------------
def test_project_media_upload_returns_url(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    fobj = _file(company)
    client = auth_client(owner, company)
    resp = client.post(
        PROJECT_MEDIA_URL,
        {
            "project": str(project.id),
            "file": str(fobj.id),
            "kind": "master_plan",
            "title": "Master plan",
        },
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    body = resp.json()
    assert body["url"]  # presigned download url present
    assert body["original_filename"] == "photo.png"
    assert body["kind"] == "master_plan"
    assert str(body["project"]) == str(project.id)


def test_building_media_upload_returns_url(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    fobj = _file(company)
    client = auth_client(owner, company)
    resp = client.post(
        BUILDING_MEDIA_URL,
        {"building": str(building.id), "file": str(fobj.id), "kind": "construction_photo"},
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    assert resp.json()["url"]
    assert resp.json()["kind"] == "construction_photo"


def test_project_document_upload_returns_url(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    fobj = _file(company, ct="application/pdf")
    client = auth_client(owner, company)
    resp = client.post(
        PROJECT_DOC_URL,
        {"project": str(project.id), "file": str(fobj.id), "doc_type": "building_permit"},
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    assert resp.json()["url"]
    assert resp.json()["doc_type"] == "building_permit"


# --- cover promotion --------------------------------------------------------
def test_project_media_cover_promotes_and_demotes(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    f1, f2 = _file(company), _file(company)
    client = auth_client(owner, company)
    m1 = client.post(
        PROJECT_MEDIA_URL,
        {"project": str(project.id), "file": str(f1.id), "is_cover": True},
        format="json",
    ).json()
    project.refresh_from_db()
    assert str(project.cover_image_id) == str(f1.id)

    client.post(
        PROJECT_MEDIA_URL,
        {"project": str(project.id), "file": str(f2.id), "is_cover": True},
        format="json",
    )
    project.refresh_from_db()
    assert str(project.cover_image_id) == str(f2.id)
    # The first media row was demoted.
    assert client.get(f"{PROJECT_MEDIA_URL}{m1['id']}/").json()["is_cover"] is False


def test_building_media_cover_promotes_and_demotes(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    f1, f2 = _file(company), _file(company)
    client = auth_client(owner, company)
    m1 = client.post(
        BUILDING_MEDIA_URL,
        {"building": str(building.id), "file": str(f1.id), "is_cover": True},
        format="json",
    ).json()
    client.post(
        BUILDING_MEDIA_URL,
        {"building": str(building.id), "file": str(f2.id), "is_cover": True},
        format="json",
    )
    building.refresh_from_db()
    assert str(building.cover_image_id) == str(f2.id)
    assert client.get(f"{BUILDING_MEDIA_URL}{m1['id']}/").json()["is_cover"] is False


def test_cover_does_not_touch_sibling_parent(make_company, auth_client):
    """Promoting a cover must only demote siblings of the SAME parent."""
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    other = _project(company, code="P2")
    f1, f2 = _file(company), _file(company)
    client = auth_client(owner, company)
    other_media = client.post(
        PROJECT_MEDIA_URL,
        {"project": str(other.id), "file": str(f1.id), "is_cover": True},
        format="json",
    ).json()
    client.post(
        PROJECT_MEDIA_URL,
        {"project": str(project.id), "file": str(f2.id), "is_cover": True},
        format="json",
    )
    assert client.get(f"{PROJECT_MEDIA_URL}{other_media['id']}/").json()["is_cover"] is True
    other.refresh_from_db()
    assert str(other.cover_image_id) == str(f1.id)


# --- file readiness ---------------------------------------------------------
@pytest.mark.parametrize(
    ("url", "parent_key"),
    [
        (PROJECT_MEDIA_URL, "project"),
        (PROJECT_DOC_URL, "project"),
        (BUILDING_MEDIA_URL, "building"),
        (BUILDING_DOC_URL, "building"),
    ],
)
def test_rejects_not_ready_file(make_company, auth_client, url, parent_key):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    parent = building if parent_key == "building" else building.project
    pending = _file(company, status=FileObject.Status.PENDING)
    client = auth_client(owner, company)
    resp = client.post(url, {parent_key: str(parent.id), "file": str(pending.id)}, format="json")
    assert resp.status_code == 400, resp.json()


# --- permission gating ------------------------------------------------------
@pytest.mark.parametrize(
    ("url", "parent_key"),
    [
        (PROJECT_MEDIA_URL, "project"),
        (PROJECT_DOC_URL, "project"),
        (BUILDING_MEDIA_URL, "building"),
        (BUILDING_DOC_URL, "building"),
    ],
)
def test_upload_requires_permission(make_company, make_user, auth_client, url, parent_key):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    parent = building if parent_key == "building" else building.project
    fobj = _file(company)
    emp = make_user("emp@example.com")
    _member(company, emp, "employee")  # project_media.view, not .upload
    client = auth_client(emp, company)
    resp = client.post(url, {parent_key: str(parent.id), "file": str(fobj.id)}, format="json")
    assert resp.status_code == 403
    # ...but reading is allowed for the same role.
    assert client.get(url).status_code == 200


def test_delete_requires_permission_and_is_soft(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    fobj = _file(company)
    owner_client = auth_client(owner, company)
    media_id = owner_client.post(
        PROJECT_MEDIA_URL, {"project": str(project.id), "file": str(fobj.id)}, format="json"
    ).json()["id"]

    emp = make_user("emp@example.com")
    _member(company, emp, "employee")  # no project_media.delete
    assert auth_client(emp, company).delete(f"{PROJECT_MEDIA_URL}{media_id}/").status_code == 403

    assert owner_client.delete(f"{PROJECT_MEDIA_URL}{media_id}/").status_code == 204
    assert owner_client.get(f"{PROJECT_MEDIA_URL}{media_id}/").status_code == 404
    # Soft delete: the row survives, only hidden from the default manager.
    assert not ProjectMedia.objects.filter(pk=media_id).exists()
    assert ProjectMedia.all_objects.filter(pk=media_id).exists()
    assert ProjectMedia.all_objects.get(pk=media_id).deleted_by_id == owner.id


# --- download action --------------------------------------------------------
def test_download_action_returns_signed_url(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    fobj = _file(company)
    client = auth_client(owner, company)
    mid = client.post(
        BUILDING_MEDIA_URL, {"building": str(building.id), "file": str(fobj.id)}, format="json"
    ).json()["id"]
    resp = client.get(f"{BUILDING_MEDIA_URL}{mid}/download/")
    assert resp.status_code == 200
    assert resp.json()["url"]
    assert "expires_in" in resp.json()


# --- tenant isolation -------------------------------------------------------
def test_project_media_cross_tenant_404(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, owner_b, _ = make_company("Beta", slug="beta")
    project_b = _project(company_b)
    file_b = _file(company_b)
    client_b = auth_client(owner_b, company_b)
    mid = client_b.post(
        PROJECT_MEDIA_URL, {"project": str(project_b.id), "file": str(file_b.id)}, format="json"
    ).json()["id"]

    client_a = auth_client(owner_a, company_a)
    assert client_a.get(f"{PROJECT_MEDIA_URL}{mid}/").status_code == 404
    assert client_a.get(f"{PROJECT_MEDIA_URL}{mid}/download/").status_code == 404
    assert client_a.delete(f"{PROJECT_MEDIA_URL}{mid}/").status_code == 404
    assert mid not in {row["id"] for row in client_a.get(PROJECT_MEDIA_URL).json()["results"]}


def test_building_document_cross_tenant_404(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, owner_b, _ = make_company("Beta", slug="beta")
    building_b = _building(company_b)
    file_b = _file(company_b, ct="application/pdf")
    client_b = auth_client(owner_b, company_b)
    doc_id = client_b.post(
        BUILDING_DOC_URL,
        {"building": str(building_b.id), "file": str(file_b.id)},
        format="json",
    ).json()["id"]
    client_a = auth_client(owner_a, company_a)
    assert client_a.get(f"{BUILDING_DOC_URL}{doc_id}/").status_code == 404


def test_cannot_attach_foreign_parent_or_file(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, owner_b, _ = make_company("Beta", slug="beta")
    project_a = _project(company_a)
    project_b = _project(company_b)
    file_a = _file(company_a)
    file_b = _file(company_b)
    client_a = auth_client(owner_a, company_a)
    # Foreign parent -> 400 (not in the tenant-scoped queryset).
    assert (
        client_a.post(
            PROJECT_MEDIA_URL,
            {"project": str(project_b.id), "file": str(file_a.id)},
            format="json",
        ).status_code
        == 400
    )
    # Foreign file -> 400.
    assert (
        client_a.post(
            PROJECT_MEDIA_URL,
            {"project": str(project_a.id), "file": str(file_b.id)},
            format="json",
        ).status_code
        == 400
    )
    assert ProjectMedia.all_objects.count() == 0


# --- confidentiality --------------------------------------------------------
def test_confidential_project_document_hidden_without_permission(
    make_company, make_user, auth_client
):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    fobj = _file(company, ct="application/pdf")
    owner_client = auth_client(owner, company)
    created = owner_client.post(
        PROJECT_DOC_URL,
        {
            "project": str(project.id),
            "file": str(fobj.id),
            "doc_type": "legal",
            "is_confidential": True,
        },
        format="json",
    )
    assert created.status_code == 201, created.json()
    doc_id = created.json()["id"]
    # Owner holds project_document.view_confidential.
    assert doc_id in {d["id"] for d in owner_client.get(PROJECT_DOC_URL).json()["results"]}

    emp = make_user("emp@example.com")
    _member(company, emp, "employee")  # project_document.view only
    emp_client = auth_client(emp, company)
    assert doc_id not in {d["id"] for d in emp_client.get(PROJECT_DOC_URL).json()["results"]}
    assert emp_client.get(f"{PROJECT_DOC_URL}{doc_id}/").status_code == 404
    assert emp_client.get(f"{PROJECT_DOC_URL}{doc_id}/download/").status_code == 404
    # The row itself was never hidden from the DB — only from this member.
    assert ProjectDocument.objects.filter(pk=doc_id).exists()


def test_confidential_building_document_hidden_without_permission(
    make_company, make_user, auth_client
):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    public_file = _file(company, ct="application/pdf")
    secret_file = _file(company, ct="application/pdf")
    owner_client = auth_client(owner, company)
    public_id = owner_client.post(
        BUILDING_DOC_URL,
        {"building": str(building.id), "file": str(public_file.id), "doc_type": "cadastral"},
        format="json",
    ).json()["id"]
    secret = owner_client.post(
        BUILDING_DOC_URL,
        {
            "building": str(building.id),
            "file": str(secret_file.id),
            "doc_type": "technical_passport",
            "is_confidential": True,
        },
        format="json",
    )
    assert secret.status_code == 201, secret.json()
    secret_id = secret.json()["id"]

    emp = make_user("emp@example.com")
    _member(company, emp, "employee")
    _assign_to_project(company, emp, building.project)
    emp_client = auth_client(emp, company)
    visible = {d["id"] for d in emp_client.get(BUILDING_DOC_URL).json()["results"]}
    assert public_id in visible
    assert secret_id not in visible
    assert emp_client.get(f"{BUILDING_DOC_URL}{secret_id}/").status_code == 404
    assert BuildingDocument.objects.filter(pk=secret_id).exists()


# --- model plumbing ---------------------------------------------------------
def test_models_are_tenant_owned_and_soft_deletable(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    fobj = _file(company)
    row = BuildingMedia.objects.create(company=company, building=building, file=fobj)
    assert BuildingMedia.objects.for_company(company).count() == 1
    row.soft_delete(by=owner)
    assert BuildingMedia.objects.for_company(company).count() == 0
    assert BuildingMedia.all_objects.for_company(company).count() == 1
