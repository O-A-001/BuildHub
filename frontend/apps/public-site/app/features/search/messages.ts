// Харитаи калидҳои i18n-и ҷустуҷӯ.
//
// ЧАРО ХАРИТА, НА КАЛИДИ МУСТАҚИМ ДАР КОМПОНЕНТ: namespace-и `public.search.*`
// дар пакети `@buildhub/i18n` зиндагӣ мекунад ва номҳои он бо тахмини
// компонент мувофиқ намеояд. Ин ҷо ЯГОНА ҷойест, ки ном ба ном мутобиқ
// мешавад — ҳангоми тағйири луғат танҳо ҳамин файл иваз мешавад.
//
// Ҳар калид дар `__tests__/messages.test.ts` дар ҲАР СЕ забон санҷида мешавад:
// агар калид набошад, тест сурх мешавад ва ҳеҷ гоҳ калиди хом ба саҳифаи
// оммавӣ намебарояд.

import type { SearchType } from "./types";

export const SEARCH = {
  // --- саҳифа ---
  pageTitle: "public.search.title",
  pageSubtitle: "public.search.subtitle",
  metaDescription: "public.search.metaDescription",

  // --- майдони ҷустуҷӯ ---
  inputLabel: "public.search.input.label",
  inputPlaceholder: "public.search.input.placeholder",
  inputSubmit: "public.search.input.submit",
  inputClear: "public.search.input.clear",
  inputHint: "public.search.input.hint",

  // --- пешниҳодҳо ва таърих ---
  suggestionsLabel: "public.search.suggestions.label",
  historyTitle: "public.search.history.title",
  historyClear: "public.search.history.clear",
  historyRemove: "public.search.history.remove",

  // --- натиҷаҳо ---
  resultsTitle: "public.search.results.title",
  resultsFound: "public.search.results.found",
  loading: "public.search.results.loading",
  resultsAll: "public.search.results.all",

  // --- филтрҳо ---
  filtersTitle: "public.search.filters.title",
  filtersOpen: "public.search.filters.open",
  filtersClose: "public.search.filters.close",
  filtersApply: "public.search.filters.apply",
  clearAll: "public.search.filters.clearAll",
  any: "public.search.filters.any",
  from: "public.search.filters.from",
  to: "public.search.filters.to",
  types: "public.search.filters.types",
  project: "public.search.filters.project",
  city: "public.search.filters.city",
  rooms: "public.search.filters.rooms",
  price: "public.search.filters.price",
  area: "public.search.filters.area",
  currency: "public.search.filters.currency",
  status: "public.search.filters.status",
  currencyRequired: "public.search.filters.currencyRequired",
  scopeNote: "public.search.filters.scopeNote",

  // --- маълумоти корт ---
  metaCity: "public.search.meta.city",
  metaStatus: "public.search.meta.status",
  metaProject: "public.search.meta.project",
  metaBuilding: "public.search.meta.building",
  metaRooms: "public.search.meta.rooms",
  metaArea: "public.search.meta.area",
  metaPrice: "public.search.meta.price",
  metaSection: "public.search.meta.section",

  // --- саҳифабандӣ ---
  paginationLabel: "public.search.a11y.pagination",
  paginationPrevious: "public.search.pagination.previous",
  paginationNext: "public.search.pagination.next",
  paginationPage: "public.search.pagination.page",

  // --- ҳолатҳо ---
  emptyTitle: "public.search.empty.title",
  emptyText: "public.search.empty.text",
  startTitle: "public.search.start.title",
  startText: "public.search.start.text",
  errorTitle: "public.search.error.title",
  errorText: "public.search.error.text",
  errorRetry: "public.search.error.retry",

  // --- дастрасӣ ---
  a11yResults: "public.search.a11y.results",
  a11yFilters: "public.search.a11y.filters",
  a11ySuggestions: "public.search.a11y.suggestions",
} as const;

export type SearchMessageKey = (typeof SEARCH)[keyof typeof SEARCH];

/** Коди хатои backend -> калиди матн (коди ношинос ба матни умумӣ меравад). */
export const SEARCH_ERROR_KEYS: Readonly<Record<string, string>> = {
  public_search_invalid_query: "public.search.error.invalidQuery",
  public_search_invalid_filter: "public.search.error.invalidFilter",
  public_search_page_out_of_range: "public.search.pagination.outOfRange",
  locale_not_supported: "public.search.error.text",
  network_error: "error.network_error",
};

/** Калиди матни хато; корбари оммавӣ набояд коди дохилиро бубинад. */
export function searchErrorKey(code: string): string {
  return SEARCH_ERROR_KEYS[code] ?? SEARCH.errorText;
}

/** Калиди номи блоки натиҷа. */
export function searchGroupKey(type: SearchType): string {
  return `public.search.groups.${type}`;
}

/** Калиди ҳолати оммавии квартира. */
export function searchStatusKey(status: string): string {
  return `public.search.status.${status}`;
}

/**
 * Калиди навъи бахши CMS.
 *
 * Навъи ношинос ба `…section.unknown` меафтад — enum-и хоми backend ҳеҷ гоҳ
 * ба экран намебарояд.
 */
export function searchSectionKey(section: string, known: readonly string[]): string {
  return known.includes(section)
    ? `public.search.section.${section}`
    : "public.search.section.unknown";
}

/** Навъҳои бахши CMS, ки луғат тарҷума дорад. */
export const KNOWN_SECTION_TYPES: readonly string[] = [
  "hero",
  "company_intro",
  "featured_projects",
  "featured_apartments",
  "statistics",
  "advantages",
  "testimonials",
  "partners",
  "contact_preview",
  "cta",
];

/** Ҳамаи калидҳои истифодашаванда — барои тести пуррагӣ. */
export function searchMessageKeys(): string[] {
  return [...new Set([...Object.values(SEARCH), ...Object.values(SEARCH_ERROR_KEYS)])];
}
