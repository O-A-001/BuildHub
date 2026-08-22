// Талабот, дархостҳои харид, RFQ ва нархномаҳо (Phase 6.5).
//
// САРЧАШМА: `backend/apps/procurement/serializers_requests.py` ва
// `models_requests.py`.
//
// *** ҶАМЪҲО ФАҚАТ READ-ONLY ***
// `total_estimated`, `line_total`, `total`, `sourced_quantity`,
// `awarded_quantity` — ҳамаро танҳо сервер ҳисоб мекунад; дар ҳеҷ бадани
// навишт нестанд.

import type {
  DecimalString,
  ISODate,
  ISODateTime,
  ProcurementAuditFields,
  ProcurementListParams,
  UUID,
} from "./common";

// --- Enum-ҳо (аз `models_requests.py`) ---------------------------------------

/** `RequirementPriority` — ҳам талабот, ҳам дархости харид. */
export const REQUIREMENT_PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type RequirementPriority = (typeof REQUIREMENT_PRIORITIES)[number];

/** `MaterialRequirement.Source`. */
export const MATERIAL_REQUIREMENT_SOURCES = ["manual", "construction_task", "low_stock"] as const;
export type MaterialRequirementSource = (typeof MATERIAL_REQUIREMENT_SOURCES)[number];

/** `MaterialRequirement.Status`. */
export const MATERIAL_REQUIREMENT_STATUSES = [
  "open",
  "in_request",
  "sourced",
  "cancelled",
] as const;
export type MaterialRequirementStatus = (typeof MATERIAL_REQUIREMENT_STATUSES)[number];

/** `PurchaseRequest.Status`. */
export const PURCHASE_REQUEST_STATUSES = [
  "draft",
  "submitted",
  "in_review",
  "approved",
  "partially_sourced",
  "fully_sourced",
  "rejected",
  "cancelled",
  "closed",
] as const;
export type PurchaseRequestStatus = (typeof PURCHASE_REQUEST_STATUSES)[number];

/** `RequestForQuotation.Status`. */
export const RFQ_STATUSES = [
  "draft",
  "issued",
  "responses_pending",
  "responses_received",
  "evaluating",
  "awarded",
  "closed",
  "cancelled",
] as const;
export type RfqStatus = (typeof RFQ_STATUSES)[number];

/** `SupplierQuotation.Status`. */
export const QUOTATION_STATUSES = ["draft", "submitted", "selected", "rejected", "expired"] as const;
export type QuotationStatus = (typeof QUOTATION_STATUSES)[number];

// --- MaterialRequirement -----------------------------------------------------

/** `MaterialRequirementSerializer`. */
export interface MaterialRequirement extends ProcurementAuditFields {
  id: UUID;
  material: UUID;
  quantity: DecimalString;
  unit: UUID;
  required_date: ISODate;
  project: UUID | null;
  task: UUID | null;
  priority: RequirementPriority;
  specification: string;
  preferred_warehouse: UUID | null;
  source: MaterialRequirementSource;
  status: MaterialRequirementStatus;
}

export interface MaterialRequirementCreateBody {
  material: UUID;
  quantity: DecimalString;
  unit: UUID;
  required_date: ISODate;
  project?: UUID | null;
  task?: UUID | null;
  priority?: RequirementPriority;
  specification?: string;
  preferred_warehouse?: UUID | null;
  source?: MaterialRequirementSource;
}

export type MaterialRequirementUpdateBody = Partial<MaterialRequirementCreateBody>;

/** Филтрҳои `GET /procurement/material-requirements/`. */
export type MaterialRequirementFilters = ProcurementListParams & {
  status?: MaterialRequirementStatus;
  project?: UUID;
  material?: UUID;
  priority?: RequirementPriority;
  source?: MaterialRequirementSource;
};

// --- PurchaseRequest ---------------------------------------------------------

/** `PurchaseRequestLineSerializer` — сатр барои CRUD-и мустақил. */
export interface PurchaseRequestLine extends ProcurementAuditFields {
  id: UUID;
  request: UUID;
  material: UUID;
  quantity: DecimalString;
  unit: UUID;
  estimated_price: DecimalString | null;
  requirement: UUID | null;
  /** Танҳо сервер — миқдори аллакай ба RFQ/PO рафта. */
  sourced_quantity: DecimalString;
  note: string;
}

/** Сатр дар дохили create-и PR — бе майдони `request`. */
export interface PurchaseRequestLineNestedBody {
  material: UUID;
  quantity: DecimalString;
  unit: UUID;
  estimated_price?: DecimalString | null;
  requirement?: UUID | null;
  note?: string;
}

/** Бадани `POST /procurement/purchase-request-lines/`. */
export interface PurchaseRequestLineCreateBody extends PurchaseRequestLineNestedBody {
  request: UUID;
}

/** Бадани `PATCH` — сатр ба дархости дигар кӯчонида НАМЕШАВАД. */
export type PurchaseRequestLineUpdateBody = Partial<PurchaseRequestLineNestedBody>;

/** `PurchaseRequestSerializer`. */
export interface PurchaseRequest extends ProcurementAuditFields {
  id: UUID;
  number: string;
  project: UUID | null;
  required_date: ISODate;
  priority: RequirementPriority;
  status: PurchaseRequestStatus;
  cancel_reason: string;
  total_estimated: DecimalString;
  lines: PurchaseRequestLine[];
  created_by: UUID | null;
  updated_by: UUID | null;
}

/** `PurchaseRequestCreateSerializer` — number/status/total аз сервер. */
export interface PurchaseRequestCreateBody {
  project?: UUID | null;
  required_date: ISODate;
  priority?: RequirementPriority;
  lines?: PurchaseRequestLineNestedBody[];
}

/** `PurchaseRequestUpdateSerializer` — header танҳо дар draft/rejected. */
export interface PurchaseRequestUpdateBody {
  project?: UUID | null;
  required_date?: ISODate;
  priority?: RequirementPriority;
}

/** Филтрҳои `GET /procurement/purchase-requests/`. */
export type PurchaseRequestFilters = ProcurementListParams & {
  status?: PurchaseRequestStatus;
  project?: UUID;
  priority?: RequirementPriority;
};

/** Филтрҳои `GET /procurement/purchase-request-lines/`. */
export type PurchaseRequestLineFilters = ProcurementListParams & {
  request?: UUID;
  material?: UUID;
};

// --- RFQ ---------------------------------------------------------------------

/** `RFQLineSerializer` (танҳо хониш). */
export interface RfqLine extends ProcurementAuditFields {
  id: UUID;
  rfq: UUID;
  material: UUID;
  quantity: DecimalString;
  unit: UUID;
  source_request_line: UUID | null;
  awarded_quantity: DecimalString;
}

/** `RFQSupplierSerializer` (танҳо хониш). */
export interface RfqSupplier extends ProcurementAuditFields {
  id: UUID;
  rfq: UUID;
  supplier: UUID;
  invited_at: ISODateTime;
  responded: boolean;
}

/** `RFQSerializer`. */
export interface Rfq extends ProcurementAuditFields {
  id: UUID;
  number: string;
  status: RfqStatus;
  issue_date: ISODate | null;
  response_deadline: ISODate | null;
  currency: string;
  terms: string;
  lines: RfqLine[];
  suppliers: RfqSupplier[];
  created_by: UUID | null;
  updated_by: UUID | null;
}

/** Сатр дар дохили create-и RFQ (`RFQLineNestedSerializer`). */
export interface RfqLineNestedBody {
  material: UUID;
  quantity: DecimalString;
  unit: UUID;
  source_request_line?: UUID | null;
}

/**
 * `RFQCreateSerializer`.
 *
 * `lines` ва `suppliers` ҲАТМӢ ва нохолӣ мебошанд: `RFQViewSet`-и backend
 * `patch` надорад ва ҳеҷ сарҳади «сатр илова кун» вуҷуд надорад, пас сохтан
 * ЯГОНА лаҳзаи додани онҳост. Вақте инҳо ихтиёрӣ буданд, RFQ-и холӣ сохта
 * мешуд, ки ҳеҷ гоҳ issue намешуд ва пур карда намешуд.
 */
export interface RfqCreateBody {
  currency?: string;
  response_deadline?: ISODate | null;
  terms?: string;
  lines: RfqLineNestedBody[];
  suppliers: UUID[];
}

/** `RFQRecordResponseSerializer` бе `expected_version`. */
export interface RfqRecordResponseBody {
  supplier: UUID;
  quotation?: UUID | null;
}

/** Интихоби award — сатри нархнома + миқдори ихтиёрӣ. */
export interface RfqAwardSelection {
  quotation_line: UUID;
  quantity?: DecimalString;
}

/** `RFQAwardSerializer` бе `expected_version`. */
export interface RfqAwardBody {
  warehouse: UUID;
  selections: RfqAwardSelection[];
}

/** Ҷамъбасти PO-и аз award сохташуда (dict-и дастии view — на serializer). */
export interface RfqAwardOrderSummary {
  id: UUID;
  number: string;
  supplier: UUID;
  status: string;
  total_amount: DecimalString;
}

/** Ҷавоби `POST /rfqs/{id}/award/` — RFQ + рӯйхати фармоишҳои нав. */
export interface RfqAwardResult {
  rfq: Rfq;
  orders: RfqAwardOrderSummary[];
}

/** Сатри нархнома дар ҷадвали муқоиса (`services_requests.build_comparison`). */
export interface RfqComparisonLine {
  rfq_line: UUID;
  quantity: DecimalString;
  unit_price: DecimalString;
  discount_percent: DecimalString;
  line_total: DecimalString;
}

/** Балли шаффофи ҳар нархнома — формула дар ҷавоб меояд. */
export interface RfqComparisonScores {
  price: DecimalString;
  delivery: DecimalString;
  rating: DecimalString;
}

/** Сатри ҷадвали муқоиса — як нархнома. */
export interface RfqComparisonRow {
  quotation_id: UUID;
  supplier_id: UUID;
  supplier_name: string;
  status: QuotationStatus;
  currency: string;
  total: DecimalString;
  delivery_days: number | null;
  payment_terms: string;
  supplier_rating: DecimalString | null;
  scores: RfqComparisonScores;
  score: DecimalString;
  lines: RfqComparisonLine[];
}

/** Ҷавоби `GET /rfqs/{id}/comparison/` — ТАНҲО маълумот, auto-award нест. */
export interface RfqComparison {
  rfq_id: UUID;
  rfq_number: string;
  status: RfqStatus;
  formula: string;
  weights: Record<string, DecimalString>;
  auto_award: boolean;
  rows: RfqComparisonRow[];
}

/** Филтрҳои `GET /procurement/rfqs/`. */
export type RfqFilters = ProcurementListParams & {
  status?: RfqStatus;
};

// --- SupplierQuotation -------------------------------------------------------

/** `SupplierQuotationLineSerializer` (танҳо хониш). */
export interface SupplierQuotationLine extends ProcurementAuditFields {
  id: UUID;
  quotation: UUID;
  rfq_line: UUID;
  unit_price: DecimalString;
  discount_percent: DecimalString;
  quantity: DecimalString;
  line_total: DecimalString;
  awarded_quantity: DecimalString;
}

/** `SupplierQuotationSerializer`. */
export interface SupplierQuotation extends ProcurementAuditFields {
  id: UUID;
  rfq: UUID;
  supplier: UUID;
  quotation_number: string;
  quote_date: ISODate;
  valid_until: ISODate | null;
  currency: string;
  tax_percent: DecimalString;
  delivery_days: number | null;
  payment_terms: string;
  status: QuotationStatus;
  total: DecimalString;
  lines: SupplierQuotationLine[];
  created_by: UUID | null;
  updated_by: UUID | null;
}

/** Сатр дар дохили create (`SupplierQuotationLineNestedSerializer`). */
export interface SupplierQuotationLineNestedBody {
  rfq_line: UUID;
  unit_price: DecimalString;
  discount_percent?: DecimalString;
  quantity: DecimalString;
}

/** `SupplierQuotationCreateSerializer` — `line_total`/`total` аз сервер. */
export interface SupplierQuotationCreateBody {
  rfq: UUID;
  supplier: UUID;
  quotation_number: string;
  quote_date: ISODate;
  valid_until?: ISODate | null;
  currency?: string;
  tax_percent?: DecimalString;
  delivery_days?: number | null;
  payment_terms?: string;
  lines?: SupplierQuotationLineNestedBody[];
}

/** Филтрҳои `GET /procurement/supplier-quotations/`. */
export type SupplierQuotationFilters = ProcurementListParams & {
  rfq?: UUID;
  supplier?: UUID;
  status?: QuotationStatus;
};
