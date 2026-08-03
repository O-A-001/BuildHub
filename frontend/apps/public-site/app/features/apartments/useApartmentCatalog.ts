"use client";

// Ҳолати боркунии каталог: бекоркунии дархости кӯҳна + муҳофизи пайдарпайӣ.
//
// КАМБУДИИ ВОҚЕИИ PHASE 3, ки ин ҷо БАСТА мешавад: агар корбар филтрро зуд
// ду бор иваз кунад, ҷавоби дархости ЯКУМ метавонад ДЕРТАР расад ва рӯи
// натиҷаи дуюм нависад. Ду қабати муҳофизат гузошта шудааст:
//
//   1. `AbortController` — дархости кӯҳна воқеан бекор мешавад;
//   2. рақами пайдарпайӣ — ҳатто агар ҷавоби бекоршуда ба ҳар ҳол расад
//      (шабака аллакай байтҳоро дода буд), он ба ҳолат ГУЗАРОНДА
//      НАМЕШАВАД, зеро рақамаш аз охирин татбиқшуда хурд аст.
//
// Манбаи ҳақиқат URL аст: hook худаш ба URL наменависад, балки `query`-и
// аллакай хондашударо мегирад. Бинобар ин back/forward ҳеҷ мантиқи иловагӣ
// талаб намекунад.

import { useCallback, useEffect, useRef, useState } from "react";

import { fetchApartmentCatalog, isAbortedApartmentError, type ApartmentCatalogFetcher } from "./api";
import { serializeApartmentQuery } from "./query";
import type {
  ApartmentApiError,
  ApartmentCatalogResponse,
  ApartmentQuery,
} from "./types";

export type ApartmentCatalogStatus = "loading" | "ready" | "error";

export interface UseApartmentCatalogOptions {
  locale: string;
  /** Ҳолати филтрҳо, ки аз URL хонда шудааст. */
  query: ApartmentQuery;
  /** Маълумоти SSR (агар бошад) — дархости такрории аввалро нест мекунад. */
  initialData?: ApartmentCatalogResponse | null;
  /** Ҳолати филтрҳое, ки `initialData` ба он мувофиқ аст. */
  initialQuery?: ApartmentQuery | null;
  /** Тазриқи fetcher — дар тест ивазшаванда, дар маҳсулот пешфарз. */
  fetcher?: ApartmentCatalogFetcher;
  previewToken?: string | null;
}

export interface ApartmentCatalogController {
  data: ApartmentCatalogResponse | null;
  status: ApartmentCatalogStatus;
  error: ApartmentApiError | null;
  /** Шумораи дархостҳои воқеан оғозшуда (диагностика ва тест). */
  requests: number;
  /** Такрори дархости ҷорӣ (тугмаи «Такрор» дар ErrorState). */
  reload: () => void;
}

interface InternalState {
  data: ApartmentCatalogResponse | null;
  status: ApartmentCatalogStatus;
  error: ApartmentApiError | null;
}

/** Калиди устувори дархост: локал + сериализатсияи детерминистии филтрҳо. */
function catalogKey(locale: string, query: ApartmentQuery): string {
  return `${locale}|${serializeApartmentQuery(query)}`;
}

export function useApartmentCatalog(
  options: UseApartmentCatalogOptions,
): ApartmentCatalogController {
  const {
    locale,
    query,
    initialData = null,
    initialQuery = null,
    fetcher = fetchApartmentCatalog,
    previewToken = null,
  } = options;

  const key = catalogKey(locale, query);
  const initialKey = initialQuery === null ? null : catalogKey(locale, initialQuery);
  const hasInitial = initialData !== null && initialKey === key;

  // Объектҳое, ки дар ҳар render нав месозанд, ба вобастагиҳои effect дохил
  // намешаванд — вагарна ҳар render дархости навро оғоз мекард. Ҳамеша
  // қимати охирин истифода мешавад.
  const queryRef = useRef(query);
  queryRef.current = query;
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const previewRef = useRef(previewToken);
  previewRef.current = previewToken;

  const [state, setState] = useState<InternalState>(() => ({
    data: initialData,
    status: hasInitial ? "ready" : "loading",
    error: null,
  }));
  const [requests, setRequests] = useState(0);
  const [reloadToken, setReloadToken] = useState(0);

  /** Калиде, ки ҷавобаш аллакай аз SSR омадааст — дархост лозим нест. */
  const servedKeyRef = useRef<string | null>(hasInitial ? key : null);
  /** Рақами дархости охирини оғозшуда. */
  const sequenceRef = useRef(0);
  /** Рақами дархосте, ки натиҷааш охирин бор татбиқ шуд. */
  const appliedRef = useRef(0);

  useEffect(() => {
    if (reloadToken === 0 && servedKeyRef.current === key) return;
    servedKeyRef.current = null;

    const sequence = sequenceRef.current + 1;
    sequenceRef.current = sequence;
    const controller = new AbortController();

    setState((previous) => ({ data: previous.data, status: "loading", error: null }));
    setRequests((count) => count + 1);

    void fetcherRef.current({
      locale,
      query: queryRef.current,
      signal: controller.signal,
      previewToken: previewRef.current,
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
      if (isAbortedApartmentError(result.error.code)) return;
      setState((previous) => ({
        data: previous.data,
        status: "error",
        error: result.error,
      }));
    });

    return () => controller.abort();
  }, [key, locale, reloadToken]);

  const reload = useCallback(() => {
    setReloadToken((token) => token + 1);
  }, []);

  return { data: state.data, status: state.status, error: state.error, requests, reload };
}
