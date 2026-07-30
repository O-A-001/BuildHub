// sitemap.xml-и сайти tenant (қарордод §7): рӯйхати URL-ҳо аз
// `GET /api/public/v1/site/sitemap/` (`{entries: [...]}`, ниг.
// backend/apps/public_site/sitemap.py), XML-ро Next аз ин рӯйхат месозад.
//
// Ҳар сабт alternates-и hreflang-и ҳамаи локалҳои дастгиришавандаро дорад;
// сайти дастнорас -> sitemap-и холӣ (crawler чизе намегирад).

import type { MetadataRoute } from "next";

import { fetchSiteResource, publicRequestContext } from "../lib/bootstrap";

interface SitemapAlternate {
  locale: string;
  path: string;
}

interface SitemapEntry {
  route: string;
  locale: string;
  path: string;
  alternates: SitemapAlternate[];
  lastmod: string | null;
}

interface SitemapResponse {
  entries: SitemapEntry[];
}

// Publish/unpublish-и project/building бояд дар sitemap фавран намоён бошад.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [data, context] = await Promise.all([
    fetchSiteResource<SitemapResponse>("/site/sitemap/"),
    publicRequestContext(),
  ]);
  if (!data || !Array.isArray(data.entries)) return [];

  const base = `${context.origin}${context.prefix}`;

  return data.entries.map((entry) => {
    const languages: Record<string, string> = {};
    for (const alternate of entry.alternates ?? []) {
      if (alternate?.locale && alternate?.path) {
        languages[alternate.locale] = `${base}${alternate.path}`;
      }
    }
    const item: MetadataRoute.Sitemap[number] = {
      url: `${base}${entry.path}`,
      alternates: Object.keys(languages).length > 0 ? { languages } : undefined,
    };
    if (entry.lastmod) {
      const lastModified = new Date(entry.lastmod);
      if (!Number.isNaN(lastModified.getTime())) item.lastModified = lastModified;
    }
    return item;
  });
}
