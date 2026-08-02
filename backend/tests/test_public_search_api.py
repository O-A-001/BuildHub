"""Phase 4.7 — API-и ҷустуҷӯи ягонаи оммавӣ ``/api/public/v1/search/``.

Ин файл сарҳади оммавии ҷустуҷӯро месанҷад: шакли ҷавоб, allowlist-и калидҳо,
валидатсияи вуруд, рейтинг, гурӯҳбандӣ, филтрҳо, дарвозаҳои нашр,
саҳифабандӣ ва пешниҳодҳо. Изолятсияи дутенантӣ дар
``test_public_search_isolation.py`` аст.
"""

from __future__ import annotations

from decimal import Decimal

import pytest
from django.core.cache import cache

from apps.projects import public_services as project_public_services
from apps.properties import public_services
from apps.properties.models import Unit, UnitPublicProfile
from apps.public_site import landing_services, search
from apps.public_site.serializers_search import SEARCH_RESULT_FIELDS

from .public_search_fixtures import (
    SEARCH_URL,
    build_tenant,
    groups_of,
    make_unit,
    publish_unit,
    titles_of,
)

pytestmark = [
    pytest.mark.django_db,
    pytest.mark.api,
    pytest.mark.urls("tests.urls_public_search"),
]

#: Майдонҳое, ки ҲЕҶ ГОҲ ба сарҳади оммавии ҷустуҷӯ намебароянд.
FORBIDDEN_KEYS = (
    "id",
    "pk",
    "unit",
    "unit_id",
    "company",
    "company_id",
    "project_id",
    "building_id",
    "floor_id",
    "internal_code",
    "sales_note",
    "blocked_reason",
    "base_price",
    "current_price",
    "final_price",
    "published_snapshot",
    "published_by",
    "publication_status",
    "is_public",
    "row_version",
    "customer",
    "agent",
    "reservation",
    "search_rank",
)


@pytest.fixture(autouse=True)
def _public_hosts(settings):
    settings.ALLOWED_HOSTS = ["testserver", "localhost", ".localhost"]
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def tenant(make_company):
    return build_tenant(make_company)


def get(api, env, **params):
    return api.get(SEARCH_URL, params, HTTP_HOST=env["host"])


def ok(api, env, **params):
    response = get(api, env, **params)
    assert response.status_code == 200, response.data
    return response.data


def walk_keys(node):
    """Ҳамаи калидҳои луғатҳои дохили ҷавоб (барои санҷиши FORBIDDEN_KEYS)."""
    if isinstance(node, dict):
        for key, value in node.items():
            yield key
            yield from walk_keys(value)
    elif isinstance(node, list):
        for item in node:
            yield from walk_keys(item)


# --- Қарордоди шакли ҷавоб ---------------------------------------------------


class TestContract:
    def test_top_level_keys_are_exact(self, api, tenant):
        data = ok(api, tenant, q="Tower")
        assert set(data) == {
            "query",
            "types",
            "filters",
            "counts",
            "count",
            "page",
            "page_size",
            "total_pages",
            "next",
            "previous",
            "groups",
            "suggestions",
        }

    def test_group_keys_are_exact(self, api, tenant):
        data = ok(api, tenant, q="Tower")
        for group in data["groups"]:
            assert set(group) == {"type", "count", "results"}

    def test_result_keys_are_exact_for_every_type(self, api, tenant):
        data = ok(api, tenant, q="Tower")
        seen = set()
        for group in data["groups"]:
            for row in group["results"]:
                # БАРОБАР, на issubset: майдони нав бе навсозии allowlist
                # ба сарҳади оммавӣ намебарояд.
                assert set(row) == set(search.RESULT_FIELDS)
                assert set(row["meta"]) == set(search.META_FIELDS[row["type"]])
                seen.add(row["type"])
        assert seen, "маҷмӯаи санҷишӣ бояд ақаллан як натиҷа диҳад"

    def test_serializer_matches_the_allowlist(self):
        assert SEARCH_RESULT_FIELDS == search.RESULT_FIELDS

    def test_no_internal_field_reaches_the_payload(self, api, tenant):
        data = ok(api, tenant, q="Tower")
        leaked = sorted({key for key in walk_keys(data) if key in FORBIDDEN_KEYS})
        assert leaked == []

    def test_counts_cover_every_declared_type(self, api, tenant):
        data = ok(api, tenant, q="Tower")
        assert set(data["counts"]) == set(search.SEARCH_TYPES)
        assert data["count"] == sum(data["counts"].values())

    def test_group_order_is_stable(self, api, tenant):
        data = ok(api, tenant, q="Tower")
        order = [group["type"] for group in data["groups"]]
        assert order == [name for name in search.SEARCH_TYPES if name in order]

    def test_every_result_url_is_locale_prefixed(self, api, tenant):
        data = ok(api, tenant, q="Tower", locale="ru")
        for group in data["groups"]:
            for row in group["results"]:
                assert row["url"].startswith("/ru")

    def test_money_is_a_decimal_string(self, api, tenant):
        data = ok(api, tenant, q="Apartment")
        rows = groups_of(data)["apartments"]["results"]
        assert rows
        for row in rows:
            price = row["meta"]["price"]
            assert isinstance(price, str)
            assert price == "" or Decimal(price) >= 0


# --- Валидатсияи вуруд -------------------------------------------------------


class TestQueryValidation:
    def test_missing_query_is_rejected(self, api, tenant):
        response = get(api, tenant)
        assert response.status_code == 400
        assert response.data["error"]["code"] == search.ERROR_INVALID_QUERY
        assert response.data["error"]["details"]["reason"] == "SEARCH_QUERY_TOO_SHORT"

    def test_one_character_query_is_rejected(self, api, tenant):
        response = get(api, tenant, q="T")
        assert response.status_code == 400
        assert response.data["error"]["details"]["reason"] == "SEARCH_QUERY_TOO_SHORT"

    def test_overlong_query_is_rejected(self, api, tenant):
        response = get(api, tenant, q="T" * (search.MAX_QUERY_LENGTH + 1))
        assert response.status_code == 400
        assert response.data["error"]["details"]["reason"] == "SEARCH_QUERY_TOO_LONG"

    def test_query_at_the_limit_is_accepted(self, api, tenant):
        response = get(api, tenant, q="T" * search.MAX_QUERY_LENGTH)
        assert response.status_code == 200

    def test_null_byte_does_not_crash(self, api, tenant):
        response = get(api, tenant, q="To\x00wer")
        assert response.status_code == 200
        assert "\x00" not in response.data["query"]

    def test_like_wildcard_is_escaped(self, api, tenant):
        # Агар ``%`` ба база хом мерафт, ин пурсиш ҲАМАИ сатрҳоро медод.
        data = ok(api, tenant, q="%%")
        assert data["count"] == 0

    def test_underscore_wildcard_is_escaped(self, api, tenant):
        data = ok(api, tenant, q="__")
        assert data["count"] == 0

    def test_whitespace_is_normalized(self, api, tenant):
        data = ok(api, tenant, q="  Tower   One  ")
        assert data["query"] == "Tower One"

    def test_unknown_type_is_rejected(self, api, tenant):
        response = get(api, tenant, q="Tower", types="projects,secrets")
        assert response.status_code == 400
        assert response.data["error"]["code"] == search.ERROR_INVALID_FILTER
        assert response.data["error"]["details"]["field"] == "types"

    def test_unknown_query_parameter_is_ignored(self, api, tenant):
        data = ok(api, tenant, q="Tower", utm_source="ads", gclid="x")
        assert data["count"] > 0

    def test_page_size_outside_the_allowlist_is_rejected(self, api, tenant):
        response = get(api, tenant, q="Tower", page_size=7)
        assert response.status_code == 400
        assert response.data["error"]["details"]["field"] == "page_size"

    def test_unicode_digit_page_does_not_crash(self, api, tenant):
        response = get(api, tenant, q="Tower", page="²")
        assert response.status_code == 400
        assert response.data["error"]["details"]["reason"] == "SEARCH_NOT_A_NUMBER"

    def test_inverted_price_range_is_rejected(self, api, tenant):
        response = get(api, tenant, q="Tower", min_price="900", max_price="100", currency="TJS")
        assert response.status_code == 400
        assert response.data["error"]["details"]["reason"] == "SEARCH_RANGE_INVERTED"

    def test_negative_area_is_rejected(self, api, tenant):
        response = get(api, tenant, q="Tower", min_area="-1")
        assert response.status_code == 400
        assert response.data["error"]["details"]["reason"] == "SEARCH_NEGATIVE_VALUE"

    def test_invalid_currency_is_rejected(self, api, tenant):
        response = get(api, tenant, q="Tower", currency="TJSX")
        assert response.status_code == 400
        assert response.data["error"]["details"]["reason"] == "SEARCH_CURRENCY_INVALID"

    def test_unknown_status_is_rejected(self, api, tenant):
        response = get(api, tenant, q="Tower", status="secret")
        assert response.status_code == 400
        assert response.data["error"]["details"]["field"] == "status"

    def test_bad_rooms_token_is_rejected(self, api, tenant):
        response = get(api, tenant, q="Tower", rooms="two")
        assert response.status_code == 400
        assert response.data["error"]["details"]["field"] == "rooms"

    def test_unsupported_locale_is_rejected(self, api, tenant):
        response = get(api, tenant, q="Tower", locale="fr")
        assert response.status_code == 400
        assert response.data["error"]["code"] == "locale_not_supported"


# --- Мувофиқат ва рейтинг ----------------------------------------------------


class TestMatchingAndRanking:
    def test_exact_title_outranks_prefix_and_contains(self, api, tenant, make_company):
        env = tenant
        # Се бинои ҳамном месозем, то ҳар се табақа дар ЯК блок бошад.
        from .public_search_fixtures import make_building

        make_building(env["company"], env["owner"], env["project"], code="B2", title="Tower Two")
        make_building(
            env["company"], env["owner"], env["project"], code="B3", title="Sky Tower View"
        )
        data = ok(api, env, q="Tower", locale="en")
        titles = titles_of(data, "buildings")
        assert titles[0] in ("Tower One", "Tower Two")
        assert titles[-1] == "Sky Tower View"

    def test_exact_match_is_first(self, api, tenant):
        from .public_search_fixtures import make_building

        make_building(
            tenant["company"], tenant["owner"], tenant["project"], code="B4", title="Tower"
        )
        data = ok(api, tenant, q="Tower", locale="en")
        assert titles_of(data, "buildings")[0] == "Tower"

    def test_search_is_case_insensitive_for_latin(self, api, tenant):
        lower = ok(api, tenant, q="tower")
        upper = ok(api, tenant, q="TOWER")
        assert lower["count"] == upper["count"] > 0

    def test_matches_a_title_written_in_another_locale(self, api, tenant):
        # Саҳифа бо `tg` кушода мешавад, вале матни ҷустуҷӯ англисист.
        data = ok(api, tenant, q="Sitora Residence", locale="tg")
        assert groups_of(data)["projects"]["count"] == 1

    def test_matches_the_project_city(self, api, tenant):
        data = ok(api, tenant, q="Dushanbe")
        assert groups_of(data)["projects"]["count"] == 1

    def test_matches_the_unit_number_when_visible(self, api, tenant):
        data = ok(api, tenant, q="101")
        assert groups_of(data)["apartments"]["count"] == 1

    def test_hidden_unit_number_is_not_searchable(self, api, tenant):
        profile = tenant["unit_profiles"]["a"]
        UnitPublicProfile.objects.filter(pk=profile.pk).update(show_unit_number=False)
        data = ok(api, tenant, q="101")
        assert groups_of(data).get("apartments", {"count": 0})["count"] == 0

    def test_description_only_match_ranks_below_a_title_match(self, api, tenant):
        from .public_search_fixtures import make_project

        make_project(
            tenant["company"],
            tenant["owner"],
            code="P2",
            city="Khujand",
            title="Riverside Park",
            description="Nothing here",
        )
        data = ok(api, tenant, q="Riverside", locale="en")
        titles = titles_of(data, "projects")
        assert titles[0] == "Riverside Park"
        assert "Sitora Residence" in titles

    def test_no_match_returns_empty_groups(self, api, tenant):
        data = ok(api, tenant, q="zzzznothing")
        assert data["count"] == 0
        assert all(group["count"] == 0 for group in data["groups"])


# --- Гурӯҳбандӣ ва дарвозаҳо -------------------------------------------------


class TestGrouping:
    def test_all_types_are_searched_by_default(self, api, tenant):
        data = ok(api, tenant, q="Tower")
        assert data["types"] == list(search.SEARCH_TYPES)

    def test_types_parameter_narrows_the_result(self, api, tenant):
        data = ok(api, tenant, q="Tower", types="buildings")
        assert data["types"] == ["buildings"]
        assert set(groups_of(data)) == {"buildings"}
        assert data["counts"]["projects"] == 0

    def test_duplicate_types_are_collapsed(self, api, tenant):
        data = ok(api, tenant, q="Tower", types="buildings,buildings")
        assert data["types"] == ["buildings"]

    def test_disabled_project_feature_hides_projects_and_buildings(self, api, make_company):
        env = build_tenant(make_company, name="Beta", slug="beta", projects=False)
        data = ok(api, env, q="Tower")
        assert "projects" not in groups_of(data)
        assert "buildings" not in groups_of(data)
        assert "apartments" in groups_of(data)

    def test_disabled_apartment_feature_hides_apartments(self, api, make_company):
        env = build_tenant(make_company, name="Gamma", slug="gamma", apartments=False)
        data = ok(api, env, q="Tower")
        assert "apartments" not in groups_of(data)

    def test_apartment_only_filter_drops_types_that_cannot_honor_it(self, api, tenant):
        data = ok(api, tenant, q="Tower", rooms="2")
        assert data["types"] == ["apartments"]

    def test_city_filter_keeps_types_that_can_honor_it(self, api, tenant):
        data = ok(api, tenant, q="Tower", city="Dushanbe")
        assert set(data["types"]) == {"projects", "buildings", "apartments"}
        assert "content" not in groups_of(data)

    def test_content_group_comes_from_the_published_homepage(self, api, tenant):
        data = ok(api, tenant, q="Tower", locale="en")
        content = groups_of(data)["content"]
        assert content["count"] == 1
        assert content["results"][0]["title"] == "Tower of Alpha"
        assert content["results"][0]["url"] == "/en#hero"
        assert content["results"][0]["meta"] == {"section": "hero"}


# --- Филтрҳо ----------------------------------------------------------------


class TestFilters:
    def test_project_filter_scopes_every_type(self, api, tenant):
        from .public_search_fixtures import make_building, make_project

        other_project, _ = make_project(
            tenant["company"], tenant["owner"], code="P3", title="Tower Gardens"
        )
        make_building(
            tenant["company"], tenant["owner"], other_project, code="B5", title="Tower Annex"
        )
        data = ok(api, tenant, q="Tower", project="project-p3", locale="en")
        assert titles_of(data, "buildings") == ["Tower Annex"]
        assert groups_of(data)["apartments"]["count"] == 0

    def test_city_filter_is_exact(self, api, tenant):
        assert ok(api, tenant, q="Tower", city="Dushanbe")["counts"]["buildings"] == 1
        assert ok(api, tenant, q="Tower", city="Khujand")["counts"]["buildings"] == 0

    def test_rooms_filter(self, api, tenant):
        assert ok(api, tenant, q="Apartment", rooms="2")["counts"]["apartments"] == 1
        assert ok(api, tenant, q="Apartment", rooms="2,3")["counts"]["apartments"] == 2

    def test_rooms_plus_token_means_and_more(self, api, tenant):
        assert ok(api, tenant, q="Apartment", rooms="3+")["counts"]["apartments"] == 1

    def test_area_filter(self, api, tenant):
        assert ok(api, tenant, q="Apartment", min_area="80")["counts"]["apartments"] == 1
        assert ok(api, tenant, q="Apartment", max_area="70")["counts"]["apartments"] == 1

    def test_price_filter(self, api, tenant):
        data = ok(api, tenant, q="Apartment", min_price="400000")
        assert data["counts"]["apartments"] == 1

    def test_hidden_price_never_matches_a_price_filter(self, api, tenant):
        """filter-what-you-show: нархи пинҳон ба филтри нарх намеафтад.

        Вагарна меҳмон бо ҷустуҷӯи дуӣ дар ``min_price`` нархи пинҳонро то як
        сомонӣ дақиқ карда метавонист.
        """
        UnitPublicProfile.objects.filter(pk=tenant["unit_profiles"]["a"].pk).update(
            show_price=False
        )
        data = ok(api, tenant, q="Apartment", min_price="1", max_price="1000000")
        titles = titles_of(data, "apartments")
        assert "Apartment Tower A" not in titles

    def test_status_filter(self, api, tenant):
        assert ok(api, tenant, q="Apartment", status="sold")["counts"]["apartments"] == 1
        assert ok(api, tenant, q="Apartment", status="available")["counts"]["apartments"] == 1

    def test_hidden_status_never_matches_a_status_filter(self, api, tenant):
        UnitPublicProfile.objects.filter(pk=tenant["unit_profiles"]["b"].pk).update(
            show_status=False
        )
        assert ok(api, tenant, q="Apartment", status="sold")["counts"]["apartments"] == 0

    def test_price_filter_requires_currency_in_a_multi_currency_tenant(self, api, tenant):
        unit = make_unit(
            tenant["company"],
            tenant["project"],
            tenant["building"],
            tenant["floors"][0][0],
            number="303",
            currency="USD",
            final_price=Decimal("50000.00"),
            current_price=Decimal("50000.00"),
        )
        publish_unit(unit, tenant["owner"], title="Apartment Tower 303")
        response = get(api, tenant, q="Apartment", min_price="100")
        assert response.status_code == 400
        assert response.data["error"]["details"]["reason"] == "SEARCH_CURRENCY_REQUIRED"
        assert ok(api, tenant, q="Apartment", min_price="100", currency="USD")

    def test_applied_filters_are_echoed_canonically(self, api, tenant):
        data = ok(api, tenant, q="Apartment", rooms="3,2", min_area="10")
        assert data["filters"]["rooms"] == ["2", "3"]
        assert data["filters"]["min_area"] == "10"


# --- Дарвозаҳои нашр ---------------------------------------------------------


class TestPublicationGates:
    def test_draft_apartment_is_invisible(self, api, tenant):
        unit = make_unit(
            tenant["company"],
            tenant["project"],
            tenant["building"],
            tenant["floors"][0][0],
            number="404",
        )
        profile = public_services.ensure_unit_profile(unit)
        profile.public_title = "Apartment Tower Draft"
        profile.save()
        data = ok(api, tenant, q="Draft")
        assert data["counts"]["apartments"] == 0

    def test_unpublished_project_removes_its_buildings_and_apartments(self, api, tenant):
        project_public_services.unpublish_profile(
            tenant["project_profile"],
            expected_version=tenant["project_profile"].row_version,
            actor=tenant["owner"],
        )
        data = ok(api, tenant, q="Tower")
        assert data["counts"]["projects"] == 0
        assert data["counts"]["buildings"] == 0
        assert data["counts"]["apartments"] == 0

    def test_unpublished_building_removes_its_apartments(self, api, tenant):
        public_services.unpublish_profile(
            tenant["building_profile"],
            expected_version=tenant["building_profile"].row_version,
            actor=tenant["owner"],
        )
        data = ok(api, tenant, q="Tower")
        assert data["counts"]["buildings"] == 0
        assert data["counts"]["apartments"] == 0

    def test_archived_unit_status_is_excluded(self, api, tenant):
        Unit.objects.filter(pk=tenant["units"]["a"].pk).update(status=Unit.Status.ARCHIVED)
        data = ok(api, tenant, q="Apartment Tower A")
        assert data["counts"]["apartments"] == 0

    def test_unpublished_homepage_removes_the_content_group(self, api, tenant):
        page = tenant["page"]
        landing_services.unpublish_page(
            page, expected_version=page.row_version, actor=tenant["owner"]
        )
        data = ok(api, tenant, q="Tower")
        assert data["counts"]["content"] == 0

    def test_draft_text_never_leaks_through_search(self, api, tenant):
        """Матн ҳамеша аз ``published_snapshot`` меояд, на аз ҷадвали зинда.

        Вагарна меҳмон бо ҷустуҷӯи дуӣ ҳарф ба ҳарф матни таҳриршуда, вале
        ҳанӯз нанашршударо барқарор карда метавонист.
        """
        profile = tenant["unit_profiles"]["a"]
        profile.translations.filter(locale="en").update(public_title="SecretDraftTitle")
        data = ok(api, tenant, q="SecretDraftTitle")
        assert data["counts"]["apartments"] == 0

    def test_site_not_published_returns_404(self, api, tenant):
        tenant["site"].status = tenant["site"].Status.UNPUBLISHED
        tenant["site"].save()
        response = get(api, tenant, q="Tower")
        assert response.status_code == 404

    def test_unknown_host_returns_404(self, api, tenant):
        response = api.get(SEARCH_URL, {"q": "Tower"}, HTTP_HOST="nope.localhost")
        assert response.status_code == 404


# --- Саҳифабандӣ -------------------------------------------------------------


class TestPagination:
    def test_defaults(self, api, tenant):
        data = ok(api, tenant, q="Tower")
        assert data["page"] == 1
        assert data["page_size"] == search.DEFAULT_PAGE_SIZE
        assert data["previous"] is None

    def test_page_size_limits_every_group(self, api, tenant):
        data = ok(api, tenant, q="Tower", page_size=10)
        for group in data["groups"]:
            assert len(group["results"]) <= 10

    def test_second_page_and_links(self, api, tenant):
        from .public_search_fixtures import make_building

        for index in range(12):
            make_building(
                tenant["company"],
                tenant["owner"],
                tenant["project"],
                code=f"BX{index}",
                title=f"Tower Extra {index}",
            )
        data = ok(api, tenant, q="Tower", page_size=10)
        assert data["total_pages"] == 2
        assert data["next"] is not None and "page=2" in data["next"]
        second = ok(api, tenant, q="Tower", page=2, page_size=10)
        assert second["previous"] is not None
        first_ids = {row["public_id"] for row in groups_of(data)["buildings"]["results"]}
        second_ids = {row["public_id"] for row in groups_of(second)["buildings"]["results"]}
        assert first_ids.isdisjoint(second_ids)

    def test_page_out_of_range_is_404(self, api, tenant):
        response = get(api, tenant, q="Tower", page=99)
        assert response.status_code == 404
        assert response.data["error"]["code"] == search.ERROR_PAGE_OUT_OF_RANGE

    def test_empty_result_still_has_one_page(self, api, tenant):
        data = ok(api, tenant, q="zzzznothing")
        assert data["total_pages"] == 1


# --- Пешниҳодҳо --------------------------------------------------------------


class TestSuggestions:
    def test_suggestions_come_from_real_public_titles(self, api, tenant):
        data = ok(api, tenant, q="Tower", locale="en")
        assert data["suggestions"]
        titles = {row["title"] for group in data["groups"] for row in group["results"]}
        for suggestion in data["suggestions"]:
            assert suggestion["text"] in titles
            assert suggestion["type"] in search.SEARCH_TYPES

    def test_suggestions_never_echo_the_raw_query(self, api, tenant):
        data = ok(api, tenant, q="zzzzn<script>")
        assert data["suggestions"] == []

    def test_suggestions_are_capped(self, api, tenant):
        from .public_search_fixtures import make_building

        for index in range(12):
            make_building(
                tenant["company"],
                tenant["owner"],
                tenant["project"],
                code=f"BS{index}",
                title=f"Tower Suggest {index}",
            )
        data = ok(api, tenant, q="Tower")
        assert len(data["suggestions"]) <= search.MAX_SUGGESTIONS


# --- HTTP-семантика ----------------------------------------------------------


class TestHttpSemantics:
    def test_etag_and_conditional_request(self, api, tenant):
        first = get(api, tenant, q="Tower")
        etag = first["ETag"]
        second = api.get(
            SEARCH_URL,
            {"q": "Tower"},
            HTTP_HOST=tenant["host"],
            HTTP_IF_NONE_MATCH=etag,
        )
        assert second.status_code == 304

    def test_view_declares_its_own_throttle_scope(self):
        from apps.public_site.views_search import PublicSearchView

        assert PublicSearchView.throttle_scope == search.THROTTLE_SCOPE
        assert PublicSearchView.throttle_scope != "public_bootstrap"

    def test_raw_query_text_is_never_logged(self, api, tenant):
        """Матни хоми ҷустуҷӯ ҳеҷ гоҳ ба log намеафтад — он метавонад PII бошад.

        ``caplog`` ин ҷо кор намекунад: логгери ``buildhub`` дар танзимот
        ``propagate=False`` дорад ва сабтҳояш ба handler-и root (ки caplog
        мегузорад) намерасанд. Бинобар ин handler мустақиман ба ҳамон логгер
        гузошта мешавад.
        """
        import logging

        records: list[logging.LogRecord] = []

        class Collector(logging.Handler):
            def emit(self, record: logging.LogRecord) -> None:
                records.append(record)

        handler = Collector(level=logging.DEBUG)
        search.log.addHandler(handler)
        try:
            ok(api, tenant, q="SensitivePhoneNumber")
        finally:
            search.log.removeHandler(handler)

        assert records
        for record in records:
            assert "SensitivePhoneNumber" not in record.getMessage()
            assert "SensitivePhoneNumber" not in str(record.args)
            assert getattr(record, "query_length", None) == len("SensitivePhoneNumber")
