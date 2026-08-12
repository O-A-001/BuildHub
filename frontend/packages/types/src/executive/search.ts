// Ҷустуҷӯи умумии Маркази назорат (Phase 10.9 — §87, §135).
//
// Сарчашма: `backend/apps/executive/services_search.py`.
//
// *** ТАРТИБ: АВВАЛ АВТОРИЗАТСИЯ, БАЪД ПУРСИШ ***
// Навъе, ки корбар иҷозати онро надорад, УМУМАН пурсида намешавад ва дар
// `types`/`counts`-и ҷавоб КАЛИД надорад — на `0`. Сифр «ёфт нашуд» хонда
// мешавад ва ин дурӯғ аст. UI бояд рӯи `response.types` гардад, на рӯи
// рӯйхати собити поён.
//
// *** ҲЕҶ PII ДАР ПОРЧАИ НАТИҶА (§135) ***
// `label`/`sublabel` танҳо ном ва рақами ҳуҷҷат мебошанд. Телефон, email ва
// суроға на дар майдонҳои ҷустуҷӯ ҳастанд ва на дар ҷавоб.

/** Навъҳои натиҷа — калидҳои `services_search.TYPE_PERMISSIONS`. */
export const EXECUTIVE_SEARCH_TYPES = [
  "project",
  "customer",
  "unit",
  "supplier",
  "worker",
  "contract",
  "po",
  "invoice",
  "risk",
] as const;

export type ExecutiveSearchType = (typeof EXECUTIVE_SEARCH_TYPES)[number];

/**
 * Навъ -> иҷозати ХУДИ ДОМЕН (`TYPE_PERMISSIONS`).
 *
 * `executive.view` кофӣ НЕСТ: он дари худи Марказ аст ва ҳеҷ гоҳ ҷои иҷозати
 * домениро намегирад (§107). Истиснои ягона `risk` аст — феҳристи хатар моли
 * ҳамин модул мебошад.
 */
export const EXECUTIVE_SEARCH_TYPE_PERMISSIONS: Readonly<
  Record<ExecutiveSearchType, string>
> = {
  project: "project.view",
  customer: "customers.view",
  unit: "unit.view",
  supplier: "procurement.view",
  worker: "workforce.view",
  contract: "finance.view",
  po: "procurement.view",
  invoice: "finance.view",
  risk: "executive.view",
};

/** Ҳадди натиҷа барои ҲАР навъ (`PER_TYPE_LIMIT`). */
export const EXECUTIVE_SEARCH_PER_TYPE_LIMIT = 5;

/** Ҳадди УМУМӢ (`TOTAL_LIMIT`). */
export const EXECUTIVE_SEARCH_TOTAL_LIMIT = 50;

/** Дарозии матн (`MIN_TERM_LENGTH`/`MAX_TERM_LENGTH`); берун аз он → 400. */
export const EXECUTIVE_SEARCH_MIN_TERM_LENGTH = 2;
export const EXECUTIVE_SEARCH_MAX_TERM_LENGTH = 128;

/** Як натиҷа — шакли ЯГОНАи ҳамаи навъҳо (`_item`). */
export interface ExecutiveSearchResult {
  type: ExecutiveSearchType | (string & {});
  id: string;
  label: string;
  sublabel: string;
  /**
   * Роҳи ТАЙЁРи frontend (`SEARCH_URL_TEMPLATES`). Сатри холӣ = навъи бе
   * қолиб — UI бояд банди бе истинодро нишон диҳад, на роҳи тахминӣ (§132).
   */
  url: string;
}

/**
 * Ҷавоби `GET /executive/search/`.
 *
 * `ExecutiveEnvelope` НАДОРАД: ҷустуҷӯ ҳисоботи давра нест ва backend ба он
 * `generated_at`/`period` намегузорад.
 */
export interface ExecutiveSearchResponse {
  query: string;
  /** ТАНҲО навъҳои иҷозатдодашуда — рӯйхати воқеии дархост. */
  types: ExecutiveSearchType[];
  count: number;
  /** `true` = ҳадди умумӣ ба охир расид; рӯйхат пурра НЕСТ. */
  truncated: boolean;
  /** Навъи манъшуда УМУМАН калид надорад (на `0`). */
  counts: Partial<Record<ExecutiveSearchType, number>>;
  results: ExecutiveSearchResult[];
}

export interface ExecutiveSearchParams {
  /** 2..128 аломат, вагарна 400. */
  q: string;
  /** Навъҳо бо вергул; холӣ = ҳама. Навъи ношинос → 400. */
  types?: string;
  limit?: number;
}
