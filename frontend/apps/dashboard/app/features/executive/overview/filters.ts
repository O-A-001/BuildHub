"use client";

// Филтрҳои УМУМИИ экранҳои Маркази назорат (Phase 10.2–10.4).
//
// *** ЧАРО ФИЛТРҲО ДАР URL ЗИНДАГӢ МЕКУНАНД (§25) ***
// Роҳбар экранро ба ҳамкораш мефиристад ва ҳамон рақамҳоро интизор аст.
// Ҳолати дохилии `useState` инро номумкин мекард: истинод ҳамеша «30 рӯзи
// охири шумо»-ро мекушод, на давраи интихобшуда. Ғайр аз ин пас аз
// `reload`-и браузер филтрҳо барқарор мешаванд — тести ҳамин ҷо инро мебандад.
//
// *** ПЕШФАРЗ = ПЕШФАРЗИ BACKEND ***
// `EXECUTIVE_DEFAULT_PERIOD` аз `@buildhub/types` меояд ва он худаш бо
// `services_engine.DEFAULT_PERIOD` дар тести қарордод баста аст. Такрори
// сатри `"30d"` ин ҷо ду манбаи ҳақиқат месохт.

import { useCallback, useMemo } from "react";
import {
  EXECUTIVE_DEFAULT_PERIOD,
  EXECUTIVE_PERIODS,
  type ExecutivePeriod,
  type ExecutiveQueryParams,
} from "@buildhub/types";
import { useQueryState } from "../../../components/unit/useQueryState";

/**
 * Пешфарзи филтрҳо.
 *
 * Ҳамаашон сатранд — `useQueryState` аз рӯи навъи пешфарз кодкуниро интихоб
 * мекунад ва қимати ба пешфарз баробар аз URL ҲАЗФ мешавад (яъне
 * `?period=30d` дар суроға пайдо намешавад ва истинод тоза мемонад).
 */
export const EXECUTIVE_FILTER_DEFAULTS = {
  period: EXECUTIVE_DEFAULT_PERIOD as string,
  date_from: "",
  date_to: "",
  project: "",
  portfolio: "",
};

export type ExecutiveFilters = typeof EXECUTIVE_FILTER_DEFAULTS;

/** Оё коди давра ба луғати backend мансуб аст? */
export function isExecutivePeriod(code: string): code is ExecutivePeriod {
  return (EXECUTIVE_PERIODS as readonly string[]).includes(code);
}

/**
 * Филтрҳоро ба параметрҳои дархост табдил медиҳад.
 *
 * Қимати холӣ УМУМАН намеравад: `?project=` (холӣ) дар DRF ба
 * `UUIDField` мерасид ва 400 медод. Санаҳо танҳо ҳангоми `period=custom`
 * фиристода мешаванд — backend барои давраҳои дигар онҳоро сарфи назар
 * мекунад, вале фиристодани онҳо калиди кэшро бе фоида мешикаст.
 */
export function toExecutiveParams(filters: ExecutiveFilters): ExecutiveQueryParams {
  const params: ExecutiveQueryParams = {};
  if (isExecutivePeriod(filters.period)) params.period = filters.period;
  if (filters.period === "custom") {
    if (filters.date_from !== "") params.date_from = filters.date_from;
    if (filters.date_to !== "") params.date_to = filters.date_to;
  }
  if (filters.project !== "") params.project = filters.project;
  if (filters.portfolio !== "") params.portfolio = filters.portfolio;
  return params;
}

export interface ExecutiveFilterState {
  filters: ExecutiveFilters;
  setFilters: (patch: Partial<ExecutiveFilters>) => void;
  params: ExecutiveQueryParams;
  /** Калиди устувори `deps` барои `useExecutiveQuery`. */
  key: string;
}

export function useExecutiveFilters(): ExecutiveFilterState {
  const [state, setState] = useQueryState<ExecutiveFilters>(EXECUTIVE_FILTER_DEFAULTS);

  const filters = useMemo<ExecutiveFilters>(
    () => ({
      period: isExecutivePeriod(state.period) ? state.period : EXECUTIVE_DEFAULT_PERIOD,
      date_from: state.date_from,
      date_to: state.date_to,
      project: state.project,
      portfolio: state.portfolio,
    }),
    [state.date_from, state.date_to, state.period, state.portfolio, state.project]
  );

  const params = useMemo(() => toExecutiveParams(filters), [filters]);

  const setFilters = useCallback(
    (patch: Partial<ExecutiveFilters>) => {
      setState(patch);
    },
    [setState]
  );

  return { filters, setFilters, params, key: JSON.stringify(params) };
}
