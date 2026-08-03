"""Phase 4.12 — сарҳади ОММАВИИ мазмун: шакл, allowlist, preview, SEO.

Қоидаи марказии ин файл: маҷмӯи калидҳои ҷавоби оммавӣ БАРОБАР санҷида
мешавад (``==``, на ``issubset``). Ҳар майдони нави модел, ки тасодуфан ба
сарҳад мебарояд, фавран сурх мешавад.
"""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.core.cache import cache as django_cache
from django.utils import timezone

from apps.public_site import services, services_content
from apps.public_site.serializers_content import PUBLIC_CARD_KEYS, PUBLIC_DETAIL_KEYS

pytestmark = [
    pytest.mark.django_db,
    pytest.mark.api,
    pytest.mark.urls("tests.urls_public_content"),
]

NEWS = "/api/public/v1/content/news/"
BLOG = "/api/public/v1/content/blog/"
FAQ = "/api/public/v1/content/faq/"
PROMOTIONS = "/api/public/v1/content/promotion/"
BANNERS = "/api/public/v1/content/banners/"
HOST = "content-co.localhost"


@pytest.fixture(autouse=True)
def _cache_and_hosts(settings):
    django_cache.clear()
    settings.ALLOWED_HOSTS = ["testserver", "localhost", ".localhost", "content-co.localhost"]
    settings.PUBLIC_BASE_DOMAINS = ["localhost"]
    yield
    django_cache.clear()


@pytest.fixture
def tenant(make_company, auth_client):
    company, owner, _membership = make_company(name="Content Co", slug="content-co")
    site = services.ensure_site_settings(company)
    site.subdomain = "content-co"
    site.path_slug = "content-co"
    site.status = site.Status.PUBLISHED
    site.feature_blog = True
    site.feature_promotions = True
    site.save()
    return company, site, owner, auth_client(owner, company)


def make_file(company, owner, *, name="banner.png", private=False):
    """Файли ОММАВИИ тайёр — ҳамон шакли фикстураҳои Phase 4.5."""
    from apps.files.models import FileObject

    return FileObject.objects.create(
        company=company,
        uploaded_by=owner,
        category="public-content",
        original_filename=name,
        object_key=f"companies/{company.pk}/public-content/{name}",
        bucket="test",
        content_type="image/png",
        size=128,
        status=FileObject.Status.READY,
        is_private=private,
    )


def make_page(company, *, content_type="news", slug="a", publish=True, **fields):
    translations = fields.pop(
        "translations",
        [
            {
                "locale": locale,
                "title": f"Sarlavha {locale} {slug}",
                "body_html": "<p>Matn <strong>asosi</strong></p>",
            }
            for locale in ("tg", "ru", "en")
        ],
    )
    page = services_content.create_page(
        company,
        {"content_type": content_type, "slug": slug, "translations": translations, **fields},
    )
    if publish:
        page = services_content.publish_page(page)
    return page


# =============================================================================
class TestListBoundary:
    def test_published_item_is_visible_with_the_exact_card_key_set(self, api, tenant):
        company, _site, _owner, _client = tenant
        make_page(company)
        response = api.get(NEWS, HTTP_HOST=HOST)
        assert response.status_code == 200, response.content
        body = response.json()
        assert set(body) == {
            "content_type",
            "locale",
            "count",
            "page",
            "page_size",
            "total_pages",
            "results",
            "categories",
        }
        assert body["count"] == 1
        assert set(body["results"][0]) == set(PUBLIC_CARD_KEYS)

    def test_draft_and_unpublished_items_never_appear(self, api, tenant):
        company, _site, _owner, _client = tenant
        make_page(company, slug="draft-one", publish=False)
        published = make_page(company, slug="live-one")
        services_content.unpublish_page(make_page(company, slug="gone-one"))
        results = api.get(NEWS, HTTP_HOST=HOST).json()["results"]
        assert [row["slug"] for row in results] == [published.slug]

    def test_no_internal_identifier_leaks(self, api, tenant):
        company, _site, _owner, _client = tenant
        page = make_page(company)
        raw = api.get(NEWS, HTTP_HOST=HOST).content.decode()
        assert str(page.pk) not in raw
        assert str(company.id) not in raw
        assert str(page.site_id) not in raw
        assert str(page.public_id) in raw

    def test_text_comes_from_the_snapshot_not_from_the_live_row(self, api, tenant):
        """Матни таҳриршуда то publish-и НАВ ба омма намебарояд."""
        company, _site, _owner, _client = tenant
        page = make_page(company)
        services_content.update_page(
            page,
            {"translations": [{"locale": "tg", "title": "SIRRI-NANASHRSHUDA"}]},
        )
        raw = api.get(NEWS, HTTP_HOST=HOST).content.decode()
        assert "SIRRI-NANASHRSHUDA" not in raw

    def test_feature_flag_gates_the_section(self, api, tenant):
        company, site, _owner, _client = tenant
        make_page(company)
        site.feature_blog = False
        site.save()
        assert api.get(NEWS, HTTP_HOST=HOST).status_code == 404

    def test_faq_needs_no_feature_flag(self, api, tenant):
        company, site, _owner, _client = tenant
        site.feature_blog = False
        site.feature_promotions = False
        site.save()
        make_page(company, content_type="faq", slug="chi-tavr")
        assert api.get(FAQ, HTTP_HOST=HOST).status_code == 200

    def test_unpublished_site_is_a_404(self, api, tenant):
        company, site, _owner, _client = tenant
        make_page(company)
        site.status = site.Status.DRAFT
        site.save()
        assert api.get(NEWS, HTTP_HOST=HOST).status_code == 404

    @pytest.mark.parametrize("sort", list(services_content.SORT_CHOICES))
    def test_every_allowed_sort_works(self, api, tenant, sort):
        company, _site, _owner, _client = tenant
        make_page(company, slug="a")
        make_page(company, slug="b")
        assert api.get(f"{NEWS}?sort={sort}", HTTP_HOST=HOST).status_code == 200

    def test_unknown_sort_is_a_loud_error(self, api, tenant):
        company, _site, _owner, _client = tenant
        make_page(company)
        response = api.get(f"{NEWS}?sort=secret", HTTP_HOST=HOST)
        assert response.status_code == 400
        assert response.json()["error"]["details"][0]["code"] == "CONTENT_SORT_INVALID"

    def test_unknown_page_size_is_a_loud_error(self, api, tenant):
        company, _site, _owner, _client = tenant
        make_page(company)
        assert api.get(f"{NEWS}?page_size=13", HTTP_HOST=HOST).status_code == 400

    def test_non_numeric_page_is_a_loud_error(self, api, tenant):
        company, _site, _owner, _client = tenant
        make_page(company)
        assert api.get(f"{NEWS}?page=abc", HTTP_HOST=HOST).status_code == 400

    def test_page_out_of_range_is_404_not_an_empty_list(self, api, tenant):
        """Рӯйхати холӣ crawler-ро водор мекард ҳазорон саҳифаи нестро индекс кунад."""
        company, _site, _owner, _client = tenant
        make_page(company)
        response = api.get(f"{NEWS}?page=9", HTTP_HOST=HOST)
        assert response.status_code == 404
        assert response.json()["error"]["details"]["reason"] == "CONTENT_PAGE_OUT_OF_RANGE"

    def test_pagination_is_stable_between_pages(self, api, tenant):
        company, _site, _owner, _client = tenant
        for index in range(15):
            make_page(company, slug=f"n{index:02d}")
        first = api.get(f"{NEWS}?page=1&page_size=12", HTTP_HOST=HOST).json()
        second = api.get(f"{NEWS}?page=2&page_size=12", HTTP_HOST=HOST).json()
        assert first["total_pages"] == 2
        slugs = [row["slug"] for row in first["results"] + second["results"]]
        assert len(slugs) == len(set(slugs)) == 15

    def test_category_filter_and_option_list(self, api, tenant):
        company, _site, _owner, _client = tenant
        category = services_content.create_category(
            company, {"content_type": "news", "slug": "shahr", "name_tg": "Шаҳр"}
        )
        make_page(company, slug="with-cat", category=str(category.pk))
        make_page(company, slug="no-cat")
        body = api.get(NEWS, HTTP_HOST=HOST).json()
        assert [item["slug"] for item in body["categories"]] == ["shahr"]
        filtered = api.get(f"{NEWS}?category=shahr", HTTP_HOST=HOST).json()
        assert [row["slug"] for row in filtered["results"]] == ["with-cat"]

    def test_empty_category_is_not_offered_as_a_filter(self, api, tenant):
        company, _site, _owner, _client = tenant
        services_content.create_category(
            company, {"content_type": "news", "slug": "holi", "name_tg": "Холӣ"}
        )
        make_page(company, slug="no-cat")
        assert api.get(NEWS, HTTP_HOST=HOST).json()["categories"] == []

    def test_locale_selects_the_snapshot_text(self, api, tenant):
        company, _site, _owner, _client = tenant
        make_page(company, slug="a")
        tg = api.get(f"{NEWS}?locale=tg", HTTP_HOST=HOST).json()["results"][0]["title"]
        ru = api.get(f"{NEWS}?locale=ru", HTTP_HOST=HOST).json()["results"][0]["title"]
        assert tg != ru
        assert tg.endswith("tg a") and ru.endswith("ru a")

    def test_unsupported_locale_is_rejected(self, api, tenant):
        company, _site, _owner, _client = tenant
        make_page(company)
        assert api.get(f"{NEWS}?locale=fr", HTTP_HOST=HOST).status_code == 400


# =============================================================================
class TestDetailBoundary:
    def test_detail_has_the_exact_key_set_and_sanitised_body(self, api, tenant):
        company, _site, _owner, _client = tenant
        make_page(company, slug="salom")
        response = api.get(f"{NEWS}salom/", HTTP_HOST=HOST)
        assert response.status_code == 200, response.content
        body = response.json()
        assert set(body) == set(PUBLIC_DETAIL_KEYS)
        assert "<strong>" in body["body_html"]
        assert "script" not in body["body_html"].lower()

    def test_seo_block_falls_back_to_title_and_summary(self, api, tenant):
        company, _site, _owner, _client = tenant
        make_page(company, slug="salom")
        seo = api.get(f"{NEWS}salom/", HTTP_HOST=HOST).json()["seo"]
        assert seo["title"]
        assert seo["description"]

    def test_missing_and_unpublished_are_the_same_404(self, api, tenant):
        company, _site, _owner, _client = tenant
        make_page(company, slug="draft-one", publish=False)
        missing = api.get(f"{NEWS}nest/", HTTP_HOST=HOST)
        draft = api.get(f"{NEWS}draft-one/", HTTP_HOST=HOST)
        assert missing.status_code == draft.status_code == 404
        assert missing.json()["error"]["code"] == draft.json()["error"]["code"]

    def test_detail_path_matches_the_frontend_route(self, api, tenant):
        company, _site, _owner, _client = tenant
        make_page(company, content_type="blog", slug="maqola")
        card = api.get(f"{BLOG}?locale=tg", HTTP_HOST=HOST).json()["results"][0]
        assert card["detail_path"] == "/tg/blog/maqola"

    def test_faq_card_has_no_detail_path(self, api, tenant):
        company, _site, _owner, _client = tenant
        make_page(company, content_type="faq", slug="chi-tavr")
        card = api.get(FAQ, HTTP_HOST=HOST).json()["results"][0]
        assert card["detail_path"] is None

    def test_static_page_detail_path_is_a_root_segment(self, api, tenant):
        company, _site, _owner, _client = tenant
        make_page(company, content_type="page", slug="privacy")
        make_page(company, content_type="page", slug="terms")
        rows = api.get("/api/public/v1/content/page/?locale=tg", HTTP_HOST=HOST).json()["results"]
        card = next(row for row in rows if row["slug"] == "terms")
        assert card["detail_path"] == "/tg/terms"


# =============================================================================
class TestPromotionsAndBanners:
    def test_expired_promotion_is_hidden(self, api, tenant):
        company, _site, _owner, _client = tenant
        now = timezone.now()
        make_page(
            company,
            content_type="promotion",
            slug="guzashta",
            promo_starts_at=now - timedelta(days=10),
            promo_ends_at=now - timedelta(days=1),
        )
        make_page(company, content_type="promotion", slug="faol")
        results = api.get(PROMOTIONS, HTTP_HOST=HOST).json()["results"]
        assert [row["slug"] for row in results] == ["faol"]

    def test_future_promotion_is_hidden_until_it_starts(self, api, tenant):
        company, _site, _owner, _client = tenant
        make_page(
            company,
            content_type="promotion",
            slug="oyanda",
            promo_starts_at=timezone.now() + timedelta(days=3),
        )
        assert api.get(PROMOTIONS, HTTP_HOST=HOST).json()["count"] == 0

    def test_promotion_card_exposes_only_the_promo_block(self, api, tenant):
        company, _site, _owner, _client = tenant
        make_page(company, content_type="promotion", slug="faol", promo_badge="-20%")
        card = api.get(PROMOTIONS, HTTP_HOST=HOST).json()["results"][0]
        assert card["promo"]["badge"] == "-20%"
        assert card["banner"] is None

    def test_banner_endpoint_filters_by_placement(self, api, tenant):
        company, _site, owner, _client = tenant
        image = make_file(company, owner)
        make_page(
            company,
            content_type="banner",
            slug="top",
            banner_placement="home_top",
            cover_image=str(image.pk),
        )
        make_page(
            company,
            content_type="banner",
            slug="side",
            banner_placement="sidebar",
            cover_image=str(image.pk),
        )
        results = api.get(f"{BANNERS}?placement=home_top", HTTP_HOST=HOST).json()["results"]
        assert [row["slug"] for row in results] == ["top"]

    def test_unknown_placement_is_rejected(self, api, tenant):
        assert api.get(f"{BANNERS}?placement=evil", HTTP_HOST=HOST).status_code == 400

    def test_banner_route_is_not_swallowed_by_the_content_type_route(self, api, tenant):
        """``content/banners/`` набояд ҳамчун ``content_type=banners`` гирифта шавад."""
        response = api.get(BANNERS, HTTP_HOST=HOST)
        assert response.status_code == 200
        assert set(response.json()) == {"results"}


# =============================================================================
class TestPreview:
    def test_signed_preview_shows_live_draft_and_is_never_cached(self, api, tenant):
        company, _site, owner, _client = tenant
        page = make_page(company, slug="salom", publish=False)
        token, _ttl = services_content.issue_preview_token(page, actor=owner)
        response = api.get(f"{NEWS}salom/?preview_token={token}&locale=tg", HTTP_HOST=HOST)
        assert response.status_code == 200, response.content
        assert response["Cache-Control"] == "private, no-store, max-age=0"
        assert response["X-Robots-Tag"] == "noindex, nofollow"
        assert response.json()["title"].startswith("Sarlavha tg")

    def test_preview_token_of_another_tenant_is_rejected(self, api, tenant, make_company):
        company, _site, owner, _client = tenant
        page = make_page(company, slug="salom", publish=False)
        token, _ttl = services_content.issue_preview_token(page, actor=owner)
        other, other_owner, _m = make_company(name="Other", slug="other-co")
        other_site = services.ensure_site_settings(other)
        other_site.subdomain = "other-co"
        other_site.status = other_site.Status.PUBLISHED
        other_site.feature_blog = True
        other_site.save()
        response = api.get(
            f"/api/public/v1/content/news/salom/?preview_token={token}",
            HTTP_HOST="other-co.localhost",
        )
        assert response.status_code == 401

    def test_tampered_token_is_rejected(self, api, tenant):
        response = api.get(f"{NEWS}salom/?preview_token=not-a-token", HTTP_HOST=HOST)
        assert response.status_code == 401

    def test_revoking_the_permission_kills_the_token(self, api, tenant):
        from apps.memberships.models import Membership

        company, _site, owner, _client = tenant
        page = make_page(company, slug="salom", publish=False)
        token, _ttl = services_content.issue_preview_token(page, actor=owner)
        Membership.objects.filter(company=company, user=owner).update(
            status=Membership.Status.SUSPENDED
        )
        assert api.get(f"{NEWS}salom/?preview_token={token}", HTTP_HOST=HOST).status_code == 401

    def test_preview_never_writes_to_the_public_cache(self, api, tenant):
        company, _site, owner, _client = tenant
        page = make_page(company, slug="salom", publish=False)
        token, _ttl = services_content.issue_preview_token(page, actor=owner)
        api.get(f"{NEWS}salom/?preview_token={token}", HTTP_HOST=HOST)
        # Пас аз preview дархости оммавӣ ҳанӯз 404 мемонад — cache «олуда» нашуд.
        assert api.get(f"{NEWS}salom/", HTTP_HOST=HOST).status_code == 404


# =============================================================================
class TestCacheAndSitemap:
    def test_publishing_invalidates_the_cached_list(self, api, tenant):
        company, _site, _owner, _client = tenant
        make_page(company, slug="a")
        assert api.get(NEWS, HTTP_HOST=HOST).json()["count"] == 1
        make_page(company, slug="b")
        assert api.get(NEWS, HTTP_HOST=HOST).json()["count"] == 2

    def test_unpublishing_invalidates_the_cached_list(self, api, tenant):
        company, _site, _owner, _client = tenant
        page = make_page(company, slug="a")
        assert api.get(NEWS, HTTP_HOST=HOST).json()["count"] == 1
        services_content.unpublish_page(page)
        assert api.get(NEWS, HTTP_HOST=HOST).json()["count"] == 0

    def test_generation_is_bumped_on_every_write(self, tenant):
        company, _site, _owner, _client = tenant
        before = services_content.get_generation(str(company.id))
        make_page(company, slug="a")
        assert services_content.get_generation(str(company.id)) > before

    def test_sitemap_lists_only_routes_that_exist(self, tenant):
        company, site, _owner, _client = tenant
        make_page(company, content_type="news", slug="khabar")
        make_page(company, content_type="faq", slug="savol")
        make_page(
            company,
            content_type="banner",
            slug="ban",
            banner_placement="home_top",
            cover_image=str(make_file(company, _owner).pk),
        )
        entries = services_content.sitemap_entries(site)
        routes = {entry["route"] for entry in entries}
        assert "content_news_list" in routes
        assert "content_news_detail" in routes
        assert "content_faq_list" in routes
        # FAQ ва banner саҳифаи тафсилот НАДОРАНД.
        assert "content_faq_detail" not in routes
        assert not any(route.startswith("content_banner") for route in routes)
        assert all(entry["path"].startswith(f"/{entry['locale']}/") for entry in entries)

    def test_sitemap_skips_a_section_without_published_rows(self, tenant):
        _company, site, _owner, _client = tenant
        assert services_content.sitemap_entries(site) == []

    def test_sitemap_respects_the_feature_flag(self, tenant):
        company, site, _owner, _client = tenant
        make_page(company, content_type="news", slug="khabar")
        site.feature_blog = False
        site.save()
        assert services_content.sitemap_entries(site) == []
