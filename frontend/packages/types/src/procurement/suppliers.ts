// Таъминкунандагон (Phase 6.2).
//
// САРЧАШМА: `backend/apps/procurement/serializers_suppliers.py` ва
// `models_suppliers.py`. Ҳар майдон аз `Meta.fields`-и serializer, ҳар
// `| null` аз `null=True`-и модел гирифта шудааст.
//
// *** PII: РАҚАМИ ҲИСОБ ***
// `SupplierBankDetail`-и nested ҲАМЕША маскшуда меояд (танҳо 4 рақами охир).
// Шакли пурра танҳо аз `GET/POST /suppliers/{id}/bank-details/` бо
// `procurement.manage` бармегардад — ҳамон интерфейс аст, вале қимати
// `account_number` пурра аст.

import type {
  DecimalString,
  ISODate,
  ProcurementAuditFields,
  ProcurementListParams,
  UUID,
} from "./common";

// --- Enum-ҳо (аз `models_suppliers.py`) --------------------------------------

/** `Supplier.Status`. */
export const SUPPLIER_STATUSES = [
  "draft",
  "pending_review",
  "approved",
  "suspended",
  "blocked",
  "archived",
] as const;
export type SupplierStatus = (typeof SUPPLIER_STATUSES)[number];

/** `Supplier.RiskStatus`. */
export const SUPPLIER_RISK_STATUSES = ["normal", "watch", "high"] as const;
export type SupplierRiskStatus = (typeof SUPPLIER_RISK_STATUSES)[number];

/** `SupplierContact.Locale`. */
export const SUPPLIER_CONTACT_LOCALES = ["tg", "ru", "en"] as const;
export type SupplierContactLocale = (typeof SUPPLIER_CONTACT_LOCALES)[number];

/** `SupplierAddress.Kind`. */
export const SUPPLIER_ADDRESS_KINDS = ["legal", "physical", "warehouse"] as const;
export type SupplierAddressKind = (typeof SUPPLIER_ADDRESS_KINDS)[number];

/** `SupplierDocument.Kind`. */
export const SUPPLIER_DOCUMENT_KINDS = [
  "registration",
  "tax",
  "quality",
  "contract",
  "license",
  "other",
] as const;
export type SupplierDocumentKind = (typeof SUPPLIER_DOCUMENT_KINDS)[number];

/** `SupplierContract.Status`. */
export const SUPPLIER_CONTRACT_STATUSES = ["draft", "active", "expired", "terminated"] as const;
export type SupplierContractStatus = (typeof SUPPLIER_CONTRACT_STATUSES)[number];

// --- Категория ---------------------------------------------------------------

/** `SupplierCategorySerializer`. */
export interface SupplierCategory extends ProcurementAuditFields {
  id: UUID;
  name: string;
  code: string;
}

export interface SupplierCategoryCreateBody {
  name: string;
  code: string;
}

export type SupplierCategoryUpdateBody = Partial<SupplierCategoryCreateBody>;

// --- Реквизити бонкӣ ---------------------------------------------------------

/**
 * `SupplierBankDetailSerializer` (nested, МАСКшуда) ва
 * `SupplierBankDetailFullSerializer` (пурра) ҲАМОН майдонҳоро доранд —
 * фарқ танҳо дар қимати `account_number` аст.
 */
export interface SupplierBankDetail extends ProcurementAuditFields {
  id: UUID;
  supplier: UUID;
  bank_name: string;
  account_number: string;
  bik: string;
  swift: string;
  comment: string;
}

/** `SupplierBankDetailWriteSerializer` — supplier аз URL меояд. */
export interface SupplierBankDetailCreateBody {
  bank_name: string;
  account_number: string;
  bik?: string;
  swift?: string;
  comment?: string;
}

// --- Таъминкунанда -----------------------------------------------------------

/** `SupplierSerializer` — намоиши пурра; реквизитҳо nested ва маскшуда. */
export interface Supplier extends ProcurementAuditFields {
  id: UUID;
  supplier_code: string;
  legal_name: string;
  display_name: string;
  tax_id: string;
  registration_number: string;
  status: SupplierStatus;
  categories: UUID[];
  payment_terms: string;
  currency: string;
  lead_time_days: number | null;
  minimum_order_amount: DecimalString | null;
  rating: DecimalString | null;
  risk_status: SupplierRiskStatus;
  notes: string;
  bank_details: SupplierBankDetail[];
  created_by: UUID | null;
  updated_by: UUID | null;
}

/**
 * `SupplierWriteSerializer` — `status` ва `supplier_code` ҚАСДАН нестанд:
 * ҳолат танҳо аз action-ҳо, код autogen аст.
 */
export interface SupplierCreateBody {
  legal_name: string;
  display_name?: string;
  tax_id?: string;
  registration_number?: string;
  categories?: UUID[];
  payment_terms?: string;
  currency?: string;
  lead_time_days?: number | null;
  minimum_order_amount?: DecimalString | null;
  rating?: DecimalString | null;
  risk_status?: SupplierRiskStatus;
  notes?: string;
}

export type SupplierUpdateBody = Partial<SupplierCreateBody>;

/** Филтрҳои `GET /procurement/suppliers/` (`filterset_fields`). */
export type SupplierFilters = ProcurementListParams & {
  status?: SupplierStatus;
  categories?: UUID;
  risk_status?: SupplierRiskStatus;
};

// --- Контакт -----------------------------------------------------------------

/** `SupplierContactSerializer`. */
export interface SupplierContact extends ProcurementAuditFields {
  id: UUID;
  supplier: UUID;
  name: string;
  role: string;
  phone: string;
  email: string;
  is_primary: boolean;
  locale: SupplierContactLocale;
  notify: boolean;
}

export interface SupplierContactCreateBody {
  supplier: UUID;
  name: string;
  role?: string;
  phone?: string;
  email?: string;
  is_primary?: boolean;
  locale?: SupplierContactLocale;
  notify?: boolean;
}

export type SupplierContactUpdateBody = Partial<SupplierContactCreateBody>;

// --- Суроға ------------------------------------------------------------------

/** `SupplierAddressSerializer`. */
export interface SupplierAddress extends ProcurementAuditFields {
  id: UUID;
  supplier: UUID;
  kind: SupplierAddressKind;
  address_line: string;
  city: string;
  country: string;
}

export interface SupplierAddressCreateBody {
  supplier: UUID;
  kind?: SupplierAddressKind;
  address_line: string;
  city?: string;
  country?: string;
}

export type SupplierAddressUpdateBody = Partial<SupplierAddressCreateBody>;

// --- Ҳуҷҷат ------------------------------------------------------------------

/** `SupplierDocumentSerializer`. */
export interface SupplierDocument extends ProcurementAuditFields {
  id: UUID;
  supplier: UUID;
  kind: SupplierDocumentKind;
  file: UUID;
  title: string;
  expires_at: ISODate | null;
}

export interface SupplierDocumentCreateBody {
  supplier: UUID;
  kind?: SupplierDocumentKind;
  file: UUID;
  title: string;
  expires_at?: ISODate | null;
}

export type SupplierDocumentUpdateBody = Partial<SupplierDocumentCreateBody>;

// --- Арзёбӣ ------------------------------------------------------------------

/** `SupplierEvaluationSerializer` — панҷ меъёр бо ҳудуди 0..10. */
export interface SupplierEvaluation extends ProcurementAuditFields {
  id: UUID;
  supplier: UUID;
  period: string;
  quality: DecimalString;
  delivery: DecimalString;
  price: DecimalString;
  communication: DecimalString;
  compliance: DecimalString;
  notes: string;
  manual: boolean;
}

export interface SupplierEvaluationCreateBody {
  supplier: UUID;
  period: string;
  quality: DecimalString;
  delivery: DecimalString;
  price: DecimalString;
  communication: DecimalString;
  compliance: DecimalString;
  notes?: string;
  manual?: boolean;
}

export type SupplierEvaluationUpdateBody = Partial<SupplierEvaluationCreateBody>;

// --- Шартнома ----------------------------------------------------------------

/** `SupplierContractSerializer`. */
export interface SupplierContract extends ProcurementAuditFields {
  id: UUID;
  supplier: UUID;
  contract_number: string;
  start_date: ISODate;
  end_date: ISODate | null;
  currency: string;
  payment_terms: string;
  delivery_terms: string;
  limit_amount: DecimalString | null;
  status: SupplierContractStatus;
  file: UUID | null;
}

export interface SupplierContractCreateBody {
  supplier: UUID;
  contract_number: string;
  start_date: ISODate;
  end_date?: ISODate | null;
  currency?: string;
  payment_terms?: string;
  delivery_terms?: string;
  limit_amount?: DecimalString | null;
  status?: SupplierContractStatus;
  file?: UUID | null;
}

export type SupplierContractUpdateBody = Partial<SupplierContractCreateBody>;
