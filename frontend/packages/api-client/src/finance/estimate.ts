// API-и смета ва BOQ (Phase 7.3) — `estimates/`, `estimate-sections/`,
// `estimate-items/`.

import type {
  Estimate,
  EstimateBudgetDraftBody,
  EstimateComparison,
  EstimateCreateBody,
  EstimateFilters,
  EstimateItem,
  EstimateItemCreateBody,
  EstimateItemFilters,
  EstimateItemUpdateBody,
  EstimateSection,
  EstimateSectionFilters,
  EstimateSectionWriteBody,
  EstimateUpdateBody,
  FinanceReasonRequiredBody,
  FinanceTransitionBody,
  Paginated,
  ProjectBudget,
  UUID,
} from "@buildhub/types";
import { FINANCE_ROOT, type FinanceHttp } from "./http";

const ESTIMATES = `${FINANCE_ROOT}estimates/`;
const SECTIONS = `${FINANCE_ROOT}estimate-sections/`;
const ITEMS = `${FINANCE_ROOT}estimate-items/`;

export function createEstimatesApi(http: FinanceHttp) {
  return {
    list(params?: EstimateFilters): Promise<Paginated<Estimate>> {
      return http.getList<Estimate>(ESTIMATES, { ...params });
    },

    get(id: UUID): Promise<Estimate> {
      return http.get<Estimate>(`${ESTIMATES}${id}/`);
    },

    /** `kind` смета ё BOQ-ро муайян мекунад — як меъморӣ, ду мақсад. */
    create(body: EstimateCreateBody): Promise<Estimate> {
      return http.post<Estimate>(ESTIMATES, body);
    },

    update(id: UUID, body: EstimateUpdateBody, expectedVersion: number): Promise<Estimate> {
      return http.patch<Estimate>(`${ESTIMATES}${id}/`, http.withVersion(body, expectedVersion));
    },

    submit(id: UUID, body: FinanceTransitionBody, expectedVersion: number): Promise<Estimate> {
      return http.post<Estimate>(
        `${ESTIMATES}${id}/submit/`,
        http.withVersion(body, expectedVersion)
      );
    },

    approve(id: UUID, body: FinanceTransitionBody, expectedVersion: number): Promise<Estimate> {
      return http.post<Estimate>(
        `${ESTIMATES}${id}/approve/`,
        http.withVersion(body, expectedVersion)
      );
    },

    reject(
      id: UUID,
      body: FinanceReasonRequiredBody,
      expectedVersion: number
    ): Promise<Estimate> {
      return http.post<Estimate>(
        `${ESTIMATES}${id}/reject/`,
        http.withVersion(body, expectedVersion)
      );
    },

    cancel(id: UUID, body: FinanceTransitionBody, expectedVersion: number): Promise<Estimate> {
      return http.post<Estimate>(
        `${ESTIMATES}${id}/cancel/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * Тафовути ду версия аз рӯи `cost_code`.
     *
     * `GET` аст ва ҳеҷ чиз наменависад; ҳарду смета бояд ба ҲАМОН лоиҳа
     * тааллуқ дошта бошанд — вагарна 422 (муқоисаи ду лоиҳа рақами бемаъно).
     */
    compare(id: UUID, other: UUID): Promise<EstimateComparison> {
      return http.get<EstimateComparison>(`${ESTIMATES}${id}/compare/`, { other });
    },

    /**
     * Аз смета буҷети `draft` месозад — ҲЕҶ ГОҲ `approved`.
     *
     * Ҷавоб ҲУҶҶАТИ ДИГАР аст (`ProjectBudget`): UI бояд ба саҳифаи буҷет
     * гузарад, на сметаро аз нав бор кунад.
     */
    createBudgetDraft(
      id: UUID,
      body: EstimateBudgetDraftBody,
      expectedVersion: number
    ): Promise<ProjectBudget> {
      return http.post<ProjectBudget>(
        `${ESTIMATES}${id}/create-budget-draft/`,
        http.withVersion(body, expectedVersion)
      );
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${ESTIMATES}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createEstimateSectionsApi(http: FinanceHttp) {
  return {
    list(params?: EstimateSectionFilters): Promise<Paginated<EstimateSection>> {
      return http.getList<EstimateSection>(SECTIONS, { ...params });
    },

    get(id: UUID): Promise<EstimateSection> {
      return http.get<EstimateSection>(`${SECTIONS}${id}/`);
    },

    /** Сохтан version намехоҳад — сметаи волид дар транзаксия қулф мешавад. */
    create(body: EstimateSectionWriteBody & { estimate: UUID }): Promise<EstimateSection> {
      return http.post<EstimateSection>(SECTIONS, body);
    },

    update(
      id: UUID,
      body: EstimateSectionWriteBody,
      expectedVersion: number
    ): Promise<EstimateSection> {
      return http.patch<EstimateSection>(
        `${SECTIONS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${SECTIONS}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createEstimateItemsApi(http: FinanceHttp) {
  return {
    list(params?: EstimateItemFilters): Promise<Paginated<EstimateItem>> {
      return http.getList<EstimateItem>(ITEMS, { ...params });
    },

    get(id: UUID): Promise<EstimateItem> {
      return http.get<EstimateItem>(`${ITEMS}${id}/`);
    },

    /** `amount` ихтиёрист ва танҳо барои САНҶИШ — сервер онро худаш мебарорад. */
    create(body: EstimateItemCreateBody): Promise<EstimateItem> {
      return http.post<EstimateItem>(ITEMS, body);
    },

    update(
      id: UUID,
      body: EstimateItemUpdateBody,
      expectedVersion: number
    ): Promise<EstimateItem> {
      return http.patch<EstimateItem>(`${ITEMS}${id}/`, http.withVersion(body, expectedVersion));
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${ITEMS}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export type EstimatesApi = ReturnType<typeof createEstimatesApi>;
export type EstimateSectionsApi = ReturnType<typeof createEstimateSectionsApi>;
export type EstimateItemsApi = ReturnType<typeof createEstimateItemsApi>;
