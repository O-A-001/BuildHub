// Типҳои сарҳади оммавии CMS-и мазмун (Phase 4.12).
//
// ЧАРО ИН ҶО, НА ДАР `@buildhub/types`: `apps/public-site` дидаю дониста аз
// пакетҳои dashboard ҷудост (тести `noDashboardImport`). Шакл АЙНАН ҳамон
// allowlist-и `apps/public_site/serializers_content.py` аст ва бо тести
// `__tests__/contract.test.ts` бо худи файли backend муқоиса мешавад — такрор
// ҳаст, вале хомӯшона аз ҳам дур намешавад.

/** Навъҳои мазмун — `PublicContentPage.ContentType`. */
export const CONTENT_TYPES = [
  "news",
  "blog",
  "faq",
  "promotion",
  "banner",
  "page",
] as const;

export type ContentType = (typeof CONTENT_TYPES)[number];

/** Тартибҳои иҷозатдодашуда — `services_content.SORT_CHOICES`. */
export const CONTENT_SORTS = ["newest", "oldest", "order", "featured"] as const;

export type ContentSort = (typeof CONTENT_SORTS)[number];

/** Андозаҳои иҷозатдодашудаи саҳифа — `services_content.list_payload`. */
export const CONTENT_PAGE_SIZES = [12, 24, 36, 48] as const;

export interface ContentCategoryRef {
  slug: string;
  label: string;
}

export interface ContentPromo {
  badge: string;
  starts_at: string | null;
  ends_at: string | null;
}

export interface ContentBanner {
  placement: string;
  link_url: string | null;
}

export interface ContentCta {
  label: string;
  url: string;
}

/** Корти рӯйхат — маҷмӯи КАНОНИКИИ калидҳои сарҳади оммавӣ. */
export interface ContentCard {
  public_id: string;
  slug: string;
  content_type: string;
  title: string;
  summary: string;
  image: string | null;
  image_alt: string;
  published_at: string | null;
  is_featured: boolean;
  category: ContentCategoryRef | null;
  detail_path: string | null;
  promo: ContentPromo | null;
  banner: ContentBanner | null;
  cta: ContentCta | null;
}

export interface ContentSeo {
  title: string;
  description: string;
  og_image: string | null;
}

export interface ContentDetail extends ContentCard {
  body_html: string;
  seo: ContentSeo;
  locale: string;
  available_locales: string[];
}

export interface ContentListResponse {
  content_type: string;
  locale: string;
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  results: ContentCard[];
  categories: ContentCategoryRef[];
}

export interface ContentBannerListResponse {
  results: ContentCard[];
}

export interface ContentApiError {
  code: string;
  message: string;
  status: number;
}

export type ContentApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ContentApiError };

/** Параметрҳои дархости рӯйхат. */
export interface ContentListQuery {
  page: number;
  page_size: number;
  category: string | null;
  sort: ContentSort;
  featured: boolean;
}

export const DEFAULT_CONTENT_QUERY: ContentListQuery = {
  page: 1,
  page_size: 12,
  category: null,
  sort: "newest",
  featured: false,
};

/** Оё қимат корти воқеии сарҳади оммавист (type guard барои ҷавоби хом). */
export function isContentCard(value: unknown): value is ContentCard {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.public_id === "string" &&
    typeof row.slug === "string" &&
    typeof row.content_type === "string" &&
    typeof row.title === "string"
  );
}

export function isContentListResponse(value: unknown): value is ContentListResponse {
  if (typeof value !== "object" || value === null) return false;
  const body = value as Record<string, unknown>;
  return (
    typeof body.count === "number" &&
    typeof body.page === "number" &&
    typeof body.total_pages === "number" &&
    Array.isArray(body.results) &&
    body.results.every(isContentCard)
  );
}
