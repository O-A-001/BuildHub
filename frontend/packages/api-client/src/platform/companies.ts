// Ширкатҳо дар консоли платформа — рӯйхат, тафсилот, боздоштан/барқарор
// кардан (§17, §18).

import type {
  Paginated,
  PlatformCompanyDetail,
  PlatformCompanyFilters,
  PlatformCompanyRow,
  PlatformCompanySuspension,
  PlatformSuspendBody,
  UUID,
} from "@buildhub/types";
import type { QueryParams } from "../index";
import { PLATFORM_COMPANIES_ROOT, type PlatformHttp } from "./http";

/**
 * Филтрҳоро ба параметрҳои query табдил медиҳад.
 *
 * *** ЧАРО BOOLEAN ОШКОРО БА `"true"`/`"false"` МЕРАВАД ***
 * `services_companies._as_bool` се ҳолат дорад: `None` (филтр нест),
 * `True` ва `False` — ва ҳар се натиҷаи ГУНОГУН медиҳанд
 * (`trial=false` ширкатҳои БЕ trial-ро мемонад, на «ҳама»). `buildQuery`
 * бошад `false`-ро ба сатри `"false"` табдил медиҳад ва онро НАМЕПАРТОЯД
 * (танҳо `undefined`/`null`/`""` партофта мешаванд), пас ҳарду ҳолат
 * бехатар мегузаранд. Ин ҷо ошкоро `undefined` гузошта мешавад, то калиди
 * набуда умуман ба URL нарасад.
 */
function toQuery(filters: PlatformCompanyFilters = {}): QueryParams {
  return {
    status: filters.status,
    plan: filters.plan,
    country: filters.country,
    created_from: filters.created_from,
    created_to: filters.created_to,
    trial: filters.trial,
    suspended: filters.suspended,
    // Backend `params.get("q") or params.get("search")` мехонад — мо
    // `search`-и қарордоди лоиҳаро мефиристем ва `q`-ро низ мегузаронем,
    // агар даъваткунанда ошкоро онро дода бошад.
    search: filters.search,
    q: filters.q,
    page: filters.page,
    page_size: filters.page_size,
  };
}

export function createPlatformCompaniesApi(http: PlatformHttp) {
  return {
    /** `GET /platform/companies/` — рӯйхати cross-tenant бо филтрҳои §17. */
    list(filters: PlatformCompanyFilters = {}): Promise<Paginated<PlatformCompanyRow>> {
      return http.getList<PlatformCompanyRow>(PLATFORM_COMPANIES_ROOT, toQuery(filters));
    },

    /**
     * `GET /platform/companies/{id}/` — шаш бахши §17.
     *
     * Ҷавоб як объекти шашкалида аст, на рӯйхат — бинобар ин `get`.
     */
    get(companyId: UUID): Promise<PlatformCompanyDetail> {
      return http.get<PlatformCompanyDetail>(`${PLATFORM_COMPANIES_ROOT}${companyId}/`);
    },

    /**
     * `POST /platform/companies/{id}/suspend/` — 201 бо сатри таърих.
     *
     * *** САБАБ ДАР ТИП ҲАТМИСТ ***
     * `services_platform._require_reason` сатри холиро бо 422
     * (`company_suspension_reason_required`) рад мекунад. Аз ин рӯ ягон
     * роҳи typed-и фиристодани дархости бе сабаб вуҷуд надорад — UI низ
     * тугмаро то пур шудани майдон ғайрифаъол мекунад ва дархост умуман
     * фиристода намешавад.
     *
     * Такрор 409 `company_already_suspended` медиҳад ва ин ҲОЛАТИ ОДДИИ
     * рақобати ду оператор аст, на хатои система.
     */
    suspend(companyId: UUID, body: PlatformSuspendBody): Promise<PlatformCompanySuspension> {
      return http.post<PlatformCompanySuspension>(
        `${PLATFORM_COMPANIES_ROOT}${companyId}/suspend/`,
        body
      );
    },

    /**
     * `POST /platform/companies/{id}/reactivate/` — 201 бо сатри таърих.
     * Такрор 409 `company_not_suspended` медиҳад.
     */
    reactivate(companyId: UUID, body: PlatformSuspendBody): Promise<PlatformCompanySuspension> {
      return http.post<PlatformCompanySuspension>(
        `${PLATFORM_COMPANIES_ROOT}${companyId}/reactivate/`,
        body
      );
    },
  };
}

export type PlatformCompaniesApi = ReturnType<typeof createPlatformCompaniesApi>;
