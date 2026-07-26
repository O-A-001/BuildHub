"use client";

// FALLBACK-и маҳаллӣ.
//
// Мувофиқи вазифа `useQueryState` ба агенти дигар тааллуқ дорад ва бояд аз
// `../../components/useQueryState` ворид карда шавад. Ҳангоми навиштани ин код
// он файл вуҷуд надошт, бинобар ин нусхаи ҳадди ақал дар папкаи худи модул
// нигоҳ дошта мешавад. API айнан ҳамон аст:
//
//   const [state, setState] = useQueryState<{...}>(defaults)
//
// Ҳолат дар query string нигоҳ дошта мешавад: кӯпӣ кардани URL филтрҳоро
// нигоҳ медорад ва тугмаи «бозгашт»-и браузер кор мекунад.

import { useCallback, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export type QueryStateValue = string | number | boolean;

function decode<T extends QueryStateValue>(raw: string, fallback: T): T {
  if (typeof fallback === "number") {
    const parsed = Number(raw);
    return (Number.isFinite(parsed) ? (parsed as T) : fallback);
  }
  if (typeof fallback === "boolean") return ((raw === "1" || raw === "true") as unknown as T);
  return raw as T;
}

function encode(value: QueryStateValue): string {
  if (typeof value === "boolean") return value ? "1" : "0";
  return String(value);
}

export function useQueryState<T extends Record<string, QueryStateValue>>(
  defaults: T
): [T, (patch: Partial<T>) => void] {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();

  const state = useMemo(() => {
    const params = new URLSearchParams(search);
    const next = { ...defaults };
    for (const key of Object.keys(defaults)) {
      const raw = params.get(key);
      const fallback = defaults[key];
      if (raw === null || fallback === undefined) continue;
      // decode() қимати ҳамон навъро бармегардонад, ки fallback дорад;
      // TypeScript инро аз рӯи generic-и T исбот карда наметавонад.
      next[key as keyof T] = decode(raw, fallback) as T[keyof T];
    }
    return next;
    // `defaults` дар ҳар render объекти нав аст — вобастагӣ ба сатри query кофист.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const setState = useCallback(
    (patch: Partial<T>) => {
      const params = new URLSearchParams(search);
      for (const [key, value] of Object.entries(patch)) {
        if (value === undefined) continue;
        const fallback = defaults[key];
        const encoded = encode(value as QueryStateValue);
        const isDefault = fallback !== undefined && encoded === encode(fallback);
        if (encoded === "" || isDefault) params.delete(key);
        else params.set(key, encoded);
      }
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pathname, router, search]
  );

  return [state, setState];
}
