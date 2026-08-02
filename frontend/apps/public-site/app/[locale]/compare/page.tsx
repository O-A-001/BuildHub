// Саҳифаи муқоисаи квартираҳо (Phase 4.11).
//
// SEO: ҳамон сабаби саҳифаи дилхоҳҳо — ҳолати шахсӣ, ба ғайр аз он пайванди
// `?ids=` метавонад ҳазорон комбинатсия диҳад. Ҳамеша `noindex, follow`.
//
// `Suspense` ҳатмист: `CompareView` `useSearchParams()`-ро истифода мебарад
// ва Next бе ҳудуди Suspense ҳамаи саҳифаро ба render-и динамикӣ маҷбур
// мекунад (огоҳии `missing-suspense-with-csr-bailout`).

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DEFAULT_LOCALE, translate, type Locale } from "@buildhub/i18n";

import { fetchBootstrap } from "../../../lib/bootstrap";
import { isPublicLocale } from "../../../lib/tenant";
import { CompareView } from "../../features/compare/CompareView";
import { FAV } from "../../features/favorites/messages";

import "../../features/favorites/favorites.css";
import "../../features/compare/compare.css";

interface PageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const [{ locale: rawLocale }, bootstrap] = await Promise.all([params, fetchBootstrap()]);
  const locale: Locale = isPublicLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const title = `${translate(locale, FAV.compareTitle)}${
    bootstrap ? ` — ${bootstrap.site.name}` : ""
  }`;
  return {
    title,
    description: translate(locale, FAV.compareMetaDescription),
    robots: { index: false, follow: true },
  };
}

export default async function ComparePage({ params }: PageProps) {
  const [{ locale: rawLocale }, bootstrap] = await Promise.all([params, fetchBootstrap()]);
  if (!bootstrap) return null;
  if (!bootstrap.features.compare) notFound();
  const locale: Locale = isPublicLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;

  return (
    <div className="pub-container">
      <Suspense fallback={<p className="cmp-notice">{translate(locale, FAV.loading)}</p>}>
        <CompareView />
      </Suspense>
    </div>
  );
}
