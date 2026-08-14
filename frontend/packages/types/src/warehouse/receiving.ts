// Қабули мол (Phase 6.6 — GRN): қабул, санҷиши қабул, баргардонӣ ба
// таъминкунанда.
//
// САРЧАШМА: `backend/apps/warehouse/serializers_receiving.py` ва
// `models_receiving.py`. FK-ҳо дар serializer-ҳои хониш ҳамчун САТР render
// мешаванд (`_StringPrimaryKeyField`) — дар TS ин ҳамон `UUID` аст.

import type {
  DecimalString,
  ISODate,
  ISODateTime,
  UUID,
  WarehouseListParams,
  WarehouseRowVersionFields,
} from "./common";

// --- Enum-ҳо (аз `models_receiving.py`) --------------------------------------

/** `GoodsReceipt.Status`. */
export const GOODS_RECEIPT_STATUSES = [
  "draft",
  "received",
  "inspection_pending",
  "accepted",
  "partially_accepted",
  "rejected",
  "posted",
  "reversed",
] as const;
export type GoodsReceiptStatus = (typeof GOODS_RECEIPT_STATUSES)[number];

/** `ReceivingInspection.Status`. */
export const RECEIVING_INSPECTION_STATUSES = ["pending", "passed", "failed", "partial"] as const;
export type ReceivingInspectionStatus = (typeof RECEIVING_INSPECTION_STATUSES)[number];

/** `SupplierReturn.Status`. */
export const SUPPLIER_RETURN_STATUSES = [
  "draft",
  "approved",
  "dispatched",
  "closed",
  "cancelled",
] as const;
export type SupplierReturnStatus = (typeof SUPPLIER_RETURN_STATUSES)[number];

// --- GoodsReceipt ------------------------------------------------------------

/** `GoodsReceiptLineSerializer` (танҳо хониш). */
export interface GoodsReceiptLine {
  id: UUID;
  order_line: UUID | null;
  material: UUID;
  quantity_received: DecimalString;
  quantity_accepted: DecimalString;
  quantity_rejected: DecimalString;
  quantity_damaged: DecimalString;
  batch: UUID | null;
  expiry_date: ISODate | null;
  location: UUID | null;
  note: string;
  row_version: number;
}

/** `GoodsReceiptSerializer`. */
export interface GoodsReceipt extends WarehouseRowVersionFields {
  id: UUID;
  number: string;
  order: UUID | null;
  supplier: UUID | null;
  warehouse: UUID;
  delivery: UUID | null;
  status: GoodsReceiptStatus;
  received_at: ISODateTime | null;
  posted_at: ISODateTime | null;
  movement: UUID | null;
  lines: GoodsReceiptLine[];
  /** Аксҳои қабул (Phase 15) — танҳо хониш. */
  attachments: GoodsReceiptAttachment[];
}

/**
 * `GoodsReceiptAttachmentSerializer` — акси қабули мол.
 *
 * *** ЧАРО ҲАТТО ID-и ФАЙЛ ДАР ИН ҶО НЕСТ ***
 * `/api/v1/files/{id}/download-url/`-и умумӣ танҳо `file.view`-ро талаб
 * мекунад. Додани id-и файл боркаширо аз ПАҲЛУИ дарвозаи анбор мекушод — ва
 * сабти audit «файл гирифта шуд» мебуд, на «акси қабули GRN фалон гирифта
 * шуд». Мизоҷ файлро танҳо аз `…/attachments/{id}/download-url/` мегирад.
 */
export interface GoodsReceiptAttachment extends WarehouseRowVersionFields {
  id: UUID;
  receipt: UUID;
  /** Сатри мушаххаси қабул, агар акс ба он баста бошад. */
  line: UUID | null;
  attachment_kind: string;
  caption: string;
  captured_at: ISODateTime | null;
  file_name: string;
  file_status: string;
  content_type: string;
  size: number;
}

/** `GoodsReceiptLineWriteSerializer`. */
export interface GoodsReceiptLineWriteBody {
  material: UUID;
  quantity_received: DecimalString;
  order_line?: UUID | null;
  batch?: UUID | null;
  batch_number?: string;
  expiry_date?: ISODate | null;
  location?: UUID | null;
  note?: string;
}

/** `GoodsReceiptCreateSerializer`. */
export interface GoodsReceiptCreateBody {
  warehouse: UUID;
  order?: UUID | null;
  supplier?: UUID | null;
  delivery?: UUID | null;
  lines: GoodsReceiptLineWriteBody[];
}

/**
 * `ReceiveActionSerializer` бе `expected_version` —
 * `require_inspection=true` постро то санҷиш мебандад.
 */
export interface GoodsReceiptReceiveBody {
  require_inspection?: boolean;
}

/** Сатри санҷиш (`InspectionLineWriteSerializer`). */
export interface ReceivingInspectionLineWriteBody {
  receipt_line_id: UUID;
  quantity_passed?: DecimalString;
  quantity_failed?: DecimalString;
  quantity_damaged?: DecimalString;
  reason?: string;
  quarantine?: boolean;
}

/** `InspectReceiptSerializer` бе `expected_version`. */
export interface GoodsReceiptInspectBody {
  lines: ReceivingInspectionLineWriteBody[];
  notes?: string;
}

/** `ReceiptReverseSerializer` бе `expected_version` — сабаб ҳатмист. */
export interface GoodsReceiptReverseBody {
  reason: string;
}

/** Филтрҳои `GET /warehouse/goods-receipts/`. */
export type GoodsReceiptFilters = WarehouseListParams & {
  warehouse?: UUID;
  order?: UUID;
  supplier?: UUID;
  status?: GoodsReceiptStatus;
};

// --- ReceivingInspection (танҳо хониш) ---------------------------------------

/** `ReceivingInspectionLineSerializer`. */
export interface ReceivingInspectionLine {
  id: UUID;
  receipt_line: UUID;
  quantity_passed: DecimalString;
  quantity_failed: DecimalString;
  reason: string;
  quarantine: boolean;
  row_version: number;
}

/** `ReceivingInspectionSerializer` — санҷишро амали `inspect`-и GRN месозад. */
export interface ReceivingInspection extends WarehouseRowVersionFields {
  id: UUID;
  receipt: UUID;
  inspector: UUID | null;
  status: ReceivingInspectionStatus;
  notes: string;
  lines: ReceivingInspectionLine[];
}

/** Филтрҳои `GET /warehouse/receiving-inspections/`. */
export type ReceivingInspectionFilters = WarehouseListParams & {
  receipt?: UUID;
  status?: ReceivingInspectionStatus;
};

// --- SupplierReturn ----------------------------------------------------------

/** `SupplierReturnLineSerializer`. */
export interface SupplierReturnLine {
  id: UUID;
  receipt_line: UUID;
  quantity: DecimalString;
  row_version: number;
}

/** `SupplierReturnSerializer`. */
export interface SupplierReturn extends WarehouseRowVersionFields {
  id: UUID;
  number: string;
  receipt: UUID;
  supplier: UUID;
  status: SupplierReturnStatus;
  reason: string;
  movement: UUID | null;
  lines: SupplierReturnLine[];
}

/** `SupplierReturnLineWriteSerializer`. */
export interface SupplierReturnLineWriteBody {
  receipt_line: UUID;
  quantity: DecimalString;
}

/** `SupplierReturnCreateSerializer`. */
export interface SupplierReturnCreateBody {
  receipt: UUID;
  reason: string;
  lines: SupplierReturnLineWriteBody[];
}

/** Филтрҳои `GET /warehouse/supplier-returns/`. */
export type SupplierReturnFilters = WarehouseListParams & {
  receipt?: UUID;
  supplier?: UUID;
  status?: SupplierReturnStatus;
};
