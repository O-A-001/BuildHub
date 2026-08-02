"""Phase 4.8 — сарҳади оммавии ``GET /api/public/v1/locations/`` (харита).

Ин файл ду чизро мебандад:

1. **Сарҳади маълумот** — маҷмӯи калидҳо БАРОБАР санҷида мешавад (``==``, на
   ``issubset``), то ҳеҷ майдони нав хомӯшона оммавӣ нашавад; ҳеҷ ID-и хом,
   ҳеҷ суроғаи дохилӣ, ҳеҷ координати профили ``show_location=False``.
2. **Изолятсияи tenant ва буҷети query** — маркери tenant-и бегона ҳеҷ гоҳ
   намебарояд, ва шумораи query аз шумораи лоиҳа вобаста НЕСТ.

``urls_public.py`` файли МУШТАРАК аст ва дар ин фаза даст расонида намешавад,
бинобар ин route бо ``pytest.mark.urls`` дар худи ин модул эълон мешавад. Пас
аз васл кардани сатри route аз ҷониби orchestrator ин тестҳо бе тағйир кор
мекунанд (роҳ ва ном айнан ҳамонанд).
"""

from __future__ import annotations

from decimal import Decimal

import pytest
from django.core.cache import cache
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.urls import path

from apps.projects.models import Project
from apps.properties.models import Unit
from apps.public_site import views_locations
from apps.public_site.models import PublicSiteSettings
from tests.test_apartment_catalog_api import (
    make_building,
    make_project,
    make_site,
    make_unit,
)

pytestmark = [pytest.mark.django_db, pytest.mark.api]

LOCATIONS = "/api/public/v1/locations/"
HOST = "alpha.localhost"

#: URL-и локалӣ — ҳамон роҳ ва ном, ки ба ``urls_public.py`` илова мешавад.
urlpatterns = [
    path(
        "api/public/v1/locations/",
        views_locations.PublicLocationsView.as_view(),
        name="public-locations",
    ),
]

pytest_urls = pytest.mark.urls("tests.test_public_locations")

#: Калидҳое, ки ҲЕҶ ГОҲ ба сарҳади оммавии харита намебароянд.
FORBIDDEN_KEYS = (
    "id",
    "pk",
    "project",
    "project_id",
    "company",
    "company_id",
    "file",
    "file_id",
    "cover_image_id",
    "code",
    "internal_code",
    "published_snapshot",
    "published_by",
    "publication_status",
    "is_public",
    "display_order",
    "show_location",
    "row_version",
    "latitude",
    "longitude",
)

TOP_LEVEL_KEYS = {"locale", "center", "bounds", "counts", "offices", "projects"}

PROJECT_MARKER_KEYS = {
    "kind",
    "key",
    "public_id",
    "slug",
    "title",
    "short_description",
    "address",
    "city",
    "district",
    "region",
    "country",
    "lat",
    "lng",
    "status",
    "available_units",
    "starting_price",
    "currency",
    "image",
    "image_alt",
    "detail_path",
    "map_url",
    "geo_uri",
}

OFFICE_MARKER_KEYS = {
    "kind",
    "key",
    "title",
    "address",
    "lat",
    "lng",
    "phone",
    "email",
    "map_url",
    "geo_uri",
}


@pytest.fixture(autouse=True)
def _public_hosts(settings):
    settings.ALLOWED_HOSTS = ["testserver", "localhost", ".localhost"]
    cache.clear()
    yield
    cache.clear()


# --- ёридиҳандаҳо -----------------------------------------------------------


def enable_map(company, *, projects=True, lat="38.560000", lng="68.787000", address="Rudaki 105"):
    """Сайти нашршуда бо ``feature_map`` ва (ихтиёрӣ) координати офис."""
    site = make_site(company)
    site.feature_map = True
    site.feature_projects = projects
    site.map_lat = Decimal(lat) if lat is not None else None
    site.map_lng = Decimal(lng) if lng is not None else None
    site.address = address
    site.contact_phone = "+992 90 000 00 00"
    site.contact_email = "info@alpha.tj"
    site.save()
    return site


def place(project, *, lat="38.575000", lng="68.790000"):
    """Ба лоиҳа координати оммавӣ мегузорад."""
    project.latitude = Decimal(lat)
    project.longitude = Decimal(lng)
    project.save(update_fields=["latitude", "longitude"])
    return project


@pytest.fixture
def tenant(make_company):
    """Tenant-и нашршуда бо як лоиҳаи дорои координат."""

    def _make(name="Alpha", slug="alpha", *, projects=True, code="P1"):
        company, owner, _ = make_company(name=name, slug=slug)
        site = enable_map(company)
        # Лоиҳа ҳамеша бо feature-и фаъол нашр мешавад (вагарна publish худаш
        # блок мешавад), ва танҳо пас аз он feature хомӯш карда мешавад —
        # маҳз ҳолати «нашршуда, вале сайт бахши лоиҳаҳоро нишон намедиҳад».
        project, profile = make_project(company, owner, code=code)
        place(project)
        if not projects:
            site.feature_projects = False
            site.save(update_fields=["feature_projects"])
        return {
            "company": company,
            "owner": owner,
            "site": site,
            "project": project,
            "profile": profile,
            "host": f"{slug}.localhost",
        }

    return _make


@pytest.fixture
def alpha(tenant):
    return tenant()


def payload_of(env, locale="tg"):
    """Payload-и хом бе қабати HTTP (барои санҷиши мантиқ ва буҷети query)."""
    return views_locations.build_locations_payload(env["company"], env["site"], locale)


def walk(node):
    """Ҳамаи ҷуфтҳои (калид, қимат)-и сохтори лона."""
    if isinstance(node, dict):
        for key, value in node.items():
            yield key, value
            yield from walk(value)
    elif isinstance(node, list):
        for item in node:
            yield from walk(item)


# --- дарвозаи feature ва tenant ---------------------------------------------


@pytest_urls
class TestGateway:
    def test_returns_markers_for_published_tenant(self, api, alpha):
        response = api.get(LOCATIONS, HTTP_HOST=alpha["host"])
        assert response.status_code == 200
        assert response.data["counts"]["projects"] == 1

    def test_map_feature_disabled_is_404(self, api, alpha):
        site = alpha["site"]
        site.feature_map = False
        site.save(update_fields=["feature_map"])
        response = api.get(LOCATIONS, HTTP_HOST=alpha["host"])
        assert response.status_code == 404
        assert response.data["error"]["code"] == "not_found"

    def test_unknown_host_is_404(self, api, alpha):
        response = api.get(LOCATIONS, HTTP_HOST="nobody.localhost")
        assert response.status_code == 404
        assert response.data["error"]["code"] == "tenant_not_found"

    def test_unpublished_site_is_404(self, api, alpha):
        site = alpha["site"]
        site.status = PublicSiteSettings.Status.DRAFT
        site.save(update_fields=["status"])
        response = api.get(LOCATIONS, HTTP_HOST=alpha["host"])
        assert response.status_code == 404
        assert response.data["error"]["code"] == "site_not_published"

    def test_disabled_site_is_404(self, api, alpha):
        site = alpha["site"]
        site.is_enabled = False
        site.save(update_fields=["is_enabled"])
        response = api.get(LOCATIONS, HTTP_HOST=alpha["host"])
        assert response.status_code == 404

    def test_suspended_company_is_404(self, api, alpha):
        company = alpha["company"]
        company.status = "suspended"
        company.save(update_fields=["status"])
        response = api.get(LOCATIONS, HTTP_HOST=alpha["host"])
        assert response.status_code == 404

    def test_unsupported_locale_is_400(self, api, alpha):
        response = api.get(f"{LOCATIONS}?locale=de", HTTP_HOST=alpha["host"])
        assert response.status_code == 400
        assert response.data["error"]["code"] == "locale_not_supported"

    def test_etag_second_request_is_304(self, api, alpha):
        first = api.get(LOCATIONS, HTTP_HOST=alpha["host"])
        etag = first["ETag"]
        second = api.get(LOCATIONS, HTTP_HOST=alpha["host"], HTTP_IF_NONE_MATCH=etag)
        assert second.status_code == 304


# --- шакли ҷавоб (allowlist) -------------------------------------------------


@pytest_urls
class TestResponseShape:
    def test_top_level_keys_match_exactly(self, api, alpha):
        data = api.get(LOCATIONS, HTTP_HOST=alpha["host"]).data
        assert set(data) == TOP_LEVEL_KEYS

    def test_project_marker_keys_match_exactly(self, api, alpha):
        data = api.get(LOCATIONS, HTTP_HOST=alpha["host"]).data
        assert set(data["projects"][0]) == PROJECT_MARKER_KEYS

    def test_office_marker_keys_match_exactly(self, api, alpha):
        data = api.get(LOCATIONS, HTTP_HOST=alpha["host"]).data
        assert set(data["offices"][0]) == OFFICE_MARKER_KEYS

    def test_no_internal_key_anywhere(self, api, alpha):
        data = api.get(LOCATIONS, HTTP_HOST=alpha["host"]).data
        leaked = [key for key, _ in walk(data) if key in FORBIDDEN_KEYS]
        assert leaked == []

    def test_no_internal_uuid_in_serialized_body(self, api, alpha):
        raw = api.get(LOCATIONS, HTTP_HOST=alpha["host"]).content.decode()
        assert str(alpha["project"].pk) not in raw
        assert str(alpha["company"].pk) not in raw
        assert str(alpha["profile"].pk) not in raw
        # public_id-и оммавӣ баръакс ҲАСТ — маҳз ӯ шиносаи берунист.
        assert str(alpha["profile"].public_id) in raw

    def test_project_street_address_never_leaks(self, api, alpha):
        project = alpha["project"]
        project.address = "Хиёбони дохилӣ 77"
        project.save(update_fields=["address"])
        raw = api.get(LOCATIONS, HTTP_HOST=alpha["host"]).content.decode()
        assert "Хиёбони дохилӣ 77" not in raw

    def test_counts_match_lists(self, api, alpha):
        data = api.get(LOCATIONS, HTTP_HOST=alpha["host"]).data
        counts = data["counts"]
        assert counts["projects"] == len(data["projects"])
        assert counts["offices"] == len(data["offices"])
        assert counts["total"] == counts["projects"] + counts["offices"]

    def test_marker_kind_is_explicit(self, api, alpha):
        data = api.get(LOCATIONS, HTTP_HOST=alpha["host"]).data
        assert data["projects"][0]["kind"] == "project"
        assert data["offices"][0]["kind"] == "office"

    def test_detail_path_uses_public_slug_and_locale(self, api, alpha):
        data = api.get(f"{LOCATIONS}?locale=ru", HTTP_HOST=alpha["host"]).data
        assert data["projects"][0]["detail_path"] == f"/ru/projects/{alpha['profile'].public_slug}"


# --- кадом лоиҳа маркер мегирад ---------------------------------------------


@pytest_urls
class TestVisibilityRules:
    def test_show_location_false_removes_marker(self, api, alpha):
        profile = alpha["profile"]
        profile.show_location = False
        profile.save(update_fields=["show_location"])
        data = api.get(LOCATIONS, HTTP_HOST=alpha["host"]).data
        assert data["projects"] == []

    def test_missing_coordinates_remove_marker(self, api, alpha):
        project = alpha["project"]
        project.latitude = None
        project.save(update_fields=["latitude"])
        data = api.get(LOCATIONS, HTTP_HOST=alpha["host"]).data
        assert data["projects"] == []

    def test_missing_longitude_removes_marker(self, api, alpha):
        project = alpha["project"]
        project.longitude = None
        project.save(update_fields=["longitude"])
        data = api.get(LOCATIONS, HTTP_HOST=alpha["host"]).data
        assert data["projects"] == []

    def test_unpublished_profile_has_no_marker(self, api, alpha, tenant):
        profile = alpha["profile"]
        profile.is_public = False
        profile.save(update_fields=["is_public"])
        data = api.get(LOCATIONS, HTTP_HOST=alpha["host"]).data
        assert data["projects"] == []

    def test_archived_project_has_no_marker(self, api, alpha):
        project = alpha["project"]
        project.status = Project.Status.ARCHIVED
        project.save(update_fields=["status"])
        data = api.get(LOCATIONS, HTTP_HOST=alpha["host"]).data
        assert data["projects"] == []

    def test_cancelled_project_has_no_marker(self, api, alpha):
        project = alpha["project"]
        project.status = Project.Status.CANCELLED
        project.save(update_fields=["status"])
        data = api.get(LOCATIONS, HTTP_HOST=alpha["host"]).data
        assert data["projects"] == []

    def test_inactive_project_has_no_marker(self, api, alpha):
        project = alpha["project"]
        project.is_active = False
        project.save(update_fields=["is_active"])
        data = api.get(LOCATIONS, HTTP_HOST=alpha["host"]).data
        assert data["projects"] == []

    def test_projects_feature_disabled_keeps_office_only(self, api, tenant):
        env = tenant(projects=False)
        data = api.get(LOCATIONS, HTTP_HOST=env["host"]).data
        assert data["projects"] == []
        assert len(data["offices"]) == 1

    def test_office_absent_without_coordinates(self, api, alpha):
        site = alpha["site"]
        site.map_lat = None
        site.map_lng = None
        site.save(update_fields=["map_lat", "map_lng"])
        data = api.get(LOCATIONS, HTTP_HOST=alpha["host"]).data
        assert data["offices"] == []
        assert len(data["projects"]) == 1


# --- матн, нарх ва шумора ----------------------------------------------------


@pytest_urls
class TestMarkerContent:
    def test_title_comes_from_published_snapshot(self, api, alpha):
        from apps.projects.models import ProjectPublicTranslation

        ProjectPublicTranslation.objects.filter(profile=alpha["profile"], locale="tg").update(
            title="Матни ҳанӯз нанашршуда"
        )
        data = api.get(LOCATIONS, HTTP_HOST=alpha["host"]).data
        assert data["projects"][0]["title"] == "Лоиҳа P1 tg"
        raw = api.get(LOCATIONS, HTTP_HOST=alpha["host"]).content.decode()
        assert "Матни ҳанӯз нанашршуда" not in raw

    def test_locale_selects_snapshot_row(self, api, alpha):
        data = api.get(f"{LOCATIONS}?locale=en", HTTP_HOST=alpha["host"]).data
        assert data["projects"][0]["title"] == "Лоиҳа P1 en"

    def test_address_falls_back_to_city(self, api, alpha):
        data = api.get(LOCATIONS, HTTP_HOST=alpha["host"]).data
        assert data["projects"][0]["address"] == "Dushanbe"

    def test_address_prefers_published_location_label(self, api, alpha):
        profile = alpha["profile"]
        snapshot = dict(profile.published_snapshot)
        snapshot["translations"]["tg"]["location_label"] = "Шаҳраки Сомониён"
        profile.published_snapshot = snapshot
        profile.save(update_fields=["published_snapshot"])
        data = api.get(LOCATIONS, HTTP_HOST=alpha["host"]).data
        assert data["projects"][0]["address"] == "Шаҳраки Сомониён"

    def test_starting_price_is_decimal_string(self, api, alpha):
        env = alpha
        building, _ = make_building(env["company"], env["owner"], env["project"])
        make_unit(
            env["company"],
            env["project"],
            building,
            number="101",
            is_public=True,
            final_price=Decimal("250000.00"),
            current_price=Decimal("250000.00"),
        )
        data = api.get(LOCATIONS, HTTP_HOST=env["host"]).data
        marker = data["projects"][0]
        assert marker["starting_price"] == "250000.00"
        assert isinstance(marker["starting_price"], str)
        assert marker["currency"] == "TJS"

    def test_hidden_starting_price_hides_currency_too(self, api, alpha):
        env = alpha
        building, _ = make_building(env["company"], env["owner"], env["project"])
        make_unit(env["company"], env["project"], building, number="101", is_public=True)
        profile = env["profile"]
        profile.show_starting_price = False
        profile.save(update_fields=["show_starting_price"])
        marker = api.get(LOCATIONS, HTTP_HOST=env["host"]).data["projects"][0]
        assert marker["starting_price"] is None
        assert marker["currency"] is None

    def test_available_units_counts_only_available(self, api, alpha):
        env = alpha
        building, _ = make_building(env["company"], env["owner"], env["project"])
        make_unit(env["company"], env["project"], building, number="101", is_public=True)
        make_unit(env["company"], env["project"], building, number="102", is_public=True)
        make_unit(
            env["company"],
            env["project"],
            building,
            number="103",
            is_public=True,
            status=Unit.Status.SOLD,
        )
        # Объекти инвентарии ғайриоммавӣ ба шумораи оммавӣ намеафтад.
        make_unit(env["company"], env["project"], building, number="104", is_public=False)
        marker = api.get(LOCATIONS, HTTP_HOST=env["host"]).data["projects"][0]
        assert marker["available_units"] == 2

    def test_available_units_hidden_by_flag(self, api, alpha):
        env = alpha
        building, _ = make_building(env["company"], env["owner"], env["project"])
        make_unit(env["company"], env["project"], building, number="101", is_public=True)
        profile = env["profile"]
        profile.show_available_units = False
        profile.save(update_fields=["show_available_units"])
        marker = api.get(LOCATIONS, HTTP_HOST=env["host"]).data["projects"][0]
        assert marker["available_units"] == 0

    def test_starting_price_override_wins(self, api, alpha):
        env = alpha
        building, _ = make_building(env["company"], env["owner"], env["project"])
        make_unit(env["company"], env["project"], building, number="101", is_public=True)
        profile = env["profile"]
        profile.starting_price_override = Decimal("199999.99")
        profile.save(update_fields=["starting_price_override"])
        marker = api.get(LOCATIONS, HTTP_HOST=env["host"]).data["projects"][0]
        assert marker["starting_price"] == "199999.99"


# --- истинодҳои навигатсия ва геометрия --------------------------------------


@pytest_urls
class TestNavigationLinks:
    def test_map_url_points_to_openstreetmap_marker(self, api, alpha):
        marker = api.get(LOCATIONS, HTTP_HOST=alpha["host"]).data["projects"][0]
        assert marker["map_url"] == (
            "https://www.openstreetmap.org/?mlat=38.575000&mlon=68.790000"
            "#map=16/38.575000/68.790000"
        )

    def test_geo_uri_is_canonical(self, api, alpha):
        marker = api.get(LOCATIONS, HTTP_HOST=alpha["host"]).data["projects"][0]
        assert marker["geo_uri"] == "geo:38.575000,68.790000"

    def test_office_links_use_site_coordinates(self, api, alpha):
        office = api.get(LOCATIONS, HTTP_HOST=alpha["host"]).data["offices"][0]
        assert office["geo_uri"] == "geo:38.560000,68.787000"
        assert office["address"] == "Rudaki 105"

    def test_center_defaults_to_office(self, api, alpha):
        data = api.get(LOCATIONS, HTTP_HOST=alpha["host"]).data
        assert data["center"] == {"lat": 38.56, "lng": 68.787}

    def test_center_falls_back_to_bounds_midpoint(self, api, alpha):
        site = alpha["site"]
        site.map_lat = None
        site.map_lng = None
        site.save(update_fields=["map_lat", "map_lng"])
        data = api.get(LOCATIONS, HTTP_HOST=alpha["host"]).data
        assert data["center"] == {"lat": 38.575, "lng": 68.79}

    def test_bounds_cover_every_marker(self, api, alpha):
        env = alpha
        second, _ = make_project(env["company"], env["owner"], code="P2")
        place(second, lat="39.000000", lng="69.500000")
        data = api.get(LOCATIONS, HTTP_HOST=env["host"]).data
        bounds = data["bounds"]
        assert bounds["north"] == 39.0
        assert bounds["south"] == 38.56
        assert bounds["east"] == 69.5
        assert bounds["west"] == 68.787

    def test_bounds_and_center_are_null_without_markers(self, api, alpha):
        site = alpha["site"]
        site.map_lat = None
        site.map_lng = None
        site.save(update_fields=["map_lat", "map_lng"])
        profile = alpha["profile"]
        profile.show_location = False
        profile.save(update_fields=["show_location"])
        data = api.get(LOCATIONS, HTTP_HOST=alpha["host"]).data
        assert data["bounds"] is None
        assert data["center"] is None


# --- изолятсияи tenant --------------------------------------------------------


@pytest_urls
class TestIsolation:
    def test_other_tenant_markers_are_invisible(self, api, tenant):
        alpha_env = tenant(name="Alpha", slug="alpha", code="P1")
        beta_env = tenant(name="Beta", slug="beta", code="P2")
        place(beta_env["project"], lat="40.000000", lng="70.000000")

        data = api.get(LOCATIONS, HTTP_HOST=alpha_env["host"]).data
        slugs = {row["slug"] for row in data["projects"]}
        assert slugs == {alpha_env["profile"].public_slug}
        raw = api.get(LOCATIONS, HTTP_HOST=alpha_env["host"]).content.decode()
        assert str(beta_env["profile"].public_id) not in raw
        assert "40.000000" not in raw

    def test_cache_is_not_shared_between_tenants(self, api, tenant):
        alpha_env = tenant(name="Alpha", slug="alpha", code="P1")
        beta_env = tenant(name="Beta", slug="beta", code="P2")
        api.get(LOCATIONS, HTTP_HOST=alpha_env["host"])
        beta = api.get(LOCATIONS, HTTP_HOST=beta_env["host"]).data
        assert beta["projects"][0]["slug"] == beta_env["profile"].public_slug


# --- cache ва буҷети query ----------------------------------------------------


@pytest_urls
class TestCacheAndQueries:
    def test_marker_query_count_is_constant(self, alpha, tenant):
        with CaptureQueriesContext(connection) as small:
            payload_of(alpha)
        assert payload_of(alpha)["counts"]["projects"] == 1

        for code in ("P2", "P3", "P4"):
            extra, _ = make_project(alpha["company"], alpha["owner"], code=code)
            place(extra, lat="38.600000", lng="68.800000")
        with CaptureQueriesContext(connection) as large:
            data = views_locations.build_locations_payload(alpha["company"], alpha["site"], "tg")
        assert data["counts"]["projects"] == 4
        assert len(large) == len(small) == 1

    def test_second_call_is_served_from_cache(self, alpha):
        views_locations.locations_payload(alpha["company"], alpha["site"], "tg")
        with CaptureQueriesContext(connection) as ctx:
            views_locations.locations_payload(alpha["company"], alpha["site"], "tg")
        assert len(ctx) == 0

    def test_cache_is_invalidated_by_project_change(self, alpha):
        first = views_locations.locations_payload(alpha["company"], alpha["site"], "tg")
        assert first["projects"][0]["lat"] == 38.575
        place(alpha["project"], lat="38.900000", lng="68.900000")
        second = views_locations.locations_payload(alpha["company"], alpha["site"], "tg")
        assert second["projects"][0]["lat"] == 38.9

    def test_cache_key_separates_locales(self, alpha):
        tg = views_locations.locations_payload(alpha["company"], alpha["site"], "tg")
        en = views_locations.locations_payload(alpha["company"], alpha["site"], "en")
        assert tg["projects"][0]["title"] != en["projects"][0]["title"]
