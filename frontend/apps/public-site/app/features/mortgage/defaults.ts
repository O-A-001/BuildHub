// Қиматҳои пешфарзи калкулятор ва нуқтаи васеъшавии танзимоти tenant.
//
// ЧАРО БЕ МОДЕЛИ BACKEND (қарори меъморӣ, §3-и супориш):
//
//   1. Барои он ки tenant меъёр/мӯҳлат/пешпардохти худро диҳад, ҷавоби ОММАВӢ
//      лозим аст. Ягона роҳи расмии он `GET /api/public/v1/site/bootstrap/`
//      ё route-и нав дар `apps/public_site/urls_public.py` мебуд — ҳарду
//      файли МУШТАРАК ва барои ин agent мамнӯъанд (қоидаи 1).
//   2. Модели нав бе роҳи хондани оммавӣ коди мурда мебуд (қоидаи 3 — ҳеҷ
//      placeholder). Migration-и нав дар `public_site` инчунин бо agent-ҳои
//      ҳамзамон бархӯрди рақами migration медод.
//   3. Худи калкулятор frontend-first аст ва ҳисоби ТАХМИНӢ медиҳад; меъёри
//      воқеиро ҳамеша бонк муайян мекунад (ниг. disclaimer). Пешфарз танҳо
//      нуқтаи оғози форма аст, на ваъдаи ширкат.
//
// НУҚТАИ ВАСЕЪШАВӢ: `resolveMortgageDefaults` як объекти ихтиёрии танзимотро
// қабул мекунад. Вақте bootstrap (ё endpoint-и алоҳида) майдони `mortgage`
// пайдо кунад, ТАНҲО ҳамин функсия иваз мешавад — на форма ва на ҳисоб.
// Ҳар қимати нодуруст хомӯшона партофта мешавад: танзими вайрони tenant
// набояд саҳифаи оммавиро шиканад.

import { ONE, parseFixed, parseMoney, parseWholeNumber } from "./decimal";
import { MAX_ANNUAL_RATE, MAX_TERM_MONTHS, type MortgageInput } from "./types";

/** Асъори пешфарзи бозори мақсаднок (сомонии Тоҷикистон). */
export const DEFAULT_CURRENCY = "TJS";

/**
 * Асъорҳои интихобшавандаи форма.
 *
 * Рӯйхат ҚАСДАН кӯтоҳ аст: асъор дар ин ҷо танҳо ЛЕЙБЛИ намоишист ва ҳеҷ
 * табдили курс иҷро намешавад (ҳамон қоидаи §4-и Phase 4.5 — «табдили валюта
 * ҳеҷ гоҳ»). Агар корт бо асъори дигар ояд, `currencyOptions` онро худаш
 * илова мекунад, бинобар ин ҳеҷ tenant аз рӯйхат берун намемонад.
 */
export const MORTGAGE_CURRENCIES: readonly string[] = ["TJS", "USD", "EUR", "RUB"];

/** Рӯйхати асъор бо кафолати мавҷудияти қимати ҷорӣ. */
export function currencyOptions(current: string): string[] {
  const code = normalizeCurrency(current);
  return MORTGAGE_CURRENCIES.includes(code) ? [...MORTGAGE_CURRENCIES] : [code, ...MORTGAGE_CURRENCIES];
}

/** Пешфарзҳои форма — нуқтаи оғози оқилона, на ваъдаи бонк. */
export const MORTGAGE_DEFAULTS: Readonly<MortgageInput> = {
  price: "",
  downPayment: "30",
  downPaymentMode: "percent",
  annualRate: "18",
  term: "15",
  termUnit: "years",
  monthlyFee: "",
  oneTimeFee: "",
  currency: DEFAULT_CURRENCY,
};

/**
 * Танзимоти tenant, агар қабати API онро рӯзе диҳад.
 *
 * Ҳамаи майдонҳо ихтиёрӣ ва сатрӣ мебошанд — ҳамон шакли Decimal-и сатрии
 * тамоми Public API.
 */
export interface MortgageTenantSettings {
  default_rate?: string | null;
  default_term_years?: string | number | null;
  default_down_payment_percent?: string | null;
  currency?: string | null;
}

/** Асъори эътимоднок: се ҳарфи лотинӣ (ISO 4217), вагарна пешфарз. */
export function normalizeCurrency(raw: string | null | undefined): string {
  if (typeof raw !== "string") return DEFAULT_CURRENCY;
  const trimmed = raw.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(trimmed) ? trimmed : DEFAULT_CURRENCY;
}

/** Меъёри эътимоднок: `0 ≤ rate ≤ MAX_ANNUAL_RATE`. */
function safeRate(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const parsed = parseFixed(raw.trim());
  if (parsed === null) return null;
  if (parsed < 0n || parsed > BigInt(MAX_ANNUAL_RATE) * ONE) return null;
  return raw.trim();
}

/** Мӯҳлати эътимоднок бо сол: `1 … MAX_TERM_MONTHS / 12`. */
function safeTermYears(raw: string | number | null | undefined): string | null {
  const text = typeof raw === "number" ? String(raw) : raw;
  if (typeof text !== "string") return null;
  const years = parseWholeNumber(text.trim());
  if (years === null || years < 1 || years * 12 > MAX_TERM_MONTHS) return null;
  return String(years);
}

/** Фоизи пешпардохти эътимоднок: `0 … 100`. */
function safePercent(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const parsed = parseFixed(raw.trim());
  if (parsed === null || parsed < 0n || parsed > 100n * ONE) return null;
  return raw.trim();
}

/** Пешфарзи ниҳоӣ: пешфарзи система + танзимоти ЭЪТИМОДНОКИ tenant. */
export function resolveMortgageDefaults(
  settings?: MortgageTenantSettings | null,
): MortgageInput {
  if (!settings) return { ...MORTGAGE_DEFAULTS };
  const rate = safeRate(settings.default_rate);
  const term = safeTermYears(settings.default_term_years);
  const percent = safePercent(settings.default_down_payment_percent);
  return {
    ...MORTGAGE_DEFAULTS,
    ...(rate === null ? {} : { annualRate: rate }),
    ...(term === null ? {} : { term, termUnit: "years" as const }),
    ...(percent === null ? {} : { downPayment: percent, downPaymentMode: "percent" as const }),
    currency: normalizeCurrency(settings.currency ?? MORTGAGE_DEFAULTS.currency),
  };
}

/** Нархи эътимодноки пуркунии пешакӣ: адади мусбат, вагарна `null`. */
export function safePriceValue(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const parsed = parseMoney(raw.trim());
  if (parsed === null || parsed <= 0n) return null;
  return raw.trim();
}
