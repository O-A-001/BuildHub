// Сатри лоиҳа, саломатӣ, тафсилот ва муқоиса (Phase 10.3).
//
// Сарчашма: `services_engine._build_rows` + `_mask_row` (сатр),
// `services_health.project_health` (саломатӣ),
// `services_dashboard.project_list/project_detail/projects_compare`.
//
// *** ЧАРО ҚАРИБ ҲАМАИ МАЙДОНҲО `?` ДОРАНД ***
// `_mask_row` майдонҳои домени манъшударо аз сатр БЕРУН мекунад. Ин ҷо
// «ихтиёрӣ» маънои «шояд шумо ҳақ надоред»-ро дорад, на «шояд холӣ бошад».
// Аз ин рӯ UI ҲАМЕША `"vac" in row` менависад ва ҲЕҶ ГОҲ `row.vac != null`:
// дуюмаш «сифр»-ро бо «манъ» омехта мекунад ва корти холии молиявиро ба
// корбари бе `executive.view_financial` нишон медод.

import type { DecimalString, ISODate, UUID } from "../index";
import type {
  DimensionCode,
  DimensionStatus,
  ExecutiveEnvelope,
  HealthStatus,
} from "./common";
// Банди «талаби амал» ҳам дар мизи корӣ ва ҳам дар тафсилоти як лоиҳа
// меояд, бинобар ин тип дар `./dashboard` эълон мешавад ва ин ҷо ТАНҲО
// `import type` мешавад (вобастагии иҷроӣ нест — ҳеҷ ҳалқаи runtime).
import type { ExecutiveActionItem } from "./dashboard";

// =============================================================================
// 1. Саломатӣ
// =============================================================================

/**
 * Як ченаки саломатӣ (`services_health._dimension`).
 *
 * *** ҲЕҶ SCORE-И BLACK-BOX (§29) ***
 * Ҳар ченак ҶАЗОи худро (`points`) ва САБАБИ мошинии худро (`reason_key`)
 * дорад. UI ҳатман ҳарду-ро нишон медиҳад: рақами бе сабаб қарор намесозад.
 *
 * `detail` луғати ОЗОД аст ва аз ченак ба ченак фарқ мекунад (рӯзи қафомонӣ,
 * таносуби VAC, шумораи нуқс…). Он барои шарҳ аст, на барои ҳисоб.
 */
export interface ExecutiveHealthDimension {
  code: DimensionCode;
  status: DimensionStatus;
  /** Ҷазо: `good`/`unknown` = 0, `warning` = 1, `critical` = 3. */
  points: number;
  /** Калиди i18n: `executive.health.<code>.<reason>`. */
  reason_key: string;
  detail: Record<string, unknown>;
}

/**
 * Бекоркунии ДАСТӢ (§138) — ҳолати ҳисобшуда ҲЕҶ ГОҲ бознависӣ намешавад:
 * `system_status` дар паҳлӯи он мемонад.
 */
export interface ExecutiveHealthOverrideEcho {
  manual_status: HealthStatus;
  reason: string;
  expires_at: string | null;
  set_by: UUID | null;
}

export interface ExecutiveProjectHealth {
  /** Ҳолати НАМОИШӢ: бекоркунии дастӣ, агар бошад; вагарна ҳисобшуда. */
  status: HealthStatus;
  /** Ҳолати ҲИСОБШУДА — ҳамеша ҳаст ва ҳеҷ гоҳ пинҳон намешавад. */
  system_status: HealthStatus;
  /** ҶАМЪИ ҷазо (0 = беҳтарин). Рейтинги 0–100 НЕСТ. */
  score: number;
  /** Ченакҳои `critical`-и ҳукмбарор (`schedule`/`cost`/`quality`). */
  blocking_dimensions: DimensionCode[];
  dimensions: ExecutiveHealthDimension[];
  override: ExecutiveHealthOverrideEcho | null;
}

// =============================================================================
// 2. Сатри лоиҳа
// =============================================================================

/** Майдонҳои ҲАМЕША намоён (`_ROW_ALWAYS_VISIBLE`). */
export interface ExecutiveProjectIdentity {
  project_id: UUID;
  project_code: string;
  project_name: string;
  project_status: string;
}

/** Блоки `executive.view_financial` — `FINANCIAL_ROW_FIELDS`. */
export interface ExecutiveFinanceFields {
  currency?: string;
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
  at_risk?: boolean;
}

/** Блоки `executive.view_operations` — пешрафт, ҷадвал, сифат, таъминот. */
export interface ExecutiveOperationsFields {
  progress_planned?: DecimalString;
  progress_actual?: DecimalString;
  progress_variance?: DecimalString;
  /** `null` = ягон сурати пешрафт нест (лоиҳаи нав). */
  progress_as_of?: ISODate | null;
  schedule_delay_days?: number;
  progress_at_risk?: boolean;
  progress_stale?: boolean;

  schedule_entries_total?: number;
  schedule_entries_overdue?: number;
  milestones_total?: number;
  milestones_achieved?: number;
  milestones_missed?: number;
  milestones_on_time?: number;
  milestones_critical_open?: number;
  /** Каср 0..1 бо чор рақам (`_rate`), на фоиз. */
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
  /** Каср 0..1 (`_rate`). */
  inspection_pass_rate?: DecimalString;

  procurement_requests_pending?: number;
  procurement_orders_overdue?: number;
}

/** Блоки `executive.view_sales` — фонди объектҳо. */
export interface ExecutiveSalesFields {
  units_total?: number;
  units_available?: number;
  units_reserved?: number;
  units_sold?: number;
  /** Фоиз 0..100 (`_percent`). */
  sell_through_rate?: DecimalString;
  inventory_value_total?: DecimalString;
  inventory_value_sold?: DecimalString;
}

/** Блоки `executive.view_workforce`. */
export interface ExecutiveWorkforceFields {
  workforce_roster?: number;
  workforce_present_today?: number;
  workforce_worked_minutes?: number;
  workforce_overtime_minutes?: number;
}

/** Блоки `executive.view_customers` — қарзи харидорон. */
export interface ExecutiveCustomerFields {
  receivables_scheduled?: DecimalString;
  receivables_paid?: DecimalString;
  receivables_outstanding?: DecimalString;
  receivables_overdue?: DecimalString;
  receivables_overdue_items?: number;
  /** Фоиз 0..100 (`_percent`). */
  collection_rate?: DecimalString;
}

/**
 * Як сатри лоиҳа пас аз маскаи иҷозат.
 *
 * Ҳамаи блокҳои домен якҷоя — вале ҳар майдони онҳо ихтиёрист, зеро набори
 * калидҳо ба иҷозати дархосткунанда вобаста аст (§107).
 */
export interface ExecutiveProjectRow
  extends ExecutiveProjectIdentity,
    ExecutiveFinanceFields,
    ExecutiveOperationsFields,
    ExecutiveSalesFields,
    ExecutiveWorkforceFields,
    ExecutiveCustomerFields {
  // Майдони ХУДӢ надорад — тамоми мазмун аз блокҳои домен меояд. Бадани
  // ошкоро (`{ }` дар ду сатр) ҚАСДАН нигоҳ дошта мешавад: тести қарордод
  // баданро то аввалин `\n}` мебурад ва `{}`-и якхатта онро ба интерфейси
  // ҳамсоя мебурд.
}

/** Сатри рӯйхат (`project_list`) — ҳамон сатр + саломатии он. */
export interface ExecutiveProjectListRow extends ExecutiveProjectRow {
  health: ExecutiveProjectHealth;
}

export interface ExecutiveProjectListResponse extends ExecutiveEnvelope {
  count: number;
  projects: ExecutiveProjectListRow[];
}

// =============================================================================
// 3. Тафсилоти лоиҳа (§129, §130)
// =============================================================================

/** Номҳои бахшҳо — калидҳои `services_dashboard._SECTION_FIELDS`. */
export const EXECUTIVE_SECTION_CODES = [
  "finance",
  "progress",
  "schedule",
  "quality",
  "procurement",
  "sales",
  "workforce",
  "customers",
] as const;

export type ExecutiveSectionCode = (typeof EXECUTIVE_SECTION_CODES)[number];

/**
 * Бахшҳои тафсилот. Бахши МАНЪШУДА ё ХОЛӢ умуман КАЛИДИ худро надорад —
 * `_sections()` блоки холиро намегузорад. UI бояд рӯи `Object.entries`
 * гардад, на рӯи рӯйхати собит.
 */
export type ExecutiveProjectSections = Partial<
  Record<ExecutiveSectionCode, Record<string, unknown>>
>;

/** Шиносаи лоиҳа дар ҷавоби тафсилот. */
export interface ExecutiveProjectRef {
  id: UUID;
  code: string;
  name: string;
  status: string;
}

export interface ExecutiveProjectDetail extends ExecutiveEnvelope {
  project: ExecutiveProjectRef;
  health: ExecutiveProjectHealth;
  sections: ExecutiveProjectSections;
  action_required: ExecutiveActionItem[];
}

// =============================================================================
// 4. Муқоиса (§22)
// =============================================================================

/**
 * Як сатри ҷадвали муқоиса.
 *
 * `values` калидҳои худро аз `columns` мегирад — ҳарду аз ҲАМОН сатри
 * маскшуда сохта мешаванд, бинобар ин рӯйхат ҳеҷ гоҳ майдони манъшуда
 * надорад.
 */
export interface ExecutiveCompareRow {
  project_id: UUID;
  project_code: string;
  project_name: string;
  health: HealthStatus;
  values: Record<string, unknown>;
}

export interface ExecutiveCompareResponse extends ExecutiveEnvelope {
  /** Сутунҳо аз калидҳои сатри АВВАЛ (бе префикси `project_`). */
  columns: string[];
  projects: ExecutiveCompareRow[];
}

export interface ExecutiveCompareParams {
  /** ID-ҳо бо вергул; 2..10 адад, вагарна 422. */
  ids: string;
}
