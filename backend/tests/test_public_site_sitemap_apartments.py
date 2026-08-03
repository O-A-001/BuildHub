"""Sitemap ва каталоги хонаҳо (Phase 4.5 §52).

Ваъдаи санҷидашаванда: sitemap ТАНҲО route-и БАЗАВИИ каталогро медиҳад —
ҳеҷ URL-и филтрдор, ҳеҷ саҳифаи 2+, ҳеҷ роҳи тафсилот (он дар 4.6 меояд) —
ва он танҳо вақте пайдо мешавад, ки feature-и `apartments` фаъол бошад.
"""

from __future__ import annotations

import pytest
from django.core.cache import cache as django_cache

from tests.test_public_site_resolution import make_published_site

pytestmark = [pytest.mark.django_db, pytest.mark.api]

SITEMAP = "/api/public/v1/site/sitemap/"
HOST = "acme.localhost"


@pytest.fixture(autouse=True)
def _clean_cache():
    django_cache.clear()
    yield
    django_cache.clear()


@pytest.fixture(autouse=True)
def _allow_public_hosts(settings):
    settings.ALLOWED_HOSTS = ["testserver", "localhost", ".localhost"]


def _site(make_company, **overrides):
    company, owner, _m = make_company(name="Acme LLC", slug="acme")
    defaults = {"supported_locales": ["tg", "ru", "en"], "default_locale": "tg"}
    defaults.update(overrides)
    return company, owner, make_published_site(company, **defaults)


def _entries(api):
    resp = api.get(SITEMAP, HTTP_HOST=HOST)
    assert resp.status_code == 200
    return resp.json()["entries"]


class TestApartmentsSitemapEntry:
    def test_feature_disabled_has_no_apartment_route(self, api, make_company):
        _site(make_company, feature_apartments=False)
        entries = _entries(api)
        assert [e for e in entries if e["route"] == "apartments"] == []
        assert all("/apartments" not in e["path"] for e in entries)

    def test_feature_enabled_adds_base_route_per_locale(self, api, make_company):
        _site(make_company, feature_apartments=True)
        entries = [e for e in _entries(api) if e["route"] == "apartments"]
        assert {e["path"] for e in entries} == {
            "/tg/apartments",
            "/ru/apartments",
            "/en/apartments",
        }
        assert {e["locale"] for e in entries} == {"tg", "ru", "en"}

    def test_alternates_cover_every_locale(self, api, make_company):
        _site(make_company, feature_apartments=True)
        entry = next(e for e in _entries(api) if e["route"] == "apartments" and e["locale"] == "tg")
        assert {(a["locale"], a["path"]) for a in entry["alternates"]} == {
            ("tg", "/tg/apartments"),
            ("ru", "/ru/apartments"),
            ("en", "/en/apartments"),
        }
        assert entry["lastmod"]

    def test_single_locale_site(self, api, make_company):
        _site(make_company, feature_apartments=True, supported_locales=["ru"], default_locale="ru")
        entries = [e for e in _entries(api) if e["route"] == "apartments"]
        assert len(entries) == 1
        assert entries[0]["path"] == "/ru/apartments"
        assert entries[0]["alternates"] == [{"locale": "ru", "path": "/ru/apartments"}]

    def test_no_filtered_paged_or_detail_urls(self, api, make_company):
        """Ҳар варианти филтрдор `noindex` аст ва canonical-и он ба ҳамин
        роҳи базавӣ мебарад — пас sitemap набояд онҳоро пешниҳод кунад."""
        _site(make_company, feature_apartments=True)
        apartment_paths = [p for p in (e["path"] for e in _entries(api)) if "apartments" in p]
        assert len(apartment_paths) == 3
        for path in apartment_paths:
            assert "?" not in path, path
            # Маҳз `/{locale}/apartments` — ду слэш, бе сегменти тафсилот.
            assert path.count("/") == 2, path

    def test_apartments_route_independent_of_projects_feature(self, api, make_company):
        """Каталоги хонаҳо ба парчами `projects` вобаста нест — саҳифа маҳз
        `features.apartments`-ро месанҷад."""
        _site(make_company, feature_apartments=True, feature_projects=False)
        entries = _entries(api)
        assert [e for e in entries if e["route"] == "apartments"]
        assert [e for e in entries if e["route"] == "projects"] == []

    def test_unpublished_site_returns_no_sitemap(self, api, make_company):
        _site(make_company, feature_apartments=True, status="draft")
        resp = api.get(SITEMAP, HTTP_HOST=HOST)
        assert resp.status_code == 404
        assert resp.json()["error"]["code"] == "site_not_published"
