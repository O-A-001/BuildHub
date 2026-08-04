// Типҳои МУШТАРАКи модули сохтмон (Phase 5).
//
// *** ЧАРО ИН ФАЙЛ ВУҶУД ДОРАД ***
// Ҳар домени сохтмон (wbs, schedule, tasks, …) файли худро дорад. Агар типи
// муштарак дар яке аз онҳо мебуд, домени дигар маҷбур мешуд аз он import кунад
// ва ду файл ба ҳам вобаста мешуданд. Ҳар чизе, ки БЕШ АЗ ЯК домен лозим
// дорад, маҳз ин ҷо мемонад.
//
// *** ҚОИДАИ САРЧАШМА (дарси Phase 4.5) ***
// Дар Phase 4.5 ҳарду тараф сабз буданд, вале дар браузер ҳеҷ чиз кор
// намекард: frontend майдонро аз fixture-и ХУДАШ мехонд. Барои ҳамин ҳар типи
// ин папка аз serializer-и ВОҚЕИИ backend гирифта шудааст ва дар шарҳи болои
// он сарчашма НИШОН ДОДА мешавад — файл ва номи синф. Тести
// `packages/api-client/src/construction/__tests__/contract.test.ts` ҳамон
// файлҳои Python-ро МЕХОНАД ва номи майдонҳоро як ба як муқоиса мекунад.
//
// *** ҚОИДАИ DECIMAL ***
// DRF бо `COERCE_DECIMAL_TO_STRING=true` кор мекунад: пул, миқдор, фоиз ва
// вазн ҳамеша САТР меоянд. Ҳеҷ гоҳ `number` эълон накунед ва ҳеҷ гоҳ бо
// `parseFloat` ҳисоб накунед — танҳо барои НАМОИШ формат кунед.

import type { ApiError, DecimalString, ISODate, ISODateTime, Paginated, UUID } from "../index";

// --- Кирпичҳои асосӣ ---------------------------------------------------------
// Домен-ҳои сохтмон инҳоро аз `./common` мегиранд, то ҳеҷ гоҳ ба `../index`
// муроҷиат накунанд — ҳамин як ҷои воридот занҷири вобастагиро кӯтоҳ нигоҳ
// медорад.
export type { ApiError, DecimalString, ISODate, ISODateTime, Paginated, UUID };

/**
 * `expected_version` — қарордоди умумии optimistic locking.
 *
 * Набудани он -> 400 `expected_version_required`; кӯҳна будан -> 409
 * `stale_version`. Ҳеҷ гоҳ бо даст «афзоиш» надиҳед — қимат ҳамеша аз ҷавоби
 * охирини сервер (`row_version`) гирифта мешавад.
 */
export interface ConstructionVersionBody {
  expected_version: number;
}

/**
 * Параметрҳои саҳифабандӣ ва тартиби ҳар рӯйхати сохтмон.
 *
 * ДИҚҚАТ: ин `type` аст, на `interface`. `ApiClient.buildQuery` параметрҳоро
 * ҳамчун `Record<string, string|number|boolean|null|undefined>` қабул мекунад,
 * ва TypeScript index signature-и ноошкорро ТАНҲО ба alias-и типи объект
 * медиҳад — `interface` ҳамеша бо «Index signature for type 'string' is
 * missing» рад мешавад. Ҳамон қарордоди `CrmListParams`-и Phase 3.
 */
export type ConstructionListParams = {
  page?: number;
  page_size?: number;
  ordering?: string;
  search?: string;
};

/**
 * Қисмати presigned PUT — ҳамон қарордоди `apps.files.storage.presign_upload`.
 *
 * Сарчашма: `LocalFileStorage.presign_upload` / `S3FileStorage.presign_upload`;
 * дар serializer-ҳо ҳамчун `PresignedUploadSerializer` тасвир шудааст.
 */
export interface ConstructionPresignedUpload {
  method: string;
  url: string;
  headers: Record<string, string>;
  expires_in: number;
}

/**
 * Ҷавоби ҳар amali `download-url` — URL-и имзошудаи КӮТОҲУМР.
 *
 * Сарчашма: `serializers_document.DownloadUrlSerializer`,
 * `serializers_inspection.DownloadUrlSerializer`,
 * `serializers_task.TaskDownloadUrlSerializer`,
 * `serializers_daily.DailyReportDownloadUrlSerializer`,
 * `serializers_progress.ProgressDownloadResponseSerializer`.
 */
export interface ConstructionDownloadUrl {
  url: string;
  expires_in: number;
}

/**
 * Сатри таърихи append-only-и МУШТАРАК (`ConstructionStatusHistory`).
 *
 * *** ЧАРО ЯК ТИП КИФОЯ НЕСТ ***
 * Ҷадвал ЯГОНА аст, вале ҳар домен маҷмӯи ДИГАРи майдонҳоро мебарорад:
 * `serializers_document.ConstructionStatusHistorySerializer` `changed_by_name`
 * надорад, `serializers_daily.DailyReportHistorySerializer` `entity_type`
 * надорад, ва `views_inspection.history` умуман бе serializer сатрҳои дастӣ
 * месозад (ҳатто бе `id`). Барои ҳамин ин ҷо танҳо ЯДРОи муштарак эълон
 * мешавад ва ҳар домен онро васеъ мекунад — вагарна майдони набуда дар
 * TypeScript «ҳаст» менамуд.
 */
export interface ConstructionHistoryCore {
  from_status: string;
  to_status: string;
  reason: string;
  /** `changed_by_id` — сатри холӣ, агар актор нест бошад (ниг. views_inspection). */
  changed_by: UUID | null;
  occurred_at: ISODateTime;
  metadata: Record<string, unknown>;
}

/**
 * Кодҳои хатои ДОМЕНИИ сохтмон — аз `apps/common/api/errors.py` (`ErrorCode`,
 * блоки «Phase 5: идоракунии сохтмон»).
 *
 * Инҳо қарордоди устувори backend мебошанд ва барои сохтани калиди i18n
 * (`construction.error.<code>`) истифода мешаванд.
 */
export type ConstructionDomainErrorCode =
  | "construction_project_not_found"
  | "wbs_node_not_found"
  | "wbs_cycle_detected"
  | "wbs_move_invalid"
  | "schedule_date_invalid"
  | "dependency_cycle_detected"
  | "dependency_cross_project"
  | "milestone_transition_invalid"
  | "task_transition_invalid"
  | "task_blocked_by_dependency"
  | "task_checklist_incomplete"
  | "task_stale_version"
  | "daily_report_already_exists"
  | "daily_report_transition_invalid"
  | "progress_measurement_invalid"
  | "progress_exceeds_plan"
  | "inspection_result_incomplete"
  | "inspection_critical_failure"
  | "defect_transition_invalid"
  | "defect_verification_required"
  | "document_revision_conflict"
  | "document_not_approved"
  | "construction_wrong_tenant"
  | "construction_location_invalid";

/**
 * Кодҳои УМУМӢ, ки ҳар экрани сохтмон бояд коркард кунад.
 *
 * Онҳо аз домен вобаста нестанд: қулфи optimistic ва ҳаволаи байни tenant-ҳо
 * дар ҳама ҷо як хел рафтор мекунанд.
 */
export type ConstructionTransportErrorCode =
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

/** Ҳамаи кодҳои МАЪЛУМи сохтмон. */
export type ConstructionErrorCode =
  | ConstructionDomainErrorCode
  | ConstructionTransportErrorCode;

/**
 * Коди хато чунон ки аз API меояд.
 *
 * `(string & {})` иттиҳодро КУШОДА мекунад, вале autocomplete-и кодҳои маълумро
 * нигоҳ медорад — ҳамон қарордоди `CrmErrorCodeLike`.
 */
export type ConstructionErrorCodeLike = ConstructionErrorCode | (string & {});

/** Хатои сохтмон бо коди танг-типшуда — ҳамон қарордоди `CrmApiError`. */
export interface ConstructionApiError extends Omit<ApiError, "code"> {
  code: ConstructionErrorCodeLike;
}

/**
 * Иҷозатҳои модули сохтмон — аз `apps/permissions/constants.py`.
 *
 * Экранҳо инҳоро ба `useHasPermission`/`<PermissionGate>` медиҳанд.
 */
export type ConstructionPermission =
  | "construction.view"
  | "construction.manage"
  | "construction.plan"
  | "construction.assign"
  | "construction.approve"
  | "construction.archive"
  | "construction.template_manage";
