// Типҳои МУШТАРАКи модули таҷҳизот (Phase 6.8).
//
// Ҳамон қарордоди `construction/common.ts`: типҳои базавӣ аз як ҷо,
// версия ҳатмӣ, Decimal ҳамеша САТР.
//
// *** ИҶОЗАТҲО ***
// Модули таҷҳизот кодҳои `warehouse.*`-ро истифода мебарад (қарори W3):
// дидан — `warehouse.view`, идора — `warehouse.manage`, таъин/сабти
// истифода — `warehouse.issue`. Коди `equipment.*` дар реестри permissions
// вуҷуд НАДОРАД, бинобар ин ин ҷо типи алоҳида эълон намешавад — экранҳо
// `WarehousePermission`-ро аз `../warehouse` мегиранд.

import type { ApiError, DecimalString, ISODate, ISODateTime, Paginated, UUID } from "../index";

// --- Кирпичҳои асосӣ ---------------------------------------------------------
export type { ApiError, DecimalString, ISODate, ISODateTime, Paginated, UUID };

/** `expected_version` — қарордоди умумии optimistic locking. */
export interface EquipmentVersionBody {
  expected_version: number;
}

/** Параметрҳои саҳифабандӣ — `type`, на `interface` (index signature). */
export type EquipmentListParams = {
  page?: number;
  page_size?: number;
  ordering?: string;
  search?: string;
};

/** Майдонҳои аудитии сатрҳои дорои `archived_at`. */
export interface EquipmentAuditFields {
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** Вақтҳо + версия — барои сатрҳои бе `archived_at`. */
export interface EquipmentRowVersionFields {
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * Кодҳои хатои ДОМЕНИИ таҷҳизот — аз `apps/common/api/errors.py`
 * (блоки «Phase 6», қисмати equipment).
 */
export type EquipmentDomainErrorCode =
  | "equipment_not_available"
  | "equipment_already_assigned"
  | "equipment_maintenance_due";

/** Кодҳои УМУМИИ транспорт — ҳамон рӯйхати Phase 5/6. */
export type EquipmentTransportErrorCode =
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

/** Ҳамаи кодҳои МАЪЛУМи таҷҳизот. */
export type EquipmentErrorCode = EquipmentDomainErrorCode | EquipmentTransportErrorCode;

/** Иттиҳоди кушода бо autocomplete. */
export type EquipmentErrorCodeLike = EquipmentErrorCode | (string & {});

/** Хатои таҷҳизот бо коди танг-типшуда. */
export interface EquipmentApiError extends Omit<ApiError, "code"> {
  code: EquipmentErrorCodeLike;
}
