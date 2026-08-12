// Ёварони тестҳои мавҷи 10.7–10.9.
//
// Ҳамон қарордоди `overview/__tests__/_support.ts`: дарзи иваз ТАНҲО ШАБАКА
// аст. `createExecutiveApi` коди МАҲСУЛОТ аст ва ҳар даъвати саҳифа роҳи
// ВОҚЕИРО сабт мекунад; роҳи бе коркард хатои ошкоро мепартояд.

import { createExecutiveApi, type ExecutiveHttp } from "@buildhub/api-client";
import type {
  ExecutiveConstructionSection,
  ExecutiveCustomersSection,
  ExecutiveFinanceSection,
  ExecutiveProcurementSection,
  ExecutiveQualitySection,
  ExecutiveReportCatalog,
  ExecutiveReview,
  ExecutiveSalesSection,
  ExecutiveSearchResponse,
  ExecutiveTrend,
  ExecutiveTrendMetricList,
  ExecutiveWarehouseSection,
  ExecutiveWorkforceSection,
} from "@buildhub/types";

export { apiError, makeExecutiveClient } from "../../overview/__tests__/_support";
export type { RecordedRequest, RouteHandler, TestExecutiveHttp } from "../../overview/__tests__/_support";

const ROOT = "/executive/";

/** Роҳҳо — АЙНАН он чи `createExecutiveApi` месозад. */
export const ANALYTICS_ROUTES = {
  section: (code: string) => `${ROOT}dashboard/${code}/`,
  trendMetrics: `${ROOT}trends/metrics/`,
  trend: `${ROOT}trends/`,
  search: `${ROOT}search/`,
  reports: `${ROOT}reports/`,
  review: `${ROOT}review/`,
} as const;

/** Санҷиши худӣ: рӯйхати боло бо худи клиент мехонад. */
export function assertRoutesMatchClient(): void {
  const seen: string[] = [];
  const http = {
    get: async (path: string) => {
      seen.push(path);
      return undefined as never;
    },
  } as unknown as ExecutiveHttp;
  const api = createExecutiveApi(http);
  void api.sections.section("sales");
  void api.trends.metrics();
  void api.trends.trend({ metric: "sales.units_sold" });
  void api.search.search({ q: "ab" });
  void api.reports.catalog();
  void api.reports.review();
  const expected = [
    ANALYTICS_ROUTES.section("sales"),
    ANALYTICS_ROUTES.trendMetrics,
    ANALYTICS_ROUTES.trend,
    ANALYTICS_ROUTES.search,
    ANALYTICS_ROUTES.reports,
    ANALYTICS_ROUTES.review,
  ];
  if (seen.join("|") !== expected.join("|")) {
    throw new Error(`Роҳҳои тест бо клиент намехонанд: ${seen.join(", ")}`);
  }
}

const PERIOD = { code: "30d" as const, date_from: "2026-07-13", date_to: "2026-08-11" };
const GENERATED_AT = "2026-08-11T09:00:00Z";

function envelope<T extends string>(section: T) {
  return {
    section,
    generated_at: GENERATED_AT,
    period: PERIOD,
    cached: false,
    filters: { project: null, portfolio: null, period: "30d" as const },
  };
}

/** Шиносаи лоиҳа — ҳамаи ҷадвалҳои `by_project` ҳамонро истифода мебаранд. */
export const PROJECT_ROW = {
  project_id: "prj-1",
  project_code: "P-001",
  project_name: "Tower A",
};

export const SECOND_PROJECT_ROW = {
  project_id: "prj-2",
  project_code: "P-002",
  project_name: "Tower B",
};

// =============================================================================
// Бахшҳо
// =============================================================================

export function makeSalesSection(
  overrides: Partial<ExecutiveSalesSection> = {}
): ExecutiveSalesSection {
  return {
    ...envelope("sales"),
    units: {
      total: 100,
      available: 40,
      reserved: 10,
      sold: 50,
      sell_through_rate: "50.00",
    },
    inventory_value: { total: "5000000.00", sold: "2500000.00", unsold: "2500000.00" },
    velocity: {
      period_months: "1.00",
      contracts_signed: 4,
      units_per_month: "4.00",
      units_available: 40,
      months_to_sell_out: "10.00",
    },
    aging: {
      threshold_days: 90,
      available_units: 40,
      aged_units: 12,
      aged_value: "900000.00",
      aged_share: "0.3000",
      buckets: [
        { code: "0_30", from_days: 0, to_days: 30, units: 10, value: "500000.00" },
        { code: "30_60", from_days: 30, to_days: 60, units: 8, value: "400000.00" },
        { code: "60_90", from_days: 60, to_days: 90, units: 10, value: "300000.00" },
        { code: "90_180", from_days: 90, to_days: 180, units: 7, value: "200000.00" },
        { code: "180_plus", from_days: 180, to_days: null, units: 5, value: "100000.00" },
      ],
    },
    sales_by_month: [
      { month: "2026-07-01", contracts: 2, value: "400000.00" },
      { month: "2026-08-01", contracts: 2, value: "500000.00" },
    ],
    crm: {
      available: true,
      new_leads: 25,
      won_this_period: 4,
      conversion_rate: "0.1600",
      pipeline_value: "3000000.00",
      funnel: [
        {
          step: "lead_created",
          count: 25,
          conversion_from_previous: "1.0000",
          conversion_from_start: "1.0000",
          drop_off: 0,
          avg_transition_days: null,
        },
        {
          step: "won",
          count: 4,
          conversion_from_previous: "0.1600",
          conversion_from_start: "0.1600",
          drop_off: 21,
          avg_transition_days: "12.00",
        },
      ],
      lead_sources: [
        {
          source: "src-1",
          code: "instagram",
          name: "Instagram",
          lead_count: 15,
          qualified_count: 9,
          opportunity_count: 6,
          reservation_count: 3,
          won_count: 2,
          conversion_rate: "0.1333",
          pipeline_value: "1500000.00",
          average_deal_value: "250000.00",
        },
      ],
    },
    by_project: [
      {
        ...PROJECT_ROW,
        units_total: 100,
        units_available: 40,
        units_reserved: 10,
        units_sold: 50,
        sell_through_rate: "50.00",
        inventory_value_total: "5000000.00",
        inventory_value_sold: "2500000.00",
      },
    ],
    ...overrides,
  };
}

export function makeFinanceSection(
  overrides: Partial<ExecutiveFinanceSection> = {}
): ExecutiveFinanceSection {
  return {
    ...envelope("finance"),
    project_costs: {
      budget: "1000000.00",
      current_budget: "1100000.00",
      committed: "400000.00",
      actual: "350000.00",
      paid: "300000.00",
      invoiced: "320000.00",
      outstanding: "20000.00",
      etc: "650000.00",
      eac: "1000000.00",
      vac: "100000.00",
      variance_percent: "9.09",
      projects_at_risk: 1,
    },
    customer_collections: {
      available: true,
      scheduled: "800000.00",
      paid: "500000.00",
      outstanding: "300000.00",
      overdue: "120000.00",
      overdue_items: 4,
      collection_rate: "62.50",
      source: "portal.services_payment.company_receivables_summary",
      note_key: "executive.finance.collections_not_project_cost",
      is_project_cost: false,
      period: PERIOD,
    },
    projected_margin: {
      contracted_sales: "2500000.00",
      contracts: 12,
      forecast_cost: "1000000.00",
      projected_margin: "1500000.00",
      margin_percent: "60.00",
      basis: "contracted_sales - forecast_cost (EAC)",
      is_accounting_profit: false,
      disclaimer_key: "executive.finance.projected_margin_internal_metric",
    },
    cash_flow: {
      months: [
        {
          month: "2026-07-01",
          customer_inflow: "250000.00",
          customer_payments: 6,
          project_outflow: "150000.00",
          net: "100000.00",
        },
        {
          month: "2026-08-01",
          customer_inflow: "250000.00",
          customer_payments: 5,
          project_outflow: "150000.00",
          net: "100000.00",
        },
      ],
      customer_inflow: "500000.00",
      project_outflow: "300000.00",
      net: "200000.00",
      note_key: "executive.finance.cash_flow_two_streams",
    },
    by_project: [
      {
        ...PROJECT_ROW,
        currency: "TJS",
        budget: "1000000.00",
        current_budget: "1100000.00",
        committed: "400000.00",
        actual: "350000.00",
        paid: "300000.00",
        invoiced: "320000.00",
        outstanding: "20000.00",
        etc: "650000.00",
        eac: "1000000.00",
        vac: "100000.00",
        variance_percent: "9.09",
        margin_percent: "60.00",
        at_risk: false,
      },
    ],
    ...overrides,
  };
}

export function makeConstructionSection(
  overrides: Partial<ExecutiveConstructionSection> = {}
): ExecutiveConstructionSection {
  return {
    ...envelope("construction"),
    progress: {
      planned: "50.00",
      actual: "42.00",
      variance: "-8.00",
      as_of: "2026-08-10",
      at_risk_projects: 1,
      stale_projects: 0,
    },
    delay: { average_days: "45.00", worst_days: 45, delayed_projects: 1 },
    milestones: {
      total: 6,
      achieved: 2,
      missed: 1,
      critical_open: 1,
      on_time_rate: "0.6667",
    },
    schedule: { entries_total: 12, entries_overdue: 3 },
    tasks: { total: 40, open: 12, overdue: 5 },
    defects: { total: 9, open: 4, overdue: 2, critical_open: 1 },
    by_project: [
      {
        ...PROJECT_ROW,
        progress_planned: "50.00",
        progress_actual: "42.00",
        progress_variance: "-8.00",
        progress_as_of: "2026-08-10",
        schedule_delay_days: 45,
        tasks_open: 12,
        tasks_overdue: 5,
        defects_open: 4,
        defects_critical_open: 1,
      },
      { ...SECOND_PROJECT_ROW, schedule_delay_days: 0, tasks_open: 3 },
    ],
    ...overrides,
  };
}

export function makeProcurementSection(
  overrides: Partial<ExecutiveProcurementSection> = {}
): ExecutiveProcurementSection {
  return {
    ...envelope("procurement"),
    requests: { total: 20, open: 8, pending_approval: 3, partially_sourced: 2, overdue: 1 },
    orders: {
      total: 15,
      total_amount: "750000.00",
      pending_approval: 2,
      partially_delivered: 3,
      overdue: 4,
    },
    late_suppliers: [
      { supplier_id: "sup-1", name: "СтройМатериалы", overdue_orders: 3 },
      { supplier_id: "sup-2", name: "Бетон Плюс", overdue_orders: 1 },
    ],
    receipts: {
      quantity_received: "1000.00",
      quantity_accepted: "950.00",
      quantity_rejected: "50.00",
      acceptance_rate: "0.9500",
      rejection_rate: "0.0500",
    },
    by_project: [
      { ...PROJECT_ROW, procurement_requests_pending: 2, procurement_orders_overdue: 4 },
    ],
    totals: { requests_pending: 2, orders_overdue: 4 },
    ...overrides,
  };
}

export function makeWarehouseSection(
  overrides: Partial<ExecutiveWarehouseSection> = {}
): ExecutiveWarehouseSection {
  return {
    ...envelope("warehouse"),
    stock: {
      available: true,
      low_stock_materials: 5,
      out_of_stock_materials: 2,
      on_hand_total: "12000.00",
      reserved_total: "3000.00",
      in_transit_total: "1000.00",
      expiring_batches: 1,
      quarantine_batches: 0,
      pending_stock_counts: 2,
    },
    value: {
      available: true,
      total_value: "450000.00",
      reserved_value: "90000.00",
      slow_moving_value: "40000.00",
      slow_moving_days: 90,
      unvalued_items: 3,
    },
    consumption: {
      available: true,
      by_project: [{ project_id: "prj-1", quantity: "800.00" }],
      by_month: [
        { month: "2026-07-01", quantity: "400.00" },
        { month: "2026-08-01", quantity: "400.00" },
      ],
    },
    alerts: { low_stock: 5, stockout: 2, quarantine: 0, expiring: 1 },
    ...overrides,
  };
}

/** Ҳамон бахш, вале барои scope-и ЧАНДЛОИҲАГӢ — ҳамон чизе, ки backend медиҳад. */
export function makeWarehouseSectionUnavailable(): ExecutiveWarehouseSection {
  const reason = { available: false as const, reason_key: "executive.section.scope_not_expressible" };
  return {
    ...envelope("warehouse"),
    stock: reason,
    value: reason,
    consumption: reason,
    // `alerts` ҚАСДАН нест — `_warehouse` барвақт бармегардад.
  };
}

export function makeWorkforceSection(
  overrides: Partial<ExecutiveWorkforceSection> = {}
): ExecutiveWorkforceSection {
  return {
    ...envelope("workforce"),
    on_site: {
      present_today: 25,
      roster: 30,
      active_workers: 28,
      on_site_now: 20,
      active_teams: 4,
      active_contractors: 2,
    },
    attendance: {
      date: "2026-08-11",
      scheduled: 30,
      present: 25,
      late: 2,
      absent: 3,
      on_leave: 1,
      presence_rate: "83.33",
    },
    hours: {
      worked_minutes: 12000,
      overtime_minutes: 600,
      overtime_hours: "10.00",
      overtime_share: "0.0500",
    },
    certifications: { total: 40, by_status: { valid: 30, expiring: 7, expired: 3 } },
    by_project: [
      {
        ...PROJECT_ROW,
        workforce_roster: 30,
        workforce_present_today: 25,
        workforce_worked_minutes: 12000,
        workforce_overtime_minutes: 600,
      },
    ],
    ...overrides,
  };
}

export function makeQualitySection(
  overrides: Partial<ExecutiveQualitySection> = {}
): ExecutiveQualitySection {
  return {
    ...envelope("quality"),
    inspections: {
      decided: 8,
      passed: 7,
      pass_rate: "0.8750",
      denominator_key: "decided_inspections_only",
    },
    defects: {
      total: 9,
      open: 4,
      overdue: 2,
      critical_open: 1,
      average_resolution_hours: "36.50",
      average_verification_hours: null,
    },
    handover_snags: {
      total: 12,
      open: 3,
      resolved: 9,
      average_resolution_hours: "48.00",
      open_definition_key: "portal.open_handover_defect_statuses",
    },
    by_project: [
      {
        ...PROJECT_ROW,
        inspections_decided: 8,
        inspections_passed: 7,
        inspection_pass_rate: "0.8750",
        defects_total: 9,
        defects_open: 4,
        defects_overdue: 2,
        defects_critical_open: 1,
      },
    ],
    ...overrides,
  };
}

export function makeCustomersSection(
  overrides: Partial<ExecutiveCustomersSection> = {}
): ExecutiveCustomersSection {
  return {
    ...envelope("customers"),
    portal: { customers: 120, active_portal_users: 80 },
    receivables: {
      scheduled: "800000.00",
      paid: "500000.00",
      outstanding: "300000.00",
      overdue: "120000.00",
      overdue_items: 4,
      collection_rate: "62.50",
    },
    requests: { total: 30, open: 8, urgent: 2 },
    handover: { total: 20, ready: 5, completed: 12 },
    warranty: { total: 10, open: 3 },
    by_project: [
      {
        ...PROJECT_ROW,
        receivables_scheduled: "800000.00",
        receivables_paid: "500000.00",
        receivables_outstanding: "300000.00",
        receivables_overdue: "120000.00",
        receivables_overdue_items: 4,
        collection_rate: "62.50",
      },
    ],
    ...overrides,
  };
}

// =============================================================================
// 10.9
// =============================================================================

export function makeTrendMetrics(
  overrides: Partial<ExecutiveTrendMetricList> = {}
): ExecutiveTrendMetricList {
  return {
    count: 2,
    windows: ["7d", "30d", "90d", "12m"],
    metrics: [
      {
        code: "sales.units_sold",
        name_key: "executive.trend.sales.units_sold",
        unit: "count",
        aggregate: "sum",
        permission: "executive.view_sales",
      },
      {
        code: "risk.open_risks",
        name_key: "executive.trend.risk.open_risks",
        unit: "count",
        aggregate: "sum",
        permission: "executive.view",
      },
    ],
    ...overrides,
  };
}

export function makeTrend(overrides: Partial<ExecutiveTrend> = {}): ExecutiveTrend {
  return {
    metric: "sales.units_sold",
    name_key: "executive.trend.sales.units_sold",
    unit: "count",
    aggregate: "sum",
    window: "30d",
    date_from: "2026-07-13",
    date_to: "2026-08-11",
    source: "snapshot",
    as_of: "2026-08-11",
    points: [
      { date: "2026-08-09", value: "10.00" },
      { date: "2026-08-10", value: "12.00" },
      { date: "2026-08-11", value: "15.00" },
    ],
    table: [
      { date: "2026-08-09", value: "10.00", delta: null, delta_percent: null },
      { date: "2026-08-10", value: "12.00", delta: "2.00", delta_percent: "20.00" },
      { date: "2026-08-11", value: "15.00", delta: "3.00", delta_percent: "25.00" },
    ],
    generated_at: GENERATED_AT,
    filters: { project: null, portfolio: null },
    ...overrides,
  };
}

export function makeSearchResponse(
  overrides: Partial<ExecutiveSearchResponse> = {}
): ExecutiveSearchResponse {
  return {
    query: "tower",
    types: ["project", "unit"],
    count: 2,
    truncated: false,
    counts: { project: 1, unit: 1 },
    results: [
      {
        type: "project",
        id: "prj-1",
        label: "Tower A",
        sublabel: "P-001",
        url: "/executive/projects/prj-1",
      },
      {
        type: "unit",
        id: "unit-9",
        label: "Tower-12",
        sublabel: "Блоки А",
        url: "/properties/units/unit-9",
      },
    ],
    ...overrides,
  };
}

export function makeReportCatalog(
  overrides: Partial<ExecutiveReportCatalog> = {}
): ExecutiveReportCatalog {
  return {
    reports: [
      {
        slug: "executive-summary",
        title: "Ҷамъбасти роҳбарият",
        columns: ["kpi_code", "value", "status"],
      },
      {
        slug: "finance",
        title: "Молия аз рӯи лоиҳа",
        columns: ["project_code", "current_budget", "eac"],
      },
    ],
    formats: ["csv", "xlsx"],
    ...overrides,
  };
}

export function makeReview(overrides: Partial<ExecutiveReview> = {}): ExecutiveReview {
  return {
    generated_at: GENERATED_AT,
    period: PERIOD,
    sections_order: [
      "overview",
      "portfolio_health",
      "financial",
      "sales",
      "delivery",
      "quality",
      "supply_chain",
      "people",
      "risks_and_actions",
    ],
    summary: [
      {
        code: "portfolio.critical_projects",
        severity: "critical",
        reason_key: "executive.review.portfolio.critical_projects",
        value: 1,
        threshold: 1,
      },
    ],
    summary_inputs: {
      critical: 1,
      at_risk: 0,
      projects_at_risk: 1,
      delayed_projects: 1,
      defects_critical_open: 1,
      receivables_overdue_items: 4,
    },
    sections: {
      overview: {
        projects: 3,
        health: { healthy: 1, watch: 1, at_risk: 0, critical: 1 },
        totals: { projects: 3, projects_at_risk: 1 },
        last_refreshed: "2026-08-10",
      },
      portfolio_health: {
        projects: [
          {
            ...PROJECT_ROW,
            health: {
              status: "critical",
              system_status: "critical",
              score: 4,
              blocking_dimensions: ["schedule"],
              dimensions: [],
              override: null,
            },
          },
        ],
      },
      // Бахши МАНЪШУДА — калид ҳаст, қимат `null` (§84).
      financial: null,
      sales: makeSalesSection(),
      delivery: null,
      quality: null,
      supply_chain: null,
      people: null,
      risks_and_actions: {
        action_required: [],
        risks: [
          {
            project_code: "P-001",
            category: "schedule",
            title: "Таъхири бетонрезӣ",
            probability: 4,
            impact: 5,
            exposure: 20,
            level: "critical",
            status: "mitigating",
            source: "manual",
            identified_at: "2026-07-01",
            review_date: null,
            due_date: "2026-09-01",
            visibility: "normal",
          },
        ],
      },
    },
    ...overrides,
  };
}
