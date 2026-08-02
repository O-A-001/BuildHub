// Саҳифаи «Дар бораи ширкат» (Phase 4.13 — васеъкунии shell-и Phase 4.1).
//
// Мазмуни ВОҚЕӢ ва танҳо аз манбаъҳои мавҷуда:
//   * ҳикоя ва тамос — `company.description`/`company.contacts` аз bootstrap;
//   * омори оммавӣ — `company.stats` (аз ҳамон bootstrap, Phase 4.1);
//   * офисҳо — `GET /api/public/v1/offices/` (Phase 4.13);
//   * арзишҳо — матни СИСТЕМАВИИ локализатсияшуда, на маълумоти tenant.
//
// ЧАРО ДАСТАИ КОРМАНДОН ВА ХАТТИ ТАЪРИХ НЕСТ: барои онҳо ҳеҷ манбаи маълумот
// вуҷуд надорад. Сохтани блоки «намунавӣ» бо номҳои сохта маънои нашри
// маълумоти ҚАЛБАКӢ дар сайти муштариро дошт — ин аз набудани блок хеле
// бадтар аст. Ҳангоми пайдо шудани модели мувофиқ блок илова мешавад.
//
// ЧАРО ИҶОЗАТНОМАҲО «холӣ» нишон дода мешаванд: bootstrap ҳоло ҳеҷ феҳристи
// санади оммавӣ надорад. Ба ҷои пинҳон кардани бахш, он ҳолати ошкорои
// «ҳанӯз нашр нашудааст»-ро мегирад — ҳамон қоидаи ҳолатҳои холии 4.5.

import type { Metadata } from "next";
import React from "react";
import { DEFAULT_LOCALE, translate, type Locale } from "@buildhub/i18n";

import { fetchBootstrap, publicRequestContext, resolutionHeaders } from "../../../lib/bootstrap";
import { isPublicLocale } from "../../../lib/tenant";
import {
  ABOUT,
  ABOUT_VALUES,
  CONTACT,
  OfficesView,
  fetchOffices,
  resolveTranslate,
} from "../../features/contact";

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
  const canonical = `${context.origin}${context.prefix}/${locale}/about`;
  const title = `${t(ABOUT.title)}${bootstrap ? ` — ${bootstrap.site.name}` : ""}`;
  return {
    title,
    // Тавсифи худи tenant аз матни системавӣ бартарӣ дорад: он мушаххас аст.
    description: bootstrap?.company.description?.trim() || t(ABOUT.metaDescription),
    alternates: { canonical },
  };
}

export default async function AboutPage({ params }: PageProps) {
  const [{ locale: rawLocale }, bootstrap, context] = await Promise.all([
    params,
    fetchBootstrap(),
    publicRequestContext(),
  ]);
  if (!bootstrap) return null;

  const locale = pageLocale(rawLocale);
  const t = resolveTranslate(locale);
  const officesResult = await fetchOffices(locale, { headers: resolutionHeaders(context) });
  const offices = officesResult.ok ? officesResult.data.results : [];

  const { company } = bootstrap;
  const stats = company.stats;
  // Танҳо рақами МУСБАТ нишон дода мешавад: «0 лоиҳаи анҷомёфта» ба ширкати
  // нав зарар мерасонад ва ҳеҷ маълумоти фоиданок намедиҳад.
  const statItems = [
    { key: "completedProjects", value: stats?.completed_projects ?? 0 },
    { key: "activeProjects", value: stats?.active_projects ?? 0 },
    { key: "deliveredUnits", value: stats?.delivered_units ?? 0 },
  ].filter((item) => item.value > 0);

  const story = company.description?.trim() ?? "";
  const hasAnything = story !== "" || statItems.length > 0 || offices.length > 0;

  return (
    <div className="pub-container pub-section">
      <header>
        <p className="landing-eyebrow">{company.name}</p>
        <h1>{t(ABOUT.title)}</h1>
        <p>{t(ABOUT.subtitle)}</p>
      </header>

      {story ? (
        <section aria-labelledby="about-story">
          <h2 id="about-story">{t(ABOUT.storyTitle)}</h2>
          <p>{story}</p>
        </section>
      ) : null}

      {statItems.length > 0 ? (
        <section aria-labelledby="about-stats">
          <h2 id="about-stats">{t(ABOUT.statsTitle)}</h2>
          <div className="pub-stats" style={{ justifyContent: "flex-start" }}>
            {statItems.map((item) => (
              <div className="pub-stat" key={item.key}>
                <div className="v">{item.value}</div>
                <div className="k">{translate(locale, `public.common.stats.${item.key}`)}</div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section aria-labelledby="about-values">
        <h2 id="about-values">{t(ABOUT.valuesTitle)}</h2>
        <div className="pub-about-values">
          {ABOUT_VALUES.map((value) => (
            <article className="pub-about-value" key={value}>
              <h3>{t(`public.about.value.${value}.title`)}</h3>
              <p>{t(`public.about.value.${value}.text`)}</p>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="about-licenses">
        <h2 id="about-licenses">{t(ABOUT.licensesTitle)}</h2>
        <p>{t(ABOUT.licensesEmpty)}</p>
      </section>

      {offices.length > 0 ? (
        <OfficesView offices={offices} t={t} locale={locale} heading={t(ABOUT.officesTitle)} />
      ) : null}

      <section aria-labelledby="about-contact">
        <h2 id="about-contact">{t(ABOUT.contactTitle)}</h2>
        <p>
          <a className="pub-cta" href={`${context.prefix}/${locale}/contact`}>
            {t(ABOUT.contactCta)}
          </a>{" "}
          <a href={`${context.prefix}/${locale}/offices`}>{t(CONTACT.officesLink)}</a>
        </p>
      </section>

      {!hasAnything ? <p>{t(ABOUT.empty)}</p> : null}
    </div>
  );
}
