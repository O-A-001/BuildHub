// Дархостҳои каталоги хонаҳо ба Public API.
//
// ЧАРО НА `lib/publicApi.ts`-и мавҷуда: `publicGet` `AbortSignal` қабул
// намекунад, ва каталог бе бекоркунии дархости кӯҳна кор карда наметавонад
// (§3-и супориш). `lib/publicApi.ts` файли муштарак аст ва сатрҳои мавҷудаи
// он тағйир дода намешаванд, бинобар ин ин ҷо дархости хурди худӣ навишта
// шуд, ки ҲАМОН лифофаи хатои backend-ро мехонад ва ҲАМОН
// `publicApiBase()`-ро истифода мебарад.

import { publicApiBase } from "../../../lib/publicApi";

import { apartmentApiQuery } from "./query";
import type {
  ApartmentApiResult,
  ApartmentCatalogResponse,
  ApartmentFilterOptions,
  ApartmentQuery,
} from "./types";

export interface ApartmentRequestOptions {
  locale: string;
  query: ApartmentQuery;
  /** Бекоркунии дархости кӯҳна ҳангоми тағйири филтр. */
  signal?: AbortSignal;
  /** Сарлавҳаҳои resolution-и tenant (танҳо дар fetch-и серверӣ лозиманд). */
  headers?: Record<string, string>;
  /** Токени пешнамоиш (§6) — ҳеҷ гоҳ кэш намешавад. */
  previewToken?: string | null;
}

/** Fetcher-и каталог; дар тест иваз мешавад, дар маҳсулот пешфарз. */
export type ApartmentCatalogFetcher = (
  options: ApartmentRequestOptions,
) => Promise<ApartmentApiResult<ApartmentCatalogResponse>>;

async function requestJson<T>(
  path: string,
  signal: AbortSignal | undefined,
  headers: Record<string, string> | undefined,
): Promise<ApartmentApiResult<T>> {
  let response: Response;
  try {
    response = await fetch(`${publicApiBase()}${path}`, {
      method: "GET",
      // Каталог ҳамеша тару тоза: кэши backend (§8) ин корро мекунад, кэши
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
    return { ok: true, data: (await response.json()) as T };
  } catch {
    return { ok: false, error: { code: "parse_error", message: "invalid JSON", status: 200 } };
  }
}

/** `GET /api/public/v1/apartments/` — каталог бо филтрҳо, тартиб ва саҳифа. */
export const fetchApartmentCatalog: ApartmentCatalogFetcher = async ({
  locale,
  query,
  signal,
  headers,
  previewToken,
}) => {
  const params = apartmentApiQuery(query, locale, previewToken);
  return requestJson<ApartmentCatalogResponse>(`/apartments/?${params}`, signal, headers);
};

export interface ApartmentFilterOptionsRequest {
  locale: string;
  /**
   * Лоиҳаи интихобшуда — рӯйхати биноҳоро маҳдуд мекунад (филтрҳои вобаста).
   * Ин ЯГОНА роҳи гирифтани биноҳои дурусти як лоиҳа аст.
   */
  project?: string;
  /** Бинои интихобшуда — рӯйхати ошёнаҳоро маҳдуд мекунад. */
  building?: string;
  signal?: AbortSignal;
  headers?: Record<string, string>;
  /** Токени пешнамоиш — метадода низ бояд ҳамон маҷмӯаро бубинад. */
  previewToken?: string | null;
}

/** Fetcher-и метадода; дар тест иваз мешавад. */
export type ApartmentFilterOptionsFetcher = (
  options: ApartmentFilterOptionsRequest,
) => Promise<ApartmentApiResult<ApartmentFilterOptions>>;

/**
 * `GET /api/public/v1/apartments/filter-options/` — метадодаи филтрҳо.
 *
 * ЭЗОҲ: ин ЯГОНА манбаи ВАРИАНТҲОИ филтр аст. Ҷавоби каталог дар калиди
 * `filters` филтрҳои ТАТБИҚШУДАРО дорад, на вариантҳоро — омехта кардани
 * онҳо саҳифаро мешиканад.
 */
export const fetchApartmentFilterOptions: ApartmentFilterOptionsFetcher = async ({
  locale,
  project,
  building,
  signal,
  headers,
  previewToken,
}) => {
  const params = new URLSearchParams({ locale });
  // Занҷири вобастагӣ: бино танҳо дар доираи лоиҳа маъно дорад, ошёна —
  // танҳо дар доираи бино. Қимати холӣ ба query намеравад, то калиди cache-и
  // backend беҳуда дуқабата нашавад.
  if (project) params.set("project", project);
  if (project && building) params.set("building", building);
  if (previewToken) params.set("preview_token", previewToken);
  return requestJson<ApartmentFilterOptions>(
    `/apartments/filter-options/?${params.toString()}`,
    signal,
    headers,
  );
};

/** Оё хато натиҷаи бекоркунии дархост аст (набояд ба корбар нишон дода шавад)? */
export function isAbortedApartmentError(code: string): boolean {
  return code === "request_aborted";
}
