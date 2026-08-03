// Ҳолати филтрҳои каталог: хондан аз URL, навиштан ба URL ва қоидаҳои
// вобастагии филтрҳо.
//
// ТАҚСИМИ МАСЪУЛИЯТ (муҳим):
//   * САНИТИЗАТСИЯ ва СЕРИАЛИЗАТСИЯИ хом дар `lib/apartmentQuery.ts`
//     (agent B2) зиндагӣ мекунад — ЯГОНА манбаи шакли URL барои тамоми app.
//     Ин ҷо он ТАКРОР НАМЕШАВАД: ду сериализатор ба ҳамон филтр ду URL ва ду
//     калиди cache-и backend медоданд.
//   * Ин модул қабати ТЕАМУЛИ UI аст: ҳолати ЗИЧ (ҳар майдон ҳамеша ҳаст,
//     бе `undefined`), қоидаи волид -> фарзанд, бозгашт ба саҳифаи 1,
//     чипҳои филтри фаъол.
//
// ЧАРО ҲОЛАТИ ЗИЧ: компонентҳои форма ба қимати муайян ниёз доранд
// (`value={query.search}`); бо шакли сарбастаи `search?: string` ҳар input
// байни controlled ва uncontrolled мепарид — камбудии классикии React.

import {
  apartmentApiQuery as serializeApiQuery,
  parseApartmentQuery as parseSparseQuery,
  serializeApartmentQuery as serializeSparseQuery,
  type ApartmentQuery as SparseApartmentQuery,
  type ApartmentQueryInput,
  type ApartmentFinishing,
  type PublicApartmentStatus,
} from "../../../lib/apartmentQuery";

import { APT } from "./messages";
import {
  DEFAULT_APARTMENT_PAGE_SIZE,
  DEFAULT_APARTMENT_SORT,
  DEFAULT_APARTMENT_VIEW,
  type ApartmentQuery,
} from "./types";

/** Манбаи хом: `URLSearchParams`, сатр ё `searchParams`-и серверии Next. */
export type ApartmentQuerySource = ApartmentQueryInput;

/** Ҳадди дарозии сатри ҷустуҷӯ — ҳамон ҳадди `lib/apartmentQuery`. */
export const APARTMENT_SEARCH_MAX_LENGTH = 100;

/** Ҳолати холии филтрҳо (ҳамон чизе, ки route-и базавӣ дорад). */
export function emptyApartmentQuery(): ApartmentQuery {
  return {
    search: "",
    project: "",
    building: "",
    floor: "",
    unit_type: "",
    rooms: [],
    bedrooms: [],
    min_area: "",
    max_area: "",
    min_price: "",
    max_price: "",
    currency: "",
    status: [],
    finishing: [],
    orientation: [],
    features: [],
    available_from: "",
    sort: DEFAULT_APARTMENT_SORT,
    page: 1,
    page_size: DEFAULT_APARTMENT_PAGE_SIZE,
    view: DEFAULT_APARTMENT_VIEW,
  };
}

/** Аввалин қимати рӯйхат ё сатри холӣ. */
function firstOf(values: readonly string[] | undefined): string {
  return values?.[0] ?? "";
}

/** Ҳудуди чаппаро рост мекунад (танҳо вақте ҳарду қимат ҳастанд). */
function orderRange(min: string, max: string): [string, string] {
  if (min === "" || max === "") return [min, max];
  return Number(min) <= Number(max) ? [min, max] : [max, min];
}

/**
 * Шакли сарбастаи `lib/apartmentQuery` -> ҳолати зичи UI.
 *
 * Ин ҷо инчунин қоидаи волид -> фарзанд татбиқ мешавад: бе лоиҳа бино маъно
 * надорад, бе бино — ошёна. `lib` барои ин майдонҳо рӯйхатро дастгирӣ
 * мекунад, вале UI-и каталог интихоби ЯГОНА дорад (занҷири вобастагӣ бо
 * интихоби бисёр маъно намедиҳад), бинобар ин қимати аввал гирифта мешавад.
 */
function fromSparse(sparse: SparseApartmentQuery): ApartmentQuery {
  const project = firstOf(sparse.project);
  const building = project === "" ? "" : firstOf(sparse.building);
  const floor = building === "" ? "" : firstOf(sparse.floor);
  const [minArea, maxArea] = orderRange(sparse.min_area ?? "", sparse.max_area ?? "");
  const [minPrice, maxPrice] = orderRange(sparse.min_price ?? "", sparse.max_price ?? "");

  return {
    search: sparse.search ?? "",
    project,
    building,
    floor,
    unit_type: firstOf(sparse.unit_type),
    rooms: (sparse.rooms ?? []).map(String),
    bedrooms: (sparse.bedrooms ?? []).map(String),
    min_area: minArea,
    max_area: maxArea,
    min_price: minPrice,
    max_price: maxPrice,
    currency: sparse.currency ?? "",
    status: [...(sparse.status ?? [])],
    finishing: [...(sparse.finishing ?? [])],
    orientation: [...(sparse.orientation ?? [])],
    features: [...(sparse.features ?? [])],
    available_from: sparse.available_from ?? "",
    sort: sparse.sort ?? DEFAULT_APARTMENT_SORT,
    page: sparse.page ?? 1,
    page_size: sparse.page_size ?? DEFAULT_APARTMENT_PAGE_SIZE,
    view: sparse.view ?? DEFAULT_APARTMENT_VIEW,
  };
}

/** Адади бутуни каталог аз сатр (қимати нодуруст партофта мешавад). */
function toCounts(values: readonly string[]): number[] {
  const numbers: number[] = [];
  for (const value of values) {
    const parsed = Number(value);
    if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 99) numbers.push(parsed);
  }
  return numbers;
}

/** Ҳолати зичи UI -> шакли сарбастаи `lib/apartmentQuery`. */
function toSparse(query: ApartmentQuery): SparseApartmentQuery {
  const sparse: SparseApartmentQuery = {};
  if (query.search !== "") sparse.search = query.search;
  if (query.project !== "") sparse.project = [query.project];
  if (query.project !== "" && query.building !== "") sparse.building = [query.building];
  if (query.building !== "" && query.floor !== "") sparse.floor = [query.floor];
  if (query.unit_type !== "") sparse.unit_type = [query.unit_type];
  if (query.rooms.length > 0) sparse.rooms = toCounts(query.rooms);
  if (query.bedrooms.length > 0) sparse.bedrooms = toCounts(query.bedrooms);
  if (query.min_area !== "") sparse.min_area = query.min_area;
  if (query.max_area !== "") sparse.max_area = query.max_area;
  if (query.min_price !== "") sparse.min_price = query.min_price;
  if (query.max_price !== "") sparse.max_price = query.max_price;
  if (query.currency !== "") sparse.currency = query.currency;
  if (query.status.length > 0) sparse.status = query.status as PublicApartmentStatus[];
  if (query.finishing.length > 0) sparse.finishing = query.finishing as ApartmentFinishing[];
  if (query.orientation.length > 0) sparse.orientation = [...query.orientation];
  if (query.features.length > 0) sparse.features = [...query.features];
  if (query.available_from !== "") sparse.available_from = query.available_from;
  sparse.sort = query.sort;
  sparse.view = query.view;
  sparse.page = query.page;
  sparse.page_size = query.page_size;
  return sparse;
}

/** Ҳолати филтрҳоро аз URL мехонад (санитизатсия дар `lib/apartmentQuery`). */
export function parseApartmentQuery(source: ApartmentQuerySource): ApartmentQuery {
  return fromSparse(parseSparseQuery(source));
}

/**
 * Сатри query-и детерминистӣ (БЕ `?`-и пешоянд).
 *
 * Тартиби калидҳо, кодкунӣ ва партофтани қиматҳои пешфарз пурра ба
 * `lib/apartmentQuery` вогузор шудааст.
 */
export function serializeApartmentQuery(query: ApartmentQuery): string {
  return serializeSparseQuery(toSparse(query));
}

/** URL-и пурраи каталог барои navigation (`base` бе query). */
export function apartmentCatalogUrl(base: string, query: ApartmentQuery): string {
  const serialized = serializeApartmentQuery(query);
  return serialized === "" ? base : `${base}?${serialized}`;
}

/** Query-и API: ҳамон сериализатсия + `locale` (+ токени пешнамоиш). */
export function apartmentApiQuery(
  query: ApartmentQuery,
  locale: string,
  previewToken?: string | null,
): string {
  return serializeApiQuery(toSparse(query), locale, { previewToken: previewToken ?? null });
}

/** Майдонҳои бисёрқимата — маҳз ҳамин шаш. */
const MULTI_VALUE_FIELDS = [
  "rooms",
  "bedrooms",
  "status",
  "finishing",
  "orientation",
  "features",
] as const;

/** Майдонҳое, ки ҳангоми тағйирашон ҳатман ба саҳифаи 1 бармегардем. */
const PAGE_RESETTING_KEYS: readonly (keyof ApartmentQuery)[] = [
  "search",
  "project",
  "building",
  "floor",
  "unit_type",
  "rooms",
  "bedrooms",
  "min_area",
  "max_area",
  "min_price",
  "max_price",
  "currency",
  "status",
  "finishing",
  "orientation",
  "features",
  "available_from",
  "sort",
  "page_size",
];

/**
 * Тағйири ҳолати филтрҳо бо қоидаҳои вобастагӣ.
 *
 * 1. Тағйири лоиҳа бино ва ошёнаро тоза мекунад; тағйири бино — ошёнаро
 *    (§4-и супориш — ҳам дар UI ва ҳам дар дархост).
 * 2. Ҳар тағйири филтр саҳифаро ба 1 бармегардонад, вагарна корбар дар
 *    саҳифаи 7-и натиҷаи нав меафтод ва ҳолати холӣ медид.
 * 3. `view` филтр НЕСТ — он саҳифаро аз нав намегардонад.
 * 4. Натиҷа тавассути `serialize -> parse` мегузарад, то ҳолати UI ҲАМЕША
 *    маҳз ҳамон чизе бошад, ки URL нишон медиҳад (тартиби устувори
 *    рӯйхатҳо, қимати каноникии Decimal, партофтани қимати нодуруст).
 */
export function changeApartmentQuery(
  query: ApartmentQuery,
  patch: Partial<ApartmentQuery>,
): ApartmentQuery {
  const next: ApartmentQuery = { ...query, ...patch };

  if (patch.project !== undefined && patch.project !== query.project) {
    if (patch.building === undefined) next.building = "";
    if (patch.floor === undefined) next.floor = "";
  }
  if (patch.building !== undefined && patch.building !== query.building) {
    if (patch.floor === undefined) next.floor = "";
  }
  if (next.project === "") {
    next.building = "";
    next.floor = "";
  }
  if (next.building === "") next.floor = "";

  const touchedFilter = PAGE_RESETTING_KEYS.some((key) => key in patch);
  if (touchedFilter && patch.page === undefined) next.page = 1;

  const canonical = parseApartmentQuery(new URLSearchParams(serializeApartmentQuery(next)));
  // `serialize` қиматҳои пешфарзро намебарорад, пас онҳо баъди рафту баргашт
  // аз ҳолати ҷорӣ гирифта мешаванд, на аз пешфарзи хушк.
  canonical.sort = next.sort;
  canonical.view = next.view;
  canonical.page = next.page;
  canonical.page_size = next.page_size;
  return canonical;
}

/** Ҳамаи филтрҳоро тоза мекунад, вале тартиб ва намудро нигоҳ медорад. */
export function clearApartmentFilters(query: ApartmentQuery): ApartmentQuery {
  return {
    ...emptyApartmentQuery(),
    sort: query.sort,
    view: query.view,
    page_size: query.page_size,
  };
}

/**
 * Оё филтри нарх бе валюта монда аст?
 *
 * §4-и қарордод: агар tenant зиёда аз як валюта дошта бошад, ҳеҷ табдил
 * намешавад ва филтри нарх БЕ `currency` маъно надорад.
 */
export function apartmentPriceCurrencyMissing(
  query: ApartmentQuery,
  currencies: readonly string[],
): boolean {
  const hasPriceBound = query.min_price !== "" || query.max_price !== "";
  return hasPriceBound && currencies.length > 1 && query.currency === "";
}

/**
 * Дархости бехатар барои API.
 *
 * Агар валюта интихоб нашуда бошад, ҳудуди нарх партофта мешавад — вагарна
 * backend хатои устувор бармегардонд ва корбар ба ҷои рӯйхат экрани хато
 * медид. UI дар ин ҳолат хоҳиши интихоби валютаро нишон медиҳад.
 */
export function sanitizeApartmentQueryForRequest(
  query: ApartmentQuery,
  currencies: readonly string[],
): ApartmentQuery {
  if (!apartmentPriceCurrencyMissing(query, currencies)) return query;
  return { ...query, min_price: "", max_price: "" };
}

/**
 * Оё дархост филтр/ҷустуҷӯ/саҳифабандӣ дорад?
 *
 * SEO (§9): route-и базавӣ индексатсия мешавад, ҳар варианти дигар —
 * `noindex,follow`. `view` ва `sort` низ вариантҳои такрории ҳамон мазмунанд.
 */
export function isApartmentQueryFiltered(query: ApartmentQuery): boolean {
  return serializeApartmentQuery(query) !== "";
}

/** Як «чипи» филтри фаъол барои панели болоии натиҷаҳо. */
export interface ApartmentChip {
  /** Калиди устувор барои React ва тест. */
  id: string;
  field: keyof ApartmentQuery;
  /** Қимати мушаххас барои майдонҳои бисёрқимата (вагарна `null`). */
  value: string | null;
  /** Калиди i18n-и номи майдон. */
  labelKey: string;
  /** Калиди i18n-и муайянкунанда («аз»/«то») барои ҳудудҳо. */
  qualifierKey: string | null;
  /** Матни хоми қимат (тарҷумаи он ба зиммаи компонент). */
  rawValue: string;
}

const CHIP_FIELDS: readonly {
  field: keyof ApartmentQuery;
  labelKey: string;
  qualifierKey?: string;
  multi?: boolean;
}[] = [
  { field: "search", labelKey: APT.search },
  { field: "project", labelKey: APT.project },
  { field: "building", labelKey: APT.building },
  { field: "floor", labelKey: APT.floor },
  { field: "unit_type", labelKey: APT.unitType },
  { field: "rooms", labelKey: APT.rooms, multi: true },
  { field: "bedrooms", labelKey: APT.bedrooms, multi: true },
  { field: "min_area", labelKey: APT.area, qualifierKey: APT.from },
  { field: "max_area", labelKey: APT.area, qualifierKey: APT.to },
  { field: "min_price", labelKey: APT.price, qualifierKey: APT.from },
  { field: "max_price", labelKey: APT.price, qualifierKey: APT.to },
  { field: "currency", labelKey: APT.currency },
  { field: "status", labelKey: APT.status, multi: true },
  { field: "finishing", labelKey: APT.finishing, multi: true },
  { field: "orientation", labelKey: APT.orientation, multi: true },
  { field: "features", labelKey: APT.features, multi: true },
  { field: "available_from", labelKey: APT.availableFrom },
];

/** Рӯйхати чипҳои филтри фаъол бо тартиби собит. */
export function activeApartmentChips(query: ApartmentQuery): ApartmentChip[] {
  const chips: ApartmentChip[] = [];
  for (const { field, labelKey, qualifierKey, multi } of CHIP_FIELDS) {
    if (multi) {
      for (const value of query[field] as string[]) {
        chips.push({
          id: `${field}:${value}`,
          field,
          value,
          labelKey,
          qualifierKey: qualifierKey ?? null,
          rawValue: value,
        });
      }
      continue;
    }
    const value = query[field] as string;
    if (value !== "") {
      chips.push({
        id: field,
        field,
        value: null,
        labelKey,
        qualifierKey: qualifierKey ?? null,
        rawValue: value,
      });
    }
  }
  return chips;
}

/** Як чипро аз ҳолати филтрҳо мебарорад (бо ҳамон қоидаҳои вобастагӣ). */
export function removeApartmentChip(
  query: ApartmentQuery,
  chip: ApartmentChip,
): ApartmentQuery {
  if (chip.value === null) {
    return changeApartmentQuery(query, { [chip.field]: "" } as Partial<ApartmentQuery>);
  }
  const current = query[chip.field] as string[];
  const next = current.filter((item) => item !== chip.value);
  return changeApartmentQuery(query, { [chip.field]: next } as Partial<ApartmentQuery>);
}

/** Оё ақаллан як ФИЛТР (бе тартиб/намуд/саҳифа) фаъол аст? */
export function hasActiveApartmentFilters(query: ApartmentQuery): boolean {
  return activeApartmentChips(query).length > 0;
}

const MULTI_FIELD_SET = new Set<string>(MULTI_VALUE_FIELDS);

/** Оё майдон бисёрқимата аст? (барои компонентҳои филтр). */
export function isMultiValueApartmentField(field: keyof ApartmentQuery): boolean {
  return MULTI_FIELD_SET.has(field);
}
