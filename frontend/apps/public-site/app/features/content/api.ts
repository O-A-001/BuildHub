// Дархостҳои бахши мазмун ба Public API.
//
// Ҳамон сабаби `../apartments/api.ts`: `lib/publicApi.ts` файли МУШТАРАК аст
// ва сатрҳои мавҷудаи он тағйир дода намешаванд. Ин ҷо дархости хурди худӣ
// навишта шудааст, ки ҲАМОН лифофаи хатои backend-ро мехонад ва ҲАМОН
// `publicApiBase()`-ро истифода мебарад.

import { publicApiBase } from "../../../lib/publicApi";

import type {
  ContentApiResult,
  ContentBannerListResponse,
  ContentDetail,
  ContentListQuery,
  ContentListResponse,
  ContentType,
} from "./types";
import { DEFAULT_CONTENT_QUERY, isContentListResponse } from "./types";

export interface ContentRequestOptions {
  locale: string;
  /** Сарлавҳаҳои resolution-и tenant (танҳо дар fetch-и серверӣ лозиманд). */
  headers?: Record<string, string>;
  /** Токени пешнамоиш — ҷавоб ҲЕҶ ГОҲ cache намешавад. */
  previewToken?: string | null;
  signal?: AbortSignal;
}

async function requestJson<T>(
  path: string,
  options: ContentRequestOptions,
): Promise<ContentApiResult<T>> {
  let response: Response;
  try {
    response = await fetch(`${publicApiBase()}${path}`, {
      method: "GET",
      // Мазмун ҳамеша тару тоза: cache-и backend (generation) ин корро
      // мекунад, cache-и fetch-и Next ин ҷо танҳо натиҷаи кӯҳна медод.
      cache: "no-store",
      headers: { Accept: "application/json", ...options.headers },
      ...(options.signal ? { signal: options.signal } : {}),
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
    return { ok: true, data: (await response.json()) as T };
  } catch {
    return { ok: false, error: { code: "parse_error", message: "invalid JSON", status: 200 } };
  }
}

/**
 * Query-и рӯйхат ба сатри URL — ДЕТЕРМИНИСТӢ.
 *
 * Калидҳо бо тартиби алифбоӣ, қимати ПЕШФАРЗ умуман нест. Ин ҳам барои
 * хондани URL, ҳам барои калиди cache-и backend муҳим аст: `?page=1` ва
 * `?` набояд ду сабти гуногуни cache созанд.
 */
export function contentQueryString(locale: string, query: Partial<ContentListQuery>): string {
  const merged = { ...DEFAULT_CONTENT_QUERY, ...query };
  const params: Array<[string, string]> = [["locale", locale]];
  if (merged.category) params.push(["category", merged.category]);
  if (merged.featured) params.push(["featured", "true"]);
  if (merged.page !== DEFAULT_CONTENT_QUERY.page) params.push(["page", String(merged.page)]);
  if (merged.page_size !== DEFAULT_CONTENT_QUERY.page_size) {
    params.push(["page_size", String(merged.page_size)]);
  }
  if (merged.sort !== DEFAULT_CONTENT_QUERY.sort) params.push(["sort", merged.sort]);
  params.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return new URLSearchParams(params).toString();
}

export async function fetchContentList(
  contentType: ContentType,
  options: ContentRequestOptions & { query?: Partial<ContentListQuery> },
): Promise<ContentApiResult<ContentListResponse>> {
  const search = contentQueryString(options.locale, options.query ?? {});
  const result = await requestJson<ContentListResponse>(
    `/content/${contentType}/?${search}`,
    options,
  );
  if (result.ok && !isContentListResponse(result.data)) {
    // Шакли ғайричашмдошт — ҳамчун хато баргардонда мешавад, на ҳамчун
    // рӯйхати нимкора; вагарна компонент бо `undefined` меафтод.
    return { ok: false, error: { code: "parse_error", message: "unexpected shape", status: 200 } };
  }
  return result;
}

export async function fetchContentDetail(
  contentType: ContentType,
  slug: string,
  options: ContentRequestOptions,
): Promise<ContentApiResult<ContentDetail>> {
  const params = new URLSearchParams({ locale: options.locale });
  if (options.previewToken) params.set("preview_token", options.previewToken);
  return requestJson<ContentDetail>(
    `/content/${contentType}/${encodeURIComponent(slug)}/?${params.toString()}`,
    options,
  );
}

export async function fetchContentBanners(
  options: ContentRequestOptions & { placement?: string },
): Promise<ContentApiResult<ContentBannerListResponse>> {
  const params = new URLSearchParams({ locale: options.locale });
  if (options.placement) params.set("placement", options.placement);
  return requestJson<ContentBannerListResponse>(
    `/content/banners/?${params.toString()}`,
    options,
  );
}
