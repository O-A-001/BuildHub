// Доимиҳои workspace-и анбор (Phase 6.3–6.7).
//
// Ин файл ҲЕҶ дархост намефиристад ва ҳеҷ компонент намесозад — танҳо қиматҳои
// собит, то ҳам саҳифа ва ҳам тест онро бе дарахти React ворид кунанд.
//
// *** ЧАРО ENUM-ҳо ИН ҶО ТАКРОР НАМЕШАВАНД ***
// Ҳамаи рӯйхатҳо (`STOCK_MOVEMENT_TYPES`, `MATERIAL_STATUSES` ва ғ.) дар
// `@buildhub/types` (`packages/types/src/warehouse/*`) ҳастанд ва аз худи
// `models_*.py` гирифта шудаанд — нусхаи дуюм ҳамон камбудии Phase 4.5 мешуд.
//
// МАНБАЪҲО:
//   backend/apps/warehouse/views_catalog.py    (filterset_fields, ordering)
//   backend/apps/warehouse/views_stock.py      (filterset_fields, ordering)
//   backend/apps/warehouse/views_receiving.py  (filterset_fields, ordering)
//   backend/apps/warehouse/views_issues.py     (filterset_fields, ordering)
//   backend/apps/permissions/constants.py      (рамзҳои иҷозат)

import type { StockMovementType, WarehousePermission } from "@buildhub/types";

// =============================================================================
// 1. Иҷозатҳо
// =============================================================================

/**
 * Иҷозатҳои модул — айнан рӯйхати `required_permissions`-и ViewSet-ҳо.
 * Гейти UI қарори ниҳоӣ нест: сервер иҷозатро аз нав месанҷад.
 */
export const WAREHOUSE_PERMISSIONS = {
  /** Рӯйхат ва тафсилот. */
  view: "warehouse.view",
  /** Феҳрист, анборҳо, ҷойгирҳо. */
  manage: "warehouse.manage",
  /** Қабули мол (GRN, санҷиш, баргардонӣ ба таъминкунанда). */
  receive: "warehouse.receive",
  /** Додан/истеъмол/баргардонии мавод. */
  issue: "warehouse.issue",
  /** Интиқоли байнианборӣ. */
  transfer: "warehouse.transfer",
  /** Ислоҳ (adjustment), партов, пост/бекоркунии ҳаракат. */
  adjust: "warehouse.adjust",
  /** Барӯйхатгирӣ (stock count). */
  audit: "warehouse.audit",
} as const satisfies Record<string, WarehousePermission>;

/**
 * Навъи ҳаракат -> иҷозати post/cancel — АЙНАН
 * `views_stock._MOVEMENT_TYPE_PERMISSION`-и backend. `reverse` ба навъ нигоҳ
 * намекунад ва ҳамеша `warehouse.adjust` мехоҳад. Навъҳои бе сатр
 * (reservation/reservation_release) дар backend deny-all-анд — ин ҷо ҳам
 * тугма пайдо намешавад.
 */
export const MOVEMENT_TYPE_PERMISSIONS: Partial<Record<StockMovementType, WarehousePermission>> = {
  receipt: WAREHOUSE_PERMISSIONS.receive,
  return_to_warehouse: WAREHOUSE_PERMISSIONS.receive,
  issue: WAREHOUSE_PERMISSIONS.issue,
  consumption: WAREHOUSE_PERMISSIONS.issue,
  return_to_supplier: WAREHOUSE_PERMISSIONS.issue,
  transfer_out: WAREHOUSE_PERMISSIONS.transfer,
  transfer_in: WAREHOUSE_PERMISSIONS.transfer,
  adjustment_in: WAREHOUSE_PERMISSIONS.adjust,
  adjustment_out: WAREHOUSE_PERMISSIONS.adjust,
  reversal: WAREHOUSE_PERMISSIONS.adjust,
};

// =============================================================================
// 2. Роҳҳо
// =============================================================================

/** Роҳҳои бахш — ҳар истиноди UI аз ҳамин ҷо, то хатои имло 404-и хомӯш надиҳад. */
export const warehouseRoutes = {
  overview: "/warehouse",
  materials: "/warehouse/materials",
  materialNew: "/warehouse/materials/new",
  material: (id: string): string => `/warehouse/materials/${id}`,
  categories: "/warehouse/categories",
  units: "/warehouse/units",
  warehouses: "/warehouse/warehouses",
  warehouse: (id: string): string => `/warehouse/warehouses/${id}`,
  stock: "/warehouse/stock",
  movements: "/warehouse/movements",
  movement: (id: string): string => `/warehouse/movements/${id}`,
  transfers: "/warehouse/transfers",
  transfer: (id: string): string => `/warehouse/transfers/${id}`,
  receipts: "/warehouse/receipts",
  receiptNew: "/warehouse/receipts/new",
  receipt: (id: string): string => `/warehouse/receipts/${id}`,
  supplierReturns: "/warehouse/supplier-returns",
  issues: "/warehouse/issues",
  issueNew: "/warehouse/issues/new",
  issue: (id: string): string => `/warehouse/issues/${id}`,
  consumption: "/warehouse/consumption",
  returns: "/warehouse/returns",
  waste: "/warehouse/waste",
  stockCounts: "/warehouse/stock-counts",
  stockCount: (id: string): string => `/warehouse/stock-counts/${id}`,
  analytics: "/warehouse/analytics",
} as const;

// =============================================================================
// 3. Namespace-ҳои i18n барои нишонаҳо
// =============================================================================

/**
 * Як код (`draft`, `approved`) дар чанд домен маънои гуногун дорад — ҳар
 * нишона namespace-и худро мегирад (`packages/i18n/src/warehouse/status.ts`).
 */
export const WAREHOUSE_NAMESPACES = {
  warehouseType: "warehouse.warehouseType",
  warehouseStatus: "warehouse.warehouseStatus",
  locationKind: "warehouse.locationKind",
  movementType: "warehouse.movementType",
  movementStatus: "warehouse.movementStatus",
  reservationStatus: "warehouse.reservationStatus",
  countStatus: "warehouse.countStatus",
  materialType: "warehouse.materialType",
  materialStatus: "warehouse.materialStatus",
  unitCategory: "warehouse.unitCategory",
  barcodeType: "warehouse.barcodeType",
  receiptStatus: "warehouse.receiptStatus",
  receivingInspectionStatus: "warehouse.receivingInspectionStatus",
  supplierReturnStatus: "warehouse.supplierReturnStatus",
  issueStatus: "warehouse.issueStatus",
  consumptionStatus: "warehouse.consumptionStatus",
  returnStatus: "warehouse.returnStatus",
  returnCondition: "warehouse.returnCondition",
  wasteStatus: "warehouse.wasteStatus",
} as const;

// =============================================================================
// 4. Пешфарзи филтрҳо (номҳо АЙНАН аз `filterset_fields`)
// =============================================================================
//
// ҚОИДА: ҳар филтр пешфарзи холӣ (`""`) дорад, то `useQueryState` онро аз URL
// ҳазф кунад. Танҳо `ordering` пешфарзи ғайрихолӣ дорад.

/** `/warehouse/materials` — `MaterialViewSet`. */
export const MATERIAL_FILTER_DEFAULTS = {
  search: "",
  material_type: "",
  status: "",
  category: "",
  ordering: "sku",
};
export type MaterialFilterValues = typeof MATERIAL_FILTER_DEFAULTS;

/** `/warehouse/stock` — `StockItemViewSet`. */
export const STOCK_ITEM_FILTER_DEFAULTS = {
  warehouse: "",
  location: "",
  material: "",
  batch: "",
  ordering: "-created_at",
};
export type StockItemFilterValues = typeof STOCK_ITEM_FILTER_DEFAULTS;

/** `/warehouse/movements` — `StockMovementViewSet`. */
export const MOVEMENT_FILTER_DEFAULTS = {
  warehouse: "",
  movement_type: "",
  status: "",
  ordering: "-created_at",
};
export type MovementFilterValues = typeof MOVEMENT_FILTER_DEFAULTS;

/** `/warehouse/receipts` — `GoodsReceiptViewSet`. */
export const RECEIPT_FILTER_DEFAULTS = {
  warehouse: "",
  supplier: "",
  status: "",
  ordering: "-created_at",
};
export type ReceiptFilterValues = typeof RECEIPT_FILTER_DEFAULTS;

/** `/warehouse/supplier-returns` — `SupplierReturnViewSet`. */
export const SUPPLIER_RETURN_FILTER_DEFAULTS = {
  receipt: "",
  supplier: "",
  status: "",
  ordering: "-created_at",
};
export type SupplierReturnFilterValues = typeof SUPPLIER_RETURN_FILTER_DEFAULTS;

/** `/warehouse/issues` — `MaterialIssueViewSet`. */
export const ISSUE_FILTER_DEFAULTS = {
  warehouse: "",
  project: "",
  task: "",
  status: "",
  ordering: "-created_at",
};
export type IssueFilterValues = typeof ISSUE_FILTER_DEFAULTS;

/** `/warehouse/consumption` — `MaterialConsumptionViewSet`. */
export const CONSUMPTION_FILTER_DEFAULTS = {
  issue: "",
  project: "",
  status: "",
  ordering: "-created_at",
};
export type ConsumptionFilterValues = typeof CONSUMPTION_FILTER_DEFAULTS;

/** `/warehouse/returns` — `MaterialReturnViewSet`. */
export const RETURN_FILTER_DEFAULTS = {
  issue: "",
  warehouse: "",
  status: "",
  condition: "",
  ordering: "-created_at",
};
export type ReturnFilterValues = typeof RETURN_FILTER_DEFAULTS;

/** `/warehouse/waste` — `MaterialWasteViewSet`. */
export const WASTE_FILTER_DEFAULTS = {
  warehouse: "",
  material: "",
  project: "",
  status: "",
  ordering: "-created_at",
};
export type WasteFilterValues = typeof WASTE_FILTER_DEFAULTS;

/** `/warehouse/stock-counts` — `StockCountViewSet`. */
export const STOCK_COUNT_FILTER_DEFAULTS = {
  warehouse: "",
  status: "",
  ordering: "-created_at",
};
export type StockCountFilterValues = typeof STOCK_COUNT_FILTER_DEFAULTS;

/** `/warehouse/warehouses` — `WarehouseViewSet`. */
export const WAREHOUSE_FILTER_DEFAULTS = {
  search: "",
  warehouse_type: "",
  status: "",
  project: "",
  ordering: "code",
};
export type WarehouseFilterFormValues = typeof WAREHOUSE_FILTER_DEFAULTS;

// =============================================================================
// 5. Майдонҳои тартиб (айнан `ordering_fields`)
// =============================================================================
//
// ЧАРО ошкоро: DRF майдони ношиносро хомӯшона нодида мегирад — корбар
// «сортировкаи корнакарда» медид ва ҳеҷ хато намегирифт.

export const MATERIAL_ORDERING_OPTIONS = ["sku", "name", "status", "-created_at"] as const;
export const STOCK_ITEM_ORDERING_OPTIONS = [
  "-created_at",
  "created_at",
  "quantity_on_hand",
  "-quantity_on_hand",
] as const;
export const MOVEMENT_ORDERING_OPTIONS = [
  "-created_at",
  "created_at",
  "number",
  "-posted_at",
] as const;
export const RECEIPT_ORDERING_OPTIONS = [
  "-created_at",
  "created_at",
  "number",
  "-posted_at",
] as const;
export const ISSUE_ORDERING_OPTIONS = ["-created_at", "created_at", "number"] as const;
export const COUNT_ORDERING_OPTIONS = ["-created_at", "created_at", "number"] as const;
export const WAREHOUSE_ORDERING_OPTIONS = ["code", "name", "-created_at"] as const;

// =============================================================================
// 6. Ёварҳо
// =============================================================================

/**
 * Филтрҳои холиро аз дархост МЕПАРТОЯД ва `"true"`/`"false"`-ро ба boolean
 * табдил медиҳад — `?is_active=` (холӣ) дар `BooleanFilter` 400 медиҳад.
 */
export function toQuery(
  params: Record<string, unknown>,
  booleanKeys: readonly string[] = ["is_active"]
): Record<string, string | number | boolean> {
  const result: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    // Ҳолати UI (масалан `view`) ба сервер намеравад.
    if (key === "view") continue;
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

/**
 * Миқдори Decimal-и сервер барои намоиш: думчаи нулҳои даҳиро мебурад
 * («12.5000» -> «12.5»), вале ҲЕҶ ҲИСОБ намекунад — ҷамъҳо аз сервер меоянд.
 */
export function formatQuantity(value: string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  if (!/^-?\d+(\.\d+)?$/.test(value)) return value;
  if (!value.includes(".")) return value;
  const trimmed = value.replace(/0+$/, "").replace(/\.$/, "");
  return trimmed === "" || trimmed === "-" ? "0" : trimmed;
}

/** Матни санаи ISO (танҳо рӯз) ё ҷойгузин. */
export function dateText(value: string | null | undefined, fallback = "—"): string {
  return value === null || value === undefined || value === "" ? fallback : value.slice(0, 10);
}

/** Идентификатори кӯтоҳ барои сатрҳои бе рақами хоно. */
export function shortId(id: string): string {
  return id.length > 8 ? id.slice(0, 8) : id;
}

// =============================================================================
// Ҳалли ном аз рӯи ID (ба ҷои порчаи hex)
// =============================================================================
//
// *** ЧАРО ДАР КЛИЕНТ ***
// `StockItemSerializer`, `GoodsReceiptSerializer` ва ғайра ТАНҲО UUID-и хом
// медиҳанд — майдони `material_name`/`warehouse_name` дар backend НЕСТ
// (бо API-и зинда санҷида шуд). То он даме ки serializer номро надиҳад,
// саҳифа рӯйхати каталогро, ки аллакай барои филтрҳо бор мешавад, ҳамчун
// луғати id→ном истифода мебарад.
//
// `shortId()` ҳамчун FALLBACK мемонад — на роҳи асосӣ.

/**
 * Луғати id→матн месозад ва функсияи ҳалро бармегардонад.
 * Агар сабт наёбад — `shortId()`, то корбар ҳеҷ набошад ҳам чизе бинад.
 */
export function nameResolver<T extends { id: string }>(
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

/** Коди воҳид. */
export function unitLabel(row: { code: string; name: string }): string {
  return row.code === "" ? row.name : row.code;
}

/** Номи намоишии таъминкунанда — `display_name` бартарӣ дорад. */
export function supplierLabel(row: { display_name: string; legal_name: string }): string {
  return row.display_name === "" ? row.legal_name : row.display_name;
}
