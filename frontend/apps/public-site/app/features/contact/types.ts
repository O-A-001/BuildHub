// Шакли қарордоди `GET /api/public/v1/offices/` ва `POST .../inquiries/`
// (Phase 4.13).
//
// ЧАРО ИН ҶО, НА ДАР `@buildhub/types`: тести меъмории МАВҶУДА
// `app/components/__tests__/noDashboardImport.test.ts` воридоти
// `@buildhub/types`-ро дар public-site МАМНӮЪ мекунад — ҳамон сабабе, ки дар
// `../map/types.ts` ва `../apartments/types.ts` шарҳ дода шудааст.
//
// Координата `number` аст (ченаки геометрӣ, на пул) — ҳамон қарордоди
// `/locations/`. Ҳеҷ қимати пулӣ дар ин сарҳад умуман нест.

/** Навъи офис — айнан `PublicOffice.OfficeType`-и backend. */
export type OfficeType = "head" | "sales" | "showroom" | "service" | "other";

/** Як рӯзи ҷадвали корӣ. `opens`/`closes` барои рӯзи истироҳат сатри холианд. */
export interface OfficeHours {
  /** 0 душанбе … 6 якшанбе (ISO-8601). */
  day: number;
  is_closed: boolean;
  opens: string;
  closes: string;
}

/** Як офиси оммавӣ. */
export interface PublicOffice {
  /** Калиди устувори DOM (`office:<public_id>`) — ID-и хоми база НЕСТ. */
  key: string;
  public_id: string;
  office_type: OfficeType;
  is_primary: boolean;
  title: string;
  description: string;
  directions: string;
  address: string;
  city: string;
  district: string;
  region: string;
  country: string;
  postal_code: string;
  /** `null` вақте профил `show_map=false` дорад ё координат нест. */
  lat: number | null;
  lng: number | null;
  /** Холӣ вақте профил намоиши блокро хомӯш кардааст. */
  phones: string[];
  emails: string[];
  working_hours: OfficeHours[];
  map_url: string | null;
  geo_uri: string | null;
}

export interface PublicOfficesResponse {
  locale: string;
  count: number;
  /** Калиди офиси асосӣ ё `null`. */
  primary_key: string | null;
  results: PublicOffice[];
}

/** Мавзӯи муроҷиат — айнан `PublicInquiry.Topic`-и backend. */
export type InquiryTopic =
  | "general"
  | "apartment"
  | "project"
  | "callback"
  | "viewing"
  | "mortgage";

export const INQUIRY_TOPICS: readonly InquiryTopic[] = [
  "general",
  "callback",
  "viewing",
  "apartment",
  "project",
  "mortgage",
];

/** Payload-и `POST /api/public/v1/inquiries/` (қарордоди Phase 4.9). */
export interface InquiryRequest {
  full_name: string;
  phone: string;
  email: string;
  topic: InquiryTopic;
  message: string;
  consent: boolean;
  marketing_consent: boolean;
  source_page: string;
  preferred_language: string;
  idempotency_key: string;
  /** Майдони дом — ҲАМЕША холӣ фиристода мешавад. */
  company_website: string;
}

/** Ҷавоби форма — ҳеҷ ID-и дохилӣ надорад. */
export interface InquiryResponse {
  reference: string | null;
  status: string;
  message_key: string;
  next_steps: string[];
}

export interface ContactApiError {
  code: string;
  message: string;
  status: number;
}

export type ContactApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ContactApiError };

// --- муҳофизи навъ ----------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isOffice(value: unknown): value is PublicOffice {
  return (
    isRecord(value) &&
    typeof value.key === "string" &&
    typeof value.public_id === "string" &&
    typeof value.title === "string" &&
    typeof value.is_primary === "boolean" &&
    Array.isArray(value.phones) &&
    Array.isArray(value.emails) &&
    Array.isArray(value.working_hours)
  );
}

/**
 * Санҷиши шакли ҷавоб ПЕШ аз истифода.
 *
 * `fetch` ҳар JSON-ро бармегардонад ва `as T` дурӯғ мегӯяд. Ҷавоби вайрон
 * (proxy, саҳифаи хато, версияи кӯҳнаи backend) бояд ба ҳолати ОШКОРОИ
 * «хато» барад, на ба `undefined.map(...)` дар render.
 */
export function isPublicOfficesResponse(value: unknown): value is PublicOfficesResponse {
  if (!isRecord(value)) return false;
  if (typeof value.locale !== "string") return false;
  if (typeof value.count !== "number") return false;
  if (!Array.isArray(value.results)) return false;
  return value.results.every(isOffice);
}

export function isInquiryResponse(value: unknown): value is InquiryResponse {
  return (
    isRecord(value) &&
    typeof value.status === "string" &&
    typeof value.message_key === "string" &&
    Array.isArray(value.next_steps)
  );
}
