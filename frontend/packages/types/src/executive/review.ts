// Бастаи баррасии ҳафтагӣ (Phase 10.9 — §84).
//
// Сарчашма: `backend/apps/executive/services_reports.review()`.
//
// *** ЧАРО ИН ҶОИ PDF-РО МЕГИРАД ***
// Ҷавоб JSON-и СОХТОРӢ аст ва frontend онро бо `@media print` худаш чоп
// мекунад — чоп дар браузер ҳамон шрифтҳои кириллӣ/тоҷикиро мебинад, ки
// корбар аллакай дорад.
//
// *** БАХШИ МАНЪШУДА `null` АСТ, НА НАБУДА ***
// Калид ҳамеша ҳаст, то ТАРТИБИ чоп нашиканад. `null` маънои «шумо инро
// намебинед»-ро дорад ва UI бояд маҳз ҳаминро бигӯяд — на «маълумот нест».
//
// *** ҶАМЪБАСТ ҚОИДАВӢ АСТ — ҲЕҶ AI ***
// Ҳар банди `summary` рақами ВОРИДИИ худро (`value`) ва ҳадди номдорашро
// (`threshold`) мебарад: роҳбар метавонад «чаро ин ҷо навишта шудааст?»
// бипурсад ва ҷавоби рақамӣ бигирад.

import type { ISODate, ISODateTime, UUID } from "../index";
import type { ExecutivePeriodEcho, HealthStatus } from "./common";
import type { ExecutiveActionItem, ExecutiveTotals } from "./dashboard";
import type { ExecutiveProjectHealth } from "./project";
import type {
  ExecutiveConstructionSection,
  ExecutiveFinanceSection,
  ExecutiveProcurementSection,
  ExecutiveQualitySection,
  ExecutiveSalesSection,
  ExecutiveWorkforceSection,
} from "./sections";

/**
 * Тартиби бахшҳо — `services_reports.REVIEW_SECTIONS`.
 *
 * Ин ҚАРОРДОДИ ОММАВӢ аст: frontend аз ҳамин рӯйхат саҳифаҳои чопро месозад
 * ва бахш ҳеҷ гоҳ ҷои худро иваз намекунад. Ҷавоб онро низ дар
 * `sections_order` такрор мекунад — UI ҲАМОНРО истифода мебарад.
 */
export const EXECUTIVE_REVIEW_SECTIONS = [
  "overview",
  "portfolio_health",
  "financial",
  "sales",
  "delivery",
  "quality",
  "supply_chain",
  "people",
  "risks_and_actions",
] as const;

export type ExecutiveReviewSection = (typeof EXECUTIVE_REVIEW_SECTIONS)[number];

/** Кодҳои `_SUMMARY_RULES` бо ҳамон тартиб. */
export const EXECUTIVE_REVIEW_SUMMARY_CODES = [
  "portfolio.critical_projects",
  "portfolio.at_risk_projects",
  "finance.budget_overrun",
  "schedule.delayed_projects",
  "quality.critical_defects",
  "customers.receivables_overdue_items",
] as const;

export type ExecutiveReviewSummaryCode = (typeof EXECUTIVE_REVIEW_SUMMARY_CODES)[number];

/** Ҳадди хатарҳо дар баста (`MAX_REVIEW_RISKS`) — ҳуҷҷати ҶАЛАСА, на реестр. */
export const EXECUTIVE_REVIEW_MAX_RISKS = 25;

/** Як банди ҷамъбасти ҚОИДАВӢ. */
export interface ExecutiveReviewSummaryItem {
  code: ExecutiveReviewSummaryCode | (string & {});
  severity: string;
  /** `executive.review.<code>` — калиди i18n. */
  reason_key: string;
  /** Рақами ВОРИДӢ, ки қоидаро ба кор андохт. */
  value: number;
  threshold: number;
}

/** Рақамҳои воридии ҲАМАИ қоидаҳо — ҳатто онҳое, ки кор накарданд. */
export interface ExecutiveReviewSummaryInputs {
  critical: number;
  at_risk: number;
  projects_at_risk: number;
  delayed_projects: number;
  defects_critical_open: number;
  receivables_overdue_items: number;
}

export interface ExecutiveReviewOverview {
  projects: number;
  /** Ҳамаи чор калид ҳамеша ҳастанд (`health_counts`). */
  health: Record<HealthStatus, number>;
  totals: ExecutiveTotals;
  last_refreshed: ISODate | null;
}

export interface ExecutiveReviewProjectHealth {
  project_id: UUID;
  project_code: string;
  project_name: string;
  health: ExecutiveProjectHealth;
}

export interface ExecutiveReviewPortfolioHealth {
  projects: ExecutiveReviewProjectHealth[];
}

/** Сатри хатар дар баста — БЕ соҳиб (ном PII аст, §106). */
export interface ExecutiveReviewRisk {
  /** Сатри холӣ = хатари сатҳи ШИРКАТ (`project IS NULL`). */
  project_code: string;
  category: string;
  title: string;
  probability: number;
  impact: number;
  exposure: number;
  level: string;
  status: string;
  source: string;
  identified_at: ISODate | null;
  review_date: ISODate | null;
  due_date: ISODate | null;
  visibility: string;
}

export interface ExecutiveReviewRisksAndActions {
  action_required: ExecutiveActionItem[];
  risks: ExecutiveReviewRisk[];
}

/**
 * Бахшҳои баста.
 *
 * Ҳафт бахши ба иҷозат вобаста `null` мешаванд; `overview`,
 * `portfolio_health` ва `risks_and_actions` ҳамеша ҳастанд (онҳо
 * `executive.view`-ро талаб мекунанд, ки худи роҳ аллакай санҷидааст).
 */
export interface ExecutiveReviewSections {
  overview: ExecutiveReviewOverview;
  portfolio_health: ExecutiveReviewPortfolioHealth;
  financial: ExecutiveFinanceSection | null;
  sales: ExecutiveSalesSection | null;
  delivery: ExecutiveConstructionSection | null;
  quality: ExecutiveQualitySection | null;
  supply_chain: ExecutiveProcurementSection | null;
  people: ExecutiveWorkforceSection | null;
  risks_and_actions: ExecutiveReviewRisksAndActions;
}

export interface ExecutiveReview {
  generated_at: ISODateTime;
  period: ExecutivePeriodEcho;
  /** Тартиби ЧОП — UI ҳамонро мегирад, на рӯйхати собити худро. */
  sections_order: ExecutiveReviewSection[];
  summary: ExecutiveReviewSummaryItem[];
  summary_inputs: ExecutiveReviewSummaryInputs;
  sections: ExecutiveReviewSections;
}
