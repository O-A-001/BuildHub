// Фиристодани формаи оммавӣ ба Public API (Phase 4.9).
//
// `lib/publicApi.ts` танҳо `publicGet` дорад (ва файли муштараки якчанд
// feature аст), бинобар ин POST-и худи ҳамин feature ин ҷо зиндагӣ мекунад ва
// ТАНҲО `publicApiBase()`-ро аз он мегирад — як манбаи origin барои тамоми
// сайт.
//
// Ду қоидаи муҳим:
//
// 1. **Ҳеҷ гоҳ exception намепартояд.** Хатои шабака ҳамчун натиҷаи типдор
//    бармегардад, то компонент ҳолати «дастнорас»-ро ошкоро нишон диҳад ва
//    тугмаи «такрор» кор кунад.
// 2. **Калиди идемпотентӣ дар клиент сохта мешавад** ва то муваффақият
//    ИВАЗ НАМЕШАВАД. Маҳз ҳамин чиз такрори дархостро дар шабакаи суст (ва
//    пахши дукаратаи тугмаро) бехатар мекунад: backend ҳамон сатрро
//    бармегардонад, на сатри нав.

import { publicApiBase } from "../../../lib/publicApi";

import type {
  InquiryFormValue,
  InquiryKind,
  InquirySubmissionError,
  InquirySubmissionResult,
} from "./types";

/** Роҳҳои Public API — ҳамон роҳҳои `apps/public_site/urls_inquiry.py`. */
export const INQUIRY_PATHS: Record<InquiryKind, string> = {
  inquiry: "/inquiries/",
  reservation: "/reservation-requests/",
};

/** Кодҳои хатои backend -> кодҳои луғати `public.inquiry.error.server.*`. */
const SERVER_ERROR_MAP: Record<string, string> = {
  rate_limited: "rateLimited",
  apartment_not_public: "notFound",
  apartment_wrong_tenant: "notFound",
  network_error: "network",
  parse_error: "generic",
};

/** Кодҳое, ки маънои «форма хомӯш аст»-ро доранд (404-и дарвозаи feature). */
const DISABLED_REASONS = new Set(["PUBLIC_CONTACT_FORM_DISABLED", "PUBLIC_RESERVATIONS_DISABLED"]);

export interface SubmitOptions {
  kind: InquiryKind;
  value: InquiryFormValue;
  /** `public_slug`-и квартира (барои дархости банд ҲАТМИСТ). */
  apartment?: string;
  /** `public_slug`-и лоиҳа. */
  project?: string;
  /** Роҳи саҳифаи сарчашма — танҳо path, бе query. */
  sourcePage?: string;
  /** Калиди идемпотентӣ (ҳамон дархост -> ҳамон рақами истинод). */
  idempotencyKey?: string;
  /** Забони дархост (`?locale=`), барои матни хатоҳои сервер. */
  locale?: string;
}

export type SubmitOutcome =
  | { ok: true; data: InquirySubmissionResult }
  | { ok: false; error: InquirySubmissionError };

/** Калиди идемпотентии тасодуфӣ (ҳамон формати `[A-Za-z0-9._:-]{8,64}`). */
export function createIdempotencyKey(): string {
  const globalCrypto = typeof globalThis !== "undefined" ? globalThis.crypto : undefined;
  if (globalCrypto && typeof globalCrypto.randomUUID === "function") {
    return globalCrypto.randomUUID().replace(/-/g, "");
  }
  // Fallback барои муҳити бе `crypto` (SSR-и кӯҳна, тест): ҳамон дарозӣ ва
  // ҳамон маҷмӯи аломат — калид сирр нест, танҳо бояд ягона бошад.
  const random = Math.random().toString(36).slice(2);
  return `k${Date.now().toString(36)}${random}`.slice(0, 64).padEnd(8, "0");
}

/** Роҳи ҷории саҳифа бе query (query метавонад токен дошта бошад). */
export function currentSourcePage(): string {
  if (typeof window === "undefined") return "";
  return window.location.pathname || "";
}

/** Баданаи дархост — ТАНҲО майдонҳои қарордоди backend. */
export function buildRequestBody(options: SubmitOptions): Record<string, unknown> {
  const { value, kind } = options;
  const body: Record<string, unknown> = {
    full_name: value.fullName.trim(),
    phone: value.phone.trim(),
    email: value.email.trim(),
    message: value.message,
    preferred_language: value.preferredLanguage,
    consent: value.consent === true,
    marketing_consent: value.marketingConsent === true,
    // Майдони дом ҳамеша фиристода мешавад — холӣ будани он қисми қарордод аст.
    company_website: value.companyWebsite ?? "",
  };
  if (options.sourcePage) body.source_page = options.sourcePage;
  if (options.idempotencyKey) body.idempotency_key = options.idempotencyKey;
  if (options.apartment) body.apartment = options.apartment;

  if (kind === "reservation") {
    body.financing_type = value.financingType;
    body.preferred_contact_time = value.contactTime;
  } else {
    body.topic = value.topic;
    if (options.project) body.project = options.project;
  }
  return body;
}

function errorFrom(code: string, reason: string | undefined): InquirySubmissionError {
  if (reason && DISABLED_REASONS.has(reason)) return { code: "disabled", fields: {} };
  return { code: SERVER_ERROR_MAP[code] ?? "generic", fields: {} };
}

/** Формаро мефиристад. ҲЕҶ ГОҲ exception намепартояд. */
export async function submitInquiry(options: SubmitOptions): Promise<SubmitOutcome> {
  const path = INQUIRY_PATHS[options.kind];
  const query = options.locale ? `?locale=${encodeURIComponent(options.locale)}` : "";

  let response: Response;
  try {
    response = await fetch(`${publicApiBase()}${path}${query}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(buildRequestBody(options)),
    });
  } catch {
    return { ok: false, error: { code: "network", fields: {} } };
  }

  let parsed: unknown = null;
  try {
    parsed = await response.json();
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    const envelope = (parsed ?? {}) as {
      error?: { code?: string; details?: { reason?: string } };
    };
    return {
      ok: false,
      error: errorFrom(envelope.error?.code ?? "generic", envelope.error?.details?.reason),
    };
  }

  const data = (parsed ?? {}) as Partial<InquirySubmissionResult>;
  if (typeof data.status !== "string" || !Array.isArray(data.next_steps)) {
    return { ok: false, error: { code: "generic", fields: {} } };
  }
  return {
    ok: true,
    data: {
      reference: typeof data.reference === "string" ? data.reference : null,
      status: data.status,
      message_key: typeof data.message_key === "string" ? data.message_key : "",
      next_steps: data.next_steps.filter((step): step is string => typeof step === "string"),
    },
  };
}
