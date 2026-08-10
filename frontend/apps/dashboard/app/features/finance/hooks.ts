"use client";

// Хониши маълумоти молия — бастани `client.finance.*` ба hook-ҳои муштараки
// модул. Ҳеҷ саҳифа `fetch`-и хом намефиристад; ҳимояи ҷавоби кӯҳна ва
// бекоркунӣ аз `useFinanceQuery` ройгон меояд.
//
// ҚОИДАИ `enabled`: дархост танҳо вақте меравад, ки ID лозимӣ маълум бошад.
// ҚОИДАИ `keepPreviousData`: ҷадвал `true`, тафсилот `false`.

import { useCallback } from "react";
import { useAuth } from "@buildhub/auth";
import {
  BUDGET_LINE_SOURCES,
  BUDGET_STATUSES,
  COST_CENTER_KINDS,
  ESTIMATE_STATUSES,
  FINANCIAL_PERIOD_STATUSES,
  type BudgetLine,
  type BudgetLineFilters,
  type BudgetSnapshot,
  type CostCategory,
  type CostCenter,
  type CostCenterFilters,
  type CostCode,
  type CostCodeFilters,
  type CostCodeTreeNode,
  type Estimate,
  type EstimateComparison,
  type EstimateFilters,
  type EstimateKind,
  type FinancePortfolioAnalytics,
  type FinanceProjectAnalytics,
  type FinanceSettings,
  type FinancialPeriod,
  type FinancialPeriodFilters,
  type Paginated,
  type ProjectBudget,
} from "@buildhub/types";
import {
  useFinanceList,
  useFinanceQuery,
  type FinanceListState,
  type FinanceQueryState,
} from "./shared";
import {
  BUDGET_LINE_FILTER_DEFAULTS,
  COST_CENTER_FILTER_DEFAULTS,
  COST_CODE_FILTER_DEFAULTS,
  ESTIMATE_FILTER_DEFAULTS,
  PERIOD_FILTER_DEFAULTS,
  pickBoolean,
  pickEnum,
  pickId,
  pickPositiveInt,
  type BudgetLineFilterValues,
  type CostCenterFilterValues,
  type CostCodeFilterValues,
  type EstimateFilterValues,
  type PeriodFilterValues,
} from "./constants";

/**
 * Ҳадди рӯйхатҳои «интихобкунанда» (dropdown, дарахт, гурӯҳбандӣ).
 *
 * Ин ҷадвали корӣ НЕСТ — рӯйхати кӯтоҳест, ки корбар дар як select мебинад.
 * Ҷадвалҳои воқеӣ ҳамеша саҳифабандии СЕРВЕРӢ доранд (`useFinanceList`).
 */
export const OPTIONS_PAGE_SIZE = 200;

// =============================================================================
// 1. Пойдевор (7.1)
// =============================================================================

/** Singleton-и танзимот — `GET finance/settings/` худаш сатрро месозад. */
export function useFinanceSettings(): FinanceQueryState<FinanceSettings> {
  const { client } = useAuth();
  return useFinanceQuery<FinanceSettings>(() => client.finance.settings.get(), { deps: [] });
}

/** Дарахти ПУРРАи кодҳо — БЕ саҳифабандӣ (сохтори иерархӣ бурида маъно надорад). */
export function useCostCodeTree(): FinanceQueryState<CostCodeTreeNode[]> {
  const { client } = useAuth();
  return useFinanceQuery<CostCodeTreeNode[]>(() => client.finance.costCodes.tree(), { deps: [] });
}

export function useCostCodeList(): FinanceListState<CostCode, CostCodeFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: CostCodeFilterValues & { page: number; page_size: number }) => {
      const query: CostCodeFilters = { page: params.page, page_size: params.page_size };
      if (params.search !== "") query.search = params.search;
      const category = pickId(params.category);
      if (category !== undefined) query.category = category;
      const active = pickBoolean(params.is_active);
      if (active !== undefined) query.is_active = active;
      return client.finance.costCodes.list(query);
    },
    [client]
  );
  return useFinanceList<CostCode, CostCodeFilterValues>({
    defaults: COST_CODE_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

/** Категорияҳо барои филтр/форма — рӯйхати кӯтоҳ, бе саҳифабандӣ дар UI. */
export function useCostCategoryOptions(): FinanceQueryState<Paginated<CostCategory>> {
  const { client } = useAuth();
  return useFinanceQuery<Paginated<CostCategory>>(
    () => client.finance.costCategories.list({ page_size: OPTIONS_PAGE_SIZE }),
    { deps: [] }
  );
}

export function useCostCenterList(): FinanceListState<CostCenter, CostCenterFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: CostCenterFilterValues & { page: number; page_size: number }) => {
      const query: CostCenterFilters = { page: params.page, page_size: params.page_size };
      if (params.search !== "") query.search = params.search;
      const kind = pickEnum(params.kind, COST_CENTER_KINDS);
      if (kind !== undefined) query.kind = kind;
      const active = pickBoolean(params.is_active);
      if (active !== undefined) query.is_active = active;
      return client.finance.costCenters.list(query);
    },
    [client]
  );
  return useFinanceList<CostCenter, CostCenterFilterValues>({
    defaults: COST_CENTER_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

export function usePeriodList(): FinanceListState<FinancialPeriod, PeriodFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: PeriodFilterValues & { page: number; page_size: number }) => {
      const query: FinancialPeriodFilters = { page: params.page, page_size: params.page_size };
      const year = pickPositiveInt(params.year);
      if (year !== undefined) query.year = year;
      const status = pickEnum(params.status, FINANCIAL_PERIOD_STATUSES);
      if (status !== undefined) query.status = status;
      return client.finance.periods.list(query);
    },
    [client]
  );
  return useFinanceList<FinancialPeriod, PeriodFilterValues>({
    defaults: PERIOD_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

// =============================================================================
// 2. Ҷамъбасти молиявии лоиҳа (7.9 — analytics)
// =============================================================================
//
// Рӯйхати «лоиҳаҳои молиявӣ» аз `analytics/portfolio/` меояд, на аз реестри
// лоиҳаҳо: маҳз он сатрҳое лозиманд, ки РАҚАМИ молиявӣ доранд, ва ҳамаи ин
// рақамҳо (EAC/VAC/at_risk) аллакай дар сервер ҳисоб шудаанд.

export function usePortfolioAnalytics(): FinanceQueryState<FinancePortfolioAnalytics> {
  const { client } = useAuth();
  return useFinanceQuery<FinancePortfolioAnalytics>(() => client.finance.analytics.portfolio(), {
    deps: [],
  });
}

export function useProjectAnalytics(projectId: string): FinanceQueryState<FinanceProjectAnalytics> {
  const { client } = useAuth();
  return useFinanceQuery<FinanceProjectAnalytics>(
    () => client.finance.analytics.project({ project: projectId }),
    { deps: [projectId], enabled: projectId !== "" }
  );
}

// =============================================================================
// 3. Буҷет (7.2)
// =============================================================================

/**
 * ҲАМАИ версияҳои буҷети як лоиҳа — навтарин аввал.
 *
 * Саҳифабандӣ надорад: як лоиҳа даҳҳо версия дорад, на ҳазорҳо, ва саҳифаи
 * «версияҳо» бояд ҳамаашро дар як ҷадвал нишон диҳад.
 */
export function useProjectBudgets(projectId: string): FinanceQueryState<Paginated<ProjectBudget>> {
  const { client } = useAuth();
  return useFinanceQuery<Paginated<ProjectBudget>>(
    () =>
      client.finance.budgets.list({
        project: projectId,
        page_size: OPTIONS_PAGE_SIZE,
        ordering: "-version",
      }),
    { deps: [projectId], enabled: projectId !== "" }
  );
}

export function useBudget(budgetId: string): FinanceQueryState<ProjectBudget> {
  const { client } = useAuth();
  return useFinanceQuery<ProjectBudget>(() => client.finance.budgets.get(budgetId), {
    deps: [budgetId],
    enabled: budgetId !== "",
  });
}

export function useBudgetSnapshots(budgetId: string): FinanceQueryState<BudgetSnapshot[]> {
  const { client } = useAuth();
  return useFinanceQuery<BudgetSnapshot[]>(() => client.finance.budgets.snapshots(budgetId), {
    deps: [budgetId],
    enabled: budgetId !== "",
  });
}

/** Сатрҳои ЯК буҷет бо филтрҳои URL ва саҳифабандии серверӣ. */
export function useBudgetLineList(
  budgetId: string
): FinanceListState<BudgetLine, BudgetLineFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: BudgetLineFilterValues & { page: number; page_size: number }) => {
      const query: BudgetLineFilters = {
        budget: budgetId,
        page: params.page,
        page_size: params.page_size,
      };
      if (params.search !== "") query.search = params.search;
      const costCode = pickId(params.cost_code);
      if (costCode !== undefined) query.cost_code = costCode;
      const category = pickId(params.category);
      if (category !== undefined) query.category = category;
      const source = pickEnum(params.source, BUDGET_LINE_SOURCES);
      if (source !== undefined) query.source = source;
      return client.finance.budgetLines.list(query);
    },
    [budgetId, client]
  );
  return useFinanceList<BudgetLine, BudgetLineFilterValues>({
    defaults: BUDGET_LINE_FILTER_DEFAULTS,
    fetch: fetchPage,
    enabled: budgetId !== "",
  });
}

/** Сатрҳои версияи муайян барои МУҚОИСА — бе филтр ва бе URL. */
export function useBudgetLinesOf(budgetId: string): FinanceQueryState<Paginated<BudgetLine>> {
  const { client } = useAuth();
  return useFinanceQuery<Paginated<BudgetLine>>(
    () =>
      client.finance.budgetLines.list({
        budget: budgetId,
        page_size: OPTIONS_PAGE_SIZE,
        ordering: "sort_order",
      }),
    { deps: [budgetId], enabled: budgetId !== "" }
  );
}

// =============================================================================
// 4. Смета ва BOQ (7.3)
// =============================================================================

/**
 * Рӯйхати смета/BOQ. `kind` ҲАМЕША ба сервер меравад — саҳифаи `/finance/boq`
 * ва `/finance/estimates` як компонентанд ва фарқи онҳо маҳз ҳамин филтр аст.
 */
export function useEstimateList(
  kind: EstimateKind
): FinanceListState<Estimate, EstimateFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: EstimateFilterValues & { page: number; page_size: number }) => {
      const query: EstimateFilters = {
        kind,
        page: params.page,
        page_size: params.page_size,
      };
      if (params.search !== "") query.search = params.search;
      const status = pickEnum(params.status, ESTIMATE_STATUSES);
      if (status !== undefined) query.status = status;
      const project = pickId(params.project);
      if (project !== undefined) query.project = project;
      return client.finance.estimates.list(query);
    },
    [client, kind]
  );
  return useFinanceList<Estimate, EstimateFilterValues>({
    defaults: ESTIMATE_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

export function useEstimate(estimateId: string): FinanceQueryState<Estimate> {
  const { client } = useAuth();
  return useFinanceQuery<Estimate>(() => client.finance.estimates.get(estimateId), {
    deps: [estimateId],
    enabled: estimateId !== "",
  });
}

/**
 * Версияҳои дигари ҲАМОН лоиҳа барои интихоби «версияи дуюм».
 *
 * Бе `projectId` дархост намеравад: муқоисаи ду лоиҳа дар сервер 422 медиҳад
 * ва интихобкунандаи он гумроҳкунанда мебуд.
 */
export function useEstimateVersionOptions(
  projectId: string,
  kind: EstimateKind
): FinanceQueryState<Paginated<Estimate>> {
  const { client } = useAuth();
  return useFinanceQuery<Paginated<Estimate>>(
    () =>
      client.finance.estimates.list({
        project: projectId,
        kind,
        page_size: OPTIONS_PAGE_SIZE,
        ordering: "-version",
      }),
    { deps: [projectId, kind], enabled: projectId !== "" }
  );
}

/** Тафовути ду версия — ҳисоби СЕРВЕР (`GET estimates/{id}/compare/?other=`). */
export function useEstimateComparison(
  estimateId: string,
  otherId: string
): FinanceQueryState<EstimateComparison> {
  const { client } = useAuth();
  return useFinanceQuery<EstimateComparison>(
    () => client.finance.estimates.compare(estimateId, otherId),
    { deps: [estimateId, otherId], enabled: estimateId !== "" && otherId !== "" }
  );
}

// =============================================================================
// 5. Ёварони дарахт (соф, бе React)
// =============================================================================

/** Як сатри дарахти ҳамворшуда — барои `<select>`-и волидайн. */
export interface FlatCostCode {
  id: string;
  code: string;
  name: string;
  depth: number;
  archived: boolean;
}

/**
 * Дарахтро ба рӯйхати ҳамвор табдил медиҳад (тартиби preorder).
 *
 * `depth` аз худи гиреҳ гирифта мешавад, на аз шумурдани рекурсия: он кэши
 * СЕРВЕР аст ва ягона манбаи ҳақиқат мемонад.
 */
export function flattenCostCodes(nodes: readonly CostCodeTreeNode[]): FlatCostCode[] {
  const out: FlatCostCode[] = [];
  const walk = (list: readonly CostCodeTreeNode[]): void => {
    for (const node of list) {
      out.push({
        id: node.id,
        code: node.code,
        name: node.name,
        depth: node.depth,
        archived: node.archived_at !== null,
      });
      if (node.children.length > 0) walk(node.children);
    }
  };
  walk(nodes);
  return out;
}

/** Ҳамаи наслони як гиреҳ + худи он — барои манъи «кӯчонидан ба худ». */
export function costCodeSubtreeIds(
  nodes: readonly CostCodeTreeNode[],
  rootId: string
): ReadonlySet<string> {
  const collect = (node: CostCodeTreeNode, into: Set<string>): void => {
    into.add(node.id);
    for (const child of node.children) collect(child, into);
  };

  const find = (list: readonly CostCodeTreeNode[]): CostCodeTreeNode | null => {
    for (const node of list) {
      if (node.id === rootId) return node;
      const found = find(node.children);
      if (found !== null) return found;
    }
    return null;
  };

  const root = find(nodes);
  const ids = new Set<string>();
  if (root !== null) collect(root, ids);
  return ids;
}
