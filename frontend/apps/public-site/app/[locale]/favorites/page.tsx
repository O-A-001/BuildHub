// Саҳифаи дилхоҳҳо (Phase 4.11).
//
// SEO: саҳифа ҲОЛАТИ ШАХСИИ браузер аст ва барои ҳар корбар мазмуни дигар
// дорад — бинобар ин ҳамеша `noindex, follow`. Ба sitemap НАМЕАФТАД
// (sitemap танҳо route-ҳои мазмунӣ дорад).
//
// Мазмун пурра клиентист: манбаи ҳақиқат `localStorage`-и браузер аст ва
// сервер онро намедонад. Ин ҷо танҳо қабати серверӣ мемонад: bootstrap,
// санҷиши feature ва metadata.

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DEFAULT_LOCALE, translate, type Locale } from "@buildhub/i18n";

import { fetchBootstrap } from "../../../lib/bootstrap";
import { isPublicLocale } from "../../../lib/tenant";
import { FavoritesView } from "../../features/favorites/FavoritesView";
import { FAV } from "../../features/favorites/messages";

import "../../features/favorites/favorites.css";
import "../../features/compare/compare.css";

/** Route-и тафсилоти квартира дар Phase 4.6 меояд (ҳанӯз вуҷуд надорад). */
const APARTMENT_DETAIL_ROUTE_ENABLED = false;

interface PageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const [{ locale: rawLocale }, bootstrap] = await Promise.all([params, fetchBootstrap()]);
  const locale: Locale = isPublicLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const title = `${translate(locale, FAV.title)}${bootstrap ? ` — ${bootstrap.site.name}` : ""}`;
  return {
    title,
    description: translate(locale, FAV.metaDescription),
    robots: { index: false, follow: true },
  };
}

export default async function FavoritesPage({ params }: PageProps) {
  const [{ locale: rawLocale }, bootstrap] = await Promise.all([params, fetchBootstrap()]);
  if (!bootstrap) return null;
  // Feature хомӯш -> 404-и локализатсияшуда (ҳамон намунаи каталог).
  if (!bootstrap.features.favorites) notFound();
  void rawLocale;

  return (
    <div className="pub-container">
      <FavoritesView
        detailEnabled={APARTMENT_DETAIL_ROUTE_ENABLED}
        compareEnabled={bootstrap.features.compare}
      />
    </div>
  );
}
