// Форматкунии қиматҳои корт барои дилхоҳҳо ва муқоиса.
//
// СИЁСАТИ НАРХ (§4-и қарордоди Phase 4.5) — бетағйир:
//   * нарх ҳамеша сатри Decimal аст ва тавассути `formatMoney` мегузарад;
//   * `price === null` маънои «пинҳон ё муайян нашуда» дорад — матн аз
//     КАЛИДИ i18n-и худи backend (`price_display`) меояд;
//   * ҳеҷ рақами сохта, ҳеҷ ҳисоби тахминӣ (масалан нарх аз масоҳат) —
//     ҷадвали муқоиса дар ин ҳолат «—» нишон медиҳад.

import { formatDecimal, formatMoney, type Locale } from "@buildhub/i18n";

import { APARTMENT_KEYS, FAV } from "./messages";
import type { ApartmentStatus, PublicApartmentCard } from "./types";

/** Тарҷумони калид — ҳамон имзои `useTenant().t`. */
export type Translate = (key: string) => string;

/** Танҳо калидҳои ин ду namespace аз backend қабул мешаванд. */
const ALLOWED_KEY_PREFIXES = ["public.apartments.", "public.favorites."] as const;

/**
 * Калиди i18n-и аз backend омада.
 *
 * Ҷавоби вайрон метавонист калиди бегонаи луғат (масалан матни хатои дохилӣ)
 * ба саҳифаи оммавӣ барорад — бинобар ин allowlist-и префикс.
 */
export function selectionMessageKey(key: string | null, fallback: string): string {
  if (key === null) return fallback;
  return ALLOWED_KEY_PREFIXES.some((prefix) => key.startsWith(prefix)) ? key : fallback;
}

/** Калиди i18n-и ҳолати оммавӣ. */
export function apartmentStatusKey(status: ApartmentStatus): string {
  return `public.apartments.status.${status}`;
}

/** Матни ҳолат; `null` (пинҳон) -> калиди «ҳолат нишон дода намешавад». */
export function formatApartmentStatus(
  status: ApartmentStatus | null,
  t: Translate,
): string {
  return t(status === null ? APARTMENT_KEYS.statusHidden : apartmentStatusKey(status));
}

/** Аломати матнии ҳолат — ҳолат ҲЕҶ ГОҲ танҳо бо ранг фарқ намекунад. */
const STATUS_GLYPH: Record<ApartmentStatus, string> = {
  available: "●",
  reserved: "◐",
  sold: "✕",
  not_available: "—",
};

export function apartmentStatusGlyph(status: ApartmentStatus | null): string {
  return status === null ? "·" : STATUS_GLYPH[status];
}

/** Масоҳат бо воҳиди ченак; сатри холӣ вақте қимат нест. */
export function formatArea(locale: Locale, value: string | null, t: Translate): string {
  if (value === null || value === "") return "";
  return `${formatDecimal(locale, value, 1)} ${t(APARTMENT_KEYS.unitArea)}`;
}

/** Нархи умумӣ; вақте пинҳон — матн аз калиди backend. */
export function formatPrice(
  locale: Locale,
  card: Pick<PublicApartmentCard, "price" | "price_display" | "currency">,
  t: Translate,
): string {
  if (card.price === null || card.price === "") {
    return t(selectionMessageKey(card.price_display, APARTMENT_KEYS.priceHidden));
  }
  return formatMoney(locale, card.price, card.currency ?? "");
}

/** Нархи 1 м²; сатри холӣ вақте пинҳон ё нест. */
export function formatPricePerM2(
  locale: Locale,
  card: Pick<PublicApartmentCard, "price_per_m2" | "currency">,
  t: Translate,
): string {
  if (card.price_per_m2 === null || card.price_per_m2 === "") return "";
  return `${formatMoney(locale, card.price_per_m2, card.currency ?? "")} ${t(
    APARTMENT_KEYS.unitPerArea,
  )}`;
}

/**
 * Матни ороиш.
 *
 * Рамзи ношинос ҳамчун калид тарҷума намешавад — ба ҷои калиди хом худи рамз
 * бармегардад, вагарна дар саҳифа сатри техникӣ пайдо мешуд.
 */
export function formatFinishing(value: string, t: Translate): string {
  if (value === "") return "";
  const key = `public.apartments.finishing.${value}`;
  const text = t(key);
  return text === key ? value : text;
}

/** Матни самт — ҳамон қоидаи `formatFinishing`. */
export function formatOrientation(value: string, t: Translate): string {
  if (value === "") return "";
  const key = `public.apartments.orientation.${value}`;
  const text = t(key);
  return text === key ? value : text;
}

/**
 * Матни як хусусият.
 *
 * BOOLEAN танҳо номро нишон медиҳад (мавҷудияташ маънои «ҳаст»), боқимонда
 * `ном: қимат`. Ном аз маълумоти tenant меояд ва ҳеҷ гоҳ тарҷума намешавад.
 */
export function formatFeature(feature: {
  name: string;
  value_type: string;
  value: string;
}): string {
  const name = feature.name.trim();
  const value = feature.value.trim();
  if (value === "") return name;
  return name === "" ? value : `${name}: ${value}`;
}

/** Матни алтернативии тасвир; холӣ -> сарлавҳа. */
export function cardImageAlt(card: PublicApartmentCard): string {
  const alt = card.image_alt.trim();
  return alt === "" ? card.title : alt;
}

/** Ҳарфи аввали сарлавҳа барои ҷойгузини тасвир (сурогат намешиканад). */
export function cardInitial(card: PublicApartmentCard): string {
  return Array.from(card.title.trim())[0] ?? "?";
}

/** Сарлавҳаи кӯтоҳи корт барои сутуни ҷадвал ва матни тугма. */
export function cardHeading(card: PublicApartmentCard): string {
  const title = card.title.trim();
  if (title !== "") return title;
  return card.number ?? card.slug;
}

/** Калиди матни хато (коди дохилӣ ҳеҷ гоҳ ба корбар намерасад). */
export function selectionErrorKey(code: string): string {
  return code === "network_error" ? "error.network_error" : FAV.errorText;
}
