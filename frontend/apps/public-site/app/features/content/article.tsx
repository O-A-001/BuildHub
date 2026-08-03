// Пуркунандаи ЯГОНАи саҳифаи тафсилоти мазмун (news/blog/promotions/page).
//
// Ҳамон сабаби `./section.tsx`: чор route мантиқи якхела доранд (SSR,
// preview-и имзошуда, canonical, JSON-LD, 404, redirect-и каноникӣ), ва чор
// нусхаи он ҳатман аз ҳам дур мешуданд.

import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { DEFAULT_LOCALE, translate, type Locale } from "@buildhub/i18n";

import {
  fetchBootstrap,
  publicRequestContext,
  resolutionHeaders,
} from "../../../lib/bootstrap";
import {
  fetchCanonicalPath,
  isRedirectKind,
  withPreviewToken,
} from "../../../lib/canonicalRedirect";
import { isPublicLocale } from "../../../lib/tenant";

import { fetchContentDetail } from "./api";
import { ContentArticle } from "./ContentArticle";
import { buildArticleJsonLd, serializeJsonLd } from "./jsonLd";
import { sectionTitleKey, type SectionKey } from "./messages";
import type { ContentType } from "./types";

export interface ArticleRouteProps {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export interface ArticleConfig {
  contentType: ContentType;
  /** Сегменти рӯйхат; `null` барои саҳифаи статикӣ (он рӯйхат надорад). */
  section: SectionKey | null;
  feature: "blog" | "promotions" | null;
}

function firstValue(value: string | string[] | undefined): string | null {
  if (typeof value === "string") return value;
  return Array.isArray(value) ? (value[0] ?? null) : null;
}

export async function buildArticleMetadata(
  config: ArticleConfig,
  props: ArticleRouteProps,
): Promise<Metadata> {
  const [{ locale: rawLocale, slug }, rawQuery, bootstrap, context] = await Promise.all([
    props.params,
    props.searchParams,
    fetchBootstrap(),
    publicRequestContext(),
  ]);
  const locale: Locale = isPublicLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const previewToken = firstValue(rawQuery.preview_token);
  const result = await fetchContentDetail(config.contentType, slug, {
    locale,
    headers: resolutionHeaders(context),
    previewToken,
  });
  const segment = config.section ? `/${config.section}` : "";
  if (!result.ok) {
    return { title: bootstrap?.site.name ?? "", robots: { index: false, follow: false } };
  }
  const item = result.data;
  // `item.slug`, на `slug`-и дархостшуда: ҷустуҷӯи backend `__iexact` аст ва
  // canonical бояд ҳамеша ба ЯК шакли роҳ ишора кунад.
  const canonical = `${context.origin}${context.prefix}/${locale}${segment}/${item.slug}`;
  return {
    title: `${item.seo.title || item.title}${bootstrap ? ` — ${bootstrap.site.name}` : ""}`,
    description: item.seo.description,
    alternates: {
      canonical,
      // hreflang: ТАНҲО локалҳое, ки snapshot воқеан дорад — пайванд ба
      // тарҷумаи набуда сигнали бад ба crawler мефиристад.
      languages: Object.fromEntries(
        item.available_locales.map((alt) => [
          alt,
          `${context.origin}${context.prefix}/${alt}${segment}/${item.slug}`,
        ]),
      ),
    },
    openGraph: {
      type: "article",
      title: item.seo.title || item.title,
      description: item.seo.description,
      url: canonical,
      ...(item.seo.og_image ? { images: [{ url: item.seo.og_image }] } : {}),
      ...(item.published_at ? { publishedTime: item.published_at } : {}),
    },
    // Пешнамоиш ҲЕҶ ГОҲ индекс намешавад.
    ...(previewToken ? { robots: { index: false, follow: false } } : {}),
  };
}

export async function ArticlePage({
  config,
  props,
}: {
  config: ArticleConfig;
  props: ArticleRouteProps;
}) {
  const [{ locale: rawLocale, slug }, rawQuery, bootstrap, context] = await Promise.all([
    props.params,
    props.searchParams,
    fetchBootstrap(),
    publicRequestContext(),
  ]);
  if (!bootstrap) return null;
  if (config.feature && !bootstrap.features[config.feature]) notFound();

  const locale: Locale = isPublicLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const previewToken = firstValue(rawQuery.preview_token);
  const t = (key: string) => translate(locale, key);

  const headers = resolutionHeaders(context);
  const result = await fetchContentDetail(config.contentType, slug, {
    locale,
    headers,
    previewToken,
  });
  const segment = config.section ? `/${config.section}` : "";
  if (!result.ok) {
    // Пеш аз 404 як бор ҳадафи каноникӣ пурсида мешавад: slug метавонад
    // КӮҲНА бошад (муҳаррир номро иваз кард), ва он гоҳ пайванди беруна бояд
    // 308 гирад, на 404. `faq`/`banner` саҳифаи тафсилот надоранд, бинобар ин
    // навъи ҳадаф guard дорад.
    const kind = isRedirectKind(config.contentType) ? config.contentType : null;
    const target = kind
      ? await fetchCanonicalPath({ kind, slug, locale, headers })
      : null;
    if (target) permanentRedirect(withPreviewToken(`${context.prefix}${target}`, previewToken));
    // «Нест» ва «нашр нашуд» ҳарду 404-и якхела медиҳанд — фарқи онҳо худаш
    // мавҷудияти draft-ро ошкор мекард.
    notFound();
  }

  const item = result.data;
  // Ҷустуҷӯи оммавӣ `__iexact` аст, пас `/tg/news/MY-POST` то ин ҷо 200-и
  // ДУБЛИКАТ медод. Муқоиса маҳаллист: ҷавоб аллакай slug-и каноникӣ дорад.
  if (item.slug !== slug) {
    const target = `${context.prefix}/${locale}${segment}/${item.slug}`;
    permanentRedirect(withPreviewToken(target, previewToken));
  }

  const canonical = `${context.origin}${context.prefix}/${locale}${segment}/${item.slug}`;
  const backHref = config.section
    ? `${context.prefix}/${locale}/${config.section}`
    : null;

  const jsonLd = buildArticleJsonLd({
    item,
    canonical,
    siteName: bootstrap.site.name,
    organizationName: bootstrap.company.name,
    organizationLogo: bootstrap.company.logo_url || bootstrap.branding.logo,
    breadcrumbs: config.section
      ? [
          {
            name: t(sectionTitleKey(config.section)),
            url: `${context.origin}${context.prefix}/${locale}/${config.section}`,
          },
          { name: item.title, url: canonical },
        ]
      : [{ name: item.title, url: canonical }],
    // Пешнамоиш JSON-LD намегирад: саҳифаи `noindex` набояд маълумоти сохторӣ
    // диҳад — ин ду сигнали зиддунақиз аст.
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
        backHref={backHref}
        t={t}
        preview={Boolean(previewToken)}
      />
    </div>
  );
}
