// Шакли қарордоди каталоги оммавии хонаҳо (Phase 4.5, §6-и қарордод).
//
// ЧАРО ИН ҶО, НА ДАР `@buildhub/types`: тести меъмории МАВҶУДА
// `app/components/__tests__/noDashboardImport.test.ts` воридоти
// `@buildhub/types`-ро дар public-site МАМНӮЪ мекунад (public-site аз қабати
// дохилии dashboard пурра ҷудо аст ва танҳо `@buildhub/i18n` иҷозат дорад).
// Бинобар ин шакли қарордод дар доираи худи feature эълон мешавад — ин ягона
// роҳест, ки ҳам қарордоди Phase 4.5 ва ҳам муҳофизати меъмории Phase 4.1
// вайрон нашаванд. Нусхаи ҳамин шакл дар пакети `@buildhub/types` (agent B2)
// барои dashboard ва api-client хизмат мекунад.

/** Тартиби иҷозатдодашуда (§6-и қарордод, allowlist-и ягона). */
export const APARTMENT_SORTS = [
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
] as const;

export type ApartmentSort = (typeof APARTMENT_SORTS)[number];

/** Намуди намоиш: тӯр ё рӯйхат. */
export const APARTMENT_VIEWS = ["grid", "list"] as const;
export type ApartmentView = (typeof APARTMENT_VIEWS)[number];

/** Андозаҳои саҳифаи иҷозатдодашуда (§6). */
export const APARTMENT_PAGE_SIZES = [12, 24, 36, 48] as const;

export const DEFAULT_APARTMENT_SORT: ApartmentSort = "featured";
export const DEFAULT_APARTMENT_VIEW: ApartmentView = "grid";
export const DEFAULT_APARTMENT_PAGE_SIZE = 24;

/** Ҳолати оммавии хона (§3 — mapping-и ягонаи backend). */
export const APARTMENT_STATUSES = [
  "available",
  "reserved",
  "sold",
  "not_available",
] as const;

export type ApartmentStatus = (typeof APARTMENT_STATUSES)[number];

/** Истиноди сабуки волид (лоиҳа/бино) дар корти каталог. */
export interface ApartmentParentRef {
  title: string;
  slug: string | null;
  detail_path: string | null;
}

/**
 * Як сатри каталог.
 *
 * ҲАМАИ майдонҳои ададӣ ва пулӣ ҳамчун сатри Decimal меоянд (§4 — ҳеҷ гоҳ
 * float). `null` маънои «нест ё пинҳон» дорад; сабаби пинҳонӣ ба берун
 * намебарояд.
 */
export interface ApartmentCatalogItem {
  public_id: string;
  public_slug: string | null;
  title: string;
  /** `null` вақте `show_unit_number=false`. */
  unit_number: string | null;
  status: ApartmentStatus;
  rooms: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  /** Рақами ошёна; `null` вақте `show_floor=false`. */
  floor: number | null;
  floor_label: string | null;
  total_area: string | null;
  living_area: string | null;
  kitchen_area: string | null;
  /** Нарх; `null` вақте `show_price=false` ё нарх нест. */
  price: string | null;
  /**
   * Калиди i18n барои ҳолати нархи пинҳон (§4 — backend КАЛИД медиҳад, на
   * матни сахт). Танҳо калидҳои `public.apartments.*` қабул мешаванд.
   */
  price_display: string | null;
  price_per_m2: string | null;
  currency: string;
  project: ApartmentParentRef | null;
  building: ApartmentParentRef | null;
  finishing: string | null;
  finishing_label: string | null;
  orientation: string | null;
  orientation_label: string | null;
  features: string[];
  feature_labels: string[];
  image: string | null;
  image_alt: string;
  floor_plan: string | null;
  is_featured: boolean;
  /** Роҳи саҳифаи тафсилот; `null` то Phase 4.6 (route ҳанӯз нест). */
  detail_path: string | null;
  available_from: string | null;
}

/** Як варианти филтр бо шумораи натиҷа. */
export interface ApartmentFacetOption {
  value: string;
  label: string;
  count: number;
}

/** Ошёна дар дохили бино (вобастагии project -> building -> floor). */
export interface ApartmentFloorOption extends ApartmentFacetOption {
  number: number | null;
}

export interface ApartmentBuildingOption extends ApartmentFacetOption {
  floors: ApartmentFloorOption[];
}

export interface ApartmentProjectOption extends ApartmentFacetOption {
  buildings: ApartmentBuildingOption[];
}

/** Ҳудуди ададӣ (сатри Decimal ё `null` вақте маълумот нест). */
export interface ApartmentRange {
  min: string | null;
  max: string | null;
}

/** Метадодаи филтрҳо — `GET /api/public/v1/apartments/filter-options/`. */
export interface ApartmentFilterOptions {
  projects: ApartmentProjectOption[];
  unit_types: ApartmentFacetOption[];
  rooms: ApartmentFacetOption[];
  bedrooms: ApartmentFacetOption[];
  statuses: ApartmentFacetOption[];
  finishings: ApartmentFacetOption[];
  orientations: ApartmentFacetOption[];
  features: ApartmentFacetOption[];
  /** Валютаҳои воқеии tenant; >1 маънои ҳатмӣ будани `currency` дар филтри нарх. */
  currencies: string[];
  area: ApartmentRange;
  price: ApartmentRange;
  sorts: ApartmentSort[];
  page_sizes: number[];
}

/** Ҳолати филтрҳо — манбаи ҳақиқат URL аст. */
export interface ApartmentQuery {
  search: string;
  project: string;
  building: string;
  floor: string;
  unit_type: string;
  rooms: string[];
  bedrooms: string[];
  min_area: string;
  max_area: string;
  min_price: string;
  max_price: string;
  currency: string;
  status: string[];
  finishing: string[];
  orientation: string[];
  features: string[];
  available_from: string;
  sort: ApartmentSort;
  page: number;
  page_size: number;
  view: ApartmentView;
}

/** Ҷавоби каталог (§6 — шакли собит). */
export interface ApartmentCatalogResponse {
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  next: string | null;
  previous: string | null;
  results: ApartmentCatalogItem[];
  filters: ApartmentFilterOptions;
  sort: ApartmentSort;
  view: ApartmentView;
}

/** Хатои API дар шакли ягона (лифофаи `{error:{code,message}}`-и backend). */
export interface ApartmentApiError {
  code: string;
  message: string;
  status: number;
}

export type ApartmentApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ApartmentApiError };
