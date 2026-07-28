// API-и НАМОИШИ ОБЪЕКТ-и CRM.
//
// Конвенсияи ҳатмии ҳар файли домен дар `./http` ҳуҷҷатнок шудааст.
//
// *** ДУ ЧИЗИ ХОСИ ИН ДОМЕН ***
//
// 1. ҲАР MUTATION `CrmShowingWithWarnings` бармегардонад, на `CrmShowing`.
//    `warnings` ҳамеша ҳаст (ҳатто холӣ) — маҳз аз он бархӯрди ҷадвал
//    (`agent_schedule_overlap`), сиёсати ҳолати объект (`unit_closed`) ва
//    нокомии сатри худкори `UnitInterest` (`unit_interest_not_created`) ба
//    клиент мерасанд. Барои ҳамин ҳеҷ метод типи «танҳо сатр»-ро эълон
//    намекунад: вагарна коди даъваткунанда огоҳиро намедид.
//
// 2. `DELETE` ва `PUT` вуҷуд НАДОРАНД (`http_method_names` дар view). Намоиш бо
//    `cancel` баста мешавад — ба он таърихи фурӯш, ҳисобот ва талаботи марҳилаи
//    deal истинод мекунанд.
//
// Роҳи «мизоҷ наомад» бо ТИРЕ аст (`mark-no-show/`), вале коди амал дар ҷавоби
// `allowed-actions` бо ЗЕРХАТ (`mark_no_show`). Ин фарқи ҳақиқии backend аст —
// ҳеҷ ҷо роҳ аз коди амал ҳисоб карда намешавад.

import type {
  CrmPaginationParams,
  CrmShowing,
  CrmShowingAllowedActions,
  CrmShowingCancelBody,
  CrmShowingCompleteBody,
  CrmShowingConfirmBody,
  CrmShowingCreateBody,
  CrmShowingFilters,
  CrmShowingHistoryEntry,
  CrmShowingListItem,
  CrmShowingNoShowBody,
  CrmShowingRescheduleBody,
  CrmShowingUpdateBody,
  CrmShowingWithWarnings,
  Paginated,
  UUID,
} from "@buildhub/types";
import { createCrmLookupsApi } from "./activities";
import type { CrmHttp } from "./http";

const SHOWINGS = "/crm/showings/";

export function createShowingsApi(http: CrmHttp) {
  return {
    list(params?: CrmShowingFilters): Promise<Paginated<CrmShowingListItem>> {
      return http.getList<CrmShowingListItem>(SHOWINGS, { ...params });
    },

    /** Хониши як сатр — БЕ `warnings` (онҳо танҳо натиҷаи амал мебошанд). */
    get(id: UUID): Promise<CrmShowing> {
      return http.get<CrmShowing>(`${SHOWINGS}${id}/`);
    },

    /**
     * Намоиши нав — ҳамеша дар ҳолати `scheduled`.
     *
     * Агар намоиш ба deal пайваст бошад, сервер сатри `UnitInterest`-и ХУДКОР
     * месозад. Нокомии он худи намоишро НАМЕШИКАНАД — он ҳамчун огоҳии
     * `unit_interest_not_created` бармегардад.
     */
    create(body: CrmShowingCreateBody): Promise<CrmShowingWithWarnings> {
      return http.post<CrmShowingWithWarnings>(SHOWINGS, body);
    },

    /** Навсозии оддӣ — пайвандҳо ва `status`/`outcome` дар бадан нестанд. */
    update(
      id: UUID,
      body: CrmShowingUpdateBody,
      expectedVersion: number
    ): Promise<CrmShowingWithWarnings> {
      return http.patch<CrmShowingWithWarnings>(
        `${SHOWINGS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Тасдиқ — мизоҷ омаданашро тасдиқ кард; сабаб ихтиёрӣ. */
    confirm(
      id: UUID,
      body: CrmShowingConfirmBody,
      expectedVersion: number
    ): Promise<CrmShowingWithWarnings> {
      return http.post<CrmShowingWithWarnings>(
        `${SHOWINGS}${id}/confirm/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Хотима — `outcome` ҲАТМист. */
    complete(
      id: UUID,
      body: CrmShowingCompleteBody,
      expectedVersion: number
    ): Promise<CrmShowingWithWarnings> {
      return http.post<CrmShowingWithWarnings>(
        `${SHOWINGS}${id}/complete/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Бекоркунӣ — `reason` ҲАТМист. */
    cancel(
      id: UUID,
      body: CrmShowingCancelBody,
      expectedVersion: number
    ): Promise<CrmShowingWithWarnings> {
      return http.post<CrmShowingWithWarnings>(
        `${SHOWINGS}${id}/cancel/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Азнавтаъинкунии вақт — ҳарду вақт ҳатмианд. */
    reschedule(
      id: UUID,
      body: CrmShowingRescheduleBody,
      expectedVersion: number
    ): Promise<CrmShowingWithWarnings> {
      return http.post<CrmShowingWithWarnings>(
        `${SHOWINGS}${id}/reschedule/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** «Мизоҷ наомад» — `reason` ҲАТМист. Роҳ бо тире, коди амал бо зерхат. */
    markNoShow(
      id: UUID,
      body: CrmShowingNoShowBody,
      expectedVersion: number
    ): Promise<CrmShowingWithWarnings> {
      return http.post<CrmShowingWithWarnings>(
        `${SHOWINGS}${id}/mark-no-show/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** МАНБАИ ЯГОНАИ тугмаҳо. */
    allowedActions(id: UUID): Promise<CrmShowingAllowedActions> {
      return http.get<CrmShowingAllowedActions>(`${SHOWINGS}${id}/allowed-actions/`);
    },

    /** Таърихи append-only-и гузаришҳо (саҳифабандишуда). */
    history(
      id: UUID,
      params?: CrmPaginationParams
    ): Promise<Paginated<CrmShowingHistoryEntry>> {
      return http.getList<CrmShowingHistoryEntry>(`${SHOWINGS}${id}/history/`, {
        ...params,
      });
    },

    /**
     * Рӯйхатҳои интихоб барои формаи намоиш.
     *
     * ЯГОН нусхаи дуюм сохта намешавад: ҳамон фабрикаи `./activities` истифода
     * мешавад. Ду домен ҳамон интихобкунандаи тамос/lead/deal-ро мехоҳанд, ва ду
     * татбиқи ҷудогона зуд аз ҳам мемонданд.
     */
    lookups: createCrmLookupsApi(http),
  };
}

export type ShowingsApi = ReturnType<typeof createShowingsApi>;
