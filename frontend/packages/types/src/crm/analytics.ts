// Типҳои таҳлил-и CRM (`/crm/analytics/*`) — ҳашт ҳисоботи танҳо-хониш.
//
// Сарчашма: `apps/crm/serializers_analytics.py` ва `apps/crm/analytics_crm.py`.
// Ҳар тип аз serializer-и ВОҚЕӢ гирифта шудааст; ҳеҷ майдон «тахминӣ» нест.
//
// СЕ ҚОИДАИ ИН ФАЙЛ
// -----------------
// 1. **Пул ва ҳисса — САТР, на `number`.** Backend ҳамаи `Decimal`-ҳоро мувофиқи
//    `COERCE_DECIMAL_TO_STRING` ҳамчун сатр меорад. `Number("...")` барои
//    маблағи калон дақиқиро гум мекунад, бинобар ин ҳар маблағ `DecimalString`
//    аст ва танҳо тавассути `formatDecimal` намоиш дода мешавад.
//    * маблағ — 2 рақами баъди вергул (`"1234567.89"`);
//    * ҳисса (`*_rate`, `conversion_*`) — 0..1 бо 4 рақам (`"0.1234"` = 12,34%);
//    * рӯз/соат — 2 рақам (`"3.50"`).
// 2. **`null` маънои «маълумот нест» дорад, на «сифр».** Майдонҳои
//    `avg_*`/`average_*` ҳангоми набудани сатр `null` мешаванд — UI бояд «—»
//    нишон диҳад, на «0».
// 3. **Ҳеҷ enum-и хом.** `scope` ягона иттиҳоди пӯшидаи ин файл аст: он дар
//    serializer `ChoiceField(("own","team","company"))` мебошад ва қарордоди
//    устувори API аст. Ҳолатҳои фаъолият/намоиш (`by_status`) калидҳои
//    `Record<string, number>` мемонанд, зеро рӯйхати онҳо аз `/crm/meta/enums/`
//    меояд ва илова шудани ҳолати нав набояд типро шиканад.
//
// ФИЛТРҲО ҲАМА ЯКХЕЛА. Ҳар ҳашт endpoint АЙНАН ҳамон ҳашт параметрро мегирад
// (`AnalyticsQuerySerializer`), бинобар ин як типи филтр барои ҳама.

import type { AgentRef, DealStageRef, DecimalString, ISODateTime, UUID } from "./common";

// --- Филтрҳо -----------------------------------------------------------------
/**
 * Параметрҳои query-и ҲАР ҳашт endpoint-и таҳлил (`AnalyticsQuerySerializer`).
 *
 * ДИҚҚАТ: ин `type` аст, на `interface` — `buildQuery` параметрҳоро ҳамчун
 * `Record<string, ...>` мегирад ва TypeScript index signature-и ноошкорро танҳо
 * ба alias-и типи объект медиҳад (ҳамон қарордоди `CrmListParams`).
 *
 * Ҳама ихтиёрӣанд. Давраи пешфарз — 90 рӯзи охир, ва давраи АМАЛКУНАНДА ҳамеша
 * дар ҷавоб бармегардад, то клиент онро тахмин назанад. `date_from > date_to`
 * -> 400; ID-и бегона (аз ширкати дигар) -> 404, на рӯйхати холӣ.
 */
export type CrmAnalyticsFilters = {
  date_from?: ISODateTime;
  date_to?: ISODateTime;
  project?: UUID;
  building?: UUID;
  sales_team?: UUID;
  /** ID-и КОРБАР (масъул), на ID-и узвият. */
  assigned_to?: UUID;
  lead_source?: UUID;
  deal_stage?: UUID;
};

// --- Envelope ----------------------------------------------------------------
/**
 * Доираи маълумоте, ки сервер ВОҚЕАН дод.
 *
 * Он аз баландтарин иҷозати мавҷуда ҳисоб мешавад (`analytics_crm.resolve_scope`):
 * `crm_analytics.view_company` -> `"company"`, `crm_analytics.view_team` ->
 * `"team"`, `crm_analytics.view` -> `"own"`. UI бояд онро НИШОН диҳад: «12
 * lead» дар доираи `own` ва дар доираи `company` ду рақами тамоман гуногунанд.
 */
export type CrmAnalyticsScope = "own" | "team" | "company";

/** Майдонҳои умумии ҳар ҳашт ҷавоб: доира + давраи амалкунанда. */
export interface CrmAnalyticsEnvelope {
  scope: CrmAnalyticsScope;
  /** Оғози давраи АМАЛКУНАНДА (на он чизе, ки клиент пурсид). */
  date_from: ISODateTime;
  date_to: ISODateTime;
}

// --- SUMMARY (`GET /crm/analytics/summary/`) ----------------------------------
/**
 * Рақамҳои асосии саҳифаи асосӣ.
 *
 * ЭЗОҲИ МУҲИМ — ду навъи рақам дар ЯК ҷавоб омехта шудаанд:
 * * **давра** (ба филтри сана итоат мекунад): `new_leads`, `won_this_period`,
 *   `conversion_rate`;
 * * **snapshot** (ҳолати ҲОЗИРА, бе филтри сана): `unassigned_leads`,
 *   `hot_leads`, `overdue_followups`, `today_*`, `active_holds`,
 *   `expiring_holds`, `pipeline_value`, `weighted_pipeline_value`.
 * UI бояд инро дар tooltip шарҳ диҳад, вагарна корбар давраро иваз мекунад ва
 * тааҷҷуб мекунад, ки чаро нисфи рақамҳо ҳаракат накарданд.
 */
export interface CrmAnalyticsSummary extends CrmAnalyticsEnvelope {
  /** Lead-ҳои ДАР ДАВРА сохташуда. */
  new_leads: number;
  /** Lead-ҳои КУШОДАи бе масъул — танҳо дар доираи `company` намоён. */
  unassigned_leads: number;
  /** Lead-ҳои кушода бо `temperature = hot`. */
  hot_leads: number;
  /** Lead-ҳои кушода, ки `next_follow_up_at` гузаштааст. */
  overdue_followups: number;
  /** Фаъолиятҳои имрӯза — рӯзи минтақаи вақти ЛОИҲА, на браузер. */
  today_activities: number;
  today_showings: number;
  /** Бандҳо дар ҳолати банднигоҳдоранда (pending/active/confirmed). */
  active_holds: number;
  /** Аз онҳо — мӯҳлаташон дар 24 соати оянда. */
  expiring_holds: number;
  /** Ҷамъи `estimated_value`-и deal-ҳои OPEN. */
  pipeline_value: DecimalString;
  /** Ҳамон, вале зарб ба `probability_percent / 100`. */
  weighted_pipeline_value: DecimalString;
  /** Deal-ҳое, ки `won_at`-и онҳо дар давра аст. */
  won_this_period: number;
  /** `won_this_period / new_leads` — ҳисса 0..1; махраҷи 0 -> `"0.0000"`. */
  conversion_rate: DecimalString;
}

// --- FUNNEL (`GET /crm/analytics/funnel/`) ------------------------------------
/**
 * Тартиби ҚАДАМҲОи воронка — қарордоди устувори backend
 * (`analytics_crm.FUNNEL_STEPS`).
 *
 * Рӯйхат барои ду чиз лозим аст: тартиби намоиш ва калиди i18n
 * (`crm.analytics.funnel.step.<name>`). Худи типи `CrmFunnelStep.step` бошад
 * `string` мемонад — қадами нави backend набояд типро шиканад ва UI бояд онро
 * бо матни «номаълум» нишон диҳад, на бо коди хом.
 */
export const CRM_FUNNEL_STEPS = [
  "lead_created",
  "contacted",
  "qualified",
  "opportunity_created",
  "showing",
  "reservation",
  "ready_for_contract",
  "won",
] as const;

/** Номи қадами МАЪЛУМ (танҳо барои сохтани калиди i18n). */
export type CrmFunnelStepName = (typeof CRM_FUNNEL_STEPS)[number];

/**
 * Як қадами воронка — ҳисоб аз ҷадвалҳои ТАЪРИХ, на аз ҳолати ҷорӣ.
 *
 * ЧАРО ИН МУҲИМ АСТ: lead-и ҳоло `converted` пештар аз `contacted` ва
 * `qualified` гузаштааст ва дар ҲАР қадами гузаштааш ҳисоб мешавад. Агар дар
 * база сатри таърих набошад (масалан маълумоти намоишии `seed_sales_crm
 * --demo`), ҳамаи `count`-ҳо 0 мешаванд — ин камбудии UI НЕСТ.
 */
export interface CrmFunnelStep {
  /** Калиди мошинӣ; ниг. `CRM_FUNNEL_STEPS`. */
  step: string;
  count: number;
  /** Ҳисса аз қадами ПЕШИНА (0..1); махраҷи 0 -> `"0.0000"`. */
  conversion_from_previous: DecimalString;
  /** Ҳисса аз қадами ЯКУМ (0..1). */
  conversion_from_start: DecimalString;
  /** Фарқи миқдорӣ аз қадами пешина (метавонад манфӣ бошад — reopen). */
  drop_off: number;
  /** Миёнаи рӯзҳои гузариш; `null` = ҷуфти мувофиқ дар давра набуд. */
  avg_transition_days: DecimalString | null;
}

export interface CrmAnalyticsFunnel extends CrmAnalyticsEnvelope {
  steps: CrmFunnelStep[];
}

// --- PIPELINE (`GET /crm/analytics/pipeline/`) --------------------------------
/**
 * Метрикаи як марҳилаи ФАЪОЛи кушода.
 *
 * Марҳилаҳои хотимавӣ (`is_closed`) дар рӯйхат НЕСТАНД — deal-и кушода дар онҳо
 * буда наметавонад.
 */
export interface CrmPipelineStage {
  /** `PipelineStageRefSerializer` — айнан ҳамон шакли `DealStageRef`. */
  stage: DealStageRef;
  deal_count: number;
  total_value: DecimalString;
  /** `Sum(estimated_value * probability_percent / 100)` — ҳисоби БАЗА. */
  weighted_value: DecimalString;
  /** `null` = дар марҳила ягон deal нест. */
  average_value: DecimalString | null;
  /** Миёнаи синну соли deal, рӯз; `null` = маълумот нест. */
  average_age_days: DecimalString | null;
  /** Шумораи deal-ҳои «статсионарӣ» — таърифаш дар `stale_definition`. */
  stale_count: number;
  /** Ҷамъи deal-ҳое, ки `expected_close_date` дар давраи филтр аст. */
  expected_close_value: DecimalString;
}

export interface CrmAnalyticsPipeline extends CrmAnalyticsEnvelope {
  /** Ҳадди рӯзҳо аз `settings.CRM_STALE_DEAL_DAYS`. */
  stale_days: number;
  /**
   * Таърифи МАТНИИ stale, ки худи сервер месозад (ба тоҷикӣ).
   *
   * UI матни худро аз i18n мегирад ва инро ҳамчун манбаи ЗАХИРАВӢ нигоҳ
   * медорад: таъриф метавонад бо `stale_days`-и ширкат фарқ кунад.
   */
  stale_definition: string;
  stages: CrmPipelineStage[];
}

// --- SOURCES (`GET /crm/analytics/sources/`) ----------------------------------
/**
 * Самаранокии як манбаи lead — когорта: lead-ҳои ДАР ДАВРА сохташуда.
 *
 * Ҳамаи рақамҳо аз ҳамон як когорта меоянд (deal ва банд тавассути `lead`-и худ
 * ба манбаъ пайваст мешаванд), бинобар ин «100 lead ва 200 deal» пайдо шуда
 * наметавонад.
 */
export interface CrmSourceRow {
  /**
   * ID-и сатри луғат; `null` = lead-ҳои БЕ манбаъ.
   *
   * Сатри `null` ҳамеша дар ҷавоб ҳаст ва `code`-и он `"unknown"` мебошад.
   * Номи он аз сервер ба тоҷикӣ меояд — UI бояд ба ҷои он матни худро аз i18n
   * гирад, вагарна корбари ru/en матни бегона мебинад.
   */
  source: UUID | null;
  /** Коди сатри луғат ё `"unknown"`. */
  code: string;
  /** Номи сатри луғат (матни озоди ШИРКАТ) ё `"Номаълум"`. */
  name: string;
  lead_count: number;
  qualified_count: number;
  opportunity_count: number;
  reservation_count: number;
  won_count: number;
  /** `won_count / lead_count` (0..1); махраҷи 0 -> `"0.0000"`. */
  conversion_rate: DecimalString;
  /** Ҷамъи `estimated_value`-и deal-ҳои OPEN-и ҳамин когорта. */
  pipeline_value: DecimalString;
  /** `null` = дар когорта ягон deal нест. */
  average_deal_value: DecimalString | null;
}

export interface CrmAnalyticsSources extends CrmAnalyticsEnvelope {
  /** Ҳамаи сатрҳои луғат (аз ҷумла ғайрифаъол) + сатри `"unknown"`. */
  sources: CrmSourceRow[];
}

// --- AGENTS (`GET /crm/analytics/agents/`) ------------------------------------
/**
 * Самаранокии як agent.
 *
 * Рӯйхат маҳз доираи permission scope-и худи корбар аст: дар `own` он як сатр
 * дорад, дар `team` — аъзоёни дастаҳои корбар, дар `company` — ҳама.
 */
export interface CrmAgentRow {
  agent: AgentRef;
  assigned_leads: number;
  new_leads: number;
  qualified_leads: number;
  active_deals: number;
  pipeline_value: DecimalString;
  weighted_value: DecimalString;
  activities_completed: number;
  overdue_activities: number;
  showings_completed: number;
  reservations_created: number;
  reservations_confirmed: number;
  /** `won_in_period / assigned_leads` (0..1). */
  conversion_rate: DecimalString;
  /** Миёнаи соатҳо то аввалин тамос; `null` = маълумот нест. */
  avg_first_response_hours: DecimalString | null;
}

export interface CrmAnalyticsAgents extends CrmAnalyticsEnvelope {
  /** Тартиби детерминистӣ: ном, баъд ID. */
  agents: CrmAgentRow[];
}

// --- ACTIVITIES (`GET /crm/analytics/activities/`) ----------------------------
export interface CrmAnalyticsActivities extends CrmAnalyticsEnvelope {
  /**
   * Фаъолиятҳои ДАР ДАВРА сохташуда аз рӯи ҳолати ҶОРӢ.
   *
   * Калид — қимати enum-и `ActivityStatus` (`/crm/meta/enums/`); ҳар ҳолат
   * ҳамеша ҳаст, ҳатто бо 0. Барои ҳамин `Record<string, number>`, на union:
   * ҳолати нави backend набояд типро шиканад.
   */
  by_status: Record<string, number>;
  /** `completed_at` дар давра. */
  completed_in_period: number;
  /** SNAPSHOT: ба филтри сана итоат НАМЕКУНАД. */
  overdue_now: number;
  /** Миёнаи соати «сохтан -> анҷом»; `null` = маълумот нест. */
  avg_completion_hours: DecimalString | null;
}

// --- SHOWINGS (`GET /crm/analytics/showings/`) --------------------------------
export interface CrmAnalyticsShowings extends CrmAnalyticsEnvelope {
  /** Калид — қимати enum-и `ShowingStatus`; ҳар шаш ҳолат ҳамеша ҳаст. */
  by_status: Record<string, number>;
  /** Ҷамъи `by_status` — намоишҳои бо `scheduled_start` дар давра. */
  total_in_period: number;
  /** `no_show / total_in_period` (0..1); махраҷи 0 -> `"0.0000"`. */
  no_show_rate: DecimalString;
  /** Аз ҷадвали ТАЪРИХ: маҳз дар давра ба `completed` гузаштанд. */
  completed_in_period: number;
  /** SNAPSHOT: 7 рӯзи оянда аз ҳозира. */
  upcoming_7_days: number;
}

// --- RESERVATIONS (`GET /crm/analytics/reservations/`) ------------------------
/** Snapshot-и ҶОРӢ — БЕ филтри сана. */
export interface CrmReservationsCurrent {
  active_holds: number;
  /** Мӯҳлаташон дар 24 соати оянда. */
  expiring_soon: number;
  /** Ҷамъи `final_price_snapshot`-и бандҳои фаъол. */
  reserved_inventory_value: DecimalString;
}

/** Метрикаи ТАЪРИХИИ давраи филтр. */
export interface CrmReservationsPeriod {
  confirmed: number;
  expired: number;
  cancelled: number;
  released: number;
  /** Миёнаи соати нигоҳдорӣ; `null` = дар давра ягон банд хотима наёфт. */
  avg_hold_duration_hours: DecimalString | null;
  /** `confirmed / ҳамаи хотимаҳо` (0..1). */
  confirmation_rate: DecimalString;
  /** `expired / ҳамаи хотимаҳо` (0..1). */
  expiry_rate: DecimalString;
}

/**
 * Snapshot ва давра ҚАСДАН ҷудо гурӯҳбандӣ шудаанд.
 *
 * «3 банди фаъол» ва «5 банди дар давра тасдиқшуда» ҷавоби ду саволи гуногунанд
 * ва набояд дар як сатр омехта шаванд.
 */
export interface CrmAnalyticsReservations extends CrmAnalyticsEnvelope {
  current: CrmReservationsCurrent;
  period: CrmReservationsPeriod;
}
