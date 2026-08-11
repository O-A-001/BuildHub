// Шартнома ва ҳуҷҷати муштарӣ (Phase 9.3).
//
// *** САРЧАШМАИ ҲАҚИҚАТ ***
// `backend/apps/portal/serializers_portal_billing.py` (сарҳади МУШТАРӢ),
// `backend/apps/portal/serializers_staff_billing.py` (сарҳади КОРМАНД) ва
// `backend/apps/portal/models_contract.py` (ҳамаи `TextChoices`).
// Ҳар рӯйхат ва ҳар майдон дар
// `api-client/src/customerPortal/__tests__/contract.test.ts` бо худи Python
// муқоиса мешавад — «аз хотир» навиштан дар ин файл кор намекунад.
//
// *** ДУ СОХТОРИ ҶУДО БАРОИ ЯК ҶАДВАЛ ***
// `CustomerContract*` он чизест, ки ХАРИДОР мебинад (allowlist-и дастии
// serializer-и портал), `StaffCustomerContract` бошад сатри пурраи корманд бо
// `internal_note`, `created_by` ва `row_version`. Онҳоро ба ЯК тип ҷамъ кардан
// маънои онро дошт, ки як `?` -и фаромӯшшуда ёддошти дохилиро ба экрани
// харидор мебарорад.
//
// *** ПУЛ ҲАМЕША `DecimalString` ***
// DRF бо `COERCE_DECIMAL_TO_STRING=true` кор мекунад. `parseFloat` дар
// frontend МАМНӮЪ аст: маблағ танҳо бо `formatMoney`/`formatDecimal`-и
// `@buildhub/i18n` (BigInt) ба матн табдил меёбад.

import type { DecimalString, ISODate, ISODateTime, UUID } from "../index";

// =============================================================================
// Enum-ҳо — `models_contract.py`
// =============================================================================

/** Навъи шартнома — `CustomerContractType`. ТАРТИБ ҳамон тартиби Python. */
export const CUSTOMER_CONTRACT_TYPES = [
  "reservation_agreement",
  "sale_contract",
  "installment_agreement",
  "handover_agreement",
  "addendum",
  "other",
] as const;

export type CustomerContractType = (typeof CUSTOMER_CONTRACT_TYPES)[number];

/**
 * Ҳолати шартнома — `CustomerContractStatus`.
 *
 * `draft` барои муштарӣ УМУМАН вуҷуд надорад: `customer_visible_contracts`
 * онро аз queryset мебарорад ва `retrieve` 404 медиҳад, на 403. Вале тип
 * ҳамаи ҳолатҳоро нигоҳ медорад — мизи кории корманд ҳамон enum-ро мебинад.
 */
export const CONTRACT_STATUSES = [
  "draft",
  "prepared",
  "sent_to_customer",
  "awaiting_signature",
  "signed",
  "active",
  "completed",
  "cancelled",
  "superseded",
] as const;

export type ContractStatus = (typeof CONTRACT_STATUSES)[number];

/** Нақши тарафи шартнома — `ContractPartyRole`. */
export const CONTRACT_PARTY_ROLES = [
  "buyer",
  "co_buyer",
  "seller",
  "guarantor",
  "representative",
] as const;

export type ContractPartyRole = (typeof CONTRACT_PARTY_ROLES)[number];

/** Қарори тасдиқи ДОХИЛӢ — `ContractApprovalDecision` (харидор онро намебинад). */
export const CONTRACT_APPROVAL_DECISIONS = ["approved", "rejected"] as const;

export type ContractApprovalDecision = (typeof CONTRACT_APPROVAL_DECISIONS)[number];

/** Навъи ҳуҷҷат — `CustomerDocumentType`. */
export const DOCUMENT_TYPES = [
  "contract",
  "addendum",
  "payment_schedule",
  "receipt",
  "floor_plan",
  "handover_act",
  "technical_passport",
  "certificate",
  "warranty",
  "other",
] as const;

export type DocumentType = (typeof DOCUMENT_TYPES)[number];

/**
 * Намоёнии ҳуҷҷат — `DocumentVisibility`.
 *
 * `internal` дар портал ҲЕҶ ГОҲ намеояд (`customer_visible_documents` онро
 * мебарорад). Тип онро нигоҳ медорад, зеро корманд маҳз ҳамин майдонро
 * иваз мекунад.
 */
export const DOCUMENT_VISIBILITIES = [
  "internal",
  "customer_visible",
  "customer_required",
] as const;

export type DocumentVisibility = (typeof DOCUMENT_VISIBILITIES)[number];

// =============================================================================
// Сарҳади МУШТАРӢ
// =============================================================================

/**
 * Тарафи шартнома — `PortalContractPartySerializer`.
 *
 * ТАНҲО нақш ва ном. Телефон, email ва ID-и муштарии дигар ин ҷо НЕСТАНД.
 */
export interface CustomerContractParty {
  party_role: ContractPartyRole;
  name: string;
}

/** Сатри рӯйхати «шартномаҳои ман» — `PortalContractListSerializer`. */
export interface CustomerContractListItem {
  id: UUID;
  contract_number: string;
  external_number: string;
  contract_type: CustomerContractType;
  status: ContractStatus;
  currency: string;
  contract_value: DecimalString;
  signed_date: ISODate | null;
  effective_date: ISODate | null;
  /** Рақами версия (1, 2, …) — `create_version` онро сервер зиёд мекунад. */
  version: number;
  unit_number: string;
  project_name: string;
}

/**
 * Тафсилоти шартнома — `PortalContractDetailSerializer`.
 *
 * `documents_count` шумораи ҳуҷҷатҳои НАМОЁНи ҳамин шартнома аст (сервер
 * онро баъд аз филтри намоёнӣ мешуморад) — frontend ҳеҷ чиз намешуморад.
 */
export interface CustomerContractDetail extends CustomerContractListItem {
  parties: CustomerContractParty[];
  documents_count: number;
}

/**
 * Ҳуҷҷати дастрас — `PortalDocumentSerializer`.
 *
 * `file_id`/`object_key`/`bucket` ҚАСДАН НЕСТАНД: роҳи ягонаи гирифтани
 * мазмун — action-и `download/`, ки URL-и кӯтоҳмуддати имзошуда медиҳад.
 */
export interface CustomerDocument {
  id: UUID;
  title: string;
  document_type: DocumentType;
  visibility: DocumentVisibility;
  issued_at: ISODate | null;
  created_at: ISODateTime;
  content_type: string;
  size: number;
}

/**
 * Ҷавоби `GET /portal/documents/{id}/download/` —
 * `PortalDocumentDownloadSerializer`.
 *
 * URL кӯтоҳмуддат аст (`expires_in` сония) ва дар ҳеҷ log сабт намешавад.
 * Онро дар state нигоҳ надоред: ҳар боргирӣ дархости нав мекунад.
 */
export interface CustomerDocumentDownload {
  url: string;
  expires_in: number;
  filename: string;
}

/** Филтрҳои `GET /portal/contracts/` (`filterset_fields` -и viewset). */
export interface CustomerContractFilters {
  status?: ContractStatus;
  contract_type?: CustomerContractType;
  /** `created_at` ё `signed_date` (бо `-` барои тартиби баръакс). */
  ordering?: string;
  page?: number;
  page_size?: number;
}

/** Филтрҳои `GET /portal/documents/`. */
export interface CustomerDocumentFilters {
  document_type?: DocumentType;
  contract?: UUID;
  /** `created_at` ё `issued_at`. */
  ordering?: string;
  page?: number;
  page_size?: number;
}

// =============================================================================
// Сарҳади КОРМАНД — `/customers/contracts/` ва `/customers/documents/`
// =============================================================================

/** Шартнома барои корманд — `CustomerContractSerializer.Meta.fields`. */
export interface StaffCustomerContract {
  id: UUID;
  customer: UUID;
  property: UUID | null;
  unit_number: string;
  project_name: string;
  contract_number: string;
  external_number: string;
  contract_type: CustomerContractType;
  status: ContractStatus;
  currency: string;
  contract_value: DecimalString;
  signed_date: ISODate | null;
  effective_date: ISODate | null;
  version: number;
  supersedes: UUID | null;
  internal_note: string;
  documents_count: number;
  created_by: UUID | null;
  updated_by: UUID | null;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** Ҳуҷҷат барои корманд — `CustomerDocumentSerializer.Meta.fields`. */
export interface StaffCustomerDocument {
  id: UUID;
  customer: UUID;
  contract: UUID | null;
  property: UUID | null;
  file: UUID;
  filename: string;
  content_type: string;
  size: number;
  document_type: DocumentType;
  visibility: DocumentVisibility;
  title: string;
  issued_at: ISODate | null;
  uploaded_by: UUID | null;
  created_by: UUID | null;
  updated_by: UUID | null;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** Бадани `POST /customers/contracts/` — `CustomerContractCreateSerializer`. */
export interface StaffContractCreateBody {
  customer: UUID;
  property: UUID;
  contract_type?: CustomerContractType;
  contract_value?: DecimalString;
  currency?: string;
  external_number?: string;
  effective_date?: ISODate | null;
  internal_note?: string;
}

/**
 * Бадани `PATCH /customers/contracts/{id}/` —
 * `CustomerContractUpdateSerializer.Meta.fields`.
 *
 * `status` ва `version` ин ҷо НЕСТАНД: ҳолат аз `transition/` меояд ва
 * версия аз `version/`.
 */
export interface StaffContractUpdateBody {
  contract_type?: CustomerContractType;
  external_number?: string;
  currency?: string;
  contract_value?: DecimalString;
  effective_date?: ISODate | null;
  internal_note?: string;
}

/**
 * Бадани `POST …/transition/` — `CustomerContractTransitionSerializer` БЕ
 * `expected_version` (онро `http.withVersion` мегузорад).
 */
export interface ContractTransitionBody {
  to_status: ContractStatus;
  reason?: string;
  signed_date?: ISODate | null;
}

/**
 * Бадани `POST …/version/` — `ContractVersionRequestSerializer`.
 *
 * `changes` танҳо майдонҳои рӯйхати сафеди сервисро қабул мекунад; frontend
 * рӯйхатро такрор намекунад ва хатоеро, ки backend медиҳад, нишон медиҳад.
 */
export interface ContractVersionBody {
  reason: string;
  changes?: Record<string, unknown>;
}

/** Бадани `POST …/parties/` — `ContractPartySerializer`. */
export interface ContractPartyBody {
  party_role: ContractPartyRole;
  customer?: UUID | null;
  full_name?: string;
  note?: string;
}

/** Бадани `POST …/approve/` — `ContractApprovalSerializer`. */
export interface ContractApprovalBody {
  decision: ContractApprovalDecision;
  reason?: string;
}

/** Бадани `POST /customers/documents/` — `CustomerDocumentCreateSerializer`. */
export interface StaffDocumentCreateBody {
  customer: UUID;
  file: UUID;
  title: string;
  document_type?: DocumentType;
  visibility?: DocumentVisibility;
  contract?: UUID | null;
  property?: UUID | null;
  issued_at?: ISODate | null;
}

/** Бадани `POST …/visibility/` — `DocumentVisibilitySerializer` БЕ версия. */
export interface DocumentVisibilityBody {
  visibility: DocumentVisibility;
}

/** Филтрҳои `GET /customers/contracts/` (тарафи корманд). */
export interface StaffContractFilters {
  status?: ContractStatus;
  contract_type?: CustomerContractType;
  customer?: UUID;
  property?: UUID;
  search?: string;
  ordering?: string;
  page?: number;
  page_size?: number;
}

/** Филтрҳои `GET /customers/documents/` (тарафи корманд). */
export interface StaffDocumentFilters {
  document_type?: DocumentType;
  visibility?: DocumentVisibility;
  customer?: UUID;
  contract?: UUID;
  search?: string;
  ordering?: string;
  page?: number;
  page_size?: number;
}
