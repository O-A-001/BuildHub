// Ҳолати ҷустуҷӯ: хондан аз URL ва навиштан ба URL.
//
// МАНБАИ ҲАҚИҚАТ — URL. Ҳеҷ ҳолати дугона вуҷуд надорад: ҳар тағйир аввал ба
// URL меравад, баъд аз URL хонда мешавад. Аз ҳамин сабаб back/forward-и
// браузер, ҳаволаи нусхагирифта ва SSR ҳамаашон ЯК ҳолатро медиҳанд.
//
// ДУ КАФОЛАТИ СЕРИАЛИЗАТСИЯ (тестҳо маҳз онҳоро мебанданд):
//   1. `serialize(parse(x))` идемпотент аст;
//   2. худи `serialize` нормализатсия мекунад — калидҳо бо тартиби алифбоӣ,
//      рӯйхатҳо бетакрор ва муратаб, қимати ПЕШФАРЗ дар URL НЕСТ.
// Бе онҳо ду URL-и мантиқан якхела ду калиди cache-и backend месохтанд ва
// canonical-и SEO ноустувор мешуд.
//
// Қимати НОДУРУСТ хомӯшона тоза мешавад, на ин ки хато партояд: URL-и дастӣ,
// ҳаволаи кӯҳна ва бот набояд саҳифаро шикананд.

import {
  DEFAULT_SEARCH_PAGE_SIZE,
  SEARCH_MAX_QUERY_LENGTH,
  SEARCH_MIN_QUERY_LENGTH,
  SEARCH_PAGE_SIZES,
  SEARCH_STATUSES,
  SEARCH_TYPES,
  APARTMENT_ONLY_FILTERS,
  type SearchQuery,
  type SearchStatus,
  type SearchType,
} from "./types";

/** Манбаи хом: `URLSearchParams`, сатр ё `searchParams`-и серверии Next. */
export type SearchQuerySource =
  | URLSearchParams
  | string
  | Record<string, string | string[] | undefined>;

const MAX_LIST_VALUES = 25;
const MAX_TOKEN_LENGTH = 120;
const MAX_ROOMS = 50;

/** Ҳолати холӣ — маҳз он чизе, ки route-и базавӣ дорад. */
export function emptySearchQuery(): SearchQuery {
  return {
    q: "",
    types: [],
    project: "",
    city: "",
    rooms: [],
    min_price: "",
    max_price: "",
    currency: "",
    min_area: "",
    max_area: "",
    status: [],
    page: 1,
    page_size: DEFAULT_SEARCH_PAGE_SIZE,
  };
}

function readRaw(source: SearchQuerySource, key: string): string {
  if (typeof source === "string") return new URLSearchParams(source).get(key) ?? "";
  if (source instanceof URLSearchParams) return source.get(key) ?? "";
  const value = source[key];
  if (typeof value === "string") return value;
  return Array.isArray(value) ? (value[0] ?? "") : "";
}

/**
 * Матн: фазоҳо ба як норма, рамзҳои ғайричопӣ дур, буриш.
 *
 * Партофтани рамзҳои ғайричопӣ ҲАТМИСТ, на ороишӣ: байти `NUL` (`%00`) ба
 * backend мерасид ва драйвери база онро рад мекунад.
 */
function cleanText(value: string, limit: number): string {
  const normalized = value.replace(/\s+/g, " ").trim();
  let output = "";
  for (const char of normalized) {
    const code = char.codePointAt(0) ?? 0;
    const isControl = code < 0x20 || (code >= 0x7f && code <= 0x9f);
    if (!isControl) output += char;
  }
  return output.slice(0, limit);
}

function cleanList(value: string, limit: number): string[] {
  if (value === "") return [];
  const values: string[] = [];
  for (const chunk of value.split(",")) {
    const token = cleanText(chunk, limit);
    if (token !== "" && !values.includes(token)) values.push(token);
  }
  return values.slice(0, MAX_LIST_VALUES);
}

/** Рақами Decimal-и каноникӣ ё сатри холӣ (қимати нодуруст партофта мешавад). */
function cleanDecimal(value: string): string {
  const text = cleanText(value, 32);
  if (text === "" || !/^\d+(\.\d{1,2})?$/.test(text)) return "";
  // `010` ва `10` ҳамон қиматанд — калиди cache набояд аз навишт вобаста бошад.
  const numeric = Number(text);
  if (!Number.isFinite(numeric)) return "";
  return text.includes(".") ? String(numeric) : String(Math.trunc(numeric));
}

/** Токени ҳуҷра: `2` ё `4+` (чор ва зиёда). */
function cleanRooms(values: string[]): string[] {
  const rooms: string[] = [];
  for (const value of values) {
    const match = /^(\d{1,2})(\+?)$/.exec(value);
    if (!match) continue;
    const count = Number(match[1]);
    if (!Number.isInteger(count) || count < 0 || count > MAX_ROOMS) continue;
    const token = `${count}${match[2]}`;
    if (!rooms.includes(token)) rooms.push(token);
  }
  // Тартиби устувор: аввал ададӣ, баъд `+` пас аз ҳамон адад.
  return rooms.sort((left, right) => {
    const delta = Number.parseInt(left, 10) - Number.parseInt(right, 10);
    return delta !== 0 ? delta : left.localeCompare(right);
  });
}

function cleanPositiveInt(value: string, fallback: number): number {
  const text = cleanText(value, 12);
  if (!/^\d+$/.test(text)) return fallback;
  const parsed = Number.parseInt(text, 10);
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : fallback;
}

function orderRange(min: string, max: string): [string, string] {
  if (min === "" || max === "") return [min, max];
  return Number(min) <= Number(max) ? [min, max] : [max, min];
}

/** Ҳолати ҷустуҷӯро аз URL мехонад; ҳар қимати нодуруст хомӯшона тоза мешавад. */
export function parseSearchQuery(source: SearchQuerySource): SearchQuery {
  const q = cleanText(readRaw(source, "q"), SEARCH_MAX_QUERY_LENGTH);
  const types = cleanList(readRaw(source, "types"), 32).filter((value): value is SearchType =>
    (SEARCH_TYPES as readonly string[]).includes(value),
  );
  const status = cleanList(readRaw(source, "status"), 32).filter(
    (value): value is SearchStatus => (SEARCH_STATUSES as readonly string[]).includes(value),
  );
  const currencyRaw = cleanText(readRaw(source, "currency"), 16).toUpperCase();
  const currency = /^[A-Z]{3}$/.test(currencyRaw) ? currencyRaw : "";
  const [minPrice, maxPrice] = orderRange(
    cleanDecimal(readRaw(source, "min_price")),
    cleanDecimal(readRaw(source, "max_price")),
  );
  const [minArea, maxArea] = orderRange(
    cleanDecimal(readRaw(source, "min_area")),
    cleanDecimal(readRaw(source, "max_area")),
  );
  const pageSizeRaw = cleanPositiveInt(readRaw(source, "page_size"), DEFAULT_SEARCH_PAGE_SIZE);
  const pageSize = (SEARCH_PAGE_SIZES as readonly number[]).includes(pageSizeRaw)
    ? pageSizeRaw
    : DEFAULT_SEARCH_PAGE_SIZE;

  return {
    q,
    types: [...types].sort(),
    project: cleanText(readRaw(source, "project"), MAX_TOKEN_LENGTH).toLowerCase(),
    city: cleanText(readRaw(source, "city"), MAX_TOKEN_LENGTH),
    rooms: cleanRooms(cleanList(readRaw(source, "rooms"), 8)),
    min_price: minPrice,
    max_price: maxPrice,
    currency,
    min_area: minArea,
    max_area: maxArea,
    status: [...status].sort(),
    page: cleanPositiveInt(readRaw(source, "page"), 1),
    page_size: pageSize,
  };
}

/** Сатри query-и детерминистӣ (БЕ `?`-и пешоянд). */
export function serializeSearchQuery(query: SearchQuery): string {
  const canonical = parseSearchQuery(toParams(query));
  const params = new URLSearchParams();
  // Тартиби АЛИФБОӢ — ҳамон сатр барои ҳамон ҳолат, ҳамеша.
  const entries: [string, string][] = [];
  const push = (key: string, value: string): void => {
    if (value !== "") entries.push([key, value]);
  };
  push("city", canonical.city);
  push("currency", canonical.currency);
  push("max_area", canonical.max_area);
  push("max_price", canonical.max_price);
  push("min_area", canonical.min_area);
  push("min_price", canonical.min_price);
  if (canonical.page > 1) push("page", String(canonical.page));
  if (canonical.page_size !== DEFAULT_SEARCH_PAGE_SIZE) {
    push("page_size", String(canonical.page_size));
  }
  push("project", canonical.project);
  push("q", canonical.q);
  push("rooms", canonical.rooms.join(","));
  push("status", canonical.status.join(","));
  push("types", canonical.types.join(","));

  for (const [key, value] of entries.sort(([left], [right]) => left.localeCompare(right))) {
    params.set(key, value);
  }
  return params.toString();
}

function toParams(query: SearchQuery): Record<string, string> {
  return {
    q: query.q,
    types: query.types.join(","),
    project: query.project,
    city: query.city,
    rooms: query.rooms.join(","),
    min_price: query.min_price,
    max_price: query.max_price,
    currency: query.currency,
    min_area: query.min_area,
    max_area: query.max_area,
    status: query.status.join(","),
    page: String(query.page),
    page_size: String(query.page_size),
  };
}

/** URL-и пурраи саҳифаи ҷустуҷӯ (`base` бе query). */
export function searchPageUrl(base: string, query: SearchQuery): string {
  const serialized = serializeSearchQuery(query);
  return serialized === "" ? base : `${base}?${serialized}`;
}

/** Query-и API: ҳамон сериализатсия + `locale`. */
export function searchApiQuery(query: SearchQuery, locale: string): string {
  const params = new URLSearchParams(serializeSearchQuery(query));
  params.set("locale", locale);
  return params.toString();
}

/** Майдонҳое, ки ҳангоми тағйирашон ҳатман ба саҳифаи 1 бармегардем. */
const PAGE_RESETTING_KEYS: readonly (keyof SearchQuery)[] = [
  "q",
  "types",
  "project",
  "city",
  "rooms",
  "min_price",
  "max_price",
  "currency",
  "min_area",
  "max_area",
  "status",
  "page_size",
];

/**
 * Тағйири ҳолат бо қоидаҳои вобастагӣ.
 *
 * Ҳар тағйири филтр саҳифаро ба 1 бармегардонад — вагарна корбар дар саҳифаи
 * 7-и натиҷаи НАВ меафтод ва рӯйхати холӣ медид.
 */
export function changeSearchQuery(
  query: SearchQuery,
  patch: Partial<SearchQuery>,
): SearchQuery {
  const next: SearchQuery = { ...query, ...patch };
  const touched = PAGE_RESETTING_KEYS.some((key) => key in patch);
  if (touched && patch.page === undefined) next.page = 1;

  const canonical = parseSearchQuery(toParams(next));
  // `serialize` қиматҳои пешфарзро намебарорад, пас онҳо баъди рафту баргашт
  // аз ҳолати ҷорӣ гирифта мешаванд, на аз пешфарзи хушк.
  canonical.page = next.page;
  canonical.page_size = next.page_size;
  return canonical;
}

/** Ҳамаи филтрҳоро тоза мекунад, вале худи матни ҷустуҷӯро нигоҳ медорад. */
export function clearSearchFilters(query: SearchQuery): SearchQuery {
  return { ...emptySearchQuery(), q: query.q, page_size: query.page_size };
}

/** Оё матни ҷустуҷӯ барои дархост тайёр аст? */
export function isSearchQueryReady(query: SearchQuery): boolean {
  return query.q.length >= SEARCH_MIN_QUERY_LENGTH;
}

/** Як «чипи» филтри фаъол. */
export interface SearchChip {
  id: string;
  field: keyof SearchQuery;
  /** Қимати мушаххас барои майдонҳои бисёрқимата (вагарна `null`). */
  value: string | null;
  /** Калиди i18n-и номи майдон (тарҷума ба зиммаи компонент). */
  labelKey: string;
  qualifierKey: string | null;
  rawValue: string;
}

const MULTI_FIELDS = new Set<string>(["types", "rooms", "status"]);

/** Оё майдон бисёрқимата аст? */
export function isMultiValueSearchField(field: keyof SearchQuery): boolean {
  return MULTI_FIELDS.has(field);
}

/** Оё ақаллан як ФИЛТР (бе матн ва саҳифабандӣ) фаъол аст? */
export function hasActiveSearchFilters(query: SearchQuery): boolean {
  return (
    query.types.length > 0 ||
    query.project !== "" ||
    query.city !== "" ||
    query.rooms.length > 0 ||
    query.status.length > 0 ||
    query.min_price !== "" ||
    query.max_price !== "" ||
    query.currency !== "" ||
    query.min_area !== "" ||
    query.max_area !== ""
  );
}

/**
 * Оё филтри танҳо-квартирагӣ фаъол аст?
 *
 * Backend дар ин ҳолат блокҳои дигарро ХОРИҶ мекунад
 * (`filter-what-you-can-honor`), бинобар ин UI бояд шарҳ диҳад, ки чаро
 * лоиҳаҳо ва саҳифаҳо нопадид шуданд.
 */
export function hasApartmentOnlyFilters(query: SearchQuery): boolean {
  return APARTMENT_ONLY_FILTERS.some((field) => {
    const value = query[field];
    return Array.isArray(value) ? value.length > 0 : value !== "";
  });
}

/**
 * Оё филтри нарх бе валюта монда аст?
 *
 * Табдили валюта ҲЕҶ ГОҲ иҷро намешавад, бинобар ин дар tenant-и дуволюта
 * ҳудуди нарх бе `currency` рад мешавад.
 */
export function searchPriceCurrencyMissing(
  query: SearchQuery,
  currencies: readonly string[],
): boolean {
  const hasBound = query.min_price !== "" || query.max_price !== "";
  return hasBound && currencies.length > 1 && query.currency === "";
}

/**
 * Дархости бехатар барои API.
 *
 * Агар валюта интихоб нашуда бошад, ҳудуди нарх партофта мешавад — вагарна
 * backend хатои устувор бармегардонд ва корбар ба ҷои рӯйхат экрани хато медид.
 */
export function sanitizeSearchQueryForRequest(
  query: SearchQuery,
  currencies: readonly string[],
): SearchQuery {
  if (!searchPriceCurrencyMissing(query, currencies)) return query;
  return { ...query, min_price: "", max_price: "" };
}
