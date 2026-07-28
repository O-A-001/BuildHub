// Воридоти оммавии CRM (`CRMImportJob`) — контактҳо ва lead-ҳо аз CSV/XLSX.
//
// Сарчашма: `backend/apps/crm/import_models.py`, `serializers_imports.py`,
// `services_imports.py`, `views_imports.py`.
//
// Ҷараёни ПУРРА (ҳар қадам як дархост):
//   1. `POST /crm/imports/` (multipart: `file` + `target`) -> `uploaded`
//   2. `POST /crm/imports/{id}/preview/` -> `ready` бо `preview`
//   3. `POST /crm/imports/{id}/confirm/` -> `processing` (Celery)
//   4. `GET  /crm/imports/{id}/` (polling) -> `completed*` / `failed`
//   5. `GET  /crm/imports/{id}/errors/` -> URL-и файли CSV-и хатоҳо
//   `POST /crm/imports/{id}/cancel/` танҳо то оғози коркард.
//
// `source_rows`/`source_headers` ҚАСДАН дар API нестанд (то 5000 сатр) — клиент
// танҳо `preview`-и 10-сатра ва ҳисобкунакҳоро мебинад.
//
// ҲАЗФ вуҷуд надорад (405) — job ҳисоботи воридот аст.

import type { CrmListParams, ISODateTime, UUID } from "./common";

// --- Enum-ҳои давраи ҳаёт -----------------------------------------------------
/**
 * Ҳадафи воридот — `CRMImportTarget`.
 *
 * ТАНҲО ду қимат ва ин қасдан аст: ҳар target иҷозати ҶУДОГОНА дорад
 * (`crm_contact.import` / `crm_lead.import`), ва воридоти контакт ва воридоти
 * lead ду хатари гуногунанд. Union-и баста, зеро ин рӯйхат дар
 * `/crm/meta/enums/` нест (ниг. `CrmEnumName`) ва форма бояд интихоб диҳад.
 */
export type CrmImportTarget = "contacts" | "leads";

/** Ҳар ду ҳадаф бо тартиби эълони backend. */
export const CRM_IMPORT_TARGETS: readonly CrmImportTarget[] = ["contacts", "leads"];

/**
 * Ҳолати job — `CRMImportJob.Status`.
 *
 * Маҳз ҳамин рӯйхат ба UI мегӯяд, ки кадом қадами ҷодугар фаъол аст, бинобар
 * ин он бояд ТИПШУДА бошад: ҳолати нави backend бояд хатои компилятсия диҳад,
 * на қадами хомӯшона гумшуда.
 */
export type CrmImportStatus =
  | "uploaded"
  | "validating"
  | "ready"
  | "processing"
  | "completed"
  | "completed_with_errors"
  | "failed"
  | "cancelled"
  | "expired";

/** Ҳамаи ҳолатҳо бо тартиби давраи ҳаёт. */
export const CRM_IMPORT_STATUSES: readonly CrmImportStatus[] = [
  "uploaded",
  "validating",
  "ready",
  "processing",
  "completed",
  "completed_with_errors",
  "failed",
  "cancelled",
  "expired",
];

/**
 * Стратегияи дубликат — `CRMImportDuplicateStrategy`.
 *
 * `create_duplicate` ҚАСДАН вуҷуд надорад: воридоти оммавӣ набояд битавонад
 * пойгоҳи муштариёнро бо нусхаҳо ифлос кунад.
 */
export type CrmImportDuplicateStrategy = "skip" | "update_existing" | "merge" | "error";

/** Ҳамаи стратегияҳо бо тартиби эълони backend. */
export const CRM_IMPORT_DUPLICATE_STRATEGIES: readonly CrmImportDuplicateStrategy[] = [
  "skip",
  "update_existing",
  "merge",
  "error",
];

// --- Mapping ------------------------------------------------------------------
/**
 * Mapping-и сутунҳо: `{сарлавҳа (ҳарфи хурд) -> майдони модел}`.
 *
 * Сервер калидҳо ва қиматҳоро ба ҳарфи хурд меорад (`normalize_mapping`), ва
 * ду сутуни ба ЯК майдон map-шуда 400 медиҳад.
 */
export type CrmImportColumnMap = Record<string, string>;

/**
 * `column_mapping`-и каноникӣ — маҳз ҳамин шакл дар база нигоҳ дошта мешавад.
 *
 * `overwrite` танҳо барои `update_existing` маъно дорад: рӯйхати майдонҳое, ки
 * ҳатто қимати ПУРи мавҷударо иваз мекунанд. Ҳар унсури он бояд дар `columns`
 * низ бошад, вагарна 400.
 */
export interface CrmImportMapping {
  columns: CrmImportColumnMap;
  overwrite?: string[];
}

/**
 * `column_mapping` чунон ки дар ҶАВОБ меояд.
 *
 * То қадами `confirm` он объекти ХОЛӢ аст (`default=dict` дар модел), бинобар
 * ин ҳар ду майдон ихтиёрӣанд. Барои ДАРХОСТ шакли тангтари `CrmImportMapping`
 * истифода мешавад — он ҷо `columns` ҳатмист.
 */
export interface CrmImportStoredMapping {
  columns?: CrmImportColumnMap;
  overwrite?: string[];
}

/**
 * Майдонҳои қобили map барои ҳар target.
 *
 * *** ЭЗОҲИ МУҲИМ — ИН НУСХАИ ҚАРОРДОД АСТ, НА САРЧАШМАИ ОН ***
 * Сарчашма `services_imports.FIELDS_BY_TARGET` мебошад ва backend онро бо ҳеҷ
 * endpoint намедиҳад (`/crm/meta/enums/` танҳо enum-ҳои ҳолат дорад). Бе ин
 * рӯйхат сохтани UI-и харитаи сутунҳо УМУМАН имконнопазир аст: корбар бояд
 * барои ҳар сутуни файл майдонро интихоб кунад.
 *
 * Хавфи фарқият идорашаванда аст: майдони номаълум 400-и ОШКОРО бо
 * `details.unknown_fields` медиҳад, ва майдони нави backend танҳо «дар рӯйхат
 * нест» мешавад, на камбудии хомӯшона. Дархости endpoint-и мувофиқ ба
 * orchestrator гузориш дода шудааст.
 */
export const CRM_IMPORT_FIELDS: Readonly<Record<CrmImportTarget, readonly string[]>> = {
  contacts: [
    "first_name",
    "last_name",
    "middle_name",
    "organization_name",
    "contact_type",
    "primary_phone",
    "secondary_phone",
    "email",
    "preferred_language",
    "tax_id",
    "registration_number",
    "country",
    "region",
    "city",
    "district",
    "address",
    "notes",
  ],
  leads: [
    "title",
    "contact_first_name",
    "contact_last_name",
    "contact_middle_name",
    "contact_organization_name",
    "contact_phone",
    "contact_email",
    "source",
    "source_detail",
    "campaign_reference",
    "assigned_to",
    "temperature",
    "priority",
    "purchase_timeline",
    "financing_type",
    "currency",
    "estimated_budget_min",
    "estimated_budget_max",
    "preferred_location",
    "preferred_area_min",
    "preferred_area_max",
    "preferred_price_min",
    "preferred_price_max",
    "preferred_rooms_min",
    "preferred_rooms_max",
    "preferred_floor_min",
    "preferred_floor_max",
  ],
};

/**
 * Майдонҳои ШИНОСОӢ — ҳадди ақал якеашон бояд map шуда бошад.
 *
 * Сарчашма: `services_imports.IDENTITY_FIELDS_BY_TARGET`. Бе он на ҷустуҷӯи
 * дубликат ва на find-or-create-и контакт кор намекунад, ва `confirm` бо
 * `details.required_any` рад мешавад — UI бояд инро ПЕШ аз фиристодан бигӯяд.
 */
export const CRM_IMPORT_IDENTITY_FIELDS: Readonly<
  Record<CrmImportTarget, readonly string[]>
> = {
  contacts: ["primary_phone", "email"],
  leads: ["contact_phone", "contact_email"],
};

// --- Preview ------------------------------------------------------------------
/** Як намунаи дубликати мавҷуда дар preview. */
export interface CrmImportDuplicateSample {
  /** Рақами сатр дар ФАЙЛ (бо назардошти сарлавҳа — аз 2 сар мешавад). */
  row: number;
  contact_id: UUID;
  display_name: string;
}

/**
 * Таҳлили дубликат.
 *
 * `analyzed: false` вақте меояд, ки ягон сутуни шиносоӣ map нашудааст —
 * `reason` маҳз ҳаминро мегӯяд (`missing_identity_column`).
 */
export interface CrmImportDuplicateAnalysis {
  analyzed: boolean;
  /** Танҳо ҳангоми `analyzed === false`. */
  reason?: string;
  /** Шумораи сатрҳое, ки ба контакти МАВҶУДА мувофиқанд. */
  existing_matches?: number;
  /** Шумораи такрорҳо дар дохили ҲАМИН файл. */
  in_file_duplicates?: number;
  /** То 5 намуна барои нишон додан. */
  samples?: CrmImportDuplicateSample[];
}

/**
 * Мазмуни `preview` баъди `POST /crm/imports/{id}/preview/`.
 *
 * Ҳамаи майдонҳо ихтиёрӣанд, зеро то қадами preview майдон объекти ХОЛӢ (`{}`)
 * аст — сервер онро `default=dict` эълон кардааст.
 */
export interface CrmImportPreview {
  /** Сарлавҳаҳои файл бо тартиби аслӣ (ҳарфи хурд). */
  headers?: string[];
  /** 10 сатри аввал; калид — сарлавҳа. Қиматҳо аллакай sanitize шудаанд. */
  rows?: CrmImportColumnMap[];
  total_rows?: number;
  suggested_mapping?: { columns?: CrmImportColumnMap };
  duplicates?: CrmImportDuplicateAnalysis;
}

// --- Job ----------------------------------------------------------------------
/** Майдонҳои муштараки рӯйхат ва тафсилот (`_IMPORT_JOB_FIELDS`). */
export interface CrmImportJobListItem {
  id: UUID;
  target: CrmImportTarget;
  status: CrmImportStatus;
  /** Номи файли боркардашуда (`source="file.original_filename"`). */
  original_filename: string;
  /** Шакли каноникӣ; то `confirm` объекти холист. */
  column_mapping: CrmImportStoredMapping;
  duplicate_strategy: CrmImportDuplicateStrategy;

  total_rows: number;
  /** Checkpoint-и идемпотентӣ — то кадом сатр коркард АНҶОМ ёфтааст. */
  processed_rows: number;
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  /** 0..100 (`CheckConstraint`). */
  progress: number;

  /** ID-и файли CSV-и хатоҳо; `null` то хотима ё ҳангоми набудани хато. */
  errors_file: UUID | null;
  /** Тавзеҳи кӯтоҳи нокомии УМУМӢ (на сатр-ба-сатр). */
  error_note: string;
  created_by: UUID | null;
  started_at: ISODateTime | null;
  finished_at: ISODateTime | null;
  created_at: ISODateTime;
  row_version: number;
}

/** Тафсилот — ҳамон майдонҳо + `preview` (`CRMImportJobSerializer`). */
export interface CrmImportJob extends CrmImportJobListItem {
  preview: CrmImportPreview;
}

// --- Баданҳои дархост ---------------------------------------------------------
/**
 * Бадани `POST /crm/imports/{id}/preview/`.
 *
 * `column_mapping`-и ОЗМОИШӢ: агар дода шавад, таҳлили дубликат маҳз аз рӯи он
 * ҳисоб мешавад; агар не — аз рӯи mapping-и пешниҳодшуда.
 */
export interface CrmImportPreviewBody {
  column_mapping?: CrmImportMapping | CrmImportColumnMap | null;
}

/**
 * Бадани `POST /crm/imports/{id}/confirm/`.
 *
 * Mapping-и холӣ маънои «пешниҳоди серверро қабул мекунам»-ро дорад.
 * `duplicate_strategy`-и нафиристодашуда -> `skip`.
 */
export interface CrmImportConfirmBody {
  column_mapping?: CrmImportMapping | CrmImportColumnMap | null;
  duplicate_strategy?: CrmImportDuplicateStrategy;
}

/** Бадани `POST /crm/imports/{id}/cancel/` — сабаб ихтиёрӣ (то 255). */
export interface CrmImportCancelBody {
  reason?: string;
}

/** Ҷавоби `GET /crm/imports/{id}/errors/` — URL-и кӯтоҳумр. */
export interface CrmImportErrorsUrl {
  url: string;
  /** Мӯҳлат, сония (`FILE_SIGNED_URL_TTL`). */
  expires_in: number;
}

// --- Филтрҳо ------------------------------------------------------------------
/**
 * Филтрҳои `GET /crm/imports/`.
 *
 * `type` (на `interface`) — талаботи `buildQuery`, ниг. `./common`.
 * Рӯйхат ХУДАШ ба target-ҳои иҷозатдодашуда маҳдуд мешавад (`_allowed_targets`).
 */
export type CrmImportFilters = CrmListParams & {
  status?: CrmImportStatus;
  target?: CrmImportTarget;
};
