// Доимиҳои workspace-и ПАРДОХТШАВАНДА (Phase 7.4/7.5): шартнома, ӯҳдадорӣ,
// ҳисобнома, пардохт.
//
// Ин файл ҲЕҶ дархост намефиристад ва ҳеҷ компонент намесозад — танҳо
// қиматҳои собит, то ҳам саҳифа ва ҳам тест онро бе дарахти React ворид
// кунанд.

import type {
  CommitmentStatus,
  FinancePermission,
  InvoiceStatus,
  PaymentStatus,
  ProjectContractStatus,
} from "@buildhub/types/src/finance";

// =============================================================================
// 1. Иҷозатҳо (аз `apps/permissions/constants.py`)
// =============================================================================

export const FINANCE_PERMISSIONS = {
  view: "finance.view",
  manageContract: "finance.manage_contract",
  approveContract: "finance.approve_contract",
  manageInvoice: "finance.manage_invoice",
  approveInvoice: "finance.approve_invoice",
  recordPayment: "finance.record_payment",
  viewSensitive: "finance.view_sensitive",
  export: "finance.export",
} as const satisfies Record<string, FinancePermission>;

// =============================================================================
// 2. Роҳҳо (§21) — ҳар истиноди UI аз ҳамин ҷо меояд
// =============================================================================

export const financePayablesRoutes = {
  home: "/finance",
  contracts: "/finance/contracts",
  contractNew: "/finance/contracts/new",
  contract: (id: string): string => `/finance/contracts/${id}`,
  commitments: "/finance/commitments",
  invoices: "/finance/invoices",
  invoiceNew: "/finance/invoices/new",
  invoice: (id: string): string => `/finance/invoices/${id}`,
  payments: "/finance/payments",
} as const;

// =============================================================================
// 3. Namespace-ҳои i18n барои нишонаҳо
// =============================================================================

export const FINANCE_NAMESPACES = {
  contractType: "finance.contractType",
  contractStatus: "finance.contractStatus",
  milestoneStatus: "finance.milestoneStatus",
  commitmentSource: "finance.commitmentSource",
  commitmentStatus: "finance.commitmentStatus",
  invoiceStatus: "finance.invoiceStatus",
  matchStatus: "finance.matchStatus",
  matchFlag: "finance.matchFlag",
  paymentMethod: "finance.paymentMethod",
  paymentStatus: "finance.paymentStatus",
} as const;

// =============================================================================
// 4. Пешфарзи филтрҳо (номҳо АЙНАН аз `filterset_fields`-и backend)
// =============================================================================
//
// ҚОИДА: ҳар филтр пешфарзи ХОЛӢ (`""`) дорад, то `useQueryState` онро аз URL
// ҳазф кунад. `ordering` қасдан фиристода намешавад — пешфарзи худи ViewSet
// амал мекунад.

/** `ProjectContractViewSet.filterset_fields`. */
export const CONTRACT_FILTER_DEFAULTS = {
  search: "",
  status: "",
  project: "",
  contract_type: "",
  counterparty_supplier: "",
  currency: "",
};
export type ContractFilterValues = typeof CONTRACT_FILTER_DEFAULTS;

/** `CommitmentViewSet.filterset_fields` — ҷустуҷӯ НЕСТ (`search_fields` нест). */
export const COMMITMENT_FILTER_DEFAULTS = {
  project: "",
  cost_code: "",
  source_type: "",
  status: "",
  currency: "",
};
export type CommitmentFilterValues = typeof COMMITMENT_FILTER_DEFAULTS;

/** `VendorInvoiceViewSet.filterset_fields`. */
export const INVOICE_FILTER_DEFAULTS = {
  search: "",
  status: "",
  match_status: "",
  project: "",
  supplier: "",
  contract: "",
  purchase_order: "",
  currency: "",
};
export type InvoiceFilterValues = typeof INVOICE_FILTER_DEFAULTS;

/** `PaymentRecordViewSet.filterset_fields`. */
export const PAYMENT_FILTER_DEFAULTS = {
  search: "",
  status: "",
  project: "",
  supplier: "",
  invoice: "",
  method: "",
  currency: "",
};
export type PaymentFilterValues = typeof PAYMENT_FILTER_DEFAULTS;

/**
 * Филтрҳои холиро аз дархост мепартояд ва `"true"`/`"false"`-ро ба boolean
 * табдил медиҳад — `?status=` (холӣ) набояд ба сервер равад.
 */
export function toQuery(
  params: Record<string, unknown>,
  booleanKeys: readonly string[] = ["applied", "is_active"]
): Record<string, string | number | boolean> {
  const result: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    if (booleanKeys.includes(key)) {
      if (value === "true" || value === true) result[key] = true;
      else if (value === "false" || value === false) result[key] = false;
      continue;
    }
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
// матритсаи гузаришҳо ин ҷо АЙНАН аз қабати service-и backend навишта
// шудааст (`services_contract.CONTRACT_TRANSITIONS`,
// `services_invoice.INVOICE_TRANSITIONS`, `services_payment`), ва иҷозати ҳар
// амал аз `required_permissions`-и view гирифта шудааст.
//
// Ин танҳо ГЕЙТИ UI аст: қарори ниҳоӣ аз они сервер аст ва ҷавоби 422/403 дар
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
  /** Майдони сабаб дар диалог ҲАТМӢ бошад (`_require_reason`-и backend). */
  requiresReason?: boolean;
}

// --- шартнома ----------------------------------------------------------------

export type ContractAction =
  | "submit"
  | "approve"
  | "activate"
  | "suspend"
  | "complete"
  | "terminate"
  | "cancel"
  | "revise";

const CONTRACT_ACTION_SPECS: Record<ContractAction, FinanceActionSpec<ContractAction>> = {
  submit: {
    action: "submit",
    labelKey: "finance.common.action.submit",
    permission: FINANCE_PERMISSIONS.manageContract,
  },
  // Тасдиқ `Commitment` месозад — ваколати молиявист, `manage` кофӣ НЕСТ.
  approve: {
    action: "approve",
    labelKey: "finance.common.action.approve",
    permission: FINANCE_PERMISSIONS.approveContract,
  },
  activate: {
    action: "activate",
    labelKey: "finance.common.action.activate",
    permission: FINANCE_PERMISSIONS.manageContract,
  },
  suspend: {
    action: "suspend",
    labelKey: "finance.common.action.suspend",
    permission: FINANCE_PERMISSIONS.manageContract,
    requiresReason: true,
  },
  complete: {
    action: "complete",
    labelKey: "finance.common.action.complete",
    permission: FINANCE_PERMISSIONS.manageContract,
  },
  terminate: {
    action: "terminate",
    labelKey: "finance.common.action.terminate",
    permission: FINANCE_PERMISSIONS.approveContract,
    danger: true,
    requiresReason: true,
  },
  cancel: {
    action: "cancel",
    labelKey: "finance.common.action.cancelDocument",
    permission: FINANCE_PERMISSIONS.manageContract,
    danger: true,
    requiresReason: true,
  },
  // Гузариши ҳолат НЕСТ: маблағро иваз мекунад ва ҳамон имзоеро, ки
  // тасдиқкунанда гузошта буд, тағйир медиҳад — бинобар ин `approve_contract`.
  revise: {
    action: "revise",
    labelKey: "finance.common.action.revise",
    permission: FINANCE_PERMISSIONS.approveContract,
    requiresReason: true,
  },
};

/**
 * `services_contract.CONTRACT_TRANSITIONS` + `REVISABLE_STATUSES`.
 *
 * `completed`/`terminated`/`cancelled` бе баромадгоҳанд: шартномаи басташуда
 * «аз нав зинда» намешавад.
 */
const CONTRACT_TRANSITIONS: Record<ProjectContractStatus, readonly ContractAction[]> = {
  draft: ["submit", "cancel"],
  submitted: ["approve", "cancel"],
  approved: ["activate", "revise", "cancel"],
  active: ["suspend", "complete", "revise", "terminate"],
  suspended: ["activate", "revise", "terminate"],
  completed: [],
  terminated: [],
  cancelled: [],
};

export function contractActionsFor(
  status: ProjectContractStatus,
  hasPermission: (code: string) => boolean
): FinanceActionSpec<ContractAction>[] {
  return (CONTRACT_TRANSITIONS[status] ?? [])
    .map((action) => CONTRACT_ACTION_SPECS[action])
    .filter((spec) => hasPermission(spec.permission));
}

/** Таҳрири МУСТАҚИМ танҳо дар `draft` (`services_contract.EDITABLE_STATUSES`). */
export function isContractEditable(status: ProjectContractStatus): boolean {
  return status === "draft";
}

// --- ҳисобнома ---------------------------------------------------------------

export type InvoiceAction =
  | "submit"
  | "approve"
  | "reject"
  | "dispute"
  | "cancel"
  | "reopen"
  | "match";

const INVOICE_ACTION_SPECS: Record<InvoiceAction, FinanceActionSpec<InvoiceAction>> = {
  submit: {
    action: "submit",
    labelKey: "finance.common.action.submit",
    permission: FINANCE_PERMISSIONS.manageInvoice,
  },
  // Дарвозаи ПУЛ: пас аз тасдиқ пардохт кушода мешавад — тақсими вазифаҳо.
  approve: {
    action: "approve",
    labelKey: "finance.common.action.approve",
    permission: FINANCE_PERMISSIONS.approveInvoice,
  },
  reject: {
    action: "reject",
    labelKey: "finance.common.action.reject",
    permission: FINANCE_PERMISSIONS.approveInvoice,
    danger: true,
    requiresReason: true,
  },
  dispute: {
    action: "dispute",
    labelKey: "finance.invoices.action.dispute",
    permission: FINANCE_PERMISSIONS.approveInvoice,
    requiresReason: true,
  },
  cancel: {
    action: "cancel",
    labelKey: "finance.common.action.cancelDocument",
    permission: FINANCE_PERMISSIONS.manageInvoice,
    danger: true,
    requiresReason: true,
  },
  reopen: {
    action: "reopen",
    labelKey: "finance.common.action.reopen",
    permission: FINANCE_PERMISSIONS.manageInvoice,
  },
  // `match` ҳолатро иваз намекунад — вале `match_status`-ро МЕНАВИСАД.
  match: {
    action: "match",
    labelKey: "finance.common.action.match",
    permission: FINANCE_PERMISSIONS.view,
  },
};

/**
 * `services_invoice.INVOICE_TRANSITIONS`.
 *
 * `paid -> disputed` ҚАСДАН кушода аст: баҳс пас аз пардохт амалияи
 * муқаррарист (мол баргардонида шуд).
 */
const INVOICE_TRANSITIONS: Record<InvoiceStatus, readonly InvoiceAction[]> = {
  draft: ["submit", "cancel"],
  submitted: ["approve", "reject", "reopen", "cancel"],
  under_review: ["approve", "reject", "dispute", "cancel"],
  approved: ["dispute", "cancel"],
  partially_paid: ["dispute"],
  paid: ["dispute"],
  disputed: ["approve", "reject", "cancel"],
  rejected: ["reopen", "cancel"],
  cancelled: [],
};

export function invoiceActionsFor(
  status: InvoiceStatus,
  hasPermission: (code: string) => boolean
): FinanceActionSpec<InvoiceAction>[] {
  return (INVOICE_TRANSITIONS[status] ?? [])
    .map((action) => INVOICE_ACTION_SPECS[action])
    .filter((spec) => hasPermission(spec.permission));
}

/** Тугмаи «мутобиқат кардан» — гузариш нест, бинобар ин ҷудо. */
export function invoiceMatchAction(
  hasPermission: (code: string) => boolean
): FinanceActionSpec<InvoiceAction> | null {
  const spec = INVOICE_ACTION_SPECS.match;
  return hasPermission(spec.permission) ? spec : null;
}

/** Таҳрири МУСТАҚИМ танҳо дар `draft` (`services_invoice.EDITABLE_STATUSES`). */
export function isInvoiceEditable(status: InvoiceStatus): boolean {
  return status === "draft";
}

// --- пардохт -----------------------------------------------------------------

export type PaymentAction = "post" | "reverse" | "cancel" | "allocate";

const PAYMENT_ACTION_SPECS: Record<PaymentAction, FinanceActionSpec<PaymentAction>> = {
  post: {
    action: "post",
    labelKey: "finance.common.action.post",
    permission: FINANCE_PERMISSIONS.recordPayment,
  },
  // Сатри постшуда ТАҒЙИРНОПАЗИР аст — ислоҳ танҳо ҳуҷҷати НАВи сторно.
  reverse: {
    action: "reverse",
    labelKey: "finance.common.action.reverse",
    permission: FINANCE_PERMISSIONS.recordPayment,
    danger: true,
    requiresReason: true,
  },
  cancel: {
    action: "cancel",
    labelKey: "finance.common.action.cancelDocument",
    permission: FINANCE_PERMISSIONS.recordPayment,
    danger: true,
    requiresReason: true,
  },
  allocate: {
    action: "allocate",
    labelKey: "finance.common.action.allocate",
    permission: FINANCE_PERMISSIONS.recordPayment,
  },
};

/** `services_payment`: `post`/`cancel`/`allocate` танҳо аз `draft`, `reverse` танҳо аз `posted`. */
const PAYMENT_TRANSITIONS: Record<PaymentStatus, readonly PaymentAction[]> = {
  draft: ["post", "allocate", "cancel"],
  posted: ["reverse"],
  reversed: [],
  cancelled: [],
};

export function paymentActionsFor(
  status: PaymentStatus,
  hasPermission: (code: string) => boolean
): FinanceActionSpec<PaymentAction>[] {
  return (PAYMENT_TRANSITIONS[status] ?? [])
    .map((action) => PAYMENT_ACTION_SPECS[action])
    .filter((spec) => hasPermission(spec.permission));
}

// --- ӯҳдадорӣ ----------------------------------------------------------------

export type CommitmentAction = "release";

const COMMITMENT_ACTION_SPECS: Record<CommitmentAction, FinanceActionSpec<CommitmentAction>> = {
  release: {
    action: "release",
    labelKey: "finance.common.action.release",
    permission: FINANCE_PERMISSIONS.manageContract,
    requiresReason: true,
  },
};

/** Сохтани мустақими ӯҳдадорӣ ВУҶУД НАДОРАД — танҳо озодкунӣ. */
const COMMITMENT_TRANSITIONS: Record<CommitmentStatus, readonly CommitmentAction[]> = {
  active: ["release"],
  partially_released: ["release"],
  released: [],
  cancelled: [],
};

export function commitmentActionsFor(
  status: CommitmentStatus,
  hasPermission: (code: string) => boolean
): FinanceActionSpec<CommitmentAction>[] {
  return (COMMITMENT_TRANSITIONS[status] ?? [])
    .map((action) => COMMITMENT_ACTION_SPECS[action])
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

/**
 * Қимати decimal-и СЕРВЕР ё fallback.
 *
 * Ҳеҷ `parseFloat`, ҳеҷ форматкунӣ, ҳеҷ ҷамъ: сатри `"12345.67"` маҳз ҳамон
 * чизест, ки backend бо `Decimal` ҳисоб кардааст.
 */
export function moneyText(value: string | null | undefined, fallback = "—"): string {
  if (value === null || value === undefined || value === "") return fallback;
  return value;
}

/** ID-и кӯтоҳ барои сатрҳое, ки рақами хондашаванда надоранд. */
export function shortId(id: string): string {
  return id.length > 8 ? id.slice(0, 8) : id;
}

/** Номи тарафи муқобил ё ID-и кӯтоҳ — ҳеҷ гоҳ сатри холӣ. */
export function counterpartyText(label: string, fallback: string): string {
  return label.trim() === "" ? fallback : label;
}
