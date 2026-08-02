// Шакли корти квартираи оммавӣ, ки дилхоҳҳо ва муқоиса истифода мебаранд.
//
// ЧАРО ЭЪЛОНИ АЛОҲИДА, НА ВОРИДОТИ `../apartments/types`:
//
//   1. Ин ҷо ғайр аз тип МУҲОФИЗОНИ ИҶРОӢ низ ҳастанд (`parseApartmentCard`).
//      Дилхоҳҳо кортро аз ҷавоби API мегиранд ва бо slug-и нигоҳдошташуда
//      мутобиқ мекунанд; шакли ғайричашмдошт бояд ХОМӮШОНА партофта шавад, на
//      ҳамчун `undefined` дар DOM намоён гардад. Дар `features/apartments`
//      чунин қабат лозим нест — он ҷо танҳо тип аст.
//   2. `@buildhub/types` дар public-site МАМНӮЪ аст (тести меъмории
//      `noDashboardImport`).
//
// ЭЗОҲИ ТАЪРИХӢ: пештар ин ҷо навишта шуда буд, ки `../apartments/types` шакли
// НОДУРУСТ (`public_slug`, `unit_number`, `floor_label`) эълон мекунад. Он
// даъво дигар дуруст НЕСТ: ҳам `features/apartments/types.ts` ва ҳам
// `packages/types/src/public-apartments.ts` акнун ба `CARD_FIELDS`-и воқеӣ
// баробаранд ва тести drift-и `lib/__tests__/apartmentQueryContract.test.ts`
// онро бо худи serializer-и backend месанҷад.
//
// Ҳар қимати пулӣ/масоҳатӣ сатри Decimal аст (§4-и қарордоди 4.5) — ҳеҷ гоҳ
// `number`, то дақиқии Decimal нашиканад.

/** Ҳолати оммавии квартира (§3-и қарордод). */
export const APARTMENT_STATUSES = [
  "available",
  "reserved",
  "sold",
  "not_available",
] as const;

export type ApartmentStatus = (typeof APARTMENT_STATUSES)[number];

export function isApartmentStatus(value: unknown): value is ApartmentStatus {
  return typeof value === "string" && (APARTMENT_STATUSES as readonly string[]).includes(value);
}

/** Истиноди сабуки волид (лоиҳа ё бино). */
export interface ApartmentParentRef {
  slug: string;
  title: string;
}

/** Ошёна дар корт. */
export interface ApartmentFloorRef {
  identifier: string;
  label: string;
  number: number | null;
}

/** Як хусусияти квартира (`UnitFeatureDefinition` + қимат). */
export interface ApartmentFeature {
  code: string;
  name: string;
  value_type: string;
  value: string;
}

/**
 * Корти квартира дар шакле, ки Public API воқеан бармегардонад.
 *
 * `null` ҳамеша маънои «нест ё аз ҷониби tenant пинҳон» дорад; сабаби пинҳонӣ
 * ба берун ҳеҷ гоҳ намебарояд (§4, §5-и қарордод).
 */
export interface PublicApartmentCard {
  public_id: string;
  slug: string;
  title: string;
  short_description: string;
  /** `null` вақте `show_unit_number=false`. */
  number: string | null;
  /** `null` вақте `show_status=false`. */
  status: ApartmentStatus | null;
  /** `null` вақте `show_price=false` ё нарх нест. */
  price: string | null;
  price_per_m2: string | null;
  currency: string | null;
  /** Калиди i18n барои нархи пинҳон (`public.apartments.price.*`). */
  price_display: string | null;
  rooms: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  balconies: number | null;
  total_area: string | null;
  living_area: string | null;
  kitchen_area: string | null;
  ceiling_height: string | null;
  floor: ApartmentFloorRef | null;
  project: ApartmentParentRef | null;
  building: ApartmentParentRef | null;
  unit_type: string;
  category: string;
  finishing: string;
  orientation: string;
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
  detail_path: string;
}

/** Саҳифаи каталог дар ҳаҷме, ки ба hydration лозим аст. */
export interface ApartmentCatalogPage {
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  results: PublicApartmentCard[];
}

// --- муҳофизони иҷроӣ -------------------------------------------------------
//
// Ҷавоби API дар public-site БОВАРИНОКРАС нест: `hydrate` натиҷаро бо slug
// мутобиқ мекунад ва баъд онро ба DOM мебарорад. Агар шакл ғайричашмдошт
// бошад, банд хомӯшона партофта мешавад, на ин ки `undefined` дар саҳифа
// намоён шавад.

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

function optionalNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function parentRef(value: unknown): ApartmentParentRef | null {
  if (!isRecord(value)) return null;
  const slug = typeof value.slug === "string" ? value.slug : "";
  const title = typeof value.title === "string" ? value.title : "";
  return slug === "" && title === "" ? null : { slug, title };
}

function floorRef(value: unknown): ApartmentFloorRef | null {
  if (!isRecord(value)) return null;
  return {
    identifier: typeof value.identifier === "string" ? value.identifier : "",
    label: typeof value.label === "string" ? value.label : "",
    number: optionalNumber(value.number),
  };
}

function featureList(value: unknown): ApartmentFeature[] {
  if (!Array.isArray(value)) return [];
  const rows: ApartmentFeature[] = [];
  for (const raw of value) {
    if (!isRecord(raw)) continue;
    const code = typeof raw.code === "string" ? raw.code : "";
    const name = typeof raw.name === "string" ? raw.name : "";
    if (code === "" && name === "") continue;
    rows.push({
      code,
      name,
      value_type: typeof raw.value_type === "string" ? raw.value_type : "",
      value: typeof raw.value === "string" ? raw.value : "",
    });
  }
  return rows;
}

/**
 * Корти хомро ба шакли эътимоднок табдил медиҳад ё `null`.
 *
 * `slug` ҳатмист: маҳз он идентификатори оммавии банди нигоҳдошташуда аст ва
 * бе он банд ба ҳеҷ чиз мутобиқ карда намешавад.
 */
export function parseApartmentCard(value: unknown): PublicApartmentCard | null {
  if (!isRecord(value)) return null;
  const slug = typeof value.slug === "string" ? value.slug : "";
  const publicId = typeof value.public_id === "string" ? value.public_id : "";
  if (slug === "" || publicId === "") return null;

  return {
    public_id: publicId,
    slug,
    title: typeof value.title === "string" ? value.title : "",
    short_description:
      typeof value.short_description === "string" ? value.short_description : "",
    number: optionalString(value.number),
    status: isApartmentStatus(value.status) ? value.status : null,
    price: optionalString(value.price),
    price_per_m2: optionalString(value.price_per_m2),
    currency: optionalString(value.currency),
    price_display: optionalString(value.price_display),
    rooms: optionalNumber(value.rooms),
    bedrooms: optionalNumber(value.bedrooms),
    bathrooms: optionalNumber(value.bathrooms),
    balconies: optionalNumber(value.balconies),
    total_area: optionalString(value.total_area),
    living_area: optionalString(value.living_area),
    kitchen_area: optionalString(value.kitchen_area),
    ceiling_height: optionalString(value.ceiling_height),
    floor: floorRef(value.floor),
    project: parentRef(value.project),
    building: parentRef(value.building),
    unit_type: typeof value.unit_type === "string" ? value.unit_type : "",
    category: typeof value.category === "string" ? value.category : "",
    finishing: typeof value.finishing === "string" ? value.finishing : "",
    orientation: typeof value.orientation === "string" ? value.orientation : "",
    view_type: typeof value.view_type === "string" ? value.view_type : "",
    is_furnished: value.is_furnished === true,
    is_corner: value.is_corner === true,
    is_duplex: value.is_duplex === true,
    is_accessible: value.is_accessible === true,
    is_featured: value.is_featured === true,
    available_from: optionalString(value.available_from),
    features: featureList(value.features),
    image: optionalString(value.image),
    image_alt: typeof value.image_alt === "string" ? value.image_alt : "",
    floor_plan: optionalString(value.floor_plan),
    detail_path: typeof value.detail_path === "string" ? value.detail_path : "",
  };
}

/** Саҳифаи хомро ба шакли эътимоднок табдил медиҳад. */
export function parseApartmentCatalogPage(value: unknown): ApartmentCatalogPage | null {
  if (!isRecord(value)) return null;
  if (!Array.isArray(value.results)) return null;
  const results: PublicApartmentCard[] = [];
  for (const raw of value.results) {
    const card = parseApartmentCard(raw);
    if (card !== null) results.push(card);
  }
  const page = optionalNumber(value.page) ?? 1;
  const totalPages = optionalNumber(value.total_pages) ?? 1;
  return {
    count: optionalNumber(value.count) ?? results.length,
    page,
    page_size: optionalNumber(value.page_size) ?? results.length,
    total_pages: totalPages,
    results,
  };
}

/** Хатои дархост дар шакли ягона. */
export interface SelectionApiError {
  code: string;
  message: string;
  status: number;
}

export type SelectionApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: SelectionApiError };
