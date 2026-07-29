"use client";

// Хониши маълумот бо ҲИМОЯИ ҶАВОБИ КӮҲНА.
//
// МУАММОИ ВОҚЕӢ (дар Phase 2 дар `units/page.tsx` пайдо шуд). Корбар филтрро
// зуд иваз мекунад: дархости №1 (вазнин) ва дархости №2 (сабук) ҳамзамон дар
// парвозанд. №2 аввал ҷавоб медиҳад, баъд №1 меояд ва натиҷаи дурустро
// МЕПӮШОНАД — дар ҷадвал маълумоте пайдо мешавад, ки ба филтри ҷорӣ мувофиқ
// нест. Ин камбудӣ он ҷо бо ҳисобкунаки навбат (`requestSeq`) ҳал шуд; ҳамин
// ҷо он ҳамчун қоидаи умумии ҳамаи хониши CRM гузошта мешавад.
//
// ЧАРО ҲАМ `AbortController` ВА ҲАМ ҲИСОБКУНАК:
//   * `AbortController` дархости шабакаро қатъ мекунад ва трафикро сарфа
//     мекунад — вале метод-ҳои `ApiClient` ҳоло `AbortSignal` ҚАБУЛ
//     НАМЕКУНАНД, бинобар ин барои онҳо бекоркунӣ то ҳадде декоративӣ аст;
//   * ҳисобкунаки навбат аз ҳама вобаста НЕСТ: ҳатто агар дархост воқеан қатъ
//     нашуда бошад, ҷавоби он ба state НАМЕНИШИНАД. Маҳз ҳамин қисм камбудиро
//     ҳал мекунад ва бинобар ин ҳатмист.
//
// `AbortError` хато НЕСТ — дархостро худи мо бекор кардем ва корбар набояд
// огоҳии сурх бинад.

import { useCallback, useEffect, useRef, useState } from "react";
import { isAbortError } from "../errors";

/** Функсияи хониш. `signal` ба `fetch`-и хом дода мешавад, агар имкон бошад. */
export type CrmFetcher<T> = (signal: AbortSignal) => Promise<T>;

/** Навсозии қимат — қимати нав ё функсия аз қимати пешина. */
export type CrmDataUpdate<T> = T | null | ((previous: T | null) => T | null);

export interface CrmQueryOptions {
  /**
   * Оё дархост умуман иҷро шавад.
   *
   * `false` — масалан то интихоб шудани ID-и волид. Дархости ҷорӣ бекор
   * мешавад ва `loading` ба `false` мегузарад.
   */
  enabled?: boolean;
  /**
   * Вобастагиҳо — айнан мисли `useEffect`.
   *
   * ДАРОЗИИ МАССИВ БОЯД ДАР ҲАР RENDER ЯКХЕЛА БОШАД (талаботи худи React).
   * Барои қиматҳои мураккаб як сатри серияшуда диҳед, масалан
   * `[JSON.stringify(filters)]`.
   */
  deps?: readonly unknown[];
  /**
   * Ҳангоми боркунии нав маълумоти пешинаро дар экран нигоҳ доштан.
   *
   * `true` барои ҷадвалҳо хуб аст (сатрҳо намепаранд ва ҷои онҳо намеларзад);
   * `false` барои саҳифаи тафсилот, ки маълумоти объекти ДИГАР набояд лаҳзае
   * намоён монад.
   */
  keepPreviousData?: boolean;
}

export interface CrmQueryState<T> {
  data: T | null;
  error: unknown;
  loading: boolean;
  /** Хониши такрорӣ бо ҳамон вобастагиҳо. */
  reload: () => void;
  /**
   * Навиштани дастии маълумот (масалан ҷавоби mutation).
   *
   * Ин даъват давраи хониши ҷориро ХОТИМА медиҳад: дархости парвозкунанда
   * бекор мешавад ва ҷавоби он қабул намегардад. Вагарна ҷавоби кӯҳна
   * маълумоти навтарини серверро мепӯшонд — маҳз ҳамон камбудие, ки ин hook
   * бартараф мекунад.
   */
  setData: (update: CrmDataUpdate<T>) => void;
}

export function useCrmQuery<T>(
  fetcher: CrmFetcher<T>,
  options: CrmQueryOptions = {}
): CrmQueryState<T> {
  const { enabled = true, deps = [], keepPreviousData = false } = options;

  const [data, setDataState] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState<boolean>(enabled);
  const [reloadToken, setReloadToken] = useState(0);

  // Рақами дархости охирин. Ҳар хониши нав онро зиёд мекунад; ҷавоб танҳо он
  // гоҳ қабул мешавад, ки рақами он ҳанӯз ҷорӣ бошад.
  const seqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  // `fetcher` дар ҳар render функсияи НАВ аст. Агар онро ба вобастагиҳо
  // мегузоштем, ҳар render дархости нав мезод. Бинобар ин нусхаи охирин дар
  // ref нигоҳ дошта мешавад; effect-и навсозӣ БОЛОТАР аз effect-и хониш эълон
  // шудааст, ва React effect-ҳоро бо тартиби эълон иҷро мекунад — яъне ҳангоми
  // оғози хониш дар ref ҳамеша нусхаи тоза аст.
  const fetcherRef = useRef<CrmFetcher<T>>(fetcher);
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
      // Ҳар ҷавоби парвозкунанда бояд рад шавад: корбар аллакай ба ҳолати
      // «дархост лозим нест» гузашт.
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
        // Бекоркунӣ хато нест — на онро нишон медиҳем ва на `loading`-ро
        // мебандем: ба ҷои ин дархост аллакай дархости навтар оғоз шудааст.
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
    // `deps` аз тарафи даъваткунанда меояд ва дарозии он бояд устувор бошад.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, keepPreviousData, reloadToken, ...deps]);

  const reload = useCallback(() => {
    setReloadToken((token) => token + 1);
  }, []);

  const setData = useCallback((update: CrmDataUpdate<T>) => {
    // Давраи хониши ҷориро мебандем: рақамро зиёд мекунем (ҷавоби кӯҳна рад
    // мешавад) ва дархостро бекор мекунем.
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
