// Пуркунии пешакии калкулятор аз URL ва сохтани истиноди «ҳисоб кардан».
//
// ҚАРОРИ МЕЪМОРӢ — чаро нарх дар URL меравад, на бо slug аз API гирифта
// мешавад:
//
//   * Public API-и Phase 4.5 ду route дорад — `/apartments/` ва
//     `/apartments/filter-options/`. Route-и тафсилот
//     (`/apartments/{slug}/`) ҲАНӮЗ НЕСТ (ниг. PHASE_4_5_ARCHITECTURE_TJ.md,
//     «Нуқтаҳои васеъшавӣ», банди 1), ва `?search=` бо slug кор намекунад —
//     он танҳо матни корт ва рақами объектро мебинад
//     (`public_catalog.py: _search_condition`).
//   * Пас ягона роҳи КОРКУНАНДАи имрӯза он аст, ки корти квартира нархеро,
//     ки худаш аллакай нишон медиҳад, ба истинод гузорад. Ҳеҷ маълумоти нав
//     ошкор намешавад: агар `show_price=false` бошад, корт нарх надорад ва
//     истинод низ онро надорад — калкулятор бо майдони холӣ кушода мешавад.
//   * Вақте route-и тафсилот пайдо шавад, ТАНҲО ҳамин файл васеъ мешавад
//     (`apartment` slug -> дархости сервер), форма ва ҳисоб бетағйир мемонанд.
//
// Ҳамон қоидаҳои `lib/apartmentQuery.ts`: қимати нодуруст ХОМӮШОНА партофта
// мешавад (URL-и дастӣ, ҳаволаи кӯҳна ва бот набояд саҳифаро шикананд), ва
// сериализатсия ДЕТЕРМИНИСТӢ аст (калидҳо бо алифбо), то як ҳолат ҳамеша як
// URL диҳад.

import { ONE, parseFixed, parseWholeNumber } from "./decimal";
import { normalizeCurrency, resolveMortgageDefaults, safePriceValue } from "./defaults";
import {
  DOWN_PAYMENT_MODES,
  MAX_TERM_MONTHS,
  TERM_UNITS,
  type DownPaymentMode,
  type MortgageInput,
  type TermUnit,
} from "./types";

/** Шакли `searchParams`-и Next (як қимат ё массив). */
export type RawSearchParams = Record<string, string | string[] | undefined>;

/** Калидҳои URL, ки калкулятор мехонад. Ҳар калиди дигар нодида гирифта мешавад. */
export const MORTGAGE_QUERY_KEYS = [
  "apartment",
  "currency",
  "down",
  "down_mode",
  "price",
  "rate",
  "term",
  "term_unit",
] as const;

export interface MortgagePrefill {
  input: MortgageInput;
  /** Slug-и квартира, агар истинод аз корт омада бошад. */
  apartment: string | null;
  /** Оё ягон қимат воқеан аз URL гирифта шуд (барои SEO: `noindex`). */
  fromQuery: boolean;
}

/** Қимати аввалини параметр ё `null`. */
function first(value: string | string[] | undefined): string | null {
  if (typeof value === "string") return value;
  return Array.isArray(value) ? (value[0] ?? null) : null;
}

/**
 * Slug-и эътимоднок: ҳарф, рақам ва дефис, то 100 рамз.
 *
 * Slug ҳеҷ гоҳ ба API намеравад ва танҳо барои истиноди «бозгашт» истифода
 * мешавад, вале ҳамон тавр филтр мешавад — то ҳеҷ қимати назоратнашуда ба
 * атрибути DOM нарасад.
 */
export function safeApartmentSlug(raw: string | null): string | null {
  if (raw === null) return null;
  const trimmed = raw.trim().toLowerCase();
  return /^[a-z0-9][a-z0-9-]{0,99}$/.test(trimmed) ? trimmed : null;
}

/** Оё сатр коди воқеии ISO 4217-и се ҳарфа аст? */
function isCurrencyCode(raw: string | null): boolean {
  return raw !== null && /^[A-Za-z]{3}$/.test(raw.trim());
}

function safeMode(raw: string | null): DownPaymentMode | null {
  return raw !== null && (DOWN_PAYMENT_MODES as readonly string[]).includes(raw)
    ? (raw as DownPaymentMode)
    : null;
}

function safeUnit(raw: string | null): TermUnit | null {
  return raw !== null && (TERM_UNITS as readonly string[]).includes(raw)
    ? (raw as TermUnit)
    : null;
}

/** Вуруди калкулятор аз параметрҳои URL (қимати нодуруст -> пешфарз). */
export function parseMortgagePrefill(
  params: RawSearchParams,
  defaults: MortgageInput = resolveMortgageDefaults(),
): MortgagePrefill {
  const input: MortgageInput = { ...defaults };
  let fromQuery = false;

  const price = safePriceValue(first(params.price));
  if (price !== null) {
    input.price = price;
    fromQuery = true;
  }

  const currency = first(params.currency);
  if (isCurrencyCode(currency)) {
    input.currency = normalizeCurrency(currency);
    fromQuery = true;
  }

  const mode = safeMode(first(params.down_mode));
  if (mode !== null) {
    input.downPaymentMode = mode;
    fromQuery = true;
  }

  const down = first(params.down);
  if (down !== null) {
    const parsed = parseFixed(down.trim());
    const limit = input.downPaymentMode === "percent" ? 100n * ONE : null;
    if (parsed !== null && parsed >= 0n && (limit === null || parsed <= limit)) {
      input.downPayment = down.trim();
      fromQuery = true;
    }
  }

  const rate = first(params.rate);
  if (rate !== null) {
    const parsed = parseFixed(rate.trim());
    if (parsed !== null && parsed >= 0n && parsed <= 100n * ONE) {
      input.annualRate = rate.trim();
      fromQuery = true;
    }
  }

  const unit = safeUnit(first(params.term_unit));
  if (unit !== null) {
    input.termUnit = unit;
    fromQuery = true;
  }

  const term = first(params.term);
  if (term !== null) {
    const value = parseWholeNumber(term.trim());
    const months = value === null ? null : input.termUnit === "years" ? value * 12 : value;
    if (value !== null && months !== null && value >= 1 && months <= MAX_TERM_MONTHS) {
      input.term = String(value);
      fromQuery = true;
    }
  }

  const apartment = safeApartmentSlug(first(params.apartment));
  if (apartment !== null) fromQuery = true;

  return { input, apartment, fromQuery };
}

/** Аргументҳои сохтани истиноди калкулятор аз корти квартира. */
export interface MortgageHrefOptions {
  /** Префикси роҳ (`/c/<slug>` ё холӣ). */
  prefix: string;
  locale: string;
  /** Slug-и оммавии квартира, агар бошад. */
  slug?: string | null;
  /** Нархи оммавӣ (сатри Decimal). `null` вақте нарх пинҳон ё нест. */
  price?: string | null;
  currency?: string | null;
}

/**
 * Истиноди «дар калкулятор ҳисоб кардан».
 *
 * Калидҳо бо тартиби АЛИФБОӢ навишта мешаванд — ҳамон кафолати детерминизми
 * `lib/apartmentQuery.ts`: як корт ҳамеша як URL медиҳад (кэши браузер,
 * таҳлили трафик, тестҳои snapshot).
 */
export function mortgageHref(options: MortgageHrefOptions): string {
  const base = `${options.prefix}/${options.locale}/mortgage`;
  const params = new URLSearchParams();

  const slug = safeApartmentSlug(options.slug ?? null);
  if (slug !== null) params.set("apartment", slug);

  const price = safePriceValue(options.price ?? null);
  if (price !== null) {
    params.set("price", price);
    // Асъор ТАНҲО ҳамроҳи нарх меравад: бе маблағ он ба ҳисоб таъсир
    // намерасонад ва фақат URL-ро дароз мекунад.
    const currency = options.currency ?? null;
    if (isCurrencyCode(currency)) params.set("currency", normalizeCurrency(currency));
  }

  // Тартиби алифбоии калидҳо — детерминизми қатъӣ.
  params.sort();
  const query = params.toString();
  return query === "" ? base : `${base}?${query}`;
}
