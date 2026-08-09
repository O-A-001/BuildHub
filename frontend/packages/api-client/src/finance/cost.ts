// API-и хароҷоти воқеӣ, тақсим ва интиқол (Phase 7.6) —
// `cost-transactions/`, `cost-allocations/`, `cost-transfers/`.

import type {
  CostAllocateBody,
  CostAllocation,
  CostAllocationCreateBody,
  CostAllocationFilters,
  CostAllocationUpdateBody,
  CostReverseBody,
  CostTransfer,
  CostTransferCreateBody,
  CostTransferFilters,
  FinanceTransitionBody,
  Paginated,
  ProjectCostSummary,
  ProjectCostTransaction,
  ProjectCostTransactionCreateBody,
  ProjectCostTransactionFilters,
  ProjectCostTransactionUpdateBody,
  UUID,
} from "@buildhub/types";
import { FINANCE_ROOT, type FinanceHttp } from "./http";

const TRANSACTIONS = `${FINANCE_ROOT}cost-transactions/`;
const ALLOCATIONS = `${FINANCE_ROOT}cost-allocations/`;
const TRANSFERS = `${FINANCE_ROOT}cost-transfers/`;

export function createProjectCostTransactionsApi(http: FinanceHttp) {
  return {
    /** `basis` филтри ҶУДОКУНАНДА аст: ҳар ченак алоҳида хонда мешавад. */
    list(params?: ProjectCostTransactionFilters): Promise<Paginated<ProjectCostTransaction>> {
      return http.getList<ProjectCostTransaction>(TRANSACTIONS, { ...params });
    },

    get(id: UUID): Promise<ProjectCostTransaction> {
      return http.get<ProjectCostTransaction>(`${TRANSACTIONS}${id}/`);
    },

    /**
     * Сабти ДАСТӢ. `basis` ҲАТМӢ аст ва пешфарз НАДОРАД — «ин рақам қарзи
     * эҳтимолист, хароҷоти воқеист ё ҳаракати пул?» саволест, ки танҳо одам
     * ҷавоб медиҳад, ва пешфарзи хомӯш маҳз ҷои пайдоиши ҳисоби дукарата буд.
     */
    create(body: ProjectCostTransactionCreateBody): Promise<ProjectCostTransaction> {
      return http.post<ProjectCostTransaction>(TRANSACTIONS, body);
    },

    /** Таҳрир ТАНҲО дар `pending` — сатри `posted` ҳуҷҷати ledger аст. */
    update(
      id: UUID,
      body: ProjectCostTransactionUpdateBody,
      expectedVersion: number
    ): Promise<ProjectCostTransaction> {
      return http.patch<ProjectCostTransaction>(
        `${TRANSACTIONS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * `pending` -> `posted`. Роҳ `post/` аст (`url_path="post"`), гарчанде
     * методи Python `post_to_ledger` ном дорад.
     */
    post(
      id: UUID,
      body: FinanceTransitionBody,
      expectedVersion: number
    ): Promise<ProjectCostTransaction> {
      return http.post<ProjectCostTransaction>(
        `${TRANSACTIONS}${id}/post/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * Сторно — сатри НАВи МАНФӢ месозад ва аслиро `reversed` мекунад.
     *
     * Ҳарду дар ledger МЕМОНАНД, то ҷуфт маҳз ба сифр афтад: агар ҷамъ танҳо
     * `posted`-ро мегирифт, сторно лоиҳаро «даромаднок» нишон медод.
     * Сабаб ҲАТМӢ.
     */
    reverse(
      id: UUID,
      body: CostReverseBody,
      expectedVersion: number
    ): Promise<ProjectCostTransaction> {
      return http.post<ProjectCostTransaction>(
        `${TRANSACTIONS}${id}/reverse/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * Тақсими яквақтаи чанд сатр дар ЯК транзаксия.
     *
     * ТАНҲО POST: хондан ду роҳи худро дорад — майдони `allocations`-и
     * ҳамин транзаксия ва `cost-allocations/?transaction=`. Ҷавоб худи
     * транзаксияи навшуда аст (бо `allocated_amount`-и нав).
     */
    allocate(
      id: UUID,
      body: CostAllocateBody,
      expectedVersion: number
    ): Promise<ProjectCostTransaction> {
      return http.post<ProjectCostTransaction>(
        `${TRANSACTIONS}${id}/allocations/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * `GET cost-transactions/summary/?project=<id>` — ЧОР ченаки ҶУДО.
     *
     * Роҳи `detail=false` аст, бинобар ин ID дар query меравад, на дар роҳ.
     * Ҷавоб калиди «ҷамъи умумӣ» НАДОРАД — ниг. `ProjectCostSummary`.
     */
    summary(params: { project: UUID }): Promise<ProjectCostSummary> {
      return http.get<ProjectCostSummary>(`${TRANSACTIONS}summary/`, { ...params });
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${TRANSACTIONS}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createCostAllocationsApi(http: FinanceHttp) {
  return {
    list(params?: CostAllocationFilters): Promise<Paginated<CostAllocation>> {
      return http.getList<CostAllocation>(ALLOCATIONS, { ...params });
    },

    get(id: UUID): Promise<CostAllocation> {
      return http.get<CostAllocation>(`${ALLOCATIONS}${id}/`);
    },

    /** `percentage` НЕСТ — фоиз ва маблағ ду ифодаи ҲАМОН рақаманд. */
    create(body: CostAllocationCreateBody): Promise<CostAllocation> {
      return http.post<CostAllocation>(ALLOCATIONS, body);
    },

    update(
      id: UUID,
      body: CostAllocationUpdateBody,
      expectedVersion: number
    ): Promise<CostAllocation> {
      return http.patch<CostAllocation>(
        `${ALLOCATIONS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${ALLOCATIONS}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createCostTransfersApi(http: FinanceHttp) {
  return {
    list(params?: CostTransferFilters): Promise<Paginated<CostTransfer>> {
      return http.getList<CostTransfer>(TRANSFERS, { ...params });
    },

    get(id: UUID): Promise<CostTransfer> {
      return http.get<CostTransfer>(`${TRANSFERS}${id}/`);
    },

    /** `reason` ҲАТМӢ — интиқоли бесабаб маҳз он аст, ки аз аудит пинҳон мешавад. */
    create(body: CostTransferCreateBody): Promise<CostTransfer> {
      return http.post<CostTransfer>(TRANSFERS, body);
    },

    /** Ваколати ҶУДО (`finance.approve_budget`), на `manage_cost`. */
    approve(
      id: UUID,
      body: FinanceTransitionBody,
      expectedVersion: number
    ): Promise<CostTransfer> {
      return http.post<CostTransfer>(
        `${TRANSFERS}${id}/approve/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * ДУ сатри НАВи ledger месозад (`−amount` аз коди кӯҳна, `+amount` ба
     * коди нав); сатри аслӣ ҳеҷ гоҳ даст намехӯрад. Ҷамъи умумии лоиҳа
     * тағйир намеёбад — танҳо тақсим аз рӯи кодҳо дуруст мешавад.
     *
     * PATCH/DELETE НЕСТ: интиқоли нодуруст бо интиқоли БАРЪАКС ислоҳ мешавад.
     */
    apply(
      id: UUID,
      body: FinanceTransitionBody,
      expectedVersion: number
    ): Promise<CostTransfer> {
      return http.post<CostTransfer>(
        `${TRANSFERS}${id}/apply/`,
        http.withVersion(body, expectedVersion)
      );
    },
  };
}

export type ProjectCostTransactionsApi = ReturnType<typeof createProjectCostTransactionsApi>;
export type CostAllocationsApi = ReturnType<typeof createCostAllocationsApi>;
export type CostTransfersApi = ReturnType<typeof createCostTransfersApi>;
