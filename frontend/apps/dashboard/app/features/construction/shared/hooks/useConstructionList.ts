"use client";

// Рӯйхати сохтмон: филтрҳо дар URL + саҳифабандӣ + хониш.
//
// ЧАРО ФИЛТРҲО ДАР URL. Се сабаби амалӣ: пайванди рӯйхати филтршуда ба
// сармуҳандис фиристода мешавад («ин нуқсҳои критикии блоки Б-ро бинед»),
// тугмаи «бозгашт»-и браузер кор мекунад, ва навсозии саҳифа интихоби корбарро
// несту нобуд намекунад. Ҳамон қарор дар Phase 2 қабул шуда буд
// (`components/unit/useQueryState.ts`) — ин ҷо он такрор намешавад, балки
// ҲАМОН hook истифода мешавад.
//
// ҚОИДАИ САҲИФА: ҳар тағйири филтр саҳифаро ба 1 бармегардонад. Вагарна корбар
// дар саҳифаи 7-и натиҷаи нав, ки ҳамагӣ 2 саҳифа дорад, рӯйхати ХОЛӢ медид ва
// фикр мекард, ки чизе ёфт нашуд.
//
// ҲИМОЯ АЗ ҶАВОБИ КӮҲНА дар `useConstructionQuery` аст (ҳисобкунаки навбат) —
// ин ҷо танҳо калиди `deps` дуруст сохта мешавад.

import { useCallback, useMemo, useRef } from "react";
import type { Paginated } from "@buildhub/types";
import {
  useQueryState,
  type QueryStateValue,
} from "../../../../components/unit/useQueryState";
import { useConstructionQuery, type ConstructionQueryState } from "./useConstructionQuery";

/** Пешфарзи backend барои `page_size` дар рӯйхатҳои сохтмон. */
export const DEFAULT_PAGE_SIZE = 25;

/** Филтрҳо ҳамеша қиматҳои ҲАМВОРанд — маҳз онҳо ба query string мераванд. */
export type ConstructionFilterValues = Record<string, QueryStateValue>;

/** Ҳолати саҳифабандӣ — номҳо айнан мисли DRF. */
export interface ConstructionPageState {
  page: number;
  page_size: number;
}

/** Он чизе, ки ба API меравад: филтрҳо + саҳифа. */
export type ConstructionListRequest<TFilters extends ConstructionFilterValues> = TFilters &
  ConstructionPageState;

export interface ConstructionListOptions<TItem, TFilters extends ConstructionFilterValues> {
  /**
   * Қиматҳои пешфарзи филтрҳо (БЕ `page`/`page_size`).
   *
   * Қимати баробари пешфарз аз URL ҳазф мешавад — суроға тоза мемонад.
   * Объектро дар сатҳи модул эълон кунед, на дар бадани компонент.
   */
  defaults: TFilters;
  /** Худи дархост. `signal` барои `fetch`-и хом; `ApiClient` онро ҳоло намегирад. */
  fetch: (
    params: ConstructionListRequest<TFilters>,
    signal: AbortSignal
  ) => Promise<Paginated<TItem>>;
  pageSize?: number;
  enabled?: boolean;
}

export interface ConstructionListState<TItem, TFilters extends ConstructionFilterValues> {
  items: TItem[];
  /** Шумораи УМУМИИ сатрҳо дар сервер, на дар саҳифа. */
  count: number;
  page: number;
  pageSize: number;
  pageCount: number;
  filters: TFilters;
  /** Он чизе, ки воқеан ба API фиристода шуд (барои содирот ва ислоҳи хатоҳо). */
  params: ConstructionListRequest<TFilters>;
  /** Тағйири филтрҳо — саҳифа ҳамеша ба 1 бармегардад. */
  setFilters: (patch: Partial<TFilters>) => void;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
  /** Ҳамаи филтрҳоро ба пешфарз бармегардонад. */
  clearFilters: () => void;
  /** Оё ҳадди ақал як филтр аз пешфарз фарқ мекунад? */
  hasActiveFilters: boolean;
  /** Шумораи филтрҳои фаъол — маҳз ҳамин ба `ConstructionFilters` меравад. */
  activeFilterCount: number;
  loading: boolean;
  error: unknown;
  reload: () => void;
  /** Иваз кардани сатрҳо дар ҷой (масалан пас аз таҳрири як сатр). */
  setItems: (items: TItem[]) => void;
}

export function useConstructionList<TItem, TFilters extends ConstructionFilterValues>(
  options: ConstructionListOptions<TItem, TFilters>
): ConstructionListState<TItem, TFilters> {
  const { defaults, fetch: fetchPage, pageSize = DEFAULT_PAGE_SIZE, enabled = true } = options;

  // Пешфарзҳо метавонанд объекти нав дар ҳар render бошанд; барои муқоиса ва
  // тозакунӣ нусхаи охирин дар ref нигоҳ дошта мешавад.
  const defaultsRef = useRef<TFilters>(defaults);
  defaultsRef.current = defaults;

  const initial = useMemo(
    () => ({ ...defaults, page: 1, page_size: pageSize }),
    // Танҳо қиматҳо муҳиманд, на identity-и объект.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(defaults), pageSize]
  );

  const [state, setState] = useQueryState<ConstructionListRequest<TFilters>>(initial);

  // Саҳифаи нодуруст дар URL (`?page=0`, `?page=abc`) набояд ба сервер равад.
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

  const query: ConstructionQueryState<Paginated<TItem>> = useConstructionQuery<Paginated<TItem>>(
    (signal) => fetchPage(params, signal),
    {
      enabled,
      deps: [paramsKey],
      // Ҷадвал ҳангоми гузариши саҳифа набояд «биларзад».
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
      // `state` аз рӯи ҳамон пешфарзҳо сохта шудааст, бинобар ин навъи ҳар
      // калид мувофиқ аст; TypeScript инро аз рӯи generic исбот карда
      // наметавонад.
      next[key as keyof TFilters] = value as TFilters[keyof TFilters];
    }
    return next;
  }, [state]);

  const setFilters = useCallback(
    (patch: Partial<TFilters>) => {
      setState({ ...patch, page: 1 } as Partial<ConstructionListRequest<TFilters>>);
    },
    [setState]
  );

  const setPage = useCallback(
    (next: number) => {
      const safe = Number.isFinite(next) && next >= 1 ? Math.floor(next) : 1;
      setState({ page: safe } as Partial<ConstructionListRequest<TFilters>>);
    },
    [setState]
  );

  const setPageSize = useCallback(
    (size: number) => {
      const safe = Number.isFinite(size) && size >= 1 ? Math.floor(size) : pageSize;
      setState({ page_size: safe, page: 1 } as Partial<ConstructionListRequest<TFilters>>);
    },
    [pageSize, setState]
  );

  const clearFilters = useCallback(() => {
    // `setState`-и `useQueryState` калиди баробари пешфарзро аз URL ҳазф
    // мекунад, бинобар ин фиристодани ҳамаи пешфарзҳо суроғаро тоза мекунад.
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
