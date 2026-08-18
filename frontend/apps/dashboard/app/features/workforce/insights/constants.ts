// Доимиҳои workspace-и INSIGHTS-и қувваи корӣ (Phase 8): иҷозатҳо, роҳҳо,
// namespace-ҳои i18n ва пешфарзи филтрҳо.
//
// Ин файл ҲЕҶ дархост намефиристад ва ҳеҷ компонент намесозад — танҳо
// қиматҳои собит, то ҳам саҳифа ва ҳам тест онро бе дарахти React ворид
// кунанд.

// =============================================================================
// 1. Иҷозатҳо (аз `apps/permissions/constants.py`, блоки Phase 8)
// =============================================================================

export const WORKFORCE_PERMISSIONS = {
  view: "workforce.view",
  viewSensitive: "workforce.view_sensitive",
  manage: "workforce.manage",
  manageSafety: "workforce.manage_safety",
  manageSiteAccess: "workforce.manage_site_access",
  viewAttendance: "workforce.view_attendance",
  /** ҲАМАИ 9 endpoint-и analytics ҳамин иҷозатро мехоҳанд (`VIEW_PERMISSION`). */
  viewAnalytics: "workforce.view_analytics",
  /** Ҳам КАТАЛОГ ва ҳам боркашии ҳисобот (`EXPORT_PERMISSION`). */
  export: "workforce.export",
} as const;

// =============================================================================
// 2. Роҳҳо — ҳар истиноди UI аз ҳамин ҷо меояд
// =============================================================================
//
// ЭЗОҲ: як қисми роҳҳо ба саҳифаҳои гурӯҳҳои ДИГАР (кормандон, ҳозирӣ,
// рухсатӣ…) ишора мекунанд. Онҳо ин ҷо ошкоро номбар шудаанд, то кортҳои
// dashboard ҳадафи дурустро гиранд ва ҳангоми тағйири сохтор ЯК файл ислоҳ
// шавад.

export const workforceRoutes = {
  home: "/workforce",
  safety: "/workforce/safety",
  access: "/workforce/access",
  analytics: "/workforce/analytics",
  reports: "/workforce/reports",
  settings: "/workforce/settings",

  // саҳифаҳои соҳибони дигар — танҳо ҳамчун ҲАДАФИ истинод
  workers: "/workforce/workers",
  /**
   * Кортҳои МУТОБИҚАТ (сертификат) ба ин ҷо мераванд.
   *
   * *** ЧАРО НОМИ КАЛИД `qualifications`, ВАЛЕ РОҲ `certifications` ***
   * Ном аз namespace-и i18n меояд (`workforce.qualifications.*`) ва дар
   * саҳифаҳо истифода мешавад, вале САҲИФАИ `/workforce/qualifications` ҳеҷ
   * гоҳ сохта нашуд — феҳристи воқеӣ `/workforce/certifications` аст. То
   * Phase 18 ин ҷо роҳи номавҷуд навишта буд ва ҳар 5 корти бахши
   * «Мутобиқат» корбарро ба 404-и ХОМӮШ мебурданд (ниг.
   * `features/__tests__/route-constants.test.ts` — гейте, ки инро мегирад).
   */
  qualifications: "/workforce/certifications",
  /** Танҳо сертификатҳои ба анҷом наздик (`?expiring_within=30`-и сервер). */
  qualificationsExpiring: "/workforce/certifications/expiring",
  contractors: "/workforce/contractors",
  teams: "/workforce/teams",
  assignments: "/workforce/assignments",
  shifts: "/workforce/shifts",
  attendance: "/workforce/attendance",
  timesheets: "/workforce/timesheets",
  leave: "/workforce/leave",
} as const;

// =============================================================================
// 3. Namespace-ҳои i18n барои нишонаҳо
// =============================================================================

export const WORKFORCE_NAMESPACES = {
  workerStatus: "workforce.workerStatus",
  employmentType: "workforce.employmentType",
  attendanceStatus: "workforce.attendanceStatus",
  certificationStatus: "workforce.certificationStatus",
  documentStatus: "workforce.documentStatus",
  contractorStatus: "workforce.contractorStatus",
  leaveKind: "workforce.leaveKind",
  inductionType: "workforce.inductionType",
  ppeItem: "workforce.ppeItem",
  accessBlock: "workforce.accessBlock",
  accessWarning: "workforce.accessWarning",
  reportSlug: "workforce.reportSlug",
  reportFormat: "workforce.reportFormat",
} as const;

// =============================================================================
// 4. Пешфарзи филтрҳо (номҳо АЙНАН аз serializer-ҳои backend)
// =============================================================================

/** `WorkforceAnalyticsQuerySerializer` — ҳамаашон ихтиёрӣ. */
export const ANALYTICS_FILTER_DEFAULTS = {
  date_from: "",
  date_to: "",
  project: "",
};
export type AnalyticsFilterValues = typeof ANALYTICS_FILTER_DEFAULTS;

export const INDUCTION_FILTER_DEFAULTS = {
  project: "",
  induction_type: "",
};
export type InductionFilterValues = typeof INDUCTION_FILTER_DEFAULTS;

export const PPE_FILTER_DEFAULTS = {
  ppe_project: "",
};
export type PpeFilterValues = typeof PPE_FILTER_DEFAULTS;

/**
 * Филтрҳои холиро аз дархост мепартояд.
 *
 * `?project=` (холӣ) набояд ба сервер равад: DRF онро ҳамчун қимати холӣ
 * мефаҳмид ва 404/натиҷаи холӣ медод.
 */
export function toQuery(
  params: Record<string, unknown>
): Record<string, string | number | boolean> {
  const result: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      result[key] = value;
    }
  }
  return result;
}

// =============================================================================
// 5. Ёварони хурди намоиш
// =============================================================================

/** Матни санаи ISO ё fallback — ҳеҷ `new Date()` дар render. */
export function dateText(value: string | null | undefined, fallback = "—"): string {
  if (value === null || value === undefined || value === "") return fallback;
  return value.slice(0, 10);
}

/** Рақам ҳамчун матн ё fallback; ҳеҷ ҳисоб — қимат АЙНАН аз сервер. */
export function countText(value: number | null | undefined, fallback = "—"): string {
  if (value === null || value === undefined) return fallback;
  return String(value);
}

/** Сатри Decimal-и СЕРВЕР ё fallback — ҳеҷ `parseFloat`. */
export function decimalText(value: string | null | undefined, fallback = "—"): string {
  if (value === null || value === undefined || value === "") return fallback;
  return value;
}

/**
 * Реша-и API барои истиноди БОРКАШӢ.
 *
 * `client.workforce.reports.downloadPath()` роҳи НИСБӢ бармегардонад (ҷавоб
 * файл аст, на JSON), бинобар ин UI решаро худаш мегузорад. Ин `fetch`-и хом
 * НЕСТ: ягон дархост ин ҷо фиристода намешавад, танҳо `href` сохта мешавад.
 */
const API_ROOT =
  (typeof process !== "undefined" && process.env.NEXT_PUBLIC_API_BASE_URL) ||
  "http://localhost:8000/api/v1";

/** `href`-и мутлақи боркашӣ аз роҳи нисбии api-client. */
export function workforceDownloadHref(relativePath: string): string {
  return `${API_ROOT}${relativePath}`;
}
