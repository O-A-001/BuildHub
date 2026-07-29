// Қарордоди саҳифаҳои lead: маршрутҳо, иҷозатҳо ва филтрҳо.
//
// Ҳеҷ матн ва ҳеҷ enum ин ҷо нест. Рӯйхати ҳолатҳо аз `/crm/meta/enums/` меояд,
// рӯйхати гузаришҳо — аз `allowed-actions`.

import type { LeadFilters } from "@buildhub/types";
import { isoDayEnd, isoDayStart, textParam } from "../contacts/constants";

/** Кодҳои иҷозат аз `LeadViewSet.required_permissions`. */
export const LEAD_PERMISSIONS = {
  view: "crm_lead.view",
  create: "crm_lead.create",
  update: "crm_lead.update",
  changeStatus: "crm_lead.change_status",
  assign: "crm_lead.assign",
  reopen: "crm_lead.reopen",
} as const;

/**
 * Кодҳои амали `allowed-actions` (`services_leads.allowed_actions`).
 *
 * Ин рӯйхат ҲАМА амалҳои маълумро номбар мекунад; кадомашон дастрасанд — танҳо
 * сервер мегӯяд. Константа барои он ҳаст, ки сатри хом дар ҷойҳои гуногун
 * такрор нашавад ва хатои имло ҳангоми компилятсия дида шавад.
 */
export const LEAD_ACTIONS = {
  view: "view",
  update: "update",
  assign: "assign",
  convert: "convert",
  reopen: "reopen",
} as const;

/** Маршрутҳои бахши lead-ҳо. */
export const leadRoutes = {
  list: "/crm/leads",
  create: "/crm/leads/new",
  detail: (id: string) => `/crm/leads/${id}`,
  edit: (id: string) => `/crm/leads/${id}/edit`,
  timeline: (id: string) => `/crm/leads/${id}/timeline`,
  /** Саҳифаи интихоби объект ба домени дигар тааллуқ дорад. */
  matching: (id: string) => `/crm/leads/${id}/matching`,
} as const;

/** Филтрҳои саҳифаи рӯйхат — ҳамааш сатр (ниг. `ContactFilterValues`). */
export type LeadFilterValues = {
  search: string;
  status: string;
  source: string;
  assigned_to: string;
  team: string;
  priority: string;
  temperature: string;
  preferred_project: string;
  purchase_timeline: string;
  financing_type: string;
  budget_min: string;
  budget_max: string;
  next_follow_up_after: string;
  next_follow_up_before: string;
  created_after: string;
  created_before: string;
  ordering: string;
};

export const LEAD_FILTER_DEFAULTS: LeadFilterValues = {
  search: "",
  status: "",
  source: "",
  assigned_to: "",
  team: "",
  priority: "",
  temperature: "",
  preferred_project: "",
  purchase_timeline: "",
  financing_type: "",
  budget_min: "",
  budget_max: "",
  next_follow_up_after: "",
  next_follow_up_before: "",
  created_after: "",
  created_before: "",
  ordering: "",
};

/**
 * Рақами мусбат ё `undefined`.
 *
 * Сатри нодуруст ба сервер НАМЕРАВАД: `NumberFilter` онро бо 400 рад мекунад ва
 * тамоми рӯйхат хато мешуд — ҳол он ки корбар ҳамагӣ ҳанӯз рақамро тамом
 * накардааст.
 */
export function numberParam(raw: string): number | undefined {
  const trimmed = raw.trim().replace(",", ".");
  if (trimmed === "" || !/^\d+(\.\d+)?$/.test(trimmed)) return undefined;
  return Number(trimmed);
}

/**
 * Филтрҳои URL -> параметрҳои `GET /crm/leads/`.
 *
 * Ҳар калид маҳз ҳамонест, ки `LeadFilter`-и backend қабул мекунад.
 */
export function toLeadFilters(
  values: LeadFilterValues & { page: number; page_size: number }
): LeadFilters {
  const filters: LeadFilters = { page: values.page, page_size: values.page_size };

  const search = textParam(values.search);
  if (search !== undefined) filters.search = search;
  const ordering = textParam(values.ordering);
  if (ordering !== undefined) filters.ordering = ordering;

  const status = textParam(values.status);
  if (status !== undefined) filters.status = status;
  const source = textParam(values.source);
  if (source !== undefined) filters.source = source;
  const assignedTo = textParam(values.assigned_to);
  if (assignedTo !== undefined) filters.assigned_to = assignedTo;
  const team = textParam(values.team);
  if (team !== undefined) filters.team = team;
  const priority = textParam(values.priority);
  if (priority !== undefined) filters.priority = priority;
  const temperature = textParam(values.temperature);
  if (temperature !== undefined) filters.temperature = temperature;
  const project = textParam(values.preferred_project);
  if (project !== undefined) filters.preferred_project = project;
  const timeline = textParam(values.purchase_timeline);
  if (timeline !== undefined) filters.purchase_timeline = timeline;
  const financing = textParam(values.financing_type);
  if (financing !== undefined) filters.financing_type = financing;

  const budgetMin = numberParam(values.budget_min);
  if (budgetMin !== undefined) filters.budget_min = budgetMin;
  const budgetMax = numberParam(values.budget_max);
  if (budgetMax !== undefined) filters.budget_max = budgetMax;

  const followUpAfter = isoDayStart(values.next_follow_up_after);
  if (followUpAfter !== undefined) filters.next_follow_up_after = followUpAfter;
  const followUpBefore = isoDayEnd(values.next_follow_up_before);
  if (followUpBefore !== undefined) filters.next_follow_up_before = followUpBefore;

  const createdAfter = isoDayStart(values.created_after);
  if (createdAfter !== undefined) filters.created_after = createdAfter;
  const createdBefore = isoDayEnd(values.created_before);
  if (createdBefore !== undefined) filters.created_before = createdBefore;

  return filters;
}
