"""Performance-и каталоги квартираҳо дар dataset-и КАЛОН (Phase 4.5).

Чор гурӯҳи кафолат — ҳамон сохтори ``test_crm_analytics_performance.py``:

1. **Набудани N+1.** Шумораи query бо dataset-и хурд (200 хона) ва калон
   (10 000 хона) МАҲЗ БАРОБАР аст; ҳамчунин саҳифаи 12-сатра ва 48-сатра
   ҳамон қадар query мехӯранд. Ҳудуди «на бештар аз N» N+1-и сустро пинҳон
   карда метавонад, баробарӣ — не.
2. **Муҳофиз аз таназзули фалокатбор.** Вақти ҳар query-и §49 ва вақти
   ҳар ду endpoint-и оммавӣ зери буҷет мемонад. Ин benchmark НЕСТ — дарвозае,
   ки регрессияи тартибан-сустарро дошта мегирад.
3. **Нақшаи иҷро.** ``EXPLAIN (ANALYZE, BUFFERS)``-и ҳар ҳафт query дар
   PostgreSQL сабт ва санҷида мешавад.
4. **Индексҳо.** Рӯйхати ВОҚЕИИ индексҳои ``properties_unit_public_profile``
   бо рӯйхати эълоншуда БАРОБАР аст — на камтар (индекс гум нашудааст) ва на
   бештар (индекси зиёдатӣ насохтаем).

Ду ширкат ҳамеша сохта мешавад: ҳар тест бояд собит кунад, ки нақшаи query
ва натиҷа аз ҳаҷми ширкати ДИГАР вобаста нест.

*** ЧАРО dataset ЯК БОР сохта мешавад ***

Сохтани dataset-и 10 000-хонагӣ дар PostgreSQL ~13 сония мегирад. Фикстураи
функсионалӣ онро барои ҲАР яке аз ~30 тест такрор месохт — тақрибан 40 дақиқа
танҳо барои фикстура, ки ҳам runner-и CI-ро мебандад ва ҳам касеро водор
мекунад, ки dataset-ро «то андозаи қобили таҳаммул» кӯчак кунад. Бинобар ин
фикстура ``scope="module"`` аст ва dataset дар як transaction-и берунӣ сохта
шуда, дар охири модул rollback мешавад. Ин бехатар аст, зеро ҲАМАИ тестҳое, ки
онро мегиранд, танҳо МЕХОНАНД (``bulk_update_unit_profiles`` бо
``commit=False``, ``GET``-и manage API, ``EXPLAIN``). Тестҳои худи фабрика
ширкати ҷудогонаи худро месозанд ва ба ин фикстура тааллуқ надоранд.
"""

from __future__ import annotations

import os
import re
import time
from typing import Any

import pytest
from django.core.cache import cache
from django.db import connection, transaction
from django.test.utils import CaptureQueriesContext

from apps.accounts.models import User
from apps.companies.services import provision_company
from apps.properties import public_bulk, public_catalog
from apps.properties.models import Unit, UnitPublicProfile
from tests.perf_apartments import (
    CATALOG_QUERIES,
    LARGE,
    SMALL,
    build_apartment_catalog,
    catalog_queries,
    published_catalog_queryset,
)

pytestmark = [pytest.mark.django_db, pytest.mark.slow, pytest.mark.perf]

#: Буҷети вақти як query дар dataset-и калон (сония).
#: Ҳамон намунаи Phase 3: runner-и дуядрагии CI ҳамон корро сусттар мекунад,
#: бинобар ин ҳадди CI баландтар аст. Ҳадди маҳаллӣ регрессияи воқеиро (сония
#: ба ҷои миллисония) фавран мегирад.
LATENCY_BUDGET_SECONDS = 20.0 if os.environ.get("CI") else 4.0

#: Буҷети як дархости пурраи endpoint (payload + serialization).
ENDPOINT_BUDGET_SECONDS = 30.0 if os.environ.get("CI") else 6.0

#: Буҷети сохтмони dataset-и калон (сония).
FACTORY_BUDGET_SECONDS = 240.0 if os.environ.get("CI") else 150.0

#: Ҳадди сахти query барои ЯК саҳифаи каталог. Селектор бояд бо як пурсиш
#: (ва барои ``search`` — бо ҳамон як пурсиши ``DISTINCT``) кор кунад.
PAGE_QUERY_BUDGET = 1

#: Ҳадди сахти query барои ``catalog_payload``-и БЕ cache.
#:
#: Тақсимот (ҳар кадом ЯК бор, новобаста аз шумораи сатр):
#: сайти оммавӣ, феатураҳои филтршаванда, ``COUNT(*)``, худи саҳифа,
#: prefetch-и хусусиятҳо. Ҳар рақами дигар маънои query-и НАВ дорад.
CATALOG_PAYLOAD_QUERY_BUDGET = 5

#: Ҳадди query-и ``catalog_payload`` ҳангоми HIT-и cache.
#:
#: Cache ҳамаи кори ВАЗНИНро мебарад, вале ду пурсиши сабук ПЕШ аз санҷиши
#: cache мемонанд ва ҳатмист: ``PublicSiteSettings`` (барои ``default_locale``,
#: ки ба матни ҷавоб таъсир мерасонад) ва рӯйхати феатураҳои ``is_filterable``
#: (барои тасдиқи ``?features=…``). Ҳарду ба ҲАР ДАРХОСТ вобастаанд, на ба
#: шумораи сатр, бинобар ин рақам собит аст.
CACHED_CATALOG_QUERY_BUDGET = 2

#: Қисми СОБИТи арзиши ``filter-options`` (facet-ҳо ва ҳудудҳо).
#:
#: Ин рақам аз рӯи худи код ҳисоб мешавад ва бо ҳар ду ширкат тасдиқ шудааст:
#: LARGE 64 = 24 + 10 лоиҳа + 30 бино, SMALL 30 = 24 + 2 + 4.
FILTER_OPTIONS_BASE_QUERIES = 24

#: Индексҳои ЭЪЛОНШУДАИ ``UnitPublicProfile.Meta`` (қарордоди §2) — маҳз
#: ҳамин се ва на бештар. Номҳо аз migration ``0010_unit_public_profile``.
DECLARED_CATALOG_INDEXES: dict[str, tuple[str, ...]] = {
    "properties__company_90cb1e_idx": ("company_id", "publication_status", "display_order"),
    "properties__company_687403_idx": ("company_id", "is_featured", "publication_status"),
    "properties__company_1a7be3_idx": ("company_id", "publication_status", "published_at"),
}

#: Индексҳои ХУДКОРи PostgreSQL/Django дар ҳамон ҷадвал. Онҳо «эълоншуда»
#: нестанд — Django онҳоро аз ``primary_key``, ``unique=True``, ``ForeignKey``
#: ва ``db_index=True`` худаш месозад. Рӯйхат ошкоро аст, то ҳар индекси
#: НАВи ғайричашмдошт (масалан индекси дидаю дониста иловашуда, ки касе
#: фаромӯш кардааст ҳуҷҷат кунад) фавран дида шавад.
IMPLICIT_CATALOG_INDEXES_POSTGRES: tuple[str, ...] = (
    "properties_unit_public_profile_pkey",  # primary key
    "uq_unit_public_slug_company_ci",  # UniqueConstraint(Lower(slug), company)
    "properties_unit_public_profile_public_id_key",  # public_id unique=True
    "properties_unit_public_profile_unit_id_key",  # OneToOneField(unit)
    "properties_unit_public_profile_company_id_e68f143a",  # FK company
    "properties_unit_public_profile_cover_image_id_d5604227",  # FK cover_image
    "properties_unit_public_profile_floor_plan_image_id_b46a82f3",  # FK floor_plan
    "properties_unit_public_profile_deleted_by_id_7cdc76d3",  # FK deleted_by
    "properties_unit_public_profile_published_by_id_e0a76971",  # FK published_by
    "properties_unit_public_profile_created_at_7dd87de5",  # TimeStampedModel
    "properties_unit_public_profile_deleted_at_1d9ef1ff",  # SoftDeleteModel
    # ``public_slug`` як ``SlugField`` аст ва Django ба он ``db_index=True``-и
    # ПЕШФАРЗ мегузорад — аз ин ҷо ду индекс (муқаррарӣ ва
    # ``varchar_pattern_ops``). Каталог онҳоро ИСТИФОДА НАМЕБАРАД: ҷустуҷӯи
    # slug ҳамеша дар доираи ширкат ва ``__iexact`` меравад, ва барои он
    # ``uq_unit_public_slug_company_ci`` хизмат мекунад. Ин дар ҳуҷҷати
    # меъморӣ ҳамчун нуқтаи беҳбудии Phase 4.6 сабт шудааст.
    "properties_unit_public_profile_public_slug_ba995230",
    "properties_unit_public_profile_public_slug_ba995230_like",
)


def _evaluate(name: str, world) -> int:
    """Query-и §49-ро иҷро мекунад ва шумораи SQL-и воқеиро бармегардонад."""
    queryset = catalog_queries(world["company"], building_id=world["buildings"][0].pk)[name]
    with CaptureQueriesContext(connection) as captured:
        list(queryset)
    return len(captured)


def _available_unit(world):
    """Объекти ``available`` — то роҳи иҷрои код дар ҳар ду ширкат яксон бошад."""
    return next(unit for unit in world["units"] if unit.status == Unit.Status.AVAILABLE)


# =============================================================================
# Фикстура: ду ширкат, ЯК БОР барои тамоми модул
# =============================================================================


def _provision(name: str, slug: str, email: str):
    owner = User.objects.create_user(email=email, password="Str0ng-Passw0rd!")
    company, _membership, _ = provision_company(name=name, owner_user=owner, slug=slug)
    return company, owner


@pytest.fixture(scope="module")
def apartment_world(django_db_setup, django_db_blocker):
    """Ду ширкат бо dataset-и калон ва хурд — сохта як бор, rollback дар охир.

    ``ANALYZE`` пас аз сохтани ҲАР ДУ dataset як бор иҷро мешавад. Ин ихтиёрӣ
    НЕСТ: dataset дар дохили transaction зиндагӣ мекунад, autovacuum онро ҳеҷ
    гоҳ намебинад, ва бе омори тоза planner бо фарзияи «ҷадвали холӣ»
    nested-loop-и фалокатбор интихоб мекунад — дар Phase 3 маҳз ҳамин камбудӣ
    тести latency-ро аз 0.08s ба >11s кашола карда буд.
    """
    with django_db_blocker.unblock(), transaction.atomic():
        alpha, alpha_owner = _provision("Perf Alpha", "perf-alpha", "perf-alpha@example.com")
        beta, beta_owner = _provision("Perf Beta", "perf-beta", "perf-beta@example.com")
        large = build_apartment_catalog(alpha, **LARGE, analyze=False)
        small = build_apartment_catalog(beta, **SMALL, seed=777, analyze=False)
        large["company"], large["owner"] = alpha, alpha_owner
        small["company"], small["owner"] = beta, beta_owner
        with connection.cursor() as cursor:
            cursor.execute("ANALYZE")
        try:
            yield large, small
        finally:
            transaction.set_rollback(True)


@pytest.fixture
def two_tenants(apartment_world):
    """Ҳамон dataset, вале бо cache-и ТОЗА барои ҳар тест.

    Cache-и ``locmem`` дар тамоми process зинда мемонад; бе тозакунӣ тести
    дуюми шумораи query «0 query» медид ва ҳеҷ чизро намесанҷид.
    """
    cache.clear()
    return apartment_world


# =============================================================================
# 0) Худи фабрика
# =============================================================================


def test_factory_builds_the_contracted_shape(make_company):
    """10 лоиҳа / 30 бино / 300 ошёна / 10 000 хона — маҳз ҳамин."""
    company, _owner, _ = make_company("Perf Shape", slug="perf-shape")
    started = time.perf_counter()
    world = build_apartment_catalog(company, **LARGE)
    elapsed = time.perf_counter() - started

    counts = world["counts"]
    assert counts["projects"] == 10
    assert counts["buildings"] == 30
    assert counts["floors"] == 300
    assert counts["units"] == 10_000
    assert counts["published"] > 0
    assert counts["featured"] > 0
    assert counts["excluded_status"] > 0, "dataset бояд объекти хориҷшаванда дошта бошад"
    assert counts["no_price"] > 0, "dataset бояд объекти бе нарх дошта бошад"
    assert elapsed < FACTORY_BUDGET_SECONDS, f"фабрика {elapsed:.1f}s кор кард"


def test_factory_state_matches_the_database(make_company):
    """Ҳисобкунакҳои фабрика бо худи база мувофиқанд (на бо формулаи худаш)."""
    company, _owner, _ = make_company("Perf Counts", slug="perf-counts")
    world = build_apartment_catalog(company, **SMALL)
    counts = world["counts"]

    assert Unit.objects.for_company(company).count() == counts["units"]
    assert (
        UnitPublicProfile.objects.filter(
            company=company, publication_status=UnitPublicProfile.Status.PUBLISHED
        ).count()
        == counts["published"]
    )
    assert (
        UnitPublicProfile.objects.filter(company=company, is_featured=True).count()
        == counts["featured"]
    )


# =============================================================================
# 1) Шумораи query: хурд == калон (набудани N+1)
# =============================================================================


@pytest.mark.parametrize("name", CATALOG_QUERIES)
def test_query_count_is_independent_of_dataset_size(name, two_tenants):
    """Агар дар ягон ҷо ба ҳар сатр query мезад, dataset-и 10 000 фавран
    аз dataset-и 200 зиёдтар query медод."""
    large, small = two_tenants
    assert _evaluate(name, large) == _evaluate(name, small)


@pytest.mark.parametrize("name", CATALOG_QUERIES)
def test_one_page_costs_one_query(name, two_tenants):
    """Саҳифа/facet бо ЯК пурсиш меояд — ``select_related`` кор мекунад."""
    large, _small = two_tenants
    assert _evaluate(name, large) == PAGE_QUERY_BUDGET


def test_reading_the_page_does_not_touch_related_rows_one_by_one(two_tenants):
    """Дастрасӣ ба бино/ошёна/лоиҳаи ҳар сатр query-и иловагӣ намедиҳад."""
    large, _small = two_tenants
    page = list(
        catalog_queries(large["company"], building_id=large["buildings"][0].pk)["base_page"]
    )
    assert page, "саҳифа набояд холӣ бошад"
    with CaptureQueriesContext(connection) as captured:
        for row in page:
            _ = (
                row.unit.number,
                row.unit.building.code,
                row.unit.project.code,
                row.unit.floor.number if row.unit.floor_id else None,
                row.unit.unit_type.code if row.unit.unit_type_id else None,
            )
    assert len(captured) == 0


# =============================================================================
# 1b) Худи endpoint-и оммавӣ: ``catalog_payload`` ва ``filter_options_payload``
#
# Тестҳои боло queryset-и хомро месанҷанд. Дар маҳсулот бошад, ҷавоб аз
# ``public_catalog`` меояд — бо cache, бо ``COUNT(*)``, бо prefetch-и хусусият
# ва бо сохтани корт. Маҳз ҳамин роҳ ба меҳмон мерасад, бинобар ин буҷет маҳз
# ба ҳамин гузошта мешавад.
# =============================================================================


#: Филтри ОМЕХТА — ҳамаи оилаҳои шарт якҷо: диапазони рақамӣ, валюта,
#: ҳолати оммавӣ, ороиш, ҳуҷра бо `4+`, хусусият (``EXISTS``-и алоҳида) ва
#: тартиб аз рӯи нарх. Агар касе ба ягон шохаи ``apply_filters`` query-и
#: ба-ҳар-сатр илова кунад, маҳз ҳамин маҷмӯа онро мебинад.
def _mixed_filters(world) -> dict[str, str]:
    feature_code = world["feature_codes"][0]
    return {
        "rooms": "2,4+",
        "min_area": "40",
        "max_area": "150",
        "min_price": "80000",
        "max_price": "700000",
        "currency": "TJS",
        "status": "available,reserved",
        "finishing": "finished,turnkey",
        "features": feature_code,
        "sort": "price_asc",
        "page_size": "24",
    }


def _payload_queries(world, params: dict[str, Any]) -> tuple[int, dict[str, Any]]:
    """``catalog_payload`` бо cache-и тоза; (шумораи query, худи payload)."""
    cache.clear()
    with CaptureQueriesContext(connection) as captured:
        payload = public_catalog.catalog_payload(world["company"], "tg", dict(params))
    return len(captured), payload


def test_default_catalog_page_costs_a_fixed_number_of_queries(two_tenants):
    """Саҳифаи пешфарзи каталог: буҷети собит, ва аз ҳаҷми ширкат вобаста нест."""
    large, small = two_tenants
    large_count, large_payload = _payload_queries(large, {})
    small_count, small_payload = _payload_queries(small, {})

    assert large_payload["count"] > small_payload["count"] > 0
    assert large_count == small_count, (
        f"каталоги 10 000-хонагӣ {large_count} query мехӯрад, "
        f"200-хонагӣ {small_count} — арзиш ба ҳаҷми ширкат вобаста шудааст"
    )
    assert (
        large_count <= CATALOG_PAYLOAD_QUERY_BUDGET
    ), f"{large_count} query > буҷети {CATALOG_PAYLOAD_QUERY_BUDGET}"


def test_the_cached_catalog_page_costs_only_the_two_metadata_lookups(two_tenants):
    """Дархости дуюми ҲАМОН URL тамоми кори вазнинро аз cache мегирад (§8).

    Рақам БАРОБАР санҷида мешавад, на «камтар аз»: ҳам гум шудани cache (боз
    5 query) ва ҳам query-и НАВе, ки касе пеш аз санҷиши cache илова мекунад,
    фавран дида мешавад.
    """
    large, small = two_tenants
    first, _payload = _payload_queries(large, {})
    assert first > CACHED_CATALOG_QUERY_BUDGET

    with CaptureQueriesContext(connection) as captured:
        public_catalog.catalog_payload(large["company"], "tg", {})
    assert len(captured) == CACHED_CATALOG_QUERY_BUDGET, (
        f"HIT-и cache {len(captured)} query мехӯрад, интизор "
        f"{CACHED_CATALOG_QUERY_BUDGET} (сайт + феатураҳои филтршаванда)"
    )

    # ва ин рақам ба ҳаҷми ширкат ҳеҷ иртибот надорад.
    _payload_queries(small, {})
    with CaptureQueriesContext(connection) as captured_small:
        public_catalog.catalog_payload(small["company"], "tg", {})
    assert len(captured_small) == CACHED_CATALOG_QUERY_BUDGET


def test_catalog_query_count_does_not_grow_with_the_number_of_rows(two_tenants):
    """Саҳифаи 12-сатра ва 48-сатра ҲАМОН қадар query мехӯранд.

    Ин муҳофизи мустақими N+1 аст: ҳар query-и ба-ҳар-сатр фарқи 36-ро фавран
    нишон медиҳад. Барои ҳолати «як сатр» ҳамон буҷет талаб карда мешавад —
    саҳифаи як-сатра набояд арзонтар БОШАД (вагарна кор ба ҷои дигар кӯчидааст).
    """
    large, _small = two_tenants
    twelve, twelve_payload = _payload_queries(large, {"page_size": "12"})
    forty_eight, forty_eight_payload = _payload_queries(large, {"page_size": "48"})
    assert len(twelve_payload["results"]) == 12
    assert len(forty_eight_payload["results"]) == 48
    assert twelve == forty_eight, f"12 сатр -> {twelve} query, 48 сатр -> {forty_eight} query: N+1"

    single, single_payload = _payload_queries(
        large, {"search": large["single_search_term"], "page_size": "12"}
    )
    assert len(single_payload["results"]) == 1, "филтр бояд маҳз як сатр диҳад"
    assert single == twelve, f"1 сатр -> {single} query, 12 сатр -> {twelve} query"


def test_mixed_filters_do_not_add_a_query_per_row(two_tenants):
    """Филтри омехта (диапазон + валюта + ҳолат + хусусият + sort) низ собит аст."""
    large, _small = two_tenants
    filters = _mixed_filters(large)
    narrow, narrow_payload = _payload_queries(large, {**filters, "page_size": "12"})
    wide, wide_payload = _payload_queries(large, {**filters, "page_size": "48"})

    assert wide_payload["count"] > 0, "филтри омехта бояд натиҷа диҳад"
    assert len(narrow_payload["results"]) < len(wide_payload["results"])
    assert narrow == wide, f"филтри омехта: 12 сатр -> {narrow}, 48 сатр -> {wide}"


def _filter_options_queries(world, params: dict[str, Any]) -> tuple[int, dict[str, Any]]:
    cache.clear()
    with CaptureQueriesContext(connection) as captured:
        payload = public_catalog.filter_options_payload(world["company"], "tg", dict(params))
    return len(captured), payload


# *** МАСЪАЛАИ КУШОД — N+1-и filter-options ***
#
# Арзиши ``filter-options`` аз шумораи САТРҲО вобаста нест, вале аз шумораи
# ЛОИҲА ва БИНО вобаста аст: ба ҳар яке аз онҳо як query-и иловагӣ меафтад.
#
# Сабаб: ``_project_options``/``_building_options`` дар
# ``apps/properties/public_catalog.py`` ``.only("public_slug",
# "published_snapshot")`` истифода мебаранд ва ``company``-ро дар бар
# намегиранд, дар ҳоле ки ``TenantOwnedModel.from_db``
# (``apps/common/models.py:213``) барои ҳар сатр ``instance.company_id``-ро
# мехонад — майдони DEFERRED, ки Django-ро водор мекунад як
# ``refresh_from_db``-и алоҳида (``SELECT id, company_id … WHERE id = %s``)
# иҷро кунад. Илова кардани ``"company"`` ба ``.only(...)`` онро нест мекунад.
# Ин файли Agent A2 аст, бинобар ин ин ҷо танҳо ЧЕН ва САБТ мешавад.
#
# Тест бо БАРОБАРИИ дақиқ навишта шудааст, на бо «ҳадди боло». Ин ду фоида
# дорад: (1) ҳар query-и НАВи иловагӣ фавран сурх мешавад; (2) пас аз ислоҳи
# ``.only(...)`` худи ҳамин тест сурх мешавад ва маҷбур мекунад, ки формула ба
# ҳадди СОБИТ иваз шавад — яъне камбудӣ фаромӯш намешавад.
def _expected_filter_options_queries(payload: dict[str, Any], *, projects: int) -> int:
    return FILTER_OPTIONS_BASE_QUERIES + projects + len(payload["buildings"])


def test_filter_options_cost_grows_only_with_the_number_of_parents(two_tenants):
    """Ҳам дар ширкати 10 000- ва ҳам дар 200-хонагӣ ҳамон ЯК формула."""
    large, small = two_tenants
    large_count, large_payload = _filter_options_queries(large, {})
    small_count, small_payload = _filter_options_queries(small, {})

    assert large_payload["total"] > small_payload["total"] > 0
    assert len(large_payload["buildings"]) > len(small_payload["buildings"])
    assert large_count == _expected_filter_options_queries(
        large_payload, projects=len(large_payload["projects"])
    ), f"large: {large_count} query"
    assert small_count == _expected_filter_options_queries(
        small_payload, projects=len(small_payload["projects"])
    ), f"small: {small_count} query"


def test_dependent_filter_options_cost_less_than_the_unscoped_ones(two_tenants):
    """Занҷири вобастаи лоиҳа → бино → ошёна query-и ИЛОВАГӢ намеорад.

    Ҳангоми филтри лоиҳа рӯйхати биноҳо кӯтоҳ мешавад, бинобар ин арзиш низ
    бояд КАМ шавад — ҳамон формула, вале бо шумораи хурдтари бино. Агар касе
    ба роҳи вобаста query-и нав илова кунад, ин ҷо дида мешавад.
    """
    large, _small = two_tenants
    plain_count, plain_payload = _filter_options_queries(large, {})
    scoped_count, scoped_payload = _filter_options_queries(
        large, {"project": large["project_slug"], "building": large["building_slug"]}
    )
    assert scoped_payload["total"] > 0, "занҷири вобаста бояд натиҷа диҳад"
    assert len(scoped_payload["buildings"]) < len(plain_payload["buildings"])
    # Рӯйхати ЛОИҲАҲО ҳамеша аз доираи ПУРРА меояд (вагарна корбар филтри
    # лоиҳаро дигар иваз карда наметавонист), бинобар ин ҳадди лоиҳа ҳамон аст.
    assert scoped_count == _expected_filter_options_queries(
        scoped_payload, projects=len(plain_payload["projects"])
    )
    assert scoped_count < plain_count


def test_manage_endpoint_cost_does_not_grow_with_the_tenant(two_tenants, auth_client):
    """``GET .../public/`` дар ширкати 10 000-хонагӣ ҳамон қадар query мехӯрад.

    Объект бо ҳолати ЯКХЕЛА интихоб мешавад: ``public_status_of`` барои
    ``available`` як ``EXISTS``-и банд иҷро мекунад ва барои ``sold`` не,
    бинобар ин ду объекти ҳолаташон гуногун шумораи гуногун медиҳанд — ва ин
    ба ҳаҷми ширкат ҳеҷ иртибот надорад.
    """
    large, small = two_tenants
    large_client = auth_client(large["owner"], large["company"])
    small_client = auth_client(small["owner"], small["company"])
    large_url = f"/api/v1/units/{_available_unit(large).pk}/public/"
    small_url = f"/api/v1/units/{_available_unit(small).pk}/public/"

    large_client.get(large_url)  # гармкунӣ (кэши иҷозат/схема)
    small_client.get(small_url)

    with CaptureQueriesContext(connection) as captured_large:
        assert large_client.get(large_url).status_code == 200
    with CaptureQueriesContext(connection) as captured_small:
        assert small_client.get(small_url).status_code == 200

    assert len(captured_large) == len(captured_small)


def _draft_unit_ids(world, rows):
    """ID-и объектҳое, ки профилашон ҳанӯз ``draft`` аст.

    Маҳз онҳо роҳи ГАРОНТАРИНи ``publish``-ро мегузаранд (тафтиши пурраи
    волидайн); объекти аллакай нашршуда идемпотентӣ фавран мегузарад ва буҷетро
    сунъӣ паст мекард.
    """
    return [
        str(unit_id)
        for unit_id in UnitPublicProfile.objects.filter(
            company=world["company"], publication_status=UnitPublicProfile.Status.DRAFT
        ).values_list("unit_id", flat=True)[:rows]
    ]


def _preview_queries(world, *, action, rows=None, ids=None, **options):
    ids = ids if ids is not None else [str(unit.pk) for unit in world["units"][:rows]]
    with CaptureQueriesContext(connection) as captured:
        public_bulk.bulk_update_unit_profiles(
            world["company"],
            action=action,
            unit_ids=ids,
            commit=False,
            actor=world["owner"],
            project_scope=None,
            **options,
        )
    return len(captured)


def test_bulk_preview_cost_scales_with_the_batch_not_the_tenant(two_tenants):
    """Preview-и 25 сатр дар ширкати калон ва хурд ҳамон қадар query мехӯрад."""
    large, small = two_tenants
    options = {"visibility": {"show_price": False}}
    assert _preview_queries(large, action="set_visibility", rows=25, **options) == (
        _preview_queries(small, action="set_visibility", rows=25, **options)
    )


def test_bulk_visibility_preview_is_a_constant_number_of_queries(two_tenants):
    """``set_visibility`` умуман сатрҳоро як-як намепурсад."""
    large, _small = two_tenants
    assert _preview_queries(
        large, action="set_visibility", rows=10, visibility={"show_price": False}
    ) == (
        _preview_queries(large, action="set_visibility", rows=50, visibility={"show_price": False})
    )


#: Ҳадди сахти query ба ҲАР сатр дар ``publish``-и гурӯҳӣ.
#:
#: ``publish`` бар хилофи амалҳои дигар барои ҲАР объект қоидаҳои волидайнро
#: (лоиҳа/бино/ошёна/сайт/банд) месанҷад — қарордоди §7 маҳз гузориши САТРӢ
#: талаб мекунад ва ҷавоби «як хона нашр нашуд, вале намегӯям кадомаш» қобили
#: қабул нест. Пас арзиши ``O(сатр)`` ҳатмист; хатари воқеӣ он аст, ки касе
#: беэҳтиёт query-и НАВе ба ҳар сатр илова кунад. Ҳамин ҳад маҳз инро мегирад.
PUBLISH_PREVIEW_QUERIES_PER_ROW = 8


def test_bulk_publish_preview_cost_per_row_is_bounded(two_tenants):
    """Арзиши як сатр аз ҳад намегузарад — ҳам дар ширкати калон, ҳам дар хурд.

    Ин ҷо БАРОБАРӢ талаб карда намешавад: роҳи иҷро аз ҲОЛАТИ объект вобаста
    аст (``available`` як ``EXISTS``-и банд илова мекунад), бинобар ин ду
    dataset-и гуногун метавонанд рақами гуногун диҳанд. Кафолати воқеӣ —
    арзиши МАҲДУДи ҳар сатр.
    """
    large, small = two_tenants
    rows = 25
    for world, label in ((large, "large"), (small, "small")):
        ids = _draft_unit_ids(world, rows)
        assert len(ids) == rows, f"{label}: dataset барои санҷиш draft-и кофӣ надорад"
        queries = _preview_queries(world, action="publish", ids=ids)
        assert queries <= rows * PUBLISH_PREVIEW_QUERIES_PER_ROW, (
            f"{label}: {queries} query барои {rows} сатр — "
            f"ҳадди {PUBLISH_PREVIEW_QUERIES_PER_ROW}/сатр вайрон шуд"
        )


# =============================================================================
# 2) Вақти ҷавоб
# =============================================================================


@pytest.mark.parametrize("name", CATALOG_QUERIES)
def test_latency_on_the_large_dataset_is_bounded(name, two_tenants):
    """Иҷрои аввал queryset-ро «гарм» мекунад, вақт дар иҷрои дуюм чен мешавад."""
    large, _small = two_tenants
    _evaluate(name, large)
    started = time.perf_counter()
    _evaluate(name, large)
    elapsed = time.perf_counter() - started
    assert (
        elapsed < LATENCY_BUDGET_SECONDS
    ), f"{name}: {elapsed:.2f}s >= {LATENCY_BUDGET_SECONDS}s дар dataset-и калон"


def _timed(callable_) -> tuple[float, Any]:
    started = time.perf_counter()
    result = callable_()
    return time.perf_counter() - started, result


@pytest.mark.parametrize("label", ("default", "mixed", "sorted", "search"))
def test_endpoint_latency_on_the_large_dataset_is_bounded(label, two_tenants, capsys):
    """Вақти ВОҚЕИИ ``catalog_payload`` барои чор шакли дархост."""
    large, _small = two_tenants
    params = {
        "default": {},
        "mixed": _mixed_filters(large),
        "sorted": {"sort": "price_desc", "page_size": "48"},
        "search": {"search": large["single_search_term"]},
    }[label]

    cache.clear()
    elapsed, payload = _timed(
        lambda: public_catalog.catalog_payload(large["company"], "tg", dict(params))
    )
    with capsys.disabled():
        print(f"[latency] catalog/{label}: {elapsed * 1000:.1f} ms, count={payload['count']}")
    assert (
        elapsed < ENDPOINT_BUDGET_SECONDS
    ), f"catalog/{label}: {elapsed:.2f}s >= {ENDPOINT_BUDGET_SECONDS}s"


def test_filter_options_latency_on_the_large_dataset_is_bounded(two_tenants, capsys):
    large, _small = two_tenants
    cache.clear()
    elapsed, payload = _timed(
        lambda: public_catalog.filter_options_payload(large["company"], "tg", {})
    )
    with capsys.disabled():
        print(f"[latency] filter-options: {elapsed * 1000:.1f} ms, total={payload['total']}")
    assert (
        elapsed < ENDPOINT_BUDGET_SECONDS
    ), f"filter-options: {elapsed:.2f}s >= {ENDPOINT_BUDGET_SECONDS}s"


# =============================================================================
# 3) Нақшаи иҷро (EXPLAIN)
# =============================================================================


def _explain(queryset) -> str:
    """Нақшаи иҷроро ҳамчун матн мегирад.

    PostgreSQL ``EXPLAIN ANALYZE``-и воқеиро иҷро мекунад (нақшаи ВОҚЕАН
    интихобшуда бо вақти воқеӣ), SQLite ``EXPLAIN QUERY PLAN``-ро — он ягона
    шакли дастрас аст ва ҳамон саволро ҷавоб медиҳад: индекс истифода шуд ё не.
    """
    sql, params = queryset.query.sql_with_params()
    prefix = (
        "EXPLAIN (ANALYZE, BUFFERS)"
        if connection.vendor == "postgresql"
        else ("EXPLAIN QUERY PLAN")
    )
    with connection.cursor() as cursor:
        cursor.execute(f"{prefix} {sql}", params)
        rows = cursor.fetchall()
    if connection.vendor == "postgresql":
        # ``EXPLAIN`` як сутун бармегардонад — худи сатри нақша.
        return "\n".join(str(row[0]) for row in rows)
    # SQLite чор сутун медиҳад ``(id, parent, notused, detail)``; маҳз
    # ``detail`` матни нақша аст. Гирифтани ``row[0]`` (тавре ки барои
    # PostgreSQL дуруст аст) рӯйхати рақамҳо медод ва ҳар санҷиши нақша
    # бемаъно мешуд.
    return "\n".join(str(row[-1]) for row in rows)


def _execution_ms(plan: str) -> float:
    """``Execution Time: 171.431 ms`` -> ``171.431``."""
    match = re.search(r"Execution Time: ([0-9.]+) ms", plan)
    assert match, f"EXPLAIN ANALYZE вақти иҷроро надод:\n{plan}"
    return float(match.group(1))


#: Буҷети вақти иҷро аз рӯи ХУДИ EXPLAIN ANALYZE (миллисония).
#:
#: Ин аз ``LATENCY_BUDGET_SECONDS`` тезтар мегирад: он вақти Python-ро низ дар
#: бар мегирад (сохтани queryset, ORM, тарҷумаи сатрҳо), дар ҳоле ки ин ҷо
#: маҳз кори БАЗА чен мешавад. Регрессияи нақша (гум шудани индекс, nested loop
#: -и бад) дар ҳамин рақам аввал пайдо мешавад.
PLAN_EXECUTION_BUDGET_MS = 8000.0 if os.environ.get("CI") else 2000.0


@pytest.mark.parametrize("name", CATALOG_QUERIES)
def test_the_query_plan_is_healthy(name, two_tenants, capsys):
    """Нақшаи ҳар query-и §49 солим аст — дар ҳарду вендор, БЕ ``skip``.

    PostgreSQL вақти ВОҚЕИИ иҷроро медиҳад (``EXPLAIN ANALYZE``) ва он зери
    буҷет санҷида мешавад. SQLite вақт намедиҳад, вале ``EXPLAIN QUERY PLAN``
    мегӯяд, ки ҳар ҷадвал чӣ тавр хонда мешавад; он ҷо талаб ин аст, ки
    ҳадди ақал як ҷадвал бо ``SEARCH … USING INDEX`` гирифта шавад — яъне
    нақша ба ҳосили декартии full-scan-ҳо табдил наёфтааст.
    """
    large, _small = two_tenants
    plan = _explain(catalog_queries(large["company"], building_id=large["buildings"][0].pk)[name])
    if connection.vendor != "postgresql":
        assert (
            "USING INDEX" in plan.upper() or "USING COVERING INDEX" in plan.upper()
        ), f"{name}: SQLite ҳеҷ индексро истифода намебарад\n{plan}"
        return
    elapsed_ms = _execution_ms(plan)
    with capsys.disabled():
        print(f"[explain] {name}: {elapsed_ms:.1f} ms")
    assert elapsed_ms < PLAN_EXECUTION_BUDGET_MS, f"{name}: {elapsed_ms:.1f} ms\n{plan}"


#: Query -> индекси ЭЪЛОНШУДАЕ, ки PostgreSQL бояд маҳз онро интихоб кунад.
#:
#: ЧАРО на ҳамаи ҳафт: ``price_sorted``, ``area_sorted``, ``rooms_facet`` ва
#: ``search`` амалан ҳамаи сатрҳои нашршударо (8 364 аз 10 200) мегиранд ва
#: пурра тартиб/ҷамъбаст мекунанд. Барои чунин интихоб ``Seq Scan`` нақшаи
#: ДУРУСТ аст — маҷбур кардани индекс он ҷо базаро СУСТ мекунад (хондани
#: тасодуфии ҳар сатр ба ҷои пайдарпай). Талаби «ҳеҷ гоҳ Seq Scan» кафолати
#: сохта мебуд: он planner-и дурустро сурх мекард ва ҳеҷ регрессияи воқеиро
#: намегирифт. Ду query-и зерин бошад маҳз бо индекс кор мекунанд — ва маҳз
#: онҳо исбот мекунанд, ки индексҳои Phase 4.5 беҳуда нестанд.
INDEX_BACKED_QUERIES: dict[str, str] = {
    # LIMIT 24 бо тартиби ҳамон индекс -> хондани 24 сатри аввал, бе sort.
    "base_page": "properties__company_90cb1e_idx",
    # ``is_featured=True`` ~5%-и сатрҳо -> интихоби селектив.
    "featured": "properties__company_687403_idx",
}


@pytest.mark.parametrize("name", sorted(INDEX_BACKED_QUERIES))
def test_postgresql_picks_the_declared_index_for_the_hot_queries(name, two_tenants):
    """Планнер маҳз ИНДЕКСИ ЭЪЛОНШУДАРО мегирад, на «ягон индекс».

    Агар индекс аз ``Meta.indexes`` бароварда шавад ё сутунҳояш ҷой иваз
    кунанд, planner ба ``Seq Scan`` + ``Sort`` мегузарад ва саҳифаи аввали
    каталог ба ҷои 24 сатр 10 000 сатрро мехонад. Ин тест маҳз ҳаминро мебандад.
    """
    large, _small = two_tenants
    plan = _explain(catalog_queries(large["company"], building_id=large["buildings"][0].pk)[name])
    if connection.vendor != "postgresql":
        assert "INDEX" in plan.upper(), f"{name}: ҳеҷ индекс истифода нашуд\n{plan}"
        return
    expected = INDEX_BACKED_QUERIES[name]
    used = [
        line.strip()
        for line in plan.splitlines()
        if "on properties_unit_public_profile" in line and "Scan" in line
    ]
    assert used, f"{name}: ҷадвали асосӣ дар нақша нест\n{plan}"
    assert all(expected in line for line in used), (
        f"{name}: интизор индекси {expected}, вале нақша ин аст:\n" + "\n".join(used)
    )


def test_the_building_filter_never_full_scans_the_catalog_table(two_tenants):
    """Филтри бино объектро аз ``properties_unit`` мегирад, на аз full scan.

    Ин query-и «ҳамаи хонаҳои ин бино» аст — маҳз он чизе, ки корбар аз саҳифаи
    бинои Phase 4.4 меояд. Он бояд аз индекси бино дар ``properties_unit``
    сар шавад ва ба профил бо калиди ягона расад.
    """
    large, _small = two_tenants
    plan = _explain(
        catalog_queries(large["company"], building_id=large["buildings"][0].pk)["building_floor"]
    )
    if connection.vendor != "postgresql":
        assert "INDEX" in plan.upper(), f"ҳеҷ индекс истифода нашуд\n{plan}"
        return
    assert (
        "Seq Scan on properties_unit_public_profile" not in plan
    ), f"филтри бино тамоми ҷадвали профилро сканер мекунад\n{plan}"


def test_explain_output_is_available_for_review(two_tenants, capsys):
    """Нақшаҳо ба log-и тест мебароянд — бе ин «EXPLAIN сабз аст» маъно надорад.

    Матн бо ``capsys.disabled()`` чоп мешавад: вагарна pytest онро фурӯ мебурд
    ва «ҳисоботи нақша» танҳо номи тест мемонд, бе ягон маълумот.
    """
    large, _small = two_tenants
    queries = catalog_queries(large["company"], building_id=large["buildings"][0].pk)
    report = "\n".join(
        f"\n=== EXPLAIN [{connection.vendor}] {name} ===\n{_explain(queries[name])}"
        for name in CATALOG_QUERIES
    )
    with capsys.disabled():
        print(report)
    for name in CATALOG_QUERIES:
        assert f"{name} ===" in report
    if connection.vendor == "postgresql":
        # Ҳар ҳафт нақша бояд вақти ВОҚЕИИ иҷроро дошта бошад — вагарна
        # ``EXPLAIN`` бе ``ANALYZE`` рафтааст ва ҳисобот танҳо тахмин аст.
        assert report.count("Execution Time:") == len(CATALOG_QUERIES)


# =============================================================================
# 3b) Индексҳо: на камтар ва на бештар
# =============================================================================


def _catalog_indexes() -> dict[str, str]:
    """``{ном: таърифи SQL}`` барои ҷадвали ``properties_unit_public_profile``."""
    if connection.vendor == "postgresql":
        sql = "SELECT indexname, indexdef FROM pg_indexes WHERE tablename = %s"
    else:
        sql = (
            "SELECT name, COALESCE(sql, '') FROM sqlite_master "
            "WHERE type = 'index' AND tbl_name = %s"
        )
    with connection.cursor() as cursor:
        cursor.execute(sql, ["properties_unit_public_profile"])
        return {name: definition or "" for name, definition in cursor.fetchall()}


def test_the_catalog_table_declares_exactly_three_indexes():
    """``Meta.indexes`` маҳз се индекс дорад — на камтар ва на бештар.

    Django ба ҳар индекси ``Meta.indexes`` суффикси ``_idx`` мегузорад,
    бинобар ин ин санҷиш вендор-нейтралӣ аст (ҳам PostgreSQL, ҳам SQLite).

    Индекси зиёдатӣ хароҷоти ройгон нест: ҳар ``INSERT``/``UPDATE``-и профил
    онро низ навсозӣ мекунад, ва ``publish``-и гурӯҳии 500 объект маҳз ҳамин
    роҳро мегузарад. Бинобар ин рӯйхат БАРОБАР санҷида мешавад, на ҳамчун
    зермаҷмӯа.
    """
    declared = {name for name in _catalog_indexes() if name.endswith("_idx")}
    assert declared == set(DECLARED_CATALOG_INDEXES), (
        f"индексҳои эълоншуда: {sorted(declared)}, " f"интизор {sorted(DECLARED_CATALOG_INDEXES)}"
    )


def test_the_catalog_table_has_no_unexpected_index_in_postgresql():
    """Инвентари ПУРРАи индексҳо дар PostgreSQL — маҳз рӯйхати ҳуҷҷатшуда.

    Ба ғайр аз се индекси эълоншуда, Django боз PK, unique ва индекси ҳар FK-ро
    месозад. Онҳо интихоби мо нестанд, вале бояд МАЪЛУМ бошанд: рӯйхати ошкоро
    ягона роҳест, ки индекси дидаю дониста иловашуда (ё аз даст рафта) дар
    review дида шавад.
    """
    if connection.vendor != "postgresql":
        # SQLite unique-ро дар худи ``CREATE TABLE`` месозад ва номи
        # ``_like``/``_key`` надорад; инвентари дақиқ маънои муқоиса надорад.
        # Дарвозаи воқеӣ (``backend-tests-postgres``) PostgreSQL аст, ва
        # санҷиши вендор-нейтралии боло дар ҳарду вендор кор мекунад.
        declared = {name for name in _catalog_indexes() if name.endswith("_idx")}
        assert declared == set(DECLARED_CATALOG_INDEXES)
        return
    actual = set(_catalog_indexes())
    expected = set(DECLARED_CATALOG_INDEXES) | set(IMPLICIT_CATALOG_INDEXES_POSTGRES)
    missing = expected - actual
    extra = actual - expected
    assert not missing, f"индекси интизоршуда дар база нест: {sorted(missing)}"
    assert not extra, f"индекси ҲУҶҶАТНАШУДА дар база: {sorted(extra)}"


@pytest.mark.parametrize(("name", "columns"), sorted(DECLARED_CATALOG_INDEXES.items()))
def test_declared_index_covers_the_contracted_columns(name, columns):
    """Сутунҳои индекс маҳз ҳамонанд, ки қарордод талаб мекунад (бо ТАРТИБ).

    Тартиб муҳим аст: ``(company, publication_status, display_order)`` барои
    саҳифаи каталог кор мекунад, вале ``(display_order, company, ...)`` — не.
    """
    definition = _catalog_indexes().get(name, "")
    assert definition, f"индекси {name} ёфт нашуд"
    inside = definition[definition.index("(") + 1 : definition.rindex(")")]
    actual = tuple(part.strip().split()[0].strip('"') for part in inside.split(","))
    assert actual == columns, f"{name}: сутунҳо {actual}, интизор {columns}"


# =============================================================================
# 4) Изолятсия дар ҳаҷм
# =============================================================================


def test_the_catalog_of_one_tenant_never_returns_another_tenants_rows(two_tenants):
    large, small = two_tenants
    large_ids = set(
        published_catalog_queryset(large["company"]).values_list("company_id", flat=True)[:200]
    )
    assert large_ids == {large["company"].pk}
    small_ids = set(
        published_catalog_queryset(small["company"]).values_list("company_id", flat=True)[:200]
    )
    assert small_ids == {small["company"].pk}


def test_excluded_statuses_never_reach_the_catalog(two_tenants):
    """draft/cancelled/archived дар dataset ҳастанд, вале ба каталог намеоянд."""
    large, _small = two_tenants
    statuses = set(
        published_catalog_queryset(large["company"]).values_list("unit__status", flat=True)
    )
    assert statuses.isdisjoint({Unit.Status.DRAFT, Unit.Status.CANCELLED, Unit.Status.ARCHIVED})


def test_the_public_catalog_endpoint_never_leaks_the_other_tenant(two_tenants):
    """``catalog_payload`` низ ҳудуди tenant-ро нигоҳ медорад (на танҳо selector)."""
    large, small = two_tenants
    cache.clear()
    small_slugs = {
        row["slug"]
        for row in public_catalog.catalog_payload(small["company"], "tg", {"page_size": "48"})[
            "results"
        ]
    }
    cache.clear()
    large_slugs = {
        row["slug"]
        for row in public_catalog.catalog_payload(large["company"], "tg", {"page_size": "48"})[
            "results"
        ]
    }
    assert small_slugs and large_slugs
    assert small_slugs.isdisjoint(large_slugs)
