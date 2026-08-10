"use client";

// Хониши маълумоти INSIGHTS-и молия — бастани `client.finance.*` ба hook-ҳои
// муштараки модул. Ҳеҷ саҳифа `fetch`-и хом намефиристад; ҳимояи ҷавоби кӯҳна
// ва бекоркунӣ аз `useFinanceQuery` ройгон меояд.
//
// ҚОИДАИ `enabled`: дархост танҳо вақте меравад, ки ID лозимӣ маълум бошад —
// `analytics/project/` бе `project` 400 медиҳад, на натиҷаи холӣ.
// ҚОИДАИ `keepPreviousData`: ҷадвал `true`, тафсилот `false`.

import { useCallback, useMemo } from "react";
import { useAuth } from "@buildhub/auth";
import type { Paginated } from "@buildhub/types";
import type {
  ChangeOrder,
  ChangeOrderSummary,
  CostTransfer,
  FinanceAlertsResponse,
  FinancePortfolioAnalytics,
  ProjectCashFlowResponse,
  ProjectCostSummary,
  ProjectCostTransaction,
  ProjectForecastDetail,
  ProjectForecastSnapshot,
  FinanceReportCatalog,
} from "@buildhub/types/src/finance";
import {
  useFinanceList,
  useFinanceQuery,
  type FinanceListState,
  type FinanceQueryState,
} from "./shared";
import { useQueryState } from "../../../components/unit/useQueryState";
import {
  ANALYTICS_FILTER_DEFAULTS,
  CHANGE_ORDER_FILTER_DEFAULTS,
  COST_FILTER_DEFAULTS,
  COST_TRANSFER_FILTER_DEFAULTS,
  toQuery,
  type AnalyticsFilterValues,
  type ChangeOrderFilterValues,
  type CostFilterValues,
  type CostTransferFilterValues,
} from "./constants";

// =============================================================================
// 1. Тирезаи таҳлил дар URL
// =============================================================================

export interface AnalyticsFilterState {
  filters: AnalyticsFilterValues;
  setFilters: (patch: Partial<AnalyticsFilterValues>) => void;
  clear: () => void;
  activeCount: number;
  /** Ҳамон филтрҳо, вале БЕ калидҳои холӣ — тайёр барои api-client. */
  query: Record<string, string | number | boolean>;
}

/**
 * Филтрҳои таҳлил дар URL нигоҳ дошта мешаванд.
 *
 * Ин қасдан аст: screenshot-и dashboard бе тирезаи сана пас аз як ҳафта
 * исботнопазир мешавад, ва суроғаи пурра ягона роҳи «ҳамон рақамҳоро ба ман
 * нишон деҳ» мебошад.
 */
export function useAnalyticsFilters(): AnalyticsFilterState {
  const [state, setState] = useQueryState<AnalyticsFilterValues>(ANALYTICS_FILTER_DEFAULTS);

  const setFilters = useCallback(
    (patch: Partial<AnalyticsFilterValues>) => setState(patch),
    [setState]
  );
  const clear = useCallback(() => setState(ANALYTICS_FILTER_DEFAULTS), [setState]);

  const activeCount = useMemo(
    () =>
      (Object.keys(ANALYTICS_FILTER_DEFAULTS) as Array<keyof AnalyticsFilterValues>).filter(
        (key) => state[key] !== ANALYTICS_FILTER_DEFAULTS[key]
      ).length,
    [state]
  );

  const query = useMemo(() => toQuery(state), [state]);

  return { filters: state, setFilters, clear, activeCount, query };
}

// =============================================================================
// 2. Dashboard: портфел ва огоҳиҳо (7.9)
// =============================================================================

/**
 * Сарлавҳаи dashboard — ЯГОНА endpoint-и КЭШШАВАНДА.
 *
 * `data.cached` ошкоро мегӯяд, ки рақамҳо аз кэш омадаанд; саҳифа онро
 * НИШОН МЕДИҲАД, вагарна корбар намедонист, ки рақам то як дақиқа кӯҳна
 * буда метавонад.
 */
export function usePortfolioAnalytics(
  query: Record<string, string | number | boolean>
): FinanceQueryState<FinancePortfolioAnalytics> {
  const { client } = useAuth();
  const key = JSON.stringify(query);
  return useFinanceQuery<FinancePortfolioAnalytics>(
    () => client.finance.analytics.portfolio(query),
    { deps: [key], keepPreviousData: true }
  );
}

/** Ҳамаи нӯҳ навъи огоҳӣ дар ЯК ҷавоб — ҳамон таърифҳое, ки Celery мехонад. */
export function useFinanceAlerts(
  query: Record<string, string | number | boolean>
): FinanceQueryState<FinanceAlertsResponse> {
  const { client } = useAuth();
  const key = JSON.stringify(query);
  return useFinanceQuery<FinanceAlertsResponse>(() => client.finance.analytics.alerts(query), {
    deps: [key],
    keepPreviousData: true,
  });
}

// =============================================================================
// 3. Хароҷоти воқеӣ, тақсим ва интиқол (7.6)
// =============================================================================

/**
 * Рӯйхати транзаксияҳои хароҷот.
 *
 * `basis` ҲАМЕША дар филтрҳо ҳаст ва пешфарзи ошкоро дорад — ниг. шарҳи
 * `COST_BASIS_DEFAULT`. Омехтани се ченак дар як ҷадвал манъ аст.
 */
export function useCostTransactionList(): FinanceListState<
  ProjectCostTransaction,
  CostFilterValues
> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: CostFilterValues & { page: number; page_size: number }) =>
      client.finance.costTransactions.list(toQuery(params)),
    [client]
  );
  return useFinanceList<ProjectCostTransaction, CostFilterValues>({
    defaults: COST_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

/**
 * `GET cost-transactions/summary/?project=<id>` — ЧОР ченаки ҶУДО.
 *
 * Бе `project` дархост умуман намеравад: сервер онро ҲАТМӢ мешуморад.
 */
export function useCostSummary(projectId: string): FinanceQueryState<ProjectCostSummary> {
  const { client } = useAuth();
  return useFinanceQuery<ProjectCostSummary>(
    () => client.finance.costTransactions.summary({ project: projectId }),
    { deps: [projectId], enabled: projectId !== "" }
  );
}

export function useCostTransferList(): FinanceListState<CostTransfer, CostTransferFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: CostTransferFilterValues & { page: number; page_size: number }) =>
      client.finance.costTransfers.list(toQuery(params)),
    [client]
  );
  return useFinanceList<CostTransfer, CostTransferFilterValues>({
    defaults: COST_TRANSFER_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

// =============================================================================
// 4. Пешбинӣ ва ҷадвали пул (7.7)
// =============================================================================

/**
 * Танзим (метавонад `null` бошад) + рақамҳои ҳисоб дар ЯК ҷавоб.
 *
 * `calculation` ҲАМЕША ҳаст — лоиҳаи бе танзим ҳам бояд ҳамон замон `VAC`-и
 * худро нишон диҳад.
 */
export function useProjectForecast(projectId: string): FinanceQueryState<ProjectForecastDetail> {
  const { client } = useAuth();
  return useFinanceQuery<ProjectForecastDetail>(() => client.finance.forecast.get(projectId), {
    deps: [projectId],
    enabled: projectId !== "",
  });
}

/** Таърихи snapshot-ҳо аз НАВ ба кӯҳна; `limit` ҳадди сахт дорад. */
export function useForecastSnapshots(
  projectId: string,
  limit: number
): FinanceQueryState<ProjectForecastSnapshot[]> {
  const { client } = useAuth();
  return useFinanceQuery<ProjectForecastSnapshot[]>(
    () => client.finance.forecast.snapshots(projectId, { limit }),
    { deps: [projectId, limit], enabled: projectId !== "" }
  );
}

/** Ҷадвали моҳонаи пул — ТАНҲО хониш; `GET` ҳеҷ гоҳ наменависад. */
export function useProjectCashFlow(
  projectId: string,
  months: number
): FinanceQueryState<ProjectCashFlowResponse> {
  const { client } = useAuth();
  return useFinanceQuery<ProjectCashFlowResponse>(
    () => client.finance.forecast.cashFlow(projectId, { months }),
    { deps: [projectId, months], enabled: projectId !== "", keepPreviousData: true }
  );
}

// =============================================================================
// 5. Фармоиши тағйирот (7.8)
// =============================================================================

export function useChangeOrderList(): FinanceListState<ChangeOrder, ChangeOrderFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (
      params: ChangeOrderFilterValues & { page: number; page_size: number }
    ): Promise<Paginated<ChangeOrder>> => client.finance.changeOrders.list(toQuery(params)),
    [client]
  );
  return useFinanceList<ChangeOrder, ChangeOrderFilterValues>({
    defaults: CHANGE_ORDER_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

export function useChangeOrder(id: string): FinanceQueryState<ChangeOrder> {
  const { client } = useAuth();
  return useFinanceQuery<ChangeOrder>(() => client.finance.changeOrders.get(id), {
    deps: [id],
    enabled: id !== "",
  });
}

/** Таъсир + буҷети аслӣ/ҷорӣ — се рақами буҷет ошкоро ҷудо. */
export function useChangeOrderSummary(id: string): FinanceQueryState<ChangeOrderSummary> {
  const { client } = useAuth();
  return useFinanceQuery<ChangeOrderSummary>(() => client.finance.changeOrders.summary(id), {
    deps: [id],
    enabled: id !== "",
  });
}

// =============================================================================
// 6. Ҳисоботҳои содиротӣ (7.9)
// =============================================================================

/**
 * Каталоги ҳисоботҳо.
 *
 * ЭЗОҲ: худи КАТАЛОГ низ `finance.export`-ро талаб мекунад
 * (`FinanceReportCatalogView.required_permission`), на танҳо боркашӣ —
 * бинобар ин саҳифа бо ҳамон иҷозат гейт мешавад ва бе он ҳатто дархост
 * намефиристад.
 */
export function useReportCatalog(enabled: boolean): FinanceQueryState<FinanceReportCatalog> {
  const { client } = useAuth();
  return useFinanceQuery<FinanceReportCatalog>(() => client.finance.reports.catalog(), {
    enabled,
  });
}
