// Дархости саҳифаи тафсилот ба Public API.
//
// ЧАРО НА `lib/publicApi.ts`: он файли муштарак аст ва сатрҳои мавҷудаи он
// тағйир дода намешаванд. Ин ҷо ҳамон `publicApiBase()` ва ҳамон лифофаи
// хатои backend истифода мешаванд, вале дархост `preview_token` ва
// сарлавҳаҳои resolution-и tenant-ро низ мебарад.

import { publicApiBase } from "../../../lib/publicApi";

import type { ApartmentDetail, ApartmentDetailResult } from "./types";

export interface ApartmentDetailRequest {
  /** `public_slug`-и квартира (аз сегменти route). */
  slug: string;
  locale: string;
  /** Сарлавҳаҳои resolution-и tenant (танҳо дар fetch-и серверӣ). */
  headers?: Record<string, string>;
  /** Токени пешнамоиш — ҷавоб ҳеҷ гоҳ кэш намешавад. */
  previewToken?: string | null;
  signal?: AbortSignal;
}

/** Fetcher — дар тест иваз мешавад, дар маҳсулот пешфарз. */
export type ApartmentDetailFetcher = (
  request: ApartmentDetailRequest,
) => Promise<ApartmentDetailResult>;

/**
 * `GET /api/public/v1/apartments/{slug}/`.
 *
 * Slug тавассути `encodeURIComponent` мегузарад: сегменти хом метавонист `..`
 * ё `?` дошта бошад ва роҳи дархостро аз ҳадди худ берун барорад.
 */
export const fetchApartmentDetail: ApartmentDetailFetcher = async ({
  slug,
  locale,
  headers,
  previewToken,
  signal,
}) => {
  const params = new URLSearchParams({ locale });
  if (previewToken) params.set("preview_token", previewToken);
  const path = `/apartments/${encodeURIComponent(slug)}/?${params.toString()}`;

  let response: Response;
  try {
    response = await fetch(`${publicApiBase()}${path}`, {
      method: "GET",
      // Кэши backend (§8) кори худро мекунад; кэши fetch-и Next ин ҷо танҳо
      // ҷавоби кӯҳна медод — масалан нархи иваз шуда то якчанд дақиқа.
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

  try {
    return { ok: true, data: (await response.json()) as ApartmentDetail };
  } catch {
    return { ok: false, error: { code: "parse_error", message: "invalid JSON", status: 200 } };
  }
};

/** Оё хато маънои «чунин квартира нест ё нашр нашудааст»-ро дорад? */
export function isApartmentMissing(code: string, status: number): boolean {
  return (
    status === 404 ||
    code === "apartment_not_public" ||
    code === "apartment_wrong_tenant" ||
    code === "apartment_parent_not_public"
  );
}
