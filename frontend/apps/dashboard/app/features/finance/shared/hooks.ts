"use client";

// Hook-ҳои хониш/навишт/рӯйхати модули молия — ҳамон механизмҳои Phase 5/6
// (`useProcurementQuery`/`useProcurementMutation`/`useProcurementList`), вале
// дар сарҳади худи домен, то тағйири агенти таъминот моро нашиканад.
//
//   * хониш: ҳимояи ҶАВОБИ КӮҲНА (ҳисобкунаки навбат + AbortController);
//   * навишт: қулфи submit-и дукарата дар `ref` ва ҷудокунии 409 `stale_version`;
//   * рӯйхат: филтрҳо дар URL (`useQueryState`), ҳар тағйири филтр саҳифаро
//     ба 1 бармегардонад.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ApiClientError } from "@buildhub/api-client";
import type { Paginated } from "@buildhub/types";
import {
  useQueryState,
  type QueryStateValue,
} from "../../../components/unit/useQueryState";
import { isAbortError, isStaleVersionError } from "./errors";

// =============================================================================
// 1. Хониш
// =============================================================================

export type FinanceFetcher<T> = (signal: AbortSignal) => Promise<T>;

export type FinanceDataUpdate<T> = T | null | ((previous: T | null) => T | null);

export interface FinanceQueryOptions {
  enabled?: boolean;
  /** Дарозии массив бояд дар ҳар render якхела бошад (талаботи React). */
  deps?: readonly unknown[];
  /** `true` барои ҷадвалҳо; `false` барои тафсилот. */
  keepPreviousData?: boolean;
}

export interface FinanceQueryState<T> {
  data: T | null;
  error: unknown;
  loading: boolean;
  reload: () => void;
  /** Навиштани дастӣ (масалан ҷавоби mutation) — давраи хониши ҷориро мебандад. */
  setData: (update: FinanceDataUpdate<T>) => void;
}

export function useFinanceQuery<T>(
  fetcher: FinanceFetcher<T>,
  options: FinanceQueryOptions = {}
): FinanceQueryState<T> {
  const { enabled = true, deps = [], keepPreviousData = false } = options;

  const [data, setDataState] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState<boolean>(enabled);
  const [reloadToken, setReloadToken] = useState(0);

  const seqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  const fetcherRef = useRef<FinanceFetcher<T>>(fetcher);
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
    abortRef.current = controller;

    setLoading(true);
    setError(null);
    if (!keepPreviousData) setDataState(null);

    const accept = (): boolean => mountedRef.current && seqRef.current === seq;

    fetcherRef.current(controller.signal).then(
      (result) => {
        if (!accept()) return;
        setDataState(result);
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
      if (abortRef.current === controller) abortRef.current = null;
    };
    // `deps` аз тарафи даъваткунанда меояд ва дарозии он устувор аст.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, keepPreviousData, reloadToken, ...deps]);

  const reload = useCallback(() => {
    setReloadToken((token) => token + 1);
  }, []);

  const setData = useCallback((update: FinanceDataUpdate<T>) => {
    seqRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
    setDataState((previous) =>
      typeof update === "function" ? (update as (p: T | null) => T | null)(previous) : update
    );
  }, []);

  return { data, error, loading, reload, setData };
}

// =============================================================================
// 2. Навишт
// =============================================================================

export type FinanceMutationOutcome<TResult> =
  | { status: "success"; data: TResult }
  | { status: "error"; error: unknown }
  /** Дархости пешина ҳанӯз тамом нашудааст — дуюмаш иҷро НАШУД. */
  | { status: "busy" };

export interface FinanceMutationOptions<TArgs extends readonly unknown[], TResult> {
  onSuccess?: (data: TResult, ...args: TArgs) => void;
  onError?: (error: unknown, ...args: TArgs) => void;
  /** 409 `stale_version` — UI бояд диалоги «нав кунед»-ро кушояд. */
  onStale?: (error: ApiClientError, ...args: TArgs) => void;
}

export interface FinanceMutationState<TArgs extends readonly unknown[], TResult> {
  mutate: (...args: TArgs) => Promise<FinanceMutationOutcome<TResult>>;
  loading: boolean;
  error: unknown;
  reset: () => void;
}

export function useFinanceMutation<TArgs extends readonly unknown[], TResult>(
  mutator: (...args: TArgs) => Promise<TResult>,
  options: FinanceMutationOptions<TArgs, TResult> = {}
): FinanceMutationState<TArgs, TResult> {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const inFlightRef = useRef(false);
  const mountedRef = useRef(true);

  const mutatorRef = useRef(mutator);
  const optionsRef = useRef(options);
  useEffect(() => {
    mutatorRef.current = mutator;
    optionsRef.current = options;
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const mutate = useCallback(
    async (...args: TArgs): Promise<FinanceMutationOutcome<TResult>> => {
      // Қулфи ФАВРӢ — бе `await` пеш аз он, вагарна ду клики паиҳам мегузашт.
      // Дар молия клики дукарата ду ҳисобномаи воқеӣ месохт.
      if (inFlightRef.current) return { status: "busy" };
      inFlightRef.current = true;

      if (mountedRef.current) {
        setLoading(true);
        setError(null);
      }

      try {
        const data = await mutatorRef.current(...args);
        if (mountedRef.current) {
          setLoading(false);
          setError(null);
        }
        optionsRef.current.onSuccess?.(data, ...args);
        return { status: "success", data };
      } catch (raised: unknown) {
        if (mountedRef.current) {
          setLoading(false);
          setError(raised);
        }
        if (isStaleVersionError(raised)) optionsRef.current.onStale?.(raised, ...args);
        optionsRef.current.onError?.(raised, ...args);
        return { status: "error", error: raised };
      } finally {
        inFlightRef.current = false;
      }
    },
    []
  );

  const reset = useCallback(() => {
    setError(null);
    setLoading(false);
  }, []);

  return { mutate, loading, error, reset };
}

// =============================================================================
// 3. Рӯйхат (филтрҳо дар URL + саҳифабандӣ)
// =============================================================================

export const DEFAULT_PAGE_SIZE = 25;

export type FinanceFilterValues = Record<string, QueryStateValue>;

export interface FinancePageState {
  page: number;
  page_size: number;
}

export type FinanceListRequest<TFilters extends FinanceFilterValues> = TFilters &
  FinancePageState;

export interface FinanceListOptions<TItem, TFilters extends FinanceFilterValues> {
  /** Пешфарзи филтрҳо (БЕ `page`/`page_size`); дар сатҳи модул эълон шавад. */
  defaults: TFilters;
  fetch: (
    params: FinanceListRequest<TFilters>,
    signal: AbortSignal
  ) => Promise<Paginated<TItem>>;
  pageSize?: number;
  enabled?: boolean;
}

export interface FinanceListState<TItem, TFilters extends FinanceFilterValues> {
  items: TItem[];
  count: number;
  page: number;
  pageSize: number;
  pageCount: number;
  filters: TFilters;
  params: FinanceListRequest<TFilters>;
  setFilters: (patch: Partial<TFilters>) => void;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
  clearFilters: () => void;
  hasActiveFilters: boolean;
  activeFilterCount: number;
  loading: boolean;
  error: unknown;
  reload: () => void;
  setItems: (items: TItem[]) => void;
}

export function useFinanceList<TItem, TFilters extends FinanceFilterValues>(
  options: FinanceListOptions<TItem, TFilters>
): FinanceListState<TItem, TFilters> {
  const { defaults, fetch: fetchPage, pageSize = DEFAULT_PAGE_SIZE, enabled = true } = options;

  const defaultsRef = useRef<TFilters>(defaults);
  defaultsRef.current = defaults;

  const initial = useMemo(
    () => ({ ...defaults, page: 1, page_size: pageSize }),
    // Танҳо қиматҳо муҳиманд, на identity-и объект.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(defaults), pageSize]
  );

  const [state, setState] = useQueryState<FinanceListRequest<TFilters>>(initial);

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

  const query: FinanceQueryState<Paginated<TItem>> = useFinanceQuery<Paginated<TItem>>(
    (signal) => fetchPage(params, signal),
    {
      enabled,
      deps: [paramsKey],
      keepPreviousData: true,
    }
  );

  const { data, setData } = query;
  const items = data?.results ?? [];
  const count = data?.count ?? 0;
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
      setState({ ...patch, page: 1 } as Partial<FinanceListRequest<TFilters>>);
    },
    [setState]
  );

  const setPage = useCallback(
    (next: number) => {
      const safe = Number.isFinite(next) && next >= 1 ? Math.floor(next) : 1;
      setState({ page: safe } as Partial<FinanceListRequest<TFilters>>);
    },
    [setState]
  );

  const setPageSize = useCallback(
    (size: number) => {
      const safe = Number.isFinite(size) && size >= 1 ? Math.floor(size) : pageSize;
      setState({ page_size: safe, page: 1 } as Partial<FinanceListRequest<TFilters>>);
    },
    [pageSize, setState]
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

  const setItems = useCallback(
    (next: TItem[]) => {
      setData((previous) =>
        previous === null
          ? { count: next.length, next: null, previous: null, results: next }
          : { ...previous, results: next }
      );
    },
    [setData]
  );

  return {
    items,
    count,
    page,
    pageSize: currentPageSize,
    pageCount,
    filters,
    params,
    setFilters,
    setPage,
    setPageSize,
    clearFilters,
    hasActiveFilters: activeFilterCount > 0,
    activeFilterCount,
    loading: query.loading,
    error: query.error,
    reload: query.reload,
    setItems,
  };
}
