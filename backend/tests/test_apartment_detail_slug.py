"""Phase 4.6 — домени ``public_slug``-и квартира: нормализатсия, калимаҳои
манъшуда, тағйирнопазирии баъди нашр ва таърихи redirect."""

from __future__ import annotations

import pytest
from django.core.cache import cache

from apps.common import exceptions as err
from apps.properties import public_detail, public_services
from apps.properties.models import UnitPublicProfile, UnitPublicSlugHistory

from .test_apartment_detail_support import build_apartment, build_tenant, make_unit

pytestmark = [pytest.mark.django_db]


@pytest.fixture(autouse=True)
def _public_hosts(settings):
    settings.ALLOWED_HOSTS = ["testserver", "localhost", ".localhost"]
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def tenant(make_company):
    def _make(name="Alpha", slug="alpha", *, apartments=True):
        return build_tenant(make_company, name, slug, apartments=apartments)

    return _make


@pytest.fixture
def apartment(tenant):
    return build_apartment(tenant)


class TestGeneration:
    def test_slug_is_built_from_building_code_and_number(self, tenant):
        env = tenant()
        unit = make_unit(env["company"], env["project"], env["building"], number="404")
        assert public_services.build_unit_slug(unit) == "b1-404"

    def test_public_title_wins_when_provided(self, tenant):
        env = tenant()
        unit = make_unit(env["company"], env["project"], env["building"], number="404")
        assert public_services.build_unit_slug(unit, source="Lux Penthouse 5") == "lux-penthouse-5"

    def test_cyrillic_title_falls_back_to_the_latin_base(self, tenant):
        """``slugify`` ҳарфи ғайрилотиниро мепартояд — «Квартираи Люкс 5» ба
        «5» табдил меёфт. Чунин slug роҳи бемаънӣ ва қариб ҳатман бархӯранда
        месохт, бинобар ин ҷуфти «коди бино + рақам» ба кор меравад."""
        env = tenant()
        unit = make_unit(env["company"], env["project"], env["building"], number="404")
        assert public_services.build_unit_slug(unit, source="Квартираи Люкс 5") == "b1-404"

    def test_collision_gets_a_numeric_suffix(self, tenant):
        env = tenant()
        taken = make_unit(env["company"], env["project"], env["building"], number="999")
        profile = public_services.ensure_unit_profile(taken)
        UnitPublicProfile.objects.filter(pk=profile.pk).update(public_slug="b1-404")
        second = make_unit(env["company"], env["project"], env["building"], number="404")
        assert public_services.build_unit_slug(second) == "b1-404-2"

    def test_reserved_word_never_becomes_a_bare_slug(self, tenant):
        env = tenant()
        unit = make_unit(env["company"], env["project"], env["building"], number="1")
        candidate = public_services.build_unit_slug(unit, source="filter-options")
        assert candidate != "filter-options"
        assert candidate.startswith("filter-options-")

    def test_reserved_set_covers_the_neighbouring_routes(self):
        for word in ("apartments", "filter-options", "projects", "sitemap", "robots"):
            assert word in public_services.UNIT_RESERVED_SLUGS


class TestValidation:
    def test_reserved_slug_is_rejected(self, tenant):
        env = tenant()
        unit = make_unit(env["company"], env["project"], env["building"])
        profile = public_services.ensure_unit_profile(unit)
        with pytest.raises(err.ValidationError):
            public_services.update_unit_profile(
                profile,
                {"expected_version": profile.row_version, "public_slug": "filter-options"},
                actor=env["owner"],
            )

    def test_uppercase_slug_is_normalized_not_rejected(self, tenant):
        """Slug case-insensitive аст: ``Apt-101`` ва ``apt-101`` ЯК роҳанд.

        Рад кардани ҳарфи калон корбарро ба хатои бемаънӣ мебурд; ба ҷои он
        қимат ба шакли каноникӣ меояд ва маҳдудияти базавии
        ``Lower(public_slug) + company`` дубораро намемонад.
        """
        env = tenant()
        unit = make_unit(env["company"], env["project"], env["building"])
        profile = public_services.ensure_unit_profile(unit)
        updated = public_services.update_unit_profile(
            profile,
            {"expected_version": profile.row_version, "public_slug": "Apt-101"},
            actor=env["owner"],
        )
        assert updated.public_slug == "apt-101"

    def test_slug_with_spaces_is_rejected(self, tenant):
        env = tenant()
        unit = make_unit(env["company"], env["project"], env["building"])
        profile = public_services.ensure_unit_profile(unit)
        with pytest.raises(err.ValidationError):
            public_services.update_unit_profile(
                profile,
                {"expected_version": profile.row_version, "public_slug": "apt 101"},
                actor=env["owner"],
            )

    def test_published_slug_is_immutable(self, apartment):
        with pytest.raises(err.BusinessRuleViolation):
            public_services.update_unit_profile(
                apartment["profile"],
                {
                    "expected_version": apartment["profile"].row_version,
                    "public_slug": "apt-102",
                },
                actor=apartment["owner"],
            )

    def test_duplicate_slug_inside_the_tenant_is_a_conflict(self, apartment):
        env = apartment
        other = make_unit(env["company"], env["project"], env["building"], number="202")
        profile = public_services.ensure_unit_profile(other)
        with pytest.raises(err.Conflict):
            public_services.update_unit_profile(
                profile,
                {"expected_version": profile.row_version, "public_slug": "apt-101"},
                actor=env["owner"],
            )

    def test_same_slug_is_free_in_another_tenant(self, apartment, tenant):
        other = tenant(name="Beta", slug="beta")
        unit = make_unit(other["company"], other["project"], other["building"])
        profile = public_services.ensure_unit_profile(unit)
        updated = public_services.update_unit_profile(
            profile,
            {"expected_version": profile.row_version, "public_slug": "apt-101"},
            actor=other["owner"],
        )
        assert updated.public_slug == "apt-101"


def _rename_after_unpublish(env, new_slug):
    """Квартираи нашршударо мегирад, ном иваз мекунад ва боз нашр мекунад."""
    profile = public_services.unpublish_unit(
        env["profile"], expected_version=env["profile"].row_version, actor=env["owner"]
    )
    profile = public_services.update_unit_profile(
        profile,
        {"expected_version": profile.row_version, "public_slug": new_slug},
        actor=env["owner"],
    )
    return public_services.publish_unit(
        profile, expected_version=profile.row_version, actor=env["owner"]
    )


class TestRedirectHistory:
    def test_rename_after_unpublish_records_the_old_slug(self, apartment):
        _rename_after_unpublish(apartment, "apt-101-new")
        assert UnitPublicSlugHistory.objects.filter(
            company=apartment["company"], slug="apt-101"
        ).exists()

    def test_old_slug_resolves_to_the_canonical_apartment(self, apartment):
        _rename_after_unpublish(apartment, "apt-101-new")
        payload = public_detail.apartment_detail_payload(apartment["company"], "tg", slug="apt-101")
        assert payload["slug"] == "apt-101-new"
        assert payload["seo"]["canonical_path"] == "/tg/apartments/apt-101-new"

    def test_redirect_target_is_reported_by_the_service(self, apartment):
        _rename_after_unpublish(apartment, "apt-101-new")
        assert (
            public_services.unit_slug_redirect_target(apartment["company"], "apt-101")
            == "apt-101-new"
        )

    def test_history_of_another_tenant_is_invisible(self, apartment, tenant):
        _rename_after_unpublish(apartment, "apt-101-new")
        other = tenant(name="Beta", slug="beta")
        assert public_services.unit_slug_redirect_target(other["company"], "apt-101") is None

    def test_historic_slug_cannot_be_taken_by_another_apartment(self, apartment):
        _rename_after_unpublish(apartment, "apt-101-new")
        other = make_unit(
            apartment["company"], apartment["project"], apartment["building"], number="303"
        )
        profile = public_services.ensure_unit_profile(other)
        with pytest.raises(err.Conflict):
            public_services.update_unit_profile(
                profile,
                {"expected_version": profile.row_version, "public_slug": "apt-101"},
                actor=apartment["owner"],
            )

    def test_generated_slug_skips_the_history(self, apartment):
        _rename_after_unpublish(apartment, "apt-101-new")
        UnitPublicSlugHistory.objects.filter(company=apartment["company"]).update(slug="b1-404")
        unit = make_unit(
            apartment["company"], apartment["project"], apartment["building"], number="404"
        )
        assert public_services.build_unit_slug(unit) == "b1-404-2"

    def test_never_published_profile_leaves_no_history(self, tenant):
        env = tenant()
        unit = make_unit(env["company"], env["project"], env["building"])
        profile = public_services.ensure_unit_profile(unit)
        public_services.update_unit_profile(
            profile,
            {"expected_version": profile.row_version, "public_slug": "still-a-draft"},
            actor=env["owner"],
        )
        assert not UnitPublicSlugHistory.objects.filter(company=env["company"]).exists()

    def test_live_slug_always_wins_over_history(self, apartment):
        """Агар slug-и кӯҳна дубора ба ҳамон профил баргардад, redirect нест."""
        _rename_after_unpublish(apartment, "apt-101-new")
        profile = UnitPublicProfile.objects.get(pk=apartment["profile"].pk)
        UnitPublicSlugHistory.objects.filter(company=apartment["company"]).update(
            slug=profile.public_slug
        )
        assert (
            public_services.unit_slug_redirect_target(apartment["company"], profile.public_slug)
            is None
        )
