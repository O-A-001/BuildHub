// Мантиқи СОФи ҷадвали вақт (timeline/Gantt), хатар ва муқоисаи baseline.
//
// Ҳеҷ React ва ҳеҷ дархост — ҳамаи ҳисоб ин ҷо, то ҳам график ва ҳам
// АЛТЕРНАТИВАИ ҶАДВАЛӢ (§28) ЯГОНА манбаъ дошта бошанд. Агар геометрия дар
// компоненти график мебуд, ҷадвал метавонист рақами ДИГАР нишон диҳад ва ҳеҷ
// тест инро намедид.
//
// *** ҲАМАИ ҲИСОБИ ЉИДДӢ ДАР BACKEND АСТ ***
// `duration_days`, `total_float_days`, `is_critical`, `is_late`,
// `finish_variance_days` — ҳамаашон аз сервер меоянд
// (`services_schedule.critical_path` / `compare_baseline`). Ин файл онҳоро ҲЕҶ
// ГОҲ аз нав ҳисоб намекунад: тақвими корӣ (рӯзҳои истисно, ид, шанбеи корӣ)
// танҳо дар backend аст ва ҳисоби «содда»-и маҳаллӣ ҳатман фарқ мекард.
// Вазифаи ин ҷо — танҳо ҶОЙГИРКУНӢ дар шкала ва ҶАМЪБАСТи ҳолати хатар.

import type {
  BaselineCompareRow,
  CriticalPathNode,
  ScheduleEntry,
} from "@buildhub/types/src/construction";
import { isoDateToDayNumber } from "../shared";

/** Ҳудуди шкала бо шумораи рӯз аз давраи Unix. */
export interface TimelineBounds {
  startDay: number;
  endDay: number;
  /** Шумораи рӯзҳо ДАР ДОХИЛ (ҳарду сар дохил) — ҳеҷ гоҳ камтар аз 1. */
  span: number;
}

/** Ҷойгиршавии як хат дар шкала, бо ФОИЗ (то CSS `left`/`width` шавад). */
export interface TimelineBar {
  leftPercent: number;
  widthPercent: number;
}

/**
 * Ҳолати хатари як сатр.
 *
 * ЧОР ҳолати ҷудо, зеро маслиҳати корбар барои ҳар яке ДИГАР аст:
 *   * `overdue`  — мӯҳлат/анҷоми нақшавӣ гузашт ва кор тамом нашуд (ё дертар
 *                  тамом шуд) -> амали ФАВРӢ;
 *   * `at_risk`  — ҳанӯз нагузашт, вале пешбинӣ/захираи вақт мегӯяд, ки
 *                  мегузарад -> нақшаро тағйир додан;
 *   * `on_track` — ҳама чиз хуб;
 *   * `unknown`  — сана умуман нест; «хуб» гуфтан дурӯғ мебуд.
 */
export type TimelineRisk = "overdue" | "at_risk" | "on_track" | "unknown";

/** Сатри ЯГОНАи ҷадвал — ҳам барои график, ҳам барои ҷадвали алтернативӣ. */
export interface TimelineRow {
  /** `ScheduleEntry.id` — калиди амалҳо (таҳрир, ҳазф). */
  id: string;
  nodeId: string;
  code: string;
  name: string;
  plannedStart: string | null;
  plannedEnd: string | null;
  actualStart: string | null;
  actualEnd: string | null;
  forecastEnd: string | null;
  deadline: string | null;
  durationDays: number;
  rowVersion: number;
  /** Аз `critical_path/`; `false` агар гиреҳ дар ҳисоб набошад. */
  isCritical: boolean;
  isNearCritical: boolean;
  isBlocked: boolean;
  blockedBy: readonly string[];
  /** `null` вақте critical path ҳанӯз бор нашудааст ё гиреҳ дар он нест. */
  totalFloatDays: number | null;
  daysLate: number;
  risk: TimelineRisk;
  /** Аз `baselines/{id}/compare/`; `null` агар муқоиса фаъол набошад. */
  baselineStart: string | null;
  baselineEnd: string | null;
  finishVarianceDays: number | null;
}

// --- шкала -------------------------------------------------------------------

/**
 * Ҳудуди шкала аз рӯи ҳамаи санаҳои маълум.
 *
 * `null` вақте ҳеҷ як сатр сана надорад — он гоҳ график умуман render намешавад
 * ва саҳифа ҳолати «холӣ»-ро нишон медиҳад. Шкалаи сунъии «имрӯз ± 30 рӯз»
 * графики бардурӯғ месохт.
 */
export function timelineBounds(rows: readonly TimelineRow[]): TimelineBounds | null {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;

  const consider = (value: string | null): void => {
    const day = isoDateToDayNumber(value);
    if (day === null) return;
    if (day < min) min = day;
    if (day > max) max = day;
  };

  for (const row of rows) {
    consider(row.plannedStart);
    consider(row.plannedEnd);
    consider(row.actualStart);
    consider(row.actualEnd);
    consider(row.forecastEnd);
    consider(row.deadline);
    consider(row.baselineStart);
    consider(row.baselineEnd);
  }

  if (!Number.isFinite(min) || !Number.isFinite(max)) return null;
  return { startDay: min, endDay: max, span: Math.max(1, max - min + 1) };
}

/**
 * Хати як фосила дар шкала.
 *
 * `null` агар ҳатто як сар маълум набошад: хати «нимкора» ба корбар вақти
 * бофтаро нишон медод. Хати як рӯза бари як рӯзро мегирад, на сифрро — вагарна
 * кори якрӯза дар график НОПАДИД мешуд.
 */
export function timelineBar(
  bounds: TimelineBounds,
  from: string | null,
  to: string | null
): TimelineBar | null {
  const start = isoDateToDayNumber(from);
  const end = isoDateToDayNumber(to);
  if (start === null || end === null) return null;
  const left = Math.min(start, end);
  const right = Math.max(start, end);
  const leftPercent = ((left - bounds.startDay) / bounds.span) * 100;
  const widthPercent = ((right - left + 1) / bounds.span) * 100;
  return {
    leftPercent: clampPercent(leftPercent),
    widthPercent: Math.min(100 - clampPercent(leftPercent), Math.max(0.5, widthPercent)),
  };
}

/** Ҷойи як САНА дар шкала (мӯҳлат, «имрӯз»), бо фоиз; `null` агар берун. */
export function timelineMark(bounds: TimelineBounds, value: string | null): number | null {
  const day = isoDateToDayNumber(value);
  if (day === null) return null;
  if (day < bounds.startDay || day > bounds.endDay) return null;
  return clampPercent(((day - bounds.startDay) / bounds.span) * 100);
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

/** Рӯзи Unix -> `"YYYY-MM-DD"` (баръакси `isoDateToDayNumber`). */
export function dayNumberToIso(day: number): string {
  const date = new Date(day * 86_400_000);
  const year = String(date.getUTCFullYear()).padStart(4, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dayOfMonth = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${dayOfMonth}`;
}

/**
 * Нишонаҳои шкала (сарлавҳаи график).
 *
 * Ҳамеша ҳадди ақал ду нишона: сар ва охир. Бе сарлавҳа график танҳо як қатор
 * росткунҷаи бемаъно мебуд — корбар намедонист, ки як сантиметр чанд рӯз аст.
 */
export function timelineTicks(bounds: TimelineBounds, count = 5): { iso: string; percent: number }[] {
  const total = Math.max(2, Math.min(12, Math.floor(count)));
  const ticks: { iso: string; percent: number }[] = [];
  for (let index = 0; index < total; index += 1) {
    const ratio = index / (total - 1);
    const day = Math.round(bounds.startDay + ratio * (bounds.span - 1));
    ticks.push({ iso: dayNumberToIso(day), percent: clampPercent(ratio * 100) });
  }
  return ticks;
}

// --- хатар -------------------------------------------------------------------

/**
 * Ҳолати хатари як сатр.
 *
 * ТАРТИБИ САНҶИШ МУҲИМ АСТ ва аз шадид ба сабук меравад: сатре, ки ҳам мӯҳлаташ
 * гузашт ва ҳам захираи манфӣ дорад, бояд `overdue` бошад, на `at_risk`.
 *
 * @param cpNode натиҷаи `critical_path/` барои ҳамон гиреҳ; `null` агар ҳисоб
 *   ҳанӯз нарасида бошад — он гоҳ танҳо санаҳои худи сатр истифода мешаванд.
 */
export function riskOf(
  entry: {
    planned_end: string | null;
    actual_end: string | null;
    forecast_end: string | null;
    deadline: string | null;
  },
  today: string,
  cpNode: CriticalPathNode | null
): TimelineRisk {
  const todayDay = isoDateToDayNumber(today);
  const deadline = isoDateToDayNumber(entry.deadline);
  const plannedEnd = isoDateToDayNumber(entry.planned_end);
  const actualEnd = isoDateToDayNumber(entry.actual_end);
  const forecastEnd = isoDateToDayNumber(entry.forecast_end);

  // Санҷиши ниҳоӣ: кор ТАМОМ шуд.
  if (actualEnd !== null) {
    const target = deadline ?? plannedEnd;
    if (target !== null && actualEnd > target) return "overdue";
    return "on_track";
  }

  if (todayDay === null) return "unknown";

  // Кор давом дорад ва мӯҳлат аллакай гузашт.
  const hardTarget = deadline ?? plannedEnd;
  if (hardTarget !== null && todayDay > hardTarget) return "overdue";
  // Сервер худаш гуфт, ки гиреҳ аз мӯҳлат мегузарад.
  if (cpNode !== null && cpNode.is_late) return "overdue";

  if (deadline !== null && forecastEnd !== null && forecastEnd > deadline) return "at_risk";
  if (plannedEnd !== null && forecastEnd !== null && forecastEnd > plannedEnd) return "at_risk";
  // Захираи вақти манфӣ ё сифр дар роҳи критикӣ — ҳар таъхир фавран ба мӯҳлат
  // мезанад.
  if (cpNode !== null && cpNode.is_critical && cpNode.total_float_days <= 0) return "at_risk";
  if (cpNode !== null && cpNode.is_blocked) return "at_risk";

  if (hardTarget === null && plannedEnd === null) return "unknown";
  return "on_track";
}

/**
 * Ҳолати хатари як MARRA.
 *
 * *** ЧАРО ФУНКСИЯИ ҶУДО, НА ҲАМОН `riskOf` ***
 * Marra РӮЙДОД аст, на фосила: он `planned_end`/`forecast_end` надорад, балки
 * як `planned_date` ва як `actual_date`. Истифодаи ҳамон функсия маънои онро
 * дошт, ки marra-и «ба даст омада»-и дертар ҳамчун `on_track` ҳисоб мешавад
 * (зеро `deadline` нест) — яъне таъхир пинҳон мемонд.
 *
 * `at_risk` аз худи backend меояд (ҳолати `at_risk`) — frontend онро ҳисоб
 * намекунад.
 */
export function milestoneRisk(
  milestone: { planned_date: string; actual_date: string | null; status: string },
  today: string
): TimelineRisk {
  if (milestone.status === "achieved") {
    const planned = isoDateToDayNumber(milestone.planned_date);
    const actual = isoDateToDayNumber(milestone.actual_date);
    if (planned !== null && actual !== null && actual > planned) return "overdue";
    return "on_track";
  }
  if (milestone.status === "missed") return "overdue";
  if (milestone.status === "cancelled") return "unknown";

  const planned = isoDateToDayNumber(milestone.planned_date);
  const todayDay = isoDateToDayNumber(today);
  if (planned === null || todayDay === null) return "unknown";
  if (todayDay > planned) return "overdue";
  if (milestone.status === "at_risk") return "at_risk";
  return "on_track";
}

// --- ҷамъбасти сатрҳо --------------------------------------------------------

export interface TimelineBuildInput {
  entries: readonly ScheduleEntry[];
  /** `nodes`-и ҷавоби `critical_path/`; массиви холӣ агар ҳисоб набошад. */
  criticalPath: readonly CriticalPathNode[];
  /** `rows`-и ҷавоби `baselines/{id}/compare/`; холӣ агар муқоиса хомӯш бошад. */
  baselineRows: readonly BaselineCompareRow[];
  /** `"YYYY-MM-DD"` — ҳамеша ошкоро, то тест детерминистӣ бошад. */
  today: string;
}

/**
 * Се ҷавоби ҷудои backend-ро ба ЯК рӯйхати сатрҳо ҷамъ мекунад.
 *
 * *** ЧАРО ПАЙВАСТ АЗ РӮИ `node`, НА `id` ***
 * `ScheduleEntry.id` калиди САТРи ҷадвал аст, `CriticalPathNode.node_id` ва
 * `BaselineCompareRow.node_id` — калиди ГИРЕҲи WBS. Ин ду ҳеҷ гоҳ баробар
 * нестанд ва пайвасти нодуруст ҷадвали холии «ҳама on_track» месохт — бе ягон
 * хато.
 */
export function buildTimelineRows(input: TimelineBuildInput): TimelineRow[] {
  const { entries, criticalPath, baselineRows, today } = input;

  const cpByNode = new Map<string, CriticalPathNode>();
  for (const node of criticalPath) cpByNode.set(node.node_id, node);

  const baseByNode = new Map<string, BaselineCompareRow>();
  for (const row of baselineRows) {
    if (row.node_id !== null) baseByNode.set(row.node_id, row);
  }

  return entries.map((entry) => {
    const cpNode = cpByNode.get(entry.node) ?? null;
    const base = baseByNode.get(entry.node) ?? null;
    return {
      id: entry.id,
      nodeId: entry.node,
      code: entry.node_code,
      name: entry.node_name,
      plannedStart: entry.planned_start,
      plannedEnd: entry.planned_end,
      actualStart: entry.actual_start,
      actualEnd: entry.actual_end,
      forecastEnd: entry.forecast_end,
      deadline: entry.deadline,
      durationDays: entry.duration_days,
      rowVersion: entry.row_version,
      isCritical: cpNode?.is_critical ?? false,
      isNearCritical: cpNode?.is_near_critical ?? false,
      isBlocked: cpNode?.is_blocked ?? false,
      blockedBy: cpNode?.blocked_by ?? [],
      totalFloatDays: cpNode?.total_float_days ?? null,
      daysLate: cpNode?.days_late ?? 0,
      risk: riskOf(entry, today, cpNode),
      baselineStart: base?.baseline_start ?? null,
      baselineEnd: base?.baseline_end ?? null,
      finishVarianceDays: base?.finish_variance_days ?? null,
    };
  });
}

/** Филтри маҳаллии сатрҳо — ҳамон филтрҳое, ки дар URL нигоҳ дошта мешаванд. */
export interface TimelineFilterSpec {
  query: string;
  criticalOnly: boolean;
  riskOnly: boolean;
}

export function filterTimelineRows(
  rows: readonly TimelineRow[],
  spec: TimelineFilterSpec
): TimelineRow[] {
  const needle = spec.query.trim().toLocaleLowerCase();
  return rows.filter((row) => {
    if (spec.criticalOnly && !row.isCritical) return false;
    if (spec.riskOnly && row.risk !== "overdue" && row.risk !== "at_risk") return false;
    if (needle === "") return true;
    return (
      row.code.toLocaleLowerCase().includes(needle) ||
      row.name.toLocaleLowerCase().includes(needle)
    );
  });
}

/** Ҷамъбасти хатар барои сарлавҳаи саҳифа. */
export interface TimelineSummary {
  total: number;
  overdue: number;
  atRisk: number;
  critical: number;
}

export function summarizeTimeline(rows: readonly TimelineRow[]): TimelineSummary {
  let overdue = 0;
  let atRisk = 0;
  let critical = 0;
  for (const row of rows) {
    if (row.risk === "overdue") overdue += 1;
    else if (row.risk === "at_risk") atRisk += 1;
    if (row.isCritical) critical += 1;
  }
  return { total: rows.length, overdue, atRisk, critical };
}
