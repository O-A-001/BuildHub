// Типҳои СОДИРОТИ МАЪЛУМОТ (`/api/v1/compliance/exports/`).
//
// Сарчашма: `apps/compliance/serializers.py :: DataExportJobSerializer` —
// ҳар майдони ин интерфейс дар `_EXPORT_READ_FIELDS` ҳаст ва баръакс.
//
// *** ЧӢ ДАР ҶАВОБ НЕСТ ***
// `object_key`, `bucket` ва `checksum`-и файл ба ҳеҷ ҷавоб намебароянд
// (қоидаи 2-и serializer). Мизоҷ роҳи хоми файлро НАМЕДОНАД ва наметавонад
// онро тахмин кунад — боркашӣ ТАНҲО тавассути `download-url` бо URL-и
// имзошудаи кӯтоҳумр меравад. Ҳар кӯшиши сохтани истинод дар UI роҳи бастаро
// давр мезад.

import type { ISODateTime, UUID } from "../index";
import type { DataExportStatus, ExportScope } from "./common";

/**
 * Ҳисоботи ЯК dataset дар архив.
 *
 * `apps/compliance/models.py`: «барои ҳар dataset `{"key", "rows", "total",
 * "truncated"}`». Ин майдон қарордоди ШАФФОФИЯТ аст — корбар бояд бидонад,
 * ки дар архив маҳз чӣ ҳаст ва оё чизе бурида шуд.
 *
 * `rows` = чанд сатр ВОҚЕАН дар архив аст; `total` = чанд сатр вуҷуд дошт.
 * Вақте ки онҳо фарқ мекунанд, `truncated` рост аст ва UI бояд инро ошкоро
 * бигӯяд — вагарна ширкат архиви НОПУРРАро пурра мешуморид.
 */
export interface DataExportDataset {
  key: string;
  rows: number;
  total: number;
  truncated: boolean;
}

/** Як job-и содирот. */
export interface DataExportJob {
  id: UUID;
  scope: ExportScope;
  /** Соҳиби маълумот барои `scope=user`; барои `scope=company` — `null`. */
  subject_user: UUID | null;
  status: DataExportStatus;
  /** Ҷамъи сатрҳои ҲАМАИ dataset-ҳо (бе сарлавҳа). */
  row_count: number;
  datasets: DataExportDataset[];
  /** Ҳадди ақал як dataset бурида шуд — парчами омодаи UI. */
  truncated: boolean;
  /** Пас аз ин лаҳза боргирӣ рад мешавад ва файл тоза мегардад. */
  expires_at: ISODateTime | null;
  /** Коди УСТУВОРи хато (на `str(exc)`) — ба луғати домен дода мешавад. */
  error_note: string;
  /** Метаданни БЕХАТАРи архив; `null` то он даме ки файл сохта нашудааст. */
  result_filename: string | null;
  result_size: number | null;
  result_content_type: string | null;
  created_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * Бадани `POST /compliance/exports/`.
 *
 * `subject_user_id` танҳо барои `scope=user` маъно дорад ва холӣ будани он
 * маънои «маълумоти ХУДИ ман»-ро дорад — маҳз ҳамон ҳолате, ки ҳеҷ иҷозат
 * намехоҳад.
 */
export interface DataExportCreateBody {
  scope: ExportScope;
  subject_user_id?: UUID | null;
}

/**
 * Ҷавоби `POST /compliance/exports/{id}/download-url/`.
 *
 * `expires_in` сония аст. UI набояд онро кэш кунад ва набояд URL-ро дар
 * ҳолати барнома нигоҳ дорад: он кӯтоҳумр аст ва истиноди «кӯҳна» маҳз он
 * ҷоест, ки корбар 403-и нофаҳморо мебинад. Ҳар боргирӣ URL-и НАВ мегирад.
 */
export interface ExportDownloadUrl {
  url: string;
  expires_in: number;
}

/** Филтрҳои рӯйхат — `filterset_fields` + пагинатсияи DRF. */
export interface DataExportListFilters {
  scope?: ExportScope;
  status?: DataExportStatus;
  page?: number;
  page_size?: number;
  ordering?: string;
}

/**
 * Ҷамъи сатрҳо аз рӯи ҲИСОБОТИ ВОҚЕӢ, на аз рӯи `row_count`.
 *
 * Ҳарду бояд як бошанд; вақте ки нестанд, ҳисоботи dataset ҳақиқати аниқтар
 * аст, зеро он аз ҳамон ҳалқае меояд, ки CSV менависад. Ин ёвар барои огоҳии
 * «архив нопурра аст» кор мефармояд.
 */
export function datasetRowTotal(datasets: readonly DataExportDataset[]): number {
  return datasets.reduce((sum, dataset) => sum + (Number.isFinite(dataset.rows) ? dataset.rows : 0), 0);
}

/** Кадом dataset-ҳо бурида шудаанд — рӯйхати калидҳо барои матни огоҳӣ. */
export function truncatedDatasetKeys(datasets: readonly DataExportDataset[]): string[] {
  return datasets.filter((dataset) => dataset.truncated).map((dataset) => dataset.key);
}

/**
 * Оё job аз рӯи ВАҚТ мӯҳлаташ гузаштааст?
 *
 * Ҳолати `expired`-ро task-и даврӣ мегузорад ва он метавонад ҳанӯз нарасида
 * бошад — яъне сатри `completed` бо `expires_at`-и гузашта дар рӯйхат
 * мемонад. Тугмаи боргирии он 410 медод. Ин ёвар ҳамон фосиларо мебандад:
 * қарор аз рӯи ҲАРДУ — ҳолат ва вақт.
 */
export function isExportExpiredAt(job: DataExportJob, now: Date): boolean {
  if (job.status === "expired") return true;
  if (job.expires_at === null) return false;
  const expiry = Date.parse(job.expires_at);
  return Number.isFinite(expiry) && expiry <= now.getTime();
}
