"""Phase 4.3 public projects: publication, API safety and tenant isolation."""

from __future__ import annotations

from decimal import Decimal

import pytest
from django.core.cache import cache
from django.db import connection
from django.test.utils import CaptureQueriesContext

from apps.files.models import FileObject
from apps.projects import public_services
from apps.projects.models import (
    Project,
    ProjectAmenity,
    ProjectPublicProfile,
    ProjectPublicTranslation,
)
from apps.properties import public_services as building_public_services
from apps.properties.models import (
    Building,
    BuildingPublicTranslation,
    Unit,
)
from apps.public_site import services as site_services

pytestmark = [pytest.mark.django_db, pytest.mark.api]

CATALOG = "/api/public/v1/projects/"


@pytest.fixture(autouse=True)
def _public_hosts(settings):
    settings.ALLOWED_HOSTS = ["testserver", "localhost", ".localhost"]
    cache.clear()
    yield
    cache.clear()


def make_site(company):
    site = site_services.ensure_site_settings(company)
    site.subdomain = company.slug
    site.path_slug = company.slug
    site.status = site.Status.PUBLISHED
    site.feature_projects = True
    site.site_name = company.name
    site.seo_description = "Safe public projects"
    site.save()
    return site


def make_public_file(company, owner, *, name: str, content_type: str):
    return FileObject.objects.create(
        company=company,
        uploaded_by=owner,
        category="public-projects",
        original_filename=name,
        object_key=f"companies/{company.pk}/public-projects/{name}",
        bucket="test",
        content_type=content_type,
        size=128,
        status=FileObject.Status.READY,
        is_private=False,
    )


def make_project(company, owner, *, code="P1", title="Наврӯз"):
    project = Project.objects.create(
        company=company,
        name=f"Internal {code}",
        code=code,
        slug=f"internal-{code.lower()}",
        status=Project.Status.ACTIVE,
        is_active=True,
        city="Dushanbe",
        currency="TJS",
    )
    profile = public_services.ensure_profile(project)
    profile.public_slug = f"public-{code.lower()}"
    profile.public_progress = 42
    profile.public_stage = "Structure"
    profile.show_progress = True
    profile.save()
    for locale, localized in (("tg", title), ("ru", f"{title} RU"), ("en", f"{title} EN")):
        ProjectPublicTranslation.objects.create(
            profile=profile,
            locale=locale,
            title=localized,
            short_description=f"Public description {locale}",
            full_description=f"Full public content {locale}",
            location_label=f"Center {locale}",
            seo_title=localized,
            seo_description=f"SEO {locale}",
        )
    ProjectAmenity.objects.create(
        company=company,
        profile=profile,
        key="parking",
        icon="parking",
        title_tg="Таваққуфгоҳ",
        title_ru="Парковка",
        title_en="Parking",
    )
    building = Building.objects.create(
        company=company,
        project=project,
        name="Building A",
        code=f"B-{code}",
        status=Building.Status.UNDER_CONSTRUCTION,
        floors_above_ground=12,
        is_active=True,
    )
    Unit.objects.create(
        company=company,
        project=project,
        building=building,
        number="101",
        status=Unit.Status.AVAILABLE,
        is_active=True,
        is_public=True,
        rooms=2,
        total_area=Decimal("64.00"),
        base_price=Decimal("640000.00"),
        final_price=Decimal("620000.00"),
        current_price=Decimal("620000.00"),
    )
    Unit.objects.create(
        company=company,
        project=project,
        building=building,
        number="SECRET",
        status=Unit.Status.AVAILABLE,
        is_active=True,
        is_public=False,
        final_price=Decimal("1.00"),
        current_price=Decimal("1.00"),
    )
    profile = public_services.publish_profile(
        profile,
        expected_version=profile.row_version,
        actor=owner,
    )
    building_profile = building_public_services.ensure_profile(building)
    building_profile.cover_image = make_public_file(
        company,
        owner,
        name=f"{code.lower()}-building.png",
        content_type="image/png",
    )
    building_profile.save()
    BuildingPublicTranslation.objects.create(
        profile=building_profile,
        locale="tg",
        title=building.name,
        short_description="Public building",
    )
    building_public_services.publish_profile(
        building_profile,
        expected_version=building_profile.row_version,
        actor=owner,
    )
    return project, profile


class TestPublicProjectModelsAndServices:
    def test_publish_snapshot_and_slug_immutability(self, make_company):
        company, owner, _membership = make_company(name="Alpha", slug="alpha")
        make_site(company)
        _project, profile = make_project(company, owner)
        assert profile.is_public is True
        assert profile.publication_status == ProjectPublicProfile.Status.PUBLISHED
        assert profile.published_snapshot["translations"]["tg"]["title"] == "Наврӯз"

        with pytest.raises(Exception) as caught:
            public_services.update_profile(
                profile,
                {
                    "expected_version": profile.row_version,
                    "public_slug": "changed-link",
                },
                actor=owner,
            )
        assert "immutable" in str(caught.value).lower()

    def test_available_count_and_price_only_use_public_units(self, make_company):
        company, owner, _membership = make_company(name="Alpha", slug="alpha")
        make_site(company)
        _project, profile = make_project(company, owner)
        payload = public_services.detail_payload(company, "tg", slug=profile.public_slug)
        assert payload["available_units"] == 1
        assert payload["starting_price"] == Decimal("620000.00")
        assert payload["buildings"][0]["available_units"] == 1
        assert payload["apartment_summary"]["by_rooms"] == [{"rooms": 2, "count": 1}]

    def test_published_snapshot_hides_later_draft_text(self, make_company):
        company, owner, _membership = make_company(name="Alpha", slug="alpha")
        make_site(company)
        _project, profile = make_project(company, owner)
        translation = profile.translations.get(locale="tg")
        translation.title = "DRAFT SECRET"
        translation.save()
        assert (
            public_services.detail_payload(company, "tg", slug=profile.public_slug)["title"]
            == "Наврӯз"
        )
        token, _ = public_services.issue_preview_token(profile, actor=owner)
        assert (
            public_services.detail_payload(
                company,
                "tg",
                slug=profile.public_slug,
                preview_token=token,
            )["title"]
            == "DRAFT SECRET"
        )


class TestPublicProjectApiIsolation:
    def test_internal_profile_api_is_permission_and_tenant_scoped(self, make_company, auth_client):
        company_a, owner_a, _ = make_company(name="Alpha", slug="alpha")
        company_b, owner_b, _ = make_company(name="Beta", slug="beta")
        project_a = Project.objects.create(
            company=company_a,
            name="A",
            code="A",
            status=Project.Status.ACTIVE,
            is_active=True,
        )
        project_b = Project.objects.create(
            company=company_b,
            name="B",
            code="B",
            status=Project.Status.ACTIVE,
            is_active=True,
        )
        client_a = auth_client(owner_a, company_a)
        client_b = auth_client(owner_b, company_b)
        endpoint_a = f"/api/v1/projects/{project_a.pk}/public-profile/"
        response = client_a.get(endpoint_a)
        assert response.status_code == 200
        version = response.json()["row_version"]
        updated = client_a.patch(
            endpoint_a,
            {
                "expected_version": version,
                "public_slug": "alpha-public",
                "translations": [
                    {
                        "locale": "tg",
                        "title": "Alpha",
                        "short_description": "Safe",
                    }
                ],
            },
            format="json",
        )
        assert updated.status_code == 200
        assert updated.json()["public_slug"] == "alpha-public"
        preview = client_a.post(f"{endpoint_a}preview/", {}, format="json")
        assert preview.status_code == 200
        assert preview.json()["url"].startswith("/c/alpha/tg/projects/alpha-public?preview_token=")
        assert client_a.get(f"/api/v1/projects/{project_b.pk}/public-profile/").status_code == 404
        assert client_b.get(endpoint_a).status_code == 404

    def test_catalog_detail_filters_and_allowlist(self, api, make_company):
        company, owner, _membership = make_company(name="Alpha", slug="alpha")
        make_site(company)
        _project, profile = make_project(company, owner)
        response = api.get(
            f"{CATALOG}?locale=tg&search=Наврӯз&city=Dushanbe&sort=price_asc",
            HTTP_HOST="alpha.localhost",
        )
        assert response.status_code == 200
        body = response.json()
        assert body["count"] == 1
        assert body["results"][0]["slug"] == profile.public_slug
        assert "project" not in body["results"][0]
        assert "internal" not in str(body).lower()
        assert response["Cache-Control"].startswith("public")

        detail = api.get(
            f"{CATALOG}{profile.public_slug}/?locale=en",
            HTTP_HOST="alpha.localhost",
        )
        assert detail.status_code == 200
        payload = detail.json()
        assert payload["title"].endswith(" EN")
        assert payload["available_units"] == 1
        assert payload["apartment_summary"]["total"] == 1
        assert payload["apartment_summary"]["available"] == 1
        assert payload["apartment_summary"]["reserved"] == 0
        assert payload["apartment_summary"]["sold"] == 0
        assert "contracts" not in payload
        assert "reservations" not in payload
        assert "audit" not in payload

    def test_two_tenant_detail_related_cache_and_options_are_isolated(self, api, make_company):
        company_a, owner_a, _ = make_company(name="Alpha", slug="alpha")
        company_b, owner_b, _ = make_company(name="Beta", slug="beta")
        make_site(company_a)
        make_site(company_b)
        _project_a, profile_a = make_project(company_a, owner_a, code="A1", title="Alpha public")
        project_b, profile_b = make_project(company_b, owner_b, code="B1", title="Beta public")
        building_b = project_b.buildings.first()
        assert building_b is not None
        Unit.objects.create(
            company=company_b,
            project=project_b,
            building=building_b,
            number="B-EXTRA",
            code="B-EXTRA",
            rooms=3,
            total_area=Decimal("88.00"),
            final_price=Decimal("880000.00"),
            current_price=Decimal("880000.00"),
            status=Unit.Status.AVAILABLE,
            is_public=True,
            is_active=True,
        )
        Building.objects.create(
            company=company_b,
            project=project_b,
            name="Beta second building",
            code="B2",
            status=Building.Status.PLANNED,
            is_active=True,
        )

        wrong = api.get(
            f"{CATALOG}{profile_b.public_slug}/?locale=tg",
            HTTP_HOST="alpha.localhost",
        )
        assert wrong.status_code == 404
        catalog_a = api.get(f"{CATALOG}?locale=tg", HTTP_HOST="alpha.localhost").json()
        catalog_b = api.get(f"{CATALOG}?locale=tg", HTTP_HOST="beta.localhost").json()
        assert [row["title"] for row in catalog_a["results"]] == ["Alpha public"]
        assert [row["title"] for row in catalog_b["results"]] == ["Beta public"]
        assert catalog_a["filter_options"]["cities"] == ["Dushanbe"]

        detail_a = api.get(
            f"{CATALOG}{profile_a.public_slug}/?locale=tg",
            HTTP_HOST="alpha.localhost",
        ).json()
        detail_b = api.get(
            f"{CATALOG}{profile_b.public_slug}/?locale=tg",
            HTTP_HOST="beta.localhost",
        ).json()
        assert detail_a["available_units"] == 1
        assert detail_b["available_units"] == 2
        assert detail_a["statistics"]["buildings"] == 1
        assert detail_b["statistics"]["buildings"] == 1
        assert "Beta public" not in str(detail_a)
        sitemap_a = api.get("/api/public/v1/site/sitemap/", HTTP_HOST="alpha.localhost").json()
        sitemap_b = api.get("/api/public/v1/site/sitemap/", HTTP_HOST="beta.localhost").json()
        assert profile_b.public_slug not in str(sitemap_a)
        assert profile_a.public_slug not in str(sitemap_b)

    def test_cross_tenant_public_media_and_documents_are_rejected(self, make_company, auth_client):
        company_a, owner_a, _ = make_company(name="Alpha", slug="alpha")
        company_b, owner_b, _ = make_company(name="Beta", slug="beta")
        project_a = Project.objects.create(
            company=company_a,
            name="Alpha",
            code="A",
            status=Project.Status.ACTIVE,
            is_active=True,
        )
        image_b = make_public_file(
            company_b,
            owner_b,
            name="beta.png",
            content_type="image/png",
        )
        document_b = make_public_file(
            company_b,
            owner_b,
            name="beta.pdf",
            content_type="application/pdf",
        )
        client_a = auth_client(owner_a, company_a)
        endpoint = f"/api/v1/projects/{project_a.pk}/public-profile/"
        profile = client_a.get(endpoint).json()

        media = client_a.patch(
            endpoint,
            {
                "expected_version": profile["row_version"],
                "gallery": [{"file": str(image_b.pk), "sort_order": 0}],
            },
            format="json",
        )
        assert media.status_code == 400
        assert media.json()["error"]["details"]["reason"] == "PROJECT_MEDIA_NOT_PUBLIC"

        document = client_a.patch(
            endpoint,
            {
                "expected_version": profile["row_version"],
                "documents": [
                    {
                        "file": str(document_b.pk),
                        "document_type": "brochure",
                        "locale": "",
                        "title_tg": "Beta private boundary",
                        "is_public": True,
                    }
                ],
            },
            format="json",
        )
        assert document.status_code == 400
        assert document.json()["error"]["details"]["reason"] == "PROJECT_DOCUMENT_NOT_PUBLIC"

    def test_unpublish_removes_catalog_detail_and_sitemap(self, api, make_company):
        company, owner, _membership = make_company(name="Alpha", slug="alpha")
        make_site(company)
        _project, profile = make_project(company, owner)
        sitemap = api.get("/api/public/v1/site/sitemap/", HTTP_HOST="alpha.localhost").json()
        assert any(profile.public_slug in row["path"] for row in sitemap["entries"])
        public_services.unpublish_profile(
            profile,
            expected_version=profile.row_version,
            actor=owner,
        )
        assert (
            api.get(
                f"{CATALOG}{profile.public_slug}/?locale=tg",
                HTTP_HOST="alpha.localhost",
            ).status_code
            == 404
        )
        assert api.get(f"{CATALOG}?locale=tg", HTTP_HOST="alpha.localhost").json()["count"] == 0
        sitemap = api.get("/api/public/v1/site/sitemap/", HTTP_HOST="alpha.localhost").json()
        assert not any(profile.public_slug in row["path"] for row in sitemap["entries"])

    def test_preview_is_tenant_and_version_bound(self, api, make_company):
        company_a, owner_a, _ = make_company(name="Alpha", slug="alpha")
        company_b, _owner_b, _ = make_company(name="Beta", slug="beta")
        make_site(company_a)
        make_site(company_b)
        _project, profile = make_project(company_a, owner_a)
        token, _ = public_services.issue_preview_token(profile, actor=owner_a)
        assert (
            api.get(
                f"{CATALOG}{profile.public_slug}/?locale=tg&preview_token={token}",
                HTTP_HOST="beta.localhost",
            ).status_code
            == 401
        )
        profile.public_progress = 43
        profile.bump_version()
        profile.save()
        assert (
            api.get(
                f"{CATALOG}{profile.public_slug}/?locale=tg&preview_token={token}",
                HTTP_HOST="alpha.localhost",
            ).status_code
            == 401
        )

    def test_catalog_and_detail_query_budgets_and_cache(self, api, make_company):
        company, owner, _membership = make_company(name="Alpha", slug="alpha")
        make_site(company)
        _project, profile = make_project(company, owner)

        cache.clear()
        with CaptureQueriesContext(connection) as catalog_uncached:
            first_catalog = api.get(f"{CATALOG}?locale=tg", HTTP_HOST="alpha.localhost")
        with CaptureQueriesContext(connection) as catalog_cached:
            second_catalog = api.get(f"{CATALOG}?locale=tg", HTTP_HOST="alpha.localhost")

        cache.clear()
        detail_url = f"{CATALOG}{profile.public_slug}/?locale=tg"
        with CaptureQueriesContext(connection) as detail_uncached:
            first_detail = api.get(detail_url, HTTP_HOST="alpha.localhost")
        with CaptureQueriesContext(connection) as detail_cached:
            second_detail = api.get(detail_url, HTTP_HOST="alpha.localhost")

        metrics = {
            "catalog_uncached": len(catalog_uncached),
            "catalog_cached": len(catalog_cached),
            "detail_uncached": len(detail_uncached),
            "detail_cached": len(detail_cached),
            "catalog_bytes": len(first_catalog.content),
            "detail_bytes": len(first_detail.content),
        }
        print("PHASE43_PERF", metrics)

        assert first_catalog.status_code == second_catalog.status_code == 200
        assert first_detail.status_code == second_detail.status_code == 200
        assert metrics["catalog_uncached"] <= 35
        assert metrics["detail_uncached"] <= 40
        assert metrics["catalog_cached"] < metrics["catalog_uncached"]
        assert metrics["detail_cached"] < metrics["detail_uncached"]
        assert metrics["catalog_bytes"] < 150_000
        assert metrics["detail_bytes"] < 250_000
