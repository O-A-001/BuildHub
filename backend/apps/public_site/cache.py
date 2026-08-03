"""Cache-и сайти оммавӣ: resolve-cache, bootstrap-cache ва invalidation.

Калидҳо (қарордоди PHASE_4_1_DISCOVERY_TJ.md §3 ва §5):

* ``pubsite:resolve:<host-or-slug>`` — ҳалли tenant: ``{company_id, source}``.
  ТАНҲО company_id нигоҳ дошта мешавад — ҳолати сайт/ширкат ҳамеша аз база
  тоза хонда мешавад, то suspend/unpublish фавран амал кунад.
* ``pubsite:bootstrap:<company_id>:<locale>`` — payload-и пурраи bootstrap.
  Калид ҳам tenant-aware, ҳам locale-aware аст — омехтагии cross-tenant ё
  cross-locale сохторан ғайриимкон мешавад (ID дар калид).

Invalidation: signal-ҳои ``pre_save``/``post_save``/``post_delete``-и се модели
app (PublicSiteSettings, CompanyDomain, PublicNavigationItem). ``pre_save``
қиматҳои КӮҲНАи идентификаторҳо (subdomain, path_slug, domain)-ро мегирад, то
пас аз ивазшавӣ калиди кӯҳна низ нест шавад, на танҳо калиди нав. Publish/
unpublish тавассути ҳамон save-и settings мегузарад ва ҷудогона signal
намехоҳад. Sender-ҳо бо сатр дода мешаванд — Django онҳоро lazy ҳал мекунад,
бинобар ин ин модул ҳатто пеш аз мавҷуд шудани models.py import мешавад.

Ҳар амали cache бо fallback-и бехатар аст: агар Redis дастнорас бошад, хониш
«miss» медиҳад ва навишт хомӯшона мегузарад — сайти оммавӣ бе cache сусттар,
вале КОРКУНАНДА мемонад.
"""

from __future__ import annotations

import logging
from typing import TYPE_CHECKING, Any

from django.conf import settings as django_settings
from django.core.cache import cache as django_cache
from django.db.models import Count, Q
from django.db.models.signals import post_delete, post_save, pre_save

if TYPE_CHECKING:
    from apps.companies.models import Company

log = logging.getLogger("buildhub.public_site")

#: Локалҳое, ки платформа умуман дастгирӣ мекунад — барои invalidation-и
#: ҳамаи вариантҳои калиди bootstrap кофист (supported_locales ⊆ ҳамин маҷмӯъ).
PLATFORM_LOCALES: tuple[str, ...] = ("tg", "ru", "en")

_RESOLVE_KEY = "pubsite:resolve:{value}"
_BOOTSTRAP_KEY = "pubsite:bootstrap:{company_id}:{locale}"
_HOMEPAGE_KEY = "pubsite:homepage:{company_id}:{locale}:{version}"


def _ttl() -> int:
    return int(getattr(django_settings, "PUBLIC_SITE_CACHE_TTL", 300))


# --- Амалҳои бехатари cache ---------------------------------------------------
def _safe_get(key: str) -> Any | None:
    """Хониш бо fallback: Redis-и афтода = miss, на 500."""
    try:
        return django_cache.get(key)
    except Exception:
        log.warning("public_site_cache_get_failed", extra={"event": "cache_get_failed"})
        return None


def _safe_set(key: str, value: Any) -> None:
    try:
        django_cache.set(key, value, timeout=_ttl())
    except Exception:
        log.warning("public_site_cache_set_failed", extra={"event": "cache_set_failed"})


def _safe_delete(keys: list[str]) -> None:
    try:
        django_cache.delete_many(keys)
    except Exception:
        log.warning("public_site_cache_delete_failed", extra={"event": "cache_delete_failed"})


# --- Resolve-cache ------------------------------------------------------------
def get_cached_resolution(value: str) -> dict[str, str] | None:
    """Ҳалли cache-шуда барои host ё slug: ``{company_id, source}`` ё ``None``."""
    cached = _safe_get(_RESOLVE_KEY.format(value=value))
    if isinstance(cached, dict) and cached.get("company_id"):
        return cached
    return None


def set_cached_resolution(value: str, company_id: str, source: str) -> None:
    """Ҳалли МУВАФФАҚро cache мекунад. Ҳалли нокомро ҚАСДАН не: cache-и
    негативӣ бо ҳар host-и тасодуфӣ пур мешуд (масалан скан) ва фазои Redis-ро
    беҳуда мехӯрд; нархи miss танҳо 1-2 query аст."""
    _safe_set(_RESOLVE_KEY.format(value=value), {"company_id": company_id, "source": source})


# --- Bootstrap-cache ----------------------------------------------------------
def get_cached_bootstrap(company_id: str, locale: str) -> dict[str, Any] | None:
    """Payload-и cache-шудаи bootstrap барои ҷуфти (tenant, locale)."""
    cached = _safe_get(_BOOTSTRAP_KEY.format(company_id=company_id, locale=locale))
    return cached if isinstance(cached, dict) else None


def set_cached_bootstrap(company_id: str, locale: str, payload: dict[str, Any]) -> None:
    _safe_set(_BOOTSTRAP_KEY.format(company_id=company_id, locale=locale), payload)


def get_cached_homepage(company_id: str, locale: str, version: int) -> dict[str, Any] | None:
    cached = _safe_get(_HOMEPAGE_KEY.format(company_id=company_id, locale=locale, version=version))
    return cached if isinstance(cached, dict) else None


def set_cached_homepage(
    company_id: str, locale: str, version: int, payload: dict[str, Any]
) -> None:
    _safe_set(
        _HOMEPAGE_KEY.format(company_id=company_id, locale=locale, version=version),
        payload,
    )


# --- Ҳисоби stats-и оммавӣ ----------------------------------------------------
def compute_company_stats(company: Company | Any) -> dict[str, int]:
    """Stats-и блоки ``company.stats``-и bootstrap — аз маълумоти ҶОРИИ tenant.

    Танҳо лоиҳаҳои намоён (``is_active=True``, бе soft-delete) ҳисоб мешаванд;
    ``delivered_units`` — объектҳои ФУРӮХТАШУДАи ҳамон лоиҳаҳо. Ду query-и
    доимӣ, новобаста аз ҳаҷм — натиҷа якҷоя бо bootstrap cache мешавад.
    """
    from apps.projects.models import Project
    from apps.properties.models import Unit

    projects = (
        Project.objects.for_company(company)
        .filter(is_active=True)
        .aggregate(
            completed=Count("id", filter=Q(status=Project.Status.COMPLETED)),
            active=Count("id", filter=Q(status=Project.Status.ACTIVE)),
        )
    )
    delivered = (
        Unit.objects.for_company(company)
        .filter(status=Unit.Status.SOLD, project__is_active=True, project__deleted_at__isnull=True)
        .count()
    )
    return {
        "completed_projects": int(projects["completed"] or 0),
        "active_projects": int(projects["active"] or 0),
        "delivered_units": int(delivered),
    }


# --- Оркестратсияи bootstrap --------------------------------------------------
def visible_navigation_items(site: Any) -> list[Any]:
    """Бандҳои намоёни менюи сайт — ЯК query, мураттаб бо ``order``.

    Дарахт (parent/children) дар Python сохта мешавад — умқ ≤2 аст ва як
    query аз prefetch-и рекурсивӣ ҳам соддатар, ҳам арзонтар аст.
    """
    from apps.public_site.models import PublicNavigationItem

    return list(
        PublicNavigationItem.objects.filter(settings=site, is_visible=True).order_by(
            "order", "created_at"
        )
    )


def get_or_build_bootstrap(site: Any, company: Any, locale: str) -> dict[str, Any]:
    """Payload-и bootstrap: аввал cache, ҳангоми miss — сохтан + cache кардан.

    Калид ``pubsite:bootstrap:<company_id>:<locale>`` аст: ID-и tenant ва
    locale ҳарду ҷузъи калиданд, бинобар ин ҷавоби як ширкат/забон ҳеҷ гоҳ
    ба дигаре намерасад.
    """
    from apps.public_site.serializers_public import build_bootstrap_payload

    company_id = str(company.id)
    cached = get_cached_bootstrap(company_id, locale)
    if cached is not None:
        return cached
    payload = build_bootstrap_payload(
        site,
        company,
        visible_navigation_items(site),
        compute_company_stats(company),
    )
    set_cached_bootstrap(company_id, locale, payload)
    return payload


# --- Invalidation -------------------------------------------------------------
def invalidate_for_company(company: Any, identifiers: list[str] | None = None) -> None:
    """Ҳамаи калидҳои bootstrap-и tenant ва калидҳои resolve-и додашударо нест
    мекунад. ``identifiers`` — host/slug-ҳое, ки ба ин tenant ишора мекарданд
    (subdomain-и пурра не — калиди resolve host-и ПУРРА аст, ниг. поён).

    ``company`` метавонад ҳам объекти Company, ҳам худи id бошад — қабати
    service (A1) объект медиҳад, signal-ҳои ин модул id.
    """
    company_id = str(getattr(company, "id", company))
    keys = [
        _BOOTSTRAP_KEY.format(company_id=company_id, locale=locale) for locale in PLATFORM_LOCALES
    ]
    # Published homepage keys include a monotonic page version, so old values
    # are unreachable immediately after publish.  Delete the likely current
    # versions as a best-effort memory cleanup; correctness does not depend on it.
    try:
        from apps.public_site.models import LandingPage

        version = (
            LandingPage.objects.filter(company_id=company_id)
            .values_list("row_version", flat=True)
            .first()
        )
        if version is not None:
            keys.extend(
                _HOMEPAGE_KEY.format(company_id=company_id, locale=locale, version=version)
                for locale in PLATFORM_LOCALES
            )
    except Exception:
        pass
    for ident in identifiers or []:
        if ident:
            keys.append(_RESOLVE_KEY.format(value=ident))
    _safe_delete(keys)


def _subdomain_hosts(subdomain: str | None) -> list[str]:
    """Ҳамаи host-ҳои имконпазири subdomain дар base-доменҳои платформа.

    Калиди resolve host-и пурра аст (``sub.base``), бинобар ин барои нест
    кардан ҳамаи base-ҳо аз танзимот гирифта мешаванд.
    """
    if not subdomain:
        return []
    from apps.public_site.resolution import normalize_host

    hosts: list[str] = []
    for base in getattr(django_settings, "PUBLIC_BASE_DOMAINS", []):
        base_norm = normalize_host(base)
        if base_norm:
            hosts.append(f"{subdomain}.{base_norm}")
    return hosts


def _settings_identifiers(instance: Any) -> list[str]:
    idents = list(_subdomain_hosts(getattr(instance, "subdomain", None)))
    path_slug = getattr(instance, "path_slug", None)
    if path_slug:
        idents.append(path_slug)
    return idents


def _capture_old_identifiers(sender: Any, instance: Any, **kwargs: Any) -> None:
    """``pre_save``: идентификаторҳои КӮҲНАро аз база мегирад, то ки пас аз
    ивазшавии subdomain/path_slug/domain калиди кӯҳнаи resolve низ нест шавад
    (вагарна host-и кӯҳна то TTL ба tenant ишора мекард)."""
    if instance.pk is None:
        instance._pubsite_old_identifiers = []
        return
    old = sender.objects.filter(pk=instance.pk).first()
    if old is None:
        instance._pubsite_old_identifiers = []
    elif hasattr(old, "domain"):
        instance._pubsite_old_identifiers = [old.domain] if old.domain else []
    else:
        instance._pubsite_old_identifiers = _settings_identifiers(old)


def _invalidate_settings(sender: Any, instance: Any, **kwargs: Any) -> None:
    """save/delete-и PublicSiteSettings (publish/unpublish ҳам ҳамин ҷо)."""
    idents = _settings_identifiers(instance)
    idents.extend(getattr(instance, "_pubsite_old_identifiers", []))
    invalidate_for_company(str(instance.company_id), idents)


def _invalidate_domain(sender: Any, instance: Any, **kwargs: Any) -> None:
    idents = [instance.domain] if getattr(instance, "domain", None) else []
    idents.extend(getattr(instance, "_pubsite_old_identifiers", []))
    invalidate_for_company(str(instance.company_id), idents)


def _invalidate_navigation(sender: Any, instance: Any, **kwargs: Any) -> None:
    """Меню танҳо ба payload-и bootstrap таъсир мекунад, на ба resolve."""
    company_id = getattr(instance, "company_id", None)
    if company_id is None:
        # Nav item ба settings пайваст аст; company-ро аз он мегирем.
        site = getattr(instance, "settings", None) or getattr(instance, "site_settings", None)
        company_id = getattr(site, "company_id", None)
    if company_id is not None:
        invalidate_for_company(str(company_id))


# Sender-ҳои сатрӣ lazy ҳал мешаванд — то омадани models.py-и A1 бехатар аст.
pre_save.connect(
    _capture_old_identifiers,
    sender="public_site.PublicSiteSettings",
    dispatch_uid="pubsite_settings_pre_save",
)
post_save.connect(
    _invalidate_settings,
    sender="public_site.PublicSiteSettings",
    dispatch_uid="pubsite_settings_saved",
)
post_delete.connect(
    _invalidate_settings,
    sender="public_site.PublicSiteSettings",
    dispatch_uid="pubsite_settings_deleted",
)
pre_save.connect(
    _capture_old_identifiers,
    sender="public_site.CompanyDomain",
    dispatch_uid="pubsite_domain_pre_save",
)
post_save.connect(
    _invalidate_domain,
    sender="public_site.CompanyDomain",
    dispatch_uid="pubsite_domain_saved",
)
post_delete.connect(
    _invalidate_domain,
    sender="public_site.CompanyDomain",
    dispatch_uid="pubsite_domain_deleted",
)
post_save.connect(
    _invalidate_navigation,
    sender="public_site.PublicNavigationItem",
    dispatch_uid="pubsite_nav_saved",
)
post_delete.connect(
    _invalidate_navigation,
    sender="public_site.PublicNavigationItem",
    dispatch_uid="pubsite_nav_deleted",
)

for _model_name in (
    "LandingPage",
    "LandingPageSection",
    "LandingPageSectionTranslation",
    "LandingPageTranslation",
    "Testimonial",
    "Partner",
):
    post_save.connect(
        _invalidate_navigation,
        sender=f"public_site.{_model_name}",
        dispatch_uid=f"pubsite_{_model_name.lower()}_saved",
    )
    post_delete.connect(
        _invalidate_navigation,
        sender=f"public_site.{_model_name}",
        dispatch_uid=f"pubsite_{_model_name.lower()}_deleted",
    )


def _invalidate_inventory(sender: Any, instance: Any, **kwargs: Any) -> None:
    """Project/unit/building/media changes can alter featured homepage cards."""
    company_id = getattr(instance, "company_id", None)
    if company_id is not None:
        invalidate_for_company(str(company_id))


for _sender in (
    "projects.Project",
    "properties.Unit",
    "properties.Building",
    "properties.UnitMedia",
    # Корти лоиҳаи саҳифаи асосӣ ва маркери харита низ `starting_price`-и
    # гейтшуда медиҳанд — парчами як квартира ҳарду-ро иваз мекунад.
    "properties.UnitPublicProfile",
):
    post_save.connect(
        _invalidate_inventory,
        sender=_sender,
        dispatch_uid=f"pubsite_inventory_{_sender.replace('.', '_')}_saved",
    )
    post_delete.connect(
        _invalidate_inventory,
        sender=_sender,
        dispatch_uid=f"pubsite_inventory_{_sender.replace('.', '_')}_deleted",
    )
