// Шакли қарордоди саҳифаи тафсилоти квартира (Phase 4.6).
//
// ЧАРО ИН ҶО, НА ДАР `@buildhub/types`: тести меъмории мавҷудаи
// `app/components/__tests__/noDashboardImport.test.ts` воридоти
// `@buildhub/types`-ро дар public-site МАМНӮЪ мекунад — сайти оммавӣ аз қабати
// дохилии dashboard пурра ҷудост. Ҳамон қарори `features/apartments/types.ts`.
//
// Шакл АЙНАН ба `apps/properties/public_detail.py::DETAIL_FIELDS` мувофиқ аст.
// Ҳар қимати пулӣ ва масоҳат сатри Decimal аст (§4 — ҳеҷ гоҳ float), `null`
// маънои «нест ё пинҳон» дорад ва сабаби пинҳонӣ ба берун намебарояд.

/** Ҳолати оммавии квартира (mapping-и ягонаи §3-и backend). */
export const APARTMENT_DETAIL_STATUSES = [
  "available",
  "reserved",
  "sold",
  "not_available",
] as const;

export type ApartmentDetailStatus = (typeof APARTMENT_DETAIL_STATUSES)[number];

/** Як сурати галерея. */
export interface ApartmentGalleryImage {
  url: string;
  alt: string;
  caption: string;
  /** `cover` | `photo` | `render` | `panorama` — танҳо барои гурӯҳбандӣ. */
  kind: string;
}

/** Нақшаи квартира. */
export interface ApartmentFloorPlan {
  url: string | null;
  alt: string;
  available: boolean;
}

/** Брошюраи оммавии бино. */
export interface ApartmentBrochure {
  url: string;
  title: string;
  content_type: string;
  size: number;
}

/** Хулосаи лоиҳа ё бино. */
export interface ApartmentParentSummary {
  slug: string;
  title: string;
  summary: string;
  /** Сатри холӣ = route вуҷуд надорад; истиноди шикаста сохта намешавад. */
  detail_path: string;
}

/** Ошёна (танҳо вақте `show_floor=true`). */
export interface ApartmentFloorRef {
  identifier: string;
  label: string;
  number: number;
}

/** Хусусияти объект. */
export interface ApartmentFeature {
  code: string;
  name: string;
  value_type: string;
  value: string;
}

/** Як қадами breadcrumb. */
export interface ApartmentBreadcrumb {
  label: string;
  path: string;
}

/** Блоки SEO — `robots` ва `canonical_path`-ро backend ҳисоб мекунад. */
export interface ApartmentDetailSeo {
  title: string;
  description: string;
  image: string | null;
  canonical_path: string;
  robots: string;
}

export interface ApartmentDetailCta {
  phone: string | null;
  email: string | null;
  contact_path: string;
}

/**
 * Корти квартираи монанд.
 *
 * Шакл ҳамон `public_catalog.CARD_FIELDS`-и backend аст (ҳамон рӯйхате, ки
 * каталог бармегардонад) — ин ҷо танҳо майдонҳое эълон мешаванд, ки саҳифаи
 * тафсилот воқеан истифода мебарад.
 */
export interface ApartmentSimilarItem {
  public_id: string;
  slug: string;
  title: string;
  status: ApartmentDetailStatus | null;
  price: string | null;
  price_display: string | null;
  currency: string | null;
  rooms: number | null;
  total_area: string | null;
  image: string | null;
  image_alt: string;
  detail_path: string;
}

/** Ҷавоби `GET /api/public/v1/apartments/{slug}/`. */
export interface ApartmentDetail {
  public_id: string;
  /** ҲАМЕША slug-и КАНОНӢ — фарқи он аз slug-и URL маънои redirect дорад. */
  slug: string;
  title: string;
  short_description: string;
  description: string;
  number: string | null;
  status: ApartmentDetailStatus | null;
  price: string | null;
  price_per_m2: string | null;
  currency: string | null;
  price_display: string | null;
  rooms: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  balconies: number | null;
  total_area: string | null;
  living_area: string | null;
  kitchen_area: string | null;
  balcony_area: string | null;
  terrace_area: string | null;
  ceiling_height: string | null;
  unit_type: string;
  category: string;
  /** Коди ХОМи ороиш (`turnkey` | …) — ҲЕҶ ГОҲ мустақиман дар UI. */
  finishing: string;
  /**
   * Барчаспи локализатсияшудаи ороиш аз backend.
   *
   * Backend ҳарду майдонро мефиристад (`public_detail.DETAIL_FIELDS`), вале ин
   * тип пештар танҳо `finishing`-и хомро эълон мекард — бинобар ин саҳифа
   * рамзи англисии `turnkey`-ро ҳатто дар tg/ru нишон медод ва TypeScript
   * хаторо намедид. `null` вақте, ки backend барчасп надорад; дар он ҳолат
   * `detailFinishingLabel` ба луғати `public.apartments.finishing.*` мегузарад.
   */
  finishing_label: string | null;
  /** Коди ХОМи самт (`south` | …) — ҳамон қоидаи `finishing`. */
  orientation: string;
  /** Барчаспи локализатсияшудаи самт (ҳамон мантиқи `finishing_label`). */
  orientation_label: string | null;
  view_type: string;
  /** Барчаспи локализатсияшудаи манзара (ҳамон мантиқи `finishing_label`). */
  view_type_label: string | null;
  is_furnished: boolean;
  is_corner: boolean;
  is_duplex: boolean;
  is_accessible: boolean;
  is_featured: boolean;
  available_from: string | null;
  project: ApartmentParentSummary | null;
  building: ApartmentParentSummary | null;
  floor: ApartmentFloorRef | null;
  gallery: ApartmentGalleryImage[];
  floor_plan: ApartmentFloorPlan;
  brochure: ApartmentBrochure | null;
  features: ApartmentFeature[];
  breadcrumbs: ApartmentBreadcrumb[];
  catalog_path: string;
  seo: ApartmentDetailSeo;
  cta: ApartmentDetailCta;
  similar: ApartmentSimilarItem[];
  updated_at: string;
}

/** Хатои API дар лифофаи ягонаи backend. */
export interface ApartmentDetailError {
  code: string;
  message: string;
  status: number;
}

export type ApartmentDetailResult =
  | { ok: true; data: ApartmentDetail }
  | { ok: false; error: ApartmentDetailError };
