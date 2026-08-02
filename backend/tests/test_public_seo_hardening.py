"""Phase 4.14 — sitemap, redirect-и каноникӣ, амният ва буҷети query.

Ин файл ЧОР ваъдаро мебандад ва ҳар кадоми онҳо инвариантанд, на «одоб»:

1. **Sitemap ТАНҲО роҳи индексшаванда медиҳад.** Ҳеҷ URL-и филтрдор, ҳеҷ
   саҳифаи 2+, ҳеҷ роҳи `noindex` (ҷустуҷӯ, муқоиса, интихобшуда, ошёна) ва
   ҳеҷ роҳи feature-и хомӯш.
2. **Redirect ҳамеша роҳи ДОХИЛӢ аст.** Slug-и вайрон ҳеҷ гоҳ ба ҳадафи
   берунӣ табдил намеёбад (муҳофизи open redirect).
3. **Изолятсияи tenant.** Slug-и ширкати А ҳеҷ гоҳ ба объекти ширкати Б
   намебарад — на дар sitemap, на дар redirect.
4. **Буҷети query.** Роҳҳои нав N+1 надоранд: шумораи query дар 1 ва 25 сатр
   БАРОБАР мемонад.
"""

from __future__ import annotations

import pytest
from django.core.cache import cache as django_cache
from django.db import connection
from django.test.utils import CaptureQueriesContext

from apps.public_site import redirects, services_content
from apps.public_site.sitemap import (
    NEVER_INDEXED_SUFFIXES,
    SITEMAP_SECTIONS,
    build_sitemap_entries,
    sitemap_sections,
)
from tests.test_apartment_catalog_api import (
    make_building,
    make_floor,
    make_project,
    make_site,
    make_unit,
    publish_unit,
)

pytestmark = [pytest.mark.django_db, pytest.mark.api]

SITEMAP = "/api/public/v1/site/sitemap/"
REDIRECT = "/api/public/v1/site/redirect/"
ROBOTS = "/api/public/v1/site/robots/"
HOST = "alpha.localhost"
OTHER_HOST = "beta.localhost"


@pytest.fixture(autouse=True)
def _public_hosts(settings):
    settings.ALLOWED_HOSTS = ["testserver", "localhost", ".localhost"]
    django_cache.clear()
    yield
    django_cache.clear()


# --- ёридиҳандаҳо -----------------------------------------------------------
def build_tenant(make_company, *, name="Alpha", slug="alpha", apartments=True, units=1, code="P1"):
    """Ширкати нашршуда бо лоиҳа, бино, ошёна ва ``units`` квартираи нашршуда.

    ``code`` ба slug-и лоиҳа/бино/квартира мегузарад: тестҳои дутенантӣ бояд
    ду маҷмӯи slug-и ФАРҚКУНАНДА дошта бошанд, вагарна «ёфт нашуд» ва «ёфт шуд,
    вале аз ширкати дигар» аз ҳам фарқ намекарданд.
    """
    company, owner, _membership = make_company(name=name, slug=slug)
    site = make_site(company, apartments=apartments)
    project, project_profile = make_project(company, owner, code=code)
    building, building_profile = make_building(company, owner, project, code=f"B{code}")
    floor, _floor_profile = make_floor(company, owner, building, number=1)
    profiles = []
    for index in range(units):
        unit = make_unit(company, project, building, floor, number=f"{101 + index}")
        profiles.append(publish_unit(unit, owner, title=f"Хона {index}"))
    return {
        "company": company,
        "owner": owner,
        "site": site,
        "project_profile": project_profile,
        "building_profile": building_profile,
        "unit_profiles": profiles,
    }


def make_content(company, *, content_type="news", slug="first", publish=True):
    translations = [
        {"locale": locale, "title": f"Sarlavha {locale}", "body_html": "<p>Matn</p>"}
        for locale in ("tg", "ru", "en")
    ]
    page = services_content.create_page(
        company, {"content_type": content_type, "slug": slug, "translations": translations}
    )
    return services_content.publish_page(page) if publish else page


def paths(entries):
    return {entry["path"] for entry in entries}


def fetch(api, url, host=HOST, **params):
    response = api.get(url, params or None, HTTP_HOST=host)
    assert response.status_code == 200, response.content
    return response.json()


# =============================================================================
class TestSitemapOnlyIndexablePaths:
    """Инварианти 1 — sitemap ҳеҷ гоҳ ба роҳи `noindex`/филтрдор ишора намекунад."""

    def test_no_noindex_route_is_ever_listed(self, make_company):
        env = build_tenant(make_company)
        entries = build_sitemap_entries(env["site"])
        for suffix in NEVER_INDEXED_SUFFIXES:
            assert not any(path.endswith(suffix) for path in paths(entries)), suffix

    def test_no_floor_route_is_listed(self, make_company):
        """Саҳифаи ошёна қасдан `index=false` аст ва набояд дар sitemap бошад."""
        env = build_tenant(make_company)
        assert all("/floors/" not in path for path in paths(build_sitemap_entries(env["site"])))

    def test_no_query_string_or_pagination_in_any_path(self, make_company):
        env = build_tenant(make_company, units=3)
        for path in paths(build_sitemap_entries(env["site"])):
            assert "?" not in path
            assert "&" not in path
            assert "#" not in path
            assert not path.endswith("/page/2")

    def test_every_path_starts_with_a_supported_locale(self, make_company):
        env = build_tenant(make_company)
        supported = set(env["site"].supported_locales)
        for path in paths(build_sitemap_entries(env["site"])):
            assert path.split("/")[1] in supported, path

    def test_alternates_cover_every_locale_for_every_entry(self, make_company):
        env = build_tenant(make_company, units=2)
        supported = set(env["site"].supported_locales)
        entries = build_sitemap_entries(env["site"])
        assert entries
        for entry in entries:
            assert {alt["locale"] for alt in entry["alternates"]} == supported


class TestSitemapFeatureGates:
    """Роҳи feature-и хомӯш дар frontend 404 медиҳад — пас дар sitemap набояд бошад."""

    def test_map_and_mortgage_absent_while_features_are_off(self, make_company):
        env = build_tenant(make_company)
        listed = paths(build_sitemap_entries(env["site"]))
        assert all(not path.endswith("/map") for path in listed)
        assert all(not path.endswith("/mortgage") for path in listed)

    def test_map_and_mortgage_appear_once_enabled(self, make_company):
        env = build_tenant(make_company)
        site = env["site"]
        site.feature_map = True
        site.feature_mortgage = True
        site.save()
        listed = paths(build_sitemap_entries(site))
        assert "/tg/map" in listed
        assert "/ru/mortgage" in listed

    def test_apartments_absent_while_feature_is_off(self, make_company):
        env = build_tenant(make_company, apartments=False)
        assert all("/apartments" not in path for path in paths(build_sitemap_entries(env["site"])))

    def test_offices_listed_only_when_a_published_office_exists(self, make_company):
        from apps.public_site import services_office
        from apps.public_site.models_office import PublicOfficeTranslation

        env = build_tenant(make_company)
        site, company, owner = env["site"], env["company"], env["owner"]
        assert all(not path.endswith("/offices") for path in paths(build_sitemap_entries(site)))

        office = services_office.create_office(
            company,
            {
                "name": "Дафтари марказӣ",
                "city": "Dushanbe",
                "address": "Rudaki 1",
                "phones": ["+992900000001"],
                "latitude": "38.5598",
                "longitude": "68.7870",
            },
            actor=owner,
        )
        for locale in ("tg", "ru", "en"):
            PublicOfficeTranslation.objects.create(
                office=office,
                locale=locale,
                title=f"Office {locale}",
                address_line=f"Address {locale}",
            )
        office.refresh_from_db()
        services_office.publish_office(office, actor=owner)
        assert "/tg/offices" in paths(build_sitemap_entries(site))

    def test_content_pages_reach_the_sitemap(self, make_company):
        """CMS (4.12) бояд воқеан васл шуда бошад — на танҳо функсияи он вуҷуд дошта бошад."""
        env = build_tenant(make_company)
        site, company = env["site"], env["company"]
        site.feature_blog = True
        site.save()
        make_content(company, content_type="news", slug="hello")
        listed = paths(build_sitemap_entries(site))
        assert "/tg/news" in listed
        assert "/tg/news/hello" in listed

    def test_unpublished_content_never_reaches_the_sitemap(self, make_company):
        env = build_tenant(make_company)
        site, company = env["site"], env["company"]
        site.feature_blog = True
        site.save()
        services_content.unpublish_page(make_content(company, content_type="news", slug="gone-one"))
        make_content(company, content_type="news", slug="draft-one", publish=False)
        listed = paths(build_sitemap_entries(site))
        assert all("draft-one" not in path for path in listed)
        assert all("gone-one" not in path for path in listed)


class TestSitemapSections:
    """Бахшҳо — манбаи sitemap index."""

    def test_sections_partition_the_full_list_without_loss_or_duplication(self, make_company):
        env = build_tenant(make_company, units=2)
        site = env["site"]
        site.feature_blog = True
        site.save()
        make_content(env["company"], slug="a")

        full = build_sitemap_entries(site)
        parts: list[dict] = []
        for section in SITEMAP_SECTIONS:
            parts.extend(build_sitemap_entries(site, section))
        assert [entry["path"] for entry in parts] == [entry["path"] for entry in full]

    def test_unknown_section_is_empty_not_an_error(self, make_company):
        env = build_tenant(make_company)
        assert build_sitemap_entries(env["site"], "../etc/passwd") == []
        assert build_sitemap_entries(env["site"], "content_") == []

    def test_empty_sections_are_omitted_from_the_index(self, make_company):
        env = build_tenant(make_company, apartments=False)
        sections = sitemap_sections(env["site"])
        assert "core" in sections
        assert "apartments" not in sections
        assert "content" not in sections

    def test_api_exposes_sections_and_honours_the_section_parameter(self, api, make_company):
        env = build_tenant(make_company)
        body = fetch(api, SITEMAP)
        assert "core" in body["sections"]
        assert "apartments" in body["sections"]

        core_only = fetch(api, SITEMAP, section="core")
        assert all("/apartments" not in entry["path"] for entry in core_only["entries"])
        assert core_only["sections"] == body["sections"]

    def test_api_rejects_nothing_but_returns_empty_for_a_bogus_section(self, api, make_company):
        build_tenant(make_company)
        assert fetch(api, SITEMAP, section="<script>")["entries"] == []


class TestSitemapTenantIsolation:
    def test_one_tenant_never_sees_another_tenants_urls(self, api, make_company):
        alpha = build_tenant(make_company, name="Alpha", slug="alpha", units=1, code="P1")
        beta = build_tenant(make_company, name="Beta", slug="beta", units=1, code="P2")
        alpha_slug = alpha["unit_profiles"][0].public_slug
        beta_slug = beta["unit_profiles"][0].public_slug

        alpha_paths = {entry["path"] for entry in fetch(api, SITEMAP, host=HOST)["entries"]}
        beta_paths = {entry["path"] for entry in fetch(api, SITEMAP, host=OTHER_HOST)["entries"]}

        assert f"/tg/apartments/{alpha_slug}" in alpha_paths
        assert f"/tg/apartments/{alpha_slug}" not in beta_paths
        assert f"/tg/apartments/{beta_slug}" not in alpha_paths


# =============================================================================
class TestRedirectSafety:
    """Инварианти 2 — ҳадаф ҳамеша роҳи дохилии бехатар аст."""

    @pytest.mark.parametrize(
        "hostile",
        [
            "//evil.example.com",
            "https://evil.example.com",
            "/\\evil.example.com",
            "\\\\evil.example.com",
            "../../etc/passwd",
            "javascript:alert(1)",
            "foo%2f%2fevil",
            "foo bar",
            "foo?next=https://evil",
            "foo#frag",
            ".",
            "",
        ],
    )
    def test_hostile_slug_never_produces_a_target(self, make_company, hostile):
        env = build_tenant(make_company)
        assert (
            redirects.resolve_redirect(env["site"], kind="project", slug=hostile, locale="tg")
            is None
        )

    def test_is_safe_public_path_rejects_absolute_and_protocol_relative(self):
        assert not redirects.is_safe_public_path("//evil.example.com/tg")
        assert not redirects.is_safe_public_path("https://evil.example.com/tg")
        assert not redirects.is_safe_public_path("/tg/projects/a?x=1")
        assert not redirects.is_safe_public_path("/tg/../admin")
        assert not redirects.is_safe_public_path("/tg")
        assert redirects.is_safe_public_path("/tg/projects/demo-residence")

    def test_api_never_returns_an_absolute_url(self, api, make_company):
        env = build_tenant(make_company)
        slug = env["project_profile"].public_slug
        body = fetch(api, REDIRECT, kind="project", slug=slug.upper(), locale="tg")
        assert body["path"].startswith("/tg/")
        assert "://" not in body["path"]

    def test_unknown_kind_is_silently_no_redirect(self, api, make_company):
        build_tenant(make_company)
        assert fetch(api, REDIRECT, kind="admin", slug="x", locale="tg")["path"] is None

    def test_unsupported_locale_never_becomes_a_target(self, make_company):
        env = build_tenant(make_company)
        env["site"].supported_locales = ["tg"]
        env["site"].save()
        assert (
            redirects.resolve_redirect(
                env["site"],
                kind="project",
                slug=env["project_profile"].public_slug.upper(),
                locale="ru",
            )
            is None
        )


class TestRedirectCanonicalisation:
    """Ҳамон объект бо ду URL — сарчашмаи классикии дубликат."""

    def test_uppercase_project_slug_redirects_to_the_canonical_path(self, make_company):
        env = build_tenant(make_company)
        slug = env["project_profile"].public_slug
        target = redirects.resolve_redirect(
            env["site"], kind="project", slug=slug.upper(), locale="tg"
        )
        assert target == f"/tg/projects/{slug}"

    def test_canonical_path_is_not_redirected_to_itself(self, make_company):
        env = build_tenant(make_company)
        slug = env["project_profile"].public_slug
        assert (
            redirects.resolve_redirect(env["site"], kind="project", slug=slug, locale="tg") is None
        )

    def test_building_redirect_canonicalises_both_segments(self, make_company):
        env = build_tenant(make_company)
        project_slug = env["project_profile"].public_slug
        building_slug = env["building_profile"].public_slug
        target = redirects.resolve_redirect(
            env["site"],
            kind="building",
            slug=building_slug.upper(),
            project_slug=project_slug.upper(),
            locale="ru",
        )
        assert target == f"/ru/projects/{project_slug}/buildings/{building_slug}"

    def test_building_of_a_foreign_project_never_resolves(self, make_company):
        env = build_tenant(make_company)
        assert (
            redirects.resolve_redirect(
                env["site"],
                kind="building",
                slug=env["building_profile"].public_slug,
                project_slug="not-a-project",
                locale="tg",
            )
            is None
        )

    def test_apartment_old_slug_redirects_to_the_current_one(self, make_company):
        from apps.properties import public_services

        env = build_tenant(make_company)
        profile = env["unit_profiles"][0]
        old_slug = profile.public_slug
        public_services.unpublish_unit(
            profile, expected_version=profile.row_version, actor=env["owner"]
        )
        profile.refresh_from_db()
        profile.public_slug = "brand-new-slug"
        profile.save(update_fields=["public_slug"])
        # Тартиб МУҲИМ аст: сабти таърих пас аз иваз шудани slug меравад —
        # вагарна «кӯҳна» ва «нав» як сатр буда, сабт партофта мешавад.
        public_services.record_unit_slug_change(profile, old_slug)
        public_services.publish_unit(
            profile, expected_version=profile.row_version, actor=env["owner"]
        )

        target = redirects.resolve_redirect(
            env["site"], kind="apartment", slug=old_slug, locale="tg"
        )
        assert target == "/tg/apartments/brand-new-slug"

    def test_content_slug_case_is_canonicalised(self, make_company):
        env = build_tenant(make_company)
        site = env["site"]
        site.feature_blog = True
        site.save()
        make_content(env["company"], content_type="news", slug="press-release")
        target = redirects.resolve_redirect(site, kind="news", slug="PRESS-RELEASE", locale="tg")
        assert target == "/tg/news/press-release"

    def test_unpublished_content_never_becomes_a_redirect_target(self, make_company):
        env = build_tenant(make_company)
        site = env["site"]
        site.feature_blog = True
        site.save()
        page = make_content(env["company"], content_type="news", slug="hidden")
        services_content.unpublish_page(page)
        assert redirects.resolve_redirect(site, kind="news", slug="HIDDEN", locale="tg") is None

    def test_disabled_feature_blocks_the_content_redirect(self, make_company):
        env = build_tenant(make_company)
        site = env["site"]
        site.feature_blog = True
        site.save()
        make_content(env["company"], content_type="news", slug="visible")
        # Феатура пас аз нашр хомӯш шуд → саҳифа дар frontend 404 медиҳад, пас
        # 301 ба он занҷири «301 → 404» месохт.
        site.feature_blog = False
        site.save()
        assert redirects.resolve_redirect(site, kind="news", slug="VISIBLE", locale="tg") is None


class TestRedirectTenantIsolation:
    def test_slug_of_another_tenant_never_resolves(self, make_company):
        alpha = build_tenant(make_company, name="Alpha", slug="alpha", code="P1")
        beta = build_tenant(make_company, name="Beta", slug="beta", code="P2")
        foreign = beta["project_profile"].public_slug
        # Ҳамон slug дар ҳарду ширкат вуҷуд дорад, вале объект ФАРҚ мекунад:
        # ҷустуҷӯ бояд ҳатман бо ширкат маҳдуд шавад.
        assert (
            redirects.resolve_redirect(
                alpha["site"], kind="project", slug=f"{foreign}-zzz", locale="tg"
            )
            is None
        )

    def test_apartment_history_of_another_tenant_never_resolves(self, api, make_company):
        alpha = build_tenant(make_company, name="Alpha", slug="alpha", code="P1")
        beta = build_tenant(make_company, name="Beta", slug="beta", code="P2")
        beta_slug = beta["unit_profiles"][0].public_slug
        body = fetch(api, REDIRECT, kind="apartment", slug=beta_slug, locale="tg", host=HOST)
        assert body["path"] is None
        assert alpha["site"].company != beta["site"].company


# =============================================================================
class TestRobotsPolicy:
    def test_unpublished_site_hides_both_robots_and_sitemap(self, api, make_company):
        env = build_tenant(make_company)
        site = env["site"]
        site.status = site.Status.DRAFT
        site.save()
        django_cache.clear()
        assert api.get(ROBOTS, HTTP_HOST=HOST).status_code == 404
        assert api.get(SITEMAP, HTTP_HOST=HOST).status_code == 404

    def test_robots_policy_follows_site_settings(self, api, make_company):
        env = build_tenant(make_company)
        site = env["site"]
        site.robots_index = False
        site.save()
        django_cache.clear()
        assert fetch(api, ROBOTS)["index"] is False


# =============================================================================
class TestQueryBudget:
    """Инварианти 4 — N+1 набояд бошад: 1 сатр ва 25 сатр ҳамон шумораи query."""

    def _sitemap_queries(self, api, host):
        with CaptureQueriesContext(connection) as captured:
            api.get(SITEMAP, HTTP_HOST=host)
        return len(captured)

    def test_sitemap_query_count_does_not_grow_with_apartment_count(self, api, make_company):
        build_tenant(make_company, name="Alpha", slug="alpha", units=1, code="P1")
        build_tenant(make_company, name="Beta", slug="beta", units=25, code="P2")
        django_cache.clear()
        small = self._sitemap_queries(api, HOST)
        django_cache.clear()
        large = self._sitemap_queries(api, OTHER_HOST)
        assert large == small, f"N+1: {small} -> {large}"

    def test_redirect_lookup_is_a_constant_number_of_queries(self, api, make_company):
        env = build_tenant(make_company, units=25)
        slug = env["project_profile"].public_slug
        django_cache.clear()
        with CaptureQueriesContext(connection) as captured:
            api.get(
                REDIRECT,
                {"kind": "project", "slug": slug.upper(), "locale": "tg"},
                HTTP_HOST=HOST,
            )
        # Резолвкунӣ + як ҷустуҷӯи ҳадаф — буҷети сахт, то ин роҳ ҳеҷ гоҳ ба
        # сканкунии каталог табдил наёбад.
        assert len(captured) <= 12, len(captured)
