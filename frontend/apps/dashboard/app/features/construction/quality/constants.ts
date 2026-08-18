// Доимиҳои бахши «Пешрафт, санҷиш ва нуқс» (Phase 5.5–5.7).
//
// Ин файл ҲЕҶ дархост намефиристад ва ҳеҷ компонент намесозад — танҳо қиматҳои
// собит. Маҳз барои ҳамин онро ҳам саҳифа ва ҳам тест ворид карда метавонад ва
// тест маҷбур намешавад тамоми дарахти React-ро бор кунад.
//
// *** ЧАРО ENUM-ҳо ИН ҶО ТАКРОР НАМЕШАВАНД ***
// Ҳамаи рӯйхатҳо (`DEFECT_STATUSES`, `INSPECTION_ITEM_RESULTS` ва ғ.) дар
// `@buildhub/types` (`packages/types/src/construction/*`) ҳастанд ва аз худи
// `models_*.py` гирифта шудаанд. Нусхаи дуюм маҳз ҳамон камбудии Phase 4.5-ро
// месохт: ҳар тараф рӯйхати ХУДРО дошт ва ҳеҷ гейт фарқро намедид.
//
// МАНБАЪҲО:
//   backend/apps/construction/views_progress.py    (filterset_fields, ordering)
//   backend/apps/construction/views_inspection.py  (filterset_fields, ordering)
//   backend/apps/construction/views_defect.py      (DefectFilter, ordering)
//   backend/apps/permissions/constants.py          (рамзҳои иҷозат)

import type { ConstructionPermission } from "@buildhub/types";

// =============================================================================
// 1. Иҷозатҳо
// =============================================================================

/**
 * Иҷозатҳои бахш — АЙНАН он рӯйхате, ки `required_permissions`-и се ViewSet
 * талаб мекунад (`views_progress`, `views_inspection`, `views_defect`).
 *
 * Гейти UI қарори НИҲОӢ нест: сервер иҷозатро аз нав месанҷад. Ин ҷо мо танҳо
 * тугмаи корнакарда ва дархости бемаъноро пешгирӣ мекунем.
 */
export const QUALITY_PERMISSIONS = {
  /** Рӯйхат, тафсилот, таърих, `allowed-actions`, URL-и боркашӣ. */
  view: "construction.view",
  /** Сохтан, таҳрир, пешниҳод, натиҷа, шарҳ, далел. */
  manage: "construction.manage",
  /** Таъини масъули нуқс (`views_defect.assign`). */
  assign: "construction.assign",
  /** Тасдиқ/рад/бозгардонии пешрафт, тасдиқи санҷиш, қабули нуқс. */
  approve: "construction.approve",
  /** Ба бойгонӣ бурдан — ҳазф вуҷуд надорад. */
  archive: "construction.archive",
  /** Шаблонҳои санҷиш (`InspectionTemplateViewSet`). */
  templateManage: "construction.template_manage",
} as const satisfies Record<string, ConstructionPermission>;

// =============================================================================
// 2. Роҳҳо
// =============================================================================

/**
 * Роҳҳои бахш. Ҳар истиноди UI аз ҳамин ҷо меояд.
 *
 * ЧАРО функсия ва на сатри хом дар ҳар компонент: як хатои имло
 * (`/construction/defect/…` ба ҷои `/defects/…`) саҳифаи 404-и ХОМӮШ медиҳад,
 * ки ҳеҷ гейт онро намебинад — ҳамон камбудии `filter-options`-и Phase 4.
 *
 * *** ЧАРО `progressUpdates`, `progressUpdate` ВА `inspectionTemplates` ИН ҶО
 * НЕСТАНД (Phase 18) ***
 * Ҳар се ба саҳифае ишора мекарданд, ки вуҷуд НАДОРАД:
 * `/construction/progress-updates{,/…}` ва `/construction/inspection-templates`.
 * Пешрафт дар `/construction/projects/{id}/progress` зиндагӣ мекунад, ва
 * шаблони санҷиш танҳо ҳамчун МАЪЛУМОТ (интихоб дар формаи санҷиши нав) кор
 * мебарад — экрани ҷудо надорад. Ду доимии аввал ҳеҷ ҷо render намешуданд,
 * сеюмаш тугмаи 404-и ЗИНДА дар `/construction/inspections` буд. Ҳоло гейти
 * `features/__tests__/route-constants.test.ts` бозгашти онҳоро намемонад.
 */
export const qualityRoutes = {
  projectProgress: (projectId: string): string =>
    `/construction/projects/${projectId}/progress`,
  inspections: "/construction/inspections",
  inspectionNew: "/construction/inspections/new",
  inspection: (id: string): string => `/construction/inspections/${id}`,
  defects: "/construction/defects",
  defectNew: "/construction/defects/new",
  defect: (id: string): string => `/construction/defects/${id}`,
} as const;

// =============================================================================
// 3. Namespace-ҳои i18n
// =============================================================================

/**
 * Namespace-и рамзҳо барои `ConstructionStatusBadge`/`ConstructionPriorityBadge`.
 *
 * ЧАРО ҷудо: як код (`in_progress`, `draft`, `rejected`) дар се домен маънои
 * ГУНОГУН дорад. Агар ҳамаашон `construction.status`-ро мехонданд, нуқси
 * «кушода» ва санҷиши «кушода» як матн мегирифтанд.
 */
export const QUALITY_NAMESPACES = {
  progressStatus: "construction.progressStatus",
  progressMethod: "construction.progressMethod",
  progressDecision: "construction.progressDecision",
  measurementUnit: "construction.measurementUnit",
  progressEvidenceKind: "construction.progressEvidenceKind",
  inspectionStatus: "construction.inspectionStatus",
  inspectionType: "construction.inspectionType",
  inspectionDecision: "construction.inspectionDecision",
  itemResult: "construction.itemResult",
  itemSeverity: "construction.itemSeverity",
  certificateStatus: "construction.certificateStatus",
  certificateType: "construction.certificateType",
  defectStatus: "construction.defectStatus",
  defectSeverity: "construction.defectSeverity",
  defectPriority: "construction.defectPriority",
  defectCategory: "construction.defectCategory",
  defectEvidenceKind: "construction.defectEvidenceKind",
  responsibleParty: "construction.responsibleParty",
  locationKind: "construction.locationKind",
} as const;

// =============================================================================
// 4. Пешфарзи филтрҳо
// =============================================================================
//
// ҚОИДА: ҳар филтр қимати пешфарзи ХОЛӢ дорад (`""`), то `useQueryState` онро
// аз URL ҲАЗФ кунад ва суроға тоза бимонад. Танҳо `ordering` пешфарзи
// ғайрихолӣ дорад — ҳамон қимате, ки худи ViewSet мегузорад.

/**
 * Филтрҳои `/construction/progress-updates`.
 *
 * Номҳо АЙНАН аз `ProgressUpdateViewSet.filterset_fields`
 * (`status`, `project`, `wbs_node`, `method`) — номи худсохт аз ҷониби DRF
 * ХОМӮШОНА партофта мешавад ва корбар «филтри корнакарда» медид.
 */
export const PROGRESS_FILTER_DEFAULTS = {
  project: "",
  wbs_node: "",
  status: "",
  method: "",
  ordering: "-reported_at",
};

export type ProgressFilterValues = typeof PROGRESS_FILTER_DEFAULTS;

/** Филтрҳои `/construction/inspections` — `InspectionViewSet.filterset_fields`. */
export const INSPECTION_FILTER_DEFAULTS = {
  search: "",
  project: "",
  status: "",
  inspection_type: "",
  inspector: "",
  location: "",
  ordering: "-scheduled_at",
};

export type InspectionFilterValues = typeof INSPECTION_FILTER_DEFAULTS;

/** Филтрҳои `/construction/inspection-templates`. */
export const TEMPLATE_FILTER_DEFAULTS = {
  search: "",
  inspection_type: "",
  is_active: "",
  include_archived: "",
  ordering: "code",
};

export type TemplateFilterValues = typeof TEMPLATE_FILTER_DEFAULTS;

/**
 * Филтрҳои `/construction/defects` — номҳо АЙНАН мисли `DefectFilter`.
 *
 * `severity_in` ва `status_in` `BaseInFilter` мебошанд: қимат рӯйхати бо
 * ВЕРГУЛ ҷудошуда аст (`"high,critical"`). Маҳз ҳамин ба прораб имкон медиҳад,
 * ки «муҳим ва критикӣ»-ро бо ЯК дархост бигирад — бе он клиент маҷбур буд ду
 * дархост фиристад.
 */
export const DEFECT_FILTER_DEFAULTS = {
  search: "",
  project: "",
  location: "",
  status: "",
  severity_in: "",
  priority: "",
  category: "",
  assigned_to: "",
  responsible_party_kind: "",
  source_inspection: "",
  overdue: "",
  due_before: "",
  due_after: "",
  include_archived: "",
  view: "table",
  ordering: "-detected_at",
};

export type DefectFilterValues = typeof DEFECT_FILTER_DEFAULTS;

/** Намуди рӯйхати нуқсҳо — ҷадвал ё тахта; дар URL нигоҳ дошта мешавад. */
export const DEFECT_VIEWS = ["table", "board"] as const;
export type DefectView = (typeof DEFECT_VIEWS)[number];

/**
 * Сутунҳои тахтаи нуқс.
 *
 * `verified`, `rejected` ва `cancelled` дар тахта НЕСТанд: онҳо ҳолатҳои
 * ХОТИМАВӢанд ва сутуни онҳо ҳар моҳ дарозтар мешуд, то ки тахта
 * хонданашаванда гардад. Онҳо дар ҷадвал бо филтри ҳолат дида мешаванд.
 */
export const DEFECT_BOARD_COLUMNS = [
  "open",
  "assigned",
  "in_progress",
  "ready_for_review",
  "resolved",
  "reopened",
] as const;

/**
 * Ҳолатҳои КУШОДАи нуқс — `services_defect.OPEN_STATUSES`.
 *
 * ТАНҲО барои нишонаи «мӯҳлат гузашт» дар сатр истифода мешавад. Худи ФИЛТР
 * ба сервер меравад (`?overdue=true`): он ҷо `timezone.localdate()`-и минтақаи
 * вақти СЕРВЕР ва ҳамин рӯйхат манбаи ягона мебошанд, ва ҳисоби клиентӣ дар
 * нимишаб бо ҷавоби сервер ихтилоф мекард.
 */
export const DEFECT_OPEN_STATUSES: readonly string[] = [
  "open",
  "assigned",
  "in_progress",
  "ready_for_review",
  "reopened",
];

/**
 * Оё мӯҳлати нуқс гузашт?
 *
 * ҲАМОН шарти `DefectFilter.filter_overdue`: мӯҳлат ҳаст, аз имрӯз кӯҳна аст
 * ВА нуқс ҳанӯз баста нашудааст. Нуқси басташуда ҳеҷ гоҳ «мӯҳлаташ гузашта»
 * нест — вагарна ҷадвали кории прораб бо кори аллакай қабулшуда пур мешуд.
 *
 * `today` ҳамчун аргумент дода мешавад, то тест ДЕТЕРМИНИСТӢ бошад.
 */
export function isDefectOverdue(
  row: { due_date: string | null; status: string },
  today: string
): boolean {
  if (row.due_date === null || row.due_date === "") return false;
  if (!DEFECT_OPEN_STATUSES.includes(row.status)) return false;
  // Муқоисаи САТРҲОи `YYYY-MM-DD` — тартиби лексикографӣ бо тартиби вақт як
  // аст ва ҳеҷ `Date` бо минтақаи вақт лозим нест.
  return row.due_date < today;
}

/**
 * Майдонҳои тартиб, ки backend ВОҚЕАН қабул мекунад (`ordering_fields`).
 *
 * ЧАРО ошкоро: DRF майдони ношиносро ХОМӮШОНА нодида мегирад — корбар
 * «сортировкаи корнакарда» медид ва ҳеҷ хато намегирифт.
 */
export const DEFECT_ORDERING_OPTIONS = [
  "-detected_at",
  "detected_at",
  "due_date",
  "-due_date",
  "-severity",
  "status",
] as const;

export const INSPECTION_ORDERING_OPTIONS = [
  "-scheduled_at",
  "scheduled_at",
  "-created_at",
  "status",
  "-completed_at",
] as const;

export const PROGRESS_ORDERING_OPTIONS = [
  "-reported_at",
  "reported_at",
  "-percent",
  "status",
] as const;

/**
 * Филтрҳои холиро аз дархост МЕПАРТОЯД ва `"true"`/`"false"`-ро ба boolean
 * табдил медиҳад.
 *
 * ЧАРО ҳатмист: `?overdue=` (холӣ) дар `BooleanFilter`-и `django-filter` хатои
 * 400 медиҳад — барои корбаре, ки танҳо филтрро тоза кард, ин хатои норавшан
 * аст. Ҳамчунин `?include_archived=false` дар `views_defect.get_queryset`
 * ҳамчун сатр хонда мешавад, бинобар ин танҳо қимати ҲАҚИҚӢ фиристода мешавад.
 */
export function toQuery(
  params: Record<string, unknown>,
  booleanKeys: readonly string[] = ["overdue", "include_archived", "is_active"]
): Record<string, string | number | boolean> {
  const result: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    // `view` танҳо ҳолати UI аст ва ба сервер намеравад — DRF онро нодида
    // мегирад, вале он дар URL-и муштаракшаванда садои беҳуда мекард.
    if (key === "view") continue;
    if (booleanKeys.includes(key)) {
      if (value === "true" || value === true) result[key] = true;
      continue;
    }
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      result[key] = value;
    }
  }
  return result;
}
