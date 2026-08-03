// JSON-LD-и бахши мазмун (Article, FAQPage, BreadcrumbList).
//
// ҚОИДАҲОИ ҚАТЪӢ (ҳамон қоидаҳои `../apartments/jsonLd.ts`):
//
//   1. Саҳифаи `noindex` JSON-LD **ҳеҷ гоҳ** намегирад — додани маълумоти
//      сохторӣ дар саҳифае, ки худамон гуфтем индекс накунад, сигнали
//      зиддунақиз аст.
//   2. Ҳеҷ идентификатори дохилӣ — танҳо ҳамон маълумоте, ки аллакай дар DOM
//      ҳаст.
//   3. Ҳеҷ қимати «тахминӣ» сохта намешавад: сана нест — майдон нест.
//   4. Ҳамаи қиматҳо escape мешаванд (`<`), то тег дар script баста нашавад.

import { htmlToText } from "./format";
import type { ContentCard, ContentDetail } from "./types";

export interface ArticleJsonLdInput {
  item: ContentDetail;
  canonical: string;
  siteName: string;
  organizationName: string;
  organizationLogo: string | null;
  breadcrumbs: Array<{ name: string; url: string }>;
  indexable: boolean;
}

/** JSON-LD-и як мақола ё `null`, агар саҳифа индекс нашавад. */
export function buildArticleJsonLd(input: ArticleJsonLdInput): Record<string, unknown> | null {
  if (!input.indexable) return null;
  const description = input.item.seo.description || input.item.summary;
  const graph: Array<Record<string, unknown>> = [
    {
      "@type": "Article",
      headline: input.item.title,
      ...(description ? { description } : {}),
      ...(input.item.published_at ? { datePublished: input.item.published_at } : {}),
      ...(input.item.image ? { image: input.item.image } : {}),
      mainEntityOfPage: { "@type": "WebPage", "@id": input.canonical },
      publisher: {
        "@type": "Organization",
        name: input.organizationName || input.siteName,
        ...(input.organizationLogo
          ? { logo: { "@type": "ImageObject", url: input.organizationLogo } }
          : {}),
      },
    },
  ];
  if (input.breadcrumbs.length > 0) {
    graph.push({
      "@type": "BreadcrumbList",
      itemListElement: input.breadcrumbs.map((crumb, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: crumb.name,
        item: crumb.url,
      })),
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}

export interface FaqJsonLdInput {
  items: Array<ContentCard & { body_html?: string }>;
  indexable: boolean;
}

/**
 * JSON-LD-и `FAQPage`.
 *
 * Ҷавоб ҳамчун МАТН дода мешавад, на HTML: schema.org `acceptedAnswer.text`-ро
 * ҳамчун матн мехонад, ва гузоштани разметкаи хом дар JSON боз як роҳи
 * баровардани мазмуни ғайричашмдошт ба саҳифа мешуд. Банди бе ҷавоб умуман
 * дохил намешавад — сохтори нимкора аз набудани он бадтар аст.
 */
export function buildFaqJsonLd(input: FaqJsonLdInput): Record<string, unknown> | null {
  if (!input.indexable) return null;
  const entries = input.items
    .map((item) => ({
      question: item.title,
      answer: htmlToText(item.body_html ?? "") || item.summary,
    }))
    .filter((entry) => entry.question !== "" && entry.answer !== "");
  if (entries.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: entries.map((entry) => ({
      "@type": "Question",
      name: entry.question,
      acceptedAnswer: { "@type": "Answer", text: entry.answer },
    })),
  };
}

/**
 * JSON-LD ба сатри бехатар барои `dangerouslySetInnerHTML`.
 *
 * `<` escape мешавад, то ҳеҷ қимати мазмун тавонад `</script>`-ро баста ва
 * аз блоки script барояд.
 */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}
