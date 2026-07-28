// Филтрҳои таҳлил: ҳолати URL -> параметрҳои API.
//
// ЧАРО ҲОЛАТ ҲАМА САТР АСТ. Он дар query string зиндагӣ мекунад
// (`useQueryState`), ва он ҷо ҳама чиз ба ҳар ҳол сатр аст. Табдил ба
// `CrmAnalyticsFilters` ЯК ҷо иҷро мешавад — маҳз ин файл — то саҳифаи асосӣ ва
// саҳифаи таҳлил айнан ҳамон қоидаро дошта бошанд.
//
// ЧАРО САНА `YYYY-MM-DD` АСТ, ВАЛЕ БА СЕРВЕР `date-time` МЕРАВАД. Корбар рӯзро
// интихоб мекунад (`<input type="date">`), backend бошад `DateTimeField`-и
// ҲАРДУ марз ДОХИЛ (`gte`/`lte`) мегирад. Агар рӯзро ҳамон тавр мефиристодем,
// «то 5-ум» маънои «то 5-ум соати 00:00» мегирифт ва тамоми рӯзи 5-ум аз ҳисоб
// меафтод. Барои ҳамин: `date_from` -> оғози рӯз, `date_to` -> ОХИРИ рӯз.
//
// Марзҳо дар минтақаи вақти БРАУЗЕР сохта мешаванд (`new Date(y, m, d)`), зеро
// маҳз ҳамон рӯзро корбар дар тақвим мебинад. Сервер бошад рӯзи «имрӯз»-и
// snapshot-ҳоро дар минтақаи вақти ЛОИҲА мешуморад — ин фарқ дар UI бо
// огоҳии `crm.analytics.timezoneNotice` ошкоро гуфта мешавад, на пинҳон.

import type { CrmAnalyticsFilters } from "@buildhub/types";

/**
 * Ҳолати филтрҳо дар URL.
 *
 * Номи ҳар калид АЙНАН номи параметри backend аст — ҳамин тавр суроға
 * худтавзеҳ мемонад ва табдил ба як ҳалқа кӯтоҳ мешавад.
 */
export type AnalyticsFilterState = {
  /** `YYYY-MM-DD` ё сатри холӣ. */
  date_from: string;
  date_to: string;
  project: string;
  building: string;
  sales_team: string;
  assigned_to: string;
  lead_source: string;
  deal_stage: string;
};

/**
 * Пешфарзҳо — ҳама холӣ.
 *
 * Объект дар сатҳи модул эълон шудааст (талаботи `useQueryState`): қимати
 * баробари пешфарз аз URL ҳазф мешавад, бинобар ин суроғаи бе филтр тоза аст.
 */
export const ANALYTICS_FILTER_DEFAULTS: AnalyticsFilterState = {
  date_from: "",
  date_to: "",
  project: "",
  building: "",
  sales_team: "",
  assigned_to: "",
  lead_source: "",
  deal_stage: "",
};

/** Тартиби устувори калидҳо — барои ҳисоб ва тест. */
export const ANALYTICS_FILTER_KEYS = Object.keys(
  ANALYTICS_FILTER_DEFAULTS
) as (keyof AnalyticsFilterState)[];

/** `YYYY-MM-DD` -> се рақам; шакли нодуруст -> `null`. */
function parseDayParts(day: string): { year: number; month: number; date: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day.trim());
  if (match === null) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const date = Number(match[3]);
  if (month < 1 || month > 12 || date < 1 || date > 31) return null;
  const candidate = new Date(year, month - 1, date);
  // `new Date(2026, 1, 31)` хомӯшона ба 3 март меафтад — санаи нобударо рад
  // мекунем, вагарна корбар давраи дигарро мегирифт.
  if (candidate.getFullYear() !== year || candidate.getMonth() !== month - 1) return null;
  if (candidate.getDate() !== date) return null;
  return { year, month, date };
}

/** Оғози рӯз дар минтақаи вақти браузер ҳамчун ISO; шакли нодуруст -> `null`. */
export function dayStartIso(day: string): string | null {
  const parts = parseDayParts(day);
  if (parts === null) return null;
  return new Date(parts.year, parts.month - 1, parts.date, 0, 0, 0, 0).toISOString();
}

/** ОХИРИ рӯз (23:59:59.999) дар минтақаи вақти браузер ҳамчун ISO. */
export function dayEndIso(day: string): string | null {
  const parts = parseDayParts(day);
  if (parts === null) return null;
  return new Date(parts.year, parts.month - 1, parts.date, 23, 59, 59, 999).toISOString();
}

/**
 * Оё доираи сана дуруст аст?
 *
 * Танҳо муқоисаи сатрӣ кофист: формати `YYYY-MM-DD` лексикографӣ ҳамон тартиби
 * хронологиро дорад. Марзи холӣ ҳамеша дуруст аст.
 */
export function isValidRange(state: AnalyticsFilterState): boolean {
  if (state.date_from === "" || state.date_to === "") return true;
  if (parseDayParts(state.date_from) === null) return true;
  if (parseDayParts(state.date_to) === null) return true;
  return state.date_from <= state.date_to;
}

/**
 * Ҳолати URL -> параметрҳои API.
 *
 * Калиди холӣ умуман фиристода намешавад: `?project=` барои backend қимати
 * нодуруст аст ва 400 медиҳад. Санаи нодуруст низ партофта мешавад — беҳтар аст
 * ки давраи пешфарзи сервер кор кунад, назар ба он ки саҳифа бо хатои 400
 * биафтад.
 *
 * Агар доираи сана баръакс бошад, сана УМУМАН фиристода намешавад: ин ҳолати
 * гузаранда ҳангоми таҳрири майдон аст ва набояд ҳар пахши тугмаи клавиатура
 * 400 гирад. UI дар ҳамин лаҳза огоҳии `dateRangeInvalid`-ро нишон медиҳад.
 */
export function toAnalyticsParams(state: AnalyticsFilterState): CrmAnalyticsFilters {
  const params: CrmAnalyticsFilters = {};

  if (isValidRange(state)) {
    const from = dayStartIso(state.date_from);
    const to = dayEndIso(state.date_to);
    if (from !== null) params.date_from = from;
    if (to !== null) params.date_to = to;
  }

  if (state.project !== "") params.project = state.project;
  if (state.building !== "") params.building = state.building;
  if (state.sales_team !== "") params.sales_team = state.sales_team;
  if (state.assigned_to !== "") params.assigned_to = state.assigned_to;
  if (state.lead_source !== "") params.lead_source = state.lead_source;
  if (state.deal_stage !== "") params.deal_stage = state.deal_stage;

  return params;
}

/** Шумораи филтрҳои ФАЪОЛ — барои нишонаи паҳлӯи `<summary>`. */
export function activeFilterCount(state: AnalyticsFilterState): number {
  return ANALYTICS_FILTER_KEYS.filter((key) => state[key] !== "").length;
}

/**
 * Калиди устувори кэш барои `useCrmQuery`.
 *
 * `JSON.stringify`-и худи объект ба тартиби эълони калидҳо вобаста аст; ин ҷо
 * тартиб СОБИТ аст, бинобар ин ду ҳолати якхела ҳамеша як калид медиҳанд ва
 * дархости беҳуда такрор намешавад.
 */
export function filterKey(state: AnalyticsFilterState): string {
  return ANALYTICS_FILTER_KEYS.map((key) => `${key}=${state[key]}`).join("&");
}
