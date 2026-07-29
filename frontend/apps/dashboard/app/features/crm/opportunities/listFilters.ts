"use client";

// Филтрҳои рӯйхати deal: шакли URL -> шакли API.
//
// *** ЧАРО ДУ ШАКЛИ ГУНОГУН ***
// Дар URL ҳар қимат бояд ҲАМВОР бошад (`string | number | boolean`) — маҳз
// ҳамин чизро `useQueryState` кодкунӣ ва рамзкушоӣ карда метавонад. Дар API
// бошад майдони НАФИРИСТОДАШУДА ва майдони ХОЛӢ маънои гуногун доранд:
// `?status=` ба DRF сатри холиро медиҳад ва филтр ҳеҷ сатрро намеёбад, ҳол он
// ки корбар «ҳама»-ро дар назар дошт. Барои ҳамин табдил дар ЯК ҷо ҷамъ
// шудааст ва ҳар қимати холӣ аз дархост комилан хориҷ мешавад.
//
// `stale_days` истиснои махсус дорад: `0` маънои «корбар остона нагузошт»-ро
// дорад ва он НАФИРИСТОДА мешавад — он гоҳ сервер қимати пешфарзи худро
// мегирад. Агар `0`-ро мефиристодем, остона сифр мешуд ва ҲАМАИ deal-ҳо
// «кӯҳнашуда» менамуданд.

import type { OpportunityFilters } from "@buildhub/types";
import { OPPORTUNITY_DEFAULT_ORDERING } from "./constants";

/**
 * Филтрҳо чунон ки дар URL зиндагӣ мекунанд.
 *
 * ҲАТМАН `type`, на `interface`: `buildQuery` ва `useCrmList` index signature-и
 * ноошкороро талаб мекунанд, ва `interface` онро намегирад.
 */
export type OpportunityListFilterValues = {
  search: string;
  ordering: string;
  stage: string;
  status: string;
  priority: string;
  assigned_to: string;
  sales_team: string;
  primary_project: string;
  primary_unit: string;
  contact: string;
  lead: string;
  value_min: string;
  value_max: string;
  expected_close_after: string;
  expected_close_before: string;
  stale: boolean;
  stale_days: number;
};

/**
 * Пешфарзҳо.
 *
 * Объект дар сатҳи МОДУЛ эълон шудааст (талаботи `useCrmList`): агар онро дар
 * бадани компонент месохтем, ҳар render объекти нав медод ва hook-и рӯйхат
 * ҳисоб мекард, ки пешфарзҳо иваз шуданд.
 *
 * `ordering` ҳамон пешфарзи backend аст — он гоҳ суроғаи «тоза» ва ҷавоби
 * сервер ба ҳам мувофиқанд ва дар URL сатри зиёдатӣ намемонад.
 */
export const OPPORTUNITY_LIST_DEFAULTS: OpportunityListFilterValues = {
  search: "",
  ordering: OPPORTUNITY_DEFAULT_ORDERING,
  stage: "",
  status: "",
  priority: "",
  assigned_to: "",
  sales_team: "",
  primary_project: "",
  primary_unit: "",
  contact: "",
  lead: "",
  value_min: "",
  value_max: "",
  expected_close_after: "",
  expected_close_before: "",
  stale: false,
  stale_days: 0,
};

/** Филтрҳо + саҳифа, чунон ки `useCrmList` онҳоро медиҳад. */
export type OpportunityListRequest = OpportunityListFilterValues & {
  page: number;
  page_size: number;
};

function text(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

function decimal(value: string): number | undefined {
  const trimmed = value.trim();
  if (trimmed === "") return undefined;
  const parsed = Number(trimmed);
  // Қимати нодуруст ба сервер намеравад: DRF барои он 400 медиҳад ва рӯйхат бо
  // хатои норавшан меафтод, ҳол он ки худи филтр гунаҳкор аст.
  return Number.isFinite(parsed) ? parsed : undefined;
}

/**
 * Шакли URL -> параметрҳои `GET /crm/opportunities/`.
 *
 * `overrides` барои тахтаи Kanban лозим аст: он ҳамон филтрҳоро мегирад, вале
 * `stage`-и худи сутунро маҷбур мекунад.
 */
export function toOpportunityFilters(
  params: OpportunityListRequest,
  overrides: Partial<OpportunityFilters> = {}
): OpportunityFilters {
  const filters: OpportunityFilters = {
    page: params.page,
    page_size: params.page_size,
  };

  const search = text(params.search);
  if (search !== undefined) filters.search = search;
  const ordering = text(params.ordering);
  if (ordering !== undefined) filters.ordering = ordering;

  const stage = text(params.stage);
  if (stage !== undefined) filters.stage = stage;
  const status = text(params.status);
  if (status !== undefined) filters.status = status;
  const priority = text(params.priority);
  if (priority !== undefined) filters.priority = priority;
  const assignedTo = text(params.assigned_to);
  if (assignedTo !== undefined) filters.assigned_to = assignedTo;
  const team = text(params.sales_team);
  if (team !== undefined) filters.sales_team = team;
  const project = text(params.primary_project);
  if (project !== undefined) filters.primary_project = project;
  const unit = text(params.primary_unit);
  if (unit !== undefined) filters.primary_unit = unit;
  const contact = text(params.contact);
  if (contact !== undefined) filters.contact = contact;
  const lead = text(params.lead);
  if (lead !== undefined) filters.lead = lead;

  const valueMin = decimal(params.value_min);
  if (valueMin !== undefined) filters.value_min = valueMin;
  const valueMax = decimal(params.value_max);
  if (valueMax !== undefined) filters.value_max = valueMax;

  const closeAfter = text(params.expected_close_after);
  if (closeAfter !== undefined) filters.expected_close_after = closeAfter;
  const closeBefore = text(params.expected_close_before);
  if (closeBefore !== undefined) filters.expected_close_before = closeBefore;

  if (params.stale) {
    filters.stale = true;
    // Остона танҳо ҳамроҳи худи филтр маъно дорад: ба танҳоӣ он `filter_noop`
    // аст ва ҳеҷ чизро тағйир намедиҳад.
    if (params.stale_days > 0) filters.stale_days = params.stale_days;
  }

  return { ...filters, ...overrides };
}
