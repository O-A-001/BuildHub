// API-и Opportunity (deal) — қубури фурӯш.
//
// Конвенсияи ҳатмии ҳар файли домен дар `./http` ҳуҷҷатнок шудааст: роҳҳои
// НИСБӢ бо slash-и охирин, филтр ҳамеша бо spread, ҳар mutation-и объекти
// versioned аз `http.withVersion` мегузарад, ҳеҷ тип ин ҷо аз нав эълон
// намешавад.
//
// ЧОР АМАЛИ ҶУДОГОНА, НА ЯК `PATCH`. Марҳила, таъинот, бурд ва бохт ҳар яке
// endpoint-и худро доранд ва ин қасдан аст: ҳар кадом иҷозати ҷудогона,
// сабаби ҳатмии худ ва сатри таърихи худро дорад. Агар онҳо майдонҳои оддии
// `PATCH` мебуданд, «бастани» deal ба таҳрири хомӯшона табдил меёфт ва
// ҳисоботи фурӯш бе ягон қайд иваз мешуд.
//
// `timeline` ин ҷо истисно аст ва шарҳи алоҳида дорад — ниг. поён.

import type {
  OpportunityAllowedActions,
  OpportunityAssignBody,
  OpportunityChangeStageBody,
  OpportunityCreateBody,
  OpportunityDetail,
  OpportunityFilters,
  OpportunityHistoryFilters,
  OpportunityListItem,
  OpportunityMarkLostBody,
  OpportunityMarkWonBody,
  OpportunityStageHistoryItem,
  OpportunityUpdateBody,
  Paginated,
  TimelineEvent,
  TimelineFilters,
  UUID,
} from "@buildhub/types";
import type { CrmHttp } from "./http";

const OPPORTUNITIES = "/crm/opportunities/";
const TIMELINE = "/crm/timeline/";

export function createOpportunitiesApi(http: CrmHttp) {
  return {
    list(params?: OpportunityFilters): Promise<Paginated<OpportunityListItem>> {
      return http.getList<OpportunityListItem>(OPPORTUNITIES, { ...params });
    },

    get(id: UUID): Promise<OpportunityDetail> {
      return http.get<OpportunityDetail>(`${OPPORTUNITIES}${id}/`);
    },

    /**
     * Deal-и нав.
     *
     * Ҷавоб `OpportunityDetail`-и ПУРРА аст, на бадани навишт:
     * `InventoryViewSetMixin.create` натиҷаро бо `detail_serializer_class`
     * render мекунад. `openapi.yaml` ин ҷо `OpportunityWrite`-ро нишон
     * медиҳад — ин камбудии генератсияи схема аст, на қарордоди воқеӣ.
     */
    create(body: OpportunityCreateBody): Promise<OpportunityDetail> {
      return http.post<OpportunityDetail>(OPPORTUNITIES, body);
    },

    /**
     * Таҳрири қисман.
     *
     * `expected_version` дар БАДАН меравад (на дар сарлавҳа) ва ҳатмист —
     * `update()` онро пеш аз serializer мехонад. Барои ҳамин ин ҷо
     * `http.withVersion` истифода мешавад ва даъваткунанда наметавонад онро
     * фаромӯш кунад.
     */
    update(
      id: UUID,
      body: Omit<OpportunityUpdateBody, "expected_version">,
      expectedVersion: number
    ): Promise<OpportunityDetail> {
      return http.patch<OpportunityDetail>(
        `${OPPORTUNITIES}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * Ҳаракати марҳила.
     *
     * Марҳилаҳои хотимавӣ (`won`/`lost`/`cancelled`) аз ин ҷо дастрас НЕСТАНД:
     * сервер онҳоро бо `invalid_deal_stage_transition` рад мекунад ва
     * `details.required_action` мегӯяд, ки `mark_won`/`mark_lost` лозим аст.
     *
     * Агар марҳилаи ҳадаф талаботи иҷронашуда дошта бошад, ҷавоб
     * `missing_stage_requirements` аст ва `details.missing` рӯйхати пурраи
     * онро медиҳад.
     */
    changeStage(
      id: UUID,
      body: Omit<OpportunityChangeStageBody, "expected_version">,
      expectedVersion: number
    ): Promise<OpportunityDetail> {
      return http.post<OpportunityDetail>(
        `${OPPORTUNITIES}${id}/change-stage/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Таъини масъул — бояд узви ФАЪОЛи ҳамин ширкат бошад. */
    assign(
      id: UUID,
      body: Omit<OpportunityAssignBody, "expected_version">,
      expectedVersion: number
    ): Promise<OpportunityDetail> {
      return http.post<OpportunityDetail>(
        `${OPPORTUNITIES}${id}/assign/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Қайди бурд — `reason` ВА `external_reference` ҳатмиянд. */
    markWon(
      id: UUID,
      body: Omit<OpportunityMarkWonBody, "expected_version">,
      expectedVersion: number
    ): Promise<OpportunityDetail> {
      return http.post<OpportunityDetail>(
        `${OPPORTUNITIES}${id}/mark-won/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Қайди бохт — `reason` ВА `lost_reason` ҳатмиянд. */
    markLost(
      id: UUID,
      body: Omit<OpportunityMarkLostBody, "expected_version">,
      expectedVersion: number
    ): Promise<OpportunityDetail> {
      return http.post<OpportunityDetail>(
        `${OPPORTUNITIES}${id}/mark-lost/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * Амалҳо ва марҳилаҳои дастрас.
     *
     * Ин ЯГОНА манбаи ҳақиқат барои тугмаҳост. Дар `openapi.yaml` он
     * «No response body» дорад (`@extend_schema(responses=None)`), вале дар
     * амал `services_opportunities.allowed_actions` объекти пурраро
     * бармегардонад — ниг. `OpportunityAllowedActions`.
     */
    allowedActions(id: UUID): Promise<OpportunityAllowedActions> {
      return http.get<OpportunityAllowedActions>(`${OPPORTUNITIES}${id}/allowed-actions/`);
    },

    /** Таърихи марҳила/ҳолат/таъинот — append-only, аз нав ба кӯҳна. */
    history(
      id: UUID,
      params?: OpportunityHistoryFilters
    ): Promise<Paginated<OpportunityStageHistoryItem>> {
      return http.getList<OpportunityStageHistoryItem>(`${OPPORTUNITIES}${id}/history/`, {
        ...params,
      });
    },

    /**
     * Лентаи ЯГОНАИ рӯйдодҳои ин deal.
     *
     * ЧАРО ИН МЕТОД ДАР ҲАМИН ФАЙЛ АСТ. `/crm/timeline/` endpoint-и УМУМИИ
     * CRM аст ва ба ҳеҷ як домени `crm/*` тааллуқ надорад (файли алоҳидаи
     * `timeline.ts` дар `api-client` вуҷуд надорад). Deal бошад лентаро дар
     * саҳифаи худ талаб мекунад, ва такрори `fetch`-и хом дар саҳифа мамнӯъ
     * аст. Бинобар ин ин ҷо як воситаи ТАНГ гузошта шудааст: он ҳамеша
     * `opportunity=<id>`-ро маҷбур мекунад ва ҳеҷ филтри дигари timeline-ро
     * иваз карда наметавонад.
     *
     * Ленталар аз ҲАМАИ объектҳои марбут ҷамъ мешавад (unit_interest,
     * activity, note, showing, reservation) — ҳамон қоидаи
     * `crm/timeline.py`, ки ҳар сарчашма ба `opportunity_id` пайваст мешавад.
     */
    timeline(
      id: UUID,
      params?: Omit<TimelineFilters, "opportunity">
    ): Promise<Paginated<TimelineEvent>> {
      return http.getList<TimelineEvent>(TIMELINE, { ...params, opportunity: id });
    },
  };
}

export type OpportunitiesApi = ReturnType<typeof createOpportunitiesApi>;
