"use client";

// Рӯйхат: филтрҳо дар URL + саҳифабандӣ + хониш — ҳамон нақшаи
// `useConstructionList` (Phase 5).
//
// ҚОИДАИ САҲИФА: ҳар тағйири филтр саҳифаро ба 1 бармегардонад — вагарна
// корбар дар саҳифаи 7-и натиҷаи нави 2-саҳифагӣ рӯйхати холӣ медид.

import { useCallback, useMemo, useRef } from "react";
import type { Paginated } from "@buildhub/types";
import {
  useQueryState,
  type QueryStateValue,
} from "../../../../components/unit/useQueryState";
import { useEquipmentQuery, type EquipmentQueryState } from "./useEquipmentQuery";

/** Пешфарзи backend барои `page_size`. */
export const DEFAULT_PAGE_SIZE = 25;

export type EquipmentFilterValues = Record<string, QueryStateValue>;

export interface EquipmentPageState {
  page: number;
  page_size: number;
}

export type EquipmentListRequest<TFilters extends EquipmentFilterValues> = TFilters &
  EquipmentPageState;

export interface EquipmentListOptions<TItem, TFilters extends EquipmentFilterValues> {
  /** Пешфарзи филтрҳо (бе `page`/`page_size`); дар сатҳи модул эълон шавад. */
  defaults: TFilters;
  fetch: (
    params: EquipmentListRequest<TFilters>,
    signal: AbortSignal
  ) => Promise<Paginated<TItem>>;
  pageSize?: number;
  enabled?: boolean;
}

export interface EquipmentListState<TItem, TFilters extends EquipmentFilterValues> {
  items: TItem[];
  count: number;
  page: number;
  pageSize: number;
  pageCount: number;
  filters: TFilters;
  params: EquipmentListRequest<TFilters>;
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

export function useEquipmentList<TItem, TFilters extends EquipmentFilterValues>(
  options: EquipmentListOptions<TItem, TFilters>
): EquipmentListState<TItem, TFilters> {
  const { defaults, fetch: fetchPage, pageSize = DEFAULT_PAGE_SIZE, enabled = true } = options;

  const defaultsRef = useRef<TFilters>(defaults);
  defaultsRef.current = defaults;

  const initial = useMemo(
    () => ({ ...defaults, page: 1, page_size: pageSize }),
    // Танҳо қиматҳо муҳиманд, на identity-и объект.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(defaults), pageSize]
  );

  const [state, setState] = useQueryState<EquipmentListRequest<TFilters>>(initial);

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

  const query: EquipmentQueryState<Paginated<TItem>> = useEquipmentQuery<Paginated<TItem>>(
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
      setState({ ...patch, page: 1 } as Partial<EquipmentListRequest<TFilters>>);
    },
    [setState]
  );

  const setPage = useCallback(
    (next: number) => {
      const safe = Number.isFinite(next) && next >= 1 ? Math.floor(next) : 1;
      setState({ page: safe } as Partial<EquipmentListRequest<TFilters>>);
    },
    [setState]
  );

  const setPageSize = useCallback(
    (size: number) => {
      const safe = Number.isFinite(size) && size >= 1 ? Math.floor(size) : pageSize;
      setState({ page_size: safe, page: 1 } as Partial<EquipmentListRequest<TFilters>>);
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
