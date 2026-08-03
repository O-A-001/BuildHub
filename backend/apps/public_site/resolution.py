"""Ҳалли tenant барои сарҳади оммавӣ (Public API, Phase 4.1).

Тартиби ДЕТЕРМИНИСТИИ қарордод (PHASE_4_1_DISCOVERY_TJ.md §3):

1. **Custom domain-и verified+active** — ``CompanyDomain`` бо
   ``domain_type=custom`` ва ``status=active``;
2. **Platform subdomain** — host = ``<sub>.<base>``, ки ``<base>`` дар
   ``PUBLIC_BASE_DOMAINS`` (env, CSV) аст ва ``<sub>`` ба
   ``PublicSiteSettings.subdomain`` мувофиқ;
3. **Path slug** — сарлавҳаи ``X-Public-Site-Slug`` (онро ТАНҲО frontend-и мо
   аз route-и ``/c/<slug>`` мегузорад); аз query parameter ҲЕҶ ГОҲ;
4. **Dev fallback** — env ``PUBLIC_SITE_DEV_TENANT``, танҳо вақте ``DEBUG=True``.

Амнияти host: lowercase, порт бурида, IDN → punycode, validation бо regex-и
қатъӣ (ҳимоя аз host header injection); ``X-Forwarded-Host`` танҳо вақте
``TRUSTED_PROXY=true``. Ҳалли муваффақ дар Redis cache мешавад (ниг. cache.py).

ЭЗОҲ оид ба import-ҳо: модулҳои ``models``-и ин app дар дохили функсияҳо
import мешаванд, на дар сатҳи модул — ин ҳам аз давраи import-и барвақти
``urls_public`` (ки дар ``config/urls.py`` mount аст) ҷудо мекунад, ҳам
цикли import бо ``cache.py``-ро пешгирӣ менамояд.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import TYPE_CHECKING, Any

from django.conf import settings as django_settings

from apps.common.api.errors import ErrorCode
from apps.common.exceptions import AppError

if TYPE_CHECKING:  # танҳо барои type hint; runtime import дар дохили функсияҳо
    from apps.companies.models import Company

#: Сарлавҳае, ки frontend-и худи мо аз route-и ``/c/<slug>`` мегузорад.
PUBLIC_SITE_SLUG_HEADER = "HTTP_X_PUBLIC_SITE_SLUG"

#: Regex-и қатъии hostname (RFC 1123): label-ҳои 1..63 аломат, бе underscore,
#: бе аломати сархат/охири «-». Ҳар чизи дигар — host-и сохта/носолим.
_HOST_RE = re.compile(
    r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$"
)

#: Slug-и қабулшаванда дар сарлавҳаи ``X-Public-Site-Slug`` (ҳамон шакли
#: ``Company.slug``/``path_slug``): то 63 аломат, бе нуқта.
_SLUG_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$")

#: Ҳадди умумии дарозии hostname (RFC 1035).
_MAX_HOST_LEN = 253

# --- Манбаъҳои ҳалли tenant (барои cache/debug/audit) ------------------------
SOURCE_CUSTOM_DOMAIN = "custom_domain"
SOURCE_SUBDOMAIN = "subdomain"
SOURCE_PATH_SLUG = "path_slug"
SOURCE_DEV = "dev"


# --- Хатоҳои сарҳади оммавӣ ---------------------------------------------------
class TenantNotFound(AppError):
    """Аз host/subdomain/slug ягон tenant ёфт нашуд — 404-и якхела."""

    code = ErrorCode.TENANT_NOT_FOUND
    http_status = 404
    default_message = "Сайт ёфт нашуд."


class SiteNotPublished(AppError):
    """Сайт publish нашудааст ё хомӯш аст (is_enabled=False)."""

    code = ErrorCode.SITE_NOT_PUBLISHED
    http_status = 404
    default_message = "Сайт ҳанӯз нашр нашудааст."


class CompanySuspended(AppError):
    """Ширкат фаъол нест — сайти он нишон дода намешавад."""

    code = ErrorCode.COMPANY_SUSPENDED
    http_status = 404
    default_message = "Сайт дастнорас аст."


class LocaleNotSupported(AppError):
    """Locale-и дархостшуда дар supported_locales-и сайт нест."""

    code = ErrorCode.LOCALE_NOT_SUPPORTED
    http_status = 400
    default_message = "Ин забон барои ин сайт дастгирӣ намешавад."


@dataclass(frozen=True)
class ResolvedTenant:
    """Натиҷаи ҳал: ширкат + танзимоти сайти он + манбаи ҳал.

    ``site`` метавонад дар ҳолати ҳар як status бошад — санҷиши «нашр шудааст?»
    вазифаи қабати view (gate) аст, на ҳалкунанда: robots/manage низ ҳамин
    ҳалкунандаро истифода мебаранд.
    """

    company: Company
    site: Any  # PublicSiteSettings (модели A1; import-и барвақт нашавад)
    source: str


def normalize_host(raw: str | None) -> str | None:
    """Host-ро ба шакли каноникӣ меорад ё ``None`` (host-и носолим).

    Қадамҳо: lowercase → буридани порт → IDN → punycode → санҷиши regex-и
    қатъӣ. Ҳар қадами носолим ``None`` медиҳад — ҳеҷ гоҳ exception, зеро ин
    роҳи вуруди беруна аст ва ҷавоби дуруст «tenant ёфт нашуд» аст, на 500.
    """
    if not raw:
        return None
    host = raw.strip().lower()
    if not host:
        return None
    # IPv6-и қавсдор (масалан ``[::1]:8000``) барои сайти оммавӣ маъно надорад.
    if host.startswith("["):
        return None
    # Буридани порт: танҳо охирин ``:`` (IPv6 боло рад шуд).
    if ":" in host:
        host, _, port = host.rpartition(":")
        if not host or (port and not port.isdigit()):
            return None
    # Нуқтаи охири FQDN (``example.com.``) — шакли каноникӣ бе он.
    host = host.rstrip(".")
    if not host or len(host) > _MAX_HOST_LEN:
        return None
    # IDN → punycode (масалан ``сайт.тҷ`` → ``xn--...``). Codec-и idna барои
    # сатрҳои аллакай ASCII идемпотент аст.
    if not host.isascii():
        try:
            host = host.encode("idna").decode("ascii")
        except UnicodeError:
            return None
    if not _HOST_RE.fullmatch(host):
        return None
    return host


def normalize_slug(raw: str | None) -> str | None:
    """Slug-и сарлавҳаро ба шакли каноникӣ меорад ё ``None``."""
    if not raw:
        return None
    slug = raw.strip().lower()
    if not slug or not _SLUG_RE.fullmatch(slug):
        return None
    return slug


def request_host(request: Any) -> str | None:
    """Host-и вурудиро аз request мегирад (бе validation — онро normalize мекунад).

    ``X-Forwarded-Host`` ТАНҲО вақте хонда мешавад, ки ``TRUSTED_PROXY=true``:
    бе proxy-и эътимоднок ин сарлавҳа аз ҷониби ҳар клиент ҷаъл мешавад ва
    ба tenant-и дилхоҳ «даромадан» имкон медод. ``request.get_host()`` қасдан
    истифода намешавад — вай ба ``ALLOWED_HOSTS`` мепайвандад, ҳол он ки
    домени custom-и муштарӣ дар он рӯйхат нест.
    """
    if getattr(django_settings, "TRUSTED_PROXY", False):
        forwarded = request.META.get("HTTP_X_FORWARDED_HOST")
        if forwarded:
            # Занҷири proxy метавонад якчанд қиматро бо вергул диҳад; аслӣ — аввалин.
            return str(forwarded).split(",")[0]
    return request.META.get("HTTP_HOST")


def _load_site_by_company_id(company_id: str) -> Any | None:
    """Танзимоти сайтро аз рӯи company_id бо худи ширкат мехонад (1 query)."""
    from apps.public_site.models import PublicSiteSettings

    return (
        PublicSiteSettings.objects.select_related("company")
        .filter(company_id=company_id, company__deleted_at__isnull=True)
        .first()
    )


def _resolve_by_custom_domain(host: str) -> ResolvedTenant | None:
    """Қадами 1: домени custom-и verified+active."""
    from apps.public_site.models import CompanyDomain

    # Қиматҳои сатрӣ («custom», «active») аз қарордод собитанд — ба номи
    # enum-и модел напайвастан кӯчидани мустақили A1/A2-ро осон мекунад.
    domain = (
        CompanyDomain.objects.filter(
            domain=host,
            domain_type="custom",
            status="active",
        )
        .only("id", "company_id")
        .first()
    )
    if domain is None:
        return None
    site = _load_site_by_company_id(str(domain.company_id))
    if site is None:
        return None
    return ResolvedTenant(company=site.company, site=site, source=SOURCE_CUSTOM_DOMAIN)


def _subdomain_of(host: str) -> str | None:
    """Агар host шакли ``<sub>.<base>`` дошта бошад, ``<sub>``-ро медиҳад.

    ``<sub>`` бояд МАҲЗ як label бошад (``a.b.base`` subdomain нест) ва
    ``<base>`` дар ``PUBLIC_BASE_DOMAINS`` бошад.
    """
    for base in getattr(django_settings, "PUBLIC_BASE_DOMAINS", []):
        base_norm = normalize_host(base)
        if not base_norm:
            continue
        suffix = "." + base_norm
        if host.endswith(suffix):
            sub = host[: -len(suffix)]
            if sub and "." not in sub:
                return sub
    return None


def _resolve_by_subdomain(host: str) -> ResolvedTenant | None:
    """Қадами 2: subdomain-и платформа."""
    from apps.public_site.models import PublicSiteSettings

    sub = _subdomain_of(host)
    if not sub:
        return None
    site = (
        PublicSiteSettings.objects.select_related("company")
        .filter(subdomain=sub, company__deleted_at__isnull=True)
        .first()
    )
    if site is None:
        return None
    return ResolvedTenant(company=site.company, site=site, source=SOURCE_SUBDOMAIN)


def _resolve_by_path_slug(slug: str, *, source: str = SOURCE_PATH_SLUG) -> ResolvedTenant | None:
    """Қадами 3/4: slug-и роҳ (``/c/<slug>``) ё dev fallback."""
    from apps.public_site.models import PublicSiteSettings

    site = (
        PublicSiteSettings.objects.select_related("company")
        .filter(path_slug=slug, company__deleted_at__isnull=True)
        .first()
    )
    if site is None:
        return None
    return ResolvedTenant(company=site.company, site=site, source=source)


def _resolved_from_cache(kind: str, value: str) -> ResolvedTenant | None:
    """Ҳалли пештар cache-шударо бармегардонад (танҳо company_id нигоҳ дошта
    мешавад — ҳолати ҷории сайт/ширкат ҲАМЕША аз база тоза хонда мешавад, то
    suspend/unpublish фавран амал кунад, на пас аз TTL)."""
    from apps.public_site import cache as site_cache

    cached = site_cache.get_cached_resolution(value)
    if not cached:
        return None
    site = _load_site_by_company_id(cached["company_id"])
    if site is None:
        return None
    # Санҷиши мувофиқат: калиди cache то ҳол ба ҳамин tenant ишора мекунад?
    # (Масалан subdomain иваз шуд, вале калиди кӯҳна то TTL зинда монд.)
    if kind == SOURCE_SUBDOMAIN and _subdomain_of(value) != site.subdomain:
        return None
    if kind == SOURCE_PATH_SLUG and value != site.path_slug:
        return None
    return ResolvedTenant(company=site.company, site=site, source=cached.get("source", kind))


def resolve_tenant(request: Any) -> ResolvedTenant | None:
    """Tenant-ро аз дархости оммавӣ бо тартиби қарордод ҳал мекунад.

    ``None`` = «tenant ёфт нашуд» — қабати view онро ба 404-и
    ``tenant_not_found`` мегардонад. Ин функсия ҲЕҶ ГОҲ ба query parameter
    нигоҳ намекунад ва ҳеҷ хусусияти publish/suspend-ро НАМЕсанҷад.
    """
    from apps.public_site import cache as site_cache

    host = normalize_host(request_host(request))

    if host:
        # 1. Custom domain.
        resolved = _resolved_from_cache(SOURCE_CUSTOM_DOMAIN, host)
        if resolved is None:
            resolved = _resolve_by_custom_domain(host)
            if resolved is not None:
                site_cache.set_cached_resolution(
                    host, str(resolved.company.id), SOURCE_CUSTOM_DOMAIN
                )
        if resolved is not None and resolved.source == SOURCE_CUSTOM_DOMAIN:
            return resolved

        # 2. Platform subdomain.
        if _subdomain_of(host):
            resolved = _resolved_from_cache(SOURCE_SUBDOMAIN, host)
            if resolved is None:
                resolved = _resolve_by_subdomain(host)
                if resolved is not None:
                    site_cache.set_cached_resolution(
                        host, str(resolved.company.id), SOURCE_SUBDOMAIN
                    )
            if resolved is not None:
                return resolved

    # 3. Path slug аз сарлавҳаи frontend-и худи мо.
    slug = normalize_slug(request.META.get(PUBLIC_SITE_SLUG_HEADER))
    if slug:
        resolved = _resolved_from_cache(SOURCE_PATH_SLUG, slug)
        if resolved is None:
            resolved = _resolve_by_path_slug(slug)
            if resolved is not None:
                site_cache.set_cached_resolution(slug, str(resolved.company.id), SOURCE_PATH_SLUG)
        if resolved is not None:
            return resolved

    # 4. Dev fallback — ТАНҲО дар DEBUG (дар production ҳеҷ гоҳ).
    if django_settings.DEBUG:
        dev_slug = normalize_slug(getattr(django_settings, "PUBLIC_SITE_DEV_TENANT", ""))
        if dev_slug:
            return _resolve_by_path_slug(dev_slug, source=SOURCE_DEV)

    return None


def require_published_site(resolved: ResolvedTenant | None) -> ResolvedTenant:
    """Дарвозаи ягонаи сарҳади оммавӣ: tenant ҳаст? ширкат фаъол? сайт нашр?

    Ҳар се нокомӣ 404-и якхела медиҳанд (танҳо ``code`` дар envelope фарқ
    мекунад) — сарҳади оммавӣ мавҷудияти ширкати боздошташударо ошкор
    намекунад. Тартиб муҳим аст: аввал мавҷудият, баъд ҳолати ширкат, баъд
    ҳолати нашри сайт.
    """
    if resolved is None:
        raise TenantNotFound()
    company = resolved.company
    if getattr(company, "deleted_at", None) is not None or company.status != "active":
        raise CompanySuspended()
    site = resolved.site
    # Қиматҳои сатрӣ аз қарордод собитанд (ниг. эзоҳ дар _resolve_by_custom_domain).
    if not bool(site.is_enabled) or site.status != "published":
        raise SiteNotPublished()
    return resolved


def select_locale(site: Any, requested: str | None) -> str:
    """Locale-и амалкунандаи дархост.

    Бе параметр — ``default_locale``-и сайт. Параметри ошкоро бояд дар
    ``supported_locales`` бошад, вагарна 400 бо ``locale_not_supported``.
    """
    supported = [loc for loc in (site.supported_locales or []) if loc]
    if not requested:
        return str(site.default_locale)
    locale = str(requested).strip().lower()
    if locale not in supported:
        raise LocaleNotSupported(details={"requested": locale, "supported": supported})
    return locale
