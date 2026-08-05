// Типҳои МУШТАРАКи модули таъминот (Phase 6).
//
// Ҳамон қарордоди `construction/common.ts` (Phase 5): ҳар чизе, ки БЕШ АЗ ЯК
// файли домен лозим дорад, маҳз ин ҷо мемонад, ва типҳои базавии пакет аз як
// ҷо (`./common`) гирифта мешаванд, то занҷири вобастагӣ кӯтоҳ монад.
//
// *** ҚОИДАИ САРЧАШМА ***
// Ҳар тип аз serializer-и ВОҚЕИИ backend (`apps/procurement/serializers_*.py`)
// гирифта шудааст; тести
// `packages/api-client/src/procurement/__tests__/contract.test.ts` ҳамон
// файлҳои Python-ро МЕХОНАД ва номи майдонҳоро як ба як муқоиса мекунад.
//
// *** ҚОИДАИ DECIMAL ***
// DRF бо `COERCE_DECIMAL_TO_STRING=true` кор мекунад: пул, миқдор ва фоиз
// ҳамеша САТР меоянд. Ҳеҷ гоҳ `number` эълон накунед.

import type { ApiError, DecimalString, ISODate, ISODateTime, Paginated, UUID } from "../index";

// --- Кирпичҳои асосӣ ---------------------------------------------------------
export type { ApiError, DecimalString, ISODate, ISODateTime, Paginated, UUID };

/**
 * `expected_version` — қарордоди умумии optimistic locking.
 *
 * Набудани он -> 400 `expected_version_required`; кӯҳна будан -> 409
 * `stale_version`. Қимат ҳамеша аз ҷавоби охирини сервер (`row_version`).
 */
export interface ProcurementVersionBody {
  expected_version: number;
}

/**
 * Параметрҳои саҳифабандӣ ва тартиб.
 *
 * `type`, на `interface` — ҳамон дарси `ConstructionListParams`:
 * `ApiClient.buildQuery` танҳо alias-и типи объектро мепазирад.
 */
export type ProcurementListParams = {
  page?: number;
  page_size?: number;
  ordering?: string;
  search?: string;
};

/**
 * Payload-и умумии action-ҳои гузариш (`ProcurementTransitionSerializer`,
 * `SupplierTransitionSerializer`) БЕ `expected_version` — онро клиент бо
 * `withVersion` илова мекунад. Ҳатмияти reason барои reject/cancel дар
 * қабати service-и backend аст.
 */
export interface ProcurementTransitionBody {
  reason?: string;
}

/**
 * Майдонҳои аудитӣ, ки ҳар сатри таъминот дорад (`_AUDIT_FIELDS`-и
 * serializer-ҳо: archived_at, created_at, updated_at, row_version).
 */
export interface ProcurementAuditFields {
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * Кодҳои хатои ДОМЕНИИ таъминот — аз `apps/common/api/errors.py`
 * (блоки «Phase 6», қисмати procurement).
 */
export type ProcurementDomainErrorCode =
  | "supplier_not_found"
  | "supplier_blocked"
  | "supplier_duplicate"
  | "purchase_request_transition_invalid"
  | "purchase_request_approval_required"
  | "rfq_transition_invalid"
  | "quotation_invalid"
  | "quotation_award_invalid"
  | "purchase_order_transition_invalid"
  | "purchase_order_total_mismatch"
  | "procurement_wrong_tenant";

/** Кодҳои УМУМИИ транспорт — ҳамон рӯйхати Phase 5. */
export type ProcurementTransportErrorCode =
  | "expected_version_required"
  | "invalid_expected_version"
  | "stale_version"
  | "cross_tenant_reference"
  | "invalid_state_transition"
  | "business_rule_violation"
  | "validation_error"
  | "permission_denied"
  | "not_found"
  | "conflict"
  | "rate_limited"
  | "idempotency_in_progress";

/** Ҳамаи кодҳои МАЪЛУМи таъминот. */
export type ProcurementErrorCode = ProcurementDomainErrorCode | ProcurementTransportErrorCode;

/** `(string & {})` иттиҳодро кушода мекунад, вале autocomplete мемонад. */
export type ProcurementErrorCodeLike = ProcurementErrorCode | (string & {});

/** Хатои таъминот бо коди танг-типшуда. */
export interface ProcurementApiError extends Omit<ApiError, "code"> {
  code: ProcurementErrorCodeLike;
}

/** Иҷозатҳои модули таъминот — аз `apps/permissions/constants.py`. */
export type ProcurementPermission =
  | "procurement.view"
  | "procurement.request"
  | "procurement.manage"
  | "procurement.approve"
  | "procurement.cancel";
