"""Phase 18.7 — қуфли изолятсияи tenant дар сарҳадҳои НАВ (Phase 15–18).

Ин тестҳо рафтори ДУРУСТИ ТАСДИҚШУДАРО (probe-и зинда) мустаҳкам мекунанд, то
он бе огоҳӣ регресс нашавад. Ҳар як бо `owner`-и ду ширкати ҷудо кор мекунад ва
талаб мекунад, ки ширкати B ба объекти ширкати A **404** (на 200/403) гирад —
яъне ҳатто мавҷудияти объект ошкор намешавад.

Санҷидашуда бо probe:
  * compliance exports (`/api/v1/compliance/exports/{id}/`, `.../download-url/`)
  * доменҳо (`/api/v1/public-site/domains/{id}/` GET/PATCH/DELETE/verify)

Изолятсия дар ин ду сарҳад ҲОЗИР дуруст аст; тест онро қулф мекунад.
"""

from __future__ import annotations

import uuid

import pytest

from apps.compliance.models import DataExportJob, ExportScope
from apps.public_site.models import CompanyDomain

pytestmark = [pytest.mark.django_db, pytest.mark.security]


# =============================================================================
# Compliance exports — IDOR байни tenant-ҳо
# =============================================================================
def _export(company, created_by) -> DataExportJob:
    return DataExportJob.objects.create(
        company=company,
        scope=ExportScope.COMPANY,
        created_by=created_by,
        status="completed",
    )


def test_export_detail_is_tenant_scoped(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, owner_b, _ = make_company("Beta", slug="beta")
    job = _export(company_a, owner_a)

    client_b = auth_client(owner_b, company_b)
    assert client_b.get(f"/api/v1/compliance/exports/{job.id}/").status_code == 404


def test_export_download_url_is_tenant_scoped(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, owner_b, _ = make_company("Beta", slug="beta")
    job = _export(company_a, owner_a)

    client_b = auth_client(owner_b, company_b)
    resp = client_b.post(f"/api/v1/compliance/exports/{job.id}/download-url/", {}, format="json")
    assert resp.status_code == 404, "download-url калиди S3-и tenant-и бегонаро дод!"


# =============================================================================
# Доменҳо — IDOR байни tenant-ҳо дар ҳамаи феълҳо
# =============================================================================
def _domain(company, host: str) -> CompanyDomain:
    return CompanyDomain.objects.create(
        company=company,
        domain=host,
        domain_type="custom",
        status="pending",
        verification_token=uuid.uuid4().hex,
    )


def test_domain_read_is_tenant_scoped(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, owner_b, _ = make_company("Beta", slug="beta")
    dom = _domain(company_a, "alpha-owned.example.com")

    client_b = auth_client(owner_b, company_b)
    assert client_b.get(f"/api/v1/public-site/domains/{dom.id}/").status_code == 404


def test_domain_mutations_are_tenant_scoped(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, owner_b, _ = make_company("Beta", slug="beta")
    dom = _domain(company_a, "alpha-owned2.example.com")
    client_b = auth_client(owner_b, company_b)
    base = f"/api/v1/public-site/domains/{dom.id}/"

    assert client_b.patch(base, {"is_primary": True}, format="json").status_code == 404
    assert client_b.post(f"{base}verify/", {}, format="json").status_code == 404
    assert client_b.delete(base).status_code == 404

    dom.refresh_from_db()
    assert dom.is_primary is False  # ширкати B чизе тағйир надод
