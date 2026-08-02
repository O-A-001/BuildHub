// Саҳифаи СТАТИКИИ tenant (`/{locale}/{slug}` — Privacy, Terms, About-и худӣ…).
//
// ЧАРО ИН ҶО ROUTE НЕСТ
// ---------------------
// Дар `app/[locale]/` аллакай catch-all-и `[...rest]` вуҷуд дорад (Phase 4.1),
// ки ҳар роҳи номаълумро 404 мекунад. Next.js дар ЯК сатҳ ду сегменти
// динамикии гуногун (`[pageSlug]` ва `[...rest]`) намегузорад — build бо
// хатои «different slug names for the same dynamic path» меафтад.
//
// Бинобар ин Phase 4.12 route-и нав НАМЕСОЗАД, балки ҳалкунандаро ҳамчун
// функсия медиҳад. Васлкунӣ як тағйири хурди `[...rest]/page.tsx` аст (файли
// фазаи 4.1) ва дар `needs_from_orchestrator` ошкоро навишта шудааст:
//
// ```tsx
// export default async function CatchAllPage(props: StaticPageRouteProps) {
//   return StaticPageRoute(props);   // сегменти ЯГОНА → саҳифаи статикӣ
// }                                   // ҳар чизи дигар → notFound()
// ```
//
// То он вақт саҳифаи статикӣ дар API ва dashboard пурра кор мекунад, вале
// route-и оммавии он ҳанӯз кушода нест — ва маҳз ин ҳолат ҳуҷҷатнок аст, на
// «URL-и дуюми ҳамон мазмун», ки SEO-и tenant-ро мешикаст.

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DEFAULT_LOCALE, translate, type Locale } from "@buildhub/i18n";

import {
  fetchBootstrap,
  publicRequestContext,
  resolutionHeaders,
} from "../../../lib/bootstrap";
import { isPublicLocale } from "../../../lib/tenant";

import { fetchContentDetail } from "./api";
import { ContentArticle } from "./ContentArticle";
import { buildArticleJsonLd, serializeJsonLd } from "./jsonLd";

export interface StaticPageRouteProps {
  params: Promise<{ locale: string; rest?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function firstValue(value: string | string[] | undefined): string | null {
  if (typeof value === "string") return value;
  return Array.isArray(value) ? (value[0] ?? null) : null;
}

/**
 * Slug-и саҳифаи статикӣ аз сегментҳои catch-all.
 *
 * ТАНҲО як сегмент қабул мешавад: `/tg/privacy` саҳифаи статикист, вале
 * `/tg/a/b` не — вагарна ҳар роҳи чуқури нодуруст як дархости беҳуда ба
 * backend мефиристод.
 */
export function staticPageSlug(rest: string[] | undefined): string | null {
  if (!rest || rest.length !== 1) return null;
  const slug = rest[0] ?? "";
  return /^[a-z0-9-]{1,100}$/.test(slug) ? slug : null;
}

export async function buildStaticPageMetadata(
  props: StaticPageRouteProps,
): Promise<Metadata> {
  const [{ locale: rawLocale, rest }, bootstrap, context] = await Promise.all([
    props.params,
    fetchBootstrap(),
    publicRequestContext(),
  ]);
  const locale: Locale = isPublicLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const slug = staticPageSlug(rest);
  if (!slug) return { robots: { index: false, follow: false } };
  const result = await fetchContentDetail("page", slug, {
    locale,
    headers: resolutionHeaders(context),
  });
  if (!result.ok) return { robots: { index: false, follow: false } };
  const item = result.data;
  const canonical = `${context.origin}${context.prefix}/${locale}/${slug}`;
  return {
    title: `${item.seo.title || item.title}${bootstrap ? ` — ${bootstrap.site.name}` : ""}`,
    description: item.seo.description,
    alternates: {
      canonical,
      languages: Object.fromEntries(
        item.available_locales.map((alt) => [
          alt,
          `${context.origin}${context.prefix}/${alt}/${slug}`,
        ]),
      ),
    },
  };
}

/** Саҳифаи статикӣ ё `notFound()` — ҳамон 404-и локализатсияшудаи catch-all. */
export async function StaticPageRoute(props: StaticPageRouteProps) {
  const [{ locale: rawLocale, rest }, rawQuery, bootstrap, context] = await Promise.all([
    props.params,
    props.searchParams,
    fetchBootstrap(),
    publicRequestContext(),
  ]);
  const slug = staticPageSlug(rest);
  if (!bootstrap || !slug) notFound();

  const locale: Locale = isPublicLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const previewToken = firstValue(rawQuery.preview_token);
  const t = (key: string) => translate(locale, key);

  const result = await fetchContentDetail("page", slug, {
    locale,
    headers: resolutionHeaders(context),
    previewToken,
  });
  if (!result.ok) notFound();

  const item = result.data;
  const canonical = `${context.origin}${context.prefix}/${locale}/${slug}`;
  const jsonLd = buildArticleJsonLd({
    item,
    canonical,
    siteName: bootstrap.site.name,
    organizationName: bootstrap.company.name,
    organizationLogo: bootstrap.company.logo_url || bootstrap.branding.logo,
    breadcrumbs: [{ name: item.title, url: canonical }],
    indexable: !previewToken,
  });

  return (
    <div className="pub-container">
      {jsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
        />
      ) : null}
      <ContentArticle
        item={item}
        locale={locale}
        backHref={null}
        t={t}
        preview={Boolean(previewToken)}
      />
    </div>
  );
}
