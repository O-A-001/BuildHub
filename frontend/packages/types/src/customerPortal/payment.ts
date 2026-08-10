// Пардохт, расид, тавозун ва далели пардохт (Phase 9.5).
//
// *** САРЧАШМАИ ҲАҚИҚАТ ***
// `serializers_portal_billing.py` (`PortalPaymentSerializer`,
// `PortalReceiptSerializer`, `PortalBalanceSerializer`,
// `PortalPaymentProofSerializer`, `PortalPaymentProofCreateSerializer`),
// `serializers_staff_billing.py` ва `models_payment.py`.
//
// *** ЧАРО НОМҲО БО `Customer…` СAР МЕШАВАНД ***
// `packages/types` як фазои ном аст ва `./finance` аллакай `PaymentStatus`,
// `PaymentMethod` ва `PaymentAllocation`-и ХУДРО дорад (пардохти таъминотчӣ,
// на пардохти харидор). Ҳамон номро такрор кардан `export *`-и решаро
// номуайян мекард (TS2308), бинобар ин ин ҷо номҳои моделҳои Python
// (`CustomerPaymentStatus`, `CustomerPaymentMethod`) айнан гирифта шудаанд —
// онҳо ҳам дақиқтаранд, ҳам бархӯрд надоранд.
//
// *** ЧИ ДАР ИН ҶО НЕСТ ***
// `reference` (рақами супоришномаи бонкӣ) ва `notes` — ҳатто барои пардохти
// ХУДИ харидор. Онҳо ба ҳисоби бонкии ширкат ишора мекунанд ва дар канали
// портал ҷой надоранд (ниг. docstring-и serializer-и backend).

import type { DecimalString, ISODate, ISODateTime, UUID } from "../index";

// =============================================================================
// Enum-ҳо — `models_payment.py`
// =============================================================================

/** Усули пардохт — `CustomerPaymentMethod`. */
export const CUSTOMER_PAYMENT_METHODS = [
  "bank_transfer",
  "cash",
  "card_manual",
  "other",
] as const;

export type CustomerPaymentMethod = (typeof CUSTOMER_PAYMENT_METHODS)[number];

/**
 * Ҳолати пардохт — `CustomerPaymentStatus`.
 *
 * ТАНҲО `confirmed` ба тавозун таъсир мекунад; `pending` маънои «мо гирифтем,
 * вале ҳанӯз тасдиқ накардем»-ро дорад ва харидор бояд маҳз ҳаминро бинад,
 * на «пардохт шуд».
 */
export const CUSTOMER_PAYMENT_STATUSES = [
  "pending",
  "confirmed",
  "rejected",
  "reversed",
] as const;

export type CustomerPaymentStatus = (typeof CUSTOMER_PAYMENT_STATUSES)[number];

/** Ҳолати далели пардохт — `PaymentProofStatus`. */
export const PROOF_STATUSES = [
  "submitted",
  "under_review",
  "accepted",
  "rejected",
] as const;

export type ProofStatus = (typeof PROOF_STATUSES)[number];

// =============================================================================
// Сарҳади МУШТАРӢ
// =============================================================================

/**
 * Пардохти муштарӣ — `PortalPaymentSerializer`.
 *
 * `has_receipt` аз сервер меояд: тугмаи «Расид» ТАНҲО ҳамон вақт нишон дода
 * мешавад, ки расид воқеан вуҷуд дорад — вагарна харидор ба саҳифае мерафт,
 * ки 404 медиҳад.
 */
export interface CustomerPayment {
  id: UUID;
  payment_number: string;
  payment_date: ISODate;
  amount: DecimalString;
  currency: string;
  method: CustomerPaymentMethod;
  status: CustomerPaymentStatus;
  confirmed_at: ISODateTime | null;
  has_receipt: boolean;
}

/**
 * Сатри тақсимоти расид — аз `snapshot`-и `issue_receipt`.
 *
 * Serializer онро ҳамчун `ListField(child=DictField())` эълон мекунад,
 * бинобар ин шакли дақиқ дар ҳамон ҷо (сервис) сабт шудааст ва ин ҷо такрор
 * мешавад — ҳар се калид дар snapshot ҳамеша ҳастанд.
 */
export interface CustomerReceiptAllocation {
  plan_number: string;
  sequence: number;
  due_date: ISODate;
  amount: DecimalString;
}

/**
 * Расид барои ЧОП — `PortalReceiptSerializer`.
 *
 * Ҳамаи майдонҳо САТРанд, зеро онҳо аз `snapshot`-и ЯХКАРДА меоянд: расид
 * ҳуҷҷати як лаҳза аст ва баъд аз тағйири нақша ҳамон рақамҳоро нигоҳ
 * медорад.
 *
 * `is_fiscal` ҲАМЕША `false` — ин ҳуҷҷат фискалӣ НЕСТ ва UI бояд инро ошкоро
 * нависад, вагарна харидор онро ба ҳисоботи андоз мебурд.
 */
export interface CustomerReceipt {
  receipt_number: string;
  issued_at: string;
  payment_number: string;
  payment_date: string;
  amount: string;
  currency: string;
  method: string;
  customer_number: string;
  property: string;
  allocations: CustomerReceiptAllocation[];
  is_fiscal: boolean;
}

/**
 * Тавозуни муштарӣ — `PortalBalanceSerializer`
 * (`GET /portal/balance/`, `services_payment.customer_balance`).
 *
 * *** ФРОНТЕНД ҲЕҶ ЧИЗ ҲИСОБ НАМЕКУНАД (§42) ***
 * `outstanding` бо қоидаи «ҷамъи ҷадвал − ҳамаи пардохтҳои тасдиқшуда, вале
 * на камтар аз 0» шумурда мешавад ва пешпардохти ҳанӯз тақсимнашударо низ
 * ба ҳисоб мегирад. `overdue` бошад ТАНҲО аз тақсимоти воқеӣ меояд. Ин ду
 * қоида дар клиент такрорнашавандаанд — ҳамон рақаме нишон дода мешавад, ки
 * сервер дод.
 */
export interface CustomerBalance {
  currency: string;
  contract_value: DecimalString;
  down_payment: DecimalString;
  paid: DecimalString;
  outstanding: DecimalString;
  overdue: DecimalString;
  next_due_date: ISODate | null;
  next_due_amount: DecimalString | null;
}

/**
 * Далели пардохти боркардаи муштарӣ — `PortalPaymentProofSerializer`.
 *
 * `review_note` ба муштарӣ МЕРАВАД: маҳз он мегӯяд, чаро рад шуд. Матни он аз
 * корманд меояд ва UI онро ҳамчун иқтибос нишон медиҳад.
 */
export interface PaymentProof {
  id: UUID;
  amount_claimed: DecimalString;
  paid_at_claimed: ISODate;
  status: ProofStatus;
  review_note: string;
  reviewed_at: ISODateTime | null;
  created_at: ISODateTime;
}

/**
 * Бадани `POST /portal/payment-proofs/` —
 * `PortalPaymentProofCreateSerializer`.
 *
 * ЯГОНА амали навиштани муштарӣ дар ин домен. `status` ва `review_note` ин ҷо
 * НЕСТАНД: муштарӣ ҳолати баррасиро таъин карда наметавонад.
 */
export interface PaymentProofCreateBody {
  /** `id`-и `FileObject`-и аллакай боршуда (presign -> PUT -> complete). */
  file: UUID;
  amount_claimed: DecimalString;
  paid_at_claimed: ISODate;
  /** UUID-и АЛОҚАи муштарӣ ↔ объект (ихтиёрӣ). */
  property?: UUID | null;
}

/** Филтрҳои `GET /portal/payments/`. */
export interface CustomerPaymentFilters {
  status?: CustomerPaymentStatus;
  method?: CustomerPaymentMethod;
  /** `payment_date` ё `created_at`. */
  ordering?: string;
  page?: number;
  page_size?: number;
}

/** Филтрҳои `GET /portal/payment-proofs/`. */
export interface CustomerPaymentProofFilters {
  status?: ProofStatus;
  ordering?: string;
  page?: number;
  page_size?: number;
}

// =============================================================================
// Сарҳади КОРМАНД — `/customers/payments/` ва `/customers/payment-proofs/`
// =============================================================================

/**
 * Пардохт барои корманд — `CustomerPaymentSerializer.Meta.fields`.
 *
 * `reference` МАСКШУДА меояд, агар корманд иҷозати
 * `customers.view_sensitive` надошта бошад (`mask_reference` дар сервис) —
 * UI онро ҳамон тавр нишон медиҳад ва ҳеҷ гоҳ «кушода» намекунад.
 */
export interface StaffCustomerPayment {
  id: UUID;
  customer: UUID;
  property: UUID | null;
  contract: UUID | null;
  plan: UUID | null;
  payment_number: string;
  payment_date: ISODate;
  amount: DecimalString;
  currency: string;
  method: CustomerPaymentMethod;
  reference: string;
  status: CustomerPaymentStatus;
  reversed_by: UUID | null;
  reject_reason: string;
  notes: string;
  confirmed_by: UUID | null;
  confirmed_at: ISODateTime | null;
  allocation_total: DecimalString;
  created_by: UUID | null;
  updated_by: UUID | null;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** Далел барои корманд — `PaymentProofSerializer.Meta.fields`. */
export interface StaffPaymentProof {
  id: UUID;
  customer: UUID;
  payment: UUID | null;
  property: UUID | null;
  file: UUID;
  filename: string;
  amount_claimed: DecimalString;
  paid_at_claimed: ISODate;
  status: ProofStatus;
  review_note: string;
  reviewed_by: UUID | null;
  reviewed_at: ISODateTime | null;
  created_payment: UUID | null;
  created_by: UUID | null;
  updated_by: UUID | null;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** Сатри тақсимоти дастӣ — `AllocationRowSerializer`. */
export interface PaymentAllocationRow {
  item: UUID;
  amount: DecimalString;
}

/**
 * Бадани `POST /customers/payments/` — `CustomerPaymentCreateSerializer`.
 *
 * Ҳолат ҳамеша `pending` аст ва вуруди он қабул намешавад: тасдиқ амали
 * ҶУДОГОНА бо иҷозати `customers.confirm_payments` мебошад.
 */
export interface StaffPaymentCreateBody {
  customer: UUID;
  amount: DecimalString;
  payment_date?: ISODate | null;
  method?: CustomerPaymentMethod;
  currency?: string;
  reference?: string;
  property?: UUID | null;
  contract?: UUID | null;
  plan?: UUID | null;
  allocations?: PaymentAllocationRow[];
  auto_allocate?: boolean;
  notes?: string;
}

/** Бадани `POST …/allocate/` — `CustomerPaymentAllocateSerializer` БЕ версия. */
export interface CustomerPaymentAllocateBody {
  allocations?: PaymentAllocationRow[];
  auto_allocate?: boolean;
}

/**
 * Бадани `POST …/reject/` ва `…/reverse/` — `PaymentReasonActionSerializer`
 * БЕ версия.
 */
export interface PaymentReasonBody {
  reason: string;
}

/** Бадани `POST /customers/payment-proofs/{id}/review/` БЕ версия. */
export interface PaymentProofReviewBody {
  decision: ProofStatus;
  review_note?: string;
  create_payment?: boolean;
  payment?: UUID | null;
}

/** Филтрҳои `GET /customers/payments/`. */
export interface StaffPaymentFilters {
  status?: CustomerPaymentStatus;
  method?: CustomerPaymentMethod;
  customer?: UUID;
  plan?: UUID;
  property?: UUID;
  search?: string;
  ordering?: string;
  page?: number;
  page_size?: number;
}

/** Филтрҳои `GET /customers/payment-proofs/`. */
export interface StaffPaymentProofFilters {
  status?: ProofStatus;
  customer?: UUID;
  ordering?: string;
  page?: number;
  page_size?: number;
}
