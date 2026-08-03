// Саҳифаи FAQ (Phase 4.12).
//
// FAQ саҳифаи ТАФСИЛОТ надорад: ҳар банд пурра дар ҳамин рӯйхат нишон дода
// мешавад (аккордеон). Бинобар ин ин ҷо `ContentList` истифода намешавад —
// ба ҷои корт худи ҷавоб render мегардад ва саҳифа JSON-LD-и `FAQPage`
// мегирад, ки Google онро дар натиҷаи ҷустуҷӯ васеъ нишон медиҳад.

import type { Metadata } from "next";
import { DEFAULT_LOCALE, translate, type Locale } from "@buildhub/i18n";

import { fetchBootstrap, publicRequestContext, resolutionHeaders } from "../../../lib/bootstrap";
import { isPublicLocale } from "../../../lib/tenant";
import { fetchContentDetail, fetchContentList } from "../../features/content/api";
import { ContentEmptyState, ContentErrorState } from "../../features/content/ContentStates";
import { FaqAccordion } from "../../features/content/FaqAccordion";
import { buildFaqJsonLd, serializeJsonLd } from "../../features/content/jsonLd";
import {
  sectionMetaKey,
  sectionSubtitleKey,
  sectionTitleKey,
} from "../../features/content/messages";
import type { ContentCard } from "../../features/content/types";

import "../../features/content/content.css";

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
  return {
    title: `${translate(locale, sectionTitleKey("faq"))}${
      bootstrap ? ` — ${bootstrap.site.name}` : ""
    }`,
    description: translate(locale, sectionMetaKey("faq")),
    alternates: { canonical: `${context.origin}${context.prefix}/${locale}/faq` },
  };
}

export default async function FaqPage({ params }: PageProps) {
  const [{ locale: rawLocale }, bootstrap, context] = await Promise.all([
    params,
    fetchBootstrap(),
    publicRequestContext(),
  ]);
  if (!bootstrap) return null;

  const locale: Locale = isPublicLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const t = (key: string) => translate(locale, key);
  const headers = resolutionHeaders(context);

  // FAQ бе feature-парчам дастрас аст (ҳамон қоидаи backend), вале агар
  // ягон банд нашр нашуда бошад, саҳифа ҳолати «холӣ»-и локализатсияшуда
  // мегирад — на рӯйхати холии бе шарҳ.
  const list = await fetchContentList("faq", {
    locale,
    headers,
    query: { page_size: 48, sort: "order" },
  });
  if (!list.ok) {
    return (
      <div className="pub-container">
        <ContentErrorState t={t} />
      </div>
    );
  }

  // Матни ҷавоб дар корти рӯйхат нест (корт танҳо summary дорад), бинобар ин
  // ҳар банд бо як дархости тафсилот пурра карда мешавад. Ин ҷо `Promise.all`
  // дуруст аст: шумораи бандҳо бо `page_size` маҳдуд аст ва ҳамаи дархостҳо
  // ба ҲАМОН backend бо cache-и generation мераванд.
  const items: Array<ContentCard & { body_html?: string }> = await Promise.all(
    list.data.results.map(async (card) => {
      const detail = await fetchContentDetail("faq", card.slug, { locale, headers });
      return detail.ok ? { ...card, body_html: detail.data.body_html } : card;
    }),
  );

  const jsonLd = buildFaqJsonLd({ items, indexable: true });

  return (
    <div className="pub-container">
      {jsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
        />
      ) : null}
      <header className="cnt-page-heading">
        <p className="landing-eyebrow">{bootstrap.company.name}</p>
        <h1>{t(sectionTitleKey("faq"))}</h1>
        <p>{t(sectionSubtitleKey("faq"))}</p>
      </header>
      {items.length === 0 ? <ContentEmptyState t={t} /> : <FaqAccordion items={items} locale={locale} />}
    </div>
  );
}
