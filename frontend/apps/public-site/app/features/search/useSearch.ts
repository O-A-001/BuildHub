"use client";

// Ҳолати боркунии ҷустуҷӯ: бекоркунии дархости кӯҳна + муҳофизи пайдарпайӣ.
//
// Ҷустуҷӯ нисбат ба каталог ҳассостар аст: корбар ҳарф ба ҳарф менависад ва
// даҳҳо дархост дар як сония оғоз мешавад. Ду қабати муҳофизат ва як
// таъхир (debounce) гузошта шудааст:
//
//   1. `AbortController` — дархости кӯҳна воқеан бекор мешавад;
//   2. рақами пайдарпайӣ — ҳатто агар ҷавоби бекоршуда ба ҳар ҳол расад
//      (шабака аллакай байтҳоро дода буд), он ба ҳолат ГУЗАРОНДА НАМЕШАВАД;
//   3. таъхир — пеш аз фиристодан як лаҳза интизор мешавад, то навиштани
//      «Tower» панҷ дархост нашавад.
//
// Манбаи ҳақиқат URL аст: hook худаш ба URL наменависад, балки `query`-и
// аллакай хондашударо мегирад. Бинобар ин back/forward ҳеҷ мантиқи иловагӣ
// талаб намекунад.

import { useCallback, useEffect, useRef, useState } from "react";

import { fetchSearch, isAbortedSearchError, type SearchFetcher } from "./api";
import { isSearchQueryReady, serializeSearchQuery } from "./query";
import type { SearchApiError, SearchQuery, SearchResponse } from "./types";

export type SearchStatus = "idle" | "loading" | "ready" | "error";

/** Таъхири пешфарз (мс) пеш аз фиристодани дархост. */
export const SEARCH_DEBOUNCE_MS = 250;

export interface UseSearchOptions {
  locale: string;
  query: SearchQuery;
  /** Маълумоти SSR (агар бошад) — дархости такрории аввалро нест мекунад. */
  initialData?: SearchResponse | null;
  /** Ҳолате, ки `initialData` ба он мувофиқ аст. */
  initialQuery?: SearchQuery | null;
  /** Тазриқи fetcher — дар тест ивазшаванда, дар маҳсулот пешфарз. */
  fetcher?: SearchFetcher;
  /** `0` таъхирро хомӯш мекунад (дар тест қулай аст). */
  debounceMs?: number;
}

export interface SearchController {
  data: SearchResponse | null;
  status: SearchStatus;
  error: SearchApiError | null;
  /** Шумораи дархостҳои воқеан оғозшуда (диагностика ва тест). */
  requests: number;
  reload: () => void;
}

interface InternalState {
  data: SearchResponse | null;
  status: SearchStatus;
  error: SearchApiError | null;
}

/** Калиди устувори дархост: локал + сериализатсияи детерминистии ҳолат. */
function searchKey(locale: string, query: SearchQuery): string {
  return `${locale}|${serializeSearchQuery(query)}`;
}

export function useSearch(options: UseSearchOptions): SearchController {
  const {
    locale,
    query,
    initialData = null,
    initialQuery = null,
    fetcher = fetchSearch,
    debounceMs = SEARCH_DEBOUNCE_MS,
  } = options;

  const ready = isSearchQueryReady(query);
  const key = searchKey(locale, query);
  const initialKey = initialQuery === null ? null : searchKey(locale, initialQuery);
  const hasInitial = initialData !== null && initialKey === key;

  const queryRef = useRef(query);
  queryRef.current = query;
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const [state, setState] = useState<InternalState>(() => ({
    data: hasInitial ? initialData : null,
    status: hasInitial ? "ready" : ready ? "loading" : "idle",
    error: null,
  }));
  const [requests, setRequests] = useState(0);
  const [reloadToken, setReloadToken] = useState(0);

  /** Калиде, ки ҷавобаш аллакай аз SSR омадааст — дархост лозим нест. */
  const servedKeyRef = useRef<string | null>(hasInitial ? key : null);
  const sequenceRef = useRef(0);
  const appliedRef = useRef(0);

  useEffect(() => {
    if (!ready) {
      // Пурсиши кӯтоҳ ба backend НАМЕРАВАД: он ба ҳар ҳол 400 медод ва
      // корбар ба ҷои даъвати оддӣ экрани хато медид.
      servedKeyRef.current = null;
      setState({ data: null, status: "idle", error: null });
      return undefined;
    }
    if (reloadToken === 0 && servedKeyRef.current === key) return undefined;
    servedKeyRef.current = null;

    const controller = new AbortController();
    let cancelled = false;

    const start = (): void => {
      if (cancelled) return;
      const sequence = sequenceRef.current + 1;
      sequenceRef.current = sequence;

      setState((previous) => ({ data: previous.data, status: "loading", error: null }));
      setRequests((count) => count + 1);

      void fetcherRef.current({
        locale,
        query: queryRef.current,
        signal: controller.signal,
      }).then((result) => {
        // қабати 1: дархост бекор шудааст
        if (controller.signal.aborted) return;
        // қабати 2: ҷавоби кӯҳна баъди ҷавоби нав расид
        if (sequence <= appliedRef.current) return;
        appliedRef.current = sequence;

        if (result.ok) {
          setState({ data: result.data, status: "ready", error: null });
          return;
        }
        if (isAbortedSearchError(result.error.code)) return;
        setState((previous) => ({ data: previous.data, status: "error", error: result.error }));
      });
    };

    if (debounceMs <= 0) {
      start();
    } else {
      setState((previous) => ({ data: previous.data, status: "loading", error: null }));
      const timer = setTimeout(start, debounceMs);
      return () => {
        cancelled = true;
        clearTimeout(timer);
        controller.abort();
      };
    }
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [key, locale, ready, reloadToken, debounceMs]);

  const reload = useCallback(() => {
    setReloadToken((token) => token + 1);
  }, []);

  return { data: state.data, status: state.status, error: state.error, requests, reload };
}
