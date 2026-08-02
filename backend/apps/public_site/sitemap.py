"""Sitemap-и сайти оммавӣ — рӯйхати URL-ҳо ва тақсими он ба бахшҳо (4.14).

Backend РӮЙХАТИ URL-ҳоро медиҳад (JSON), XML-ро frontend месозад (қарордод §5).
Ҳар сабт барои як ҷуфти (route, locale) аст ва alternates-и ҳамаи локалҳои
дастгиришавандаро дар бар мегирад (барои hreflang, худи locale низ дохил —
талаботи Google барои маҷмӯи пурраи alternate).

СЕ ИНВАРИАНТИ ҚАТЪӢ (тест ҳар серо мебандад)
--------------------------------------------
1. **Танҳо роҳи ИНДЕКСШАВАНДА.** Ҳар роҳе, ки саҳифаи он `noindex` эълон
   мекунад, ба sitemap НАМЕАФТАД. Барои ҳамин ин ҷо ҳеҷ гоҳ `/search`,
   `/compare`, `/favorites` ва саҳифаи ошёна нест: онҳо қасдан `noindex`-анд
   ва фиристодани онҳо ба crawler сигнали ба худ зид мебуд.
2. **Ҳеҷ URL-и филтрдор/саҳифабандӣшуда.** Каталог, ҷустуҷӯ ва рӯйхатҳои CMS
   ҳамагӣ `canonical`-и худро ба роҳи БАЗАВӢ мебаранд; sitemap маҳз ҳамон
   роҳи базавиро медиҳад ва ҳеҷ гоҳ `?page=2` ё `?rooms=3`.
3. **Ҳеҷ роҳи хомӯш.** Ҳар блок пеш аз илова кардани роҳ парчами feature-и
   мувофиқро месанҷад (ва барои рӯйхатҳо — мавҷудияти ақаллан як сатри
   нашршуда). Роҳи feature-и хомӯш дар frontend 404 медиҳад, пас гузоштани он
   ба sitemap crawler-ро ба 404 мебурд.

БАХШҲО (sitemap index)
----------------------
Шумораи URL бо ҳар квартира ва ҳар мақола хаттӣ калон мешавад (як объект ×
шумораи локалҳо). Барои ин ``build_sitemap_entries`` параметри ихтиёрии
``section`` дорад ва ``sitemap_sections`` рӯйхати бахшҳои НОХОЛИРО медиҳад —
frontend аз рӯи ҳамин рӯйхат ё як `urlset` ё `sitemapindex` месозад. Тақсим
маҳз аз рӯи МАНБАЪ рафтааст (core / projects / apartments / content), на аз
рӯи буриши сунъии 50 000, чунки invalidation низ маҳз аз рӯи ҳамин манбаъҳо
рӯй медиҳад.
"""

from __future__ import annotations

from typing import Any

#: Бахшҳои sitemap бо тартиби устувор (тартиб ба sitemap index мегузарад).
SITEMAP_SECTIONS: tuple[str, ...] = ("core", "projects", "apartments", "content")

#: Route-ҳои ҳамешагии shell → суффикси роҳ. Танҳо саҳифаҳои воқеан
#: мавҷудбудаи frontend: sitemap набояд ба саҳифаи ҳанӯз насохта ишора кунад.
SHELL_ROUTES: tuple[tuple[str, str], ...] = (
    ("home", ""),
    ("about", "/about"),
    ("contact", "/contact"),
)

#: Route-и базавии бо парчами feature баста (бахши ``core``).
#: (route, суффикс, номи парчам) — саҳифаи frontend АЙНАН ҳамин парчамро
#: месанҷад ва бе он `notFound()` мекунад.
FEATURE_ROUTES: tuple[tuple[str, str, str], ...] = (
    ("map", "/map", "feature_map"),
    ("mortgage", "/mortgage", "feature_mortgage"),
)

#: Роҳҳое, ки ҲЕҶ ГОҲ ба sitemap намеафтанд — саҳифаҳои онҳо худашон
#: `noindex` эълон мекунанд. Тест ин рӯйхатро бар зидди натиҷа месанҷад.
NEVER_INDEXED_SUFFIXES: tuple[str, ...] = ("/search", "/compare", "/favorites")


def _path(locale: str, suffix: str) -> str:
    return f"/{locale}{suffix}"


def _locales(site: Any) -> list[str]:
    return [loc for loc in (site.supported_locales or []) if loc]


def _entry(
    route: str, locale: str, suffix: str, locales: list[str], lastmod: Any
) -> dict[str, Any]:
    """Як сабт бо маҷмӯи ПУРРАИ alternates (худи locale низ дохил аст)."""
    return {
        "route": route,
        "locale": locale,
        "path": _path(locale, suffix),
        "alternates": [{"locale": alt, "path": _path(alt, suffix)} for alt in locales],
        "lastmod": lastmod,
    }


def _spread(
    entries: list[dict[str, Any]],
    route: str,
    suffix: str,
    locales: list[str],
    lastmod: Any,
) -> None:
    """Як роҳро барои ҳамаи локалҳо илова мекунад."""
    for locale in locales:
        entries.append(_entry(route, locale, suffix, locales, lastmod))


# =============================================================================
# Бахшҳо
# =============================================================================
def _core_entries(site: Any) -> list[dict[str, Any]]:
    """Shell + роҳҳои базавии феатурадор + рӯйхати офисҳо."""
    locales = _locales(site)
    entries: list[dict[str, Any]] = []
    for route, suffix in SHELL_ROUTES:
        _spread(entries, route, suffix, locales, site.updated_at)

    for route, suffix, flag in FEATURE_ROUTES:
        if getattr(site, flag, False):
            _spread(entries, route, suffix, locales, site.updated_at)

    # Офисҳо парчами ҷудогона НАДОРАНД (ниг. `models_office`): худи мавҷудияти
    # ақаллан як офиси НАШРШУДА дарвозаи он аст. Рӯйхати холӣ ба sitemap
    # намеафтад — саҳифаи бе мазмун бюҷети crawl-ро беҳуда мехӯрад.
    from apps.public_site.services_office import published_offices

    offices = published_offices(site.company)
    latest = offices.order_by("-updated_at").values_list("updated_at", flat=True).first()
    if latest is not None:
        _spread(entries, "offices", "/offices", locales, latest)
    return entries


def _project_entries(site: Any) -> list[dict[str, Any]]:
    """Рӯйхати лоиҳаҳо + тафсилоти лоиҳа + тафсилоти бино.

    Саҳифаи ОШЁНА қасдан нест: он `robots: index=false` эълон мекунад.
    """
    if not site.feature_projects:
        return []
    from apps.projects.models import Project, ProjectPublicProfile

    locales = _locales(site)
    entries: list[dict[str, Any]] = []
    _spread(entries, "projects", "/projects", locales, site.updated_at)

    profiles = (
        ProjectPublicProfile.objects.filter(
            company=site.company,
            is_public=True,
            publication_status=ProjectPublicProfile.Status.PUBLISHED,
            project__is_active=True,
            project__deleted_at__isnull=True,
        )
        .exclude(project__status__in=(Project.Status.ARCHIVED, Project.Status.CANCELLED))
        .order_by("display_order", "public_id")
    )
    for profile in profiles:
        _spread(
            entries,
            "project_detail",
            f"/projects/{profile.public_slug}",
            locales,
            profile.updated_at,
        )

    from apps.properties.models import Building, BuildingPublicProfile

    building_profiles = (
        BuildingPublicProfile.objects.select_related("building__project__public_profile")
        .filter(
            company=site.company,
            is_public=True,
            publication_status=BuildingPublicProfile.Status.PUBLISHED,
            building__is_active=True,
            building__deleted_at__isnull=True,
            building__project__is_active=True,
            building__project__deleted_at__isnull=True,
            building__project__public_profile__is_public=True,
            building__project__public_profile__publication_status=(
                ProjectPublicProfile.Status.PUBLISHED
            ),
        )
        .exclude(
            building__status__in=(
                Building.Status.ARCHIVED,
                Building.Status.CANCELLED,
            )
        )
        .order_by("display_order", "public_id")
    )
    for building_profile in building_profiles:
        project_slug = building_profile.building.project.public_profile.public_slug
        _spread(
            entries,
            "building_detail",
            f"/projects/{project_slug}/buildings/{building_profile.public_slug}",
            locales,
            building_profile.updated_at,
        )
    return entries


def _apartment_entries(site: Any) -> list[dict[str, Any]]:
    """Каталоги базавӣ + тафсилоти ҳар квартираи нашршуда (4.5 §52 / 4.6)."""
    if not site.feature_apartments:
        return []
    locales = _locales(site)
    entries: list[dict[str, Any]] = []
    # ТАНҲО route-и БАЗАВИИ каталог: ҳеҷ URL-и филтрдор, ҳеҷ саҳифаи 2+,
    # ҳеҷ тартиби дигар — маҳз ҳамон вариантҳоро frontend `noindex, follow`
    # эълон мекунад ва canonical-и ҳамаашон ба ҳамин роҳи базавӣ мебарад.
    _spread(entries, "apartments", "/apartments", locales, site.updated_at)

    # Рӯйхат аз ҲАМОН selector-и каталог меояд (`public_detail`), бинобар ин
    # объекте, ки дар рӯйхати оммавӣ нест (волидайни нанашршуда, ҳолати архивӣ,
    # нархи нодуруст), дар sitemap низ пайдо намешавад.
    from apps.properties.public_detail import published_slugs

    for slug in published_slugs(site.company):
        _spread(entries, "apartment_detail", f"/apartments/{slug}", locales, site.updated_at)
    return entries


def _content_entries(site: Any) -> list[dict[str, Any]]:
    """CMS-и оммавӣ (4.12) — рӯйхатҳо, мақолаҳо ва саҳифаҳои статикӣ.

    Мантиқи интихоб (парчами feature, «ақаллан як сатри нашршуда», навъҳои бе
    route-и тафсилот) дар ``services_content.sitemap_entries`` аст ва ин ҷо
    ТАКРОР намешавад — вагарна ду нусхаи қоида ҳатман аз ҳам дур мешуданд.
    """
    from apps.public_site.services_content import sitemap_entries as content_sitemap_entries

    return list(content_sitemap_entries(site))


#: Бахш → созандаи он.
_SECTION_BUILDERS = {
    "core": _core_entries,
    "projects": _project_entries,
    "apartments": _apartment_entries,
    "content": _content_entries,
}


# =============================================================================
# API-и модул
# =============================================================================
def build_sitemap_entries(site: Any, section: str | None = None) -> list[dict[str, Any]]:
    """Сабтҳои sitemap барои ҳамаи локалҳои сайт.

    ``section=None`` — ҳамаи бахшҳо бо тартиби ``SITEMAP_SECTIONS`` (рафтори
    мутобиқ бо 4.1–4.6). Бахши НОШИНОС рӯйхати ХОЛӢ медиҳад, на хато: ин
    параметр аз URL-и оммавӣ меояд ва набояд 500 диҳад; frontend бахшҳои
    воқеиро аз ``sitemap_sections`` мегирад.
    """
    if section is None:
        entries: list[dict[str, Any]] = []
        for name in SITEMAP_SECTIONS:
            entries.extend(_SECTION_BUILDERS[name](site))
        return entries
    builder = _SECTION_BUILDERS.get(section)
    return builder(site) if builder is not None else []


def sitemap_sections(site: Any) -> list[str]:
    """Номи бахшҳое, ки ақаллан як URL доранд — манбаи sitemap index.

    Бахши холӣ ба index намеафтад: `<sitemap>`-и ба urlset-и холӣ ишоракунанда
    хатои маъмулии Search Console аст.
    """
    return [name for name in SITEMAP_SECTIONS if _SECTION_BUILDERS[name](site)]
