// Саҳифаи SSR-и офисҳо (Phase 4.13).
//
// SEO: route ПАРАМЕТР надорад — ҳеҷ филтр, ҳеҷ саҳифабандӣ. Бинобар ин
// саҳифа ҳамеша `index/follow` аст ва `canonical` ба худи ҳамин роҳ ишора
// мекунад (ҳамон намунаи саҳифаи харитаи 4.8).
//
// Маълумот дар СЕРВЕР гирифта мешавад: crawler ва меҳмони бе JS рӯйхати
// пурраи офисҳоро бо суроға, телефон ва соатҳои корӣ мебинанд, ҳатто агар
// коди харита ҳеҷ гоҳ бор нашавад.
//
// ЧАРО ин ҷо `notFound()`-и вобаста ба feature НЕСТ: офисҳо ба ҳеҷ парчами
// `PublicSiteSettings` баста нестанд — маълумоти тамос барои ҳар сайти
// нашршуда маънои базавӣ дорад. Агар tenant ягон офис нашр накарда бошад,
// саҳифа ҳолати «холӣ»-и ошкоро нишон медиҳад, на 404-и гумроҳкунанда.

import type { Metadata } from "next";
import React from "react";
import { DEFAULT_LOCALE, type Locale } from "@buildhub/i18n";

import { fetchBootstrap, publicRequestContext, resolutionHeaders } from "../../../lib/bootstrap";
import { isPublicLocale } from "../../../lib/tenant";
import { CONTACT, fetchOffices, OfficesView, resolveTranslate } from "../../features/contact";

import "../../features/map/map.css";
import "../../features/contact/contact.css";

interface PageProps {
  params: Promise<{ locale: string }>;
}

function pageLocale(raw: string): Locale {
  return isPublicLocale(raw) ? raw : DEFAULT_LOCALE;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const [{ locale: rawLocale }, bootstrap, context] = await Promise.all([
    params,
    fetchBootstrap(),
    publicRequestContext(),
  ]);
  const locale = pageLocale(rawLocale);
  const t = resolveTranslate(locale);
  const canonical = `${context.origin}${context.prefix}/${locale}/offices`;
  const title = `${t(CONTACT.officesPageTitle)}${bootstrap ? ` — ${bootstrap.site.name}` : ""}`;
  return {
    title,
    description: t(CONTACT.officesMetaDescription),
    alternates: { canonical },
  };
}

export default async function OfficesPage({ params }: PageProps) {
  const [{ locale: rawLocale }, bootstrap, context] = await Promise.all([
    params,
    fetchBootstrap(),
    publicRequestContext(),
  ]);
  if (!bootstrap) return null;

  const locale = pageLocale(rawLocale);
  const t = resolveTranslate(locale);
  const result = await fetchOffices(locale, { headers: resolutionHeaders(context) });

  return (
    <div className="pub-container pub-section">
      <header>
        <p className="landing-eyebrow">{bootstrap.company.name}</p>
        <h1>{t(CONTACT.officesPageTitle)}</h1>
        <p>{t(CONTACT.officesSubtitle)}</p>
      </header>

      <OfficesView
        offices={result.ok ? result.data.results : []}
        failed={!result.ok}
        t={t}
        locale={locale}
      />
    </div>
  );
}
