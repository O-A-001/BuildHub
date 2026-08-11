// Ёварони тестҳои феҳристи ХАВФ (Phase 10.5).
//
// Дарзи иваз ТАНҲО ШАБАКА аст: `createExecutiveApi` коди МАҲСУЛОТ аст ва ҳар
// даъвати саҳифа роҳи ВОҚЕИРО сабт мекунад (ниг. `overview/__tests__/
// _support.ts`). Роҳҳои поён аз ҳамон клиент сохта мешаванд — агар касе роҳро
// дар `api-client` иваз кунад, тест роҳи бе коркард мегирад ва месӯзад.

import type { ExecutiveRisk, ExecutiveRiskCategory, ExecutiveRiskMatrix } from "@buildhub/types";

export {
  apiError,
  makeExecutiveClient,
  paginated,
  type RecordedRequest,
  type RouteHandler,
  type TestExecutiveHttp,
} from "../../overview/__tests__/_support";

const ROOT = "/executive/";

export const RISK_ROUTES = {
  categories: `${ROOT}risk-categories/`,
  risks: `${ROOT}risks/`,
  risk: (id: string) => `${ROOT}risks/${id}/`,
  assess: (id: string) => `${ROOT}risks/${id}/assess/`,
  transition: (id: string) => `${ROOT}risks/${id}/transition/`,
  mitigations: (id: string) => `${ROOT}risks/${id}/mitigations/`,
  mitigation: (id: string, mitigationId: string) =>
    `${ROOT}risks/${id}/mitigations/${mitigationId}/`,
  reviews: (id: string) => `${ROOT}risks/${id}/reviews/`,
  assessments: (id: string) => `${ROOT}risks/${id}/assessments/`,
  history: (id: string) => `${ROOT}risks/${id}/history/`,
  suggest: `${ROOT}risks/suggest/`,
  matrix: `${ROOT}risk-matrix/`,
} as const;

export function makeRiskCategory(
  overrides: Partial<ExecutiveRiskCategory> = {}
): ExecutiveRiskCategory {
  return {
    id: "cat-1",
    code: "schedule",
    name: "Ҷадвал",
    sort_order: 0,
    is_system: true,
    is_active: true,
    row_version: 1,
    created_at: "2026-08-01T10:00:00Z",
    updated_at: "2026-08-01T10:00:00Z",
    ...overrides,
  };
}

export function makeRisk(overrides: Partial<ExecutiveRisk> = {}): ExecutiveRisk {
  return {
    id: "risk-1",
    project: "prj-1",
    portfolio: null,
    title: "Таъхири бетонрезӣ",
    description: "Мошини бетон дер мерасад",
    category: "cat-1",
    category_code: "schedule",
    probability: 4,
    impact: 5,
    // СЕРВЕРӢ: 4 × 5 = 20 -> `critical`.
    exposure: 20,
    level: "critical",
    status: "mitigating",
    owner: null,
    identified_at: "2026-08-01",
    review_date: null,
    due_date: "2026-08-20",
    source: "manual",
    rule_code: "",
    visibility: "normal",
    closed_at: null,
    close_reason: "",
    open_mitigations: 2,
    row_version: 3,
    created_at: "2026-08-01T10:00:00Z",
    updated_at: "2026-08-02T10:00:00Z",
    ...overrides,
  };
}

/**
 * Матритсаи ПУРРА — ҳамеша 25 хона, ҳатто холӣ.
 *
 * Backend маҳз ҳаминро кафолат медиҳад (`services_risk.risk_matrix`), ва
 * фабрикаи тест набояд аз он осонтар бошад: акси ҳол тести «25 хона» ба
 * маълумоти сунъӣ такя мекард.
 */
export function makeRiskMatrix(
  counts: Readonly<Record<string, number>> = { "4-5": 2 }
): ExecutiveRiskMatrix {
  const cells: ExecutiveRiskMatrix["cells"] = [];
  const levels = { low: 0, medium: 0, high: 0, critical: 0 };
  let total = 0;

  for (let impact = 5; impact >= 1; impact -= 1) {
    for (let probability = 1; probability <= 5; probability += 1) {
      const exposure = probability * impact;
      const level =
        exposure <= 4 ? "low" : exposure <= 9 ? "medium" : exposure <= 15 ? "high" : "critical";
      const count = counts[`${probability}-${impact}`] ?? 0;
      total += count;
      levels[level] += count;
      cells.push({
        probability,
        impact,
        exposure,
        level,
        count,
        risk_ids: count === 0 ? [] : ["risk-1"],
      });
    }
  }

  return { size: 5, total, levels, cells };
}
