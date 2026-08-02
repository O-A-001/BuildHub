// Саҳифаи SSR-и каталоги хонаҳо (Phase 4.5 §9).
//
// SEO:
//   * route-и БАЗАВӢ (бе ягон параметр) индексатсия мешавад;
//   * ҳар вариант бо филтр/ҷустуҷӯ/саҳифа/тартиб -> `noindex, follow`;
//   * `canonical` ҲАМЕША ба route-и базавӣ ишора мекунад — вагарна ҳазорон
//     комбинатсияи филтр ҳамчун саҳифаи ҷудогона индексатсия мешуд;
//   * пешнамоиш (`preview_token`) -> `noindex, nofollow`.
//
// Маълумоти саҳифаи аввал дар СЕРВЕР гирифта мешавад: crawler ва корбари бе
// JS натиҷаи воқеиро мебинанд, ва браузер барои ҳамон филтр дархости
// такрорӣ намефиристад.

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DEFAULT_LOCALE, translate, type Locale } from "@buildhub/i18n";

import { fetchBootstrap, publicRequestContext, resolutionHeaders } from "../../../lib/bootstrap";
import { isPublicLocale } from "../../../lib/tenant";
import { fetchApartmentCatalog } from "../../features/apartments/api";
import { ApartmentCatalog } from "../../features/apartments/ApartmentCatalog";
import { APT } from "../../features/apartments/messages";
import { CatalogSkeleton } from "../../features/apartments/CatalogStates";
import {
  buildApartmentCatalogJsonLd,
  serializeJsonLd,
} from "../../features/apartments/jsonLd";
import {
  isApartmentQueryFiltered,
  parseApartmentQuery,
} from "../../features/apartments/query";

import "../../features/apartments/apartments.css";

/**
 * Route-и тафсилоти хона дар Phase 4.6 меояд.
 *
 * То он вақт кортҳо ҲЕҶ ГОҲ ба роҳи набуда истинод намедиҳанд — CTA ба
 * саҳифаи тамос мебарад. Ин доимии сохт аст, на танзими tenant: route дар
 * худи app вуҷуд надорад.
 */
const APARTMENT_DETAIL_ROUTE_ENABLED = false;

interface PageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function firstValue(value: string | string[] | undefined): string | null {
  if (typeof value === "string") return value;
  return Array.isArray(value) ? (value[0] ?? null) : null;
}

export async function generateMetadata({
  params,
  searchParams,
}: PageProps): Promise<Metadata> {
  const [{ locale: rawLocale }, query, bootstrap, context] = await Promise.all([
    params,
    searchParams,
    fetchBootstrap(),
    publicRequestContext(),
  ]);
  const locale: Locale = isPublicLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const parsed = parseApartmentQuery(query);
  const previewToken = firstValue(query.preview_token);
  const filtered = isApartmentQueryFiltered(parsed);
  const canonical = `${context.origin}${context.prefix}/${locale}/apartments`;
  const title = `${translate(locale, APT.pageTitle)}${
    bootstrap ? ` — ${bootstrap.site.name}` : ""
  }`;

  return {
    title,
    description: translate(locale, APT.metaDescription),
    alternates: { canonical },
    robots: previewToken
      ? { index: false, follow: false }
      : filtered
        ? { index: false, follow: true }
        : undefined,
  };
}

export default async function ApartmentsPage({ params, searchParams }: PageProps) {
  const [{ locale: rawLocale }, rawQuery, bootstrap, context] = await Promise.all([
    params,
    searchParams,
    fetchBootstrap(),
    publicRequestContext(),
  ]);
  if (!bootstrap) return null;
  // Feature хомӯш -> 404-и локализатсияшуда (§7.5-и қарордоди Phase 4.1).
  if (!bootstrap.features.apartments) notFound();

  const locale: Locale = isPublicLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const query = parseApartmentQuery(rawQuery);
  const previewToken = firstValue(rawQuery.preview_token);

  const initial = await fetchApartmentCatalog({
    locale,
    query,
    headers: resolutionHeaders(context),
    previewToken,
  });

  // JSON-LD (§53): танҳо route-и БАЗАВИИ индексшаванда. Ҳамон шарти
  // `generateMetadata` — вагарна саҳифаи `noindex` маълумоти сохторӣ
  // медод, яъне ба crawler ду сигнали зиддунақиз мерасид.
  const jsonLd = buildApartmentCatalogJsonLd({
    locale,
    siteBase: `${context.origin}${context.prefix}`,
    homeUrl: `${context.origin}${context.prefix}/${locale}`,
    canonical: `${context.origin}${context.prefix}/${locale}/apartments`,
    organizationName: bootstrap.company.name,
    organizationLogo: bootstrap.company.logo_url || bootstrap.branding.logo,
    siteName: bootstrap.site.name,
    pageTitle: translate(locale, APT.pageTitle),
    pageDescription: translate(locale, APT.metaDescription),
    items: initial.ok ? initial.data.results : null,
    indexable: !previewToken && !isApartmentQueryFiltered(query),
    detailEnabled: APARTMENT_DETAIL_ROUTE_ENABLED,
  });

  return (
    <div className="pub-container">
      {jsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
        />
      ) : null}
      <header className="apt-page-heading">
        <p className="landing-eyebrow">{bootstrap.company.name}</p>
        <h1>{translate(locale, APT.pageTitle)}</h1>
        <p>{translate(locale, APT.pageSubtitle)}</p>
      </header>
      <Suspense
        fallback={
          <CatalogSkeleton
            count={query.page_size}
            t={(key: string) => translate(locale, key)}
          />
        }
      >
        <ApartmentCatalog
          initialData={initial.ok ? initial.data : null}
          initialQuery={initial.ok ? query : null}
          detailEnabled={APARTMENT_DETAIL_ROUTE_ENABLED}
          previewToken={previewToken}
        />
      </Suspense>
    </div>
  );
}
