// Қарордоди CMS-и мазмун барои саҳифаи dashboard (Phase 4.12).
//
// ЧАРО ТАКРОР ВУҶУД ДОРАД
// -----------------------
// Домени HTTP дар `packages/api-client/src/public-content.ts` зиндагӣ мекунад,
// вале он то ҳол аз `@buildhub/api-client` СОДИР намешавад: сатри
// `export * from "./public-content"` дар `packages/api-client/src/index.ts`
// аст — файли МУШТАРАКИ чанд фаза, ки Phase 4.12 онро дахл намекунад
// (`needs_from_orchestrator`).
//
// Бинобар ин саҳифа қарордоди худро ин ҷо эълон мекунад. Такрори БЕНАЗОРАТ
// хатарнок мебуд, аз ин рӯ `__tests__/contract.test.ts` файли пакетро
// МЕХОНАД ва рӯйхатҳову майдонҳоро муқоиса мекунад: агар яке тағйир ёбад ва
// дигаре не, CI сурх мешавад. Ҳамон роҳи
// `apps/public-site/lib/__tests__/apartmentQueryContract.test.ts` (Phase 4.5).
//
// Пас аз васл шудани export ин файл метавонад ба `export type { … } from
// "@buildhub/api-client"` иваз шавад — сохтори тип АЙНАН якхела аст.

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

export type ContentLocale = "tg" | "ru" | "en";

export interface PublicContentTranslationDto {
  locale: ContentLocale;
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
> & { locale: ContentLocale };

export interface PublicContentPageDto {
  id: string;
  public_id: string;
  content_type: PublicContentType;
  slug: string;
  status: PublicContentStatus;
  category: string | null;
  display_order: number;
  is_featured: boolean;
  cover_image: string | null;
  og_image: string | null;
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
  category?: string | null;
  display_order?: number;
  is_featured?: boolean;
  cover_image?: string | null;
  og_image?: string | null;
  publish_at?: string | null;
  unpublish_at?: string | null;
  promo_starts_at?: string | null;
  promo_ends_at?: string | null;
  promo_badge?: string;
  banner_placement?: PublicBannerPlacement | "";
  banner_link_url?: string;
  translations?: PublicContentTranslationBody[];
}

export type PublicContentPageUpdateBody = Omit<
  PublicContentPageCreateBody,
  "content_type" | "slug"
> & { slug?: string };

export interface PublicContentCategoryDto {
  id: string;
  content_type: PublicContentType;
  slug: string;
  name_tg: string;
  name_ru: string;
  name_en: string;
  order: number;
  is_active: boolean;
  row_version: number;
}

export interface PublicContentPreviewTokenDto {
  token: string;
  expires_in: number;
}

/** Порти API, ки саҳифа лозим дорад (adapter-и воқеӣ дар api-client аст). */
export interface PublicContentApi {
  pages: {
    list(params?: {
      content_type?: PublicContentType;
      status?: PublicContentStatus;
    }): Promise<PublicContentPageDto[]>;
    get(id: string): Promise<PublicContentPageDto>;
    create(body: PublicContentPageCreateBody): Promise<PublicContentPageDto>;
    update(
      id: string,
      body: PublicContentPageUpdateBody,
      expectedVersion: number,
    ): Promise<PublicContentPageDto>;
    remove(id: string): Promise<void>;
    preview(id: string): Promise<PublicContentPreviewTokenDto>;
    publish(id: string, expectedVersion: number): Promise<PublicContentPageDto>;
    unpublish(id: string, expectedVersion: number): Promise<PublicContentPageDto>;
    reorder(
      contentType: PublicContentType,
      pageIds: string[],
    ): Promise<PublicContentPageDto[]>;
  };
  categories: {
    list(params?: { content_type?: PublicContentType }): Promise<PublicContentCategoryDto[]>;
    create(body: unknown): Promise<PublicContentCategoryDto>;
    update(
      id: string,
      body: unknown,
      expectedVersion: number,
    ): Promise<PublicContentCategoryDto>;
    remove(id: string): Promise<void>;
  };
}
