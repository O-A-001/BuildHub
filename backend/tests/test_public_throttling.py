"""Ҳадди суръати сарҳади ОММАВӢ: танзимоти scope + изолятсияи сатилҳо.

Ду камбудии тасдиқшуда, ки ин файл онҳоро мебандад:

1. **Scope-и ``public_inquiry`` дар танзимот НАБУД.** ``views_inquiry.py`` онро
   эълон мекард, вале дар ``DEFAULT_THROTTLE_RATES`` чунин калид набуд —
   ``get_rate()`` ``None`` медод ва ``allow_request`` ҲАМЕША ``True``. Яъне
   қабати дуюми ҳимоя, ки docstring-и модул ваъда медиҳад, комилан хомӯш буд.
   ``TestScopeConfiguration`` мавҷудияти калидро талаб мекунад ва
   ``TestUnconfiguredScopeFailsClosed`` месанҷад, ки ҳатто бе калид endpoint
   бемаҳдудият НАМЕМОНАД. ``TestThrottleScopeSystemCheck`` ҳамон санҷишро ба
   ҲАМАИ view-ҳои дар URLconf сабтшуда паҳн мекунад — ва маҳз он ду ҳолати
   боқимондаро ёфт (``crm_contact_write``, ``crm_contact_merge``), ки то
   тағйири ``config/settings/base.py`` аз ҷониби оркестратор СУРХ мемонанд
   (ниг. ``needs_from_orchestrator``).

2. **Калиди сатил танҳо аз IP сохта мешуд.** Дар SSR ҳамаи fetch-ҳои Next.js
   аз ЯК IP-и контейнери frontend меоянд, бинобар ин ҳамаи tenant-ҳо як
   сатилро тақсим мекарданд ва сайти ширкати A метавонист ҷустуҷӯи ҳамаи
   ширкатҳои дигарро 429 кунад. ``TestTenantBucketIsolation`` инро мебандад ва
   ҳамзамон месанҷад, ки калид аз tenant-и ТАСДИҚШУДА меояд, на аз сарлавҳаи
   хоми ``X-Public-Site-Slug``.
"""

from __future__ import annotations

from typing import Any, cast

import pytest
from django.conf import settings as dj_settings
from django.core.cache import cache as django_cache
from django.test import override_settings
from django.urls import URLPattern

from apps.common.throttling import (
    PUBLIC_SCOPES,
    UNCONFIGURED_FALLBACK_RATE,
    BaseScopedRateThrottle,
    PublicScopedRateThrottle,
    ThrottleScope,
    check_throttle_scopes,
    missing_throttle_scopes,
    routed_throttle_scopes,
    unconfigured_fallback_rate,
)
from apps.public_site.views_public import PublicSiteBaseView
from tests.test_public_site_resolution import make_published_site

pytestmark = [pytest.mark.django_db, pytest.mark.api, pytest.mark.security]

BOOTSTRAP = "/api/public/v1/site/bootstrap/"
SEARCH = "/api/public/v1/search/"
INQUIRIES = "/api/public/v1/inquiries/"

#: IP-и ЯГОНАИ контейнери SSR — маҳз ҳамин ҳолати воқеӣ санҷида мешавад.
SSR_IP = "10.42.0.7"


@pytest.fixture(autouse=True)
def _public_env(settings):
    """Доменҳои тестӣ кушода + cache-и муштараки locmem байни тестҳо тоза.

    Cache тоза кардан ҲАТМИСТ: ҳисобкунакҳои throttle ва ҳалли tenant дар
    ҳамон backend нигоҳ дошта мешаванд ва аз тест ба тест мегузаранд.
    """
    settings.ALLOWED_HOSTS = ["testserver", "localhost", ".localhost"]
    django_cache.clear()
    yield
    django_cache.clear()


# --- ёварҳо -------------------------------------------------------------------
def rates(**overrides: str) -> dict[str, Any]:
    """``REST_FRAMEWORK``-и воқеӣ бо rate-ҳои болонавис (``None`` = нест кун)."""
    conf = dict(dj_settings.REST_FRAMEWORK)
    current = dict(cast("dict[str, str]", conf.get("DEFAULT_THROTTLE_RATES", {})))
    for scope, rate in overrides.items():
        if rate:
            current[scope] = rate
        else:
            current.pop(scope, None)
    conf["DEFAULT_THROTTLE_RATES"] = current
    return conf


def published(make_company, name: str = "Alpha", slug: str = "alpha", **site_overrides):
    company, _owner, _m = make_company(name=name, slug=slug)
    site = make_published_site(company, **site_overrides)
    return company, site


def enable_contact_form(site):
    site.feature_contact_form = True
    site.save(update_fields=["feature_contact_form", "updated_at"])
    return site


def inquiry_payload(**overrides: Any) -> dict[str, Any]:
    data: dict[str, Any] = {
        "full_name": "Аҳмад Раҳимов",
        "phone": "+992 44 600 61 61",
        "email": "ahmad@example.com",
        "message": "Салом, нархро фиристед.",
        "consent": True,
    }
    data.update(overrides)
    return data


def public_view_scopes() -> set[str]:
    """Ҳамаи scope-ҳои view-ҳои сарҳади оммавӣ — аз URLconf-и ВОҚЕӢ.

    Рӯйхати дастӣ қасдан нест: ҳар endpoint-и нави оммавӣ худ ба худ ба ин
    маҷмӯъ меафтад ва тести танзимот онро мебинад.
    """
    from apps.public_site.urls_public import urlpatterns

    scopes: set[str] = set()
    for pattern in urlpatterns:
        if not isinstance(pattern, URLPattern):
            continue
        view_cls = getattr(pattern.callback, "cls", None)
        if view_cls is None or not issubclass(view_cls, PublicSiteBaseView):
            continue
        scope = getattr(view_cls, "throttle_scope", None)
        if scope:
            scopes.add(str(scope))
        scope_map = getattr(view_cls, "throttle_scope_map", None)
        if isinstance(scope_map, dict):
            scopes.update(str(value) for value in scope_map.values() if value)
    return scopes


# --- 1. Танзимоти scope --------------------------------------------------------
class TestScopeConfiguration:
    def test_public_urlconf_declares_only_registered_scopes(self):
        """Реестр ва URLconf набояд аз ҳам дур шаванд."""
        assert public_view_scopes() == set(PUBLIC_SCOPES)

    def test_search_view_uses_the_registered_scope_name(self):
        from apps.public_site import search

        assert search.THROTTLE_SCOPE == ThrottleScope.PUBLIC_SEARCH

    def test_every_public_scope_has_a_configured_rate(self):
        """СУРХ то он даме, ки ``public_inquiry`` дар танзимот пайдо шавад.

        Маҳз ҳамин камбудӣ буд: view scope-ро эълон мекард, вале settings
        rate надошт — ва throttle хомӯшона ҳама чизро иҷозат медод.
        """
        missing = missing_throttle_scopes(PUBLIC_SCOPES)
        assert missing == (), (
            "Ин scope-ҳо дар DEFAULT_THROTTLE_RATES нестанд ва endpoint-и "
            f"оммавӣ бе ҳадди худ мемонад: {missing}"
        )


class TestThrottleScopeSystemCheck:
    """``check_throttle_scopes`` — ҳамон хато, вале дар вақти deploy/CI."""

    def test_check_flags_a_scope_that_lost_its_rate(self):
        with override_settings(REST_FRAMEWORK=rates(public_inquiry="")):
            errors = check_throttle_scopes(None)
        assert [error.id for error in errors] == ["buildhub.E001"]
        assert "public_inquiry" in errors[0].msg

    def test_check_is_silent_when_every_declared_scope_has_a_rate(self):
        declared = routed_throttle_scopes() | set(PUBLIC_SCOPES)
        with override_settings(REST_FRAMEWORK=rates(**dict.fromkeys(declared, "10/min"))):
            assert check_throttle_scopes(None) == []

    def test_no_routed_view_declares_a_scope_without_a_rate(self):
        """СУРХ то илова шудани rate-ҳои гумшуда ба ``base.py``.

        Ҳамин санҷиш ду ҳолати ИЛОВАГИИ ҳамон камбудиро ошкор кард:
        ``ContactViewSet`` (``apps/crm/views_contacts.py``) scope-ҳои
        ``crm_contact_write`` ва ``crm_contact_merge``-ро эълон мекунад, вале
        ҳеҷ кадоми онҳо дар ``DEFAULT_THROTTLE_RATES`` нестанд — яъне
        сохтан/навсозӣ/якҷоякунии контакт то ҳол бо rate-и эҳтиётӣ кор
        мекунад, на бо ҳадди пешбинишуда. ``base.py`` файли оркестратор аст —
        ниг. ``needs_from_orchestrator``.
        """
        declared = sorted(routed_throttle_scopes())
        missing = missing_throttle_scopes(tuple(declared))
        assert missing == (), f"View-ҳо ин scope-ҳоро эълон мекунанд, вале rate надоранд: {missing}"


# --- 2. Fail-closed ҳангоми нарасидани танзимот --------------------------------
class TestUnconfiguredScopeFailsClosed:
    def test_get_rate_returns_the_fallback_for_an_unknown_scope(self):
        throttle = BaseScopedRateThrottle()
        throttle.scope = "scope_that_nobody_configured"
        with override_settings(REST_FRAMEWORK=rates()):
            assert throttle.get_rate() == UNCONFIGURED_FALLBACK_RATE

    def test_fallback_rate_is_overridable_by_settings(self):
        with override_settings(THROTTLE_UNCONFIGURED_FALLBACK="7/min"):
            assert unconfigured_fallback_rate() == "7/min"

    def test_inquiry_endpoint_is_limited_even_without_a_configured_scope(self, api, make_company):
        """Бе ислоҳ: ҳар ду дархост мегузарад (сатили бемаҳдудият)."""
        _company, site = published(make_company)
        enable_contact_form(site)

        conf = rates(public_inquiry="")  # калидро қасдан нест мекунем
        with override_settings(REST_FRAMEWORK=conf, THROTTLE_UNCONFIGURED_FALLBACK="1/min"):
            first = api.post(
                INQUIRIES,
                inquiry_payload(),
                format="json",
                HTTP_HOST="alpha.localhost",
                REMOTE_ADDR=SSR_IP,
            )
            assert first.status_code == 201, first.json()

            second = api.post(
                INQUIRIES,
                inquiry_payload(phone="+992 44 600 61 62"),
                format="json",
                HTTP_HOST="alpha.localhost",
                REMOTE_ADDR=SSR_IP,
            )
            assert second.status_code == 429, second.json()
            assert second.json()["error"]["code"] == "rate_limited"

    def test_configured_rate_wins_over_the_fallback(self, api, make_company):
        """Rate-и эҳтиётӣ набояд танзимоти воқеиро иваз кунад."""
        _company, site = published(make_company)
        enable_contact_form(site)

        conf = rates(public_inquiry="5/min")
        with override_settings(REST_FRAMEWORK=conf, THROTTLE_UNCONFIGURED_FALLBACK="1/min"):
            for index in range(3):
                resp = api.post(
                    INQUIRIES,
                    inquiry_payload(phone=f"+992 44 600 61 {60 + index}"),
                    format="json",
                    HTTP_HOST="alpha.localhost",
                    REMOTE_ADDR=SSR_IP,
                )
                assert resp.status_code == 201, resp.json()


# --- 3. Изолятсияи сатил байни tenant-ҳо ---------------------------------------
class TestTenantBucketIsolation:
    def test_one_tenant_cannot_exhaust_another_tenants_bootstrap_bucket(self, api, make_company):
        """Ҳарду сайт аз ЯК IP-и SSR хонда мешаванд — сатилҳо бояд ҷудо бошанд."""
        published(make_company, name="Alpha", slug="alpha")
        published(make_company, name="Beta", slug="beta")

        with override_settings(REST_FRAMEWORK=rates(public_bootstrap="1/min")):
            assert (
                api.get(BOOTSTRAP, HTTP_HOST="alpha.localhost", REMOTE_ADDR=SSR_IP).status_code
                == 200
            )
            assert (
                api.get(BOOTSTRAP, HTTP_HOST="alpha.localhost", REMOTE_ADDR=SSR_IP).status_code
                == 429
            )
            # Бе ислоҳ ин ҷо 429 мешуд — сайти Beta қурбони трафики Alpha.
            assert (
                api.get(BOOTSTRAP, HTTP_HOST="beta.localhost", REMOTE_ADDR=SSR_IP).status_code
                == 200
            )

    def test_one_tenant_cannot_exhaust_another_tenants_search_bucket(self, api, make_company):
        published(make_company, name="Alpha", slug="alpha")
        published(make_company, name="Beta", slug="beta")
        query = f"{SEARCH}?q=tower"

        with override_settings(REST_FRAMEWORK=rates(public_search="1/min")):
            assert (
                api.get(query, HTTP_HOST="alpha.localhost", REMOTE_ADDR=SSR_IP).status_code == 200
            )
            assert (
                api.get(query, HTTP_HOST="alpha.localhost", REMOTE_ADDR=SSR_IP).status_code == 429
            )
            assert api.get(query, HTTP_HOST="beta.localhost", REMOTE_ADDR=SSR_IP).status_code == 200

    def test_same_tenant_from_another_ip_keeps_its_own_bucket(self, api, make_company):
        """Калид ҷуфт аст: як меҳмони бадният набояд тамоми сайтро бандад."""
        published(make_company, name="Alpha", slug="alpha")

        with override_settings(REST_FRAMEWORK=rates(public_bootstrap="1/min")):
            assert (
                api.get(BOOTSTRAP, HTTP_HOST="alpha.localhost", REMOTE_ADDR="10.1.1.1").status_code
                == 200
            )
            assert (
                api.get(BOOTSTRAP, HTTP_HOST="alpha.localhost", REMOTE_ADDR="10.1.1.1").status_code
                == 429
            )
            assert (
                api.get(BOOTSTRAP, HTTP_HOST="alpha.localhost", REMOTE_ADDR="10.2.2.2").status_code
                == 200
            )

    def test_spoofed_slug_header_does_not_mint_a_new_bucket(self, api, make_company):
        """Slug-и ҷаълӣ ҳал НАМЕШАВАД → дархост дар сатили умумии IP мемонад."""
        published(make_company, name="Alpha", slug="alpha")

        with override_settings(REST_FRAMEWORK=rates(public_bootstrap="1/min")):
            first = api.get(
                BOOTSTRAP,
                HTTP_HOST="unknown.localhost",
                HTTP_X_PUBLIC_SITE_SLUG="ghost-one",
                REMOTE_ADDR="10.3.3.3",
            )
            assert first.status_code == 404
            assert first.json()["error"]["code"] == "tenant_not_found"

            # Сарлавҳаи дигар — вале ҳамон сатил, зеро ҳеҷ tenant тасдиқ нашуд.
            second = api.get(
                BOOTSTRAP,
                HTTP_HOST="unknown.localhost",
                HTTP_X_PUBLIC_SITE_SLUG="ghost-two",
                REMOTE_ADDR="10.3.3.3",
            )
            assert second.status_code == 429

    def test_bucket_key_uses_the_verified_company_not_the_raw_header(self, rf, make_company):
        """Ҷузъи tenant-и калид маҳз ID-и ширкати аз база тасдиқшуда аст."""
        company, _site = published(make_company, name="Alpha", slug="alpha")
        view = PublicSiteBaseView()
        request = rf.get("/", HTTP_HOST="alpha.localhost")

        view.resolve_public_tenant(request)
        throttle = PublicScopedRateThrottle()
        ident = throttle.build_ident(request)

        assert ident.startswith(f"c{company.pk}:")
        assert "alpha" not in ident  # slug-и сарлавҳа ба калид ворид намешавад

    def test_ident_falls_back_to_the_client_when_no_tenant_is_resolved(self, rf):
        request = rf.get("/", HTTP_HOST="nowhere.localhost")
        throttle = PublicScopedRateThrottle()
        assert throttle.build_ident(request).startswith("ip")


@pytest.fixture
def rf():
    from django.test import RequestFactory

    return RequestFactory()
