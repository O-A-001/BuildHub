"""Phase 4.12 — изолятсияи tenant дар CMS-и мазмуни оммавӣ.

Ду ширкат бо ҲАМОН slug-ҳо сохта мешаванд. Ҳеҷ дархост набояд сатри ширкати
дигарро бинад, ва фарқи «нест» аз «аз они дигар» набояд аз ҷавоб маълум шавад.
"""

from __future__ import annotations

import pytest
from django.core.cache import cache as django_cache

from apps.public_site import services, services_content
from apps.public_site.models_content import PublicContentCategory, PublicContentPage

pytestmark = [
    pytest.mark.django_db,
    pytest.mark.isolation,
    pytest.mark.security,
    pytest.mark.urls("tests.urls_public_content"),
]

PAGES = "/api/v1/public-site/content/pages/"
CATEGORIES = "/api/v1/public-site/content/categories/"
NEWS = "/api/public/v1/content/news/"


@pytest.fixture(autouse=True)
def _cache_and_hosts(settings):
    django_cache.clear()
    settings.ALLOWED_HOSTS = ["testserver", "localhost", ".localhost"]
    settings.PUBLIC_BASE_DOMAINS = ["localhost"]
    yield
    django_cache.clear()


def _prepare(make_company, auth_client, name, slug):
    company, owner, _membership = make_company(name=name, slug=slug)
    site = services.ensure_site_settings(company)
    site.subdomain = slug
    site.path_slug = slug
    site.status = site.Status.PUBLISHED
    site.feature_blog = True
    site.feature_promotions = True
    site.save()
    return company, site, owner, auth_client(owner, company)


@pytest.fixture
def two_tenants(make_company, auth_client):
    first = _prepare(make_company, auth_client, "Alpha", "alpha-co")
    second = _prepare(make_company, auth_client, "Beta", "beta-co")
    return first, second


def make_page(company, *, slug, content_type="news", publish=True, title=None):
    page = services_content.create_page(
        company,
        {
            "content_type": content_type,
            "slug": slug,
            "translations": [
                {
                    "locale": locale,
                    "title": title or f"{company.name} {locale}",
                    "body_html": f"<p>Matni махфии {company.name}</p>",
                }
                for locale in ("tg", "ru", "en")
            ],
        },
    )
    if publish:
        page = services_content.publish_page(page)
    return page


class TestPublicBoundaryIsolation:
    def test_each_host_sees_only_its_own_rows(self, api, two_tenants):
        (alpha, _s1, _o1, _c1), (beta, _s2, _o2, _c2) = two_tenants
        make_page(alpha, slug="salom")
        make_page(beta, slug="salom")
        alpha_body = api.get(NEWS, HTTP_HOST="alpha-co.localhost").json()
        beta_body = api.get(NEWS, HTTP_HOST="beta-co.localhost").json()
        assert alpha_body["count"] == beta_body["count"] == 1
        assert "Alpha" in alpha_body["results"][0]["title"]
        assert "Beta" in beta_body["results"][0]["title"]

    def test_the_same_slug_resolves_to_the_right_tenant(self, api, two_tenants):
        (alpha, _s1, _o1, _c1), (beta, _s2, _o2, _c2) = two_tenants
        make_page(alpha, slug="salom")
        make_page(beta, slug="salom")
        alpha_detail = api.get(f"{NEWS}salom/", HTTP_HOST="alpha-co.localhost").json()
        beta_detail = api.get(f"{NEWS}salom/", HTTP_HOST="beta-co.localhost").json()
        assert alpha_detail["public_id"] != beta_detail["public_id"]
        assert "Alpha" in alpha_detail["body_html"]
        assert "Beta" not in alpha_detail["body_html"]

    def test_a_row_that_exists_only_in_the_other_tenant_is_404(self, api, two_tenants):
        (alpha, _s1, _o1, _c1), (beta, _s2, _o2, _c2) = two_tenants
        make_page(beta, slug="faqat-beta")
        response = api.get(f"{NEWS}faqat-beta/", HTTP_HOST="alpha-co.localhost")
        assert response.status_code == 404
        missing = api.get(f"{NEWS}umuman-nest/", HTTP_HOST="alpha-co.localhost")
        # «Аз они дигар» ва «умуман нест» бояд ЯК ҷавоб диҳанд.
        assert response.json()["error"]["code"] == missing.json()["error"]["code"]

    def test_cache_of_one_tenant_never_serves_the_other(self, api, two_tenants):
        (alpha, _s1, _o1, _c1), (beta, _s2, _o2, _c2) = two_tenants
        make_page(alpha, slug="salom")
        api.get(NEWS, HTTP_HOST="alpha-co.localhost")  # cache-и alpha пур мешавад
        assert api.get(NEWS, HTTP_HOST="beta-co.localhost").json()["count"] == 0
        make_page(beta, slug="digar")
        assert api.get(NEWS, HTTP_HOST="beta-co.localhost").json()["count"] == 1
        assert api.get(NEWS, HTTP_HOST="alpha-co.localhost").json()["count"] == 1

    def test_feature_flag_of_one_tenant_does_not_affect_the_other(self, api, two_tenants):
        (alpha, site_a, _o1, _c1), (beta, _s2, _o2, _c2) = two_tenants
        make_page(alpha, slug="a")
        make_page(beta, slug="b")
        site_a.feature_blog = False
        site_a.save()
        assert api.get(NEWS, HTTP_HOST="alpha-co.localhost").status_code == 404
        assert api.get(NEWS, HTTP_HOST="beta-co.localhost").status_code == 200

    def test_no_cross_tenant_string_appears_in_any_public_response(self, api, two_tenants):
        (alpha, _s1, _o1, _c1), (beta, _s2, _o2, _c2) = two_tenants
        make_page(alpha, slug="salom")
        beta_page = make_page(beta, slug="salom")
        raw = api.get(NEWS, HTTP_HOST="alpha-co.localhost").content.decode()
        assert str(beta.id) not in raw
        assert str(beta_page.public_id) not in raw
        assert "Beta" not in raw


class TestManageBoundaryIsolation:
    def test_list_shows_only_own_rows(self, two_tenants):
        (alpha, _s1, _o1, alpha_client), (beta, _s2, _o2, _c2) = two_tenants
        make_page(alpha, slug="a", publish=False)
        make_page(beta, slug="b", publish=False)
        rows = alpha_client.get(PAGES).json()["results"]
        assert [row["slug"] for row in rows] == ["a"]

    def test_retrieving_another_tenants_row_is_404_not_403(self, two_tenants):
        (_alpha, _s1, _o1, alpha_client), (beta, _s2, _o2, _c2) = two_tenants
        beta_page = make_page(beta, slug="b", publish=False)
        response = alpha_client.get(f"{PAGES}{beta_page.pk}/")
        assert response.status_code == 404

    def test_patching_another_tenants_row_is_404(self, two_tenants):
        (_alpha, _s1, _o1, alpha_client), (beta, _s2, _o2, _c2) = two_tenants
        beta_page = make_page(beta, slug="b", publish=False)
        response = alpha_client.patch(
            f"{PAGES}{beta_page.pk}/", {"is_featured": True}, format="json"
        )
        assert response.status_code == 404
        beta_page.refresh_from_db()
        assert beta_page.is_featured is False

    def test_publishing_another_tenants_row_is_404(self, two_tenants):
        (_alpha, _s1, _o1, alpha_client), (beta, _s2, _o2, _c2) = two_tenants
        beta_page = make_page(beta, slug="b", publish=False)
        response = alpha_client.post(f"{PAGES}{beta_page.pk}/publish/", {}, format="json")
        assert response.status_code == 404
        beta_page.refresh_from_db()
        assert beta_page.status == PublicContentPage.Status.DRAFT

    def test_deleting_another_tenants_row_is_404(self, two_tenants):
        (_alpha, _s1, _o1, alpha_client), (beta, _s2, _o2, _c2) = two_tenants
        beta_page = make_page(beta, slug="b", publish=False)
        assert alpha_client.delete(f"{PAGES}{beta_page.pk}/").status_code == 404
        assert PublicContentPage.objects.filter(pk=beta_page.pk).exists()

    def test_category_of_another_tenant_cannot_be_attached(self, two_tenants):
        (_alpha, _s1, _o1, alpha_client), (beta, _s2, _o2, _c2) = two_tenants
        beta_category = services_content.create_category(
            beta, {"content_type": "news", "slug": "shahr", "name_tg": "Шаҳр"}
        )
        response = alpha_client.post(
            PAGES,
            {
                "content_type": "news",
                "slug": "a",
                "category": str(beta_category.pk),
                "translations": [{"locale": "tg", "title": "A", "body_html": "<p>a</p>"}],
            },
            format="json",
        )
        assert response.status_code == 400
        assert PublicContentPage.objects.for_company(_alpha).count() == 0

    def test_reorder_cannot_reach_another_tenants_rows(self, two_tenants):
        (alpha, _s1, _o1, alpha_client), (beta, _s2, _o2, _c2) = two_tenants
        own = make_page(alpha, slug="a", publish=False)
        foreign = make_page(beta, slug="b", publish=False)
        response = alpha_client.post(
            f"{PAGES}reorder/",
            {"content_type": "news", "page_ids": [str(foreign.pk), str(own.pk)]},
            format="json",
        )
        assert response.status_code == 400

    def test_category_list_is_scoped(self, two_tenants):
        (_alpha, _s1, _o1, alpha_client), (beta, _s2, _o2, _c2) = two_tenants
        services_content.create_category(
            beta, {"content_type": "news", "slug": "shahr", "name_tg": "Шаҳр"}
        )
        assert alpha_client.get(CATEGORIES).json()["results"] == []
        assert PublicContentCategory.objects.count() == 1

    def test_a_page_always_belongs_to_its_own_site_row(self, two_tenants):
        (alpha, site_a, _o1, _c1), (_beta, _s2, _o2, _c2) = two_tenants
        page = make_page(alpha, slug="a", publish=False)
        assert page.site_id == site_a.pk
        assert page.company_id == alpha.pk
