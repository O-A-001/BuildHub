// Шакли форма-и ҳисоботи рӯзона ва табдили он ба бадани API.
//
// *** ЧАРО ҲОЛАТИ ФОРМА САТРӢ АСТ ***
// `<input>` ҳамеша сатр медиҳад. Нигоҳ доштани `number`/`Decimal` дар ҳолат
// маънои табдили доимиро дошт ва «12.» ё «-» ҳангоми чоп ба `NaN` мерафт —
// майдон дар нимаи чоп худсарона тоза мешуд. Табдил ЯК маротиба, ҳангоми
// фиристодан, дар ҳамин файл рух медиҳад.
//
// *** ҚОИДАИ КОЛЛЕКСИЯ (муҳимтарин чизи ин файл) ***
// Дар `PATCH` ҳар коллексияи ДОДАШУДА пурра ИВАЗ мешавад:
//   * калиди НАБУДА  -> «даст нарасон»;
//   * калиди бо `[]` -> «ҳамаро тоза кун».
// Агар форма ҳамеша ҳамаи панҷ калидро мефиристод, як `PATCH`-и «ҳарорат»
// ҳамаи сатрҳои коргаронро нест мекард. Барои ҳамин `collectionsPatch` танҳо
// бахшҳои ДАСТРАСИДАро мегирад.
//
// Ин файл СОФ аст (ҳеҷ React, ҳеҷ DOM) — маҳз он бо тестҳои воҳид пӯшонида
// мешавад.

import type {
  DailyReportCollections,
  DailyReportIssueWriteBody,
  DailySiteReport,
  DailySiteReportCreateBody,
  DailySiteReportUpdateBody,
} from "@buildhub/types";

/** Номи коллексияҳо — ҳамон калидҳои `services_daily.CHILD_MODELS`. */
export const DAILY_COLLECTIONS = [
  "work_entries",
  "worker_entries",
  "equipment_entries",
  "material_notes",
  "issues",
] as const;

export type DailyCollectionKey = (typeof DAILY_COLLECTIONS)[number];

/** Сатри кор дар форма. `key` танҳо барои React — ба сервер НАМЕРАВАД. */
export interface WorkRow {
  key: string;
  wbs_node: string;
  location: string;
  description: string;
  quantity: string;
  unit_of_measure: string;
}

export interface WorkerRow {
  key: string;
  trade: string;
  contractor_label: string;
  count: string;
  hours: string;
}

export interface EquipmentRow {
  key: string;
  label: string;
  hours_used: string;
  downtime_hours: string;
  notes: string;
}

export interface MaterialRow {
  key: string;
  kind: string;
  material_label: string;
  quantity: string;
  unit_of_measure: string;
  note: string;
}

export interface IssueRow {
  key: string;
  /** ID-и сатри МАВҶУДА — ягона коллексияе, ки онро бармегардонад. */
  id: string;
  severity: string;
  description: string;
  resolved: boolean;
}

export interface DailyFormValues {
  project: string;
  report_date: string;
  shift: string;
  weather: string;
  weather_source: string;
  temperature_c: string;
  worker_count: string;
  site_conditions: string;
  work_entries: WorkRow[];
  worker_entries: WorkerRow[];
  equipment_entries: EquipmentRow[];
  material_notes: MaterialRow[];
  issues: IssueRow[];
}

/** Ҳисобкунаки калиди сатр — `Date.now()` дар як tick такрор мешавад. */
let rowCounter = 0;
export function nextRowKey(prefix: string): string {
  rowCounter += 1;
  return `${prefix}-${rowCounter}`;
}

export function emptyWorkRow(): WorkRow {
  return {
    key: nextRowKey("work"),
    wbs_node: "",
    location: "",
    description: "",
    quantity: "",
    unit_of_measure: "",
  };
}

export function emptyWorkerRow(): WorkerRow {
  return { key: nextRowKey("worker"), trade: "", contractor_label: "", count: "1", hours: "8" };
}

export function emptyEquipmentRow(): EquipmentRow {
  return {
    key: nextRowKey("equipment"),
    label: "",
    hours_used: "0",
    downtime_hours: "0",
    notes: "",
  };
}

export function emptyMaterialRow(): MaterialRow {
  return {
    key: nextRowKey("material"),
    kind: "remark",
    material_label: "",
    quantity: "",
    unit_of_measure: "",
    note: "",
  };
}

export function emptyIssueRow(): IssueRow {
  return { key: nextRowKey("issue"), id: "", severity: "medium", description: "", resolved: false };
}

/** Форма-и холии ҳисоботи НАВ. */
export function emptyDailyForm(reportDate: string, project = ""): DailyFormValues {
  return {
    project,
    report_date: reportDate,
    shift: "day",
    weather: "unknown",
    weather_source: "manual",
    temperature_c: "",
    worker_count: "0",
    site_conditions: "",
    work_entries: [],
    worker_entries: [],
    equipment_entries: [],
    material_notes: [],
    issues: [],
  };
}

/** Ҳисоботи хондашуда -> шакли форма. */
export function reportToForm(report: DailySiteReport): DailyFormValues {
  return {
    project: report.project,
    report_date: report.report_date,
    shift: report.shift,
    weather: report.weather,
    weather_source: report.weather_source,
    temperature_c: report.temperature_c ?? "",
    worker_count: String(report.worker_count),
    site_conditions: report.site_conditions,
    work_entries: report.work_entries.map((row) => ({
      key: nextRowKey("work"),
      wbs_node: row.wbs_node ?? "",
      location: row.location ?? "",
      description: row.description,
      quantity: row.quantity ?? "",
      unit_of_measure: row.unit_of_measure,
    })),
    worker_entries: report.worker_entries.map((row) => ({
      key: nextRowKey("worker"),
      trade: row.trade,
      contractor_label: row.contractor_label,
      count: String(row.count),
      hours: row.hours,
    })),
    equipment_entries: report.equipment_entries.map((row) => ({
      key: nextRowKey("equipment"),
      label: row.label,
      hours_used: row.hours_used,
      downtime_hours: row.downtime_hours,
      notes: row.notes,
    })),
    material_notes: report.material_notes.map((row) => ({
      key: nextRowKey("material"),
      kind: row.kind,
      material_label: row.material_label,
      quantity: row.quantity ?? "",
      unit_of_measure: row.unit_of_measure,
      note: row.note,
    })),
    issues: report.issues.map((row) => ({
      key: nextRowKey("issue"),
      // ID нигоҳ дошта мешавад: бе он сатр аз нав сохта мешуд ва сурати ба он
      // пайвастшуда БЕСОҲИБ мемонд (ниг. `IssueWriteSerializer`).
      id: row.id,
      severity: row.severity,
      description: row.description,
      resolved: row.resolved,
    })),
  };
}

// =============================================================================
// Табдил ба бадани API
// =============================================================================

/** Сатри холӣ ба сервер НАМЕРАВАД — вагарна ҳар «+» як сатри беному нишон месохт. */
function isBlank(value: string): boolean {
  return value.trim() === "";
}

/** Коллексияҳо ҳамчун бадани API; сатрҳои холӣ партофта мешаванд. */
export function collectionsFrom(values: DailyFormValues): Required<DailyReportCollections> {
  return {
    work_entries: values.work_entries
      .filter((row) => !isBlank(row.description))
      .map((row, index) => ({
        // `null`, на сатри холӣ: `UUIDField(allow_null=True)` сатри холиро рад
        // мекунад ва хатои `invalid` медиҳад.
        wbs_node: isBlank(row.wbs_node) ? null : row.wbs_node.trim(),
        location: isBlank(row.location) ? null : row.location.trim(),
        description: row.description.trim(),
        quantity: isBlank(row.quantity) ? null : row.quantity.trim(),
        unit_of_measure: row.unit_of_measure.trim(),
        sort_order: index,
      })),
    worker_entries: values.worker_entries
      .filter((row) => !isBlank(row.trade))
      .map((row, index) => ({
        trade: row.trade.trim(),
        contractor_label: row.contractor_label.trim(),
        count: Number(row.count) || 1,
        hours: isBlank(row.hours) ? "0.00" : row.hours.trim(),
        sort_order: index,
      })),
    equipment_entries: values.equipment_entries
      .filter((row) => !isBlank(row.label))
      .map((row, index) => ({
        label: row.label.trim(),
        hours_used: isBlank(row.hours_used) ? "0.00" : row.hours_used.trim(),
        downtime_hours: isBlank(row.downtime_hours) ? "0.00" : row.downtime_hours.trim(),
        notes: row.notes.trim(),
        sort_order: index,
      })),
    material_notes: values.material_notes
      .filter((row) => !isBlank(row.material_label))
      .map((row, index) => ({
        kind: row.kind as "delivered" | "consumed" | "shortage" | "remark",
        material_label: row.material_label.trim(),
        quantity: isBlank(row.quantity) ? null : row.quantity.trim(),
        unit_of_measure: row.unit_of_measure.trim(),
        note: row.note.trim(),
        sort_order: index,
      })),
    issues: values.issues
      .filter((row) => !isBlank(row.description))
      .map((row, index) => {
        const body: DailyReportIssueWriteBody = {
          severity: row.severity as "low" | "medium" | "high" | "critical",
          description: row.description.trim(),
          resolved: row.resolved,
          sort_order: index,
        };
        // `id` танҳо барои сатри МАВҶУДА — барои сатри нав он умуман набояд
        // бошад, вагарна сервер ID-и ношиносро ҷустуҷӯ мекард.
        if (!isBlank(row.id)) body.id = row.id;
        return body;
      }),
  };
}

/**
 * Танҳо коллексияҳои ДАСТРАСИДА.
 *
 * Маҳз ин функсия ҳисоботро аз «як PATCH ҳамаро нест кард» нигоҳ медорад.
 */
export function collectionsPatch(
  values: DailyFormValues,
  touched: ReadonlySet<DailyCollectionKey>
): DailyReportCollections {
  const all = collectionsFrom(values);
  const patch: DailyReportCollections = {};
  for (const key of DAILY_COLLECTIONS) {
    if (!touched.has(key)) continue;
    if (key === "work_entries") patch.work_entries = all.work_entries;
    else if (key === "worker_entries") patch.worker_entries = all.worker_entries;
    else if (key === "equipment_entries") patch.equipment_entries = all.equipment_entries;
    else if (key === "material_notes") patch.material_notes = all.material_notes;
    else patch.issues = all.issues;
  }
  return patch;
}

/** Бадани сохтани ҳисобот — ҳамаи коллексияҳои НОХОЛӢ дар ҳамон дархост. */
export function createBodyFrom(values: DailyFormValues): DailySiteReportCreateBody {
  const all = collectionsFrom(values);
  const body: DailySiteReportCreateBody = {
    project: values.project,
    report_date: values.report_date,
    shift: values.shift as DailySiteReportCreateBody["shift"],
    weather: values.weather as DailySiteReportCreateBody["weather"],
    weather_source: values.weather_source as DailySiteReportCreateBody["weather_source"],
    temperature_c: isBlank(values.temperature_c) ? null : values.temperature_c.trim(),
    site_conditions: values.site_conditions,
    worker_count: Number(values.worker_count) || 0,
  };
  for (const key of DAILY_COLLECTIONS) {
    const rows = all[key];
    if (rows.length === 0) continue;
    if (key === "work_entries") body.work_entries = all.work_entries;
    else if (key === "worker_entries") body.worker_entries = all.worker_entries;
    else if (key === "equipment_entries") body.equipment_entries = all.equipment_entries;
    else if (key === "material_notes") body.material_notes = all.material_notes;
    else body.issues = all.issues;
  }
  return body;
}

/**
 * Бадани навсозӣ.
 *
 * `project` ва `report_date` НЕСТАНД: `DailySiteReportUpdateSerializer` онҳоро
 * надорад — кӯчонидани ҳисобот ба санаи дигар маънои ҳуҷҷати ДИГАР аст
 * (барои он `duplicate/` ҳаст).
 */
export function updateBodyFrom(
  values: DailyFormValues,
  expectedVersion: number,
  touched: ReadonlySet<DailyCollectionKey>
): DailySiteReportUpdateBody {
  return {
    expected_version: expectedVersion,
    shift: values.shift as DailySiteReportUpdateBody["shift"],
    weather: values.weather as DailySiteReportUpdateBody["weather"],
    weather_source: values.weather_source as DailySiteReportUpdateBody["weather_source"],
    temperature_c: isBlank(values.temperature_c) ? null : values.temperature_c.trim(),
    site_conditions: values.site_conditions,
    worker_count: Number(values.worker_count) || 0,
    ...collectionsPatch(values, touched),
  };
}

/**
 * Санҷиши МАҲАЛЛӢ — танҳо ҳамон қоидаҳое, ки serializer дорад.
 *
 * Калид — номи майдон ё `«<коллексия>.<индекс>.<майдон>»`, то форма хаторо
 * маҳз дар назди сатри дуруст нишон диҳад.
 */
export function validateDailyForm(
  values: DailyFormValues,
  mode: "create" | "edit",
  today: string
): Record<string, string> {
  const problems: Record<string, string> = {};

  if (mode === "create") {
    if (values.project === "") problems.project = "required";
    if (values.report_date === "") problems.report_date = "required";
    // Санаи ОЯНДА: `services_daily` онро рад мекунад. Бе санҷиши маҳаллӣ корбар
    // тамоми ҳисоботро пур мекард ва танҳо дар охир 422 мегирифт.
    else if (values.report_date > today) problems.report_date = "future";
  }

  values.work_entries.forEach((row, index) => {
    if (isBlank(row.description)) return;
    if (isBlank(row.wbs_node) && isBlank(row.location)) {
      problems[`work_entries.${index}.location`] = "required";
    }
    if (!isBlank(row.quantity) && isBlank(row.unit_of_measure)) {
      problems[`work_entries.${index}.unit_of_measure`] = "required";
    }
  });

  values.material_notes.forEach((row, index) => {
    if (isBlank(row.material_label)) return;
    if (!isBlank(row.quantity) && isBlank(row.unit_of_measure)) {
      problems[`material_notes.${index}.unit_of_measure`] = "required";
    }
  });

  values.equipment_entries.forEach((row, index) => {
    const total = (Number(row.hours_used) || 0) + (Number(row.downtime_hours) || 0);
    if (total > 24) problems[`equipment_entries.${index}.hours_used`] = "tooLarge";
  });

  values.worker_entries.forEach((row, index) => {
    if (isBlank(row.trade)) return;
    if ((Number(row.hours) || 0) > 24) problems[`worker_entries.${index}.hours`] = "tooLarge";
  });

  return problems;
}
