// Доимиҳои workspace-и таъминот (Phase 6): иҷозатҳо, роҳҳо, namespace-ҳои
// i18n, пешфарзи филтрҳо ва матритсаи амалҳои иҷозатдодашуда.
//
// Ин файл ҲЕҶ дархост намефиристад ва ҳеҷ компонент намесозад — танҳо
// қиматҳои собит, то ҳам саҳифа ва ҳам тест онро бе дарахти React ворид
// кунанд.

import type {
  ProcurementPermission,
  PurchaseOrderStatus,
  PurchaseRequestStatus,
  RfqStatus,
  SupplierStatus,
} from "@buildhub/types/src/procurement";

// =============================================================================
// 1. Иҷозатҳо (аз `apps/permissions/constants.py`)
// =============================================================================

export const PROCUREMENT_PERMISSIONS = {
  view: "procurement.view",
  request: "procurement.request",
  manage: "procurement.manage",
  approve: "procurement.approve",
  cancel: "procurement.cancel",
} as const satisfies Record<string, ProcurementPermission>;

// =============================================================================
// 2. Роҳҳо (§21) — ҳар истиноди UI аз ҳамин ҷо меояд
// =============================================================================

export const procurementRoutes = {
  home: "/procurement",
  suppliers: "/procurement/suppliers",
  supplierNew: "/procurement/suppliers/new",
  supplier: (id: string): string => `/procurement/suppliers/${id}`,
  supplierContracts: "/procurement/supplier-contracts",
  supplierContract: (id: string): string => `/procurement/supplier-contracts/${id}`,
  requests: "/procurement/requests",
  requestNew: "/procurement/requests/new",
  request: (id: string): string => `/procurement/requests/${id}`,
  rfqs: "/procurement/rfqs",
  rfqNew: "/procurement/rfqs/new",
  rfq: (id: string): string => `/procurement/rfqs/${id}`,
  quotation: (id: string): string => `/procurement/quotations/${id}`,
  comparison: (rfqId: string): string => `/procurement/comparisons/${rfqId}`,
  orders: "/procurement/purchase-orders",
  orderNew: "/procurement/purchase-orders/new",
  order: (id: string): string => `/procurement/purchase-orders/${id}`,
  deliveries: "/procurement/deliveries",
  analytics: "/procurement/analytics",
} as const;

// =============================================================================
// 3. Namespace-ҳои i18n барои нишонаҳо
// =============================================================================

export const PROCUREMENT_NAMESPACES = {
  supplierStatus: "procurement.supplierStatus",
  riskStatus: "procurement.riskStatus",
  addressKind: "procurement.addressKind",
  supplierDocumentKind: "procurement.supplierDocumentKind",
  contractStatus: "procurement.contractStatus",
  priority: "procurement.priority",
  requirementSource: "procurement.requirementSource",
  requirementStatus: "procurement.requirementStatus",
  requestStatus: "procurement.requestStatus",
  rfqStatus: "procurement.rfqStatus",
  quotationStatus: "procurement.quotationStatus",
  orderStatus: "procurement.orderStatus",
  documentType: "procurement.documentType",
  decision: "procurement.decision",
} as const;

// =============================================================================
// 4. Пешфарзи филтрҳо (номҳо АЙНАН аз `filterset_fields`-и backend)
// =============================================================================
//
// ҚОИДА: ҳар филтр пешфарзи ХОЛӢ (`""`) дорад, то `useQueryState` онро аз URL
// ҳазф кунад. `ordering` қасдан фиристода намешавад — пешфарзи худи ViewSet
// амал мекунад, ва рӯйхати `ordering_fields`-и Phase 6 дар frontend такрор
// намешавад.

export const SUPPLIER_FILTER_DEFAULTS = {
  search: "",
  status: "",
  risk_status: "",
};
export type SupplierFilterValues = typeof SUPPLIER_FILTER_DEFAULTS;

export const CONTRACT_FILTER_DEFAULTS = {
  search: "",
  supplier: "",
  status: "",
};
export type ContractFilterValues = typeof CONTRACT_FILTER_DEFAULTS;

export const REQUEST_FILTER_DEFAULTS = {
  search: "",
  status: "",
  priority: "",
};
export type RequestFilterValues = typeof REQUEST_FILTER_DEFAULTS;

export const RFQ_FILTER_DEFAULTS = {
  search: "",
  status: "",
};
export type RfqFilterValues = typeof RFQ_FILTER_DEFAULTS;

export const ORDER_FILTER_DEFAULTS = {
  search: "",
  status: "",
  supplier: "",
};
export type OrderFilterValues = typeof ORDER_FILTER_DEFAULTS;

export const DELIVERY_FILTER_DEFAULTS = {
  search: "",
  order: "",
};
export type DeliveryFilterValues = typeof DELIVERY_FILTER_DEFAULTS;

/**
 * Филтрҳои холиро аз дархост мепартояд ва `"true"`/`"false"`-ро ба boolean
 * табдил медиҳад — `?status=` (холӣ) набояд ба сервер равад.
 */
export function toQuery(
  params: Record<string, unknown>,
  booleanKeys: readonly string[] = ["is_primary", "manual", "is_active"]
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
// Backend барои Phase 6 endpoint-и `allowed-actions` НАДОРАД, бинобар ин
// матритсаи гузаришҳо ин ҷо АЙНАН аз қабати service-и backend
// (`apps/procurement/services_*.py`) навишта шудааст. Ин танҳо ГЕЙТИ UI аст:
// қарори ниҳоӣ аз они сервер аст ва ҷавоби 422/403 дар саҳифа graceful
// нишон дода мешавад.

export interface ProcurementActionSpec<TAction extends string> {
  /** Номи амал — айнан номи методи api-client. */
  action: TAction;
  /** Калиди i18n-и тугма. */
  labelKey: string;
  /** Иҷозати лозима барои нишон додани тугма. */
  permission: ProcurementPermission;
  /** Амали бебозгашт — диалог огоҳии сурх мегирад. */
  danger?: boolean;
  /** Майдони сабаб дар диалог ҲАТМӢ бошад. */
  requiresReason?: boolean;
}

export type SupplierAction = "submitForReview" | "approve" | "suspend" | "block" | "archive";

const SUPPLIER_ACTION_SPECS: Record<SupplierAction, ProcurementActionSpec<SupplierAction>> = {
  submitForReview: {
    action: "submitForReview",
    labelKey: "procurement.suppliers.action.submitForReview",
    permission: PROCUREMENT_PERMISSIONS.manage,
  },
  approve: {
    action: "approve",
    labelKey: "procurement.suppliers.action.approve",
    permission: PROCUREMENT_PERMISSIONS.approve,
  },
  suspend: {
    action: "suspend",
    labelKey: "procurement.suppliers.action.suspend",
    permission: PROCUREMENT_PERMISSIONS.manage,
    requiresReason: true,
  },
  block: {
    action: "block",
    labelKey: "procurement.suppliers.action.block",
    permission: PROCUREMENT_PERMISSIONS.manage,
    danger: true,
    requiresReason: true,
  },
  archive: {
    action: "archive",
    labelKey: "procurement.suppliers.action.archive",
    permission: PROCUREMENT_PERMISSIONS.manage,
    danger: true,
  },
};

/**
 * Матритсаи гузариши таъминкунанда (`services_suppliers.TRANSITIONS`).
 * Аз `approved` бойгонӣ МАНЪ аст — аввал suspend/block, баъд archive.
 */
const SUPPLIER_TRANSITIONS: Record<SupplierStatus, readonly SupplierAction[]> = {
  draft: ["submitForReview"],
  pending_review: ["approve", "block"],
  approved: ["suspend", "block"],
  suspended: ["approve", "block", "archive"],
  blocked: ["archive"],
  archived: [],
};

export function supplierActionsFor(
  status: SupplierStatus,
  hasPermission: (code: string) => boolean
): ProcurementActionSpec<SupplierAction>[] {
  return (SUPPLIER_TRANSITIONS[status] ?? [])
    .map((action) => SUPPLIER_ACTION_SPECS[action])
    .filter((spec) => hasPermission(spec.permission));
}

export type RequestAction = "submit" | "approve" | "reject" | "cancel" | "close";

const REQUEST_ACTION_SPECS: Record<RequestAction, ProcurementActionSpec<RequestAction>> = {
  submit: {
    action: "submit",
    labelKey: "procurement.requests.action.submit",
    permission: PROCUREMENT_PERMISSIONS.request,
  },
  approve: {
    action: "approve",
    labelKey: "procurement.requests.action.approve",
    permission: PROCUREMENT_PERMISSIONS.approve,
  },
  reject: {
    action: "reject",
    labelKey: "procurement.requests.action.reject",
    permission: PROCUREMENT_PERMISSIONS.approve,
    danger: true,
    requiresReason: true,
  },
  cancel: {
    action: "cancel",
    labelKey: "procurement.requests.action.cancel",
    permission: PROCUREMENT_PERMISSIONS.cancel,
    danger: true,
    requiresReason: true,
  },
  close: {
    action: "close",
    labelKey: "procurement.requests.action.close",
    permission: PROCUREMENT_PERMISSIONS.manage,
  },
};

/**
 * Матритсаи гузариши дархости харид (`services_requests.PR_TRANSITIONS`).
 * Аз `rejected` танҳо draft/cancelled иҷозат аст: submit-и такрорӣ 422
 * медиҳад — роҳи дуруст таҳрири сатр аст (ҳуҷҷат худкор ба draft бармегардад),
 * бинобар ин ин ҷо танҳо `cancel` пешниҳод мешавад. `cancel` аз draft ҳам
 * иҷозат аст (сатрҳои 69-73-и backend).
 */
const REQUEST_TRANSITIONS: Record<PurchaseRequestStatus, readonly RequestAction[]> = {
  draft: ["submit", "cancel"],
  submitted: ["approve", "reject", "cancel"],
  in_review: ["approve", "reject", "cancel"],
  approved: ["cancel", "close"],
  partially_sourced: ["close"],
  fully_sourced: ["close"],
  rejected: ["cancel"],
  cancelled: [],
  closed: [],
};

export function requestActionsFor(
  status: PurchaseRequestStatus,
  hasPermission: (code: string) => boolean
): ProcurementActionSpec<RequestAction>[] {
  return (REQUEST_TRANSITIONS[status] ?? [])
    .map((action) => REQUEST_ACTION_SPECS[action])
    .filter((spec) => hasPermission(spec.permission));
}

export type RfqAction = "issue" | "recordResponse" | "award";

const RFQ_ACTION_SPECS: Record<RfqAction, ProcurementActionSpec<RfqAction>> = {
  issue: {
    action: "issue",
    labelKey: "procurement.rfq.action.issue",
    permission: PROCUREMENT_PERMISSIONS.manage,
  },
  recordResponse: {
    action: "recordResponse",
    labelKey: "procurement.rfq.action.recordResponse",
    permission: PROCUREMENT_PERMISSIONS.manage,
  },
  award: {
    action: "award",
    // `RFQViewSet.required_permissions["award"] = MANAGE_PERMISSION` —
    // backend маҳз `procurement.manage` месанҷад, на `approve`.
    labelKey: "procurement.rfq.action.award",
    permission: PROCUREMENT_PERMISSIONS.manage,
  },
};

/**
 * Матритсаи гузариши RFQ (`services_requests`):
 * `record_response` танҳо аз {issued, responses_pending} (сатрҳои 518-522),
 * award танҳо аз `RFQ_AWARDABLE` = {responses_received, evaluating}.
 */
const RFQ_TRANSITIONS: Record<RfqStatus, readonly RfqAction[]> = {
  draft: ["issue"],
  issued: ["recordResponse"],
  responses_pending: ["recordResponse"],
  responses_received: ["award"],
  evaluating: ["award"],
  awarded: [],
  closed: [],
  cancelled: [],
};

export function rfqActionsFor(
  status: RfqStatus,
  hasPermission: (code: string) => boolean
): ProcurementActionSpec<RfqAction>[] {
  return (RFQ_TRANSITIONS[status] ?? [])
    .map((action) => RFQ_ACTION_SPECS[action])
    .filter((spec) => hasPermission(spec.permission));
}

export type OrderAction = "submit" | "approve" | "issue" | "cancel" | "amend";

const ORDER_ACTION_SPECS: Record<OrderAction, ProcurementActionSpec<OrderAction>> = {
  submit: {
    action: "submit",
    labelKey: "procurement.orders.action.submit",
    permission: PROCUREMENT_PERMISSIONS.manage,
  },
  approve: {
    action: "approve",
    labelKey: "procurement.orders.action.approve",
    permission: PROCUREMENT_PERMISSIONS.approve,
  },
  issue: {
    action: "issue",
    labelKey: "procurement.orders.action.issue",
    permission: PROCUREMENT_PERMISSIONS.manage,
  },
  cancel: {
    action: "cancel",
    labelKey: "procurement.orders.action.cancel",
    permission: PROCUREMENT_PERMISSIONS.cancel,
    danger: true,
    requiresReason: true,
  },
  amend: {
    action: "amend",
    labelKey: "procurement.orders.action.amend",
    permission: PROCUREMENT_PERMISSIONS.manage,
    requiresReason: true,
  },
};

/**
 * Матритсаи гузариши фармоиши харид (`services_orders`).
 * `amend_order` ТАНҲО барои ҳолати `issued` иҷозат аст (сатрҳои 386-390);
 * барои `partially_delivered` ҳеҷ амали UI нест (гузаришҳои delivered/closed
 * аз ҷараёни қабули мол худкор мешаванд).
 */
const ORDER_TRANSITIONS: Record<PurchaseOrderStatus, readonly OrderAction[]> = {
  draft: ["submit", "cancel"],
  submitted: ["approve", "cancel"],
  approved: ["issue", "cancel"],
  issued: ["amend", "cancel"],
  partially_delivered: [],
  delivered: [],
  closed: [],
  cancelled: [],
};

export function orderActionsFor(
  status: PurchaseOrderStatus,
  hasPermission: (code: string) => boolean
): ProcurementActionSpec<OrderAction>[] {
  return (ORDER_TRANSITIONS[status] ?? [])
    .map((action) => ORDER_ACTION_SPECS[action])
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

/** Қимати decimal-и сервер ё fallback — ҳеҷ ҳисоб дар клиент. */
export function decimalText(value: string | null | undefined, fallback = "—"): string {
  if (value === null || value === undefined || value === "") return fallback;
  return value;
}

/** ID-и кӯтоҳ барои сатрҳое, ки рақами хондашаванда надоранд. */
export function shortId(id: string): string {
  return id.length > 8 ? id.slice(0, 8) : id;
}

// =============================================================================
// 7. Ҳалли ном аз рӯи ID (ба ҷои порчаи hex)
// =============================================================================
//
// *** ЧАРО ДАР КЛИЕНТ ***
// Serializer-ҳои `StockItem`/`PurchaseOrder`/`RfqLine` ҳоло ТАНҲО UUID-и хом
// медиҳанд — ҳеҷ майдони `material_name`/`warehouse_name`/`supplier_name`
// нест (санҷида шуд, ниг. ҳисобот). То он даме ки backend номро надиҳад,
// саҳифа рӯйхати каталогро, ки аллакай барои picker-ҳо бор мешавад, ҳамчун
// луғати id→ном истифода мебарад.
//
// `shortId()` fallback МЕМОНАД: агар сабт дар саҳифаи каталог набошад
// (ҳазфшуда ё берун аз ҳадди `page_size`), корбар ҳеҷ набошад ҳам ID-и кӯтоҳ
// мебинад — на сатри холӣ.

/** Ҳадди ақали объекте, ки ном дорад. */
export interface NamedRow {
  id: string;
}

/**
 * Луғати id→матн месозад ва функсияи ҳалро бармегардонад.
 *
 * @param rows сатрҳои каталог (метавонад ҳанӯз холӣ бошад — вақти боркунӣ)
 * @param label чӣ гуна сатр ба матн табдил меёбад
 */
export function nameResolver<T extends NamedRow>(
  rows: readonly T[],
  label: (row: T) => string
): (id: string | null | undefined) => string {
  const map = new Map<string, string>();
  for (const row of rows) map.set(row.id, label(row));
  return (id) => {
    if (id === null || id === undefined || id === "") return "—";
    const found = map.get(id);
    return found === undefined || found === "" ? shortId(id) : found;
  };
}

/** «SKU — Ном» барои мавод. */
export function materialLabel(row: { sku: string; name: string }): string {
  return row.sku === "" ? row.name : `${row.sku} — ${row.name}`;
}

/** «Код — Ном» барои анбор. */
export function warehouseLabel(row: { code: string; name: string }): string {
  return row.code === "" ? row.name : `${row.code} — ${row.name}`;
}

/** Коди воҳид (кӯтоҳ, дар ҷадвал ҷой намегирад). */
export function unitLabel(row: { code: string; name: string }): string {
  return row.code === "" ? row.name : row.code;
}

/** Номи намоишии таъминкунанда — `display_name` бартарӣ дорад. */
export function supplierLabel(row: { display_name: string; legal_name: string }): string {
  return row.display_name === "" ? row.legal_name : row.display_name;
}
