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
    return entries
