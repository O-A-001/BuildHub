// Бахшҳои аналитикии мизи корӣ (Phase 10.7 + 10.8 — §32, §33, §70, §71, §73, §95).
//
// Сарчашмаи ҳақиқат: `backend/apps/executive/services_sections.py` ва
// `views_sections.py`. Ҳашт роҳи ҶУДО, ҳар кадом иҷозати ХУДРО дорад ва ҳар
// ҷавоб ҳамон ЯК лифофа (`section`, `generated_at`, `period`, `cached`,
// `filters`) мебарад.
//
// *** ДУ ШАКЛИ «МАЙДОН НЕСТ» — ОНҲО ЯКХЕЛА НЕСТАНД ***
//
// 1. `field?:` — маскаи §107: домени манъшуда УМУМАН калид намегирад
//    (`services_engine._mask_row`). UI бо `"eac" in block` месанҷад.
// 2. `{ available: false, reason_key }` — блоки томи ХОНДАНОШАВАНДА: сервиси
//    домен рӯйхати лоиҳаҳоро қабул намекунад ва рақами ДУРУСТ вуҷуд надорад
//    (§ docstring-и `services_sections`). Ин ХАТО нест ва ҳолати «холӣ» низ
//    нест — UI бояд сабабро бо матни фаҳмо бигӯяд.
//
// Барои ҳамин ҳар блоки шартӣ ҳамчун union бо `available` эълон мешавад:
// TypeScript худаш маҷбур мекунад, ки саҳифа пеш аз хондани рақам шохаро
// ҷудо кунад.

import type { DecimalString, ISODate, ISODateTime, UUID } from "../index";
import type { ExecutivePeriod, ExecutivePeriodEcho } from "./common";
import type {
  ExecutiveCustomerFields,
  ExecutiveFinanceFields,
  ExecutiveOperationsFields,
  ExecutiveSalesFields,
  ExecutiveWorkforceFields,
} from "./project";

// =============================================================================
// 1. Лифофа ва блокҳои умумӣ
// =============================================================================

/**
 * Ҳашт бахши аналитикӣ — калидҳои `services_sections.SECTION_PERMISSIONS`.
 *
 * Ном `ExecutiveAnalyticsSection` аст, на `ExecutiveSection`: `./project`
 * аллакай `ExecutiveSectionCode`-и ДИГАР дорад (бахшҳои тафсилоти як лоиҳа,
 * `services_dashboard._SECTION_FIELDS`). Ду мафҳум ва ду рӯйхати гуногун —
 * як ном барои ҳарду доми хомӯш месохт.
 */
export const EXECUTIVE_ANALYTICS_SECTIONS = [
  "sales",
  "finance",
  "construction",
  "procurement",
  "warehouse",
  "workforce",
  "quality",
  "customers",
] as const;

export type ExecutiveAnalyticsSection = (typeof EXECUTIVE_ANALYTICS_SECTIONS)[number];

/** Бахш -> иҷозате, ки онро мекушояд (`SECTION_PERMISSIONS`). */
export const EXECUTIVE_ANALYTICS_SECTION_PERMISSIONS: Readonly<
  Record<ExecutiveAnalyticsSection, string>
> = {
  sales: "executive.view_sales",
  finance: "executive.view_financial",
  construction: "executive.view_operations",
  procurement: "executive.view_operations",
  warehouse: "executive.view_operations",
  workforce: "executive.view_workforce",
  quality: "executive.view_operations",
  customers: "executive.view_customers",
};

/** Марзи «фонди пиршуда» (`DEFAULT_INVENTORY_AGING_DAYS`/`MAX_…`). */
export const EXECUTIVE_AGING_DAYS_DEFAULT = 90;
export const EXECUTIVE_AGING_DAYS_MAX = 1095;
export const EXECUTIVE_AGING_DAYS_MIN = 1;

/** Сатилҳои пиршавӣ (`INVENTORY_AGING_BUCKETS`) — марзҳои БОЛОӢ бо рӯз. */
export const EXECUTIVE_AGING_BUCKETS = [30, 60, 90, 180] as const;

/** Ҳадди рӯйхати таъминкунандагони дермон (`LATE_SUPPLIER_LIMIT`). */
export const EXECUTIVE_LATE_SUPPLIER_LIMIT = 5;

/** Сабаби набудани блок — `services_sections.REASON_SCOPE_NOT_EXPRESSIBLE`. */
export const EXECUTIVE_SECTION_SCOPE_REASON_KEY =
  "executive.section.scope_not_expressible";

/** Сабаби дуюм — блоки молиявии бе `executive.view_customers`. */
export const EXECUTIVE_SECTION_PERMISSION_REASON_KEY =
  "executive.section.permission_required";

/** Филтрҳои такроршуда (`_envelope`). */
export interface ExecutiveSectionFilters {
  project: UUID | null;
  portfolio: UUID | null;
  period: ExecutivePeriod;
}

/** Лифофаи ЯГОНАи ҳашт бахш (`_envelope`). */
export interface ExecutiveSectionEnvelope {
  section: ExecutiveAnalyticsSection;
  generated_at: ISODateTime;
  period: ExecutivePeriodEcho;
  /** `true` = ҷавоб аз кэши сервер омад (§98). */
  cached: boolean;
  filters: ExecutiveSectionFilters;
}

/**
 * Блоке, ки барои scope-и ҷорӣ ҲИСОБ ШУДА НАМЕТАВОНАД.
 *
 * Рақами ТАХМИНӢ аз набудани рақам бадтар аст — ниг. docstring-и модул.
 */
export interface ExecutiveSectionUnavailable {
  available: false;
  /** Калиди i18n, на матни тайёр (§127). */
  reason_key: string;
}

/** Блоки хондашаванда: ҳамеша `available: true` дорад. */
export type ExecutiveSectionBlock<T> = (T & { available: true }) | ExecutiveSectionUnavailable;

/** Сатри `by_project` — шиносаи лоиҳа + майдонҳои ҲАМИН бахш. */
export interface ExecutiveSectionRowIdentity {
  project_id: UUID;
  project_code: string;
  project_name: string;
}

// =============================================================================
// 2. Фурӯш (§32, §33)
// =============================================================================

export interface ExecutiveSalesUnits {
  total: number;
  available: number;
  reserved: number;
  sold: number;
  /** Фоиз 0..100 (`_percent`). */
  sell_through_rate: DecimalString;
}

export interface ExecutiveSalesInventoryValue {
  total: DecimalString;
  sold: DecimalString;
  /** «Фурӯхтанашуда» ≠ «дастрас»: банду блокшуда низ фурӯхта нашудаанд. */
  unsold: DecimalString;
}

export interface ExecutiveSalesVelocity {
  /** Дарозии давра бо моҳ (на камтар аз `1.00`). */
  period_months: DecimalString;
  contracts_signed: number;
  units_per_month: DecimalString;
  units_available: number;
  /** `null` = суръат сифр аст; «беохир» рақам нест. */
  months_to_sell_out: DecimalString | null;
}

export interface ExecutiveInventoryAgingBucket {
  /** `0_30`, `30_60`, …, `180_plus`. */
  code: string;
  from_days: number;
  /** `null` дар сатили охирин («аз ҳама зиёд»). */
  to_days: number | null;
  units: number;
  value: DecimalString;
}

export interface ExecutiveInventoryAging {
  threshold_days: number;
  available_units: number;
  aged_units: number;
  aged_value: DecimalString;
  /** Каср 0..1 бо чор рақам (`_rate`), на фоиз. */
  aged_share: DecimalString;
  buckets: ExecutiveInventoryAgingBucket[];
}

export interface ExecutiveSalesMonth {
  /** `null` = шартномаи бе санаи имзо (гурӯҳи `TruncMonth`). */
  month: ISODate | null;
  contracts: number;
  value: DecimalString;
}

/** Як қадами воронка — `crm.analytics_crm.funnel().steps`. */
export interface ExecutiveCrmFunnelStep {
  step: string;
  count: number;
  /** Каср 0..1 (`_rate`-и CRM). */
  conversion_from_previous: DecimalString;
  conversion_from_start: DecimalString;
  drop_off: number;
  /** `null` = ягон субъект ҳарду қадамро дар давра надорад. */
  avg_transition_days: DecimalString | null;
}

/** Як манбаи lead — `crm.analytics_crm.sources().sources`. */
export interface ExecutiveCrmLeadSource {
  /** `null` = lead-и бе манбаъ (сатри `code: "unknown"`). */
  source: UUID | null;
  code: string;
  name: string;
  lead_count: number;
  qualified_count: number;
  opportunity_count: number;
  reservation_count: number;
  won_count: number;
  conversion_rate: DecimalString;
  pipeline_value: DecimalString;
  average_deal_value: DecimalString | null;
}

export interface ExecutiveCrmSnapshot {
  new_leads: number;
  won_this_period: number;
  conversion_rate: DecimalString;
  pipeline_value: DecimalString;
  funnel: ExecutiveCrmFunnelStep[];
  lead_sources: ExecutiveCrmLeadSource[];
}

export type ExecutiveSalesByProject = ExecutiveSectionRowIdentity & ExecutiveSalesFields;

export interface ExecutiveSalesSection extends ExecutiveSectionEnvelope {
  section: "sales";
  units: ExecutiveSalesUnits;
  inventory_value: ExecutiveSalesInventoryValue;
  velocity: ExecutiveSalesVelocity;
  aging: ExecutiveInventoryAging;
  sales_by_month: ExecutiveSalesMonth[];
  /** CRM ЯК лоиҳаро ифода мекунад — scope-и чандлоиҳагӣ `available: false`. */
  crm: ExecutiveSectionBlock<ExecutiveCrmSnapshot>;
  by_project: ExecutiveSalesByProject[];
}

/** `?aging_days=` — ягона параметри иловагии бахшҳо. */
export interface ExecutiveSalesSectionParams {
  aging_days?: number;
}

// =============================================================================
// 3. Молия (§70, §71, §73)
// =============================================================================

/**
 * Пуле, ки ба ТАЪМИНКУНАНДА меравад.
 *
 * §70: ин блок бо `customer_collections` ҲЕҶ ГОҲ ҷамъ ё тарҳ карда намешавад.
 */
export interface ExecutiveProjectCosts {
  budget: DecimalString;
  current_budget: DecimalString;
  committed: DecimalString;
  actual: DecimalString;
  paid: DecimalString;
  invoiced: DecimalString;
  outstanding: DecimalString;
  etc: DecimalString;
  eac: DecimalString;
  vac: DecimalString;
  variance_percent: DecimalString;
  projects_at_risk: number;
}

/** Пуле, ки аз ХАРИДОР меояд — §70. */
export interface ExecutiveCustomerCollections {
  scheduled: DecimalString;
  paid: DecimalString;
  outstanding: DecimalString;
  overdue: DecimalString;
  overdue_items: number;
  collection_rate: DecimalString;
  /** Манбаи ошкори рақам — ҳамон сервиси портал. */
  source: string;
  /** Калиди эзоҳ: «ин хароҷоти лоиҳа НЕСТ». */
  note_key: string;
  /** ҲАМЕША `false` — қарордоди §70 дар худи ҷавоб баста шудааст. */
  is_project_cost: false;
  period: ExecutivePeriodEcho;
}

/**
 * §71 — «Маржаи пешбинишудаи лоиҳа». МЕТРИКАИ ДОХИЛӢ.
 *
 * Он на андоз мебинад, на хароҷоти умумиширкатӣ ва на эътирофи даромад.
 * `is_accounting_profit: false` ва `disclaimer_key` ҲАТМӢ мебошанд ва UI
 * бояд матни огоҳиро дар ҳамон блок нишон диҳад — ҳеҷ гоҳ калимаи «фоида».
 */
export interface ExecutiveProjectedMargin {
  contracted_sales: DecimalString;
  contracts: number;
  forecast_cost: DecimalString;
  projected_margin: DecimalString;
  margin_percent: DecimalString;
  /** Формулаи ошкор: `contracted_sales - forecast_cost (EAC)`. */
  basis: string;
  is_accounting_profit: false;
  disclaimer_key: string;
}

export interface ExecutiveCashFlowMonth {
  month: ISODate | null;
  customer_inflow: DecimalString;
  customer_payments: number;
  project_outflow: DecimalString;
  /** ФАРҚИ ду ҷараён — на «фоида». */
  net: DecimalString;
}

export interface ExecutiveCashFlow {
  months: ExecutiveCashFlowMonth[];
  customer_inflow: DecimalString;
  project_outflow: DecimalString;
  net: DecimalString;
  note_key: string;
}

export type ExecutiveFinanceByProject = ExecutiveSectionRowIdentity & ExecutiveFinanceFields;

export interface ExecutiveFinanceSection extends ExecutiveSectionEnvelope {
  section: "finance";
  project_costs: ExecutiveProjectCosts;
  /** Бе `executive.view_customers` — `available: false`. */
  customer_collections: ExecutiveSectionBlock<ExecutiveCustomerCollections>;
  projected_margin: ExecutiveProjectedMargin;
  cash_flow: ExecutiveCashFlow;
  by_project: ExecutiveFinanceByProject[];
}

// =============================================================================
// 4. Сохтмон
// =============================================================================

export interface ExecutiveConstructionProgress {
  planned: DecimalString;
  actual: DecimalString;
  variance: DecimalString;
  as_of: ISODate | null;
  at_risk_projects: number;
  stale_projects: number;
}

export interface ExecutiveConstructionDelay {
  average_days: DecimalString;
  /** «Лағжиши бадтарин» — як лоиҳаи 90-рӯза дар миёна нопадид мешавад. */
  worst_days: number;
  delayed_projects: number;
}

export interface ExecutiveConstructionMilestones {
  total: number;
  achieved: number;
  missed: number;
  critical_open: number;
  /** Каср 0..1 (`_rate`). */
  on_time_rate: DecimalString;
}

export interface ExecutiveConstructionSchedule {
  entries_total: number;
  entries_overdue: number;
}

export interface ExecutiveConstructionTasks {
  total: number;
  open: number;
  overdue: number;
}

export interface ExecutiveConstructionDefects {
  total: number;
  open: number;
  overdue: number;
  critical_open: number;
}

export type ExecutiveConstructionByProject = ExecutiveSectionRowIdentity &
  Pick<
    ExecutiveOperationsFields,
    | "progress_planned"
    | "progress_actual"
    | "progress_variance"
    | "progress_as_of"
    | "schedule_delay_days"
    | "progress_at_risk"
    | "progress_stale"
    | "schedule_entries_total"
    | "schedule_entries_overdue"
    | "milestones_total"
    | "milestones_achieved"
    | "milestones_missed"
    | "milestones_critical_open"
    | "tasks_total"
    | "tasks_open"
    | "tasks_overdue"
    | "defects_open"
    | "defects_critical_open"
  >;

export interface ExecutiveConstructionSection extends ExecutiveSectionEnvelope {
  section: "construction";
  progress: ExecutiveConstructionProgress;
  delay: ExecutiveConstructionDelay;
  milestones: ExecutiveConstructionMilestones;
  schedule: ExecutiveConstructionSchedule;
  tasks: ExecutiveConstructionTasks;
  defects: ExecutiveConstructionDefects;
  by_project: ExecutiveConstructionByProject[];
}

// =============================================================================
// 5. Таъминот
// =============================================================================

export interface ExecutivePurchaseRequests {
  total: number;
  open: number;
  pending_approval: number;
  partially_sourced: number;
  /** Дархости КУШОДА, ки санаи талаботаш гузаштааст. */
  overdue: number;
}

export interface ExecutivePurchaseOrders {
  total: number;
  total_amount: DecimalString;
  pending_approval: number;
  partially_delivered: number;
  overdue: number;
}

export interface ExecutiveLateSupplier {
  supplier_id: UUID;
  name: string;
  overdue_orders: number;
}

export interface ExecutiveReceiptQuality {
  quantity_received: DecimalString;
  quantity_accepted: DecimalString;
  quantity_rejected: DecimalString;
  /** Каср 0..1 аз рӯи МИҚДОР, на аз рӯи шумораи ҳуҷҷат. */
  acceptance_rate: DecimalString;
  rejection_rate: DecimalString;
}

export interface ExecutiveProcurementTotals {
  requests_pending: number;
  orders_overdue: number;
}

export type ExecutiveProcurementByProject = ExecutiveSectionRowIdentity &
  Pick<ExecutiveOperationsFields, "procurement_requests_pending" | "procurement_orders_overdue">;

export interface ExecutiveProcurementSection extends ExecutiveSectionEnvelope {
  section: "procurement";
  requests: ExecutivePurchaseRequests;
  orders: ExecutivePurchaseOrders;
  late_suppliers: ExecutiveLateSupplier[];
  receipts: ExecutiveReceiptQuality;
  by_project: ExecutiveProcurementByProject[];
  totals: ExecutiveProcurementTotals;
}

// =============================================================================
// 6. Анбор
// =============================================================================

export interface ExecutiveWarehouseStock {
  low_stock_materials: number;
  out_of_stock_materials: number;
  on_hand_total: DecimalString;
  reserved_total: DecimalString;
  in_transit_total: DecimalString;
  expiring_batches: number;
  quarantine_batches: number;
  pending_stock_counts: number;
}

export interface ExecutiveWarehouseValue {
  total_value: DecimalString;
  reserved_value: DecimalString;
  slow_moving_value: DecimalString;
  slow_moving_days: number;
  /** Slot-и бе `average_cost` — «номаълум», на «сифр сомонӣ». */
  unvalued_items: number;
}

export interface ExecutiveWarehouseConsumptionProject {
  project_id: UUID | null;
  quantity: DecimalString;
}

export interface ExecutiveWarehouseConsumptionMonth {
  month: ISODate | null;
  quantity: DecimalString;
}

export interface ExecutiveWarehouseConsumption {
  by_project: ExecutiveWarehouseConsumptionProject[];
  by_month: ExecutiveWarehouseConsumptionMonth[];
}

export interface ExecutiveWarehouseAlerts {
  low_stock: number;
  stockout: number;
  quarantine: number;
  expiring: number;
}

export interface ExecutiveWarehouseSection extends ExecutiveSectionEnvelope {
  section: "warehouse";
  stock: ExecutiveSectionBlock<ExecutiveWarehouseStock>;
  value: ExecutiveSectionBlock<ExecutiveWarehouseValue>;
  consumption: ExecutiveSectionBlock<ExecutiveWarehouseConsumption>;
  /**
   * ИХТИЁРӢ ҚАСДАН: ҳангоми scope-и чандлоиҳагӣ `_warehouse` барвақт бармегардад
   * ва калиди `alerts` УМУМАН намеояд. Ҳатмӣ эълон кардани он саҳифаро маҷбур
   * мекард, ки `undefined.low_stock`-ро бихонад.
   */
  alerts?: ExecutiveWarehouseAlerts;
}

// =============================================================================
// 7. Қувваи корӣ (ҲЕҶ PII — §106)
// =============================================================================

export interface ExecutiveWorkforceOnSite {
  present_today: number;
  roster: number;
  active_workers: number;
  on_site_now: number;
  active_teams: number;
  active_contractors: number;
}

export interface ExecutiveWorkforceAttendance {
  date: ISODate;
  scheduled: number;
  present: number;
  late: number;
  absent: number;
  on_leave: number;
  /** Фоиз 0..100 (`_percent`). */
  presence_rate: DecimalString;
}

export interface ExecutiveWorkforceHours {
  worked_minutes: number;
  overtime_minutes: number;
  overtime_hours: DecimalString;
  /** Каср 0..1 (`_rate`). */
  overtime_share: DecimalString;
}

export interface ExecutiveWorkforceCertifications {
  total: number;
  /** `derived_status -> шумора`; набори калидҳо аз домен меояд. */
  by_status: Record<string, number>;
}

export type ExecutiveWorkforceByProject = ExecutiveSectionRowIdentity &
  ExecutiveWorkforceFields;

export interface ExecutiveWorkforceSection extends ExecutiveSectionEnvelope {
  section: "workforce";
  on_site: ExecutiveWorkforceOnSite;
  attendance: ExecutiveWorkforceAttendance;
  hours: ExecutiveWorkforceHours;
  certifications: ExecutiveWorkforceCertifications;
  by_project: ExecutiveWorkforceByProject[];
}

// =============================================================================
// 8. Сифат
// =============================================================================

export interface ExecutiveQualityInspections {
  decided: number;
  passed: number;
  /** Каср 0..1 (`_rate`). */
  pass_rate: DecimalString;
  /** Махраҷ ТАНҲО санҷишҳои қарорёфта — эълони ошкори домен. */
  denominator_key: string;
}

export interface ExecutiveQualityDefects {
  total: number;
  open: number;
  overdue: number;
  critical_open: number;
  /** `null` = ҳанӯз ягон нуқс ҳал нашудааст (на «сифр соат»). */
  average_resolution_hours: DecimalString | null;
  average_verification_hours: DecimalString | null;
}

export interface ExecutiveHandoverSnags {
  total: number;
  open: number;
  resolved: number;
  average_resolution_hours: DecimalString | null;
  /** Таърифи «кушода» дар домени ПОРТАЛ, на дар сохтмон. */
  open_definition_key: string;
}

export type ExecutiveQualityByProject = ExecutiveSectionRowIdentity &
  Pick<
    ExecutiveOperationsFields,
    | "inspections_decided"
    | "inspections_passed"
    | "inspection_pass_rate"
    | "defects_total"
    | "defects_open"
    | "defects_overdue"
    | "defects_critical_open"
  >;

export interface ExecutiveQualitySection extends ExecutiveSectionEnvelope {
  section: "quality";
  inspections: ExecutiveQualityInspections;
  defects: ExecutiveQualityDefects;
  handover_snags: ExecutiveHandoverSnags;
  by_project: ExecutiveQualityByProject[];
}

// =============================================================================
// 9. Муштариён (ҲЕҶ PII — §106)
// =============================================================================

export interface ExecutiveCustomersPortal {
  customers: number;
  active_portal_users: number;
}

export interface ExecutiveCustomersReceivables {
  scheduled: DecimalString;
  paid: DecimalString;
  outstanding: DecimalString;
  overdue: DecimalString;
  overdue_items: number;
  collection_rate: DecimalString;
}

export interface ExecutiveCustomersRequests {
  total: number;
  open: number;
  /** Кушода бо афзалияти `urgent`/`high`. SLA дар ин домен ҳанӯз нест. */
  urgent: number;
}

export interface ExecutiveCustomersHandover {
  total: number;
  ready: number;
  completed: number;
}

export interface ExecutiveCustomersWarranty {
  total: number;
  open: number;
}

export type ExecutiveCustomersByProject = ExecutiveSectionRowIdentity &
  ExecutiveCustomerFields;

export interface ExecutiveCustomersSection extends ExecutiveSectionEnvelope {
  section: "customers";
  portal: ExecutiveCustomersPortal;
  receivables: ExecutiveCustomersReceivables;
  requests: ExecutiveCustomersRequests;
  handover: ExecutiveCustomersHandover;
  warranty: ExecutiveCustomersWarranty;
  by_project: ExecutiveCustomersByProject[];
}

// =============================================================================
// 10. Ҷамъбаст
// =============================================================================

/** Ҳар ҷавоби бахш — union аз рӯи майдони `section`. */
export type ExecutiveAnalyticsSectionResponse =
  | ExecutiveSalesSection
  | ExecutiveFinanceSection
  | ExecutiveConstructionSection
  | ExecutiveProcurementSection
  | ExecutiveWarehouseSection
  | ExecutiveWorkforceSection
  | ExecutiveQualitySection
  | ExecutiveCustomersSection;

/** `код -> тип` — барои API-и generic-и `sections.section(code)`. */
export interface ExecutiveSectionResponseMap {
  sales: ExecutiveSalesSection;
  finance: ExecutiveFinanceSection;
  construction: ExecutiveConstructionSection;
  procurement: ExecutiveProcurementSection;
  warehouse: ExecutiveWarehouseSection;
  workforce: ExecutiveWorkforceSection;
  quality: ExecutiveQualitySection;
  customers: ExecutiveCustomersSection;
}
