// Фикстураҳои саҳифаи тафсилот.
//
// Шакл АЙНАН ҳамонест, ки backend бармегардонад (`DETAIL_FIELDS`): агар
// қарордод тағйир ёбад, тестҳо маҳз аз ҳамин ҷо сурх мешаванд, на аз даҳ ҷои
// парокандаи маҷмӯа.
//
// Ин даъво акнун САНҶИДА мешавад: `contract.test.ts` худи
// `apps/properties/public_detail.py::DETAIL_FIELDS`-ро мехонад ва бо калидҳои
// `makeDetail()` муқоиса мекунад. Пештар даъво танҳо дар шарҳ буд ва фикстура
// ду калиди воқеиро (`finishing_label`, `orientation_label`) НАДОШТ — маҳз он
// ду, ки саҳифа бояд ба ҷои рамзи хом нишон диҳад, бинобар ин ҳеҷ тест
// камбудии намоиши рамзи хомро дида наметавонист.

import type {
  ApartmentDetail,
  ApartmentGalleryImage,
  ApartmentSimilarItem,
} from "../types";

export function makeGalleryImage(
  overrides: Partial<ApartmentGalleryImage> = {},
): ApartmentGalleryImage {
  return {
    url: "https://cdn.example.test/photo-1.jpg",
    alt: "Меҳмонхона",
    caption: "",
    kind: "photo",
    ...overrides,
  };
}

export function makeSimilar(
  overrides: Partial<ApartmentSimilarItem> = {},
): ApartmentSimilarItem {
  return {
    public_id: "11111111-1111-1111-1111-111111111111",
    slug: "apt-102",
    title: "Хонаи 102",
    status: "available",
    price: "320000.00",
    price_display: null,
    currency: "TJS",
    rooms: 2,
    total_area: "62.00",
    image: "https://cdn.example.test/similar.jpg",
    image_alt: "Хонаи 102",
    detail_path: "/tg/apartments/apt-102",
    ...overrides,
  };
}

export function makeDetail(overrides: Partial<ApartmentDetail> = {}): ApartmentDetail {
  return {
    public_id: "00000000-0000-0000-0000-000000000001",
    slug: "apt-101",
    title: "Хонаи 2-хонагӣ",
    short_description: "Хонаи равшан бо балкон.",
    description: "Хонаи равшан бо балкон ва манзараи боғ.",
    number: "101",
    status: "available",
    price: "480000.00",
    price_per_m2: "7440.00",
    currency: "TJS",
    price_display: null,
    rooms: 2,
    bedrooms: 1,
    bathrooms: 1,
    balconies: 1,
    total_area: "64.50",
    living_area: "38.20",
    kitchen_area: "10.40",
    balcony_area: "4.00",
    terrace_area: null,
    ceiling_height: "2.80",
    unit_type: "Ду ҳуҷра",
    category: "residential",
    finishing: "turnkey",
    // Барчаспи backend ҳамон чизест, ки ҷавоби воқеӣ дорад — рамзи хом танҳо
    // барои `data-*` ва филтр аст.
    finishing_label: "Калид ба даст",
    orientation: "south",
    orientation_label: "Ҷануб",
    view_type: "park",
    view_type_label: "Ба боғ",
    is_furnished: false,
    is_corner: true,
    is_duplex: false,
    is_accessible: true,
    is_featured: true,
    available_from: "2026-09-01",
    project: {
      slug: "navruz",
      title: "Навруз",
      summary: "Маҷмааи истиқоматӣ дар маркази шаҳр.",
      detail_path: "/tg/projects/navruz",
    },
    building: {
      slug: "tower-a",
      title: "Бинои А",
      summary: "Бинои 12-ошёна.",
      detail_path: "/tg/projects/navruz/buildings/tower-a",
    },
    floor: { identifier: "floor-3", label: "Ошёнаи 3", number: 3 },
    gallery: [makeGalleryImage({ kind: "cover", url: "https://cdn.example.test/cover.jpg" })],
    floor_plan: {
      url: "https://cdn.example.test/plan.png",
      alt: "Нақшаи хона",
      available: true,
    },
    brochure: null,
    features: [
      { code: "balcony", name: "Балкон", value_type: "boolean", value: "" },
    ],
    breadcrumbs: [
      { label: "Навруз", path: "/tg/projects/navruz" },
      { label: "Бинои А", path: "/tg/projects/navruz/buildings/tower-a" },
      { label: "Хонаи 2-хонагӣ", path: "/tg/apartments/apt-101" },
    ],
    catalog_path: "/tg/apartments",
    seo: {
      title: "Хонаи 2-хонагӣ",
      description: "Хонаи равшан бо балкон.",
      image: "https://cdn.example.test/cover.jpg",
      canonical_path: "/tg/apartments/apt-101",
      robots: "index,follow",
    },
    cta: {
      phone: "+992900000000",
      email: "sales@example.test",
      contact_path: "/tg/contact",
    },
    similar: [],
    updated_at: "2026-08-01T10:00:00Z",
    ...overrides,
  };
}
