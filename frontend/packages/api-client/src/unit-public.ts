// API-и идоракунии профили оммавии объект (Phase 4.5) — `/api/v1/units/…`.
//
// Ҳамон нақшаи adapter-и `./crm/http.ts` ва `./public-site.ts`: домен ба
// interface-и танг вобаста аст, на ба класси `ApiClient`. Adapter дар
// constructor-и `ApiClient` сохта мешавад — ин файл ҳеҷ гоҳ сарлавҳа, refresh
// ё envelope-и хаторо намебинад.
//
// ЧАРО ТИПҲО МАҲЗ ИН ҶО ЭЪЛОН МЕШАВАНД: тақсими файлҳои Phase 4.5 (§10-и
// қарордод) ба ин соҳа ягон файли `@buildhub/types` намедиҳад
// (`packages/types/src/public-apartments.ts` ба каталоги оммавӣ тааллуқ дорад,
// на ба муҳаррири dashboard). Бинобар ин DTO-ҳои муҳаррир ҳамин ҷо зиндагӣ
// мекунанд ва аз `@buildhub/api-client` содир мешаванд — ҳеҷ бархӯрди файлӣ.
//
// ҚОИДАҲО (айнан аз конвенсияи мавҷуда):
// * роҳҳо НИСБӢ ҳастанд (`ApiClient` префикси `/api/v1`-ро дорад) ва бо `/`
//   тамом мешаванд;
// * `UnitPublicProfile` versioned аст (`row_version` + `VersionedModel`) — ҳар
//   mutation-и он аз `withVersion` мегузарад;
// * ҳеҷ қоидаи бизнес ин ҷо такрор намешавад: валидатсияи нашр, mapping-и
//   ҳолат ва ҳудуди bulk дар backend мемонанд.

import type { PublicSiteLocale, UUID } from "@buildhub/types";
import type { QueryParams } from "./index";

/**
 * Амалиётҳои HTTP, ки домени профили оммавии объект лозим дорад.
 *
 * Сохторан бо `PublicSiteHttp` мувофиқ аст (adapter-и `ApiClient` ба ҳарду
 * мерасад), вале қасдан алоҳида эълон шудааст, то ин модул ба `./public-site`
 * вобаста нашавад.
 */
export interface UnitPublicHttp {
  get<T>(path: string, params?: QueryParams): Promise<T>;
  post<T>(path: string, body?: unknown): Promise<T>;
  patch<T>(path: string, body: unknown): Promise<T>;
  withVersion<T extends object>(
    body: T,
    expectedVersion: number,
  ): T & { expected_version: number };
}

/** Ҳолати нашри профил (`UnitPublicProfile.Status`-и backend). */
export type UnitPublicationStatus = "draft" | "published" | "unpublished";

/**
 * Ҳолати оммавии объект, ки `public_services.public_status_of` медиҳад.
 * `excluded` = чунин объект умуман ба каталог намебарояд.
 */
export type UnitPublicStatus =
  | "available"
  | "reserved"
  | "sold"
  | "not_available"
  | "excluded";

/**
 * Парчамҳои намоиш — АЙНАН `_UNIT_SHOW_FIELDS`-и
 * `apps/properties/public_services.py`. Тартиб ҳамон аст, то UI ва snapshot
 * як хел хонда шаванд.
 */
export const UNIT_PUBLIC_VISIBILITY_FIELDS = [
  "show_unit_number",
  "show_price",
  "show_price_per_m2",
  "show_status",
  "show_area",
  "show_floor",
  "show_project",
  "show_building",
  "show_features",
] as const;

export type UnitPublicVisibilityField =
  (typeof UNIT_PUBLIC_VISIBILITY_FIELDS)[number];

export type UnitPublicVisibility = Record<UnitPublicVisibilityField, boolean>;

/** Матни оммавии як локал (`UnitPublicTranslation`). */
export interface UnitPublicTranslationDto {
  locale: PublicSiteLocale;
  public_title: string;
  short_description: string;
}

/**
 * Ҷавоби `GET /units/{id}/public/` — АЙНАН `unit_internal_payload`-и backend.
 *
 * Ин намояндагии ДОХИЛӢ аст: ба сайти оммавӣ ҳеҷ гоҳ намеравад.
 */
export interface UnitPublicProfileDto extends UnitPublicVisibility {
  id: UUID;
  unit: UUID;
  building: UUID;
  project: UUID;
  floor: UUID | null;
  public_id: UUID;
  public_slug: string;
  publication_status: UnitPublicationStatus;
  is_public: boolean;
  is_featured: boolean;
  display_order: number;
  public_title: string;
  cover_image: UUID | null;
  floor_plan_image: UUID | null;
  published_at: string | null;
  published_by: UUID | null;
  row_version: number;
  public_status: UnitPublicStatus;
  translations: UnitPublicTranslationDto[];
  /**
   * Монеаҳои нашр (`unit_publish_blockers`). Ихтиёрӣ: агар backend онҳоро дар
   * GET надиҳад, UI ҳамон рӯйхатро аз ҷавоби хатои `publish/` мегирад.
   */
  publish_blockers?: string[];
}

/**
 * Бадани `PATCH /units/{id}/public/`.
 *
 * `is_public` ва `publication_status` ҚАСДАН НЕСТАНД: онҳоро танҳо
 * `publish/`/`unpublish/` иваз мекунанд (`update_unit_profile` онҳоро қабул
 * намекунад). Ҳамин тавр UI наметавонад объектро бе валидатсия ба каталог
 * барорад.
 */
export interface UnitPublicProfileUpdateBody
  extends Partial<UnitPublicVisibility> {
  public_slug?: string;
  public_title?: string;
  is_featured?: boolean;
  display_order?: number;
  cover_image?: UUID | null;
  floor_plan_image?: UUID | null;
  translations?: UnitPublicTranslationDto[];
}

/** Токени preview — ҳамон шакли Phase 4.2/4.4. */
export interface UnitPublicPreviewTokenDto {
  token: string;
  expires_in: number;
  url: string;
}

/** Амалҳои bulk (қарордоди §7). */
export type UnitPublicBulkAction =
  | "publish"
  | "unpublish"
  | "set_visibility"
  | "set_features"
  | "clear_featured";

/**
 * `preview` ТАНҲО мешуморад ва ҳеҷ чиз наменависад; `commit` менависад.
 * Ҳамон конвенсияи `bulkCreateUnits`/`bulkUpdateUnits`-и Phase 2.
 */
export type UnitPublicBulkMode = "preview" | "commit";

/**
 * Ҳадди амалиёти оммавӣ. Худи сервер ҳам инро месанҷад — ин ҷо танҳо барои он
 * аст, ки UI дархости бемаъниро тамоман нафиристад.
 */
export const UNIT_PUBLIC_BULK_MAX = 500;

export interface UnitPublicBulkBody {
  action: UnitPublicBulkAction;
  unit_ids: UUID[];
  mode: UnitPublicBulkMode;
  /**
   * Қиматҳои нав барои `set_visibility` (парчамҳои `show_*`) ва
   * `set_features` (`show_features`). Барои `publish`/`unpublish`/
   * `clear_featured` фиристода намешавад.
   */
  values?: Partial<UnitPublicVisibility>;
}

/** Хатои ЯК САТР — амали bulk аз як объекти нодуруст пурра намеафтад. */
export interface UnitPublicBulkRowError {
  unit: UUID;
  code: string;
  message: string;
  /** Монеаҳои нашри ҳамин объект, агар хато аз валидатсияи нашр бошад. */
  missing?: string[];
}

export interface UnitPublicBulkResult {
  action: UnitPublicBulkAction;
  mode: UnitPublicBulkMode;
  /** Чанд ID фиристода шуд. */
  requested: number;
  /** Чандтоаш дар ҳамин tenant ёфт шуд. */
  matched: number;
  /** Чандтоаш воқеан тағйир ёфт (дар `preview` ҳамеша 0). */
  changed: number;
  errors: UnitPublicBulkRowError[];
}

const UNITS = "/units/";
const BULK = `${UNITS}public/bulk/`;

/** Роҳи профили оммавии як объект. */
const profilePath = (unitId: UUID): string => `${UNITS}${unitId}/public/`;

export function createUnitPublicApi(http: UnitPublicHttp) {
  return {
    get(unitId: UUID): Promise<UnitPublicProfileDto> {
      return http.get<UnitPublicProfileDto>(profilePath(unitId));
    },
    update(
      unitId: UUID,
      body: UnitPublicProfileUpdateBody,
      expectedVersion: number,
    ): Promise<UnitPublicProfileDto> {
      return http.patch<UnitPublicProfileDto>(
        profilePath(unitId),
        http.withVersion({ ...body }, expectedVersion),
      );
    },
    preview(unitId: UUID): Promise<UnitPublicPreviewTokenDto> {
      return http.post<UnitPublicPreviewTokenDto>(
        `${profilePath(unitId)}preview/`,
      );
    },
    publish(
      unitId: UUID,
      expectedVersion: number,
    ): Promise<UnitPublicProfileDto> {
      return http.post<UnitPublicProfileDto>(
        `${profilePath(unitId)}publish/`,
        http.withVersion({}, expectedVersion),
      );
    },
    unpublish(
      unitId: UUID,
      expectedVersion: number,
    ): Promise<UnitPublicProfileDto> {
      return http.post<UnitPublicProfileDto>(
        `${profilePath(unitId)}unpublish/`,
        http.withVersion({}, expectedVersion),
      );
    },
    /**
     * Амали оммавӣ. `expected_version` ин ҷо НЕСТ: bulk аз рӯи маҷмӯи ID кор
     * мекунад ва ҳар сатрро сервер алоҳида месанҷад — хатои сатрӣ дар
     * `errors` бармегардад, на ҳамчун 409-и умумӣ.
     */
    bulk(body: UnitPublicBulkBody): Promise<UnitPublicBulkResult> {
      return http.post<UnitPublicBulkResult>(BULK, { ...body });
    },
  };
}

export type UnitPublicApi = ReturnType<typeof createUnitPublicApi>;
