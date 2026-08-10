// Доимиҳои workspace-и МОЛИЯ (Phase 7): иҷозатҳо, роҳҳо, namespace-ҳои i18n,
// пешфарзи филтрҳо ва матритсаи амалҳои иҷозатдодашуда.
//
// Ин файл ҲЕҶ дархост намефиристад ва ҳеҷ компонент намесозад — танҳо
// қиматҳои собит, то ҳам саҳифа ва ҳам тест онро бе дарахти React ворид
// кунанд.

import type { BudgetStatus, EstimateStatus, FinancePermission, FinancialPeriodStatus } from "@buildhub/types";

// =============================================================================
// 1. Иҷозатҳо (аз `apps/permissions/constants.py`)
// =============================================================================
//
// ЭЗОҲ: пойдевор (кодҳои хароҷот, категория, марказ, давра) иҷозати ҶУДО
// НАДОРАД — `views_foundation.MANAGE_PERMISSION` маҳз `finance.manage_budget`
// аст. Барои ҳамин `manageFoundation` alias аст, на рамзи нав: агар backend
// рӯзе иҷозати худро гирад, танҳо ҳамин ЯК сатр иваз мешавад.

export const FINANCE_PERMISSIONS = {
  view: "finance.view",
  manageBudget: "finance.manage_budget",
  approveBudget: "finance.approve_budget",
  manageEstimate: "finance.manage_estimate",
  manageContract: "finance.manage_contract",
  approveContract: "finance.approve_contract",
  manageInvoice: "finance.manage_invoice",
  approveInvoice: "finance.approve_invoice",
  recordPayment: "finance.record_payment",
  manageCost: "finance.manage_cost",
  manageForecast: "finance.manage_forecast",
  manageChangeOrder: "finance.manage_change_order",
  approveChangeOrder: "finance.approve_change_order",
  viewSensitive: "finance.view_sensitive",
  export: "finance.export",
} as const satisfies Record<string, FinancePermission>;

/** Пойдевор бо ҳамон иҷозати буҷет идора мешавад (ниг. шарҳи боло). */
export const MANAGE_FOUNDATION: FinancePermission = FINANCE_PERMISSIONS.manageBudget;

// =============================================================================
// 2. Роҳҳо (§21) — ҳар истиноди UI аз ҳамин ҷо меояд
// =============================================================================

export const financeRoutes = {
  settings: "/finance/settings",
  costCodes: "/finance/cost-codes",
  projects: "/finance/projects",
  project: (projectId: string): string => `/finance/projects/${projectId}`,
  projectBudget: (projectId: string): string => `/finance/projects/${projectId}/budget`,
  projectBudgetVersions: (projectId: string): string =>
    `/finance/projects/${projectId}/budget/versions`,
  projectBudgetImport: (projectId: string): string =>
    `/finance/projects/${projectId}/budget/import`,
  estimates: "/finance/estimates",
  estimate: (estimateId: string): string => `/finance/estimates/${estimateId}`,
  boq: "/finance/boq",
  boqDocument: (boqId: string): string => `/finance/boq/${boqId}`,
} as const;

// =============================================================================
// 3. Namespace-ҳои i18n барои нишонаҳо
// =============================================================================

export const FINANCE_NAMESPACES = {
  costCategoryKind: "finance.costCategoryKind",
  costCenterKind: "finance.costCenterKind",
  periodStatus: "finance.periodStatus",
  budgetStatus: "finance.budgetStatus",
  budgetLineSource: "finance.budgetLineSource",
  estimateStatus: "finance.estimateStatus",
  estimateKind: "finance.estimateKind",
  compareRowStatus: "finance.compareRowStatus",
} as const;

// =============================================================================
// 4. Пешфарзи филтрҳо (номҳо АЙНАН аз `filterset_fields`-и backend)
// =============================================================================
//
// ҚОИДА: ҳар филтр пешфарзи ХОЛӢ (`""`) дорад, то `useQueryState` онро аз URL
// ҳазф кунад. `ordering` қасдан фиристода намешавад — пешфарзи худи ViewSet
// амал мекунад.

export const COST_CODE_FILTER_DEFAULTS = {
  search: "",
  category: "",
  is_active: "",
};
export type CostCodeFilterValues = typeof COST_CODE_FILTER_DEFAULTS;

export const COST_CENTER_FILTER_DEFAULTS = {
  search: "",
  kind: "",
  is_active: "",
};
export type CostCenterFilterValues = typeof COST_CENTER_FILTER_DEFAULTS;

export const PERIOD_FILTER_DEFAULTS = {
  year: "",
  status: "",
};
export type PeriodFilterValues = typeof PERIOD_FILTER_DEFAULTS;

export const BUDGET_LINE_FILTER_DEFAULTS = {
  search: "",
  cost_code: "",
  category: "",
  source: "",
};
export type BudgetLineFilterValues = typeof BUDGET_LINE_FILTER_DEFAULTS;

export const ESTIMATE_FILTER_DEFAULTS = {
  search: "",
  status: "",
  project: "",
};
export type EstimateFilterValues = typeof ESTIMATE_FILTER_DEFAULTS;

// --- аз сатри филтр ба параметри ТИПНОКи дархост -------------------------------
//
// Филтрҳо дар URL ҳамеша САТРанд, вале типҳои `@buildhub/types` рамзи танг
// мехоҳанд (`BudgetStatus`, `EstimateKind`…). Се ёвари зер маҳз ҳамон гузаришро
// мекунанд — БЕ `as`-и кӯр: қимати ношинос ба `undefined` меафтад ва филтр
// умуман фиристода намешавад, на ин ки сервер 400 диҳад.

/** Рамзи маълум ё `undefined` (ҳам холӣ, ҳам ношинос). */
export function pickEnum<T extends string>(value: string, allowed: readonly T[]): T | undefined {
  return (allowed as readonly string[]).includes(value) ? (value as T) : undefined;
}

/** UUID-и филтр: сатри холӣ -> `undefined`, то `?project=` ба сервер наравад. */
export function pickId(value: string): string | undefined {
  return value === "" ? undefined : value;
}

/** `"true"`/`"false"` -> boolean; ҳар чизи дигар -> `undefined`. */
export function pickBoolean(value: string): boolean | undefined {
  if (value === "true") return true;
  if (value === "false") return false;
  return undefined;
}

/** Адади бутуни мусбат ё `undefined` (масалан соли давра). */
export function pickPositiveInt(value: string): number | undefined {
  if (!/^\d+$/.test(value)) return undefined;
  const parsed = Number.parseInt(value, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
}

// =============================================================================
// 5. Амалҳои иҷозатдодашуда: status + permission -> тугмаҳо
// =============================================================================
//
// Backend барои Phase 7 endpoint-и `allowed-actions` НАДОРАД, бинобар ин
// матритсаи гузаришҳо ин ҷо АЙНАН аз қабати service навишта шудааст:
// `services_budget.TRANSITIONS`, `services_estimate.TRANSITIONS` ва
// `services_periods.STATUS_TRANSITIONS`. Иҷозатҳо аз `required_permissions`-и
// ҳамон viewset-ҳо. Ин танҳо ГЕЙТИ UI аст: қарори ниҳоӣ аз они сервер аст ва
// ҷавоби 422/403 дар саҳифа graceful нишон дода мешавад.

export interface FinanceActionSpec<TAction extends string> {
  /** Номи амал — айнан номи методи api-client. */
  action: TAction;
  /** Калиди i18n-и тугма. */
  labelKey: string;
  /** Иҷозати лозима барои НИШОН ДОДАНИ тугма. */
  permission: FinancePermission;
  /** Амали бебозгашт — диалог огоҳии сурх мегирад. */
  danger?: boolean;
  /** Майдони сабаб дар диалог ҲАТМӢ бошад (serializer-и backend талаб мекунад). */
  requiresReason?: boolean;
}

// --- буҷет --------------------------------------------------------------------

export type BudgetAction = "submit" | "approve" | "reject" | "cancel" | "createRevision";

const BUDGET_ACTION_SPECS: Record<BudgetAction, FinanceActionSpec<BudgetAction>> = {
  submit: {
    action: "submit",
    labelKey: "finance.common.action.submit",
    permission: FINANCE_PERMISSIONS.manageBudget,
  },
  approve: {
    action: "approve",
    labelKey: "finance.common.action.approve",
    permission: FINANCE_PERMISSIONS.approveBudget,
  },
  reject: {
    action: "reject",
    labelKey: "finance.common.action.reject",
    // `BudgetRejectSerializer` сабабро ҲАТМӢ мекунад.
    permission: FINANCE_PERMISSIONS.approveBudget,
    danger: true,
    requiresReason: true,
  },
  cancel: {
    action: "cancel",
    labelKey: "finance.common.action.cancelDocument",
    // `required_permissions["cancel"] = APPROVE_BUDGET` — на `manage`.
    permission: FINANCE_PERMISSIONS.approveBudget,
    danger: true,
  },
  createRevision: {
    action: "createRevision",
    labelKey: "finance.common.action.revise",
    permission: FINANCE_PERMISSIONS.manageBudget,
  },
};

/** `services_budget.TRANSITIONS` + амали ҷудогонаи `create-revision`. */
const BUDGET_TRANSITIONS: Record<BudgetStatus, readonly BudgetAction[]> = {
  draft: ["submit", "cancel"],
  submitted: ["approve", "reject", "cancel"],
  // `approved -> superseded` танҳо аз ТАСДИҚи версияи нав рух медиҳад,
  // бинобар ин тугмаи мустақими «superseded» вуҷуд надорад.
  approved: ["createRevision", "cancel"],
  superseded: [],
  cancelled: [],
};

export function budgetActionsFor(
  status: BudgetStatus,
  hasPermission: (code: string) => boolean
): FinanceActionSpec<BudgetAction>[] {
  return (BUDGET_TRANSITIONS[status] ?? [])
    .map((action) => BUDGET_ACTION_SPECS[action])
    .filter((spec) => hasPermission(spec.permission));
}

/** Оё сарлавҳа ва сатрҳо ҳоло таҳриршавандаанд (`services_budget.EDITABLE_STATUSES`)? */
export function isBudgetEditable(status: BudgetStatus): boolean {
  return status === "draft" || status === "submitted";
}

// --- смета ва BOQ ---------------------------------------------------------------

export type EstimateAction =
  | "submit"
  | "approve"
  | "reject"
  | "cancel"
  | "createBudgetDraft";

const ESTIMATE_ACTION_SPECS: Record<EstimateAction, FinanceActionSpec<EstimateAction>> = {
  submit: {
    action: "submit",
    labelKey: "finance.common.action.submit",
    permission: FINANCE_PERMISSIONS.manageEstimate,
  },
  approve: {
    action: "approve",
    labelKey: "finance.common.action.approve",
    // Ниг. `views_estimate`: иҷозати ҷудогонаи тасдиқи смета НЕСТ.
    permission: FINANCE_PERMISSIONS.approveBudget,
  },
  reject: {
    action: "reject",
    labelKey: "finance.common.action.reject",
    permission: FINANCE_PERMISSIONS.approveBudget,
    danger: true,
    requiresReason: true,
  },
  cancel: {
    action: "cancel",
    labelKey: "finance.common.action.cancelDocument",
    permission: FINANCE_PERMISSIONS.approveBudget,
    danger: true,
    // `EstimateRejectSerializer` ҳам барои `cancel` истифода мешавад — сабаб ҳатмист.
    requiresReason: true,
  },
  createBudgetDraft: {
    action: "createBudgetDraft",
    labelKey: "finance.estimates.budgetDraftTitle",
    // Натиҷа БУҶЕТ аст, бинобар ин иҷозати буҷет лозим аст.
    permission: FINANCE_PERMISSIONS.manageBudget,
  },
};

const ESTIMATE_TRANSITIONS: Record<EstimateStatus, readonly EstimateAction[]> = {
  draft: ["submit", "cancel"],
  submitted: ["approve", "reject", "cancel"],
  approved: ["createBudgetDraft", "cancel"],
  superseded: [],
  cancelled: [],
};

export function estimateActionsFor(
  status: EstimateStatus,
  hasPermission: (code: string) => boolean
): FinanceActionSpec<EstimateAction>[] {
  return (ESTIMATE_TRANSITIONS[status] ?? [])
    .map((action) => ESTIMATE_ACTION_SPECS[action])
    .filter((spec) => hasPermission(spec.permission));
}

export function isEstimateEditable(status: EstimateStatus): boolean {
  return status === "draft" || status === "submitted";
}

// --- давраи молиявӣ -------------------------------------------------------------

export type PeriodAction = "close" | "reopen" | "lock";

const PERIOD_ACTION_SPECS: Record<PeriodAction, FinanceActionSpec<PeriodAction>> = {
  close: {
    action: "close",
    labelKey: "finance.common.action.close",
    permission: MANAGE_FOUNDATION,
  },
  reopen: {
    action: "reopen",
    labelKey: "finance.common.action.reopen",
    permission: MANAGE_FOUNDATION,
  },
  lock: {
    action: "lock",
    labelKey: "finance.common.action.lock",
    permission: MANAGE_FOUNDATION,
    // `locked` бозгашт НАДОРАД — диалог бояд инро сурх бигӯяд.
    danger: true,
  },
};

/** `services_periods.STATUS_TRANSITIONS`. */
const PERIOD_TRANSITIONS: Record<FinancialPeriodStatus, readonly PeriodAction[]> = {
  open: ["close", "lock"],
  closed: ["reopen", "lock"],
  locked: [],
};

export function periodActionsFor(
  status: FinancialPeriodStatus,
  hasPermission: (code: string) => boolean
): FinanceActionSpec<PeriodAction>[] {
  return (PERIOD_TRANSITIONS[status] ?? [])
    .map((action) => PERIOD_ACTION_SPECS[action])
    .filter((spec) => hasPermission(spec.permission));
}

// =============================================================================
// 6. Ёварони хурди намоиш
// =============================================================================

/** Матни санаи ISO ё fallback. */
export function dateText(value: string | null | undefined, fallback = "—"): string {
  if (value === null || value === undefined || value === "") return fallback;
  return value.slice(0, 10);
}

/** ID-и кӯтоҳ барои сатрҳое, ки рақами хондашаванда надоранд. */
export function shortId(id: string): string {
  return id.length > 8 ? id.slice(0, 8) : id;
}

/** `2026` + `8` -> `2026-08`. Танҳо матн — ҳеҷ тақвим. */
export function periodLabel(year: number, month: number): string {
  const padded = month < 10 ? `0${month}` : String(month);
  return `${year}-${padded}`;
}

/** Номи намоиши ҳуҷҷат: рақами сервер, вагарна ID-и кӯтоҳ. */
export function documentLabel(number: string, id: string): string {
  return number === "" ? shortId(id) : number;
}
