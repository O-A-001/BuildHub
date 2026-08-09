// Типҳои МУШТАРАКи модули анбор (Phase 6).
//
// Ҳамон қарордоди `construction/common.ts` ва `procurement/common.ts`:
// типҳои базавӣ аз як ҷо, версия ҳатмӣ, Decimal ҳамеша САТР.
//
// САРЧАШМАИ кодҳои хато: `apps/common/api/errors.py`, блоки «Phase 6»
// (қисмати warehouse). Тести қарордод файлҳои Python-ро мехонад.

import type { ApiError, DecimalString, ISODate, ISODateTime, Paginated, UUID } from "../index";

// --- Кирпичҳои асосӣ ---------------------------------------------------------
export type { ApiError, DecimalString, ISODate, ISODateTime, Paginated, UUID };

/** `expected_version` — қарордоди умумии optimistic locking. */
export interface WarehouseVersionBody {
  expected_version: number;
}

/**
 * Параметрҳои саҳифабандӣ ва тартиб — `type`, на `interface`
 * (index signature барои `QueryParams`).
 */
export type WarehouseListParams = {
  page?: number;
  page_size?: number;
  ordering?: string;
  search?: string;
};

/**
 * Майдонҳои аудитии сатрҳои феҳрист (`archived_at` + вақтҳо + версия).
 * Сатрҳое, ки `archived_at` надоранд (ledger, барӯйхатгирӣ), инро мерос
 * НАМЕГИРАНД — онҳо `WarehouseRowVersionFields`-ро мегиранд.
 */
export interface WarehouseAuditFields {
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** Вақтҳо + версия — барои ҳуҷҷатҳои бе `archived_at`. */
export interface WarehouseRowVersionFields {
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * Кодҳои хатои ДОМЕНИИ анбор — аз `apps/common/api/errors.py`
 * (блоки «Phase 6», қисматҳои warehouse/receiving/issues).
 */
export type WarehouseDomainErrorCode =
  | "material_not_found"
  | "material_unit_invalid"
  | "unit_conversion_invalid"
  | "warehouse_not_found"
  | "warehouse_location_invalid"
  | "stock_insufficient"
  | "stock_negative_not_allowed"
  | "stock_movement_already_posted"
  | "stock_movement_reversal_invalid"
  | "stock_transfer_invalid"
  | "stock_count_already_posted"
  | "goods_receipt_over_receipt"
  | "goods_receipt_already_posted"
  | "receiving_inspection_failed"
  | "material_issue_insufficient_stock"
  | "material_consumption_exceeds_issued"
  | "material_return_invalid"
  | "warehouse_wrong_tenant";

/** Кодҳои УМУМИИ транспорт — ҳамон рӯйхати Phase 5. */
export type WarehouseTransportErrorCode =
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

/** Ҳамаи кодҳои МАЪЛУМи анбор. */
export type WarehouseErrorCode = WarehouseDomainErrorCode | WarehouseTransportErrorCode;

/** Иттиҳоди кушода бо autocomplete. */
export type WarehouseErrorCodeLike = WarehouseErrorCode | (string & {});

/** Хатои анбор бо коди танг-типшуда. */
export interface WarehouseApiError extends Omit<ApiError, "code"> {
  code: WarehouseErrorCodeLike;
}

/**
 * Иҷозатҳои модули анбор — аз `apps/permissions/constants.py`.
 * Таҷҳизот (Phase 6.8) низ ҲАМИН кодҳоро истифода мебарад — коди
 * `equipment.*` дар реестр илова нашудааст (қарори W3).
 */
export type WarehousePermission =
  | "warehouse.view"
  | "warehouse.manage"
  | "warehouse.receive"
  | "warehouse.issue"
  | "warehouse.transfer"
  | "warehouse.adjust"
  | "warehouse.audit";
