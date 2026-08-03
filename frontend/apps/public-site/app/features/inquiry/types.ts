// Типҳо ва allowlist-ҳои формаи оммавӣ (Phase 4.9).
//
// Ҳар рӯйхат ин ҷо ба ҳамон allowlist-и BACKEND мувофиқ аст
// (`apps/public_site/models_inquiry.py`). Такрор қасдан аст: `apps/public-site`
// бо тести `noDashboardImport` аз `@buildhub/types` ҷудо нигоҳ дошта мешавад,
// ва ҳамон намунаи Phase 4.5 (`lib/apartmentQuery.ts`) истифода мешавад —
// нусхаи маҳаллӣ + тест.

/** Навъи форма. Ҳар кадом endpoint ва матни худро дорад. */
export const INQUIRY_KINDS = ["inquiry", "reservation"] as const;
export type InquiryKind = (typeof INQUIRY_KINDS)[number];

/** Мавзӯи муроҷиат — `PublicInquiry.Topic`. */
export const INQUIRY_TOPICS = [
  "general",
  "apartment",
  "project",
  "callback",
  "viewing",
  "mortgage",
] as const;
export type InquiryTopic = (typeof INQUIRY_TOPICS)[number];

/** Тарзи пардохт — `PublicReservationRequest.FinancingType`. */
export const FINANCING_TYPES = ["cash", "installment", "mortgage", "unknown"] as const;
export type FinancingType = (typeof FINANCING_TYPES)[number];

/** Вақти мувофиқи занг — `PublicReservationRequest.ContactTime`. */
export const CONTACT_TIMES = ["any", "morning", "afternoon", "evening"] as const;
export type ContactTime = (typeof CONTACT_TIMES)[number];

/** Забонҳои дастгиришаванда (ҳамон се забони platform). */
export const INQUIRY_LANGUAGES = ["tg", "ru", "en"] as const;
export type InquiryLanguage = (typeof INQUIRY_LANGUAGES)[number];

/** Майдонҳое, ки хатои намоишшаванда дошта метавонанд. */
export const INQUIRY_FIELDS = [
  "fullName",
  "phone",
  "email",
  "message",
  "consent",
  "apartment",
] as const;
export type InquiryField = (typeof INQUIRY_FIELDS)[number];

/** Ҳолати назоратшавандаи форма. */
export interface InquiryFormValue {
  fullName: string;
  phone: string;
  email: string;
  message: string;
  topic: InquiryTopic;
  financingType: FinancingType;
  contactTime: ContactTime;
  preferredLanguage: InquiryLanguage;
  consent: boolean;
  marketingConsent: boolean;
  /** Майдони дом — браузери воқеӣ онро ҳеҷ гоҳ намебинад ва пур намекунад. */
  companyWebsite: string;
}

/** Хатоҳои майдонҳо: `field -> коди хато` (на матн — матн аз луғат меояд). */
export type InquiryErrors = Partial<Record<InquiryField, string>>;

/** Натиҷаи муваффақи фиристодан — айнан бадани ҷавоби backend. */
export interface InquirySubmissionResult {
  /** `null` танҳо вақте, ки дархост ҳамчун боти эҳтимолӣ партофта шуд. */
  reference: string | null;
  status: string;
  message_key: string;
  next_steps: string[];
}

/** Хатои фиристодан дар шакли барои UI омода. */
export interface InquirySubmissionError {
  /** Коди луғат: `generic | network | rateLimited | notFound | disabled`. */
  code: string;
  /** Хатоҳои майдонӣ, агар backend онҳоро нишон дода бошад. */
  fields: InquiryErrors;
}
