"use client";

// Навиштан (POST/PATCH/DELETE) бо ҳимояи submit-и ДУКАРАТА ва коркарди 409 —
// ҳамон нақшаи `useConstructionMutation` (Phase 5).
//
// Қулф дар `ref` ФАВРАН гузошта мешавад (на `disabled`-и тугма): байни клики
// аввал ва render-и нав клики дуюм намегузарад.

import { useCallback, useEffect, useRef, useState } from "react";
import type { ApiClientError } from "@buildhub/api-client";
import { isDomainConflictError, isStaleVersionError } from "../errors";

export type EquipmentMutationOutcome<TResult> =
  | { status: "success"; data: TResult }
  | { status: "error"; error: unknown }
  /** Дархости пешина ҳанӯз тамом нашудааст — дуюмаш иҷро НАШУД. */
  | { status: "busy" };

export interface EquipmentMutationOptions<TArgs extends readonly unknown[], TResult> {
  onSuccess?: (data: TResult, ...args: TArgs) => void;
  onError?: (error: unknown, ...args: TArgs) => void;
  /** 409 `stale_version` — диалоги «нав кунед» лозим аст; `onError` низ меравад. */
  onStale?: (error: ApiClientError, ...args: TArgs) => void;
  /** 409-и ДОМЕН — «нав кунед» кӯмак намекунад, сабаб дар маълумот аст. */
  onDomainConflict?: (error: ApiClientError, ...args: TArgs) => void;
}

export interface EquipmentMutationState<TArgs extends readonly unknown[], TResult> {
  mutate: (...args: TArgs) => Promise<EquipmentMutationOutcome<TResult>>;
  loading: boolean;
  error: unknown;
  reset: () => void;
}

export function useEquipmentMutation<TArgs extends readonly unknown[], TResult>(
  mutator: (...args: TArgs) => Promise<TResult>,
  options: EquipmentMutationOptions<TArgs, TResult> = {}
): EquipmentMutationState<TArgs, TResult> {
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
    async (...args: TArgs): Promise<EquipmentMutationOutcome<TResult>> => {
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
