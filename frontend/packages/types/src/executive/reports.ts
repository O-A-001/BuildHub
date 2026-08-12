// Ҳисоботҳои содиротии Маркази назорат (Phase 10.9 — §83, §134).
//
// Сарчашма: `backend/apps/executive/services_reports.py` ва `views_reports.py`.
//
// *** ЧАРО PDF НЕСТ ***
// Дар лоиҳа инфрасохтори PDF УМУМАН вуҷуд надорад (қарори ошкори Phase 9).
// Ду роҳ ҳаст: `CSV`/`XLSX` барои маълумоти ХОМ ва `GET /executive/review/`
// барои чопи браузерӣ (`./review.ts`).
//
// *** §134 — СУТУНИ ҲАССОС БЕ ИҶОЗАТ УМУМАН НЕСТ ***
// `columns` маҳз он сутунҳоест, ки ҲАМИН дархосткунанда мебинад: сутуни
// манъшуда на бо қимати холӣ меояд ва на бо `***` — он дар САРЛАВҲА ҳам нест.
// Ҳисоботе, ки иҷозати иловагии он нест, дар каталог УМУМАН намеояд — вагарна
// UI тугмаеро нишон медод, ки ҳамеша 403 мегирад.

/** Slug-ҳои `services_reports.REPORTS` бо ҳамон тартиб. */
export const EXECUTIVE_REPORT_SLUGS = [
  "executive-summary",
  "portfolio-review",
  "project-health",
  "sales-inventory",
  "finance",
  "construction",
  "risk",
  "customer-handover",
] as const;

export type ExecutiveReportSlug = (typeof EXECUTIVE_REPORT_SLUGS)[number];

/** Форматҳо — `services_reports.FORMATS`. PDF ҚАСДАН нест. */
export const EXECUTIVE_REPORT_FORMATS = ["csv", "xlsx"] as const;

export type ExecutiveReportFormat = (typeof EXECUTIVE_REPORT_FORMATS)[number];

/** Иҷозати ЯГОНАи ҳам каталог ва ҳам боркашӣ (`EXPORT_PERMISSION`). */
export const EXECUTIVE_REPORT_PERMISSION = "executive.export";

/** Як банди каталог. */
export interface ExecutiveReportCatalogItem {
  slug: ExecutiveReportSlug | (string & {});
  /** Номи серверӣ — UI ҳамоно калиди i18n-и худро афзал медонад (§127). */
  title: string;
  /** Сутунҳои НАМОЁН барои ҳамин дархосткунанда (§134). */
  columns: string[];
}

export interface ExecutiveReportCatalog {
  reports: ExecutiveReportCatalogItem[];
  formats: ExecutiveReportFormat[];
}

/** Параметрҳои роҳи боркашӣ: филтрҳои умумӣ + формат. */
export interface ExecutiveReportDownloadParams {
  format?: ExecutiveReportFormat;
}
