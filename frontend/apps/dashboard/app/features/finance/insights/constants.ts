// Доимиҳои workspace-и INSIGHTS-и молия (Phase 7): иҷозатҳо, роҳҳо,
// namespace-ҳои i18n, пешфарзи филтрҳо, матритсаи амалҳо ва тавсифи огоҳиҳо.
//
// Ин файл ҲЕҶ дархост намефиристад ва ҳеҷ компонент намесозад — танҳо
// қиматҳои собит, то ҳам саҳифа ва ҳам тест онро бе дарахти React ворид
// кунанд.

import type {
  ChangeOrderStatus,
  CostBasis,
  CostTransactionStatus,
  CostTransferStatus,
  FinanceAlertCode,
  FinanceAlertSeverity,
  FinancePermission,
} from "@buildhub/types/src/finance";

// =============================================================================
// 1. Иҷозатҳо (аз `apps/permissions/constants.py`)
// =============================================================================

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

// =============================================================================
// 2. Роҳҳо — ҳар истиноди UI аз ҳамин ҷо меояд
// =============================================================================
//
// ЭЗОҲ: чанд роҳ ба саҳифаҳои агентҳои ДИГАР (буҷет, шартнома, ҳисобнома)
// ишора мекунанд. Онҳо ин ҷо ошкоро номбар шудаанд, то огоҳиҳои dashboard
// ҳадафи дурустро гиранд ва ҳангоми тағйири сохтори роҳҳо ЯК файл ислоҳ шавад.

export const financeRoutes = {
  home: "/finance",
  costs: "/finance/costs",
  changeOrders: "/finance/change-orders",
  changeOrderNew: "/finance/change-orders/new",
  changeOrder: (id: string): string => `/finance/change-orders/${id}`,
  reports: "/finance/reports",

  // зерсаҳифаҳои лоиҳа (форecast/cash-flow — аз они ҳамин workspace)
  projectForecast: (projectId: string): string => `/finance/projects/${projectId}/forecast`,
  projectCashFlow: (projectId: string): string => `/finance/projects/${projectId}/cash-flow`,

  // саҳифаҳои соҳибони дигар — танҳо ҳамчун ҲАДАФИ истинод
  project: (projectId: string): string => `/finance/projects/${projectId}`,
  // `budgets: "/finance/budgets"` бардошта шуд (Phase 18): чунин саҳифа ҳеҷ
  // гоҳ вуҷуд надошт. Буҷет ҳамеша ба ЛОИҲА тааллуқ дорад ва дар
  // `/finance/projects/{projectId}/budget` кушода мешавад — рӯйхати умумии
  // буҷетҳо экрани мустақил надорад.
  contracts: "/finance/contracts",
  contract: (id: string): string => `/finance/contracts/${id}`,
  commitments: "/finance/commitments",
  invoices: "/finance/invoices",
  invoice: (id: string): string => `/finance/invoices/${id}`,

  // Phase 6 — фармоиши харид воқеан вуҷуд дорад
  purchaseOrder: (id: string): string => `/procurement/purchase-orders/${id}`,
} as const;

// =============================================================================
// 3. Namespace-ҳои i18n барои нишонаҳо
// =============================================================================

export const FINANCE_NAMESPACES = {
  costBasis: "finance.costBasis",
  costSourceType: "finance.costSourceType",
  costStatus: "finance.costStatus",
  transferStatus: "finance.transferStatus",
  changeType: "finance.changeType",
  changeOrderStatus: "finance.changeOrderStatus",
  impactTarget: "finance.impactTarget",
  etcMethod: "finance.etcMethod",
  alertCode: "finance.alertCode",
  alertSeverity: "finance.alertSeverity",
  reportSlug: "finance.reportSlug",
  reportFormat: "finance.reportFormat",
} as const;

// =============================================================================
// 4. Пешфарзи филтрҳо (номҳо АЙНАН аз `filterset_fields`-и backend)
// =============================================================================
//
// ҚОИДА: ҳар филтр пешфарзи ХОЛӢ (`""`) дорад, то `useQueryState` онро аз URL
// ҳазф кунад. `ordering` қасдан фиристода намешавад — пешфарзи худи ViewSet
// амал мекунад.
//
// *** ЧАРО `basis` ПЕШФАРЗИ `"actual"` ДОРАД, НА `""` ***
// Се ченак (`accrual`/`actual`/`cash`) ҲЕҶ ГОҲ ҷамъ намешаванд. Филтри холӣ
// ҳар се навъро дар ЯК ҷадвал мехезонд ва корбар онҳоро бешуурона ҷамъ
// мекард — маҳз ҳамон ҳисоби дукарата. Бинобар ин саҳифа ҳамеша ЯК ченаки
// ошкорро нишон медиҳад ва иваз кардани он амали ошкорои корбар аст.
export const COST_BASIS_DEFAULT: CostBasis = "actual";

export const COST_FILTER_DEFAULTS = {
  basis: COST_BASIS_DEFAULT as string,
  project: "",
  cost_code: "",
  status: "",
  source_type: "",
};
export type CostFilterValues = typeof COST_FILTER_DEFAULTS;

/**
 * Тирезаи таҳлил (`FinanceAnalyticsQuerySerializer`).
 *
 * Ҳамаашон ихтиёрӣ; сана холӣ = «бе маҳдудият», ва сервер онро дар
 * `_envelope.date_from/date_to` бозтоб медиҳад — то корбар бубинад, ки сервер
 * маҳз ҳамонро фаҳмид.
 */
export const ANALYTICS_FILTER_DEFAULTS = {
  date_from: "",
  date_to: "",
  project: "",
};
export type AnalyticsFilterValues = typeof ANALYTICS_FILTER_DEFAULTS;

export const COST_TRANSFER_FILTER_DEFAULTS = {
  project: "",
  status: "",
};
export type CostTransferFilterValues = typeof COST_TRANSFER_FILTER_DEFAULTS;

export const CHANGE_ORDER_FILTER_DEFAULTS = {
  search: "",
  status: "",
  project: "",
  change_type: "",
};
export type ChangeOrderFilterValues = typeof CHANGE_ORDER_FILTER_DEFAULTS;

/**
 * Филтрҳои холиро аз дархост мепартояд.
 *
 * `?status=` (холӣ) набояд ба сервер равад: DRF онро ҳамчун «ҳолати холӣ»
 * мефаҳмид ва рӯйхати холӣ бармегардонд.
 */
export function toQuery(params: Record<string, unknown>): Record<string, string | number | boolean> {
  const result: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      result[key] = value;
    }
  }
  return result;
}

// =============================================================================
// 5. Амалҳои иҷозатдодашуда: status + permission -> тугмаҳо
// =============================================================================
//
// Backend барои Phase 7 endpoint-и `allowed-actions` НАДОРАД, бинобар ин
// матритсаи гузаришҳо ин ҷо АЙНАН аз қабати service-и backend навишта шудааст
// (`services_cost.py`, `services_change_order.CHANGE_ORDER_TRANSITIONS`). Ин
// танҳо ГЕЙТИ UI аст: қарори ниҳоӣ аз они сервер аст ва ҷавоби 422/403 дар
// саҳифа graceful нишон дода мешавад.

export interface FinanceActionSpec<TAction extends string> {
  /** Номи амал — айнан номи методи api-client. */
  action: TAction;
  /** Калиди i18n-и тугма. */
  labelKey: string;
  /** Иҷозати лозима барои нишон додани тугма. */
  permission: FinancePermission;
  /** Амали бебозгашт — диалог огоҳии сурх мегирад. */
  danger?: boolean;
  /** Майдони сабаб дар диалог ҲАТМӢ бошад. */
  requiresReason?: boolean;
}

// --- 5.1 транзаксияи хароҷот -------------------------------------------------

export type CostTransactionAction = "post" | "reverse";

const COST_ACTION_SPECS: Record<
  CostTransactionAction,
  FinanceActionSpec<CostTransactionAction>
> = {
  post: {
    action: "post",
    labelKey: "finance.common.action.post",
    permission: FINANCE_PERMISSIONS.manageCost,
  },
  reverse: {
    action: "reverse",
    labelKey: "finance.common.action.reverse",
    permission: FINANCE_PERMISSIONS.manageCost,
    // Сторно сатри НАВи манфӣ месозад — ҳарду дар ledger МЕМОНАНД.
    danger: true,
    requiresReason: true,
  },
};

/**
 * `services_cost.post_transaction` танҳо аз `pending`, `reverse_transaction`
 * танҳо аз `posted`. Сатри `reversed` тағйирнопазир аст.
 */
const COST_TRANSITIONS: Record<CostTransactionStatus, readonly CostTransactionAction[]> = {
  pending: ["post"],
  posted: ["reverse"],
  reversed: [],
};

export function costActionsFor(
  status: CostTransactionStatus,
  hasPermission: (code: string) => boolean
): FinanceActionSpec<CostTransactionAction>[] {
  return (COST_TRANSITIONS[status] ?? [])
    .map((action) => COST_ACTION_SPECS[action])
    .filter((spec) => hasPermission(spec.permission));
}

/** Таҳрири мустақим ТАНҲО дар `pending` — сатри `posted` ҳуҷҷати ledger аст. */
export function isCostEditable(status: CostTransactionStatus): boolean {
  return status === "pending";
}

/**
 * Тақсим то он даме иҷозат аст, ки сатр сторно НАШУДА бошад ва маблағи мусбат
 * дошта бошад (`services_cost.allocate`, сатрҳои 720-728).
 */
export function isCostAllocatable(status: CostTransactionStatus): boolean {
  return status !== "reversed";
}

// --- 5.2 интиқоли хароҷот ----------------------------------------------------

export type CostTransferAction = "approve" | "apply";

const TRANSFER_ACTION_SPECS: Record<CostTransferAction, FinanceActionSpec<CostTransferAction>> = {
  approve: {
    action: "approve",
    labelKey: "finance.common.action.approve",
    // Ваколати ҶУДО: `approve_budget`, на `manage_cost` — вагарна ҳамон
    // корманд хароҷотро аз коди пуршуда ба коди озод мебурд.
    permission: FINANCE_PERMISSIONS.approveBudget,
  },
  apply: {
    action: "apply",
    labelKey: "finance.common.action.applyChange",
    permission: FINANCE_PERMISSIONS.manageCost,
    danger: true,
  },
};

const TRANSFER_TRANSITIONS: Record<CostTransferStatus, readonly CostTransferAction[]> = {
  draft: ["approve"],
  approved: ["apply"],
  applied: [],
};

export function transferActionsFor(
  status: CostTransferStatus,
  hasPermission: (code: string) => boolean
): FinanceActionSpec<CostTransferAction>[] {
  return (TRANSFER_TRANSITIONS[status] ?? [])
    .map((action) => TRANSFER_ACTION_SPECS[action])
    .filter((spec) => hasPermission(spec.permission));
}

// --- 5.3 фармоиши тағйирот ---------------------------------------------------

export type ChangeOrderAction = "submit" | "approve" | "reject" | "cancel" | "reopen" | "apply";

const CHANGE_ORDER_ACTION_SPECS: Record<
  ChangeOrderAction,
  FinanceActionSpec<ChangeOrderAction>
> = {
  submit: {
    action: "submit",
    labelKey: "finance.common.action.submit",
    permission: FINANCE_PERMISSIONS.manageChangeOrder,
  },
  approve: {
    action: "approve",
    labelKey: "finance.common.action.approve",
    permission: FINANCE_PERMISSIONS.approveChangeOrder,
  },
  reject: {
    action: "reject",
    labelKey: "finance.common.action.reject",
    permission: FINANCE_PERMISSIONS.approveChangeOrder,
    danger: true,
    requiresReason: true,
  },
  cancel: {
    action: "cancel",
    labelKey: "finance.common.action.cancelDocument",
    permission: FINANCE_PERMISSIONS.manageChangeOrder,
    danger: true,
    requiresReason: true,
  },
  reopen: {
    action: "reopen",
    labelKey: "finance.common.action.reopen",
    permission: FINANCE_PERMISSIONS.manageChangeOrder,
  },
  apply: {
    action: "apply",
    labelKey: "finance.common.action.applyChange",
    // ТАТБИҚ пулро ҳаракат медиҳад — ваколати ТАСДИҚ, на `manage`.
    permission: FINANCE_PERMISSIONS.approveChangeOrder,
    danger: true,
  },
};

/**
 * `services_change_order.CHANGE_ORDER_TRANSITIONS` ҳамчун амалҳои UI.
 *
 * ЭЗОҲ: `submitted -> under_review` амали ҷудои UI НЕСТ — он қадами дохилии
 * сиёсати тасдиқ аст ва аз `approve` меояд. Аз `submitted` ва `rejected`
 * бозгашт ба `draft` бо `reopen` ифода мешавад.
 */
const CHANGE_ORDER_TRANSITIONS: Record<ChangeOrderStatus, readonly ChangeOrderAction[]> = {
  draft: ["submit", "cancel"],
  submitted: ["approve", "reject", "reopen", "cancel"],
  under_review: ["approve", "reject", "cancel"],
  approved: ["apply", "cancel"],
  rejected: ["reopen", "cancel"],
  cancelled: [],
  implemented: [],
};

export function changeOrderActionsFor(
  status: ChangeOrderStatus,
  hasPermission: (code: string) => boolean
): FinanceActionSpec<ChangeOrderAction>[] {
  return (CHANGE_ORDER_TRANSITIONS[status] ?? [])
    .map((action) => CHANGE_ORDER_ACTION_SPECS[action])
    .filter((spec) => hasPermission(spec.permission));
}

/** Таҳрири сарлавҳа ва сатрҳо ТАНҲО дар `draft` (`EDITABLE_STATUSES`). */
export function isChangeOrderEditable(status: ChangeOrderStatus): boolean {
  return status === "draft";
}

// =============================================================================
// 6. Тавсифи огоҳиҳо: кадом майдонҳоро нишон диҳем ва ба куҷо истинод кунем
// =============================================================================
//
// `FinanceAlert` index signature-и `unknown` дорад, зеро ҳар код майдонҳои
// худро дорад (`_alert(code, severity, **fields)`). Ба ҷои «кӯр-кӯрона ҳама
// майдонро чоп кун», ин ҷо барои ҳар код ОШКОРО навишта шудааст, ки кадом
// майдонҳо маъно доранд — маҳз ҳамон рӯйхате, ки
// `services_analytics.py` месозад.

/** Навъи намоиши майдони огоҳӣ — то формат дуруст интихоб шавад. */
export type FinanceAlertFieldKind = "money" | "percent" | "count" | "text" | "date";

export interface FinanceAlertFieldSpec {
  /** Номи майдон дар ҷавоби backend. */
  name: string;
  /** Калиди i18n-и ном. */
  labelKey: string;
  kind: FinanceAlertFieldKind;
}

export interface FinanceAlertSpec {
  code: FinanceAlertCode;
  /** Майдонҳои муҳим бо тартиби намоиш. */
  fields: readonly FinanceAlertFieldSpec[];
  /** Истинод ба рӯйхат/ҳуҷҷати мувофиқ; `null` агар ҳадаф маълум набошад. */
  href: (alert: Record<string, unknown>) => string | null;
}

/** Қимати сатрии майдон ё сатри холӣ — ҳеҷ `String(undefined)`. */
export function alertText(alert: Record<string, unknown>, name: string): string {
  const value = alert[name];
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return "";
}

const projectHref = (alert: Record<string, unknown>): string | null => {
  const id = alertText(alert, "project_id");
  return id === "" ? null : financeRoutes.projectForecast(id);
};

/**
 * Ҳар нӯҳ навъи огоҳӣ. Тартиб ҳамон тартиби `FINANCE_ALERT_CODES`-и backend
 * аст, то рӯйхати UI ва рӯйхати Celery як хел хонда шаванд.
 */
export const FINANCE_ALERT_SPECS: Readonly<Record<FinanceAlertCode, FinanceAlertSpec>> = {
  budget_overrun: {
    code: "budget_overrun",
    fields: [
      { name: "project_name", labelKey: "finance.common.field.project", kind: "text" },
      { name: "current_budget", labelKey: "finance.common.term.currentBudget", kind: "money" },
      { name: "actual", labelKey: "finance.common.term.actual", kind: "money" },
      { name: "usage_percent", labelKey: "finance.alerts.usagePercent", kind: "percent" },
    ],
    href: projectHref,
  },
  high_variance: {
    code: "high_variance",
    fields: [
      { name: "project_name", labelKey: "finance.common.field.project", kind: "text" },
      { name: "eac", labelKey: "finance.common.term.eac", kind: "money" },
      { name: "vac", labelKey: "finance.common.term.vac", kind: "money" },
      { name: "variance_percent", labelKey: "finance.common.term.variance", kind: "percent" },
    ],
    href: projectHref,
  },
  overdue_invoice: {
    code: "overdue_invoice",
    fields: [
      { name: "number", labelKey: "finance.common.field.number", kind: "text" },
      { name: "due_date", labelKey: "finance.common.field.date", kind: "date" },
      { name: "days_overdue", labelKey: "finance.alerts.daysOverdue", kind: "count" },
      { name: "outstanding", labelKey: "finance.common.term.outstanding", kind: "money" },
    ],
    href: (alert) => {
      const id = alertText(alert, "invoice_id");
      return id === "" ? null : financeRoutes.invoice(id);
    },
  },
  unapproved_invoice: {
    code: "unapproved_invoice",
    fields: [
      { name: "number", labelKey: "finance.common.field.number", kind: "text" },
      { name: "total_amount", labelKey: "finance.common.field.total", kind: "money" },
      { name: "days_waiting", labelKey: "finance.alerts.daysWaiting", kind: "count" },
    ],
    href: (alert) => {
      const id = alertText(alert, "invoice_id");
      return id === "" ? null : financeRoutes.invoice(id);
    },
  },
  po_without_receipt: {
    code: "po_without_receipt",
    fields: [
      { name: "number", labelKey: "finance.common.field.number", kind: "text" },
      { name: "total_amount", labelKey: "finance.common.field.total", kind: "money" },
      { name: "issued_at", labelKey: "finance.common.field.date", kind: "date" },
    ],
    href: (alert) => {
      const id = alertText(alert, "purchase_order_id");
      return id === "" ? null : financeRoutes.purchaseOrder(id);
    },
  },
  invoice_without_po: {
    code: "invoice_without_po",
    fields: [
      { name: "number", labelKey: "finance.common.field.number", kind: "text" },
      { name: "total_amount", labelKey: "finance.common.field.total", kind: "money" },
      { name: "invoice_date", labelKey: "finance.common.field.date", kind: "date" },
    ],
    href: (alert) => {
      const id = alertText(alert, "invoice_id");
      return id === "" ? null : financeRoutes.invoice(id);
    },
  },
  commitment_beyond_budget: {
    code: "commitment_beyond_budget",
    fields: [
      { name: "cost_code", labelKey: "finance.common.field.costCode", kind: "text" },
      { name: "budget", labelKey: "finance.common.term.budget", kind: "money" },
      { name: "committed", labelKey: "finance.common.term.committed", kind: "money" },
      { name: "excess", labelKey: "finance.common.term.variance", kind: "money" },
    ],
    href: () => financeRoutes.commitments,
  },
  unallocated_cost: {
    code: "unallocated_cost",
    fields: [
      { name: "unallocated", labelKey: "finance.common.term.unallocated", kind: "money" },
      { name: "ledger_total", labelKey: "finance.common.field.total", kind: "money" },
    ],
    // Маҳз саҳифаи хароҷоти ҳамин workspace — он ҷо тақсим карда мешавад.
    href: (alert) => {
      const id = alertText(alert, "project_id");
      return id === "" ? financeRoutes.costs : `${financeRoutes.costs}?project=${id}`;
    },
  },
  contract_nearing_limit: {
    code: "contract_nearing_limit",
    fields: [
      { name: "number", labelKey: "finance.common.field.number", kind: "text" },
      { name: "current_value", labelKey: "finance.common.field.amount", kind: "money" },
      { name: "invoiced", labelKey: "finance.common.term.invoiced", kind: "money" },
      { name: "usage_percent", labelKey: "finance.alerts.usagePercent", kind: "percent" },
    ],
    href: (alert) => {
      const id = alertText(alert, "contract_id");
      return id === "" ? null : financeRoutes.contract(id);
    },
  },
};

/** Тартиби намоиши огоҳиҳо: аввал `critical`, баъд `warning`, баъд `info`. */
export const ALERT_SEVERITY_ORDER: Readonly<Record<FinanceAlertSeverity, number>> = {
  critical: 0,
  warning: 1,
  info: 2,
};

// =============================================================================
// 7. Ёварони хурди намоиш
// =============================================================================

/** Матни санаи ISO ё fallback — ҳеҷ `new Date()` дар render. */
export function dateText(value: string | null | undefined, fallback = "—"): string {
  if (value === null || value === undefined || value === "") return fallback;
  return value.slice(0, 10);
}

/**
 * Қимати decimal-и СЕРВЕР ё fallback.
 *
 * ҚОИДАИ МАРКАЗӢ: пул ҳамеша САТР аст ва ҳеҷ гоҳ ба `number` табдил намеёбад —
 * `parseFloat` дар ҷамъи ҳазор сатр дар ду мошин ду натиҷа медиҳад.
 */
export function decimalText(value: string | null | undefined, fallback = "—"): string {
  if (value === null || value === undefined || value === "") return fallback;
  return value;
}

/** Пул бо асъор: `"1200.00 TJS"`. Рақам АЙНАН аз сервер. */
export function moneyText(
  value: string | null | undefined,
  currency: string,
  fallback = "—"
): string {
  const amount = decimalText(value, "");
  if (amount === "") return fallback;
  return currency === "" ? amount : `${amount} ${currency}`;
}

/**
 * Оё рақами Decimal-и сатрӣ МАНФӢ аст?
 *
 * Ин ягона «таҳлили» иҷозатдодашуда аст ва он ҳисоб НЕСТ: танҳо аломати сатр
 * хонда мешавад, то `VAC`-и манфӣ ранги хатар гирад. Ҳеҷ `parseFloat`.
 */
export function isNegativeDecimal(value: string | null | undefined): boolean {
  if (value === null || value === undefined) return false;
  return value.trim().startsWith("-");
}

// --- ҷамъи ПЕШНАМОИШИ сатрҳо (ҳангоми таҳрир) --------------------------------
//
// *** ЧАРО ИН ИСТИСНО ИҶОЗАТ АСТ ***
// Қоидаи умумӣ мегӯяд: ҷамъро аз нав ҲИСОБ НАКУН — сервер медиҳад. Вале дар
// муҳаррири тақсим корбар бояд ПЕШ аз фиристодан бубинад, ки ҷамъи сатрҳо аз
// маблағи транзаксия нагузаштааст, вагарна ягона роҳи фаҳмидан хатои 422-и
// сервер мешуд. Ин ҷамъ ТАНҲО пешнамоиш аст ва пас аз ҷавоби сервер бо
// рақами ӯ иваз мешавад (ниг. `finance.insights.allocationPreview`).
//
// `BigInt`-и тинӣ, на `parseFloat`: `0.1 + 0.2` дар ҳисоби float 0.30000000004
// медиҳад ва маҳз ҳамин хатогӣ дар ҷамъи ҳазор сатр ба сомонӣ мерасад.

const MONEY_PATTERN = /^-?\d+(\.\d{1,2})?$/;

/** Сатри пулро ба ТИН (10⁻²) табдил медиҳад; `null` агар шакл нодуруст бошад. */
export function moneyToMinor(value: string): bigint | null {
  const trimmed = value.trim();
  if (trimmed === "" || !MONEY_PATTERN.test(trimmed)) return null;
  const negative = trimmed.startsWith("-");
  const digits = negative ? trimmed.slice(1) : trimmed;
  const [whole = "0", fraction = ""] = digits.split(".");
  const cents = `${fraction}00`.slice(0, 2);
  const total = BigInt(whole) * 100n + BigInt(cents);
  return negative ? -total : total;
}

/** ТИНро ба сатри пулии дудаҳа бармегардонад. */
export function minorToMoney(minor: bigint): string {
  const negative = minor < 0n;
  const absolute = negative ? -minor : minor;
  const whole = absolute / 100n;
  const cents = absolute % 100n;
  const text = `${whole}.${cents.toString().padStart(2, "0")}`;
  return negative ? `-${text}` : text;
}

/** Ҷамъи ПЕШНАМОИШИ сатрҳо; `null` агар ҳатто як сатр нодуруст бошад. */
export function sumMoneyPreview(values: readonly string[]): string | null {
  let total = 0n;
  for (const value of values) {
    const minor = moneyToMinor(value);
    if (minor === null) return null;
    total += minor;
  }
  return minorToMoney(total);
}

/** ID-и кӯтоҳ барои сатрҳое, ки рақами хондашаванда надоранд. */
export function shortId(id: string): string {
  return id.length > 8 ? id.slice(0, 8) : id;
}

/**
 * Реша-и API барои истиноди БОРКАШӢ.
 *
 * `client.finance.reports.downloadPath()` роҳи НИСБӢ бармегардонад (ҷавоб
 * файл аст, на JSON — ниг. шарҳи худи метод), бинобар ин UI бояд решаро худаш
 * гузорад. Ин `fetch`-и хом НЕСТ: ягон дархост ин ҷо фиристода намешавад,
 * танҳо `href` сохта мешавад.
 */
const API_ROOT =
  (typeof process !== "undefined" && process.env.NEXT_PUBLIC_API_BASE_URL) ||
  "http://localhost:8000/api/v1";

/** `href`-и мутлақи боркашӣ аз роҳи нисбии api-client. */
export function financeDownloadHref(relativePath: string): string {
  return `${API_ROOT}${relativePath}`;
}
