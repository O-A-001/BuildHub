// API-и CMS-и мазмуни оммавӣ (Phase 4.12) — `/api/v1/public-site/content/…`.
//
// Ҳамон нақшаи adapter-и `./crm/http.ts`, `./public-site.ts` ва
// `./unit-public.ts`: домен ба interface-и ТАНГ вобаста аст, на ба класси
// `ApiClient`. Adapter дар constructor-и `ApiClient` сохта мешавад — ин файл
// ҳеҷ гоҳ сарлавҳа, refresh ё envelope-и хаторо намебинад.
//
// ЧАРО ТИПҲО МАҲЗ ИН ҶО: тақсими файлҳои Phase 4.12 ба ин соҳа ягон файли
// `@buildhub/types` намедиҳад, ва `packages/types/src/index.ts` файли
// МУШТАРАК аст. Ҳамон қароре, ки Phase 4.5 барои `unit-public.ts` гирифт.
//
// ҚОИДАҲО (айнан аз конвенсияи мавҷуда):
// * роҳҳо НИСБӢ ҳастанд (`ApiClient` префикси `/api/v1`-ро дорад) ва бо `/`
//   тамом мешаванд;
// * `PublicContentPage` versioned аст — ҳар mutation аз `withVersion`
//   мегузарад;
// * ҳеҷ қоидаи бизнес ин ҷо такрор намешавад: sanitize, қоидаҳои нашр ва
//   ҷадвал дар backend мемонанд.

import type { PublicSiteLocale, UUID } from "@buildhub/types";
import type { QueryParams } from "./index";

/** Амалиётҳои HTTP, ки домени мазмуни оммавӣ лозим дорад. */
export interface PublicContentHttp {
  get<T>(path: string, params?: QueryParams): Promise<T>;
  post<T>(path: string, body?: unknown): Promise<T>;
  patch<T>(path: string, body: unknown): Promise<T>;
  remove(path: string): Promise<void>;
  withVersion<T extends object>(
    body: T,
    expectedVersion: number,
  ): T & { expected_version: number };
}

/** Навъҳои мазмун — `PublicContentPage.ContentType`-и backend. */
export const PUBLIC_CONTENT_TYPES = [
  "news",
  "blog",
  "faq",
  "promotion",
  "banner",
  "page",
] as const;

export type PublicContentType = (typeof PUBLIC_CONTENT_TYPES)[number];

/** Ҳолати нашр — `PublicContentPage.Status`. */
export type PublicContentStatus = "draft" | "published" | "unpublished";

/** Ҷойгиршавии баннер — `PublicContentPage.BannerPlacement`. */
export const PUBLIC_BANNER_PLACEMENTS = [
  "home_top",
  "home_bottom",
  "catalog_top",
  "sidebar",
] as const;

export type PublicBannerPlacement = (typeof PUBLIC_BANNER_PLACEMENTS)[number];

/** Матни як локали мазмун. */
export interface PublicContentTranslationDto {
  locale: PublicSiteLocale;
  title: string;
  summary: string;
  body_html: string;
  seo_title: string;
  seo_description: string;
  cta_label: string;
  cta_url: string;
  image_alt: string;
  row_version: number;
}

export type PublicContentTranslationBody = Partial<
  Omit<PublicContentTranslationDto, "locale" | "row_version">
> & {
  locale: PublicSiteLocale;
};

export interface PublicContentPageDto {
  id: UUID;
  public_id: UUID;
  content_type: PublicContentType;
  slug: string;
  status: PublicContentStatus;
  category: UUID | null;
  display_order: number;
  is_featured: boolean;
  cover_image: UUID | null;
  og_image: UUID | null;
  publish_at: string | null;
  unpublish_at: string | null;
  published_at: string | null;
  promo_starts_at: string | null;
  promo_ends_at: string | null;
  promo_badge: string;
  banner_placement: PublicBannerPlacement | "";
  banner_link_url: string;
  row_version: number;
  /** Рамзҳои `services_content.publish_blockers` — матн НЕ, танҳо рамз. */
  publish_blockers: string[];
  translations: PublicContentTranslationDto[];
}

export interface PublicContentPageCreateBody {
  content_type: PublicContentType;
  slug: string;
  category?: UUID | null;
  display_order?: number;
  is_featured?: boolean;
  cover_image?: UUID | null;
  og_image?: UUID | null;
  publish_at?: string | null;
  unpublish_at?: string | null;
  promo_starts_at?: string | null;
  promo_ends_at?: string | null;
  promo_badge?: string;
  banner_placement?: PublicBannerPlacement | "";
  banner_link_url?: string;
  translations?: PublicContentTranslationBody[];
}

/** PATCH: ``content_type`` умуман қабул намешавад (тағйирнопазир аст). */
export type PublicContentPageUpdateBody = Omit<
  PublicContentPageCreateBody,
  "content_type" | "slug"
> & { slug?: string };

export interface PublicContentCategoryDto {
  id: UUID;
  content_type: PublicContentType;
  slug: string;
  name_tg: string;
  name_ru: string;
  name_en: string;
  order: number;
  is_active: boolean;
  row_version: number;
}

export interface PublicContentCategoryCreateBody {
  content_type: PublicContentType;
  slug: string;
  name_tg?: string;
  name_ru?: string;
  name_en?: string;
  order?: number;
  is_active?: boolean;
}

export type PublicContentCategoryUpdateBody = Omit<
  PublicContentCategoryCreateBody,
  "content_type" | "slug"
> & { slug?: string };

export interface PublicContentPreviewTokenDto {
  token: string;
  expires_in: number;
}

interface Results<T> {
  results: T[];
}

export interface PublicContentApi {
  pages: {
    list(params?: {
      content_type?: PublicContentType;
      status?: PublicContentStatus;
    }): Promise<PublicContentPageDto[]>;
    get(id: UUID): Promise<PublicContentPageDto>;
    create(body: PublicContentPageCreateBody): Promise<PublicContentPageDto>;
    update(
      id: UUID,
      body: PublicContentPageUpdateBody,
      expectedVersion: number,
    ): Promise<PublicContentPageDto>;
    remove(id: UUID): Promise<void>;
    preview(id: UUID): Promise<PublicContentPreviewTokenDto>;
    publish(id: UUID, expectedVersion: number): Promise<PublicContentPageDto>;
    unpublish(id: UUID, expectedVersion: number): Promise<PublicContentPageDto>;
    reorder(
      contentType: PublicContentType,
      pageIds: UUID[],
    ): Promise<PublicContentPageDto[]>;
  };
  categories: {
    list(params?: { content_type?: PublicContentType }): Promise<PublicContentCategoryDto[]>;
    create(body: PublicContentCategoryCreateBody): Promise<PublicContentCategoryDto>;
    update(
      id: UUID,
      body: PublicContentCategoryUpdateBody,
      expectedVersion: number,
    ): Promise<PublicContentCategoryDto>;
    remove(id: UUID): Promise<void>;
  };
}

const PAGES = "/public-site/content/pages/";
const CATEGORIES = "/public-site/content/categories/";

export function createPublicContentApi(http: PublicContentHttp): PublicContentApi {
  return {
    pages: {
      list: (params) =>
        http
          .get<Results<PublicContentPageDto>>(PAGES, params as QueryParams | undefined)
          .then((body) => body.results),
      get: (id) => http.get<PublicContentPageDto>(`${PAGES}${id}/`),
      create: (body) => http.post<PublicContentPageDto>(PAGES, body),
      update: (id, body, expectedVersion) =>
        http.patch<PublicContentPageDto>(
          `${PAGES}${id}/`,
          http.withVersion(body as object, expectedVersion),
        ),
      remove: (id) => http.remove(`${PAGES}${id}/`),
      preview: (id) => http.post<PublicContentPreviewTokenDto>(`${PAGES}${id}/preview/`),
      publish: (id, expectedVersion) =>
        http.post<PublicContentPageDto>(`${PAGES}${id}/publish/`, {
          expected_version: expectedVersion,
        }),
      unpublish: (id, expectedVersion) =>
        http.post<PublicContentPageDto>(`${PAGES}${id}/unpublish/`, {
          expected_version: expectedVersion,
        }),
      reorder: (contentType, pageIds) =>
        http
          .post<Results<PublicContentPageDto>>(`${PAGES}reorder/`, {
            content_type: contentType,
            page_ids: pageIds,
          })
          .then((body) => body.results),
    },
    categories: {
      list: (params) =>
        http
          .get<Results<PublicContentCategoryDto>>(
            CATEGORIES,
            params as QueryParams | undefined,
          )
          .then((body) => body.results),
      create: (body) => http.post<PublicContentCategoryDto>(CATEGORIES, body),
      update: (id, body, expectedVersion) =>
        http.patch<PublicContentCategoryDto>(
          `${CATEGORIES}${id}/`,
          http.withVersion(body as object, expectedVersion),
        ),
      remove: (id) => http.remove(`${CATEGORIES}${id}/`),
    },
  };
}
