// Фикстураҳои бахши мазмун.
//
// Қиматҳо воқеъбинонаанд (slug-ҳои воқеӣ, HTML-и аллакай тозашуда); ҳар тест
// танҳо он чизеро, ки месанҷад, бо `overrides` иваз мекунад.

import type { ContentCard, ContentDetail, ContentListResponse } from "../types";

export function makeCard(overrides: Partial<ContentCard> = {}): ContentCard {
  return {
    public_id: "cnt-0001",
    slug: "sokhtmoni-nav",
    content_type: "news",
    title: "Бинои нав ба истифода дода шуд",
    summary: "Бинои А-и лоиҳаи «Навруз» ба истифода дода шуд.",
    image: "https://cdn.example.tj/news/a.png",
    image_alt: "Бинои А",
    published_at: "2026-05-01T09:00:00Z",
    is_featured: false,
    category: null,
    detail_path: "/tg/news/sokhtmoni-nav",
    promo: null,
    banner: null,
    cta: null,
    ...overrides,
  };
}

export function makeDetail(overrides: Partial<ContentDetail> = {}): ContentDetail {
  const card = makeCard(overrides);
  return {
    ...card,
    body_html: "<p>Матни <strong>асосӣ</strong> бо рӯйхат:</p><ul><li>як</li><li>ду</li></ul>",
    seo: {
      title: "Бинои нав ба истифода дода шуд",
      description: "Бинои А-и лоиҳаи «Навруз» ба истифода дода шуд.",
      og_image: "https://cdn.example.tj/news/a.png",
    },
    locale: "tg",
    available_locales: ["en", "ru", "tg"],
    ...overrides,
  };
}

export function makeList(
  overrides: Partial<ContentListResponse> = {},
): ContentListResponse {
  return {
    content_type: "news",
    locale: "tg",
    count: 1,
    page: 1,
    page_size: 12,
    total_pages: 1,
    results: [makeCard()],
    categories: [],
    ...overrides,
  };
}
