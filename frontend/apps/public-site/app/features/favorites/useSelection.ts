"use client";

// Пайванди React ба қабати нигоҳдорӣ (`lib/storage.ts`) ва ба API.
//
// `useSyncExternalStore` истифода мешавад, на `useState`:
//   * store берун аз React зиндагӣ мекунад ва ҳамон як ҳолатро ба ҲАМАИ
//     компонентҳо медиҳад (тугмаи корт, ҳисобкунаки header, саҳифаи рӯйхат) —
//     ҳеҷ context ва ҳеҷ нусхабардории ҳолат лозим нест;
//   * `getServerSnapshot` ҳамеша холист, бинобар ин SSR ва hydration-и React
//     ҳеҷ гоҳ ихтилоф намекунанд (дар сервер интихоби корбар вуҷуд надорад).

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import {
  getSelectionStore,
  publicStorageKey,
  type SelectionChange,
  type SelectionStore,
} from "../../../lib/storage";
import { useTenant } from "../../components/TenantProvider";

import { hydrateApartments, type CatalogPageFetcher } from "./api";
import type { PublicApartmentCard, SelectionApiError } from "./types";

/** Ҳадди дилхоҳҳо — интихоби маҳдуд ба корбар маъно дорад ва ҳаҷмро нигоҳ медорад. */
export const FAVORITES_LIMIT = 50;

/** Муқоиса аз 2 то 4 объект (§4-и супориши Phase 4.11). */
export const COMPARE_LIMIT = 4;
export const COMPARE_MIN = 2;

export const FAVORITES_STORAGE_NAME = "favorites";
export const COMPARE_STORAGE_NAME = "compare";

export interface SelectionApi {
  /** Slug-ҳо бо тартиби илова. */
  ids: readonly string[];
  limit: number;
  count: number;
  /** Оё ҳад пур шудааст? */
  isFull: boolean;
  has(id: string): boolean;
  add(id: string): SelectionChange;
  remove(id: string): SelectionChange;
  toggle(id: string): SelectionChange;
  removeMany(ids: readonly string[]): void;
  replace(ids: readonly string[]): void;
  clear(): void;
  /** `false` вақте браузер нигоҳдориро иҷозат намедиҳад (режими хусусӣ). */
  persistent: boolean;
}

/** Store-и tenant-scoped барои номи додашуда. */
export function useSelectionStore(name: string, limit: number): SelectionStore {
  const { bootstrap } = useTenant();
  const slug = bootstrap.tenant.slug;
  return useMemo(
    () => getSelectionStore(publicStorageKey(slug, name), limit),
    [slug, name, limit],
  );
}

/** Интихоби корбар ҳамчун ҳолати React. */
export function useSelection(name: string, limit: number): SelectionApi {
  const store = useSelectionStore(name, limit);
  const ids = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  );

  // Пешфарз `true`: дар render-и аввал (ҳам сервер, ҳам hydration) ҳеҷ
  // огоҳии «нигоҳ дошта намешавад» намедурахшад; қимати ҳақиқӣ баъди mount
  // муайян мешавад.
  const [persistent, setPersistent] = useState(true);
  useEffect(() => {
    setPersistent(store.isPersistent());
  }, [store]);

  return useMemo<SelectionApi>(
    () => ({
      ids,
      limit,
      count: ids.length,
      isFull: ids.length >= limit,
      has: (id: string) => ids.includes(id),
      add: (id: string) => store.add(id),
      remove: (id: string) => store.remove(id),
      toggle: (id: string) => store.toggle(id),
      removeMany: (values: readonly string[]) => store.removeMany(values),
      replace: (values: readonly string[]) => store.replace(values),
      clear: () => store.clear(),
      persistent,
    }),
    [ids, limit, store, persistent],
  );
}

export function useFavorites(): SelectionApi {
  return useSelection(FAVORITES_STORAGE_NAME, FAVORITES_LIMIT);
}

export function useCompare(): SelectionApi {
  return useSelection(COMPARE_STORAGE_NAME, COMPARE_LIMIT);
}

export interface SelectionHydrationState {
  items: PublicApartmentCard[];
  loading: boolean;
  error: SelectionApiError | null;
  /** Бандҳое, ки ҳангоми тафтиш дигар оммавӣ набуданд ва хориҷ шуданд. */
  removed: string[];
  reload: () => void;
}

export interface SelectionHydrationOptions {
  ids: readonly string[];
  selection: Pick<SelectionApi, "removeMany">;
  fetcher?: CatalogPageFetcher;
  /** Хомӯш кардани дархост (масалан то хондани `?ids=` аз URL). */
  enabled?: boolean;
}

/**
 * Барқарорсозии бандҳо аз API бо БЕКОРКУНӢ ва МУҲОФИЗИ ПАЙДАРПАЙӢ.
 *
 * Ҳарду муҳофиз ҳатмист (қоидаи Phase 3): бе онҳо ҷавоби дархости кӯҳна
 * метавонист ҷавоби нави дархостро пахш кунад ва рӯйхати нодуруст нишон дода
 * шавад.
 */
export function useSelectionHydration({
  ids,
  selection,
  fetcher,
  enabled = true,
}: SelectionHydrationOptions): SelectionHydrationState {
  const { locale } = useTenant();
  const [items, setItems] = useState<PublicApartmentCard[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<SelectionApiError | null>(null);
  const [removed, setRemoved] = useState<string[]>([]);
  const [attempt, setAttempt] = useState(0);

  const sequenceRef = useRef(0);
  const removeManyRef = useRef(selection.removeMany);
  removeManyRef.current = selection.removeMany;
  // Fetcher дар ref нигоҳ дошта мешавад, на дар вобастагиҳо: агар даъваткунанда
  // функсияи inline диҳад, ҳар render истиноди навро месохт ва effect ба
  // ҳалқаи беохири «дархост -> setState -> дархост» меафтод.
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  // Калиди устувори рӯйхат: массив дар ҳар render нав аст, вале мазмунаш не.
  const key = ids.join(",");

  useEffect(() => {
    if (!enabled) return;
    const wanted = key === "" ? [] : key.split(",");
    if (wanted.length === 0) {
      sequenceRef.current += 1;
      setItems([]);
      setLoading(false);
      setError(null);
      return;
    }

    const sequence = (sequenceRef.current += 1);
    const controller = new AbortController();
    setLoading(true);

    const current = fetcherRef.current;
    void hydrateApartments({
      locale,
      ids: wanted,
      ...(current ? { fetcher: current } : {}),
      signal: controller.signal,
    }).then((result) => {
      // Муҳофизи пайдарпайӣ: ҷавоби кӯҳна нодида гирифта мешавад.
      if (sequence !== sequenceRef.current) return;
      setLoading(false);
      if (result.error !== null) {
        // Бекоркунӣ хато нест — ҳолат бетағйир мемонад.
        if (result.error.code === "request_aborted") return;
        setError(result.error);
        return;
      }
      setError(null);
      setItems(result.items);
      if (result.missing.length > 0) {
        // Хомӯшона аз рӯйхат хориҷ + қайди мулоим ба корбар.
        setRemoved(result.missing);
        removeManyRef.current(result.missing);
      }
    });

    return () => {
      controller.abort();
    };
  }, [enabled, key, locale, attempt]);

  const reload = useCallback(() => {
    setError(null);
    setAttempt((value) => value + 1);
  }, []);

  return { items, loading, error, removed, reload };
}
