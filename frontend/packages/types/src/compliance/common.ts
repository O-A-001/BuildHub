// Собитҳои МАРКАЗИ РИОЯИ ҚОНУН (Phase 17, `/api/v1/compliance/**`).
//
// Ҳар рӯйхати ин файл нусхаи ДАСТИИ як реестри Python аст ва сарчашмаи он дар
// эзоҳ нишон дода шудааст. Рӯйхати худсохт («ҳар сатре, ки backend медиҳад»)
// ҳеҷ гоҳ хатогиро ошкор намекард — ҳамон дарси Phase 4.5.
//
// *** ЧАРО ИН ДОМЕН ГЕЙТИ ПЛАН НАДОРАД ***
// `apps/compliance/views.py` қасдан `RequiresFeature` НАДОРАД: гирифтани
// нусхаи маълумоти худ ва бастани ҳисоби худ ҲУҚУҚи муштарӣ мебошад, на
// функсияи фурӯхташаванда. Аз ин рӯ ҳеҷ ҷои мизоҷ набояд ин доменро пушти
// дарвозаи обуна бигузорад.

import type { UUID } from "../index";

// =============================================================================
// 1. Доираҳо
// =============================================================================

/** `apps/compliance/models.py :: ExportScope`. */
export const EXPORT_SCOPES = ["company", "user"] as const;
export type ExportScope = (typeof EXPORT_SCOPES)[number];

/** `apps/compliance/models.py :: DeletionScope`. */
export const DELETION_SCOPES = ["company", "user"] as const;
export type DeletionScope = (typeof DELETION_SCOPES)[number];

// =============================================================================
// 2. Ҳолатҳо
// =============================================================================

/** `apps/compliance/models.py :: DataExportJob.Status`. */
export const DATA_EXPORT_STATUSES = [
  "pending",
  "processing",
  "completed",
  "failed",
  "expired",
] as const;
export type DataExportStatus = (typeof DATA_EXPORT_STATUSES)[number];

/** `apps/compliance/models.py :: AccountDeletionRequest.Status`. */
export const DELETION_REQUEST_STATUSES = [
  "pending",
  "cancelled",
  "processing",
  "completed",
  "failed",
] as const;
export type DeletionRequestStatus = (typeof DELETION_REQUEST_STATUSES)[number];

/**
 * `apps/compliance/models.py :: AccountDeletionRequest.Effect`.
 *
 * ЯК қимат дорад ва ин қасдан аст: дар BuildHub ҳазфи ҶИСМОНИИ tenant вуҷуд
 * надорад ва «несткунӣ» дар амал АНОНИМИЗАТСИЯ аст. Enum-и якқимата маҳз
 * ҳамин ҳақиқатро дар сатҳи тип нигоҳ медорад — рӯзе, ки қимати дуюм пайдо
 * шавад, ҳар `switch`-и мизоҷ хато медиҳад ва касе онро фаромӯш карда
 * наметавонад.
 */
export const DELETION_EFFECTS = ["anonymize"] as const;
export type DeletionEffect = (typeof DELETION_EFFECTS)[number];

// =============================================================================
// 3. Иҷозатҳо
// =============================================================================
//
// Сарчашма: `apps/compliance/services_export.py` ва `services_deletion.py`.
// Ҳар се рамз дар каталоги `apps/permissions/constants.py` сабт шудаанд.
//
// *** ЧАРО «ХУДӢ» ДАР ИН РӮЙХАТ НЕСТ ***
// Амали ХУДӢ (содироти маълумоти худам, дархости несткунии ҳисоби ХУДАМ)
// ҳеҷ иҷозат намехоҳад — гейти service онро ошкоро сарфи назар мекунад. Аз
// ин рӯ мизоҷ набояд саҳифаро пушти ин рамзҳо бандад; онҳо танҳо амали
// САТҲИ ШИРКАТ ва амали БАР ЗИДДИ корбари дигарро мекушоянд.

export const COMPLIANCE_PERMISSIONS = {
  /** `scope=company` барои содирот. */
  exportCompany: "compliance.export_company",
  /** `scope=user` бо корбари ДИГАР. */
  exportUser: "compliance.export_user",
  /** `scope=company` ё несткунии корбари ДИГАР + дидани дархостҳои ширкат. */
  requestDeletion: "compliance.request_deletion",
} as const;

export type CompliancePermission =
  (typeof COMPLIANCE_PERMISSIONS)[keyof typeof COMPLIANCE_PERMISSIONS];

// =============================================================================
// 4. Кодҳои хато
// =============================================================================
//
// Ҳамаи ҳафт код аз `grep 'code="' backend/apps/compliance/*.py` гирифта
// шудаанд. Коди ношинос дар мизоҷ ба паёми умумӣ меафтад, на ба худи код
// (§127) — ниг. `packages/i18n/src/compliance`.

export const COMPLIANCE_ERROR_CODES = [
  // содирот
  "compliance_export_too_large",
  "compliance_export_expired",
  "compliance_export_not_ready",
  "compliance_export_failed",
  // несткунӣ
  "compliance_last_member",
  "compliance_deletion_exists",
  "compliance_deletion_not_cancellable",
  // 503 вақте ки `COMPLIANCE_DELETION_ENABLED` хомӯш аст. Ин код гейти
  // ҲАҚИҚАТ аст: пеш аз он сарҳад `201` бо санаи 30-рӯза бармегардонд ва
  // дархост АБАДӢ дар `pending` мемонд — ваъдаи иҷронашаванда. Хатои возеҳи
  // 503 аз ваъдаи дурӯғи 201 беҳтар аст.
  "compliance_deletion_unavailable",
] as const;

export type ComplianceErrorCode = (typeof COMPLIANCE_ERROR_CODES)[number];

export function isComplianceErrorCode(value: string): value is ComplianceErrorCode {
  return (COMPLIANCE_ERROR_CODES as readonly string[]).includes(value);
}

// =============================================================================
// 5. Предикатҳои ҳолат — ЯК ҷои қарор
// =============================================================================
//
// Саҳифа набояд шартро дастӣ такрор кунад: «оё тугмаи боргирӣ фаъол аст?» дар
// ду ҷо ду ҷавоби гуногун медод. Ҳар предикат СОФ аст ва аз тарафи тест
// мустақим санҷида мешавад.

/** Оё job ҳанӯз дар кор аст (саҳифа бояд онро аз нав пурсад)? */
export function isExportInFlight(status: DataExportStatus): boolean {
  return status === "pending" || status === "processing";
}

/**
 * Оё `download-url` маъно дорад?
 *
 * Танҳо `completed`. `expired` файл НАДОРАД — backend 410-и ошкоро медиҳад
 * (`compliance_export_expired`) ва тугмаи фаъол дар он ҳолат ваъдаи дурӯғ буд.
 */
export function isExportDownloadable(status: DataExportStatus): boolean {
  return status === "completed";
}

/**
 * Оё дархости несткуниро бекор кардан мумкин аст?
 *
 * Танҳо `pending`. Пас аз оғози `processing` қисми PII аллакай рафтааст ва
 * «бекор кардам» ваъдаи дурӯғ мешуд — ҳамон қоидаи
 * `services_deletion.cancel_deletion` (`compliance_deletion_not_cancellable`).
 */
export function isDeletionCancellable(status: DeletionRequestStatus): boolean {
  return status === "pending";
}

/** Оё дархост ҳанӯз кушода аст (backend дуюмашро қабул намекунад)? */
export function isDeletionOpen(status: DeletionRequestStatus): boolean {
  return status === "pending" || status === "processing";
}

// =============================================================================
// 6. Ёварони субъект
// =============================================================================

/**
 * Соҳиби сатр — `null` маънои «тамоми ширкат»-ро дорад.
 *
 * Backend `subject_user`-ро барои `scope=company` ҳамеша `NULL` мемонад, ва
 * ҳамин фарқ дар UI бояд ошкор бошад: «Тамоми ширкат» ва «корбари нестшуда»
 * ду чизи тамоман ҷудоянд, ҳол он ки ҳарду `null` меоянд. Аз ин рӯ қарор аз
 * рӯи `scope` гирифта мешавад, на аз рӯи холӣ будани майдон.
 */
export function isCompanyWideSubject(scope: ExportScope | DeletionScope): boolean {
  return scope === "company";
}

/** Субъекти сатр барои намоиш; `null` = тамоми ширкат ё корбари нестшуда. */
export function subjectUserId(row: {
  scope: ExportScope | DeletionScope;
  subject_user: UUID | null;
}): UUID | null {
  return isCompanyWideSubject(row.scope) ? null : row.subject_user;
}
