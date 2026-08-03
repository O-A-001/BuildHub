// Ҳолати каталоги квартираҳо дар URL — таҳлил ва сериализатсияи ДЕТЕРМИНИСТӢ
// (Phase 4.5, қарордоди §6 ва §9).
//
// Барои чӣ ин модул вуҷуд дорад:
//   * Ҳолати филтрҳо дар URL зиндагӣ мекунад (share, back/forward, SSR). Агар
//     ҳар компонент худаш query месохт, ду роҳи гуногун ба ҳамон филтр ду URL
//     ва ду калиди cache-и backend медоданд.
//   * Қимати аз корбар омада (URL-и дастӣ, ҳавола аз берун, бот) ҲЕҶ ГОҲ
//     эътимоднок нест: ҳар қимати нодуруст хомӯшона партофта мешавад, то UI
//     ба backend query-и вайрон нафиристад.
//
// ҚОИДАҲОИ СЕРИАЛИЗАТСИЯ (детерминизми қатъӣ):
//   1. Калидҳо бо тартиби АЛИФБОӢ.
//   2. Массивҳо: такрор нест, тартиби устувор (ададҳо — ададӣ, сатрҳо — бо
//      коди рамз), бо вергул пайваст мешаванд.
//   3. Қимати ПЕШФАРЗ (`sort=featured`, `page=1`, `page_size=24`, `view=grid`)
//      дар URL НЕСТ.
//   4. Қимати нодуруст тоза мешавад, на ин ки хато партояд.
//
// Аз ин ҷо ду кафолат мебарояд, ки тестҳо онҳоро месанҷанд:
//   * `serialize(parse(x))` идемпотент аст;
//   * `serialize` ХУДАШ низ нормализатсия мекунад, бинобар ин ҳолати дастӣ
//     сохташуда ҳам ҳамон як сатрро медиҳад.
//
// ЭЗОҲИ МЕЪМОРӢ: `apps/public-site` бо тести
// `app/components/__tests__/noDashboardImport.test.ts` аз `@buildhub/types`
// ҶУДО аст, бинобар ин allowlist-ҳо ин ҷо ТАКРОР мешаванд, на ворид. Дурустии
// такрор бо `__tests__/apartmentQueryContract.test.ts` дар CI санҷида мешавад:
// он `packages/types/src/public-apartments.ts`-ро мехонад ва рӯйхатҳоро
// муқоиса мекунад — дар ҳолати фарқ тест сурх мешавад.

// --- allowlist-ҳо (нусхаи қарордод §3 ва §6) ---------------------------------

/** Ҳолати оммавии квартира. */
export type PublicApartmentStatus = "available" | "reserved" | "sold" | "not_available";

export const PUBLIC_APARTMENT_STATUSES: readonly PublicApartmentStatus[] = [
  "available",
  "reserved",
  "sold",
  "not_available",
];

/** Навъи ороиш (`FinishingType`-и домен). */
export type ApartmentFinishing =
  | "none"
  | "rough"
  | "pre_finished"
  | "finished"
  | "turnkey"
  | "designer";

export const APARTMENT_FINISHING_TYPES: readonly ApartmentFinishing[] = [
  "none",
  "rough",
  "pre_finished",
  "finished",
  "turnkey",
  "designer",
];

/** Allowlist-и тартиб. Ҳар қимати дигар партофта мешавад. */
export type ApartmentSort =
  | "featured"
  | "newest"
  | "price_asc"
  | "price_desc"
  | "area_asc"
  | "area_desc"
  | "floor_asc"
  | "floor_desc"
  | "rooms_asc"
  | "rooms_desc"
  | "availability";

export const APARTMENT_SORTS: readonly ApartmentSort[] = [
  "featured",
  "newest",
  "price_asc",
  "price_desc",
  "area_asc",
  "area_desc",
  "floor_asc",
  "floor_desc",
  "rooms_asc",
  "rooms_desc",
  "availability",
];

/** Намуди намоиши каталог. */
export type ApartmentView = "grid" | "list";

export const APARTMENT_VIEWS: readonly ApartmentView[] = ["grid", "list"];

/** Андозаҳои иҷозатдодашудаи саҳифа. */
export const APARTMENT_PAGE_SIZES: readonly number[] = [12, 24, 36, 48];

export const DEFAULT_APARTMENT_SORT: ApartmentSort = "featured";
export const DEFAULT_APARTMENT_VIEW: ApartmentView = "grid";
export const DEFAULT_APARTMENT_PAGE_SIZE = 24;
export const DEFAULT_APARTMENT_PAGE = 1;

// --- шакли ҳолат --------------------------------------------------------------

/**
 * Филтрҳо (бе тартиб, саҳифа ва намуд).
 *
 * ҚАСДАН `type`, на `interface`: `interface` index signature-и ниҳонӣ надорад
 * ва ҳамчун `Record<string, unknown>` қабул намешавад — маҳз ҳамин камбудӣ дар
 * Phase 3 сохтани query-ро мешикаст.
 */
export type ApartmentFilterState = {
  search?: string;
  project?: string[];
  building?: string[];
  floor?: string[];
  unit_type?: string[];
  rooms?: number[];
  bedrooms?: number[];
  min_area?: string;
  max_area?: string;
  min_price?: string;
  max_price?: string;
  currency?: string;
  status?: PublicApartmentStatus[];
  finishing?: ApartmentFinishing[];
  orientation?: string[];
  features?: string[];
  available_from?: string;
};

/**
 * Ҳолати пурраи каталог.
 *
 * `locale` ин ҷо НЕСТ: он аз сегменти роҳ (`/[locale]/apartments`) меояд;
 * такрори он дар query метавонад бо роҳ мухолиф шавад. Ба query-и API он бо
 * `apartmentApiQuery()` часпонда мешавад.
 */
export type ApartmentQuery = ApartmentFilterState & {
  sort?: ApartmentSort;
  page?: number;
  page_size?: number;
  view?: ApartmentView;
};

/** Ҳамаи калидҳои шинохта — ҳар калиди дигар нодида гирифта мешавад. */
export const APARTMENT_QUERY_KEYS: readonly string[] = [
  "available_from",
  "bedrooms",
  "building",
  "currency",
  "features",
  "finishing",
  "floor",
  "max_area",
  "max_price",
  "min_area",
  "min_price",
  "orientation",
  "page",
  "page_size",
  "project",
  "rooms",
  "search",
  "sort",
  "status",
  "unit_type",
  "view",
];

/** Он чизе, ки `parse` қабул карда метавонад. */
export type ApartmentQueryInput =
  | string
  | URLSearchParams
  | Record<string, string | string[] | undefined | null>;

/** Натиҷаи таҳлил ҳамроҳи ҳисоботи он чи партофта шуд. */
export interface ApartmentQueryDiagnostics {
  query: ApartmentQuery;
  /** `"<калид>=<қимати хом>"` барои ҳар қимати РАД шуда. */
  rejected: string[];
  /** Калидҳои НОШИНОС (хомӯшона нодида гирифта мешаванд, қарордод §6). */
  ignored: string[];
}

// --- қоидаҳои эътимоднокии қимат ---------------------------------------------

/** Ҳадди дарозии матни ҷустуҷӯ — бештараш ба backend фиристода намешавад. */
const SEARCH_MAX_LENGTH = 100;

/** Slug ё UUID-и волидайн (лоиҳа/бино/ошёна/навъ). */
const IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

/** Коди феатура (`UnitFeatureDefinition.code`). */
const FEATURE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

/**
 * Самт — дар домен `CharField(max_length=32)`-и ОЗОД аст, бинобар ин рӯйхати
 * сахт нест. Вале қимат ба chip-и намоён меафтад, аз ин рӯ танҳо ҳарф, рақам,
 * фосила, `-` ва `_` иҷозат дода мешавад; вергул (ҷудокунандаи массив) ва ҳар
 * рамзи қавс/қуотаи HTML рад мешавад.
 */
const ORIENTATION_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} _-]{0,31}$/u;

/** Decimal-и мусбат бо ҳадди аксар ду рақами баъди нуқта. */
const DECIMAL_PATTERN = /^(\d{1,9})(?:\.(\d{1,2}))?$/;

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const CURRENCY_PATTERN = /^[A-Za-z]{3}$/;

const INTEGER_PATTERN = /^\d{1,6}$/;

const COUNT_PATTERN = /^\d{1,2}$/;

/** Рамзҳои идоракунӣ ҳеҷ гоҳ ба query намеафтанд. */
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001F\u007F]/g;

/** Матни ҷустуҷӯ: бе рамзи идоракунӣ, фосилаҳо ҷамъ, дарозӣ маҳдуд. */
function canonicalSearch(raw: string): string | undefined {
  const collapsed = raw.replace(CONTROL_CHARS, "").replace(/\s+/g, " ").trim();
  if (collapsed.length === 0) return undefined;
  const clipped = collapsed.slice(0, SEARCH_MAX_LENGTH).trim();
  return clipped.length > 0 ? clipped : undefined;
}

/** Коди асъор — ҳамеша бо ҳарфи КАЛОН (ISO-4217). */
function canonicalCurrency(raw: string): string | undefined {
  return CURRENCY_PATTERN.test(raw) ? raw.toUpperCase() : undefined;
}

/**
 * Decimal-и каноникӣ ё `undefined`.
 *
 * `007.50` -> `7.5`; `0`, `-5` ва `abc` -> `undefined`. Ҳисоб бо СТРИНГ
 * меравад: `parseFloat` ҳеҷ гоҳ ба нарх намерасад.
 */
function canonicalDecimal(raw: string): string | undefined {
  const match = DECIMAL_PATTERN.exec(raw);
  if (match === null) return undefined;
  const whole = (match[1] ?? "").replace(/^0+(?=\d)/, "");
  const fraction = (match[2] ?? "").replace(/0+$/, "");
  const canonical = fraction.length > 0 ? `${whole}.${fraction}` : whole;
  // Сифр филтр нест — он ҳамаи натиҷаҳоро мемонад ва танҳо URL-ро дароз мекунад.
  return canonical === "0" ? undefined : canonical;
}

/** Санаи воқеии тақвимӣ (`2026-02-30` рад мешавад). */
function canonicalDate(raw: string): string | undefined {
  const match = DATE_PATTERN.exec(raw);
  if (match === null) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return undefined;
  }
  return raw;
}

/** Адади бутуни ғайриманфӣ дар ҳудуди мантиқӣ (ҳуҷра/хобгоҳ). */
function canonicalCount(raw: string): number | undefined {
  if (!COUNT_PATTERN.test(raw)) return undefined;
  const value = Number(raw);
  return value >= 0 && value <= 99 ? value : undefined;
}

const isIdentifier = (token: string): string | undefined =>
  IDENTIFIER_PATTERN.test(token) ? token : undefined;

const isFeature = (token: string): string | undefined =>
  FEATURE_PATTERN.test(token) ? token : undefined;

const isOrientation = (token: string): string | undefined =>
  ORIENTATION_PATTERN.test(token) ? token : undefined;

const isStatus = (token: string): string | undefined =>
  (PUBLIC_APARTMENT_STATUSES as readonly string[]).includes(token) ? token : undefined;

const isFinishing = (token: string): string | undefined =>
  (APARTMENT_FINISHING_TYPES as readonly string[]).includes(token) ? token : undefined;

const isSort = (value: string): string | undefined =>
  (APARTMENT_SORTS as readonly string[]).includes(value) ? value : undefined;

const isView = (value: string): string | undefined =>
  (APARTMENT_VIEWS as readonly string[]).includes(value) ? value : undefined;

// --- ёварҳои дохилӣ -----------------------------------------------------------

/**
 * Ҳамаи шаклҳои вуруд ба як `Map<калид, қиматҳои хом>` табдил меёбанд.
 *
 * `URLSearchParams` бо duck typing шинохта мешавад, на бо `instanceof`:
 * `ReadonlyURLSearchParams`-и Next метавонад дар realm-и дигар сохта шавад ва
 * он ҷо `instanceof` `false` медод.
 */
function collectRawValues(input: ApartmentQueryInput): Map<string, string[]> {
  const collected = new Map<string, string[]>();
  const push = (key: string, value: string): void => {
    const bucket = collected.get(key);
    if (bucket) bucket.push(value);
    else collected.set(key, [value]);
  };

  if (typeof input === "string") {
    const params = new URLSearchParams(input.startsWith("?") ? input.slice(1) : input);
    params.forEach((value, key) => push(key, value));
    return collected;
  }

  const candidate = input as URLSearchParams;
  if (typeof candidate.forEach === "function" && typeof candidate.getAll === "function") {
    candidate.forEach((value, key) => push(key, value));
    return collected;
  }

  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      for (const item of value) if (typeof item === "string") push(key, item);
    } else if (typeof value === "string") {
      push(key, value);
    }
  }
  return collected;
}

/** Қиматҳои хомро ба токенҳо мешиканад: `a,b` ва `?x=a&x=b` як хел кор мекунанд. */
function tokenize(values: readonly string[]): string[] {
  const tokens: string[] = [];
  for (const value of values) {
    for (const piece of value.split(",")) {
      const trimmed = piece.replace(CONTROL_CHARS, "").trim();
      if (trimmed.length > 0) tokens.push(trimmed);
    }
  }
  return tokens;
}

/** Аввалин қимати хом (барои майдонҳои якқимата). */
function firstValue(values: readonly string[]): string | undefined {
  const raw = values[0];
  if (raw === undefined) return undefined;
  const cleaned = raw.replace(CONTROL_CHARS, "").trim();
  return cleaned.length > 0 ? cleaned : undefined;
}

/**
 * Такрорро тоза мекунад ва тартиби устувори сатрҳоро медиҳад.
 *
 * `sort()`-и пешфарз бо коди UTF-16 муқоиса мекунад — на ба забони муҳит
 * вобаста аст ва на ба платформа, бинобар ин дар CI ва мошини корӣ натиҷа
 * ҳамон аст. `localeCompare` ҚАСДАН истифода намешавад.
 */
function normalizeStrings(tokens: readonly string[]): string[] {
  return Array.from(new Set(tokens)).sort();
}

/** Такрорро тоза мекунад ва тартиби АДАДИИ устувор медиҳад. */
function normalizeNumbers(values: readonly number[]): number[] {
  return Array.from(new Set(values)).sort((left, right) => left - right);
}

// --- таҳлил -------------------------------------------------------------------

/**
 * `searchParams` -> `ApartmentQuery` бо санитизатсияи пурра ва ҳисоботи он чи
 * партофта шуд.
 *
 * Ҳеҷ гоҳ exception намепартояд: вуруди хатарнок ба ҳолати ТОЗА табдил меёбад.
 */
export function parseApartmentQueryWithDiagnostics(
  input: ApartmentQueryInput,
): ApartmentQueryDiagnostics {
  const raw = collectRawValues(input);
  const query: ApartmentQuery = {};
  const rejected: string[] = [];
  const ignored: string[] = [];
  const known = new Set(APARTMENT_QUERY_KEYS);

  for (const key of raw.keys()) {
    if (!known.has(key)) ignored.push(key);
  }

  /** Массиви сатрӣ бо тафтиши ҳар токен. */
  const stringList = (key: string, accept: (token: string) => string | undefined): string[] => {
    const values = raw.get(key);
    if (values === undefined) return [];
    const accepted: string[] = [];
    for (const token of tokenize(values)) {
      const normalized = accept(token);
      if (normalized === undefined) rejected.push(`${key}=${token}`);
      else accepted.push(normalized);
    }
    return normalizeStrings(accepted);
  };

  /** Массиви ададӣ бо тафтиши ҳар токен. */
  const numberList = (key: string): number[] => {
    const values = raw.get(key);
    if (values === undefined) return [];
    const accepted: number[] = [];
    for (const token of tokenize(values)) {
      const normalized = canonicalCount(token);
      if (normalized === undefined) rejected.push(`${key}=${token}`);
      else accepted.push(normalized);
    }
    return normalizeNumbers(accepted);
  };

  /** Майдони якқимата. */
  const single = (
    key: string,
    accept: (value: string) => string | undefined,
  ): string | undefined => {
    const values = raw.get(key);
    if (values === undefined) return undefined;
    const value = firstValue(values);
    if (value === undefined) return undefined;
    const normalized = accept(value);
    if (normalized === undefined) rejected.push(`${key}=${value}`);
    return normalized;
  };

  // --- матни ҷустуҷӯ ---
  const search = single("search", canonicalSearch);
  if (search !== undefined) query.search = search;

  // --- волидайн ва навъ ---
  const project = stringList("project", isIdentifier);
  if (project.length > 0) query.project = project;
  const building = stringList("building", isIdentifier);
  if (building.length > 0) query.building = building;
  const floor = stringList("floor", isIdentifier);
  if (floor.length > 0) query.floor = floor;
  const unitType = stringList("unit_type", isIdentifier);
  if (unitType.length > 0) query.unit_type = unitType;

  // --- ададҳо ---
  const rooms = numberList("rooms");
  if (rooms.length > 0) query.rooms = rooms;
  const bedrooms = numberList("bedrooms");
  if (bedrooms.length > 0) query.bedrooms = bedrooms;

  // --- ҳудудҳо ---
  const minArea = single("min_area", canonicalDecimal);
  if (minArea !== undefined) query.min_area = minArea;
  const maxArea = single("max_area", canonicalDecimal);
  if (maxArea !== undefined) query.max_area = maxArea;
  const minPrice = single("min_price", canonicalDecimal);
  if (minPrice !== undefined) query.min_price = minPrice;
  const maxPrice = single("max_price", canonicalDecimal);
  if (maxPrice !== undefined) query.max_price = maxPrice;

  const currency = single("currency", canonicalCurrency);
  if (currency !== undefined) query.currency = currency;

  // --- allowlist-ҳо ---
  const statuses = stringList("status", isStatus) as PublicApartmentStatus[];
  if (statuses.length > 0) query.status = statuses;

  const finishing = stringList("finishing", isFinishing) as ApartmentFinishing[];
  if (finishing.length > 0) query.finishing = finishing;

  const orientation = stringList("orientation", isOrientation);
  if (orientation.length > 0) query.orientation = orientation;

  const features = stringList("features", isFeature);
  if (features.length > 0) query.features = features;

  const availableFrom = single("available_from", canonicalDate);
  if (availableFrom !== undefined) query.available_from = availableFrom;

  // --- тартиб, саҳифа, намуд ---
  const sort = single("sort", isSort) as ApartmentSort | undefined;
  if (sort !== undefined && sort !== DEFAULT_APARTMENT_SORT) query.sort = sort;

  const view = single("view", isView) as ApartmentView | undefined;
  if (view !== undefined && view !== DEFAULT_APARTMENT_VIEW) query.view = view;

  const page = single("page", (value) => {
    if (!INTEGER_PATTERN.test(value)) return undefined;
    const parsed = Number(value);
    return parsed >= 1 ? String(parsed) : undefined;
  });
  if (page !== undefined && Number(page) !== DEFAULT_APARTMENT_PAGE) query.page = Number(page);

  const pageSize = single("page_size", (value) => {
    if (!INTEGER_PATTERN.test(value)) return undefined;
    return APARTMENT_PAGE_SIZES.includes(Number(value)) ? value : undefined;
  });
  if (pageSize !== undefined && Number(pageSize) !== DEFAULT_APARTMENT_PAGE_SIZE) {
    query.page_size = Number(pageSize);
  }

  return { query, rejected, ignored };
}

/** `searchParams` -> `ApartmentQuery`. Ниг. `parseApartmentQueryWithDiagnostics`. */
export function parseApartmentQuery(input: ApartmentQueryInput): ApartmentQuery {
  return parseApartmentQueryWithDiagnostics(input).query;
}

// --- сериализатсия ------------------------------------------------------------

/**
 * `ApartmentQuery` -> сатри query БЕ аломати `?`.
 *
 * Ҳолати холӣ сатри холӣ медиҳад (роҳи асосии индексатсияшавандаи каталог).
 * Ҳар қимат боз ҳам тафтиш ва каноникӣ карда мешавад: ҳатто агар код ҳолати
 * вайроншударо диҳад, он ба URL намеафтад.
 */
export function serializeApartmentQuery(query: ApartmentQuery): string {
  const parts: Record<string, string> = {};

  const putStrings = (
    key: string,
    values: readonly string[] | undefined,
    accept: (token: string) => string | undefined,
  ): void => {
    if (values === undefined || values.length === 0) return;
    const accepted: string[] = [];
    for (const value of values) {
      if (typeof value !== "string") continue;
      const normalized = accept(value.replace(CONTROL_CHARS, "").trim());
      if (normalized !== undefined) accepted.push(normalized);
    }
    if (accepted.length === 0) return;
    parts[key] = normalizeStrings(accepted)
      .map((value) => encodeURIComponent(value))
      .join(",");
  };

  const putNumbers = (key: string, values: readonly number[] | undefined): void => {
    if (values === undefined || values.length === 0) return;
    const accepted = values.filter(
      (value) => Number.isInteger(value) && value >= 0 && value <= 99,
    );
    if (accepted.length === 0) return;
    parts[key] = normalizeNumbers(accepted).join(",");
  };

  const putSingle = (
    key: string,
    value: string | undefined,
    accept: (value: string) => string | undefined,
  ): void => {
    if (typeof value !== "string") return;
    const normalized = accept(value.replace(CONTROL_CHARS, "").trim());
    if (normalized === undefined) return;
    parts[key] = encodeURIComponent(normalized);
  };

  putSingle("search", query.search, canonicalSearch);
  putStrings("project", query.project, isIdentifier);
  putStrings("building", query.building, isIdentifier);
  putStrings("floor", query.floor, isIdentifier);
  putStrings("unit_type", query.unit_type, isIdentifier);
  putNumbers("rooms", query.rooms);
  putNumbers("bedrooms", query.bedrooms);
  putSingle("min_area", query.min_area, canonicalDecimal);
  putSingle("max_area", query.max_area, canonicalDecimal);
  putSingle("min_price", query.min_price, canonicalDecimal);
  putSingle("max_price", query.max_price, canonicalDecimal);
  putSingle("currency", query.currency, canonicalCurrency);
  putStrings("status", query.status, isStatus);
  putStrings("finishing", query.finishing, isFinishing);
  putStrings("orientation", query.orientation, isOrientation);
  putStrings("features", query.features, isFeature);
  putSingle("available_from", query.available_from, canonicalDate);

  // Қиматҳои ПЕШФАРЗ ба URL намеафтанд (қоидаи 3).
  putSingle("sort", query.sort, (value) =>
    value === DEFAULT_APARTMENT_SORT ? undefined : isSort(value),
  );
  putSingle("view", query.view, (value) =>
    value === DEFAULT_APARTMENT_VIEW ? undefined : isView(value),
  );
  if (
    query.page !== undefined &&
    Number.isInteger(query.page) &&
    query.page > DEFAULT_APARTMENT_PAGE
  ) {
    parts.page = String(query.page);
  }
  if (
    query.page_size !== undefined &&
    query.page_size !== DEFAULT_APARTMENT_PAGE_SIZE &&
    APARTMENT_PAGE_SIZES.includes(query.page_size)
  ) {
    parts.page_size = String(query.page_size);
  }

  return Object.keys(parts)
    .sort()
    .map((key) => `${key}=${parts[key] ?? ""}`)
    .join("&");
}

/** Номҳои кӯтоҳи дархостшуда дар супориш: `parse` ва `serialize`. */
export const parse = parseApartmentQuery;
export const serialize = serializeApartmentQuery;

// --- query-и API --------------------------------------------------------------

export interface ApartmentApiQueryOptions {
  /** Токени пешнамоиш (draft) — ҳеҷ гоҳ ба URL-и браузер намеафтад. */
  previewToken?: string | null;
}

/**
 * Query-и `GET /api/public/v1/apartments/`.
 *
 * Фарқ аз `serializeApartmentQuery`: `locale` ҳатман илова мешавад (дар URL-и
 * браузер он сегменти роҳ аст, на query) ва токени пешнамоиш метавонад
 * часпонда шавад. Тартиб боз ҳам алифбоӣ мемонад, то калиди cache-и backend
 * барои ҳамон филтр ҳамеша якхела бошад.
 */
export function apartmentApiQuery(
  query: ApartmentQuery,
  locale: string,
  options: ApartmentApiQueryOptions = {},
): string {
  const parts = new Map<string, string>();
  const serialized = serializeApartmentQuery(query);
  if (serialized.length > 0) {
    for (const pair of serialized.split("&")) {
      const separator = pair.indexOf("=");
      if (separator <= 0) continue;
      parts.set(pair.slice(0, separator), pair.slice(separator + 1));
    }
  }
  parts.set("locale", encodeURIComponent(locale));
  const token = options.previewToken;
  if (typeof token === "string" && token.length > 0) {
    parts.set("preview_token", encodeURIComponent(token));
  }
  return Array.from(parts.keys())
    .sort()
    .map((key) => `${key}=${parts.get(key) ?? ""}`)
    .join("&");
}

/** Оё ақаллан як ФИЛТР фаъол аст? (барои chip-ҳо ва тугмаи «тоза кардан»). */
export function hasActiveApartmentFilters(query: ApartmentQuery): boolean {
  const filtersOnly: ApartmentQuery = { ...query };
  delete filtersOnly.sort;
  delete filtersOnly.view;
  delete filtersOnly.page;
  delete filtersOnly.page_size;
  return serializeApartmentQuery(filtersOnly).length > 0;
}
