// API-и шартномаи лоиҳа ва ledger-и ӯҳдадорӣ (Phase 7.4) — `contracts/`,
// `contract-lines/`, `contract-revisions/`, `contract-milestones/`,
// `commitments/`.

import type {
  Commitment,
  CommitmentFilters,
  CommitmentReleaseBody,
  ContractMilestone,
  ContractMilestoneCreateBody,
  ContractMilestoneFilters,
  ContractMilestoneUpdateBody,
  ContractReviseBody,
  ContractReviseResult,
  ContractRevision,
  ContractRevisionCreateBody,
  ContractRevisionFilters,
  ContractSummary,
  FinanceTransitionBody,
  Paginated,
  ProjectContract,
  ProjectContractCreateBody,
  ProjectContractFilters,
  ProjectContractLine,
  ProjectContractLineCreateBody,
  ProjectContractLineFilters,
  ProjectContractLineUpdateBody,
  ProjectContractUpdateBody,
  UUID,
} from "@buildhub/types";
import { FINANCE_ROOT, type FinanceHttp } from "./http";

const CONTRACTS = `${FINANCE_ROOT}contracts/`;
const CONTRACT_LINES = `${FINANCE_ROOT}contract-lines/`;
const REVISIONS = `${FINANCE_ROOT}contract-revisions/`;
const MILESTONES = `${FINANCE_ROOT}contract-milestones/`;
const COMMITMENTS = `${FINANCE_ROOT}commitments/`;

export function createProjectContractsApi(http: FinanceHttp) {
  return {
    list(params?: ProjectContractFilters): Promise<Paginated<ProjectContract>> {
      return http.getList<ProjectContract>(CONTRACTS, { ...params });
    },

    get(id: UUID): Promise<ProjectContract> {
      return http.get<ProjectContract>(`${CONTRACTS}${id}/`);
    },

    /** Ҳолати шартномаи нав ҲАМЕША `draft`; `number` аз сервер. */
    create(body: ProjectContractCreateBody): Promise<ProjectContract> {
      return http.post<ProjectContract>(CONTRACTS, body);
    },

    /** ТАНҲО дар `draft`; пас аз тасдиқ маблағ бо `revise` иваз мешавад. */
    update(
      id: UUID,
      body: ProjectContractUpdateBody,
      expectedVersion: number
    ): Promise<ProjectContract> {
      return http.patch<ProjectContract>(
        `${CONTRACTS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    submit(
      id: UUID,
      body: FinanceTransitionBody,
      expectedVersion: number
    ): Promise<ProjectContract> {
      return http.post<ProjectContract>(
        `${CONTRACTS}${id}/submit/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Тасдиқ `Commitment`-и манбаи `contract`-ро месозад (ЯК бор). */
    approve(
      id: UUID,
      body: FinanceTransitionBody,
      expectedVersion: number
    ): Promise<ProjectContract> {
      return http.post<ProjectContract>(
        `${CONTRACTS}${id}/approve/`,
        http.withVersion(body, expectedVersion)
      );
    },

    activate(
      id: UUID,
      body: FinanceTransitionBody,
      expectedVersion: number
    ): Promise<ProjectContract> {
      return http.post<ProjectContract>(
        `${CONTRACTS}${id}/activate/`,
        http.withVersion(body, expectedVersion)
      );
    },

    suspend(
      id: UUID,
      body: FinanceTransitionBody,
      expectedVersion: number
    ): Promise<ProjectContract> {
      return http.post<ProjectContract>(
        `${CONTRACTS}${id}/suspend/`,
        http.withVersion(body, expectedVersion)
      );
    },

    complete(
      id: UUID,
      body: FinanceTransitionBody,
      expectedVersion: number
    ): Promise<ProjectContract> {
      return http.post<ProjectContract>(
        `${CONTRACTS}${id}/complete/`,
        http.withVersion(body, expectedVersion)
      );
    },

    terminate(
      id: UUID,
      body: FinanceTransitionBody,
      expectedVersion: number
    ): Promise<ProjectContract> {
      return http.post<ProjectContract>(
        `${CONTRACTS}${id}/terminate/`,
        http.withVersion(body, expectedVersion)
      );
    },

    cancel(
      id: UUID,
      body: FinanceTransitionBody,
      expectedVersion: number
    ): Promise<ProjectContract> {
      return http.post<ProjectContract>(
        `${CONTRACTS}${id}/cancel/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * ЯГОНА роҳи тағйири маблағи шартномаи тасдиқшуда.
     *
     * Ҷавоб ҲАМ сабти revision, ҲАМ шартномаи навшударо дорад — вагарна UI
     * маҷбур мешуд дархости дуюм кунад ва то он лаҳза `current_value`-и
     * кӯҳнаро нишон медод.
     */
    revise(
      id: UUID,
      body: ContractReviseBody,
      expectedVersion: number
    ): Promise<ContractReviseResult> {
      return http.post<ContractReviseResult>(
        `${CONTRACTS}${id}/revise/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Ҷамъи сатрҳо/марҳилаҳо ва ӯҳдадории КУШОДА — ҳамааш аз СЕРВЕР. */
    summary(id: UUID): Promise<ContractSummary> {
      return http.get<ContractSummary>(`${CONTRACTS}${id}/summary/`);
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${CONTRACTS}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createProjectContractLinesApi(http: FinanceHttp) {
  return {
    list(params?: ProjectContractLineFilters): Promise<Paginated<ProjectContractLine>> {
      return http.getList<ProjectContractLine>(CONTRACT_LINES, { ...params });
    },

    get(id: UUID): Promise<ProjectContractLine> {
      return http.get<ProjectContractLine>(`${CONTRACT_LINES}${id}/`);
    },

    /** `amount` НЕСТ — сервер онро аз `(quantity ё 1) × unit_rate` мебарорад. */
    create(body: ProjectContractLineCreateBody): Promise<ProjectContractLine> {
      return http.post<ProjectContractLine>(CONTRACT_LINES, body);
    },

    update(
      id: UUID,
      body: ProjectContractLineUpdateBody,
      expectedVersion: number
    ): Promise<ProjectContractLine> {
      return http.patch<ProjectContractLine>(
        `${CONTRACT_LINES}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${CONTRACT_LINES}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createContractRevisionsApi(http: FinanceHttp) {
  return {
    list(params?: ContractRevisionFilters): Promise<Paginated<ContractRevision>> {
      return http.getList<ContractRevision>(REVISIONS, { ...params });
    },

    get(id: UUID): Promise<ContractRevision> {
      return http.get<ContractRevision>(`${REVISIONS}${id}/`);
    },

    /**
     * Ягона `create`-и Phase 7, ки `expected_version` МЕХОҲАД.
     *
     * 【ЧАРО】 `ContractRevisionViewSet.create` онро аз БАДАН мехонад ва бо он
     * ШАРТНОМАро қулф мекунад (`locked_contract`) — сатри нави revision
     * версияи худро надорад, вале ҳуҷҷати волид дорад. Бе он ду revision-и
     * ҳамзамон ду тағйири маблағро ба ҳамон `current_value` мезаданд.
     *
     * PATCH/DELETE НЕСТ: revision сабти ТАҒЙИРНОПАЗИРи таърих аст.
     */
    create(body: ContractRevisionCreateBody, expectedVersion: number): Promise<ContractRevision> {
      return http.post<ContractRevision>(REVISIONS, http.withVersion(body, expectedVersion));
    },
  };
}

export function createContractMilestonesApi(http: FinanceHttp) {
  return {
    list(params?: ContractMilestoneFilters): Promise<Paginated<ContractMilestone>> {
      return http.getList<ContractMilestone>(MILESTONES, { ...params });
    },

    get(id: UUID): Promise<ContractMilestone> {
      return http.get<ContractMilestone>(`${MILESTONES}${id}/`);
    },

    /** Ҳолати марҳилаи нав ҳамеша `pending`. */
    create(body: ContractMilestoneCreateBody): Promise<ContractMilestone> {
      return http.post<ContractMilestone>(MILESTONES, body);
    },

    /**
     * `status` ин ҷо ҳаст, вале аз матритсаи гузариши service мегузарад:
     * `paid` -> `pending` рад мешавад. Гузаришро ҳеҷ гоҳ дар frontend ҳисоб
     * накунед.
     */
    update(
      id: UUID,
      body: ContractMilestoneUpdateBody,
      expectedVersion: number
    ): Promise<ContractMilestone> {
      return http.patch<ContractMilestone>(
        `${MILESTONES}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${MILESTONES}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createCommitmentsApi(http: FinanceHttp) {
  return {
    list(params?: CommitmentFilters): Promise<Paginated<Commitment>> {
      return http.getList<Commitment>(COMMITMENTS, { ...params });
    },

    get(id: UUID): Promise<Commitment> {
      return http.get<Commitment>(`${COMMITMENTS}${id}/`);
    },

    /**
     * Озодкунии қисмӣ ё пурра. Сохтани мустақими ӯҳдадорӣ ВУҶУД НАДОРАД:
     * сатр танҳо аз манбаи худ (PO/шартнома/CO) таваллуд мешавад — вагарна
     * ledger аз ҳуҷҷатҳои воқеӣ ҷудо мешуд.
     */
    release(
      id: UUID,
      body: CommitmentReleaseBody,
      expectedVersion: number
    ): Promise<Commitment> {
      return http.post<Commitment>(
        `${COMMITMENTS}${id}/release/`,
        http.withVersion(body, expectedVersion)
      );
    },
  };
}

export type ProjectContractsApi = ReturnType<typeof createProjectContractsApi>;
export type ProjectContractLinesApi = ReturnType<typeof createProjectContractLinesApi>;
export type ContractRevisionsApi = ReturnType<typeof createContractRevisionsApi>;
export type ContractMilestonesApi = ReturnType<typeof createContractMilestonesApi>;
export type CommitmentsApi = ReturnType<typeof createCommitmentsApi>;
