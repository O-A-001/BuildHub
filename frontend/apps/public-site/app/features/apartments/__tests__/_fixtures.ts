// Фикстураҳои каталоги хонаҳо.
//
// Қиматҳо воқеъбинонаанд (сатрҳои Decimal, slug-ҳои воқеӣ); ҳар тест танҳо
// он чизеро, ки месанҷад, бо `overrides` иваз мекунад.

import type {
  ApartmentCatalogItem,
  ApartmentCatalogResponse,
  ApartmentFilterOptions,
} from "../types";

export function makeApartment(
  overrides: Partial<ApartmentCatalogItem> = {},
): ApartmentCatalogItem {
  return {
    public_id: "apt-0001",
    public_slug: "navruz-a-101",
    title: "Хонаи 2-хонагӣ",
    unit_number: "101",
    status: "available",
    rooms: 2,
    bedrooms: 1,
    bathrooms: 1,
    floor: 3,
    floor_label: "Ошёнаи 3",
    total_area: "64.50",
    living_area: "38.20",
    kitchen_area: "11.40",
    price: "480000.00",
    price_display: null,
    price_per_m2: "7441.86",
    currency: "TJS",
    project: { title: "Навруз", slug: "navruz", detail_path: "/tg/projects/navruz" },
    building: {
      title: "Бинои А",
      slug: "tower-a",
      detail_path: "/tg/projects/navruz/buildings/tower-a",
    },
    finishing: "turnkey",
    finishing_label: "Калид ба даст",
    orientation: "south",
    orientation_label: "Ҷанубӣ",
    features: ["balcony", "parking"],
    feature_labels: ["Балкон", "Таваққуфгоҳ"],
    image: "https://cdn.example/apt-0001.jpg",
    image_alt: "Хонаи 2-хонагӣ, ошёнаи 3",
    floor_plan: null,
    is_featured: false,
    detail_path: "/tg/apartments/navruz-a-101",
    available_from: "2026-09-01",
    ...overrides,
  };
}

export function makeFilterOptions(
  overrides: Partial<ApartmentFilterOptions> = {},
): ApartmentFilterOptions {
  return {
    projects: [
      {
        value: "navruz",
        label: "Навруз",
        count: 24,
        buildings: [
          {
            value: "tower-a",
            label: "Бинои А",
            count: 14,
            floors: [
              { value: "floor-3", label: "Ошёнаи 3", count: 5, number: 3 },
              { value: "floor-4", label: "Ошёнаи 4", count: 4, number: 4 },
            ],
          },
          { value: "tower-b", label: "Бинои Б", count: 10, floors: [] },
        ],
      },
      { value: "sitora", label: "Ситора", count: 8, buildings: [] },
    ],
    unit_types: [{ value: "flat", label: "Хона", count: 32 }],
    rooms: [
      { value: "1", label: "1", count: 6 },
      { value: "2", label: "2", count: 12 },
      { value: "10", label: "10", count: 1 },
    ],
    bedrooms: [{ value: "1", label: "1", count: 9 }],
    statuses: [
      { value: "available", label: "Дастрас", count: 20 },
      { value: "reserved", label: "Захира", count: 7 },
    ],
    finishings: [{ value: "turnkey", label: "Калид ба даст", count: 11 }],
    orientations: [{ value: "south", label: "Ҷанубӣ", count: 13 }],
    features: [{ value: "balcony", label: "Балкон", count: 18 }],
    currencies: ["TJS"],
    area: { min: "28.00", max: "142.00" },
    price: { min: "210000.00", max: "1450000.00" },
    sorts: ["featured", "newest", "price_asc", "price_desc", "area_asc"],
    page_sizes: [12, 24, 36, 48],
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
    filters: makeFilterOptions(),
    sort: "featured",
    view: "grid",
    ...overrides,
    results,
  };
}
