// Барқарорсозии (hydration) бандҳои нигоҳдошташуда аз Public API.
//
// МАСЪАЛА: дар `localStorage` танҳо slug-и квартира нигоҳ дошта мешавад
// (ҳеҷ нарх ва ҳолати нусхабардошташуда — вагарна саҳифа нархи кӯҳнаро нишон
// медод, ки §4-и қарордоди 4.5-ро вайрон мекунад). Барои намоиш маълумоти
// ЗИНДА лозим аст.
//
// МАҲДУДИЯТИ ҚАРОРДОД: `GET /api/public/v1/apartments/` параметри `ids`
// НАДОРАД (`QUERY_PARAMS`-и `apps/properties/public_catalog.py`). Параметри
// номаълум хомӯшона партофта мешавад, яъне «филтр бо рӯйхати slug» имконнопазир
// аст. Бинобар ин ин ҷо **сканкунии маҳдуди каталог** иҷро мешавад:
//
//   * саҳифаҳо бо `page_size=48` пай дар пай гирифта мешаванд;
//   * сканкунӣ ҳамин ки ҲАМАИ slug-ҳои дархостшуда ёфт шуданд, МЕИСТАД;
//   * агар каталог ба охир расад -> `scanComplete=true`, яъне slug-и
//     ёфтнашуда воқеан оммавӣ НЕСТ ва бехатар хориҷ мешавад;
//   * агар ҳадди саҳифаҳо расад -> `scanComplete=false`: ҳеҷ чиз хориҷ
//     намешавад, вагарна дилхоҳи ДУРУСТИ корбар аз сабаби каталоги калон
//     нобуд мешуд.
//
// Дархости `ids` ба backend дар `needs_from_orchestrator` гузошта шуд — бо он
// ин функсия ба ЯК дархост табдил меёбад ва мантиқи сканкунӣ нест мешавад.

import { publicApiBase } from "../../../lib/publicApi";

import {
  parseApartmentCatalogPage,
  type ApartmentCatalogPage,
  type PublicApartmentCard,
  type SelectionApiError,
  type SelectionApiResult,
} from "./types";

/** Андозаи саҳифаи сканкунӣ — калонтарин иҷозатдодашуда (§6-и қарордод). */
export const HYDRATION_PAGE_SIZE = 48;

/** Ҳадди сахти саҳифаҳо: 20 × 48 = 960 объект барои як барқарорсозӣ. */
export const HYDRATION_MAX_PAGES = 20;

export interface CatalogPageRequest {
  locale: string;
  page: number;
  pageSize: number;
  signal?: AbortSignal | undefined;
  headers?: Record<string, string> | undefined;
}

/** Гирифтани як саҳифа; дар тест иваз мешавад. */
export type CatalogPageFetcher = (
  request: CatalogPageRequest,
) => Promise<SelectionApiResult<ApartmentCatalogPage>>;

/** Оё хато натиҷаи бекоркунии дархост аст (ба корбар нишон дода намешавад)? */
export function isAbortedSelectionError(error: SelectionApiError | null): boolean {
  return error !== null && error.code === "request_aborted";
}

/** Дархости як саҳифаи каталог. */
export const fetchApartmentPage: CatalogPageFetcher = async ({
  locale,
  page,
  pageSize,
  signal,
  headers,
}) => {
  const params = new URLSearchParams({
    locale,
    page: String(page),
    page_size: String(pageSize),
  });
  let response: Response;
  try {
    response = await fetch(`${publicApiBase()}/apartments/?${params.toString()}`, {
      method: "GET",
      // Ҳолат ва нархи квартира бояд тару тоза бошанд; кэши backend (§8) кофист.
      cache: "no-store",
      headers: { Accept: "application/json", ...(headers ?? {}) },
      ...(signal ? { signal } : {}),
    });
  } catch (error) {
    const aborted = error instanceof DOMException && error.name === "AbortError";
    return {
      ok: false,
      error: {
        code: aborted ? "request_aborted" : "network_error",
        message: aborted ? "aborted" : "network error",
        status: 0,
      },
    };
  }

  if (!response.ok) {
    let code = "internal_error";
    let message = response.statusText;
    try {
      const body = (await response.json()) as { error?: { code?: string; message?: string } };
      if (typeof body?.error?.code === "string") code = body.error.code;
      if (typeof body?.error?.message === "string") message = body.error.message;
    } catch {
      // ҷавоби ғайри-JSON — кодҳои пешфарз мемонанд
    }
    return { ok: false, error: { code, message, status: response.status } };
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return { ok: false, error: { code: "parse_error", message: "invalid JSON", status: 200 } };
  }
  const parsed = parseApartmentCatalogPage(payload);
  if (parsed === null) {
    return {
      ok: false,
      error: { code: "parse_error", message: "unexpected payload", status: 200 },
    };
  }
  return { ok: true, data: parsed };
};

export interface HydrationRequest {
  locale: string;
  /** Slug-ҳои нигоҳдошташуда бо тартиби корбар. */
  ids: readonly string[];
  fetcher?: CatalogPageFetcher;
  signal?: AbortSignal | undefined;
  headers?: Record<string, string> | undefined;
  maxPages?: number;
}

export interface HydrationResult {
  /** Ёфтшудаҳо БО ТАРТИБИ дархост (тартиби корбар нигоҳ дошта мешавад). */
  items: PublicApartmentCard[];
  /** Slug-ҳои ёфтнашуда. */
  missing: string[];
  /** Оё каталог то охир скан шуд (танҳо он гоҳ `missing` эътимоднок аст)? */
  scanComplete: boolean;
  error: SelectionApiError | null;
}

/**
 * Slug-ҳоро ба кортҳои зинда табдил медиҳад.
 *
 * Ҳар slug-и tenant-и бегона ё нашрнашуда танҳо «ёфт нашуд» мешавад — API
 * худаш tenant-scoped аст ва ҳеҷ маълумоти ширкати дигар намедиҳад.
 */
export async function hydrateApartments({
  locale,
  ids,
  fetcher = fetchApartmentPage,
  signal,
  headers,
  maxPages = HYDRATION_MAX_PAGES,
}: HydrationRequest): Promise<HydrationResult> {
  const wanted = new Set(ids);
  if (wanted.size === 0) {
    return { items: [], missing: [], scanComplete: true, error: null };
  }

  const found = new Map<string, PublicApartmentCard>();
  let scanComplete = false;
  let page = 1;

  while (page <= maxPages) {
    const result = await fetcher({
      locale,
      page,
      pageSize: HYDRATION_PAGE_SIZE,
      signal,
      headers,
    });
    if (!result.ok) {
      return {
        items: orderItems(ids, found),
        missing: [],
        scanComplete: false,
        error: result.error,
      };
    }

    for (const card of result.data.results) {
      if (wanted.has(card.slug)) found.set(card.slug, card);
    }

    const lastPage = page >= Math.max(1, result.data.total_pages);
    if (found.size === wanted.size) {
      // Ҳама ёфт шуд: агар саҳифаи охирин ҳам ҳамин бошад, скан пурра аст.
      scanComplete = lastPage;
      break;
    }
    if (lastPage) {
      scanComplete = true;
      break;
    }
    page += 1;
  }

  const items = orderItems(ids, found);
  return {
    items,
    // Хориҷ кардан танҳо баъди скани ПУРРА иҷозат аст.
    missing: scanComplete ? ids.filter((id) => !found.has(id)) : [],
    scanComplete,
    error: null,
  };
}

function orderItems(
  ids: readonly string[],
  found: ReadonlyMap<string, PublicApartmentCard>,
): PublicApartmentCard[] {
  const items: PublicApartmentCard[] = [];
  for (const id of ids) {
    const card = found.get(id);
    if (card !== undefined) items.push(card);
  }
  return items;
}
