"use client";

// Hook-ҳои хониш ва рӯйхати insights-и workforce — ҳамон механизмҳои
// Phase 5/6/7 дар сарҳади худи домен:
//
//   * хониш: ҳимояи ҶАВОБИ КӮҲНА (ҳисобкунаки навбат + AbortController);
//   * рӯйхат: филтрҳо дар URL (`useQueryState`), ҳар тағйири филтр саҳифаро
//     ба 1 бармегардонад.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Paginated } from "@buildhub/types";
import { useQueryState, type QueryStateValue } from "../../../../components/unit/useQueryState";
import { isAbortError } from "./errors";

// =============================================================================
// 1. Хониш
// =============================================================================

export type WorkforceFetcher<T> = (signal: AbortSignal) => Promise<T>;

export interface WorkforceQueryOptions {
  enabled?: boolean;
  /** Дарозии массив бояд дар ҳар render якхела бошад (талаботи React). */
  deps?: readonly unknown[];
  /** `true` барои ҷадвалҳо; `false` барои тафсилот. */
  keepPreviousData?: boolean;
}

export interface WorkforceQueryState<T> {
  data: T | null;
  error: unknown;
  loading: boolean;
  reload: () => void;
}

export function useWorkforceQuery<T>(
  fetcher: WorkforceFetcher<T>,
  options: WorkforceQueryOptions = {}
): WorkforceQueryState<T> {
  const { enabled = true, deps = [], keepPreviousData = false } = options;

  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState<boolean>(enabled);
  const [reloadToken, setReloadToken] = useState(0);

  const seqRef = useRef(0);
  const mountedRef = useRef(true);

  const fetcherRef = useRef<WorkforceFetcher<T>>(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!enabled) {
      seqRef.current += 1;
      setLoading(false);
      return;
    }

    const seq = (seqRef.current += 1);
    const controller = new AbortController();

    setLoading(true);
    setError(null);
    if (!keepPreviousData) setData(null);

    const accept = (): boolean => mountedRef.current && seqRef.current === seq;

    fetcherRef.current(controller.signal).then(
      (result) => {
        if (!accept()) return;
        setData(result);
        setError(null);
        setLoading(false);
      },
      (raised: unknown) => {
        if (isAbortError(raised) || controller.signal.aborted) return;
        if (!accept()) return;
        setError(raised);
        setLoading(false);
      }
    );

    return () => {
      controller.abort();
    };
    // `deps` аз тарафи даъваткунанда меояд ва дарозии он устувор аст.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, keepPreviousData, reloadToken, ...deps]);

  const reload = useCallback(() => {
    setReloadToken((token) => token + 1);
  }, []);

  return { data, error, loading, reload };
}

// =============================================================================
// 2. Рӯйхат (филтрҳо дар URL + саҳифабандии серверӣ)
// =============================================================================

export const DEFAULT_PAGE_SIZE = 25;

export type WorkforceFilterValues = Record<string, QueryStateValue>;

export interface WorkforcePageState {
  page: number;
  page_size: number;
}

export type WorkforceListRequest<TFilters extends WorkforceFilterValues> = TFilters &
  WorkforcePageState;

export interface WorkforceListOptions<TItem, TFilters extends WorkforceFilterValues> {
  /** Пешфарзи филтрҳо (БЕ `page`/`page_size`); дар сатҳи модул эълон шавад. */
  defaults: TFilters;
  fetch: (
    params: WorkforceListRequest<TFilters>,
    signal: AbortSignal
  ) => Promise<Paginated<TItem>>;
  pageSize?: number;
  enabled?: boolean;
}

export interface WorkforceListState<TItem, TFilters extends WorkforceFilterValues> {
  items: TItem[];
  count: number;
  page: number;
  pageSize: number;
  pageCount: number;
  filters: TFilters;
  setFilters: (patch: Partial<TFilters>) => void;
  setPage: (page: number) => void;
  clearFilters: () => void;
  activeFilterCount: number;
  loading: boolean;
  error: unknown;
  reload: () => void;
}

export function useWorkforceList<TItem, TFilters extends WorkforceFilterValues>(
  options: WorkforceListOptions<TItem, TFilters>
): WorkforceListState<TItem, TFilters> {
  const { defaults, fetch: fetchPage, pageSize = DEFAULT_PAGE_SIZE, enabled = true } = options;

  const defaultsRef = useRef<TFilters>(defaults);
  defaultsRef.current = defaults;

  const initial = useMemo(
    () => ({ ...defaults, page: 1, page_size: pageSize }),
    // Танҳо қиматҳо муҳиманд, на identity-и объект.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(defaults), pageSize]
  );

  const [state, setState] = useQueryState<WorkforceListRequest<TFilters>>(initial);

  const page = Number.isFinite(state.page) && state.page >= 1 ? Math.floor(state.page) : 1;
  const currentPageSize =
    Number.isFinite(state.page_size) && state.page_size >= 1
      ? Math.floor(state.page_size)
      : pageSize;

  const params = useMemo(
    () => ({ ...state, page, page_size: currentPageSize }),
    [currentPageSize, page, state]
  );

  const paramsKey = JSON.stringify(params);

  const query = useWorkforceQuery<Paginated<TItem>>((signal) => fetchPage(params, signal), {
    enabled,
    deps: [paramsKey],
    keepPreviousData: true,
  });

  const items = query.data?.results ?? [];
  const count = query.data?.count ?? 0;
  const pageCount = Math.max(1, Math.ceil(count / currentPageSize));

  const filters = useMemo(() => {
    const next = { ...defaultsRef.current };
    for (const key of Object.keys(defaultsRef.current)) {
      const value = state[key];
      if (value === undefined) continue;
      next[key as keyof TFilters] = value as TFilters[keyof TFilters];
    }
    return next;
  }, [state]);

  const setFilters = useCallback(
    (patch: Partial<TFilters>) => {
      setState({ ...patch, page: 1 } as Partial<WorkforceListRequest<TFilters>>);
    },
    [setState]
  );

  const setPage = useCallback(
    (next: number) => {
      const safe = Number.isFinite(next) && next >= 1 ? Math.floor(next) : 1;
      setState({ page: safe } as Partial<WorkforceListRequest<TFilters>>);
    },
    [setState]
  );

  const clearFilters = useCallback(() => {
    setFilters(defaultsRef.current);
  }, [setFilters]);

  const activeFilterCount = useMemo(
    () =>
      Object.keys(defaultsRef.current).filter((key) => state[key] !== defaultsRef.current[key])
        .length,
    [state]
  );

  return {
    items,
    count,
    page,
    pageSize: currentPageSize,
    pageCount,
    filters,
    setFilters,
    setPage,
    clearFilters,
    activeFilterCount,
    loading: query.loading,
    error: query.error,
    reload: query.reload,
  };
}
