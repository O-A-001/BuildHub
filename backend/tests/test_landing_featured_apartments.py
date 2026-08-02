"""Phase 4.5 §5/§111 — блоки «Featured apartments» дар саҳифаи асосӣ.

Каталог (`/api/public/v1/apartments/`) ва блоки «Featured» дар саҳифаи асосӣ
ду тирезаи ЯК сарҳади оммавӣ мебошанд. То Phase 4.5 блоки «Featured» ҳолати
ИНВЕНТАРИИ квартираро мехонд (`status=AVAILABLE` + фаъол будани лоиҳа/бино) ва
дар бораи `UnitPublicProfile` чизе намедонист. Натиҷа ду ихтилофи воқеӣ буд:

1. квартираи ҳеҷ гоҳ нашрнашуда (профили `draft`) дар саҳифаи асосӣ бо нарх,
   масоҳат ва расми худ пайдо мешуд, дар ҳоле ки каталог онро намедод;
2. `unpublish` квартираро аз каталог мебаровард, вале дар блоки «Featured»
   мемонд — яъне қоидаи §111 («фавран аз каталог, featured ва cache хориҷ»)
   иҷро намешуд.

Ҳамчунин парчамҳои худи БЛОК (`settings.show_price|show_area|show_status`) дар
муҳаррир вуҷуд доштанд, вале ба payload татбиқ намешуданд — хомӯш кардани онҳо
ҳеҷ таъсире надошт.

Ин тестҳо маҳз ҳамон се инвариантро мебанданд.
"""

from __future__ import annotations

from decimal import Decimal

import pytest
from django.core.cache import cache as django_cache

from apps.properties import public_services
from apps.public_site import landing_services
from tests.test_apartment_catalog_api import (  # noqa: F401 — фикстураҳои муштарак
    make_unit,
    publish_unit,
    tenant,
)

pytestmark = [pytest.mark.django_db, pytest.mark.api]


@pytest.fixture(autouse=True)
def _cache_and_hosts(settings):
    django_cache.clear()
    settings.ALLOWED_HOSTS = ["testserver", "localhost", ".localhost"]
    yield
    django_cache.clear()


def _featured_settings(**overrides):
    values = {"schema_version": 1, "mode": "newest", "limit": 6, "sort": "newest"}
    values.update(overrides)
    return values


def _cards(company, **settings_overrides):
    """Кортҳои блок ҳамон тавре, ки ба payload-и оммавӣ мераванд."""
    settings = _featured_settings(**settings_overrides)
    units = landing_services._visible_units_for(company, settings)
    return landing_services._apartment_cards(units, company, settings)


@pytest.fixture
def env(tenant):  # noqa: F811 — фикстураи импортшуда
    data = tenant()
    company, owner = data["company"], data["owner"]
    floor = data["floors"][0][0]
    published_unit = make_unit(
        company,
        data["project"],
        data["building"],
        floor,
        number="101",
        final_price=Decimal("250000.00"),
        # Парчами ИНВЕНТАРӢ — саҳифаи ошёнаи 4.4 маҳз ҳаминро мехонад. Он ҳеҷ
        # гоҳ ҷои қарори нашри 4.5-ро намегирад: ҳарду бояд дуруст бошанд.
        is_public=True,
    )
    draft_unit = make_unit(
        company,
        data["project"],
        data["building"],
        floor,
        number="102",
        final_price=Decimal("999999.00"),
        is_public=True,
    )
    # Квартираи дуюм профил дорад, вале ҲЕҶ ГОҲ нашр нашудааст.
    public_services.ensure_unit_profile(draft_unit)
    profile = publish_unit(published_unit, owner, title="Квартираи нашршуда")
    data.update({"published_unit": published_unit, "draft_unit": draft_unit, "profile": profile})
    return data


class TestFeaturedRespectsPublication:
    def test_unpublished_unit_never_reaches_the_homepage(self, env):
        """Профили `draft` — квартира дар блок нест (§5)."""
        keys = {card["key"] for card in _cards(env["company"])}
        assert env["profile"].public_slug in keys
        assert "102" not in {card.get("number") for card in _cards(env["company"])}
        assert len(keys) == 1

    def test_unpublish_removes_the_card_immediately(self, env):
        """§111: `unpublish` -> фавран ҳам аз каталог, ҳам аз «Featured»."""
        assert len(_cards(env["company"])) == 1
        profile = env["profile"]
        public_services.unpublish_unit(
            profile, expected_version=profile.row_version, actor=env["owner"]
        )
        assert _cards(env["company"]) == []

    def test_hidden_visibility_flag_removes_the_card(self, env):
        profile = env["profile"]
        profile.is_public = False
        profile.save(update_fields=["is_public"])
        assert _cards(env["company"]) == []


class TestFeaturedRespectsVisibilityFlags:
    def test_profile_show_price_false_hides_the_price(self, env):
        profile = env["profile"]
        profile.show_price = False
        profile.save(update_fields=["show_price"])
        card = _cards(env["company"])[0]
        assert card["price"] is None
        assert card["currency"] == ""

    def test_profile_show_area_false_hides_the_area(self, env):
        profile = env["profile"]
        profile.show_area = False
        profile.save(update_fields=["show_area"])
        assert _cards(env["company"])[0]["area"] is None

    def test_profile_show_floor_false_hides_the_floor(self, env):
        profile = env["profile"]
        profile.show_floor = False
        profile.save(update_fields=["show_floor"])
        assert _cards(env["company"])[0]["floor"] is None

    def test_block_flags_are_applied_to_the_payload(self, env):
        """Парчамҳои худи блок пеш аз ин комилан бесамар буданд."""
        visible = _cards(env["company"])[0]
        assert visible["price"] is not None
        assert visible["area"] is not None
        assert visible["status"] != ""

        hidden = _cards(env["company"], show_price=False, show_area=False, show_status=False)[0]
        assert hidden["price"] is None
        assert hidden["currency"] == ""
        assert hidden["area"] is None
        assert hidden["status"] == ""

    def test_price_is_a_decimal_string_never_a_float(self, env):
        price = _cards(env["company"])[0]["price"]
        assert isinstance(price, str)
        assert price == "250000.00"


class TestFeaturedIsolation:
    def test_units_of_another_tenant_never_appear(self, env, tenant):  # noqa: F811
        other = tenant(name="Beta", slug="beta")
        other_unit = make_unit(
            other["company"],
            other["project"],
            other["building"],
            other["floors"][0][0],
            number="B-1",
        )
        publish_unit(other_unit, other["owner"], title="Бегона")

        mine = {card["key"] for card in _cards(env["company"])}
        theirs = {card["key"] for card in _cards(other["company"])}
        assert mine.isdisjoint(theirs)
        assert len(mine) == len(theirs) == 1


class TestFloorPreviewRespectsUnitFlags:
    """Саҳифаи ошёна (Phase 4.4) ва профили квартира (Phase 4.5).

    Парчами `show_prices`-и ОШЁНА кушода аст, вале соҳиб нархи ЯК квартираро
    дар муҳаррири 4.5 пинҳон кардааст — саҳифаи ошёна набояд онро нишон диҳад.
    """

    def _floor_payload(self, env, locale="tg"):
        return public_services.floor_detail_payload(
            env["company"],
            locale,
            project_slug=env["project_profile"].public_slug,
            building_slug=env["building_profile"].public_slug,
            floor_identifier=env["floors"][0][1].public_identifier,
        )

    def _card(self, payload, number):
        rows = [row for row in payload["units"] if row["number"] == number]
        return rows[0] if rows else None

    def test_unit_level_hidden_price_is_not_shown_on_the_floor_page(self, env):
        django_cache.clear()
        visible = self._card(self._floor_payload(env), "101")
        assert visible is not None
        assert visible["price"] is not None

        profile = env["profile"]
        profile.show_price = False
        profile.save(update_fields=["show_price"])
        django_cache.clear()

        hidden = self._card(self._floor_payload(env), "101")
        assert hidden["price"] is None

    def test_unit_level_hidden_area_is_not_shown_on_the_floor_page(self, env):
        profile = env["profile"]
        profile.show_area = False
        profile.save(update_fields=["show_area"])
        django_cache.clear()

        assert self._card(self._floor_payload(env), "101")["total_area"] is None

    def test_unit_without_a_public_profile_keeps_phase_44_behaviour(self, env):
        """Квартираи бе қарори 4.5 рафтори кӯҳнаро нигоҳ медорад."""
        legacy = make_unit(
            env["company"],
            env["project"],
            env["building"],
            env["floors"][0][0],
            number="103",
            final_price=Decimal("111000.00"),
            is_public=True,
        )
        assert not hasattr(legacy, "public_profile")
        django_cache.clear()

        card = self._card(self._floor_payload(env), "103")
        assert card is not None
        assert card["price"] is not None
        assert card["total_area"] is not None
