// Дубли санҷишии `next/navigation` (дар `vitest.config.ts` тавассути alias).
//
// ЧАРО на `vi.mock` дар ҳар файл: hook-ҳои Next ба контексти router-и ҳақиқӣ
// ниёз доранд, ки дар jsdom вуҷуд надорад, ва ҳар саҳифа онҳоро истифода
// мебарад. Як дубли марказӣ такрори кодро нест мекунад.
//
// Дубл на танҳо «холӣ» аст — он суроғаро ВОҚЕАН нигоҳ медорад:
//
// * `router.replace(...)`/`push(...)` суроғаи ҷориро иваз мекунад ва ҳамаи
//   компонентҳои обуна аз нав render мешаванд. Бинобар ин тест метавонад
//   кодкунии ҳақиқии query string-ро тафтиш кунад, на танҳо «даъват шуд»-ро;
// * ҳар даъват дар `routerCalls()` сабт мешавад (масалан барои `scroll: false`).

import { useSyncExternalStore } from "react";

export interface RouterCall {
  method: "push" | "replace" | "refresh" | "back" | "forward" | "prefetch";
  url: string;
  scroll?: boolean | undefined;
}

interface LocationSnapshot {
  pathname: string;
  search: string;
}

let snapshot: LocationSnapshot = { pathname: "/", search: "" };
let routeParams: Record<string, string | string[]> = {};
const calls: RouterCall[] = [];
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Снапшоти ҳозира — ҳамеша ҳамон истинод, то `useSyncExternalStore` нағунҷад. */
function readSnapshot(): LocationSnapshot {
  return snapshot;
}

function apply(url: string): void {
  const index = url.indexOf("?");
  snapshot =
    index === -1
      ? { pathname: url, search: "" }
      : { pathname: url.slice(0, index), search: url.slice(index + 1) };
  for (const listener of [...listeners]) listener();
}

/** Суроғаи ҷориро мегузорад (бе сабти даъвати router). */
export function setTestLocation(url: string): void {
  apply(url);
}

/** Сегментҳои динамикии масир барои `useParams` (масалан `{ unitId: "u-1" }`). */
export function setTestParams(params: Record<string, string | string[]>): void {
  routeParams = params;
}

/** Суроғаи ҷорӣ ҳамчун сатр — барои муқоиса дар тест. */
export function currentUrl(): string {
  return snapshot.search ? `${snapshot.pathname}?${snapshot.search}` : snapshot.pathname;
}

/** Ҳамаи даъватҳои router аз оғози тест. */
export function routerCalls(): readonly RouterCall[] {
  return calls;
}

/** Дублро ба ҳолати ибтидоӣ бармегардонад (дар `beforeEach` даъват шавад). */
export function resetNavigation(url = "/"): void {
  calls.length = 0;
  routeParams = {};
  apply(url);
}

export interface TestRouter {
  push: (url: string, options?: { scroll?: boolean }) => void;
  replace: (url: string, options?: { scroll?: boolean }) => void;
  refresh: () => void;
  back: () => void;
  forward: () => void;
  prefetch: (url: string) => void;
}

const router: TestRouter = {
  push: (url, options) => {
    calls.push({ method: "push", url, scroll: options?.scroll });
    apply(url);
  },
  replace: (url, options) => {
    calls.push({ method: "replace", url, scroll: options?.scroll });
    apply(url);
  },
  refresh: () => {
    calls.push({ method: "refresh", url: currentUrl() });
  },
  back: () => {
    calls.push({ method: "back", url: currentUrl() });
  },
  forward: () => {
    calls.push({ method: "forward", url: currentUrl() });
  },
  prefetch: (url) => {
    calls.push({ method: "prefetch", url });
  },
};

export function useRouter(): TestRouter {
  return router;
}

export function usePathname(): string {
  return useSyncExternalStore(subscribe, readSnapshot, readSnapshot).pathname;
}

export function useSearchParams(): URLSearchParams {
  return new URLSearchParams(useSyncExternalStore(subscribe, readSnapshot, readSnapshot).search);
}

export function useParams(): Record<string, string | string[]> {
  return routeParams;
}

export function redirect(url: string): never {
  throw new Error(`redirect: ${url}`);
}

export function notFound(): never {
  throw new Error("notFound");
}
