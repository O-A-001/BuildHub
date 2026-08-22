"use client";

// Филтрҳо дар URL — ЯГОНА ҷои коркарди query-и консол.
//
// *** ЧАРО ФИЛТРҲО ДАР URL ЗИНДАГӢ МЕКУНАНД ***
// Кори ҳаррӯзаи оператор аз рӯйхат сар мешавад ва натиҷаи он ба ҳамкор
// фиристода мешавад («ин рӯйхатро бин»). Ҳолати дохилии React истинодро
// бемаъно мекард: ҳамон URL ба ҳар кас рӯйхати ДИГАР нишон медод. Тугмаи
// «Бозгашт»-и браузер низ бе ин филтрҳоро гум мекард.
//
// *** ЧАРО `replace`, НА `push` ***
// Ҳар зарбаи филтр як сабти таърих месохт ва «Бозгашт» ба ҷои саҳифаи қаблӣ
// филтри қаблиро мебаровард — оператор даҳ бор мезад, то аз ҷадвал барояд.
//
// Ин ҳамон нақшаи `app/(platform)/companies/page.tsx` аст, вале ба ҳафт
// саҳифа паҳн шуд. Нусхабардории он дар ҳар саҳифа маънои ҳафт нусхаи
// қоидаи «тағйири филтр саҳифабандиро бекор мекунад» дошт — ва як фаромӯшӣ
// оператори платформаро ба саҳифаи 7-и рӯйхати НАВ мебурд.

import { useCallback, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";

/** Андозаи саҳифа — ҳамон пешфарзи `DefaultPageNumberPagination`. */
export const PLATFORM_PAGE_SIZE = 25;

export interface UrlFilterState {
  /**
   * Query-и ҷорӣ ҳамчун САТР.
   *
   * *** ЧАРО САТР, НА ХУДИ `URLSearchParams` ***
   * `useSearchParams()` дар ҳар render объекти НАВ бармегардонад. Гузоштани
   * он ба вобастагии `useMemo`/`useEffect` ҳалқаи бепоён месохт: `filters`
   * шахсияти нав мегирифт -> `useEffect` оташ мегирифт -> `setState` ->
   * render. Сатр бо ҚИМАТ муқоиса мешавад ва ҳалқаро мебандад.
   */
  query: string;
  params: URLSearchParams;
  /** Саҳифаи ҷорӣ (ҳамеша ≥ 1). */
  page: number;
  /** Як филтрро мегузорад/мебардорад ва саҳифабандиро бекор мекунад. */
  setParam: (key: string, value: string) => void;
  /** Ҳамаи филтрҳоро тоза мекунад. */
  reset: () => void;
  goToPage: (target: number) => void;
}

/**
 * `basePath` роҳи БЕ префикси `/platform` аст (масалан `"/plans"`) —
 * `basePath`-и `next.config.js` онро худаш мегузорад.
 */
export function useUrlFilters(basePath: string): UrlFilterState {
  const router = useRouter();
  const searchParams = useSearchParams();
  const query = searchParams.toString();

  const params = useMemo(() => new URLSearchParams(query), [query]);

  const page = useMemo(() => {
    const raw = Number(params.get("page") ?? "1");
    return Number.isFinite(raw) && raw > 0 ? raw : 1;
  }, [params]);

  const navigate = useCallback(
    (next: URLSearchParams) => {
      const updated = next.toString();
      router.replace(updated === "" ? basePath : `${basePath}?${updated}`);
    },
    [basePath, router]
  );

  const setParam = useCallback(
    (key: string, value: string) => {
      const next = new URLSearchParams(query);
      if (value === "") next.delete(key);
      else next.set(key, value);
      // Ҳар тағйири филтр саҳифабандиро бемаъно мекунад: саҳифаи 7-и
      // рӯйхати кӯҳна ба саҳифаи 7-и рӯйхати НАВ рост намеояд.
      next.delete("page");
      navigate(next);
    },
    [navigate, query]
  );

  const reset = useCallback(() => {
    navigate(new URLSearchParams());
  }, [navigate]);

  const goToPage = useCallback(
    (target: number) => {
      const next = new URLSearchParams(query);
      next.set("page", String(target));
      navigate(next);
    },
    [navigate, query]
  );

  return { query, params, page, setParam, reset, goToPage };
}

/**
 * Оё ақаллан ЯК филтр фаъол аст.
 *
 * *** ЧАРО `page` ҲИСОБ НАМЕШАВАД ***
 * Саҳифабандӣ филтр НЕСТ: он рӯйхатро танг намекунад, балки танҳо тирезаро
 * мекӯчонад. Агар `page` ҳисоб мешуд, рӯйхати ХОЛӢ дар саҳифаи 3 паёми
 * «филтрҳоро сабуктар кунед»-ро мегирифт — маслиҳате, ки ба ҳеҷ амали
 * фоиданок намебарад.
 *
 * Ин ҷудокунӣ ба ду матни ҶУДО хизмат мекунад: «ҳанӯз ягон сабт нест» ва
 * «филтр ҳамаро бурид» (`PlatformEmptyView`).
 */
export function hasActiveFilters(params: URLSearchParams): boolean {
  for (const key of params.keys()) {
    if (key !== "page") return true;
  }
  return false;
}

/**
 * `?flag=true` -> `true`, вагарна `undefined`.
 *
 * *** ЧАРО `false` БАРНАМЕГАРДАД ***
 * Дар backend `_as_bool` СЕ ҳолат дорад ва `trial=false` маънои «танҳо
 * ҒАЙРИ-trial»-ро дорад, на «ҳама». Чекбокси холии UI бошад маънои «ҳама»-ро
 * дорад — пас он бояд параметрро УМУМАН нафиристад. Баргардонидани `false`
 * рӯйхатро хомӯшона танг мекард.
 */
export function optionalFlag(params: URLSearchParams, key: string): true | undefined {
  return params.get(key) === "true" ? true : undefined;
}

/**
 * `?flag=true|false` -> `true|false`, вагарна `undefined`.
 *
 * Барои филтрҳое, ки СЕ ҳолати ошкор доранд ва UI ҳар серо нишон медиҳад
 * (масалан `archived` дар каталоги планҳо: «ҳама» / «танҳо бойгонӣ» /
 * «танҳо фаъол»). Ин ҷо `false` ошкоро маъно дорад ва бояд фиристода шавад.
 */
export function triStateFlag(params: URLSearchParams, key: string): boolean | undefined {
  const raw = params.get(key);
  if (raw === "true") return true;
  if (raw === "false") return false;
  return undefined;
}
