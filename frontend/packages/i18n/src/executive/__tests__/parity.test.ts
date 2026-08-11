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
  //: `models_risk.SYSTEM_RISK_CATEGORY_CODES` — 13 коди системавӣ.
  riskCategory: [
    "schedule",
    "cost",
    "sales",
    "finance",
    "procurement",
    "quality",
    "safety",
    "workforce",
    "customer",
    "legal",
    "technical",
    "external",
    "other",
  ],
  //: `models_risk.RiskStatus`
  riskStatus: [
    "identified",
    "assessing",
    "mitigating",
    "monitoring",
    "accepted",
    "closed",
    "cancelled",
  ],
  //: `models_risk.RiskLevel`
  riskLevel: ["low", "medium", "high", "critical"],
  //: `models_risk.RiskSource`
  riskSource: [
    "manual",
    "schedule",
    "finance",
    "quality",
    "procurement",
    "workforce",
    "customer",
    "system_rule",
  ],
  //: `models_risk.RiskVisibility` (§108)
  riskVisibility: ["normal", "restricted"],
  //: `models_risk.MitigationStatus`
  mitigationStatus: ["planned", "in_progress", "completed", "cancelled"],
  // Зинаҳои матритса — рамзҳои НАМОИШИ UI барои `probability`/`impact` (1..5).
  // Backend рақам медиҳад; рақами урён дар ҳуҷайра маъно надорад.
  riskLikelihood: ["rare", "unlikely", "possible", "likely", "almost_certain"],
  riskImpact: ["negligible", "minor", "moderate", "major", "severe"],
  //: `models_alert.AlertCategory` — 11 домен (§60)
  alertCategory: [
    "schedule",
    "finance",
    "sales",
    "procurement",
    "warehouse",
    "quality",
    "workforce",
    "customer",
    "handover",
    "compliance",
    "system",
  ],
  //: `models_alert.AlertSeverity`
  alertSeverity: ["info", "warning", "high", "critical"],
  //: `models_alert.AlertStatus`
  alertStatus: ["open", "acknowledged", "in_progress", "resolved", "dismissed"],
  //: `models_alert.AlertOperator` — панҷ амал ва бас (§111)
  alertOperator: ["gt", "gte", "lt", "lte", "eq"],
  //: `services_inbox.INBOX_SECTIONS` (§66)
  inboxSection: [
    "critical",
    "due_today",
    "overdue",
    "awaiting_my_decision",
    "acknowledged",
    "resolved",
  ],
  //: `services_dashboard.SEVERITY_WEIGHTS`
  severity: ["critical", "high", "medium", "low"],
  //: `services_dashboard.IMPACT_WEIGHTS`
  impact: ["schedule", "cost", "quality", "customer", "procurement", "workforce"],
  // Калидҳои `services_dashboard._SECTION_FIELDS` ПЛЮС ду `reason_key`-и
  // `services_sections`, ки бо ҳамон префикси `executive.section.` меоянд:
  // `_unavailable()` ва блоки молиявии бе `executive.view_customers`.
  section: [...PROJECT_SECTION_CODES, "scope_not_expressible", "permission_required"],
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
  riskSource: "risk",
  riskVisibility: "risk",
  mitigationStatus: "risk",
  riskLikelihood: "risk",
  riskImpact: "risk",
  alertCategory: "alerts",
  alertSeverity: "alerts",
  alertStatus: "alerts",
  alertOperator: "alerts",
  inboxSection: "inbox",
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
    // `executive.risk.` (танҳо) — `title_key`-и банди inbox барои хавф:
    // `services_inbox._risk_item` онро сахт «executive.risk.item» мегузорад.
    "executive.risk.",
    "executive.riskCategory.",
    "executive.riskStatus.",
    "executive.riskLevel.",
    "executive.riskSource.",
    "executive.riskVisibility.",
    "executive.mitigationStatus.",
    "executive.riskLikelihood.",
    "executive.riskImpact.",
  ],
  alerts: [
    "executive.alerts.",
    // `executive.alert.` (танҳо) — `name_key`-и метрикаҳои `alert_metrics.py`
    // (`executive.alert.metric.<код>`). Он бо `executive.alerts.` бархӯрд
    // намекунад: «alerts.» ҳеҷ гоҳ бо «alert.» сар намешавад.
    "executive.alert.",
    "executive.alertCategory.",
    "executive.alertSeverity.",
    "executive.alertStatus.",
    "executive.alertOperator.",
  ],
  inbox: ["executive.inbox.", "executive.inboxSection."],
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
  // --- 10.7/10.8 ---
  //
  // `executive.sections.` (ҷамъ) бо `executive.section.`-и namespace-и
  // `dashboard` бархӯрд НАМЕКУНАД: «sections.» ҳеҷ гоҳ бо «section.» сар
  // намешавад ва баръакс — ҳамон ҳолати `alerts.`/`alert.`.
  //
  // `executive.finance.` се калиди ҲУШДОРи §70/§71/§73-ро дорад
  // (`note_key`/`disclaimer_key`-и худи backend).
  sections: ["executive.sections.", "executive.finance."],
  // --- 10.9 ---
  // `executive.trend.` (танҳо) — `name_key`-и ченакҳои `services_trends`.
  trends: ["executive.trends.", "executive.trend."],
  search: ["executive.search."],
  reports: ["executive.reports."],
  review: ["executive.review."],
};

const NAMESPACE_NAMES = [
  "common",
  "errors",
  "kpi",
  "health",
  "risk",
  "alerts",
  "inbox",
  "dashboard",
  "portfolio",
  "project",
  "sections",
  "trends",
  "search",
  "reports",
  "review",
];

/**
 * ҲАМАИ 19 коди `backend/apps/executive/alert_metrics.py` — бо ҳамон тартиб.
 *
 * Backend калиди номро ХУДАШ ҳосил мекунад
 * (`name_key = f"executive.alert.metric.{code}"`), бинобар ин як коди
 * фаромӯшшуда дар конструктори қоида коди хомро ба ҷои номи метрика медиҳад.
 */
const BACKEND_ALERT_METRIC_CODES = [
  "schedule.delay_days",
  "schedule.entries_overdue",
  "schedule.milestones_missed",
  "schedule.progress_variance",
  "finance.vac",
  "finance.variance_percent",
  "finance.budget_utilization",
  "quality.defects_critical_open",
  "quality.defects_overdue",
  "quality.tasks_overdue",
  "procurement.orders_overdue",
  "procurement.requests_pending",
  "sales.units_available",
  "sales.sell_through_rate",
  "customer.receivables_overdue",
  "customer.receivables_overdue_items",
  "customer.collection_rate",
  "workforce.present_today",
  "workforce.presence_rate",
];

/**
 * Навъҳои ҳуҷҷат, ки ба бахши «Тасдиқҳои ман» мерасанд (§68).
 *
 * Сарчашма: `procurement.services_approvals._pending_specs()` — маҳз ҳафт
 * банди он. `services_inbox._approval_item` калидро чунин месозад:
 * `f"executive.inbox.approval.{document_type}"`.
 */
const BACKEND_INBOX_APPROVAL_TYPES = ["PR", "PO", "BUD", "EST", "CON", "INV", "CO"];

// ============================================================================
// Phase 10.7 / 10.8 / 10.9 — бахшҳо, тренд, ҷустуҷӯ, ҳисобот, баррасӣ
// ============================================================================

/** Калидҳои `services_sections.SECTION_PERMISSIONS` — ҳашт бахши §95. */
const BACKEND_ANALYTICS_SECTIONS = [
  "sales",
  "finance",
  "construction",
  "procurement",
  "warehouse",
  "workforce",
  "quality",
  "customers",
];

/**
 * ҲАМАИ 12 ченаки `services_trends.TREND_METRICS` бо ҳамон тартиб.
 *
 * Backend калиди номро ХУДАШ ҳосил мекунад
 * (`name_key = f"executive.trend.{code}"`), бинобар ин як коди фаромӯшшуда
 * дар интихобкунандаи тренд коди хомро ба ҷои номи ченак медиҳад (§127).
 */
const BACKEND_TREND_METRIC_CODES = [
  "sales.units_sold",
  "sales.value_sold",
  "cash.collected",
  "customers.receivables_overdue",
  "customers.receivables_overdue_items",
  "construction.progress_actual",
  "finance.budget",
  "finance.actual",
  "finance.forecast",
  "quality.defects_critical_open",
  "workforce.headcount",
  "risk.open_risks",
];

/** `services_trends.TREND_WINDOWS` — §82. */
const BACKEND_TREND_WINDOWS = ["7d", "30d", "90d", "12m"];

/** `services_trends` — ду қимати `source` (§136). */
const BACKEND_TREND_SOURCES = ["snapshot", "live"];

/** Калидҳои `services_search.TYPE_PERMISSIONS` — нӯҳ навъи §87. */
const BACKEND_SEARCH_TYPES = [
  "project",
  "customer",
  "unit",
  "supplier",
  "worker",
  "contract",
  "po",
  "invoice",
  "risk",
];

/** Slug-ҳои `services_reports.REPORTS` — §83. */
const BACKEND_REPORT_SLUGS = [
  "executive-summary",
  "portfolio-review",
  "project-health",
  "sales-inventory",
  "finance",
  "construction",
  "risk",
  "customer-handover",
];

/** `services_reports.FORMATS` — PDF ҚАСДАН нест. */
const BACKEND_REPORT_FORMATS = ["csv", "xlsx"];

/** `services_reports.REVIEW_SECTIONS` — нӯҳ бахши §84 бо тартиби ЧОП. */
const BACKEND_REVIEW_SECTIONS = [
  "overview",
  "portfolio_health",
  "financial",
  "sales",
  "delivery",
  "quality",
  "supply_chain",
  "people",
  "risks_and_actions",
];

/**
 * Кодҳои `services_reports._SUMMARY_RULES`.
 * Backend онҳоро чунин месозад: `f"executive.review.{rule['code']}"`.
 */
const BACKEND_REVIEW_SUMMARY_CODES = [
  "portfolio.critical_projects",
  "portfolio.at_risk_projects",
  "finance.budget_overrun",
  "schedule.delayed_projects",
  "quality.critical_defects",
  "customers.receivables_overdue_items",
];

/**
 * Се калиди ҲУШДОР, ки худи `services_sections` мефиристад.
 *
 * Ҳарду аввал `note_key` мебошанд ва сеюм `disclaimer_key`. Онҳо ихтиёрӣ
 * нестанд: бе онҳо саҳифаи молия маржаро ҳамчун «фоида» мехонд ва пули
 * харидорро ҳамчун захираи пардохти таъминкунанда (§70, §71, §73).
 */
const BACKEND_FINANCE_NOTE_KEYS = [
  "executive.finance.collections_not_project_cost",
  "executive.finance.projected_margin_internal_metric",
  "executive.finance.cash_flow_two_streams",
];

/** Ду `reason_key`-и блоки ДАСТНОРАС (`services_sections`). */
const BACKEND_SECTION_REASON_KEYS = [
  "executive.section.scope_not_expressible",
  "executive.section.permission_required",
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
      // --- бандҳои §122, ки мавҷи 10.7–10.9 илова кард ---
      "finance",
      "construction",
      "procurement",
      "warehouse",
      "quality",
      "trends",
      "review",
      "riskMatrix",
      "inbox",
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

  it("names every alert metric of the backend registry (§111)", () => {
    expect(BACKEND_ALERT_METRIC_CODES).toHaveLength(19);
    expect(new Set(BACKEND_ALERT_METRIC_CODES).size).toBe(BACKEND_ALERT_METRIC_CODES.length);
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of BACKEND_ALERT_METRIC_CODES) {
        if (executiveMessages[locale][`executive.alert.metric.${code}`] === undefined) {
          missing.push(`${locale}: executive.alert.metric.${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("defines no `executive.alert.` key outside the metric registry", () => {
    // Коди метрика НУҚТАДОР аст (`schedule.delay_days`), бинобар ин тести
    // умумии enum ба он намерасад — санҷиш маҳз ин ҷост.
    const known = new Set(
      BACKEND_ALERT_METRIC_CODES.map((code) => `executive.alert.metric.${code}`)
    );
    const unexpected = Object.keys(executiveMessages.tg).filter(
      (key) => key.startsWith("executive.alert.") && !known.has(key)
    );
    expect(unexpected).toEqual([]);
  });

  it("names every document type the inbox approvals section can show (§68)", () => {
    expect(BACKEND_INBOX_APPROVAL_TYPES).toHaveLength(7);
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const type of BACKEND_INBOX_APPROVAL_TYPES) {
        if (executiveMessages[locale][`executive.inbox.approval.${type}`] === undefined) {
          missing.push(`${locale}: executive.inbox.approval.${type}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("defines no approval key outside the manual list", () => {
    const known = new Set(
      BACKEND_INBOX_APPROVAL_TYPES.map((type) => `executive.inbox.approval.${type}`)
    );
    const unexpected = Object.keys(executiveMessages.tg).filter(
      (key) => key.startsWith("executive.inbox.approval.") && !known.has(key)
    );
    expect(unexpected).toEqual([]);
  });

  it("labels every inbox item kind", () => {
    const KINDS = ["alert", "risk", "approval"];
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const kind of KINDS) {
        if (executiveMessages[locale][`executive.inbox.kind.${kind}`] === undefined) {
          missing.push(`${locale}: ${kind}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("translates the `title_key` the inbox gives to a register risk", () => {
    // `services_inbox._risk_item` онро сахт мегузорад — калиди ҳалнашуда дар
    // рӯйхати роҳбар матни «executive.risk.item»-и хом медод.
    for (const locale of LOCALES) {
      expect(executiveMessages[locale]["executive.risk.item"]).toBeDefined();
    }
  });

  it("keeps the compare limits of `services_dashboard` in the wording", () => {
    for (const locale of LOCALES) {
      expect(executiveMessages[locale]["executive.compare.tooFew"]).toContain("2");
      expect(executiveMessages[locale]["executive.compare.tooMany"]).toContain("10");
    }
  });
});

// ============================================================================
// Phase 10.7 / 10.8 — бахшҳои аналитикӣ
// ============================================================================
describe("executive analytics sections (§95)", () => {
  const missingKeys = (keys: readonly string[]): string[] => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of keys) {
        if (executiveMessages[locale][key] === undefined) missing.push(`${locale}: ${key}`);
      }
    }
    return missing;
  };

  it("names and describes every one of the eight sections", () => {
    expect(BACKEND_ANALYTICS_SECTIONS).toHaveLength(8);
    const keys = BACKEND_ANALYTICS_SECTIONS.flatMap((code) => [
      `executive.sections.${code}.title`,
      `executive.sections.${code}.subtitle`,
    ]);
    expect(missingKeys(keys)).toEqual([]);
  });

  it("explains an unavailable block instead of leaving it empty", () => {
    // Блоки `{available: false}` ХАТО нест ва «холӣ» низ нест — бе ин ду матн
    // корбар сабабро ҳеҷ гоҳ намефаҳмид.
    expect(
      missingKeys(["executive.sections.unavailable", "executive.sections.unavailableHint"])
    ).toEqual([]);
  });

  it("translates both `reason_key`s the backend sends for a blocked block", () => {
    expect(missingKeys(BACKEND_SECTION_REASON_KEYS)).toEqual([]);
  });

  it("carries the §70/§71/§73 warning texts the backend asks for by key", () => {
    // Ин се калид АЙНАН аз `note_key`/`disclaimer_key`-и Python меоянд.
    expect(BACKEND_FINANCE_NOTE_KEYS).toHaveLength(3);
    expect(missingKeys(BACKEND_FINANCE_NOTE_KEYS)).toEqual([]);
  });

  it("never calls the projected margin a profit", () => {
    // §71 — маҳз ҳамин калима набояд бошад: рақам фоидаи баҳисобгирӣ НЕСТ.
    const forbidden: Record<Locale, readonly string[]> = {
      tg: ["фоидаи софи", "фоидаи ширкат"],
      ru: ["чистая прибыль", "прибыль компании"],
      en: ["net profit", "company profit"],
    };
    const wrong: string[] = [];
    for (const locale of LOCALES) {
      const margin = executiveMessages[locale]["executive.sections.finance.projectedMargin"] ?? "";
      const disclaimer =
        executiveMessages[locale]["executive.finance.projected_margin_internal_metric"] ?? "";
      for (const word of forbidden[locale]) {
        if (margin.toLowerCase().includes(word)) wrong.push(`${locale}: title/${word}`);
        // Дар матни ҳушдор калима метавонад бо инкор ояд («на фоида»), вале
        // дар САРЛАВҲА ҳеҷ гоҳ. Санҷиши сарлавҳа сахт аст, ҳушдор — не.
      }
      expect(disclaimer.length).toBeGreaterThan(20);
    }
    expect(wrong).toEqual([]);
  });

  it("defines no `executive.finance.` key outside the backend list", () => {
    const known = new Set(BACKEND_FINANCE_NOTE_KEYS);
    const unexpected = Object.keys(executiveMessages.tg).filter(
      (key) => key.startsWith("executive.finance.") && !known.has(key)
    );
    expect(unexpected).toEqual([]);
  });
});

// ============================================================================
// Phase 10.9 — тренд, ҷустуҷӯ, ҳисобот ва баррасӣ
// ============================================================================
describe("executive trends (§82, §136)", () => {
  it("names every trend metric of the backend registry", () => {
    expect(BACKEND_TREND_METRIC_CODES).toHaveLength(12);
    expect(new Set(BACKEND_TREND_METRIC_CODES).size).toBe(BACKEND_TREND_METRIC_CODES.length);
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of BACKEND_TREND_METRIC_CODES) {
        if (executiveMessages[locale][`executive.trend.${code}`] === undefined) {
          missing.push(`${locale}: executive.trend.${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("defines no `executive.trend.` key outside the metric registry", () => {
    // Коди ченак НУҚТАДОР аст (`sales.units_sold`), бинобар ин тести умумии
    // enum ба он намерасад — санҷиш маҳз ин ҷост.
    const known = new Set(
      BACKEND_TREND_METRIC_CODES.map((code) => `executive.trend.${code}`)
    );
    const unexpected = Object.keys(executiveMessages.tg).filter(
      (key) => key.startsWith("executive.trend.") && !known.has(key)
    );
    expect(unexpected).toEqual([]);
  });

  it("labels every window and both `source` values", () => {
    const keys = [
      ...BACKEND_TREND_WINDOWS.map((code) => `executive.trends.window.${code}`),
      ...BACKEND_TREND_SOURCES.map((code) => `executive.trends.source.${code}`),
      ...BACKEND_TREND_SOURCES.map((code) => `executive.trends.sourceHint.${code}`),
    ];
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of keys) {
        if (executiveMessages[locale][key] === undefined) missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("gives `snapshot` and `live` two DIFFERENT texts (§136)", () => {
    // Ҳамон матн барои ҳарду маънои онро дошт, ки роҳбар таърих ва як нуқтаи
    // имрӯзаро якхела мехонад — маҳз он чизе, ки §136 мебандад.
    for (const locale of LOCALES) {
      expect(executiveMessages[locale]["executive.trends.source.snapshot"]).not.toBe(
        executiveMessages[locale]["executive.trends.source.live"]
      );
    }
  });
});

describe("executive global search (§87, §135)", () => {
  it("labels every searchable type of the backend", () => {
    expect(BACKEND_SEARCH_TYPES).toHaveLength(9);
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const type of BACKEND_SEARCH_TYPES) {
        if (executiveMessages[locale][`executive.search.type.${type}`] === undefined) {
          missing.push(`${locale}: ${type}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("defines no search type key outside the manual list", () => {
    const known = new Set(
      BACKEND_SEARCH_TYPES.map((type) => `executive.search.type.${type}`)
    );
    const unexpected = Object.keys(executiveMessages.tg).filter(
      (key) => key.startsWith("executive.search.type.") && !known.has(key)
    );
    expect(unexpected).toEqual([]);
  });
});

describe("executive reports (§83, §134)", () => {
  it("names every report slug and both formats", () => {
    expect(BACKEND_REPORT_SLUGS).toHaveLength(8);
    const keys = [
      ...BACKEND_REPORT_SLUGS.map((slug) => `executive.reports.slug.${slug}`),
      ...BACKEND_REPORT_FORMATS.map((format) => `executive.reports.format.${format}`),
    ];
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of keys) {
        if (executiveMessages[locale][key] === undefined) missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("defines no report slug key outside the manual list", () => {
    const known = new Set(
      BACKEND_REPORT_SLUGS.map((slug) => `executive.reports.slug.${slug}`)
    );
    const unexpected = Object.keys(executiveMessages.tg).filter(
      (key) => key.startsWith("executive.reports.slug.") && !known.has(key)
    );
    expect(unexpected).toEqual([]);
  });

  it("mentions that PDF does not exist", () => {
    // Дар лоиҳа инфрасохтори PDF нест ва корбар бояд сабабро бидонад,
    // вагарна ӯ онро абадан ҷустуҷӯ мекунад.
    for (const locale of LOCALES) {
      expect(executiveMessages[locale]["executive.reports.noPdf"]).toContain("PDF");
    }
  });
});

describe("executive weekly review (§84)", () => {
  it("names all nine sections in the backend order", () => {
    expect(BACKEND_REVIEW_SECTIONS).toHaveLength(9);
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of BACKEND_REVIEW_SECTIONS) {
        if (executiveMessages[locale][`executive.review.section.${code}`] === undefined) {
          missing.push(`${locale}: ${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("translates every `reason_key` the rule-based summary can emit", () => {
    expect(BACKEND_REVIEW_SUMMARY_CODES).toHaveLength(6);
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of BACKEND_REVIEW_SUMMARY_CODES) {
        if (executiveMessages[locale][`executive.review.${code}`] === undefined) {
          missing.push(`${locale}: executive.review.${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("distinguishes «no access» from «no data»", () => {
    // Бахши `null` маънои «шумо инро намебинед»-ро дорад. Агар он ҳамон
    // матни «маълумот нест»-ро мегирифт, роҳбар қарори нодуруст мегирифт.
    for (const locale of LOCALES) {
      expect(executiveMessages[locale]["executive.review.noAccess"]).not.toBe(
        executiveMessages[locale]["executive.common.empty"]
      );
      expect(executiveMessages[locale]["executive.review.noAccessHint"]).toBeDefined();
    }
  });
});
