// Фармоишҳои харид, amendment ва интиқолҳо (Phase 6.6, қисми PO).
//
// САРЧАШМА: `backend/apps/procurement/serializers_orders.py` ва
// `models_orders.py`.
//
// *** ҲЕҶ БАДАНИ НАВИШТ МАЙДОНИ ҶАМЪ НАДОРАД ***
// `subtotal`/`discount_amount`/`tax_amount`/`total_amount`/`line_total` танҳо
// сервер ҳисоб мекунад; агар клиент total фиристад, backend онро месанҷад ва
// нохониро 422 `purchase_order_total_mismatch` мекунад.

import type {
  DecimalString,
  ISODate,
  ISODateTime,
  ProcurementAuditFields,
  ProcurementListParams,
  UUID,
} from "./common";

// --- Enum-ҳо -----------------------------------------------------------------

/** `PurchaseOrder.Status`. */
export const PURCHASE_ORDER_STATUSES = [
  "draft",
  "submitted",
  "approved",
  "issued",
  "partially_delivered",
  "delivered",
  "closed",
  "cancelled",
] as const;
export type PurchaseOrderStatus = (typeof PURCHASE_ORDER_STATUSES)[number];

// --- Сатрҳои PO --------------------------------------------------------------

/** `PurchaseOrderLineSerializer` — ҷамъ ва received танҳо read-only. */
export interface PurchaseOrderLine extends ProcurementAuditFields {
  id: UUID;
  order: UUID;
  /**
   * Коди хароҷот ИХТИЁРӢ аст: фармоиши кӯҳна бе он навишта шудааст ва хариди
   * хоҷагии умумӣ онро надорад — ниг. `models_orders.py:151` (`null=True`) ва
   * `serializers_orders.py:67` (`required=False, allow_null=True`).
   */
  cost_code: UUID | null;
  material: UUID;
  quantity: DecimalString;
  unit: UUID;
  unit_price: DecimalString;
  discount_percent: DecimalString;
  line_total: DecimalString;
  /** Инро танҳо қабули анбории W3b менависад. */
  received_quantity: DecimalString;
  source_quotation_line: UUID | null;
}

/** Сатр дар дохили create-и PO (`PurchaseOrderLineNestedSerializer`). */
export interface PurchaseOrderLineNestedBody {
  /** Ниг. `PurchaseOrderLine.cost_code` — навишта мешавад, ҳатмӣ нест. */
  cost_code?: UUID | null;
  material: UUID;
  quantity: DecimalString;
  unit: UUID;
  unit_price: DecimalString;
  discount_percent?: DecimalString;
}

/** Бадани `POST /procurement/purchase-order-lines/`. */
export interface PurchaseOrderLineCreateBody extends PurchaseOrderLineNestedBody {
  order: UUID;
}

/** Бадани `PATCH` — сатр ба фармоиши дигар кӯчонида НАМЕШАВАД. */
export type PurchaseOrderLineUpdateBody = Partial<PurchaseOrderLineNestedBody>;

// --- Amendment ---------------------------------------------------------------

/** `PurchaseOrderAmendmentSerializer` (танҳо хониш). */
export interface PurchaseOrderAmendment extends ProcurementAuditFields {
  id: UUID;
  order: UUID;
  sequence: number;
  reason: string;
  /** Snapshot-и пеш/баъд — сохтори он аз сервер меояд. */
  changes: Record<string, unknown>;
  approved_by: UUID | null;
}

// --- PurchaseOrder -----------------------------------------------------------

/** `PurchaseOrderSerializer`. */
export interface PurchaseOrder extends ProcurementAuditFields {
  id: UUID;
  number: string;
  supplier: UUID;
  project: UUID | null;
  warehouse: UUID;
  currency: string;
  tax_percent: DecimalString;
  subtotal: DecimalString;
  discount_amount: DecimalString;
  tax_amount: DecimalString;
  total_amount: DecimalString;
  delivery_terms: string;
  payment_terms: string;
  status: PurchaseOrderStatus;
  source_rfq: UUID | null;
  source_request: UUID | null;
  issued_at: ISODateTime | null;
  cancel_reason: string;
  lines: PurchaseOrderLine[];
  amendments: PurchaseOrderAmendment[];
  created_by: UUID | null;
  updated_by: UUID | null;
}

/** `PurchaseOrderCreateSerializer` — ҳеҷ майдони ҷамъ қабул намешавад. */
export interface PurchaseOrderCreateBody {
  supplier: UUID;
  project?: UUID | null;
  warehouse: UUID;
  currency?: string;
  tax_percent?: DecimalString;
  delivery_terms?: string;
  payment_terms?: string;
  source_rfq?: UUID | null;
  source_request?: UUID | null;
  lines?: PurchaseOrderLineNestedBody[];
}

/** `PurchaseOrderUpdateSerializer` — header танҳо дар draft. */
export interface PurchaseOrderUpdateBody {
  project?: UUID | null;
  warehouse?: UUID;
  currency?: string;
  tax_percent?: DecimalString;
  delivery_terms?: string;
  payment_terms?: string;
}

/**
 * `PurchaseOrderAmendSerializer` бе `expected_version`: сабаб ҳатмӣ,
 * header/lines — танҳо қиматҳои НАВ; snapshot-ро сервер месозад.
 */
export interface PurchaseOrderAmendBody {
  reason: string;
  header?: Record<string, unknown>;
  lines?: Array<Record<string, unknown>>;
}

/** Ҷавоби `POST /purchase-orders/{id}/amend/` (201). */
export interface PurchaseOrderAmendResult {
  amendment: PurchaseOrderAmendment;
  order: PurchaseOrder;
}

/** Филтрҳои `GET /procurement/purchase-orders/`. */
export type PurchaseOrderFilters = ProcurementListParams & {
  status?: PurchaseOrderStatus;
  supplier?: UUID;
  project?: UUID;
  warehouse?: UUID;
};

/** Филтрҳои `GET /procurement/purchase-order-lines/`. */
export type PurchaseOrderLineFilters = ProcurementListParams & {
  order?: UUID;
  material?: UUID;
};

// --- DeliverySchedule --------------------------------------------------------

/** `DeliveryScheduleSerializer`. */
export interface DeliverySchedule extends ProcurementAuditFields {
  id: UUID;
  order: UUID;
  expected_date: ISODate;
  note: string;
}

export interface DeliveryScheduleCreateBody {
  order: UUID;
  expected_date: ISODate;
  note?: string;
}

export type DeliveryScheduleUpdateBody = Partial<DeliveryScheduleCreateBody>;

/** Филтрҳои `GET /procurement/delivery-schedules/`. */
export type DeliveryScheduleFilters = ProcurementListParams & {
  order?: UUID;
};

// --- SupplierDelivery --------------------------------------------------------

/** `SupplierDeliveryLineSerializer` (танҳо хониш). */
export interface SupplierDeliveryLine extends ProcurementAuditFields {
  id: UUID;
  delivery: UUID;
  order_line: UUID;
  quantity_delivered: DecimalString;
}

/** `SupplierDeliverySerializer`. */
export interface SupplierDelivery extends ProcurementAuditFields {
  id: UUID;
  order: UUID;
  delivery_reference: string;
  vehicle: string;
  /** PII — дар audit сабт намешавад. */
  driver_name: string;
  arrived_at: ISODateTime | null;
  note: string;
  lines: SupplierDeliveryLine[];
  created_by: UUID | null;
  updated_by: UUID | null;
}

/** Сатр дар дохили create (`SupplierDeliveryLineNestedSerializer`). */
export interface SupplierDeliveryLineNestedBody {
  order_line: UUID;
  quantity_delivered: DecimalString;
}

/** `SupplierDeliveryCreateSerializer`. */
export interface SupplierDeliveryCreateBody {
  order: UUID;
  delivery_reference: string;
  vehicle?: string;
  driver_name?: string;
  arrived_at?: ISODateTime | null;
  note?: string;
  lines?: SupplierDeliveryLineNestedBody[];
}

/** Филтрҳои `GET /procurement/supplier-deliveries/`. */
export type SupplierDeliveryFilters = ProcurementListParams & {
  order?: UUID;
};
