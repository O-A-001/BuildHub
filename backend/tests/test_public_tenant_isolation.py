"""Тестҳои изолятсияи tenant дар сарҳади оммавӣ (Phase 4.1, §32-и супориш).

Рӯйхати ҳатмӣ: A маълумоти B-ро намебинад; custom domain танҳо ба company-и
дуруст; unknown host → tenant_not_found; unpublished/disabled/suspended → бе
маълумот; cache байни tenant-ҳо ва locale-ҳо ҷудо; host spoofing кор
намекунад; N+1 нест (баробарии шумораи query бо 1 ва 5 tenant).
"""

from __future__ import annotations

import pytest
from django.core.cache import cache as django_cache
from django.db import connection
from django.test import override_settings
from django.test.utils import CaptureQueriesContext

from apps.public_site import cache as site_cache
from tests.test_public_site_api import make_nav
from tests.test_public_site_resolution import make_domain, make_published_site

pytestmark = [pytest.mark.django_db, pytest.mark.isolation]

BOOTSTRAP = "/api/public/v1/site/bootstrap/"


@pytest.fixture(autouse=True)
def _clean_cache():
    django_cache.clear()
    yield
    django_cache.clear()


@pytest.fixture(autouse=True)
def _allow_public_hosts(settings):
    """Ниг. эзоҳ дар test_public_site_api.py — Django ALLOWED_HOSTS."""
    settings.ALLOWED_HOSTS = ["testserver", "localhost", ".localhost", ".tj"]


def _tenant(make_company, name, slug, **site_overrides):
    company, _owner, _m = make_company(name=name, slug=slug)
    site_overrides.setdefault("subdomain", slug)
    site_overrides.setdefault("path_slug", slug)
    site = make_published_site(company, **site_overrides)
    return company, site


# --- A маълумоти B-ро намебинад ------------------------------------------------
class TestCrossTenantData:
    def test_a_never_sees_b_data(self, api, make_company):
        company_a, site_a = _tenant(
            make_company, "Alpha Build", "alpha", contact_phone="+992111111111"
        )
        company_b, site_b = _tenant(
            make_company, "Beta Invest", "beta", contact_phone="+992999999999"
        )
        resp = api.get(BOOTSTRAP, HTTP_HOST="alpha.localhost")
        assert resp.status_code == 200
        raw = resp.content.decode()
        body = resp.json()
        assert body["tenant"]["slug"] == "alpha"
        assert body["tenant"]["public_id"] == str(company_a.id)
        assert body["company"]["name"] == "Alpha Build"
        # Ҳеҷ нишонае аз B: ном, slug, ID, телефон.
        assert "Beta Invest" not in raw
        assert "beta" not in raw
        assert str(company_b.id) not in raw
        assert "+992999999999" not in raw

    def test_stats_are_tenant_scoped(self, api, make_company):
        from apps.projects.models import Project

        company_a, _site_a = _tenant(make_company, "Alpha Build", "alpha")
        company_b, _site_b = _tenant(make_company, "Beta Invest", "beta")
        Project.objects.create(
            company=company_b, name="B1", code="B1", status=Project.Status.COMPLETED
        )
        stats = api.get(BOOTSTRAP, HTTP_HOST="alpha.localhost").json()["company"]["stats"]
        assert stats == {"completed_projects": 0, "active_projects": 0, "delivered_units": 0}

    def test_navigation_is_tenant_scoped(self, api, make_company):
        company_a, site_a = _tenant(make_company, "Alpha Build", "alpha")
        company_b, site_b = _tenant(make_company, "Beta Invest", "beta")
        make_nav(site_a, company_a, label="Менюи Alpha", route="home")
        make_nav(site_b, company_b, label="Менюи Beta", route="home")
        nav = api.get(BOOTSTRAP, HTTP_HOST="alpha.localhost").json()["navigation"]
        labels = {item["labels"]["tg"] for item in nav}
        assert labels == {"Менюи Alpha"}


# --- Custom domain -------------------------------------------------------------
class TestCustomDomainIsolation:
    def test_custom_domain_maps_only_to_its_company(self, api, make_company):
        company_a, _sa = _tenant(make_company, "Alpha Build", "alpha")
        company_b, _sb = _tenant(make_company, "Beta Invest", "beta")
        make_domain(company_a, "alpha-homes.tj")
        make_domain(company_b, "beta-invest.tj")
        body_a = api.get(BOOTSTRAP, HTTP_HOST="alpha-homes.tj").json()
        body_b = api.get(BOOTSTRAP, HTTP_HOST="beta-invest.tj").json()
        assert body_a["tenant"]["public_id"] == str(company_a.id)
        assert body_b["tenant"]["public_id"] == str(company_b.id)

    def test_foreign_domain_does_not_leak(self, api, make_company):
        """Домени A ҳеҷ гоҳ маълумоти B-ро намедиҳад — ҳатто пас аз cache."""
        company_a, _sa = _tenant(make_company, "Alpha Build", "alpha")
        _tenant(make_company, "Beta Invest", "beta")
        make_domain(company_a, "alpha-homes.tj")
        api.get(BOOTSTRAP, HTTP_HOST="alpha-homes.tj")  # cache гарм шуд
        body = api.get(BOOTSTRAP, HTTP_HOST="alpha-homes.tj").json()
        assert body["company"]["name"] == "Alpha Build"


# --- Ҳолатҳои пӯшида ------------------------------------------------------------
class TestClosedStates:
    def test_unknown_host(self, api, db):
        resp = api.get(BOOTSTRAP, HTTP_HOST="ghost.tj")
        assert resp.status_code == 404
        assert resp.json()["error"]["code"] == "tenant_not_found"

    @pytest.mark.parametrize(
        ("site_overrides", "company_status", "expected_code"),
        [
            ({"status": "draft"}, "active", "site_not_published"),
            ({"status": "unpublished"}, "active", "site_not_published"),
            ({"is_enabled": False}, "active", "site_not_published"),
            ({}, "suspended", "company_suspended"),
            ({}, "archived", "company_suspended"),
        ],
    )
    def test_closed_states_return_no_data(
        self, api, make_company, site_overrides, company_status, expected_code
    ):
        company, _site = _tenant(make_company, "Alpha Build", "alpha", **site_overrides)
        if company_status != "active":
            company.status = company_status
            company.save(update_fields=["status", "updated_at"])
        resp = api.get(BOOTSTRAP, HTTP_HOST="alpha.localhost")
        assert resp.status_code == 404
        assert resp.json()["error"]["code"] == expected_code
        # Ҳеҷ маълумоти сайт/ширкат дар ҷавоби пӯшида нест.
        raw = resp.content.decode()
        assert "Alpha Build" not in raw
        assert str(company.id) not in raw

    def test_suspension_takes_effect_despite_warm_cache(self, api, make_company):
        """Cache танҳо resolve/payload-ро нигоҳ медорад — ҳолати ширкат ҳар
        дархост аз база санҷида мешавад, бинобар ин suspend фавран мебандад."""
        company, _site = _tenant(make_company, "Alpha Build", "alpha")
        assert api.get(BOOTSTRAP, HTTP_HOST="alpha.localhost").status_code == 200
        company.status = "suspended"
        company.save(update_fields=["status", "updated_at"])
        resp = api.get(BOOTSTRAP, HTTP_HOST="alpha.localhost")
        assert resp.status_code == 404
        assert resp.json()["error"]["code"] == "company_suspended"


# --- Ҷудоии cache ----------------------------------------------------------------
class TestCacheIsolation:
    def test_bootstrap_cache_keys_are_tenant_scoped(self, api, make_company):
        company_a, _sa = _tenant(make_company, "Alpha Build", "alpha")
        company_b, _sb = _tenant(make_company, "Beta Invest", "beta")
        api.get(BOOTSTRAP, HTTP_HOST="alpha.localhost")
        api.get(BOOTSTRAP, HTTP_HOST="beta.localhost")
        cached_a = site_cache.get_cached_bootstrap(str(company_a.id), "tg")
        cached_b = site_cache.get_cached_bootstrap(str(company_b.id), "tg")
        assert cached_a is not None and cached_b is not None
        assert cached_a["tenant"]["public_id"] == str(company_a.id)
        assert cached_b["tenant"]["public_id"] == str(company_b.id)

    def test_invalidation_of_a_does_not_touch_b(self, api, make_company):
        company_a, site_a = _tenant(make_company, "Alpha Build", "alpha")
        company_b, _sb = _tenant(make_company, "Beta Invest", "beta")
        api.get(BOOTSTRAP, HTTP_HOST="alpha.localhost")
        api.get(BOOTSTRAP, HTTP_HOST="beta.localhost")
        site_a.tagline = "Нав"
        site_a.save()
        assert site_cache.get_cached_bootstrap(str(company_a.id), "tg") is None
        assert site_cache.get_cached_bootstrap(str(company_b.id), "tg") is not None

    def test_locale_variants_are_separate_keys(self, api, make_company):
        company, _site = _tenant(make_company, "Alpha Build", "alpha")
        api.get(f"{BOOTSTRAP}?locale=tg", HTTP_HOST="alpha.localhost")
        api.get(f"{BOOTSTRAP}?locale=ru", HTTP_HOST="alpha.localhost")
        assert site_cache.get_cached_bootstrap(str(company.id), "tg") is not None
        assert site_cache.get_cached_bootstrap(str(company.id), "ru") is not None
        assert site_cache.get_cached_bootstrap(str(company.id), "en") is None

    def test_same_subdomain_label_on_two_bases_cannot_mix(self, api, make_company):
        """Калиди resolve host-и ПУРРА аст — «alpha.a-base» ва «alpha.b-base»
        ҳеҷ гоҳ як калид намешаванд."""
        with override_settings(PUBLIC_BASE_DOMAINS=["localhost", "buildhub.tj"]):
            company, _site = _tenant(make_company, "Alpha Build", "alpha")
            assert api.get(BOOTSTRAP, HTTP_HOST="alpha.localhost").status_code == 200
            cached = site_cache.get_cached_resolution("alpha.localhost")
            assert cached is not None
            assert site_cache.get_cached_resolution("alpha.buildhub.tj") is None


# --- Host spoofing ---------------------------------------------------------------
class TestHostSpoofing:
    def test_forwarded_host_spoof_rejected_without_trusted_proxy(self, api, make_company):
        _tenant(make_company, "Alpha Build", "alpha")
        with override_settings(TRUSTED_PROXY=False):
            resp = api.get(
                BOOTSTRAP,
                HTTP_HOST="testserver",
                HTTP_X_FORWARDED_HOST="alpha.localhost",
            )
        assert resp.status_code == 404
        assert resp.json()["error"]["code"] == "tenant_not_found"

    def test_query_parameter_spoof_rejected(self, api, make_company):
        _tenant(make_company, "Alpha Build", "alpha")
        for param in ("site", "slug", "tenant", "subdomain"):
            resp = api.get(f"{BOOTSTRAP}?{param}=alpha", HTTP_HOST="testserver")
            assert resp.status_code == 404, param

    def test_malformed_host_injection_rejected(self, api, make_company):
        """Ду қабати ҳимоя: Django худи host-и носолимро 400 мекунад
        (DisallowedHost), боқимондаро regex-и resolution 404. Ҳеҷ кадом
        ҳеҷ гоҳ tenant намедиҳад."""
        _tenant(make_company, "Alpha Build", "alpha")
        for host in (
            "alpha.localhost%00.evil.tj",
            "alpha.localhost .evil.tj",
            "alpha_.localhost",
        ):
            resp = api.get(BOOTSTRAP, HTTP_HOST=host)
            assert resp.status_code in (400, 404), host
            assert "Alpha Build" not in resp.content.decode(errors="ignore"), host

    def test_unregistered_custom_domain_with_valid_shape(self, api, make_company):
        """Host-и дуруст, вале сабтнашуда — tenant намедиҳад (ҳеҷ fallback)."""
        _tenant(make_company, "Alpha Build", "alpha")
        resp = api.get(BOOTSTRAP, HTTP_HOST="alpha-fake.tj")
        assert resp.status_code == 404


# --- N+1 --------------------------------------------------------------------------
class TestQueryBudget:
    def _cold_query_count(self, api, host):
        django_cache.clear()
        with CaptureQueriesContext(connection) as ctx:
            resp = api.get(BOOTSTRAP, HTTP_HOST=host)
        assert resp.status_code == 200
        return len(ctx.captured_queries)

    def test_query_count_flat_across_tenants_and_nav_size(self, api, make_company):
        """Буҷети query: 1 tenant/1 банди меню == 5 tenant/менюи калон.

        Маҳз МУҚОИСА N+1-ро мегирад: агар касе ҳалқаи query ба ҳар банди меню
        ё ҳар лоиҳа илова кунад, ин тест меафтад — новобаста аз ҳадди мутлақ.
        """
        from apps.projects.models import Project

        company_1, site_1 = _tenant(make_company, "Solo Build", "solo")
        make_nav(site_1, company_1, label="Асосӣ", route="home")
        baseline = self._cold_query_count(api, "solo.localhost")

        target_company, target_site = None, None
        for n in range(5):
            company_n, site_n = _tenant(make_company, f"Firm {n}", f"firm-{n}")
            root = make_nav(site_n, company_n, label="Асосӣ", route="home", order=0)
            make_nav(site_n, company_n, label="Лоиҳаҳо", route="projects", order=1)
            make_nav(site_n, company_n, label="Тамос", route="contact", order=2)
            make_nav(site_n, company_n, label="Дар бораи мо", route="about", order=0, parent=root)
            for p in range(3):
                Project.objects.create(
                    company=company_n,
                    name=f"P{p}",
                    code=f"P{p}",
                    status=Project.Status.ACTIVE,
                )
            target_company, target_site = company_n, site_n

        loaded = self._cold_query_count(api, "firm-4.localhost")
        assert (
            loaded == baseline
        ), f"буҷети query шикаст: {baseline} (хурд) != {loaded} (калон) — N+1?"

    def test_repeat_request_uses_cache_fewer_queries(self, api, make_company):
        """Дархости гарм аз хунук КАМТАР query мегирад — cache воқеан кор мекунад."""
        company, site = _tenant(make_company, "Solo Build", "solo")
        make_nav(site, company, label="Асосӣ", route="home")
        cold = self._cold_query_count(api, "solo.localhost")
        with CaptureQueriesContext(connection) as ctx:
            resp = api.get(BOOTSTRAP, HTTP_HOST="solo.localhost")
        assert resp.status_code == 200
        warm = len(ctx.captured_queries)
        assert warm < cold
