// Дархостҳои сарҳади оммавии офисҳо ва формаи муроҷиат (Phase 4.13).
//
// **Формаи тамос роҳи ХУДРО намесозад.** Phase 4.9 аллакай
// `POST /api/public/v1/inquiries/` дорад бо antispam, ҳадди суръат,
// идемпотентӣ ва занҷири пурраи CRM. Саҳифаи «Тамос» ҳамон endpoint-ро бо
// `topic` ва `source_page`-и худ истифода мебарад — роҳи дуюми навиштан
// маънои ду маҷмӯи қоидаи antispam медошт.

import { publicGet, publicApiBase } from "../../../lib/publicApi";
import {
  isInquiryResponse,
  isPublicOfficesResponse,
  type ContactApiResult,
  type InquiryRequest,
  type InquiryResponse,
  type PublicOfficesResponse,
} from "./types";

const OFFICES_PATH = "/offices/";
const INQUIRIES_PATH = "/inquiries/";

/** TTL-и кэши серверии рӯйхати офисҳо — ҳамон 60 сонияи bootstrap. */
export const OFFICES_REVALIDATE_SECONDS = 60;

/** Рӯйхати офисҳо барои як локал. */
export async function fetchOffices(
  locale: string,
  options: { headers?: Record<string, string>; revalidate?: number } = {},
): Promise<ContactApiResult<PublicOfficesResponse>> {
  const result = await publicGet<unknown>(
    `${OFFICES_PATH}?locale=${encodeURIComponent(locale)}`,
    {
      headers: options.headers,
      revalidate: options.revalidate ?? OFFICES_REVALIDATE_SECONDS,
    },
  );
  if (!result.ok) return result;
  if (!isPublicOfficesResponse(result.data)) {
    return {
      ok: false,
      error: { code: "parse_error", message: "unexpected offices payload", status: 200 },
    };
  }
  return { ok: true, data: result.data };
}

/**
 * Калиди идемпотентии дархост.
 *
 * `crypto.randomUUID` дар ҳамаи браузерҳои дастгиришаванда ҳаст, вале дар
 * контексти ғайри-secure (http-и dev) вуҷуд надорад — фолбэки детерминистӣ
 * ҳамоно калиди ЯГОНА медиҳад, ва маҳз ҳамин калид «Submit»-и дубораро аз
 * сохтани lead-и дуюм нигоҳ медорад.
 */
export function newIdempotencyKey(): string {
  const globalCrypto = typeof globalThis !== "undefined" ? globalThis.crypto : undefined;
  if (globalCrypto && typeof globalCrypto.randomUUID === "function") {
    return globalCrypto.randomUUID();
  }
  return `k-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Фиристодани муроҷиат.
 *
 * Ҳеҷ гоҳ exception намепартояд: хатои шабака/HTTP ҳамчун `{ok:false, error}`
 * бармегардад, то форма ҳолати хаторо ОШКОРО нишон диҳад ва дархости корбар
 * бе шарҳ гум нашавад.
 */
export async function submitInquiry(
  payload: InquiryRequest,
): Promise<ContactApiResult<InquiryResponse>> {
  let response: Response;
  try {
    response = await fetch(`${publicApiBase()}${INQUIRIES_PATH}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      // Ҷавоби форма ҳеҷ гоҳ cache намешавад — он ба худи дархост вобаста аст.
      cache: "no-store",
      body: JSON.stringify(payload),
    });
  } catch {
    return { ok: false, error: { code: "network_error", message: "network error", status: 0 } };
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const envelope = body as { error?: { code?: string; message?: string } } | null;
    return {
      ok: false,
      error: {
        code: typeof envelope?.error?.code === "string" ? envelope.error.code : "internal_error",
        message:
          typeof envelope?.error?.message === "string" ? envelope.error.message : response.statusText,
        status: response.status,
      },
    };
  }

  if (!isInquiryResponse(body)) {
    return {
      ok: false,
      error: { code: "parse_error", message: "unexpected inquiry payload", status: response.status },
    };
  }
  return { ok: true, data: body };
}
