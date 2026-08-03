// Дархости ҷустуҷӯ ба Public API.
//
// ЧАРО НА `lib/publicApi.ts`-и мавҷуда: `publicGet` `AbortSignal` қабул
// намекунад, ва ҷустуҷӯ бе бекоркунии дархости кӯҳна кор карда наметавонад
// (ҳар зарбаи клавиша дархости нав аст). `lib/publicApi.ts` файли муштарак
// аст, бинобар ин ин ҷо дархости хурди худӣ навишта шуд, ки ҲАМОН лифофаи
// хатои backend-ро мехонад ва ҲАМОН `publicApiBase()`-ро истифода мебарад.

import { publicApiBase } from "../../../lib/publicApi";

import { searchApiQuery } from "./query";
import type { SearchApiResult, SearchQuery, SearchResponse } from "./types";

export interface SearchRequestOptions {
  locale: string;
  query: SearchQuery;
  /** Бекоркунии дархости кӯҳна ҳангоми тағйири матн ё филтр. */
  signal?: AbortSignal;
  /** Сарлавҳаҳои resolution-и tenant (танҳо дар fetch-и серверӣ лозиманд). */
  headers?: Record<string, string>;
}

/** Fetcher-и ҷустуҷӯ; дар тест иваз мешавад, дар маҳсулот пешфарз. */
export type SearchFetcher = (
  options: SearchRequestOptions,
) => Promise<SearchApiResult<SearchResponse>>;

export const fetchSearch: SearchFetcher = async ({ locale, query, signal, headers }) => {
  const params = searchApiQuery(query, locale);
  let response: Response;
  try {
    response = await fetch(`${publicApiBase()}/search/?${params}`, {
      method: "GET",
      // Натиҷа ҳамеша тару тоза: кэши худи backend ин корро мекунад, кэши
      // fetch-и Next ин ҷо танҳо натиҷаи кӯҳна медод.
      cache: "no-store",
      headers: { Accept: "application/json", ...headers },
      ...(signal ? { signal } : {}),
    });
  } catch (error) {
    // Бекоркунӣ хато НЕСТ — қабати боло онро хомӯшона нодида мегирад.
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
      const body = (await response.json()) as {
        error?: { code?: string; message?: string };
      };
      if (typeof body?.error?.code === "string") code = body.error.code;
      if (typeof body?.error?.message === "string") message = body.error.message;
    } catch {
      // ҷавоби ғайри-JSON — кодҳои пешфарз мемонанд
    }
    return { ok: false, error: { code, message, status: response.status } };
  }

  try {
    return { ok: true, data: (await response.json()) as SearchResponse };
  } catch {
    return { ok: false, error: { code: "parse_error", message: "invalid JSON", status: 200 } };
  }
};

/** Оё хато натиҷаи бекоркунии дархост аст (набояд ба корбар нишон дода шавад)? */
export function isAbortedSearchError(code: string): boolean {
  return code === "request_aborted";
}
