// Фикстураҳои каталоги хонаҳо.
//
// МАНБАЪ: ҷавоби ВОҚЕИИ API, ки бо curl гирифта шудааст —
//   GET /api/public/v1/apartments/?locale=tg
//   GET /api/public/v1/apartments/filter-options/?locale=tg
// (tenant-и demo, сарлавҳаи `X-Public-Site-Slug: demo`).
//
// ШАКЛ аз тахмин НЕ, балки аз худи сим гирифта шудааст. Маҳз аз ҳамин сабаб
// фикстураҳои пештара камбудиро пинҳон карда буданд: онҳо шакли ХАЁЛИРО
// (`public_slug`, `unit_number`, `floor` ҳамчун рақам, `feature_labels`)
// тасвир мекарданд, тестҳо сабз буданд, вале браузер саҳифаро тамоман render
// карда наметавонист.
//
// Ҳар тағйири шакли backend бояд ҲАМИН файлро сурх кунад — барои ҳамин
// `__tests__/contract.test.ts` маҷмӯи калидҳоро БАРОБАР месанҷад.

import type {
  ApartmentAppliedFilters,
  ApartmentCatalogItem,
  ApartmentCatalogResponse,
  ApartmentFilterOptions,
} from "../types";

export function makeApartment(
  overrides: Partial<ApartmentCatalogItem> = {},
): ApartmentCatalogItem {
  return {
    public_id: "apt-0001",
    slug: "navruz-a-101",
    title: "Хонаи 2-хонагӣ",
    short_description: "Хонаи барҳаво бо айвони панорамӣ",
    number: "101",
    status: "available",
    price: "480000.00",
    price_per_m2: "7441.86",
    currency: "TJS",
    price_display: null,
    rooms: 2,
    bedrooms: 1,
    bathrooms: 1,
    balconies: 1,
    total_area: "64.50",
    living_area: "38.20",
    kitchen_area: "11.40",
    ceiling_height: "2.80",
    // ОБЪЕКТ, на рақам — ҳамон тавре ки backend медиҳад.
    floor: { identifier: "floor-3", label: "Ошёнаи 3", number: 3 },
    // Волидон ТАНҲО `slug`+`title` доранд; ҳеҷ `detail_path` дар корт нест.
    project: { slug: "navruz", title: "Навруз" },
    building: { slug: "tower-a", title: "Бинои А" },
    unit_type: "Хона",
    category: "residential",
    finishing: "turnkey",
    finishing_label: "Калид ба даст",
    orientation: "south",
    orientation_label: "Ҷанубӣ",
    view_type: "",
    is_furnished: false,
    is_corner: false,
    is_duplex: false,
    is_accessible: false,
    is_featured: false,
    available_from: "2026-09-01",
    // РӮЙХАТИ ОБЪЕКТ бо метадода — на ду массиви параллел.
    features: [
      { code: "balcony", name: "Балкон", value_type: "boolean", value: "" },
      { code: "parking", name: "Таваққуфгоҳ", value_type: "boolean", value: "" },
    ],
    image: "https://cdn.example/apt-0001.jpg",
    image_alt: "Хонаи 2-хонагӣ, ошёнаи 3",
    floor_plan: null,
    detail_path: "/tg/apartments/navruz-a-101",
    ...overrides,
  };
}

/**
 * Метадодаи филтрҳо — ҷавоби `/apartments/filter-options/`.
 *
 * `buildings` ва `floors` ҲАМВОРанд ва истиноди бозгашт доранд
 * (`project`/`building`) — маҳз ҳамон тавре ки backend медиҳад.
 */
export function makeFilterOptions(
  overrides: Partial<ApartmentFilterOptions> = {},
): ApartmentFilterOptions {
  return {
    projects: [
      { slug: "navruz", title: "Навруз", count: 24 },
      { slug: "sitora", title: "Ситора", count: 8 },
    ],
    buildings: [
      { slug: "tower-a", project: "navruz", title: "Бинои А", count: 14 },
      { slug: "tower-b", project: "navruz", title: "Бинои Б", count: 10 },
    ],
    floors: [
      { identifier: "floor-3", building: "tower-a", number: 3, label: "Ошёнаи 3", count: 5 },
      { identifier: "floor-4", building: "tower-a", number: 4, label: "Ошёнаи 4", count: 4 },
    ],
    unit_types: [{ code: "flat", name: "Хона", category: "residential", count: 32 }],
    // `value` МАҲЗ адад аст (backend `IntegerField` медиҳад).
    rooms: [
      { value: 1, count: 6 },
      { value: 2, count: 12 },
      { value: 10, count: 1 },
    ],
    bedrooms: [{ value: 1, count: 9 }],
    // Ҳолат/ороиш/самт БЕ барчасп меоянд — барчасп аз луғати i18n сохта мешавад.
    statuses: [
      { value: "available", count: 20 },
      { value: "reserved", count: 7 },
    ],
    finishing: [{ value: "turnkey", count: 11 }],
    orientations: [{ value: "south", count: 13 }],
    view_types: [],
    features: [{ code: "balcony", name: "Балкон", value_type: "boolean", count: 18 }],
    // Валютаҳо дар блоки `price` ҷойгиранд, на дар майдони ҷудогонаи `currencies`.
    price: {
      min: "210000.00",
      max: "1450000.00",
      currencies: ["TJS"],
      currency_required: false,
    },
    area: { min: "28.00", max: "142.00" },
    sorts: ["featured", "newest", "price_asc", "price_desc", "area_asc"],
    page_sizes: [12, 24, 36, 48],
    views: ["grid", "list"],
    total: 32,
    ...overrides,
  };
}

/**
 * Филтрҳои ТАТБИҚШУДА — маҳз он чизе, ки backend дар `response.filters`
 * бармегардонад. Ин ВАРИАНТҲО НЕСТ.
 */
export function makeAppliedFilters(
  overrides: Partial<ApartmentAppliedFilters> = {},
): ApartmentAppliedFilters {
  return {
    search: "",
    project: "",
    building: "",
    floor: "",
    unit_type: [],
    rooms: [],
    bedrooms: [],
    min_area: null,
    max_area: null,
    min_price: null,
    max_price: null,
    currency: "",
    status: [],
    finishing: [],
    orientation: [],
    features: [],
    available_from: null,
    ...overrides,
  };
}

export function makeCatalogResponse(
  overrides: Partial<ApartmentCatalogResponse> = {},
): ApartmentCatalogResponse {
  const results = overrides.results ?? [makeApartment()];
  return {
    count: results.length,
    page: 1,
    page_size: 24,
    total_pages: 1,
    next: null,
    previous: null,
    filters: makeAppliedFilters(),
    sort: "featured",
    view: "grid",
    ...overrides,
    results,
  };
}
