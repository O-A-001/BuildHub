// API-и буҷети лоиҳа (Phase 7.2) — `budgets/` ва `budget-lines/`.

import type {
  BudgetImportBody,
  BudgetImportReport,
  BudgetLine,
  BudgetLineCreateBody,
  BudgetLineFilters,
  BudgetLineUpdateBody,
  BudgetSnapshot,
  FinanceReasonRequiredBody,
  FinanceTransitionBody,
  Paginated,
  ProjectBudget,
  ProjectBudgetCreateBody,
  ProjectBudgetFilters,
  ProjectBudgetUpdateBody,
  UUID,
} from "@buildhub/types";
import { FINANCE_ROOT, type FinanceHttp } from "./http";

const BUDGETS = `${FINANCE_ROOT}budgets/`;
const BUDGET_LINES = `${FINANCE_ROOT}budget-lines/`;

export function createProjectBudgetsApi(http: FinanceHttp) {
  return {
    list(params?: ProjectBudgetFilters): Promise<Paginated<ProjectBudget>> {
      return http.getList<ProjectBudget>(BUDGETS, { ...params });
    },

    get(id: UUID): Promise<ProjectBudget> {
      return http.get<ProjectBudget>(`${BUDGETS}${id}/`);
    },

    /** Буҷети нав ҳамеша `draft` v1 аст — `status`/`version` дода намешаванд. */
    create(body: ProjectBudgetCreateBody): Promise<ProjectBudget> {
      return http.post<ProjectBudget>(BUDGETS, body);
    },

    /** Танҳо майдонҳои тавсифӣ; ҷамъҳо ҳеҷ гоҳ аз клиент қабул намешаванд. */
    update(
      id: UUID,
      body: ProjectBudgetUpdateBody,
      expectedVersion: number
    ): Promise<ProjectBudget> {
      return http.patch<ProjectBudget>(
        `${BUDGETS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    submit(
      id: UUID,
      body: FinanceTransitionBody,
      expectedVersion: number
    ): Promise<ProjectBudget> {
      return http.post<ProjectBudget>(
        `${BUDGETS}${id}/submit/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * Тасдиқ — snapshot-и тағйирнопазир месозад ва версияи қаблиро
     * `superseded` мекунад дар ҲАМОН транзаксия (вагарна инварианти «як
     * буҷети тасдиқшуда» 409 `budget_version_conflict` медиҳад).
     */
    approve(
      id: UUID,
      body: FinanceTransitionBody,
      expectedVersion: number
    ): Promise<ProjectBudget> {
      return http.post<ProjectBudget>(
        `${BUDGETS}${id}/approve/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Сабаб ҲАТМӢ: «рад бе сабаб» ба муаллиф ҳеҷ чиз намегӯяд. */
    reject(
      id: UUID,
      body: FinanceReasonRequiredBody,
      expectedVersion: number
    ): Promise<ProjectBudget> {
      return http.post<ProjectBudget>(
        `${BUDGETS}${id}/reject/`,
        http.withVersion(body, expectedVersion)
      );
    },

    cancel(
      id: UUID,
      body: FinanceTransitionBody,
      expectedVersion: number
    ): Promise<ProjectBudget> {
      return http.post<ProjectBudget>(
        `${BUDGETS}${id}/cancel/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * ЯГОНА роҳи ислоҳи буҷети тасдиқшуда: версияи `v+1`-и `draft`.
     *
     * Ҷавоб буҷети НАВ аст, на ҳамин — UI бояд ба ID-и нав гузарад.
     */
    createRevision(
      id: UUID,
      body: FinanceTransitionBody,
      expectedVersion: number
    ): Promise<ProjectBudget> {
      return http.post<ProjectBudget>(
        `${BUDGETS}${id}/create-revision/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Танҳо ТАҲЛИЛ — ҳеҷ сатр навишта намешавад (`committed: false`). */
    importPreview(
      id: UUID,
      body: BudgetImportBody,
      expectedVersion: number
    ): Promise<BudgetImportReport> {
      return http.post<BudgetImportReport>(
        `${BUDGETS}${id}/import-preview/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * Импорти воқеӣ. Агар ақаллан як сатр хато дошта бошад, ҲЕҶ сатр сохта
     * намешавад (422) — импорти нимкора буҷети «на кӯҳна, на нав» медод.
     *
     * `row_version`-и сарлавҳа пас аз импорт МЕБАЛАНДАД: такрори тасодуфии
     * ҳамон дархост 409 мегирад, на сатрҳои дукарата.
     */
    importCommit(
      id: UUID,
      body: BudgetImportBody,
      expectedVersion: number
    ): Promise<BudgetImportReport> {
      return http.post<BudgetImportReport>(
        `${BUDGETS}${id}/import-commit/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Нусхаҳои яхзадаи ин буҷет — навтарин аввал, БЕ саҳифабандӣ. */
    snapshots(id: UUID): Promise<BudgetSnapshot[]> {
      return http.get<BudgetSnapshot[]>(`${BUDGETS}${id}/snapshot/`);
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${BUDGETS}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createBudgetLinesApi(http: FinanceHttp) {
  return {
    list(params?: BudgetLineFilters): Promise<Paginated<BudgetLine>> {
      return http.getList<BudgetLine>(BUDGET_LINES, { ...params });
    },

    get(id: UUID): Promise<BudgetLine> {
      return http.get<BudgetLine>(`${BUDGET_LINES}${id}/`);
    },

    /**
     * Сохтани сатр `expected_version` НАМЕХОҲАД.
     *
     * 【ЧАРО】 `BudgetLineViewSet.create` онро умуман намехонад: сатри НАВ
     * версияи худро надорад, ва сарлавҳа дар ҳамон транзаксия қулф мешавад
     * (`locked_budget`) ва ҷамъаш аз нав ҳисоб мегардад. Илова кардани
     * version-и қалбакӣ ин ҷо ба клиент дурӯғ мегуфт, ки навишт ҳимоя
     * шудааст. Дар `update`/`remove` бошад version-и ХУДИ САТР ҳатмист.
     */
    create(body: BudgetLineCreateBody): Promise<BudgetLine> {
      return http.post<BudgetLine>(BUDGET_LINES, body);
    },

    update(
      id: UUID,
      body: BudgetLineUpdateBody,
      expectedVersion: number
    ): Promise<BudgetLine> {
      return http.patch<BudgetLine>(
        `${BUDGET_LINES}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${BUDGET_LINES}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export type ProjectBudgetsApi = ReturnType<typeof createProjectBudgetsApi>;
export type BudgetLinesApi = ReturnType<typeof createBudgetLinesApi>;
