// Саҳифаи калкулятори ипотека (Phase 4.10).
//
// FEATURE FLAG: саҳифа ба `PublicSiteSettings.feature_mortgage` вобаста аст
// (дар bootstrap — `features.mortgage`). Хомӯш -> 404-и локализатсияшуда,
// ҳамон қоидаи §7.5-и қарордоди Phase 4.1, ки каталоги квартираҳо низ онро
// иҷро мекунад.
//
// SEO (ҳамон намунаи каталоги 4.5):
//   * route-и БАЗАВӢ (бе ягон параметр) индексатсия мешавад;
//   * ҳар вариант бо параметр (пуркунии пешакӣ аз корти квартира) ->
//     `noindex, follow`: ин ҳазорон URL-и якхела бо як нархи дигар аст ва
//     бюҷети crawl-и tenant-ро мехӯрад;
//   * `canonical` ҲАМЕША ба route-и базавӣ ишора мекунад.
//
// JSON-LD дода НАМЕШАВАД: саҳифа маҳсулот, нарх ё пешниҳод эълон намекунад —
// он танҳо асбоби ҳисоб аст. Додани `Offer`-и сохта дар саҳифае, ки худи мо
// онро «тахминӣ» меномем, ба crawler сигнали бардурӯғ медод.
//
// Ҳисоби аввал дар СЕРВЕР иҷро мешавад: `MortgageCalculator` компоненти
// клиентист, вале Next онро дар сервер низ render мекунад, бинобар ин корбари
// бе JS ва crawler рақамҳои воқеиро мебинанд.

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import React from "react";
import { DEFAULT_LOCALE, type Locale } from "@buildhub/i18n";

import { fetchBootstrap, publicRequestContext } from "../../../lib/bootstrap";
import { isPublicLocale } from "../../../lib/tenant";
import {
  MTG,
  MortgageCalculator,
  MortgageDisclaimer,
  MortgageRequestCta,
  mortgageTranslator,
  parseMortgagePrefill,
  resolveMortgageDefaults,
} from "../../features/mortgage";

import "../../features/mortgage/mortgage.css";

interface PageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function pageLocale(raw: string): Locale {
  return isPublicLocale(raw) ? raw : DEFAULT_LOCALE;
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
  const locale = pageLocale(rawLocale);
  const t = mortgageTranslator(locale);
  const { fromQuery } = parseMortgagePrefill(query);
  const canonical = `${context.origin}${context.prefix}/${locale}/mortgage`;
  const title = `${t(MTG.pageTitle)}${bootstrap ? ` — ${bootstrap.site.name}` : ""}`;

  return {
    title,
    description: t(MTG.metaDescription),
    alternates: { canonical },
    robots: fromQuery ? { index: false, follow: true } : undefined,
  };
}

export default async function MortgagePage({ params, searchParams }: PageProps) {
  const [{ locale: rawLocale }, rawQuery, bootstrap, context] = await Promise.all([
    params,
    searchParams,
    fetchBootstrap(),
    publicRequestContext(),
  ]);
  if (!bootstrap) return null;
  if (!bootstrap.features.mortgage) notFound();

  const locale = pageLocale(rawLocale);
  const t = mortgageTranslator(locale);
  const defaults = resolveMortgageDefaults();
  const { input, apartment, fromQuery } = parseMortgagePrefill(rawQuery, defaults);

  const contactHref = `${context.prefix}/${locale}/contact`;
  // Бозгашт ба каталог танҳо вақте, ки он воқеан фаъол аст — истиноди
  // шикаста ба route-и хомӯш ҳеҷ гоҳ render намешавад.
  const catalogHref = bootstrap.features.apartments
    ? `${context.prefix}/${locale}/apartments`
    : null;

  return (
    <div className="pub-container">
      <header className="mtg-page-heading">
        <p className="landing-eyebrow">{bootstrap.company.name}</p>
        <h1>{t(MTG.pageTitle)}</h1>
        <p>{t(MTG.pageSubtitle)}</p>
      </header>

      {fromQuery ? (
        <section
          className="mtg-prefill"
          aria-labelledby="mtg-prefill-title"
          // Ҳамон намунаи `data-apartment-id`-и корти каталог: қабати
          // рӯйдодҳо (`lib/analytics.ts`) манбаи гузаришро аз рӯи атрибут
          // мешиносад. Slug аллакай дар URL ҳаст ва ҳеҷ маълумоти нав нест.
          data-apartment={apartment ?? undefined}
        >
          <h2 id="mtg-prefill-title">{t(MTG.prefillTitle)}</h2>
          <p>{t(MTG.prefillText)}</p>
          {/*
            Бозгашт ба РӮЙХАТИ каталог меравад, на ба худи квартира: route-и
            тафсилот ҳанӯз вуҷуд надорад (Phase 4.6) ва `?search=<slug>` низ
            кор намекунад — ҷустуҷӯи backend slug-ро намебинад
            (`public_catalog.py: _search_condition`). Истиноди ҳамеша кории
            рӯйхат аз истиноди «зебо»-и шикаста беҳтар аст.
          */}
          {catalogHref ? <Link href={catalogHref}>{t(MTG.prefillBack)}</Link> : null}
        </section>
      ) : null}

      <MortgageCalculator initialInput={input} resetInput={defaults} locale={locale} />

      <MortgageDisclaimer t={t} />
      <MortgageRequestCta contactHref={contactHref} t={t} />
    </div>
  );
}
