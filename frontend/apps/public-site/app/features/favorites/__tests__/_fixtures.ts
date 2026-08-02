// Фикстураҳои муштараки тестҳои дилхоҳҳо ва муқоиса.
//
// Кортҳо АЗ РӮИ ҷавоби ВОҚЕИИ `GET /api/public/v1/apartments/` сохта шудаанд
// (майдонҳои `slug`, `number`, `floor`, `features` — на шакли фарзӣ), то тест
// қарордоди ҳақиқиро санҷад.

import type { CatalogPageFetcher } from "../api";
import type { PublicApartmentCard } from "../types";

export function makeCard(
  overrides: Partial<PublicApartmentCard> & { slug: string },
): PublicApartmentCard {
  return {
    public_id: `id-${overrides.slug}`,
    title: `Хонаи ${overrides.slug}`,
    short_description: "",
    number: "101",
    status: "available",
    price: "190000.00",
    price_per_m2: null,
    currency: "TJS",
    price_display: null,
    rooms: 2,
    bedrooms: 2,
    bathrooms: 1,
    balconies: 1,
    total_area: "58.00",
    living_area: "40.00",
    kitchen_area: "10.00",
    ceiling_height: null,
    floor: { identifier: "floor-1", label: "Ошёнаи 1", number: 1 },
    project: { slug: "demo-residence", title: "Лоиҳаи демо" },
    building: { slug: "demo-building", title: "Бинои демо" },
    unit_type: "",
    category: "",
    finishing: "turnkey",
    orientation: "north",
    view_type: "",
    is_furnished: false,
    is_corner: false,
    is_duplex: false,
    is_accessible: false,
    is_featured: false,
    available_from: null,
    features: [],
    image: null,
    image_alt: "",
    floor_plan: null,
    detail_path: `/tg/apartments/${overrides.slug}`,
    ...overrides,
  };
}

/**
 * Fetcher-и санҷишӣ аз саҳифаҳои тайёр.
 *
 * `calls` шумораи дархостҳоро нигоҳ медорад — маҳз бо он санҷида мешавад, ки
 * сканкунӣ ҳамин ки ҳама ёфт шуд, МЕИСТАД.
 */
export function makeFetcher(pages: PublicApartmentCard[][]): {
  fetcher: CatalogPageFetcher;
  calls: number[];
} {
  const calls: number[] = [];
  const fetcher: CatalogPageFetcher = async ({ page }) => {
    calls.push(page);
    const results = pages[page - 1] ?? [];
    return {
      ok: true,
      data: {
        count: pages.reduce((total, entries) => total + entries.length, 0),
        page,
        page_size: 48,
        total_pages: Math.max(1, pages.length),
        results,
      },
    };
  };
  return { fetcher, calls };
}

/** Fetcher, ки ҳамеша хато медиҳад. */
export function makeFailingFetcher(code = "network_error"): CatalogPageFetcher {
  return async () => ({ ok: false, error: { code, message: code, status: 0 } });
}
