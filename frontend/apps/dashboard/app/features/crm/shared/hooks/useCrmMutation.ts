"use client";

// Навиштан (POST/PATCH/DELETE) бо ҳимояи submit-и ДУКАРАТА.
//
// ЧАРО ИН МУҲИМ АСТ. Дар CRM қариб ҳар mutation амали БЕБОЗГАШТ аст: сохтани
// deal, банд кардани объект, табдили lead. Агар корбар тугмаро ду бор занад (ё
// шабака суст бошад ва ӯ бетоқат шавад), ду дархост меравад ва ду сатр сохта
// мешавад. Тугмаи `disabled` кофӣ НЕСТ: байни клики аввал ва render-и нав чанд
// миллисония ҳаст, ва дар ҳамон фосила клики дуюм мегузарад. Бинобар ин қулф
// дар `ref` аст — он ФАВРАН, дар ҳамон tick, гузошта мешавад.
//
// OPTIMISTIC LOCKING. Ҳар mutation-и объекти versioned бояд `expected_version`
// дошта бошад. Онро худи mutator мегузорад (`http.withVersion` ё `versioned`-и
// `@buildhub/api-client`). Вазифаи ин hook он аст, ки ҷавоби 409
// `stale_version`-ро ҶУДО кунад ва ба UI имкони кушодани диалоги ихтилофро
// диҳад — вагарна корбар танҳо огоҳии умумӣ мебинад ва намедонад, ки маълумоти
// ӯ кӯҳна шудааст.

import { useCallback, useEffect, useRef, useState } from "react";
import type { ApiClientError } from "@buildhub/api-client";
import { isStaleVersionError } from "../errors";

/**
 * Натиҷаи як даъвати `mutate`.
 *
 * Ҷудокунии ошкоро лозим аст: `null`-и оддӣ ба саволи «дархост рад шуд ё
 * хато дод?» ҷавоб намедиҳад, ва барои mutator-и `void` умуман фарқ намекард.
 */
export type CrmMutationOutcome<TResult> =
  | { status: "success"; data: TResult }
  | { status: "error"; error: unknown }
  /** Дархости пешина ҳанӯз тамом нашудааст — дуюмаш иҷро НАШУД. */
  | { status: "busy" };

export interface CrmMutationOptions<TArgs extends readonly unknown[], TResult> {
  onSuccess?: (data: TResult, ...args: TArgs) => void;
  onError?: (error: unknown, ...args: TArgs) => void;
  /**
   * 409 `stale_version` — маълумот аз ҷониби корбари дигар тағйир ёфт.
   *
   * UI бояд диалоги ихтилофро кушояд ё сатрро аз нав бор кунад. Агар ин
   * callback дода шавад, `onError` низ даъват МЕШАВАД — паёми хато ба ҳар ҳол
   * лозим аст.
   */
  onStale?: (error: ApiClientError, ...args: TArgs) => void;
}

export interface CrmMutationState<TArgs extends readonly unknown[], TResult> {
  mutate: (...args: TArgs) => Promise<CrmMutationOutcome<TResult>>;
  loading: boolean;
  error: unknown;
  /** Хаторо тоза мекунад (масалан ҳангоми кушодани форма аз нав). */
  reset: () => void;
}

export function useCrmMutation<TArgs extends readonly unknown[], TResult>(
  mutator: (...args: TArgs) => Promise<TResult>,
  options: CrmMutationOptions<TArgs, TResult> = {}
): CrmMutationState<TArgs, TResult> {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const inFlightRef = useRef(false);
  const mountedRef = useRef(true);

  // Ҳамон сабаби `useCrmQuery`: `mutator` ва callback-ҳо дар ҳар render нав
  // мешаванд, вале `mutate` бояд identity-и устувор дошта бошад, то ба
  // вобастагиҳои `useEffect`-и даъваткунанда лаппиш надиҳад.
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

  const mutate = useCallback(async (...args: TArgs): Promise<CrmMutationOutcome<TResult>> => {
    // Қулфи фаврӣ — БЕ `await` пеш аз он, вагарна ду даъвати паиҳам ҳарду
    // мегузаштанд.
    if (inFlightRef.current) return { status: "busy" };
    inFlightRef.current = true;

    if (mountedRef.current) {
      setLoading(true);
      setError(null);
    }

    try {
      const data = await mutatorRef.current(...args);
      // Пас аз unmount ба state НАМЕНАВИСЕМ (огоҳии React ва «ништи» ҳолат),
      // вале callback-и муваффақият ба ҳар ҳол даъват мешавад: он метавонад
      // роҳи навбатиро кушояд ё рӯйхати саҳифаи волидро нав кунад.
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
  }, []);

  const reset = useCallback(() => {
    setError(null);
    setLoading(false);
  }, []);

  return { mutate, loading, error, reset };
}
