// Саҳифаи SSR-и ҷустуҷӯи ягона (Phase 4.7).
//
// SEO:
//   * саҳифаи ҷустуҷӯ ҲЕҶ ГОҲ индексатсия намешавад (`noindex, follow`).
//     Ҳар пурсиш саҳифаи нав месозад; индексатсияи онҳо бюҷети crawl-и
//     tenant-ро мехӯрад ва натиҷаи ҷустуҷӯ дар натиҷаи ҷустуҷӯи Google
//     («search within search») аз ҷониби худи Google номатлуб эълон шудааст;
//   * `canonical` ҲАМЕША ба route-и базавӣ ишора мекунад;
//   * саҳифа дар `sitemap.xml` НЕСТ (`build_sitemap_entries` онро надорад).
//
// Натиҷаи пурсиши аввал дар СЕРВЕР гирифта мешавад: корбари бе JS (ва
// ҳаволаи нусхагирифта) натиҷаи воқеиро мебинад, ва браузер барои ҳамон
// пурсиш дархости такрорӣ намефиристад.

import type { Metadata } from "next";
import { Suspense } from "react";
import { DEFAULT_LOCALE, translate, type Locale } from "@buildhub/i18n";

import { fetchBootstrap, publicRequestContext, resolutionHeaders } from "../../../lib/bootstrap";
import { isPublicLocale } from "../../../lib/tenant";
import { fetchSearch } from "../../features/search/api";
import { isSearchQueryReady, parseSearchQuery } from "../../features/search/query";
import { SEARCH } from "../../features/search/messages";
import { SearchSkeleton } from "../../features/search/SearchStates";
import { SearchView } from "../../features/search/SearchView";

import "../../features/search/search.css";

interface PageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const [{ locale: rawLocale }, bootstrap, context] = await Promise.all([
    params,
    fetchBootstrap(),
    publicRequestContext(),
  ]);
  const locale: Locale = isPublicLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  return {
    title: `${translate(locale, SEARCH.pageTitle)}${bootstrap ? ` — ${bootstrap.site.name}` : ""}`,
    description: translate(locale, SEARCH.metaDescription),
    alternates: { canonical: `${context.origin}${context.prefix}/${locale}/search` },
    // Ҳамеша `noindex` — ҳатто барои route-и БАЗАВӢ: саҳифаи холии ҷустуҷӯ
    // барои индекс ҳеҷ арзише надорад ва танҳо дубликат месозад.
    robots: { index: false, follow: true },
  };
}

export default async function SearchPage({ params, searchParams }: PageProps) {
  const [{ locale: rawLocale }, rawQuery, bootstrap, context] = await Promise.all([
    params,
    searchParams,
    fetchBootstrap(),
    publicRequestContext(),
  ]);
  if (!bootstrap) return null;

  const locale: Locale = isPublicLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const query = parseSearchQuery(rawQuery);

  // Пурсиши кӯтоҳ ба backend НАМЕРАВАД: он ба ҳар ҳол 400 медод ва корбар ба
  // ҷои даъвати оддӣ экрани хато медид.
  const initial = isSearchQueryReady(query)
    ? await fetchSearch({ locale, query, headers: resolutionHeaders(context) })
    : null;

  return (
    <div className="pub-container">
      <header className="search-page-heading">
        <p className="landing-eyebrow">{bootstrap.company.name}</p>
        <h1>{translate(locale, SEARCH.pageTitle)}</h1>
        <p>{translate(locale, SEARCH.pageSubtitle)}</p>
      </header>
      <Suspense
        fallback={<SearchSkeleton count={5} t={(key: string) => translate(locale, key)} />}
      >
        <SearchView
          initialData={initial !== null && initial.ok ? initial.data : null}
          initialQuery={initial !== null && initial.ok ? query : null}
        />
      </Suspense>
    </div>
  );
}
