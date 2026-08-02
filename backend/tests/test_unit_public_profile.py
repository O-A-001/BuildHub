"""Phase 4.5 — домени publication-и квартира: mapping, нарх, волидайн, нашр.

Ин файл ТАНҲО қабати домен/service-ро месанҷад (модел + ``public_services``);
API-и каталог ва manage дар файлҳои алоҳидаи Phase 4.5 санҷида мешаванд.
"""

from __future__ import annotations

from decimal import Decimal

import pytest
from django.core.cache import cache
from django.db import IntegrityError, connection, transaction
from django.test.utils import CaptureQueriesContext

from apps.audit.models import AuditEvent
from apps.common import exceptions as err
from apps.files.models import FileObject
from apps.permissions.constants import ALL_CODES, ROLE_TEMPLATES
from apps.projects import public_services as project_public_services
from apps.projects.models import Project, ProjectPublicTranslation
from apps.properties import public_services
from apps.properties.models import (
    Building,
    BuildingPublicTranslation,
    Floor,
    FloorPublicTranslation,
    Unit,
    UnitPublicProfile,
    UnitPublicTranslation,
)
from apps.public_site import services as site_services
from apps.public_site.models import PublicSiteSettings

pytestmark = [pytest.mark.django_db]

UNIT_PERMISSIONS = (
    "units.public_view_config",
    "units.public_manage",
    "units.public_media_manage",
    "units.public_preview",
    "units.public_publish",
    "units.public_bulk_manage",
)


@pytest.fixture(autouse=True)
def _clear_cache():
    cache.clear()
    yield
    cache.clear()


# --- ёридиҳандаҳо -----------------------------------------------------------


def make_site(company):
    site = site_services.ensure_site_settings(company)
    site.subdomain = company.slug
    site.path_slug = company.slug
    site.status = PublicSiteSettings.Status.PUBLISHED
    site.is_enabled = True
    site.site_name = company.name
    site.seo_description = "Public apartments"
    site.feature_projects = True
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


def make_published_project(company, owner, *, code="P1"):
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
            title=f"Лоиҳа {locale}",
            short_description=f"Short {locale}",
            full_description=f"Full {locale}",
        )
    profile = project_public_services.publish_profile(
        profile, expected_version=profile.row_version, actor=owner
    )
    return project, profile


def make_published_building(company, owner, project, *, code="B1"):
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
            title=f"Бино {locale}",
            short_description=f"Short {locale}",
        )
    profile = public_services.publish_profile(
        profile, expected_version=profile.row_version, actor=owner
    )
    return building, profile


def make_published_floor(company, owner, building, *, number=1):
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


def make_unit(company, project, building, floor=None, *, number="12", **kwargs):
    values = {
        "status": Unit.Status.AVAILABLE,
        "is_active": True,
        "rooms": 2,
        "total_area": Decimal("64.50"),
        "living_area": Decimal("40.00"),
        "currency": "TJS",
        "price_per_m2": Decimal("9000.00"),
        "final_price": Decimal("580500.00"),
        "current_price": Decimal("580500.00"),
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


def make_profile(unit, *, title="Квартираи оммавӣ", locales=("tg", "ru", "en")):
    profile = public_services.ensure_unit_profile(unit)
    for locale in locales:
        UnitPublicTranslation.objects.create(
            profile=profile,
            locale=locale,
            public_title=f"{title} {locale}",
            short_description=f"Short {locale}",
        )
    return public_services.ensure_unit_profile(unit)


@pytest.fixture
def scaffold(make_company):
    """Ширкат + сайт + лоиҳа + бино + ошёна — ҳама нашршуда."""

    def _make(name="Alpha", slug="alpha", code="B1"):
        company, owner, _ = make_company(name=name, slug=slug)
        make_site(company)
        project, project_profile = make_published_project(company, owner, code=f"P{code}")
        building, building_profile = make_published_building(company, owner, project, code=code)
        floor, floor_profile = make_published_floor(company, owner, building)
        return {
            "company": company,
            "owner": owner,
            "project": project,
            "project_profile": project_profile,
            "building": building,
            "building_profile": building_profile,
            "floor": floor,
            "floor_profile": floor_profile,
        }

    return _make


@pytest.fixture
def published_unit(scaffold):
    """Профили тайёр барои нашр (ҳеҷ blocker надорад)."""

    def _make(**unit_kwargs):
        env = scaffold()
        unit = make_unit(
            env["company"], env["project"], env["building"], env["floor"], **unit_kwargs
        )
        profile = make_profile(unit)
        env["unit"] = unit
        env["profile"] = profile
        return env

    return _make


# --- §3: MAPPING-и ҳолат ----------------------------------------------------


class TestPublicStatusMapping:
    @pytest.mark.parametrize("status", [value for value, _label in Unit.Status.choices])
    def test_every_declared_status_has_a_mapping(self, status, published_unit):
        """Ҳар қимати воқеии ``Unit.Status`` натиҷаи муайян медиҳад."""
        env = published_unit()
        unit = env["unit"]
        unit.status = status
        unit.save(update_fields=["status"])
        result = public_services.public_status_of(unit)
        assert result in (*public_services.UNIT_PUBLIC_STATUSES, "excluded")

    def test_mapping_table_covers_status_choices_exactly(self):
        """Ҷадвали mapping ва ``Unit.Status`` як ба як мувофиқанд."""
        declared = {value for value, _label in Unit.Status.choices}
        assert set(public_services.UNIT_PUBLIC_STATUS_MAP) == declared

    def test_available_maps_to_available(self, published_unit):
        env = published_unit(status=Unit.Status.AVAILABLE)
        assert public_services.public_status_of(env["unit"]) == "available"

    def test_reserved_and_booked_map_to_reserved(self, published_unit):
        env = published_unit()
        for status in (Unit.Status.RESERVED, Unit.Status.BOOKED):
            env["unit"].status = status
            assert public_services.public_status_of(env["unit"]) == "reserved"

    def test_sold_maps_to_sold(self, published_unit):
        env = published_unit()
        env["unit"].status = Unit.Status.SOLD
        assert public_services.public_status_of(env["unit"]) == "sold"

    def test_blocked_and_not_for_sale_map_to_not_available(self, published_unit):
        env = published_unit()
        for status in (Unit.Status.BLOCKED, Unit.Status.NOT_FOR_SALE):
            env["unit"].status = status
            assert public_services.public_status_of(env["unit"]) == "not_available"

    def test_draft_cancelled_archived_are_excluded(self, published_unit):
        env = published_unit()
        for status in (Unit.Status.DRAFT, Unit.Status.CANCELLED, Unit.Status.ARCHIVED):
            env["unit"].status = status
            assert public_services.public_status_of(env["unit"]) == "excluded"

    def test_legacy_unavailable_alias_maps_to_not_available(self, published_unit):
        """Коди кӯҳнаи ``unavailable`` ҳанӯз дар базаи муштариён вомехӯрад."""
        env = published_unit()
        env["unit"].status = "unavailable"
        assert public_services.public_status_of(env["unit"]) == "not_available"

    def test_soft_deleted_unit_is_excluded(self, published_unit):
        from django.utils import timezone

        env = published_unit()
        env["unit"].deleted_at = timezone.now()
        assert public_services.public_status_of(env["unit"]) == "excluded"

    def test_inactive_unit_is_excluded(self, published_unit):
        env = published_unit()
        env["unit"].is_active = False
        assert public_services.public_status_of(env["unit"]) == "excluded"

    def test_unknown_status_raises_instead_of_silent_fallback(self, published_unit):
        """Ҳолати ношинос ошкоро хато медиҳад, на «дастнорас»-и хомӯшона."""
        env = published_unit()
        env["unit"].status = "teleported"
        with pytest.raises(err.BusinessRuleViolation) as caught:
            public_services.public_status_of(env["unit"])
        assert caught.value.details["reason"] == "UNIT_STATUS_NOT_MAPPED"

    def test_active_reservation_turns_available_into_reserved(self, published_unit):
        env = published_unit()
        _make_active_reservation(env)
        env["unit"].refresh_from_db()
        assert public_services.public_status_of(env["unit"]) == "reserved"

    def test_cancelled_reservation_does_not_affect_status(self, published_unit):
        from apps.reservations.models import Reservation

        env = published_unit()
        reservation = _make_active_reservation(env)
        Reservation.objects.filter(pk=reservation.pk).update(status=Reservation.Status.CANCELLED)
        env["unit"].refresh_from_db()
        assert public_services.public_status_of(env["unit"]) == "available"

    def test_active_reservation_does_not_override_sold(self, published_unit):
        env = published_unit()
        _make_active_reservation(env)
        env["unit"].status = Unit.Status.SOLD
        assert public_services.public_status_of(env["unit"]) == "sold"

    def test_annotation_avoids_the_reservation_query(self, published_unit):
        """Селектори каталог метавонад бандро annotate кунад — N+1 намешавад."""
        env = published_unit()
        unit = env["unit"]
        setattr(unit, public_services.UNIT_RESERVATION_ANNOTATION, False)
        with CaptureQueriesContext(connection) as captured:
            assert public_services.public_status_of(unit) == "available"
        assert len(captured) == 0


def _make_active_reservation(env):
    from apps.crm.models import CRMContact
    from apps.reservations.models import Reservation

    contact = CRMContact.objects.create(
        company=env["company"],
        display_name="Муштарии санҷишӣ",
        first_name="Test",
        last_name="Contact",
    )
    return Reservation.objects.create(
        company=env["company"],
        unit=env["unit"],
        contact=contact,
        reservation_number="RES-TEST-1",
        status=Reservation.Status.ACTIVE,
        currency="TJS",
    )


# --- §4: сиёсати нарх -------------------------------------------------------


class TestPublicPricePolicy:
    def test_final_price_is_the_source_of_truth(self, published_unit):
        env = published_unit(final_price=Decimal("1000.00"), current_price=Decimal("2000.00"))
        payload = public_services.public_price_of(env["unit"], env["profile"])
        assert payload["price"] == "1000.00"

    def test_falls_back_to_current_price(self, published_unit):
        env = published_unit(final_price=None, current_price=Decimal("2500.00"))
        payload = public_services.public_price_of(env["unit"], env["profile"])
        assert payload["price"] == "2500.00"

    def test_falls_back_to_base_price(self, published_unit):
        env = published_unit(final_price=None, current_price=None, base_price=Decimal("3300.00"))
        payload = public_services.public_price_of(env["unit"], env["profile"])
        assert payload["price"] == "3300.00"

    def test_price_is_a_decimal_string_never_a_float(self, published_unit):
        env = published_unit(final_price=Decimal("580500.50"))
        payload = public_services.public_price_of(env["unit"], env["profile"])
        assert isinstance(payload["price"], str)
        assert payload["price"] == "580500.50"
        assert not isinstance(payload["price"], float)

    def test_hidden_price_returns_null_and_an_i18n_key(self, published_unit):
        env = published_unit()
        profile = env["profile"]
        profile.show_price = False
        profile.save(update_fields=["show_price"])
        payload = public_services.public_price_of(env["unit"], profile)
        assert payload["price"] is None
        assert payload["price_display"] == public_services.UNIT_PRICE_HIDDEN_KEY
        assert payload["currency"] is None

    def test_price_display_key_is_a_key_not_human_text(self, published_unit):
        env = published_unit()
        profile = env["profile"]
        profile.show_price = False
        payload = public_services.public_price_of(env["unit"], profile)
        assert payload["price_display"].startswith("public.apartments.")
        assert " " not in payload["price_display"]

    def test_missing_price_returns_on_request_key(self, published_unit):
        env = published_unit(final_price=None, current_price=None, base_price=None)
        payload = public_services.public_price_of(env["unit"], env["profile"])
        assert payload["price"] is None
        assert payload["price_display"] == public_services.UNIT_PRICE_ON_REQUEST_KEY

    def test_visible_price_has_no_display_key(self, published_unit):
        env = published_unit()
        payload = public_services.public_price_of(env["unit"], env["profile"])
        assert payload["price_display"] is None

    def test_zero_price_is_treated_as_no_price(self, published_unit):
        env = published_unit(final_price=Decimal("0.00"), current_price=Decimal("0.00"))
        payload = public_services.public_price_of(env["unit"], env["profile"])
        assert payload["price"] is None
        assert public_services.resolve_unit_price(env["unit"]) is None

    def test_price_per_m2_has_its_own_flag(self, published_unit):
        env = published_unit()
        profile = env["profile"]
        assert public_services.public_price_of(env["unit"], profile)["price_per_m2"] == "9000.00"
        profile.show_price_per_m2 = False
        assert public_services.public_price_of(env["unit"], profile)["price_per_m2"] is None

    def test_hidden_price_also_hides_price_per_m2(self, published_unit):
        """Вагарна нархи «пинҳон» аз ``price_per_m2 × total_area`` барқарор мешуд."""
        env = published_unit()
        profile = env["profile"]
        profile.show_price = False
        profile.show_price_per_m2 = True
        payload = public_services.public_price_of(env["unit"], profile)
        assert payload["price_per_m2"] is None

    def test_currency_is_never_converted(self, published_unit):
        env = published_unit(currency="USD", final_price=Decimal("50000.00"))
        payload = public_services.public_price_of(env["unit"], env["profile"])
        assert payload["currency"] == "USD"
        assert payload["price"] == "50000.00"

    def test_currency_is_hidden_together_with_the_price(self, published_unit):
        env = published_unit(currency="USD")
        profile = env["profile"]
        profile.show_price = False
        assert public_services.public_price_of(env["unit"], profile)["currency"] is None

    def test_negative_price_per_m2_is_not_exposed(self, published_unit):
        env = published_unit(price_per_m2=Decimal("0.00"))
        payload = public_services.public_price_of(env["unit"], env["profile"])
        assert payload["price_per_m2"] is None


# --- §5: қоидаҳои волидайн --------------------------------------------------


class TestPublishBlockers:
    def test_happy_path_has_no_blockers(self, published_unit):
        env = published_unit()
        assert public_services.unit_publish_blockers(env["profile"]) == []

    def test_inactive_company_blocks(self, published_unit):
        env = published_unit()
        company = env["company"]
        company.status = company.Status.SUSPENDED
        company.save(update_fields=["status"])
        profile = public_services.ensure_unit_profile(env["unit"])
        assert "company_inactive" in public_services.unit_publish_blockers(profile)

    def test_unpublished_site_blocks(self, published_unit):
        env = published_unit()
        site = PublicSiteSettings.objects.get(company=env["company"])
        site.status = PublicSiteSettings.Status.DRAFT
        site.save(update_fields=["status"])
        assert "site_not_published" in public_services.unit_publish_blockers(env["profile"])

    def test_disabled_site_blocks(self, published_unit):
        env = published_unit()
        site = PublicSiteSettings.objects.get(company=env["company"])
        site.is_enabled = False
        site.save(update_fields=["is_enabled"])
        assert "site_not_published" in public_services.unit_publish_blockers(env["profile"])

    def test_unpublished_project_blocks(self, published_unit):
        env = published_unit()
        project_profile = env["project_profile"]
        project_public_services.unpublish_profile(
            project_profile, expected_version=project_profile.row_version, actor=env["owner"]
        )
        profile = public_services.ensure_unit_profile(env["unit"])
        assert "parent_project_not_published" in public_services.unit_publish_blockers(profile)

    def test_archived_project_blocks(self, published_unit):
        env = published_unit()
        Project.objects.filter(pk=env["project"].pk).update(status=Project.Status.ARCHIVED)
        profile = public_services.ensure_unit_profile(env["unit"])
        assert "parent_project_not_published" in public_services.unit_publish_blockers(profile)

    def test_unpublished_building_blocks(self, published_unit):
        env = published_unit()
        building_profile = env["building_profile"]
        public_services.unpublish_profile(
            building_profile, expected_version=building_profile.row_version, actor=env["owner"]
        )
        profile = public_services.ensure_unit_profile(env["unit"])
        assert "parent_building_not_published" in public_services.unit_publish_blockers(profile)

    def test_archived_building_blocks(self, published_unit):
        env = published_unit()
        Building.objects.filter(pk=env["building"].pk).update(status=Building.Status.ARCHIVED)
        profile = public_services.ensure_unit_profile(env["unit"])
        assert "parent_building_not_published" in public_services.unit_publish_blockers(profile)

    def test_unpublished_floor_blocks(self, published_unit):
        env = published_unit()
        floor_profile = env["floor_profile"]
        public_services.unpublish_floor_profile(
            floor_profile, expected_version=floor_profile.row_version, actor=env["owner"]
        )
        profile = public_services.ensure_unit_profile(env["unit"])
        assert "parent_floor_not_published" in public_services.unit_publish_blockers(profile)

    def test_hidden_floor_blocks(self, published_unit):
        env = published_unit()
        floor_profile = env["floor_profile"]
        floor_profile.is_visible = False
        floor_profile.save(update_fields=["is_visible"])
        profile = public_services.ensure_unit_profile(env["unit"])
        assert "parent_floor_not_published" in public_services.unit_publish_blockers(profile)

    def test_unit_without_floor_is_not_blocked_by_the_floor_rule(self, scaffold):
        """Гараж/анбор метавонад ошёна надошта бошад — вагарна ҳеҷ гоҳ нашр намешуд."""
        env = scaffold()
        unit = make_unit(env["company"], env["project"], env["building"], None, number="G1")
        profile = make_profile(unit)
        assert public_services.unit_publish_blockers(profile) == []

    @pytest.mark.parametrize(
        "status", [Unit.Status.DRAFT, Unit.Status.CANCELLED, Unit.Status.ARCHIVED]
    )
    def test_excluded_unit_status_blocks(self, status, published_unit):
        env = published_unit()
        Unit.objects.filter(pk=env["unit"].pk).update(status=status)
        profile = public_services.ensure_unit_profile(env["unit"])
        assert "unit_not_publishable" in public_services.unit_publish_blockers(profile)

    def test_inactive_unit_blocks(self, published_unit):
        env = published_unit()
        Unit.objects.filter(pk=env["unit"].pk).update(is_active=False)
        profile = public_services.ensure_unit_profile(env["unit"])
        assert "unit_not_publishable" in public_services.unit_publish_blockers(profile)

    def test_missing_price_blocks_when_price_is_shown(self, published_unit):
        env = published_unit(final_price=None, current_price=None, base_price=None)
        assert "price_missing" in public_services.unit_publish_blockers(env["profile"])

    def test_missing_price_is_allowed_when_price_is_hidden(self, published_unit):
        env = published_unit(final_price=None, current_price=None, base_price=None)
        profile = env["profile"]
        profile.show_price = False
        profile.save(update_fields=["show_price"])
        assert public_services.unit_publish_blockers(profile) == []

    def test_zero_price_blocks(self, published_unit):
        env = published_unit(final_price=Decimal("0.00"), current_price=None)
        assert "price_invalid" in public_services.unit_publish_blockers(env["profile"])

    def test_blank_currency_blocks(self, published_unit):
        env = published_unit()
        Unit.objects.filter(pk=env["unit"].pk).update(currency="")
        profile = public_services.ensure_unit_profile(env["unit"])
        assert "currency_invalid" in public_services.unit_publish_blockers(profile)

    def test_private_cover_image_blocks(self, published_unit):
        env = published_unit()
        profile = env["profile"]
        profile.cover_image = make_file(
            env["company"], env["owner"], name="secret.png", private=True
        )
        profile.save(update_fields=["cover_image"])
        assert "cover_image_not_public" in public_services.unit_publish_blockers(profile)

    def test_foreign_company_cover_image_blocks(self, published_unit, make_company):
        env = published_unit()
        other_company, other_owner, _ = make_company(name="Beta", slug="beta")
        profile = env["profile"]
        profile.cover_image = make_file(other_company, other_owner, name="foreign.png")
        profile.save(update_fields=["cover_image"])
        assert "cover_image_not_public" in public_services.unit_publish_blockers(profile)

    def test_non_image_floor_plan_blocks(self, published_unit):
        env = published_unit()
        profile = env["profile"]
        profile.floor_plan_image = make_file(
            env["company"], env["owner"], name="plan.pdf", content_type="application/pdf"
        )
        profile.save(update_fields=["floor_plan_image"])
        assert "floor_plan_image_not_public" in public_services.unit_publish_blockers(profile)

    def test_valid_media_does_not_block(self, published_unit):
        env = published_unit()
        profile = env["profile"]
        profile.cover_image = make_file(env["company"], env["owner"], name="ok.webp")
        profile.floor_plan_image = make_file(
            env["company"], env["owner"], name="plan.webp", content_type="image/webp"
        )
        profile.save(update_fields=["cover_image", "floor_plan_image"])
        assert public_services.unit_publish_blockers(profile) == []

    def test_missing_default_locale_title_blocks(self, scaffold):
        env = scaffold()
        unit = make_unit(env["company"], env["project"], env["building"], env["floor"])
        profile = make_profile(unit, locales=("ru", "en"))
        assert "default_locale_title" in public_services.unit_publish_blockers(profile)

    def test_profile_level_title_satisfies_the_default_locale_rule(self, scaffold):
        env = scaffold()
        unit = make_unit(env["company"], env["project"], env["building"], env["floor"])
        profile = make_profile(unit, locales=("ru",))
        profile.public_title = "Ном барои ҳама локалҳо"
        profile.save(update_fields=["public_title"])
        assert public_services.unit_publish_blockers(profile) == []

    def test_all_six_parent_rules_report_at_once(self, published_unit):
        """Ҳамаи қоидаҳо якбора ҳисоб мешаванд, на «якум хато — бас»."""
        env = published_unit()
        company = env["company"]
        company.status = company.Status.SUSPENDED
        company.save(update_fields=["status"])
        site = PublicSiteSettings.objects.get(company=company)
        site.is_enabled = False
        site.save(update_fields=["is_enabled"])
        Project.objects.filter(pk=env["project"].pk).update(status=Project.Status.CANCELLED)
        Building.objects.filter(pk=env["building"].pk).update(status=Building.Status.CANCELLED)
        floor_profile = env["floor_profile"]
        floor_profile.is_visible = False
        floor_profile.save(update_fields=["is_visible"])
        Unit.objects.filter(pk=env["unit"].pk).update(status=Unit.Status.DRAFT)
        profile = public_services.ensure_unit_profile(env["unit"])
        assert set(public_services.unit_publish_blockers(profile)) >= {
            "company_inactive",
            "site_not_published",
            "parent_project_not_published",
            "parent_building_not_published",
            "parent_floor_not_published",
            "unit_not_publishable",
        }


# --- нашр ва бекоркунӣ ------------------------------------------------------


class TestPublishUnit:
    def test_publish_sets_status_snapshot_and_metadata(self, published_unit):
        env = published_unit()
        profile = public_services.publish_unit(
            env["profile"], expected_version=env["profile"].row_version, actor=env["owner"]
        )
        assert profile.publication_status == UnitPublicProfile.Status.PUBLISHED
        assert profile.is_public is True
        assert profile.published_at is not None
        assert profile.published_by_id == env["owner"].pk
        assert profile.published_snapshot["schema_version"] == 1
        assert profile.published_snapshot["translations"]["tg"]["public_title"].startswith(
            "Квартираи оммавӣ"
        )

    def test_publish_bumps_row_version(self, published_unit):
        env = published_unit()
        before = env["profile"].row_version
        profile = public_services.publish_unit(
            env["profile"], expected_version=before, actor=env["owner"]
        )
        assert profile.row_version == before + 1

    def test_publish_rejects_stale_version(self, published_unit):
        env = published_unit()
        with pytest.raises(err.Conflict) as caught:
            public_services.publish_unit(
                env["profile"], expected_version=env["profile"].row_version + 5, actor=env["owner"]
            )
        assert caught.value.details["reason"] == "UNIT_STALE_VERSION"

    def test_publish_reports_every_blocker(self, published_unit):
        env = published_unit(final_price=None, current_price=None, base_price=None)
        with pytest.raises(err.ValidationError) as caught:
            public_services.publish_unit(
                env["profile"], expected_version=env["profile"].row_version, actor=env["owner"]
            )
        assert caught.value.details["reason"] == "UNIT_PUBLISH_VALIDATION_FAILED"
        assert "price_missing" in caught.value.details["missing"]

    def test_failed_publish_leaves_the_profile_untouched(self, published_unit):
        env = published_unit(final_price=None, current_price=None, base_price=None)
        before = env["profile"].row_version
        with pytest.raises(err.ValidationError):
            public_services.publish_unit(
                env["profile"], expected_version=before, actor=env["owner"]
            )
        stored = UnitPublicProfile.objects.get(pk=env["profile"].pk)
        assert stored.publication_status == UnitPublicProfile.Status.DRAFT
        assert stored.is_public is False
        assert stored.row_version == before
        assert stored.published_snapshot is None

    def test_publish_is_transactional(self, published_unit, monkeypatch):
        """Агар сабти audit афтад, нашр низ бекор мешавад (як транзаксия)."""
        env = published_unit()
        before = env["profile"].row_version

        def boom(*args, **kwargs):
            raise RuntimeError("audit down")

        monkeypatch.setattr(public_services.audit, "record", boom)
        with pytest.raises(RuntimeError):
            public_services.publish_unit(
                env["profile"], expected_version=before, actor=env["owner"]
            )
        stored = UnitPublicProfile.objects.get(pk=env["profile"].pk)
        assert stored.publication_status == UnitPublicProfile.Status.DRAFT
        assert stored.row_version == before
        assert stored.published_snapshot is None

    def test_publish_writes_an_audit_event(self, published_unit):
        env = published_unit()
        public_services.publish_unit(
            env["profile"], expected_version=env["profile"].row_version, actor=env["owner"]
        )
        assert AuditEvent.objects.filter(
            company=env["company"], action="units.public_profile_published"
        ).exists()

    def test_snapshot_never_freezes_price_or_status(self, published_unit):
        """Нарх/ҳолат ях намекунанд — вагарна фурӯхташуда «дастрас» менамуд."""
        env = published_unit()
        profile = public_services.publish_unit(
            env["profile"], expected_version=env["profile"].row_version, actor=env["owner"]
        )
        text = str(profile.published_snapshot)
        assert "580500" not in text
        assert "available" not in text
        for leaked in ("sales_note", "internal_code", "blocked_reason", "reservation"):
            assert leaked not in text

    def test_snapshot_records_visibility_flags(self, published_unit):
        env = published_unit()
        profile = env["profile"]
        profile.show_price = False
        profile.save(update_fields=["show_price"])
        published = public_services.publish_unit(
            profile, expected_version=profile.row_version, actor=env["owner"]
        )
        assert published.published_snapshot["visibility"]["show_price"] is False
        assert published.published_snapshot["visibility"]["show_area"] is True


class TestUnpublishUnit:
    def test_unpublish_removes_the_unit_from_the_catalog(self, published_unit):
        env = published_unit()
        profile = public_services.publish_unit(
            env["profile"], expected_version=env["profile"].row_version, actor=env["owner"]
        )
        profile.is_featured = True
        profile.save(update_fields=["is_featured"])
        result = public_services.unpublish_unit(
            profile, expected_version=profile.row_version, actor=env["owner"]
        )
        assert result.publication_status == UnitPublicProfile.Status.UNPUBLISHED
        assert result.is_public is False
        assert result.is_featured is False

    def test_unpublish_keeps_the_snapshot_as_history(self, published_unit):
        env = published_unit()
        profile = public_services.publish_unit(
            env["profile"], expected_version=env["profile"].row_version, actor=env["owner"]
        )
        result = public_services.unpublish_unit(
            profile, expected_version=profile.row_version, actor=env["owner"]
        )
        assert result.published_snapshot is not None

    def test_unpublish_rejects_stale_version(self, published_unit):
        env = published_unit()
        profile = public_services.publish_unit(
            env["profile"], expected_version=env["profile"].row_version, actor=env["owner"]
        )
        with pytest.raises(err.Conflict) as caught:
            public_services.unpublish_unit(
                profile, expected_version=profile.row_version + 7, actor=env["owner"]
            )
        assert caught.value.details["reason"] == "UNIT_STALE_VERSION"

    def test_unpublish_writes_an_audit_event(self, published_unit):
        env = published_unit()
        profile = public_services.publish_unit(
            env["profile"], expected_version=env["profile"].row_version, actor=env["owner"]
        )
        public_services.unpublish_unit(
            profile, expected_version=profile.row_version, actor=env["owner"]
        )
        assert AuditEvent.objects.filter(
            company=env["company"], action="units.public_profile_unpublished"
        ).exists()


# --- lazy ensure, изолятсия, constraint-ҳо ----------------------------------


class TestEnsureAndIsolation:
    def test_ensure_creates_a_draft_and_never_publishes(self, scaffold):
        env = scaffold()
        unit = make_unit(env["company"], env["project"], env["building"], env["floor"])
        profile = public_services.ensure_unit_profile(unit)
        assert profile.publication_status == UnitPublicProfile.Status.DRAFT
        assert profile.is_public is False
        assert profile.is_featured is False
        assert profile.published_at is None
        assert profile.published_snapshot is None

    def test_ensure_is_idempotent(self, scaffold):
        env = scaffold()
        unit = make_unit(env["company"], env["project"], env["building"], env["floor"])
        first = public_services.ensure_unit_profile(unit)
        second = public_services.ensure_unit_profile(unit)
        assert first.pk == second.pk
        assert first.public_id == second.public_id
        assert UnitPublicProfile.objects.filter(unit=unit).count() == 1

    def test_ensure_does_not_republish_an_existing_published_profile(self, published_unit):
        env = published_unit()
        published = public_services.publish_unit(
            env["profile"], expected_version=env["profile"].row_version, actor=env["owner"]
        )
        again = public_services.ensure_unit_profile(env["unit"])
        assert again.publication_status == UnitPublicProfile.Status.PUBLISHED
        assert again.row_version == published.row_version

    def test_ensure_generates_unique_slugs_inside_a_company(self, scaffold):
        env = scaffold()
        other_building, _ = make_published_building(
            env["company"], env["owner"], env["project"], code="B2"
        )
        first = public_services.ensure_unit_profile(
            make_unit(env["company"], env["project"], env["building"], env["floor"], number="12")
        )
        second = public_services.ensure_unit_profile(
            Unit.objects.create(
                company=env["company"],
                project=env["project"],
                building=other_building,
                number="12",
                status=Unit.Status.AVAILABLE,
                is_active=True,
            )
        )
        assert first.public_slug != second.public_slug

    def test_profile_company_follows_the_unit(self, scaffold):
        env = scaffold()
        unit = make_unit(env["company"], env["project"], env["building"], env["floor"])
        profile = public_services.ensure_unit_profile(unit)
        assert profile.company_id == env["company"].pk

    def test_two_companies_may_use_the_same_public_slug(self, scaffold):
        alpha = scaffold(name="Alpha", slug="alpha", code="B1")
        beta = scaffold(name="Beta", slug="beta", code="B1")
        first = public_services.ensure_unit_profile(
            make_unit(alpha["company"], alpha["project"], alpha["building"], alpha["floor"])
        )
        second = public_services.ensure_unit_profile(
            make_unit(beta["company"], beta["project"], beta["building"], beta["floor"])
        )
        assert first.public_slug == second.public_slug
        assert first.company_id != second.company_id

    def test_foreign_media_is_rejected_on_update(self, published_unit, make_company):
        env = published_unit()
        other_company, other_owner, _ = make_company(name="Gamma", slug="gamma")
        foreign = make_file(other_company, other_owner, name="foreign.png")
        with pytest.raises(err.ValidationError):
            public_services.update_unit_profile(
                env["profile"],
                {"expected_version": env["profile"].row_version, "cover_image": str(foreign.pk)},
                actor=env["owner"],
            )

    def test_private_media_is_rejected_on_update(self, published_unit):
        env = published_unit()
        secret = make_file(env["company"], env["owner"], name="secret.png", private=True)
        with pytest.raises(err.ValidationError):
            public_services.update_unit_profile(
                env["profile"],
                {"expected_version": env["profile"].row_version, "cover_image": str(secret.pk)},
                actor=env["owner"],
            )

    def test_blockers_of_one_company_do_not_read_another_companys_parents(
        self, published_unit, scaffold
    ):
        """Волидайни нашршудаи ширкати дигар ҳеҷ гоҳ blocker-ро намепӯшонад."""
        beta = scaffold(name="Beta", slug="beta", code="B9")
        env = published_unit()
        building_profile = env["building_profile"]
        public_services.unpublish_profile(
            building_profile, expected_version=building_profile.row_version, actor=env["owner"]
        )
        profile = public_services.ensure_unit_profile(env["unit"])
        assert "parent_building_not_published" in public_services.unit_publish_blockers(profile)
        assert beta["building_profile"].is_public is True


class TestConstraints:
    def test_translation_locale_is_unique_per_profile(self, published_unit):
        env = published_unit()
        with pytest.raises(IntegrityError), transaction.atomic():
            UnitPublicTranslation.objects.create(
                profile=env["profile"], locale="tg", public_title="Такрор"
            )

    def test_translation_locale_must_be_supported(self, published_unit):
        env = published_unit()
        with pytest.raises(IntegrityError), transaction.atomic():
            UnitPublicTranslation.objects.create(
                profile=env["profile"], locale="de", public_title="Deutsch"
            )

    def test_public_slug_is_case_insensitively_unique_per_company(self, published_unit, scaffold):
        env = published_unit()
        other = make_unit(
            env["company"], env["project"], env["building"], env["floor"], number="77"
        )
        profile = public_services.ensure_unit_profile(other)
        with pytest.raises(IntegrityError), transaction.atomic():
            UnitPublicProfile.objects.filter(pk=profile.pk).update(
                public_slug=env["profile"].public_slug.upper()
            )

    def test_public_id_is_globally_unique(self, published_unit, scaffold):
        env = published_unit()
        beta = scaffold(name="Beta", slug="beta", code="B7")
        other = public_services.ensure_unit_profile(
            make_unit(beta["company"], beta["project"], beta["building"], beta["floor"])
        )
        with pytest.raises(IntegrityError), transaction.atomic():
            UnitPublicProfile.objects.filter(pk=other.pk).update(public_id=env["profile"].public_id)

    def test_one_profile_per_unit(self, published_unit):
        env = published_unit()
        with pytest.raises(IntegrityError), transaction.atomic():
            UnitPublicProfile.objects.create(
                company=env["company"], unit=env["unit"], public_slug="duplicate-profile"
            )


class TestUpdateAndVersioning:
    def test_update_bumps_row_version(self, published_unit):
        env = published_unit()
        before = env["profile"].row_version
        profile = public_services.update_unit_profile(
            env["profile"],
            {"expected_version": before, "display_order": 7},
            actor=env["owner"],
        )
        assert profile.display_order == 7
        assert profile.row_version == before + 1

    def test_update_rejects_a_stale_version(self, published_unit):
        env = published_unit()
        with pytest.raises(err.Conflict) as caught:
            public_services.update_unit_profile(
                env["profile"],
                {"expected_version": env["profile"].row_version + 3, "display_order": 1},
                actor=env["owner"],
            )
        assert caught.value.details["reason"] == "UNIT_STALE_VERSION"

    def test_update_requires_an_expected_version(self, published_unit):
        env = published_unit()
        with pytest.raises(err.ValidationError):
            public_services.update_unit_profile(
                env["profile"], {"display_order": 1}, actor=env["owner"]
            )

    def test_update_rejects_unsupported_locales(self, published_unit):
        env = published_unit()
        with pytest.raises(err.ValidationError) as caught:
            public_services.update_unit_profile(
                env["profile"],
                {
                    "expected_version": env["profile"].row_version,
                    "translations": [{"locale": "fr", "public_title": "Appartement"}],
                },
                actor=env["owner"],
            )
        assert caught.value.details["reason"] == "UNIT_LOCALE_INVALID"

    def test_update_rejects_unsafe_public_text(self, published_unit):
        env = published_unit()
        with pytest.raises(err.ValidationError):
            public_services.update_unit_profile(
                env["profile"],
                {
                    "expected_version": env["profile"].row_version,
                    "public_title": "<script>alert(1)</script>",
                },
                actor=env["owner"],
            )

    def test_published_slug_is_immutable(self, published_unit):
        env = published_unit()
        profile = public_services.publish_unit(
            env["profile"], expected_version=env["profile"].row_version, actor=env["owner"]
        )
        with pytest.raises(err.BusinessRuleViolation):
            public_services.update_unit_profile(
                profile,
                {"expected_version": profile.row_version, "public_slug": "changed-slug"},
                actor=env["owner"],
            )

    def test_update_writes_an_audit_event(self, published_unit):
        env = published_unit()
        public_services.update_unit_profile(
            env["profile"],
            {"expected_version": env["profile"].row_version, "is_featured": True},
            actor=env["owner"],
        )
        assert AuditEvent.objects.filter(
            company=env["company"], action="units.public_profile_updated"
        ).exists()

    def test_internal_payload_stays_internal(self, published_unit):
        """Payload-и дохилӣ ID-и дохилиро дорад — маҳз барои ҳамин public нест."""
        env = published_unit()
        payload = public_services.unit_internal_payload(env["profile"])
        assert payload["unit"] == str(env["unit"].pk)
        assert payload["row_version"] == env["profile"].row_version
        assert payload["public_status"] == "available"


class TestPermissionRegistry:
    @pytest.mark.parametrize("code", UNIT_PERMISSIONS)
    def test_permission_is_registered(self, code):
        assert code in ALL_CODES

    def test_permission_codes_are_unique(self):
        assert len(ALL_CODES) == len(set(ALL_CODES))

    def test_director_receives_the_full_unit_publication_set(self):
        grant = ROLE_TEMPLATES["director"][1]
        for code in UNIT_PERMISSIONS:
            assert code in grant, code

    def test_branch_manager_may_only_look(self):
        grant = ROLE_TEMPLATES["branch_manager"][1]
        assert "units.public_view_config" in grant
        assert "units.public_publish" not in grant
        assert "units.public_bulk_manage" not in grant

    def test_sales_agent_cannot_publish(self):
        assert "units.public_publish" not in ROLE_TEMPLATES["sales_agent"][1]
