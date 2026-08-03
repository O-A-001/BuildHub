// Валидатсияи формаи оммавӣ (Phase 4.9).
//
// **Ин валидатсия ҲИМОЯ НЕСТ.** Ҳимояи воқеӣ дар backend аст
// (`apps/public_site/antispam.py`) ва он ҳамаи ҳамин қоидаҳоро аз нав иҷро
// мекунад. Вазифаи ин файл танҳо UX аст: корбар набояд барои фаҳмидани он ки
// рақами телефонаш нодуруст аст, дархости шабака интизор шавад.
//
// Аз ин рӯ ҳар қоида ин ҷо аз қоидаи backend САХТТАР НЕСТ: агар ин ҷо
// сахттар мебуд, форма вуруди комилан дурустро рад мекард ва корбар сабабро
// намефаҳмид.
//
// Функсияҳо коди хато бармегардонанд (`phone.invalid`), на матн: матн аз
// луғат меояд ва ба забон вобаста аст.

import {
  INQUIRY_FIELDS,
  type InquiryErrors,
  type InquiryField,
  type InquiryFormValue,
} from "./types";

/** Ҳадди дарозии паём — ҳамон қимати `antispam.MAX_MESSAGE_LENGTH`. */
export const MAX_MESSAGE_LENGTH = 2000;
/** Ҳадди дарозии ном — ҳамон қимати `antispam.MAX_NAME_LENGTH`. */
export const MAX_NAME_LENGTH = 150;
/** Ҳадди рақамҳои телефон — ҳамон қимати `antispam.MIN/MAX_PHONE_DIGITS`. */
export const MIN_PHONE_DIGITS = 9;
export const MAX_PHONE_DIGITS = 15;

/** Тартиби намоиши хатоҳо дар хулоса ва тартиби ҷустуҷӯи фокус. */
export const FIELD_ORDER: readonly InquiryField[] = INQUIRY_FIELDS;

/** Танҳо рақамҳо — ҳамон қадами аввали `crm.normalizers.normalize_phone`. */
export function phoneDigits(raw: string): string {
  return (raw || "").replace(/\D/g, "");
}

/**
 * Рақами телефон дуруст аст?
 *
 * Рақами миллии бе коди кишвар (9 рақам) низ қабул мешавад: backend ба он
 * коди пешфарзи кишварро худаш меафзояд. Агар ин ҷо коди кишварро талаб
 * мекардем, шакли маъмулии маҳаллӣ («44 600 61 61») рад мешуд.
 */
export function isValidPhone(raw: string): boolean {
  const digits = phoneDigits(raw).replace(/^0+/, "");
  return digits.length >= MIN_PHONE_DIGITS && digits.length <= MAX_PHONE_DIGITS;
}

/** Email-и шакли оддии дуруст (санҷиши ниҳоӣ дар backend). */
export function isValidEmail(raw: string): boolean {
  const value = (raw || "").trim();
  if (!value || value.length > 254) return false;
  const at = value.indexOf("@");
  if (at <= 0 || at !== value.lastIndexOf("@")) return false;
  const domain = value.slice(at + 1);
  if (!domain.includes(".") || domain.startsWith(".") || domain.endsWith(".")) return false;
  return !/\s/.test(value);
}

/**
 * Ҳамаи хатоҳои форма.
 *
 * `requireApartment` барои дархости банд рост аст: он ҷо квартира ҲАТМИСТ ва
 * бе он endpoint 400 медиҳад. Барои муроҷиати оддӣ квартира ихтиёрист.
 */
export function validateInquiry(
  value: InquiryFormValue,
  options: { requireApartment?: boolean; apartment?: string } = {}
): InquiryErrors {
  const errors: InquiryErrors = {};

  const name = (value.fullName || "").trim();
  if (!name) errors.fullName = "name.required";
  else if (name.length < 2) errors.fullName = "name.tooShort";

  const phone = (value.phone || "").trim();
  if (!phone) errors.phone = "phone.required";
  else if (!isValidPhone(phone)) errors.phone = "phone.invalid";

  const email = (value.email || "").trim();
  if (email && !isValidEmail(email)) errors.email = "email.invalid";

  if ((value.message || "").length > MAX_MESSAGE_LENGTH) errors.message = "message.tooLong";

  if (value.consent !== true) errors.consent = "consent.required";

  if (options.requireApartment && !(options.apartment || "").trim()) {
    errors.apartment = "apartment.required";
  }

  return errors;
}

/** Аввалин майдони хатодор бо тартиби собит (барои гузоштани фокус). */
export function firstErrorField(errors: InquiryErrors): InquiryField | null {
  for (const field of FIELD_ORDER) {
    if (errors[field]) return field;
  }
  return null;
}

/** Форма хато дорад? */
export function hasErrors(errors: InquiryErrors): boolean {
  return FIELD_ORDER.some((field) => Boolean(errors[field]));
}

/** Қимати холии форма (ҳамаи майдонҳо назоратшаванда). */
export function emptyInquiryValue(
  overrides: Partial<InquiryFormValue> = {}
): InquiryFormValue {
  return {
    fullName: "",
    phone: "",
    email: "",
    message: "",
    topic: "general",
    financingType: "unknown",
    contactTime: "any",
    preferredLanguage: "tg",
    consent: false,
    marketingConsent: false,
    companyWebsite: "",
    ...overrides,
  };
}
