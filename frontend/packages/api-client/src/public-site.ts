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
  CompanyDomainCreateBody,
  CompanyDomainDto,
  CompanyDomainUpdateBody,
  Paginated,
  PublicNavigationItemCreateBody,
  PublicNavigationItemDto,
  PublicNavigationItemUpdateBody,
  PublicSiteSettingsDto,
  PublicSiteSettingsUpdateBody,
  UUID,
} from "@buildhub/types";
import type { QueryParams } from "./index";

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
    expectedVersion: number
  ): T & { expected_version: number };
}

const SETTINGS = "/public-site/settings/";
const DOMAINS = "/public-site/domains/";
const NAVIGATION = "/public-site/navigation/";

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
        expectedVersion: number
      ): Promise<PublicSiteSettingsDto> {
        return http.patch<PublicSiteSettingsDto>(
          SETTINGS,
          http.withVersion({ ...body }, expectedVersion)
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
          http.withVersion({}, expectedVersion)
        );
      },
      unpublish(expectedVersion: number): Promise<PublicSiteSettingsDto> {
        return http.post<PublicSiteSettingsDto>(
          `${SETTINGS}unpublish/`,
          http.withVersion({}, expectedVersion)
        );
      },
    },

    domains: {
      list(params?: PublicSiteListParams): Promise<Paginated<CompanyDomainDto>> {
        return http.getList<CompanyDomainDto>(DOMAINS, { ...params });
      },
      create(body: CompanyDomainCreateBody): Promise<CompanyDomainDto> {
        return http.post<CompanyDomainDto>(DOMAINS, body);
      },
      update(id: UUID, body: CompanyDomainUpdateBody): Promise<CompanyDomainDto> {
        return http.patch<CompanyDomainDto>(`${DOMAINS}${id}/`, body);
      },
      remove(id: UUID): Promise<void> {
        return http.del(`${DOMAINS}${id}/`);
      },
      /**
       * Қадами ДАСТИИ тасдиқ (қарордод §6): сервер token-ро месанҷад ва ҳолатро
       * иваз мекунад — ҳеҷ auto-verify-и қалбакӣ дар frontend нест.
       */
      verify(id: UUID): Promise<CompanyDomainDto> {
        return http.post<CompanyDomainDto>(`${DOMAINS}${id}/verify/`);
      },
    },

    navigation: {
      list(params?: PublicSiteListParams): Promise<Paginated<PublicNavigationItemDto>> {
        return http.getList<PublicNavigationItemDto>(NAVIGATION, { ...params });
      },
      create(body: PublicNavigationItemCreateBody): Promise<PublicNavigationItemDto> {
        return http.post<PublicNavigationItemDto>(NAVIGATION, body);
      },
      update(id: UUID, body: PublicNavigationItemUpdateBody): Promise<PublicNavigationItemDto> {
        return http.patch<PublicNavigationItemDto>(`${NAVIGATION}${id}/`, body);
      },
      remove(id: UUID): Promise<void> {
        return http.del(`${NAVIGATION}${id}/`);
      },
    },
  };
}

export type PublicSiteApi = ReturnType<typeof createPublicSiteApi>;
