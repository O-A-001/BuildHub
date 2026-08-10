"use client";

// Хониши маълумоти INSIGHTS-и workforce — бастани `client.workforce.*` ба
// hook-ҳои муштараки модул. Ҳеҷ саҳифа `fetch`-и хом намефиристад; ҳимояи
// ҷавоби кӯҳна ва бекоркунӣ аз `useWorkforceQuery` ройгон меояд.
//
// ҚОИДАИ `enabled`: дархост танҳо вақте меравад, ки ҳам ИҶОЗАТ ва ҳам
// параметрҳои ҳатмӣ маълум бошанд — `access/evaluate/` бе `worker`/`project`
// 400 медиҳад, на натиҷаи холӣ.

import { useCallback, useMemo } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  CertificationType,
  PPERequirement,
  SafetyInduction,
  ShiftTemplate,
  SiteAccessEvaluation,
  SiteAccessRule,
  WorkerDocumentType,
  WorkforceAttendanceAnalytics,
  WorkforceComplianceAnalytics,
  WorkforceContractorsAnalytics,
  WorkforceHoursAnalytics,
  WorkforceLeaveAnalytics,
  WorkforceProductivityAnalytics,
  WorkforceProjectsAnalytics,
  WorkforceReportCatalog,
  WorkforceSummaryAnalytics,
  WorkforceTradesAnalytics,
} from "@buildhub/types";
import {
  useWorkforceList,
  useWorkforceQuery,
  type WorkforceListState,
  type WorkforceQueryState,
} from "./shared";
import { useQueryState } from "../../../components/unit/useQueryState";
import {
  ANALYTICS_FILTER_DEFAULTS,
  INDUCTION_FILTER_DEFAULTS,
  PPE_FILTER_DEFAULTS,
  toQuery,
  type AnalyticsFilterValues,
  type InductionFilterValues,
  type PpeFilterValues,
} from "./constants";

// =============================================================================
// 1. Тирезаи таҳлил дар URL
// =============================================================================

export type AnalyticsQuery = Record<string, string | number | boolean>;

export interface AnalyticsFilterState {
  filters: AnalyticsFilterValues;
  setFilters: (patch: Partial<AnalyticsFilterValues>) => void;
  clear: () => void;
  activeCount: number;
  /** Ҳамон филтрҳо, вале БЕ калидҳои холӣ — тайёр барои api-client. */
  query: AnalyticsQuery;
}

/**
 * Филтрҳои таҳлил дар URL нигоҳ дошта мешаванд: суроғаи пурра ягона роҳи
 * «ҳамон рақамҳоро ба ман нишон деҳ» мебошад.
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
// 2. Нӯҳ endpoint-и analytics (8.9)
// =============================================================================

function useAnalyticsEndpoint<T>(
  fetcher: (query: AnalyticsQuery) => Promise<T>,
  query: AnalyticsQuery,
  enabled: boolean
): WorkforceQueryState<T> {
  const key = JSON.stringify(query);
  return useWorkforceQuery<T>(() => fetcher(query), {
    enabled,
    deps: [key],
    keepPreviousData: true,
  });
}

/** Ҷамъбаст — ЯГОНА endpoint-и КЭШШАВАНДА (`data.cached` нишон дода мешавад). */
export function useSummaryAnalytics(
  query: AnalyticsQuery,
  enabled = true
): WorkforceQueryState<WorkforceSummaryAnalytics> {
  const { client } = useAuth();
  return useAnalyticsEndpoint((params) => client.workforce.analytics.summary(params), query, enabled);
}

/** Тасвири ЯК рӯз; бе `?date=` рӯзи ҷории маҳаллӣ. */
export function useAttendanceAnalytics(
  query: AnalyticsQuery,
  enabled = true
): WorkforceQueryState<WorkforceAttendanceAnalytics> {
  const { client } = useAuth();
  return useAnalyticsEndpoint(
    (params) => client.workforce.analytics.attendance(params),
    query,
    enabled
  );
}

/** Attendance ва timesheets ду манбаи ҶУДОянд — ҷамъ намешаванд. */
export function useHoursAnalytics(
  query: AnalyticsQuery,
  enabled = true
): WorkforceQueryState<WorkforceHoursAnalytics> {
  const { client } = useAuth();
  return useAnalyticsEndpoint((params) => client.workforce.analytics.hours(params), query, enabled);
}

export function useProjectsAnalytics(
  query: AnalyticsQuery,
  enabled = true
): WorkforceQueryState<WorkforceProjectsAnalytics> {
  const { client } = useAuth();
  return useAnalyticsEndpoint(
    (params) => client.workforce.analytics.projects(params),
    query,
    enabled
  );
}

export function useTradesAnalytics(
  query: AnalyticsQuery,
  enabled = true
): WorkforceQueryState<WorkforceTradesAnalytics> {
  const { client } = useAuth();
  return useAnalyticsEndpoint((params) => client.workforce.analytics.trades(params), query, enabled);
}

export function useContractorsAnalytics(
  query: AnalyticsQuery,
  enabled = true
): WorkforceQueryState<WorkforceContractorsAnalytics> {
  const { client } = useAuth();
  return useAnalyticsEndpoint(
    (params) => client.workforce.analytics.contractors(params),
    query,
    enabled
  );
}

export function useComplianceAnalytics(
  query: AnalyticsQuery,
  enabled = true
): WorkforceQueryState<WorkforceComplianceAnalytics> {
  const { client } = useAuth();
  return useAnalyticsEndpoint(
    (params) => client.workforce.analytics.compliance(params),
    query,
    enabled
  );
}

/** ҲЕҶ рейтинги фардӣ — танҳо сатҳи лоиҳа (қарори §80). */
export function useProductivityAnalytics(
  query: AnalyticsQuery,
  enabled = true
): WorkforceQueryState<WorkforceProductivityAnalytics> {
  const { client } = useAuth();
  return useAnalyticsEndpoint(
    (params) => client.workforce.analytics.productivity(params),
    query,
    enabled
  );
}

/** `pending` рӯйхати кории тасдиқкунанда аст. */
export function useLeaveAnalytics(
  query: AnalyticsQuery,
  enabled = true
): WorkforceQueryState<WorkforceLeaveAnalytics> {
  const { client } = useAuth();
  return useAnalyticsEndpoint((params) => client.workforce.analytics.leave(params), query, enabled);
}

// =============================================================================
// 3. Каталоги ҳисоботҳо (8.9)
// =============================================================================

/**
 * Каталог: худи КАТАЛОГ низ `workforce.export`-ро талаб мекунад
 * (`views_reports.EXPORT_PERMISSION`) — бинобар ин саҳифа бо ҳамон иҷозат
 * гейт мешавад ва бе он ҳатто дархост намефиристад.
 */
export function useReportCatalog(enabled: boolean): WorkforceQueryState<WorkforceReportCatalog> {
  const { client } = useAuth();
  return useWorkforceQuery<WorkforceReportCatalog>(() => client.workforce.reports.catalog(), {
    enabled,
  });
}

// =============================================================================
// 4. Арзёбии дастрасӣ ба объект (8.8, роҳи СОБИТ)
// =============================================================================

/**
 * `GET access/evaluate/?worker=&project=` — ҳарду параметр ҲАТМӢ, бинобар ин
 * дархост танҳо пас аз пур шудани ҳарду меравад. `blocked` ҲАМАИ сабабҳоро
 * дорад — UI пурра нишон медиҳад, ҳукм танҳо бо `allowed`.
 */
export function useSiteAccessEvaluation(
  workerId: string,
  projectId: string
): WorkforceQueryState<SiteAccessEvaluation> {
  const { client } = useAuth();
  return useWorkforceQuery<SiteAccessEvaluation>(
    () => client.workforce.siteAccess.evaluate({ worker: workerId, project: projectId }),
    {
      deps: [workerId, projectId],
      enabled: workerId !== "" && projectId !== "",
    }
  );
}

// =============================================================================
// 5. Рӯйхатҳои саҳифаи safety (8.8)
// =============================================================================

export function useInductionList(): WorkforceListState<SafetyInduction, InductionFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: InductionFilterValues & { page: number; page_size: number }) =>
      client.workforce.safetyInductions.list(toQuery(params)),
    [client]
  );
  return useWorkforceList<SafetyInduction, InductionFilterValues>({
    defaults: INDUCTION_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

/**
 * Талаботи СИЗ. Калиди филтр дар URL `ppe_project` аст, то бо филтри
 * `project`-и рӯйхати инструктажҳо дар ҲАМОН саҳифа бархӯрд накунад;
 * ба сервер он ҳамчун `project` меравад.
 */
export function usePpeRequirementList(): WorkforceListState<PPERequirement, PpeFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: PpeFilterValues & { page: number; page_size: number }) =>
      client.workforce.ppeRequirements.list(
        toQuery({ project: params.ppe_project, page: params.page, page_size: params.page_size })
      ),
    [client]
  );
  return useWorkforceList<PPERequirement, PpeFilterValues>({
    defaults: PPE_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

// =============================================================================
// 6. Луғатҳои саҳифаи settings (танҳо хониш)
// =============================================================================
//
// Рӯйхатҳои танзимот хурданд (даҳҳо сатр, на ҳазорҳо) — бинобар ин бе
// саҳифабандии URL бо `page_size`-и калон хонда мешаванд; CRUD-и онҳо аз они
// гурӯҳҳои дигар аст.

const SETTINGS_PAGE_SIZE = 100;

export function useShiftTemplates(): WorkforceQueryState<ShiftTemplate[]> {
  const { client } = useAuth();
  return useWorkforceQuery<ShiftTemplate[]>(
    async () => {
      const page = await client.workforce.shiftTemplates.list({ page_size: SETTINGS_PAGE_SIZE });
      return page.results;
    },
    { keepPreviousData: true }
  );
}

export function useWorkerDocumentTypes(): WorkforceQueryState<WorkerDocumentType[]> {
  const { client } = useAuth();
  return useWorkforceQuery<WorkerDocumentType[]>(
    async () => {
      const page = await client.workforce.workerDocumentTypes.list({
        page_size: SETTINGS_PAGE_SIZE,
      });
      return page.results;
    },
    { keepPreviousData: true }
  );
}

export function useCertificationTypes(): WorkforceQueryState<CertificationType[]> {
  const { client } = useAuth();
  return useWorkforceQuery<CertificationType[]>(
    async () => {
      const page = await client.workforce.certificationTypes.list({
        page_size: SETTINGS_PAGE_SIZE,
      });
      return page.results;
    },
    { keepPreviousData: true }
  );
}

export function useSiteAccessRules(): WorkforceQueryState<SiteAccessRule[]> {
  const { client } = useAuth();
  return useWorkforceQuery<SiteAccessRule[]>(
    async () => {
      const page = await client.workforce.siteAccessRules.list({ page_size: SETTINGS_PAGE_SIZE });
      return page.results;
    },
    { keepPreviousData: true }
  );
}
