"use client";

// Боркунии МЕТАДОДАИ филтрҳо (`/apartments/filter-options/`).
//
// ЧАРО HOOK-И ҶУДОГОНА, НА ҚИСМИ `useApartmentCatalog`:
//
//   1. Ду дархост давраи ҳаёти ГУНОГУН доранд. Каталог ба ҳар тағйири филтр,
//      тартиб ва саҳифа аз нав меравад; метадода ТАНҲО вақте, ки лоиҳа ё бино
//      иваз мешавад. Якҷоя кардани онҳо ба ҳар клики «саҳифаи 2» як дархости
//      беҳудаи метадода меовард.
//   2. Нокомии метадода набояд каталогро бикушад. Агар ин дархост афтад,
//      рӯйхати натиҷаҳо ҳамон тавр кор мекунад — танҳо панели филтр вариантҳо
//      надорад. Аз ҳамин сабаб ҳолати `status`/`error`-и ҶУДОГОНА дорад.
//
// КАМБУДИИ ТАЪРИХӢ, ки ҳамин ҷо БАСТА мешавад: `fetchApartmentFilterOptions`
// эълон шуда буд, вале ҲЕҶ ҶО ДАЪВАТ НАМЕШУД — endpoint сохта, тест карда ва
// ҳеҷ гоҳ истифода нашуда буд. Ба ҷои он панел `catalog.data.filters`-ро
// (филтрҳои ТАТБИҚШУДА) ҳамчун вариантҳо мехонд ва рӯи `options.area.min`
// меафтод.

import { useCallback, useEffect, useRef, useState } from "react";

import {
  fetchApartmentFilterOptions,
  isAbortedApartmentError,
  type ApartmentFilterOptionsFetcher,
} from "./api";
import type { ApartmentApiError, ApartmentFilterOptions } from "./types";

export type ApartmentFilterOptionsStatus = "loading" | "ready" | "error";

export interface UseApartmentFilterOptionsInput {
  locale: string;
  /** Лоиҳаи ҷорӣ — тағйири он боркунии навро ба вуҷуд меорад. */
  project: string;
  /** Бинои ҷорӣ — тағйири он боркунии навро ба вуҷуд меорад. */
  building: string;
  /** Метадодаи SSR (агар саҳифа онро пешакӣ гирифта бошад). */
  initialData?: ApartmentFilterOptions | null;
  fetcher?: ApartmentFilterOptionsFetcher;
  previewToken?: string | null;
}

export interface ApartmentFilterOptionsController {
  data: ApartmentFilterOptions | null;
  status: ApartmentFilterOptionsStatus;
  error: ApartmentApiError | null;
  /** Шумораи дархостҳои воқеан оғозшуда (диагностика ва тест). */
  requests: number;
  reload: () => void;
}

interface InternalState {
  data: ApartmentFilterOptions | null;
  status: ApartmentFilterOptionsStatus;
  error: ApartmentApiError | null;
}

/** Калиди устувори дархост: танҳо он чизе, ки ба ҷавоб таъсир мерасонад. */
function optionsKey(locale: string, project: string, building: string): string {
  // Бе лоиҳа бино ба backend намеравад, пас он набояд ба калид ҳам афтад —
  // вагарна `building=x` (бе лоиҳа) дархости такрории якхеларо мекард.
  const scopedBuilding = project === "" ? "" : building;
  return `${locale}|${project}|${scopedBuilding}`;
}

export function useApartmentFilterOptions(
  input: UseApartmentFilterOptionsInput,
): ApartmentFilterOptionsController {
  const {
    locale,
    project,
    building,
    initialData = null,
    fetcher = fetchApartmentFilterOptions,
    previewToken = null,
  } = input;

  const key = optionsKey(locale, project, building);

  // Метадодаи SSR ба доираи лаҳзаи MOUNT мувофиқ аст: саҳифа онро маҳз барои
  // ҳамон `project`/`building` мегирад, ки URL дар ҳамон дархост дошт.
  // Бинобар ин муқоиса бо калиди render-и АВВАЛ меравад — вагарна кушодани
  // `/apartments?project=navruz` фавран як дархости такрории беҳуда мекард.
  const hasInitial = initialData !== null;

  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const previewRef = useRef(previewToken);
  previewRef.current = previewToken;

  const [state, setState] = useState<InternalState>(() => ({
    data: initialData,
    status: hasInitial ? "ready" : "loading",
    error: null,
  }));
  const [requests, setRequests] = useState(0);
  const [reloadToken, setReloadToken] = useState(0);

  const servedKeyRef = useRef<string | null>(hasInitial ? key : null);
  const sequenceRef = useRef(0);
  const appliedRef = useRef(0);

  useEffect(() => {
    if (reloadToken === 0 && servedKeyRef.current === key) return;
    servedKeyRef.current = null;

    const sequence = sequenceRef.current + 1;
    sequenceRef.current = sequence;
    const controller = new AbortController();

    // Маълумоти пештара НИГОҲ дошта мешавад: ҳангоми иваз шудани лоиҳа панели
    // филтр набояд лаҳзае тамоман холӣ шавад (ҷаҳиши тарҳ).
    setState((previous) => ({ data: previous.data, status: "loading", error: null }));
    setRequests((count) => count + 1);

    void fetcherRef.current({
      locale,
      project,
      // Бино танҳо дар доираи лоиҳа фиристода мешавад (ҳамон қоидаи `key`).
      building: project === "" ? "" : building,
      signal: controller.signal,
      previewToken: previewRef.current,
    }).then((result) => {
      if (controller.signal.aborted) return;
      // Ҷавоби кӯҳна, ки дертар расид, ҳеҷ гоҳ рӯи ҷавоби нав намеафтад.
      if (sequence <= appliedRef.current) return;
      appliedRef.current = sequence;

      if (result.ok) {
        setState({ data: result.data, status: "ready", error: null });
        return;
      }
      if (isAbortedApartmentError(result.error.code)) return;
      setState((previous) => ({
        data: previous.data,
        status: "error",
        error: result.error,
      }));
    });

    return () => controller.abort();
  }, [key, locale, project, building, reloadToken]);

  const reload = useCallback(() => {
    setReloadToken((token) => token + 1);
  }, []);

  return { data: state.data, status: state.status, error: state.error, requests, reload };
}
