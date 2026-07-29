"use client";

// Ҳолати филтрҳои таҳлил дар URL.
//
// ЧАРО `useCrmList` истифода НАМЕШАВАД: он барои рӯйхати САҲИФАБАНДИШУДА сохта
// шудааст (`page`, `page_size`, `Paginated<T>`), вале ҳеҷ як аз ҳашт endpoint-и
// таҳлил саҳифабандӣ надорад — онҳо як объекти ҷамъбастӣ бармегардонанд.
// Бинобар ин ин ҷо ҳамон қабати поёнӣ (`useQueryState`) бевосита истифода
// мешавад ва ҳеҷ мафҳуми бегонаи «саҳифа» ба таҳлил ворид намегардад.
//
// ФИЛТР ДАР URL ҳамон се фоидаро медиҳад, ки дар рӯйхатҳо: пайванди ҳисоботи
// филтршуда ба ҳамкор фиристода мешавад, тугмаи «бозгашт» кор мекунад, ва
// навсозии саҳифа интихобро несту нобуд намекунад.

import { useCallback, useMemo } from "react";
import type { CrmAnalyticsFilters } from "@buildhub/types";
import { useQueryState } from "../../../components/unit/useQueryState";
import {
  ANALYTICS_FILTER_DEFAULTS,
  activeFilterCount,
  filterKey,
  isValidRange,
  toAnalyticsParams,
  type AnalyticsFilterState,
} from "./filters";

export interface AnalyticsFiltersState {
  filters: AnalyticsFilterState;
  /** Он чизе, ки воқеан ба API меравад (калидҳои холӣ партофта шудаанд). */
  params: CrmAnalyticsFilters;
  /** Калиди устувори `deps`-и `useCrmQuery`. */
  key: string;
  setFilter: <K extends keyof AnalyticsFilterState>(
    field: K,
    value: AnalyticsFilterState[K]
  ) => void;
  /** Якчанд майдонро якбора мегузорад (масалан лоиҳа + тоза кардани бино). */
  patch: (values: Partial<AnalyticsFilterState>) => void;
  clear: () => void;
  activeCount: number;
  hasActive: boolean;
  /** `false` = санаи оғоз аз санаи анҷом дертар аст. */
  rangeValid: boolean;
}

export function useAnalyticsFilters(): AnalyticsFiltersState {
  const [state, setState] = useQueryState<AnalyticsFilterState>(ANALYTICS_FILTER_DEFAULTS);

  const patch = useCallback(
    (values: Partial<AnalyticsFilterState>) => {
      setState(values);
    },
    [setState]
  );

  const setFilter = useCallback(
    <K extends keyof AnalyticsFilterState>(field: K, value: AnalyticsFilterState[K]) => {
      // Иваз кардани лоиҳа бинои интихобшударо бемаъно мекунад: бинои лоиҳаи
      // дигар ба сервер рафта, 404 мегирифт. Барои ҳамин он ҳамон лаҳза тоза
      // мешавад — ин ҳамон қоидаи «филтри волид фарзандро тоза мекунад».
      if (field === "project") {
        setState({ project: value as string, building: "" });
        return;
      }
      // Объект қадам ба қадам сохта мешавад, на бо калиди ҳисобшаванда:
      // `{ [field]: value }` барои TypeScript `Record<string, ...>` мешавад ва
      // `as`-и васеъ талаб мекард — ин ҷо ҳеҷ cast лозим нест.
      const patchValue: Partial<AnalyticsFilterState> = {};
      patchValue[field] = value;
      setState(patchValue);
    },
    [setState]
  );

  const clear = useCallback(() => {
    setState(ANALYTICS_FILTER_DEFAULTS);
  }, [setState]);

  const params = useMemo(() => toAnalyticsParams(state), [state]);
  const key = useMemo(() => filterKey(state), [state]);
  const activeCount = useMemo(() => activeFilterCount(state), [state]);
  const rangeValid = useMemo(() => isValidRange(state), [state]);

  return useMemo(
    () => ({
      filters: state,
      params,
      key,
      setFilter,
      patch,
      clear,
      activeCount,
      hasActive: activeCount > 0,
      rangeValid,
    }),
    [activeCount, clear, key, params, patch, rangeValid, setFilter, state]
  );
}
