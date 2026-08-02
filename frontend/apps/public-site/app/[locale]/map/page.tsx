// Саҳифаи SSR-и харита ва ҷойгиршавӣ (Phase 4.8).
//
// SEO: ин route ПАРАМЕТР надорад — ҳеҷ филтр, ҳеҷ саҳифабандӣ, ҳеҷ тартиб.
// Бинобар ин масъалаи «ҳазорон комбинатсияи индексшаванда»-и каталоги 4.5 ин
// ҷо умуман вуҷуд надорад: саҳифа ҳамеша index/follow аст ва `canonical` ба
// худи ҳамин роҳ ишора мекунад.
//
// Маълумот дар СЕРВЕР гирифта мешавад: crawler ва корбари бе JS рӯйхати
// пурраи объектҳоро бо суроға ва истинодҳо мебинанд, ҳатто агар коди харита
// ҳеҷ гоҳ бор нашавад.

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DEFAULT_LOCALE, translate, type Locale } from "@buildhub/i18n";

import { fetchBootstrap, publicRequestContext, resolutionHeaders } from "../../../lib/bootstrap";
import { isPublicLocale } from "../../../lib/tenant";
import { fetchPublicLocations } from "../../features/map/api";
import { LocationsExplorer } from "../../features/map/LocationsExplorer";
import { MAP } from "../../features/map/messages";

import "../../features/map/map.css";

interface PageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const [{ locale: rawLocale }, bootstrap, context] = await Promise.all([
    params,
    fetchBootstrap(),
    publicRequestContext(),
  ]);
  const locale: Locale = isPublicLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const canonical = `${context.origin}${context.prefix}/${locale}/map`;
  const title = `${translate(locale, MAP.pageTitle)}${
    bootstrap ? ` — ${bootstrap.site.name}` : ""
  }`;
  return {
    title,
    description: translate(locale, MAP.metaDescription),
    alternates: { canonical },
  };
}

export default async function MapPage({ params }: PageProps) {
  const [{ locale: rawLocale }, bootstrap, context] = await Promise.all([
    params,
    fetchBootstrap(),
    publicRequestContext(),
  ]);
  if (!bootstrap) return null;
  // Feature хомӯш → 404-и локализатсияшуда (ҳамон қоидаи §7.5-и Phase 4.1).
  if (!bootstrap.features.map) notFound();

  const locale: Locale = isPublicLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const result = await fetchPublicLocations({
    locale,
    headers: resolutionHeaders(context),
  });

  return (
    <div className="pub-container">
      <header className="pubmap-page-heading">
        <p className="landing-eyebrow">{bootstrap.company.name}</p>
        <h1>{translate(locale, MAP.pageTitle)}</h1>
        <p>{translate(locale, MAP.pageSubtitle)}</p>
      </header>
      <LocationsExplorer data={result.ok ? result.data : null} />
    </div>
  );
}
