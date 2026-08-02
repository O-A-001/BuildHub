"""Phase 4.5 — API-и каталоги оммавии квартираҳо: филтр, тартиб, саҳифа, cache.

Ин файл ТАНҲО сарҳади оммавии ``/api/public/v1/apartments/`` ва
``/api/public/v1/apartments/filter-options/``-ро месанҷад. Изолятсияи
дутенантӣ дар ``test_apartment_catalog_isolation.py`` аст, домени publication
дар ``test_unit_public_profile.py``.
"""

from __future__ import annotations

from datetime import date
from decimal import Decimal

import pytest
from django.core.cache import cache
from django.db import connection
from django.test.utils import CaptureQueriesContext

from apps.files.models import FileObject
from apps.projects import public_services as project_public_services
from apps.projects.models import Project, ProjectPublicTranslation
from apps.properties import public_catalog, public_services
from apps.properties.models import (
    Building,
    BuildingPublicTranslation,
    FinishingType,
    Floor,
    FloorPublicTranslation,
    Unit,
    UnitFeatureDefinition,
    UnitFeatureValue,
    UnitPublicProfile,
    UnitPublicTranslation,
    UnitType,
    ViewType,
)
from apps.public_site import services as site_services
from apps.public_site.models import PublicSiteSettings

pytestmark = [pytest.mark.django_db, pytest.mark.api]

CATALOG = "/api/public/v1/apartments/"
OPTIONS = "/api/public/v1/apartments/filter-options/"
HOST = "alpha.localhost"

#: Майдонҳое, ки ҲЕҶ ГОҲ ба сарҳади оммавӣ намебароянд (§47-и супориш).
FORBIDDEN_KEYS = (
    "id",
    "unit",
    "unit_id",
    "company",
    "company_id",
    "project_id",
    "building_id",
    "floor_id",
    "code",
    "label",
    "internal_code",
    "cadastral_number",
    "external_reference",
    "sales_note",
    "blocked_reason",
    "price_note",
    "price_locked_until",
    "reservation_expires_at",
    "availability_date",
    "base_price",
    "current_price",
    "final_price",
    "discount_type",
    "discount_value",
    "discount_amount",
    "discount_percent",
    "weighted_area",
    "pricing_area_type",
    "position",
    "sort_order",
    "row_version",
    "published_snapshot",
    "published_by",
    "published_at",
    "is_public",
    "publication_status",
    "display_order",
    "customer",
    "agent",
    "reservation",
    "notes",
    "condition",
)


@pytest.fixture(autouse=True)
def _public_hosts(settings):
    settings.ALLOWED_HOSTS = ["testserver", "localhost", ".localhost"]
    cache.clear()
    yield
    cache.clear()


# --- ёридиҳандаҳо -----------------------------------------------------------


def make_site(company, *, apartments=True):
    site = site_services.ensure_site_settings(company)
    site.subdomain = company.slug
    site.path_slug = company.slug
    site.status = PublicSiteSettings.Status.PUBLISHED
    site.is_enabled = True
    site.site_name = company.name
    site.seo_description = "Public apartments"
    site.feature_projects = True
    site.feature_apartments = apartments
    site.default_locale = "tg"
    site.save()
    return site


def make_file(company, owner, *, name="cover.png", content_type="image/png", private=False):
    return FileObject.objects.create(
        company=company,
        uploaded_by=owner,
        category="public-units",
        original_filename=name,
        object_key=f"companies/{company.pk}/public-units/{name}",
        bucket="test",
        content_type=content_type,
        size=128,
        status=FileObject.Status.READY,
        is_private=private,
    )


def make_project(company, owner, *, code="P1"):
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
    for locale in ("tg", "ru", "en"):
        ProjectPublicTranslation.objects.create(
            profile=profile,
            locale=locale,
            title=f"Лоиҳа {code} {locale}",
            short_description=f"Short {locale}",
            full_description=f"Full {locale}",
        )
    profile = project_public_services.publish_profile(
        profile, expected_version=profile.row_version, actor=owner
    )
    return project, profile


def make_building(company, owner, project, *, code="B1"):
    building = Building.objects.create(
        company=company,
        project=project,
        name=f"Internal {code}",
        code=code,
        status=Building.Status.UNDER_CONSTRUCTION,
        floors_above_ground=5,
        address="Rudaki 1",
        is_active=True,
    )
    profile = public_services.ensure_profile(building)
    profile.public_slug = f"building-{code.lower()}"
    profile.cover_image = make_file(company, owner, name=f"{code.lower()}-hero.png")
    profile.save()
    for locale in ("tg", "ru", "en"):
        BuildingPublicTranslation.objects.create(
            profile=profile,
            locale=locale,
            title=f"Бино {code} {locale}",
            short_description=f"Short {locale}",
        )
    profile = public_services.publish_profile(
        profile, expected_version=profile.row_version, actor=owner
    )
    return building, profile


def make_floor(company, owner, building, *, number=1):
    floor = Floor.objects.create(
        company=company,
        building=building,
        number=number,
        label=f"Internal floor {number}",
        floor_type=Floor.FloorType.RESIDENTIAL,
        is_active=True,
    )
    profile = public_services.ensure_floor_profile(floor)
    for locale in ("tg", "ru", "en"):
        FloorPublicTranslation.objects.create(
            profile=profile,
            locale=locale,
            public_label=f"Ошёна {number} {locale}",
        )
    profile = public_services.publish_floor_profile(
        profile, expected_version=profile.row_version, actor=owner
    )
    return floor, profile


def make_unit(company, project, building, floor=None, *, number="101", **kwargs):
    values: dict = {
        "status": Unit.Status.AVAILABLE,
        "is_active": True,
        "rooms": 2,
        "bedrooms": 1,
        "bathrooms": 1,
        "balconies_count": 1,
        "total_area": Decimal("60.00"),
        "living_area": Decimal("40.00"),
        "kitchen_area": Decimal("10.00"),
        "currency": "TJS",
        "price_per_m2": Decimal("5000.00"),
        "final_price": Decimal("300000.00"),
        "current_price": Decimal("300000.00"),
    }
    values.update(kwargs)
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        floor=floor,
        floor_number=floor.number if floor is not None else None,
        number=number,
        **values,
    )


def publish_unit(unit, owner, *, title="Квартира", locales=("tg", "ru", "en"), **flags):
    """Профили оммавии объектро месозад, танзим ва НАШР мекунад."""
    profile = public_services.ensure_unit_profile(unit)
    if flags:
        for key, value in flags.items():
            setattr(profile, key, value)
        profile.save()
    for locale in locales:
        UnitPublicTranslation.objects.create(
            profile=profile,
            locale=locale,
            public_title=f"{title} {locale}",
            short_description=f"Тавсифи {locale}",
        )
    profile.refresh_from_db()
    return public_services.publish_unit(profile, expected_version=profile.row_version, actor=owner)


def make_draft_profile(unit, *, title="Draft"):
    profile = public_services.ensure_unit_profile(unit)
    for locale in ("tg", "ru", "en"):
        UnitPublicTranslation.objects.create(
            profile=profile,
            locale=locale,
            public_title=f"{title} {locale}",
            short_description="",
        )
    return public_services.ensure_unit_profile(unit)


@pytest.fixture
def tenant(make_company):
    """Ширкати нашршуда бо лоиҳа, бино ва се ошёна."""

    def _make(name="Alpha", slug="alpha", *, apartments=True):
        company, owner, _ = make_company(name=name, slug=slug)
        make_site(company, apartments=apartments)
        project, project_profile = make_project(company, owner)
        building, building_profile = make_building(company, owner, project)
        floors = [make_floor(company, owner, building, number=n) for n in (1, 2, 3)]
        return {
            "company": company,
            "owner": owner,
            "project": project,
            "project_profile": project_profile,
            "building": building,
            "building_profile": building_profile,
            "floors": floors,
        }

    return _make


@pytest.fixture
def catalog(tenant):
    """Маҷмӯи маълумоти асосии каталог (панҷ объекти нашршуда + шӯришҳо)."""
    env = tenant()
    company, owner = env["company"], env["owner"]
    project, building = env["project"], env["building"]
    floors = env["floors"]

    two_room = UnitType.objects.create(
        company=company, code="2k", name="Ду ҳуҷра", category=UnitType.Category.RESIDENTIAL
    )
    three_room = UnitType.objects.create(
        company=company, code="3k", name="Се ҳуҷра", category=UnitType.Category.RESIDENTIAL
    )
    balcony = UnitFeatureDefinition.objects.create(
        company=company, code="balcony", name="Балкон", is_filterable=True, is_active=True
    )
    internal = UnitFeatureDefinition.objects.create(
        company=company,
        code="internal-key",
        name="Калиди дохилӣ",
        is_filterable=False,
        is_active=True,
    )

    units = {}
    units["a"] = make_unit(
        company,
        project,
        building,
        floors[0][0],
        number="101",
        unit_type=two_room,
        rooms=2,
        bedrooms=1,
        total_area=Decimal("60.00"),
        final_price=Decimal("300000.00"),
        current_price=Decimal("300000.00"),
        finishing_type=FinishingType.FINISHED,
        orientation="north",
        view_type=ViewType.PARK,
        availability_date=date(2026, 9, 1),
    )
    units["b"] = make_unit(
        company,
        project,
        building,
        floors[1][0],
        number="202",
        unit_type=three_room,
        rooms=3,
        bedrooms=2,
        total_area=Decimal("90.00"),
        final_price=Decimal("600000.00"),
        current_price=Decimal("600000.00"),
        finishing_type=FinishingType.TURNKEY,
        orientation="south",
        view_type=ViewType.CITY,
        status=Unit.Status.RESERVED,
    )
    units["c"] = make_unit(
        company,
        project,
        building,
        floors[2][0],
        number="303",
        unit_type=two_room,
        rooms=1,
        bedrooms=1,
        total_area=Decimal("40.00"),
        final_price=Decimal("150000.00"),
        current_price=Decimal("150000.00"),
        finishing_type=FinishingType.ROUGH,
        orientation="north",
        status=Unit.Status.SOLD,
    )
    units["d"] = make_unit(
        company,
        project,
        building,
        floors[2][0],
        number="404",
        rooms=4,
        bedrooms=3,
        total_area=Decimal("120.00"),
        final_price=Decimal("900000.00"),
        current_price=Decimal("900000.00"),
        orientation="east",
        status=Unit.Status.BLOCKED,
    )
    units["e"] = make_unit(
        company,
        project,
        building,
        floors[0][0],
        number="105",
        rooms=2,
        bedrooms=1,
        total_area=Decimal("70.00"),
        final_price=Decimal("400000.00"),
        current_price=Decimal("400000.00"),
        orientation="west",
    )

    UnitFeatureValue.objects.create(
        company=company, unit=units["a"], feature=balcony, value_boolean=True
    )
    UnitFeatureValue.objects.create(
        company=company, unit=units["b"], feature=balcony, value_boolean=False
    )
    UnitFeatureValue.objects.create(
        company=company, unit=units["a"], feature=internal, value_boolean=True
    )

    profiles = {
        "a": publish_unit(units["a"], owner, title="Алфа", display_order=1),
        "b": publish_unit(units["b"], owner, title="Бета", display_order=2),
        "c": publish_unit(units["c"], owner, title="Гамма", display_order=3, is_featured=True),
        "d": publish_unit(units["d"], owner, title="Делта", display_order=4),
        "e": publish_unit(units["e"], owner, title="Эпсилон", display_order=5, show_price=False),
    }
    env["units"] = units
    env["profiles"] = profiles
    env["types"] = {"2k": two_room, "3k": three_room}
    env["features"] = {"balcony": balcony, "internal": internal}
    cache.clear()
    return env


def get_catalog(api, query="", *, host=HOST, expect=200):
    response = api.get(f"{CATALOG}{query}", HTTP_HOST=host)
    assert response.status_code == expect, response.content
    return response.json()


def slugs(payload):
    return [row["slug"] for row in payload["results"]]


def titles(payload):
    return [row["title"] for row in payload["results"]]


# --- §46/§47: шакли ҷавоб ва allowlist --------------------------------------


class TestCatalogShape:
    def test_envelope_keys_are_exactly_the_contract(self, api, catalog):
        payload = get_catalog(api)
        assert set(payload) == {
            "count",
            "page",
            "page_size",
            "total_pages",
            "next",
            "previous",
            "filters",
            "sort",
            "view",
            "results",
        }

    def test_documented_parameters_match_the_contract_list(self):
        """Ҳуҷҷати OpenAPI ва рӯйхати қарордод набояд аз ҳам ҷудо шаванд."""
        from apps.properties import public_views

        names = [parameter.name for parameter in public_views._APARTMENT_PARAMETERS]
        assert names == [*public_catalog.QUERY_PARAMS, "preview_token"]

    def test_card_keys_equal_the_allowlist_exactly(self, api, catalog):
        payload = get_catalog(api)
        assert payload["results"], "каталог бояд натиҷа диҳад"
        for card in payload["results"]:
            assert set(card) == set(public_catalog.CARD_FIELDS)

    def test_allowlist_pairs_every_raw_enum_with_a_label(self):
        """Ҳар рамзи хоми enum ҷуфти ``*_label``-и худро дорад.

        Пеш аз ин корт танҳо ``finishing``/``orientation``-и ХОМ медод ва UI
        маҷбур мешуд рӯйхати худии тарҷумаро нигоҳ дорад — ду манбаи ҳақиқат,
        ки ногузир аз ҳам ҷудо мешуданд.
        """
        fields = set(public_catalog.CARD_FIELDS)
        assert {"finishing", "finishing_label", "orientation", "orientation_label"} <= fields

    def test_enum_labels_are_localized_and_null_when_empty(self, api, catalog):
        payload = get_catalog(api, "?locale=ru")
        finished = next(row for row in payload["results"] if row["finishing"] == "finished")
        assert finished["finishing_label"] == "С отделкой"
        assert finished["orientation_label"] == "Север"
        blank = next(row for row in payload["results"] if row["finishing"] == "")
        assert blank["finishing_label"] is None

    def test_no_forbidden_internal_key_is_present(self, api, catalog):
        payload = get_catalog(api)
        for card in payload["results"]:
            leaked = [key for key in FORBIDDEN_KEYS if key in card]
            assert leaked == [], leaked

    def test_no_internal_identifier_value_leaks_into_the_body(self, api, catalog):
        raw = api.get(CATALOG, HTTP_HOST=HOST).content.decode()
        for unit in catalog["units"].values():
            assert str(unit.pk) not in raw
        for profile in catalog["profiles"].values():
            assert str(profile.pk) not in raw
        assert str(catalog["company"].pk) not in raw

    def test_public_id_and_slug_are_the_only_identifiers(self, api, catalog):
        payload = get_catalog(api)
        card = payload["results"][0]
        assert card["public_id"] and card["slug"]
        assert card["detail_path"] == f"/tg/apartments/{card['slug']}"

    def test_money_and_area_are_decimal_strings_never_floats(self, api, catalog):
        payload = get_catalog(api, "?sort=price_asc")
        priced = [row for row in payload["results"] if row["price"] is not None]
        assert priced
        for card in priced:
            assert isinstance(card["price"], str)
            assert Decimal(card["price"]) == Decimal(card["price"]).quantize(Decimal("0.01"))
        sized = [row for row in payload["results"] if row["total_area"] is not None]
        assert sized
        for card in sized:
            assert isinstance(card["total_area"], str)

    def test_internal_note_and_blocked_reason_never_appear(self, api, catalog):
        unit = catalog["units"]["d"]
        unit.blocked_reason = "МУШТАРИИ VIP интизор аст"
        unit.sales_note = "Тахфифи дохилӣ 12%"
        unit.save(update_fields=["blocked_reason", "sales_note"])
        cache.clear()
        raw = api.get(CATALOG, HTTP_HOST=HOST).content.decode()
        assert "VIP" not in raw
        assert "Тахфифи дохилӣ" not in raw

    def test_features_expose_only_filterable_definitions(self, api, catalog):
        payload = get_catalog(api)
        card = next(row for row in payload["results"] if row["slug"].startswith("b1-101"))
        codes = {feature["code"] for feature in card["features"]}
        assert codes == {"balcony"}

    def test_boolean_feature_that_is_false_is_not_listed(self, api, catalog):
        payload = get_catalog(api)
        card = next(row for row in payload["results"] if row["slug"].startswith("b1-202"))
        assert card["features"] == []

    def test_parent_blocks_use_public_slugs_only(self, api, catalog):
        card = get_catalog(api)["results"][0]
        assert card["project"]["slug"] == "project-p1"
        assert card["building"]["slug"] == "building-b1"
        assert set(card["project"]) == {"slug", "title"}
        assert set(card["floor"]) == {"identifier", "label", "number"}


# --- §5: қоидаҳои волидайн --------------------------------------------------


class TestParentPublicationRules:
    def test_only_published_profiles_are_listed(self, api, catalog):
        extra = make_unit(
            catalog["company"],
            catalog["project"],
            catalog["building"],
            catalog["floors"][0][0],
            number="999",
        )
        make_draft_profile(extra)
        cache.clear()
        payload = get_catalog(api)
        assert all(card["number"] != "999" for card in payload["results"])
        assert payload["count"] == 5

    def test_unpublished_unit_disappears_immediately(self, api, catalog):
        profile = catalog["profiles"]["a"]
        assert get_catalog(api)["count"] == 5
        public_services.unpublish_unit(
            profile, expected_version=profile.row_version, actor=catalog["owner"]
        )
        assert get_catalog(api)["count"] == 4

    def test_unpublishing_the_building_removes_all_its_units(self, api, catalog):
        profile = catalog["building_profile"]
        public_services.unpublish_profile(
            profile, expected_version=profile.row_version, actor=catalog["owner"]
        )
        assert get_catalog(api)["count"] == 0

    def test_unpublishing_the_project_removes_all_its_units(self, api, catalog):
        profile = catalog["project_profile"]
        project_public_services.unpublish_profile(
            profile, expected_version=profile.row_version, actor=catalog["owner"]
        )
        assert get_catalog(api)["count"] == 0

    def test_hiding_a_floor_removes_only_that_floors_units(self, api, catalog):
        floor_profile = catalog["floors"][0][1]
        public_services.unpublish_floor_profile(
            floor_profile, expected_version=floor_profile.row_version, actor=catalog["owner"]
        )
        payload = get_catalog(api)
        assert payload["count"] == 3
        assert all(card["floor"]["number"] != 1 for card in payload["results"])

    def test_archived_project_removes_units(self, api, catalog):
        catalog["project"].status = Project.Status.ARCHIVED
        catalog["project"].save(update_fields=["status"])
        cache.clear()
        assert get_catalog(api)["count"] == 0

    def test_archived_building_removes_units(self, api, catalog):
        catalog["building"].status = Building.Status.ARCHIVED
        catalog["building"].save(update_fields=["status"])
        cache.clear()
        assert get_catalog(api)["count"] == 0

    def test_soft_deleted_unit_disappears(self, api, catalog):
        from django.utils import timezone

        unit = catalog["units"]["a"]
        unit.deleted_at = timezone.now()
        unit.save(update_fields=["deleted_at"])
        cache.clear()
        assert get_catalog(api)["count"] == 4

    def test_inactive_unit_disappears(self, api, catalog):
        unit = catalog["units"]["a"]
        unit.is_active = False
        unit.save(update_fields=["is_active"])
        cache.clear()
        assert get_catalog(api)["count"] == 4

    @pytest.mark.parametrize(
        "status", [Unit.Status.DRAFT, Unit.Status.CANCELLED, Unit.Status.ARCHIVED]
    )
    def test_excluded_statuses_leave_the_catalog(self, api, catalog, status):
        unit = catalog["units"]["a"]
        unit.status = status
        unit.save(update_fields=["status"])
        cache.clear()
        assert get_catalog(api)["count"] == 4

    def test_zero_price_removes_the_unit_from_the_catalog(self, api, catalog):
        unit = catalog["units"]["a"]
        unit.final_price = Decimal("0.00")
        unit.current_price = Decimal("0.00")
        unit.base_price = None
        unit.save(update_fields=["final_price", "current_price", "base_price"])
        cache.clear()
        assert get_catalog(api)["count"] == 4

    def test_unit_without_any_price_stays_but_shows_the_on_request_key(self, api, catalog):
        unit = catalog["units"]["a"]
        unit.final_price = None
        unit.current_price = None
        unit.base_price = None
        unit.save(update_fields=["final_price", "current_price", "base_price"])
        cache.clear()
        card = next(row for row in get_catalog(api)["results"] if row["number"] == "101")
        assert card["price"] is None
        assert card["price_display"] == public_services.UNIT_PRICE_ON_REQUEST_KEY

    def test_catalog_is_404_when_the_feature_flag_is_off(self, api, catalog):
        site = PublicSiteSettings.objects.get(company=catalog["company"])
        site.feature_apartments = False
        site.save(update_fields=["feature_apartments"])
        cache.clear()
        response = api.get(CATALOG, HTTP_HOST=HOST)
        assert response.status_code == 404
        assert response.json()["error"]["code"] == "apartment_not_public"

    def test_unpublished_site_is_404(self, api, catalog):
        site = PublicSiteSettings.objects.get(company=catalog["company"])
        site.status = PublicSiteSettings.Status.DRAFT
        site.save(update_fields=["status"])
        cache.clear()
        response = api.get(CATALOG, HTTP_HOST=HOST)
        assert response.status_code == 404
        assert response.json()["error"]["code"] == "site_not_published"

    def test_unknown_host_is_404(self, api, catalog):
        response = api.get(CATALOG, HTTP_HOST="nobody.localhost")
        assert response.status_code == 404
        assert response.json()["error"]["code"] == "tenant_not_found"


# --- §6: филтрҳо ------------------------------------------------------------


class TestFilters:
    def test_unknown_query_parameters_are_ignored_silently(self, api, catalog):
        payload = get_catalog(api, "?utm_source=google&fbclid=xyz&nonsense=1")
        assert payload["count"] == 5

    def test_search_matches_the_public_title(self, api, catalog):
        payload = get_catalog(api, "?search=Бета")
        assert payload["count"] == 1
        assert payload["results"][0]["number"] == "202"

    def test_search_matches_the_short_description(self, api, catalog):
        payload = get_catalog(api, "?search=Тавсифи tg")
        assert payload["count"] == 5

    def test_search_matches_the_unit_number(self, api, catalog):
        payload = get_catalog(api, "?search=303")
        assert payload["count"] == 1
        assert payload["results"][0]["number"] == "303"

    def test_search_does_not_match_hidden_unit_numbers(self, api, catalog):
        profile = catalog["profiles"]["a"]
        profile.show_unit_number = False
        profile.save(update_fields=["show_unit_number"])
        cache.clear()
        assert get_catalog(api, "?search=101")["count"] == 0

    def test_search_is_case_insensitive_and_returns_nothing_for_garbage(self, api, catalog):
        # ASCII қасдан: SQLite ``LIKE``-и бе ICU ҳарфи кириллиро case-insensitive
        # намекунад, бинобар ин санҷиши регистр бояд ба база вобаста набошад.
        assert get_catalog(api, "?search=TG")["count"] == 5
        assert get_catalog(api, "?search=zzzzzz")["count"] == 0

    def test_project_filter_uses_the_public_slug(self, api, catalog):
        assert get_catalog(api, "?project=project-p1")["count"] == 5
        assert get_catalog(api, "?project=project-nope")["count"] == 0

    def test_building_filter_uses_the_public_slug(self, api, catalog):
        assert get_catalog(api, "?building=building-b1")["count"] == 5
        assert get_catalog(api, "?building=building-x")["count"] == 0

    def test_floor_filter_uses_the_public_identifier(self, api, catalog):
        identifier = catalog["floors"][0][1].public_identifier
        payload = get_catalog(api, f"?floor={identifier}")
        assert payload["count"] == 2
        assert {card["number"] for card in payload["results"]} == {"101", "105"}

    def test_unit_type_filter_accepts_several_codes(self, api, catalog):
        assert get_catalog(api, "?unit_type=2k")["count"] == 2
        assert get_catalog(api, "?unit_type=2k,3k")["count"] == 3

    def test_rooms_filter_exact_values(self, api, catalog):
        assert get_catalog(api, "?rooms=2")["count"] == 2
        assert get_catalog(api, "?rooms=1,3")["count"] == 2

    def test_rooms_filter_supports_the_open_ended_form(self, api, catalog):
        payload = get_catalog(api, "?rooms=3%2B")
        assert {card["rooms"] for card in payload["results"]} == {3, 4}

    def test_bedrooms_filter(self, api, catalog):
        assert get_catalog(api, "?bedrooms=1")["count"] == 3
        assert get_catalog(api, "?bedrooms=2%2B")["count"] == 2

    def test_area_range_filter(self, api, catalog):
        assert get_catalog(api, "?min_area=70")["count"] == 3
        assert get_catalog(api, "?max_area=60")["count"] == 2
        assert get_catalog(api, "?min_area=60&max_area=90")["count"] == 3

    def test_price_range_filter(self, api, catalog):
        assert get_catalog(api, "?min_price=300000")["count"] == 3
        assert get_catalog(api, "?max_price=300000")["count"] == 2
        assert get_catalog(api, "?min_price=200000&max_price=650000")["count"] == 2

    def test_price_filter_never_matches_a_hidden_price(self, api, catalog):
        payload = get_catalog(api, "?min_price=0.01&max_price=9999999")
        assert "105" not in {card["number"] for card in payload["results"]}

    def test_currency_filter(self, api, catalog):
        assert get_catalog(api, "?currency=TJS")["count"] == 5
        assert get_catalog(api, "?currency=usd")["count"] == 0

    def test_price_filter_requires_currency_when_the_tenant_is_multi_currency(self, api, catalog):
        unit = catalog["units"]["b"]
        unit.currency = "USD"
        unit.save(update_fields=["currency"])
        cache.clear()
        response = api.get(f"{CATALOG}?min_price=100", HTTP_HOST=HOST)
        assert response.status_code == 400
        body = response.json()["error"]
        assert body["code"] == "apartment_catalog_invalid_filter"
        assert body["details"]["reason"] == "APARTMENT_CATALOG_CURRENCY_REQUIRED"
        assert get_catalog(api, "?min_price=100&currency=USD")["count"] == 1

    def test_status_filter_maps_public_statuses(self, api, catalog):
        assert get_catalog(api, "?status=available")["count"] == 2
        assert get_catalog(api, "?status=reserved")["count"] == 1
        assert get_catalog(api, "?status=sold")["count"] == 1
        assert get_catalog(api, "?status=not_available")["count"] == 1

    def test_status_filter_accepts_several_values(self, api, catalog):
        assert get_catalog(api, "?status=sold,reserved")["count"] == 2

    def test_active_reservation_moves_an_available_unit_to_reserved(self, api, catalog):
        from apps.crm.models import CRMContact
        from apps.reservations.models import Reservation

        contact = CRMContact.objects.create(
            company=catalog["company"],
            display_name="Муштарии санҷишӣ",
            first_name="Test",
            last_name="Contact",
        )
        Reservation.objects.create(
            company=catalog["company"],
            unit=catalog["units"]["a"],
            contact=contact,
            reservation_number="RES-CAT-1",
            status=Reservation.Status.ACTIVE,
            currency="TJS",
        )
        cache.clear()
        payload = get_catalog(api, "?status=reserved")
        assert {card["number"] for card in payload["results"]} == {"101", "202"}

    def test_finishing_filter(self, api, catalog):
        assert get_catalog(api, "?finishing=finished")["count"] == 1
        assert get_catalog(api, "?finishing=finished,turnkey")["count"] == 2

    def test_orientation_filter(self, api, catalog):
        assert get_catalog(api, "?orientation=north")["count"] == 2
        assert get_catalog(api, "?orientation=north,south")["count"] == 3

    def test_features_filter_uses_the_allowlist(self, api, catalog):
        payload = get_catalog(api, "?features=balcony")
        assert payload["count"] == 1
        assert payload["results"][0]["number"] == "101"

    def test_features_filter_rejects_a_non_filterable_code(self, api, catalog):
        response = api.get(f"{CATALOG}?features=internal-key", HTTP_HOST=HOST)
        assert response.status_code == 400
        assert (
            response.json()["error"]["details"]["reason"]
            == "APARTMENT_CATALOG_FEATURE_NOT_FILTERABLE"
        )

    def test_features_filter_rejects_an_unknown_code(self, api, catalog):
        response = api.get(f"{CATALOG}?features=teleporter", HTTP_HOST=HOST)
        assert response.status_code == 400

    def test_available_from_filter(self, api, catalog):
        assert get_catalog(api, "?available_from=2026-08-01")["count"] == 4
        assert get_catalog(api, "?available_from=2026-09-01")["count"] == 5

    def test_filters_combine_with_and_semantics(self, api, catalog):
        payload = get_catalog(api, "?rooms=2&min_area=65&status=available")
        assert payload["count"] == 1
        assert payload["results"][0]["number"] == "105"

    def test_combination_that_matches_nothing_returns_an_empty_page(self, api, catalog):
        payload = get_catalog(api, "?rooms=1&min_area=200")
        assert payload["count"] == 0
        assert payload["results"] == []
        assert payload["total_pages"] == 1
        assert payload["next"] is None

    def test_applied_filters_are_echoed_in_canonical_form(self, api, catalog):
        payload = get_catalog(api, "?rooms=3,1&status=sold&min_price=100.5")
        assert payload["filters"]["rooms"] == ["1", "3"]
        assert payload["filters"]["status"] == ["sold"]
        assert payload["filters"]["min_price"] == "100.5"
        assert payload["filters"]["search"] == ""


# --- Хатоҳои филтр ----------------------------------------------------------


class TestFilterErrors:
    @pytest.mark.parametrize(
        "query",
        [
            "?min_area=abc",
            "?max_area=-1",
            "?min_price=-5",
            "?min_area=90&max_area=10",
            "?min_price=900&max_price=100",
            "?min_area=999999999",
            "?rooms=abc",
            "?rooms=999",
            "?bedrooms=x%2B",
            "?available_from=32-13-2026",
            "?status=teleported",
            "?finishing=marble",
            "?currency=T",
            "?currency=1234",
            "?view=matrix",
            "?page=0",
            "?page=abc",
            "?page_size=7",
            "?page_size=500",
        ],
    )
    def test_invalid_filter_returns_a_stable_error(self, api, catalog, query):
        response = api.get(f"{CATALOG}{query}", HTTP_HOST=HOST)
        assert response.status_code == 400, query
        body = response.json()["error"]
        assert body["code"] == "apartment_catalog_invalid_filter"
        assert body["details"]["field"]
        assert body["details"]["reason"]

    def test_too_many_values_in_one_filter_is_rejected(self, api, catalog):
        query = ",".join(str(index) for index in range(1, 40))
        response = api.get(f"{CATALOG}?rooms={query}", HTTP_HOST=HOST)
        assert response.status_code == 400
        assert response.json()["error"]["details"]["reason"] == "APARTMENT_CATALOG_TOO_MANY_VALUES"

    def test_invalid_sort_has_its_own_code(self, api, catalog):
        response = api.get(f"{CATALOG}?sort=price", HTTP_HOST=HOST)
        assert response.status_code == 400
        body = response.json()["error"]
        assert body["code"] == "apartment_catalog_invalid_sort"
        assert set(body["details"]["allowed"]) == set(public_catalog.SORTS)

    def test_sql_like_input_is_treated_as_plain_text(self, api, catalog):
        payload = get_catalog(api, "?search=%27%3B+DROP+TABLE+properties_unit%3B+--")
        assert payload["count"] == 0
        assert Unit.objects.exists()

    def test_orientation_injection_attempt_matches_nothing(self, api, catalog):
        assert get_catalog(api, "?orientation=north%27+OR+1%3D1")["count"] == 0


# --- §6: тартиб -------------------------------------------------------------


class TestSorting:
    def test_default_sort_is_featured(self, api, catalog):
        payload = get_catalog(api)
        assert payload["sort"] == "featured"
        assert payload["results"][0]["number"] == "303"

    def test_price_ascending(self, api, catalog):
        payload = get_catalog(api, "?sort=price_asc")
        prices = [row["price"] for row in payload["results"] if row["price"]]
        assert prices == sorted(prices, key=Decimal)

    def test_price_descending(self, api, catalog):
        payload = get_catalog(api, "?sort=price_desc")
        prices = [row["price"] for row in payload["results"] if row["price"]]
        assert prices == sorted(prices, key=Decimal, reverse=True)

    def test_null_price_is_last_in_both_directions(self, api, catalog):
        for sort in ("price_asc", "price_desc"):
            payload = get_catalog(api, f"?sort={sort}")
            assert payload["results"][-1]["number"] == "105", sort

    def test_area_ascending_and_descending(self, api, catalog):
        ascending = [row["total_area"] for row in get_catalog(api, "?sort=area_asc")["results"]]
        descending = [row["total_area"] for row in get_catalog(api, "?sort=area_desc")["results"]]
        assert ascending == sorted(ascending, key=Decimal)
        assert descending == list(reversed(ascending))

    def test_null_area_is_last_in_both_directions(self, api, catalog):
        profile = catalog["profiles"]["a"]
        profile.show_area = False
        profile.save(update_fields=["show_area"])
        cache.clear()
        for sort in ("area_asc", "area_desc"):
            assert get_catalog(api, f"?sort={sort}")["results"][-1]["number"] == "101", sort

    def test_floor_ascending_and_descending(self, api, catalog):
        ascending = [
            row["floor"]["number"] for row in get_catalog(api, "?sort=floor_asc")["results"]
        ]
        descending = [
            row["floor"]["number"] for row in get_catalog(api, "?sort=floor_desc")["results"]
        ]
        assert ascending == sorted(ascending)
        assert descending == sorted(descending, reverse=True)

    def test_rooms_ascending_and_descending(self, api, catalog):
        ascending = [row["rooms"] for row in get_catalog(api, "?sort=rooms_asc")["results"]]
        descending = [row["rooms"] for row in get_catalog(api, "?sort=rooms_desc")["results"]]
        assert ascending == sorted(ascending)
        assert descending == sorted(descending, reverse=True)

    def test_newest_sorts_by_publication_time(self, api, catalog):
        payload = get_catalog(api, "?sort=newest")
        assert payload["results"][0]["number"] == "105"

    def test_availability_sort_puts_available_first_and_unavailable_last(self, api, catalog):
        payload = get_catalog(api, "?sort=availability")
        order = [row["status"] for row in payload["results"]]
        assert order[0] == "available"
        assert order[-1] == "not_available"

    def test_tie_breaker_is_display_order_then_public_id(self, api, catalog):
        for key in ("a", "b", "c", "d", "e"):
            profile = catalog["profiles"][key]
            profile.is_featured = False
            profile.save(update_fields=["is_featured"])
        cache.clear()
        numbers = [row["number"] for row in get_catalog(api, "?sort=featured")["results"]]
        assert numbers == ["101", "202", "303", "404", "105"]

    def test_ordering_is_stable_across_identical_requests(self, api, catalog):
        first = slugs(get_catalog(api, "?sort=rooms_asc"))
        cache.clear()
        second = slugs(get_catalog(api, "?sort=rooms_asc"))
        assert first == second

    @pytest.mark.parametrize("sort", list(public_catalog.SORTS))
    def test_every_allowed_sort_works(self, api, catalog, sort):
        payload = get_catalog(api, f"?sort={sort}")
        assert payload["sort"] == sort
        assert payload["count"] == 5


# --- §6: pagination ---------------------------------------------------------


@pytest.fixture
def big_catalog(tenant):
    """Бисту чор объекти нашршуда — барои саҳифабандӣ ва N+1."""
    env = tenant()
    company, owner = env["company"], env["owner"]
    for index in range(24):
        unit = make_unit(
            company,
            env["project"],
            env["building"],
            env["floors"][index % 3][0],
            number=f"{100 + index}",
            rooms=5 if index == 0 else 2,
            final_price=Decimal(100000 + index * 1000),
            current_price=Decimal(100000 + index * 1000),
        )
        publish_unit(unit, owner, title=f"Объект {index}", display_order=index)
    cache.clear()
    return env


class TestPagination:
    def test_default_page_size_is_24(self, api, big_catalog):
        payload = get_catalog(api)
        assert payload["page_size"] == 24
        assert payload["page"] == 1
        assert payload["count"] == 24
        assert len(payload["results"]) == 24

    @pytest.mark.parametrize("size", list(public_catalog.ALLOWED_PAGE_SIZES))
    def test_every_allowed_page_size_works(self, api, big_catalog, size):
        payload = get_catalog(api, f"?page_size={size}")
        assert payload["page_size"] == size
        assert len(payload["results"]) == min(size, 24)

    def test_pages_do_not_overlap(self, api, big_catalog):
        first = slugs(get_catalog(api, "?page_size=12&page=1"))
        second = slugs(get_catalog(api, "?page_size=12&page=2"))
        assert len(first) == len(second) == 12
        assert set(first).isdisjoint(second)

    def test_next_and_previous_links_are_deterministic(self, api, big_catalog):
        payload = get_catalog(api, "?page_size=12&rooms=2")
        assert payload["previous"] is None
        assert "page=2" in payload["next"]
        assert "page_size=12" in payload["next"]
        assert "rooms=2" in payload["next"]
        second = get_catalog(api, "?page_size=12&page=2&rooms=2")
        assert second["next"] is None
        assert "page=1" in second["previous"]

    def test_page_beyond_the_last_one_is_rejected(self, api, big_catalog):
        response = api.get(f"{CATALOG}?page_size=12&page=3", HTTP_HOST=HOST)
        assert response.status_code == 404
        body = response.json()["error"]
        assert body["code"] == "apartment_catalog_page_out_of_range"
        assert body["details"]["total_pages"] == 2

    def test_empty_result_still_allows_page_one(self, api, big_catalog):
        payload = get_catalog(api, "?rooms=9")
        assert payload["count"] == 0
        assert payload["page"] == 1

    def test_empty_result_rejects_page_two(self, api, big_catalog):
        response = api.get(f"{CATALOG}?rooms=9&page=2", HTTP_HOST=HOST)
        assert response.status_code == 404

    def test_total_pages_is_computed_from_the_filtered_count(self, api, big_catalog):
        payload = get_catalog(api, "?rooms=2&page_size=12")
        assert payload["count"] == 23
        assert payload["total_pages"] == 2


# --- Парчамҳои намоиш -------------------------------------------------------


class TestVisibilityFlags:
    def test_hidden_price_returns_null_and_the_i18n_key(self, api, catalog):
        card = next(row for row in get_catalog(api)["results"] if row["number"] == "105")
        assert card["price"] is None
        assert card["price_per_m2"] is None
        assert card["currency"] is None
        assert card["price_display"] == public_services.UNIT_PRICE_HIDDEN_KEY

    def test_hidden_price_is_not_reachable_through_sorting(self, api, catalog):
        payload = get_catalog(api, "?sort=price_asc")
        assert payload["results"][-1]["number"] == "105"

    def test_price_per_m2_can_be_hidden_on_its_own(self, api, catalog):
        profile = catalog["profiles"]["a"]
        profile.show_price_per_m2 = False
        profile.save(update_fields=["show_price_per_m2"])
        cache.clear()
        card = next(row for row in get_catalog(api)["results"] if row["number"] == "101")
        assert card["price"] is not None
        assert card["price_per_m2"] is None

    def test_hidden_unit_number_is_null(self, api, catalog):
        profile = catalog["profiles"]["a"]
        profile.show_unit_number = False
        profile.save(update_fields=["show_unit_number"])
        cache.clear()
        card = next(row for row in get_catalog(api)["results"] if row["slug"].startswith("b1-101"))
        assert card["number"] is None

    def test_hidden_area_is_null_and_not_filterable(self, api, catalog):
        profile = catalog["profiles"]["a"]
        profile.show_area = False
        profile.save(update_fields=["show_area"])
        cache.clear()
        card = next(row for row in get_catalog(api)["results"] if row["slug"].startswith("b1-101"))
        assert card["total_area"] is None
        assert card["living_area"] is None
        assert "101" not in {
            row["number"] for row in get_catalog(api, "?min_area=1")["results"] if row["number"]
        }

    def test_hidden_status_is_null_and_not_filterable(self, api, catalog):
        profile = catalog["profiles"]["a"]
        profile.show_status = False
        profile.save(update_fields=["show_status"])
        cache.clear()
        card = next(row for row in get_catalog(api)["results"] if row["slug"].startswith("b1-101"))
        assert card["status"] is None
        assert get_catalog(api, "?status=available")["count"] == 1

    def test_hidden_floor_is_null_and_not_filterable(self, api, catalog):
        identifier = catalog["floors"][0][1].public_identifier
        profile = catalog["profiles"]["a"]
        profile.show_floor = False
        profile.save(update_fields=["show_floor"])
        cache.clear()
        card = next(row for row in get_catalog(api)["results"] if row["slug"].startswith("b1-101"))
        assert card["floor"] is None
        assert get_catalog(api, f"?floor={identifier}")["count"] == 1

    def test_hidden_project_and_building_blocks_are_null(self, api, catalog):
        profile = catalog["profiles"]["a"]
        profile.show_project = False
        profile.show_building = False
        profile.save(update_fields=["show_project", "show_building"])
        cache.clear()
        card = next(row for row in get_catalog(api)["results"] if row["slug"].startswith("b1-101"))
        assert card["project"] is None
        assert card["building"] is None
        assert get_catalog(api, "?project=project-p1")["count"] == 4

    def test_hidden_features_are_empty_and_not_filterable(self, api, catalog):
        profile = catalog["profiles"]["a"]
        profile.show_features = False
        profile.save(update_fields=["show_features"])
        cache.clear()
        card = next(row for row in get_catalog(api)["results"] if row["slug"].startswith("b1-101"))
        assert card["features"] == []
        assert get_catalog(api, "?features=balcony")["count"] == 0

    def test_featured_flag_is_exposed_and_drives_the_default_sort(self, api, catalog):
        payload = get_catalog(api)
        assert payload["results"][0]["is_featured"] is True


# --- Locale -----------------------------------------------------------------


class TestLocale:
    @pytest.mark.parametrize("locale", ["tg", "ru", "en"])
    def test_each_supported_locale_returns_its_own_text(self, api, catalog, locale):
        payload = get_catalog(api, f"?locale={locale}")
        assert all(card["title"].endswith(locale) for card in payload["results"])
        assert all(card["detail_path"].startswith(f"/{locale}/") for card in payload["results"])

    def test_parent_titles_follow_the_locale(self, api, catalog):
        card = get_catalog(api, "?locale=ru")["results"][0]
        assert card["building"]["title"].endswith("ru")
        assert card["project"]["title"].endswith("ru")

    def test_missing_translation_falls_back_to_the_default_locale(self, api, catalog):
        UnitPublicTranslation.objects.filter(profile=catalog["profiles"]["a"], locale="en").delete()
        profile = UnitPublicProfile.objects.get(pk=catalog["profiles"]["a"].pk)
        public_services.publish_unit(
            profile, expected_version=profile.row_version, actor=catalog["owner"]
        )
        cache.clear()
        card = next(
            row for row in get_catalog(api, "?locale=en")["results"] if row["number"] == "101"
        )
        assert card["title"].endswith("tg")

    def test_unsupported_locale_is_rejected(self, api, catalog):
        response = api.get(f"{CATALOG}?locale=fr", HTTP_HOST=HOST)
        assert response.status_code == 400
        assert response.json()["error"]["code"] == "locale_not_supported"


# --- Cache ва сарлавҳаҳои HTTP ---------------------------------------------


class TestCacheAndHeaders:
    def test_public_response_carries_etag_and_cache_control(self, api, catalog):
        response = api.get(CATALOG, HTTP_HOST=HOST)
        assert response["Cache-Control"] == "public, max-age=60"
        assert response["ETag"]

    def test_if_none_match_returns_304(self, api, catalog):
        first = api.get(CATALOG, HTTP_HOST=HOST)
        second = api.get(CATALOG, HTTP_HOST=HOST, HTTP_IF_NONE_MATCH=first["ETag"])
        assert second.status_code == 304

    def test_the_second_identical_request_uses_fewer_queries(self, api, catalog):
        with CaptureQueriesContext(connection) as cold:
            assert api.get(CATALOG, HTTP_HOST=HOST).status_code == 200
        with CaptureQueriesContext(connection) as warm:
            assert api.get(CATALOG, HTTP_HOST=HOST).status_code == 200
        assert len(warm) < len(cold)

    def test_different_filters_do_not_share_a_cache_entry(self, api, catalog):
        assert get_catalog(api, "?rooms=2")["count"] == 2
        assert get_catalog(api, "?rooms=3")["count"] == 1

    def test_filter_order_does_not_create_a_second_cache_entry(self, api, catalog):
        first = get_catalog(api, "?rooms=1,3")
        second = get_catalog(api, "?rooms=3,1")
        assert first == second

    def test_locale_does_not_share_a_cache_entry(self, api, catalog):
        assert get_catalog(api, "?locale=tg")["results"][0]["title"].endswith("tg")
        assert get_catalog(api, "?locale=ru")["results"][0]["title"].endswith("ru")

    def test_publication_change_invalidates_the_cache_without_manual_clear(self, api, catalog):
        assert get_catalog(api)["count"] == 5
        profile = catalog["profiles"]["a"]
        public_services.unpublish_unit(
            profile, expected_version=profile.row_version, actor=catalog["owner"]
        )
        assert get_catalog(api)["count"] == 4

    def test_price_change_invalidates_the_cache(self, api, catalog):
        assert get_catalog(api, "?sort=price_asc")["results"][0]["price"] == "150000.00"
        unit = catalog["units"]["c"]
        unit.final_price = Decimal("10000.00")
        unit.current_price = Decimal("10000.00")
        unit.save(update_fields=["final_price", "current_price"])
        assert get_catalog(api, "?sort=price_asc")["results"][0]["price"] == "10000.00"


# --- Preview ----------------------------------------------------------------


class TestPreview:
    def _token(self, catalog):
        token, _ttl = public_catalog.issue_preview_token(catalog["company"], actor=catalog["owner"])
        return token

    def test_preview_shows_drafts_and_is_never_cached(self, api, catalog):
        extra = make_unit(
            catalog["company"],
            catalog["project"],
            catalog["building"],
            catalog["floors"][0][0],
            number="777",
        )
        make_draft_profile(extra, title="Пешнамоиш")
        token = self._token(catalog)
        response = api.get(f"{CATALOG}?preview_token={token}", HTTP_HOST=HOST)
        assert response.status_code == 200
        assert response["Cache-Control"] == "private, no-store, max-age=0"
        assert response["X-Robots-Tag"] == "noindex, nofollow"
        assert "777" in {card["number"] for card in response.json()["results"]}

    def test_public_request_still_hides_the_draft(self, api, catalog):
        extra = make_unit(
            catalog["company"],
            catalog["project"],
            catalog["building"],
            catalog["floors"][0][0],
            number="777",
        )
        make_draft_profile(extra)
        assert "777" not in {card["number"] for card in get_catalog(api)["results"]}

    def test_preview_works_before_the_site_is_published(self, api, catalog):
        site = PublicSiteSettings.objects.get(company=catalog["company"])
        site.status = PublicSiteSettings.Status.DRAFT
        site.save(update_fields=["status"])
        token = self._token(catalog)
        cache.clear()
        assert api.get(f"{CATALOG}?preview_token={token}", HTTP_HOST=HOST).status_code == 200
        assert api.get(CATALOG, HTTP_HOST=HOST).status_code == 404

    def test_tampered_token_is_rejected(self, api, catalog):
        response = api.get(f"{CATALOG}?preview_token=not-a-token", HTTP_HOST=HOST)
        assert response.status_code == 401
        assert response.json()["error"]["code"] == "apartment_preview_invalid"

    def test_expired_token_is_rejected(self, api, catalog, monkeypatch):
        token = self._token(catalog)
        monkeypatch.setattr(public_catalog, "PREVIEW_MAX_AGE_SECONDS", -1)
        response = api.get(f"{CATALOG}?preview_token={token}", HTTP_HOST=HOST)
        assert response.status_code == 401
        assert response.json()["error"]["code"] == "apartment_preview_expired"

    def test_token_dies_when_the_membership_is_deactivated(self, api, catalog):
        from apps.memberships.models import Membership

        token = self._token(catalog)
        Membership.objects.filter(company=catalog["company"]).update(
            status=Membership.Status.SUSPENDED
        )
        response = api.get(f"{CATALOG}?preview_token={token}", HTTP_HOST=HOST)
        assert response.status_code == 401

    def test_preview_filter_options_are_also_no_store(self, api, catalog):
        token = self._token(catalog)
        response = api.get(f"{OPTIONS}?preview_token={token}", HTTP_HOST=HOST)
        assert response.status_code == 200
        assert response["Cache-Control"] == "private, no-store, max-age=0"


# --- filter-options ---------------------------------------------------------


class TestFilterOptions:
    def test_envelope_keys(self, api, catalog):
        payload = api.get(OPTIONS, HTTP_HOST=HOST).json()
        assert set(payload) == {
            "projects",
            "buildings",
            "floors",
            "unit_types",
            "rooms",
            "bedrooms",
            "statuses",
            "finishing",
            "orientations",
            "view_types",
            "features",
            "price",
            "area",
            "sorts",
            "page_sizes",
            "views",
            "total",
        }

    def test_projects_buildings_and_floors_use_public_identifiers(self, api, catalog):
        payload = api.get(OPTIONS, HTTP_HOST=HOST).json()
        assert [row["slug"] for row in payload["projects"]] == ["project-p1"]
        assert [row["slug"] for row in payload["buildings"]] == ["building-b1"]
        assert len(payload["floors"]) == 3

    def test_building_list_narrows_to_the_selected_project(self, api, catalog):
        payload = api.get(f"{OPTIONS}?project=project-nope", HTTP_HOST=HOST).json()
        assert payload["buildings"] == []
        assert payload["projects"], "рӯйхати лоиҳаҳо ҳамеша пурра мемонад"

    def test_floor_list_narrows_to_the_selected_building(self, api, catalog):
        payload = api.get(f"{OPTIONS}?building=building-b1", HTTP_HOST=HOST).json()
        assert len(payload["floors"]) == 3
        empty = api.get(f"{OPTIONS}?building=building-x", HTTP_HOST=HOST).json()
        assert empty["floors"] == []
        assert empty["total"] == 0

    def test_floor_options_keep_buildings_apart_when_identifiers_collide(self, api, catalog):
        """Идентификатори ошёна дар доираи БИНО ягона аст, на дар доираи ширкат."""
        company, owner = catalog["company"], catalog["owner"]
        second, _profile = make_building(company, owner, catalog["project"], code="B2")
        floor, floor_profile = make_floor(company, owner, second, number=1)
        assert floor_profile.public_identifier == catalog["floors"][0][1].public_identifier
        unit = make_unit(company, catalog["project"], second, floor, number="201")
        publish_unit(unit, owner, title="Бинои дуюм")
        cache.clear()
        payload = api.get(OPTIONS, HTTP_HOST=HOST).json()
        ground = [row for row in payload["floors"] if row["number"] == 1]
        assert len(ground) == 2
        assert {row["building"] for row in ground} == {"building-b1", "building-b2"}
        assert all(row["label"] for row in ground)

    def test_counts_match_the_catalog(self, api, catalog):
        payload = api.get(OPTIONS, HTTP_HOST=HOST).json()
        assert payload["total"] == get_catalog(api)["count"]
        rooms = {row["value"]: row["count"] for row in payload["rooms"]}
        assert rooms == {1: 1, 2: 2, 3: 1, 4: 1}

    def test_status_counts_match_the_status_filter(self, api, catalog):
        payload = api.get(OPTIONS, HTTP_HOST=HOST).json()
        for row in payload["statuses"]:
            assert row["count"] == get_catalog(api, f"?status={row['value']}")["count"]

    def test_only_filterable_features_are_offered(self, api, catalog):
        payload = api.get(OPTIONS, HTTP_HOST=HOST).json()
        assert [row["code"] for row in payload["features"]] == ["balcony"]
        assert payload["features"][0]["count"] == 1

    def test_price_bounds_ignore_hidden_prices(self, api, catalog):
        payload = api.get(OPTIONS, HTTP_HOST=HOST).json()
        assert payload["price"]["min"] == "150000.00"
        assert payload["price"]["max"] == "900000.00"
        assert payload["price"]["currencies"] == ["TJS"]
        assert payload["price"]["currency_required"] is False

    def test_currency_required_flips_for_a_multi_currency_tenant(self, api, catalog):
        unit = catalog["units"]["b"]
        unit.currency = "USD"
        unit.save(update_fields=["currency"])
        cache.clear()
        payload = api.get(OPTIONS, HTTP_HOST=HOST).json()
        assert payload["price"]["currencies"] == ["TJS", "USD"]
        assert payload["price"]["currency_required"] is True

    def test_area_bounds(self, api, catalog):
        payload = api.get(OPTIONS, HTTP_HOST=HOST).json()
        assert payload["area"]["min"] == "40.00"
        assert payload["area"]["max"] == "120.00"

    def test_options_without_any_public_result_are_omitted(self, api, catalog):
        payload = api.get(OPTIONS, HTTP_HOST=HOST).json()
        finishing = {row["value"] for row in payload["finishing"]}
        assert finishing == {"finished", "turnkey", "rough"}
        assert "designer" not in finishing

    def test_unit_types_expose_code_name_and_category(self, api, catalog):
        payload = api.get(OPTIONS, HTTP_HOST=HOST).json()
        codes = {row["code"]: row for row in payload["unit_types"]}
        assert codes["2k"]["count"] == 2
        assert codes["2k"]["category"] == "residential"

    def test_unpublishing_removes_the_option(self, api, catalog):
        profile = catalog["profiles"]["b"]
        public_services.unpublish_unit(
            profile, expected_version=profile.row_version, actor=catalog["owner"]
        )
        payload = api.get(OPTIONS, HTTP_HOST=HOST).json()
        assert "3k" not in {row["code"] for row in payload["unit_types"]}

    def test_filter_options_are_404_when_the_feature_flag_is_off(self, api, catalog):
        site = PublicSiteSettings.objects.get(company=catalog["company"])
        site.feature_apartments = False
        site.save(update_fields=["feature_apartments"])
        cache.clear()
        assert api.get(OPTIONS, HTTP_HOST=HOST).status_code == 404

    def test_sorts_and_page_sizes_mirror_the_contract(self, api, catalog):
        payload = api.get(OPTIONS, HTTP_HOST=HOST).json()
        assert payload["sorts"] == list(public_catalog.SORTS)
        assert payload["page_sizes"] == list(public_catalog.ALLOWED_PAGE_SIZES)
        assert payload["views"] == ["grid", "list"]


# --- Буҷаи query ------------------------------------------------------------


class TestQueryBudget:
    def test_query_count_is_identical_for_one_and_for_twenty_four_results(self, api, big_catalog):
        cache.clear()
        with CaptureQueriesContext(connection) as single:
            one = api.get(f"{CATALOG}?rooms=5&page_size=24", HTTP_HOST=HOST)
        cache.clear()
        with CaptureQueriesContext(connection) as many:
            full = api.get(f"{CATALOG}?rooms=2%2B&page_size=24", HTTP_HOST=HOST)
        assert one.json()["count"] == 1
        assert full.json()["count"] == 24
        print("PHASE45_QUERIES", len(single), len(many))
        assert len(single) == len(many)

    def test_catalog_query_budget_is_bounded(self, api, big_catalog):
        cache.clear()
        with CaptureQueriesContext(connection) as captured:
            assert api.get(CATALOG, HTTP_HOST=HOST).status_code == 200
        assert len(captured) <= 20

    def test_filter_options_query_budget_is_bounded(self, api, big_catalog):
        cache.clear()
        with CaptureQueriesContext(connection) as captured:
            assert api.get(OPTIONS, HTTP_HOST=HOST).status_code == 200
        assert len(captured) <= 40

    def test_payload_size_stays_reasonable(self, api, big_catalog):
        response = api.get(CATALOG, HTTP_HOST=HOST)
        assert len(response.content) < 200_000
