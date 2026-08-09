"use client";

// Hook-ҳои хониш/рӯйхат/навишти модули анбор — ҳамон нақшаи санҷидашудаи
// `features/construction/shared/hooks/*`:
//
//   * `useWarehouseQuery`  — хониш бо ҳимояи ҶАВОБИ КӮҲНА (ҳисобкунаки навбат
//     + AbortController);
//   * `useWarehouseList`   — филтрҳо дар URL, саҳифабандии DRF, ҳар тағйири
//     филтр саҳифаро ба 1 бармегардонад;
//   * `useWarehouseMutation` — қулфи submit-и дукарата дар `ref` ва ҷудокунии
//     409 `stale_version` аз 409-и домен.
//
// Тавзеҳоти муфассали ҳар қарор дар файлҳои Phase 5 навишта шудааст; ин ҷо
// танҳо фарқҳо шарҳ дода мешаванд.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ApiClientError } from "@buildhub/api-client";
import type { Paginated } from "@buildhub/types";
import {
  useQueryState,
  type QueryStateValue,
} from "../../../components/unit/useQueryState";
import { isAbortError, isDomainConflictError, isStaleVersionError } from "./errors";

// =============================================================================
// useWarehouseQuery
// =============================================================================

export type WarehouseFetcher<T> = (signal: AbortSignal) => Promise<T>;

export type WarehouseDataUpdate<T> = T | null | ((previous: T | null) => T | null);

export interface WarehouseQueryOptions {
  enabled?: boolean;
  /** Дарозии массив бояд дар ҳар render якхела бошад. */
  deps?: readonly unknown[];
  /** `true` барои ҷадвалҳо; `false` барои саҳифаи тафсилот. */
  keepPreviousData?: boolean;
}

export interface WarehouseQueryState<T> {
  data: T | null;
  error: unknown;
  loading: boolean;
  reload: () => void;
  /** Навиштани дастии маълумот (масалан ҷавоби mutation). */
  setData: (update: WarehouseDataUpdate<T>) => void;
}

export function useWarehouseQuery<T>(
  fetcher: WarehouseFetcher<T>,
  options: WarehouseQueryOptions = {}
): WarehouseQueryState<T> {
  const { enabled = true, deps = [], keepPreviousData = false } = options;

  const [data, setDataState] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState<boolean>(enabled);
  const [reloadToken, setReloadToken] = useState(0);

  // Рақами дархости охирин: ҷавоб танҳо он гоҳ қабул мешавад, ки рақамаш
  // ҳанӯз ҷорӣ бошад — ҳимояи асосӣ аз ҷавоби кӯҳна.
  const seqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  const fetcherRef = useRef<WarehouseFetcher<T>>(fetcher);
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
    // `deps` аз даъваткунанда меояд ва дарозии устувор дорад.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, keepPreviousData, reloadToken, ...deps]);

  const reload = useCallback(() => {
    setReloadToken((token) => token + 1);
  }, []);

  const setData = useCallback((update: WarehouseDataUpdate<T>) => {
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
// useWarehouseList
// =============================================================================

/** Пешфарзи backend барои `page_size`. */
export const DEFAULT_PAGE_SIZE = 25;

export type WarehouseFilterValues = Record<string, QueryStateValue>;

export interface WarehousePageState {
  page: number;
  page_size: number;
}

export type WarehouseListRequest<TFilters extends WarehouseFilterValues> = TFilters &
  WarehousePageState;

export interface WarehouseListOptions<TItem, TFilters extends WarehouseFilterValues> {
  /** Пешфарзи филтрҳо — объектро дар сатҳи МОДУЛ эълон кунед. */
  defaults: TFilters;
  fetch: (
    params: WarehouseListRequest<TFilters>,
    signal: AbortSignal
  ) => Promise<Paginated<TItem>>;
  pageSize?: number;
  enabled?: boolean;
}

export interface WarehouseListState<TItem, TFilters extends WarehouseFilterValues> {
  items: TItem[];
  /** Шумораи умумии сатрҳо дар СЕРВЕР. */
  count: number;
  page: number;
  pageSize: number;
  pageCount: number;
  filters: TFilters;
  params: WarehouseListRequest<TFilters>;
  /** Ҳар тағйири филтр саҳифаро ба 1 бармегардонад. */
  setFilters: (patch: Partial<TFilters>) => void;
  setPage: (page: number) => void;
  clearFilters: () => void;
  hasActiveFilters: boolean;
  activeFilterCount: number;
  loading: boolean;
  error: unknown;
  reload: () => void;
  setItems: (items: TItem[]) => void;
}

export function useWarehouseList<TItem, TFilters extends WarehouseFilterValues>(
  options: WarehouseListOptions<TItem, TFilters>
): WarehouseListState<TItem, TFilters> {
  const { defaults, fetch: fetchPage, pageSize = DEFAULT_PAGE_SIZE, enabled = true } = options;

  const defaultsRef = useRef<TFilters>(defaults);
  defaultsRef.current = defaults;

  const initial = useMemo(
    () => ({ ...defaults, page: 1, page_size: pageSize }),
    // Танҳо қиматҳо муҳиманд, на identity-и объект.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(defaults), pageSize]
  );

  const [state, setState] = useQueryState<WarehouseListRequest<TFilters>>(initial);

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

  const query = useWarehouseQuery<Paginated<TItem>>(
    (signal) => fetchPage(params, signal),
    { enabled, deps: [paramsKey], keepPreviousData: true }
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
      setState({ ...patch, page: 1 } as Partial<WarehouseListRequest<TFilters>>);
    },
    [setState]
  );

  const setPage = useCallback(
    (next: number) => {
      const safe = Number.isFinite(next) && next >= 1 ? Math.floor(next) : 1;
      setState({ page: safe } as Partial<WarehouseListRequest<TFilters>>);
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
    clearFilters,
    hasActiveFilters: activeFilterCount > 0,
    activeFilterCount,
    loading: query.loading,
    error: query.error,
    reload: query.reload,
    setItems,
  };
}

// =============================================================================
// useWarehouseMutation
// =============================================================================

export type WarehouseMutationOutcome<TResult> =
  | { status: "success"; data: TResult }
  | { status: "error"; error: unknown }
  /** Дархости пешина ҳанӯз тамом нашудааст — дуюмаш иҷро НАШУД. */
  | { status: "busy" };

export interface WarehouseMutationOptions<TArgs extends readonly unknown[], TResult> {
  onSuccess?: (data: TResult, ...args: TArgs) => void;
  onError?: (error: unknown, ...args: TArgs) => void;
  /** 409 `stale_version` — UI бояд диалоги ихтилофи версияро кушояд. */
  onStale?: (error: ApiClientError, ...args: TArgs) => void;
  /** 409-и ДОМЕН (`*_already_posted`) — «нав кунед» кӯмак намекунад. */
  onDomainConflict?: (error: ApiClientError, ...args: TArgs) => void;
}

export interface WarehouseMutationState<TArgs extends readonly unknown[], TResult> {
  mutate: (...args: TArgs) => Promise<WarehouseMutationOutcome<TResult>>;
  loading: boolean;
  error: unknown;
  reset: () => void;
}

export function useWarehouseMutation<TArgs extends readonly unknown[], TResult>(
  mutator: (...args: TArgs) => Promise<TResult>,
  options: WarehouseMutationOptions<TArgs, TResult> = {}
): WarehouseMutationState<TArgs, TResult> {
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
    async (...args: TArgs): Promise<WarehouseMutationOutcome<TResult>> => {
      // Қулфи ФАВРӢ дар ref — бе await пеш аз он, вагарна клики дукарата
      // ду ҳуҷҷат месохт.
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
        else if (isDomainConflictError(raised)) {
          optionsRef.current.onDomainConflict?.(raised, ...args);
        }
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
