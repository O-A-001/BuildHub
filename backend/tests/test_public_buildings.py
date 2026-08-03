"""Phase 4.4 public buildings/floors: publication, safety and isolation."""

from __future__ import annotations

from decimal import Decimal

import pytest
from django.core.cache import cache
from django.db import connection
from django.test.utils import CaptureQueriesContext

from apps.common import exceptions as err
from apps.files.models import FileObject
from apps.projects import public_services as project_public_services
from apps.projects.models import Project, ProjectPublicTranslation
from apps.properties import public_services
from apps.properties.models import (
    Building,
    BuildingAmenity,
    BuildingPublicDocument,
    BuildingPublicTranslation,
    Floor,
    FloorPublicProfile,
    FloorPublicTranslation,
    Unit,
)
from apps.public_site import services as site_services

pytestmark = [pytest.mark.django_db, pytest.mark.api]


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
    site.seo_description = "Safe public buildings"
    site.save()
    return site


def make_file(company, owner, *, name: str, content_type: str, private=False):
    return FileObject.objects.create(
        company=company,
        uploaded_by=owner,
        category="public-buildings",
        original_filename=name,
        object_key=f"companies/{company.pk}/public-buildings/{name}",
        bucket="test",
        content_type=content_type,
        size=256,
        status=FileObject.Status.READY,
        is_private=private,
    )


def make_project(company, owner, *, code="P1", title="Лоиҳаи Алфа"):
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
    profile = project_public_services.ensure_profile(project)
    profile.public_slug = f"project-{code.lower()}"
    profile.save()
    for locale, localized in (
        ("tg", title),
        ("ru", f"{title} RU"),
        ("en", f"{title} EN"),
    ):
        ProjectPublicTranslation.objects.create(
            profile=profile,
            locale=locale,
            title=localized,
            short_description=f"Project {locale}",
            full_description=f"Project full {locale}",
        )
    profile = project_public_services.publish_profile(
        profile,
        expected_version=profile.row_version,
        actor=owner,
    )
    return project, profile


def make_building(
    company,
    owner,
    project,
    *,
    code="B1",
    title="Бинои якум",
    publish=True,
    floor_count=2,
):
    building = Building.objects.create(
        company=company,
        project=project,
        name=f"Internal {code}",
        code=code,
        status=Building.Status.UNDER_CONSTRUCTION,
        floors_above_ground=max(1, floor_count),
        address="Rudaki 1",
        is_active=True,
    )
    profile = public_services.ensure_profile(building)
    profile.public_slug = f"building-{code.lower()}"
    profile.public_progress = 55
    profile.public_stage = "Structure"
    profile.cover_image = make_file(
        company,
        owner,
        name=f"{code.lower()}.png",
        content_type="image/png",
    )
    profile.save()
    for locale, localized in (
        ("tg", title),
        ("ru", f"{title} RU"),
        ("en", f"{title} EN"),
    ):
        BuildingPublicTranslation.objects.create(
            profile=profile,
            locale=locale,
            title=localized,
            short_description=f"Building {locale}",
            full_description=f"Building full {locale}",
            public_location=f"Location {locale}",
            status_label=f"Status {locale}",
            seo_title=localized,
            seo_description=f"SEO {locale}",
        )
    BuildingAmenity.objects.create(
        company=company,
        profile=profile,
        key="elevator",
        icon="elevator",
        title_tg="Лифт",
        title_ru="Лифт",
        title_en="Elevator",
    )
    brochure = make_file(
        company,
        owner,
        name=f"{code.lower()}.pdf",
        content_type="application/pdf",
    )
    BuildingPublicDocument.objects.create(
        company=company,
        profile=profile,
        file=brochure,
        document_type="brochure",
        title_tg="Брошюра",
        title_ru="Брошюра",
        title_en="Brochure",
        is_public=True,
    )
    floors: list[tuple[Floor, FloorPublicProfile]] = []
    for index in range(floor_count):
        number = index
        floor = Floor.objects.create(
            company=company,
            building=building,
            number=number,
            label=f"Internal floor {number}",
            floor_type=Floor.FloorType.GROUND if number == 0 else Floor.FloorType.RESIDENTIAL,
            is_active=True,
        )
        floor_profile = public_services.ensure_floor_profile(floor)
        floor_profile.plan_image = (
            make_file(
                company,
                owner,
                name=f"{code.lower()}-floor-{number}.webp",
                content_type="image/webp",
            )
            if number == 1
            else None
        )
        floor_profile.display_order = number
        floor_profile.save()
        for locale, localized in (
            ("tg", f"Ошёнаи {number}"),
            ("ru", f"Этаж {number}"),
            ("en", f"Floor {number}"),
        ):
            FloorPublicTranslation.objects.create(
                profile=floor_profile,
                locale=locale,
                public_label=localized,
                plan_alt=f"Plan {localized}",
            )
        floors.append((floor, floor_profile))
        for unit_index, status in enumerate(
            (Unit.Status.AVAILABLE, Unit.Status.RESERVED, Unit.Status.BLOCKED)
        ):
            Unit.objects.create(
                company=company,
                project=project,
                building=building,
                floor=floor,
                floor_number=number,
                number=f"{number}-{unit_index + 1}",
                status=status,
                is_active=True,
                is_public=True,
                rooms=unit_index + 1,
                total_area=Decimal(f"{50 + unit_index * 10}.00"),
                living_area=Decimal(f"{35 + unit_index * 8}.00"),
                final_price=Decimal(f"{500000 + number * 10000 + unit_index * 50000}.00"),
                current_price=Decimal(f"{500000 + number * 10000 + unit_index * 50000}.00"),
                position=unit_index,
            )
    if publish:
        profile = public_services.publish_profile(
            profile,
            expected_version=profile.row_version,
            actor=owner,
        )
        published_floors = []
        for floor, floor_profile in floors:
            floor_profile.refresh_from_db()
            floor_profile = public_services.publish_floor_profile(
                floor_profile,
                expected_version=floor_profile.row_version,
                actor=owner,
            )
            published_floors.append((floor, floor_profile))
        floors = published_floors
    return building, profile, floors


class TestBuildingFloorPublication:
    def test_snapshot_slug_status_mapping_and_floor_order(self, make_company):
        company, owner, _ = make_company(name="Alpha", slug="alpha")
        make_site(company)
        project, _ = make_project(company, owner)
        _building, profile, floors = make_building(company, owner, project)

        assert profile.is_public is True
        assert profile.published_snapshot["translations"]["tg"]["title"] == "Бинои якум"
        assert [row[1].display_order for row in floors] == [0, 1]
        assert public_services.map_public_unit_status(Unit.Status.BLOCKED) == "not_available"
        assert public_services.map_public_unit_status(Unit.Status.BOOKED) == "reserved"

        with pytest.raises(err.BusinessRuleViolation) as caught:
            public_services.update_profile(
                profile,
                {
                    "expected_version": profile.row_version,
                    "public_slug": "changed-building",
                },
                actor=owner,
            )
        assert "immutable" in str(caught.value).lower()

    def test_floor_payload_plan_fallback_statuses_and_allowlist(self, api, make_company):
        company, owner, _ = make_company(name="Alpha", slug="alpha")
        make_site(company)
        project, project_profile = make_project(company, owner)
        _building, profile, floors = make_building(company, owner, project)

        base = (
            f"/api/public/v1/projects/{project_profile.public_slug}/buildings/"
            f"{profile.public_slug}/floors/"
        )
        ground = api.get(
            f"{base}{floors[0][1].public_identifier}/?locale=tg",
            HTTP_HOST="alpha.localhost",
        )
        assert ground.status_code == 200
        body = ground.json()
        assert body["plan"]["available"] is False
        assert body["statistics"]["units"] == 3
        assert body["statistics"]["available_units"] == 1
        assert body["statistics"]["reserved_units"] == 1
        assert body["statistics"]["not_available_units"] == 1
        assert {row["status"] for row in body["units"]} == {
            "available",
            "reserved",
            "not_available",
        }
        assert "sales_note" not in str(body)
        assert "reservation_expires_at" not in str(body)
        assert "internal_code" not in str(body)

        planned = api.get(
            f"{base}{floors[1][1].public_identifier}/?locale=en",
            HTTP_HOST="alpha.localhost",
        )
        assert planned.status_code == 200
        assert planned.json()["plan"]["available"] is True
        assert planned.json()["label"].startswith("Floor")

    def test_internal_editor_preview_and_tenant_idor(self, make_company, auth_client):
        company_a, owner_a, _ = make_company(name="Alpha", slug="alpha")
        company_b, owner_b, _ = make_company(name="Beta", slug="beta")
        make_site(company_a)
        make_site(company_b)
        project_a, _ = make_project(company_a, owner_a, code="A")
        project_b, _ = make_project(company_b, owner_b, code="B")
        building_a, _profile_a, _ = make_building(
            company_a, owner_a, project_a, code="A1", publish=False
        )
        building_b, _profile_b, _ = make_building(
            company_b, owner_b, project_b, code="B1", publish=False
        )
        client_a = auth_client(owner_a, company_a)
        client_b = auth_client(owner_b, company_b)
        endpoint = f"/api/v1/buildings/{building_a.pk}/public-profile/"

        response = client_a.get(endpoint)
        assert response.status_code == 200
        updated = client_a.patch(
            endpoint,
            {
                "expected_version": response.json()["row_version"],
                "public_progress": 61,
                "translations": [
                    {
                        "locale": "tg",
                        "title": "Alpha building",
                        "short_description": "Safe",
                    }
                ],
            },
            format="json",
        )
        assert updated.status_code == 200
        preview = client_a.post(f"{endpoint}preview/", {}, format="json")
        assert preview.status_code == 200
        assert "/projects/project-a/buildings/building-a1?preview_token=" in preview.json()["url"]
        assert client_a.get(f"/api/v1/buildings/{building_b.pk}/public-profile/").status_code == 404
        assert client_b.get(endpoint).status_code == 404

    def test_cross_tenant_media_documents_plan_and_svg_are_rejected(
        self, make_company, auth_client
    ):
        company_a, owner_a, _ = make_company(name="Alpha", slug="alpha")
        company_b, owner_b, _ = make_company(name="Beta", slug="beta")
        make_site(company_a)
        project_a, _ = make_project(company_a, owner_a, code="A")
        building_a, _profile, floors = make_building(
            company_a,
            owner_a,
            project_a,
            code="A1",
            publish=False,
        )
        image_b = make_file(
            company_b,
            owner_b,
            name="beta.png",
            content_type="image/png",
        )
        document_b = make_file(
            company_b,
            owner_b,
            name="beta.pdf",
            content_type="application/pdf",
        )
        unsafe_svg = make_file(
            company_a,
            owner_a,
            name="unsafe.svg",
            content_type="image/svg+xml",
        )
        client = auth_client(owner_a, company_a)
        endpoint = f"/api/v1/buildings/{building_a.pk}/public-profile/"
        profile = client.get(endpoint).json()

        for field, value, reason in (
            ("cover_image", str(image_b.pk), "BUILDING_MEDIA_NOT_PUBLIC"),
            ("cover_image", str(unsafe_svg.pk), "BUILDING_MEDIA_NOT_PUBLIC"),
        ):
            result = client.patch(
                endpoint,
                {
                    "expected_version": profile["row_version"],
                    field: value,
                },
                format="json",
            )
            assert result.status_code == 400
            assert result.json()["error"]["details"]["reason"] == reason

        result = client.patch(
            endpoint,
            {
                "expected_version": profile["row_version"],
                "documents": [
                    {
                        "file": str(document_b.pk),
                        "document_type": "brochure",
                        "title_tg": "Beta",
                        "is_public": True,
                    }
                ],
            },
            format="json",
        )
        assert result.status_code == 400
        assert result.json()["error"]["details"]["reason"] == "BUILDING_DOCUMENT_NOT_PUBLIC"

        floor_endpoint = f"/api/v1/floors/{floors[0][0].pk}/public-profile/"
        floor_profile = client.get(floor_endpoint).json()
        result = client.patch(
            floor_endpoint,
            {
                "expected_version": floor_profile["row_version"],
                "plan_image": str(image_b.pk),
            },
            format="json",
        )
        assert result.status_code == 400
        assert result.json()["error"]["details"]["reason"] == "BUILDING_MEDIA_NOT_PUBLIC"

    def test_two_tenant_buildings_floors_units_cache_sitemap_and_related(self, api, make_company):
        company_a, owner_a, _ = make_company(name="Alpha", slug="alpha")
        company_b, owner_b, _ = make_company(name="Beta", slug="beta")
        make_site(company_a)
        make_site(company_b)
        project_a, project_profile_a = make_project(company_a, owner_a, code="A")
        project_b, project_profile_b = make_project(company_b, owner_b, code="B")
        _building_a, profile_a, floors_a = make_building(
            company_a, owner_a, project_a, code="A1", title="Alpha building"
        )
        _building_b, profile_b, floors_b = make_building(
            company_b, owner_b, project_b, code="B1", title="Beta building"
        )
        make_building(
            company_a,
            owner_a,
            project_a,
            code="A2",
            title="Alpha related",
            floor_count=1,
        )

        detail_a_url = (
            f"/api/public/v1/projects/{project_profile_a.public_slug}/buildings/"
            f"{profile_a.public_slug}/?locale=tg"
        )
        detail_b_url = (
            f"/api/public/v1/projects/{project_profile_b.public_slug}/buildings/"
            f"{profile_b.public_slug}/?locale=tg"
        )
        wrong = api.get(detail_b_url, HTTP_HOST="alpha.localhost")
        assert wrong.status_code == 404
        detail_a = api.get(detail_a_url, HTTP_HOST="alpha.localhost").json()
        detail_b = api.get(detail_b_url, HTTP_HOST="beta.localhost").json()
        assert detail_a["title"] == "Alpha building"
        assert detail_b["title"] == "Beta building"
        assert [row["title"] for row in detail_a["related_buildings"]] == ["Alpha related"]
        assert "Beta" not in str(detail_a)

        floor_b_url = (
            f"/api/public/v1/projects/{project_profile_b.public_slug}/buildings/"
            f"{profile_b.public_slug}/floors/{floors_b[0][1].public_identifier}/?locale=tg"
        )
        assert api.get(floor_b_url, HTTP_HOST="alpha.localhost").status_code == 404
        floor_a_url = (
            f"/api/public/v1/projects/{project_profile_a.public_slug}/buildings/"
            f"{profile_a.public_slug}/floors/{floors_a[0][1].public_identifier}/?locale=tg"
        )
        assert api.get(floor_a_url, HTTP_HOST="alpha.localhost").json()["statistics"]["units"] == 3

        sitemap_a = api.get("/api/public/v1/site/sitemap/", HTTP_HOST="alpha.localhost").json()
        sitemap_b = api.get("/api/public/v1/site/sitemap/", HTTP_HOST="beta.localhost").json()
        assert profile_a.public_slug in str(sitemap_a)
        assert profile_b.public_slug not in str(sitemap_a)
        assert profile_b.public_slug in str(sitemap_b)
        assert profile_a.public_slug not in str(sitemap_b)

    def test_building_and_floor_preview_are_tenant_and_version_bound(self, api, make_company):
        company_a, owner_a, _ = make_company(name="Alpha", slug="alpha")
        company_b, _owner_b, _ = make_company(name="Beta", slug="beta")
        make_site(company_a)
        make_site(company_b)
        project, project_profile = make_project(company_a, owner_a, code="A")
        _building, profile, floors = make_building(company_a, owner_a, project, code="A1")

        token, _ = public_services.issue_preview_token(profile, actor=owner_a)
        detail_url = (
            f"/api/public/v1/projects/{project_profile.public_slug}/buildings/"
            f"{profile.public_slug}/?locale=tg&preview_token={token}"
        )
        assert api.get(detail_url, HTTP_HOST="beta.localhost").status_code == 401
        profile.public_progress = 56
        profile.bump_version()
        profile.save()
        assert api.get(detail_url, HTTP_HOST="alpha.localhost").status_code == 401

        floor_profile = floors[0][1]
        floor_token, _ = public_services.issue_floor_preview_token(
            floor_profile,
            actor=owner_a,
        )
        floor_url = (
            f"/api/public/v1/projects/{project_profile.public_slug}/buildings/"
            f"{profile.public_slug}/floors/{floor_profile.public_identifier}/"
            f"?locale=tg&preview_token={floor_token}"
        )
        assert api.get(floor_url, HTTP_HOST="beta.localhost").status_code == 401
        floor_profile.display_order += 1
        floor_profile.bump_version()
        floor_profile.save()
        assert api.get(floor_url, HTTP_HOST="alpha.localhost").status_code == 401

    def test_unpublish_and_parent_rules_remove_links_floors_and_sitemap(self, api, make_company):
        company, owner, _ = make_company(name="Alpha", slug="alpha")
        make_site(company)
        project, project_profile = make_project(company, owner)
        _building, profile, floors = make_building(company, owner, project)
        project_url = f"/api/public/v1/projects/{project_profile.public_slug}/?locale=tg"
        assert profile.public_slug in str(
            api.get(project_url, HTTP_HOST="alpha.localhost").json()["buildings"]
        )

        floor_profile = public_services.unpublish_floor_profile(
            floors[0][1],
            expected_version=floors[0][1].row_version,
            actor=owner,
        )
        floor_url = (
            f"/api/public/v1/projects/{project_profile.public_slug}/buildings/"
            f"{profile.public_slug}/floors/{floor_profile.public_identifier}/?locale=tg"
        )
        assert api.get(floor_url, HTTP_HOST="alpha.localhost").status_code == 404

        profile.refresh_from_db()
        profile = public_services.unpublish_profile(
            profile,
            expected_version=profile.row_version,
            actor=owner,
        )
        detail_url = (
            f"/api/public/v1/projects/{project_profile.public_slug}/buildings/"
            f"{profile.public_slug}/?locale=tg"
        )
        assert api.get(detail_url, HTTP_HOST="alpha.localhost").status_code == 404
        assert profile.public_slug not in str(
            api.get(project_url, HTTP_HOST="alpha.localhost").json()["buildings"]
        )
        sitemap = api.get("/api/public/v1/site/sitemap/", HTTP_HOST="alpha.localhost").json()
        assert profile.public_slug not in str(sitemap)

        draft_building = Building.objects.create(
            company=company,
            project=project,
            name="Draft",
            code="DRAFT",
            status=Building.Status.PLANNED,
            is_active=True,
        )
        draft_profile = public_services.ensure_profile(draft_building)
        Project.objects.filter(pk=project.pk).update(is_active=False)
        with pytest.raises(err.ValidationError) as caught:
            public_services.publish_profile(
                draft_profile,
                expected_version=draft_profile.row_version,
                actor=owner,
            )
        assert "parent_project_not_published" in caught.value.details["missing"]

    def test_reorder_and_bulk_floor_operations_are_atomic(self, make_company):
        company, owner, _ = make_company(name="Alpha", slug="alpha")
        make_site(company)
        project, _ = make_project(company, owner)
        _building, profile, floors = make_building(company, owner, project)
        first, second = floors[0][1], floors[1][1]
        reordered = public_services.reorder_floors(
            profile,
            [
                {
                    "floor": first.floor_id,
                    "expected_version": first.row_version,
                    "display_order": 20,
                },
                {
                    "floor": second.floor_id,
                    "expected_version": second.row_version,
                    "display_order": 10,
                },
            ],
            actor=owner,
        )
        assert [row.floor_id for row in reordered] == [second.floor_id, first.floor_id]

        first.refresh_from_db()
        second.refresh_from_db()
        hidden = public_services.bulk_update_floors(
            profile,
            action="hide",
            items=[
                {"floor": first.floor_id, "expected_version": first.row_version},
                {"floor": second.floor_id, "expected_version": second.row_version},
            ],
            actor=owner,
        )
        assert all(not row.is_visible for row in hidden)

        first.refresh_from_db()
        second.refresh_from_db()
        with pytest.raises(err.Conflict):
            public_services.reorder_floors(
                profile,
                [
                    {
                        "floor": first.floor_id,
                        "expected_version": first.row_version - 1,
                        "display_order": 1,
                    },
                    {
                        "floor": second.floor_id,
                        "expected_version": second.row_version,
                        "display_order": 2,
                    },
                ],
                actor=owner,
            )
        first.refresh_from_db()
        second.refresh_from_db()
        assert (first.display_order, second.display_order) == (20, 10)

    def test_building_floor_query_budgets_cache_and_payload_size(self, api, make_company):
        company, owner, _ = make_company(name="Alpha", slug="alpha")
        make_site(company)
        project, project_profile = make_project(company, owner)
        _building, profile, floors = make_building(company, owner, project)
        list_url = f"/api/public/v1/projects/{project_profile.public_slug}/buildings/?locale=tg"
        detail_url = (
            f"/api/public/v1/projects/{project_profile.public_slug}/buildings/"
            f"{profile.public_slug}/?locale=tg"
        )
        floor_url = (
            f"/api/public/v1/projects/{project_profile.public_slug}/buildings/"
            f"{profile.public_slug}/floors/{floors[0][1].public_identifier}/?locale=tg"
        )

        metrics = {}
        for name, url in (
            ("list", list_url),
            ("detail", detail_url),
            ("floor", floor_url),
        ):
            cache.clear()
            with CaptureQueriesContext(connection) as uncached:
                first = api.get(url, HTTP_HOST="alpha.localhost")
            with CaptureQueriesContext(connection) as cached:
                second = api.get(url, HTTP_HOST="alpha.localhost")
            assert first.status_code == second.status_code == 200
            metrics[f"{name}_uncached"] = len(uncached)
            metrics[f"{name}_cached"] = len(cached)
            metrics[f"{name}_bytes"] = len(first.content)

        print("PHASE44_PERF", metrics)
        assert metrics["list_uncached"] <= 40
        assert metrics["detail_uncached"] <= 55
        assert metrics["floor_uncached"] <= 45
        assert metrics["list_cached"] < metrics["list_uncached"]
        assert metrics["detail_cached"] < metrics["detail_uncached"]
        assert metrics["floor_cached"] < metrics["floor_uncached"]
        assert metrics["list_bytes"] < 150_000
        assert metrics["detail_bytes"] < 300_000
        assert metrics["floor_bytes"] < 300_000
