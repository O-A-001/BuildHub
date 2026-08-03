// Форматкунандаҳои СОФи офис ва форма (Phase 4.13).
//
// Ҳеҷ React, ҳеҷ дархост, ҳеҷ ҳолат — ҳамин чиз онҳоро бе DOM санҷиданӣ
// мекунад ва аз render ҷудо нигоҳ медорад.

import { CONTACT, weekdayKey, type Translate } from "./messages";
import type { OfficeHours, PublicOffice } from "./types";

/** `tel:` — танҳо рақам ва `+`; фосила ва қавс браузерро дар мобилӣ мешикананд. */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

export function mailtoHref(email: string): string {
  return `mailto:${email.trim()}`;
}

/**
 * Суроғаи як сатра барои `aria-label` ва корти хулоса.
 *
 * Қисмҳои холӣ партофта мешаванд — «Душанбе, , Тоҷикистон» аз набудани шаҳр
 * бадтар менамояд.
 */
export function addressLine(office: PublicOffice): string {
  return [office.address, office.district, office.city, office.country]
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .join(", ");
}

/** Матни як рӯзи ҷадвал: «09:00 – 18:00» ё «Истироҳат». */
export function hoursText(row: OfficeHours, t: Translate): string {
  if (row.is_closed || !row.opens || !row.closes) return t(CONTACT.hoursClosed);
  return `${row.opens} – ${row.closes}`;
}

/** Номи рӯзи ҳафта аз луғат (ҳеҷ гоҳ рақами хом ба корбар намерасад). */
export function weekdayText(day: number, t: Translate): string {
  return t(weekdayKey(day));
}

/**
 * Ҷадвали корӣ бо тартиби устувори рӯз.
 *
 * Backend аллакай мураттаб мефиристад, вале тартиб ин ҷо ТАКРОР баста
 * мешавад: рӯйхати ҷадвал дар ду ҷои гуногун (корт ва JSON-LD) истифода
 * мешавад ва тартиби гуногун ба корбар ду ҳақиқати гуногун медод.
 */
export function sortedHours(rows: readonly OfficeHours[]): OfficeHours[] {
  return [...rows].sort((left, right) => left.day - right.day);
}

/** Оё офис ягон блоки намоишшавандаи тамос дорад? */
export function hasContactBlock(office: PublicOffice): boolean {
  return office.phones.length > 0 || office.emails.length > 0;
}

/** Оё офис координати ОММАВӢ дорад (ҳарду майдон ва истиноди харита). */
export function hasPublicCoordinates(office: PublicOffice): boolean {
  return office.lat !== null && office.lng !== null;
}

/**
 * Калиди i18n-и хатои форма аз рӯи коди хатои backend.
 *
 * Матни худи backend ҲЕҶ ГОҲ ба корбар нишон дода намешавад: ӯ забони
 * дархостро намедонад ва матни ӯ дар se саҳифаи локализатсияшуда бегона аст.
 */
export function formErrorKey(code: string, status: number): string {
  if (status === 429 || code === "rate_limited") return CONTACT.formErrorRateLimited;
  if (status === 404) return CONTACT.formErrorUnavailable;
  if (status === 0 || code === "network_error") return CONTACT.formErrorNetwork;
  if (status === 400 || code === "validation_error") return CONTACT.formErrorValidation;
  return CONTACT.formErrorNetwork;
}
