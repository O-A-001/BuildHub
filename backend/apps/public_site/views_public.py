"""View-ҳои Public API-и вебсайти оммавӣ (Phase 4.1).

Сарҳади БЕ auth: ҳамаи endpoint-ҳо ``AllowAny`` доранд, tenant аз host/slug
ҳал мешавад (resolution.py) ва танҳо сайти published+enabled-и ширкати фаъол
маълумот медиҳад. Мантиқи домен дар resolution/cache/serializers аст — view
танҳо оркестратсия ва HTTP-семантика (ETag, Cache-Control, кодҳои хато).

Кодҳои хатои сарҳад (envelope-и ягона, apps/common/api/errors.py):
``tenant_not_found`` (404), ``site_not_published`` (404),
``company_suspended`` (404) — ҳар се ҚАСДАН 404-и якхела, то сарҳади оммавӣ
мавҷудияти ширкати боздошташударо ошкор накунад; ``locale_not_supported``
(400) — параметри ``locale`` берун аз supported_locales.
"""

from __future__ import annotations

import hashlib
import json
from typing import Any

from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common import exceptions as err
from apps.common.throttling import (
    PUBLIC_TENANT_IDENT_ATTR,
    PublicScopedRateThrottle,
    ThrottleScope,
)
from apps.public_site import cache as site_cache
from apps.public_site import landing_services, redirects
from apps.public_site.models import LandingPage
from apps.public_site.resolution import (
    ResolvedTenant,
    require_published_site,
    resolve_tenant,
    select_locale,
)
from apps.public_site.serializers_landing import PublicLandingPageSerializer
from apps.public_site.serializers_public import (
    PublicBootstrapSerializer,
    PublicCompanyResponseSerializer,
    PublicRedirectSerializer,
    PublicRobotsSerializer,
    PublicSitemapResponseSerializer,
    PublicSiteSettingsResponseSerializer,
)
from apps.public_site.sitemap import build_sitemap_entries, sitemap_sections

#: Барои браузер/CDN: ҷавобҳои оммавӣ кӯтоҳмуддат cache мешаванд; манбаи
#: асосии тезкорӣ cache-и худи backend аст (Redis, TTL-и калонтар).
_CACHE_CONTROL = "public, max-age=60"

_LOCALE_PARAM = OpenApiParameter(
    name="locale",
    type=str,
    location=OpenApiParameter.QUERY,
    required=False,
    description=(
        "Локали дархост (tg|ru|en). Бе параметр — default_locale-и сайт; "
        "локали дастгиринашаванда → 400 locale_not_supported."
    ),
)


def _etag_of(data: Any) -> str:
    """ETag-и детерминистӣ аз худи payload (пас аз serializer — JSON-safe).

    Ба ``updated_at``-и як модел напайвастан қасдан аст: bootstrap аз се
    модел ва stats ҷамъ мешавад, hash-и худи мазмун ҳамаи онҳоро фаро мегирад.
    MD5 ин ҷо криптографӣ нест — танҳо нишонаи мазмун.
    """
    canonical = json.dumps(data, sort_keys=True, separators=(",", ":"), default=str)
    return '"' + hashlib.md5(canonical.encode(), usedforsecurity=False).hexdigest() + '"'


class PublicSiteBaseView(APIView):
    """Асоси ҳамаи endpoint-ҳои оммавӣ: бе auth, throttle-и як scope, ETag."""

    authentication_classes: list = []
    permission_classes = [AllowAny]
    throttle_classes = [PublicScopedRateThrottle]
    # Scope дар DEFAULT_THROTTLE_RATES танзим шудааст; калиди сатил ҷуфти
    # tenant+IP аст (ниг. ``PublicScopedRateThrottle``) — корбар ин ҷо нест.
    throttle_scope = ThrottleScope.PUBLIC_BOOTSTRAP

    #: Кэши ҳалли tenant дар доираи ЯК дархост (APIView барои ҳар дархост
    #: нусхаи нав месозад, бинобар ин ҳолати байни дархостҳо намемонад).
    _resolved_tenant: ResolvedTenant | None
    _tenant_is_resolved = False

    def initial(self, request: Request, *args: Any, **kwargs: Any) -> None:
        """Tenant ПЕШ аз ``check_throttles`` ҳал мешавад.

        Тартиб муҳим аст: калиди сатили throttle бояд tenant-и тасдиқшударо
        дар бар гирад, вагарна ҳамаи tenant-ҳо (хусусан ҳамаи fetch-ҳои SSR,
        ки аз як IP меоянд) як сатилро тақсим мекунанд. Ҳал ин ҷо ХАТО
        намепартояд — дарвозаи нашр вазифаи ``get_public_context`` мемонад,
        то дархости tenant-и ношинос ҳам ҳисоб шавад ва боти slug-иваз-кунанда
        сатили нав насозад.
        """
        self.resolve_public_tenant(request)
        super().initial(request, *args, **kwargs)

    def resolve_public_tenant(self, request: Request) -> ResolvedTenant | None:
        """Tenant-ро ЯК бор ҳал мекунад ва натиҷаро дар доираи дархост нигоҳ медорад.

        Ҳамчунин ҷузъи tenant-и калиди throttle-ро мегузорад — маҳз аз
        ширкати аз база тасдиқшуда, на аз матни хоми сарлавҳа.
        """
        if not self._tenant_is_resolved:
            resolved = resolve_tenant(request)
            self._resolved_tenant = resolved
            self._tenant_is_resolved = True
            ident = f"c{resolved.company.pk}" if resolved is not None else None
            setattr(request, PUBLIC_TENANT_IDENT_ATTR, ident)
        return self._resolved_tenant

    def get_public_context(self, request: Request) -> tuple[ResolvedTenant, str]:
        """Tenant-ро ҳал, дарвозаи нашрро месанҷад ва locale-ро интихоб мекунад."""
        resolved = require_published_site(self.resolve_public_tenant(request))
        locale = select_locale(resolved.site, request.query_params.get("locale"))
        return resolved, locale

    def conditional_response(self, request: Request, data: Any) -> Response:
        """200 бо ETag/Cache-Control ё 304, агар If-None-Match мувофиқ ояд."""
        etag = _etag_of(data)
        headers = {"ETag": etag, "Cache-Control": _CACHE_CONTROL}
        if request.META.get("HTTP_IF_NONE_MATCH", "").strip() == etag:
            return Response(status=304, headers=headers)
        return Response(data, headers=headers)


class PublicBootstrapView(PublicSiteBaseView):
    """``GET /api/public/v1/site/bootstrap/`` — тамоми маълумоти оғози сайт."""

    @extend_schema(
        tags=["public-site"],
        operation_id="public_site_bootstrap",
        parameters=[_LOCALE_PARAM],
        responses=PublicBootstrapSerializer,
        description=(
            "Bootstrap-и пурраи сайти оммавии tenant: шиносоӣ, корти ширкат "
            "бо stats, мавзӯъ (рангу фонт), локалҳо, меню, парчамҳои "
            "функсионалӣ, SEO ва branding. Танҳо сайти published+enabled-и "
            "ширкати фаъол. Хатоҳо: 404 tenant_not_found / site_not_published "
            "/ company_suspended (ҳар се 404-и якхела — сарҳади оммавӣ ҳолати "
            "ширкатро ошкор намекунад), 400 locale_not_supported, 429 "
            "rate_limited. Мисол: GET бо Host: company-a.localhost → 200 бо "
            "тамоми блокҳои боло; ETag дода мешавад ва If-None-Match → 304."
        ),
    )
    def get(self, request: Request) -> Response:
        resolved, locale = self.get_public_context(request)
        payload = site_cache.get_or_build_bootstrap(resolved.site, resolved.company, locale)
        return self.conditional_response(request, payload)


class PublicCompanyView(PublicSiteBaseView):
    """``GET /api/public/v1/company/`` — корти оммавии ширкат."""

    @extend_schema(
        tags=["public-site"],
        operation_id="public_site_company",
        parameters=[_LOCALE_PARAM],
        responses=PublicCompanyResponseSerializer,
        description=(
            "Корти оммавии ширкат (ном, тавсиф, тамосҳо, суроға, харита, "
            "stats) + шиносоии tenant. Ҳамон қоидаҳои дастрасӣ ва хатоҳои "
            "bootstrap: 404 tenant_not_found / site_not_published / "
            "company_suspended, 400 locale_not_supported."
        ),
    )
    def get(self, request: Request) -> Response:
        resolved, locale = self.get_public_context(request)
        payload = site_cache.get_or_build_bootstrap(resolved.site, resolved.company, locale)
        return self.conditional_response(
            request, {"tenant": payload["tenant"], "company": payload["company"]}
        )


class PublicSiteSettingsView(PublicSiteBaseView):
    """``GET /api/public/v1/site/settings/`` — танзимоти намоишии сайт."""

    @extend_schema(
        tags=["public-site"],
        operation_id="public_site_settings",
        parameters=[_LOCALE_PARAM],
        responses=PublicSiteSettingsResponseSerializer,
        description=(
            "Танзимоти намоишии сайт: маълумоти сайт, мавзӯъ, локалҳо, SEO ва "
            "branding — бе блокҳои вазнини company/navigation (онҳо дар "
            "bootstrap ҳастанд). Хатоҳо ҳамон: 404 tenant_not_found / "
            "site_not_published / company_suspended, 400 locale_not_supported."
        ),
    )
    def get(self, request: Request) -> Response:
        resolved, locale = self.get_public_context(request)
        payload = site_cache.get_or_build_bootstrap(resolved.site, resolved.company, locale)
        data = {key: payload[key] for key in ("site", "theme", "locales", "seo", "branding")}
        return self.conditional_response(request, data)


class PublicRobotsView(PublicSiteBaseView):
    """``GET /api/public/v1/site/robots/`` — сиёсати robots ҳамчун JSON."""

    @extend_schema(
        tags=["public-site"],
        operation_id="public_site_robots",
        responses=PublicRobotsSerializer,
        description=(
            "Сиёсати robots барои frontend (матни robots.txt-ро худи "
            "frontend месозад): index/follow аз танзимоти SEO-и сайт. Сайти "
            "нашрнашуда 404 медиҳад — frontend дар ин ҳолат пешфарзи "
            "noindex-ро истифода мебарад. Хатоҳо: 404 tenant_not_found / "
            "site_not_published / company_suspended."
        ),
    )
    def get(self, request: Request) -> Response:
        resolved, _locale = self.get_public_context(request)
        payload = site_cache.get_or_build_bootstrap(
            resolved.site, resolved.company, str(resolved.site.default_locale)
        )
        data = {
            "index": payload["seo"]["robots_index"],
            "follow": payload["seo"]["robots_follow"],
        }
        return self.conditional_response(request, data)


class PublicSitemapView(PublicSiteBaseView):
    """``GET /api/public/v1/site/sitemap/`` — рӯйхати URL-ҳо барои sitemap."""

    @extend_schema(
        tags=["public-site"],
        operation_id="public_site_sitemap",
        parameters=[
            OpenApiParameter(
                name="section",
                type=str,
                location=OpenApiParameter.QUERY,
                required=False,
                description=(
                    "Бахши sitemap (core|projects|apartments|content). Бе он — "
                    "ҳамаи бахшҳо якҷоя. Бахши ношинос рӯйхати холӣ медиҳад."
                ),
            )
        ],
        responses=PublicSitemapResponseSerializer,
        description=(
            "Рӯйхати URL-ҳои ИНДЕКСШАВАНДАИ сайт бо alternates-и ҳамаи "
            "локалҳои дастгиришаванда — XML-ро frontend месозад. Роҳҳои "
            "`noindex` (ҷустуҷӯ, муқоиса, интихобшуда, ошёна) ва ҳар URL-и "
            "филтрдор/саҳифабандӣшуда ҚАСДАН нестанд. Майдони `sections` "
            "рӯйхати бахшҳои нохолиро медиҳад — манбаи sitemap index. "
            "Хатоҳо: 404 tenant_not_found / site_not_published / "
            "company_suspended."
        ),
    )
    def get(self, request: Request) -> Response:
        resolved, _locale = self.get_public_context(request)
        # Бахши ношинос ҚАСДАН 400 намедиҳад: параметр аз URL-и оммавӣ меояд ва
        # crawler-и хато набояд хатои сервер бигирад — `urlset`-и холӣ ҷавоби
        # дурусти семантикист.
        section = (request.query_params.get("section") or "").strip().lower() or None
        payload = {
            "entries": build_sitemap_entries(resolved.site, section),
            "sections": sitemap_sections(resolved.site),
        }
        data = PublicSitemapResponseSerializer(payload).data
        return self.conditional_response(request, data)


class PublicRedirectView(PublicSiteBaseView):
    """``GET /api/public/v1/site/redirect/`` — роҳи каноникии як объект.

    Ҷавоб ҲАМЕША роҳи ДОХИЛӢ аст (``/{locale}/...``), ҳеҷ гоҳ URL-и мутлақ:
    ҳадафи аз база омада набояд ба ``Location``-и берунӣ табдил ёбад
    (муҳофизи open redirect — ниг. ``redirects.is_safe_public_path``).
    """

    @extend_schema(
        tags=["public-site"],
        operation_id="public_site_redirect",
        parameters=[
            OpenApiParameter(
                name="kind",
                type=str,
                location=OpenApiParameter.QUERY,
                required=True,
                description="project|building|apartment|news|blog|promotion|page",
            ),
            OpenApiParameter(
                name="slug",
                type=str,
                location=OpenApiParameter.QUERY,
                required=True,
                description="Slug-и дархостшуда (кӯҳна ё дар шакли ғайриканоникӣ).",
            ),
            OpenApiParameter(
                name="project_slug",
                type=str,
                location=OpenApiParameter.QUERY,
                required=False,
                description="Танҳо барои `kind=building` — slug-и лоиҳаи волид.",
            ),
            _LOCALE_PARAM,
        ],
        responses=PublicRedirectSerializer,
        description=(
            "Роҳи каноникии дохилии объект барои 301, ё `null` агар redirect "
            "лозим набошад (объект вуҷуд надорад ё роҳ аллакай каноникӣ аст). "
            "Ҳарду ҳолат қасдан фарқ надоранд — сарҳади оммавӣ мавҷудияти "
            "объекти нонамоёнро ошкор намекунад. Хатоҳо: 404 tenant_not_found "
            "/ site_not_published / company_suspended, 400 locale_not_supported."
        ),
    )
    def get(self, request: Request) -> Response:
        resolved, locale = self.get_public_context(request)
        target = redirects.resolve_redirect(
            resolved.site,
            kind=(request.query_params.get("kind") or "").strip().lower(),
            slug=request.query_params.get("slug"),
            locale=locale,
            project_slug=request.query_params.get("project_slug"),
        )
        return self.conditional_response(request, {"path": target})


class PublicHomepageView(PublicSiteBaseView):
    """Published homepage snapshot, or a signed and uncached draft preview."""

    @extend_schema(
        tags=["public-site"],
        operation_id="public_homepage",
        parameters=[
            _LOCALE_PARAM,
            OpenApiParameter(
                name="preview_token",
                type=str,
                location=OpenApiParameter.QUERY,
                required=False,
                description="Short-lived signed token issued by the authenticated CMS API.",
            ),
        ],
        responses=PublicLandingPageSerializer,
        description=(
            "Returns ordered, locale-resolved landing sections. Public requests only receive the "
            "last transactional published snapshot. Signed preview requests receive current draft "
            "content with Cache-Control: no-store and X-Robots-Tag: noindex."
        ),
    )
    def get(self, request: Request) -> Response:
        preview_token = request.query_params.get("preview_token")
        if preview_token:
            resolved = self.resolve_public_tenant(request)
            if resolved is None or resolved.company.status != "active":
                raise err.NotFound("Homepage not found.", code="LANDING_PAGE_NOT_FOUND")
            locale = select_locale(resolved.site, request.query_params.get("locale"))
            payload = landing_services.preview_payload(
                preview_token, company=resolved.company, locale=locale
            )
            data = dict(PublicLandingPageSerializer(payload).data)
            return Response(
                data,
                headers={
                    "Cache-Control": "private, no-store, max-age=0",
                    "Pragma": "no-cache",
                    "X-Robots-Tag": "noindex, nofollow",
                },
            )

        resolved, locale = self.get_public_context(request)
        page = (
            LandingPage.objects.for_company(resolved.company)
            .select_related("site", "company")
            .filter(is_homepage=True, status=LandingPage.Status.PUBLISHED)
            .first()
        )
        if page is None:
            raise err.NotFound("Homepage not found.", code="LANDING_PAGE_NOT_FOUND")
        company_id = str(resolved.company.id)
        cached_payload = site_cache.get_cached_homepage(company_id, locale, page.row_version)
        if cached_payload is None:
            built_payload = landing_services.published_payload(page, locale)
            if built_payload is None:
                raise err.NotFound("Homepage not found.", code="LANDING_PAGE_NOT_FOUND")
            payload = dict(PublicLandingPageSerializer(built_payload).data)
            site_cache.set_cached_homepage(company_id, locale, page.row_version, payload)
        else:
            payload = cached_payload
        return self.conditional_response(request, payload)
