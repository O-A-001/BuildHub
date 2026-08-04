// Доимиҳои бахши «Ҳуҷҷатҳо ва таҳлил» (Phase 5.8 + 5.9).
//
// Ин файл ҲЕҶ дархост намефиристад ва ҳеҷ компонент намесозад — танҳо
// қиматҳои собит. Маҳз барои ҳамин онро ҳам саҳифа, ҳам тест ворид карда
// метавонад ва тест маҷбур намешавад тамоми дарахти React-ро бор кунад.
//
// *** ЧАРО РОҲҲО ИН ҶО, НА ДАР ХУДИ САҲИФА ***
// Дар Phase 4 сатри роҳ дар се ҷо такрор мешуд ва як хатои имло
// (`/documents/` бар зидди `/document/`) танҳо дар браузер маълум шуд.
// Ҳоло ҳар истинод аз ҳамин ҷо меояд ва тағйири роҳ ЯК ҷо мешавад.

import type { ConstructionPermission } from "@buildhub/types";

/**
 * Иҷозатҳои бахш — АЙНАН он рӯйхате, ки `views_document.required_permissions`
 * ва `services_analytics.VIEW_PERMISSION` талаб мекунанд.
 *
 * ЧАРО ҲАМА `construction.*` ва на як «documents.view»: дар
 * `apps/permissions/constants.py` модули сохтмон ЯК гурӯҳи иҷозат дорад ва
 * ҳуҷҷат зергурӯҳи худро надорад. Сохтани коди худсохт дар frontend маънои
 * онро дошт, ки гейт ҳамеша `false` медиҳад ва саҳифа барои ҳама пӯшида
 * мемонад.
 */
export const DOCS_PERMISSIONS = {
  /** Хондани рӯйхат, тафсилот, таърих, ревизия ва URL-и боргирӣ. */
  view: "construction.view",
  /** Сохтан, таҳрир, боркунии ревизия, фиристодан ба баррасӣ, transmittal. */
  manage: "construction.manage",
  /** Тасдиқ, рад, барорад (`issue`) ва иваз кардан (`supersede`). */
  approve: "construction.approve",
  /** Ба бойгонӣ бурдан — ҳазф вуҷуд надорад. */
  archive: "construction.archive",
  /** Танзимоти нақшакашӣ: тақвим ва рӯзҳои истисно. */
  plan: "construction.plan",
} as const satisfies Record<string, ConstructionPermission>;

/** Роҳҳои бахш. Ҳар истиноди UI аз ҳамин ҷо меояд. */
export const docsRoutes = {
  documents: "/construction/documents",
  documentNew: "/construction/documents/new",
  document: (id: string): string => `/construction/documents/${id}`,
  transmittals: "/construction/transmittals",
  analytics: "/construction/analytics",
  settings: "/construction/settings",
} as const;

/**
 * Филтрҳои рӯйхати ҳуҷҷатҳо.
 *
 * Номҳо АЙНАН ҳамонанд, ки `ConstructionDocumentViewSet.filterset_fields` ва
 * `get_queryset` мехонанд (`project`, `location`, `status`, `doc_type`,
 * `discipline`, `confidentiality`, `include_archived`, `search`, `ordering`).
 * Номи худсохт аз ҷониби DRF ХОМӮШОНА партофта мешавад ва корбар «филтри
 * корнакарда» медид — маҳз ҳамон камбудии Phase 4.5.
 */
export const DOCUMENT_FILTER_DEFAULTS = {
  search: "",
  project: "",
  status: "",
  doc_type: "",
  discipline: "",
  confidentiality: "",
  include_archived: false,
  ordering: "document_number",
};

export type DocumentFilterValues = typeof DOCUMENT_FILTER_DEFAULTS;

/**
 * Сутунҳои иҷозатдодашудаи тартиб — `ordering_fields`-и ViewSet.
 *
 * Майдони берун аз ин рӯйхат аз ҷониби DRF нодида гирифта мешавад: ҷадвал
 * бетартиб мемонад ва ҳеҷ хато намебарояд.
 */
export const DOCUMENT_ORDERING_FIELDS = [
  "document_number",
  "created_at",
  "updated_at",
  "status",
  "effective_date",
] as const;

/** Филтрҳои рӯйхати transmittal — `DocumentTransmittalViewSet.filterset_fields`. */
export const TRANSMITTAL_FILTER_DEFAULTS = {
  search: "",
  project: "",
  status: "",
  purpose: "",
  ordering: "-created_at",
};

export type TransmittalFilterValues = typeof TRANSMITTAL_FILTER_DEFAULTS;

export const TRANSMITTAL_ORDERING_FIELDS = [
  "transmittal_number",
  "created_at",
  "issued_at",
  "status",
] as const;

/**
 * Филтрҳои саҳифаи таҳлил — `ConstructionAnalyticsQuerySerializer`.
 *
 * ДАВРАИ ПЕШФАРЗ НЕСТ ва ин қасдан аст: дар сохтмон нисфи маълумот дар ОЯНДА
 * аст ва тирезаи пешфарз нақшаро пинҳон мекард (ниг. docstring-и
 * `services_analytics`).
 */
export const ANALYTICS_FILTER_DEFAULTS = {
  date_from: "",
  date_to: "",
  project: "",
  building: "",
  phase: "",
  work_package: "",
  manager: "",
  status: "",
  severity: "",
};

export type AnalyticsFilterValues = typeof ANALYTICS_FILTER_DEFAULTS;

/**
 * Бахшҳои саҳифаи таҳлил.
 *
 * `id` ҳам калиди `?section=` дар URL аст, ҳам калиди i18n
 * (`construction.common.nav<Section>`) — ду рӯйхати ҷудогона дер ё зуд аз ҳам
 * мемонданд.
 */
export const ANALYTICS_SECTIONS = [
  "summary",
  "progress",
  "schedule",
  "tasks",
  "dailyReports",
  "inspections",
  "defects",
  "documents",
  "timeline",
] as const;

export type AnalyticsSection = (typeof ANALYTICS_SECTIONS)[number];

/** Матни менюи бахш — калиди i18n-и МАВҶУД (`construction/common.ts`). */
export const ANALYTICS_SECTION_KEYS: Readonly<Record<AnalyticsSection, string>> = {
  summary: "construction.common.navOverview",
  progress: "construction.common.navProgress",
  schedule: "construction.common.navSchedule",
  tasks: "construction.common.navTasks",
  dailyReports: "construction.common.navDailyReports",
  inspections: "construction.common.navInspections",
  defects: "construction.common.navDefects",
  documents: "construction.common.navDocuments",
  timeline: "construction.timeline.title",
};

/** Пешфарзи `page_size` барои лентаи рӯйдодҳо дар саҳифаи таҳлил. */
export const TIMELINE_PAGE_SIZE = 25;

/**
 * Рӯзҳои ҳафта ҳамчун ниқоб — `ConstructionProjectSettings.working_days`
 * ва `WorkingCalendar.working_days` (0 = душанбе … 6 = якшанбе).
 *
 * Тартиб МУҲИМ аст: backend ҳамин рақамгузориро истифода мебарад
 * (`services_calendar.normalize_working_days`), на рақамгузории
 * `Date.getDay()` (0 = якшанбе). Иваз кардани онҳо тақвимро як рӯз мелағжонд.
 */
export const WEEKDAY_INDEXES = [0, 1, 2, 3, 4, 5, 6] as const;
