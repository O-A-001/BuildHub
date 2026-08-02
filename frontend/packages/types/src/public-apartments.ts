// Типҳои Phase 4.5 — Public Apartment Catalog (`/api/public/v1/apartments/`).
//
// ҚОИДАҲО (чаро ҳар майдон чунин аст):
// `implementation-reports/phase-4/PHASE_4_5_CONTRACT_TJ.md` — §3 mapping-и
// ҳолат, §4 сиёсати нарх, §6 query params, sort allowlist ва pagination.
//
// ШАКЛ (кадом калид воқеан меояд): ҳамеша BACKEND — ниг. блоки
// «КАМБУДИИ БАСТАШУДА» дар поён.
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
//
// *** КАМБУДИИ БАСТАШУДА (шакли ҶАВОБ) ***
// Пештар ин файл шакли ҷавобро бо номҳои майдоне эълон мекард, ки API ҲЕҶ ГОҲ
// намегардонад: `public_slug`, `unit_number`, `floor_number`, `unit_type_*`,
// `ApartmentParentRef.public_id/detail_path`, `ApartmentFeatureRef.title` ва
// `filters.rooms: number[]`. Ҳамаи онҳо аз тахмин сохта шуда буданд, на аз
// serializer. Азбаски файл бо `export *` ба тамоми monorepo меравад, ҳар
// истеъмолкунандаи нав `undefined`-и БЕ огоҳии компилятор мегирифт.
//
// САРЧАШМАИ ҲАҚИҚАТ — BACKEND, ва маҳз ин ду ҷой:
//   * корт    -> `apps/properties/public_catalog.CARD_FIELDS` +
//                `public_serializers.PublicApartmentCatalogCardSerializer`
//   * филтрҳо -> `public_serializers.PublicApartmentFiltersSerializer`
//                (echo-и филтрҳои ТАТБИҚШУДА, на вариантҳо)
//   * вариант -> `public_serializers.PublicApartmentFilterOptionsSerializer`
//
// ФАРҚИ ДУ ШАКЛИ ФИЛТР — қасдан ду навъи ҷудогона:
//   `ApartmentFilterState`  — ҳолати КЛИЕНТӢ, ҳамон чизе, ки дар URL сериализатсия
//                             мешавад (`rooms: number[]`, `project: string[]`);
//   `ApartmentAppliedFilters` — ЭХОи backend дар `response.filters`, ки шакли
//                             каноникии дигар дорад (`rooms: string[]`,
//                             `project: string`). Омехта кардани онҳо акнун
//                             хатои компилятсия медиҳад.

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

/**
 * Истинод ба волидайни оммавӣ (лоиҳа ё бино) дар КОРТ.
 *
 * ТАНҲО `slug` ва `title`: `PublicApartmentParentSerializer` ду майдон дорад
 * ва бас. Роҳи саҳифаи волид дар корт НЕСТ — истеъмолкунанда онро аз `slug`
 * месозад. `public_id`-и волид ба сарҳади оммавӣ умуман намебарояд.
 */
export interface ApartmentParentRef {
  slug: string;
  title: string;
}

/**
 * Ошёнаи корт — ОБЪЕКТ, на рақам (`PublicApartmentFloorSerializer`).
 *
 * `null` вақте `show_floor=false` ё объект умуман ошёна надорад (гараж/анбор).
 */
export interface ApartmentFloorRef {
  identifier: string;
  label: string;
  number: number;
}

/**
 * Феатураи оммавии квартира (`PublicApartmentFeatureSerializer`).
 *
 * Номи майдон `name` аст, на `title`. Барои `value_type === "boolean"` қимат
 * сатри ХОЛИСТ — худи мавҷудияти сатр маънои «ҳа»-ро дорад; барои навъҳои
 * дигар қимат ҳамчун сатр меояд (дар JSON ҳеҷ гоҳ float).
 */
export interface ApartmentFeatureRef {
  code: string;
  name: string;
  value_type: string;
  value: string;
}

/**
 * Як сатри каталог — АЙНАН `public_catalog.CARD_FIELDS`.
 *
 * `null` дар ҳама ҷо маънои «нашр нашудааст ё пинҳон карда шудааст»-ро дорад
 * (парчамҳои `show_*`-и `UnitPublicProfile`), на «нест», ва сабаби пинҳонӣ ба
 * берун намебарояд.
 */
export interface ApartmentCatalogItem {
  public_id: UUID;
  /** Slug-и ОММАВӢ. Калид `slug` аст — `public_slug` танҳо номи модели дохилист. */
  slug: string;
  title: string;
  short_description: string;

  /** Рақами квартира; `show_unit_number=false` -> `null`. */
  number: string | null;
  /** `show_status=false` -> `null`. */
  status: PublicApartmentStatus | null;

  /** `show_price=false` -> `null` (ниг. `price_display`). */
  price: DecimalString | null;
  price_per_m2: DecimalString | null;
  /** `null` вақте, ки ҳеҷ маблағ ошкор намешавад. */
  currency: string | null;
  /** Калиди i18n ё `null`, агар нарх воқеан нишон дода шавад. */
  price_display: ApartmentPriceDisplayKey | null;

  rooms: number;
  bedrooms: number;
  bathrooms: number;
  balconies: number;

  /** `show_area=false` -> ҳамаи масоҳатҳо `null`. */
  total_area: DecimalString | null;
  living_area: DecimalString | null;
  kitchen_area: DecimalString | null;
  /** Баландии шифт бо метр (сатри Decimal, на масоҳат). */
  ceiling_height: DecimalString | null;

  /** `show_floor=false` -> `null`. */
  floor: ApartmentFloorRef | null;
  /** `show_project=false` -> `null`. */
  project: ApartmentParentRef | null;
  /** `show_building=false` -> `null`. */
  building: ApartmentParentRef | null;

  /** Номи навъи объект (аллакай локализатсияшуда) ё сатри холӣ. */
  unit_type: string;
  /** Категорияи навъ — коди ХОМ; сатри холӣ вақте навъ таъин нашудааст. */
  category: UnitTypeCategory | "";

  /** Коди ХОМи ороиш — барои филтр ва `data-*`, ҲЕҶ ГОҲ барои чашми меҳмон. */
  finishing: FinishingType | "";
  /** Барчаспи локализатсияшуда ё `null` (он гоҳ луғати frontend кор мекунад). */
  finishing_label: string | null;
  /** CharField-и озоди backend — коди ХОМ. */
  orientation: string;
  /** Барчаспи локализатсияшудаи самт ё `null` (ҳамон қоидаи `finishing_label`). */
  orientation_label: string | null;
  view_type: string;

  is_furnished: boolean;
  is_corner: boolean;
  is_duplex: boolean;
  is_accessible: boolean;
  is_featured: boolean;

  available_from: ISODate | null;

  /** `show_features=false` -> массиви холӣ. */
  features: ApartmentFeatureRef[];

  image: string | null;
  image_alt: string;
  floor_plan: string | null;
  detail_path: string;
}

/**
 * Echo-и филтрҳои ТАТБИҚШУДА (`PublicApartmentFiltersSerializer`).
 *
 * Ин ҳолати клиентӣ НЕСТ ва вариантҳои филтр низ НЕСТ: ин маҳз он чизест, ки
 * backend аз дархост қабул кард, дар шакли каноникӣ. Фарқи муҳим аз
 * `ApartmentFilterState`: `project`/`building`/`floor` як САТРанд (на массив)
 * ва `rooms`/`bedrooms` массиви САТРанд (на адад) — `ListField(child=CharField())`.
 */
export interface ApartmentAppliedFilters {
  search: string;
  project: string;
  building: string;
  floor: string;
  unit_type: string[];
  rooms: string[];
  bedrooms: string[];
  min_area: DecimalString | null;
  max_area: DecimalString | null;
  min_price: DecimalString | null;
  max_price: DecimalString | null;
  currency: string;
  status: string[];
  finishing: string[];
  orientation: string[];
  features: string[];
  available_from: ISODate | null;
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
  filters: ApartmentAppliedFilters;
  sort: ApartmentSort;
  view: ApartmentView;
}

// --- метадодаи филтрҳо --------------------------------------------------------
//
// Backend ҲЕҶ БАРЧАСП барои `statuses`/`finishing`/`orientations`/`view_types`
// намедиҳад — танҳо коди ХОМ ва шумора. Барчаспро истеъмолкунанда аз луғати
// `public.apartments.*` мегирад, бинобар ин `label` дар ин типҳо НЕСТ: майдони
// эълоншуда, вале ҳеҷ гоҳ фиристодашуда маҳз ҳамон камбудие буд, ки ин файл
// пештар дошт.

/** Варианти оддӣ: коди хом + шумора (`PublicApartmentOptionSerializer`). */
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
  /** `slug`-и лоиҳаи волид; сатри холӣ вақте лоиҳа пинҳон аст. */
  project: string;
  title: string;
  count: number;
}

/** Ошёна бо истиноди БОЗГАШТ ба бино (рӯйхат ҲАМВОР аст). */
export interface ApartmentFloorOption {
  identifier: string;
  /** `slug`-и бинои волид. */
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

/** Ҳудуди масоҳат; `null` — маълумот нест. */
export interface ApartmentAreaBounds {
  min: DecimalString | null;
  max: DecimalString | null;
}

/**
 * Ҳудуди нарх — ЯК блок бо рӯйхати валютаҳо.
 *
 * Табдили валюта ҲЕҶ ГОҲ намешавад (§4): агар tenant зиёда аз як валюта дошта
 * бошад, `currency_required` рост мешавад ва филтри нарх бе `currency` қабул
 * намегардад.
 */
export interface ApartmentPriceBounds {
  min: DecimalString | null;
  max: DecimalString | null;
  currencies: string[];
  currency_required: boolean;
}

/** Ҷавоби `GET /api/public/v1/apartments/filter-options/`. */
export interface ApartmentFilterOptions {
  projects: ApartmentProjectOption[];
  buildings: ApartmentBuildingOption[];
  floors: ApartmentFloorOption[];
  unit_types: ApartmentUnitTypeOption[];
  rooms: ApartmentNumberOption[];
  bedrooms: ApartmentNumberOption[];
  statuses: ApartmentValueOption[];
  /** Калид `finishing` аст (танҳо), на `finishings`. */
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
