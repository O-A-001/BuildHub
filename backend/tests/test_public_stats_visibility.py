"""Инварианти «filter-what-you-show» дар ҳамаи ҷамъбастҳои оммавӣ.

ҚОИДА. Ҳар ҷамъбаст (``Min``/``Max``/``aggregate``) бояд аз ҲАМОН маҷмӯае
ҳисоб шавад, ки корт нишон медиҳад. Вагарна ҷамъбаст маҳз ҳамон қиматеро
бармегардонад, ки соҳиб пинҳон кардааст: агар дар ошёна (ё дар лоиҳа) ЯГОНА
квартираи дастраси нархпинҳон бошад, ``starting_price`` айнан нархи ӯст ва
парчами ``show_price`` бемаъно мешавад.

Ин файл ҳамон қоидаро дар ПАНҶ ҷои мустақил мебандад, зеро камбудӣ маҳз аз
такрори парокандаи қоида ба вуҷуд омада буд:

1. ``statistics.starting_price``-и БИНО — парчами ``show_prices``-и бино;
2. ``statistics.starting_price``-и ОШЁНА — парчами ``show_price``-и квартира;
3. ``statistics.minimum_area/maximum_area`` — парчами ``show_area``-и квартира;
4. корти бино, корти лоиҳа ва маркери харита — ҳамон парчами квартира;
5. пул дар ``statistics`` — сатри Decimal, ҲЕҶ ГОҲ float-и JSON.
"""

from __future__ import annotations

import json
from decimal import Decimal

import pytest
from django.core.cache import cache

from apps.properties import public_services
from apps.properties.models import Unit
from tests.test_public_buildings import make_building, make_project, make_site

pytestmark = [pytest.mark.django_db, pytest.mark.api]

HOST = "alpha.localhost"


@pytest.fixture(autouse=True)
def _public_hosts(settings):
    settings.ALLOWED_HOSTS = ["testserver", "localhost", ".localhost"]
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def env(make_company):
    """Бино бо ду ошёна; дар ҳар ошёна як квартираи ДАСТРАС.

    ``make_building`` барои ошёнаи ``n`` квартираи дастрасро бо нархи
    ``500000 + n*10000`` ва масоҳати ``50.00`` месозад, бинобар ин нархи
    ибтидоии бино ``500000.00`` аст ва ҳудуди масоҳат ``50.00``–``70.00``.
    """
    company, owner, _ = make_company(name="Alpha", slug="alpha")
    make_site(company)
    project, project_profile = make_project(company, owner)
    building, profile, floors = make_building(company, owner, project)
    return {
        "company": company,
        "owner": owner,
        "project": project,
        "project_profile": project_profile,
        "building": building,
        "profile": profile,
        "floors": floors,
    }


def building_url(env_, locale="tg"):
    return (
        f"/api/public/v1/projects/{env_['project_profile'].public_slug}"
        f"/buildings/{env_['profile'].public_slug}/?locale={locale}"
    )


def floor_url(env_, index=0, locale="tg"):
    return (
        f"/api/public/v1/projects/{env_['project_profile'].public_slug}"
        f"/buildings/{env_['profile'].public_slug}"
        f"/floors/{env_['floors'][index][1].public_identifier}/?locale={locale}"
    )


def available_unit(env_, floor_index=0) -> Unit:
    floor = env_["floors"][floor_index][0]
    unit = Unit.objects.filter(floor=floor, status=Unit.Status.AVAILABLE).first()
    assert unit is not None
    return unit


def hide(unit: Unit, **flags) -> None:
    """Парчами Phase 4.5-и як квартираро хомӯш мекунад."""
    profile = public_services.ensure_unit_profile(unit)
    for name, value in flags.items():
        setattr(profile, name, value)
    profile.save(update_fields=list(flags))
    cache.clear()


class TestBuildingStatistics:
    def test_hidden_prices_remove_starting_price_from_statistics(self, api, env):
        """[BLOCKER] ``show_prices=False`` бояд БЛОКИ statistics-ро ҳам бандад.

        Саҳифаи бино тамоми ``statistics``-ро ҳамчун ``<dl>`` render мекунад ва
        ба калиди ``starting_price`` барчаспи «Нархи ибтидоӣ» мегузорад, яъне
        меҳмон маҳз нархи пинҳонкардаро мебинад.
        """
        body = api.get(building_url(env), HTTP_HOST=HOST).json()
        assert body["statistics"]["starting_price"] == "500000.00"

        profile = env["profile"]
        profile.show_prices = False
        profile.save(update_fields=["show_prices"])
        cache.clear()

        response = api.get(building_url(env), HTTP_HOST=HOST)
        body = response.json()
        assert body["starting_price"] is None
        assert body["statistics"]["starting_price"] is None
        assert "500000" not in response.content.decode()

    def test_unit_level_flag_hides_price_from_building_aggregate(self, api, env):
        """[MAJOR] Нархи як квартира набояд аз ҷамъбасти БИНО барқарор шавад."""
        hide(available_unit(env, 0), show_price=False)

        response = api.get(building_url(env), HTTP_HOST=HOST)
        body = response.json()
        # Квартираи ошёнаи 1 (510000) ҳанӯз намоён аст — ҷамъбаст ба он мегузарад.
        assert body["statistics"]["starting_price"] == "510000.00"
        assert body["starting_price"] == "510000.00"
        assert "500000" not in response.content.decode()

    def test_all_units_hidden_leaves_no_starting_price(self, api, env):
        for index in (0, 1):
            hide(available_unit(env, index), show_price=False)
        body = api.get(building_url(env), HTTP_HOST=HOST).json()
        assert body["statistics"]["starting_price"] is None
        assert body["starting_price"] is None

    def test_unit_level_flag_hides_area_from_building_aggregate(self, api, env):
        """[MAJOR] ``statistics.minimum_area`` масоҳати дақиқи квартираи
        пинҳонро медод."""
        body = api.get(building_url(env), HTTP_HOST=HOST).json()
        assert body["statistics"]["minimum_area"] == "50.00"

        for index in (0, 1):
            hide(available_unit(env, index), show_area=False)

        response = api.get(building_url(env), HTTP_HOST=HOST)
        body = response.json()
        assert body["statistics"]["minimum_area"] == "60.00"
        assert "50.00" not in response.content.decode()

    def test_statistics_money_is_decimal_string_not_float(self, api, env):
        """[MAJOR] Пул дар ``statistics`` — сатри Decimal, на float-и JSON.

        Фарзанди пешфарзи ``DictField`` ``_UnvalidatedField`` аст, бинобар ин
        ``Decimal`` бетағйир мегузашт ва ``JSONEncoder``-и DRF онро
        ``float(obj)`` мекард: ``"starting_price": 500000.0`` дар ҳоле ки
        frontend ``string | null`` эълон кардааст ва ҳамаи роҳҳои дигар
        ``_money_string`` медиҳанд. Санҷиш маҳз ба МАТНИ хоми JSON меравад —
        ``json.loads`` фарқи ``500000.0`` ва ``"500000.00"``-ро нигоҳ медорад,
        вале муқоисаи ададӣ онро пинҳон мекард.
        """
        raw = api.get(building_url(env), HTTP_HOST=HOST).content.decode()
        parsed = json.loads(raw)

        assert parsed["statistics"]["starting_price"] == "500000.00"
        assert isinstance(parsed["statistics"]["starting_price"], str)
        assert isinstance(parsed["statistics"]["minimum_area"], str)
        assert parsed["statistics"]["minimum_area"] == "50.00"
        assert '"starting_price": 500000.0' not in raw
        assert '"minimum_area": 50.0' not in raw

    def test_fractional_money_keeps_two_decimals(self, api, env):
        """``Decimal("499999.55")`` бояд айнан ҳамин тавр барояд, на ``499999.55...``."""
        unit = available_unit(env, 0)
        unit.final_price = Decimal("499999.55")
        unit.current_price = Decimal("499999.55")
        unit.save(update_fields=["final_price", "current_price"])
        cache.clear()
        parsed = json.loads(api.get(building_url(env), HTTP_HOST=HOST).content.decode())
        assert parsed["statistics"]["starting_price"] == "499999.55"
        assert parsed["starting_price"] == "499999.55"


class TestFloorStatistics:
    def test_unit_level_flag_hides_price_from_floor_aggregate(self, api, env):
        """[MAJOR] Дар ошёна ЯГОНА квартираи дастрас аст — ҷамъбаст маҳз нархи ӯ."""
        body = api.get(floor_url(env, 0), HTTP_HOST=HOST).json()
        assert body["statistics"]["starting_price"] == "500000.00"
        assert body["units"][0]["price"] == "500000.00"

        hide(available_unit(env, 0), show_price=False)

        response = api.get(floor_url(env, 0), HTTP_HOST=HOST)
        body = response.json()
        assert body["units"][0]["price"] is None
        assert body["statistics"]["starting_price"] is None
        assert "500000" not in response.content.decode()

    def test_unit_level_flag_hides_area_from_floor_aggregate(self, api, env):
        """[MAJOR] ``minimum_area``/``maximum_area`` масоҳати дақиқро медоданд."""
        body = api.get(floor_url(env, 0), HTTP_HOST=HOST).json()
        assert body["statistics"]["minimum_area"] == "50.00"

        hide(available_unit(env, 0), show_area=False)

        response = api.get(floor_url(env, 0), HTTP_HOST=HOST)
        body = response.json()
        assert body["units"][0]["total_area"] is None
        assert body["statistics"]["minimum_area"] == "60.00"
        assert "50.00" not in response.content.decode()

    def test_floor_flag_hides_every_area_bound(self, api, env):
        floor_profile = env["floors"][0][1]
        floor_profile.show_areas = False
        floor_profile.save(update_fields=["show_areas"])
        cache.clear()
        body = api.get(floor_url(env, 0), HTTP_HOST=HOST).json()
        assert body["statistics"]["minimum_area"] is None
        assert body["statistics"]["maximum_area"] is None

    def test_floor_statistics_money_is_decimal_string(self, api, env):
        parsed = json.loads(api.get(floor_url(env, 0), HTTP_HOST=HOST).content.decode())
        assert parsed["statistics"]["starting_price"] == "500000.00"
        assert isinstance(parsed["statistics"]["minimum_area"], str)


class TestBuildingCard:
    def test_card_starting_price_respects_unit_flag(self, api, env):
        """Корти рӯйхати бино ҳамон гейтро мегирад, ки саҳифаи он."""
        url = f"/api/public/v1/projects/{env['project_profile'].public_slug}/buildings/?locale=tg"
        body = api.get(url, HTTP_HOST=HOST).json()
        assert body["results"][0]["starting_price"] == "500000.00"

        hide(available_unit(env, 0), show_price=False)

        response = api.get(url, HTTP_HOST=HOST)
        assert response.json()["results"][0]["starting_price"] == "510000.00"
        assert "500000" not in response.content.decode()


class TestLandingProjectCard:
    """[MAJOR] Корти лоиҳа дар саҳифаи асосӣ — ҳамон ``Min("final_price")``-и хом."""

    @staticmethod
    def _card(env_):
        from apps.public_site import landing_services

        projects = landing_services._visible_projects_for(env_["company"], {"limit": 6})
        return landing_services._project_cards(projects, env_["company"])[0]

    def test_project_card_starting_price_respects_unit_flag(self, env):
        # Муқоиса тавассути ``Decimal``: ``Min`` дар SQLite миқёсро гум мекунад
        # (``500000`` ба ҷои ``500000.00``), дар ҳоле ки PostgreSQL онро нигоҳ
        # медорад. Маънои тест нарх аст, на форматкунӣ.
        assert Decimal(self._card(env)["starting_price"]) == Decimal("500000.00")
        hide(available_unit(env, 0), show_price=False)
        assert Decimal(self._card(env)["starting_price"]) == Decimal("510000.00")

    def test_all_hidden_leaves_no_project_starting_price(self, env):
        for index in (0, 1):
            hide(available_unit(env, index), show_price=False)
        assert self._card(env)["starting_price"] is None


class TestCacheInvalidation:
    """[MAJOR] Парчам бе бекоркунии кэш = парчами бемаъно.

    Ҳамаи тестҳои боло ``hide()``-ро истифода мебаранд, ки ``cache.clear()``
    мекунад — яъне онҳо камбудии бекоркуниро ПИНҲОН мекунанд. Ин ҷо кэш
    ҚАСДАН тоза карда НАМЕШАВАД: ҷавоб аввал кэш мешавад, баъд парчам иваз
    мегардад, ва ҷавоби дуюм бояд НАВ бошад.

    Бе сигнали ``properties.UnitPublicProfile`` соҳиб нархро пинҳон мекард,
    саҳифаро мекушод ва ҳамон нархро мебинад — то охири TTL.
    """

    @staticmethod
    def _hide_without_clearing(unit: Unit, **flags) -> None:
        profile = public_services.ensure_unit_profile(unit)
        for name, value in flags.items():
            setattr(profile, name, value)
        profile.save(update_fields=list(flags))

    def test_building_statistics_refresh_when_a_unit_flag_changes(self, api, env):
        first = api.get(building_url(env), HTTP_HOST=HOST).json()
        assert first["statistics"]["starting_price"] == "500000.00"

        self._hide_without_clearing(available_unit(env, 0), show_price=False)

        second = api.get(building_url(env), HTTP_HOST=HOST).json()
        assert second["statistics"]["starting_price"] == "510000.00"

    def test_project_detail_refreshes_when_a_unit_flag_changes(self, api, env):
        url = f"/api/public/v1/projects/{env['project_profile'].public_slug}/?locale=tg"
        assert api.get(url, HTTP_HOST=HOST).json()["starting_price"] == "500000.00"

        self._hide_without_clearing(available_unit(env, 0), show_price=False)

        assert api.get(url, HTTP_HOST=HOST).json()["starting_price"] == "510000.00"


class TestProjectDetail:
    """[MAJOR] Саҳифаи ЛОИҲА — роҳи ЧОРУМи ҳамон ихроҷ.

    Аудити 4.15 се роҳро баст (бино, ошёна, маркер), вале
    ``apps/projects/public_services.py`` дар ТАМОМИ файл ягон истинод ба
    ``UnitPublicProfile`` надошт: ``_effective_price`` ва ``area_stats``
    ҳанӯз аз ``Min``/``Max``-и ХОМ мерафтанд. Ин ҷо ҳарду инвариант ва
    формати пул баста мешаванд.
    """

    @staticmethod
    def _url(env_, locale="tg"):
        return f"/api/public/v1/projects/{env_['project_profile'].public_slug}/?locale={locale}"

    def _body(self, api, env_):
        response = api.get(self._url(env_), HTTP_HOST=HOST)
        assert response.status_code == 200
        return response.json()

    def test_project_starting_price_respects_the_unit_flag(self, api, env):
        assert self._body(api, env)["starting_price"] == "500000.00"
        hide(available_unit(env, 0), show_price=False)
        assert self._body(api, env)["starting_price"] == "510000.00"

    def test_apartment_summary_starting_price_respects_the_unit_flag(self, api, env):
        assert self._body(api, env)["apartment_summary"]["starting_price"] == "500000.00"
        hide(available_unit(env, 0), show_price=False)
        assert self._body(api, env)["apartment_summary"]["starting_price"] == "510000.00"

    def test_apartment_summary_area_respects_the_unit_flag(self, api, env):
        summary = self._body(api, env)["apartment_summary"]
        assert summary["minimum_area"] == "50.00"
        # ДИҚҚАТ: ҳар ду ошёнаи фикстура ҳамон се масоҳатро доранд
        # (50/60/70), бинобар ин пинҳон кардани ЯК ошёна ҳеҷ чизро иваз
        # намекунад — ҳудуди поёнӣ бояд танҳо вақте ҳаракат кунад, ки ҲАМАИ
        # объектҳои 50.00 пинҳон шаванд. Тести аввалини ман маҳз дар ҳамин
        # ҷо хато буд ва «камбудӣ» нишон медод, дар ҳоле ки код дуруст буд.
        for unit in Unit.objects.filter(building=env["building"], total_area=Decimal("50.00")):
            hide(unit, show_area=False)
        moved = self._body(api, env)["apartment_summary"]
        assert moved["minimum_area"] == "60.00"

    def test_money_and_area_are_decimal_strings_not_floats(self, api, env):
        """Қарордоди §4: пул ҲАМЕША сатри Decimal, ҳеҷ гоҳ float-и JSON."""
        raw = json.loads(api.get(self._url(env), HTTP_HOST=HOST).content)
        summary = raw["apartment_summary"]
        for key in ("starting_price", "minimum_area", "maximum_area"):
            assert isinstance(summary[key], str), f"{key} бояд сатр бошад, на {type(summary[key])}"
        assert summary["starting_price"] == "500000.00"
        for key in ("land_area", "building_area"):
            value = raw["statistics"][key]
            assert value is None or isinstance(value, str)


class TestMapMarker:
    """[MAJOR] ``marker_min_final`` низ парчами квартираро сарфи назар мекард."""

    @staticmethod
    def _marker(env_):
        from apps.public_site import views_locations
        from apps.public_site.models import PublicSiteSettings

        site = PublicSiteSettings.objects.get(company=env_["company"])
        payload = views_locations.build_locations_payload(env_["company"], site, "tg")
        return payload["projects"][0]

    @pytest.fixture(autouse=True)
    def _place_project(self, env):
        project = env["project"]
        project.latitude = Decimal("38.575000")
        project.longitude = Decimal("68.790000")
        project.save(update_fields=["latitude", "longitude"])
        cache.clear()

    def test_marker_starting_price_respects_unit_flag(self, env):
        assert self._marker(env)["starting_price"] == "500000.00"
        hide(available_unit(env, 0), show_price=False)
        assert self._marker(env)["starting_price"] == "510000.00"

    def test_marker_drops_currency_when_every_price_is_hidden(self, env):
        for index in (0, 1):
            hide(available_unit(env, index), show_price=False)
        marker = self._marker(env)
        assert marker["starting_price"] is None
        # Валюта бе нарх худаш дар бораи объекти нархпинҳон маълумот медод.
        assert marker["currency"] is None
