// Дархости `GET /api/public/v1/locations/`.
//
// ЧАРО НА `lib/publicApi.ts`-и мавҷуда: `publicGet` `AbortSignal` қабул
// намекунад ва натиҷаи он навъи хом (`unknown as T`) аст. Ин ҷо ҳам бекоркунӣ
// лозим аст (тугмаи «аз нав кӯшиш кардан» метавонад дархости кӯҳнаро бекор
// кунад), ҳам ТАСДИҚИ шакли ҷавоб. `lib/publicApi.ts` файли муштарак аст ва
// сатрҳои мавҷудаи он тағйир дода намешаванд — бинобар ин ин ҷо дархости
// хурди худӣ навишта шуд, ки ҲАМОН лифофаи хатои backend-ро мехонад ва ҲАМОН
// `publicApiBase()`-ро истифода мебарад.

import { publicApiBase } from "../../../lib/publicApi";

import {
  isPublicLocationsResponse,
  type MapApiResult,
  type PublicLocationsResponse,
} from "./types";

export interface LocationsRequestOptions {
  locale: string;
  /** Бекоркунии дархости кӯҳна. */
  signal?: AbortSignal;
  /** Сарлавҳаҳои resolution-и tenant (танҳо дар fetch-и серверӣ лозиманд). */
  headers?: Record<string, string>;
}

/** Fetcher — дар тест иваз мешавад, дар маҳсулот пешфарз. */
export type LocationsFetcher = (
  options: LocationsRequestOptions,
) => Promise<MapApiResult<PublicLocationsResponse>>;

/** Оё хато натиҷаи бекоркунии дархост аст (набояд ба корбар нишон дода шавад)? */
export function isAbortedLocationsError(code: string): boolean {
  return code === "request_aborted";
}

export const fetchPublicLocations: LocationsFetcher = async ({ locale, signal, headers }) => {
  const params = new URLSearchParams({ locale });
  let response: Response;
  try {
    response = await fetch(`${publicApiBase()}/locations/?${params.toString()}`, {
      method: "GET",
      // Тару тозагӣ дар backend cache мешавад (generation + ETag); кэши
      // fetch-и Next ин ҷо танҳо маркери кӯҳна медод.
      cache: "no-store",
      headers: { Accept: "application/json", ...headers },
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

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    return { ok: false, error: { code: "parse_error", message: "invalid JSON", status: 200 } };
  }
  // Тасдиқи шакл: `as T` дурӯғ мегӯяд, ва ҷавоби вайрон бояд ба ҳолати
  // ошкорои «хато» барад, на ба фурӯпошии render.
  if (!isPublicLocationsResponse(data)) {
    return {
      ok: false,
      error: { code: "invalid_payload", message: "unexpected response shape", status: 200 },
    };
  }
  return { ok: true, data };
};
