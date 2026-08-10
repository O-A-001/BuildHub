// Типҳои МУШТАРАКи модули молия (Phase 7).
//
// Ҳамон қарордоди `procurement/common.ts` (Phase 6): ҳар чизе, ки БЕШ АЗ ЯК
// файли домен лозим дорад, маҳз ин ҷо мемонад, ва типҳои базавии пакет аз як
// ҷо (`./common`) гирифта мешаванд, то занҷири вобастагӣ кӯтоҳ монад.
//
// *** ҚОИДАИ САРЧАШМА ***
// Ҳар тип аз serializer-и ВОҚЕИИ backend (`apps/finance/serializers_*.py`)
// гирифта шудааст; тести
// `packages/api-client/src/finance/__tests__/contract.test.ts` ҳамон файлҳои
// Python-ро МЕХОНАД ва номи майдонҳоро як ба як муқоиса мекунад.
//
// *** ҚОИДАИ DECIMAL — ДАР МОЛИЯ АЗ ҲАМА МУҲИМ ***
// DRF бо `COERCE_DECIMAL_TO_STRING=true` кор мекунад ва ҳар модели молия
// `DecimalField` истифода мебарад: пул `(16, 2)`, миқдор `(16, 3)`, нархи
// воҳид `(16, 4)`, фоиз `(5, 2)`. Ҳамаашон САТР меоянд. `number` дар ин
// папка ҲЕҶ ҶО барои пул ва миқдор эълон намешавад — `parseFloat` дар ҷамъи
// ҳазор сатр дар ду мошин ду натиҷа медиҳад. `number` танҳо барои
// шумурданиҳо (`row_version`, `version`, `schedule_impact_days`,
// `invoice_count`, `year`/`month`, `sort_order`) иҷозат аст.

import type { ApiError, DecimalString, ISODate, ISODateTime, Paginated, UUID } from "../index";

// --- Кирпичҳои асосӣ ---------------------------------------------------------
export type { ApiError, DecimalString, ISODate, ISODateTime, Paginated, UUID };

/** Маблағи пулӣ — `DecimalField(16, 2)`. Ҳамеша сатр. */
export type MoneyString = DecimalString;
/** Миқдор — `DecimalField(16, 3)`. Ҳамеша сатр. */
export type QuantityString = DecimalString;
/** Нархи воҳид — `DecimalField(16, 4)`. Ҳамеша сатр. */
export type UnitRateString = DecimalString;
/** Фоиз — `DecimalField(5, 2)`. Ҳамеша сатр. */
export type PercentString = DecimalString;

/**
 * `expected_version` — қарордоди умумии optimistic locking.
 *
 * Набудани он -> 400 `expected_version_required`; кӯҳна будан -> 409
 * `stale_version`. Қимат ҳамеша аз ҷавоби охирини сервер (`row_version`).
 */
export interface FinanceVersionBody {
  expected_version: number;
}

/**
 * Параметрҳои саҳифабандӣ ва тартиб.
 *
 * `type`, на `interface` — ҳамон дарси `ProcurementListParams`:
 * `ApiClient.buildQuery` танҳо alias-и типи объектро мепазирад
 * (index signature-и ноошкор ба `interface` дода намешавад).
 */
export type FinanceListParams = {
  page?: number;
  page_size?: number;
  ordering?: string;
  search?: string;
};

/**
 * Payload-и умумии action-ҳои гузариш БЕ `expected_version` — онро клиент бо
 * `withVersion` илова мекунад.
 *
 * Сарчашма: `BudgetTransitionSerializer`, `EstimateTransitionSerializer`,
 * `ContractTransitionSerializer`, `InvoiceTransitionSerializer`,
 * `PaymentTransitionSerializer`, `CostVersionSerializer`,
 * `ChangeOrderTransitionSerializer` — ҳамаашон як шакл доранд.
 */
export interface FinanceTransitionBody {
  reason?: string;
}

/**
 * Гузаришҳое, ки сабаб дар онҳо ҲАТМист (`*RejectSerializer`,
 * `ChangeOrderReasonRequiredSerializer`, `CostReverseSerializer`).
 *
 * Тип ҷудост, то «рад бе сабаб» дар вақти компилятсия хато диҳад, на 400-и
 * сервер пас аз клики корбар.
 */
export interface FinanceReasonRequiredBody {
  reason: string;
}

/**
 * Майдонҳои аудитии `_AUDIT_FIELDS`-и serializer-ҳои молия:
 * `created_by`, `updated_by`, `created_at`, `updated_at`, `row_version`.
 *
 * ЭЗОҲ: `archived_at` ин ҷо НЕСТ — он танҳо дар сарлавҳаҳо (буҷет, смета,
 * шартнома, ҳисобнома, пардохт, CO) ҳаст, дар сатрҳо не.
 */
export interface FinanceAuditFields {
  created_by: UUID | null;
  updated_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * Кодҳои хатои ДОМЕНИИ молия — блоки «Phase 7» -и
 * `apps/common/api/errors.py`, 31 код бо ҳамон ТАРТИБ.
 *
 * Тести қарордод ҳамин рӯйхатро бо худи файли Python дуҷониба муқоиса
 * мекунад: коди нави backend ё коди зиёдатии frontend тестро СУРХ мекунад.
 */
export type FinanceDomainErrorCode =
  | "finance_wrong_tenant"
  | "cost_code_not_found"
  | "cost_code_cycle"
  | "budget_not_found"
  | "budget_already_approved"
  | "budget_version_conflict"
  | "budget_total_invalid"
  | "budget_approval_required"
  | "estimate_not_found"
  | "estimate_version_invalid"
  | "contract_not_found"
  | "contract_value_invalid"
  | "contract_limit_exceeded"
  | "commitment_duplicate"
  | "commitment_invalid"
  | "invoice_not_found"
  | "invoice_duplicate"
  | "invoice_total_invalid"
  | "invoice_over_po"
  | "invoice_match_failed"
  | "invoice_already_paid"
  | "payment_invalid"
  | "payment_exceeds_outstanding"
  | "payment_already_reversed"
  | "cost_allocation_invalid"
  | "cost_double_count"
  | "cost_transfer_invalid"
  | "forecast_invalid"
  | "change_order_not_found"
  | "change_order_already_applied"
  | "finance_period_locked";

/**
 * Ҳамон 31 код ҳамчун массиви иҷроӣ — тести қарордод онро бо Python
 * муқоиса мекунад ва UI онро барои луғати хатоҳо мехонад.
 *
 * Массив ва union ду ифодаи як чизанд; `satisfies` онҳоро ҳамоҳанг нигоҳ
 * медорад — коди нав дар яке ва набуд дар дигаре компилятсия намешавад.
 */
export const FINANCE_DOMAIN_ERROR_CODES = [
  "finance_wrong_tenant",
  "cost_code_not_found",
  "cost_code_cycle",
  "budget_not_found",
  "budget_already_approved",
  "budget_version_conflict",
  "budget_total_invalid",
  "budget_approval_required",
  "estimate_not_found",
  "estimate_version_invalid",
  "contract_not_found",
  "contract_value_invalid",
  "contract_limit_exceeded",
  "commitment_duplicate",
  "commitment_invalid",
  "invoice_not_found",
  "invoice_duplicate",
  "invoice_total_invalid",
  "invoice_over_po",
  "invoice_match_failed",
  "invoice_already_paid",
  "payment_invalid",
  "payment_exceeds_outstanding",
  "payment_already_reversed",
  "cost_allocation_invalid",
  "cost_double_count",
  "cost_transfer_invalid",
  "forecast_invalid",
  "change_order_not_found",
  "change_order_already_applied",
  "finance_period_locked",
] as const satisfies readonly FinanceDomainErrorCode[];

/** Кодҳои УМУМИИ транспорт — ҳамон рӯйхати Phase 5/6. */
export type FinanceTransportErrorCode =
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

/** Ҳамаи кодҳои МАЪЛУМи молия. */
export type FinanceErrorCode = FinanceDomainErrorCode | FinanceTransportErrorCode;

/** `(string & {})` иттиҳодро кушода мекунад, вале autocomplete мемонад. */
export type FinanceErrorCodeLike = FinanceErrorCode | (string & {});

/** Хатои молия бо коди танг-типшуда. */
export interface FinanceApiError extends Omit<ApiError, "code"> {
  code: FinanceErrorCodeLike;
}

/**
 * Иҷозатҳои модули молия — аз `apps/permissions/constants.py`.
 *
 * `finance.view_sensitive` алоҳида аст: бе он `payment_reference` ва
 * `notes`-и пардохт МАСКШУДА бармегарданд (танҳо 4 аломати охир) — ниг.
 * `_SensitivePaymentMixin`.
 */
export type FinancePermission =
  | "finance.view"
  | "finance.manage_budget"
  | "finance.approve_budget"
  | "finance.manage_estimate"
  | "finance.manage_contract"
  | "finance.approve_contract"
  | "finance.manage_invoice"
  | "finance.approve_invoice"
  | "finance.record_payment"
  | "finance.manage_cost"
  | "finance.manage_forecast"
  | "finance.manage_change_order"
  | "finance.approve_change_order"
  | "finance.view_sensitive"
  | "finance.export";

/**
 * Мӯҳри вақти сервер, ки ҲАР ҷамъбасти молия дорад (`generated_at`).
 *
 * Ҳар `summary/` -и Phase 7 онро мегузорад: рақами молиявӣ бе лаҳзаи ҳисоб
 * маънои пурра надорад — корбар бояд бидонад, ки ин акси кадом лаҳза аст.
 */
export interface FinanceGeneratedAt {
  generated_at: ISODateTime;
}
