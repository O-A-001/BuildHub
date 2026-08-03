"""Phase 4.5 — изолятсияи дутенантии каталоги квартираҳо (12 банди §63).

Ҳар тест ДУ tenant-и воқеиро месозад (``alpha`` ва ``beta``) ва месанҷад, ки
сарҳади оммавӣ ҳеҷ як маълумот, вариант, cache ё токенро байни онҳо намегузаронад.
Ёридиҳандаҳо аз ``test_apartment_catalog_api`` гирифта мешаванд, то ду файл як
хел маълумот созанд ва фарқи фикстура натиҷаро пинҳон накунад.
"""

from __future__ import annotations

from decimal import Decimal

import pytest
from django.core.cache import cache

from apps.properties import public_catalog, public_services
from apps.properties.models import UnitFeatureDefinition, UnitFeatureValue, UnitType
from apps.public_site.models import PublicSiteSettings
from tests.test_apartment_catalog_api import (
    FORBIDDEN_KEYS,
    make_building,
    make_file,
    make_floor,
    make_project,
    make_site,
    make_unit,
    publish_unit,
)

pytestmark = [pytest.mark.django_db, pytest.mark.api]

CATALOG = "/api/public/v1/apartments/"
OPTIONS = "/api/public/v1/apartments/filter-options/"


@pytest.fixture(autouse=True)
def _public_hosts(settings):
    settings.ALLOWED_HOSTS = ["testserver", "localhost", ".localhost"]
    cache.clear()
    yield
    cache.clear()


def build_tenant(make_company, *, name, slug, number, title, price, rooms, type_code, feature_code):
    """Як tenant-и пурра: сайт, лоиҳа, бино, ошёна, навъ, хусусият ва як объект."""
    company, owner, _ = make_company(name=name, slug=slug)
    make_site(company)
    project, project_profile = make_project(company, owner)
    building, building_profile = make_building(company, owner, project)
    floor, floor_profile = make_floor(company, owner, building, number=1)
    unit_type = UnitType.objects.create(
        company=company, code=type_code, name=f"Навъи {name}", category="residential"
    )
    feature = UnitFeatureDefinition.objects.create(
        company=company, code=feature_code, name=f"Хусусияти {name}", is_filterable=True
    )
    unit = make_unit(
        company,
        project,
        building,
        floor,
        number=number,
        unit_type=unit_type,
        rooms=rooms,
        total_area=Decimal("60.00") if rooms == 2 else Decimal("95.00"),
        final_price=price,
        current_price=price,
    )
    UnitFeatureValue.objects.create(company=company, unit=unit, feature=feature, value_boolean=True)
    profile = publish_unit(unit, owner, title=title)
    return {
        "company": company,
        "owner": owner,
        "host": f"{slug}.localhost",
        "project": project,
        "project_profile": project_profile,
        "building": building,
        "building_profile": building_profile,
        "floor": floor,
        "floor_profile": floor_profile,
        "unit": unit,
        "profile": profile,
        "unit_type": unit_type,
        "feature": feature,
    }


@pytest.fixture
def pair(make_company):
    alpha = build_tenant(
        make_company,
        name="Alpha",
        slug="alpha",
        number="101",
        title="Алфа",
        price=Decimal("300000.00"),
        rooms=2,
        type_code="alpha-type",
        feature_code="alpha-feature",
    )
    beta = build_tenant(
        make_company,
        name="Beta",
        slug="beta",
        number="900",
        title="Бета",
        price=Decimal("777000.00"),
        rooms=3,
        type_code="beta-type",
        feature_code="beta-feature",
    )
    cache.clear()
    return alpha, beta


def fetch(api, env, path=CATALOG, query=""):
    response = api.get(f"{path}{query}", HTTP_HOST=env["host"])
    assert response.status_code == 200, response.content
    return response.json()


# --- §63: дувоздаҳ банди изолятсия ------------------------------------------


class TestApartmentCatalogIsolation:
    def test_01_each_tenant_sees_only_its_own_units(self, api, pair):
        alpha, beta = pair
        first = fetch(api, alpha)
        second = fetch(api, beta)
        assert [card["number"] for card in first["results"]] == ["101"]
        assert [card["number"] for card in second["results"]] == ["900"]
        assert first["count"] == second["count"] == 1

    def test_02_identical_public_slugs_resolve_per_tenant(self, api, pair):
        alpha, beta = pair
        # Slug-и оммавӣ дар доираи ЯК ширкат ягона аст, бинобар ин ду tenant
        # метавонанд slug-и якхела дошта бошанд — ва ҳар host бояд сатри ХУДРО
        # диҳад, на сатри ҳамномро.
        assert alpha["building_profile"].public_slug == beta["building_profile"].public_slug
        assert alpha["project_profile"].public_slug == beta["project_profile"].public_slug
        first = fetch(api, alpha, query="?building=building-b1&project=project-p1")
        second = fetch(api, beta, query="?building=building-b1&project=project-p1")
        assert first["results"][0]["title"].startswith("Алфа")
        assert second["results"][0]["title"].startswith("Бета")

    def test_03_parent_filters_of_the_other_tenant_return_nothing(self, api, pair):
        alpha, beta = pair
        foreign_building = beta["building_profile"]
        foreign_building.public_slug = "beta-tower"
        foreign_building.save(update_fields=["public_slug"])
        foreign_floor = beta["floor_profile"]
        foreign_floor.public_identifier = "beta-floor"
        foreign_floor.save(update_fields=["public_identifier"])
        cache.clear()
        assert fetch(api, alpha, query="?building=beta-tower")["count"] == 0
        assert fetch(api, alpha, query="?floor=beta-floor")["count"] == 0
        assert fetch(api, beta, query="?building=beta-tower")["count"] == 1
        assert fetch(api, beta, query="?floor=beta-floor")["count"] == 1

    def test_04_feature_codes_are_tenant_scoped_in_the_allowlist(self, api, pair):
        alpha, beta = pair
        assert fetch(api, alpha, query="?features=alpha-feature")["count"] == 1
        response = api.get(f"{CATALOG}?features=beta-feature", HTTP_HOST=alpha["host"])
        assert response.status_code == 400
        assert (
            response.json()["error"]["details"]["reason"]
            == "APARTMENT_CATALOG_FEATURE_NOT_FILTERABLE"
        )

    def test_05_unit_type_codes_of_the_other_tenant_match_nothing(self, api, pair):
        alpha, beta = pair
        assert fetch(api, alpha, query="?unit_type=alpha-type")["count"] == 1
        assert fetch(api, alpha, query="?unit_type=beta-type")["count"] == 0

    def test_06_filter_options_never_contain_the_other_tenants_values(self, api, pair):
        alpha, beta = pair
        options = fetch(api, alpha, path=OPTIONS)
        assert [row["code"] for row in options["unit_types"]] == ["alpha-type"]
        assert [row["code"] for row in options["features"]] == ["alpha-feature"]
        assert [row["value"] for row in options["rooms"]] == [2]
        assert options["total"] == 1
        beta_options = fetch(api, beta, path=OPTIONS)
        assert [row["code"] for row in beta_options["unit_types"]] == ["beta-type"]
        assert [row["value"] for row in beta_options["rooms"]] == [3]

    def test_07_preview_token_is_bound_to_the_issuing_tenant(self, api, pair):
        alpha, beta = pair
        token, _ttl = public_catalog.issue_preview_token(alpha["company"], actor=alpha["owner"])
        assert (
            api.get(f"{CATALOG}?preview_token={token}", HTTP_HOST=alpha["host"]).status_code == 200
        )
        foreign = api.get(f"{CATALOG}?preview_token={token}", HTTP_HOST=beta["host"])
        assert foreign.status_code == 401
        assert foreign.json()["error"]["code"] == "apartment_preview_invalid"

    def test_08_cache_entries_are_never_shared_between_tenants(self, api, pair):
        alpha, beta = pair
        # Дархостҳо паиҳам ва БЕ тоза кардани cache — калид бояд худаш tenant-ро
        # ҷудо кунад.
        first = fetch(api, alpha)
        second = fetch(api, beta)
        third = fetch(api, alpha)
        assert first["results"][0]["number"] == "101"
        assert second["results"][0]["number"] == "900"
        assert third == first

    def test_09_media_of_another_company_never_gets_a_url(self, api, pair):
        alpha, beta = pair
        foreign_file = make_file(beta["company"], beta["owner"], name="foreign.png")
        profile = alpha["profile"]
        profile.cover_image = foreign_file
        profile.save(update_fields=["cover_image"])
        cache.clear()
        card = fetch(api, alpha)["results"][0]
        assert card["image"] is None

    def test_10_price_and_area_bounds_do_not_mix(self, api, pair):
        alpha, beta = pair
        alpha_options = fetch(api, alpha, path=OPTIONS)
        beta_options = fetch(api, beta, path=OPTIONS)
        assert alpha_options["price"]["min"] == alpha_options["price"]["max"] == "300000.00"
        assert beta_options["price"]["min"] == beta_options["price"]["max"] == "777000.00"
        assert alpha_options["area"]["max"] == "60.00"
        assert beta_options["area"]["max"] == "95.00"

    def test_11_unpublishing_in_one_tenant_does_not_touch_the_other(self, api, pair):
        alpha, beta = pair
        assert fetch(api, alpha)["count"] == 1
        assert fetch(api, beta)["count"] == 1
        profile = alpha["profile"]
        public_services.unpublish_unit(
            profile, expected_version=profile.row_version, actor=alpha["owner"]
        )
        assert fetch(api, alpha)["count"] == 0
        assert fetch(api, beta)["count"] == 1

    def test_12_no_internal_field_or_identifier_leaks_in_either_tenant(self, api, pair):
        alpha, beta = pair
        for env, other in ((alpha, beta), (beta, alpha)):
            payload = fetch(api, env)
            raw = api.get(CATALOG, HTTP_HOST=env["host"]).content.decode()
            for card in payload["results"]:
                assert set(card) == set(public_catalog.CARD_FIELDS)
                assert [key for key in FORBIDDEN_KEYS if key in card] == []
            assert str(other["company"].pk) not in raw
            assert str(other["unit"].pk) not in raw
            assert str(env["unit"].pk) not in raw
            assert str(env["profile"].pk) not in raw
            assert other["unit"].number not in raw


# --- Ҳимояи иловагии сарҳад -------------------------------------------------


class TestBoundaryHardening:
    def test_suspended_company_hides_the_catalog_of_that_tenant_only(self, api, pair):
        alpha, beta = pair
        alpha["company"].status = "suspended"
        alpha["company"].save(update_fields=["status"])
        cache.clear()
        blocked = api.get(CATALOG, HTTP_HOST=alpha["host"])
        assert blocked.status_code == 404
        assert blocked.json()["error"]["code"] == "company_suspended"
        assert fetch(api, beta)["count"] == 1

    def test_path_slug_header_resolves_the_same_tenant_as_the_subdomain(self, api, pair):
        alpha, beta = pair
        by_header = api.get(CATALOG, HTTP_HOST="localhost", HTTP_X_PUBLIC_SITE_SLUG="beta")
        assert by_header.status_code == 200
        assert by_header.json()["results"][0]["number"] == "900"

    def test_disabled_feature_flag_is_per_tenant(self, api, pair):
        alpha, beta = pair
        site = PublicSiteSettings.objects.get(company=alpha["company"])
        site.feature_apartments = False
        site.save(update_fields=["feature_apartments"])
        cache.clear()
        assert api.get(CATALOG, HTTP_HOST=alpha["host"]).status_code == 404
        assert fetch(api, beta)["count"] == 1
