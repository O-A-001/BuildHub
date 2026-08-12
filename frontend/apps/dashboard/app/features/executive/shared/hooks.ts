"use client";

// Hook-ҳои хониш/навишт/рӯйхати Маркази идораи роҳбарӣ — ҳамон механизмҳои
// Phase 5–9 (`useWorkforceQuery`/`useWorkforceMutation`/`useWorkforceList`),
// вале дар сарҳади худи домен, то тағйири агенти дигар моро нашиканад.
//
//   * хониш: ҳимояи ҶАВОБИ КӮҲНА (ҳисобкунаки навбат + AbortController);
//   * навишт: қулфи submit-и дукарата дар `ref` ва ҷудокунии 409 `stale_version`;
//   * рӯйхат: филтрҳо дар URL (`useQueryState`), ҳар тағйири филтр саҳифаро
//     ба 1 бармегардонад.
//
// *** ЧАРО ҲИМОЯИ ҶАВОБИ КӮҲНА ДАР ИН МОДУЛ МУҲИМТАР АСТ ***
// Роҳбар давраро тез иваз мекунад (моҳ -> чоряк -> сол). Дархости «сол»
// дертар меояд ва бе ҳисобкунаки навбат рақами САБТшуда дар корт метавонист
// аз давраи ДИГАР бошад — яъне қарор аз рӯи рақами бегона гирифта мешуд.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ApiClientError } from "@buildhub/api-client";
import type { Paginated } from "@buildhub/types";
import {
  useQueryState,
  type QueryStateValue,
} from "../../../components/unit/useQueryState";
import { isAbortError, isStaleVersionError } from "./errors";

// =============================================================================
// 0. Дарзи бекоркунӣ
// =============================================================================

/**
 * Ҷавоби дархостеро, ки дар вақти иҷро бекор шуд, ба `AbortError` мубаддал
 * мекунад.
 *
 * `ApiClient` `AbortSignal` қабул НАМЕКУНАД (қарордоди Phase 2), бинобар ин
 * дархост то охир меравад. Санҷиши `signal.aborted` пас аз ҷавоб кофист:
 * `useExecutiveQuery` ҳисобкунаки навбати худро дорад ва ҷавоби кӯҳнаро ба
 * ҳар ҳол рад мекунад — ин ёвар танҳо хатои «навбати нодуруст»-ро аз хатои
 * ВОҚЕИИ сервер ҷудо мекунад, то дар экран «Хатогӣ» напарад.
 *
 * *** ЧАРО ДАР ҚАБАТИ МУШТАРАК ***
 * Ҳар гурӯҳи саҳифаҳои Phase 10 ҳамонро лозим дорад. Нусхаи маҳаллии мавҷи
 * 10.2–10.4 дар `overview/overview-view.tsx` мемонад ва даст расонида
 * намешавад — гурӯҳҳои НАВ аз ҳамин ҷо мегиранд.
 */
export function withSignal<T>(signal: AbortSignal, run: () => Promise<T>): Promise<T> {
  return run().then((value) => {
    if (signal.aborted) {
      const error = new Error("aborted");
      error.name = "AbortError";
      throw error;
    }
    return value;
  });
}

// =============================================================================
// 1. Хониш
// =============================================================================

export type ExecutiveFetcher<T> = (signal: AbortSignal) => Promise<T>;

export type ExecutiveDataUpdate<T> = T | null | ((previous: T | null) => T | null);

export interface ExecutiveQueryOptions {
  enabled?: boolean;
  /** Дарозии массив бояд дар ҳар render якхела бошад (талаботи React). */
  deps?: readonly unknown[];
  /** `true` барои ҷадвалу диаграмма; `false` барои тафсилот. */
  keepPreviousData?: boolean;
}

export interface ExecutiveQueryState<T> {
  data: T | null;
  error: unknown;
  loading: boolean;
  reload: () => void;
  /** Навиштани дастӣ (масалан ҷавоби mutation) — давраи хониши ҷориро мебандад. */
  setData: (update: ExecutiveDataUpdate<T>) => void;
}

export function useExecutiveQuery<T>(
  fetcher: ExecutiveFetcher<T>,
  options: ExecutiveQueryOptions = {}
): ExecutiveQueryState<T> {
  const { enabled = true, deps = [], keepPreviousData = false } = options;

  const [data, setDataState] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState<boolean>(enabled);
  const [reloadToken, setReloadToken] = useState(0);

  const seqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  const fetcherRef = useRef<ExecutiveFetcher<T>>(fetcher);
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

  const setData = useCallback((update: ExecutiveDataUpdate<T>) => {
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

export type ExecutiveMutationOutcome<TResult> =
  | { status: "success"; data: TResult }
  | { status: "error"; error: unknown }
  /** Дархости пешина ҳанӯз тамом нашудааст — дуюмаш иҷро НАШУД. */
  | { status: "busy" };

export interface ExecutiveMutationOptions<TArgs extends readonly unknown[], TResult> {
  onSuccess?: (data: TResult, ...args: TArgs) => void;
  onError?: (error: unknown, ...args: TArgs) => void;
  /** 409 `stale_version` — UI бояд диалоги «нав кунед»-ро кушояд. */
  onStale?: (error: ApiClientError, ...args: TArgs) => void;
}

export interface ExecutiveMutationState<TArgs extends readonly unknown[], TResult> {
  mutate: (...args: TArgs) => Promise<ExecutiveMutationOutcome<TResult>>;
  loading: boolean;
  error: unknown;
  reset: () => void;
}

export function useExecutiveMutation<TArgs extends readonly unknown[], TResult>(
  mutator: (...args: TArgs) => Promise<TResult>,
  options: ExecutiveMutationOptions<TArgs, TResult> = {}
): ExecutiveMutationState<TArgs, TResult> {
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
    async (...args: TArgs): Promise<ExecutiveMutationOutcome<TResult>> => {
      // Қулфи ФАВРӢ — бе `await` пеш аз он, вагарна ду клики паиҳам мегузашт.
      // Дар ин модул клики дукарата ду ҳадафи такрорӣ ё ду «қабули огоҳинома»
      // месохт, ва таърихи қарорҳо дуҷониба мешуд.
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

export type ExecutiveFilterValues = Record<string, QueryStateValue>;

export interface ExecutivePageState {
  page: number;
  page_size: number;
}

export type ExecutiveListRequest<TFilters extends ExecutiveFilterValues> = TFilters &
  ExecutivePageState;

export interface ExecutiveListOptions<TItem, TFilters extends ExecutiveFilterValues> {
  /** Пешфарзи филтрҳо (БЕ `page`/`page_size`); дар сатҳи модул эълон шавад. */
  defaults: TFilters;
  fetch: (
    params: ExecutiveListRequest<TFilters>,
    signal: AbortSignal
  ) => Promise<Paginated<TItem>>;
  pageSize?: number;
  enabled?: boolean;
}

export interface ExecutiveListState<TItem, TFilters extends ExecutiveFilterValues> {
  items: TItem[];
  count: number;
  page: number;
  pageSize: number;
  pageCount: number;
  filters: TFilters;
  params: ExecutiveListRequest<TFilters>;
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

export function useExecutiveList<TItem, TFilters extends ExecutiveFilterValues>(
  options: ExecutiveListOptions<TItem, TFilters>
): ExecutiveListState<TItem, TFilters> {
  const { defaults, fetch: fetchPage, pageSize = DEFAULT_PAGE_SIZE, enabled = true } = options;

  const defaultsRef = useRef<TFilters>(defaults);
  defaultsRef.current = defaults;

  const initial = useMemo(
    () => ({ ...defaults, page: 1, page_size: pageSize }),
    // Танҳо қиматҳо муҳиманд, на identity-и объект.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(defaults), pageSize]
  );

  const [state, setState] = useQueryState<ExecutiveListRequest<TFilters>>(initial);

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

  const query: ExecutiveQueryState<Paginated<TItem>> = useExecutiveQuery<Paginated<TItem>>(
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
      setState({ ...patch, page: 1 } as Partial<ExecutiveListRequest<TFilters>>);
    },
    [setState]
  );

  const setPage = useCallback(
    (next: number) => {
      const safe = Number.isFinite(next) && next >= 1 ? Math.floor(next) : 1;
      setState({ page: safe } as Partial<ExecutiveListRequest<TFilters>>);
    },
    [setState]
  );

  const setPageSize = useCallback(
    (size: number) => {
      const safe = Number.isFinite(size) && size >= 1 ? Math.floor(size) : pageSize;
      setState({ page_size: safe, page: 1 } as Partial<ExecutiveListRequest<TFilters>>);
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
