// Пуркунандаи ЯГОНАи саҳифаи бахши мазмун (news / blog / promotions).
//
// Ҳар се route мантиқи АЙНАН якхела доранд: бахшро аз URL мехонанд, feature-ро
// месанҷанд, SSR-и саҳифаи аввалро мегиранд ва ҳамон рӯйхатро render мекунанд.
// Се нусхаи ин мантиқ ҳатман аз ҳам дур мешуданд (масалан canonical дар яке
// фаромӯш мешуд), бинобар ин ҳар route танҳо параметрҳои худро медиҳад.

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DEFAULT_LOCALE, translate, type Locale } from "@buildhub/i18n";

import {
  fetchBootstrap,
  publicRequestContext,
  resolutionHeaders,
} from "../../../lib/bootstrap";
import { isPublicLocale } from "../../../lib/tenant";

import { fetchContentList } from "./api";
import { ContentErrorState } from "./ContentStates";
import { ContentList } from "./ContentList";
import { sectionMetaKey, sectionSubtitleKey, sectionTitleKey, type SectionKey } from "./messages";
import { CONTENT_SORTS, type ContentSort, type ContentType } from "./types";

export interface SectionRouteProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export interface SectionConfig {
  /** Навъи мазмун дар backend. */
  contentType: ContentType;
  /** Сегменти route ва калиди луғат. */
  section: SectionKey;
  /** Парчами feature-и bootstrap; `null` = ҳамеша дастрас. */
  feature: "blog" | "promotions" | null;
}

function firstValue(value: string | string[] | undefined): string | null {
  if (typeof value === "string") return value;
  return Array.isArray(value) ? (value[0] ?? null) : null;
}

/** Параметрҳои рӯйхат аз URL — қимати НОДУРУСТ хомӯшона тоза мешавад. */
export function parseSectionQuery(raw: Record<string, string | string[] | undefined>): {
  page: number;
  sort: ContentSort;
  category: string | null;
} {
  const rawPage = Number.parseInt(firstValue(raw.page) ?? "", 10);
  const rawSort = firstValue(raw.sort);
  const rawCategory = firstValue(raw.category);
  return {
    page: Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1,
    sort: CONTENT_SORTS.includes(rawSort as ContentSort) ? (rawSort as ContentSort) : "newest",
    // Slug-и рубрика танҳо аз аломатҳои бехатар иборат буда метавонад;
    // ҳар чизи дигар ҳамчун «филтр нест» хонда мешавад.
    category: rawCategory && /^[a-z0-9-]{1,80}$/.test(rawCategory) ? rawCategory : null,
  };
}

/** Оё URL филтр дорад (яъне саҳифа бояд `noindex, follow` бошад). */
export function isSectionFiltered(query: {
  page: number;
  sort: ContentSort;
  category: string | null;
}): boolean {
  return query.page !== 1 || query.sort !== "newest" || query.category !== null;
}

export async function buildSectionMetadata(
  config: SectionConfig,
  props: SectionRouteProps,
): Promise<Metadata> {
  const [{ locale: rawLocale }, rawQuery, bootstrap, context] = await Promise.all([
    props.params,
    props.searchParams,
    fetchBootstrap(),
    publicRequestContext(),
  ]);
  const locale: Locale = isPublicLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const query = parseSectionQuery(rawQuery);
  // `canonical` ҲАМЕША ба route-и базавӣ ишора мекунад — вагарна ҳар
  // комбинатсияи филтр саҳифаи ҷудогонаи индексшаванда мешуд ва бюҷети
  // crawl-и tenant-ро мехӯрд.
  const canonical = `${context.origin}${context.prefix}/${locale}/${config.section}`;
  const title = `${translate(locale, sectionTitleKey(config.section))}${
    bootstrap ? ` — ${bootstrap.site.name}` : ""
  }`;
  return {
    title,
    description: translate(locale, sectionMetaKey(config.section)),
    alternates: { canonical },
    ...(isSectionFiltered(query) ? { robots: { index: false, follow: true } } : {}),
  };
}

export async function SectionPage({
  config,
  props,
}: {
  config: SectionConfig;
  props: SectionRouteProps;
}) {
  const [{ locale: rawLocale }, rawQuery, bootstrap, context] = await Promise.all([
    props.params,
    props.searchParams,
    fetchBootstrap(),
    publicRequestContext(),
  ]);
  if (!bootstrap) return null;
  // Feature хомӯш → 404-и локализатсияшуда (ҳамон қоидаи Phase 4.1 §7.5).
  if (config.feature && !bootstrap.features[config.feature]) notFound();

  const locale: Locale = isPublicLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const query = parseSectionQuery(rawQuery);
  const t = (key: string) => translate(locale, key);

  const result = await fetchContentList(config.contentType, {
    locale,
    headers: resolutionHeaders(context),
    query: { page: query.page, sort: query.sort, category: query.category },
  });

  // Саҳифаи берун аз ҳудуд дар backend 404 медиҳад — ҳамон 404-и Next
  // бармегардад, то crawler ҳазорон саҳифаи нестро индекс накунад.
  if (!result.ok && result.error.status === 404) notFound();

  const basePath = `${context.prefix}/${locale}/${config.section}`;

  return (
    <div className="pub-container">
      <header className="cnt-page-heading">
        <p className="landing-eyebrow">{bootstrap.company.name}</p>
        <h1>{t(sectionTitleKey(config.section))}</h1>
        <p>{t(sectionSubtitleKey(config.section))}</p>
      </header>
      {result.ok ? (
        <ContentList
          data={result.data}
          locale={locale}
          prefix={context.prefix}
          basePath={basePath}
          activeCategory={query.category}
          activeSort={query.sort}
          t={t}
        />
      ) : (
        <ContentErrorState t={t} />
      )}
    </div>
  );
}
