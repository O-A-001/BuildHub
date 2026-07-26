"use client";

// Ҳамоҳангсозии филтрҳо/саҳифа бо сатри дархости URL.
//
// Чаро: истиноди саҳифа бояд ҳамон натиҷаро кушояд (share/bookmark/back).
// Қиматҳое, ки ба пешфарз баробаранд, ба URL НАВИШТА НАМЕШАВАНД — то суроға
// тоза монад.
//
// ДИҚҚАТ: `useSearchParams` дар App Router боиси prerender-и динамикӣ мешавад,
// бинобар ин ҳар саҳифае, ки ин hook-ро истифода мебарад, бояд дар
// `<Suspense>` печонида шавад.

import { useCallback, useMemo, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export interface QueryState<K extends string> {
  /** Қиматҳои ҷорӣ (ҳамеша пур — пешфарз ё аз URL). */
  values: Record<K, string>;
  /** Якчанд калидро якбора мегузорад (қимати холӣ = тоза кардан). */
  setValues: (patch: Partial<Record<K, string>>) => void;
  /** Як калид (қулай барои `onChange`). */
  setValue: (key: K, value: string) => void;
  /** Ҳамаро ба пешфарз бармегардонад. */
  reset: () => void;
}

export function useQueryState<K extends string>(
  defaults: Readonly<Record<K, string>>
): QueryState<K> {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Пешфарзҳо як маротиба «ях мекунанд»: агар объект дар ҳар render нав сохта
  // шавад, вобастагиҳои useMemo/useCallback беҳуда тағйир меёфтанд.
  const defaultsRef = useRef(defaults);
  const search = searchParams.toString();

  const values = useMemo(() => {
    const params = new URLSearchParams(search);
    const out: Record<K, string> = { ...defaultsRef.current };
    for (const key of Object.keys(defaultsRef.current) as K[]) {
      const raw = params.get(key);
      if (raw !== null) out[key] = raw;
    }
    return out;
  }, [search]);

  const setValues = useCallback(
    (patch: Partial<Record<K, string>>) => {
      const params = new URLSearchParams(search);
      for (const [rawKey, rawValue] of Object.entries(patch)) {
        const key = rawKey as K;
        const value = rawValue as string | undefined;
        if (value === undefined) continue;
        if (value === "" || value === defaultsRef.current[key]) params.delete(key);
        else params.set(key, value);
      }
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, search]
  );

  const setValue = useCallback((key: K, value: string) => setValues({ [key]: value } as Partial<Record<K, string>>), [setValues]);

  const reset = useCallback(() => {
    router.replace(pathname, { scroll: false });
  }, [pathname, router]);

  return { values, setValues, setValue, reset };
}

/** Рақами саҳифа аз сатр (ҳамеша >= 1). */
export function pageFromQuery(raw: string, fallback = 1): number {
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}
