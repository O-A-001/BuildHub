"""Муҳофиз аз регрессия: қулфи сатр бе transaction кор намекунад.

``select_for_update`` берун аз ``transaction.atomic()`` дар PostgreSQL хатои
``TransactionManagementError`` ва барои корбар 500 медиҳад. Тестҳои муқаррарӣ
инро ҲЕҶ ГОҲ намегиранд: pytest ҳар тестро худаш дар transaction мепечонад,
бинобар ин қулф «тасодуфан» ҳамеша дар дохили transaction аст.

Маҳз ҳамин синфи камбудӣ archive/restore-и Project ва Building-ро дар stack-и
зинда мешикаст (E2E онро тавассути 500 ошкор кард), дар ҳоле ки тамоми suite
сабз буд. Ин ҷо ``transactional_db`` истифода мешавад — он рафтори autocommit-и
runtime-и воқеиро тақлид мекунад, бинобар ин action-и бе transaction ин ҷо
меафтад.
"""

from __future__ import annotations

import pytest

from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.properties.models import Building

pytestmark = pytest.mark.django_db(transaction=True)


@pytest.fixture
def env(make_company):
    company, owner, membership = make_company()
    assign_role(membership, "owner")
    create_default_scope(membership, "company")
    return {"company": company, "owner": owner}


def test_project_archive_works_outside_a_wrapping_transaction(env, auth_client):
    """Archive-и лоиҳа дар autocommit (runtime-и воқеӣ) набояд 500 диҳад."""
    company, owner = env["company"], env["owner"]
    client = auth_client(owner, company)
    project = Project.objects.create(company=company, name="P-auto", code="PA1")

    resp = client.post(
        f"/api/v1/projects/{project.id}/archive/",
        {"expected_version": project.row_version},
        format="json",
    )
    assert resp.status_code == 200, resp.content
    project.refresh_from_db()
    assert project.status == Project.Status.ARCHIVED

    resp = client.post(
        f"/api/v1/projects/{project.id}/restore/",
        {"expected_version": project.row_version},
        format="json",
    )
    assert resp.status_code == 200, resp.content
    project.refresh_from_db()
    assert project.status == Project.Status.DRAFT


def test_building_archive_works_outside_a_wrapping_transaction(env, auth_client):
    """Archive/restore-и бино дар autocommit набояд 500 диҳад."""
    company, owner = env["company"], env["owner"]
    client = auth_client(owner, company)
    project = Project.objects.create(company=company, name="P-auto2", code="PA2")
    building = Building.objects.create(company=company, project=project, name="B", code="BA1")

    resp = client.post(
        f"/api/v1/buildings/{building.id}/archive/",
        {"expected_version": building.row_version},
        format="json",
    )
    assert resp.status_code == 200, resp.content
    building.refresh_from_db()
    assert building.status == Building.Status.ARCHIVED

    resp = client.post(
        f"/api/v1/buildings/{building.id}/restore/",
        {"expected_version": building.row_version},
        format="json",
    )
    assert resp.status_code == 200, resp.content
    building.refresh_from_db()
    assert building.status == Building.Status.DRAFT
