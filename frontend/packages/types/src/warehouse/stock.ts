// Ядрои захира (Phase 6.4): анборҳо, ҷойгирҳо, баланс, ҳаракатҳо, банд,
// барӯйхатгирӣ.
//
// САРЧАШМА: `backend/apps/warehouse/serializers_stock.py` ва
// `models_stock.py`.
//
// *** БАЛАНС ТАНҲО ХОНИШ АСТ ***
// `StockItem` кэши ҷамъи ҳаракатҳост — ҳеҷ бадани навишт барои он нест;
// ҳар тағйир танҳо тавассути ҳуҷҷати ҳаракат меравад (қоидаи ledger).

import type {
  DecimalString,
  ISODateTime,
  UUID,
  WarehouseAuditFields,
  WarehouseListParams,
  WarehouseRowVersionFields,
} from "./common";

// --- Enum-ҳо (аз `models_stock.py`) ------------------------------------------

/** `Warehouse.WarehouseType`. */
export const WAREHOUSE_TYPES = [
  "central",
  "project",
  "temporary",
  "site",
  "returns",
  "quarantine",
] as const;
export type WarehouseType = (typeof WAREHOUSE_TYPES)[number];

/** `Warehouse.Status`. */
export const WAREHOUSE_STATUSES = ["active", "inactive"] as const;
export type WarehouseStatus = (typeof WAREHOUSE_STATUSES)[number];

/** `WarehouseLocation.Kind`. */
export const WAREHOUSE_LOCATION_KINDS = ["zone", "aisle", "rack", "shelf", "bin"] as const;
export type WarehouseLocationKind = (typeof WAREHOUSE_LOCATION_KINDS)[number];

/** `StockMovement.MovementType` — ҳамаи 12 навъ (аз ҷумла системавӣ). */
export const STOCK_MOVEMENT_TYPES = [
  "receipt",
  "issue",
  "transfer_out",
  "transfer_in",
  "return_to_warehouse",
  "return_to_supplier",
  "adjustment_in",
  "adjustment_out",
  "reservation",
  "reservation_release",
  "consumption",
  "reversal",
] as const;
export type StockMovementType = (typeof STOCK_MOVEMENT_TYPES)[number];

/**
 * Навъҳое, ки клиент МУСТАҚИМ сохта метавонад
 * (`serializers_stock.API_CREATABLE_MOVEMENT_TYPES`). Transfer танҳо аз
 * ҷуфти атомии `/transfers/`, reversal танҳо аз амали `reverse`.
 */
export const API_CREATABLE_MOVEMENT_TYPES = [
  "receipt",
  "issue",
  "return_to_warehouse",
  "return_to_supplier",
  "adjustment_in",
  "adjustment_out",
  "consumption",
] as const;
export type ApiCreatableMovementType = (typeof API_CREATABLE_MOVEMENT_TYPES)[number];

/** `StockMovement.Status`. */
export const STOCK_MOVEMENT_STATUSES = ["draft", "posted", "reversed", "cancelled"] as const;
export type StockMovementStatus = (typeof STOCK_MOVEMENT_STATUSES)[number];

/** `StockReservation.Status`. */
export const STOCK_RESERVATION_STATUSES = ["active", "released", "consumed", "expired"] as const;
export type StockReservationStatus = (typeof STOCK_RESERVATION_STATUSES)[number];

/** `StockCount.Status`. */
export const STOCK_COUNT_STATUSES = [
  "draft",
  "in_progress",
  "submitted",
  "approved",
  "posted",
  "cancelled",
] as const;
export type StockCountStatus = (typeof STOCK_COUNT_STATUSES)[number];

// --- Warehouse ---------------------------------------------------------------

/** `WarehouseSerializer`. */
export interface Warehouse extends WarehouseAuditFields {
  id: UUID;
  branch: UUID | null;
  project: UUID | null;
  code: string;
  name: string;
  warehouse_type: WarehouseType;
  address: string;
  manager: UUID | null;
  status: WarehouseStatus;
  /** Танҳо пас аз сохтани ҷойгирҳо таъин мешавад (PATCH). */
  default_receiving_location: UUID | null;
  default_issue_location: UUID | null;
}

export interface WarehouseCreateBody {
  branch?: UUID | null;
  project?: UUID | null;
  code: string;
  name: string;
  warehouse_type?: WarehouseType;
  address?: string;
  manager?: UUID | null;
  status?: WarehouseStatus;
  default_receiving_location?: UUID | null;
  default_issue_location?: UUID | null;
}

export type WarehouseUpdateBody = Partial<WarehouseCreateBody>;

/** Филтрҳои `GET /warehouse/warehouses/`. */
export type WarehouseFilters = WarehouseListParams & {
  warehouse_type?: WarehouseType;
  status?: WarehouseStatus;
  branch?: UUID;
  project?: UUID;
};

// --- WarehouseLocation -------------------------------------------------------

/** `WarehouseLocationSerializer` — `depth` ҳисобшаванда. */
export interface WarehouseLocation extends WarehouseAuditFields {
  id: UUID;
  warehouse: UUID;
  parent: UUID | null;
  kind: WarehouseLocationKind;
  code: string;
  is_active: boolean;
  depth: number;
}

export interface WarehouseLocationCreateBody {
  warehouse: UUID;
  parent?: UUID | null;
  kind?: WarehouseLocationKind;
  code: string;
  is_active?: boolean;
}

/** Ҷойгир ба анбори дигар НАМЕКӮЧАД — `warehouse` дар update рад мешавад. */
export type WarehouseLocationUpdateBody = Partial<Omit<WarehouseLocationCreateBody, "warehouse">>;

/** Филтрҳои `GET /warehouse/locations/`. */
export type WarehouseLocationFilters = WarehouseListParams & {
  warehouse?: UUID;
  parent?: UUID;
  kind?: WarehouseLocationKind;
  is_active?: boolean;
};

// --- StockItem (танҳо хониш) -------------------------------------------------

/** `StockItemSerializer` — баланс; ҳар тағйир танҳо аз ҳаракат. */
export interface StockItem extends WarehouseRowVersionFields {
  id: UUID;
  warehouse: UUID;
  location: UUID | null;
  material: UUID;
  batch: UUID | null;
  serial: UUID | null;
  quantity_on_hand: DecimalString;
  quantity_reserved: DecimalString;
  quantity_in_transit: DecimalString;
  /** on_hand - reserved — ҳисобшаванда. */
  quantity_available: DecimalString;
  average_cost: DecimalString | null;
}

/** Филтрҳои `GET /warehouse/stock-items/`. */
export type StockItemFilters = WarehouseListParams & {
  warehouse?: UUID;
  location?: UUID;
  material?: UUID;
  batch?: UUID;
};

// --- StockMovement -----------------------------------------------------------

/** `StockMovementLineSerializer` (танҳо хониш; версия надорад). */
export interface StockMovementLine {
  id: UUID;
  material: UUID;
  batch: UUID | null;
  serial: UUID | null;
  from_location: UUID | null;
  to_location: UUID | null;
  quantity: DecimalString;
  unit: UUID;
}

/** `StockMovementSerializer`. */
export interface StockMovement extends WarehouseRowVersionFields {
  id: UUID;
  number: string;
  movement_type: StockMovementType;
  status: StockMovementStatus;
  warehouse: UUID;
  destination_warehouse: UUID | null;
  reference_type: string;
  reference_id: string;
  reason: string;
  posted_at: ISODateTime | null;
  posted_by: UUID | null;
  reversed_movement: UUID | null;
  /**
   * Нисфи дигари ҷуфти интиқол. Ҳангоми `transfer_out`/`transfer_in` ҳарду
   * ҳаракат ба ҳамдигар ишора мекунанд, то reversal ҳарду тарафро якҷоя
   * баргардонад — вагарна захираи фантомӣ пайдо мешуд.
   */
  transfer_pair: UUID | null;
  lines: StockMovementLine[];
}

/** `StockMovementLineWriteSerializer`. */
export interface StockMovementLineWriteBody {
  material: UUID;
  batch?: UUID | null;
  serial?: UUID | null;
  from_location?: UUID | null;
  to_location?: UUID | null;
  quantity: DecimalString;
  unit: UUID;
}

/** `StockMovementCreateSerializer` — draft; қоидаҳои амиқ дар service. */
export interface StockMovementCreateBody {
  movement_type: ApiCreatableMovementType;
  warehouse: UUID;
  reference_type?: string;
  reference_id?: string;
  reason?: string;
  lines: StockMovementLineWriteBody[];
}

/** `MovementReverseSerializer` бе `expected_version` — сабаб ҳатмист. */
export interface StockMovementReverseBody {
  reason: string;
}

/** Филтрҳои `GET /warehouse/movements/`. */
export type StockMovementFilters = WarehouseListParams & {
  warehouse?: UUID;
  movement_type?: StockMovementType;
  status?: StockMovementStatus;
};

// --- Transfer ----------------------------------------------------------------

/**
 * `TransferSerializer` — `POST /warehouse/transfers/` ҷуфти атомии
 * transfer_out + transfer_in месозад ва ҲАРДУро бармегардонад.
 */
export interface StockTransferBody {
  source_warehouse: UUID;
  destination_warehouse: UUID;
  lines: StockMovementLineWriteBody[];
}

// --- StockReservation --------------------------------------------------------

/** `StockReservationSerializer`. */
export interface StockReservation extends WarehouseRowVersionFields {
  id: UUID;
  warehouse: UUID;
  material: UUID;
  batch: UUID | null;
  quantity: DecimalString;
  project: UUID | null;
  task: UUID | null;
  status: StockReservationStatus;
  expires_at: ISODateTime | null;
}

/** `StockReservationCreateSerializer`. */
export interface StockReservationCreateBody {
  warehouse: UUID;
  material: UUID;
  batch?: UUID | null;
  quantity: DecimalString;
  project?: UUID | null;
  task?: UUID | null;
  expires_at?: ISODateTime | null;
}

/** Филтрҳои `GET /warehouse/reservations/`. */
export type StockReservationFilters = WarehouseListParams & {
  warehouse?: UUID;
  material?: UUID;
  status?: StockReservationStatus;
  project?: UUID;
  task?: UUID;
};

// --- StockCount --------------------------------------------------------------

/** `StockCountLineSerializer` — `variance` ҳисобшаванда. */
export interface StockCountLine {
  id: UUID;
  material: UUID;
  batch: UUID | null;
  /**
   * Slot-и серия. Бе ин майдон фарқияти барӯйхатгирӣ ба slot-и `serial=null`
   * менавишт ва воҳиди гумшуда дар ledger «мавҷуд» мемонд.
   */
  serial: UUID | null;
  location: UUID | null;
  snapshot_quantity: DecimalString;
  /** `null` то он даме, ки шумориш supplied нашудааст. */
  counted_quantity: DecimalString | null;
  variance: DecimalString;
  row_version: number;
}

/** `StockCountSerializer`. */
export interface StockCount extends WarehouseRowVersionFields {
  id: UUID;
  number: string;
  warehouse: UUID;
  status: StockCountStatus;
  snapshot_taken_at: ISODateTime | null;
  lines: StockCountLine[];
}

/** `StockCountCreateSerializer` — танҳо анбор; snapshot-ро сервер мегирад. */
export interface StockCountCreateBody {
  warehouse: UUID;
}

/** Сатри submit (`StockCountLineSubmitSerializer`) — сифр ИҶОЗАТ аст. */
export interface StockCountSubmitLine {
  line_id: UUID;
  counted_quantity: DecimalString;
}

/** `StockCountSubmitSerializer` бе `expected_version`. */
export interface StockCountSubmitBody {
  lines: StockCountSubmitLine[];
}

/** Филтрҳои `GET /warehouse/stock-counts/`. */
export type StockCountFilters = WarehouseListParams & {
  warehouse?: UUID;
  status?: StockCountStatus;
};
