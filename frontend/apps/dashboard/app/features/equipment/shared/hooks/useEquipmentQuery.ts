"use client";

// Хониши маълумот бо ҲИМОЯИ ҶАВОБИ КӮҲНА — ҳамон нақшаи
// `useConstructionQuery` (Phase 5), такрор барои сарҳади тозаи домен.
//
// Ду ҳимоя якҷоя кор мекунанд:
//   * `AbortController` дархости шабакаро қатъ мекунад (агар имкон бошад);
//   * ҳисобкунаки навбат ҷавоби дархости КӮҲНАРО ба state намегузорад —
//     маҳз ҳамин қисм ҳатмист, зеро методҳои `ApiClient` ҳоло `AbortSignal`
//     қабул намекунанд.
//
// `AbortError` хато НЕСТ — дархостро худи мо бекор кардем.

import { useCallback, useEffect, useRef, useState } from "react";
import { isAbortError } from "../errors";

export type EquipmentFetcher<T> = (signal: AbortSignal) => Promise<T>;

export type EquipmentDataUpdate<T> = T | null | ((previous: T | null) => T | null);

export interface EquipmentQueryOptions {
  /** Оё дархост умуман иҷро шавад (масалан то маълум шудани ID). */
  enabled?: boolean;
  /** Вобастагиҳо — дарозии массив дар ҳар render якхела бошад. */
  deps?: readonly unknown[];
  /** Ҳангоми боркунии нав маълумоти пешинаро нигоҳ доштан (ҷадвалҳо). */
  keepPreviousData?: boolean;
}

export interface EquipmentQueryState<T> {
  data: T | null;
  error: unknown;
  loading: boolean;
  reload: () => void;
  /** Навиштани дастии маълумот (масалан ҷавоби mutation). */
  setData: (update: EquipmentDataUpdate<T>) => void;
}

export function useEquipmentQuery<T>(
  fetcher: EquipmentFetcher<T>,
  options: EquipmentQueryOptions = {}
): EquipmentQueryState<T> {
  const { enabled = true, deps = [], keepPreviousData = false } = options;

  const [data, setDataState] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState<boolean>(enabled);
  const [reloadToken, setReloadToken] = useState(0);

  const seqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  // `fetcher` дар ҳар render функсияи НАВ аст — нусхаи охирин дар ref.
  const fetcherRef = useRef<EquipmentFetcher<T>>(fetcher);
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

  const setData = useCallback((update: EquipmentDataUpdate<T>) => {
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
