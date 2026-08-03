"""Тестҳои Public API-и сайти оммавӣ (Phase 4.1, /api/public/v1/).

Қарордоди санҷидашаванда (PHASE_4_1_DISCOVERY_TJ.md §5): шакли ДАҚИҚи
bootstrap (баробарии маҷмӯи калидҳо, на subset), кодҳои хато, locale,
robots/sitemap, ETag/Cache-Control ва throttle scope-и public_bootstrap.
"""

from __future__ import annotations

from decimal import Decimal

import pytest
from django.conf import settings as dj_settings
from django.core.cache import cache as django_cache
from django.test import override_settings

from apps.public_site import cache as site_cache
from tests.test_public_site_resolution import make_domain, make_published_site

pytestmark = [pytest.mark.django_db, pytest.mark.api]

BOOTSTRAP = "/api/public/v1/site/bootstrap/"
COMPANY = "/api/public/v1/company/"
SETTINGS = "/api/public/v1/site/settings/"
ROBOTS = "/api/public/v1/site/robots/"
SITEMAP = "/api/public/v1/site/sitemap/"

# --- Маҷмӯи калидҳои қарордод (баробарӣ, на subset!) --------------------------
TOP_KEYS = {
    "tenant",
    "site",
    "company",
    "theme",
    "locales",
    "navigation",
    "features",
    "seo",
    "analytics",
    "branding",
}
TENANT_KEYS = {"slug", "public_id"}
SITE_KEYS = {"name", "tagline", "status"}
COMPANY_KEYS = {"name", "description", "logo_url", "contacts", "address", "map", "stats"}
CONTACT_KEYS = {"phone", "email", "whatsapp", "telegram", "instagram", "facebook", "youtube"}
MAP_KEYS = {"lat", "lng"}
STATS_KEYS = {"completed_projects", "active_projects", "delivered_units"}
THEME_KEYS = {"colors", "fonts", "header_style", "footer_style"}
COLOR_KEYS = {"primary", "secondary", "accent", "background", "surface", "text"}
FONT_KEYS = {"heading", "body"}
LOCALES_KEYS = {"default", "supported"}
FEATURE_KEYS = {
    "projects",
    "apartments",
    "favorites",
    "compare",
    "reservations",
    "mortgage",
    "map",
    "blog",
    "promotions",
    "contact_form",
}
SEO_KEYS = {"title", "description", "keywords", "robots_index", "robots_follow"}
BRANDING_KEYS = {"logo", "logo_dark", "favicon", "og_image"}
NAV_ITEM_KEYS = {"key", "labels", "type", "route", "url", "new_tab", "children"}
NAV_CHILD_KEYS = NAV_ITEM_KEYS - {"children"}
NAV_LABEL_KEYS = {"tg", "ru", "en"}


@pytest.fixture(autouse=True)
def _clean_cache():
    django_cache.clear()
    yield
    django_cache.clear()


@pytest.fixture(autouse=True)
def _allow_public_hosts(settings):
    """Django худи Host-ро бо ALLOWED_HOSTS месанҷад (CommonMiddleware) —
    барои сарҳади оммавӣ доменҳои тестӣ кушода мешаванд. ДАР PRODUCTION ин
    вазифаи infra аст: ALLOWED_HOSTS бояд base-доменҳо ва доменҳои custom-ро
    фаро гирад (ниг. қарордоди §8 — агенти D)."""
    settings.ALLOWED_HOSTS = ["testserver", "localhost", ".localhost", ".tj"]


def make_nav(site, company, *, label="Асосӣ", destination_type="route", route="home", **overrides):
    """Банди меню бо интерфейси қарордод §4; майдони company танҳо агар модел
    онро дошта бошад (қарордод танҳо FK settings-ро талаб мекунад)."""
    from apps.public_site.models import PublicNavigationItem

    kwargs = dict(
        settings=site,
        label_tg=label,
        label_ru=label,
        label_en=label,
        destination_type=destination_type,
        route=route,
        **overrides,
    )
    if any(f.name == "company" for f in PublicNavigationItem._meta.fields):
        kwargs.setdefault("company", company)
    return PublicNavigationItem.objects.create(**kwargs)


def _published(make_company, **site_overrides):
    company, owner, _m = make_company(name="Acme LLC", slug="acme")
    site = make_published_site(company, **site_overrides)
    return company, site


# --- Шакли bootstrap ----------------------------------------------------------
class TestBootstrapShape:
    def test_exact_key_sets(self, api, make_company):
        company, site = _published(make_company)
        resp = api.get(BOOTSTRAP, HTTP_HOST="acme.localhost")
        assert resp.status_code == 200
        body = resp.json()
        # Баробарии маҷмӯъ — калиди зиёдатӣ ҳамон қадар хатост, ки намерасидагӣ.
        assert set(body) == TOP_KEYS
        assert set(body["tenant"]) == TENANT_KEYS
        assert set(body["site"]) == SITE_KEYS
        assert set(body["company"]) == COMPANY_KEYS
        assert set(body["company"]["contacts"]) == CONTACT_KEYS
        assert set(body["company"]["map"]) == MAP_KEYS
        assert set(body["company"]["stats"]) == STATS_KEYS
        assert set(body["theme"]) == THEME_KEYS
        assert set(body["theme"]["colors"]) == COLOR_KEYS
        assert set(body["theme"]["fonts"]) == FONT_KEYS
        assert set(body["locales"]) == LOCALES_KEYS
        assert set(body["features"]) == FEATURE_KEYS
        assert set(body["seo"]) == SEO_KEYS
        assert set(body["branding"]) == BRANDING_KEYS

    def test_tenant_identity(self, api, make_company):
        company, site = _published(make_company)
        body = api.get(BOOTSTRAP, HTTP_HOST="acme.localhost").json()
        assert body["tenant"]["slug"] == "acme"
        assert body["tenant"]["public_id"] == str(company.id)
        assert body["site"]["status"] == "published"
        assert body["company"]["name"] == company.name

    def test_no_private_fields_ever(self, api, make_company):
        """verification_token ва ҳар нишонаи махфӣ ба ҷавоб роҳ надорад."""
        company, site = _published(make_company)
        domain = make_domain(company, "acme-site.tj")
        resp = api.get(BOOTSTRAP, HTTP_HOST="acme-site.tj")
        assert resp.status_code == 200
        raw = resp.content.decode()
        assert "verification_token" not in raw
        token = getattr(domain, "verification_token", "")
        if token:
            assert token not in raw
        assert resp.json()["analytics"] is None

    def test_empty_contacts_are_null(self, api, make_company):
        company, site = _published(
            make_company, contact_phone="+992001112233", whatsapp="", telegram=""
        )
        contacts = api.get(BOOTSTRAP, HTTP_HOST="acme.localhost").json()["company"]["contacts"]
        assert contacts["phone"] == "+992001112233"
        assert contacts["whatsapp"] is None
        assert contacts["telegram"] is None

    def test_analytics_allowlist_passthrough(self, api, make_company):
        """Танҳо калидҳои allowlist-и analytics мебароянд; бегона — ҳеҷ гоҳ."""
        company, site = _published(make_company)
        # Validator танҳо дар full_clean кор мекунад — калиди бегона ҚАСДАН
        # рост ба база меравад, то allowlist-и қабати serializer санҷида шавад.
        site.analytics = {"google_analytics_id": "G-12345", "api_secret": "TOP-SECRET"}
        site.save()
        body = api.get(BOOTSTRAP, HTTP_HOST="acme.localhost").json()
        assert body["analytics"] == {"google_analytics_id": "G-12345"}
        assert "TOP-SECRET" not in str(body)

    def test_stats_from_live_inventory(self, api, make_company):
        from apps.projects.models import Project
        from apps.properties.models import Building, Unit

        company, site = _published(make_company)
        completed = Project.objects.create(
            company=company, name="P1", code="P1", status=Project.Status.COMPLETED
        )
        active = Project.objects.create(
            company=company, name="P2", code="P2", status=Project.Status.ACTIVE
        )
        hidden = Project.objects.create(
            company=company,
            name="P3",
            code="P3",
            status=Project.Status.COMPLETED,
            is_active=False,
        )
        building = Building.objects.create(company=company, project=active, name="B", code="B1")
        for i, status in enumerate(
            [Unit.Status.SOLD, Unit.Status.SOLD, Unit.Status.AVAILABLE, Unit.Status.BOOKED]
        ):
            Unit.objects.create(
                company=company,
                project=active,
                building=building,
                number=str(i + 1),
                status=status,
                current_price=Decimal("100.00"),
            )
        # Объекти фурӯхтаи лоиҳаи пинҳон ҳисоб намешавад.
        hb = Building.objects.create(company=company, project=hidden, name="HB", code="HB1")
        Unit.objects.create(
            company=company, project=hidden, building=hb, number="H1", status=Unit.Status.SOLD
        )

        stats = api.get(BOOTSTRAP, HTTP_HOST="acme.localhost").json()["company"]["stats"]
        assert stats == {"completed_projects": 1, "active_projects": 1, "delivered_units": 2}


class TestNavigation:
    def test_navigation_shape_and_filtering(self, api, make_company):
        company, site = _published(make_company, feature_projects=True)
        home = make_nav(site, company, label="Асосӣ", route="home", order=0)
        make_nav(
            site,
            company,
            label="Лоиҳаҳо",
            route="projects",
            order=1,
            required_feature="projects",
        )
        make_nav(
            site,
            company,
            label="Блог",
            route="about",
            order=2,
            required_feature="blog",  # feature хомӯш → банд намебарояд
        )
        make_nav(site, company, label="Пинҳон", route="contact", order=3, is_visible=False)
        make_nav(
            site,
            company,
            label="Telegram",
            destination_type="external",
            route="",
            external_url="https://t.me/acme",
            order=4,
            open_in_new_tab=True,
        )
        make_nav(site, company, label="Дар бораи мо", route="about", order=0, parent=home)

        nav = api.get(BOOTSTRAP, HTTP_HOST="acme.localhost").json()["navigation"]
        assert [item["key"] for item in nav] == ["home", "projects", *_external_keys(nav)]
        home_item = nav[0]
        assert set(home_item) == NAV_ITEM_KEYS
        assert set(home_item["labels"]) == NAV_LABEL_KEYS
        assert home_item["type"] == "route"
        assert home_item["route"] == "home"
        assert home_item["url"] is None
        assert home_item["new_tab"] is False
        assert len(home_item["children"]) == 1
        child = home_item["children"][0]
        assert set(child) == NAV_CHILD_KEYS
        assert child["route"] == "about"

        external = nav[-1]
        assert external["type"] == "external"
        assert external["route"] is None
        assert external["url"] == "https://t.me/acme"
        assert external["new_tab"] is True


def _external_keys(nav):
    """Калиди банди external UUID-и сатр аст — онро аз худи ҷавоб мегирем."""
    return [item["key"] for item in nav if item["type"] == "external"]


# --- Кодҳои хато ---------------------------------------------------------------
class TestErrorCodes:
    def _error_code(self, resp):
        body = resp.json()
        assert set(body) == {"error"}
        assert {"code", "message", "details", "request_id"} <= set(body["error"])
        return body["error"]["code"]

    def test_unknown_host_404_tenant_not_found(self, api, db):
        resp = api.get(BOOTSTRAP, HTTP_HOST="nobody.tj")
        assert resp.status_code == 404
        assert self._error_code(resp) == "tenant_not_found"

    @pytest.mark.parametrize("status", ["draft", "ready", "unpublished", "disabled"])
    def test_not_published_404(self, api, make_company, status):
        _published(make_company, status=status)
        resp = api.get(BOOTSTRAP, HTTP_HOST="acme.localhost")
        assert resp.status_code == 404
        assert self._error_code(resp) == "site_not_published"

    def test_disabled_site_404(self, api, make_company):
        _published(make_company, is_enabled=False)
        resp = api.get(BOOTSTRAP, HTTP_HOST="acme.localhost")
        assert resp.status_code == 404
        assert self._error_code(resp) == "site_not_published"

    def test_suspended_company_404(self, api, make_company):
        company, site = _published(make_company)
        company.status = "suspended"
        company.save(update_fields=["status", "updated_at"])
        resp = api.get(BOOTSTRAP, HTTP_HOST="acme.localhost")
        assert resp.status_code == 404
        assert self._error_code(resp) == "company_suspended"

    def test_unsupported_locale_400(self, api, make_company):
        _published(make_company, supported_locales=["tg", "ru"])
        resp = api.get(f"{BOOTSTRAP}?locale=en", HTTP_HOST="acme.localhost")
        assert resp.status_code == 400
        assert self._error_code(resp) == "locale_not_supported"

    def test_supported_locale_200(self, api, make_company):
        _published(make_company)
        resp = api.get(f"{BOOTSTRAP}?locale=ru", HTTP_HOST="acme.localhost")
        assert resp.status_code == 200


# --- Endpoint-ҳои дигар ---------------------------------------------------------
class TestCompanyAndSettingsEndpoints:
    def test_company_endpoint_shape(self, api, make_company):
        _published(make_company)
        resp = api.get(COMPANY, HTTP_HOST="acme.localhost")
        assert resp.status_code == 200
        body = resp.json()
        assert set(body) == {"tenant", "company"}
        assert set(body["tenant"]) == TENANT_KEYS
        assert set(body["company"]) == COMPANY_KEYS

    def test_settings_endpoint_shape(self, api, make_company):
        _published(make_company)
        resp = api.get(SETTINGS, HTTP_HOST="acme.localhost")
        assert resp.status_code == 200
        body = resp.json()
        assert set(body) == {"site", "theme", "locales", "seo", "branding"}
        assert set(body["theme"]["colors"]) == COLOR_KEYS

    def test_endpoints_gated_like_bootstrap(self, api, make_company):
        _published(make_company, status="draft")
        for url in (COMPANY, SETTINGS, ROBOTS, SITEMAP):
            resp = api.get(url, HTTP_HOST="acme.localhost")
            assert resp.status_code == 404, url
            assert resp.json()["error"]["code"] == "site_not_published", url


class TestRobots:
    def test_robots_policy(self, api, make_company):
        _published(make_company, robots_index=False, robots_follow=True)
        resp = api.get(ROBOTS, HTTP_HOST="acme.localhost")
        assert resp.status_code == 200
        assert resp.json() == {"index": False, "follow": True}


class TestSitemap:
    def test_entries_with_locale_alternates(self, api, make_company):
        _published(make_company, supported_locales=["tg", "ru"], default_locale="tg")
        resp = api.get(SITEMAP, HTTP_HOST="acme.localhost")
        assert resp.status_code == 200
        entries = resp.json()["entries"]
        # 3 route-и shell × 2 locale.
        assert len(entries) == 6
        paths = {entry["path"] for entry in entries}
        assert paths == {"/tg", "/ru", "/tg/about", "/ru/about", "/tg/contact", "/ru/contact"}
        home_tg = next(e for e in entries if e["route"] == "home" and e["locale"] == "tg")
        assert {(a["locale"], a["path"]) for a in home_tg["alternates"]} == {
            ("tg", "/tg"),
            ("ru", "/ru"),
        }
        assert home_tg["lastmod"]


# --- HTTP caching / throttle ----------------------------------------------------
class TestHttpCaching:
    def test_etag_and_304(self, api, make_company):
        _published(make_company)
        first = api.get(BOOTSTRAP, HTTP_HOST="acme.localhost")
        assert first.status_code == 200
        etag = first["ETag"]
        assert etag.startswith('"')
        assert first["Cache-Control"] == "public, max-age=60"
        second = api.get(BOOTSTRAP, HTTP_HOST="acme.localhost", HTTP_IF_NONE_MATCH=etag)
        assert second.status_code == 304
        assert second["ETag"] == etag

    def test_etag_changes_with_content(self, api, make_company):
        company, site = _published(make_company)
        etag1 = api.get(BOOTSTRAP, HTTP_HOST="acme.localhost")["ETag"]
        site.tagline = "Насли нави биносозӣ"
        site.save()
        etag2 = api.get(BOOTSTRAP, HTTP_HOST="acme.localhost")["ETag"]
        assert etag1 != etag2

    def test_bootstrap_served_from_cache(self, api, make_company):
        """Дархости дуюм аз cache меояд — тағйири БЕ signal то TTL намоён нест."""
        company, site = _published(make_company)
        api.get(BOOTSTRAP, HTTP_HOST="acme.localhost")
        assert site_cache.get_cached_bootstrap(str(company.id), "tg") is not None
        type(site).objects.filter(pk=site.pk).update(tagline="queryset update")
        body = api.get(BOOTSTRAP, HTTP_HOST="acme.localhost").json()
        assert body["site"]["tagline"] != "queryset update"

    def test_save_invalidates_bootstrap_cache(self, api, make_company):
        company, site = _published(make_company)
        api.get(BOOTSTRAP, HTTP_HOST="acme.localhost")
        site.tagline = "Нав"
        site.save()
        assert site_cache.get_cached_bootstrap(str(company.id), "tg") is None
        body = api.get(BOOTSTRAP, HTTP_HOST="acme.localhost").json()
        assert body["site"]["tagline"] == "Нав"

    def test_cache_backend_failure_still_serves(self, api, make_company, monkeypatch):
        """Танҳо binding-и модули public_site иваз мешавад — cache-и throttle
        (ҳамон объекти default) солим мемонад; санҷида мешавад, ки маҳз қабати
        cache-и сайти оммавӣ fallback-и бехатар дорад."""
        _published(make_company)

        class BrokenCache:
            def get(self, *args, **kwargs):
                raise ConnectionError("cache down")

            def set(self, *args, **kwargs):
                raise ConnectionError("cache down")

            def delete_many(self, *args, **kwargs):
                raise ConnectionError("cache down")

        monkeypatch.setattr(site_cache, "django_cache", BrokenCache())
        resp = api.get(BOOTSTRAP, HTTP_HOST="acme.localhost")
        assert resp.status_code == 200


def _throttle_rates() -> dict[str, str]:
    """Нусхаи rate-ҳои ҷорӣ (барои mypy шакли дақиқ дорад)."""
    from typing import cast

    return dict(cast("dict[str, str]", dj_settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]))


class TestThrottle:
    def test_scope_is_configured(self):
        rates = _throttle_rates()
        assert "public_bootstrap" in rates

    def test_rate_limit_enforced_per_ip(self, api, make_company):
        _published(make_company)
        rates = _throttle_rates()
        rates["public_bootstrap"] = "2/min"
        rf_conf = {**dj_settings.REST_FRAMEWORK, "DEFAULT_THROTTLE_RATES": rates}
        with override_settings(REST_FRAMEWORK=rf_conf):
            for _ in range(2):
                assert (
                    api.get(
                        BOOTSTRAP, HTTP_HOST="acme.localhost", REMOTE_ADDR="10.7.7.7"
                    ).status_code
                    == 200
                )
            limited = api.get(BOOTSTRAP, HTTP_HOST="acme.localhost", REMOTE_ADDR="10.7.7.7")
            assert limited.status_code == 429
            assert limited.json()["error"]["code"] == "rate_limited"
            # IP-и дигар сатили худро дорад — маҳдуд нест.
            other = api.get(BOOTSTRAP, HTTP_HOST="acme.localhost", REMOTE_ADDR="10.8.8.8")
            assert other.status_code == 200


# --- OpenAPI -------------------------------------------------------------------
class TestOpenApi:
    def test_public_endpoints_documented(self):
        """Ҳар endpoint-и оммавӣ дар схема ҳаст (0 огоҳиро тести умумии
        test_openapi_schema.py месанҷад)."""
        import contextlib
        import io

        import yaml
        from django.core.management import call_command

        stdout = io.StringIO()
        with contextlib.redirect_stderr(io.StringIO()):
            call_command("spectacular", "--validate", "--format", "openapi", stdout=stdout)
        schema = yaml.safe_load(stdout.getvalue())
        for path in (BOOTSTRAP, COMPANY, SETTINGS, ROBOTS, SITEMAP):
            assert path in schema["paths"], path
            operation = schema["paths"][path]["get"]
            assert operation["description"], path
            assert "200" in operation["responses"], path
