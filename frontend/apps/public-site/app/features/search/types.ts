// Шакли қарордоди ҷустуҷӯи ягонаи оммавӣ (Phase 4.7).
//
// ЧАРО ИН ҶО, НА ДАР `@buildhub/types`: тести меъмории МАВҶУДА
// `app/components/__tests__/noDashboardImport.test.ts` воридоти
// `@buildhub/types`-ро дар public-site МАМНӮЪ мекунад — сайти оммавӣ аз қабати
// дохилии dashboard пурра ҷудо аст ва танҳо `@buildhub/i18n` иҷозат дорад.
// Ҳамон қарори Phase 4.5 (`features/apartments/types.ts`).

/** Навъҳои натиҷа бо тартиби СОБИТИ намоиш (айнан `search.SEARCH_TYPES`). */
export const SEARCH_TYPES = ["projects", "buildings", "apartments", "content"] as const;
export type SearchType = (typeof SEARCH_TYPES)[number];

/** Андозаҳои саҳифаи иҷозатдодашуда (айнан `search.ALLOWED_PAGE_SIZES`). */
export const SEARCH_PAGE_SIZES = [10, 20, 30, 50] as const;
export const DEFAULT_SEARCH_PAGE_SIZE = 20;

/** Ҳолати оммавии квартира — mapping-и ягонаи backend. */
export const SEARCH_STATUSES = ["available", "reserved", "sold", "not_available"] as const;
export type SearchStatus = (typeof SEARCH_STATUSES)[number];

/** Ҳудуди дарозии матни ҷустуҷӯ (айнан backend). */
export const SEARCH_MIN_QUERY_LENGTH = 2;
export const SEARCH_MAX_QUERY_LENGTH = 200;

/**
 * Филтрҳое, ки ТАНҲО блоки квартираҳо иҷро карда метавонад.
 *
 * Backend қоидаи «filter-what-you-can-honor» дорад: агар ин филтрҳо гузошта
 * шаванд, блокҳои дигар аз натиҷа хориҷ мешаванд. UI бояд ҳамин чизро ба
 * корбар пешакӣ шарҳ диҳад, вагарна нопадид шудани блокҳо хатои барнома
 * менамуд.
 */
export const APARTMENT_ONLY_FILTERS = [
  "rooms",
  "min_price",
  "max_price",
  "currency",
  "min_area",
  "max_area",
  "status",
] as const;

/** Як натиҷаи ҷустуҷӯ — маҳз ҳамин ҳашт майдон, бе ҳеҷ ID-и дохилӣ. */
export interface SearchResultItem {
  type: SearchType;
  /** Идентификатори ОММАВӢ (``public_id`` ё калиди бахши CMS). */
  public_id: string;
  title: string;
  subtitle: string;
  /** Ҳамеша route-и ВОҚЕАН мавҷуд — истиноди мурда намеояд. */
  url: string;
  image: string | null;
  /** Қиматҳои иловагӣ; ҳама САТР (пул — сатри Decimal, ҳеҷ гоҳ float). */
  meta: Record<string, string>;
}

export interface SearchGroup {
  type: SearchType;
  /** Шумораи УМУМИИ ҳамин навъ, на танҳо саҳифаи ҷорӣ. */
  count: number;
  results: SearchResultItem[];
}

/** Филтрҳои татбиқшуда дар шакли каноникӣ (echo-и backend). */
export interface SearchAppliedFilters {
  project: string;
  city: string;
  rooms: string[];
  min_price: string | null;
  max_price: string | null;
  currency: string;
  min_area: string | null;
  max_area: string | null;
  status: string[];
}

export interface SearchSuggestion {
  text: string;
  type: SearchType;
}

export type SearchCounts = Record<SearchType, number>;

/** Ҷавоби `GET /api/public/v1/search/`. */
export interface SearchResponse {
  query: string;
  types: SearchType[];
  filters: SearchAppliedFilters;
  counts: SearchCounts;
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  next: string | null;
  previous: string | null;
  groups: SearchGroup[];
  suggestions: SearchSuggestion[];
}

/** Ҳолати ҷустуҷӯ — манбаи ҳақиқат URL аст (ҳолати ЗИЧ, бе `undefined`). */
export interface SearchQuery {
  q: string;
  types: SearchType[];
  project: string;
  city: string;
  rooms: string[];
  min_price: string;
  max_price: string;
  currency: string;
  min_area: string;
  max_area: string;
  status: string[];
  page: number;
  page_size: number;
}

/** Хатои API дар шакли ягона (лифофаи `{error:{code,message}}`-и backend). */
export interface SearchApiError {
  code: string;
  message: string;
  status: number;
}

export type SearchApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: SearchApiError };
