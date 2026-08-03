// API-и идоракунии офисҳои оммавӣ (Phase 4.13) — `/api/v1/public-site/offices/`.
//
// Ҳамон нақшаи `./unit-public.ts` ва `./public-site.ts`: домен ба interface-и
// ТАНГИ HTTP вобаста аст, на ба класси `ApiClient`. Adapter дар
// `createPublicSiteApi` дода мешавад — ин файл ҳеҷ гоҳ сарлавҳа, refresh ё
// envelope-и хаторо намебинад.
//
// ЧАРО ФАЙЛИ ҶУДОГОНА: `index.ts` файли МУШТАРАКИ чанд агент аст ва дар ин
// фаза даст расонида намешавад. Азбаски `createPublicSiteApi` худаш
// зерсохторҳоро месозад, васл кардани офисҳо ба он ҳеҷ тағйири `index.ts`
// талаб намекунад — `client.publicSite.offices.*` худ ба худ типдор мешавад.
//
// ҚОИДАҲО (айнан аз конвенсияи мавҷуда):
//   * роҳҳо НИСБӢ ҳастанд (`ApiClient` префикси `/api/v1`-ро дорад) ва бо `/`
//     тамом мешаванд;
//   * `PublicOffice` versioned аст — ҳар mutation аз `withVersion` мегузарад;
//   * ҳеҷ қоидаи бизнес ин ҷо такрор намешавад: валидатсияи нашр
//     (`office_publish_blockers`), инварианти офиси асосӣ ва ҳудуди рӯйхат
//     дар backend мемонанд. UI танҳо натиҷаро нишон медиҳад.

import type { PublicSiteLocale, UUID } from "@buildhub/types";
import type { QueryParams } from "./index";

/** Амалиётҳои HTTP, ки домени офисҳо лозим дорад. */
export interface OfficeHttp {
  get<T>(path: string, params?: QueryParams): Promise<T>;
  post<T>(path: string, body?: unknown): Promise<T>;
  patch<T>(path: string, body: unknown): Promise<T>;
  del(path: string): Promise<void>;
  withVersion<T extends object>(
    body: T,
    expectedVersion: number,
  ): T & { expected_version: number };
}

const OFFICES = "/public-site/offices/";

/** Ҳолати нашри офис (`PublicOffice.Status`-и backend). */
export type OfficePublicationStatus = "draft" | "published" | "unpublished";

/** Навъи офис (`PublicOffice.OfficeType`-и backend). */
export type OfficeType = "head" | "sales" | "showroom" | "service" | "other";

export const OFFICE_TYPES: readonly OfficeType[] = [
  "head",
  "sales",
  "showroom",
  "service",
  "other",
];

/**
 * Парчамҳои намоиш — АЙНАН `show_*`-и `PublicOffice`.
 *
 * Тартиб ҳамон аст, то UI ва payload як хел хонда шаванд. Ҳар парчам блоки
 * маълумотро ПУРРА мебандад (backend онро тамоман намефиристад), на танҳо
 * дар UI пинҳон мекунад.
 */
export const OFFICE_VISIBILITY_FIELDS = [
  "show_map",
  "show_phones",
  "show_emails",
  "show_working_hours",
] as const;

export type OfficeVisibilityField = (typeof OFFICE_VISIBILITY_FIELDS)[number];
export type OfficeVisibility = Record<OfficeVisibilityField, boolean>;

/** Як рӯзи ҷадвали корӣ. `opens`/`closes` барои рӯзи истироҳат холианд. */
export interface OfficeHoursDto {
  /** 0 душанбе … 6 якшанбе (ISO-8601). */
  day: number;
  is_closed: boolean;
  opens: string;
  closes: string;
}

/** Матни оммавии як локал (`PublicOfficeTranslation`). */
export interface OfficeTranslationDto {
  title: string;
  address_line: string;
  description: string;
  directions: string;
}

/**
 * Ҷавоби `GET /public-site/offices/` — намояндагии ДОХИЛӢ.
 *
 * `id`-и хоми база ҳатто ин ҷо НЕСТ: dashboard низ бо `public_id` кор мекунад,
 * то ҳеҷ компонент тасодуфан идентификатори дохилиро ба URL-и оммавӣ набарорад.
 */
export interface OfficeDto extends OfficeVisibility {
  public_id: UUID;
  name: string;
  office_type: OfficeType;
  address: string;
  city: string;
  district: string;
  region: string;
  country: string;
  postal_code: string;
  /** САТРИ Decimal ё `null` — ҳеҷ гоҳ float (дақиқии 6 рақам нигоҳ дошта мешавад). */
  latitude: string | null;
  longitude: string | null;
  phones: string[];
  emails: string[];
  working_hours: OfficeHoursDto[];
  display_order: number;
  is_primary: boolean;
  publication_status: OfficePublicationStatus;
  is_public: boolean;
  published_at: string | null;
  row_version: number;
  translations: Partial<Record<PublicSiteLocale, OfficeTranslationDto>>;
  /** Монеаҳои нашр (`office_publish_blockers`) — рамз, на матни backend. */
  publish_blockers: string[];
}

export interface OfficeListResponse {
  count: number;
  results: OfficeDto[];
}

/**
 * Бадани сохтан/навсозии офис.
 *
 * `publication_status`/`is_public` ҚАСДАН НЕСТАНД: онҳоро танҳо
 * `publish/`/`unpublish/` иваз мекунанд. Ҳамин тавр UI наметавонад офисро бе
 * валидатсия ба сайти оммавӣ барорад.
 */
export interface OfficeWriteBody extends Partial<OfficeVisibility> {
  name?: string;
  office_type?: OfficeType;
  address?: string;
  city?: string;
  district?: string;
  region?: string;
  country?: string;
  postal_code?: string;
  latitude?: string | null;
  longitude?: string | null;
  phones?: string[];
  emails?: string[];
  working_hours?: OfficeHoursDto[];
  display_order?: number;
  is_primary?: boolean;
}

/** `PUT .../translations/` — локали набуда даст НАМЕХӮРАД. */
export interface OfficeTranslationsBody {
  translations: Partial<Record<PublicSiteLocale, Partial<OfficeTranslationDto>>>;
}

export function createOfficeApi(http: OfficeHttp) {
  return {
    list(): Promise<OfficeListResponse> {
      return http.get<OfficeListResponse>(OFFICES);
    },
    get(publicId: UUID): Promise<OfficeDto> {
      return http.get<OfficeDto>(`${OFFICES}${publicId}/`);
    },
    create(body: OfficeWriteBody): Promise<OfficeDto> {
      return http.post<OfficeDto>(OFFICES, body);
    },
    update(
      publicId: UUID,
      body: OfficeWriteBody,
      expectedVersion: number,
    ): Promise<OfficeDto> {
      return http.patch<OfficeDto>(
        `${OFFICES}${publicId}/`,
        http.withVersion({ ...body }, expectedVersion),
      );
    },
    remove(publicId: UUID): Promise<void> {
      return http.del(`${OFFICES}${publicId}/`);
    },
    /** Тарҷумаҳо version намехоҳанд: онҳо сатри ҷудогонаанд, на худи офис. */
    setTranslations(
      publicId: UUID,
      body: OfficeTranslationsBody,
    ): Promise<OfficeDto> {
      return http.post<OfficeDto>(`${OFFICES}${publicId}/translations/`, body);
    },
    /** Тартиби НАВ — рӯйхати ПУРРАи `public_id` (қисман қабул намешавад). */
    reorder(order: UUID[]): Promise<OfficeListResponse> {
      return http.post<OfficeListResponse>(`${OFFICES}reorder/`, { order });
    },
    publish(publicId: UUID, expectedVersion: number): Promise<OfficeDto> {
      return http.post<OfficeDto>(
        `${OFFICES}${publicId}/publish/`,
        http.withVersion({}, expectedVersion),
      );
    },
    unpublish(publicId: UUID, expectedVersion: number): Promise<OfficeDto> {
      return http.post<OfficeDto>(
        `${OFFICES}${publicId}/unpublish/`,
        http.withVersion({}, expectedVersion),
      );
    },
  };
}

export type OfficeApi = ReturnType<typeof createOfficeApi>;
