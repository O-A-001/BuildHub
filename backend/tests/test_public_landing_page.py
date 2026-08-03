"""Phase 4.2 landing-page CMS, publication, preview, and isolation."""

from __future__ import annotations

import pytest
from django.core.cache import cache as django_cache

from apps.public_site import landing_services, services
from apps.public_site.models import LandingPage, LandingPageSection

pytestmark = [pytest.mark.django_db, pytest.mark.api]

PAGE = "/api/v1/public-site/homepage/"
SECTIONS = "/api/v1/public-site/homepage/sections/"
REORDER = "/api/v1/public-site/homepage/reorder/"
PREVIEW = "/api/v1/public-site/homepage/preview/"
PUBLISH = "/api/v1/public-site/homepage/publish/"
PUBLIC = "/api/public/v1/homepage/"


@pytest.fixture(autouse=True)
def _cache_and_hosts(settings):
    django_cache.clear()
    settings.ALLOWED_HOSTS = ["testserver", "localhost", ".localhost"]
    yield
    django_cache.clear()


@pytest.fixture
def tenant(make_company, auth_client):
    company, owner, _membership = make_company(name="Landing Co", slug="landing-co")
    site = services.ensure_site_settings(company)
    site.subdomain = "landing-co"
    site.path_slug = "landing-co"
    site.status = site.Status.PUBLISHED
    site.published_at = None
    site.save()
    return company, site, owner, auth_client(owner, company)


def hero_payload(title: str = "Homes with confidence"):
    return {
        "section_type": "hero",
        "layout_variant": "text-left-image-right",
        "anchor_id": "hero",
        "settings": {
            "schema_version": 1,
            "primary_action": {"type": "route", "value": "contact"},
        },
        "translations": [
            {
                "locale": locale,
                "title": title if locale == "en" else f"{title} {locale}",
                "subtitle": "Safe structured content",
                "primary_cta_label": "Contact",
                "items": [],
            }
            for locale in ("tg", "ru", "en")
        ],
    }


def create_hero(client, title: str = "Homes with confidence"):
    response = client.post(SECTIONS, hero_payload(title), format="json")
    assert response.status_code == 201, response.content
    return response.json()


class TestLandingModelsAndCrud:
    def test_get_lazily_creates_one_homepage(self, tenant):
        company, _site, _owner, client = tenant
        first = client.get(PAGE)
        second = client.get(PAGE)
        assert first.status_code == second.status_code == 200
        assert first.json()["id"] == second.json()["id"]
        assert LandingPage.objects.for_company(company).count() == 1
        assert first.json()["status"] == "draft"

    def test_create_validates_schema_and_plain_text(self, tenant):
        _company, _site, _owner, client = tenant
        bad_key = hero_payload()
        bad_key["settings"]["javascript"] = "alert(1)"
        response = client.post(SECTIONS, bad_key, format="json")
        assert response.status_code == 400
        assert LandingPageSection.objects.count() == 0

        xss = hero_payload()
        xss["translations"][0]["body"] = "<script>alert(1)</script>"
        response = client.post(SECTIONS, xss, format="json")
        assert response.status_code == 400
        assert "script" not in str(LandingPageSection.objects.values())

    def test_section_update_uses_optimistic_version(self, tenant):
        _company, _site, _owner, client = tenant
        initial_page_version = client.get(PAGE).json()["row_version"]
        section = create_hero(client)
        assert client.get(PAGE).json()["row_version"] == initial_page_version + 1
        stale = client.patch(
            f"{SECTIONS}{section['id']}/",
            {"expected_version": 99, "is_enabled": False},
            format="json",
        )
        assert stale.status_code == 409
        fresh = client.patch(
            f"{SECTIONS}{section['id']}/",
            {"expected_version": section["row_version"], "is_enabled": False},
            format="json",
        )
        assert fresh.status_code == 200
        assert fresh.json()["is_enabled"] is False
        assert fresh.json()["row_version"] == section["row_version"] + 1
        assert client.get(PAGE).json()["row_version"] == initial_page_version + 2

    def test_duplicate_is_draft_disabled_and_archive_reorders(self, tenant):
        _company, _site, _owner, client = tenant
        first = create_hero(client)
        duplicate = client.post(f"{SECTIONS}{first['id']}/duplicate/", {}, format="json")
        assert duplicate.status_code == 201
        assert duplicate.json()["is_enabled"] is False
        assert duplicate.json()["status"] == "draft"
        assert [row["position"] for row in client.get(SECTIONS).json()] == [0, 1]
        assert client.delete(f"{SECTIONS}{first['id']}/").status_code == 204
        remaining = client.get(SECTIONS).json()
        assert len(remaining) == 1
        assert remaining[0]["position"] == 0

    def test_reorder_requires_exact_same_page_ids(self, tenant, make_company, auth_client):
        company_a, _site, _owner, client_a = tenant
        a1 = create_hero(client_a)
        a2 = client_a.post(
            SECTIONS,
            {
                **hero_payload("Second"),
                "section_type": "cta",
                "anchor_id": "cta",
                "layout_variant": "band",
            },
            format="json",
        ).json()
        page_a = client_a.get(PAGE).json()
        company_b, owner_b, _ = make_company(name="Other Co", slug="other-co")
        client_b = auth_client(owner_b, company_b)
        b = create_hero(client_b)

        denied = client_a.post(
            REORDER,
            {
                "expected_version": page_a["row_version"],
                "section_ids": [a1["id"], b["id"]],
            },
            format="json",
        )
        assert denied.status_code == 400
        good = client_a.post(
            REORDER,
            {
                "expected_version": page_a["row_version"],
                "section_ids": [a2["id"], a1["id"]],
            },
            format="json",
        )
        assert good.status_code == 200
        assert [row["id"] for row in good.json()["sections"]] == [a2["id"], a1["id"]]
        assert LandingPage.objects.for_company(company_a).exists()


class TestPublishPreviewAndPublicSafety:
    def test_publish_requires_default_locale_translation(self, tenant):
        _company, _site, _owner, client = tenant
        payload = hero_payload()
        payload["translations"] = [payload["translations"][2]]
        client.post(SECTIONS, payload, format="json")
        page = client.get(PAGE).json()
        response = client.post(PUBLISH, {"expected_version": page["row_version"]}, format="json")
        assert response.status_code == 422
        assert "translation_required" in str(response.json()["error"]["details"])

    def test_public_snapshot_does_not_leak_later_draft(self, tenant, api):
        _company, _site, _owner, client = tenant
        section = create_hero(client, "Version one")
        page = client.get(PAGE).json()
        published = client.post(PUBLISH, {"expected_version": page["row_version"]}, format="json")
        assert published.status_code == 200, published.content

        public_one = api.get(f"{PUBLIC}?locale=en", HTTP_HOST="landing-co.localhost")
        assert public_one.status_code == 200
        assert public_one.json()["sections"][0]["content"]["title"] == "Version one"
        assert "row_version" not in public_one.content.decode()
        assert "settings" in public_one.json()["sections"][0]

        translations = section["translations"]
        for translation in translations:
            if translation["locale"] == "en":
                translation["title"] = "Unpublished version two"
        updated = client.patch(
            f"{SECTIONS}{section['id']}/",
            {
                "expected_version": section["row_version"],
                "translations": translations,
            },
            format="json",
        )
        assert updated.status_code == 200
        public_still_one = api.get(f"{PUBLIC}?locale=en", HTTP_HOST="landing-co.localhost")
        assert "Unpublished version two" not in public_still_one.content.decode()
        assert public_still_one.json()["sections"][0]["content"]["title"] == "Version one"

    def test_signed_preview_is_no_store_and_tenant_scoped(
        self, tenant, api, make_company, auth_client
    ):
        _company, _site, _owner, client = tenant
        create_hero(client, "Draft preview")
        issued = client.post(PREVIEW, {}, format="json")
        assert issued.status_code == 200
        token = issued.json()["token"]
        preview = api.get(
            f"{PUBLIC}?locale=en&preview_token={token}",
            HTTP_HOST="landing-co.localhost",
        )
        assert preview.status_code == 200
        assert preview.json()["sections"][0]["content"]["title"] == "Draft preview"
        assert preview["Cache-Control"].startswith("private, no-store")
        assert preview["X-Robots-Tag"] == "noindex, nofollow"

        company_b, _owner_b, _ = make_company(name="Other Co", slug="other-co")
        site_b = services.ensure_site_settings(company_b)
        site_b.subdomain = "other-co"
        site_b.save()
        wrong_tenant = api.get(
            f"{PUBLIC}?locale=en&preview_token={token}",
            HTTP_HOST="other-co.localhost",
        )
        assert wrong_tenant.status_code == 401
        assert "Draft preview" not in wrong_tenant.content.decode()

    def test_invalid_preview_token_rejected(self, tenant, api):
        _company, _site, _owner, _client = tenant
        response = api.get(
            f"{PUBLIC}?locale=en&preview_token=not-signed",
            HTTP_HOST="landing-co.localhost",
        )
        assert response.status_code == 401
        assert response.json()["error"]["details"]["reason"] == "PREVIEW_TOKEN_INVALID"

    def test_preview_token_is_revoked_by_a_later_edit(self, tenant, api):
        _company, _site, _owner, client = tenant
        section = create_hero(client)
        token = client.post(PREVIEW, {}, format="json").json()["token"]
        update = client.patch(
            f"{SECTIONS}{section['id']}/",
            {
                "expected_version": section["row_version"],
                "anchor_id": "updated-hero",
            },
            format="json",
        )
        assert update.status_code == 200
        response = api.get(
            f"{PUBLIC}?locale=en&preview_token={token}",
            HTTP_HOST="landing-co.localhost",
        )
        assert response.status_code == 401
        assert response.json()["error"]["details"]["reason"] == "PREVIEW_TOKEN_INVALID"

    def test_preview_token_rechecks_actor_permission(self, tenant, api):
        from apps.memberships.models import Membership

        company, _site, owner, client = tenant
        create_hero(client)
        token = client.post(PREVIEW, {}, format="json").json()["token"]
        Membership.objects.filter(company=company, user=owner).update(
            status=Membership.Status.REVOKED
        )
        response = api.get(
            f"{PUBLIC}?locale=en&preview_token={token}",
            HTTP_HOST="landing-co.localhost",
        )
        assert response.status_code == 401
        assert response.json()["error"]["details"]["reason"] == "PREVIEW_TOKEN_INVALID"

    def test_unpublished_homepage_is_not_public(self, tenant, api):
        _company, _site, _owner, client = tenant
        create_hero(client)
        response = api.get(f"{PUBLIC}?locale=en", HTTP_HOST="landing-co.localhost")
        assert response.status_code == 404
        assert response.json()["error"]["code"] == "LANDING_PAGE_NOT_FOUND"


class TestFeaturedTenantIsolation:
    def test_foreign_project_and_unit_cannot_be_selected(self, tenant, make_company):
        from apps.projects.models import Project
        from apps.properties.models import Building, Unit

        _company_a, _site, _owner, client = tenant
        company_b, _owner_b, _ = make_company(name="Inventory B", slug="inventory-b")
        project_b = Project.objects.create(
            company=company_b,
            name="Private B",
            code="PB",
            status=Project.Status.ACTIVE,
        )
        building_b = Building.objects.create(
            company=company_b, project=project_b, name="B", code="B"
        )
        unit_b = Unit.objects.create(
            company=company_b,
            project=project_b,
            building=building_b,
            number="1",
            status=Unit.Status.AVAILABLE,
        )
        for section_type, field, value in (
            ("featured_projects", "featured_project_ids", project_b.id),
            ("featured_apartments", "featured_unit_ids", unit_b.id),
        ):
            response = client.post(
                SECTIONS,
                {
                    "section_type": section_type,
                    "layout_variant": "grid",
                    "settings": {
                        "schema_version": 1,
                        "mode": "manual",
                        "limit": 6,
                        "sort": "newest",
                    },
                    field: [str(value)],
                },
                format="json",
            )
            assert response.status_code == 400
            assert response.json()["error"]["details"][0]["code"] == "FEATURED_ITEM_WRONG_TENANT"

    def test_selected_project_must_still_be_public_at_publish(self, tenant):
        from apps.projects.models import Project

        company, _site, _owner, client = tenant
        create_hero(client)
        project = Project.objects.create(
            company=company,
            name="Visible until publish",
            code="VISIBLE",
            status=Project.Status.ACTIVE,
            is_active=True,
        )
        payload = hero_payload("Featured")
        payload.update(
            {
                "section_type": "featured_projects",
                "anchor_id": "projects",
                "layout_variant": "grid",
                "settings": {
                    "schema_version": 1,
                    "mode": "manual",
                    "limit": 6,
                    "sort": "newest",
                },
                "featured_project_ids": [str(project.pk)],
            }
        )
        assert client.post(SECTIONS, payload, format="json").status_code == 201
        project.is_active = False
        project.save(update_fields=["is_active", "updated_at"])
        page = client.get(PAGE).json()
        response = client.post(PUBLISH, {"expected_version": page["row_version"]}, format="json")
        assert response.status_code == 422
        assert "featured_project_not_public" in response.json()["error"]["details"]["missing"]

    def test_published_featured_cards_refresh_after_inventory_change(self, tenant, api):
        from apps.projects.models import Project

        company, _site, _owner, client = tenant
        create_hero(client)
        project = Project.objects.create(
            company=company,
            name="Original public name",
            code="LIVE",
            status=Project.Status.ACTIVE,
            is_active=True,
        )
        payload = hero_payload("Projects")
        payload.update(
            {
                "section_type": "featured_projects",
                "anchor_id": "projects",
                "layout_variant": "grid",
                "settings": {
                    "schema_version": 1,
                    "mode": "manual",
                    "limit": 6,
                    "sort": "newest",
                },
                "featured_project_ids": [str(project.pk)],
            }
        )
        assert client.post(SECTIONS, payload, format="json").status_code == 201
        page = client.get(PAGE).json()
        assert (
            client.post(
                PUBLISH, {"expected_version": page["row_version"]}, format="json"
            ).status_code
            == 200
        )
        first = api.get(f"{PUBLIC}?locale=en", HTTP_HOST="landing-co.localhost")
        assert "Original public name" in first.content.decode()

        project.name = "Updated public name"
        project.save(update_fields=["name", "updated_at"])
        second = api.get(f"{PUBLIC}?locale=en", HTTP_HOST="landing-co.localhost")
        assert "Updated public name" in second.content.decode()
        assert "Original public name" not in second.content.decode()

        project.is_active = False
        project.save(update_fields=["is_active", "updated_at"])
        hidden = api.get(f"{PUBLIC}?locale=en", HTTP_HOST="landing-co.localhost")
        assert "Updated public name" not in hidden.content.decode()

    def test_cache_key_is_tenant_locale_and_publication_version(self, tenant):
        company, _site, _owner, client = tenant
        create_hero(client)
        page = client.get(PAGE).json()
        client.post(PUBLISH, {"expected_version": page["row_version"]}, format="json")
        page_row = LandingPage.objects.get(company=company)
        payload = landing_services.published_payload(page_row, "en")
        assert payload is not None
        from apps.public_site import cache as site_cache

        site_cache.set_cached_homepage(str(company.id), "en", page_row.row_version, payload)
        assert (
            site_cache.get_cached_homepage(str(company.id), "en", page_row.row_version) == payload
        )
        assert site_cache.get_cached_homepage(str(company.id), "tg", page_row.row_version) is None
        assert (
            site_cache.get_cached_homepage(str(company.id), "en", page_row.row_version + 1) is None
        )
