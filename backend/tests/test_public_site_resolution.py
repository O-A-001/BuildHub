"""Тестҳои ҳалли tenant-и сайти оммавӣ (Phase 4.1, resolution.py).

Фарогирӣ: normalization-и host (lowercase/порт/punycode/regex-и қатъӣ),
тартиби детерминистии қарордод (custom domain → subdomain → path slug → dev),
X-Forwarded-Host танҳо бо TRUSTED_PROXY, query parameter ҲЕҶ ГОҲ, дарвозаи
нашр (require_published_site) ва cache-и resolve бо invalidation.

Ин файл инчунин ёварҳои муштараки сохтани сайти оммавиро дорад —
test_public_site_api.py ва test_public_tenant_isolation.py онҳоро import
мекунанд (conftest файли соҳаи agent-и дигар аст).
"""

from __future__ import annotations

import pytest
from django.core.cache import cache as django_cache
from django.test import RequestFactory, override_settings

from apps.public_site import cache as site_cache
from apps.public_site.resolution import (
    SOURCE_CUSTOM_DOMAIN,
    SOURCE_DEV,
    SOURCE_PATH_SLUG,
    SOURCE_SUBDOMAIN,
    CompanySuspended,
    LocaleNotSupported,
    SiteNotPublished,
    TenantNotFound,
    normalize_host,
    normalize_slug,
    request_host,
    require_published_site,
    resolve_tenant,
    select_locale,
)

pytestmark = [pytest.mark.django_db]


# --- Ёварҳои муштарак ---------------------------------------------------------
def make_site(company, **overrides):
    """Танзимоти сайтро тавассути роҳи расмии lazy-defaults месозад ва
    майдонҳои додашударо болонавис мекунад (интерфейси қарордод §4)."""
    from apps.public_site.services import ensure_site_settings

    site = ensure_site_settings(company)
    for field, value in overrides.items():
        setattr(site, field, value)
    if overrides:
        site.save()
    return site


def make_published_site(company, **overrides):
    """Сайти published+enabled — ҳолати «ҳама чиз кушода»-и тестҳо."""
    defaults = {
        "status": "published",
        "is_enabled": True,
        "subdomain": company.slug,
        "path_slug": company.slug,
        "supported_locales": ["tg", "ru", "en"],
        "default_locale": "tg",
    }
    defaults.update(overrides)
    return make_site(company, **defaults)


def make_domain(company, domain, *, domain_type="custom", status="active"):
    from apps.public_site.models import CompanyDomain

    return CompanyDomain.objects.create(
        company=company, domain=domain, domain_type=domain_type, status=status
    )


@pytest.fixture(autouse=True)
def _clean_cache():
    """Cache-и муштараки locmem байни тестҳо тоза мешавад (resolve/bootstrap)."""
    django_cache.clear()
    yield
    django_cache.clear()


@pytest.fixture
def rf() -> RequestFactory:
    return RequestFactory()


# --- normalize_host -----------------------------------------------------------
class TestNormalizeHost:
    def test_lowercase_and_port_stripped(self):
        assert normalize_host("Acme.LocalHost:8081") == "acme.localhost"

    def test_trailing_dot_stripped(self):
        assert normalize_host("example.com.") == "example.com"

    def test_idn_to_punycode(self):
        # IDN бояд ба punycode гузарад, на ки радд шавад.
        result = normalize_host("сайт.тч")
        assert result is not None and result.startswith("xn--")

    @pytest.mark.parametrize(
        "raw",
        [
            None,
            "",
            "   ",
            "[::1]:8000",  # IPv6-и қавсдор
            "exa mple.com",  # фосила
            "evil_.com",  # underscore
            "-acme.com",  # label бо «-» сар мешавад
            "acme-.com",  # label бо «-» тамом мешавад
            "a..b.com",  # label-и холӣ
            "host:port",  # порти ғайрирақамӣ
            ":8000",  # host-и холӣ
            "a" * 254,  # аз ҳадди RFC дарозтар
            "acme.com/path",  # роҳ дар host — injection
            "acme.com%00.evil.tj",  # байти махсус
        ],
    )
    def test_invalid_hosts_rejected(self, raw):
        assert normalize_host(raw) is None

    def test_valid_single_label(self):
        assert normalize_host("localhost") == "localhost"


class TestNormalizeSlug:
    def test_valid(self):
        assert normalize_slug("  Acme-1 ") == "acme-1"

    @pytest.mark.parametrize("raw", [None, "", "a.b", "-x", "x-", "x y", "a" * 64])
    def test_invalid(self, raw):
        assert normalize_slug(raw) is None


# --- request_host / X-Forwarded-Host -----------------------------------------
class TestRequestHost:
    def test_forwarded_host_ignored_without_trusted_proxy(self, rf):
        with override_settings(TRUSTED_PROXY=False):
            request = rf.get("/", HTTP_HOST="real.tj", HTTP_X_FORWARDED_HOST="spoof.tj")
            assert request_host(request) == "real.tj"

    def test_forwarded_host_used_with_trusted_proxy(self, rf):
        with override_settings(TRUSTED_PROXY=True):
            request = rf.get("/", HTTP_HOST="nginx-internal", HTTP_X_FORWARDED_HOST="site.tj")
            assert request_host(request) == "site.tj"

    def test_forwarded_chain_takes_first(self, rf):
        with override_settings(TRUSTED_PROXY=True):
            request = rf.get(
                "/", HTTP_HOST="nginx-internal", HTTP_X_FORWARDED_HOST="site.tj, proxy.internal"
            )
            assert normalize_host(request_host(request)) == "site.tj"


# --- Тартиби ҳалли tenant -----------------------------------------------------
class TestResolutionOrder:
    def test_subdomain_resolves(self, rf, make_company):
        company, _owner, _m = make_company(name="Acme", slug="acme")
        make_published_site(company, subdomain="acme")
        resolved = resolve_tenant(rf.get("/", HTTP_HOST="acme.localhost"))
        assert resolved is not None
        assert resolved.company.id == company.id
        assert resolved.source == SOURCE_SUBDOMAIN

    def test_custom_domain_wins_over_subdomain(self, rf, make_company):
        """Қадами 1 аз қадами 2 болотар аст — ҳатто барои ҳамон host."""
        company_a, _o, _m = make_company(name="A", slug="comp-a")
        company_b, _o2, _m2 = make_company(name="B", slug="comp-b")
        make_published_site(company_a, subdomain="shared")
        make_published_site(company_b, subdomain="comp-b")
        # B ҳамон hostро ҳамчун домени custom-и фаъол соҳиб мешавад.
        make_domain(company_b, "shared.localhost", status="active")
        resolved = resolve_tenant(rf.get("/", HTTP_HOST="shared.localhost"))
        assert resolved is not None
        assert resolved.company.id == company_b.id
        assert resolved.source == SOURCE_CUSTOM_DOMAIN

    def test_custom_domain_resolves(self, rf, make_company):
        company, _o, _m = make_company(name="Acme", slug="acme")
        make_published_site(company)
        make_domain(company, "acme-site.tj")
        resolved = resolve_tenant(rf.get("/", HTTP_HOST="acme-site.tj"))
        assert resolved is not None
        assert resolved.company.id == company.id
        assert resolved.source == SOURCE_CUSTOM_DOMAIN

    @pytest.mark.parametrize("status", ["pending", "verified", "failed", "disabled"])
    def test_non_active_custom_domain_not_used(self, rf, make_company, status):
        company, _o, _m = make_company(name="Acme", slug="acme")
        make_published_site(company, subdomain="acme")
        make_domain(company, "acme-site.tj", status=status)
        assert resolve_tenant(rf.get("/", HTTP_HOST="acme-site.tj")) is None

    def test_multi_label_subdomain_not_matched(self, rf, make_company):
        company, _o, _m = make_company(name="Acme", slug="acme")
        make_published_site(company, subdomain="acme")
        assert resolve_tenant(rf.get("/", HTTP_HOST="x.acme.localhost")) is None

    def test_base_domain_itself_not_a_tenant(self, rf, make_company):
        company, _o, _m = make_company(name="Acme", slug="acme")
        make_published_site(company, subdomain="acme")
        assert resolve_tenant(rf.get("/", HTTP_HOST="localhost")) is None

    def test_path_slug_header_resolves(self, rf, make_company):
        company, _o, _m = make_company(name="Acme", slug="acme")
        make_published_site(company, path_slug="acme")
        request = rf.get("/", HTTP_HOST="testserver", HTTP_X_PUBLIC_SITE_SLUG="acme")
        resolved = resolve_tenant(request)
        assert resolved is not None
        assert resolved.company.id == company.id
        assert resolved.source == SOURCE_PATH_SLUG

    def test_invalid_slug_header_ignored(self, rf, make_company):
        company, _o, _m = make_company(name="Acme", slug="acme")
        make_published_site(company, path_slug="acme")
        request = rf.get("/", HTTP_HOST="testserver", HTTP_X_PUBLIC_SITE_SLUG="../acme")
        assert resolve_tenant(request) is None

    def test_query_parameter_never_resolves(self, rf, make_company):
        """Қоидаи қатъӣ: tenant аз query parameter ҲЕҶ ГОҲ ҳал намешавад."""
        company, _o, _m = make_company(name="Acme", slug="acme")
        make_published_site(company, path_slug="acme")
        for param in ("site", "slug", "tenant", "company"):
            request = rf.get(f"/?{param}=acme", HTTP_HOST="testserver")
            assert resolve_tenant(request) is None, param

    def test_unknown_host_returns_none(self, rf, make_company):
        company, _o, _m = make_company(name="Acme", slug="acme")
        make_published_site(company)
        assert resolve_tenant(rf.get("/", HTTP_HOST="nobody.tj")) is None


class TestDevFallback:
    def test_dev_fallback_only_in_debug(self, rf, make_company):
        company, _o, _m = make_company(name="Acme", slug="acme")
        make_published_site(company, path_slug="acme")
        request = rf.get("/", HTTP_HOST="testserver")
        with override_settings(DEBUG=True, PUBLIC_SITE_DEV_TENANT="acme"):
            resolved = resolve_tenant(request)
            assert resolved is not None and resolved.source == SOURCE_DEV
        with override_settings(DEBUG=False, PUBLIC_SITE_DEV_TENANT="acme"):
            assert resolve_tenant(request) is None

    def test_dev_fallback_loses_to_real_resolution(self, rf, make_company):
        company_a, _o, _m = make_company(name="A", slug="comp-a")
        company_b, _o2, _m2 = make_company(name="B", slug="comp-b")
        make_published_site(company_a, subdomain="comp-a")
        make_published_site(company_b, path_slug="comp-b")
        with override_settings(DEBUG=True, PUBLIC_SITE_DEV_TENANT="comp-b"):
            resolved = resolve_tenant(rf.get("/", HTTP_HOST="comp-a.localhost"))
            assert resolved is not None
            assert resolved.company.id == company_a.id


# --- Дарвозаи нашр ва locale --------------------------------------------------
class TestGate:
    def test_none_raises_tenant_not_found(self):
        with pytest.raises(TenantNotFound):
            require_published_site(None)

    def test_suspended_company(self, rf, make_company):
        company, _o, _m = make_company(name="Acme", slug="acme")
        make_published_site(company)
        company.status = "suspended"
        company.save(update_fields=["status", "updated_at"])
        resolved = resolve_tenant(rf.get("/", HTTP_HOST="acme.localhost"))
        with pytest.raises(CompanySuspended):
            require_published_site(resolved)

    @pytest.mark.parametrize("status", ["draft", "ready", "unpublished", "disabled"])
    def test_not_published_site(self, rf, make_company, status):
        company, _o, _m = make_company(name="Acme", slug="acme")
        make_published_site(company, status=status)
        resolved = resolve_tenant(rf.get("/", HTTP_HOST="acme.localhost"))
        with pytest.raises(SiteNotPublished):
            require_published_site(resolved)

    def test_disabled_site(self, rf, make_company):
        company, _o, _m = make_company(name="Acme", slug="acme")
        make_published_site(company, is_enabled=False)
        resolved = resolve_tenant(rf.get("/", HTTP_HOST="acme.localhost"))
        with pytest.raises(SiteNotPublished):
            require_published_site(resolved)

    def test_published_passes(self, rf, make_company):
        company, _o, _m = make_company(name="Acme", slug="acme")
        make_published_site(company)
        resolved = require_published_site(resolve_tenant(rf.get("/", HTTP_HOST="acme.localhost")))
        assert resolved.company.id == company.id


class TestSelectLocale:
    def test_default_locale(self, make_company):
        company, _o, _m = make_company(name="Acme", slug="acme")
        site = make_published_site(company, default_locale="ru")
        assert select_locale(site, None) == "ru"

    def test_explicit_supported(self, make_company):
        company, _o, _m = make_company(name="Acme", slug="acme")
        site = make_published_site(company)
        assert select_locale(site, "EN") == "en"

    def test_unsupported_raises(self, make_company):
        company, _o, _m = make_company(name="Acme", slug="acme")
        site = make_published_site(company, supported_locales=["tg", "ru"])
        with pytest.raises(LocaleNotSupported):
            select_locale(site, "en")


# --- Cache-и resolve ва invalidation -----------------------------------------
class TestResolveCache:
    def test_successful_resolution_is_cached(self, rf, make_company):
        company, _o, _m = make_company(name="Acme", slug="acme")
        make_published_site(company, subdomain="acme")
        resolve_tenant(rf.get("/", HTTP_HOST="acme.localhost"))
        cached = site_cache.get_cached_resolution("acme.localhost")
        assert cached is not None
        assert cached["company_id"] == str(company.id)

    def test_subdomain_change_invalidates_old_host(self, rf, make_company):
        """pre_save қимати кӯҳнаро мегирад — host-и кӯҳна фавран мемирад."""
        company, _o, _m = make_company(name="Acme", slug="acme")
        site = make_published_site(company, subdomain="acme")
        resolve_tenant(rf.get("/", HTTP_HOST="acme.localhost"))
        site.subdomain = "renamed"
        site.save()
        assert site_cache.get_cached_resolution("acme.localhost") is None
        assert resolve_tenant(rf.get("/", HTTP_HOST="acme.localhost")) is None
        resolved = resolve_tenant(rf.get("/", HTTP_HOST="renamed.localhost"))
        assert resolved is not None and resolved.company.id == company.id

    def test_domain_delete_invalidates(self, rf, make_company):
        company, _o, _m = make_company(name="Acme", slug="acme")
        make_published_site(company)
        domain = make_domain(company, "acme-site.tj")
        assert resolve_tenant(rf.get("/", HTTP_HOST="acme-site.tj")) is not None
        domain.delete()
        assert site_cache.get_cached_resolution("acme-site.tj") is None
        assert resolve_tenant(rf.get("/", HTTP_HOST="acme-site.tj")) is None

    def test_stale_cache_entry_reverified_against_db(self, rf, make_company):
        """Ҳатто агар invalidation аз даст равад, вуруди кӯҳнаи cache бе
        тасдиқи база tenant намедиҳад (масалан subdomain дигар мувофиқ нест)."""
        company, _o, _m = make_company(name="Acme", slug="acme")
        site = make_published_site(company, subdomain="acme")
        # Вуруди cache-ро дастӣ мегузорем ва баъд subdomain-ро БЕ signal иваз
        # мекунем (update-и queryset signal намедиҳад) — ҳолати «cache кӯҳна».
        site_cache.set_cached_resolution("acme.localhost", str(company.id), "subdomain")
        type(site).objects.filter(pk=site.pk).update(subdomain="renamed")
        assert resolve_tenant(rf.get("/", HTTP_HOST="acme.localhost")) is None

    def test_cache_backend_failure_is_safe(self, rf, make_company, monkeypatch):
        """Redis-и афтода сайтро намекушад: хониш miss, навишт хомӯш."""
        company, _o, _m = make_company(name="Acme", slug="acme")
        make_published_site(company, subdomain="acme")

        def boom(*args, **kwargs):
            raise ConnectionError("cache down")

        monkeypatch.setattr(site_cache.django_cache, "get", boom)
        monkeypatch.setattr(site_cache.django_cache, "set", boom)
        resolved = resolve_tenant(rf.get("/", HTTP_HOST="acme.localhost"))
        assert resolved is not None and resolved.company.id == company.id
