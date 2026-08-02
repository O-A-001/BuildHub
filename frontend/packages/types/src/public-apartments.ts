// Типҳои Phase 4.5 — Public Apartment Catalog (`/api/public/v1/apartments/`).
//
// Сарчашмаи ҳақиқат: `implementation-reports/phase-4/PHASE_4_5_CONTRACT_TJ.md`
// (§3 — mapping-и ҳолат, §4 — сиёсати нарх, §6 — query params, sort allowlist,
// pagination ва шакли ҷавоб).
//
// ҚОИДАҲО:
//   * Пул ва масоҳат ҳамеша `DecimalString`-и сатрӣ мебошанд — ҳеҷ гоҳ `number`
//     (ниг. эзоҳи `./index.ts`).
//   * Ин файл ТАНҲО қарордоди API-и ОММАВӢ-ро тавсиф мекунад. Шакли дохилии
//     идоракунӣ (`/api/v1/units/{id}/public/`) ин ҷо нест — он ба `UnitPublic*`
//     дар қабати dashboard тааллуқ дорад.
//   * Ҳеҷ майдони дохилӣ (ID-и Unit, муштарӣ, агент, мӯҳлати банд, таърихи нарх,
//     эзоҳи дохилӣ) дар ин типҳо вуҷуд НАДОРАД ва набояд илова шавад.
//
// ЭЗОҲИ МЕЪМОРӢ: `apps/public-site` бо тести меъмории
// `app/components/__tests__/noDashboardImport.test.ts` аз `@buildhub/types`
// ҶУДО карда шудааст, бинобар ин `lib/apartmentQuery.ts` ҳамин allowlist-ҳоро
// дар худ такрор мекунад. Дурустии такрор бо тести drift-и
// `apps/public-site/lib/__tests__/apartmentQueryContract.test.ts` дар CI
// нигоҳ дошта мешавад — он ҳамин файлро мехонад ва рӯйхатҳоро муқоиса мекунад.

import type {
  DecimalString,
  FinishingType,
  ISODate,
  UUID,
  UnitTypeCategory,
} from "./index";

// --- enum-ҳои каталог ---------------------------------------------------------

/**
 * Ҳолати ОММАВИИ квартира (қарордод §3).
 *
 * Ин НЕ `UnitStatus`-и дохилӣ: `draft|cancelled|archived` умуман ба каталог
 * намедароянд, ва `booked` ба `reserved` меафтад. Mapping ягона — дар
 * `apps/properties/public_services.public_status_of`.
 */
export type PublicApartmentStatus = "available" | "reserved" | "sold" | "not_available";

export const PUBLIC_APARTMENT_STATUSES: readonly PublicApartmentStatus[] = [
  "available",
  "reserved",
  "sold",
  "not_available",
];

/**
 * Allowlist-и тартибдиҳӣ (қарордод §6).
 *
 * Ҳар қимати дигар — `apartment_catalog_invalid_sort`. Tie-breaker дар backend
 * ҳамеша `display_order, published_at, public_id` аст, бинобар ин ҳамон query
 * ҳамеша ҳамон тартибро медиҳад.
 */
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

/** Тартиби пешфарз — дар URL сериализатсия НАМЕШАВАД. */
export const DEFAULT_APARTMENT_SORT: ApartmentSort = "featured";

/** Намуди намоиши каталог. */
export type ApartmentView = "grid" | "list";

export const APARTMENT_VIEWS: readonly ApartmentView[] = ["grid", "list"];

/** Намуди пешфарз — дар URL сериализатсия НАМЕШАВАД. */
export const DEFAULT_APARTMENT_VIEW: ApartmentView = "grid";

/** Андозаҳои иҷозатдодашудаи саҳифа (қарордод §6). */
export const APARTMENT_PAGE_SIZES: readonly number[] = [12, 24, 36, 48];

/** Андозаи пешфарзи саҳифа — дар URL сериализатсия НАМЕШАВАД. */
export const DEFAULT_APARTMENT_PAGE_SIZE = 24;

/**
 * Калидҳои i18n, ки backend ба ҷои НАРХ бармегардонад (қарордод §4).
 *
 * Backend ҲЕҶ ГОҲ матни тайёр намедиҳад — танҳо калид ё `null`; матнро
 * frontend аз луғати `public.apartments.*` мегирад.
 */
export type ApartmentPriceDisplayKey =
  | "public.apartments.price.hidden"
  | "public.apartments.price.on_request";

// --- ҳолати филтрҳо ва query --------------------------------------------------

/**
 * Ҳолати ФИЛТРҲО (бе тартиб, саҳифа ва намуд).
 *
 * ҚАСДАН `type`, на `interface`: `interface` index signature-и ниҳонӣ надорад
 * ва ба `Record<string, unknown>` додани он компил намешавад — маҳз ҳамин
 * камбудӣ дар Phase 3 buildQuery-ро шикаста буд.
 *
 * Ҳама майдонҳо ихтиёрӣ: набудани калид = «филтр нест». Қимати холии массив
 * ҳеҷ гоҳ нигоҳ дошта намешавад — он ба набудани калид баробар мешавад.
 */
export type ApartmentFilterState = {
  search?: string;
  project?: string[];
  building?: string[];
  floor?: string[];
  unit_type?: string[];
  rooms?: number[];
  bedrooms?: number[];
  min_area?: DecimalString;
  max_area?: DecimalString;
  min_price?: DecimalString;
  max_price?: DecimalString;
  currency?: string;
  status?: PublicApartmentStatus[];
  finishing?: FinishingType[];
  orientation?: string[];
  features?: string[];
  available_from?: ISODate;
};

/**
 * Ҳолати пурраи каталог — маҳз ҳамин чиз дар URL сериализатсия мешавад.
 *
 * `locale` ҚАСДАН ин ҷо нест: он аз сегменти роҳ (`/[locale]/apartments`)
 * меояд ва такрори он дар query метавонад бо роҳ мухолиф шавад. Ба query-и
 * API `locale` алоҳида часпонда мешавад.
 */
export type ApartmentQuery = ApartmentFilterState & {
  sort?: ApartmentSort;
  page?: number;
  page_size?: number;
  view?: ApartmentView;
};

// --- натиҷаи каталог ----------------------------------------------------------

/** Истинод ба волидайни оммавӣ (лоиҳа/бино/ошёна). */
export interface ApartmentParentRef {
  public_id: UUID;
  slug: string;
  title: string;
  detail_path: string;
}

/** Феатураи оммавии квартира (танҳо `is_filterable` ва нашршуда). */
export interface ApartmentFeatureRef {
  code: string;
  title: string;
  value: string;
}

/**
 * Як сатри каталог.
 *
 * `null` дар ҳама ҷо маънои «нашр нашудааст ё пинҳон карда шудааст»-ро дорад
 * (парчамҳои `show_*`-и `UnitPublicProfile`), на «нест».
 */
export interface ApartmentCatalogItem {
  public_id: UUID;
  public_slug: string;
  title: string;
  short_description: string;

  /** `show_unit_number=false` -> `null`. */
  unit_number: string | null;
  /** `show_status=false` -> `null`. */
  status: PublicApartmentStatus | null;

  rooms: number | null;
  bedrooms: number | null;
  bathrooms: number | null;

  /** `show_area=false` -> ҳамаи масоҳатҳо `null`. */
  total_area: DecimalString | null;
  living_area: DecimalString | null;
  kitchen_area: DecimalString | null;

  /** `show_floor=false` -> `null`. */
  floor_number: number | null;

  unit_type_code: string | null;
  unit_type_category: UnitTypeCategory | null;
  unit_type_title: string;

  finishing: FinishingType | null;
  /** CharField-и озоди backend — луғат fallback ба қимати хом дорад. */
  orientation: string;

  /** `show_price=false` -> `null` (ниг. `price_display`). */
  price: DecimalString | null;
  price_per_m2: DecimalString | null;
  /** `null` вақте, ки ҳеҷ маблағ ошкор намешавад. */
  currency: string | null;
  /** Калиди i18n ё `null`, агар нарх воқеан нишон дода шавад. */
  price_display: ApartmentPriceDisplayKey | null;

  /** `show_project=false` -> `null`. */
  project: ApartmentParentRef | null;
  /** `show_building=false` -> `null`. */
  building: ApartmentParentRef | null;
  floor: ApartmentParentRef | null;

  /** `show_features=false` -> массиви холӣ. */
  features: ApartmentFeatureRef[];

  image: string | null;
  image_alt: string;
  floor_plan: string | null;
  is_featured: boolean;
  available_from: ISODate | null;
  detail_path: string;
}

/** Ҷавоби `GET /api/public/v1/apartments/` (қарордод §6). */
export interface ApartmentCatalogResponse {
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  next: string | null;
  previous: string | null;
  results: ApartmentCatalogItem[];
  /** Echo-и НОРМАЛИЗАТСИЯШУДАи филтрҳои воқеан татбиқшуда. */
  filters: ApartmentFilterState;
  sort: ApartmentSort;
  view: ApartmentView;
}

// --- метадодаи филтрҳо --------------------------------------------------------

/** Як варианти филтр бо шумораи объектҳо. */
export interface ApartmentFacet<TValue extends string | number> {
  value: TValue;
  label: string;
  count: number;
}

/** Варианти ба волидайн вобаста (бино -> лоиҳа, ошёна -> бино). */
export interface ApartmentScopedFacet extends ApartmentFacet<string> {
  parent: string | null;
}

/** Ҳудуди ададии филтр; `null` — маълумот нест. */
export interface ApartmentRange {
  min: DecimalString | null;
  max: DecimalString | null;
}

/** Ҳудуди нарх барои ЯК валюта — табдили валюта ҳеҷ гоҳ намешавад (§4). */
export interface ApartmentCurrencyRange extends ApartmentRange {
  currency: string;
}

/** Ҷавоби `GET /api/public/v1/apartments/filter-options/`. */
export interface ApartmentFilterOptions {
  projects: ApartmentScopedFacet[];
  buildings: ApartmentScopedFacet[];
  floors: ApartmentScopedFacet[];
  unit_types: ApartmentScopedFacet[];
  rooms: ApartmentFacet<number>[];
  bedrooms: ApartmentFacet<number>[];
  statuses: ApartmentFacet<PublicApartmentStatus>[];
  finishing: ApartmentFacet<FinishingType>[];
  orientations: ApartmentFacet<string>[];
  features: ApartmentFacet<string>[];
  area: ApartmentRange;
  currencies: string[];
  prices: ApartmentCurrencyRange[];
  /**
   * `true`, агар tenant зиёда аз як валюта дошта бошад — он гоҳ филтри нарх
   * бе `currency` қабул намешавад (қарордод §4).
   */
  requires_currency: boolean;
  sorts: ApartmentSort[];
  page_sizes: number[];
  total: number;
}
