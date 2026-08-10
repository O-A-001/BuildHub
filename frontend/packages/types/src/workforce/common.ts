// Типҳои МУШТАРАКи модули қувваи корӣ (Phase 8).
//
// Ҳамон қарордоди `finance/common.ts` (Phase 7): ҳар чизе, ки БЕШ АЗ ЯК
// файли домен лозим дорад, маҳз ин ҷо мемонад, ва типҳои базавии пакет аз як
// ҷо (`./common`) гирифта мешаванд, то занҷири вобастагӣ кӯтоҳ монад.
//
// *** ҚОИДАИ САРЧАШМА ***
// Ҳар тип аз serializer-и ВОҚЕИИ backend (`apps/workforce/serializers_*.py`)
// гирифта шудааст; тести
// `packages/api-client/src/workforce/__tests__/contract.test.ts` ҳамон
// файлҳои Python-ро МЕХОНАД ва номи майдонҳоро як ба як муқоиса мекунад.
//
// *** ҚОИДАИ PII — ДАР WORKFORCE АЗ ҲАМА МУҲИМ ***
// Бе `workforce.view_sensitive` backend PII-ро МАСК мекунад (ниг.
// `MaskableString`): телефон/почта/рақами сертификат/рақами ҳуҷҷат ҳамчун
// `****XXXX` меоянд, `date_of_birth` -> `null`, суроғаҳо ва контактҳои
// фавқулодда -> рӯйхати ХОЛӢ. UI бояд қимати маскшударо на ҳамчун матни хом,
// балки ҳамчун «дастрасӣ маҳдуд» нишон диҳад.

import type { ApiError, ISODate, ISODateTime, Paginated, UUID } from "../index";

// --- Кирпичҳои асосӣ ---------------------------------------------------------
export type { ApiError, ISODate, ISODateTime, Paginated, UUID };

/**
 * Сатре, ки бе `workforce.view_sensitive` МАСКШУДА меояд (`****XXXX` — чор
 * аломати охир, ниг. `services_worker.mask_contact`).
 *
 * UI онро бо `isMaskedValue` шинохта, ҳамчун «пинҳон — иҷозат лозим» нишон
 * медиҳад, на ҳамчун матни хоми ситорачаҳо.
 */
export type MaskableString = string;

/** Оё қимат аз тарафи сервер маск шудааст? (`****XXXX` ё танҳо `****`). */
export function isMaskedValue(value: string | null | undefined): boolean {
  return typeof value === "string" && value.startsWith("****");
}

/**
 * `expected_version` — қарордоди умумии optimistic locking.
 *
 * Набудани он -> 400 `expected_version_required`; кӯҳна будан -> 409
 * `stale_version`. Қимат ҳамеша аз ҷавоби охирини сервер (`row_version`).
 */
export interface WorkforceVersionBody {
  expected_version: number;
}

/**
 * Параметрҳои саҳифабандӣ ва тартиб.
 *
 * `type`, на `interface` — ҳамон дарси `FinanceListParams`:
 * `ApiClient.buildQuery` танҳо alias-и типи объектро мепазирад.
 */
export type WorkforceListParams = {
  page?: number;
  page_size?: number;
  ordering?: string;
  search?: string;
};

/**
 * Payload-и умумии action-ҳои гузариш БЕ `expected_version` — онро клиент бо
 * `withVersion` илова мекунад.
 *
 * Сарчашма: `WorkerTransitionSerializer`, `ContractorTransitionSerializer`,
 * `AssignmentTransitionSerializer`, `TimeTransitionSerializer`,
 * `WorkerDocumentTransitionSerializer` — ҳамаашон як шакл доранд (reason
 * ихтиёрӣ; ҳатмияти он барои suspend/terminate/reject/revoke дар қабати
 * service-и backend аст).
 */
export interface WorkforceTransitionBody {
  reason?: string;
}

/**
 * Майдонҳои аудитии `_AUDIT_FIELDS`-и serializer-ҳои workforce:
 * `archived_at`, `created_at`, `updated_at`, `row_version`.
 *
 * ЭЗОҲ: фарқ аз молия — `created_by`/`updated_by` ин ҷо НЕСТАНД; онҳо танҳо
 * дар serializer-ҳое ҳастанд, ки ошкоро номбарашон кардаанд.
 */
export interface WorkforceAuditFields {
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** Майдонҳои муаллифӣ, ки қисми serializer-ҳо ошкоро медиҳанд. */
export interface WorkforceActorFields {
  created_by: UUID | null;
  updated_by: UUID | null;
}

/**
 * Кодҳои хатои ДОМЕНИИ workforce — блоки «Phase 8» -и
 * `apps/common/api/errors.py`, 32 код бо ҳамон ТАРТИБ.
 *
 * Тести қарордод ҳамин рӯйхатро бо худи файли Python дуҷониба муқоиса
 * мекунад: коди нави backend ё коди зиёдатии frontend тестро СУРХ мекунад.
 */
export type WorkforceDomainErrorCode =
  | "worker_not_found"
  | "worker_wrong_tenant"
  | "worker_not_active"
  | "worker_already_terminated"
  | "worker_number_conflict"
  | "trade_not_found"
  | "skill_not_found"
  | "certification_expired"
  | "certification_required"
  | "certification_invalid"
  | "contractor_not_found"
  | "contractor_blocked"
  | "team_not_found"
  | "team_member_duplicate"
  | "assignment_invalid"
  | "assignment_overlap"
  | "assignment_capacity_exceeded"
  | "assignment_qualification_missing"
  | "shift_not_found"
  | "shift_overlap"
  | "attendance_already_checked_in"
  | "attendance_not_checked_in"
  | "attendance_already_checked_out"
  | "attendance_time_invalid"
  | "timesheet_not_found"
  | "timesheet_already_locked"
  | "timesheet_overlap"
  | "overtime_invalid"
  | "leave_overlap"
  | "leave_transition_invalid"
  | "worker_document_expired"
  | "site_access_denied";

/**
 * Ҳамон 32 код ҳамчун массиви иҷроӣ — тести қарордод онро бо Python муқоиса
 * мекунад ва UI онро барои луғати хатоҳо мехонад. `satisfies` массив ва
 * union-ро ҳамоҳанг нигоҳ медорад.
 */
export const WORKFORCE_DOMAIN_ERROR_CODES = [
  "worker_not_found",
  "worker_wrong_tenant",
  "worker_not_active",
  "worker_already_terminated",
  "worker_number_conflict",
  "trade_not_found",
  "skill_not_found",
  "certification_expired",
  "certification_required",
  "certification_invalid",
  "contractor_not_found",
  "contractor_blocked",
  "team_not_found",
  "team_member_duplicate",
  "assignment_invalid",
  "assignment_overlap",
  "assignment_capacity_exceeded",
  "assignment_qualification_missing",
  "shift_not_found",
  "shift_overlap",
  "attendance_already_checked_in",
  "attendance_not_checked_in",
  "attendance_already_checked_out",
  "attendance_time_invalid",
  "timesheet_not_found",
  "timesheet_already_locked",
  "timesheet_overlap",
  "overtime_invalid",
  "leave_overlap",
  "leave_transition_invalid",
  "worker_document_expired",
  "site_access_denied",
] as const satisfies readonly WorkforceDomainErrorCode[];

/** Кодҳои УМУМИИ транспорт — ҳамон рӯйхати Phase 5/6/7. */
export type WorkforceTransportErrorCode =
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
  | "immutable_record"
  | "rate_limited"
  | "idempotency_in_progress";

/** Ҳамаи кодҳои МАЪЛУМи workforce. */
export type WorkforceErrorCode = WorkforceDomainErrorCode | WorkforceTransportErrorCode;

/** `(string & {})` иттиҳодро кушода мекунад, вале autocomplete мемонад. */
export type WorkforceErrorCodeLike = WorkforceErrorCode | (string & {});

/** Хатои workforce бо коди танг-типшуда. */
export interface WorkforceApiError extends Omit<ApiError, "code"> {
  code: WorkforceErrorCodeLike;
}

/**
 * Иҷозатҳои модули workforce — аз `apps/permissions/constants.py`.
 *
 * `workforce.view_sensitive` алоҳида аст: бе он ҲАМАИ майдонҳои PII маскшуда
 * бармегарданд (ниг. шарҳи `MaskableString`).
 */
export type WorkforcePermission =
  | "workforce.view"
  | "workforce.view_sensitive"
  | "workforce.manage"
  | "workforce.manage_employment"
  | "workforce.manage_skills"
  | "workforce.verify_certification"
  | "workforce.manage_contractors"
  | "workforce.manage_teams"
  | "workforce.assign"
  | "workforce.view_attendance"
  | "workforce.manage_attendance"
  | "workforce.correct_attendance"
  | "workforce.view_timesheets"
  | "workforce.manage_timesheets"
  | "workforce.approve_timesheets"
  | "workforce.manage_leave"
  | "workforce.approve_leave"
  | "workforce.manage_documents"
  | "workforce.verify_documents"
  | "workforce.manage_safety"
  | "workforce.manage_site_access"
  | "workforce.view_analytics"
  | "workforce.export";

/** Параметри умумии `?include_archived=` дар рӯйхатҳои бойгонидор. */
export interface WorkforceArchivedParam {
  include_archived?: boolean;
}

/** Санаи маҳаллии Душанбе — ҳамеша аз сервер (`timezone.localdate`). */
export type WorkforceLocalDate = ISODate;
