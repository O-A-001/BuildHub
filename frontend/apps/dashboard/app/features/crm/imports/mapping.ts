// Ёрдамчиёни СОФи харитаи сутунҳои воридот.
//
// Ҳамаи функсияҳо соф мебошанд ва аз React вобаста нестанд — маҳз барои он ки
// қоидаҳои харита (сутуни шиносоӣ, майдони такрорӣ, хатари формула) БЕ render
// санҷида шаванд. Ҳар қоидаи ин ҷо нусхаи қоидаи `services_imports.py` аст ва
// сервер онро аз нав месанҷад: вазифаи ин файл он аст, ки корбар хаторо ПЕШ аз
// фиристодан бинад, на баъди 400.

import {
  CRM_IMPORT_FIELDS,
  CRM_IMPORT_IDENTITY_FIELDS,
  type CrmImportColumnMap,
  type CrmImportJob,
  type CrmImportMapping,
  type CrmImportTarget,
} from "@buildhub/types";

/** Қимати `<select>` барои «ин сутунро ворид накун». */
export const SKIP_FIELD = "";

/**
 * Ҳолати таҳриршавандаи харита.
 *
 * `columns` ҲАМАИ сарлавҳаҳои файлро дар бар мегирад (ҳатто вобастанашударо,
 * бо қимати `SKIP_FIELD`), то `<select>`-и ҳар сутун қимати муайян дошта
 * бошад — вагарна React онҳоро «uncontrolled» мешумурд.
 */
export interface CrmMappingState {
  columns: CrmImportColumnMap;
  /** Майдонҳое, ки ҳатто қимати ПУРи мавҷударо иваз мекунанд. */
  overwrite: readonly string[];
}

/** Майдонҳои дастрас барои ҳадафи додашуда. */
export function fieldsFor(target: CrmImportTarget): readonly string[] {
  return CRM_IMPORT_FIELDS[target];
}

/** Майдонҳои шиносоӣ (телефон/почта) барои ҳадафи додашуда. */
export function identityFieldsFor(target: CrmImportTarget): readonly string[] {
  return CRM_IMPORT_IDENTITY_FIELDS[target];
}

/**
 * Ҳолати ибтидоии харита аз `preview`-и сервер.
 *
 * Ҳар сарлавҳа калид мегирад; агар сервер барои он майдон пешниҳод карда
 * бошад, ҳамон майдон қимати ибтидоӣ мешавад.
 */
export function initialMapping(job: CrmImportJob): CrmMappingState {
  const headers = job.preview.headers ?? [];
  // Харитаи ТАСДИҚШУДА бартарӣ дорад: агар корбар job-и қаблиро кушояд, ӯ бояд
  // маҳз он чизеро бинад, ки фиристода буд, на пешниҳоди навро.
  const confirmed = job.column_mapping.columns ?? {};
  const suggested = job.preview.suggested_mapping?.columns ?? {};
  const columns: CrmImportColumnMap = {};
  for (const header of headers) {
    columns[header] = confirmed[header] ?? suggested[header] ?? SKIP_FIELD;
  }
  return { columns, overwrite: job.column_mapping.overwrite ?? [] };
}

/**
 * Майдонҳое, ки ба БЕШ АЗ ЯК сутун вобаста шудаанд.
 *
 * Сервер чунин харитаро бо `details.duplicated_fields` рад мекунад
 * (`normalize_mapping`), бинобар ин UI бояд ҳамон сатрҳоро нишон диҳад.
 */
export function duplicateFields(columns: CrmImportColumnMap): readonly string[] {
  const seen = new Set<string>();
  const duplicated = new Set<string>();
  for (const field of Object.values(columns)) {
    if (field === SKIP_FIELD) continue;
    if (seen.has(field)) duplicated.add(field);
    seen.add(field);
  }
  return [...duplicated].sort();
}

/**
 * Оё ҳадди ақал як сутуни ШИНОСОӢ вобаста шудааст?
 *
 * Бе он `confirm` бо `details.required_any` рад мешавад — ва он гоҳ корбар
 * тамоми харитаро аз нав месохт.
 */
export function hasIdentityColumn(
  columns: CrmImportColumnMap,
  target: CrmImportTarget
): boolean {
  const identity = new Set(identityFieldsFor(target));
  return Object.values(columns).some((field) => field !== SKIP_FIELD && identity.has(field));
}

/** Шумораи сутунҳои воқеан вобасташуда. */
export function mappedColumnCount(columns: CrmImportColumnMap): number {
  return Object.values(columns).filter((field) => field !== SKIP_FIELD).length;
}

/**
 * Ҳолати таҳриршавандаро ба бадани дархост меорад.
 *
 * Сутунҳои «ворид накардан» комилан партофта мешаванд, ва `overwrite` танҳо
 * майдонҳои ВОБАСТАШУДАро нигоҳ медорад — вагарна сервер бо
 * `details.overwrite_unknown` рад мекунад.
 */
export function toMappingBody(state: CrmMappingState): CrmImportMapping {
  const columns: CrmImportColumnMap = {};
  for (const [header, field] of Object.entries(state.columns)) {
    if (field === SKIP_FIELD) continue;
    columns[header] = field;
  }
  const mapped = new Set(Object.values(columns));
  const overwrite = state.overwrite.filter((field) => mapped.has(field)).sort();
  return { columns, overwrite };
}

/**
 * Пешвандҳои хатарнок — нусхаи `_DANGEROUS_PREFIXES`-и `services_exports.py`
 * ва `import_units.sanitize_cell`.
 *
 * Excel қимати бо ин аломат оғозшавандаро ҳамчун ФОРМУЛА маънидод мекунад.
 * Сервер онҳоро безарар мекунад (апостроф мегузорад), вале корбар бояд бидонад,
 * ки файли манбаъ чунин қимат дорад — вагарна ӯ фикр мекунад, ки маълумот
 * вайрон шуд.
 */
export const FORMULA_PREFIXES: readonly string[] = ["=", "+", "-", "@", "\t", "\r"];

/** Оё қимат метавонад дар Excel формула шавад? */
export function looksLikeFormula(value: string): boolean {
  const first = value.charAt(0);
  return first !== "" && FORMULA_PREFIXES.includes(first);
}

/**
 * Сарлавҳаҳое, ки дар сатрҳои пешнамоиш қимати «формулаӣ» доранд.
 *
 * Танҳо даҳ сатри пешнамоиш дида мешаванд — ҳамон чизе, ки сервер додааст.
 * Ин огоҳӣ аст, на садди роҳ.
 */
export function formulaRiskColumns(rows: readonly CrmImportColumnMap[]): readonly string[] {
  const risky = new Set<string>();
  for (const row of rows) {
    for (const [header, value] of Object.entries(row)) {
      if (looksLikeFormula(value)) risky.add(header);
    }
  }
  return [...risky].sort();
}

/** Ҳолатҳое, ки job ҳанӯз ба коркард нарафтааст — `preview`/`cancel` мумкин аст. */
export const CRM_IMPORT_EDITABLE_STATUSES: readonly string[] = [
  "uploaded",
  "validating",
  "ready",
];

/** Ҳолатҳои ХОТИМА — дигар ҳеҷ амал имконпазир нест. */
export const CRM_IMPORT_TERMINAL_STATUSES: readonly string[] = [
  "completed",
  "completed_with_errors",
  "failed",
  "cancelled",
  "expired",
];

/**
 * Оё job ба хотима расид?
 *
 * ЭЗОҲ: backend барои воридот `allowed-actions` НАДОРАД, бинобар ин ҷадвали
 * ҳолат ягона роҳи фаҳмидани «кадом тугма фаъол» аст. Сарчашма:
 * `services_imports._PREVIEWABLE_STATUSES`/`_CANCELLABLE_STATUSES`. Сервер ба
 * ҳар ҳол ҳамаро аз нав месанҷад (409 `import_not_ready`), яъне ин ҷадвал
 * танҳо ба UX хизмат мекунад, на ба бехатарӣ.
 */
export function isTerminalImport(status: string): boolean {
  return CRM_IMPORT_TERMINAL_STATUSES.includes(status);
}

/** Оё бекоркунӣ ҳоло имконпазир аст? */
export function canCancelImport(status: string): boolean {
  return CRM_IMPORT_EDITABLE_STATUSES.includes(status);
}
