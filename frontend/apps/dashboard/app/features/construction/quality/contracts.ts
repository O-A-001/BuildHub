// Adapter-ҳои қарордод: сатри serializer -> шакли компоненти МУШТАРАК.
//
// *** ЧАРО ИН ФАЙЛ ВУҶУД ДОРАД — ДАРСИ PHASE 4.5 ***
// Дар Phase 4.5 ҳарду тараф сабз буданд, вале дар браузер ҳеҷ чиз кор
// намекард: ҳар тараф fixture-и ШАКЛИ ХУДРО истифода мебурд. Дар ин се домен
// ҳамон хатар БИСЁР ҷиддитар аст, зеро ЯК мафҳум номҳои гуногун дорад:
//
//   ном/файл:    `file_name`         (ProgressEvidence, DefectEvidence)
//                `original_filename` (InspectionEvidence)
//   ҳаҷм:        `file_size`         (ProgressEvidence)
//                `size`              (InspectionEvidence)
//                — умуман НЕСТ        (DefectEvidence)
//   вақти сурат: `captured_at`       (Progress, Inspection)
//                `taken_at`          (Defect)
//   матни қарор: `note`              (ProgressApproval)
//                `comment`           (InspectionApproval)
//   таърих:      `DefectHistorySerializer` `id` ДОРАД,
//                `views_inspection.history` онро НАМЕДИҲАД (dict-и хом).
//
// Агар галерея (ва панели тасдиқ, ва лента) майдонҳоро «мустақиман» мехонд, ду
// домен аз се кор мекард ва сеюмаш сатри холӣ медод — БЕ ягон хато, бе ягон
// тести сурх. Табдил дар ЯК ҷо, ин ҷо, иҷро мешавад; тести
// `__tests__/contracts.test.ts` рӯйхати майдонҳоро бо literal-и МУСТАҚИЛ, ки
// аз serializer-и ВОҚЕӢ нусхабардорӣ шудааст, муқоиса мекунад.
//
// Типҳо аз `@buildhub/types` мегиранд, на аз эълони маҳаллӣ: нусхаи дуюми
// шакл маҳз ҳамон камбудии Phase 4.5 буд.

import type {
  DefectEvidence,
  DefectHistoryEntry,
  InspectionApproval,
  InspectionEvidence,
  InspectionHistoryEntry,
  InspectionItemResult,
  ProgressEvidence,
} from "@buildhub/types";
import type {
  ConstructionApprovalRecord,
  ConstructionEvidenceItem,
  ConstructionHistoryRow,
} from "../shared";

// =============================================================================
// 1. Далел (evidence)
// =============================================================================

/** `ProgressEvidenceSerializer` -> галереяи муштарак. */
export function progressEvidenceItem(row: ProgressEvidence): ConstructionEvidenceItem {
  return {
    id: row.id,
    fileName: row.file_name,
    contentType: row.content_type,
    size: row.file_size,
    fileStatus: row.file_status,
    kind: row.kind,
    caption: row.caption,
    capturedAt: row.captured_at,
    createdAt: row.created_at,
  };
}

/**
 * `InspectionEvidenceSerializer` -> галереяи муштарак.
 *
 * `item_key` ба `kind` НАМЕРАВАД: он банди рӯйхати санҷишро нишон медиҳад, на
 * навъи файлро, ва омехтани онҳо галереяро гумроҳ мекард.
 */
export function inspectionEvidenceItem(row: InspectionEvidence): ConstructionEvidenceItem {
  return {
    id: row.id,
    fileName: row.original_filename,
    contentType: row.content_type,
    size: row.size,
    fileStatus: row.file_status,
    kind: "",
    caption: row.caption,
    capturedAt: row.captured_at,
    createdAt: row.created_at,
  };
}

/**
 * `DefectEvidenceSerializer` -> галереяи муштарак.
 *
 * Ҳаҷм умуман НЕСТ: `null`, на `0` — «маълум нест» ва «файли холӣ» ду чизи
 * фарқкунандаанд ва `0` дар галерея «0 Б» менавишт.
 */
export function defectEvidenceItem(row: DefectEvidence): ConstructionEvidenceItem {
  return {
    id: row.id,
    fileName: row.file_name,
    contentType: row.content_type,
    size: null,
    fileStatus: row.file_status,
    kind: row.kind,
    caption: row.caption,
    capturedAt: row.taken_at,
    createdAt: row.created_at,
  };
}

/**
 * Далели «то» ва «баъд» ҷудо.
 *
 * Ҷуфти акс маҳз ҳамин тавр дида мешавад: ду сутун паҳлӯ ба паҳлӯ. Дар як
 * галерея онҳо бо тартиби вақт омехта мешуданд ва «баъд»-и як нуқс дар назди
 * «то»-и дигараш меистод.
 */
export function splitBeforeAfter(rows: readonly DefectEvidence[]): {
  before: ConstructionEvidenceItem[];
  after: ConstructionEvidenceItem[];
} {
  const before: ConstructionEvidenceItem[] = [];
  const after: ConstructionEvidenceItem[] = [];
  for (const row of rows) {
    (row.kind === "after" ? after : before).push(defectEvidenceItem(row));
  }
  return { before, after };
}

// =============================================================================
// 2. Қарори тасдиқ
// =============================================================================

/**
 * `InspectionApprovalSerializer` -> панели тасдиқи муштарак.
 *
 * `comment`, на `note`: `InspectionApprovalSerializer` майдони `note` УМУМАН
 * надорад ва хондани он `undefined` медод — эзоҳи қарор ҳамеша холӣ мемонд.
 * Ном низ нест: serializer танҳо ID-и тасдиқкунандаро медиҳад.
 */
export function inspectionApprovalRecord(row: InspectionApproval): ConstructionApprovalRecord {
  return {
    id: row.id,
    decision: row.decision,
    note: row.comment,
    decidedByName: "",
    decidedById: row.approver,
    decidedAt: row.decided_at,
    detail: row.status_at_decision,
  };
}

// =============================================================================
// 3. Таърих
// =============================================================================

/**
 * Таърихи САНҶИШ -> лентаи муштарак.
 *
 * *** ЧАРО ТАБДИЛ ЛОЗИМ АСТ ***
 * `views_inspection.history` serializer НАДОРАД: он dict-ро дастӣ месозад ва
 * `id`, `entity_type`, `entity_id`, `changed_by_name` умуман НЕСТанд. Лента
 * калиди React мехоҳад, бинобар ин `id` аз вақт ва индекс сохта мешавад.
 *
 * `changed_by` дар backend `str(row.changed_by_id or "")` аст — яъне сатри
 * ХОЛӢ, на `null`. Лента маҳз `null`-ро ҳамчун «система» мефаҳмад, бинобар ин
 * сатри холӣ ошкоро ба `null` табдил меёбад.
 */
export function inspectionHistoryRows(
  rows: readonly InspectionHistoryEntry[]
): ConstructionHistoryRow[] {
  return rows.map((row, index) => ({
    id: `${row.occurred_at}:${index}`,
    entity_type: "construction_inspection",
    entity_id: "",
    from_status: row.from_status,
    to_status: row.to_status,
    reason: row.reason,
    changed_by: row.changed_by === "" ? null : row.changed_by,
    changed_by_name: "",
    occurred_at: row.occurred_at,
    metadata: row.metadata,
  }));
}

/**
 * Таърихи НУҚС -> лентаи муштарак.
 *
 * Ин ҷо serializer ҳаст ва ҳамаи майдонҳо мавҷуданд; табдил танҳо майдони
 * иловагии `project`-ро мепартояд, то лента шакли ЯГОНАро бинад.
 */
export function defectHistoryRows(
  rows: readonly DefectHistoryEntry[]
): ConstructionHistoryRow[] {
  return rows.map((row) => ({
    id: row.id,
    entity_type: row.entity_type,
    entity_id: row.entity_id,
    from_status: row.from_status,
    to_status: row.to_status,
    reason: row.reason,
    changed_by: row.changed_by,
    changed_by_name: row.changed_by_name,
    occurred_at: row.occurred_at,
    metadata: row.metadata,
  }));
}

// =============================================================================
// 4. Ёридиҳандаҳои формат ва ҳисоб
// =============================================================================

/**
 * `Decimal`-и DRF барои намоиш.
 *
 * *** ЧАРО `Number(...)` ИН ҶО НЕСТ ***
 * `parseFloat("33.33")` 33.329999999999998 медиҳад ва ҷамъи чанд сатри леджер
 * аз ҳисоби сервер фарқ мекунад. Сатр ҳамчун САТР мемонад; танҳо сифрҳои
 * охири касрӣ бурида мешаванд, то ҷадвал «12.5000» нанависад.
 */
export function formatDecimal(value: string | null | undefined, fallback = "—"): string {
  if (value === null || value === undefined || value === "") return fallback;
  if (!value.includes(".")) return value;
  const trimmed = value.replace(/0+$/, "").replace(/\.$/, "");
  return trimmed === "" || trimmed === "-" ? "0" : trimmed;
}

/**
 * Фарқияти нақша ва воқеият ҳамчун се ҳолат.
 *
 * Ин ЯГОНА ҷоест, ки сатри `Decimal` ба адад табдил меёбад, ва он қасдан аст:
 * натиҷа ТАНҲО барои интихоби матн/оҳанг истифода мешавад ва ҳеҷ гоҳ ба сервер
 * барнамегардад. Худи рақам ҳамеша ҳамчун сатр намоиш дода мешавад.
 */
export function varianceState(
  value: string | null | undefined
): "ahead" | "behind" | "onPlan" | "unknown" {
  if (value === null || value === undefined || value === "") return "unknown";
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return "unknown";
  if (parsed === 0) return "onPlan";
  return parsed > 0 ? "ahead" : "behind";
}

/**
 * Ҷамъбасти ҷавобҳои санҷиш (`result_summary` — `JSONField`-и ХОМ).
 *
 * Backend шакли қатъӣ кафолат намедиҳад, бинобар ин ҳар қимати ғайрирақамӣ
 * нодида гирифта мешавад — саҳифа набояд аз майдони ношинос биафтад.
 */
export function resultSummaryCounts(
  summary: Record<string, unknown> | null | undefined
): Record<string, number> {
  const counts: Record<string, number> = {};
  if (summary === null || summary === undefined) return counts;
  for (const [key, value] of Object.entries(summary)) {
    if (typeof value === "number" && Number.isFinite(value)) counts[key] = value;
  }
  return counts;
}

/** Ҷамъбасти бандҳои санҷиш — шумориши БУТУН, бе ягон Decimal. */
export interface ChecklistSummary {
  total: number;
  passed: number;
  failed: number;
  notApplicable: number;
  notChecked: number;
  /** Бандҳои КРИТИКИИ афтода — маҳз ҳаминҳо `passed`-ро манъ мекунанд. */
  criticalFailed: number;
  /** Фоизи бандҳои ҷавобгирифта (0–100, бутун). */
  completion: number;
}

/**
 * Ҷамъбасти корти санҷиш аз сатрҳои НИГОҲДОШТАи `item_results`.
 *
 * *** ЧАРО АЗ САТРҲОИ САБТШУДА, НА АЗ ФОРМА ***
 * Ҷавобҳои нафиристода танҳо ҳолати форма мебошанд; рақами расмӣ пас аз
 * `submit-results/` аз сервер меояд (`result_summary`). Шумориши сатрҳои
 * сабтшуда бо ҳисоби сервер ҳеҷ гоҳ ихтилоф намекунад — ин шумориши бутун
 * аст, на арифметикаи Decimal.
 */
export function summarizeChecklist(
  items: readonly InspectionItemResult[]
): ChecklistSummary {
  const summary: ChecklistSummary = {
    total: items.length,
    passed: 0,
    failed: 0,
    notApplicable: 0,
    notChecked: 0,
    criticalFailed: 0,
    completion: 0,
  };
  for (const item of items) {
    if (item.result === "pass") summary.passed += 1;
    else if (item.result === "fail") {
      summary.failed += 1;
      if (item.is_critical) summary.criticalFailed += 1;
    } else if (item.result === "not_applicable") summary.notApplicable += 1;
    else summary.notChecked += 1;
  }
  summary.completion =
    summary.total === 0
      ? 0
      : Math.round(((summary.total - summary.notChecked) / summary.total) * 100);
  return summary;
}

// ЭЗОҲ: «оё банди критикӣ афтод?» дар `components/InspectionChecklist.tsx`
// мемонад (`hasCriticalFailure`), зеро он ҳам ҷавоби НИГОҲ ДОШТАШУДА ва ҳам
// ҷавоби ҳанӯз нафиристодаи форма-ро мебинад. Ду нусхаи ҳамон қоида дар ду
// файл ҳатман бо ҳам ихтилоф мекард.
