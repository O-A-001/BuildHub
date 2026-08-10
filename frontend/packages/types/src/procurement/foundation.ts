// Пойдевори таъминот (Phase 6.1): танзимот ва сиёсатҳои тасдиқ.
//
// САРЧАШМА: `backend/apps/procurement/serializers_foundation.py`
// (`ProcurementSettingsSerializer`, `ApprovalPolicySerializer`,
// `ApprovalStepSerializer`, `ApprovalPolicyWriteSerializer`) ва
// `models_foundation.py` барои nullability ва enum-ҳо.

import type { DecimalString, ISODateTime, UUID } from "./common";

// --- Enum-ҳо -----------------------------------------------------------------

/**
 * `ApprovalDocumentType` — навъҳои ҳуҷҷате, ки сиёсати тасдиқ мегиранд.
 *
 * Реестри ЯГОНА: аз Phase 7 муҳаррики тасдиқ ва рақамгузорӣ барои молия низ
 * ҳаминро истифода мебаранд (`BUD`, `EST`, `CON`, `INV`, `PAY`, `CO`) — ниг.
 * `backend/apps/procurement/models_foundation.py`.
 *
 * Аз Phase 9 портали муштарӣ низ ҳамин реестрро мегирад (`CUS`, `CSC`, `INS`,
 * `CPAY`, `RCP`, `REQ`, `HND`, `WRQ`): моделҳо дар `apps/portal` мемонанд,
 * вале рақамро ҳамон ҳисобкунаки procurement медиҳад.
 *
 * ЭЗОҲ БАРОИ ТАҲРИРКУНАНДА: дохили массив шарҳ НАГУЗОРЕД — таҳлилгари
 * `tsConstArray` (тести contract) сатрҳоро хом мехонад ва шарҳро ҳамчун
 * қимат мегирад.
 */
export const APPROVAL_DOCUMENT_TYPES = [
  "PR",
  "RFQ",
  "PO",
  "GRN",
  "ISS",
  "TRF",
  "ADJ",
  "SUPPLIER",
  "BUD",
  "EST",
  "CON",
  "INV",
  "PAY",
  "CO",
  "CUS",
  "CSC",
  "INS",
  "CPAY",
  "RCP",
  "REQ",
  "HND",
  "WRQ",
] as const;
export type ApprovalDocumentType = (typeof APPROVAL_DOCUMENT_TYPES)[number];

/** `ApprovalDecision.Decision` — қарори як қадами занҷир. */
export const APPROVAL_DECISIONS = ["approved", "rejected", "returned"] as const;
export type ApprovalDecision = (typeof APPROVAL_DECISIONS)[number];

// --- Танзимот (singleton-и ширкат) -------------------------------------------

/** `ProcurementSettingsSerializer` — `GET /procurement/settings/`. */
export interface ProcurementSettings {
  id: UUID;
  company: UUID;
  default_currency: string;
  over_receipt_tolerance_percent: DecimalString;
  allow_negative_stock: boolean;
  self_approval_allowed: boolean;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** Бадани `PATCH /procurement/settings/{id}/` (бе `expected_version`). */
export interface ProcurementSettingsUpdateBody {
  default_currency?: string;
  over_receipt_tolerance_percent?: DecimalString;
  allow_negative_stock?: boolean;
  self_approval_allowed?: boolean;
}

// --- Сиёсатҳои тасдиқ --------------------------------------------------------

/** `ApprovalStepSerializer` — қадам ҳамеша дар дохили сиёсат навишта мешавад. */
export interface ApprovalStep {
  id: UUID;
  sequence: number;
  approver_role: string;
  approver_user: UUID | null;
  is_parallel: boolean;
}

/** Қадам дар бадани навишт — бе `id` (занҷир ПУРРА иваз мешавад). */
export interface ApprovalStepWriteBody {
  sequence: number;
  approver_role?: string;
  approver_user?: UUID | null;
  is_parallel?: boolean;
}

/** `ApprovalPolicySerializer` — намоиши пурраи сиёсат (танҳо хониш). */
export interface ApprovalPolicy {
  id: UUID;
  document_type: ApprovalDocumentType;
  min_amount: DecimalString;
  /** `null` = «то беохир» (диапазон ним-кушода). */
  max_amount: DecimalString | null;
  is_active: boolean;
  steps: ApprovalStep[];
  archived_at: ISODateTime | null;
  created_by: UUID | null;
  updated_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * `ApprovalPolicyWriteSerializer` — сохтан/навсозӣ.
 *
 * `steps` занҷири ПУРРАИ навро иваз мекунад, на patch-и қадам ба қадам.
 */
export interface ApprovalPolicyCreateBody {
  document_type: ApprovalDocumentType;
  min_amount?: DecimalString;
  max_amount?: DecimalString | null;
  is_active?: boolean;
  steps?: ApprovalStepWriteBody[];
}

/** Бадани `PATCH` — ҳама ихтиёрӣ. */
export type ApprovalPolicyUpdateBody = Partial<ApprovalPolicyCreateBody>;
