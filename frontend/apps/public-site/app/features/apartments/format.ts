// Форматкунии қиматҳои каталог (масоҳат, нарх, ҳолат).
//
// Ҳеҷ матни корбар ин ҷо сахткод намешавад — ҳамааш калиди i18n аст ва
// тавассути `t` мегузарад. Ададҳо ҳамеша аз сатри Decimal-и backend
// (`formatDecimal`/`formatMoney`) сохта мешаванд, ҳеҷ гоҳ аз `parseFloat`.

import { formatDecimal, formatMoney, type Locale } from "@buildhub/i18n";

import { APT } from "./messages";
import type { ApartmentCatalogItem, ApartmentStatus } from "./types";

/** Тарҷумони калид — ҳамон имзои `useTenant().t`. */
export type Translate = (key: string) => string;

/** Префикси ягонаи калидҳое, ки backend иҷозат дорад пешниҳод кунад. */
const ALLOWED_KEY_PREFIX = "public.apartments.";

/**
 * Калиди i18n-и аз backend омада.
 *
 * Танҳо калидҳои namespace-и худи каталог қабул мешаванд: вагарна ҷавоби
 * вайрон метавонист матни бегонаи луғат (масалан хатои дохилӣ) ба саҳифаи
 * оммавӣ барорад.
 */
export function apartmentMessageKey(key: string | null, fallback: string): string {
  return key !== null && key.startsWith(ALLOWED_KEY_PREFIX) ? key : fallback;
}

/**
 * Калиди i18n-и ҳолати оммавӣ.
 *
 * `null` маънои «профил ҳолатро нишон намедиҳад» (`show_status=false`) дорад
 * — на «ҳолат номаълум». Дар ин ҳолат калиди ҷудогонаи `…status.hidden`
 * бармегардад, то UI ҳеҷ гоҳ ҳолати сохта («Дастрас») нанависад.
 */
export function apartmentStatusKey(status: ApartmentStatus | null): string {
  return status === null ? APT.statusHidden : `public.apartments.status.${status}`;
}

/**
 * Аломати матнии ҳолат.
 *
 * Ҳолат ҲЕҶ ГОҲ танҳо бо ранг фарқ намекунад (дастрасӣ): ҳар ҳолат аломати
 * геометрии худӣ дорад, ки барои хонандаи экран пинҳон аст ва танҳо ба
 * биноён ёрӣ мерасонад.
 */
const STATUS_GLYPH: Record<ApartmentStatus, string> = {
  available: "●",
  reserved: "◐",
  sold: "✕",
  not_available: "—",
};

/** `null` (ҳолат пинҳон) аломати худро дорад — на аломати `not_available`. */
export function apartmentStatusGlyph(status: ApartmentStatus | null): string {
  return status === null ? "○" : STATUS_GLYPH[status];
}

/** Масоҳат бо воҳиди ченак; сатри холӣ вақте қимат нест. */
export function formatApartmentArea(
  locale: Locale,
  value: string | null,
  t: Translate,
): string {
  if (value === null || value === "") return "";
  return `${formatDecimal(locale, value, 1)} ${t(APT.unitArea)}`;
}

/**
 * Нархи намоишӣ.
 *
 * `price === null` маънои «пинҳон ё нест» дорад — дар ин ҳолат матн аз
 * калиди i18n-и backend меояд (§4), на аз матни сахткодшуда.
 */
export function formatApartmentPrice(
  locale: Locale,
  item: Pick<ApartmentCatalogItem, "price" | "price_display" | "currency">,
  t: Translate,
): string {
  if (item.price === null || item.price === "") {
    return t(apartmentMessageKey(item.price_display, APT.priceHidden));
  }
  // Валюта ҳамроҳи нарх меояд; агар он ба ҳар сабаб холӣ бошад, ҳеҷ валютаи
  // «пешфарз» тахмин карда НАМЕШАВАД (§4 — ҳеҷ табдил, ҳеҷ фарзия), балки
  // танҳо худи адад форматкунӣ мешавад.
  if (item.currency === null || item.currency === "") {
    return formatDecimal(locale, item.price, 2);
  }
  return formatMoney(locale, item.price, item.currency);
}

/** Нархи 1 м²; сатри холӣ вақте пинҳон ё нест. */
export function formatApartmentPricePerM2(
  locale: Locale,
  item: Pick<ApartmentCatalogItem, "price_per_m2" | "currency">,
  t: Translate,
): string {
  if (item.price_per_m2 === null || item.price_per_m2 === "") return "";
  const amount =
    item.currency === null || item.currency === ""
      ? formatDecimal(locale, item.price_per_m2, 2)
      : formatMoney(locale, item.price_per_m2, item.currency);
  return `${amount} ${t(APT.unitPerArea)}`;
}

/**
 * Матни алтернативии тасвир.
 *
 * Backend `image_alt`-и локализатсияшуда медиҳад; агар холӣ бошад, сарлавҳаи
 * объект истифода мешавад — тасвири бе alt дар саҳифаи оммавӣ мамнӯъ аст.
 */
export function apartmentImageAlt(item: ApartmentCatalogItem): string {
  const alt = item.image_alt.trim();
  return alt === "" ? item.title : alt;
}

/**
 * Ҳарфи аввали сарлавҳа барои ҷойгузини тасвир.
 *
 * `Array.from` истифода мешавад, то ҳарфи кирилӣ/сурогатӣ нашиканад.
 */
export function apartmentInitial(item: ApartmentCatalogItem): string {
  return Array.from(item.title.trim())[0] ?? "?";
}
