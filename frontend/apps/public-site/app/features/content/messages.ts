// Харитаи калидҳои i18n-и бахши мазмун.
//
// ЧАРО ХАРИТА, НА КАЛИДИ МУСТАҚИМ ДАР КОМПОНЕНТ: namespace-и
// `public.content.*` дар пакети `@buildhub/i18n` зиндагӣ мекунад ва номҳои он
// бо тахмини компонент мувофиқ намеояд. Ин ҷо ЯГОНА ҷойест, ки ном ба ном
// мутобиқ мешавад — ҳамон намунаи `../apartments/messages.ts`.
//
// Ҳар калид дар `__tests__/messages.test.ts` дар ҲАР СЕ забон санҷида
// мешавад: агар калид набошад, тест сурх мешавад ва калиди хом ҳеҷ гоҳ ба
// саҳифаи оммавӣ намебарояд.

import type { ContentType } from "./types";

export const CNT = {
  // --- рӯйхат ---
  resultsRegion: "public.content.list.region",
  results: "public.content.list.results",
  found: "public.content.list.found",
  loading: "public.content.list.loading",
  emptyTitle: "public.content.list.empty.title",
  emptyText: "public.content.list.empty.text",
  errorTitle: "public.content.list.error.title",
  errorText: "public.content.list.error.text",

  // --- корт ---
  readMore: "public.content.card.readMore",
  published: "public.content.card.published",
  featured: "public.content.card.featured",
  cardCategory: "public.content.card.category",

  // --- филтрҳо ---
  filterCategory: "public.content.filters.category",
  filterAll: "public.content.filters.all",
  filterSort: "public.content.filters.sort",

  // --- саҳифабандӣ ---
  paginationLabel: "public.content.pagination.label",
  paginationPrevious: "public.content.pagination.previous",
  paginationNext: "public.content.pagination.next",
  paginationPage: "public.content.pagination.page",
  paginationOf: "public.content.pagination.of",

  // --- мақола ---
  backToList: "public.content.article.backToList",
  articleBody: "public.content.article.body",
  articleUpdated: "public.content.article.updated",

  // --- FAQ ---
  faqExpand: "public.content.faq.expand",
  faqCollapse: "public.content.faq.collapse",
  faqRegion: "public.content.faq.region",

  // --- аксия ---
  promoBadge: "public.content.promo.badge",
  promoUntil: "public.content.promo.until",
  promoFrom: "public.content.promo.from",
  promoEndingSoon: "public.content.promo.endingSoon",

  // --- баннер ---
  bannerRegion: "public.content.banner.region",
  bannerClose: "public.content.banner.close",

  // --- пешнамоиш ---
  previewBadge: "public.content.preview.badge",
  previewNote: "public.content.preview.note",
} as const;

/** Калиди сарлавҳаи бахш барои route-и додашуда. */
export type SectionKey = "news" | "blog" | "faq" | "promotions";

export function sectionTitleKey(section: SectionKey): string {
  return `public.content.${section}.title`;
}

export function sectionSubtitleKey(section: SectionKey): string {
  return `public.content.${section}.subtitle`;
}

export function sectionMetaKey(section: SectionKey): string {
  return `public.content.${section}.metaDescription`;
}

export function sortKey(sort: string): string {
  return `public.content.sort.${sort}`;
}

/**
 * Навъи мазмун → сегменти route-и frontend.
 *
 * АЙНАН ҳамон харитаи `DETAIL_ROUTE_BY_TYPE`-и backend. ``null`` маънои
 * «саҳифаи тафсилот надорад» дорад (FAQ ва баннер пурра дар рӯйхати худ
 * нишон дода мешаванд) — корт дар ин ҳолат ҳеҷ гоҳ пайванди мурда намесозад.
 */
export const SECTION_BY_TYPE: Record<ContentType, string | null> = {
  news: "news",
  blog: "blog",
  faq: null,
  promotion: "promotions",
  banner: null,
  page: "",
};
