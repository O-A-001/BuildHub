// Доимиҳои бахши «кор»-и модули сохтмон: вазифаҳо ва ҳисоботи рӯзона.
//
// *** ЧАРО ҲАМАИ ИНҲО ДАР ЯК ФАЙЛ, БЕ "use client" ***
// Роҳҳо, кодҳои иҷозат ва пешфарзи филтрҳо на ба React вобастаанд ва на ба
// браузер. Онҳо ҳам дар компонент, ҳам дар тести СОФ лозим мешаванд — бе
// `"use client"` тест метавонад онҳоро бе render ворид кунад.
//
// *** МАНБАИ ҲАҚИҚАТ ***
//   иҷозат:  backend/apps/construction/services_task.py  (VIEW/MANAGE/ASSIGN/
//            APPROVE/ARCHIVE_PERMISSION)
//            backend/apps/construction/services_daily.py (VIEW/MANAGE/APPROVE)
//   филтр:   backend/apps/construction/views_task.py  `filterset_fields`
//            backend/apps/construction/views_daily.py `filterset_fields`
//   тартиб:  ҳамон файлҳо, `ordering_fields`
//
// Майдоне, ки дар `filterset_fields` НЕСТ, аз ҷониби DRF ХОМӮШОНА партофта
// мешавад — корбар «филтри корнакарда» медид. Барои ҳамин ҳар филтри поён бо
// рӯйхати backend муқоиса шудааст ва тести қарордод онро бо литерали мустақил
// такрор мекунад.

import type {
  ConstructionTaskPriority,
  ConstructionTaskStatus,
  DailyReportShift,
  DailyReportStatus,
} from "@buildhub/types";

// =============================================================================
// Иҷозатҳо
// =============================================================================

/**
 * Кодҳои иҷозати бахши кор.
 *
 * `plan` ин ҷо НЕСТ: он ба ҷадвал ва WBS тааллуқ дорад (Phase 5.1–5.2) ва
 * ягон action-и вазифа ё ҳисоботи рӯзона онро талаб намекунад.
 */
export const WORK_PERMISSIONS = {
  view: "construction.view",
  manage: "construction.manage",
  assign: "construction.assign",
  approve: "construction.approve",
  archive: "construction.archive",
} as const;

// =============================================================================
// Роҳҳо
// =============================================================================

/** Роҳҳои вазифа. Ҳама дар ЯК ҷо — сатри хом дар JSX 404-и хомӯш месозад. */
export const taskRoutes = {
  list: "/construction/tasks",
  create: "/construction/tasks/new",
  detail: (id: string): string => `/construction/tasks/${id}`,
  byProject: (projectId: string): string => `/construction/projects/${projectId}/tasks`,
} as const;

/** Роҳҳои ҳисоботи рӯзона. */
export const dailyReportRoutes = {
  list: "/construction/daily-reports",
  create: "/construction/daily-reports/new",
  detail: (id: string): string => `/construction/daily-reports/${id}`,
} as const;

// =============================================================================
// Филтрҳои вазифа
// =============================================================================

/**
 * Филтрҳои вазифа дар URL.
 *
 * `search` ва `ordering` низ ин ҷоянд: view-и backend `SearchFilter` ва
 * `OrderingFilter` дорад (`search_fields`, `ordering_fields`).
 *
 * `view` филтри СЕРВЕРӢ НЕСТ — он танҳо намуди намоишро (рӯйхат/тахта/тақвим)
 * дар URL нигоҳ медорад, то пайванди фиристодашуда ҳамон намудро кушояд.
 */
export interface TaskFilterValues {
  project: string;
  status: string;
  priority: string;
  responsible_user: string;
  wbs_node: string;
  location: string;
  search: string;
  ordering: string;
  include_archived: boolean;
  view: string;
  [key: string]: string | number | boolean;
}

export const TASK_FILTER_DEFAULTS: TaskFilterValues = {
  project: "",
  status: "",
  priority: "",
  responsible_user: "",
  wbs_node: "",
  location: "",
  search: "",
  ordering: "-created_at",
  include_archived: false,
  view: "list",
};

/**
 * Майдонҳои тартиб, ки backend ВОҚЕАН қабул мекунад
 * (`views_task.ConstructionTaskViewSet.ordering_fields`).
 *
 * Майдони берун аз ин рӯйхат хомӯшона партофта мешавад.
 */
export const TASK_ORDERING_FIELDS = [
  "created_at",
  "planned_end_date",
  "planned_start_date",
  "status",
  "progress_percent",
] as const;

/** Намудҳои намоиши рӯйхати вазифаҳо. */
export const TASK_VIEW_MODES = ["list", "board", "calendar"] as const;
export type TaskViewMode = (typeof TASK_VIEW_MODES)[number];

export function isTaskViewMode(value: string): value is TaskViewMode {
  return (TASK_VIEW_MODES as readonly string[]).includes(value);
}

/**
 * Сутунҳои тахта (board) бо ҲАМОН тартибе, ки ҷараёни кор дорад.
 *
 * `cancelled` дар тахта НЕСТ: он натиҷаи ниҳоии манфист ва сутуни доимии он
 * тахтаро бо корҳои мурда пур мекард. Вазифаи бекоршуда дар намуди рӯйхат бо
 * филтри ҳолат дида мешавад.
 */
export const TASK_BOARD_COLUMNS: readonly ConstructionTaskStatus[] = [
  "draft",
  "planned",
  "ready",
  "in_progress",
  "blocked",
  "on_hold",
  "completed",
  "verified",
];

/** Ҳамаи ҳолатҳо барои `<select>`-и филтр. */
export const TASK_STATUS_OPTIONS: readonly ConstructionTaskStatus[] = [
  "draft",
  "planned",
  "ready",
  "in_progress",
  "blocked",
  "on_hold",
  "completed",
  "verified",
  "cancelled",
];

export const TASK_PRIORITY_OPTIONS: readonly ConstructionTaskPriority[] = [
  "low",
  "normal",
  "high",
  "urgent",
];

// =============================================================================
// Филтрҳои ҳисоботи рӯзона
// =============================================================================

/**
 * Филтрҳои ҳисобот.
 *
 * ДИҚҚАТ: `report_date` филтри САНАИ ДАҚИҚ аст, на диапазон — дар
 * `views_daily.filterset_fields` маҳз ҳамин майдон ҳаст ва `django-filter` бе
 * `FilterSet`-и ошкоро `__gte`/`__lte` намедиҳад. Илова кардани «сана аз/то»
 * ба URL филтри корнакарда месохт: сервер онро хомӯшона нодида мегирифт.
 */
export interface DailyReportFilterValues {
  project: string;
  status: string;
  shift: string;
  report_date: string;
  author: string;
  ordering: string;
  [key: string]: string | number | boolean;
}

export const DAILY_REPORT_FILTER_DEFAULTS: DailyReportFilterValues = {
  project: "",
  status: "",
  shift: "",
  report_date: "",
  author: "",
  ordering: "-report_date",
};

/** `views_daily.DailySiteReportViewSet.ordering_fields`. */
export const DAILY_REPORT_ORDERING_FIELDS = ["report_date", "created_at", "status"] as const;

export const DAILY_REPORT_STATUS_OPTIONS: readonly DailyReportStatus[] = [
  "draft",
  "submitted",
  "approved",
  "rejected",
  "reopened",
];

export const DAILY_REPORT_SHIFT_OPTIONS: readonly DailyReportShift[] = ["day", "night", "full"];

// =============================================================================
// Ёридиҳандаҳои соф
// =============================================================================

/**
 * Филтрҳои URL -> параметрҳои дархост.
 *
 * Қимати ХОЛӢ бояд УМУМАН нафиристода шавад: `?status=` дар DRF маънои
 * «ҳолати холӣ» дорад ва рӯйхати холӣ бармегардонад — корбар фикр мекард, ки
 * маълумот нест. `include_archived` танҳо ҳангоми `true` меравад: сатри
 * `"false"` дар `views_task.get_queryset` ба ҳар ҳол «не» аст, вале URL-ро
 * ифлос мекунад.
 */
export function cleanParams<T extends Record<string, string | number | boolean>>(
  values: T
): Record<string, string | number | boolean> {
  const result: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(values)) {
    if (value === "" || value === false || value === undefined || value === null) continue;
    result[key] = value;
  }
  return result;
}

/** Санаи МАҲАЛЛИИ имрӯз ҳамчун `"YYYY-MM-DD"` — ҳамон формати `DateField`. */
export function todayIso(now: Date = new Date()): string {
  const year = String(now.getFullYear()).padStart(4, "0");
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Оё мӯҳлати вазифа гузаштааст?
 *
 * Вазифаи ба анҷом расида (`completed`/`verified`/`cancelled`) ҳеҷ гоҳ
 * «мӯҳлатгузашта» намешавад — вагарна ҳар корти иҷрошуда то абад сурх мемонд.
 */
export function isTaskOverdue(
  plannedEnd: string | null,
  status: ConstructionTaskStatus,
  today: string = todayIso()
): boolean {
  if (plannedEnd === null || plannedEnd === "") return false;
  if (status === "completed" || status === "verified" || status === "cancelled") return false;
  return plannedEnd < today;
}

/**
 * Оё ҳисобот таҳриршаванда аст?
 *
 * Манбаи ягона майдони `is_editable`-и худи backend
 * (`DailySiteReport.is_editable`) — такрори қоида дар frontend («draft ё
 * rejected») дер ё зуд аз сервер фарқ мекард.
 */
export function isReportEditable(status: DailyReportStatus, isEditable: boolean): boolean {
  return isEditable && status !== "approved";
}
