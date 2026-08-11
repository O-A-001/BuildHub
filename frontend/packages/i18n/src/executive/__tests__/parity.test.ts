import { describe, expect, it } from "vitest";

import { DOMAIN_DICTIONARIES, LOCALES, translate, type Locale } from "../../index";
import {
  executiveErrorMessage,
  executiveMessages,
  executiveNamespaces,
  executiveStatusLabel,
  mergeExecutiveNamespaces,
} from "../index";
import type { ExecutiveNamespace } from "../types";

// ============================================================================
// Ҳамаи рӯйхатҳои зер ДАСТӢ навишта шудаанд (дарси Phase 4.5): агар онҳо аз
// худи луғат сохта мешуданд, тест ҳамеша сабз мешуд ва рамзи фаромӯшшударо
// ҳеҷ гоҳ ошкор намекард. Сарчашмаи ҳар рӯйхат нишон дода шудааст.
// ============================================================================

/**
 * 17 коди хатои ДОМЕНИИ Phase 10 — АЙНАН бо ҳамон тартибе, ки блоки
 * «Phase 10: executive control center»-и `backend/apps/common/api/errors.py`
 * онҳоро эълон мекунад.
 *
 * `@buildhub/types` ҳанӯз рӯйхати мошиниро надорад — вақте ки он пайдо шавад,
 * тести қарордоди `api-client` ҳамин рӯйхатро бо худи Python дуҷониба
 * муқоиса мекунад (ҳамон нақшаи Phase 8/9).
 */
const EXECUTIVE_ERROR_CODES = [
  "executive_access_denied",
  "executive_project_not_found",
  "executive_portfolio_not_found",
  "kpi_not_found",
  "kpi_target_invalid",
  "portfolio_membership_invalid",
  "risk_not_found",
  "risk_transition_invalid",
  "risk_assessment_invalid",
  "alert_not_found",
  "alert_transition_invalid",
  "alert_already_resolved",
  "executive_date_range_invalid",
  "executive_wrong_tenant",
  "executive_stale_version",
  "executive_snapshot_not_found",
  "executive_saved_view_not_found",
];

/** Кодҳои умумии транспорт, ки экрани роҳбар ҳар рӯз мебинад. */
const SHARED_ERROR_CODES = [
  "stale_version",
  "expected_version_required",
  "invalid_expected_version",
  "cross_tenant_reference",
  "invalid_state_transition",
  "business_rule_violation",
  "conflict",
  "validation_error",
  "permission_denied",
  "not_found",
  "internal_error",
  "rate_limited",
  "rate_limit_exceeded",
  "immutable_record",
];

/** `code`-ҳои кортҳои боло — `services_dashboard._cards`. */
const DASHBOARD_CARD_CODES = [
  "projects",
  "budget",
  "actual",
  "variance_percent",
  "units_sold",
  "sell_through_rate",
  "receivables_overdue",
  "tasks_overdue",
];

/** Бахшҳои тафсилоти лоиҳа — калидҳои `services_dashboard._SECTION_FIELDS`. */
const PROJECT_SECTION_CODES = [
  "finance",
  "progress",
  "schedule",
  "quality",
  "procurement",
  "sales",
  "workforce",
  "customers",
];

/**
 * ҲАМАИ enum-ҳои модул: `гурӯҳ -> рамзҳо`.
 * Сарчашма: нақшаи Phase 10 (давра, ҳадаф, саломатӣ, хавф, огоҳинома).
 */
const ENUM_GROUPS: Record<string, string[]> = {
  // `day`/`week`/`month`/`ytd` рамзҳои UI мебошанд; `today`/`7d`/`30d`/
  // `quarter`/`year`/`custom` — АЙНАН `services_engine.PERIOD_CODES`.
  period: ["day", "week", "month", "quarter", "year", "ytd", "custom", "today", "7d", "30d"],
  // `good`/`warning`/`critical`/`no_target` = `services_kpi.STATUS_VALUES`;
  // боқимонда рамзҳои намоиши UI мебошанд.
  targetStatus: [
    "ahead",
    "on_track",
    "behind",
    "missed",
    "no_target",
    "good",
    "warning",
    "critical",
  ],
  healthStatus: ["healthy", "watch", "at_risk", "critical"],
  healthMetric: [
    "schedule",
    "budget",
    "cash",
    "sales",
    "quality",
    "safety",
    "workforce",
    "procurement",
    "customer",
    "cost",
  ],
  riskCategory: [
    "schedule",
    "budget",
    "quality",
    "safety",
    "legal",
    "market",
    "supply",
    "workforce",
    "financial",
    "environmental",
    "reputational",
    "other",
  ],
  riskStatus: ["open", "mitigating", "monitoring", "escalated", "accepted", "closed"],
  riskLevel: ["low", "medium", "high", "critical"],
  riskLikelihood: ["rare", "unlikely", "possible", "likely", "almost_certain"],
  riskImpact: ["negligible", "minor", "moderate", "major", "severe"],
  alertCategory: [
    "schedule",
    "budget",
    "cash",
    "sales",
    "quality",
    "safety",
    "workforce",
    "procurement",
    "customer",
    "system",
  ],
  alertSeverity: ["info", "warning", "critical"],
  alertStatus: ["new", "acknowledged", "in_progress", "resolved", "dismissed"],
  //: `services_dashboard.SEVERITY_WEIGHTS`
  severity: ["critical", "high", "medium", "low"],
  //: `services_dashboard.IMPACT_WEIGHTS`
  impact: ["schedule", "cost", "quality", "customer", "procurement", "workforce"],
  //: калидҳои `services_dashboard._SECTION_FIELDS`
  section: PROJECT_SECTION_CODES,
  //: `code`-ҳои `services_dashboard._cards`
  card: DASHBOARD_CARD_CODES,
  //: `models_portfolio.PortfolioStatus`
  portfolioStatus: ["active", "paused", "completed", "archived"],
  //: `models_foundation.SavedViewScope`
  savedViewScope: ["private", "company"],
};

/** Кадом namespace соҳиби кадом гурӯҳи enum аст. */
const ENUM_GROUP_OWNER: Record<string, string> = {
  period: "kpi",
  targetStatus: "kpi",
  healthStatus: "health",
  healthMetric: "health",
  riskCategory: "risk",
  riskStatus: "risk",
  riskLevel: "risk",
  riskLikelihood: "risk",
  riskImpact: "risk",
  alertCategory: "alerts",
  alertSeverity: "alerts",
  alertStatus: "alerts",
  severity: "dashboard",
  impact: "dashboard",
  section: "dashboard",
  card: "dashboard",
  savedViewScope: "dashboard",
  portfolioStatus: "portfolio",
};

/**
 * ҲАМАИ 53 коди реестри `backend/apps/executive/kpi_registry.py` — бо ҳамон
 * тартиб. Backend калиди номро худаш ҳосил мекунад
 * (`name_key = f"executive.kpi.{code}.name"`), бинобар ин як коди фаромӯшшуда
 * дар экран калиди хом медиҳад.
 */
const BACKEND_KPI_CODES = [
  "sales.leads_new",
  "sales.lead_conversion_rate",
  "sales.deals_won",
  "sales.win_rate",
  "sales.revenue_booked",
  "inventory.units_available",
  "inventory.units_reserved",
  "inventory.units_sold",
  "inventory.sell_through_rate",
  "construction.progress_percent",
  "construction.tasks_open",
  "construction.tasks_overdue",
  "construction.milestones_completed",
  "schedule.milestone_on_time_rate",
  "schedule.delay_days_avg",
  "schedule.critical_path_slip_days",
  "schedule.projects_delayed",
  "finance.budget_total",
  "finance.budget_utilization",
  "finance.cost_variance",
  "finance.change_orders_pending",
  "finance.margin_percent",
  "cash.inflow",
  "cash.outflow",
  "cash.receivables_overdue",
  "cash.collection_rate",
  "procurement.requests_pending",
  "procurement.po_cycle_days",
  "procurement.on_time_delivery_rate",
  "procurement.savings_rate",
  "warehouse.stock_value",
  "warehouse.stock_out_events",
  "warehouse.slow_moving_value",
  "warehouse.inventory_turnover",
  "workforce.headcount",
  "workforce.attendance_rate",
  "workforce.overtime_hours",
  "workforce.safety_incidents",
  "quality.inspection_pass_rate",
  "quality.defects_open",
  "quality.defect_close_days_avg",
  "quality.rework_cost",
  "customers.portal_active_users",
  "customers.requests_open",
  "customers.first_response_hours",
  "customers.installments_overdue",
  "handover.units_ready",
  "handover.units_completed",
  "handover.warranty_requests_open",
  "risk.open_risks",
  "risk.high_severity_risks",
  "risk.alerts_open",
  "risk.projects_at_risk",
];

/** `kpi_registry.KPI_DOMAINS` — 13 домен. */
const BACKEND_KPI_DOMAINS = [
  "sales",
  "inventory",
  "construction",
  "schedule",
  "finance",
  "cash",
  "procurement",
  "warehouse",
  "workforce",
  "quality",
  "customers",
  "handover",
  "risk",
];

/** `kpi_registry.KPI_UNITS`. */
const BACKEND_KPI_UNITS = ["count", "currency", "percent", "days", "hours", "ratio", "score"];

/** `kpi_registry.KPI_DIRECTIONS`. */
const BACKEND_KPI_DIRECTIONS = [
  "higher_is_better",
  "lower_is_better",
  "target_range",
  "informational",
];

/**
 * `reason_key`-и ҳар банди `services_dashboard.ACTION_RULES`.
 * Backend онро чунин месозад: `f"executive.action.{rule['code']}"`.
 */
const BACKEND_ACTION_CODES = [
  "schedule.delay",
  "schedule.entries_overdue",
  "schedule.milestones_missed",
  "cost.budget_overrun",
  "quality.critical_defects",
  "quality.defects_overdue",
  "procurement.deliveries_overdue",
  "customer.receivables_overdue",
  "construction.tasks_overdue",
];

/**
 * ҲАМАИ `reason_key`-ҳои `services_health.py`: `ченак -> сабабҳо`.
 * Backend онҳоро дар `_dimension()` чунин месозад:
 * `f"executive.health.{code}.{reason_key}"`.
 */
const BACKEND_HEALTH_REASONS: Record<string, string[]> = {
  schedule: [
    "no_access",
    "no_snapshot",
    "stale_snapshot",
    "delay_critical",
    "variance_critical",
    "delay_warning",
    "variance_warning",
    "on_track",
  ],
  cost: ["no_access", "no_budget", "overrun_critical", "overrun_warning", "within_budget"],
  quality: [
    "no_access",
    "critical_defects",
    "overdue_defects_critical",
    "pass_rate_critical",
    "critical_defects_warning",
    "overdue_defects_warning",
    "pass_rate_warning",
    "no_data",
    "acceptable",
  ],
  procurement: ["no_access", "deliveries_critical", "deliveries_warning", "on_schedule"],
  workforce: ["no_access", "no_roster", "presence_critical", "presence_warning", "staffed"],
  customer: ["no_access", "no_schedule", "overdue_critical", "overdue_warning", "collecting"],
};

/**
 * ҲАМАИ 58 майдони сатри лоиҳа — АЙНАН аз
 * `services_dashboard._SECTION_FIELDS` (бахш ба бахш, бо ҳамон тартиб).
 */
const BACKEND_PROJECT_FIELDS = [
  // finance
  "currency",
  "budget",
  "current_budget",
  "committed",
  "actual",
  "paid",
  "invoiced",
  "outstanding",
  "etc",
  "eac",
  "vac",
  "variance_percent",
  "margin_percent",
  "at_risk",
  // progress
  "progress_planned",
  "progress_actual",
  "progress_variance",
  "progress_as_of",
  "schedule_delay_days",
  "progress_at_risk",
  "progress_stale",
  // schedule
  "schedule_entries_total",
  "schedule_entries_overdue",
  "milestones_total",
  "milestones_achieved",
  "milestones_missed",
  "milestones_on_time",
  "milestones_critical_open",
  "milestone_on_time_rate",
  // quality
  "tasks_total",
  "tasks_open",
  "tasks_overdue",
  "defects_total",
  "defects_open",
  "defects_overdue",
  "defects_critical_open",
  "inspections_decided",
  "inspections_passed",
  "inspection_pass_rate",
  // procurement
  "procurement_requests_pending",
  "procurement_orders_overdue",
  // sales
  "units_total",
  "units_available",
  "units_reserved",
  "units_sold",
  "sell_through_rate",
  "inventory_value_total",
  "inventory_value_sold",
  // workforce
  "workforce_roster",
  "workforce_present_today",
  "workforce_worked_minutes",
  "workforce_overtime_minutes",
  // customers
  "receivables_scheduled",
  "receivables_paid",
  "receivables_outstanding",
  "receivables_overdue",
  "receivables_overdue_items",
  "collection_rate",
];

/**
 * ҲАМАИ нишондиҳандаҳо (§31–43): `домен -> номҳо`.
 *
 * Маҳз ин рӯйхат кафолат медиҳад, ки KPI-и нав бе тарҷума ба экран нарасад —
 * дар Phase 7 як нишондиҳанда чунин фаромӯш шуда буд ва корбар калиди хомро
 * дид.
 */
const KPI_GROUPS: Record<string, string[]> = {
  company: [
    "revenue",
    "netProfit",
    "marginPercent",
    "cashPosition",
    "backlog",
    "activeProjects",
    "headcount",
    "openRisks",
    "openAlerts",
    "healthScore",
  ],
  portfolio: [
    "projectCount",
    "completionPercent",
    "budgetUsedPercent",
    "scheduleVarianceDays",
    "costVariance",
    "contractValue",
    "forecastCost",
    "marginPercent",
    "delayedProjects",
    "atRiskProjects",
  ],
  sales: [
    "leads",
    "opportunities",
    "pipelineValue",
    "conversionRate",
    "winRate",
    "avgDealSize",
    "salesCycleDays",
    "reservations",
    "contractsSigned",
    "salesVolume",
    "unitsSold",
    "unitsAvailable",
    "sellThrough",
    "avgPricePerM2",
  ],
  financial: [
    "revenue",
    "expenses",
    "grossMargin",
    "netCashFlow",
    "cashIn",
    "cashOut",
    "receivables",
    "overdueReceivables",
    "payables",
    "budgetVariance",
    "collectionRate",
    "cashRunwayMonths",
    "dso",
  ],
  operations: [
    "tasksCompleted",
    "tasksOverdue",
    "milestonesOnTime",
    "inspectionsPassed",
    "openDefects",
    "equipmentUtilization",
    "procurementLeadDays",
    "stockCoverDays",
    "materialConsumption",
    "wasteRate",
  ],
  workforce: [
    "headcount",
    "attendanceRate",
    "overtimeHours",
    "laborCost",
    "productivity",
    "openPositions",
    "certificationsExpiring",
    "safetyIncidents",
    "turnoverRate",
  ],
  customers: [
    "activeCustomers",
    "portalAdoption",
    "paymentsCollected",
    "overdueInstallments",
    "openRequests",
    "avgResponseHours",
    "handoversCompleted",
    "warrantyClaims",
    "satisfaction",
  ],
};

/**
 * Соҳибии префикси калид (номи namespace -> префиксҳои он).
 *
 * Ҳеҷ ду префикс набояд яке дигареро дар бар гирад — тести алоҳида инро
 * месанҷад. Маҳз барои ҳамин ҳар префикс бо нуқта тамом мешавад.
 */
const NAMESPACE_PREFIXES: Record<string, string[]> = {
  common: ["executive.common.", "executive.nav."],
  errors: ["executive.errors."],
  kpi: ["executive.kpi.", "executive.period.", "executive.targetStatus.", "executive.targets."],
  health: ["executive.health.", "executive.healthStatus.", "executive.healthMetric."],
  risk: [
    "executive.risks.",
    "executive.riskCategory.",
    "executive.riskStatus.",
    "executive.riskLevel.",
    "executive.riskLikelihood.",
    "executive.riskImpact.",
  ],
  alerts: [
    "executive.alerts.",
    "executive.alertCategory.",
    "executive.alertSeverity.",
    "executive.alertStatus.",
  ],
  dashboard: [
    "executive.dashboard.",
    "executive.card.",
    "executive.action.",
    "executive.severity.",
    "executive.impact.",
    "executive.section.",
    "executive.settings.",
    "executive.savedView.",
    "executive.savedViewScope.",
  ],
  portfolio: ["executive.portfolio.", "executive.portfolioStatus."],
  project: ["executive.project.", "executive.field.", "executive.compare."],
};

const NAMESPACE_NAMES = [
  "common",
  "errors",
  "kpi",
  "health",
  "risk",
  "alerts",
  "dashboard",
  "portfolio",
  "project",
];

const keysOf = (locale: Locale): string[] => Object.keys(executiveMessages[locale]).sort();

describe("executive i18n parity", () => {
  it("defines the same key set in tg, ru and en", () => {
    const reference = new Set(keysOf("tg"));
    const missing: string[] = [];
    const extra: string[] = [];

    for (const locale of LOCALES) {
      if (locale === "tg") continue;
      const current = new Set(keysOf(locale));
      for (const key of reference) {
        if (!current.has(key)) missing.push(`${locale}: "${key}" нест (дар tg ҳаст)`);
      }
      for (const key of current) {
        if (!reference.has(key)) extra.push(`${locale}: "${key}" зиёдатӣ (дар tg нест)`);
      }
    }

    expect([...missing, ...extra]).toEqual([]);
  });

  it("prefixes every key with `executive.`", () => {
    const wrong: string[] = [];
    for (const locale of LOCALES) {
      for (const key of keysOf(locale)) {
        if (!key.startsWith("executive.")) wrong.push(`${locale}: ${key}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("keeps every key inside a prefix its own namespace owns", () => {
    const wrong: string[] = [];
    for (const [name, namespace] of executiveNamespaces) {
      const prefixes = NAMESPACE_PREFIXES[name] ?? [];
      for (const locale of LOCALES) {
        for (const key of Object.keys(namespace[locale])) {
          if (!prefixes.some((prefix) => key.startsWith(prefix))) {
            wrong.push(`${name}/${locale}: ${key}`);
          }
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it("gives no two namespaces an overlapping prefix", () => {
    const seen = new Map<string, string>();
    const clashes: string[] = [];
    for (const [name, prefixes] of Object.entries(NAMESPACE_PREFIXES)) {
      for (const prefix of prefixes) {
        for (const [other, otherName] of seen) {
          if (prefix.startsWith(other) || other.startsWith(prefix)) {
            clashes.push(`${name}:${prefix} <-> ${otherName}:${other}`);
          }
        }
        seen.set(prefix, name);
      }
    }
    expect(clashes).toEqual([]);
  });

  it("never leaves an empty value", () => {
    const empty: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(executiveMessages[locale])) {
        if (value.trim().length === 0) empty.push(`${locale}: ${key}`);
      }
    }
    expect(empty).toEqual([]);
  });

  it("leaves no unresolved interpolation placeholder", () => {
    const withPlaceholder: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(executiveMessages[locale])) {
        if (/\{[a-zA-Z_]\w*\}/.test(value)) withPlaceholder.push(`${locale}: ${key}`);
      }
    }
    expect(withPlaceholder).toEqual([]);
  });

  it("never leaves an untranslated ASCII-only value in tg or ru", () => {
    const suspicious: string[] = [];
    for (const locale of ["tg", "ru"] as Locale[]) {
      for (const [key, value] of Object.entries(executiveMessages[locale])) {
        if (value.length > 3 && !/[Ѐ-ӿ]/.test(value)) {
          suspicious.push(`${locale}: ${key} = "${value}"`);
        }
      }
    }
    expect(suspicious).toEqual([]);
  });

  it("registers every namespace file exactly once", () => {
    const names = executiveNamespaces.map(([name]) => name);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toEqual(NAMESPACE_NAMES);
  });

  it("throws when two namespaces define the same key", () => {
    const first: ExecutiveNamespace = {
      tg: { "executive.a.title": "Як" },
      ru: { "executive.a.title": "Один" },
      en: { "executive.a.title": "One" },
    };
    const second: ExecutiveNamespace = {
      tg: { "executive.a.title": "Ду" },
      ru: { "executive.a.title": "Два" },
      en: { "executive.a.title": "Two" },
    };
    expect(() =>
      mergeExecutiveNamespaces(
        [
          ["first", first],
          ["second", second],
        ],
        "tg"
      )
    ).toThrow(/executive\.a\.title/);
  });
});

// ============================================================================
// Васли ГЛОБАЛӢ — маҳз ин ҷо камбудии «луғат дар диск ҳаст, вале ба саҳифа
// намерасад» баста мешавад (дарси `publicContent`/`officeSettings`).
// ============================================================================
describe("executive dictionary wiring", () => {
  it("is registered in DOMAIN_DICTIONARIES exactly once", () => {
    const names = DOMAIN_DICTIONARIES.map(([name]) => name);
    expect(names.filter((name) => name === "executive")).toEqual(["executive"]);
  });

  it("routes every executive key through the global translate()", () => {
    const unreachable: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(executiveMessages[locale])) {
        if (translate(locale, key) !== value) unreachable.push(`${locale}: ${key}`);
      }
    }
    expect(unreachable).toEqual([]);
  });
});

describe("executive module chrome", () => {
  /** Калидҳое, ки БЕ онҳо ягон саҳифаи модул кор карда наметавонад. */
  const REQUIRED_CHROME = [
    "executive.common.moduleName",
    "executive.common.moduleSubtitle",
    "executive.common.loading",
    "executive.common.empty",
    "executive.common.emptyHint",
    "executive.common.noResults",
    "executive.common.noResultsHint",
    "executive.common.noData",
    "executive.common.error",
    "executive.common.errorHint",
    "executive.common.reportHint",
    "executive.common.requestId",
    "executive.common.requiredPermission",
    "executive.common.forbidden",
    "executive.common.forbiddenHint",
    "executive.common.notFound",
    "executive.common.notFoundHint",
    "executive.common.unknown",
    "executive.common.lastUpdated",
    "executive.common.timeAgo",
    "executive.common.justNow",
    "executive.common.dataTable",
  ];

  it("has module name, page states and the last-updated wording", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of REQUIRED_CHROME) {
        if (executiveMessages[locale][key] === undefined) missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("labels every navigation entry of the module (§88)", () => {
    const NAV = [
      "overview",
      "company",
      "portfolio",
      "sales",
      "financial",
      "operations",
      "workforce",
      "customers",
      "risks",
      "alerts",
      "targets",
      "reports",
    ];
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const item of NAV) {
        if (executiveMessages[locale][`executive.nav.${item}`] === undefined) {
          missing.push(`${locale}: ${item}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("has the units the `X дақиқа пеш` badge composes (§98)", () => {
    const UNITS = ["minute", "hour", "day", "month", "percent", "count"];
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const unit of UNITS) {
        if (executiveMessages[locale][`executive.common.unit.${unit}`] === undefined) {
          missing.push(`${locale}: ${unit}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("has the words the risk matrix aria-label composes", () => {
    const KEYS = [
      "executive.risks.likelihood",
      "executive.risks.impact",
      "executive.risks.matrixUnit",
      "executive.risks.matrixTitle",
    ];
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of KEYS) {
        if (executiveMessages[locale][key] === undefined) missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });
});

describe("executive error messages", () => {
  it("has a message for all 17 Phase-10 domain codes in every locale", () => {
    expect(EXECUTIVE_ERROR_CODES).toHaveLength(17);
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of EXECUTIVE_ERROR_CODES) {
        if (executiveMessages[locale][`executive.errors.${code}`] === undefined) {
          missing.push(`${locale}: ${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("has a message for the shared transport error codes too", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of SHARED_ERROR_CODES) {
        if (executiveMessages[locale][`executive.errors.${code}`] === undefined) {
          missing.push(`${locale}: ${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("gives each domain code its own message, not the generic fallback", () => {
    const generic = new Set(
      LOCALES.map((locale) => executiveMessages[locale]["executive.errors.unknown"])
    );
    for (const locale of LOCALES) {
      for (const code of EXECUTIVE_ERROR_CODES) {
        expect(generic.has(executiveErrorMessage(locale, code))).toBe(false);
      }
    }
  });

  it("defines no error key outside the manual list", () => {
    const known = new Set(
      [...EXECUTIVE_ERROR_CODES, ...SHARED_ERROR_CODES, "unknown"].map(
        (code) => `executive.errors.${code}`
      )
    );
    const unexpected = Object.keys(executiveMessages.tg).filter(
      (key) => key.startsWith("executive.errors.") && !known.has(key)
    );
    expect(unexpected).toEqual([]);
  });

  it("falls back to the unknown message for an unmapped code", () => {
    expect(executiveErrorMessage("tg", "totally_unknown_code")).toBe(
      executiveMessages.tg["executive.errors.unknown"]
    );
  });

  it("prefers an explicit fallback over the unknown message", () => {
    expect(executiveErrorMessage("ru", "totally_unknown_code", "backend text")).toBe(
      "backend text"
    );
  });
});

describe("executive enum labels (§127)", () => {
  it("labels every enum code in every locale", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const [group, codes] of Object.entries(ENUM_GROUPS)) {
        for (const code of codes) {
          if (executiveMessages[locale][`executive.${group}.${code}`] === undefined) {
            missing.push(`${locale}: executive.${group}.${code}`);
          }
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("defines no enum key outside the manual list", () => {
    const known = new Set<string>();
    for (const [group, codes] of Object.entries(ENUM_GROUPS)) {
      for (const code of codes) known.add(`executive.${group}.${code}`);
    }
    const enumPrefixes = Object.keys(ENUM_GROUPS).map((group) => `executive.${group}.`);
    const unexpected = Object.keys(executiveMessages.tg).filter(
      (key) => enumPrefixes.some((prefix) => key.startsWith(prefix)) && !known.has(key)
    );
    expect(unexpected).toEqual([]);
  });

  it("keeps every enum group inside the namespace that owns it", () => {
    const owners = new Map(executiveNamespaces);
    const wrong: string[] = [];
    for (const [group, namespaceName] of Object.entries(ENUM_GROUP_OWNER)) {
      const namespace = owners.get(namespaceName);
      if (namespace === undefined) {
        wrong.push(`${group}: namespace «${namespaceName}» нест`);
        continue;
      }
      for (const code of ENUM_GROUPS[group] ?? []) {
        if (namespace.tg[`executive.${group}.${code}`] === undefined) {
          wrong.push(`${namespaceName}: executive.${group}.${code}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it("never shows the raw backend code to the user", () => {
    const raw: string[] = [];
    for (const locale of LOCALES) {
      for (const [group, codes] of Object.entries(ENUM_GROUPS)) {
        for (const code of codes) {
          if (executiveStatusLabel(locale, group, code) === code) {
            raw.push(`${locale}: ${group}.${code}`);
          }
        }
      }
    }
    expect(raw).toEqual([]);
  });

  it("falls back to the raw code for an unknown enum value", () => {
    expect(executiveStatusLabel("tg", "riskLevel", "brand_new_level")).toBe("brand_new_level");
    expect(executiveStatusLabel("en", "totallyUnknownGroup", "x")).toBe("x");
  });

  it("returns an empty string for an empty code", () => {
    for (const locale of LOCALES) {
      expect(executiveStatusLabel(locale, "riskLevel", "")).toBe("");
    }
  });
});

describe("executive KPI names (§31–43)", () => {
  it("names every KPI of every domain in every locale", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const [group, names] of Object.entries(KPI_GROUPS)) {
        for (const name of names) {
          if (executiveMessages[locale][`executive.kpi.${group}.${name}`] === undefined) {
            missing.push(`${locale}: executive.kpi.${group}.${name}`);
          }
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("defines no KPI key outside the manual list", () => {
    const known = new Set<string>();
    for (const [group, names] of Object.entries(KPI_GROUPS)) {
      for (const name of names) known.add(`executive.kpi.${group}.${name}`);
    }
    for (const code of BACKEND_KPI_CODES) known.add(`executive.kpi.${code}.name`);
    for (const domain of BACKEND_KPI_DOMAINS) known.add(`executive.kpi.domain.${domain}`);
    for (const unit of BACKEND_KPI_UNITS) known.add(`executive.kpi.unit.${unit}`);
    for (const direction of BACKEND_KPI_DIRECTIONS) {
      known.add(`executive.kpi.direction.${direction}`);
    }
    const unexpected = Object.keys(executiveMessages.tg).filter(
      (key) => key.startsWith("executive.kpi.") && !known.has(key)
    );
    expect(unexpected).toEqual([]);
  });

  it("covers all seven executive domains", () => {
    expect(Object.keys(KPI_GROUPS).sort()).toEqual([
      "company",
      "customers",
      "financial",
      "operations",
      "portfolio",
      "sales",
      "workforce",
    ]);
  });
});

// ============================================================================
// Қарордоди backend — маҳз ин блок «коди хом дар экран»-ро мебандад: ҳар
// рӯйхат аз худи Python нусхабардорӣ шудааст, на аз луғати TypeScript.
// ============================================================================
describe("executive backend contract", () => {
  it("names every KPI of the backend registry", () => {
    expect(BACKEND_KPI_CODES).toHaveLength(53);
    expect(new Set(BACKEND_KPI_CODES).size).toBe(BACKEND_KPI_CODES.length);
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of BACKEND_KPI_CODES) {
        if (executiveMessages[locale][`executive.kpi.${code}.name`] === undefined) {
          missing.push(`${locale}: executive.kpi.${code}.name`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("labels every KPI domain, unit and direction of the registry", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const domain of BACKEND_KPI_DOMAINS) {
        if (executiveMessages[locale][`executive.kpi.domain.${domain}`] === undefined) {
          missing.push(`${locale}: domain.${domain}`);
        }
      }
      for (const unit of BACKEND_KPI_UNITS) {
        if (executiveMessages[locale][`executive.kpi.unit.${unit}`] === undefined) {
          missing.push(`${locale}: unit.${unit}`);
        }
      }
      for (const direction of BACKEND_KPI_DIRECTIONS) {
        if (executiveMessages[locale][`executive.kpi.direction.${direction}`] === undefined) {
          missing.push(`${locale}: direction.${direction}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("translates every action-required reason_key of the backend", () => {
    expect(BACKEND_ACTION_CODES).toHaveLength(9);
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of BACKEND_ACTION_CODES) {
        if (executiveMessages[locale][`executive.action.${code}`] === undefined) {
          missing.push(`${locale}: executive.action.${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("defines no action key outside the manual list", () => {
    // `executive.action.<code>` коди НУҚТАДОР дорад (`schedule.delay`),
    // бинобар ин тести умумии enum ба он намерасад — санҷиш ин ҷост.
    const known = new Set(BACKEND_ACTION_CODES.map((code) => `executive.action.${code}`));
    const unexpected = Object.keys(executiveMessages.tg).filter(
      (key) => key.startsWith("executive.action.") && !known.has(key)
    );
    expect(unexpected).toEqual([]);
  });

  it("translates every health reason_key of the backend", () => {
    const keys = Object.entries(BACKEND_HEALTH_REASONS).flatMap(([dimension, reasons]) =>
      reasons.map((reason) => `executive.health.${dimension}.${reason}`)
    );
    expect(keys).toHaveLength(36);
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of keys) {
        if (executiveMessages[locale][key] === undefined) missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("covers the six health dimensions of `services_health.DIMENSION_CODES`", () => {
    expect(Object.keys(BACKEND_HEALTH_REASONS)).toEqual([
      "schedule",
      "cost",
      "quality",
      "procurement",
      "workforce",
      "customer",
    ]);
  });

  it("labels every dashboard card code", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of DASHBOARD_CARD_CODES) {
        if (executiveMessages[locale][`executive.card.${code}`] === undefined) {
          missing.push(`${locale}: executive.card.${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("labels every project section", () => {
    expect(PROJECT_SECTION_CODES).toHaveLength(8);
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of PROJECT_SECTION_CODES) {
        if (executiveMessages[locale][`executive.section.${code}`] === undefined) {
          missing.push(`${locale}: executive.section.${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("labels every project row field", () => {
    expect(BACKEND_PROJECT_FIELDS).toHaveLength(58);
    expect(new Set(BACKEND_PROJECT_FIELDS).size).toBe(BACKEND_PROJECT_FIELDS.length);
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const field of BACKEND_PROJECT_FIELDS) {
        if (executiveMessages[locale][`executive.field.${field}`] === undefined) {
          missing.push(`${locale}: executive.field.${field}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("defines no project field key outside the manual list", () => {
    const known = new Set(BACKEND_PROJECT_FIELDS.map((field) => `executive.field.${field}`));
    const unexpected = Object.keys(executiveMessages.tg).filter(
      (key) => key.startsWith("executive.field.") && !known.has(key)
    );
    expect(unexpected).toEqual([]);
  });

  it("keeps the compare limits of `services_dashboard` in the wording", () => {
    for (const locale of LOCALES) {
      expect(executiveMessages[locale]["executive.compare.tooFew"]).toContain("2");
      expect(executiveMessages[locale]["executive.compare.tooMany"]).toContain("10");
    }
  });
});
