// Шакли қарордоди каталоги оммавии хонаҳо (Phase 4.5, §6-и қарордод).
//
// ЧАРО ИН ҶО, НА ДАР `@buildhub/types`: тести меъмории МАВҶУДА
// `app/components/__tests__/noDashboardImport.test.ts` воридоти
// `@buildhub/types`-ро дар public-site МАМНӮЪ мекунад (public-site аз қабати
// дохилии dashboard пурра ҷудо аст ва танҳо `@buildhub/i18n` иҷозат дорад).
//
// МАНБАИ ҲАҚИҚАТ — BACKEND. Ҳар interface-и ин файл аз serializer-и
// мувофиқи `apps/properties/public_serializers.py` НУСХАБАРДОРӢ шудааст ва
// бо ҷавоби ВОҚЕИИ API (curl) санҷида шудааст:
//
//   * `ApartmentCatalogItem`   -> `PublicApartmentCatalogCardSerializer`
//                                 (рӯйхати калидҳо: `public_catalog.CARD_FIELDS`)
//   * `ApartmentAppliedFilters`-> `PublicApartmentFiltersSerializer`
//   * `ApartmentFilterOptions` -> `PublicApartmentFilterOptionsSerializer`
//
// КАМБУДИИ ТАЪРИХӢ, ки ҳамин ҷо БАСТА шуд: пештар `ApartmentCatalogResponse.
// filters` ҳамчун ВАРИАНТҲОИ филтр эълон шуда буд, ҳол он ки backend дар он
// калид филтрҳои ТАТБИҚШУДАРО мегузорад. Вариантҳо endpoint-и ҶУДОГОНА
// доранд (`/apartments/filter-options/`). Ду шакл акнун ду навъи ҷудогонаанд
// ва омехта кардани онҳо хатои компилятсия медиҳад.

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

/**
 * Истиноди волид (лоиҳа ё бино) дар корти каталог.
 *
 * ТАНҲО `slug` ва `title` — backend дар корт `detail_path`-и волидро
 * НАМЕДИҲАД. Роҳи саҳифаи волид дар `facets.ts` аз `slug` сохта мешавад.
 * `null` маънои «пинҳон» дорад (`show_project=false` / `show_building=false`).
 */
export interface ApartmentParentRef {
  slug: string;
  title: string;
}

/**
 * Ошёнаи корт — ОБЪЕКТ, на рақам.
 *
 * `null` вақте `show_floor=false` ё объект умуман ошёна надорад (гараж/анбор).
 * ҲЕҶ ГОҲ мустақиман ҳамчун фарзанди React истифода нашавад — `label` ё
 * `number` гирифта шавад.
 */
export interface ApartmentFloorRef {
  identifier: string;
  label: string;
  number: number;
}

/**
 * Хусусияти объект дар корт — ОБЪЕКТ бо метадода.
 *
 * `value` барои `value_type === "boolean"` сатри холист (худи мавҷудияти
 * сатр маънои «ҳаст»-ро дорад); барои навъҳои дигар қимати матнист.
 */
export interface ApartmentFeature {
  code: string;
  name: string;
  value_type: string;
  value: string;
}

/**
 * Як сатри каталог — АЙНАН `public_catalog.CARD_FIELDS`.
 *
 * ҲАМАИ майдонҳои пулӣ ва масоҳат сатри Decimal мебошанд (§4 — ҳеҷ гоҳ
 * float). `null` маънои «нест ё пинҳон» дорад ва сабаби пинҳонӣ ба берун
 * намебарояд.
 */
export interface ApartmentCatalogItem {
  public_id: string;
  /** Slug-и оммавӣ — калиди дилхоҳ/муқоиса ва сегменти роҳи тафсилот. */
  slug: string;
  title: string;
  short_description: string;
  /** Рақами квартира; `null` вақте `show_unit_number=false`. */
  number: string | null;
  /** `null` вақте `show_status=false`. */
  status: ApartmentStatus | null;
  price: string | null;
  price_per_m2: string | null;
  /** `null` вақте ҳеҷ қимати пулӣ намоён нест. */
  currency: string | null;
  /**
   * Калиди i18n барои ҳолати нархи пинҳон (§4 — backend КАЛИД медиҳад, на
   * матни сахт). Танҳо калидҳои `public.apartments.*` қабул мешаванд.
   */
  price_display: string | null;
  rooms: number;
  bedrooms: number;
  bathrooms: number;
  balconies: number;
  total_area: string | null;
  living_area: string | null;
  kitchen_area: string | null;
  ceiling_height: string | null;
  floor: ApartmentFloorRef | null;
  project: ApartmentParentRef | null;
  building: ApartmentParentRef | null;
  /** Номи навъи объект (аллакай локализатсияшуда) ё сатри холӣ. */
  unit_type: string;
  /** Категорияи навъ (`residential` | `commercial` | …) — коди ХОМ. */
  category: string;
  /** Коди ХОМи ороиш (`turnkey` | …) — ҳеҷ гоҳ мустақиман нишон дода нашавад. */
  finishing: string;
  /**
   * Барчаспи ороиш аз backend.
   *
   * Backend `finishing`-и хом медиҳад, ки қоидаи «ҳеҷ enum-и хом дар UI»-ро
   * мешиканад; ин майдон маҳз барои ҳамин илова шудааст. Агар он холӣ бошад,
   * `facets.ts` ба калиди i18n-и `public.apartments.finishing.<code>`
   * мегузарад — яъне UI дар ҳар ду ҳолат матни хондашаванда нишон медиҳад.
   *
   * `null` иҷозат дода мешавад: serializer-и backend
   * (`public_serializers.py` — `CharField(allow_null=True)`) вақте объект
   * ороиши холӣ дорад, маҳз `null` мегардонад. Ҷавоби ВОҚЕИИ стек инро
   * тасдиқ кард, бинобар ин навъ бояд `null`-ро эълон кунад, вагарна
   * истеъмолкунандаи нав бе огоҳии компилятор ба `.trim()`-и `null` мезанад.
   */
  finishing_label: string | null;
  /** Коди ХОМи самт (`north` | …). */
  orientation: string;
  /** Барчаспи самт аз backend (ҳамон мантиқи `finishing_label`, низ nullable). */
  orientation_label: string | null;
  view_type: string;
  is_furnished: boolean;
  is_corner: boolean;
  is_duplex: boolean;
  is_accessible: boolean;
  is_featured: boolean;
  available_from: string | null;
  features: ApartmentFeature[];
  image: string | null;
  image_alt: string;
  floor_plan: string | null;
  /** Роҳи саҳифаи тафсилот — backend ҲАМЕША онро медиҳад. */
  detail_path: string;
}

/**
 * Филтрҳои ТАТБИҚШУДА, ки backend дар `response.filters` бармегардонад.
 *
 * Ин ВАРИАНТҲОИ филтр НЕСТ — ин маҳз ҳамон чизест, ки backend аз дархост
 * қабул кард (шакли каноникӣ). Барои санҷиши мувофиқати URL ва барои чипҳо.
 */
export interface ApartmentAppliedFilters {
  search: string;
  project: string;
  building: string;
  floor: string;
  unit_type: string[];
  rooms: string[];
  bedrooms: string[];
  min_area: string | null;
  max_area: string | null;
  min_price: string | null;
  max_price: string | null;
  currency: string;
  status: string[];
  finishing: string[];
  orientation: string[];
  features: string[];
  available_from: string | null;
}

// --- Метадодаи филтрҳо (`/apartments/filter-options/`) -----------------------

/** Варианти оддӣ: коди хом + шумора (барчасп дар frontend сохта мешавад). */
export interface ApartmentValueOption {
  value: string;
  count: number;
}

/** Варианти ададӣ (ҳуҷраҳо/хобгоҳҳо) — `value` МАҲЗ адад аст. */
export interface ApartmentNumberOption {
  value: number;
  count: number;
}

export interface ApartmentProjectOption {
  slug: string;
  title: string;
  count: number;
}

/** Бино бо истиноди БОЗГАШТ ба лоиҳа (рӯйхат ҲАМВОР аст, на лона). */
export interface ApartmentBuildingOption {
  slug: string;
  project: string;
  title: string;
  count: number;
}

/** Ошёна бо истиноди БОЗГАШТ ба бино (рӯйхат ҲАМВОР аст). */
export interface ApartmentFloorOption {
  identifier: string;
  building: string;
  number: number;
  label: string;
  count: number;
}

export interface ApartmentUnitTypeOption {
  code: string;
  name: string;
  category: string;
  count: number;
}

export interface ApartmentFeatureOption {
  code: string;
  name: string;
  value_type: string;
  count: number;
}

export interface ApartmentPriceBounds {
  min: string | null;
  max: string | null;
  /** Валютаҳои воқеии tenant. */
  currencies: string[];
  /** `true` вақте >1 валюта — филтри нарх бе `currency` қабул намешавад. */
  currency_required: boolean;
}

export interface ApartmentAreaBounds {
  min: string | null;
  max: string | null;
}

/**
 * Метадодаи филтрҳо — `GET /api/public/v1/apartments/filter-options/`.
 *
 * ЭЗОҲ: `buildings` ва `floors` ҲАМВОРанд ва истиноди бозгашт доранд
 * (`building.project`, `floor.building`). Занҷири вобастагӣ ҳам дар backend
 * (параметрҳои `project`/`building`) ва ҳам дар frontend (`facets.ts`)
 * татбиқ мешавад.
 */
export interface ApartmentFilterOptions {
  projects: ApartmentProjectOption[];
  buildings: ApartmentBuildingOption[];
  floors: ApartmentFloorOption[];
  unit_types: ApartmentUnitTypeOption[];
  rooms: ApartmentNumberOption[];
  bedrooms: ApartmentNumberOption[];
  statuses: ApartmentValueOption[];
  /** ЭЗОҶ: калид `finishing` аст (танҳо), на `finishings`. */
  finishing: ApartmentValueOption[];
  orientations: ApartmentValueOption[];
  view_types: ApartmentValueOption[];
  features: ApartmentFeatureOption[];
  price: ApartmentPriceBounds;
  area: ApartmentAreaBounds;
  sorts: ApartmentSort[];
  page_sizes: number[];
  views: ApartmentView[];
  total: number;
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
  /** Филтрҳои ТАТБИҚШУДА — на вариантҳо (ниг. `ApartmentAppliedFilters`). */
  filters: ApartmentAppliedFilters;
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
