// Саҳифаи СТАТИКИИ tenant (`/{locale}/{slug}` — Privacy, Terms, About-и худӣ…).
//
// ЧАРО ИН ҶО ROUTE НЕСТ, БАЛКИ ФУНКСИЯ
// ------------------------------------
// Дар `app/[locale]/` аллакай catch-all-и `[...rest]` вуҷуд дорад (Phase 4.1).
// Next.js дар ЯК сатҳ ду сегменти динамикии гуногун (`[pageSlug]` ва
// `[...rest]`) намегузорад — build бо хатои «different slug names for the same
// dynamic path» меафтад. Бинобар ин route-и нав сохта НАМЕШАВАД: ҳамон
// `[...rest]/page.tsx` ин ҳалкунандаро даъват мекунад, ва он худаш қарор
// мегирад, ки роҳ саҳифаи статикист ё 404.
//
// REDIRECT: ҷустуҷӯи оммавӣ дар backend `__iexact` аст, пас `/tg/PRIVACY`
// ҲАМОН саҳифаро бо коди 200 медод — дубликати классикӣ барои crawler.
// Ҳоло ҳар шакли ғайриканоникӣ 308-и доимӣ мегирад, ва slug-и бегона пеш аз
// 404 як бор аз `/site/redirect/` пурсида мешавад (таърихи иваз кардани slug).

import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { DEFAULT_LOCALE, translate, type Locale } from "@buildhub/i18n";

import {
  fetchBootstrap,
  publicRequestContext,
  resolutionHeaders,
} from "../../../lib/bootstrap";
import { fetchCanonicalPath, withPreviewToken } from "../../../lib/canonicalRedirect";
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
 *
 * Алифбо АЙНАН ҳамон `redirects._SAFE_SEGMENT_RE`-и backend аст, вале бо
 * ҳарфҳои КАЛОН низ. Ҳарфи калон қасдан қабул мешавад: `/tg/Privacy` бояд
 * 308-и каноникӣ гирад, на 404 — вагарна пайванди беруна бо ҳарфи калон
 * (масалан аз почтаи реклама) меҳмонро ба саҳифаи хато мебурд.
 */
export function staticPageSlug(rest: string[] | undefined): string | null {
  if (!rest || rest.length !== 1) return null;
  const slug = rest[0] ?? "";
  return /^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/.test(slug) ? slug : null;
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
  // `item.slug`, на `slug`-и дархостшуда: ҷустуҷӯ `__iexact` аст, пас
  // `/tg/PRIVACY` бояд ба ҳамон canonical-и `/tg/privacy` ишора кунад.
  const canonical = `${context.origin}${context.prefix}/${locale}/${item.slug}`;
  return {
    title: `${item.seo.title || item.title}${bootstrap ? ` — ${bootstrap.site.name}` : ""}`,
    description: item.seo.description,
    alternates: {
      canonical,
      languages: Object.fromEntries(
        item.available_locales.map((alt) => [
          alt,
          `${context.origin}${context.prefix}/${alt}/${item.slug}`,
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

  const headers = resolutionHeaders(context);
  const result = await fetchContentDetail("page", slug, {
    locale,
    headers,
    previewToken,
  });
  if (!result.ok) {
    // Slug-и бегона метавонад slug-и КӮҲНАИ ҳамон саҳифа бошад — пеш аз
    // 404 як бор ҳадафи каноникӣ пурсида мешавад. `null` = ҳақиқатан нест
    // (ё нонашр, ё tenant-и дигар) → ҳамон 404-и локализатсияшуда.
    const target = await fetchCanonicalPath({ kind: "page", slug, locale, headers });
    if (target) permanentRedirect(withPreviewToken(`${context.prefix}${target}`, previewToken));
    notFound();
  }

  const item = result.data;
  // Шакли ғайриканоникии ҳамон slug (`/tg/PRIVACY`) 200-и ДУБЛИКАТ медод;
  // ҳоло он 308 мегирад. Муқоиса маҳаллист — ҷавоб аллакай slug-и каноникӣ
  // дорад ва дархости дуюм ба `/site/redirect/` беҳуда мебуд.
  if (item.slug !== slug) {
    const target = `${context.prefix}/${locale}/${item.slug}`;
    permanentRedirect(withPreviewToken(target, previewToken));
  }

  const canonical = `${context.origin}${context.prefix}/${locale}/${item.slug}`;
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
