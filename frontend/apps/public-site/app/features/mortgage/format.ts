// Форматкунии натиҷаи калкулятор БАРОИ НАМОИШ.
//
// Ҳар қимат аз ядро сатри Decimal аст ва ба `formatMoney`/`formatDecimal`-и
// `@buildhub/i18n` дода мешавад — онҳо гурӯҳбандии ҳазорҳоро тавассути
// `Intl` ва BigInt мекунанд, бе ягон `parseFloat` (ҳамон қоидаи Phase 4.5).

import { formatDecimal, formatMoney, type Locale } from "@buildhub/i18n";

import type { Translate } from "./i18n";
import { MTG } from "./messages";
import type { MortgageResult } from "./types";

/** Маблағ бо асъор. */
export function money(locale: Locale, value: string, currency: string): string {
  return formatMoney(locale, value, currency);
}

/** Меъёр бо аломати фоиз: `18.00` -> `18 % дар як сол`. */
export function ratePerYear(locale: Locale, value: string, t: Translate): string {
  return `${formatDecimal(locale, value, 2)} ${t(MTG.unitPercentPerYear)}`;
}

/** Ҳиссаи пешпардохт: `30.00` -> `30 %`. */
export function percentShare(locale: Locale, value: string): string {
  return `${formatDecimal(locale, value, 2)} %`;
}

/**
 * Мӯҳлат бо матни возеҳ.
 *
 * Ҳамеша бо МОҲ навишта мешавад: «15 сол» ва «180 моҳ» як чизанд, вале ҷадвали
 * зери он маҳз бо моҳ рақам мезанад ва ду воҳиди гуногун дар як экран хонандаро
 * ба иштибоҳ меандохт.
 */
export function termLabel(months: number, t: Translate): string {
  return `${months} ${t(MTG.unitMonths)}`;
}

/** Сатри «пардохти моҳона» бо воҳид. */
export function perMonth(locale: Locale, value: string, currency: string, t: Translate): string {
  return `${money(locale, value, currency)} ${t(MTG.unitPerMonth)}`;
}

/** Оё натиҷа сатри «пардохтҳои иловагӣ»-ро лозим дорад? */
export function hasFees(result: MortgageResult): boolean {
  return result.totalFees !== "0.00";
}
