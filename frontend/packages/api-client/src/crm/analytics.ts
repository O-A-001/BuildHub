// API-и analytics-и CRM — ҳашт ҳисоботи танҳо-хониш.
// Конвенсияи ҳатмӣ дар `./http` ҳуҷҷатнок шудааст.
//
// СЕ ХУСУСИЯТИ ИН ДОМЕН
// ---------------------
// 1. **Ҳама танҳо `GET`.** Ҳеҷ mutation нест, бинобар ин `expected_version` дар
//    ин файл вуҷуд надорад ва ҳеҷ гоҳ пайдо намешавад.
// 2. **Як типи филтр барои ҳашт роҳ.** Ҳар ҳашт endpoint АЙНАН ҳамон
//    `AnalyticsQuerySerializer`-ро мегиранд, бинобар ин `CrmAnalyticsFilters`
//    дар ҳама ҷо як аст — ҳеҷ типи «махсуси як endpoint» сохта намешавад.
// 3. **`http.get`, на `http.getList`.** Ҷавобҳо саҳифабандӣ НАДОРАНД: онҳо як
//    объекти ҷамъбастӣ мебошанд, на рӯйхат. Ягона истисно `timeline` аст (ниг.
//    поён) — он воқеан `Paginated` аст.
//
// ФИЛТР ҲАМЕША БО SPREAD (`{ ...params }`). `CrmAnalyticsFilters` alias-и типи
// объект аст ва index signature-и ноошкор мегирад, вале spread-и ошкоро
// қарордоди умумии ҳамаи домен-ҳои CRM аст — онро вайрон накунед.

import type {
  CrmAnalyticsActivities,
  CrmAnalyticsAgents,
  CrmAnalyticsFilters,
  CrmAnalyticsFunnel,
  CrmAnalyticsPipeline,
  CrmAnalyticsReservations,
  CrmAnalyticsShowings,
  CrmAnalyticsSources,
  CrmAnalyticsSummary,
  Paginated,
  TimelineEvent,
  TimelineFilters,
} from "@buildhub/types";
import type { CrmHttp } from "./http";

const BASE = "/crm/analytics/";

export function createAnalyticsApi(http: CrmHttp) {
  return {
    /** Рақамҳои асосии саҳифаи асосӣ (давра + snapshot дар як ҷавоб). */
    summary(params?: CrmAnalyticsFilters): Promise<CrmAnalyticsSummary> {
      return http.get<CrmAnalyticsSummary>(`${BASE}summary/`, { ...params });
    },

    /**
     * Воронкаи фурӯш — ПУРРА аз ҷадвалҳои таърих.
     *
     * Агар база сатри таърих надошта бошад, ҳамаи `count`-ҳо 0 мешаванд ва ин
     * ҷавоби ДУРУСТ аст, на хато.
     */
    funnel(params?: CrmAnalyticsFilters): Promise<CrmAnalyticsFunnel> {
      return http.get<CrmAnalyticsFunnel>(`${BASE}funnel/`, { ...params });
    },

    /** Қубур аз рӯи марҳилаҳои кушода; таърифи `stale` дар худи ҷавоб аст. */
    pipeline(params?: CrmAnalyticsFilters): Promise<CrmAnalyticsPipeline> {
      return http.get<CrmAnalyticsPipeline>(`${BASE}pipeline/`, { ...params });
    },

    /** Самаранокии манбаъҳо; lead-и бе манбаъ дар сатри `code="unknown"`. */
    sources(params?: CrmAnalyticsFilters): Promise<CrmAnalyticsSources> {
      return http.get<CrmAnalyticsSources>(`${BASE}sources/`, { ...params });
    },

    /** Самаранокии agent-ҳо дар доираи permission scope-и худи корбар. */
    agents(params?: CrmAnalyticsFilters): Promise<CrmAnalyticsAgents> {
      return http.get<CrmAnalyticsAgents>(`${BASE}agents/`, { ...params });
    },

    /** Фаъолиятҳо: тақсимот, анҷомшуда ва `overdue_now` (snapshot). */
    activities(params?: CrmAnalyticsFilters): Promise<CrmAnalyticsActivities> {
      return http.get<CrmAnalyticsActivities>(`${BASE}activities/`, { ...params });
    },

    /** Намоишҳо: ҳолат, `no_show_rate` ва `upcoming_7_days` (snapshot). */
    showings(params?: CrmAnalyticsFilters): Promise<CrmAnalyticsShowings> {
      return http.get<CrmAnalyticsShowings>(`${BASE}showings/`, { ...params });
    },

    /** Бандҳо: `current` (snapshot) ва `period` (таърихӣ) — ҷудо. */
    reservations(params?: CrmAnalyticsFilters): Promise<CrmAnalyticsReservations> {
      return http.get<CrmAnalyticsReservations>(`${BASE}reservations/`, { ...params });
    },

    /**
     * Лентаи ягонаи рӯйдодҳо — `GET /crm/timeline/`.
     *
     * *** ЧАРО ИН МЕТОД МАҲЗ ИН ҶОСТ ***
     * `/crm/timeline/` ба ҳеҷ як домени CRM тааллуқ надорад: он рӯйдодҳои
     * контакт, lead, deal, фаъолият, намоиш ва бандро дар ЯК лента ҷамъ
     * мекунад. Дар `createCrmApi` калиди `timeline` вуҷуд надорад ва он файл ба
     * ҳеҷ агенти домен тааллуқ надорад, бинобар ин widget-и «рӯйдодҳои
     * охирин»-и саҳифаи асосӣ бе ҷои ворид мемонд. То он даме ки домени
     * ҷудогонаи `timeline` сохта шавад, метод ин ҷо зиндагӣ мекунад — иҷозати
     * он (`crm_contact.view` Ё `crm_lead.view`, ниг. `timeline.VIEW_PERMISSIONS`)
     * бо иҷозати analytics ФАРҚ мекунад, бинобар ин саҳифа онро ҷудо санҷида
     * мегирад.
     *
     * Ин ягона методи домен аст, ки `getList` мегирад: ҷавоби он воқеан
     * саҳифабандишуда аст.
     */
    timeline(params?: TimelineFilters): Promise<Paginated<TimelineEvent>> {
      return http.getList<TimelineEvent>("/crm/timeline/", { ...params });
    },
  };
}

export type AnalyticsApi = ReturnType<typeof createAnalyticsApi>;
