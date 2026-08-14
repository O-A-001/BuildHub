// Типҳои РЕЕСТРи федератсияшуда (Phase 13) — `GET /documents/kinds/`,
// `GET /documents/` ва `GET /documents/search/`.
//
// Ҳар се сарҳад ТАНҲО-ХОНИШанд: маркази ҳуҷҷат ҳеҷ чиз намесозад ва ҳеҷ чиз
// таҳрир намекунад (ниг. docstring-и `apps/documents/serializers.py`). Аз ин рӯ
// дар ин файл ҳеҷ типи «write body» нест — ва ин НУҚСОН нест, балки қарордод.

import type { ISODate, ISODateTime, UUID } from "../index";
import type { DocumentKindCodeLike, DocumentModuleLike } from "./common";

/**
 * Як банди каталоги реестр — `DocumentKindSerializer`.
 *
 * `label_key` калиди ТАРҶУМА аст, на матни тайёр: каталог ба забон вобаста
 * нест ва дар тестҳо устувор мемонад.
 *
 * *** ЧАРО `url_template` ДАР ҶАВОБ АСТ ***
 * Маркази ҳуҷҷат саҳифаи детали ХУДРО намесозад — ҳар сатр ба домени худ
 * мебарад. Шаблон дар backend ЯК ҷадвал дорад ва мизоҷ онро такрор намекунад;
 * барои сатрҳо худи `DocumentIndexEntry.url` аллакай ҳисоб шудааст, вале
 * каталог шаблонро низ медиҳад, то UI битавонад ҳатто барои навъи БЕ сатр
 * истиноди дурустро нишон диҳад.
 */
export interface DocumentKind {
  code: DocumentKindCodeLike;
  label_key: string;
  module: DocumentModuleLike;
  /** Иҷозати ВОҚЕИИ хондани ҳамин навъ — манбаи ҳақиқати дастрасӣ. */
  view_permission: string;
  /** `null` = навъ мафҳуми махфият надорад. */
  confidential_permission: string | null;
  url_template: string;
  /** Оё навъ занҷири тасдиқ дорад. */
  has_approval: boolean;
  /**
   * Оё корбари ҶОРӢ сатрҳои махфии ин навъро мебинад.
   *
   * Навъе, ки корбар `view_permission`-и онро надорад, дар ҷавоб УМУМАН нест —
   * яъне `false` ин ҷо маънои «навъ ҳаст, вале сатрҳои махфии он пинҳонанд»-ро
   * дорад, на «дастрасӣ нест».
   */
  can_view_confidential: boolean;
}

/**
 * Як сатри реестри федератсияшуда — `DocumentIndexEntrySerializer`.
 *
 * *** `id` ≠ `object_id` ***
 * `id` — калиди сатри ИНДЕКС (ҷадвали ҳосилавӣ), `object_id` — калиди объекти
 * ВОҚЕИИ домен. Ҳар амали корбар бояд ба дуюмӣ такя кунад: сатри индекс
 * метавонад аз нав сохта шавад ва `id`-и дигар гирад.
 *
 * *** `indexed_at` ЧАРО ДАР ҶАВОБ АСТ ***
 * Индекс ҳосилавист ва метавонад чанд лаҳза (ё то як шабонарӯз) аз ҳуҷҷати
 * аслӣ ақиб бошад. Мизоҷ бояд синну соли сатрро БУБИНАД, на тахмин кунад —
 * ваъдаи «фаврӣ» дурӯғ мебуд.
 */
export interface DocumentIndexEntry {
  /** Калиди сатри ИНДЕКС — на калиди ҳуҷҷат. */
  id: UUID;
  kind: DocumentKindCodeLike;
  label_key: string;
  /** Калиди объекти ВОҚЕИИ домен. */
  object_id: UUID;
  module: DocumentModuleLike;
  title: string;
  number: string;
  filename: string;
  owner_id: UUID | null;
  owner_label: string;
  status: string;
  document_date: ISODate | null;
  is_confidential: boolean;
  file_id: UUID | null;
  /**
   * Роҳи саҳифаи ДОМЕН. Сатри холӣ маънои «шаблон вайрон аст»-ро дорад ва UI
   * бояд он сатрро БЕ истинод нишон диҳад, на ба `/` бифиристад.
   */
  url: string;
  indexed_at: ISODateTime;
}

/**
 * Филтрҳои `GET /documents/` — `DocumentRegistryViewSet.filterset_fields`.
 *
 * Танҳо он калидҳое ҳастанд, ки backend ВОҚЕАН мехонад. Калиди «қулай»-и
 * ихтироъшуда (масалан `q` дар ин ҷо) хомӯшона нодида гирифта мешуд ва
 * корбар филтри «кор накарда»-ро мегирифт.
 */
export interface DocumentListFilters {
  kind?: string;
  kind__in?: string;
  module?: string;
  module__in?: string;
  owner_id?: string;
  is_confidential?: boolean;
  document_date__gte?: string;
  document_date__lte?: string;
  page?: number;
  page_size?: number;
}

/**
 * Филтрҳои `GET /documents/search/`.
 *
 * `is_confidential` дар ин ҷо ҚАСДАН НЕСТ: `DocumentSearchView.filterset_fields`
 * онро эълон намекунад ва фиристодани он танҳо параметри бесадои нодидагирифта
 * мешуд.
 *
 * *** ҶУСТУҶӮ ЧӢ РО МЕПӮШОНАД ***
 * `search_vector` аз `title`, `number`, `filename` ва `owner_label` сохта
 * мешавад — яъне МЕТАДАННА. Мазмуни худи файл (PDF, скан) индекс НАМЕШАВАД:
 * дар лоиҳа истихроҷи матн вуҷуд надорад.
 */
export interface DocumentSearchFilters {
  q?: string;
  kind?: string;
  kind__in?: string;
  module?: string;
  module__in?: string;
  owner_id?: string;
  document_date__gte?: string;
  document_date__lte?: string;
  page?: number;
  page_size?: number;
}

// =============================================================================
// Содироти CSV — `GET /documents/export/` (W3-A)
// =============================================================================

/**
 * Филтрҳои содирот — ҲАМОН маҷмӯи феҳрист, вале бо номҳои КӮТОҲ.
 *
 * `services_export.parse_filters` ҳарду навиштро мефаҳмад (`date_from` ва
 * `document_date__gte`), вале мизоҷ ЯКеро мефиристад: ду навишти
 * ҳамзамон дар URL-и нусхабардорӣ сатри дуҷониба месохт.
 *
 * `kind` ва `module` бо ВЕРГУЛ ҷудо мешаванд (`?kind=a,b`) — `_multi` маҳз
 * ҳамин шаклро низ мехонад.
 */
export interface DocumentExportFilters {
  kind?: string;
  module?: string;
  owner_id?: string;
  date_from?: string;
  date_to?: string;
  is_confidential?: boolean;
  q?: string;
}

/**
 * Сарлавҳаи CSV — кодҳои МОШИНХОН, `services_export.CSV_COLUMNS`.
 *
 * Тартиб ҚАРОРДОДИ ОММАВӢ аст (сутуни нав ҳамеша ба ОХИР меафтад). Матни
 * намоишии онҳо дар `documents.export.columns.*` зиндагӣ мекунад: файл ба
 * скрипт/1С меравад ва сарлавҳаи ба ЗАБОН вобаста ҳар тарҷумаро ба вайроншавии
 * интегратсия табдил медод.
 */
export const DOCUMENT_EXPORT_COLUMNS = [
  "kind",
  "title",
  "number",
  "module",
  "owner",
  "document_date",
  "is_confidential",
  "status",
  "url",
] as const;

export type DocumentExportColumn = (typeof DOCUMENT_EXPORT_COLUMNS)[number];

/**
 * Маркери сатри ОХИРини бурида — `services_export.TRUNCATION_MARKER`.
 *
 * Бо `_` сар мешавад, бинобар ин ҳеҷ коди навъ бо он омехта намешавад.
 */
export const DOCUMENT_EXPORT_TRUNCATION_MARKER = "__truncated__";

/**
 * Сарлавҳаҳои HTTP-и содирот.
 *
 * *** ЧАРО ОНҲО ЯГОНА МАНБАЪ БУДА НАМЕТАВОНАНД ***
 * `CORS_EXPOSE_HEADERS` дар танзимот НЕСТ, яъне сарлавҳаи ХУСУСӢ ба JS-и
 * cross-origin умуман намерасад (`Headers.get` `null` медиҳад). Аз ин рӯ
 * ҳамон хабар ДУ бор эълон мешавад ва мизоҷ ҳарду каналро мехонад — сатри
 * охирини худи CSV ҳамеша дастрас аст.
 */
export const DOCUMENT_EXPORT_HEADERS = {
  rows: "x-export-rows",
  total: "x-export-total",
  rowLimit: "x-export-row-limit",
  truncated: "x-export-truncated",
} as const;

/**
 * Натиҷаи хондашудаи содирот.
 *
 * `null` дар майдонҳои рақамӣ маънои «сарлавҳа НАРАСИД»-ро дорад (ниг. эзоҳи
 * `DOCUMENT_EXPORT_HEADERS`), на «сифр». Ин фарқ барои матн ҳалкунанда аст:
 * «0 сатр» ва «намедонем» ду хабари тамоман гуногунанд.
 */
export interface DocumentExportResult {
  /** Мазмуни пурраи CSV, бо BOM. */
  content: string;
  /** Номи файл аз `Content-Disposition`; сатри холӣ = сарлавҳа нарасид. */
  filename: string;
  /** Аз `X-Export-Rows`. */
  rows: number | null;
  /** Аз `X-Export-Total`. */
  total: number | null;
  /** Аз `X-Export-Row-Limit`. */
  rowLimit: number | null;
  /** Аз `X-Export-Truncated`; `null` = сарлавҳа нарасид. */
  headerTruncated: boolean | null;
  /** Аз сатри ОХИРини CSV — ҳамеша дастрас, ҳатто дар cross-origin. */
  markerTruncated: boolean;
  /** `rows/total` аз худи маркер, агар сарлавҳа набошад. */
  markerRows: number | null;
  markerTotal: number | null;
}

/**
 * `details` -и `422 document_kind_unknown`.
 *
 * `known` рӯйхати ПУРРАи кодҳои реестр аст — маҳз он ба корбар мегӯяд, ки
 * навъи дархостшуда имлои нодуруст дорад ё умуман вуҷуд надорад.
 */
export interface DocumentKindUnknownDetail {
  field: "kind";
  kind: string;
  known: string[];
}

/** `details` -и `403 document_access_denied`. */
export interface DocumentAccessDeniedDetail {
  kind: string;
  required_permission: string;
}
