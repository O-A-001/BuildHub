// Дубли санҷишии `next/navigation` (дар `vitest.config.ts` тавассути alias) —
// нусхаи мухтасари harness-и dashboard: public-site танҳо `usePathname`,
// `useParams`, `redirect` ва `notFound`-ро истифода мебарад.
//
// Дубл суроғаро воқеан нигоҳ медорад, то тестҳои LanguageSwitcher роҳи ҷориро
// (масалан `/c/acme/tg/about`) гузошта, href-ҳои сохташударо тафтиш кунанд.

import { useSyncExternalStore } from "react";

interface LocationSnapshot {
  pathname: string;
  search: string;
}

let snapshot: LocationSnapshot = { pathname: "/", search: "" };
let routeParams: Record<string, string | string[]> = {};
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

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

/** Суроғаи ҷориро мегузорад (дар `beforeEach`-и тест даъват шавад). */
export function setTestLocation(url: string): void {
  apply(url);
}

/** Сегментҳои динамикии масир барои `useParams` (масалан `{ locale: "ru" }`). */
export function setTestParams(params: Record<string, string | string[]>): void {
  routeParams = params;
}

/** Дублро ба ҳолати ибтидоӣ бармегардонад. */
export function resetNavigation(url = "/"): void {
  routeParams = {};
  apply(url);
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
