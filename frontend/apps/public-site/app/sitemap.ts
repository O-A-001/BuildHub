// sitemap.xml-и сайти tenant (қарордод §7): рӯйхати URL-ҳо аз
// `GET /api/public/v1/site/sitemap/` (`{entries: [...], sections: [...]}`,
// ниг. backend/apps/public_site/sitemap.py), XML-ро Next аз ин рӯйхат месозад.
//
// Ҳар сабт alternates-и hreflang-и ҳамаи локалҳои дастгиришавандаро дорад;
// сайти дастнорас -> sitemap-и холӣ (crawler чизе намегирад).
//
// ЧАРО ЯК `urlset`, НА `sitemapindex` (Phase 4.14): backend аллакай бахшҳоро
// медиҳад (`?section=core|projects|apartments|content` ва майдони `sections`),
// вале ҳадди воқеии протокол 50 000 URL / 50 МБ аст. Тақсим кардани файле, ки
// ҳоло садҳо сатр дорад, ба crawler ҳеҷ фоида намедиҳад ва URL-и `/sitemap.xml`
// -ро мешиканад (Search Console аз нав бақайдгирӣ мехост). Вақте як tenant ба
// ҳадди 50 000 наздик шавад, гузариш ЯК қадам аст ва ҳеҷ кори backend талаб
// намекунад: `generateSitemaps` эълон карда мешавад ва ҳар id ҳамон endpoint-ро
// бо `?section=<id>` мехонад — маҳз барои ҳамин `sections` аллакай дода мешавад.
//
// ХАТТИ МУДОФИА: ҳар роҳи омада пеш аз ба XML афтодан аз `isSafeSitemapPath`
// мегузарад. Сарҳади оммавӣ бояд ҳатто дар сурати вайрон шудани маълумоти
// backend ҳеҷ гоҳ URL-и БЕГОНА (`//evil.tld`, `https://evil.tld`) ба sitemap
// нанависад — sitemap-и заҳролуд ба crawler мисли тасдиқи худи сайт менамояд.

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
  sections?: string[];
}

/** Роҳи дохилии бехатар: `/tg`, `/tg/projects/a-1` — БЕ схема, БЕ `//`, БЕ `.`. */
const SAFE_PATH = /^(?:\/[a-z0-9][a-z0-9_-]*){1,5}$/;

/** Коди locale-и hreflang — ҳамон се локали қарордод. */
const SAFE_LOCALE = /^[a-z]{2}(?:-[A-Za-z0-9]{2,8})?$/;

export function isSafeSitemapPath(path: unknown): path is string {
  return typeof path === "string" && SAFE_PATH.test(path);
}

// Publish/unpublish-и project/building бояд дар sitemap фавран намоён бошад.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [data, context] = await Promise.all([
    fetchSiteResource<SitemapResponse>("/site/sitemap/"),
    publicRequestContext(),
  ]);
  if (!data || !Array.isArray(data.entries) || context.origin === "") return [];

  const base = `${context.origin}${context.prefix}`;
  const seen = new Set<string>();
  const items: MetadataRoute.Sitemap = [];

  for (const entry of data.entries) {
    if (!isSafeSitemapPath(entry?.path)) continue;
    const url = `${base}${entry.path}`;
    // Дубликат дар як sitemap хатои Search Console аст; ду манбаъ (масалан
    // саҳифаи статикии CMS бо slug-и `about`) метавонанд ҳамон роҳро диҳанд.
    if (seen.has(url)) continue;
    seen.add(url);

    const languages: Record<string, string> = {};
    for (const alternate of entry.alternates ?? []) {
      if (!SAFE_LOCALE.test(alternate?.locale ?? "")) continue;
      if (!isSafeSitemapPath(alternate?.path)) continue;
      languages[alternate.locale] = `${base}${alternate.path}`;
    }

    const item: MetadataRoute.Sitemap[number] = {
      url,
      alternates: Object.keys(languages).length > 0 ? { languages } : undefined,
    };
    if (entry.lastmod) {
      const lastModified = new Date(entry.lastmod);
      if (!Number.isNaN(lastModified.getTime())) item.lastModified = lastModified;
    }
    items.push(item);
  }

  return items;
}
