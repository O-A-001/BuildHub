// Мизи кории роҳбарият ва рӯйхати «талаби амал» (Phase 10.3, §24–§27).
//
// Сарчашма: `services_dashboard.dashboard/_cards/action_required`,
// `services_engine.company_totals`.

import type { DecimalString, ISODate, UUID } from "../index";
import type { ExecutiveEnvelope, HealthStatus } from "./common";

// =============================================================================
// 1. Кортҳои боло (§24)
// =============================================================================

/**
 * Кодҳои кортҳои сарлавҳа — `services_dashboard._cards`.
 *
 * Корти домени МАНЪШУДА умуман сохта намешавад, бинобар ин UI рӯи массив
 * мегардад ва рӯйхати собитро вонамуд намекунад.
 */
export const EXECUTIVE_CARD_CODES = [
  "projects",
  "budget",
  "actual",
  "variance_percent",
  "units_sold",
  "sell_through_rate",
  "receivables_overdue",
  "tasks_overdue",
] as const;

export type ExecutiveCardCode = (typeof EXECUTIVE_CARD_CODES)[number];

/** Воҳиди корт — ҳамон луғати `KPIUnit`, вале танҳо се қимат истифода мешавад. */
export type ExecutiveCardUnit = "count" | "currency" | "percent";

export interface ExecutiveDashboardCard {
  code: ExecutiveCardCode | (string & {});
  /** ҲАМЕША сатр — ҳатто шумора (`str(totals["projects"])`). */
  value: DecimalString;
  unit: ExecutiveCardUnit | (string & {});
}

// =============================================================================
// 2. Ҷамъбасти ширкат
// =============================================================================

/**
 * `company_totals` — ҷамъи сатрҳои АЛЛАКАЙ маскшуда.
 *
 * Ҳар майдон ихтиёрист бо ҳамон сабаби `ExecutiveProjectRow`: майдоне, ки
 * дар сатрҳо нест, дар ҷамъ ҳам НЕСТ (вагарна ҷамъбаст маълумоти манъшударо
 * аз паси дар нишон медод). Ду майдон истиснои ин қоидаанд ва ҳамеша ҳастанд.
 */
export interface ExecutiveTotals {
  /** ҲАМЕША ҳаст — `totals["projects"] = len(rows)`. */
  projects: number;
  /** ҲАМЕША ҳаст — шумораи лоиҳаҳои `at_risk`-и молиявӣ. */
  projects_at_risk: number;

  budget?: DecimalString;
  current_budget?: DecimalString;
  committed?: DecimalString;
  actual?: DecimalString;
  paid?: DecimalString;
  invoiced?: DecimalString;
  outstanding?: DecimalString;
  etc?: DecimalString;
  eac?: DecimalString;
  vac?: DecimalString;
  variance_percent?: DecimalString;
  margin_percent?: DecimalString;

  inventory_value_total?: DecimalString;
  inventory_value_sold?: DecimalString;
  units_total?: number;
  units_available?: number;
  units_reserved?: number;
  units_sold?: number;
  sell_through_rate?: DecimalString;

  receivables_scheduled?: DecimalString;
  receivables_paid?: DecimalString;
  receivables_outstanding?: DecimalString;
  receivables_overdue?: DecimalString;
  receivables_overdue_items?: number;
  collection_rate?: DecimalString;

  schedule_entries_total?: number;
  schedule_entries_overdue?: number;
  milestones_total?: number;
  milestones_achieved?: number;
  milestones_missed?: number;
  milestones_on_time?: number;
  milestones_critical_open?: number;
  milestone_on_time_rate?: DecimalString;

  tasks_total?: number;
  tasks_open?: number;
  tasks_overdue?: number;
  defects_total?: number;
  defects_open?: number;
  defects_overdue?: number;
  defects_critical_open?: number;
  inspections_decided?: number;
  inspections_passed?: number;
  inspection_pass_rate?: DecimalString;

  procurement_requests_pending?: number;
  procurement_orders_overdue?: number;

  workforce_roster?: number;
  workforce_present_today?: number;
  workforce_worked_minutes?: number;
  workforce_overtime_minutes?: number;
}

/**
 * Шумораи лоиҳа аз рӯи саломатӣ — `services_health.health_counts`.
 * Ҳар чор калид ҲАМЕША ҳаст (ҳатто бо сифр), то диаграмма ҳар бор сохтори
 * дигар нагирад.
 */
export type ExecutiveHealthCounts = Record<HealthStatus, number>;

export interface ExecutiveDashboard extends ExecutiveEnvelope {
  /** Оё ҷавоб АЗ КЭШ омад (§98) — рақами кӯҳна ва рақами тоза фарқ доранд. */
  cached: boolean;
  cards: ExecutiveDashboardCard[];
  projects: number;
  health: ExecutiveHealthCounts;
  totals: ExecutiveTotals;
  /**
   * Санаи охирини сурати пешрафт дар портфел. Аз `generated_at` ФАРҚ
   * мекунад: якум «маълумот то кай нав аст», дуюм «ҷавоб кай сохта шуд».
   */
  last_refreshed: ISODate | null;
}

// =============================================================================
// 3. «Имрӯз диққати шумо лозим» (§26, §27)
// =============================================================================

/** Шиддат — `services_dashboard.SEVERITY_WEIGHTS`. */
export const EXECUTIVE_SEVERITIES = ["critical", "high", "medium", "low"] as const;

export type ExecutiveSeverity = (typeof EXECUTIVE_SEVERITIES)[number];

/** Домени таъсир — `IMPACT_WEIGHTS`. */
export const EXECUTIVE_IMPACTS = [
  "schedule",
  "cost",
  "quality",
  "customer",
  "procurement",
  "workforce",
] as const;

export type ExecutiveImpact = (typeof EXECUTIVE_IMPACTS)[number];

/** Кодҳои қоидаҳо — `ACTION_RULES[*]["code"]`, ҳамон тартиб. */
export const EXECUTIVE_ACTION_CODES = [
  "schedule.delay",
  "schedule.entries_overdue",
  "schedule.milestones_missed",
  "cost.budget_overrun",
  "quality.critical_defects",
  "quality.defects_overdue",
  "procurement.deliveries_overdue",
  "customer.receivables_overdue",
  "construction.tasks_overdue",
] as const;

export type ExecutiveActionCode = (typeof EXECUTIVE_ACTION_CODES)[number];

/**
 * Пайванди манбаъ: НАВЪ + ID, на URL. Роҳи frontend дар backend навишта
 * намешавад (қарордоди Phase 5–9) — UI худаш `executiveRoutes`-ро месозад.
 */
export interface ExecutiveSourceLink {
  type: string;
  id: UUID;
}

/**
 * Ҷузъҳои формулаи афзалият — ОШКОР, то роҳбар «чаро ин банд аввал аст?»
 * пурсида тавонад ва ҷавоби рақамӣ бигирад (§27).
 */
export interface ExecutivePriorityInputs {
  severity_weight: DecimalString;
  impact_weight: DecimalString;
  overdue_age_factor: DecimalString;
  overdue_days: number;
}

export interface ExecutiveActionItem {
  code: ExecutiveActionCode | (string & {});
  severity: ExecutiveSeverity;
  impact: ExecutiveImpact;
  count: number;
  /** Калиди i18n: `executive.action.<code>`. */
  reason_key: string;
  project_id: UUID;
  project_code: string;
  project_name: string;
  source_link: ExecutiveSourceLink;
  /** `severity_weight × impact_weight × overdue_age_factor` ҳамчун сатр. */
  priority: DecimalString;
  priority_inputs: ExecutivePriorityInputs;
}

export interface ExecutiveActionRequired extends ExecutiveEnvelope {
  count: number;
  items: ExecutiveActionItem[];
}
