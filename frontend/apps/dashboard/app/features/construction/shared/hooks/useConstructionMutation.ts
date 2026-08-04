"use client";

// Навиштан (POST/PATCH/DELETE) бо ҳимояи submit-и ДУКАРАТА ва коркарди 409.
//
// *** ЧАРО ҚУЛФ ДАР `ref`, НА `disabled`-и ТУГМА ***
// Дар модули сохтмон қариб ҳар mutation амали БЕБОЗГАШТ аст: тасдиқи
// ченкунии пешрафт, гузаронидани вазифа ба `verified`, содир кардани ҳуҷҷат.
// Тугмаи `disabled` кофӣ НЕСТ: байни клики аввал ва render-и нав чанд
// миллисония ҳаст, ва дар ҳамон фосила клики дуюм мегузарад — ду дархост, ду
// сатр, ду сабти таърих. Қулф дар `ref` ФАВРАН, дар ҳамон tick, гузошта
// мешавад ва ҳеҷ render интизор намешавад.
//
// *** OPTIMISTIC LOCKING ***
// Ҳар mutation-и объекти versioned бояд `expected_version` дошта бошад
// (`apps/common/versioning.py`). Онро худи mutator мегузорад. Вазифаи ин hook
// он аст, ки ҷавоби 409 `stale_version`-ро ҶУДО кунад ва ба UI имкони кушодани
// `ConstructionVersionConflictDialog`-ро диҳад.
//
// *** ЧАРО `onDomainConflict` ҶУДО АСТ ***
// Дар сохтмон ду хатои 409-и ДИГАР ҳам ҳаст: `daily_report_already_exists` ва
// `document_revision_conflict`. Барои онҳо «саҳифаро нав кунед ва такрор
// кунед» маслиҳати нодуруст аст — такрор ҳамон натиҷаро медиҳад. Агар ҳарду
// ба як callback мерафтанд, корбар диалоги «нав кунед»-ро мегирифт ва бефоида
// давр мезад.

import { useCallback, useEffect, useRef, useState } from "react";
import type { ApiClientError } from "@buildhub/api-client";
import { isDomainConflictError, isStaleVersionError } from "../errors";

/**
 * Натиҷаи як даъвати `mutate`.
 *
 * Ҷудокунии ошкоро лозим аст: `null`-и оддӣ ба саволи «дархост рад шуд ё хато
 * дод?» ҷавоб намедиҳад, ва барои mutator-и `void` умуман фарқ намекард.
 */
export type ConstructionMutationOutcome<TResult> =
  | { status: "success"; data: TResult }
  | { status: "error"; error: unknown }
  /** Дархости пешина ҳанӯз тамом нашудааст — дуюмаш иҷро НАШУД. */
  | { status: "busy" };

export interface ConstructionMutationOptions<TArgs extends readonly unknown[], TResult> {
  onSuccess?: (data: TResult, ...args: TArgs) => void;
  onError?: (error: unknown, ...args: TArgs) => void;
  /**
   * 409 `stale_version` — маълумот аз ҷониби корбари дигар тағйир ёфт.
   *
   * UI бояд `ConstructionVersionConflictDialog`-ро кушояд. Агар ин callback
   * дода шавад, `onError` низ даъват МЕШАВАД — паёми хато ба ҳар ҳол лозим аст.
   */
  onStale?: (error: ApiClientError, ...args: TArgs) => void;
  /**
   * 409-и ДОМЕН (`daily_report_already_exists`, `document_revision_conflict`).
   *
   * Ин ҷо «нав кунед» кӯмак намекунад: корбар бояд ба сатри МАВҶУДА гузарад ё
   * маълумотро иваз кунад.
   */
  onDomainConflict?: (error: ApiClientError, ...args: TArgs) => void;
}

export interface ConstructionMutationState<TArgs extends readonly unknown[], TResult> {
  mutate: (...args: TArgs) => Promise<ConstructionMutationOutcome<TResult>>;
  loading: boolean;
  error: unknown;
  /** Хаторо тоза мекунад (масалан ҳангоми кушодани форма аз нав). */
  reset: () => void;
}

export function useConstructionMutation<TArgs extends readonly unknown[], TResult>(
  mutator: (...args: TArgs) => Promise<TResult>,
  options: ConstructionMutationOptions<TArgs, TResult> = {}
): ConstructionMutationState<TArgs, TResult> {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const inFlightRef = useRef(false);
  const mountedRef = useRef(true);

  // Ҳамон сабаби `useConstructionQuery`: `mutator` ва callback-ҳо дар ҳар
  // render нав мешаванд, вале `mutate` бояд identity-и устувор дошта бошад, то
  // ба вобастагиҳои `useEffect`-и даъваткунанда лаппиш надиҳад.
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
    async (...args: TArgs): Promise<ConstructionMutationOutcome<TResult>> => {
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
        else if (isDomainConflictError(raised)) {
          optionsRef.current.onDomainConflict?.(raised, ...args);
        }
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
