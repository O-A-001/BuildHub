"""Phase 4.5 — cache-и каталоги квартираҳо ва бекоркунии он (§8-и қарордод).

Cache-и каталог generation-based аст: ҳеҷ калид нест карда намешавад, балки
рақами насл (generation) зиёд мешавад ва ҳамаи калидҳои кӯҳна фавран
«дастнорас» мегарданд. Ин ду чизро кафолат медиҳад, ки ҳар ду дар ин ҷо
санҷида мешаванд:

* пас аз ҲАР ҳодисаи §8 калиди нав сохта мешавад ва ҷавоби кӯҳна дигар пайдо
  намешавад;
* generation-и ширкати A ба ширкати B ҳеҷ иртибот надорад.

Инчунин муҳофизи регрессия: cache-и БИНО ва ЛОИҲА (Phase 4.3/4.4) бояд
мустақил монад — вагарна ҳар тағйири нархи як хона тамоми саҳифаҳои биноро
низ мепартофт.
"""

from __future__ import annotations

from decimal import Decimal

import pytest
from django.core.cache import cache

from apps.files.models import FileObject
from apps.projects.models import Project
from apps.properties import public_cache, public_services
from apps.properties.models import (
    Building,
    Floor,
    Unit,
    UnitFeatureDefinition,
    UnitFeatureValue,
    UnitPublicTranslation,
)
from apps.public_site import services as site_services
from apps.public_site.models import PublicSiteSettings

pytestmark = [pytest.mark.django_db]


@pytest.fixture(autouse=True)
def _clear_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def world(make_company):
    """Ширкат + лоиҳа + бино + ошёна + як объект (бе ниёз ба нашр)."""

    def _make(name="Alpha", slug="alpha"):
        company, owner, _ = make_company(name=name, slug=slug)
        site = site_services.ensure_site_settings(company)
        site.status = PublicSiteSettings.Status.PUBLISHED
        site.is_enabled = True
        site.save()
        project = Project.objects.create(
            company=company, name="P", code=f"P-{slug}", status=Project.Status.ACTIVE
        )
        building = Building.objects.create(
            company=company, project=project, name="B", code=f"B-{slug}"
        )
        floor = Floor.objects.create(company=company, building=building, number=1)
        unit = Unit.objects.create(
            company=company,
            project=project,
            building=building,
            floor=floor,
            number="1",
            status=Unit.Status.AVAILABLE,
            is_active=True,
            total_area=Decimal("50.00"),
            currency="TJS",
            final_price=Decimal("100000.00"),
        )
        return {
            "company": company,
            "owner": owner,
            "site": site,
            "project": project,
            "building": building,
            "floor": floor,
            "unit": unit,
            "profile": public_services.ensure_unit_profile(unit),
        }

    return _make


def generation(company):
    return public_cache.get_apartments_generation(company.pk)


# =============================================================================
# Шакли калид ва нормализатсияи дархост
# =============================================================================


class TestCacheKey:
    def test_key_follows_the_contract_shape(self, world):
        env = world()
        key = public_cache.apartments_cache_key(env["company"].pk, locale="tg", params={"rooms": 2})
        prefix, company_id, gen, locale, digest = key.split(":")
        assert prefix == public_cache.APARTMENTS_KEY_PREFIX
        assert company_id == str(env["company"].pk)
        assert gen == generation(env["company"])
        assert locale == "tg"
        assert len(digest) == 40  # sha1 hex

    def test_two_tenants_never_share_a_key(self, world):
        alpha = world(name="Alpha", slug="alpha")
        beta = world(name="Beta", slug="beta")
        params = {"rooms": 2, "sort": "price_asc"}
        assert public_cache.apartments_cache_key(
            alpha["company"].pk, locale="tg", params=params
        ) != public_cache.apartments_cache_key(beta["company"].pk, locale="tg", params=params)

    def test_locale_is_part_of_the_key(self, world):
        env = world()
        keys = {
            public_cache.apartments_cache_key(env["company"].pk, locale=locale, params={})
            for locale in ("tg", "ru", "en")
        }
        assert len(keys) == 3

    def test_parameter_order_does_not_change_the_key(self, world):
        env = world()
        first = public_cache.apartments_cache_key(
            env["company"].pk, locale="tg", params={"rooms": 2, "sort": "newest"}
        )
        second = public_cache.apartments_cache_key(
            env["company"].pk, locale="tg", params={"sort": "newest", "rooms": 2}
        )
        assert first == second

    def test_list_values_are_sorted_and_deduplicated(self):
        assert public_cache.normalize_apartment_query(
            {"features": ["balcony", "parking", "balcony"]}
        ) == public_cache.normalize_apartment_query({"features": ["parking", "balcony"]})

    def test_empty_values_are_dropped(self):
        assert public_cache.normalize_apartment_query(
            {"rooms": 2, "search": "", "project": None}
        ) == public_cache.normalize_apartment_query({"rooms": 2})

    def test_normalization_is_deterministic_across_calls(self):
        params = {"b": [3, 1, 2], "a": "x", "c": True}
        assert public_cache.normalize_apartment_query(params) == (
            public_cache.normalize_apartment_query(params)
        )

    def test_a_huge_value_cannot_blow_up_the_key(self, world):
        env = world()
        key = public_cache.apartments_cache_key(
            env["company"].pk, locale="tg", params={"search": "x" * 100_000}
        )
        assert len(key) < 250  # ҳадди амалии memcached/redis

    def test_payload_round_trip(self, world):
        env = world()
        key = public_cache.apartments_cache_key(env["company"].pk, locale="tg", params={})
        assert public_cache.get_apartments_payload(key) is None
        public_cache.set_apartments_payload(key, {"count": 1})
        assert public_cache.get_apartments_payload(key) == {"count": 1}


# =============================================================================
# Ҳодисаҳои бекоркунӣ (§8)
# =============================================================================


class TestInvalidationEvents:
    """Ҳар тест як ҳодисаи қарордодро тақлид мекунад."""

    def _assert_bumped(self, env, action):
        before = generation(env["company"])
        key_before = public_cache.apartments_cache_key(
            env["company"].pk, locale="tg", params={"rooms": 2}
        )
        public_cache.set_apartments_payload(key_before, {"stale": True})

        action()

        after = generation(env["company"])
        key_after = public_cache.apartments_cache_key(
            env["company"].pk, locale="tg", params={"rooms": 2}
        )
        assert after != before, "generation зиёд нашуд"
        assert key_after != key_before
        # Ҷавоби кӯҳна дигар пайдо намешавад: селектор танҳо калиди навро мехонад.
        assert public_cache.get_apartments_payload(key_after) is None

    def test_unit_status_change(self, world):
        env = world()
        unit = env["unit"]

        def act():
            unit.status = Unit.Status.SOLD
            unit.save(update_fields=["status"])

        self._assert_bumped(env, act)

    def test_unit_price_change(self, world):
        env = world()
        unit = env["unit"]

        def act():
            unit.final_price = Decimal("222222.00")
            unit.save(update_fields=["final_price"])

        self._assert_bumped(env, act)

    def test_unit_area_change(self, world):
        env = world()
        unit = env["unit"]

        def act():
            unit.total_area = Decimal("77.00")
            unit.save(update_fields=["total_area"])

        self._assert_bumped(env, act)

    def test_unit_type_change(self, world):
        env = world()
        unit = env["unit"]

        def act():
            unit.rooms = 4
            unit.save(update_fields=["rooms"])

        self._assert_bumped(env, act)

    def test_feature_value_change(self, world):
        env = world()

        def act():
            definition = UnitFeatureDefinition.objects.create(
                company=env["company"], code="balcony", name="Балкон"
            )
            UnitFeatureValue.objects.create(
                company=env["company"],
                unit=env["unit"],
                feature=definition,
                value_boolean=True,
            )

        self._assert_bumped(env, act)

    def test_global_feature_definition_invalidates_every_tenant(self, world):
        """Таърифи глобалӣ ба ҳамаи ширкатҳо дахл дорад."""
        alpha = world(name="Alpha", slug="alpha")
        beta = world(name="Beta", slug="beta")
        before_alpha = generation(alpha["company"])
        before_beta = generation(beta["company"])

        UnitFeatureDefinition.objects.create(company=None, code="global-view", name="Манзара")

        assert generation(alpha["company"]) != before_alpha
        assert generation(beta["company"]) != before_beta

    def test_public_profile_update(self, world):
        env = world()

        def act():
            public_services.update_unit_profile(
                env["profile"],
                {"expected_version": env["profile"].row_version, "display_order": 3},
                actor=env["owner"],
            )

        self._assert_bumped(env, act)

    def test_public_translation_change(self, world):
        env = world()

        def act():
            UnitPublicTranslation.objects.create(
                profile=env["profile"], locale="tg", public_title="Ном"
            )

        self._assert_bumped(env, act)

    def test_media_metadata_change(self, world):
        env = world()

        def act():
            FileObject.objects.create(
                company=env["company"],
                uploaded_by=env["owner"],
                category="public-units",
                original_filename="x.png",
                object_key="k",
                bucket="test",
                content_type="image/png",
                size=1,
                status=FileObject.Status.READY,
                is_private=False,
            )

        self._assert_bumped(env, act)

    def test_reservation_create_hold_expire_and_cancel(self, world):
        """Банд ҳолати оммавии объектро иваз мекунад — ҳар се ҳодиса муҳим аст."""
        from apps.crm.models import CRMContact
        from apps.reservations.models import Reservation

        env = world()
        contact = CRMContact.objects.create(company=env["company"], display_name="Муштарӣ")

        created: dict[str, Reservation] = {}

        def create():
            created["row"] = Reservation.objects.create(
                company=env["company"],
                unit=env["unit"],
                contact=contact,
                reservation_number="RES-CACHE-1",
                status=Reservation.Status.ACTIVE,
                currency="TJS",
            )

        self._assert_bumped(env, create)

        def expire():
            row = created["row"]
            row.status = Reservation.Status.EXPIRED
            row.save(update_fields=["status"])

        self._assert_bumped(env, expire)

        def cancel():
            row = created["row"]
            row.status = Reservation.Status.CANCELLED
            row.save(update_fields=["status"])

        self._assert_bumped(env, cancel)

    def test_project_publication_change(self, world):
        env = world()

        def act():
            env["project"].status = Project.Status.ARCHIVED
            env["project"].save(update_fields=["status"])

        self._assert_bumped(env, act)

    def test_building_publication_change(self, world):
        env = world()

        def act():
            public_services.ensure_profile(env["building"])

        self._assert_bumped(env, act)

    def test_floor_publication_change(self, world):
        env = world()

        def act():
            public_services.ensure_floor_profile(env["floor"])

        self._assert_bumped(env, act)

    def test_public_site_state_change(self, world):
        env = world()

        def act():
            env["site"].is_enabled = False
            env["site"].save(update_fields=["is_enabled"])

        self._assert_bumped(env, act)

    def test_tenant_state_change(self, world):
        env = world()

        def act():
            company = env["company"]
            company.status = company.Status.SUSPENDED
            company.save(update_fields=["status"])

        self._assert_bumped(env, act)

    def test_publish_and_unpublish(self, world):
        env = world()
        profile = env["profile"]

        def act():
            profile.is_public = True
            profile.save(update_fields=["is_public"])

        self._assert_bumped(env, act)


# =============================================================================
# Изолятсия
# =============================================================================


class TestIsolation:
    def test_one_tenants_change_never_touches_another(self, world):
        alpha = world(name="Alpha", slug="alpha")
        beta = world(name="Beta", slug="beta")
        before_beta = generation(beta["company"])

        alpha["unit"].status = Unit.Status.SOLD
        alpha["unit"].save(update_fields=["status"])

        assert generation(beta["company"]) == before_beta

    def test_apartment_invalidation_does_not_reset_the_building_cache(self, world):
        """Cache-и бино ва каталог мустақиланд — вагарна ҳар тағйири хона
        тамоми саҳифаҳои биноро низ мепартофт."""
        env = world()
        before_buildings = public_cache.get_generation(env["company"].pk)

        public_cache.invalidate_apartments(env["company"].pk)

        assert public_cache.get_generation(env["company"].pk) == before_buildings

    def test_building_invalidation_still_works(self, world):
        """Муҳофизи регрессия: функсияи мавҷудаи Phase 4.4 нашикастааст."""
        env = world()
        before = public_cache.get_generation(env["company"].pk)
        public_cache.invalidate_company(env["company"].pk)
        assert public_cache.get_generation(env["company"].pk) == before + 1

    def test_generation_starts_at_a_stable_value(self, make_company):
        company, _owner, _ = make_company(name="Fresh", slug="fresh")
        cache.clear()
        assert public_cache.get_apartments_generation(company.pk) == "1-1"
