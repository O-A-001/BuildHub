// Содироти CRM (`CRMExportJob`) — ҳамеша ҲАМЧУН JOB, на ҷавоби синхронӣ.
//
// Сарчашма: `backend/apps/crm/export_models.py`, `serializers_exports.py`,
// `services_exports.py`, `views_exports.py`.
//
// Ҷараён:
//   1. `POST /crm/exports/` -> `pending` ва task-и Celery (навбати `files`);
//   2. worker маълумотро мувофиқи иҷозат ва филтрҳо ҷамъ мекунад ->
//      `completed` бо `result_file`-и ХУСУСӢ;
//   3. `POST /crm/exports/{id}/download-url/` -> URL-и имзошудаи кӯтоҳумр;
//      баъди `expires_at` — 410 бо коди `export_expired`.
//
// НАМОЁНӢ: `get_queryset` ба `created_by=request.user` маҳдуд аст — job-и
// корбари дигар 404 медиҳад. Барои ҳамин ин ҷо ҳеҷ филтри «соҳиб» нест.
//
// Метаданнҳои хом (`object_key`, `bucket`, `checksum`) ба ҳеҷ ҷавоб намебароянд.

import type { CrmListParams, ISODateTime, UUID } from "./common";

// --- Enum-ҳо ------------------------------------------------------------------
/**
 * Домени содирот — `CRMExportJob.Target`.
 *
 * Union-и баста: ин рӯйхат дар `/crm/meta/enums/` НЕСТ (ниг. `CrmEnumName`),
 * вале форма бояд шаш имконро нишон диҳад ва ҳар яке гейти иҷозати худро
 * дорад. Қимати нави backend бояд хатои компилятсия диҳад, на банди хомӯшона
 * гумшуда.
 */
export type CrmExportTarget =
  | "contacts"
  | "leads"
  | "opportunities"
  | "activities"
  | "showings"
  | "reservations";

/** Ҳамаи домен-ҳо бо тартиби эълони backend. */
export const CRM_EXPORT_TARGETS: readonly CrmExportTarget[] = [
  "contacts",
  "leads",
  "opportunities",
  "activities",
  "showings",
  "reservations",
];

/** Формати файли натиҷа — `CRMExportJob.Format`; пешфарзи сервер `csv`. */
export type CrmExportFormat = "csv" | "xlsx";

/** Ҳарду формат. */
export const CRM_EXPORT_FORMATS: readonly CrmExportFormat[] = ["csv", "xlsx"];

/**
 * Ҳолати job — `CRMExportJob.Status`.
 *
 * Танҳо worker ва task-и тозакунӣ онро пеш мебаранд; клиент ҳеҷ гоҳ ҳолатро
 * намегузорад. UI аз рӯи он қарор мекунад, ки тугмаи боргирӣ фаъол аст ё не.
 */
export type CrmExportStatus = "pending" | "processing" | "completed" | "failed" | "expired";

/** Ҳамаи ҳолатҳо бо тартиби давраи ҳаёт. */
export const CRM_EXPORT_STATUSES: readonly CrmExportStatus[] = [
  "pending",
  "processing",
  "completed",
  "failed",
  "expired",
];

// --- Филтрҳои дохили job ------------------------------------------------------
/**
 * Филтрҳои домен дар шакли сериализатсияшуда.
 *
 * *** ЧАРО `Record<string, string>` ва на типи МУШАХХАС ***
 * Калидҳо ҳамон калидҳои `FilterSet`-и рӯйхати ҲАМОН target мебошанд ва аз
 * target ба target фарқ мекунанд. Backend онҳоро дар ҳеҷ endpoint эълон
 * намекунад; ҳангоми калиди номаълум 400 бо `details.allowed` меояд — маҳз он
 * сарчашмаи ҳақиқат аст ва UI бояд ҳамон рӯйхатро нишон диҳад.
 *
 * Сервер ҳар қиматро ба сатр меорад (`validate_filters`): `true`/`false` ба
 * `"true"`/`"false"`, боқимонда ба `str(value)`. Барои ҳамин типи нигоҳдорӣ
 * маҳз сатр аст.
 */
export type CrmExportFilterValues = Record<string, string>;

// --- Job ----------------------------------------------------------------------
/** Job-и содирот чунон ки `CRMExportJobSerializer` медиҳад. */
export interface CrmExportJob {
  id: UUID;
  target: CrmExportTarget;
  format: CrmExportFormat;
  /** Ҳамон филтрҳое, ки ҳангоми сохтан қабул шуданд. */
  filters: CrmExportFilterValues;
  status: CrmExportStatus;
  /** Шумораи сатрҳои маълумот (бе сарлавҳа). */
  row_count: number;
  /** Баъди ин лаҳза боргирӣ 410 медиҳад ва файл нест мешавад. */
  expires_at: ISODateTime | null;
  /** Коди УСТУВОРи хато (на матни истисно) — барои корбар. */
  error_note: string;

  /** Метаданни БЕХАТАРи файли натиҷа; `null` то анҷоми job. */
  result_filename: string | null;
  result_size: number | null;
  result_content_type: string | null;

  created_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

// --- Баданҳои дархост ---------------------------------------------------------
/**
 * Бадани `POST /crm/exports/`.
 *
 * ЭЗОҲ: майдони «сутунҳои интихобшуда» дар қарордоди backend ВУҶУД НАДОРАД —
 * маҷмӯи сутунҳо дар worker аз рӯи ИҶОЗАТҳои корбар ҳисоб мешавад
 * (`crm_contact.view_sensitive` телефон/email-и пурра ва `document_reference`/
 * `notes`-ро мекушояд; `crm_activity.view_private` фаъолияти хусусиро). Барои
 * ҳамин ин ҷо ҳеҷ `columns` нест — сохтани он маънои фиристодани майдони
 * нодидашаванда ба сервер мебуд.
 */
export interface CrmExportCreateBody {
  target: CrmExportTarget;
  /** Пешфарзи сервер `csv`. */
  format?: CrmExportFormat;
  /** Калиди номаълум 400 бо `details.allowed` медиҳад. */
  filters?: CrmExportFilterValues;
}

/** Ҷавоби `POST /crm/exports/{id}/download-url/`. */
export interface CrmExportDownloadUrl {
  url: string;
  /** Мӯҳлат, сония (`FILE_SIGNED_URL_TTL`). */
  expires_in: number;
}

// --- Филтрҳои рӯйхати job-ҳо --------------------------------------------------
/**
 * Филтрҳои `GET /crm/exports/`.
 *
 * `type` (на `interface`) — талаботи `buildQuery`, ниг. `./common`.
 */
export type CrmExportFilters = CrmListParams & {
  target?: CrmExportTarget;
  format?: CrmExportFormat;
  status?: CrmExportStatus;
};
