// Ёварони СОФи саҳифаи офисҳо (Phase 4.13) — бе React ва бе дархост.
//
// Ҳамаи табдилҳои «шакли форма ↔ шакли API» маҳз ин ҷоянд. Сабаб амалист:
// формаи офис рӯйхати телефон/почтаро ҳамчун МАТНИ бисёрсатра нигоҳ медорад
// (роҳи қулайтарини таҳрир), вале API массиви сатрҳо мехоҳад — ва ин табдил
// бояд ҶУДОГОНА санҷида шавад, на танҳо тавассути render.
//
// ҲЕҶ қоидаи бизнес ин ҷо такрор намешавад: валидатсияи телефон, ҷадвали корӣ
// ва монеаҳои нашр дар backend мемонанд. Ин ҷо танҳо шакл аст.

import { ApiClientError } from "@buildhub/api-client";
import type { OfficeDto, OfficeHoursDto, OfficeWriteBody } from "@buildhub/api-client/src/office-settings";
import type { PublicSiteLocale } from "@buildhub/types";
import { errorMessage, type Locale } from "@buildhub/i18n";

/** Рӯзҳои ҳафта бо тартиби ISO — 0 душанбе … 6 якшанбе. */
export const WEEKDAYS: readonly number[] = [0, 1, 2, 3, 4, 5, 6];

/** Локалҳои сайти оммавӣ — ҳамон рӯйхати `validators.ALLOWED_LOCALES`. */
export const OFFICE_LOCALES: readonly PublicSiteLocale[] = ["tg", "ru", "en"];

/** Матни бисёрсатра → массиви тозаи сатрҳо (бе холӣ ва бе такрор). */
export function linesToList(text: string): string[] {
  const result: string[] = [];
  for (const raw of text.split("\n")) {
    const value = raw.trim();
    if (value && !result.includes(value)) result.push(value);
  }
  return result;
}

/** Массиви сатрҳо → матни бисёрсатраи форма. */
export function listToLines(values: readonly string[]): string {
  return values.join("\n");
}

/**
 * Ҷадвали пурраи ҳафт рӯз аз ҷадвали қисман пуршуда.
 *
 * Форма ҲАМЕША ҳафт сатр нишон медиҳад: рӯзи набуда «истироҳат» аст ва
 * таҳриргар бояд онро БУБИНАД. Ҷадвали «холӣ» ба он мемонд, ки маълумот гум
 * шудааст.
 */
export function fullWeek(rows: readonly OfficeHoursDto[]): OfficeHoursDto[] {
  const byDay = new Map(rows.map((row) => [row.day, row]));
  return WEEKDAYS.map(
    (day) => byDay.get(day) ?? { day, is_closed: true, opens: "", closes: "" },
  );
}

/**
 * Ҷадвали форма → payload.
 *
 * Рӯзи истироҳат вақтро аз даст медиҳад — ҳамон қоидаи backend
 * (`validate_working_hours`): «пӯшида, аз 9 то 18» ба муштарӣ ду чизи муқобил
 * мегӯяд ва дар сатҳи база рад мешавад.
 */
export function hoursToPayload(rows: readonly OfficeHoursDto[]): OfficeHoursDto[] {
  return rows.map((row) =>
    row.is_closed
      ? { day: row.day, is_closed: true, opens: "", closes: "" }
      : { day: row.day, is_closed: false, opens: row.opens, closes: row.closes },
  );
}

/**
 * Координатаи форма → қимати API.
 *
 * Сатри холӣ `null` мешавад (на `"0"`): «холӣ» ва «нуқтаи сифр дар уқёнус» ду
 * чизи тамоман гуногунанд. Ҳарду майдон якҷоя таҳрир мешаванд — backend
 * «нимкоордината»-ро рад мекунад.
 */
export function coordinateValue(raw: string): string | null {
  const value = raw.trim();
  return value === "" ? null : value;
}

/** Ҳолати форма → бадани `PATCH`/`POST`. */
export function toWriteBody(form: OfficeFormState): OfficeWriteBody {
  return {
    name: form.name.trim(),
    office_type: form.officeType,
    address: form.address.trim(),
    city: form.city.trim(),
    district: form.district.trim(),
    region: form.region.trim(),
    country: form.country.trim(),
    postal_code: form.postalCode.trim(),
    latitude: coordinateValue(form.latitude),
    longitude: coordinateValue(form.longitude),
    phones: linesToList(form.phones),
    emails: linesToList(form.emails),
    working_hours: hoursToPayload(form.workingHours),
    is_primary: form.isPrimary,
    show_map: form.showMap,
    show_phones: form.showPhones,
    show_emails: form.showEmails,
    show_working_hours: form.showWorkingHours,
  };
}

/** Ҳолати таҳриршавандаи форма. */
export interface OfficeFormState {
  name: string;
  officeType: OfficeDto["office_type"];
  address: string;
  city: string;
  district: string;
  region: string;
  country: string;
  postalCode: string;
  latitude: string;
  longitude: string;
  phones: string;
  emails: string;
  workingHours: OfficeHoursDto[];
  isPrimary: boolean;
  showMap: boolean;
  showPhones: boolean;
  showEmails: boolean;
  showWorkingHours: boolean;
}

/** Ҳолати ХОЛИИ форма барои офиси нав. */
export function emptyForm(): OfficeFormState {
  return {
    name: "",
    officeType: "sales",
    address: "",
    city: "",
    district: "",
    region: "",
    country: "",
    postalCode: "",
    latitude: "",
    longitude: "",
    phones: "",
    emails: "",
    workingHours: fullWeek([]),
    isPrimary: false,
    showMap: true,
    showPhones: true,
    showEmails: true,
    showWorkingHours: true,
  };
}

/** DTO → ҳолати форма. */
export function toForm(office: OfficeDto): OfficeFormState {
  return {
    name: office.name,
    officeType: office.office_type,
    address: office.address,
    city: office.city,
    district: office.district,
    region: office.region,
    country: office.country,
    postalCode: office.postal_code,
    latitude: office.latitude ?? "",
    longitude: office.longitude ?? "",
    phones: listToLines(office.phones),
    emails: listToLines(office.emails),
    workingHours: fullWeek(office.working_hours),
    isPrimary: office.is_primary,
    showMap: office.show_map,
    showPhones: office.show_phones,
    showEmails: office.show_emails,
    showWorkingHours: office.show_working_hours,
  };
}

/** Тартиби НАВ пас аз ҳаракати як сатр — рӯйхати ПУРРА (backend қисманро рад мекунад). */
export function movedOrder(ids: readonly string[], id: string, delta: number): string[] {
  const index = ids.indexOf(id);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= ids.length) return [...ids];
  const next = [...ids];
  next.splice(index, 1);
  next.splice(target, 0, id);
  return next;
}

/** Оё ин хатои version-и кӯҳна аст (409)? */
export function isStaleError(raised: unknown): boolean {
  return (
    raised instanceof ApiClientError &&
    (raised.status === 409 || raised.code === "stale_version" || raised.code === "conflict")
  );
}

/** Матни хато барои корбар — ҳеҷ гоҳ матни хоми backend. */
export function officeErrorText(locale: Locale, raised: unknown, fallback: string): string {
  if (raised instanceof ApiClientError) return errorMessage(locale, raised.code, raised.message);
  return fallback;
}
