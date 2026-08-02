// Форматкунии қиматҳои саҳифаи тафсилот.
//
// Ҳамон қоидаҳои `features/apartments/format.ts`: ҳеҷ матни корбар сахткод
// намешавад, ҳар адад аз сатри Decimal-и backend сохта мешавад (ҳеҷ гоҳ
// `parseFloat` барои намоиш), ва калиди i18n-и аз backend омада ҳатман ба
// namespace-и худи каталог тааллуқ дошта бошад.

import { formatDecimal, formatMoney, type Locale } from "@buildhub/i18n";

import {
  apartmentFinishingLabel,
  apartmentOrientationLabel,
  apartmentViewTypeLabel,
} from "../apartments/facets";
import { APD } from "./messages";
import type { ApartmentDetail, ApartmentDetailStatus } from "./types";

export type Translate = (key: string) => string;

/** Танҳо калиди namespace-и каталог аз backend қабул мешавад. */
const ALLOWED_KEY_PREFIX = "public.apartments.";

export function detailMessageKey(key: string | null, fallback: string): string {
  return key !== null && key.startsWith(ALLOWED_KEY_PREFIX) ? key : fallback;
}

/** Калиди i18n-и ҳолати оммавӣ; `null` -> ҳолат пинҳон аст. */
export function detailStatusKey(status: ApartmentDetailStatus | null): string {
  return status === null ? "public.apartments.status.hidden" : `public.apartments.status.${status}`;
}

/** Масоҳат бо воҳид; сатри холӣ вақте қимат нест ё пинҳон аст. */
export function formatArea(locale: Locale, value: string | null, t: Translate): string {
  if (value === null || value === "") return "";
  return `${formatDecimal(locale, value, 1)} ${t(APD.unitArea)}`;
}

/**
 * Нархи намоишӣ.
 *
 * `price === null` маънои «пинҳон ё нест» дорад: матн аз калиди i18n-и backend
 * меояд (§4), на аз матни сохта — frontend ҳеҷ гоҳ нархро тахмин намекунад.
 */
export function formatPrice(
  locale: Locale,
  item: Pick<ApartmentDetail, "price" | "price_display" | "currency">,
  t: Translate,
): string {
  if (item.price === null || item.price === "") {
    return t(detailMessageKey(item.price_display, APD.priceHidden));
  }
  return formatMoney(locale, item.price, item.currency ?? "");
}

/** Нархи 1 м²; сатри холӣ вақте пинҳон ё нест. */
export function formatPricePerM2(
  locale: Locale,
  item: Pick<ApartmentDetail, "price_per_m2" | "currency">,
  t: Translate,
): string {
  if (item.price_per_m2 === null || item.price_per_m2 === "") return "";
  return `${formatMoney(locale, item.price_per_m2, item.currency ?? "")} ${t(APD.pricePerM2)}`;
}

/**
 * Қимати ченакии ғайримасоҳатӣ (баландии шифт).
 *
 * Воҳиди «м²» ин ҷо ҲАТМАН лозим НЕСТ ва он ғалат мебуд: баландӣ дар метр
 * чен мешавад, на дар метри мураббаъ. Луғат калиди алоҳидаи «метр» надорад,
 * бинобар ин танҳо адад бармегардад — беҳтар аз воҳиди НОДУРУСТ.
 */
export function formatHeight(locale: Locale, value: string | null): string {
  if (value === null || value === "") return "";
  return formatDecimal(locale, value, 2);
}

/** Қимати мантиқӣ ҳамчун матн — ҳеҷ гоҳ `true`/`false`-и хом дар DOM. */
export function formatFlag(value: boolean, t: Translate): string {
  return value ? t(APD.valueYes) : t(APD.valueNo);
}

/** Адад ҳамчун матн; сатри холӣ вақте қимат нест. */
export function formatCount(value: number | null): string {
  return value === null || Number.isNaN(value) ? "" : String(value);
}

/**
 * Матни ошёна.
 *
 * Аввал нишонаи таҳриршудаи tenant (`label`), баъд рақам. `null` маънои
 * «`show_floor=false`» дорад ва блок умуман render намешавад.
 */
export function formatFloor(detail: Pick<ApartmentDetail, "floor">): string {
  if (detail.floor === null) return "";
  return detail.floor.label || String(detail.floor.number);
}

/** Ҳарфи аввали сарлавҳа барои ҷойгузини тасвир (сурогат намешиканад). */
export function detailInitial(title: string): string {
  return Array.from(title.trim())[0] ?? "?";
}

// --- барчаспи enum-ҳо ---------------------------------------------------------
//
// ЧАРО АЗ `../apartments/facets`, НА НУСХАИ МАҲАЛЛӢ: тартиби «аввал барчаспи
// backend, баъд луғат, баъд худи код» ҚАРОРИ ҚАРОРДОД аст (ширкат метавонад
// ороиши худро дошта бошад, ки дар луғати мо нест). Нусхаи дуюми ҳамин тартиб
// метавонист хомӯшона аз аслӣ фарқ кунад ва корти каталог бо саҳифаи тафсилот
// ду матни гуногун медоданд. `facets.ts` ғайр аз `type` ҳеҷ вобастагии иҷроӣ
// надорад, бинобар ин воридот ба bundle-и саҳифа чизе илова намекунад.

/**
 * Барчаспи ороиш барои саҳифаи тафсилот.
 *
 * КАМБУДИИ БАСТАШУДА: саҳифа пештар `detail.finishing`-и ХОМро мустақиман дар
 * `<dd>` мебаровард — меҳмон дар ҳар се забон «turnkey»-и англисиро медид.
 */
export function detailFinishingLabel(detail: ApartmentDetail, t: Translate): string {
  return apartmentFinishingLabel(t, detail.finishing, detail.finishing_label);
}

/** Барчаспи самт — ҳамон қоида ва ҳамон манбаъ. */
export function detailOrientationLabel(detail: ApartmentDetail, t: Translate): string {
  return apartmentOrientationLabel(t, detail.orientation, detail.orientation_label);
}

/** Барчаспи манзара аз тиреза — роҳи СЕЮМи ҳамон камбудӣ дар ҳамон `<dl>`. */
export function detailViewTypeLabel(detail: ApartmentDetail): string {
  return apartmentViewTypeLabel(detail.view_type, detail.view_type_label);
}
