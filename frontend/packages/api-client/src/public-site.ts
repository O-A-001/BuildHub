// API-и идоракунии сомонаи оммавӣ (Phase 4.1) — `/api/v1/public-site/…`.
//
// Ҳамон нақшаи «дарзи HTTP»-и CRM (`./crm/http.ts`): домен ба interface-и танг
// вобаста аст, на ба класси `ApiClient`. Adapter дар constructor-и `ApiClient`
// сохта мешавад — ин файл ҳеҷ гоҳ сарлавҳа, refresh ё envelope-и хаторо намебинад.
//
// ҚОИДАҲО (айнан аз конвенсияи crm/http.ts):
// * роҳҳо НИСБӢ ҳастанд (`ApiClient` префикси `/api/v1`-ро дорад) ва бо `/` тамом
//   мешаванд;
// * ҳеҷ тип ин ҷо аз нав эълон намешавад — ҳамааш дар `@buildhub/types`
//   (`packages/types/src/public-site.ts`);
// * `PublicSiteSettings` versioned аст (`row_version` + `LockedVersionMixin`,
//   қарордод §6) — ҳар mutation-и он аз `withVersion` мегузарад;
// * доменҳо ва бандҳои навигатсия versioned НЕСТАНД (қарордод танҳо ба settings
//   `row_version` медиҳад).

import type {
  BuildingPublicProfileDto,
  BuildingPublicProfileUpdateBody,
  CompanyDomainCreateBody,
  CompanyDomainDto,
  CompanyDomainUpdateBody,
  Paginated,
  PublicNavigationItemCreateBody,
  PublicNavigationItemDto,
  PublicNavigationItemUpdateBody,
  PublicSiteSettingsDto,
  PublicSiteSettingsUpdateBody,
  LandingFeaturedOption,
  LandingPageDto,
  LandingPageUpdateBody,
  LandingPreviewTokenDto,
  LandingSectionCreateBody,
  LandingSectionDto,
  LandingSectionUpdateBody,
  ProjectPublicPreviewTokenDto,
  ProjectPublicProfileDto,
  ProjectPublicProfileUpdateBody,
  FloorPublicProfileDto,
  FloorPublicProfileUpdateBody,
  PublicPreviewTokenDto,
  UUID,
} from "@buildhub/types";
import type { QueryParams } from "./index";
// Phase 4.13 — офисҳои оммавӣ. DTO-ҳо ва худи factory дар модули
// ҷудогонаи `./office-settings` зиндагӣ мекунанд (файли агенти 4.13);
// ин ҷо танҳо як сатри васлкунӣ аст, то `index.ts` даст нахӯрад.
import { createOfficeApi } from "./office-settings";

/**
 * Амалиётҳои HTTP, ки домени public-site лозим дорад.
 *
 * Сохторан бо `CrmHttp` мувофиқ аст (adapter-и `ApiClient` ба ҳарду мерасад),
 * вале қасдан алоҳида эълон шудааст, то ин модул ба `./crm` вобаста нашавад.
 */
export interface PublicSiteHttp {
  getList<T>(path: string, params?: QueryParams): Promise<Paginated<T>>;
  get<T>(path: string, params?: QueryParams): Promise<T>;
  post<T>(path: string, body?: unknown): Promise<T>;
  patch<T>(path: string, body: unknown): Promise<T>;
  del(path: string): Promise<void>;
  withVersion<T extends object>(
    body: T,
    expectedVersion: number,
  ): T & { expected_version: number };
}

const SETTINGS = "/public-site/settings/";
const DOMAINS = "/public-site/domains/";
const NAVIGATION = "/public-site/navigation/";
const HOMEPAGE = "/public-site/homepage/";
const SECTIONS = `${HOMEPAGE}sections/`;

/** Филтрҳои рӯйхати доменҳо/навигатсия — танҳо саҳифабандӣ. */
export interface PublicSiteListParams {
  page?: number;
  page_size?: number;
}

export function createPublicSiteApi(http: PublicSiteHttp) {
  return {
    settings: {
      get(): Promise<PublicSiteSettingsDto> {
        return http.get<PublicSiteSettingsDto>(SETTINGS);
      },
      update(
        body: PublicSiteSettingsUpdateBody,
        expectedVersion: number,
      ): Promise<PublicSiteSettingsDto> {
        return http.patch<PublicSiteSettingsDto>(
          SETTINGS,
          http.withVersion({ ...body }, expectedVersion),
        );
      },
      /**
       * Нашри сомона. Валидатсияи §25 дар сервер аст: ноком = 400
       * `validation_error` бо рӯйхати камбудиҳо дар `details` — UI онҳоро
       * айнан нишон медиҳад, ҳеҷ қоида дар frontend такрор намешавад.
       */
      publish(expectedVersion: number): Promise<PublicSiteSettingsDto> {
        return http.post<PublicSiteSettingsDto>(
          `${SETTINGS}publish/`,
          http.withVersion({}, expectedVersion),
        );
      },
      unpublish(expectedVersion: number): Promise<PublicSiteSettingsDto> {
        return http.post<PublicSiteSettingsDto>(
          `${SETTINGS}unpublish/`,
          http.withVersion({}, expectedVersion),
        );
      },
    },

    /** Офисҳои оммавӣ (Phase 4.13) — CRUD, тартиб, тарҷума, нашр. */
    offices: createOfficeApi(http),

    domains: {
      list(
        params?: PublicSiteListParams,
      ): Promise<Paginated<CompanyDomainDto>> {
        return http.getList<CompanyDomainDto>(DOMAINS, { ...params });
      },
      create(body: CompanyDomainCreateBody): Promise<CompanyDomainDto> {
        return http.post<CompanyDomainDto>(DOMAINS, body);
      },
      update(
        id: UUID,
        body: CompanyDomainUpdateBody,
      ): Promise<CompanyDomainDto> {
        return http.patch<CompanyDomainDto>(`${DOMAINS}${id}/`, body);
      },
      remove(id: UUID): Promise<void> {
        return http.del(`${DOMAINS}${id}/`);
      },
      /**
       * Санҷиши DNS — БЕ бадан.
       *
       * Сервер сабти `TXT` -и зонаи домейнро мехонад ва натиҷаро дар худи
       * сатр бармегардонад. Нокомии санҷиш 200 медиҳад (на 400): дархост
       * дуруст иҷро шуд, «сабт ҳанӯз нест» маълумот аст, на хатои клиент —
       * бинобар ин натиҷаро аз `status`/`failure_reason` хонед, на аз `catch`.
       */
      verify(id: UUID): Promise<CompanyDomainDto> {
        return http.post<CompanyDomainDto>(`${DOMAINS}${id}/verify/`);
      },
    },

    navigation: {
      list(
        params?: PublicSiteListParams,
      ): Promise<Paginated<PublicNavigationItemDto>> {
        return http.getList<PublicNavigationItemDto>(NAVIGATION, { ...params });
      },
      create(
        body: PublicNavigationItemCreateBody,
      ): Promise<PublicNavigationItemDto> {
        return http.post<PublicNavigationItemDto>(NAVIGATION, body);
      },
      update(
        id: UUID,
        body: PublicNavigationItemUpdateBody,
      ): Promise<PublicNavigationItemDto> {
        return http.patch<PublicNavigationItemDto>(`${NAVIGATION}${id}/`, body);
      },
      remove(id: UUID): Promise<void> {
        return http.del(`${NAVIGATION}${id}/`);
      },
    },

    homepage: {
      get(): Promise<LandingPageDto> {
        return http.get<LandingPageDto>(HOMEPAGE);
      },
      update(
        body: LandingPageUpdateBody,
        expectedVersion: number,
      ): Promise<LandingPageDto> {
        return http.patch<LandingPageDto>(
          HOMEPAGE,
          http.withVersion({ ...body }, expectedVersion),
        );
      },
      reorder(
        sectionIds: UUID[],
        expectedVersion: number,
      ): Promise<LandingPageDto> {
        return http.post<LandingPageDto>(
          `${HOMEPAGE}reorder/`,
          http.withVersion({ section_ids: sectionIds }, expectedVersion),
        );
      },
      preview(): Promise<LandingPreviewTokenDto> {
        return http.post<LandingPreviewTokenDto>(`${HOMEPAGE}preview/`);
      },
      publish(expectedVersion: number): Promise<LandingPageDto> {
        return http.post<LandingPageDto>(
          `${HOMEPAGE}publish/`,
          http.withVersion({}, expectedVersion),
        );
      },
      unpublish(expectedVersion: number): Promise<LandingPageDto> {
        return http.post<LandingPageDto>(
          `${HOMEPAGE}unpublish/`,
          http.withVersion({}, expectedVersion),
        );
      },
    },

    homepageSections: {
      list(): Promise<LandingSectionDto[]> {
        return http.get<LandingSectionDto[]>(SECTIONS);
      },
      create(body: LandingSectionCreateBody): Promise<LandingSectionDto> {
        return http.post<LandingSectionDto>(SECTIONS, body);
      },
      update(
        id: UUID,
        body: LandingSectionUpdateBody,
        expectedVersion: number,
      ): Promise<LandingSectionDto> {
        return http.patch<LandingSectionDto>(
          `${SECTIONS}${id}/`,
          http.withVersion({ ...body }, expectedVersion),
        );
      },
      duplicate(id: UUID): Promise<LandingSectionDto> {
        return http.post<LandingSectionDto>(`${SECTIONS}${id}/duplicate/`);
      },
      remove(id: UUID): Promise<void> {
        return http.del(`${SECTIONS}${id}/`);
      },
      options(
        kind: "projects" | "apartments" | "testimonials" | "partners",
        q = "",
      ): Promise<{ results: LandingFeaturedOption[] }> {
        return http.get<{ results: LandingFeaturedOption[] }>(
          `${HOMEPAGE}featured-options/`,
          { kind, q },
        );
      },
    },

    projects: {
      get(projectId: UUID): Promise<ProjectPublicProfileDto> {
        return http.get<ProjectPublicProfileDto>(
          `/projects/${projectId}/public-profile/`,
        );
      },
      update(
        projectId: UUID,
        body: ProjectPublicProfileUpdateBody,
        expectedVersion: number,
      ): Promise<ProjectPublicProfileDto> {
        return http.patch<ProjectPublicProfileDto>(
          `/projects/${projectId}/public-profile/`,
          http.withVersion({ ...body }, expectedVersion),
        );
      },
      preview(projectId: UUID): Promise<ProjectPublicPreviewTokenDto> {
        return http.post<ProjectPublicPreviewTokenDto>(
          `/projects/${projectId}/public-profile/preview/`,
        );
      },
      publish(
        projectId: UUID,
        expectedVersion: number,
      ): Promise<ProjectPublicProfileDto> {
        return http.post<ProjectPublicProfileDto>(
          `/projects/${projectId}/public-profile/publish/`,
          http.withVersion({}, expectedVersion),
        );
      },
      unpublish(
        projectId: UUID,
        expectedVersion: number,
      ): Promise<ProjectPublicProfileDto> {
        return http.post<ProjectPublicProfileDto>(
          `/projects/${projectId}/public-profile/unpublish/`,
          http.withVersion({}, expectedVersion),
        );
      },
    },
    buildings: {
      get(buildingId: UUID): Promise<BuildingPublicProfileDto> {
        return http.get<BuildingPublicProfileDto>(
          `/buildings/${buildingId}/public-profile/`,
        );
      },
      update(
        buildingId: UUID,
        body: BuildingPublicProfileUpdateBody,
        expectedVersion: number,
      ): Promise<BuildingPublicProfileDto> {
        return http.patch<BuildingPublicProfileDto>(
          `/buildings/${buildingId}/public-profile/`,
          http.withVersion({ ...body }, expectedVersion),
        );
      },
      preview(buildingId: UUID): Promise<PublicPreviewTokenDto> {
        return http.post<PublicPreviewTokenDto>(
          `/buildings/${buildingId}/public-profile/preview/`,
        );
      },
      publish(
        buildingId: UUID,
        expectedVersion: number,
      ): Promise<BuildingPublicProfileDto> {
        return http.post<BuildingPublicProfileDto>(
          `/buildings/${buildingId}/public-profile/publish/`,
          http.withVersion({}, expectedVersion),
        );
      },
      unpublish(
        buildingId: UUID,
        expectedVersion: number,
      ): Promise<BuildingPublicProfileDto> {
        return http.post<BuildingPublicProfileDto>(
          `/buildings/${buildingId}/public-profile/unpublish/`,
          http.withVersion({}, expectedVersion),
        );
      },
      reorderFloors(
        buildingId: UUID,
        items: Array<{
          floor: UUID;
          expected_version: number;
          display_order: number;
        }>,
      ): Promise<FloorPublicProfileDto[]> {
        return http.post<FloorPublicProfileDto[]>(
          `/buildings/${buildingId}/public-floors/reorder/`,
          { items },
        );
      },
      bulkFloors(
        buildingId: UUID,
        action: "publish" | "hide",
        items: Array<{ floor: UUID; expected_version: number }>,
      ): Promise<FloorPublicProfileDto[]> {
        return http.post<FloorPublicProfileDto[]>(
          `/buildings/${buildingId}/public-floors/bulk/`,
          { action, items },
        );
      },
    },
    floors: {
      get(floorId: UUID): Promise<FloorPublicProfileDto> {
        return http.get<FloorPublicProfileDto>(
          `/floors/${floorId}/public-profile/`,
        );
      },
      update(
        floorId: UUID,
        body: FloorPublicProfileUpdateBody,
        expectedVersion: number,
      ): Promise<FloorPublicProfileDto> {
        return http.patch<FloorPublicProfileDto>(
          `/floors/${floorId}/public-profile/`,
          http.withVersion({ ...body }, expectedVersion),
        );
      },
      preview(floorId: UUID): Promise<PublicPreviewTokenDto> {
        return http.post<PublicPreviewTokenDto>(
          `/floors/${floorId}/public-profile/preview/`,
        );
      },
      publish(
        floorId: UUID,
        expectedVersion: number,
      ): Promise<FloorPublicProfileDto> {
        return http.post<FloorPublicProfileDto>(
          `/floors/${floorId}/public-profile/publish/`,
          http.withVersion({}, expectedVersion),
        );
      },
      unpublish(
        floorId: UUID,
        expectedVersion: number,
      ): Promise<FloorPublicProfileDto> {
        return http.post<FloorPublicProfileDto>(
          `/floors/${floorId}/public-profile/unpublish/`,
          http.withVersion({}, expectedVersion),
        );
      },
    },
  };
}

export type PublicSiteApi = ReturnType<typeof createPublicSiteApi>;
