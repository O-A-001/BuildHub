// Ҳисобномаи таъминкунанда ва пардохт (Phase 7.5).
//
// Сарчашма: `apps/finance/models_invoice.py` +
// `apps/finance/serializers_invoice.py` + `services_invoice`/`services_payment`.
//
// *** ЧАРО `outstanding_amount` МАЙДОНИ ҶАВОБ АСТ, ВАЛЕ КЭШИ БАЗА НЕ ***
// Он ТАРҲИ СОДДАи `total_amount − paid_amount` аст. UI набояд онро худаш
// ҳисоб кунад (сатр минус сатр = хатои дақиқӣ) — сервер онро тайёр медиҳад.

import type {
  FinanceGeneratedAt,
  FinanceListParams,
  ISODate,
  ISODateTime,
  MoneyString,
  PercentString,
  QuantityString,
  UnitRateString,
  UUID,
} from "./common";

// --- Enum-ҳо -----------------------------------------------------------------

/** `VendorInvoice.Status`. */
export type InvoiceStatus =
  | "draft"
  | "submitted"
  | "under_review"
  | "approved"
  | "partially_paid"
  | "paid"
  | "disputed"
  | "rejected"
  | "cancelled";

export const INVOICE_STATUSES = [
  "draft",
  "submitted",
  "under_review",
  "approved",
  "partially_paid",
  "paid",
  "disputed",
  "rejected",
  "cancelled",
] as const satisfies readonly InvoiceStatus[];

/** `VendorInvoice.MatchStatus` — натиҷаи мутобиқати сеҷониба (PO/GRN/Invoice). */
export type InvoiceMatchStatus = "not_required" | "matched" | "variance" | "failed";

export const INVOICE_MATCH_STATUSES = [
  "not_required",
  "matched",
  "variance",
  "failed",
] as const satisfies readonly InvoiceMatchStatus[];

/**
 * `MATCH_FLAGS` — маҷмӯи ПӮШИДАи flag-ҳои мутобиқат.
 *
 * Рӯйхати сахт қасдан аст: он ба UI, ба ҳисобот ва ба қоидаи блоки
 * `approve/` меравад ва сатри «озод»-и тасодуфӣ ҳамаи серо хомӯшона мешикаст.
 */
export type InvoiceMatchFlag =
  | "quantity_variance"
  | "price_variance"
  | "missing_receipt"
  | "over_invoice"
  | "duplicate_invoice"
  | "missing_po";

export const INVOICE_MATCH_FLAGS = [
  "quantity_variance",
  "price_variance",
  "missing_receipt",
  "over_invoice",
  "duplicate_invoice",
  "missing_po",
] as const satisfies readonly InvoiceMatchFlag[];

/** `APPROVED_INVOICE_STATUSES` — ҳисобнома ТАСДИҚШУДА ҳисоб мешавад. */
export const APPROVED_INVOICE_STATUSES = [
  "approved",
  "partially_paid",
  "paid",
  "disputed",
] as const satisfies readonly InvoiceStatus[];

/**
 * `PAYABLE_INVOICE_STATUSES` — ба ҳисобнома пардохт баста мешавад.
 *
 * `disputed` қасдан НЕСТ: ҳисобномаи баҳсӣ то ҳалли баҳс пардохт намешавад.
 */
export const PAYABLE_INVOICE_STATUSES = [
  "approved",
  "partially_paid",
] as const satisfies readonly InvoiceStatus[];

/** `PaymentRecord.Method`. */
export type PaymentMethod = "bank_transfer" | "cash" | "card" | "other";

export const PAYMENT_METHODS = [
  "bank_transfer",
  "cash",
  "card",
  "other",
] as const satisfies readonly PaymentMethod[];

/**
 * `PaymentRecord.Status`.
 *
 * Сатри `posted` ТАҒЙИРНОПАЗИР аст: ислоҳ танҳо ҳуҷҷати НАВи сторно
 * (`reverse/`), ки `reversed_by`-ро мебандад.
 */
export type PaymentStatus = "draft" | "posted" | "reversed" | "cancelled";

export const PAYMENT_STATUSES = [
  "draft",
  "posted",
  "reversed",
  "cancelled",
] as const satisfies readonly PaymentStatus[];

// --- VendorInvoiceLine -------------------------------------------------------

/**
 * `VendorInvoiceLineSerializer` — `amount` СЕРВЕР-ҳисоб.
 *
 * Чор FK-и пайванд (`po_line`, `contract_line`, `goods_receipt_line`,
 * `wbs_node`) мутобиқати сеҷониба ва план-фактро имконпазир мекунанд — бе
 * онҳо ҳар ҳисобот «ин сатр кадом фармоиш буд»-ро ТАХМИН мекард.
 */
export interface VendorInvoiceLine {
  id: UUID;
  invoice: UUID;
  cost_code: UUID;
  description: string;
  quantity: QuantityString;
  unit_rate: UnitRateString;
  amount: MoneyString;
  tax_percent: PercentString;
  po_line: UUID | null;
  contract_line: UUID | null;
  goods_receipt_line: UUID | null;
  wbs_node: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `VendorInvoiceLineWriteSerializer` — сатр дар дохили `POST invoices/`. */
export interface VendorInvoiceLineNestedBody {
  cost_code: UUID;
  description?: string;
  quantity: QuantityString;
  unit_rate: UnitRateString;
  tax_percent?: PercentString;
  po_line?: UUID | null;
  contract_line?: UUID | null;
  goods_receipt_line?: UUID | null;
  wbs_node?: UUID | null;
}

/** `VendorInvoiceLineCreateSerializer` — ҳамон воридот + `invoice`. */
export interface VendorInvoiceLineCreateBody {
  invoice: UUID;
  cost_code: UUID;
  description?: string;
  quantity: QuantityString;
  unit_rate: UnitRateString;
  tax_percent?: PercentString;
  po_line?: UUID | null;
  contract_line?: UUID | null;
  goods_receipt_line?: UUID | null;
  wbs_node?: UUID | null;
}

/** `VendorInvoiceLineUpdateSerializer` — танҳо дар ҳисобномаи `draft`. */
export interface VendorInvoiceLineUpdateBody {
  cost_code?: UUID;
  description?: string;
  quantity?: QuantityString;
  unit_rate?: UnitRateString;
  tax_percent?: PercentString;
  po_line?: UUID | null;
  contract_line?: UUID | null;
  goods_receipt_line?: UUID | null;
  wbs_node?: UUID | null;
}

export type VendorInvoiceLineFilters = FinanceListParams & {
  invoice?: UUID;
  cost_code?: UUID;
  po_line?: UUID;
  wbs_node?: UUID;
};

// --- InvoiceAttachment -------------------------------------------------------

/** `InvoiceAttachmentSerializer` — `object_key`/`bucket` ҲЕҶ ГОҲ намебарояд. */
export interface InvoiceAttachment {
  id: UUID;
  invoice: UUID;
  file: UUID;
  title: string;
  created_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `InvoiceAttachmentWriteSerializer` — `POST invoices/{id}/attachments/`. */
export interface InvoiceAttachmentCreateBody {
  file: UUID;
  title?: string;
}

/** `InvoiceAttachmentRemoveSerializer` — бадани `DELETE attachments/`. */
export interface InvoiceAttachmentRemoveBody {
  attachment: UUID;
}

// --- VendorInvoice -----------------------------------------------------------

/**
 * `VendorInvoiceSerializer` — ПУРРА хонданӣ.
 *
 * `number` рақами ДОХИЛӢ (`INV-2026-000001`), `invoice_number` рақами
 * ТАЪМИНКУНАНДА. Такрори `(supplier, invoice_number)` дар сатҳи БАЗА баста
 * аст — маҳз ҳимоя аз пардохти дукарата.
 */
export interface VendorInvoice {
  id: UUID;
  project: UUID;
  supplier: UUID | null;
  counterparty_name: string;
  counterparty_label: string;
  contract: UUID | null;
  purchase_order: UUID | null;
  number: string;
  invoice_number: string;
  invoice_date: ISODate;
  due_date: ISODate | null;
  currency: string;
  subtotal: MoneyString;
  tax_amount: MoneyString;
  discount_amount: MoneyString;
  total_amount: MoneyString;
  paid_amount: MoneyString;
  outstanding_amount: MoneyString;
  status: InvoiceStatus;
  match_status: InvoiceMatchStatus;
  match_flags: InvoiceMatchFlag[];
  notes: string;
  lines: VendorInvoiceLine[];
  attachments: InvoiceAttachment[];
  archived_at: ISODateTime | null;
  created_by: UUID | null;
  updated_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * `VendorInvoiceCreateSerializer`.
 *
 * `claimed_total` ДАЪВОи муҳосиб аст (рақами коғаз), на таъиноти ҷамъ:
 * сервер ҳисоби худро бо он МУҚОИСА мекунад ва фарқро 422
 * `invoice_total_invalid` медиҳад — хато дар лаҳзаи воридот пайдо мешавад,
 * на пас аз пардохт.
 */
export interface VendorInvoiceCreateBody {
  project: UUID;
  supplier?: UUID | null;
  counterparty_name?: string;
  contract?: UUID | null;
  purchase_order?: UUID | null;
  invoice_number: string;
  invoice_date: ISODate;
  due_date?: ISODate | null;
  currency?: string;
  discount_amount?: MoneyString;
  notes?: string;
  lines?: VendorInvoiceLineNestedBody[];
  claimed_total?: MoneyString | null;
}

/** `VendorInvoiceUpdateSerializer` — ТАНҲО дар `draft`. */
export interface VendorInvoiceUpdateBody {
  supplier?: UUID | null;
  counterparty_name?: string;
  contract?: UUID | null;
  purchase_order?: UUID | null;
  invoice_number?: string;
  invoice_date?: ISODate;
  due_date?: ISODate | null;
  discount_amount?: MoneyString;
  notes?: string;
  claimed_total?: MoneyString | null;
}

export type VendorInvoiceFilters = FinanceListParams & {
  status?: InvoiceStatus;
  match_status?: InvoiceMatchStatus;
  project?: UUID;
  supplier?: UUID;
  contract?: UUID;
  purchase_order?: UUID;
  currency?: string;
};

/**
 * Як сатри тафсилоти мутобиқат — шакли он аз `services_invoice.match`
 * (`details.append({...})`). Танҳо сатрҳои БО flag ба ин рӯйхат мераванд.
 */
export interface InvoiceMatchLine {
  line_id: UUID;
  po_line_id: UUID;
  ordered: QuantityString;
  received: QuantityString;
  invoiced: QuantityString;
  po_price: UnitRateString;
  invoice_price: UnitRateString;
  flags: InvoiceMatchFlag[];
}

/**
 * `InvoiceMatchResultSerializer` — ҷавоби `POST invoices/{id}/match/`.
 *
 * `POST` аст, на `GET`: он `match_status`/`match_flags`-и ҳуҷҷатро
 * МЕНАВИСАД.
 */
export interface InvoiceMatchResult {
  match_status: InvoiceMatchStatus;
  match_flags: InvoiceMatchFlag[];
  tolerance_percent: PercentString;
  lines: InvoiceMatchLine[];
  checked_at: ISODateTime;
}

/** Ҷавоби `GET invoices/{id}/summary/` (`services_invoice.invoice_summary`). */
export interface InvoiceSummary extends FinanceGeneratedAt {
  lines_total: MoneyString;
  subtotal: MoneyString;
  tax_amount: MoneyString;
  discount_amount: MoneyString;
  total_amount: MoneyString;
  paid_amount: MoneyString;
  outstanding_amount: MoneyString;
  match_status: InvoiceMatchStatus;
  match_flags: InvoiceMatchFlag[];
}

// --- PaymentAllocation -------------------------------------------------------

/**
 * `PaymentAllocationSerializer` — реестри ТАНҲО-ХОНДАН.
 *
 * Сатр танҳо аз худи пардохт таваллуд мешавад
 * (`POST payments/{id}/allocations/`). ҚОИДАИ ОҲАНИН:
 * `Σ allocation.amount == payment.amount`.
 */
export interface PaymentAllocation {
  id: UUID;
  payment: UUID;
  invoice: UUID;
  amount: MoneyString;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `PaymentAllocationWriteSerializer` — як сатри тақсим. */
export interface PaymentAllocationInputBody {
  invoice: UUID;
  amount: MoneyString;
}

/** `PaymentAllocateSerializer` — тақсимро ПУРРА аз нав менависад. */
export interface PaymentAllocateBody {
  allocations: PaymentAllocationInputBody[];
}

export type PaymentAllocationFilters = FinanceListParams & {
  payment?: UUID;
  invoice?: UUID;
};

// --- PaymentRecord -----------------------------------------------------------

/**
 * `PaymentRecordSerializer`.
 *
 * *** МАХФИЯТ ***
 * Бе иҷозати `finance.view_sensitive` майдонҳои `payment_reference` ва
 * `notes` МАСКШУДА бармегарданд (танҳо 4 аломати охир). UI набояд онҳоро
 * ҳамчун қимати воқеӣ ба ҷои дигар нависад ё дар log нишон диҳад.
 */
export interface PaymentRecord {
  id: UUID;
  project: UUID;
  supplier: UUID | null;
  counterparty_name: string;
  counterparty_label: string;
  /** Ҳисобномаи асосӣ; `null` барои пардохти АВАНСӢ. */
  invoice: UUID | null;
  number: string;
  /** МАХФӢ — маскшуда бе `finance.view_sensitive`. */
  payment_reference: string;
  payment_date: ISODate;
  currency: string;
  amount: MoneyString;
  method: PaymentMethod;
  status: PaymentStatus;
  reversed_by: UUID | null;
  /** МАХФӢ — маскшуда бе `finance.view_sensitive`. */
  notes: string;
  allocations: PaymentAllocation[];
  archived_at: ISODateTime | null;
  created_by: UUID | null;
  updated_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * `PaymentRecordCreateSerializer`.
 *
 * `auto_post` пешфарз `true`: роҳи асосии муҳосиб «пул рафт — сабт кун» аст
 * ва ҳуҷҷати draft-и фаромӯшшуда қарзи ҳисобномаро ДУРӮҒ нишон медод.
 */
export interface PaymentRecordCreateBody {
  project: UUID;
  supplier?: UUID | null;
  counterparty_name?: string;
  invoice?: UUID | null;
  payment_reference?: string;
  payment_date: ISODate;
  currency?: string;
  amount: MoneyString;
  method?: PaymentMethod;
  notes?: string;
  allocations?: PaymentAllocationInputBody[];
  auto_post?: boolean;
}

/** Ҷавоби `GET payments/{id}/summary/` — БЕ ҳеҷ маълумоти махфӣ. */
export interface PaymentSummary extends FinanceGeneratedAt {
  amount: MoneyString;
  allocated_amount: MoneyString;
  unallocated_amount: MoneyString;
  invoice_count: number;
  status: PaymentStatus;
}

export type PaymentRecordFilters = FinanceListParams & {
  status?: PaymentStatus;
  project?: UUID;
  supplier?: UUID;
  invoice?: UUID;
  method?: PaymentMethod;
  currency?: string;
};
