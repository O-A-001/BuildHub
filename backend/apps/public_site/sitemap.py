"""Sitemap-и сайти оммавӣ (Phase 4.1) — танҳо shell-и home/about/contact.

Backend РӮЙХАТИ URL-ҳоро медиҳад (JSON), XML-ро frontend месозад (қарордод §5).
Ҳар сабт барои як ҷуфти (route, locale) аст ва alternates-и ҳамаи локалҳои
дастгиришавандаро дар бар мегирад (барои hreflang, худи locale низ дохил —
талаботи Google барои маҷмӯи пурраи alternate).
"""

from __future__ import annotations

from typing import Any

#: Route-ҳои shell-и Phase 4.1 → суффикси роҳ. Танҳо саҳифаҳои воқеан
#: мавҷудбудаи frontend (home/about/contact) — на тамоми ROUTE_ALLOWLIST:
#: sitemap набояд ба саҳифаи ҳанӯз насохта ишора кунад.
SHELL_ROUTES: tuple[tuple[str, str], ...] = (
    ("home", ""),
    ("about", "/about"),
    ("contact", "/contact"),
)


def _path(locale: str, suffix: str) -> str:
    return f"/{locale}{suffix}"


def build_sitemap_entries(site: Any) -> list[dict[str, Any]]:
    """Сабтҳои sitemap барои ҳамаи локалҳои сайт.

    ``lastmod`` аз ``updated_at``-и танзимот — барои саҳифаҳои shell дигар
    манбаи дақиқтар нест.
    """
    locales = [loc for loc in (site.supported_locales or []) if loc]
    entries: list[dict[str, Any]] = []
    for route, suffix in SHELL_ROUTES:
        for locale in locales:
            entries.append(
                {
                    "route": route,
                    "locale": locale,
                    "path": _path(locale, suffix),
                    "alternates": [{"locale": alt, "path": _path(alt, suffix)} for alt in locales],
                    "lastmod": site.updated_at,
                }
            )
    if site.feature_projects:
        from apps.projects.models import Project, ProjectPublicProfile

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
        for locale in locales:
            suffix = "/projects"
            entries.append(
                {
                    "route": "projects",
                    "locale": locale,
                    "path": _path(locale, suffix),
                    "alternates": [{"locale": alt, "path": _path(alt, suffix)} for alt in locales],
                    "lastmod": site.updated_at,
                }
            )
        for profile in profiles:
            suffix = f"/projects/{profile.public_slug}"
            for locale in locales:
                entries.append(
                    {
                        "route": "project_detail",
                        "locale": locale,
                        "path": _path(locale, suffix),
                        "alternates": [
                            {"locale": alt, "path": _path(alt, suffix)} for alt in locales
                        ],
                        "lastmod": profile.updated_at,
                    }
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
                building__project__public_profile__publication_status=ProjectPublicProfile.Status.PUBLISHED,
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
            suffix = f"/projects/{project_slug}/buildings/" f"{building_profile.public_slug}"
            for locale in locales:
                entries.append(
                    {
                        "route": "building_detail",
                        "locale": locale,
                        "path": _path(locale, suffix),
                        "alternates": [
                            {
                                "locale": alt,
                                "path": _path(alt, suffix),
                            }
                            for alt in locales
                        ],
                        "lastmod": building_profile.updated_at,
                    }
                )
    if site.feature_apartments:
        # Phase 4.5 §52: ТАНҲО route-и БАЗАВИИ каталог.
        #
        # Ҳеҷ URL-и филтрдор, ҳеҷ саҳифаи 2+, ҳеҷ тартиби дигар: маҳз ҳамон
        # вариантҳоро frontend `noindex, follow` эълон мекунад ва canonical-и
        # ҳамаашон ба ҳамин роҳи базавӣ мебарад — sitemap набояд ба crawler
        # чизи муқобилро пешниҳод кунад.
        #
        # URL-и тафсилоти хона дар Phase 4.6 меояд: route дар frontend ҳанӯз
        # вуҷуд надорад ва sitemap ба саҳифаи набуда ишора намекунад.
        #
        # Шарт танҳо `feature_apartments` аст (ҳамон намунаи `projects`):
        # саҳифа маҳз ҳамин парчамро месанҷад ва бе он 404 медиҳад. Ҳолати
        # published будани сайт дар сатҳи view санҷида мешавад — сайти
        # нашрнашуда умуман ба ин ҷо намерасад.
        suffix = "/apartments"
        for locale in locales:
            entries.append(
                {
                    "route": "apartments",
                    "locale": locale,
                    "path": _path(locale, suffix),
                    "alternates": [{"locale": alt, "path": _path(alt, suffix)} for alt in locales],
                    "lastmod": site.updated_at,
                }
            )
    return entries
