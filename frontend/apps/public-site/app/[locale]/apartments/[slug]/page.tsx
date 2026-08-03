// Саҳифаи SSR-и тафсилоти квартира (Phase 4.6).
//
// SEO:
//   * саҳифаи квартираи НАШРШУДА `index, follow` мегирад — ин сафҳаи мазмуни
//     аслӣ аст, на варианти филтри каталог;
//   * `preview_token` -> `noindex, nofollow`;
//   * `canonical` ва `robots` ҳарду аз BACKEND меоянд (`seo`-и ҷавоб), то
//     сарҳади оммавӣ як манбаи ҳақиқат дошта бошад;
//   * `hreflang` барои ҳар се локал бо ҲАМОН slug.
//
// REDIRECT: агар slug-и дархостшуда бо slug-и КАНОНӢ фарқ кунад (таърихи
// redirect-и backend), саҳифа 308-и доимӣ медиҳад. Маҳз дар ин ҷо, на дар
// backend: fetch-и SSR redirect-и HTTP-ро худаш пайгирӣ мекунад ва меҳмон
// онро ҳеҷ гоҳ намедид — яъне ду URL-и якхела барои crawler боқӣ мемонд.

import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { DEFAULT_LOCALE, LOCALES, translate, type Locale } from "@buildhub/i18n";

import { fetchBootstrap, publicRequestContext, resolutionHeaders } from "../../../../lib/bootstrap";
import { isPublicLocale } from "../../../../lib/tenant";
import { ApartmentDetail } from "../../../features/apartment-detail/ApartmentDetail";
import { fetchApartmentDetail, isApartmentMissing } from "../../../features/apartment-detail/api";
import {
  buildApartmentDetailJsonLd,
  serializeJsonLd,
} from "../../../features/apartment-detail/jsonLd";
import { APD } from "../../../features/apartment-detail/messages";
import type { ApartmentDetailResult } from "../../../features/apartment-detail/types";

import "../../../features/apartments/apartments.css";
import "../../../features/apartment-detail/detail.css";

interface PageProps {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function firstValue(value: string | string[] | undefined): string | null {
  if (typeof value === "string") return value;
  return Array.isArray(value) ? (value[0] ?? null) : null;
}

async function loadDetail(
  locale: Locale,
  slug: string,
  previewToken: string | null,
): Promise<ApartmentDetailResult> {
  const context = await publicRequestContext();
  return fetchApartmentDetail({
    slug,
    locale,
    headers: resolutionHeaders(context),
    previewToken,
  });
}

export async function generateMetadata({
  params,
  searchParams,
}: PageProps): Promise<Metadata> {
  const [route, query, context] = await Promise.all([
    params,
    searchParams,
    publicRequestContext(),
  ]);
  const locale: Locale = isPublicLocale(route.locale) ? route.locale : DEFAULT_LOCALE;
  const previewToken = firstValue(query.preview_token);
  const result = await loadDetail(locale, route.slug, previewToken);

  if (!result.ok) {
    // Саҳифаи набуда ҳеҷ гоҳ индекс намешавад — вале матни хатои дохилӣ ҳам
    // ба `<title>` намебарояд.
    return {
      title: translate(locale, APD.notFoundTitle),
      robots: { index: false, follow: false },
    };
  }

  const detail = result.data;
  const languages: Record<string, string> = {};
  for (const language of LOCALES) {
    languages[language] =
      `${context.origin}${context.prefix}/${language}/apartments/${detail.slug}`;
  }
  const indexable = detail.seo.robots.startsWith("index") && !previewToken;

  return {
    title: detail.seo.title || detail.title,
    description: detail.seo.description || translate(locale, APD.metaDescription),
    alternates: {
      canonical: `${context.origin}${context.prefix}${detail.seo.canonical_path}`,
      languages,
    },
    openGraph: {
      title: detail.seo.title || detail.title,
      description: detail.seo.description,
      images: detail.seo.image ? [{ url: detail.seo.image }] : undefined,
    },
    robots: indexable ? undefined : { index: false, follow: false },
  };
}

export default async function ApartmentDetailPage({ params, searchParams }: PageProps) {
  const [route, query, bootstrap, context] = await Promise.all([
    params,
    searchParams,
    fetchBootstrap(),
    publicRequestContext(),
  ]);
  if (!bootstrap) return null;
  // Feature хомӯш -> 404-и локализатсияшуда (ҳамон қоидаи каталог).
  if (!bootstrap.features.apartments) notFound();

  const locale: Locale = isPublicLocale(route.locale) ? route.locale : DEFAULT_LOCALE;
  const previewToken = firstValue(query.preview_token);
  const result = await loadDetail(locale, route.slug, previewToken);

  if (!result.ok) {
    if (isApartmentMissing(result.error.code, result.error.status)) notFound();
    // Хатои шабака/сервер: `notFound` ин ҷо дурӯғ мебуд — Next саҳифаи хатои
    // худро нишон медиҳад ва crawler 500 мегирад, на 404.
    throw new Error(`apartment_detail_failed:${result.error.code}`);
  }

  const detail = result.data;
  // *** ЧАРО МУҚОИСАИ ДАҚИҚ, НА `toLowerCase()` ***
  // Ҷустуҷӯи backend `__iexact` аст, бинобар ин `/apartments/APT-101` ҳамон
  // объектро меёбад ва бо муқоисаи ба ҳарфи хурд овардашуда «каноникӣ»
  // ҳисоб мешуд — саҳифа 200-и ДУБЛИКАТ медод, на 308. Барои crawler ин ду
  // URL-и мустақил бо мазмуни якхела аст. Ҳамон қоидае, ки барои лоиҳа,
  // бино ва мазмуни CMS ҷорӣ шуд.
  if (detail.slug !== route.slug) {
    const target = `${context.prefix}/${locale}/apartments/${detail.slug}`;
    permanentRedirect(previewToken ? `${target}?preview_token=${previewToken}` : target);
  }

  const canonical = `${context.origin}${context.prefix}${detail.seo.canonical_path}`;
  const jsonLd = previewToken
    ? null
    : buildApartmentDetailJsonLd({
        detail,
        locale,
        siteBase: `${context.origin}${context.prefix}`,
        homeUrl: `${context.origin}${context.prefix}/${locale}`,
        canonical,
        organizationName: bootstrap.company.name,
        organizationLogo: bootstrap.company.logo_url || bootstrap.branding.logo,
        siteName: bootstrap.site.name,
      });

  return (
    <div className="pub-container">
      {jsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
        />
      ) : null}
      <ApartmentDetail
        detail={detail}
        locale={locale}
        prefix={context.prefix}
        t={(key: string) => translate(locale, key)}
      />
    </div>
  );
}
