"""ҚАРОРДОДИ сарҳади оммавии квартираҳо — маҳз он чизе ки FRONTEND мехонад.

Чаро ин файл вуҷуд дорад
------------------------
Тестҳои мавҷуда маҷмӯи калидҳоро бо ``public_catalog.CARD_FIELDS`` муқоиса
мекарданд — яъне кодро бо ХУДИ ҲАМОН код. Он гуна тест ҳар тағйирро сабз
мегузаронд: кофӣ буд, ки ``CARD_FIELDS``-ро низ тағйир диҳӣ. Дар натиҷа ду
камбудӣ то браузер расид:

* майдони ``filters`` дар ҷавоби каталог филтрҳои ТАТБИҚШУДА дорад, вале UI
  онро ҳамчун ВАРИАНТҲОИ филтр мехонд ва ба ``options.area.min`` мезад;
* корт объектҳои лона (``floor``/``project``/``building``) ва ``features``-и
  объектӣ медиҳад, вале UI ``floor``-и РАҚАМӢ ва ``feature_labels``-и сатрӣ
  интизор буд.

Бинобар ин ин ҷо қарордод ҳамчун МАТНИ САБТШУДА (literal) нигоҳ дошта
мешавад, на ҳамчун истинод ба константаи худи код. Тағйири шакл акнун ду
ҷойро талаб мекунад ва бешуур гузашта наметавонад. Илова бар ин НАВЪИ ҳар
майдон санҷида мешавад — тағйири «объект → рақам» ҳам хомӯшона намегузарад.

Ин файл сарҳадро месанҷад, на доменро: филтркунӣ, тартиб, cache ва
изолятсия дар ``test_apartment_catalog_api.py``,
``test_apartment_catalog_isolation.py`` ва ``test_apartment_detail_api.py``
мемонанд.
"""

from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from typing import Any

import pytest
from django.core.cache import cache

from apps.properties import public_catalog, public_detail
from apps.properties.models import FinishingType
from apps.properties.public_serializers import PublicApartmentCatalogCardSerializer
from apps.properties.public_serializers_detail import PublicApartmentDetailSerializer
from apps.public_site.validators import ALLOWED_LOCALES

from . import test_apartment_catalog_api as catalog_tests
from .test_apartment_catalog_api import (
    CATALOG,
    HOST,
    OPTIONS,
    get_catalog,
    make_unit,
    publish_unit,
)

# Fixture-ҳои муштарак аз ҳамон файли каталог гирифта мешаванд — фикстураи
# дуюми «монанд» ҳатман аз аслӣ мефарқид ва маҳз чунин ҷудошавии фикстураҳо
# буд, ки камбудии қарордодро аз ҳар ду тараф пинҳон кард.
_public_hosts = catalog_tests._public_hosts
tenant = catalog_tests.tenant
catalog = catalog_tests.catalog

pytestmark = [pytest.mark.django_db, pytest.mark.api]


# --- Қарордоди САБТШУДА -----------------------------------------------------

#: Калидҳои як корти ``results``. Рӯйхат ошкоро навишта шудааст: ин нусхаи
#: МУСТАҚИЛ аз ``CARD_FIELDS`` мебошад ва маҳз ҳамин мустақилӣ арзиши тестро
#: месозад.
CARD_CONTRACT: frozenset[str] = frozenset(
    {
        "public_id",
        "slug",
        "title",
        "short_description",
        "number",
        "status",
        "price",
        "price_per_m2",
        "currency",
        "price_display",
        "rooms",
        "bedrooms",
        "bathrooms",
        "balconies",
        "total_area",
        "living_area",
        "kitchen_area",
        "ceiling_height",
        "floor",
        "project",
        "building",
        "unit_type",
        "category",
        "finishing",
        "finishing_label",
        "orientation",
        "orientation_label",
        "view_type",
        "is_furnished",
        "is_corner",
        "is_duplex",
        "is_accessible",
        "is_featured",
        "available_from",
        "features",
        "image",
        "image_alt",
        "floor_plan",
        "detail_path",
    }
)

#: Калидҳои ҷавоби саҳифаи тафсилот.
DETAIL_CONTRACT: frozenset[str] = frozenset(
    {
        "public_id",
        "slug",
        "title",
        "short_description",
        "description",
        "number",
        "status",
        "price",
        "price_per_m2",
        "currency",
        "price_display",
        "rooms",
        "bedrooms",
        "bathrooms",
        "balconies",
        "total_area",
        "living_area",
        "kitchen_area",
        "balcony_area",
        "terrace_area",
        "ceiling_height",
        "unit_type",
        "category",
        "finishing",
        "finishing_label",
        "orientation",
        "orientation_label",
        "view_type",
        "view_type_label",
        "is_furnished",
        "is_corner",
        "is_duplex",
        "is_accessible",
        "is_featured",
        "available_from",
        "project",
        "building",
        "floor",
        "gallery",
        "floor_plan",
        "brochure",
        "features",
        "breadcrumbs",
        "catalog_path",
        "seo",
        "cta",
        "similar",
        "updated_at",
    }
)

#: Блоки ``filters``-и ҷавоби каталог — ФИЛТРҲОИ ТАТБИҚШУДА.
APPLIED_FILTERS_CONTRACT: frozenset[str] = frozenset(
    {
        "search",
        "project",
        "building",
        "floor",
        "unit_type",
        "rooms",
        "bedrooms",
        "min_area",
        "max_area",
        "min_price",
        "max_price",
        "currency",
        "status",
        "finishing",
        "orientation",
        "features",
        "available_from",
    }
)

#: Ҷавоби ``/filter-options/`` — ВАРИАНТҲОИ филтр.
FILTER_OPTIONS_CONTRACT: frozenset[str] = frozenset(
    {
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
)

#: Калидҳои блокҳои лона — UI маҳз ҳамин номҳоро мехонад.
CARD_FLOOR_KEYS = frozenset({"identifier", "label", "number"})
CARD_PARENT_KEYS = frozenset({"slug", "title"})
DETAIL_PARENT_KEYS = frozenset({"slug", "title", "summary", "detail_path"})
FEATURE_KEYS = frozenset({"code", "name", "value_type", "value"})


# --- Ҷадвали НАВЪҲО ---------------------------------------------------------
#
# Рамзҳо: ``str`` сатр, ``text`` сатри эҳтимол холӣ, ``dec`` сатри Decimal,
# ``int`` рақами бутун, ``bool``, ``uuid``, ``date`` (YYYY-MM-DD),
# ``datetime`` (ISO), ``obj`` луғат, ``list`` рӯйхат. Аломати ``?`` иҷозати
# ``null`` медиҳад.

CARD_TYPES: dict[str, str] = {
    "public_id": "uuid",
    "slug": "str",
    "title": "text",
    "short_description": "text",
    "number": "text?",
    "status": "str?",
    "price": "dec?",
    "price_per_m2": "dec?",
    "currency": "text?",
    "price_display": "text?",
    "rooms": "int?",
    "bedrooms": "int?",
    "bathrooms": "int?",
    "balconies": "int?",
    "total_area": "dec?",
    "living_area": "dec?",
    "kitchen_area": "dec?",
    "ceiling_height": "dec?",
    "floor": "obj?",
    "project": "obj?",
    "building": "obj?",
    "unit_type": "text",
    "category": "text",
    "finishing": "text",
    "finishing_label": "str?",
    "orientation": "text",
    "orientation_label": "str?",
    "view_type": "text",
    "is_furnished": "bool",
    "is_corner": "bool",
    "is_duplex": "bool",
    "is_accessible": "bool",
    "is_featured": "bool",
    "available_from": "date?",
    "features": "list",
    "image": "text?",
    "image_alt": "text",
    "floor_plan": "text?",
    "detail_path": "str",
}

DETAIL_TYPES: dict[str, str] = {
    **{key: value for key, value in CARD_TYPES.items() if key in DETAIL_CONTRACT},
    # Танҳо ТАФСИЛОТ: корт `view_type`-ро бе барчасп медиҳад, зеро дар корт
    # ин майдон умуман render намешавад.
    "view_type_label": "str?",
    "description": "text",
    "balcony_area": "dec?",
    "terrace_area": "dec?",
    "gallery": "list",
    "floor_plan": "obj",
    "brochure": "obj?",
    "breadcrumbs": "list",
    "catalog_path": "str",
    "seo": "obj",
    "cta": "obj",
    "similar": "list",
    "updated_at": "datetime",
}


def check_type(value: Any, rule: str, where: str) -> None:
    """Як майдонро бо қоидаи ҷадвал месанҷад."""
    optional = rule.endswith("?")
    kind = rule.removesuffix("?")
    if value is None:
        assert optional, f"{where}: ``null`` иҷозат дода нашудааст"
        return
    if kind == "bool":
        assert isinstance(value, bool), f"{where}: bool интизор буд, {type(value)!r} омад"
        return
    # ``bool`` зернавъи ``int`` аст — бе ин санҷиш ``True`` ҳамчун рақам мегузашт.
    assert not isinstance(value, bool), f"{where}: bool ба ҷои {kind}"
    if kind == "int":
        assert isinstance(value, int), f"{where}: рақам интизор буд, {type(value)!r} омад"
    elif kind in {"str", "text"}:
        assert isinstance(value, str), f"{where}: сатр интизор буд, {type(value)!r} омад"
        if kind == "str":
            assert value != "", f"{where}: сатри холӣ иҷозат дода нашудааст"
    elif kind == "dec":
        assert isinstance(value, str), f"{where}: пул/масоҳат бояд САТР бошад, на float"
        try:
            Decimal(value)
        except InvalidOperation as exc:  # pragma: no cover — танҳо ҳангоми регрессия
            raise AssertionError(f"{where}: {value!r} Decimal нест") from exc
    elif kind == "uuid":
        assert isinstance(value, str), f"{where}: UUID бояд сатр бошад"
        uuid.UUID(value)
    elif kind == "date":
        assert isinstance(value, str), f"{where}: сана бояд сатр бошад"
        date.fromisoformat(value)
    elif kind == "datetime":
        assert isinstance(value, str), f"{where}: вақт бояд сатр бошад"
        datetime.fromisoformat(value.replace("Z", "+00:00"))
    elif kind == "obj":
        assert isinstance(value, dict), f"{where}: объект интизор буд, {type(value)!r} омад"
    elif kind == "list":
        assert isinstance(value, list), f"{where}: рӯйхат интизор буд, {type(value)!r} омад"
    else:  # pragma: no cover — қоидаи нодуруст дар худи тест
        raise AssertionError(f"қоидаи номаълум: {rule}")


def check_card(card: dict[str, Any], where: str) -> None:
    """Як корт: маҷмӯи калидҳо + навъи ҳар майдон + блокҳои лона."""
    assert set(card) == CARD_CONTRACT, f"{where}: маҷмӯи калидҳо аз қарордод фарқ мекунад"
    for key, rule in CARD_TYPES.items():
        check_type(card[key], rule, f"{where}.{key}")
    if card["floor"] is not None:
        assert set(card["floor"]) == CARD_FLOOR_KEYS
        check_type(card["floor"]["identifier"], "str", f"{where}.floor.identifier")
        check_type(card["floor"]["label"], "text", f"{where}.floor.label")
        check_type(card["floor"]["number"], "int", f"{where}.floor.number")
    for key in ("project", "building"):
        block = card[key]
        if block is not None:
            assert set(block) == CARD_PARENT_KEYS
            check_type(block["slug"], "str", f"{where}.{key}.slug")
            check_type(block["title"], "text", f"{where}.{key}.title")
    for index, feature in enumerate(card["features"]):
        check_feature(feature, f"{where}.features[{index}]")


def check_feature(feature: Any, where: str) -> None:
    assert isinstance(feature, dict), f"{where}: хусусият бояд ОБЪЕКТ бошад, на сатр"
    assert set(feature) == FEATURE_KEYS, f"{where}: калидҳои хусусият фарқ мекунанд"
    check_type(feature["code"], "str", f"{where}.code")
    check_type(feature["name"], "str", f"{where}.name")
    check_type(feature["value_type"], "str", f"{where}.value_type")
    check_type(feature["value"], "text", f"{where}.value")


def get_options(api, query="", *, host=HOST):
    response = api.get(f"{OPTIONS}{query}", HTTP_HOST=host)
    assert response.status_code == 200, response.content
    return response.json()


def get_detail(api, slug, query="", *, host=HOST, expect=200):
    response = api.get(f"{CATALOG}{slug}/{query}", HTTP_HOST=host)
    assert response.status_code == expect, response.content
    return response.json()


# --- Қарордоди КОРТ ---------------------------------------------------------


class TestCardContract:
    def test_card_keys_equal_the_recorded_contract(self, api, catalog):
        payload = get_catalog(api)
        assert payload["results"], "каталог бояд натиҷа диҳад"
        for index, card in enumerate(payload["results"]):
            assert set(card) == CARD_CONTRACT, f"results[{index}]"

    def test_recorded_contract_matches_the_allowlist_and_the_serializer(self):
        """Се манбаъ — рӯйхати сабтшуда, ``CARD_FIELDS`` ва serializer — як.

        Агар касе майдонро танҳо дар ду ҷой илова кунад, ин ҷо меафтад: маҳз
        ҳамин ҷудошавӣ буд, ки UI-ро шикаст.
        """
        assert set(public_catalog.CARD_FIELDS) == CARD_CONTRACT
        assert set(PublicApartmentCatalogCardSerializer().get_fields()) == CARD_CONTRACT

    def test_every_card_field_has_a_recorded_type(self):
        assert set(CARD_TYPES) == CARD_CONTRACT

    def test_card_field_types_match_the_contract(self, api, catalog):
        for index, card in enumerate(get_catalog(api)["results"]):
            check_card(card, f"results[{index}]")

    def test_parent_blocks_are_objects_or_null_never_scalars(self, api, catalog):
        """``floor`` ОБЪЕКТ аст, на рақам — UI онро мустақим render карда
        наметавонад ва бояд ``floor.number``/``floor.label``-ро гирад."""
        cards = get_catalog(api)["results"]
        floors = [card["floor"] for card in cards if card["floor"] is not None]
        assert floors, "фикстура бояд ошёнаи ошкор дошта бошад"
        for block in floors:
            assert isinstance(block, dict)
            assert set(block) == CARD_FLOOR_KEYS
        parents = [card["project"] for card in cards if card["project"] is not None]
        assert parents
        for block in parents:
            assert isinstance(block, dict)
            assert set(block) == CARD_PARENT_KEYS

    def test_features_are_objects_with_code_and_name(self, api, catalog):
        """Ҳеҷ ``feature_labels``-и параллел: як рӯйхати объект бо метадода."""
        cards = get_catalog(api)["results"]
        rows = [row for card in cards for row in card["features"]]
        assert rows, "фикстура бояд ҳадди аққал як хусусияти ошкор дошта бошад"
        for index, row in enumerate(rows):
            check_feature(row, f"features[{index}]")

    def test_hidden_price_keeps_the_key_and_gives_null(self, api, catalog):
        """Пинҳон кардани нарх калидро ҲАЗФ намекунад — UI шохаи ``null``-ро
        дорад, вале шохаи «калид нест»-ро надорад."""
        card = next(row for row in get_catalog(api)["results"] if row["price"] is None)
        assert set(card) == CARD_CONTRACT
        assert card["price"] is None
        assert card["price_display"] is not None


# --- Барчаспҳои enum --------------------------------------------------------


class TestEnumLabels:
    def test_card_exposes_a_label_next_to_every_raw_enum_code(self, api, catalog):
        card = next(row for row in get_catalog(api)["results"] if row["finishing"] == "finished")
        assert card["finishing_label"] == "Ороишшуда"
        assert card["orientation_label"] == "Шимол"

    def test_labels_follow_the_requested_locale(self, api, catalog):
        for locale, finishing, orientation in (
            ("tg", "Ороишшуда", "Шимол"),
            ("ru", "С отделкой", "Север"),
            ("en", "Finished", "North"),
        ):
            payload = get_catalog(api, f"?locale={locale}")
            card = next(row for row in payload["results"] if row["finishing"] == "finished")
            assert card["finishing_label"] == finishing
            assert card["orientation_label"] == orientation

    def test_empty_code_gives_null_not_an_empty_string(self, api, catalog):
        """``null`` ва ``""`` барои UI ду чизи гуногунанд: якум «нишон дода
        нашудааст», дуюм «барчасп ёфт нашуд»."""
        card = next(row for row in get_catalog(api)["results"] if row["finishing"] == "")
        assert card["finishing_label"] is None

    def test_free_text_orientation_is_echoed_rather_than_lost(self, api, catalog):
        """``Unit.orientation`` ``choices`` надорад — матни соҳиб гум намешавад."""
        unit = catalog["units"]["a"]
        unit.orientation = "Шимолу шарқи боло"
        unit.save(update_fields=["orientation"])
        cache.clear()
        card = next(row for row in get_catalog(api)["results"] if row["finishing"] == "finished")
        assert card["orientation"] == "Шимолу шарқи боло"
        assert card["orientation_label"] == "Шимолу шарқи боло"

    def test_every_finishing_choice_has_a_label_in_every_locale(self):
        """Қимати нави enum бе тарҷума ба сарҳади оммавӣ намебарояд."""
        for locale in ALLOWED_LOCALES:
            table = public_catalog.PUBLIC_FINISHING_LABELS[locale]
            assert set(table) == set(FinishingType.values)
            assert all(table.values())

    def test_label_tables_cover_the_same_codes_in_every_locale(self):
        for labels in (
            public_catalog.PUBLIC_FINISHING_LABELS,
            public_catalog.PUBLIC_ORIENTATION_LABELS,
        ):
            assert set(labels) == set(ALLOWED_LOCALES)
            keys = [set(table) for table in labels.values()]
            assert all(row == keys[0] for row in keys)
        assert public_catalog.LABEL_FALLBACK_LOCALE in ALLOWED_LOCALES

    def test_unknown_locale_falls_back_instead_of_raising(self):
        assert public_catalog.finishing_label("turnkey", "de") == "Калид ба даст"
        assert public_catalog.orientation_label("", "tg") is None


# --- ``filters`` ба ``filter-options`` баробар НЕСТ --------------------------


class TestAppliedFiltersVersusOptions:
    def test_catalog_filters_block_is_the_applied_filters(self, api, catalog):
        payload = get_catalog(api, "?rooms=2&min_area=50")
        assert set(payload["filters"]) == APPLIED_FILTERS_CONTRACT
        assert payload["filters"]["rooms"] == ["2"]
        # Echo-и филтр қимати НОРМАЛИЗАТСИЯШУДАИ дархостро бармегардонад,
        # на bound-и каталогро — маҳз ҳамин фарқи «татбиқшуда ↔ вариант».
        assert payload["filters"]["min_area"] == "50"
        assert payload["filters"]["max_area"] is None

    def test_catalog_filters_block_carries_no_option_metadata(self, api, catalog):
        """Маҳз ин иштибоҳ каталогро дар браузер шикаст: UI ``filters``-ро
        ҳамчун вариантҳо мехонд ва ба ``filters.area.min`` мезад."""
        filters = get_catalog(api)["filters"]
        for key in ("area", "price", "projects", "buildings", "floors", "sorts", "total"):
            assert key not in filters, f"``filters`` набояд калиди варианти {key} дошта бошад"
        for value in filters.values():
            assert not isinstance(value, dict), "``filters`` блоки лонаи bounds надорад"

    def test_filter_options_envelope_is_the_recorded_contract(self, api, catalog):
        assert set(get_options(api)) == FILTER_OPTIONS_CONTRACT

    def test_filter_options_carry_the_bounds_the_ui_reads(self, api, catalog):
        payload = get_options(api)
        for block in ("area", "price"):
            assert set(payload[block]) >= {"min", "max"}
            check_type(payload[block]["min"], "dec?", f"{block}.min")
            check_type(payload[block]["max"], "dec?", f"{block}.max")
        assert payload["price"]["min"] is not None
        assert payload["area"]["min"] is not None

    def test_filter_options_rooms_and_projects_are_lists_of_options(self, api, catalog):
        payload = get_options(api)
        assert payload["rooms"], "рӯйхати ҳуҷраҳо холӣ буда наметавонад"
        for row in payload["rooms"]:
            assert set(row) == {"value", "count"}
            check_type(row["value"], "int", "rooms[].value")
            check_type(row["count"], "int", "rooms[].count")
        assert payload["projects"]
        for row in payload["projects"]:
            assert set(row) == {"slug", "title", "count"}
            check_type(row["slug"], "str", "projects[].slug")

    def test_the_two_endpoints_never_share_a_shape(self, api, catalog):
        """Ду блок ду маънои гуногун доранд — маҷмӯи калидҳо бояд бурида
        нашаванд, вагарна иштибоҳи «filters == options» боз имконпазир аст."""
        options_only = FILTER_OPTIONS_CONTRACT - APPLIED_FILTERS_CONTRACT
        assert {"area", "price", "projects", "buildings", "floors", "total"} <= options_only
        filters_only = APPLIED_FILTERS_CONTRACT - FILTER_OPTIONS_CONTRACT
        assert {"search", "min_area", "max_area", "min_price", "max_price"} <= filters_only
        assert get_catalog(api)["filters"].keys() != get_options(api).keys()


# --- Қарордоди САҲИФАИ ТАФСИЛОТ ---------------------------------------------


class TestDetailContract:
    def test_detail_keys_equal_the_recorded_contract(self, api, catalog):
        slug = catalog["profiles"]["a"].public_slug
        assert set(get_detail(api, slug)) == DETAIL_CONTRACT

    def test_recorded_contract_matches_the_allowlist_and_the_serializer(self):
        assert set(public_detail.DETAIL_FIELDS) == DETAIL_CONTRACT
        assert set(PublicApartmentDetailSerializer().get_fields()) == DETAIL_CONTRACT

    def test_every_detail_field_has_a_recorded_type(self):
        assert set(DETAIL_TYPES) == DETAIL_CONTRACT

    def test_detail_field_types_match_the_contract(self, api, catalog):
        payload = get_detail(api, catalog["profiles"]["a"].public_slug)
        for key, rule in DETAIL_TYPES.items():
            check_type(payload[key], rule, f"detail.{key}")
        for index, feature in enumerate(payload["features"]):
            check_feature(feature, f"detail.features[{index}]")
        for key in ("project", "building"):
            if payload[key] is not None:
                assert set(payload[key]) == DETAIL_PARENT_KEYS
        if payload["floor"] is not None:
            assert set(payload["floor"]) == CARD_FLOOR_KEYS

    def test_detail_exposes_the_enum_labels(self, api, catalog):
        payload = get_detail(api, catalog["profiles"]["a"].public_slug, "?locale=ru")
        assert payload["finishing"] == "finished"
        assert payload["finishing_label"] == "С отделкой"
        assert payload["orientation_label"] == "Север"

    def test_similar_items_obey_the_card_contract(self, api, catalog):
        payload = get_detail(api, catalog["profiles"]["a"].public_slug)
        assert payload["similar"], "фикстура бояд квартираи монанд дошта бошад"
        for index, card in enumerate(payload["similar"]):
            check_card(card, f"detail.similar[{index}]")


# --- Устувории қарордод -----------------------------------------------------


class TestContractStability:
    def test_a_second_apartment_does_not_change_the_shape(self, api, catalog):
        """Шакл ба МАЪЛУМОТ вобаста нест: объекти нав бо майдонҳои холӣ ҳамон
        маҷмӯи калидҳоро медиҳад (UI шохаи «калид нест» надорад)."""
        unit = make_unit(
            catalog["company"],
            catalog["project"],
            catalog["building"],
            None,
            number="777",
            rooms=0,
            bedrooms=0,
            total_area=None,
            final_price=None,
            current_price=None,
            price_per_m2=None,
        )
        # ``show_price=False`` шарти ``price_missing``-и дарвозаи нашрро
        # мебардорад — объекти бе нарх маҳз бо ҳамин роҳ оммавӣ мешавад.
        publish_unit(unit, catalog["owner"], title="Холӣ", show_price=False)
        cache.clear()
        payload = get_catalog(api, "?search=Холӣ")
        assert payload["results"]
        for card in payload["results"]:
            check_card(card, "results")

    def test_shape_version_is_part_of_the_cache_key(self, api, catalog):
        """Версияи шакл ба калиди cache меафтад — вагарна пас аз деплой ҷавоби
        кӯҳнаи БЕ майдонҳои нав то охири TTL хизмат мекард."""
        key = public_catalog._cache_key(catalog["company"], "tg", {"rooms": "2"}, prefix="catalog")
        assert key.endswith(f":{public_catalog.PAYLOAD_SHAPE_VERSION}")

    def test_envelope_keys_are_stable(self, api, catalog):
        assert set(get_catalog(api)) == {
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
