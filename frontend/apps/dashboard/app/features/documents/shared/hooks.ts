"use client";

// Hook-ҳои хониш/навишт/рӯйхати МАРКАЗИ ҲУҶҶАТ — НУСХАИ ҳамон механизмҳои
// Phase 5–12, вале дар сарҳади худи домен: қоидаи ошкори лоиҳа — ҳар домен
// нусхаи ХУДРО дорад ва аз домени дигар ВОБАСТА НЕСТ, то тағйири агенти
// интегратсия саҳифаи феҳристро нашиканад.
//
//   * хониш: ҳимояи ҶАВОБИ КӮҲНА (ҳисобкунаки навбат + AbortController);
//   * навишт: қулфи submit-и дукарата дар `ref` ва ҷудокунии 409
//     `stale_version` (ниг. `./errors`);
//   * рӯйхат: филтрҳо дар URL (`useQueryState`), ҳар тағйири филтр саҳифаро
//     ба 1 бармегардонад;
//   * `useDebouncedValue`: ҷустуҷӯ throttle-и ҷудо дорад ва ҳар зарбаи
//     клавиатура як дархост мефиристод.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ApiClientError } from "@buildhub/api-client";
import type { Paginated } from "@buildhub/types";
import { useQueryState, type QueryStateValue } from "../../../components/unit/useQueryState";
import { isAbortError, isStaleVersionError } from "./errors";

// =============================================================================
// 1. Хониш
// =============================================================================

export type DocumentFetcher<T> = (signal: AbortSignal) => Promise<T>;

export type DocumentDataUpdate<T> = T | null | ((previous: T | null) => T | null);

export interface DocumentQueryOptions {
  enabled?: boolean;
  /** Дарозии массив бояд дар ҳар render якхела бошад (талаботи React). */
  deps?: readonly unknown[];
  /** `true` барои ҷадвалҳо; `false` барои тафсилот. */
  keepPreviousData?: boolean;
}

export interface DocumentQueryState<T> {
  data: T | null;
  error: unknown;
  loading: boolean;
  reload: () => void;
  /** Навиштани дастӣ (масалан ҷавоби mutation) — давраи хониши ҷориро мебандад. */
  setData: (update: DocumentDataUpdate<T>) => void;
}

export function useDocumentQuery<T>(
  fetcher: DocumentFetcher<T>,
  options: DocumentQueryOptions = {}
): DocumentQueryState<T> {
  const { enabled = true, deps = [], keepPreviousData = false } = options;

  const [data, setDataState] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState<boolean>(enabled);
  const [reloadToken, setReloadToken] = useState(0);

  const seqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  const fetcherRef = useRef<DocumentFetcher<T>>(fetcher);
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

  const setData = useCallback((update: DocumentDataUpdate<T>) => {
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

export type DocumentMutationOutcome<TResult> =
  | { status: "success"; data: TResult }
  | { status: "error"; error: unknown }
  /** Дархости пешина ҳанӯз тамом нашудааст — дуюмаш иҷро НАШУД. */
  | { status: "busy" };

export interface DocumentMutationOptions<TArgs extends readonly unknown[], TResult> {
  onSuccess?: (data: TResult, ...args: TArgs) => void;
  onError?: (error: unknown, ...args: TArgs) => void;
  /** 409 `stale_version` — UI бояд диалоги «нав кунед»-ро кушояд. */
  onStale?: (error: ApiClientError, ...args: TArgs) => void;
}

export interface DocumentMutationState<TArgs extends readonly unknown[], TResult> {
  mutate: (...args: TArgs) => Promise<DocumentMutationOutcome<TResult>>;
  loading: boolean;
  error: unknown;
  reset: () => void;
}

/**
 * *** ЧАРО ҚУЛФИ SUBMIT ДАР ИН ДОМЕН МУҲИМ АСТ ***
 * Клики дукарата дар «Тасдиқ» ду қарори тасдиқ мефиристод. Сарлавҳаи
 * `Idempotency-Key` қабати дуюм аст (сервер такрорро мешиносад), вале қулф аз
 * он арзонтар ва фаврӣтар аст — ва барои делегатсия он ду сатри якхеларо
 * пешгирӣ мекунад, ки корбар танҳо якеро мебинад.
 */
export function useDocumentMutation<TArgs extends readonly unknown[], TResult>(
  mutator: (...args: TArgs) => Promise<TResult>,
  options: DocumentMutationOptions<TArgs, TResult> = {}
): DocumentMutationState<TArgs, TResult> {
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
    async (...args: TArgs): Promise<DocumentMutationOutcome<TResult>> => {
      // Қулфи ФАВРӢ — бе `await` пеш аз он, вагарна ду клики паиҳам мегузашт.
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

export type DocumentFilterValues = Record<string, QueryStateValue>;

export interface DocumentPageState {
  page: number;
  page_size: number;
}

export type DocumentListRequest<TFilters extends DocumentFilterValues> = TFilters &
  DocumentPageState;

export interface DocumentListOptions<TItem, TFilters extends DocumentFilterValues> {
  /** Пешфарзи филтрҳо (БЕ `page`/`page_size`); дар сатҳи модул эълон шавад. */
  defaults: TFilters;
  fetch: (params: DocumentListRequest<TFilters>, signal: AbortSignal) => Promise<Paginated<TItem>>;
  pageSize?: number;
  enabled?: boolean;
}

export interface DocumentListState<TItem, TFilters extends DocumentFilterValues> {
  items: TItem[];
  count: number;
  page: number;
  pageSize: number;
  pageCount: number;
  filters: TFilters;
  params: DocumentListRequest<TFilters>;
  setFilters: (patch: Partial<TFilters>) => void;
  setPage: (page: number) => void;
  clearFilters: () => void;
  hasActiveFilters: boolean;
  activeFilterCount: number;
  loading: boolean;
  error: unknown;
  reload: () => void;
}

/**
 * Рӯйхати саҳифабандишуда бо филтрҳо дар URL.
 *
 * ҲАР тағйири филтр саҳифаро ба 1 бармегардонад (`setFilters`) — вагарна
 * корбар филтрро дар саҳифаи сеюм иваз мекард ва рӯйхати «холӣ»-ро мегирифт,
 * дар ҳоле ки натиҷа ҳаст, вале дар саҳифаи якум.
 */
export function useDocumentList<TItem, TFilters extends DocumentFilterValues>(
  options: DocumentListOptions<TItem, TFilters>
): DocumentListState<TItem, TFilters> {
  const { defaults, fetch: fetchPage, pageSize = DEFAULT_PAGE_SIZE, enabled = true } = options;

  const defaultsRef = useRef<TFilters>(defaults);
  defaultsRef.current = defaults;

  const initial = useMemo(
    () => ({ ...defaults, page: 1, page_size: pageSize }),
    // Танҳо қиматҳо муҳиманд, на identity-и объект.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(defaults), pageSize]
  );

  const [state, setState] = useQueryState<DocumentListRequest<TFilters>>(initial);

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

  const query = useDocumentQuery<Paginated<TItem>>((signal) => fetchPage(params, signal), {
    enabled,
    deps: [paramsKey],
    keepPreviousData: true,
  });

  const { data } = query;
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
      setState({ ...patch, page: 1 } as Partial<DocumentListRequest<TFilters>>);
    },
    [setState]
  );

  const setPage = useCallback(
    (next: number) => {
      const safe = Number.isFinite(next) && next >= 1 ? Math.floor(next) : 1;
      setState({ page: safe } as Partial<DocumentListRequest<TFilters>>);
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
    params,
    setFilters,
    setPage,
    clearFilters,
    hasActiveFilters: activeFilterCount > 0,
    activeFilterCount,
    loading: query.loading,
    error: query.error,
    reload: query.reload,
  };
}

// =============================================================================
// 4. Debounce
// =============================================================================

/**
 * Қимати бо ТАЪХИР — барои майдони ҷустуҷӯ.
 *
 * *** ЧАРО ИН ҲАТМИСТ ***
 * `GET /documents/search/` throttle-и ҶУДО дорад (`document_search`, 60 дар
 * дақиқа) ва ҳар зарбаи клавиатура як дархост мефиристод: калимаи
 * «шартнома» = ҳашт дархост. Корбари фаъол ҳадди дақиқаро дар понздаҳ сония
 * пур мекард ва 429 мегирифт — бе ҳеҷ хатои худаш.
 *
 * Таймер дар ҳар тағйир аз нав оғоз мешавад ва ҳангоми unmount тоза карда
 * мешавад: дархости «арвоҳ» пас аз тарк кардани саҳифа намеравад.
 */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
